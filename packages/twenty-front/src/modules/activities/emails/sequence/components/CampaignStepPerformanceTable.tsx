import { useLingui } from '@lingui/react/macro';
import { type CampaignOverviewStep } from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';
import { OverflowingTextWithTooltip } from 'twenty-ui/primitives/typography';

import { useNumberFormat } from '@/localization/hooks/useNumberFormat';
import {
  CoreObjectTableBody,
  CoreObjectTableRow,
} from '@/object-core/components/CoreObjectTableRow';
import { Table } from '@/ui/layout/table/components/Table';
import { TableCell } from '@/ui/layout/table/components/TableCell';
import { TableHeader } from '@/ui/layout/table/components/TableHeader';
import { TableHeaderText } from '@/ui/layout/table/components/TableHeaderText';
import { TableRow } from '@/ui/layout/table/components/TableRow';

const GRID_TEMPLATE_COLUMNS = 'minmax(0, 2fr) repeat(7, minmax(0, 1fr))';

type CampaignStepPerformanceTableProps = {
  steps: CampaignOverviewStep[];
};

export const CampaignStepPerformanceTable = ({
  steps,
}: CampaignStepPerformanceTableProps) => {
  const { t } = useLingui();
  const { formatNumber } = useNumberFormat();

  return (
    <Table>
      <TableRow gridTemplateColumns={GRID_TEMPLATE_COLUMNS}>
        {[
          t`Step`,
          t`Reached`,
          t`Waiting`,
          t`Sent`,
          t`Opened`,
          t`Clicked`,
          t`Replied`,
          t`Failed`,
        ].map((title) => (
          <TableHeader key={title}>
            <TableHeaderText>{title}</TableHeaderText>
          </TableHeader>
        ))}
      </TableRow>
      <CoreObjectTableBody>
        {steps.map((step) => {
          const isEmail = step.type === 'SEND_EMAIL';
          const isMessage = isEmail || step.type === 'SEND_LINKEDIN_DM';
          const isSend = isMessage || step.type === 'SEND_LINKEDIN_CONNECTION';
          const counts = {
            reached: step.reachedCount,
            waiting: step.waitingCount,
            sent: isSend ? step.sentCount : null,
            opened: isEmail ? step.openedCount : null,
            clicked: isEmail ? step.clickedCount : null,
            replied: isMessage ? step.repliedCount : null,
            failed: step.failedCount,
          };

          return (
            <CoreObjectTableRow
              key={step.stepId}
              gridTemplateColumns={GRID_TEMPLATE_COLUMNS}
            >
              <TableCell overflow="hidden">
                <OverflowingTextWithTooltip text={step.name} />
              </TableCell>
              {Object.entries(counts).map(([column, count]) => (
                <TableCell key={column}>
                  {isDefined(count) ? formatNumber(count) : null}
                </TableCell>
              ))}
            </CoreObjectTableRow>
          );
        })}
      </CoreObjectTableBody>
    </Table>
  );
};
