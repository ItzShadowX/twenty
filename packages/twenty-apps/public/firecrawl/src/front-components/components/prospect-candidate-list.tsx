import { isNonEmptyString } from '@sniptt/guards';
import { useState } from 'react';
import { TextLink } from 'twenty-ui/components/data-display';
import { Tag } from 'twenty-ui/primitives/data-display';
import { Button, Checkbox } from 'twenty-ui/primitives/input';
import { Card } from 'twenty-ui/primitives/surfaces';
import { Text } from 'twenty-ui/primitives/typography';

import {
  StyledActions,
  StyledListItem,
  StyledListItemHeader,
  StyledListItemTitle,
  StyledStack,
} from 'src/front-components/components/company/company-section-styles';
import { type CompanyCandidateItem } from 'src/front-components/types/company-intelligence.type';

type ProspectCandidateListProps = {
  candidates: CompanyCandidateItem[];
  isBusy: boolean;
  onAdd: (candidates: CompanyCandidateItem[]) => Promise<void>;
};

export const ProspectCandidateList = ({
  candidates,
  isBusy,
  onAdd,
}: ProspectCandidateListProps) => {
  const newCandidates = candidates.filter(
    (candidate) => !isNonEmptyString(candidate.existingCompanyId),
  );
  const [selectedDomains, setSelectedDomains] = useState<Set<string>>(
    () => new Set(newCandidates.map((candidate) => candidate.domain)),
  );

  const toggle = (domain: string, checked: boolean) => {
    setSelectedDomains((current) => {
      const next = new Set(current);

      if (checked) {
        next.add(domain);
      } else {
        next.delete(domain);
      }

      return next;
    });
  };

  const selected = newCandidates.filter((candidate) =>
    selectedDomains.has(candidate.domain),
  );

  return (
    <StyledStack>
      <Card.Root fullWidth>
        {candidates.map((candidate, index) => {
          const isExisting = isNonEmptyString(candidate.existingCompanyId);

          return (
            <Card.Content key={candidate.domain} divider={index > 0}>
              <StyledListItem>
                <StyledListItemHeader>
                  <StyledListItemTitle>
                    {!isExisting && (
                      <Checkbox
                        aria-label={`Select ${candidate.name}`}
                        checked={selectedDomains.has(candidate.domain)}
                        onCheckedChange={(checked) =>
                          toggle(candidate.domain, checked === true)
                        }
                      />
                    )}
                    <Text size="sm" weight="medium">
                      {candidate.name}
                    </Text>
                    <TextLink
                      href={candidate.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {candidate.domain}
                    </TextLink>
                  </StyledListItemTitle>
                  {isExisting && <Tag color="gray">Already in CRM</Tag>}
                </StyledListItemHeader>
                {isNonEmptyString(candidate.description) && (
                  <Text size="xs" color="tertiary">
                    {candidate.description}
                  </Text>
                )}
              </StyledListItem>
            </Card.Content>
          );
        })}
      </Card.Root>
      {newCandidates.length > 0 && (
        <StyledActions>
          <Button
            type="button"
            size="sm"
            color="accent"
            disabled={isBusy || selected.length === 0}
            onClick={() => void onAdd(selected)}
          >
            {`Add ${selected.length} compan${selected.length === 1 ? 'y' : 'ies'}`}
          </Button>
        </StyledActions>
      )}
    </StyledStack>
  );
};
