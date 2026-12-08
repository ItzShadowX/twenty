import { styled } from '@linaria/react';
import {
  BaseEdge,
  EdgeLabelRenderer,
  getSmoothStepPath,
  type Edge,
  type EdgeProps,
} from '@xyflow/react';
import { isDefined } from 'twenty-shared/utils';
import { themeCssVariables } from 'twenty-ui/theme';

import { type CampaignEdgeData } from '@/activities/emails/sequence/utils/campaignSequenceGraph.util';

const StyledLabelBadge = styled.div`
  background: ${themeCssVariables.background.secondary};
  border: 1px solid ${themeCssVariables.border.color.medium};
  border-radius: ${themeCssVariables.border.radius.mdRound};
  color: ${themeCssVariables.font.color.secondary};
  font-size: ${themeCssVariables.font.size.xs};
  font-weight: ${themeCssVariables.font.weight.medium};
  padding: ${themeCssVariables.spacing[0.5]} ${themeCssVariables.spacing[2]};
  pointer-events: none;
  white-space: nowrap;
`;

export const CampaignSequenceEdge = ({
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
}: EdgeProps<Edge<CampaignEdgeData>>) => {
  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
    borderRadius: 12,
  });

  const parts: string[] = [];

  if (isDefined(data?.branchLabel)) {
    const countSuffix = isDefined(data.branchCount)
      ? ` (${data.branchCount})`
      : '';

    parts.push(`${data.branchLabel}${countSuffix}`);
  }

  if (isDefined(data?.delayLabel)) {
    parts.push(data.delayLabel);
  }

  const label = parts.join(' · ');

  return (
    <>
      <BaseEdge
        path={edgePath}
        style={{
          stroke: themeCssVariables.border.color.strong,
          strokeWidth: 1.5,
        }}
      />
      {label.length > 0 && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
            }}
          >
            <StyledLabelBadge>{label}</StyledLabelBadge>
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
};
