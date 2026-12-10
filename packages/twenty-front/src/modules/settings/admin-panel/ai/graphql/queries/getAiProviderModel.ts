import { gql } from '@apollo/client';

export const GET_AI_PROVIDER_MODEL = gql`
  query GetAiProviderModel($providerName: String!, $modelName: String!) {
    getAiProviderModel(providerName: $providerName, modelName: $modelName)
  }
`;
