import { createAtomFamilyState } from '@/ui/utilities/state/jotai/utils/createAtomFamilyState';

export const campaignIdByCoreWorkflowIdFamilyState = createAtomFamilyState<
  string | null,
  string
>({
  key: 'campaignIdByCoreWorkflowIdFamilyState',
  defaultValue: null,
});
