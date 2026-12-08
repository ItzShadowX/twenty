import { UseFilters, UseGuards, UsePipes } from '@nestjs/common';
import { Args, Int, Mutation, Query } from '@nestjs/graphql';

import { PermissionFlagType } from 'twenty-shared/constants';

import { MetadataResolver } from 'src/engine/api/graphql/graphql-config/decorators/metadata-resolver.decorator';
import { UUIDScalarType } from 'src/engine/api/graphql/workspace-schema-builder/graphql-types/scalars';
import { AuthGraphqlApiExceptionFilter } from 'src/engine/core-modules/auth/filters/auth-graphql-api-exception.filter';
import { getWorkspaceAuthContext } from 'src/engine/core-modules/auth/storage/workspace-auth-context.storage';
import { ResolverValidationPipe } from 'src/engine/core-modules/graphql/pipes/resolver-validation.pipe';
import { WorkspaceEntity } from 'src/engine/core-modules/workspace/workspace.entity';
import { AuthUserWorkspaceId } from 'src/engine/decorators/auth/auth-user-workspace-id.decorator';
import { AuthWorkspace } from 'src/engine/decorators/auth/auth-workspace.decorator';
import { AccessPolicyGuard } from 'src/engine/guards/access-policy.guard';
import { type AccessPolicy } from 'src/engine/guards/types/access-policy.type';
import { CreateLinkedInChannelInput } from 'src/modules/messaging/linkedin/dtos/create-linkedin-channel.input';
import { LinkedInChannelDTO } from 'src/modules/messaging/linkedin/dtos/linkedin-channel.dto';
import { LinkedInLoginInput } from 'src/modules/messaging/linkedin/dtos/linkedin-login-input.input';
import { LinkedInLoginSessionDTO } from 'src/modules/messaging/linkedin/dtos/linkedin-login-session.dto';
import { SendLinkedInConnectionRequestInput } from 'src/modules/messaging/linkedin/dtos/send-linkedin-connection-request.input';
import { SendLinkedInConnectionRequestOutput } from 'src/modules/messaging/linkedin/dtos/send-linkedin-connection-request.output';
import { StartLinkedInLoginSessionInput } from 'src/modules/messaging/linkedin/dtos/start-linkedin-login-session.input';
import { TestLinkedInProxyOutput } from 'src/modules/messaging/linkedin/dtos/test-linkedin-proxy.output';
import { UpdateLinkedInChannelInput } from 'src/modules/messaging/linkedin/dtos/update-linkedin-channel.input';
import { LinkedInChannelGraphqlApiExceptionFilter } from 'src/modules/messaging/linkedin/filters/linkedin-channel-graphql-api-exception.filter';
import { LinkedInBrowserLoginService } from 'src/modules/messaging/linkedin/services/linkedin-browser-login.service';
import { LinkedInChannelMetadataService } from 'src/modules/messaging/linkedin/services/linkedin-channel-metadata.service';
import { LinkedInConnectionService } from 'src/modules/messaging/linkedin/services/linkedin-connection.service';

const LINKEDIN_CHANNEL_ADMIN_ACCESS_POLICY: AccessPolicy = {
  authPrincipals: {
    userSession: {
      standard: true,
      impersonated: true,
      playground: true,
      workspaceAgnostic: false,
    },
    apiKey: true,
    oauthClient: true,
    application: true,
  },
  requiredPermissionFlags: [PermissionFlagType.WORKSPACE],
};

const LINKEDIN_USER_SESSION_ADMIN_ACCESS_POLICY: AccessPolicy = {
  authPrincipals: {
    userSession: {
      standard: true,
      impersonated: true,
      playground: true,
      workspaceAgnostic: false,
    },
    apiKey: false,
    oauthClient: false,
    application: false,
  },
  requiredPermissionFlags: [PermissionFlagType.WORKSPACE],
};

const LINKEDIN_CONNECTION_SEND_ACCESS_POLICY: AccessPolicy = {
  authPrincipals: {
    userSession: {
      standard: true,
      impersonated: true,
      playground: true,
      workspaceAgnostic: false,
    },
    apiKey: true,
    oauthClient: true,
    application: true,
  },
  requiredPermissionFlags: [PermissionFlagType.SEND_EMAIL_TOOL],
};

@MetadataResolver(() => LinkedInChannelDTO)
@UsePipes(ResolverValidationPipe)
@UseFilters(
  LinkedInChannelGraphqlApiExceptionFilter,
  AuthGraphqlApiExceptionFilter,
)
export class LinkedInChannelResolver {
  constructor(
    private readonly linkedInChannelMetadataService: LinkedInChannelMetadataService,
    private readonly linkedInBrowserLoginService: LinkedInBrowserLoginService,
    private readonly linkedInConnectionService: LinkedInConnectionService,
  ) {}

