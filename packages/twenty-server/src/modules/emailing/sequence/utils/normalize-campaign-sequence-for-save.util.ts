import { isNonEmptyString } from '@sniptt/guards';
import {
  type CampaignSequenceDefinition,
  type CampaignStep,
} from 'twenty-shared/types';
import {
  CANVAS_THEME_DEFAULTS,
  convertTextToTipTapNodes,
  EMAIL_DOCUMENT_SCHEMA_VERSION,
  type EmailDocument,
  getCampaignStepOutgoingStepIds,
  isDefined,
  isPlainObject,
  parseEmailDocument,
  parseJson,
  TIPTAP_NODE_TYPES,
} from 'twenty-shared/utils';

import {
  EmailingDomainException,
  EmailingDomainExceptionCode,
} from 'src/engine/core-modules/emailing-domain/exceptions/emailing-domain.exception';
import { collectCampaignVariableNamesFromStringOrThrow } from 'src/modules/emailing/utils/collect-campaign-variable-names-from-string-or-throw.util';
import { collectCampaignVariableNamesOrThrow } from 'src/modules/emailing/utils/collect-campaign-variable-names-or-throw.util';

const VERTICAL_STEP_GAP = 160;
const HORIZONTAL_BRANCH_GAP = 320;

const stampEmailDocument = (document: EmailDocument): EmailDocument => ({
  ...document,
  attrs: {
    ...document.attrs,
    schemaVersion:
      document.attrs?.schemaVersion ?? EMAIL_DOCUMENT_SCHEMA_VERSION,
    canvasTheme: isDefined(document.attrs?.canvasTheme)
      ? document.attrs.canvasTheme
      : CANVAS_THEME_DEFAULTS,
  },
});

export const normalizeCampaignEmailBodyTemplate = (
  body: unknown,
): { serialized: string; document: EmailDocument | null } => {
  if (!isDefined(body)) {
    return { serialized: '', document: null };
  }

  if (typeof body === 'string') {
    const trimmed = body.trim();

    if (trimmed.length === 0) {
      return { serialized: '', document: null };
    }

    const parsedJson = parseJson<unknown>(trimmed);

    if (isPlainObject(parsedJson) && parsedJson.type === 'doc') {
      const parseResult = parseEmailDocument(parsedJson);

      if (!parseResult.success) {
        throw new EmailingDomainException(
          `Invalid email document: ${parseResult.error}`,
          EmailingDomainExceptionCode.MESSAGE_CAMPAIGN_NOT_SENDABLE,
        );
      }

      const stamped = stampEmailDocument(parseResult.document);

      return { serialized: JSON.stringify(stamped), document: stamped };
    }

    const paragraphs = trimmed.split(/\r?\n\r?\n+/).map((block) => ({
      type: TIPTAP_NODE_TYPES.PARAGRAPH,
      content: convertTextToTipTapNodes(block, []),
    }));

    const document = stampEmailDocument({
      type: TIPTAP_NODE_TYPES.DOCUMENT,
      attrs: { schemaVersion: EMAIL_DOCUMENT_SCHEMA_VERSION },
      content: paragraphs,
    });

    return { serialized: JSON.stringify(document), document };
  }

  const parseResult = parseEmailDocument(body);

  if (!parseResult.success) {
    throw new EmailingDomainException(
      `Invalid email document: ${parseResult.error}`,
      EmailingDomainExceptionCode.MESSAGE_CAMPAIGN_NOT_SENDABLE,
    );
  }

  const stamped = stampEmailDocument(parseResult.document);

  return { serialized: JSON.stringify(stamped), document: stamped };
};

const assignDefaultStepPositions = (
  sequence: CampaignSequenceDefinition,
): CampaignStep[] => {
  if (sequence.steps.every((step) => isDefined(step.position))) {
    return sequence.steps;
  }

  const stepById = new Map(sequence.steps.map((step) => [step.id, step]));
  const computedPositions = new Map<string, { x: number; y: number }>();

  const queue: Array<{ stepId: string; x: number; depth: number }> = [];

  if (isDefined(sequence.entryStepId) && stepById.has(sequence.entryStepId)) {
    queue.push({ stepId: sequence.entryStepId, x: 0, depth: 1 });
  }

  while (queue.length > 0) {
    const current = queue.shift()!;

    if (computedPositions.has(current.stepId)) {
      continue;
    }

    const step = stepById.get(current.stepId);

    if (!isDefined(step)) {
      continue;
    }

    computedPositions.set(current.stepId, {
      x: current.x,
      y: current.depth * VERTICAL_STEP_GAP,
    });

    const children = getCampaignStepOutgoingStepIds(step).filter((id) =>
      stepById.has(id),
    );
    const offsetStart = -((children.length - 1) * HORIZONTAL_BRANCH_GAP) / 2;

    children.forEach((childId, childIndex) => {
      if (!computedPositions.has(childId)) {
        queue.push({
          stepId: childId,
          x: current.x + offsetStart + childIndex * HORIZONTAL_BRANCH_GAP,
          depth: current.depth + 1,
        });
      }
    });
  }

  let unplacedIndex = computedPositions.size + 1;

  return sequence.steps.map((step) => {
    if (isDefined(step.position)) {
      return step;
    }

    const position = computedPositions.get(step.id) ?? {
      x: 0,
      y: unplacedIndex++ * VERTICAL_STEP_GAP,
    };

    return { ...step, position };
  });
};

export const normalizeCampaignSequenceForSave = (
  sequence: CampaignSequenceDefinition,
): {
  sequence: CampaignSequenceDefinition;
  variablesUsed: string[];
} => {
  const variableNames = new Set<string>();

  const normalizedSteps = sequence.steps.map((step): CampaignStep => {
    if (step.type === 'SEND_EMAIL') {
      const { serialized, document } = normalizeCampaignEmailBodyTemplate(
        step.settings.bodyTemplate,
      );

      if (isDefined(document)) {
        for (const name of collectCampaignVariableNamesOrThrow(document)) {
          variableNames.add(name);
        }
      }

      if (isNonEmptyString(step.settings.subject)) {
        for (const name of collectCampaignVariableNamesFromStringOrThrow(
          step.settings.subject,
        )) {
          variableNames.add(name);
        }
      }

      return {
        ...step,
        settings: {
          ...step.settings,
          bodyTemplate: serialized,
        },
      };
    }

    if (step.type === 'SEND_LINKEDIN_CONNECTION') {
      if (isNonEmptyString(step.settings.noteTemplate)) {
        for (const name of collectCampaignVariableNamesFromStringOrThrow(
          step.settings.noteTemplate,
        )) {
          variableNames.add(name);
        }
      }

      return step;
    }

    if (step.type === 'SEND_LINKEDIN_DM') {
      if (isNonEmptyString(step.settings.bodyTemplate)) {
        for (const name of collectCampaignVariableNamesFromStringOrThrow(
          step.settings.bodyTemplate,
        )) {
          variableNames.add(name);
        }
      }

      return step;
    }

    return step;
  });

  const positionedSteps = assignDefaultStepPositions({
    ...sequence,
    steps: normalizedSteps,
  });

  return {
    sequence: {
      ...sequence,
      steps: positionedSteps,
    },
    variablesUsed: [...variableNames].sort(),
  };
};
