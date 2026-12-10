import { defineView } from 'twenty-sdk/define';

import {
  TRACKED_PAGE_FIELD_IDS,
  TRACKED_PAGE_OBJECT_ID,
  VIEW_AND_NAV_IDS,
} from 'src/constants/universal-identifiers';

export default defineView({
  universalIdentifier: VIEW_AND_NAV_IDS.trackedPagesView,
  name: 'All Tracked Pages',
  objectUniversalIdentifier: TRACKED_PAGE_OBJECT_ID,
  icon: 'IconEye',
  position: 0,
  fields: [
    {
      universalIdentifier: VIEW_AND_NAV_IDS.trackedPagesViewFieldName,
      fieldMetadataUniversalIdentifier: TRACKED_PAGE_FIELD_IDS.name,
      position: 0,
      isVisible: true,
      size: 240,
    },
    {
      universalIdentifier: VIEW_AND_NAV_IDS.trackedPagesViewFieldType,
      fieldMetadataUniversalIdentifier: TRACKED_PAGE_FIELD_IDS.pageType,
      position: 1,
      isVisible: true,
      size: 120,
    },
    {
      universalIdentifier: VIEW_AND_NAV_IDS.trackedPagesViewFieldCompany,
      fieldMetadataUniversalIdentifier: TRACKED_PAGE_FIELD_IDS.company,
      position: 2,
      isVisible: true,
      size: 180,
    },
    {
      universalIdentifier: VIEW_AND_NAV_IDS.trackedPagesViewFieldUrl,
      fieldMetadataUniversalIdentifier: TRACKED_PAGE_FIELD_IDS.url,
      position: 3,
      isVisible: true,
      size: 260,
    },
    {
      universalIdentifier: VIEW_AND_NAV_IDS.trackedPagesViewFieldActive,
      fieldMetadataUniversalIdentifier: TRACKED_PAGE_FIELD_IDS.isActive,
      position: 4,
      isVisible: true,
      size: 90,
    },
    {
      universalIdentifier: VIEW_AND_NAV_IDS.trackedPagesViewFieldCheckStatus,
      fieldMetadataUniversalIdentifier: TRACKED_PAGE_FIELD_IDS.checkStatus,
      position: 5,
      isVisible: true,
      size: 120,
    },
    {
      universalIdentifier: VIEW_AND_NAV_IDS.trackedPagesViewFieldLastChangedAt,
      fieldMetadataUniversalIdentifier: TRACKED_PAGE_FIELD_IDS.lastChangedAt,
      position: 6,
      isVisible: true,
      size: 160,
    },
  ],
});
