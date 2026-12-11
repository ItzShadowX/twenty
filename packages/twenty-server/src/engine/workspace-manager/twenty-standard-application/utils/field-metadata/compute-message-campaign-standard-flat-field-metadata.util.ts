import { msg } from '@lingui/core/macro';
import { i18nLabel } from 'src/engine/workspace-manager/twenty-standard-application/utils/i18n-label.util';
import {
  DateDisplayFormat,
  FieldMetadataType,
  NumberDataType,
  RelationOnDeleteAction,
  RelationType,
} from 'twenty-shared/types';

import { type FlatFieldMetadata } from 'src/engine/metadata-modules/flat-field-metadata/types/flat-field-metadata.type';
import { type AllStandardObjectFieldName } from 'src/engine/workspace-manager/twenty-standard-application/types/all-standard-object-field-name.type';
import {
  type CreateStandardFieldArgs,
  createStandardFieldFlatMetadata,
} from 'src/engine/workspace-manager/twenty-standard-application/utils/field-metadata/create-standard-field-flat-metadata.util';
import { createStandardRelationFieldFlatMetadata } from 'src/engine/workspace-manager/twenty-standard-application/utils/field-metadata/create-standard-relation-field-flat-metadata.util';
export const buildMessageCampaignStandardFlatFieldMetadatas = ({
  now,
  objectName,
  workspaceId,
  standardObjectMetadataRelatedEntityIds,
  dependencyFlatEntityMaps,
  twentyStandardApplicationId,
}: Omit<
  CreateStandardFieldArgs<'messageCampaign', FieldMetadataType>,
  'context'
>): Record<
  AllStandardObjectFieldName<'messageCampaign'>,
  FlatFieldMetadata
