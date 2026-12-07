import { UseFilters, UseGuards, UsePipes } from '@nestjs/common';
import { Args, Mutation, Query } from '@nestjs/graphql';

import { PermissionFlagType } from 'twenty-shared/constants';

import { MetadataResolver } from 'src/engine/api/graphql/graphql-config/decorators/metadata-resolver.decorator';
import { UUIDScalarType } from 'src/engine/api/graphql/workspace-schema-builder/graphql-types/scalars';
import { AuthGraphqlApiExceptionFilter } from 'src/engine/core-modules/auth/filters/auth-graphql-api-exception.filter';
import { ResolverValidationPipe } from 'src/engine/core-modules/graphql/pipes/resolver-validation.pipe';
import { WorkspaceEntity } from 'src/engine/core-modules/workspace/workspace.entity';
import { AuthUserWorkspaceId } from 'src/engine/decorators/auth/auth-user-workspace-id.decorator';
import { AuthWorkspace } from 'src/engine/decorators/auth/auth-workspace.decorator';
import { AccessPolicyGuard } from 'src/engine/guards/access-policy.guard';
import { type AccessPolicy } from 'src/engine/guards/types/access-policy.type';
import { CreateLinkedInChannelInput } from 'src/modules/messaging/linkedin/dtos/create-linkedin-channel.input';
import { LinkedInChannelDTO } from 'src/modules/messaging/linkedin/dtos/linkedin-channel.dto';
import { UpdateLinkedInChannelInput } from 'src/modules/messaging/linkedin/dtos/update-linkedin-channel.input';
import { LinkedInChannelGraphqlApiExceptionFilter } from 'src/modules/messaging/linkedin/filters/linkedin-channel-graphql-api-exception.filter';
import { LinkedInChannelMetadataService } from 'src/modules/messaging/linkedin/services/linkedin-channel-metadata.service';

const LINKEDIN_CHANNEL_ACCESS_POLICY: AccessPolicy = {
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

@MetadataResolver(() => LinkedInChannelDTO)
@UsePipes(ResolverValidationPipe)
@UseFilters(
  LinkedInChannelGraphqlApiExceptionFilter,
  AuthGraphqlApiExceptionFilter,
)
@UseGuards(AccessPolicyGuard(LINKEDIN_CHANNEL_ACCESS_POLICY))
export class LinkedInChannelResolver {
  constructor(
    private readonly linkedInChannelMetadataService: LinkedInChannelMetadataService,
  ) {}

  @Query(() => [LinkedInChannelDTO])
  async linkedinChannels(
    @AuthWorkspace() workspace: WorkspaceEntity,
  ): Promise<LinkedInChannelDTO[]> {
    return this.linkedInChannelMetadataService.listChannels(workspace.id);
  }

  @Mutation(() => LinkedInChannelDTO)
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
      pollIntervalMinutes: input.pollIntervalMinutes,
    });
  }

  @Mutation(() => LinkedInChannelDTO)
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
      pollIntervalMinutes: input.pollIntervalMinutes,
      isSyncEnabled: input.isSyncEnabled,
      isContactAutoCreationEnabled: input.isContactAutoCreationEnabled,
    });
  }

  @Mutation(() => Boolean)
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
  async triggerLinkedInChannelSync(
    @Args('id', { type: () => UUIDScalarType }) id: string,
    @AuthWorkspace() workspace: WorkspaceEntity,
  ): Promise<boolean> {
    return this.linkedInChannelMetadataService.triggerSync({
      id,
      workspaceId: workspace.id,
    });
  }
}
