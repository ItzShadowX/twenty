import { isNonEmptyString } from '@sniptt/guards';
import { type FormEvent, useState } from 'react';
import { IconFlask } from 'twenty-ui/icon';
import { Status } from 'twenty-ui/primitives/data-display';
import { Button, Input } from 'twenty-ui/primitives/input';
import { Card } from 'twenty-ui/primitives/surfaces';
import { Text } from 'twenty-ui/primitives/typography';

import {
  StyledInlineForm,
  StyledListItem,
  StyledListItemHeader,
  StyledStack,
} from 'src/front-components/components/company/company-section-styles';
import { useFirecrawlAction } from 'src/front-components/hooks/use-firecrawl-action';

type EngineCheck = { working: boolean; fieldsFound: number; error?: string };

type TestExtractionResponse = {
  success: boolean;
  message?: string;
  error?: string;
  firecrawl?: EngineCheck;
  twenty?: EngineCheck;
};

const ENGINE_LABELS = {
  firecrawl: 'Firecrawl JSON mode',
  twenty: 'Twenty AI',
} as const;

export const ExtractionTestCard = () => {
  const [url, setUrl] = useState('');
  const [result, setResult] = useState<TestExtractionResponse | null>(null);
  const { isRunning, runAction } = useFirecrawlAction();

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!isNonEmptyString(url.trim())) {
      return;
    }

    setResult(null);
    setResult(
      await runAction<TestExtractionResponse>(
        'test-extraction',
        { url: url.trim() },
        { silent: true },
      ),
    );
  };

  return (
    <StyledStack>
      <StyledInlineForm onSubmit={(event) => void handleSubmit(event)}>
        <Input
          type="url"
          autoComplete="off"
          placeholder="https://example.com"
          value={url}
          onValueChange={setUrl}
        />
        <Button
          type="submit"
          size="sm"
          variant="outline"
          startIcon={<IconFlask size={14} />}
          loading={isRunning}
          disabled={isRunning || !isNonEmptyString(url.trim())}
        >
          Test extraction
        </Button>
      </StyledInlineForm>
      {result !== null && (
        <Card.Root fullWidth>
          {(['firecrawl', 'twenty'] as const).map((engine, index) => {
            const check = result[engine];

            return (
              <Card.Content key={engine} divider={index > 0}>
                <StyledListItem>
                  <StyledListItemHeader>
                    <Text size="sm" weight="medium">
                      {ENGINE_LABELS[engine]}
                    </Text>
                    <Status color={check?.working ? 'green' : 'red'}>
                      {check?.working
                        ? `${check.fieldsFound} fields found`
                        : 'Not working'}
                    </Status>
                  </StyledListItemHeader>
                  {!check?.working && isNonEmptyString(check?.error) && (
                    <Text size="xs" color="tertiary">
                      {check.error}
                    </Text>
                  )}
                </StyledListItem>
              </Card.Content>
            );
          })}
        </Card.Root>
      )}
    </StyledStack>
  );
};
