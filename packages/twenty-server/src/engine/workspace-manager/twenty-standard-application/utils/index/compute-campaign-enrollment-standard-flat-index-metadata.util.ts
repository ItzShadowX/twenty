import { type FlatIndexMetadata } from 'src/engine/metadata-modules/flat-index-metadata/types/flat-index-metadata.type';
import {
  type CreateStandardIndexArgs,
  createStandardIndexFlatMetadata,
} from 'src/engine/workspace-manager/twenty-standard-application/utils/index/create-standard-index-flat-metadata.util';

export const buildCampaignEnrollmentStandardFlatIndexMetadatas = (
  args: Omit<CreateStandardIndexArgs<'campaignEnrollment'>, 'context'>,
): Record<string, FlatIndexMetadata> => ({
  campaignPersonUniqueIndex: createStandardIndexFlatMetadata({
    ...args,
    context: {
      indexName: 'campaignPersonUniqueIndex',
      relatedFieldNames: ['campaignId', 'personId'],
      isUnique: true,
      indexWhereClause: null,
    },
  }),
  campaignStatusIndex: createStandardIndexFlatMetadata({
    ...args,
    context: {
      indexName: 'campaignStatusIndex',
      relatedFieldNames: ['campaignId', 'status'],
      isUnique: false,
      indexWhereClause: null,
    },
  }),
  campaignStepStatusIndex: createStandardIndexFlatMetadata({
    ...args,
    context: {
      indexName: 'campaignStepStatusIndex',
      relatedFieldNames: ['campaignId', 'currentStepId', 'status'],
      isUnique: false,
      indexWhereClause: null,
    },
  }),
  personStatusIndex: createStandardIndexFlatMetadata({
    ...args,
    context: {
      indexName: 'personStatusIndex',
      relatedFieldNames: ['personId', 'status'],
      isUnique: false,
      indexWhereClause: null,
    },
  }),
});
