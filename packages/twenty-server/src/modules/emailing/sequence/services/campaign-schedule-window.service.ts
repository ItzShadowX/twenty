import { Injectable } from '@nestjs/common';

import {
  type CampaignDayOfWeek,
  type CampaignSendingSchedule,
  type CampaignStepDelay,
} from 'twenty-shared/types';

type LocalDateTimeParts = {
  year: number;
  month: number;
  day: number;
  dayOfWeek: CampaignDayOfWeek;
  hour: number;
  minute: number;
  second: number;
};

export type SendingWindowBounds = {
  windowStart: Date;
  windowEnd: Date;
  localDateKey: string;
};

const WEEKDAY_TO_INDEX: Record<string, CampaignDayOfWeek> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

const ONE_MINUTE_MS = 60_000;
const ONE_HOUR_MS = 60 * ONE_MINUTE_MS;
const ONE_DAY_MS = 24 * ONE_HOUR_MS;
const MAX_WINDOW_SCAN_DAYS = 14;

@Injectable()
export class CampaignScheduleWindowService {
  getLocalParts(date: Date, timezone: string): LocalDateTimeParts {
    const safeTimezone = this.resolveValidTimezone(timezone);
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: safeTimezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });

    const parts = formatter.formatToParts(date);
    const get = (type: Intl.DateTimeFormatPartTypes) =>
      parts.find((part) => part.type === type)?.value ?? '';

    const weekday = get('weekday');
    const hourRaw = Number(get('hour'));

    return {
      year: Number(get('year')),
      month: Number(get('month')),
      day: Number(get('day')),
      dayOfWeek: WEEKDAY_TO_INDEX[weekday] ?? 0,
      hour: hourRaw === 24 ? 0 : hourRaw,
      minute: Number(get('minute')),
      second: Number(get('second')),
    };
  }

  getLocalDateKey(date: Date, timezone: string): string {
    const parts = this.getLocalParts(date, timezone);
    const month = String(parts.month).padStart(2, '0');
    const day = String(parts.day).padStart(2, '0');

    return `${parts.year}-${month}-${day}`;
  }

  // Resolves a wall-clock local date/time in an IANA timezone to a UTC Date,
  // adjusting iteratively for DST offset differences.
  zonedWallClockToUtcDate({
    year,
    month,
    day,
    hour,
    minute,
    timezone,
  }: {
    year: number;
    month: number;
    day: number;
    hour: number;
    minute: number;
    timezone: string;
  }): Date {
    const safeTimezone = this.resolveValidTimezone(timezone);
    const targetUtcGuessMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
    let candidateMs = targetUtcGuessMs;

    for (let attempt = 0; attempt < 3; attempt++) {
      const local = this.getLocalParts(new Date(candidateMs), safeTimezone);
      const localAsUtcMs = Date.UTC(
        local.year,
        local.month - 1,
        local.day,
        local.hour,
        local.minute,
        local.second,
        0,
      );
      const diffMs = targetUtcGuessMs - localAsUtcMs;

      if (diffMs === 0) {
        break;
      }

      candidateMs += diffMs;
    }

    return new Date(candidateMs);
  }

  getCurrentOrNextWindowBounds({
    now,
    schedule,
  }: {
    now: Date;
    schedule: CampaignSendingSchedule;
  }): SendingWindowBounds {
    if (schedule.windows.length === 0) {
      return {
        windowStart: now,
        windowEnd: new Date(now.getTime() + ONE_DAY_MS),
        localDateKey: this.getLocalDateKey(now, schedule.timezone),
      };
    }

    const safeTimezone = this.resolveValidTimezone(schedule.timezone);
    const baseLocal = this.getLocalParts(now, safeTimezone);
    const baseUtcNoon = Date.UTC(
      baseLocal.year,
      baseLocal.month - 1,
      baseLocal.day,
      12,
      0,
      0,
    );

    let earliestFutureWindow: SendingWindowBounds | null = null;

    for (let dayOffset = 0; dayOffset <= MAX_WINDOW_SCAN_DAYS; dayOffset++) {
      const probeDate = new Date(baseUtcNoon + dayOffset * ONE_DAY_MS);
      const probeLocal = this.getLocalParts(probeDate, safeTimezone);
      const dateKey = `${probeLocal.year}-${String(probeLocal.month).padStart(2, '0')}-${String(probeLocal.day).padStart(2, '0')}`;

      const matchingWindows = schedule.windows
        .filter((window) => window.daysOfWeek.includes(probeLocal.dayOfWeek))
        .map((window) => {
          const [startHour, startMinute] = window.startTime
            .split(':')
            .map(Number);
          const [endHour, endMinute] = window.endTime.split(':').map(Number);

          const windowStart = this.zonedWallClockToUtcDate({
            year: probeLocal.year,
            month: probeLocal.month,
            day: probeLocal.day,
            hour: startHour,
            minute: startMinute,
            timezone: safeTimezone,
          });
          const windowEnd = this.zonedWallClockToUtcDate({
            year: probeLocal.year,
            month: probeLocal.month,
            day: probeLocal.day,
            hour: endHour,
            minute: endMinute,
            timezone: safeTimezone,
          });

          return { windowStart, windowEnd, localDateKey: dateKey };
        })
        .filter(
          (bounds) => bounds.windowEnd.getTime() > bounds.windowStart.getTime(),
        )
        .sort(
          (left, right) =>
            left.windowStart.getTime() - right.windowStart.getTime(),
        );

      for (const bounds of matchingWindows) {
        if (
          now.getTime() >= bounds.windowStart.getTime() &&
          now.getTime() < bounds.windowEnd.getTime()
        ) {
          return bounds;
        }

        if (
          bounds.windowStart.getTime() > now.getTime() &&
          (!earliestFutureWindow ||
            bounds.windowStart.getTime() <
              earliestFutureWindow.windowStart.getTime())
        ) {
          earliestFutureWindow = bounds;
        }
      }

      if (earliestFutureWindow) {
        return earliestFutureWindow;
      }
    }

    return {
      windowStart: now,
      windowEnd: new Date(now.getTime() + ONE_DAY_MS),
      localDateKey: this.getLocalDateKey(now, safeTimezone),
    };
  }

  isWithinSendingWindow({
    now,
    schedule,
  }: {
    now: Date;
    schedule: CampaignSendingSchedule;
  }): boolean {
    const bounds = this.getCurrentOrNextWindowBounds({ now, schedule });

    return (
      now.getTime() >= bounds.windowStart.getTime() &&
      now.getTime() < bounds.windowEnd.getTime()
    );
  }

  computeNextEligibleSendTime({
    now,
    schedule,
  }: {
    now: Date;
    schedule: CampaignSendingSchedule;
  }): Date {
    const bounds = this.getCurrentOrNextWindowBounds({ now, schedule });

    if (now.getTime() >= bounds.windowStart.getTime()) {
      return now;
    }

    return bounds.windowStart;
  }

  computeNextDayWindowStart({
    now,
    schedule,
  }: {
    now: Date;
    schedule: CampaignSendingSchedule;
  }): Date {
    const safeTimezone = this.resolveValidTimezone(schedule.timezone);
    const local = this.getLocalParts(now, safeTimezone);
    const nextMidnight = this.zonedWallClockToUtcDate({
      year: local.year,
      month: local.month,
      day: local.day + 1,
      hour: 0,
      minute: 0,
      timezone: safeTimezone,
    });

    return this.computeNextEligibleSendTime({
      now: nextMidnight,
      schedule,
    });
  }

  computeDelayResumeAt({
    now,
    delayBefore,
    schedule,
  }: {
    now: Date;
    delayBefore: CampaignStepDelay;
    schedule: CampaignSendingSchedule;
  }): Date {
    if (delayBefore.mode === 'IMMEDIATE') {
      return now;
    }

    if (delayBefore.mode === 'UNTIL_DATE') {
      const parsed = new Date(delayBefore.scheduledDate);

      return Number.isNaN(parsed.getTime()) || parsed.getTime() <= now.getTime()
        ? now
        : parsed;
    }

    const subDayMs =
      delayBefore.hours * ONE_HOUR_MS + delayBefore.minutes * ONE_MINUTE_MS;

    if (!delayBefore.countBusinessDaysOnly || delayBefore.days === 0) {
      return new Date(now.getTime() + delayBefore.days * ONE_DAY_MS + subDayMs);
    }

    const allowedDays = new Set<CampaignDayOfWeek>(
      schedule.windows.flatMap((window) => window.daysOfWeek),
    );

    if (allowedDays.size === 0) {
      return new Date(now.getTime() + delayBefore.days * ONE_DAY_MS + subDayMs);
    }

    const safeTimezone = this.resolveValidTimezone(schedule.timezone);
    let remainingBusinessDays = delayBefore.days;
    let cursorMs = now.getTime();

    while (remainingBusinessDays > 0) {
      cursorMs += ONE_DAY_MS;
      const cursorLocal = this.getLocalParts(new Date(cursorMs), safeTimezone);

      if (allowedDays.has(cursorLocal.dayOfWeek)) {
        remainingBusinessDays -= 1;
      }
    }

    return new Date(cursorMs + subDayMs);
  }

  private resolveValidTimezone(timezone: string): string {
    try {
      Intl.DateTimeFormat(undefined, { timeZone: timezone });

      return timezone;
    } catch {
      return 'UTC';
    }
  }
}
