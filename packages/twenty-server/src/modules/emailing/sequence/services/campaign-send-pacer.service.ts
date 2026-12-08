import { Injectable, Logger } from '@nestjs/common';

import { type CampaignSendingSchedule } from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';

import { RedisClientService } from 'src/engine/core-modules/redis-client/redis-client.service';
import { CampaignScheduleWindowService } from 'src/modules/emailing/sequence/services/campaign-schedule-window.service';

export type CampaignSendSlotReservation =
  | {
      admitted: true;
      executeAt: Date;
    }
  | {
      admitted: false;
      retryAt: Date;
      reason: 'OUTSIDE_WINDOW' | 'DAILY_CAP';
    };

// Atomically reserves a spaced send slot per sender key inside the active window
// while enforcing optional per-day caps without blocking workers.
const RESERVE_CAMPAIGN_SEND_SLOT_LUA = `
local nextSlotKey = KEYS[1]
local dailyCountKey = KEYS[2]

local nowMs = tonumber(ARGV[1])
local windowStartMs = tonumber(ARGV[2])
local windowEndMs = tonumber(ARGV[3])
local intervalMs = tonumber(ARGV[4])
local dailyCap = tonumber(ARGV[5])
local nextSlotTtlSec = tonumber(ARGV[6])
local dailyTtlSec = tonumber(ARGV[7])

if dailyCap > 0 then
  local currentCount = tonumber(redis.call('GET', dailyCountKey) or '0')
  if currentCount >= dailyCap then
    return { 0, 'DAILY_CAP', 0 }
  end
end

local storedNext = tonumber(redis.call('GET', nextSlotKey) or '0')
local candidateMs = nowMs
if windowStartMs > candidateMs then
  candidateMs = windowStartMs
end
if storedNext > candidateMs then
  candidateMs = storedNext
end

if candidateMs >= windowEndMs then
  return { 0, 'OUTSIDE_WINDOW', candidateMs }
end

local newNextSlotMs = candidateMs + intervalMs
redis.call('SET', nextSlotKey, tostring(newNextSlotMs), 'EX', nextSlotTtlSec)

if dailyCap > 0 then
  local incremented = redis.call('INCR', dailyCountKey)
  if incremented == 1 then
    redis.call('EXPIRE', dailyCountKey, dailyTtlSec)
  end
end

return { 1, 'ADMITTED', candidateMs }
`;

const TWO_DAYS_SECONDS = 2 * 24 * 60 * 60;
const SEVEN_DAYS_SECONDS = 7 * 24 * 60 * 60;

@Injectable()
export class CampaignSendPacerService {
  private readonly logger = new Logger(CampaignSendPacerService.name);

  constructor(
    private readonly redisClientService: RedisClientService,
    private readonly scheduleWindowService: CampaignScheduleWindowService,
  ) {}

  async reserveSlot({
    workspaceId,
    senderKey,
    schedule,
    now = new Date(),
  }: {
    workspaceId: string;
    senderKey: string;
    schedule: CampaignSendingSchedule;
    now?: Date;
  }): Promise<CampaignSendSlotReservation> {
    const bounds = this.scheduleWindowService.getCurrentOrNextWindowBounds({
      now,
      schedule,
    });

    if (now.getTime() < bounds.windowStart.getTime()) {
      return {
        admitted: false,
        retryAt: bounds.windowStart,
        reason: 'OUTSIDE_WINDOW',
      };
    }

    const intervalMs = this.computeIntervalMs(schedule);
    const dailyCap = schedule.pacing.maxSendsPerDayPerChannel ?? 0;

    const nextSlotKey = `campaign:pacer:${workspaceId}:${senderKey}:next-slot`;
    const dailyCountKey = `campaign:pacer:${workspaceId}:${senderKey}:daily:${bounds.localDateKey}`;

    try {
      const client = this.redisClientService.getClient();
      const rawResult = (await client.eval(
        RESERVE_CAMPAIGN_SEND_SLOT_LUA,
        2,
        nextSlotKey,
        dailyCountKey,
        String(now.getTime()),
        String(bounds.windowStart.getTime()),
        String(bounds.windowEnd.getTime()),
        String(intervalMs),
        String(dailyCap),
        String(SEVEN_DAYS_SECONDS),
        String(TWO_DAYS_SECONDS),
      )) as [number, string, number];

      const [admittedFlag, status, executeAtMs] = rawResult;

      if (admittedFlag === 1) {
        return {
          admitted: true,
          executeAt: new Date(Number(executeAtMs)),
        };
      }

      if (status === 'DAILY_CAP') {
        const retryAt = this.scheduleWindowService.computeNextDayWindowStart({
          now,
          schedule,
        });

        return {
          admitted: false,
          retryAt,
          reason: 'DAILY_CAP',
        };
      }

      const nextWindow =
        this.scheduleWindowService.getCurrentOrNextWindowBounds({
          now: new Date(bounds.windowEnd.getTime() + 1_000),
          schedule,
        });

      return {
        admitted: false,
        retryAt: nextWindow.windowStart,
        reason: 'OUTSIDE_WINDOW',
      };
    } catch (error) {
      this.logger.warn(
        `Campaign send pacer Redis error for ${senderKey}; falling back to immediate admission: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );

      return {
        admitted: true,
        executeAt: now,
      };
    }
  }

  private computeIntervalMs(schedule: CampaignSendingSchedule): number {
    if (schedule.pacing.mode === 'IMMEDIATE_BATCH') {
      return 0;
    }

    const minSeconds = Math.max(0, schedule.pacing.minIntervalSeconds);
    const maxSeconds = Math.max(minSeconds, schedule.pacing.maxIntervalSeconds);

    if (!isDefined(maxSeconds) || maxSeconds === minSeconds) {
      return minSeconds * 1_000;
    }

    const randomSeconds =
      minSeconds + Math.random() * (maxSeconds - minSeconds);

    return Math.round(randomSeconds * 1_000);
  }
}
