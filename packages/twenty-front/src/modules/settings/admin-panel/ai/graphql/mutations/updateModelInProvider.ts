import { gql } from '@apollo/client';

export const UPDATE_MODEL_IN_PROVIDER = gql`
  mutation UpdateModelInProvider(
    $providerName: String!
    $modelName: String!
    $modelConfig: JSON!
  ) {
    updateModelInProvider(
      providerName: $providerName
      modelName: $modelName
      modelConfig: $modelConfig
    )
  }
`;
