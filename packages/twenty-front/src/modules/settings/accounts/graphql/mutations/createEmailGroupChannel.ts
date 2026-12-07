import { gql } from '@apollo/client';

export const CREATE_EMAIL_GROUP_CHANNEL = gql`
  mutation CreateEmailGroupChannel($input: CreateEmailGroupChannelInput!) {
    createEmailGroupChannel(input: $input) {
      messageChannel {
        id
        handle
        displayName
        visibility
        type
        isSyncEnabled
        syncStatus
        syncStage
        excludeGroupEmails
        contactAutoCreationPolicy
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
  }
`;
