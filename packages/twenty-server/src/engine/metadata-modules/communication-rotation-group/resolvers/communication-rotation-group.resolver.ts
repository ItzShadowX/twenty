import { UseFilters, UseGuards, UsePipes } from '@nestjs/common';
import { Args, Int, Mutation, Query } from '@nestjs/graphql';

import { PermissionFlagType } from 'twenty-shared/constants';
import { CommunicationChannelKind } from 'twenty-shared/types';

import { MetadataResolver } from 'src/engine/api/graphql/graphql-config/decorators/metadata-resolver.decorator';
import { UUIDScalarType } from 'src/engine/api/graphql/workspace-schema-builder/graphql-types/scalars';
import { AuthGraphqlApiExceptionFilter } from 'src/engine/core-modules/auth/filters/auth-graphql-api-exception.filter';
import { ResolverValidationPipe } from 'src/engine/core-modules/graphql/pipes/resolver-validation.pipe';
import { WorkspaceEntity } from 'src/engine/core-modules/workspace/workspace.entity';
import { AuthUserWorkspaceId } from 'src/engine/decorators/auth/auth-user-workspace-id.decorator';
import { AuthWorkspace } from 'src/engine/decorators/auth/auth-workspace.decorator';
import { AccessPolicyGuard } from 'src/engine/guards/access-policy.guard';
import { type AccessPolicy } from 'src/engine/guards/types/access-policy.type';
import {
  CommunicationRotationGroupMemberStatsDTO,
  CommunicationRotationGroupUsageDTO,
} from 'src/engine/metadata-modules/communication-rotation-group/dtos/communication-rotation-group-analytics.dto';
import { CommunicationRotationSimulationDTO } from 'src/engine/metadata-modules/communication-rotation-group/dtos/communication-rotation-group-simulation.dto';
import { CommunicationRotationGroupDTO } from 'src/engine/metadata-modules/communication-rotation-group/dtos/communication-rotation-group.dto';
import { CreateCommunicationRotationGroupInput } from 'src/engine/metadata-modules/communication-rotation-group/dtos/create-communication-rotation-group.input';
import { UpdateCommunicationRotationGroupInput } from 'src/engine/metadata-modules/communication-rotation-group/dtos/update-communication-rotation-group.input';
import { CommunicationRotationGroupGraphqlApiExceptionFilter } from 'src/engine/metadata-modules/communication-rotation-group/filters/communication-rotation-group-graphql-api-exception.filter';
import { CommunicationRotationGroupInsightsService } from 'src/engine/metadata-modules/communication-rotation-group/services/communication-rotation-group-insights.service';
import { CommunicationRotationGroupMetadataService } from 'src/engine/metadata-modules/communication-rotation-group/services/communication-rotation-group-metadata.service';
import { CommunicationRotationService } from 'src/engine/metadata-modules/communication-rotation-group/services/communication-rotation.service';

const ROTATION_GROUP_READ_ACCESS_POLICY: AccessPolicy = {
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
  requiredPermissionFlags: [],
};

