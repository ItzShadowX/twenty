import { isObject } from '@sniptt/guards';
import { CoreApiClient } from 'twenty-client-sdk/core';

type CompanyEdge = { node: { id: string } };

export type CompanySelectionFilter = Record<string, unknown>;

export type CompanySelection =
  | { companyIds: string[] }
  | { filter: CompanySelectionFilter };

const PAGE_SIZE = 100;

const readCompanyIds = (value: unknown): string[] =>
  Array.isArray(value)
    ? [
        ...new Set(
          value.filter(
            (item): item is string =>
              typeof item === 'string' && item.trim().length > 0,
          ),
        ),
      ]
    : [];

// Under Select all the front end sends the view's filter instead of record ids.
export const readCompanySelection = (
  params: Record<string, unknown>,
): CompanySelection | null => {
  const companyIds = readCompanyIds(params.companyIds);

  if (companyIds.length > 0) {
    return { companyIds };
  }

  return isObject(params.selectionFilter)
    ? { filter: params.selectionFilter as CompanySelectionFilter }
    : null;
};

export const countCompanies = async (
  filter: CompanySelectionFilter,
): Promise<number> => {
  const { companies } = await new CoreApiClient().query({
    companies: {
      __args: {
        filter: filter as never,
        first: 1,
      },
      totalCount: true,
    },
  });

  return companies?.totalCount ?? 0;
};

export const listCompanyIdsPage = async (
  filter: CompanySelectionFilter,
  after?: string,
): Promise<{ companyIds: string[]; nextCursor?: string }> => {
  const { companies } = await new CoreApiClient().query({
    companies: {
      __args: {
        filter: filter as never,
        first: PAGE_SIZE,
        ...(after ? { after } : {}),
      },
      edges: { node: { id: true } },
      pageInfo: { hasNextPage: true, endCursor: true },
    },
  });

  return {
    companyIds: (companies?.edges ?? []).map(
      (edge: CompanyEdge) => edge.node.id,
    ),
    nextCursor:
      companies?.pageInfo.hasNextPage && companies.pageInfo.endCursor
        ? companies.pageInfo.endCursor
        : undefined,
  };
};
