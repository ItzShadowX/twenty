import { Injectable, Logger } from '@nestjs/common';

import { isDefined } from 'twenty-shared/utils';

import { EmailingDomainException } from 'src/engine/core-modules/emailing-domain/exceptions/emailing-domain.exception';
import { type ToolExecutionContext } from 'src/engine/core-modules/tool/types/tool-execution-context.type';
import { type ToolOutput } from 'src/engine/core-modules/tool/types/tool-output.type';
import { type Tool } from 'src/engine/core-modules/tool/types/tool.type';
import { MessageCampaignDraftService } from 'src/modules/emailing/services/message-campaign-draft.service';
import {
  type SaveCampaignToolInput,
  SaveCampaignToolInputZodSchema,
} from 'src/modules/emailing/tools/save-campaign-tool.schema';

@Injectable()
export class SaveCampaignTool implements Tool {
  private readonly logger = new Logger(SaveCampaignTool.name);

  description =
    'Create or edit a LEGACY single-message email campaign draft (mode SINGLE_MESSAGE without a workflow sequence): name, subject and body. ' +
    'For modern campaigns (mode SEQUENCE, multi-step outreach, LinkedIn steps, rotation groups, or any campaign with coreWorkflowId), use save_campaign_sequence instead — this tool rejects sequence campaigns. ' +
    'Only draft single-message campaigns can be edited, and this tool never sends anything.';
  inputSchema = SaveCampaignToolInputZodSchema;

  constructor(
    private readonly messageCampaignDraftService: MessageCampaignDraftService,
  ) {}

  async execute(
    parameters: SaveCampaignToolInput,
    context: ToolExecutionContext,
  ): Promise<ToolOutput> {
    if (
      !isDefined(context.userWorkspaceId) ||
      !isDefined(context.authContext)
    ) {
      return {
        success: false,
        message: 'Failed to save campaign',
        error: 'This tool can only run on behalf of a workspace member',
      };
    }

    try {
      const result = await this.messageCampaignDraftService.saveDraft({
        workspaceId: context.workspaceId,
        authContext: context.authContext,
        campaignId: parameters.campaignId,
        name: parameters.name,
        subject: parameters.subject,
        body: parameters.body,
      });

      return {
        success: true,
        message: result.created
          ? `Draft campaign "${result.campaignName}" created`
          : `Campaign "${result.campaignName}" updated`,
        result,
      };
    } catch (error) {
      if (error instanceof EmailingDomainException) {
        return {
          success: false,
          message: 'Failed to save campaign',
          error: error.message,
        };
      }

      this.logger.error(`Failed to save campaign: ${error}`);

      return {
        success: false,
        message: 'Failed to save campaign',
        error:
          error instanceof Error ? error.message : 'Failed to save campaign',
      };
    }
  }
}
