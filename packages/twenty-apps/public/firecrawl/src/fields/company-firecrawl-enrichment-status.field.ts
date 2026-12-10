import {
  defineField,
  FieldType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import {
  COMPANY_FIELD_IDS,
  ENRICHMENT_STATUS_OPTIONS,
} from 'src/constants/universal-identifiers';

export default defineField({
  universalIdentifier: COMPANY_FIELD_IDS.enrichmentStatus,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company.universalIdentifier,
  type: FieldType.SELECT,
  name: 'firecrawlEnrichmentStatus',
  label: 'Enrichment status',
  description: 'State of the latest Firecrawl enrichment.',
  icon: 'IconProgress',
  options: [...ENRICHMENT_STATUS_OPTIONS],
});
