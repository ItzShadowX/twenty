import { isNonEmptyString } from '@sniptt/guards';

import { resolveKeyPages } from 'src/enrichment/discover-key-pages';
import { enqueueBackgroundJobs } from 'src/jobs/background-jobs';
import {
  type CheckFrequency,
  type KeyPage,
  type TrackedPageType,
  type TrackPageInput,
  type WatchCompanyInput,
} from 'src/types/firecrawl.types';
import {
  createTrackedPage,
  getCompanyById,
  listTrackedPagesByCompany,
  type TrackedPageRecord,
  updateTrackedPage,
} from 'src/utils/crm-client';
import { normalizeTargetUrl } from 'src/utils/firecrawl-client';
import { truncateText } from 'src/utils/format-helpers';
import {
  comparableUrl,
  guessTrackedPageType,
  TRACKABLE_PAGE_TYPES,
  TRACKED_PAGE_TYPE_LABELS,
} from 'src/utils/key-pages';
import { toErrorMessage } from 'src/utils/run-budget';

const DEFAULT_FREQUENCY: CheckFrequency = 'WEEKLY';

export type WatchCompanyResult = {
  success: boolean;
  status: number;
  message: string;
  error?: string;
  companyId?: string;
  watching?: boolean;
  activePages?: number;
  pages?: { id: string; url: string; pageType: string; isActive: boolean }[];
};

const requestBaselineChecks = async (trackedPageIds: string[]) => {
  if (trackedPageIds.length > 0) {
    await enqueueBackgroundJobs([
      { action: 'check-pages', trackedPageIds },
    ]).catch(() => undefined);
  }
};

const summarizePages = (pages: TrackedPageRecord[]) =>
  pages.map((page) => ({
    id: page.id,
    url: page.url ?? '',
    pageType: page.pageType ?? 'OTHER',
    isActive: page.isActive === true,
  }));

export const watchCompany = async (
  input: WatchCompanyInput,
  options: { keyPages?: KeyPage[]; isAutomatic?: boolean } = {},
): Promise<WatchCompanyResult> => {
  const company = await getCompanyById(input.companyId);

  if (!company) {
    return {
      success: false,
      status: 404,
      message: 'Company not found.',
      error: 'Company not found.',
    };
  }

  const existingPages = await listTrackedPagesByCompany(company.id);

  // Once pages exist the user owns them: automatic runs never undo a pause or a stop.
  if (options.isAutomatic === true && existingPages.length > 0) {
    const activePages = existingPages.filter((page) => page.isActive).length;

    return {
      success: true,
      status: 200,
      message: 'Tracked pages already set up.',
      companyId: company.id,
      watching: activePages > 0,
      activePages,
      pages: summarizePages(existingPages),
    };
  }

  if (input.watch === false) {
    for (const page of existingPages.filter((page) => page.isActive)) {
      await updateTrackedPage(page.id, { isActive: false });
    }

    return {
      success: true,
      status: 200,
      message: `Stopped watching ${company.name ?? 'the company'}.`,
      companyId: company.id,
      watching: false,
      activePages: 0,
      pages: summarizePages(
        existingPages.map((page) => ({ ...page, isActive: false })),
      ),
    };
  }

  const siteUrl = company.domainName?.primaryLinkUrl?.trim();

  if (!siteUrl) {
    return {
      success: false,
      status: 400,
      message: 'Set a domain on the company before watching it.',
      error: 'Company has no domain.',
    };
  }

  const homepageUrl = normalizeTargetUrl(siteUrl);
  const keyPages =
    options.keyPages ??
    (await resolveKeyPages({
      companyId: company.id,
      siteUrl: homepageUrl,
      timeoutMs: 45_000,
    }));
  const wantedTypes = input.pageTypes?.length
    ? input.pageTypes
    : TRACKABLE_PAGE_TYPES;
  const wanted = wantedTypes
    .map((type) => {
      const page = keyPages.find((keyPage) => keyPage.type === type);

      return page ? { type, url: page.url } : null;
    })
    .filter(
      (page): page is { type: TrackedPageType; url: string } => page !== null,
    );

  // Without any key page the homepage is still worth watching.
  if (wanted.length === 0) {
    wanted.push({ type: 'HOMEPAGE', url: homepageUrl });
  }

  const frequency = input.frequency ?? DEFAULT_FREQUENCY;
  const pagesToCheck: string[] = [];
  const byUrl = new Map(
    existingPages.map((page) => [comparableUrl(page.url ?? ''), page]),
  );

  for (const page of existingPages.filter((page) => !page.isActive)) {
    await updateTrackedPage(page.id, { isActive: true });
    page.isActive = true;
  }

  for (const target of wanted) {
    if (byUrl.has(comparableUrl(target.url))) {
      continue;
    }

    const trackedPageId = await createTrackedPage({
      name: truncateText(
        `${company.name ?? 'Company'} ${TRACKED_PAGE_TYPE_LABELS[target.type].toLowerCase()}`,
        200,
      ),
      url: target.url,
      pageType: target.type,
      isActive: true,
      checkFrequency: frequency,
      checkStatus: 'PENDING',
      changeCount: 0,
      companyId: company.id,
    });

    if (trackedPageId) {
      pagesToCheck.push(trackedPageId);
      existingPages.push({
        id: trackedPageId,
        url: target.url,
        pageType: target.type,
        isActive: true,
      });
    }
  }

  await requestBaselineChecks(pagesToCheck);

  const activePages = existingPages.filter((page) => page.isActive).length;

  return {
    success: true,
    status: 200,
    message: `Watching ${activePages} page(s) on ${company.name ?? homepageUrl}.`,
    companyId: company.id,
    watching: true,
    activePages,
    pages: summarizePages(existingPages),
  };
};

