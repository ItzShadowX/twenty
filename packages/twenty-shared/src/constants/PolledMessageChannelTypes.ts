import { MessageChannelType } from '../types/MessageChannelType';

// Cron-polled message channel types: personal email channels and workspace-owned IMAP email channels.
// Channels without IMAP configured have isSyncEnabled = false and are skipped by polling crons.
export const POLLED_MESSAGE_CHANNEL_TYPES = [
  MessageChannelType.EMAIL,
  MessageChannelType.EMAIL_GROUP,
] as const;
