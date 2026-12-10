import { defineLogicFunction, type InputJsonSchema } from 'twenty-sdk/define';
import { jsonSchemaToInputSchema } from 'twenty-sdk/logic-function';

import { LOGIC_FUNCTION_IDS } from 'src/constants/universal-identifiers';
import {
  handleVerifyEmailTool,
  type VerifyEmailToolInput,
} from 'src/logic-functions/handlers/verify-email-tool-handler';

const verifyEmailInputSchema = {
  type: 'object',
  properties: {
    email: {
      type: 'string',
      description:
        'Email address to verify. The result is returned and not saved anywhere.',
    },
    objectNameSingular: {
      type: 'string',
      description:
        'Object of the record to verify, such as person. Defaults to person when recordId is set.',
    },
    recordId: {
      type: 'string',
      description:
        'Record whose email to verify. The result is saved on the record.',
    },
    force: {
      type: 'boolean',
      description:
        'When true, calls Reacher even if a recent result exists for this address.',
    },
  },
} as const satisfies InputJsonSchema;

export default defineLogicFunction({
  universalIdentifier: LOGIC_FUNCTION_IDS.verifyEmailTool,
  name: 'reacher-verify-email',
  description:
    'Verify an email address with Reacher. Pass an email to only get the verdict, or a recordId to verify and save the result on that record.',
  timeoutSeconds: 90,
  handler: (input: VerifyEmailToolInput) => handleVerifyEmailTool(input),
  toolTriggerSettings: { inputSchema: verifyEmailInputSchema },
  workflowActionTriggerSettings: {
    label: 'Reacher: Verify email',
    icon: 'IconMailCheck',
    inputSchema: jsonSchemaToInputSchema(verifyEmailInputSchema),
    outputSchema: [
      {
        type: 'object',
        properties: {
          success: { type: 'boolean' },
          message: { type: 'string' },
          email: { type: 'string' },
          status: { type: 'string' },
          reason: { type: 'string' },
          isCatchAll: { type: 'boolean' },
          isDisposable: { type: 'boolean' },
          isRoleAccount: { type: 'boolean' },
          recordId: { type: 'string' },
        },
      },
    ],
  },
});
