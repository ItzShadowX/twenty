import { gql } from '@apollo/client';

export const UPDATE_EMAIL_GROUP_CHANNEL = gql`
  mutation UpdateEmailGroupChannel($input: UpdateEmailGroupChannelInput!) {
    updateEmailGroupChannel(input: $input) {
      id
      displayName
      isSyncEnabled
      syncStatus
      syncStage
      connectedAccount {
        id
        handle
        provider
        authFailedAt
        connectionParameters {
          IMAP {
            host
            port
            connectionSecurity
            username
          }
          SMTP {
            host
            port
            connectionSecurity
            username
          }
          CALDAV {
            host
            port
            connectionSecurity
            username
          }
        }
      }
    }
  }
`;
