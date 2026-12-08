import { type z } from 'zod';

import { type stepIfElseBranchSchema } from '@/workflow/schemas/if-else-action-settings-schema';

export type StepIfElseBranch = z.infer<typeof stepIfElseBranchSchema>;
