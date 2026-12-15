import { defineView } from 'twenty-sdk/define';

import {
  TRACKED_PAGE_FIELD_IDS,
  TRACKED_PAGE_OBJECT_ID,
  VIEW_AND_NAV_IDS,
} from 'src/constants/universal-identifiers';

export default defineView({
  universalIdentifier: VIEW_AND_NAV_IDS.trackedPagesWithErrorsView,
  name: 'Pages with errors',
  objectUniversalIdentifier: TRACKED_PAGE_OBJECT_ID,
  icon: 'IconAlertTriangle',
  position: 2,
  fields: [
    {
      universalIdentifier: 'c25f1721-bbee-41a3-b803-07ba0c945e7a',
      fieldMetadataUniversalIdentifier: TRACKED_PAGE_FIELD_IDS.name,
      position: 0,
      isVisible: true,
      size: 220,
    },
    {
      universalIdentifier: '1289df4f-31c0-4395-b223-813632d29705',
      fieldMetadataUniversalIdentifier: TRACKED_PAGE_FIELD_IDS.company,
      position: 1,
      isVisible: true,
      size: 180,
    },
    {
      universalIdentifier: 'f2f0bee2-6339-426d-b268-b6b44e6ae84c',
      fieldMetadataUniversalIdentifier: TRACKED_PAGE_FIELD_IDS.url,
      position: 2,
      isVisible: true,
      size: 240,
    },
    {
      universalIdentifier: '18cd44b6-6947-4283-99c0-bb7a17fa9431',
      fieldMetadataUniversalIdentifier: TRACKED_PAGE_FIELD_IDS.lastError,
      position: 3,
      isVisible: true,
      size: 360,
    },
    {
      universalIdentifier: '03f43fb8-9cce-42e5-82ea-08274686e409',
      fieldMetadataUniversalIdentifier: TRACKED_PAGE_FIELD_IDS.isActive,
      position: 4,
      isVisible: true,
      size: 90,
    },
    {
      universalIdentifier: '23adce88-53f0-4971-9d70-61fa008dbf71',
      fieldMetadataUniversalIdentifier: TRACKED_PAGE_FIELD_IDS.lastCheckedAt,
      position: 5,
      isVisible: true,
      size: 160,
    },
  ],
  filters: [
    {
      universalIdentifier: '913550e6-5ecc-475f-b62d-f55cb45a2199',
      fieldMetadataUniversalIdentifier: TRACKED_PAGE_FIELD_IDS.checkStatus,
      operand: 'IS',
      value: ['ERROR'],
    },
  ],
  sorts: [
    {
      universalIdentifier: '51806024-8239-4c01-b441-6dcfae221bdd',
      fieldMetadataUniversalIdentifier: TRACKED_PAGE_FIELD_IDS.lastCheckedAt,
      direction: 'DESC',
    },
  ],
});
