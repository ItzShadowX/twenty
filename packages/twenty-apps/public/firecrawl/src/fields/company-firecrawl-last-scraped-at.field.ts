import {
  defineField,
  FieldType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import { RELATION_AND_STANDARD_FIELD_IDS } from 'src/constants/universal-identifiers';

export default defineField({
  universalIdentifier:
    RELATION_AND_STANDARD_FIELD_IDS.companyFirecrawlLastScrapedAt,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company.universalIdentifier,
  type: FieldType.DATE_TIME,
  name: 'firecrawlLastScrapedAt',
  label: 'Firecrawl Last Scraped',
  description: 'Timestamp of the most recent Firecrawl scrape for this company.',
  icon: 'IconCalendarEvent',
});
