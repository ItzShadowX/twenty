import { Section } from 'twenty-ui/components/layout';
import { IconBuildingSkyscraper, IconUser } from 'twenty-ui/icon';
import { Button } from 'twenty-ui/primitives/input';

import {
  StyledActions,
  StyledStack,
} from 'src/front-components/components/company/company-section-styles';
import { ProspectCandidateList } from 'src/front-components/components/prospect-candidate-list';
import { type CompanyCandidateItem } from 'src/front-components/types/company-intelligence.type';

type CompanyProspectingSectionProps = {
  hasDomain: boolean;
  isBusy: boolean;
  runningAction: string | null;
  similarCompanies: CompanyCandidateItem[] | null;
  onFindPeople: () => void;
  onFindSimilar: () => void;
  onAddCompanies: (candidates: CompanyCandidateItem[]) => Promise<void>;
};

export const CompanyProspectingSection = ({
  hasDomain,
  isBusy,
  runningAction,
  similarCompanies,
  onFindPeople,
  onFindSimilar,
  onAddCompanies,
}: CompanyProspectingSectionProps) => (
  <Section.Root>
    <Section.Header
      title="People and lookalikes"
      description="Add the people listed on the website as contacts, or find similar companies to prospect."
      actions={
        <StyledActions>
          <Button
            type="button"
            size="sm"
            variant="outline"
            startIcon={<IconUser size={14} />}
            loading={runningAction === 'find-people'}
            disabled={isBusy || !hasDomain}
            onClick={onFindPeople}
          >
            Find people
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            startIcon={<IconBuildingSkyscraper size={14} />}
            loading={runningAction === 'find-companies'}
            disabled={isBusy}
            onClick={onFindSimilar}
          >
            Find similar companies
          </Button>
        </StyledActions>
      }
    />
    {similarCompanies !== null && (
      <StyledStack>
        <ProspectCandidateList
          key={similarCompanies.map((candidate) => candidate.domain).join(',')}
          candidates={similarCompanies}
          isBusy={isBusy}
          onAdd={onAddCompanies}
        />
      </StyledStack>
    )}
  </Section.Root>
);