export const trackPage = async (
  input: TrackPageInput,
): Promise<WatchCompanyResult> => {
  const company = await getCompanyById(input.companyId);

  if (!company) {
    return {
      success: false,
      status: 404,
      message: 'Company not found.',
      error: 'Company not found.',
    };
  }

  const url = normalizeTargetUrl(input.url);
  const existingPages = await listTrackedPagesByCompany(company.id);
  const existing = existingPages.find(
    (page) => comparableUrl(page.url ?? '') === comparableUrl(url),
  );

  if (existing) {
    if (!existing.isActive) {
      await updateTrackedPage(existing.id, { isActive: true });
    }

    return {
      success: true,
      status: 200,
      message: `Already tracking ${url}.`,
      companyId: company.id,
      watching: true,
      pages: summarizePages(existingPages),
    };
  }

  const pageType =
    input.pageType ??
    guessTrackedPageType(url, company.domainName?.primaryLinkUrl ?? url);
  const trackedPageId = await createTrackedPage({
    name: truncateText(
      `${company.name ?? 'Company'} ${TRACKED_PAGE_TYPE_LABELS[pageType].toLowerCase()}`,
      200,
    ),
    url,
    pageType,
    isActive: true,
    checkFrequency: input.frequency ?? DEFAULT_FREQUENCY,
    checkStatus: 'PENDING',
    changeCount: 0,
    companyId: company.id,
  });

  if (trackedPageId) {
    await requestBaselineChecks([trackedPageId]);
  }

  return {
    success: true,
    status: 200,
    message: `Tracking ${url}.`,
    companyId: company.id,
    watching: true,
  };
};

export const setTrackedPageActive = async (
  trackedPageId: string,
  isActive: boolean,
): Promise<WatchCompanyResult> => {
  await updateTrackedPage(trackedPageId, { isActive });

  if (isActive) {
    await requestBaselineChecks([trackedPageId]);
  }

  return {
    success: true,
    status: 200,
    message: isActive ? 'Page tracking resumed.' : 'Page tracking paused.',
  };
};

export const requestCompanyPageChecks = async (
  companyId: string,
): Promise<WatchCompanyResult> => {
  const pages = (await listTrackedPagesByCompany(companyId)).filter(
    (page) => page.isActive,
  );

  await requestBaselineChecks(pages.map((page) => page.id));

  return {
    success: true,
    status: 200,
    message:
      pages.length > 0
        ? `Checking ${pages.length} page(s) now. Changes show up as web signals.`
        : 'No active tracked pages for this company.',
    companyId,
    activePages: pages.length,
  };
};

export const handleWatchCompany = async (
  input: WatchCompanyInput,
): Promise<WatchCompanyResult> => {
  try {
    if (!isNonEmptyString(input.companyId?.trim())) {
      return {
        success: false,
        status: 400,
        message: 'companyId is required.',
        error: 'companyId is required.',
      };
    }

    return await watchCompany({ ...input, companyId: input.companyId.trim() });
  } catch (error) {
    const message = toErrorMessage(error);

    return {
      success: false,
      status: 500,
      message: `Watching failed: ${message}`,
      error: message,
    };
  }
};
