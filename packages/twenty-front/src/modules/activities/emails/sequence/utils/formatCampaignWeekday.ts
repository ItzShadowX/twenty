import { doNotTranslate } from 'twenty-shared/i18n';
import { type CampaignDayOfWeek } from 'twenty-shared/types';

export const formatCampaignWeekday = ({
  day,
  locale,
  weekday,
}: {
  day: CampaignDayOfWeek;
  locale: string;
  weekday: 'short' | 'narrow';
}) =>
  new Intl.DateTimeFormat(locale, {
    weekday,
    timeZone: doNotTranslate('UTC'),
    // 2024-01-07 was a Sunday, so day 0 maps to it.
  }).format(new Date(Date.UTC(2024, 0, 7 + day)));
