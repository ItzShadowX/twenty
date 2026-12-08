import { msg } from '@lingui/core/macro';
import { FieldMetadataType } from 'twenty-shared/types';

import { type FlatFieldMetadata } from 'src/engine/metadata-modules/flat-field-metadata/types/flat-field-metadata.type';
import { PLATFORM_WRITTEN_DISABLED_FIELD_PERMISSION_ACTIONS } from 'src/engine/workspace-manager/twenty-standard-application/constants/standard-disabled-field-permission-actions.constant';
import { type AllStandardObjectFieldName } from 'src/engine/workspace-manager/twenty-standard-application/types/all-standard-object-field-name.type';
import {
  type CreateStandardFieldArgs,
  createStandardFieldFlatMetadata,
} from 'src/engine/workspace-manager/twenty-standard-application/utils/field-metadata/create-standard-field-flat-metadata.util';
import { i18nLabel } from 'src/engine/workspace-manager/twenty-standard-application/utils/i18n-label.util';

export const buildCampaignEnrollmentStandardFlatFieldMetadatas = (
  args: Omit<
    CreateStandardFieldArgs<'campaignEnrollment', FieldMetadataType>,
    'context'
  >,
): Record<
  AllStandardObjectFieldName<'campaignEnrollment'>,
  FlatFieldMetadata
