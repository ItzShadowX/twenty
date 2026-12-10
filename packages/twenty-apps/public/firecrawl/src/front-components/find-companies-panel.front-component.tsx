import 'twenty-ui/style.css';

import styled from '@emotion/styled';
import { isNonEmptyString } from '@sniptt/guards';
import { type FormEvent, useState } from 'react';
import { defineFrontComponent } from 'twenty-sdk/define';
import { Section } from 'twenty-ui/components/layout';
import { IconSearch } from 'twenty-ui/icon';
import { Button, Field, Textarea } from 'twenty-ui/primitives/input';
import { Text } from 'twenty-ui/primitives/typography';
import { themeCssVariables } from 'twenty-ui/theme';

import { UI_IDS } from 'src/constants/universal-identifiers';
import { FrontComponentThemeProvider } from 'src/front-components/components/front-component-theme-provider';
import { ProspectCandidateList } from 'src/front-components/components/prospect-candidate-list';
import { useFirecrawlAction } from 'src/front-components/hooks/use-firecrawl-action';
import { type CompanyCandidateItem } from 'src/front-components/types/company-intelligence.type';

type FindCompaniesResponse = {
  success: boolean;
  message?: string;
  error?: string;
  query?: string;
  candidates?: CompanyCandidateItem[];
};

const StyledPanel = styled.form`
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: ${() => themeCssVariables.spacing[4]};
  padding: ${() => themeCssVariables.spacing[4]};
  width: 100%;

  button svg {
    pointer-events: none;
  }
`;

const FindCompaniesPanel = () => {
  const [query, setQuery] = useState('');
  const [searchedQuery, setSearchedQuery] = useState('');
  const [candidates, setCandidates] = useState<CompanyCandidateItem[] | null>(
    null,
  );
  const { runningAction, isRunning, runAction } = useFirecrawlAction();

  const handleSearch = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const trimmedQuery = query.trim();

    if (!isNonEmptyString(trimmedQuery)) {
      return;
    }

    const result = await runAction<FindCompaniesResponse>(
      'find-companies',
      { query: trimmedQuery, limit: 15 },
      { silent: true },
    );

    if (result?.success) {
      setSearchedQuery(result.query ?? trimmedQuery);
      setCandidates(result.candidates ?? []);
    }
  };

  const handleAdd = async (selected: CompanyCandidateItem[]) => {
    const result = await runAction('create-prospects', {
      query: searchedQuery,
      candidates: selected,
    });

    if (result?.success) {
      setCandidates(null);
    }
  };

  return (
    <FrontComponentThemeProvider>
      <StyledPanel onSubmit={(event) => void handleSearch(event)}>
        <Section.Root>
          <Section.Header
            title="Find companies"
            description="Describe the companies you are looking for. New ones you add are enriched automatically."
          />
          <Field.Root>
            <Field.Label>Who are you looking for?</Field.Label>
            <Textarea
              placeholder="Series A logistics software companies in Germany"
              value={query}
              onValueChange={setQuery}
              rows={3}
            />
          </Field.Root>
        </Section.Root>
        <div>
          <Button
            type="submit"
            size="sm"
            color="accent"
            startIcon={<IconSearch size={14} />}
            loading={runningAction === 'find-companies'}
            disabled={isRunning || !isNonEmptyString(query.trim())}
          >
            Search
          </Button>
        </div>
        {candidates !== null &&
          (candidates.length === 0 ? (
            <Text size="sm" color="tertiary">
              No company websites found. Try a broader description.
            </Text>
          ) : (
            <ProspectCandidateList
              key={searchedQuery}
              candidates={candidates}
              isBusy={isRunning}
              onAdd={handleAdd}
            />
          ))}
      </StyledPanel>
    </FrontComponentThemeProvider>
  );
};

export default defineFrontComponent({
  universalIdentifier: UI_IDS.findCompaniesFrontComponent,
  name: 'find-companies-panel',
  description:
    'Side panel to find new companies from a description and add them to the CRM.',
  component: FindCompaniesPanel,
});
