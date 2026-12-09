import { isNonEmptyString } from '@sniptt/guards';
import {
  type CampaignConditionPredicate,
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
  isValidUuid,
  parseEmailDocument,
  parseJson,
  TIPTAP_NODE_TYPES,
} from 'twenty-shared/utils';
import { v4 as uuidv4 } from 'uuid';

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

const remapPredicateStepIds = (
  predicate: CampaignConditionPredicate,
  stepIdMap: Map<string, string>,
): CampaignConditionPredicate => {
  switch (predicate.kind) {
    case 'EMAIL_OPENED':
    case 'LINK_CLICKED':
    case 'LINKEDIN_CONNECTION_ACCEPTED':
      return {
        ...predicate,
        targetStepId:
          stepIdMap.get(predicate.targetStepId) ?? predicate.targetStepId,
      };
    case 'REPLIED':
      return isDefined(predicate.targetStepId)
        ? {
            ...predicate,
            targetStepId:
              stepIdMap.get(predicate.targetStepId) ?? predicate.targetStepId,
          }
        : predicate;
    default:
      return predicate;
  }
};

// Workflow version validation requires UUID step IDs; preserve valid UUIDs and remap short IDs consistently.
const ensureUuidStepIds = (
  sequence: CampaignSequenceDefinition,
): CampaignSequenceDefinition => {
  const stepIdMap = new Map<string, string>();
  let needsRemap = false;

  for (const step of sequence.steps) {
    if (stepIdMap.has(step.id)) {
      continue;
    }

    if (isValidUuid(step.id)) {
      stepIdMap.set(step.id, step.id);
    } else {
      stepIdMap.set(step.id, uuidv4());
      needsRemap = true;
    }
  }

  if (!needsRemap) {
    return sequence;
  }

  const mapStepId = (id: string) => stepIdMap.get(id) ?? id;

  return {
    ...sequence,
    entryStepId: isDefined(sequence.entryStepId)
      ? mapStepId(sequence.entryStepId)
      : null,
    steps: sequence.steps.map((step): CampaignStep => {
      const id = mapStepId(step.id);
      const nextStepIds = step.nextStepIds.map(mapStepId);

      if (step.type === 'SEND_EMAIL') {
        return {
          ...step,
          id,
          nextStepIds,
          settings: {
            ...step.settings,
            replyToPreviousStepId: isDefined(
              step.settings.replyToPreviousStepId,
            )
              ? mapStepId(step.settings.replyToPreviousStepId)
              : step.settings.replyToPreviousStepId,
          },
        };
      }

      if (step.type === 'CONDITION') {
        return {
          ...step,
          id,
          nextStepIds,
          settings: {
            ...step.settings,
            branches: step.settings.branches.map((branch) => ({
              ...branch,
              predicate: remapPredicateStepIds(branch.predicate, stepIdMap),
              nextStepIds: branch.nextStepIds.map(mapStepId),
            })),
          },
        };
      }

      if (step.type === 'WORKFLOW_ACTION') {
        const [primaryAction, ...loopBody] = step.settings.actionSteps;

        return {
          ...step,
          id,
          nextStepIds,
          settings: {
            actionSteps: isDefined(primaryAction)
              ? [{ ...primaryAction, id }, ...loopBody]
              : step.settings.actionSteps,
          },
        };
      }

      return {
        ...step,
        id,
        nextStepIds,
      };
    }),
  };
};

export const normalizeCampaignSequenceForSave = (
  sequence: CampaignSequenceDefinition,
): {
  sequence: CampaignSequenceDefinition;
  variablesUsed: string[];
} => {
  const uuidSequence = ensureUuidStepIds(sequence);
  const variableNames = new Set<string>();

  const normalizedSteps = uuidSequence.steps.map((step): CampaignStep => {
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
    ...uuidSequence,
    steps: normalizedSteps,
  });

  return {
    sequence: {
      ...uuidSequence,
      steps: positionedSteps,
    },
    variablesUsed: [...variableNames].sort(),
  };
};
