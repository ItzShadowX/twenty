import { SEED_YCOMBINATOR_WORKSPACE_ID } from 'src/engine/workspace-manager/dev-seeder/core/constants/seeder-workspaces.constant';

const APPLE_COMMUNICATION_SEED_IDS = {
  linkedInConnectedAccounts: {
    TIM: '20202020-71e1-4c2a-9b3d-300000000001',
    JONY: '20202020-71e1-4c2a-9b3d-300000000002',
  },
  linkedInMessageChannels: {
    TIM: '20202020-71e1-4c2a-9b3d-400000000001',
    JONY: '20202020-71e1-4c2a-9b3d-400000000002',
  },
  rotationGroups: {
    EMAIL_OUTBOUND: '20202020-7a7e-4d1b-8c2f-500000000001',
    LINKEDIN_SDR: '20202020-7a7e-4d1b-8c2f-500000000002',
  },
  rotationGroupMembers: {
    EMAIL_SUPPORT: '20202020-7a7e-4d1b-8c2f-600000000001',
    EMAIL_CONTACT: '20202020-7a7e-4d1b-8c2f-600000000002',
    EMAIL_TIM: '20202020-7a7e-4d1b-8c2f-600000000003',
    LINKEDIN_TIM: '20202020-7a7e-4d1b-8c2f-600000000004',
    LINKEDIN_JONY: '20202020-7a7e-4d1b-8c2f-600000000005',
  },
} as const;

// Core tables have a single-column primary key, so YC needs its own IDs
const YCOMBINATOR_COMMUNICATION_SEED_IDS = {
  linkedInConnectedAccounts: {
    TIM: '30303030-71e1-4c2a-9b3d-300000000001',
    JONY: '30303030-71e1-4c2a-9b3d-300000000002',
  },
  linkedInMessageChannels: {
    TIM: '30303030-71e1-4c2a-9b3d-400000000001',
    JONY: '30303030-71e1-4c2a-9b3d-400000000002',
  },
  rotationGroups: {
    EMAIL_OUTBOUND: '30303030-7a7e-4d1b-8c2f-500000000001',
    LINKEDIN_SDR: '30303030-7a7e-4d1b-8c2f-500000000002',
  },
  rotationGroupMembers: {
    EMAIL_SUPPORT: '30303030-7a7e-4d1b-8c2f-600000000001',
    EMAIL_CONTACT: '30303030-7a7e-4d1b-8c2f-600000000002',
    EMAIL_TIM: '30303030-7a7e-4d1b-8c2f-600000000003',
    LINKEDIN_TIM: '30303030-7a7e-4d1b-8c2f-600000000004',
    LINKEDIN_JONY: '30303030-7a7e-4d1b-8c2f-600000000005',
  },
} as const;

export const getCommunicationSeedIds = (workspaceId: string) =>
  workspaceId === SEED_YCOMBINATOR_WORKSPACE_ID
    ? YCOMBINATOR_COMMUNICATION_SEED_IDS
    : APPLE_COMMUNICATION_SEED_IDS;
