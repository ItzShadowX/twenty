import { type ApolloClient } from '@apollo/client';

import { useApolloCoreClient } from '@/object-metadata/hooks/useApolloCoreClient';
import { getGroupByAggregateQueryName } from '@/object-record/record-aggregate/utils/getGroupByAggregateQueryName';
import { getAggregateQueryName } from '@/object-record/utils/getAggregateQueryName';
import {
  type CoalescedRunRegistry,
  runCoalesced,
} from '@/object-record/utils/runCoalesced';
import { isDefined } from 'twenty-shared/utils';

const REFETCH_REGISTRY_BY_CLIENT = new WeakMap<
  ApolloClient,
  CoalescedRunRegistry
>();

const getRefetchRegistry = (apolloClient: ApolloClient) => {
  const existingRegistry = REFETCH_REGISTRY_BY_CLIENT.get(apolloClient);

  if (isDefined(existingRegistry)) {
    return existingRegistry;
  }

  const registry: CoalescedRunRegistry = new Map();

  REFETCH_REGISTRY_BY_CLIENT.set(apolloClient, registry);

  return registry;
};

export const useRefetchAggregateQueries = () => {
  const apolloCoreClient = useApolloCoreClient();

  const refetchAggregateQueries = ({
    objectMetadataNamePlural,
  }: {
    objectMetadataNamePlural: string;
  }) => {
    const queryName = getAggregateQueryName(objectMetadataNamePlural);

    const groupByAggregateQueryName = getGroupByAggregateQueryName({
      objectMetadataNamePlural,
    });

    // Record changes can stream in faster than aggregates compute on large tables,
    // so overlapping refetches of one object are folded into a single follow-up.
    return runCoalesced({
      registry: getRefetchRegistry(apolloCoreClient),
      key: objectMetadataNamePlural,
      run: async () => {
        await apolloCoreClient.refetchQueries({
          include: [queryName, groupByAggregateQueryName],
          // Matching by name also picks up skipped (standby) queries, such as the
          // footer cell of every table column that has no aggregate operation
          onQueryUpdated: (observableQuery) =>
            observableQuery.options.fetchPolicy !== 'standby',
        });
      },
    });
  };

  return {
    refetchAggregateQueries,
  };
};
