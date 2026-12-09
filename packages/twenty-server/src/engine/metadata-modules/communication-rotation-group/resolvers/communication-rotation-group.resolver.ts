import { UseFilters, UseGuards, UsePipes } from '@nestjs/common';
import { Args, Mutation, Query } from '@nestjs/graphql';

import { PermissionFlagType } from 'twenty-shared/constants';
import { CommunicationChannelKind } from 'twenty-shared/types';

import { MetadataResolver } from 'src/engine/api/graphql/graphql-config/decorators/metadata-resolver.decorator';
import { UUIDScalarType } from 'src/engine/api/graphql/workspace-schema-builder/graphql-types/scalars';
import { AuthGraphqlApiExceptionFilter } from 'src/engine/core-modules/auth/filters/auth-graphql-api-exception.filter';
import { ResolverValidationPipe } from 'src/engine/core-modules/graphql/pipes/resolver-validation.pipe';
import { WorkspaceEntity } from 'src/engine/core-modules/workspace/workspace.entity';
import { AuthWorkspace } from 'src/engine/decorators/auth/auth-workspace.decorator';
import { AccessPolicyGuard } from 'src/engine/guards/access-policy.guard';
import { type AccessPolicy } from 'src/engine/guards/types/access-policy.type';
import { CommunicationRotationGroupDTO } from 'src/engine/metadata-modules/communication-rotation-group/dtos/communication-rotation-group.dto';
import { CreateCommunicationRotationGroupInput } from 'src/engine/metadata-modules/communication-rotation-group/dtos/create-communication-rotation-group.input';
import { UpdateCommunicationRotationGroupInput } from 'src/engine/metadata-modules/communication-rotation-group/dtos/update-communication-rotation-group.input';
import { CommunicationRotationGroupGraphqlApiExceptionFilter } from 'src/engine/metadata-modules/communication-rotation-group/filters/communication-rotation-group-graphql-api-exception.filter';
import { CommunicationRotationGroupMetadataService } from 'src/engine/metadata-modules/communication-rotation-group/services/communication-rotation-group-metadata.service';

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
}
