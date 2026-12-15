import { gql } from '@apollo/client';

import { createApolloCache } from '@/apollo/utils/createApolloCache';

const TOTAL_COUNT_QUERY = gql`
  query AggregatePeople($filter: PersonFilterInput) {
    people(filter: $filter) {
      totalCount
    }
  }
`;

const EMPTY_PHONES_QUERY = gql`
  query AggregatePeople($filter: PersonFilterInput) {
    people(filter: $filter) {
      percentageEmptyPhones
    }
  }
`;

const FIND_MANY_QUERY = gql`
  query FindManyPeople($filter: PersonFilterInput) {
    people(filter: $filter) {
      edges {
        node {
          id
        }
      }
    }
  }
`;

const buildEdge = (id: string) => ({
  __typename: 'PersonEdge',
  node: { __typename: 'Person', id },
});

describe('createApolloCache', () => {
  it('should keep the fields of every query sharing a connection', () => {
    const cache = createApolloCache();
    const variables = { filter: {} };

    cache.writeQuery({
      query: TOTAL_COUNT_QUERY,
      variables,
      data: { people: { __typename: 'PersonConnection', totalCount: 42 } },
    });
    cache.writeQuery({
      query: EMPTY_PHONES_QUERY,
      variables,
      data: {
        people: { __typename: 'PersonConnection', percentageEmptyPhones: 0.5 },
      },
    });

    expect(cache.readQuery({ query: TOTAL_COUNT_QUERY, variables })).toEqual({
      people: { __typename: 'PersonConnection', totalCount: 42 },
    });
    expect(cache.readQuery({ query: EMPTY_PHONES_QUERY, variables })).toEqual({
      people: { __typename: 'PersonConnection', percentageEmptyPhones: 0.5 },
    });
  });

  it('should replace connection edges instead of appending them', () => {
    const cache = createApolloCache();
    const variables = { filter: {} };

    cache.writeQuery({
      query: FIND_MANY_QUERY,
      variables,
      data: {
        people: {
          __typename: 'PersonConnection',
          edges: [buildEdge('person-1'), buildEdge('person-2')],
        },
      },
    });
    cache.writeQuery({
      query: FIND_MANY_QUERY,
      variables,
      data: {
        people: {
          __typename: 'PersonConnection',
          edges: [buildEdge('person-2')],
        },
      },
    });

    expect(
      cache
        .readQuery<{ people: { edges: { node: { id: string } }[] } }>({
          query: FIND_MANY_QUERY,
          variables,
        })
        ?.people.edges.map(({ node }) => node.id),
    ).toEqual(['person-2']);
  });
});