const ROTATION_GROUP_ADMIN_ACCESS_POLICY: AccessPolicy = {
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

@MetadataResolver(() => CommunicationRotationGroupDTO)
@UsePipes(ResolverValidationPipe)
@UseFilters(
  CommunicationRotationGroupGraphqlApiExceptionFilter,
  AuthGraphqlApiExceptionFilter,
)
export class CommunicationRotationGroupResolver {
  constructor(
    private readonly rotationGroupMetadataService: CommunicationRotationGroupMetadataService,
    private readonly communicationRotationService: CommunicationRotationService,
    private readonly rotationGroupInsightsService: CommunicationRotationGroupInsightsService,
  ) {}

  @Query(() => [CommunicationRotationGroupDTO])
  @UseGuards(AccessPolicyGuard(ROTATION_GROUP_READ_ACCESS_POLICY))
  async communicationRotationGroups(
    @AuthWorkspace() workspace: WorkspaceEntity,
    @Args('channelKind', {
      type: () => CommunicationChannelKind,
      nullable: true,
    })
    channelKind?: CommunicationChannelKind,
  ): Promise<CommunicationRotationGroupDTO[]> {
    return this.rotationGroupMetadataService.listGroups({
      workspaceId: workspace.id,
      channelKind,
    });
  }

  @Query(() => CommunicationRotationGroupDTO)
  @UseGuards(AccessPolicyGuard(ROTATION_GROUP_READ_ACCESS_POLICY))
  async communicationRotationGroup(
    @Args('id', { type: () => UUIDScalarType }) id: string,
    @AuthWorkspace() workspace: WorkspaceEntity,
  ): Promise<CommunicationRotationGroupDTO> {
    return this.rotationGroupMetadataService.findGroupById({
      workspaceId: workspace.id,
      id,
    });
  }

  @Query(() => CommunicationRotationSimulationDTO)
  @UseGuards(AccessPolicyGuard(ROTATION_GROUP_READ_ACCESS_POLICY))
  async simulateCommunicationRotationGroup(
    @Args('id', { type: () => UUIDScalarType }) id: string,
    @AuthWorkspace() workspace: WorkspaceEntity,
    @Args('count', { type: () => Int, nullable: true }) count?: number,
    @Args('recipientEmail', { type: () => String, nullable: true })
    recipientEmail?: string,
  ): Promise<CommunicationRotationSimulationDTO> {
    return this.communicationRotationService.simulateNextPicks({
      workspaceId: workspace.id,
      rotationGroupId: id,
      count,
      recipientEmail,
    });
  }

  @Query(() => [CommunicationRotationGroupMemberStatsDTO])
  @UseGuards(AccessPolicyGuard(ROTATION_GROUP_READ_ACCESS_POLICY))
  async communicationRotationGroupStats(
    @Args('id', { type: () => UUIDScalarType }) id: string,
    @AuthWorkspace() workspace: WorkspaceEntity,
    @Args('days', { type: () => Int, nullable: true }) days?: number,
  ): Promise<CommunicationRotationGroupMemberStatsDTO[]> {
    return this.rotationGroupInsightsService.getMemberStats({
      workspaceId: workspace.id,
      rotationGroupId: id,
      days,
    });
  }

  @Query(() => [CommunicationRotationGroupUsageDTO])
  @UseGuards(AccessPolicyGuard(ROTATION_GROUP_READ_ACCESS_POLICY))
  async communicationRotationGroupUsages(
    @Args('id', { type: () => UUIDScalarType }) id: string,
    @AuthWorkspace() workspace: WorkspaceEntity,
  ): Promise<CommunicationRotationGroupUsageDTO[]> {
    return this.rotationGroupInsightsService.findUsages({
      workspaceId: workspace.id,
      rotationGroupId: id,
    });
  }

  @Mutation(() => CommunicationRotationGroupDTO)
  @UseGuards(AccessPolicyGuard(ROTATION_GROUP_ADMIN_ACCESS_POLICY))
  async createCommunicationRotationGroup(
    @Args('input') input: CreateCommunicationRotationGroupInput,
    @AuthWorkspace() workspace: WorkspaceEntity,
  ): Promise<CommunicationRotationGroupDTO> {
    return this.rotationGroupMetadataService.createGroup({
      workspaceId: workspace.id,
      input,
    });
  }

  @Mutation(() => CommunicationRotationGroupDTO)
  @UseGuards(AccessPolicyGuard(ROTATION_GROUP_ADMIN_ACCESS_POLICY))
  async updateCommunicationRotationGroup(
    @Args('input') input: UpdateCommunicationRotationGroupInput,
    @AuthWorkspace() workspace: WorkspaceEntity,
  ): Promise<CommunicationRotationGroupDTO> {
    return this.rotationGroupMetadataService.updateGroup({
      workspaceId: workspace.id,
      input,
    });
  }

  @Mutation(() => Boolean)
  @UseGuards(AccessPolicyGuard(ROTATION_GROUP_ADMIN_ACCESS_POLICY))
  async deleteCommunicationRotationGroup(
    @Args('id', { type: () => UUIDScalarType }) id: string,
    @AuthWorkspace() workspace: WorkspaceEntity,
  ): Promise<boolean> {
    return this.rotationGroupMetadataService.deleteGroup({
      workspaceId: workspace.id,
      id,
    });
  }

  @Mutation(() => Boolean)
  @UseGuards(AccessPolicyGuard(ROTATION_GROUP_ADMIN_ACCESS_POLICY))
  async moveChannelToRotationGroup(
    @Args('messageChannelId', { type: () => UUIDScalarType })
    messageChannelId: string,
    @AuthWorkspace() workspace: WorkspaceEntity,
    @Args('targetRotationGroupId', {
      type: () => UUIDScalarType,
      nullable: true,
    })
    targetRotationGroupId?: string | null,
    @Args('targetPosition', { type: () => Int, nullable: true })
    targetPosition?: number | null,
  ): Promise<boolean> {
    return this.rotationGroupMetadataService.moveChannelToRotationGroup({
      workspaceId: workspace.id,
      messageChannelId,
      targetRotationGroupId: targetRotationGroupId ?? null,
      targetPosition,
    });
  }

  @Mutation(() => Boolean)
  @UseGuards(AccessPolicyGuard(ROTATION_GROUP_ADMIN_ACCESS_POLICY))
  async toggleRotationGroupMemberEnabled(
    @Args('memberId', { type: () => UUIDScalarType }) memberId: string,
    @Args('isEnabled', { type: () => Boolean }) isEnabled: boolean,
    @AuthWorkspace() workspace: WorkspaceEntity,
  ): Promise<boolean> {
    return this.rotationGroupMetadataService.toggleRotationGroupMemberEnabled({
      workspaceId: workspace.id,
      memberId,
      isEnabled,
    });
  }

  @Mutation(() => Boolean)
  @UseGuards(AccessPolicyGuard(ROTATION_GROUP_ADMIN_ACCESS_POLICY))
  async clearRotationGroupMemberQuarantine(
    @Args('memberId', { type: () => UUIDScalarType }) memberId: string,
    @AuthWorkspace() workspace: WorkspaceEntity,
  ): Promise<boolean> {
    return this.communicationRotationService.clearMemberQuarantine({
      workspaceId: workspace.id,
      memberId,
    });
  }

  @Mutation(() => Boolean)
  @UseGuards(AccessPolicyGuard(ROTATION_GROUP_READ_ACCESS_POLICY))
  async updateConnectedAccountRotationOptIn(
    @Args('connectedAccountId', { type: () => UUIDScalarType })
    connectedAccountId: string,
    @Args('allowWorkspaceRotation', { type: () => Boolean })
    allowWorkspaceRotation: boolean,
    @AuthUserWorkspaceId() userWorkspaceId: string,
    @AuthWorkspace() workspace: WorkspaceEntity,
  ): Promise<boolean> {
    return this.rotationGroupMetadataService.updateConnectedAccountRotationOptIn(
      {
        workspaceId: workspace.id,
        connectedAccountId,
        userWorkspaceId,
        allowWorkspaceRotation,
      },
    );
  }
}
