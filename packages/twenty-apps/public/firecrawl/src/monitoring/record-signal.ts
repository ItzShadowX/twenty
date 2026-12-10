import {
  type WebSignalImportance,
  type WebSignalType,
} from 'src/types/firecrawl.types';
import { getAutomationSettings } from 'src/utils/automation-settings';
import {
  createTaskForCompany,
  createWebSignal,
  getCompanyById,
} from 'src/utils/crm-client';
import { truncateText } from 'src/utils/format-helpers';

export type SignalInput = {
  companyId: string;
  title: string;
  signalType: WebSignalType;
  importance: WebSignalImportance;
  summary: string;
  details?: string;
  sourceUrl?: string;
  trackedPageId?: string;
};

export const recordSignal = async (
  signal: SignalInput,
): Promise<string | undefined> => {
  const detectedAt = new Date().toISOString();
  const signalId = await createWebSignal({
    name: truncateText(signal.title, 200),
    signalType: signal.signalType,
    importance: signal.importance,
    summary: truncateText(signal.summary, 2_000),
    details: truncateText(signal.details ?? '', 20_000),
    sourceUrl: signal.sourceUrl ?? '',
    detectedAt,
    companyId: signal.companyId,
    ...(signal.trackedPageId ? { trackedPageId: signal.trackedPageId } : {}),
  });

  if (signal.importance === 'HIGH' && getAutomationSettings().signalTasks) {
    const company = await getCompanyById(signal.companyId).catch(() => null);

    await createTaskForCompany({
      title: truncateText(`Follow up: ${signal.title}`, 200),
      markdown: [
        signal.summary,
        signal.sourceUrl ? `Source: ${signal.sourceUrl}` : '',
      ]
        .filter(Boolean)
        .join('\n\n'),
      companyId: signal.companyId,
      assigneeId: company?.accountOwnerId,
    }).catch(() => undefined);
  }

  return signalId;
};