  @Query(() => [LinkedInChannelDTO])
  @UseGuards(AccessPolicyGuard(LINKEDIN_CHANNEL_ADMIN_ACCESS_POLICY))
  async linkedinChannels(
    @AuthWorkspace() workspace: WorkspaceEntity,
  ): Promise<LinkedInChannelDTO[]> {
    return this.linkedInChannelMetadataService.listChannels(workspace.id);
  }

  @Mutation(() => LinkedInChannelDTO)
  @UseGuards(AccessPolicyGuard(LINKEDIN_USER_SESSION_ADMIN_ACCESS_POLICY))
  async createLinkedInChannel(
    @Args('input') input: CreateLinkedInChannelInput,
    @AuthUserWorkspaceId() userWorkspaceId: string,
    @AuthWorkspace() workspace: WorkspaceEntity,
  ): Promise<LinkedInChannelDTO> {
    return this.linkedInChannelMetadataService.createChannel({
      workspaceId: workspace.id,
      userWorkspaceId,
      liAt: input.liAt,
      jsessionId: input.jsessionId,
      displayName: input.displayName,
      proxyUrl: input.proxyUrl,
      userAgent: input.userAgent,
      dailySendLimit: input.dailySendLimit,
      hourlySendLimit: input.hourlySendLimit,
      dailyNewConversationLimit: input.dailyNewConversationLimit,
      isWarmupEnabled: input.isWarmupEnabled,
      pollIntervalMinutes: input.pollIntervalMinutes,
      activeHoursEnabled: input.activeHoursEnabled,
      activeHoursStart: input.activeHoursStart,
      activeHoursEnd: input.activeHoursEnd,
      timezone: input.timezone,
    });
  }

  @Mutation(() => LinkedInChannelDTO)
  @UseGuards(AccessPolicyGuard(LINKEDIN_CHANNEL_ADMIN_ACCESS_POLICY))
  async updateLinkedInChannel(
    @Args('input') input: UpdateLinkedInChannelInput,
    @AuthWorkspace() workspace: WorkspaceEntity,
  ): Promise<LinkedInChannelDTO> {
    return this.linkedInChannelMetadataService.updateChannel({
      id: input.id,
      workspaceId: workspace.id,
      liAt: input.liAt,
      jsessionId: input.jsessionId,
      displayName: input.displayName,
      proxyUrl: input.proxyUrl,
      clearProxy: input.clearProxy,
      userAgent: input.userAgent,
      dailySendLimit: input.dailySendLimit,
      hourlySendLimit: input.hourlySendLimit,
      dailyNewConversationLimit: input.dailyNewConversationLimit,
      isWarmupEnabled: input.isWarmupEnabled,
      pollIntervalMinutes: input.pollIntervalMinutes,
      activeHoursEnabled: input.activeHoursEnabled,
      activeHoursStart: input.activeHoursStart,
      activeHoursEnd: input.activeHoursEnd,
      timezone: input.timezone,
      isSyncEnabled: input.isSyncEnabled,
      isContactAutoCreationEnabled: input.isContactAutoCreationEnabled,
    });
  }

  @Mutation(() => Boolean)
  @UseGuards(AccessPolicyGuard(LINKEDIN_CHANNEL_ADMIN_ACCESS_POLICY))
  async deleteLinkedInChannel(
    @Args('id', { type: () => UUIDScalarType }) id: string,
    @AuthWorkspace() workspace: WorkspaceEntity,
  ): Promise<boolean> {
    return this.linkedInChannelMetadataService.deleteChannel({
      id,
      workspaceId: workspace.id,
    });
  }

  @Mutation(() => Boolean)
  @UseGuards(AccessPolicyGuard(LINKEDIN_CHANNEL_ADMIN_ACCESS_POLICY))
  async triggerLinkedInChannelSync(
    @Args('id', { type: () => UUIDScalarType }) id: string,
    @AuthWorkspace() workspace: WorkspaceEntity,
  ): Promise<boolean> {
    return this.linkedInChannelMetadataService.triggerSync({
      id,
      workspaceId: workspace.id,
    });
  }

  @Mutation(() => SendLinkedInConnectionRequestOutput)
  @UseGuards(AccessPolicyGuard(LINKEDIN_CONNECTION_SEND_ACCESS_POLICY))
  async sendLinkedInConnectionRequest(
    @Args('input') input: SendLinkedInConnectionRequestInput,
    @AuthWorkspace() workspace: WorkspaceEntity,
  ): Promise<SendLinkedInConnectionRequestOutput> {
    return this.linkedInConnectionService.sendConnectionRequest({
      workspaceId: workspace.id,
      messageChannelId: input.messageChannelId,
      personId: input.personId,
      linkedInUrl: input.linkedInUrl,
      note: input.note,
      callerAuthContext: getWorkspaceAuthContext(),
    });
  }