> => ({
  id: {
    ...createStandardFieldFlatMetadata({
      ...args,
      context: {
        fieldName: 'id',
        type: FieldMetadataType.UUID,
        label: i18nLabel(
          msg({ message: 'ID', context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({ message: 'ID', context: 'fieldMetadata.description' }),
        ),
        icon: 'IconId',
        isSystem: true,
        isUIEditable: false,
        isNullable: false,
        defaultValue: 'uuid',
      },
    }),
    disabledFieldPermissionActions:
      PLATFORM_WRITTEN_DISABLED_FIELD_PERMISSION_ACTIONS,
    isAuditLogged: false,
  },
  campaignId: {
    ...createStandardFieldFlatMetadata({
      ...args,
      context: {
        fieldName: 'campaignId',
        type: FieldMetadataType.UUID,
        label: i18nLabel(
          msg({ message: 'Campaign ID', context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: 'Campaign ID',
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconSpeakerphone',
        isSystem: true,
        isUIEditable: false,
        isNullable: false,
      },
    }),
    disabledFieldPermissionActions:
      PLATFORM_WRITTEN_DISABLED_FIELD_PERMISSION_ACTIONS,
    isAuditLogged: false,
  },
  personId: {
    ...createStandardFieldFlatMetadata({
      ...args,
      context: {
        fieldName: 'personId',
        type: FieldMetadataType.UUID,
        label: i18nLabel(
          msg({ message: 'Person ID', context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({ message: 'Person ID', context: 'fieldMetadata.description' }),
        ),
        icon: 'IconUser',
        isSystem: true,
        isUIEditable: false,
        isNullable: false,
      },
    }),
    disabledFieldPermissionActions:
      PLATFORM_WRITTEN_DISABLED_FIELD_PERMISSION_ACTIONS,
    isAuditLogged: false,
  },
  sequenceVersionNumber: {
    ...createStandardFieldFlatMetadata({
      ...args,
      context: {
        fieldName: 'sequenceVersionNumber',
        type: FieldMetadataType.NUMBER,
        label: i18nLabel(
          msg({
            message: 'Sequence Version',
            context: 'fieldMetadata.label',
          }),
        ),
        description: i18nLabel(
          msg({
            message: 'Sequence Version',
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconNumbers',
        isSystem: true,
        isUIEditable: false,
        isNullable: false,
        defaultValue: 1,
      },
    }),
    disabledFieldPermissionActions:
      PLATFORM_WRITTEN_DISABLED_FIELD_PERMISSION_ACTIONS,
    isAuditLogged: false,
  },
  status: {
    ...createStandardFieldFlatMetadata({
      ...args,
      context: {
        fieldName: 'status',
        type: FieldMetadataType.TEXT,
        label: i18nLabel(
          msg({ message: 'Status', context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({ message: 'Status', context: 'fieldMetadata.description' }),
        ),
        icon: 'IconStatusChange',
        isSystem: true,
        isUIEditable: false,
        isNullable: false,
        defaultValue: "'ENROLLED'",
      },
    }),
    disabledFieldPermissionActions:
      PLATFORM_WRITTEN_DISABLED_FIELD_PERMISSION_ACTIONS,
    isAuditLogged: false,
  },
  currentStepId: {
    ...createStandardFieldFlatMetadata({
      ...args,
      context: {
        fieldName: 'currentStepId',
        type: FieldMetadataType.TEXT,
        label: i18nLabel(
          msg({ message: 'Current Step ID', context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: 'Current Step ID',
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconSettingsAutomation',
        isSystem: true,
        isUIEditable: false,
        isNullable: true,
      },
    }),
    disabledFieldPermissionActions:
      PLATFORM_WRITTEN_DISABLED_FIELD_PERMISSION_ACTIONS,
    isAuditLogged: false,
  },
  currentStepPhase: {
    ...createStandardFieldFlatMetadata({
      ...args,
      context: {
        fieldName: 'currentStepPhase',
        type: FieldMetadataType.TEXT,
        label: i18nLabel(
          msg({
            message: 'Current Step Phase',
            context: 'fieldMetadata.label',
          }),
        ),
        description: i18nLabel(
          msg({
            message: 'Current Step Phase',
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconProgress',
        isSystem: true,
        isUIEditable: false,
        isNullable: true,
      },
    }),
    disabledFieldPermissionActions:
      PLATFORM_WRITTEN_DISABLED_FIELD_PERMISSION_ACTIONS,
    isAuditLogged: false,
  },
  nextExecutionAt: {
    ...createStandardFieldFlatMetadata({
      ...args,
      context: {
        fieldName: 'nextExecutionAt',
        type: FieldMetadataType.DATE_TIME,
        label: i18nLabel(
          msg({
            message: 'Next Execution At',
            context: 'fieldMetadata.label',
          }),
        ),
        description: i18nLabel(
          msg({
            message: 'Next Execution At',
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconClock',
        isSystem: true,
        isUIEditable: false,
        isNullable: true,
      },
    }),
    disabledFieldPermissionActions:
      PLATFORM_WRITTEN_DISABLED_FIELD_PERMISSION_ACTIONS,
    isAuditLogged: false,
  },
  enrolledAt: {
    ...createStandardFieldFlatMetadata({
      ...args,
      context: {
        fieldName: 'enrolledAt',
        type: FieldMetadataType.DATE_TIME,
        label: i18nLabel(
          msg({ message: 'Enrolled At', context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: 'Enrolled At',
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconCalendar',
        isSystem: true,
        isUIEditable: false,
        isNullable: false,
        defaultValue: 'now',
      },
    }),
    disabledFieldPermissionActions:
      PLATFORM_WRITTEN_DISABLED_FIELD_PERMISSION_ACTIONS,
    isAuditLogged: false,
  },
  completedAt: {
    ...createStandardFieldFlatMetadata({
      ...args,
      context: {
        fieldName: 'completedAt',
        type: FieldMetadataType.DATE_TIME,
        label: i18nLabel(
          msg({ message: 'Completed At', context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: 'Completed At',
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconCheck',
        isSystem: true,
        isUIEditable: false,
        isNullable: true,
      },
    }),
    disabledFieldPermissionActions:
      PLATFORM_WRITTEN_DISABLED_FIELD_PERMISSION_ACTIONS,
    isAuditLogged: false,
  },
  exitReason: {
    ...createStandardFieldFlatMetadata({
      ...args,
      context: {
        fieldName: 'exitReason',
        type: FieldMetadataType.TEXT,
        label: i18nLabel(
          msg({ message: 'Exit Reason', context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: 'Exit Reason',
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconLogout',
        isSystem: true,
        isUIEditable: false,
        isNullable: true,
      },
    }),
    disabledFieldPermissionActions:
      PLATFORM_WRITTEN_DISABLED_FIELD_PERMISSION_ACTIONS,
    isAuditLogged: false,
  },
  repliedAt: {
    ...createStandardFieldFlatMetadata({
      ...args,
      context: {
        fieldName: 'repliedAt',
        type: FieldMetadataType.DATE_TIME,
        label: i18nLabel(
          msg({ message: 'Replied At', context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({ message: 'Replied At', context: 'fieldMetadata.description' }),
        ),
        icon: 'IconArrowBackUp',
        isSystem: true,
        isUIEditable: false,
        isNullable: true,
      },
    }),
    disabledFieldPermissionActions:
      PLATFORM_WRITTEN_DISABLED_FIELD_PERMISSION_ACTIONS,
    isAuditLogged: false,
  },
  pausedPriorStatus: {
    ...createStandardFieldFlatMetadata({
      ...args,
      context: {
        fieldName: 'pausedPriorStatus',
        type: FieldMetadataType.TEXT,
        label: i18nLabel(
          msg({
            message: 'Paused Prior Status',
            context: 'fieldMetadata.label',
          }),
        ),
        description: i18nLabel(
          msg({
            message: 'Paused Prior Status',
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconPlayerPause',
        isSystem: true,
        isUIEditable: false,
        isNullable: true,
      },
    }),
    disabledFieldPermissionActions:
      PLATFORM_WRITTEN_DISABLED_FIELD_PERMISSION_ACTIONS,
    isAuditLogged: false,
  },
  context: {
    ...createStandardFieldFlatMetadata({
      ...args,
      context: {
        fieldName: 'context',
        type: FieldMetadataType.RAW_JSON,
        label: i18nLabel(
          msg({ message: 'Context', context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({ message: 'Context', context: 'fieldMetadata.description' }),
        ),
        icon: 'IconBraces',
        isSystem: true,
        isUIEditable: false,
        isNullable: true,
      },
    }),
    disabledFieldPermissionActions:
      PLATFORM_WRITTEN_DISABLED_FIELD_PERMISSION_ACTIONS,
    isAuditLogged: false,
  },
  stepHistory: {
    ...createStandardFieldFlatMetadata({
      ...args,
      context: {
        fieldName: 'stepHistory',
        type: FieldMetadataType.RAW_JSON,
        label: i18nLabel(
          msg({ message: 'Step History', context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: 'Step History',
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconHistory',
        isSystem: true,
        isUIEditable: false,
        isNullable: true,
      },
    }),
    disabledFieldPermissionActions:
      PLATFORM_WRITTEN_DISABLED_FIELD_PERMISSION_ACTIONS,
    isAuditLogged: false,
  },
  createdAt: {
    ...createStandardFieldFlatMetadata({
      ...args,
      context: {
        fieldName: 'createdAt',
        type: FieldMetadataType.DATE_TIME,
        label: i18nLabel(
          msg({ message: 'Created At', context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({ message: 'Created At', context: 'fieldMetadata.description' }),
        ),
        icon: 'IconCalendar',
        isSystem: true,
        isUIEditable: false,
        isNullable: false,
        defaultValue: 'now',
      },
    }),
    disabledFieldPermissionActions:
      PLATFORM_WRITTEN_DISABLED_FIELD_PERMISSION_ACTIONS,
    isAuditLogged: false,
  },
  updatedAt: {
    ...createStandardFieldFlatMetadata({
      ...args,
      context: {
        fieldName: 'updatedAt',
        type: FieldMetadataType.DATE_TIME,
        label: i18nLabel(
          msg({ message: 'Updated At', context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({ message: 'Updated At', context: 'fieldMetadata.description' }),
        ),
        icon: 'IconCalendar',
        isSystem: true,
        isUIEditable: false,
        isNullable: false,
        defaultValue: 'now',
      },
    }),
    disabledFieldPermissionActions:
      PLATFORM_WRITTEN_DISABLED_FIELD_PERMISSION_ACTIONS,
    isAuditLogged: false,
  },
  deletedAt: {
    ...createStandardFieldFlatMetadata({
      ...args,
      context: {
        fieldName: 'deletedAt',
        type: FieldMetadataType.DATE_TIME,
        label: i18nLabel(
          msg({ message: 'Deleted At', context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({ message: 'Deleted At', context: 'fieldMetadata.description' }),
        ),
        icon: 'IconCalendar',
        isSystem: true,
        isUIEditable: false,
        isNullable: true,
      },
    }),
    disabledFieldPermissionActions:
      PLATFORM_WRITTEN_DISABLED_FIELD_PERMISSION_ACTIONS,
    isAuditLogged: false,
  },
});
