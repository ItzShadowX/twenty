import { type CampaignSendingSchedule } from 'twenty-shared/types';
import { buildDefaultCampaignSendingSchedule } from 'twenty-shared/utils';

import { CampaignScheduleWindowService } from 'src/modules/emailing/sequence/services/campaign-schedule-window.service';

describe('CampaignScheduleWindowService', () => {
  const service = new CampaignScheduleWindowService();

  const weekdaySchedule: CampaignSendingSchedule = {
    ...buildDefaultCampaignSendingSchedule('America/New_York'),
    windows: [
      {
        daysOfWeek: [1, 2, 3, 4, 5],
        startTime: '09:00',
        endTime: '17:00',
      },
    ],
  };

  it('recognizes timestamps inside vs outside the configured window', () => {
    // Monday 2026-01-05 15:00 UTC = 10:00 EST (inside 09:00–17:00)
    const inside = new Date('2026-01-05T15:00:00.000Z');
    // Monday 2026-01-05 23:00 UTC = 18:00 EST (outside)
    const outside = new Date('2026-01-05T23:00:00.000Z');

    expect(
      service.isWithinSendingWindow({ now: inside, schedule: weekdaySchedule }),
    ).toBe(true);
    expect(
      service.isWithinSendingWindow({
        now: outside,
        schedule: weekdaySchedule,
      }),
    ).toBe(false);
  });

  it('rolls Friday evening forward to Monday 09:00 in target timezone', () => {
    // Friday 2026-01-09 23:00 UTC = 18:00 EST
    const fridayEvening = new Date('2026-01-09T23:00:00.000Z');
    const next = service.computeNextEligibleSendTime({
      now: fridayEvening,
      schedule: weekdaySchedule,
    });

    // Monday 2026-01-12 09:00 EST = 14:00 UTC
    expect(next.toISOString()).toBe('2026-01-12T14:00:00.000Z');
  });

  it('computes calendar-day and business-day delays accurately', () => {
    // Friday 2026-01-09 15:00 UTC = 10:00 EST
    const fridayMorning = new Date('2026-01-09T15:00:00.000Z');

    const calendarTwoDays = service.computeDelayResumeAt({
      now: fridayMorning,
      delayBefore: {
        mode: 'DURATION',
        days: 2,
        hours: 0,
        minutes: 0,
        countBusinessDaysOnly: false,
      },
      schedule: weekdaySchedule,
    });

    expect(calendarTwoDays.toISOString()).toBe('2026-01-11T15:00:00.000Z');

    const businessTwoDays = service.computeDelayResumeAt({
      now: fridayMorning,
      delayBefore: {
        mode: 'DURATION',
        days: 2,
        hours: 0,
        minutes: 0,
        countBusinessDaysOnly: true,
      },
      schedule: weekdaySchedule,
    });

    // Skips Saturday & Sunday -> Tuesday 2026-01-13 15:00 UTC
    expect(businessTwoDays.toISOString()).toBe('2026-01-13T15:00:00.000Z');
  });
});