  @Mutation(() => TestLinkedInProxyOutput)
  @UseGuards(AccessPolicyGuard(LINKEDIN_CHANNEL_ADMIN_ACCESS_POLICY))
  async testLinkedInProxy(
    @Args('proxyUrl', { type: () => String }) proxyUrl: string,
  ): Promise<TestLinkedInProxyOutput> {
    return this.linkedInChannelMetadataService.testProxy(proxyUrl);
  }

  @Mutation(() => LinkedInLoginSessionDTO)
  @UseGuards(AccessPolicyGuard(LINKEDIN_USER_SESSION_ADMIN_ACCESS_POLICY))
  async startLinkedInLoginSession(
    @Args('input', { nullable: true }) input: StartLinkedInLoginSessionInput,
    @AuthUserWorkspaceId() userWorkspaceId: string,
    @AuthWorkspace() workspace: WorkspaceEntity,
  ): Promise<LinkedInLoginSessionDTO> {
    return this.linkedInBrowserLoginService.startSession({
      workspaceId: workspace.id,
      userWorkspaceId,
      existingChannelId: input?.existingChannelId,
      displayName: input?.displayName,
      proxyUrl: input?.proxyUrl,
      clearProxy: input?.clearProxy,
      userAgent: input?.userAgent,
      dailySendLimit: input?.dailySendLimit,
      hourlySendLimit: input?.hourlySendLimit,
      dailyNewConversationLimit: input?.dailyNewConversationLimit,
      isWarmupEnabled: input?.isWarmupEnabled,
      pollIntervalMinutes: input?.pollIntervalMinutes,
      activeHoursEnabled: input?.activeHoursEnabled,
      activeHoursStart: input?.activeHoursStart,
      activeHoursEnd: input?.activeHoursEnd,
      timezone: input?.timezone,
    });
  }

  @Query(() => LinkedInLoginSessionDTO)
  @UseGuards(AccessPolicyGuard(LINKEDIN_USER_SESSION_ADMIN_ACCESS_POLICY))
  async linkedinLoginSessionState(
    @Args('sessionId', { type: () => String }) sessionId: string,
    @Args('lastFrameSeq', { type: () => Int, nullable: true })
    lastFrameSeq: number | undefined,
    @AuthUserWorkspaceId() userWorkspaceId: string,
    @AuthWorkspace() workspace: WorkspaceEntity,
  ): Promise<LinkedInLoginSessionDTO> {
    return this.linkedInBrowserLoginService.getSessionState({
      sessionId,
      workspaceId: workspace.id,
      userWorkspaceId,
      lastFrameSeq,
    });
  }

  @Mutation(() => LinkedInLoginSessionDTO)
  @UseGuards(AccessPolicyGuard(LINKEDIN_USER_SESSION_ADMIN_ACCESS_POLICY))
  async sendLinkedInLoginInput(
    @Args('input') input: LinkedInLoginInput,
    @AuthUserWorkspaceId() userWorkspaceId: string,
    @AuthWorkspace() workspace: WorkspaceEntity,
  ): Promise<LinkedInLoginSessionDTO> {
    return this.linkedInBrowserLoginService.sendInput({
      workspaceId: workspace.id,
      userWorkspaceId,
      input,
    });
  }

  @Mutation(() => LinkedInLoginSessionDTO)
  @UseGuards(AccessPolicyGuard(LINKEDIN_USER_SESSION_ADMIN_ACCESS_POLICY))
  async completeLinkedInLoginSession(
    @Args('sessionId', { type: () => String }) sessionId: string,
    @AuthUserWorkspaceId() userWorkspaceId: string,
    @AuthWorkspace() workspace: WorkspaceEntity,
  ): Promise<LinkedInLoginSessionDTO> {
    return this.linkedInBrowserLoginService.completeSession({
      sessionId,
      workspaceId: workspace.id,
      userWorkspaceId,
    });
  }

  @Mutation(() => Boolean)
  @UseGuards(AccessPolicyGuard(LINKEDIN_USER_SESSION_ADMIN_ACCESS_POLICY))
  async cancelLinkedInLoginSession(
    @Args('sessionId', { type: () => String }) sessionId: string,
    @AuthUserWorkspaceId() userWorkspaceId: string,
    @AuthWorkspace() workspace: WorkspaceEntity,
  ): Promise<boolean> {
    return this.linkedInBrowserLoginService.cancelSession({
      sessionId,
      workspaceId: workspace.id,
      userWorkspaceId,
    });
  }
}
