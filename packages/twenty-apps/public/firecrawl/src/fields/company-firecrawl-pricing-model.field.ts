import {
  defineField,
  FieldType,
  STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS,
} from 'twenty-sdk/define';

import {
  COMPANY_FIELD_IDS,
  PRICING_MODEL_OPTIONS,
} from 'src/constants/universal-identifiers';

export default defineField({
  universalIdentifier: COMPANY_FIELD_IDS.pricingModel,
  objectUniversalIdentifier:
    STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.company.universalIdentifier,
  type: FieldType.SELECT,
  name: 'firecrawlPricingModel',
  label: 'Pricing model',
  description: 'How the company charges, read from its website by Firecrawl.',
  icon: 'IconReceipt',
  options: [...PRICING_MODEL_OPTIONS],
});
