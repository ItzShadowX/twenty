import { defineView } from 'twenty-sdk/define';

import {
  TRACKED_PAGE_FIELD_IDS,
  TRACKED_PAGE_OBJECT_ID,
  VIEW_AND_NAV_IDS,
} from 'src/constants/universal-identifiers';

export default defineView({
  universalIdentifier: VIEW_AND_NAV_IDS.trackedPagesView,
  name: 'Recently changed',
  objectUniversalIdentifier: TRACKED_PAGE_OBJECT_ID,
  icon: 'IconEye',
  position: 1,
  fields: [
    {
      universalIdentifier: 'f027093d-39f2-41f1-9257-7a1cded32570',
      fieldMetadataUniversalIdentifier: TRACKED_PAGE_FIELD_IDS.name,
      position: 0,
      isVisible: true,
      size: 220,
    },
    {
      universalIdentifier: '2dfbddfd-04a6-4caa-952d-b1257f2ddb9b',
      fieldMetadataUniversalIdentifier: TRACKED_PAGE_FIELD_IDS.company,
      position: 1,
      isVisible: true,
      size: 180,
    },
    {
      universalIdentifier: '0a36fac0-216c-4a43-a3f0-4680a029048d',
      fieldMetadataUniversalIdentifier: TRACKED_PAGE_FIELD_IDS.pageType,
      position: 2,
      isVisible: true,
      size: 120,
    },
    {
      universalIdentifier: 'ec253016-70fe-43ed-987d-f37386ef1eab',
      fieldMetadataUniversalIdentifier:
        TRACKED_PAGE_FIELD_IDS.lastChangeSummary,
      position: 3,
      isVisible: true,
      size: 360,
    },
    {
      universalIdentifier: '5ce6df09-9568-4b57-b4a6-2c3993536d01',
      fieldMetadataUniversalIdentifier: TRACKED_PAGE_FIELD_IDS.changeCount,
      position: 4,
      isVisible: true,
      size: 110,
    },
    {
      universalIdentifier: '1ab8a921-0169-4267-8f73-184be1397065',
      fieldMetadataUniversalIdentifier: TRACKED_PAGE_FIELD_IDS.lastChangedAt,
      position: 5,
      isVisible: true,
      size: 160,
    },
    {
      universalIdentifier: '4de6ac7b-fdc0-438e-b41b-a64fb7085d0f',
      fieldMetadataUniversalIdentifier: TRACKED_PAGE_FIELD_IDS.url,
      position: 6,
      isVisible: true,
      size: 240,
    },
  ],
  filters: [
    {
      universalIdentifier: '4623dc90-6f2b-4867-8d7c-001c534a3a82',
      fieldMetadataUniversalIdentifier: TRACKED_PAGE_FIELD_IDS.lastChangedAt,
      operand: 'IS_NOT_EMPTY',
      value: '',
    },
  ],
  sorts: [
    {
      universalIdentifier: '2ec43cbd-ac17-4bfe-853e-94d98f32c4d3',
      fieldMetadataUniversalIdentifier: TRACKED_PAGE_FIELD_IDS.lastChangedAt,
      direction: 'DESC',
    },
  ],
});