> => {
  const base = {
    standardObjectMetadataRelatedEntityIds,
    dependencyFlatEntityMaps,
    twentyStandardApplicationId,
    now,
    objectName,
    workspaceId,
  };

  return {
    id: createStandardFieldFlatMetadata({
      ...base,
      context: {
        fieldName: 'id',
        type: FieldMetadataType.UUID,
        label: i18nLabel(
          msg({ message: `ID`, context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({ message: `ID`, context: 'fieldMetadata.description' }),
        ),
        icon: 'Icon123',
        isSystem: true,
        isNullable: false,
        isUIEditable: false,
        defaultValue: 'uuid',
      },
    }),
    createdAt: createStandardFieldFlatMetadata({
      ...base,
      context: {
        fieldName: 'createdAt',
        type: FieldMetadataType.DATE_TIME,
        label: i18nLabel(
          msg({ message: `Creation date`, context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: `Creation date`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconCalendar',
        isSystem: true,
        isNullable: false,
        isUIEditable: false,
        defaultValue: 'now',
        settings: { displayFormat: DateDisplayFormat.RELATIVE },
      },
    }),
    updatedAt: createStandardFieldFlatMetadata({
      ...base,
      context: {
        fieldName: 'updatedAt',
        type: FieldMetadataType.DATE_TIME,
        label: i18nLabel(
          msg({ message: `Last update`, context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: `Last time the record was changed`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconCalendarClock',
        isSystem: true,
        isNullable: false,
        isUIEditable: false,
        defaultValue: 'now',
        settings: { displayFormat: DateDisplayFormat.RELATIVE },
      },
    }),
    deletedAt: createStandardFieldFlatMetadata({
      ...base,
      context: {
        fieldName: 'deletedAt',
        type: FieldMetadataType.DATE_TIME,
        label: i18nLabel(
          msg({ message: `Deleted at`, context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: `Date when the record was deleted`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconCalendarMinus',
        isSystem: true,
        isNullable: true,
        isUIEditable: false,
        settings: { displayFormat: DateDisplayFormat.RELATIVE },
      },
    }),
    createdBy: createStandardFieldFlatMetadata({
      ...base,
      context: {
        fieldName: 'createdBy',
        type: FieldMetadataType.ACTOR,
        label: i18nLabel(
          msg({ message: `Created by`, context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: `The creator of the record`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconCreativeCommonsSa',
        isSystem: true,
        isUIEditable: false,
        isNullable: false,
        defaultValue: {
          source: "'MANUAL'",
          name: "'System'",
          workspaceMemberId: null,
        },
      },
    }),
    updatedBy: createStandardFieldFlatMetadata({
      ...base,
      context: {
        fieldName: 'updatedBy',
        type: FieldMetadataType.ACTOR,
        label: i18nLabel(
          msg({ message: `Updated by`, context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: `The workspace member who last updated the record`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconUserCircle',
        isSystem: true,
        isUIEditable: false,
        isNullable: false,
        defaultValue: {
          source: "'MANUAL'",
          name: "'System'",
          workspaceMemberId: null,
        },
      },
    }),
    position: createStandardFieldFlatMetadata({
      ...base,
      context: {
        fieldName: 'position',
        type: FieldMetadataType.POSITION,
        label: i18nLabel(
          msg({ message: `Position`, context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: `Email campaign record position`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconHierarchy2',
        isSystem: true,
        isNullable: false,
        defaultValue: 0,
      },
    }),
    searchVector: createStandardFieldFlatMetadata({
      ...base,
      context: {
        fieldName: 'searchVector',
        type: FieldMetadataType.TS_VECTOR,
        label: i18nLabel(
          msg({ message: `Search vector`, context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: `Field used for full-text search`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconSend',
        isSystem: true,
        isNullable: true,
      },
    }),
    name: createStandardFieldFlatMetadata({
      ...base,
      context: {
        fieldName: 'name',
        type: FieldMetadataType.TEXT,
        label: i18nLabel(
          msg({ message: `Name`, context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: `Internal name of the campaign`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconAbc',
        isNullable: false,
        defaultValue: "''",
      },
    }),
    subject: createStandardFieldFlatMetadata({
      ...base,
      context: {
        fieldName: 'subject',
        type: FieldMetadataType.TEXT,
        label: i18nLabel(
          msg({ message: `Subject`, context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: `Email subject line`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconMail',
        isNullable: true,
        isUIEditable: false,
      },
    }),
    bodyTemplate: createStandardFieldFlatMetadata({
      ...base,
      context: {
        fieldName: 'bodyTemplate',
        type: FieldMetadataType.TEXT,
        label: i18nLabel(
          msg({ message: `Body`, context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: `Email body sent to recipients`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconFileText',
        isNullable: true,
        isUIEditable: false,
      },
    }),
    fromAddress: createStandardFieldFlatMetadata({
      ...base,
      context: {
        fieldName: 'fromAddress',
        type: FieldMetadataType.EMAILS,
        label: i18nLabel(
          msg({ message: `From address`, context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: `Sender address for the campaign`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconAt',
        isNullable: true,
        isUIEditable: false,
        settings: {
          maxNumberOfValues: 1,
        },
      },
    }),
    status: createStandardFieldFlatMetadata({
      ...base,
      context: {
        fieldName: 'status',
        type: FieldMetadataType.SELECT,
        label: i18nLabel(
          msg({ message: `Status`, context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: `Campaign lifecycle status`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconProgress',
        isNullable: false,
        isUIEditable: false,
        defaultValue: "'DRAFT'",
        options: [
          {
            id: '2bebe786-69e0-4673-8781-a85588b77c44',
            value: 'DRAFT',
            label: i18nLabel(
              msg({ message: `Draft`, context: 'fieldMetadata.label' }),
            ),
            position: 0,
            color: 'gray',
          },
          {
            id: 'dba0c513-d1dc-4c6a-980a-40795bdb0759',
            value: 'SCHEDULED',
            label: i18nLabel(
              msg({ message: `Scheduled`, context: 'fieldMetadata.label' }),
            ),
            position: 1,
            color: 'blue',
          },
          {
            id: '575b9ed5-1123-480c-9821-c73410841347',
            value: 'SENDING',
            label: i18nLabel(
              msg({ message: `Sending`, context: 'fieldMetadata.label' }),
            ),
            position: 2,
            color: 'yellow',
          },
          {
            id: '0c311eae-0892-4319-84e6-b30e921dc01a',
            value: 'SENT',
            label: i18nLabel(
              msg({ message: `Sent`, context: 'fieldMetadata.label' }),
            ),
            position: 3,
            color: 'green',
          },
          {
            id: 'c309536c-ceb7-4510-8481-c2cbd88ffe96',
            value: 'SENT_WITH_ERRORS',
            label: i18nLabel(
              msg({
                message: `Sent with errors`,
                context: 'fieldMetadata.label',
              }),
            ),
            position: 4,
            color: 'orange',
          },
          {
            id: '3f0d9c41-6a52-4e88-9b74-5c2ad83f1e60',
            value: 'CANCELED',
            label: i18nLabel(
              msg({ message: `Canceled`, context: 'fieldMetadata.label' }),
            ),
            position: 5,
            color: 'red',
          },
          {
            id: '450555de-40e6-4679-8d3f-db0e6ef88e70',
            value: 'ACTIVE',
            label: i18nLabel(
              msg({ message: `Active`, context: 'fieldMetadata.label' }),
            ),
            position: 6,
            color: 'blue',
          },
          {
            id: '6501f6b0-db94-43f4-996c-78296b301cf0',
            value: 'PAUSED',
            label: i18nLabel(
              msg({ message: `Paused`, context: 'fieldMetadata.label' }),
            ),
            position: 7,
            color: 'amber',
          },
          {
            id: '62a3bc41-0148-49bb-bd19-d1b79bea6be1',
            value: 'COMPLETED',
            label: i18nLabel(
              msg({ message: `Completed`, context: 'fieldMetadata.label' }),
            ),
            position: 8,
            color: 'green',
          },
        ],
      },
    }),
    scheduledAt: createStandardFieldFlatMetadata({
      ...base,
      context: {
        fieldName: 'scheduledAt',
        type: FieldMetadataType.DATE_TIME,
        label: i18nLabel(
          msg({ message: `Scheduled at`, context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: `When the campaign is due to start sending`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconCalendarClock',
        isNullable: true,
        isUIEditable: false,
      },
    }),
    sentAt: createStandardFieldFlatMetadata({
      ...base,
      context: {
        fieldName: 'sentAt',
        type: FieldMetadataType.DATE_TIME,
        label: i18nLabel(
          msg({ message: `Sent at`, context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: `When the campaign finished sending`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconSend',
        isNullable: true,
        isUIEditable: false,
        settings: { displayFormat: DateDisplayFormat.RELATIVE },
      },
    }),
    sentCount: createStandardFieldFlatMetadata({
      ...base,
      context: {
        fieldName: 'sentCount',
        type: FieldMetadataType.NUMBER,
        label: i18nLabel(
          msg({ message: `Sent`, context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: `Number of emails sent`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconMailFast',
        isNullable: false,
        isUIEditable: false,
        defaultValue: 0,
      },
    }),
    deliveredCount: createStandardFieldFlatMetadata({
      ...base,
      context: {
        fieldName: 'deliveredCount',
        type: FieldMetadataType.NUMBER,
        label: i18nLabel(
          msg({ message: `Delivered`, context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: `Number of emails confirmed delivered`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconMailCheck',
        isNullable: false,
        isUIEditable: false,
        defaultValue: 0,
      },
    }),
    failedCount: createStandardFieldFlatMetadata({
      ...base,
      context: {
        fieldName: 'failedCount',
        type: FieldMetadataType.NUMBER,
        label: i18nLabel(
          msg({ message: `Failed`, context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: `Number of emails that failed to send`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconMailX',
        isNullable: false,
        isUIEditable: false,
        defaultValue: 0,
      },
    }),
    bouncedCount: createStandardFieldFlatMetadata({
      ...base,
      context: {
        fieldName: 'bouncedCount',
        type: FieldMetadataType.NUMBER,
        label: i18nLabel(
          msg({ message: `Bounced`, context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: `Number of emails that bounced`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconMailOff',
        isNullable: false,
        isUIEditable: false,
        defaultValue: 0,
      },
    }),
    complainedCount: createStandardFieldFlatMetadata({
      ...base,
      context: {
        fieldName: 'complainedCount',
        type: FieldMetadataType.NUMBER,
        label: i18nLabel(
          msg({ message: `Complaints`, context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: `Number of spam complaints received`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconMoodSad',
        isNullable: false,
        isUIEditable: false,
        defaultValue: 0,
      },
    }),
    skippedCount: createStandardFieldFlatMetadata({
      ...base,
      context: {
        fieldName: 'skippedCount',
        type: FieldMetadataType.NUMBER,
        label: i18nLabel(
          msg({ message: `Skipped`, context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: `Number of recipients skipped without being emailed`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconMailOff',
        isNullable: false,
        isUIEditable: false,
        defaultValue: 0,
      },
    }),
    uniqueClickCount: createStandardFieldFlatMetadata({
      ...base,
      context: {
        fieldName: 'uniqueClickCount',
        type: FieldMetadataType.NUMBER,
        label: i18nLabel(
          msg({ message: `Unique clicks`, context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: `Number of recipients who clicked a tracked link`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconClick',
        isNullable: false,
        isUIEditable: false,
        defaultValue: 0,
      },
    }),
    clickRate: createStandardFieldFlatMetadata({
      ...base,
      context: {
        fieldName: 'clickRate',
        type: FieldMetadataType.NUMBER,
        label: i18nLabel(
          msg({ message: `Click rate`, context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: `Share of delivered recipients who clicked a tracked link`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconClick',
        isNullable: false,
        isUIEditable: false,
        defaultValue: 0,
        settings: {
          dataType: NumberDataType.FLOAT,
          decimals: 1,
          type: 'percentage',
        },
      },
    }),
    uniqueOpenCount: createStandardFieldFlatMetadata({
      ...base,
      context: {
        fieldName: 'uniqueOpenCount',
        type: FieldMetadataType.NUMBER,
        label: i18nLabel(
          msg({ message: `Unique opens`, context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: `Number of recipients who opened the email`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconEye',
        isNullable: false,
        isUIEditable: false,
        defaultValue: 0,
      },
    }),
    openRate: createStandardFieldFlatMetadata({
      ...base,
      context: {
        fieldName: 'openRate',
        type: FieldMetadataType.NUMBER,
        label: i18nLabel(
          msg({ message: `Open rate`, context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: `Share of delivered recipients who opened the email, excluding Apple Mail privacy opens`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconEye',
        isNullable: false,
        isUIEditable: false,
        defaultValue: 0,
        settings: {
          dataType: NumberDataType.FLOAT,
          decimals: 1,
          type: 'percentage',
        },
      },
    }),
    unsubscribeTopicId: createStandardFieldFlatMetadata({
      ...base,
      context: {
        fieldName: 'unsubscribeTopicId',
        type: FieldMetadataType.UUID,
        label: i18nLabel(
          msg({
            message: `Unsubscribe topic id`,
            context: 'fieldMetadata.label',
          }),
        ),
        description: i18nLabel(
          msg({
            message: `The unsubscribe topic this campaign was sent under`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconMailbox',
        isNullable: true,
        isUIEditable: false,
      },
    }),
    mode: createStandardFieldFlatMetadata({
      ...base,
      context: {
        fieldName: 'mode',
        type: FieldMetadataType.SELECT,
        label: i18nLabel(
          msg({ message: `Mode`, context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: `Campaign authoring and execution mode`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconSettingsAutomation',
        isNullable: false,
        isUIEditable: false,
        defaultValue: "'SEQUENCE'",
        options: [
          {
            id: '250c3860-2e46-404a-94b3-db238308468d',
            value: 'SINGLE_MESSAGE',
            label: i18nLabel(
              msg({
                message: `Single message`,
                context: 'fieldMetadata.label',
              }),
            ),
            position: 0,
            color: 'gray',
          },
          {
            id: '0227ef02-3d9a-45fc-aa02-02536930a9ef',
            value: 'SEQUENCE',
            label: i18nLabel(
              msg({ message: `Sequence`, context: 'fieldMetadata.label' }),
            ),
            position: 1,
            color: 'blue',
          },
        ],
      },
    }),
    coreWorkflowId: createStandardFieldFlatMetadata({
      ...base,
      context: {
        fieldName: 'coreWorkflowId',
        type: FieldMetadataType.UUID,
        label: i18nLabel(
          msg({ message: `Workflow ID`, context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: `Backing core workflow backing this campaign sequence`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconSettingsAutomation',
        isNullable: true,
        isUIEditable: false,
      },
    }),
    sequenceDefinition: createStandardFieldFlatMetadata({
      ...base,
      context: {
        fieldName: 'sequenceDefinition',
        type: FieldMetadataType.RAW_JSON,
        label: i18nLabel(
          msg({
            message: `Sequence definition`,
            context: 'fieldMetadata.label',
          }),
        ),
        description: i18nLabel(
          msg({
            message: `Multi-step campaign workflow graph`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconSettingsAutomation',
        isNullable: true,
        isUIEditable: false,
      },
    }),
    publishedSequenceDefinition: createStandardFieldFlatMetadata({
      ...base,
      context: {
        fieldName: 'publishedSequenceDefinition',
        type: FieldMetadataType.RAW_JSON,
        label: i18nLabel(
          msg({
            message: `Published sequence`,
            context: 'fieldMetadata.label',
          }),
        ),
        description: i18nLabel(
          msg({
            message: `Frozen sequence graph snapshot executed for active enrollments`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconSettingsAutomation',
        isNullable: true,
        isUIEditable: false,
      },
    }),
    sequenceVersionNumber: createStandardFieldFlatMetadata({
      ...base,
      context: {
        fieldName: 'sequenceVersionNumber',
        type: FieldMetadataType.NUMBER,
        label: i18nLabel(
          msg({
            message: `Sequence version`,
            context: 'fieldMetadata.label',
          }),
        ),
        description: i18nLabel(
          msg({
            message: `Published sequence version counter`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconNumbers',
        isNullable: false,
        isUIEditable: false,
        defaultValue: 1,
      },
    }),
    sendingSchedule: createStandardFieldFlatMetadata({
      ...base,
      context: {
        fieldName: 'sendingSchedule',
        type: FieldMetadataType.RAW_JSON,
        label: i18nLabel(
          msg({ message: `Sending schedule`, context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: `Configured sending days, hours, timezone, pacing, and exit rules`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconCalendarClock',
        isNullable: true,
        isUIEditable: false,
      },
    }),
    enrolledCount: createStandardFieldFlatMetadata({
      ...base,
      context: {
        fieldName: 'enrolledCount',
        type: FieldMetadataType.NUMBER,
        label: i18nLabel(
          msg({ message: `Enrolled`, context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: `Total recipients enrolled in the campaign`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconUsers',
        isNullable: false,
        isUIEditable: false,
        defaultValue: 0,
      },
    }),
    activeEnrollmentCount: createStandardFieldFlatMetadata({
      ...base,
      context: {
        fieldName: 'activeEnrollmentCount',
        type: FieldMetadataType.NUMBER,
        label: i18nLabel(
          msg({ message: `Active`, context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: `Recipients currently progressing through the sequence`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconProgress',
        isNullable: false,
        isUIEditable: false,
        defaultValue: 0,
      },
    }),
    completedEnrollmentCount: createStandardFieldFlatMetadata({
      ...base,
      context: {
        fieldName: 'completedEnrollmentCount',
        type: FieldMetadataType.NUMBER,
        label: i18nLabel(
          msg({ message: `Completed`, context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: `Recipients who finished the sequence`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconCheck',
        isNullable: false,
        isUIEditable: false,
        defaultValue: 0,
      },
    }),
    repliedCount: createStandardFieldFlatMetadata({
      ...base,
      context: {
        fieldName: 'repliedCount',
        type: FieldMetadataType.NUMBER,
        label: i18nLabel(
          msg({ message: `Replies`, context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: `Number of enrolled recipients who replied`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconArrowBackUp',
        isNullable: false,
        isUIEditable: false,
        defaultValue: 0,
      },
    }),
    replyRate: createStandardFieldFlatMetadata({
      ...base,
      context: {
        fieldName: 'replyRate',
        type: FieldMetadataType.NUMBER,
        label: i18nLabel(
          msg({ message: `Reply rate`, context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: `Share of enrolled recipients who replied`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconArrowBackUp',
        isNullable: false,
        isUIEditable: false,
        defaultValue: 0,
        settings: {
          dataType: NumberDataType.FLOAT,
          decimals: 1,
          type: 'percentage',
        },
      },
    }),
    unsubscribedCount: createStandardFieldFlatMetadata({
      ...base,
      context: {
        fieldName: 'unsubscribedCount',
        type: FieldMetadataType.NUMBER,
        label: i18nLabel(
          msg({ message: `Unsubscribed`, context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: `Number of recipients who unsubscribed`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconMailOff',
        isNullable: false,
        isUIEditable: false,
        defaultValue: 0,
      },
    }),
    enrollmentMode: createStandardFieldFlatMetadata({
      ...base,
      context: {
        fieldName: 'enrollmentMode',
        type: FieldMetadataType.SELECT,
        label: i18nLabel(
          msg({ message: `Enrollment`, context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: `Whether people added to the list after launch join the sequence`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconUserPlus',
        isNullable: false,
        isUIEditable: false,
        defaultValue: "'AT_LAUNCH'",
        options: [
          {
            id: '8abe3216-94b0-4e05-ad1b-99212066ca2c',
            value: 'AT_LAUNCH',
            label: i18nLabel(
              msg({ message: `At launch`, context: 'fieldMetadata.label' }),
            ),
            position: 0,
            color: 'gray',
          },
          {
            id: '5175789e-4696-424a-8347-e03cdae59ca9',
            value: 'CONTINUOUS',
            label: i18nLabel(
              msg({ message: `Continuous`, context: 'fieldMetadata.label' }),
            ),
            position: 1,
            color: 'green',
          },
        ],
      },
    }),
    listMembers: createStandardRelationFieldFlatMetadata({
      ...base,
      context: {
        type: FieldMetadataType.RELATION,
        morphId: null,
        fieldName: 'listMembers',
        label: i18nLabel(
          msg({ message: `List members`, context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: `List members whose latest campaign is this one`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconUsersGroup',
        isNullable: true,
        isUIEditable: false,
        targetObjectName: 'messageListMember',
        targetFieldName: 'lastCampaign',
        settings: {
          relationType: RelationType.ONE_TO_MANY,
        },
      },
    }),
    list: createStandardRelationFieldFlatMetadata({
      ...base,
      context: {
        type: FieldMetadataType.RELATION,
        morphId: null,
        fieldName: 'list',
        label: i18nLabel(
          msg({ message: `List`, context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: `The list this campaign was sent to`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconUsersGroup',
        isNullable: true,
        isUIEditable: false,
        targetObjectName: 'messageList',
        targetFieldName: 'campaigns',
        settings: {
          relationType: RelationType.MANY_TO_ONE,
          onDelete: RelationOnDeleteAction.SET_NULL,
          joinColumnName: 'listId',
        },
      },
    }),
    timelineActivities: createStandardRelationFieldFlatMetadata({
      ...base,
      context: {
        type: FieldMetadataType.RELATION,
        morphId: null,
        fieldName: 'timelineActivities',
        isSystemSideEffect: true,
        label: i18nLabel(
          msg({ message: `Events`, context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: `Events linked to the campaign`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconTimelineEvent',
        isNullable: true,
        targetObjectName: 'timelineActivity',
        targetFieldName: 'targetMessageCampaign',
        settings: {
          relationType: RelationType.ONE_TO_MANY,
        },
      },
    }),
    messages: createStandardRelationFieldFlatMetadata({
      ...base,
      context: {
        type: FieldMetadataType.RELATION,
        morphId: null,
        fieldName: 'messages',
        label: i18nLabel(
          msg({ message: `Messages`, context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: `Messages sent as part of this campaign`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconMessage',
        isNullable: true,
        isUIEditable: false,
        targetObjectName: 'message',
        targetFieldName: 'messageCampaign',
        settings: {
          relationType: RelationType.ONE_TO_MANY,
        },
      },
    }),
    recipients: createStandardRelationFieldFlatMetadata({
      ...base,
      context: {
        type: FieldMetadataType.RELATION,
        morphId: null,
        fieldName: 'recipients',
        label: i18nLabel(
          msg({ message: `Recipients`, context: 'fieldMetadata.label' }),
        ),
        description: i18nLabel(
          msg({
            message: `The people this campaign was sent to`,
            context: 'fieldMetadata.description',
          }),
        ),
        icon: 'IconUsers',
        isNullable: true,
        isUIEditable: false,
        targetObjectName: 'messageParticipant',
        targetFieldName: 'messageCampaign',
        settings: {
          relationType: RelationType.ONE_TO_MANY,
        },
      },
    }),
  };
};
