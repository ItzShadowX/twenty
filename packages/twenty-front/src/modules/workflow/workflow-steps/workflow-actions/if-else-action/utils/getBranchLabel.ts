import { type MessageDescriptor } from '@lingui/core';
import { msg } from '@lingui/core/macro';
import { type StepIfElseBranch } from 'twenty-shared/workflow';
import { isDefined } from 'twenty-shared/utils';

export const getBranchLabel = ({
  branchIndex,
  totalBranches,
  branch,
}: {
  branchIndex: number;
  totalBranches: number;
  branch?: StepIfElseBranch;
}): MessageDescriptor => {
  const campaignPredicate = branch?.campaignPredicate;

  if (isDefined(campaignPredicate)) {
    switch (campaignPredicate.kind) {
      case 'EMAIL_OPENED':
        return msg`Email opened`;
      case 'LINK_CLICKED':
        return msg`Link clicked`;
      case 'REPLIED':
        return msg`Replied`;
      case 'LINKEDIN_CONNECTION_ACCEPTED':
        return msg`Connection accepted`;
      case 'HAS_LINKEDIN_PROFILE':
        return msg`Has LinkedIn`;
      case 'ELSE':
        return msg`else`;
      case 'PERSON_FIELD_FILTER':
        break;
    }
  }

  if (branchIndex === 0) {
    return msg`if`;
  }

  const isElseBranch =
    branchIndex === totalBranches - 1 &&
    (!isDefined(branch) || !isDefined(branch.filterGroupId));

  if (isElseBranch) {
    return msg`else`;
  }

  return msg`else if`;
};
