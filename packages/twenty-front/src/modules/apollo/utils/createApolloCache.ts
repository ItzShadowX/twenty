import { InMemoryCache } from '@apollo/client';

const RECORD_CONNECTION_SUPERTYPE = 'RecordConnection';

export const createApolloCache = () =>
  new InMemoryCache({
    // Connections have no id, so without merging, queries selecting different
    // fields under the same arguments (aggregates, counts) evict each other's data.
    possibleTypes: {
      [RECORD_CONNECTION_SUPERTYPE]: ['^[A-Za-z0-9_]+Connection$'],
    },
    typePolicies: {
      [RECORD_CONNECTION_SUPERTYPE]: {
        merge: true,
      },
      RemoteTable: {
        keyFields: ['name'],
      },
    },
  });
