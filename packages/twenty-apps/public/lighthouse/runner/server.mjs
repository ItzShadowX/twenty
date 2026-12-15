import { timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';

import * as chromeLauncher from 'chrome-launcher';
import lighthouse from 'lighthouse';
import desktopConfig from 'lighthouse/core/config/desktop-config.js';

import { assertPublicTarget, TargetError } from './target-guard.mjs';

const PORT = Number(process.env.PORT ?? 8080);
const TOKEN = process.env.LIGHTHOUSE_RUNNER_TOKEN?.trim() ?? '';
const MAX_CONCURRENCY = Math.max(1, Number(process.env.MAX_CONCURRENCY ?? 1));
const MAX_QUEUE = Math.max(1, Number(process.env.MAX_QUEUE ?? 20));
const AUDIT_TIMEOUT_MS = Math.max(
  30_000,
  Number(process.env.AUDIT_TIMEOUT_MS ?? 120_000),
);
const ALLOW_PRIVATE_TARGETS = process.env.ALLOW_PRIVATE_TARGETS === 'true';
const CATEGORY_IDS = {
  PERFORMANCE: 'performance',
  ACCESSIBILITY: 'accessibility',
  BEST_PRACTICES: 'best-practices',
  SEO: 'seo',
};
const DEFAULT_CATEGORIES = Object.values(CATEGORY_IDS);
const CHROME_FLAGS = [
  '--headless=new',
  '--no-sandbox',
  '--disable-gpu',
  '--disable-dev-shm-usage',
  '--no-first-run',
  '--no-default-browser-check',
];

let runningCount = 0;
const waiting = [];

const sendJson = (response, status, body) => {
  response.writeHead(status, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify(body));
};

const sendError = (response, status, message) =>
  sendJson(response, status, { error: { code: status, message } });

const isAuthorized = (request, url) => {
  if (TOKEN === '') {
    return true;
  }

  const header = request.headers.authorization ?? '';
  const provided = header.startsWith('Bearer ')
    ? header.slice(7).trim()
    : (url.searchParams.get('key') ?? '');
  const expected = Buffer.from(TOKEN);
  const actual = Buffer.from(provided);

  return actual.length === expected.length && timingSafeEqual(actual, expected);
};

const acquireSlot = () => {
  if (runningCount < MAX_CONCURRENCY) {
    runningCount += 1;

    return Promise.resolve();
  }

  return new Promise((resolve) => waiting.push(resolve));
};

const releaseSlot = () => {
  const next = waiting.shift();

  if (next) {
    next();
  } else {
    runningCount -= 1;
  }
};

// PageSpeed returns full audit details; the app only reads scores, metrics and savings, so the rest is dropped.
const trimResult = (lhr) => ({
  lighthouseVersion: lhr.lighthouseVersion,
  requestedUrl: lhr.requestedUrl,
  finalUrl: lhr.finalUrl,
  finalDisplayedUrl: lhr.finalDisplayedUrl,
  fetchTime: lhr.fetchTime,
  runtimeError: lhr.runtimeError,
  runWarnings: lhr.runWarnings,
  configSettings: { formFactor: lhr.configSettings?.formFactor },
  categories: Object.fromEntries(
    Object.entries(lhr.categories ?? {}).map(([key, category]) => [
      key,
      {
        id: category.id,
        title: category.title,
        score: category.score,
        auditRefs: category.auditRefs.map(({ id, weight, group }) => ({
          id,
          weight,
          group,
        })),
      },
    ]),
  ),
  audits: Object.fromEntries(
    Object.entries(lhr.audits ?? {}).map(([key, audit]) => [
      key,
      {
        id: audit.id,
        title: audit.title,
        score: audit.score,
        scoreDisplayMode: audit.scoreDisplayMode,
        displayValue: audit.displayValue,
        numericValue: audit.numericValue,
        metricSavings: audit.metricSavings,
        details: audit.details
          ? {
              type: audit.details.type,
              overallSavingsMs: audit.details.overallSavingsMs,
              overallSavingsBytes: audit.details.overallSavingsBytes,
            }
          : undefined,
      },
    ]),
  ),
});

const runAudit = async ({ url, strategy, categories }) => {
  const chrome = await chromeLauncher.launch({
    chromeFlags: CHROME_FLAGS,
    chromePath: process.env.CHROME_PATH || undefined,
  });
  let timeout;

  try {
    const audit = lighthouse(
      url,
      {
        port: chrome.port,
        output: 'json',
        logLevel: 'error',
        onlyCategories: categories,
      },
      strategy === 'desktop' ? desktopConfig : undefined,
    );
    const timedOut = new Promise((_, reject) => {
      timeout = setTimeout(
        () =>
          reject(
            new Error(
              `The audit did not finish within ${AUDIT_TIMEOUT_MS / 1000} seconds.`,
            ),
          ),
        AUDIT_TIMEOUT_MS,
      );
    });
    const result = await Promise.race([audit, timedOut]);

    if (!result?.lhr) {
      throw new Error('Lighthouse returned no result.');
    }

    return result.lhr;
  } finally {
    clearTimeout(timeout);
    try {
      await chrome.kill();
    } catch {
      // Chrome already exited.
    }
  }
};

const readCategories = (url) => {
  const requested = url.searchParams
    .getAll('category')
    .map((category) => CATEGORY_IDS[category.toUpperCase().replace(/-/g, '_')])
    .filter(Boolean);

  return requested.length > 0 ? [...new Set(requested)] : DEFAULT_CATEGORIES;
};

const handleRunPagespeed = async (request, response, url) => {
  if (!isAuthorized(request, url)) {
    return sendError(response, 401, 'Invalid or missing runner token.');
  }

  const rawTarget = url.searchParams.get('url');

  if (!rawTarget) {
    return sendError(response, 400, 'The url parameter is required.');
  }

  let target;

  try {
    target = await assertPublicTarget(rawTarget, {
      allowPrivateTargets: ALLOW_PRIVATE_TARGETS,
    });
  } catch (error) {
    return sendError(
      response,
      400,
      error instanceof TargetError ? error.message : 'Invalid url.',
    );
  }

  if (runningCount >= MAX_CONCURRENCY && waiting.length >= MAX_QUEUE) {
    return sendError(
      response,
      429,
      'The runner queue is full. Try again later.',
    );
  }

  const strategy =
    url.searchParams.get('strategy')?.toLowerCase() === 'desktop'
      ? 'desktop'
      : 'mobile';
  const startedAt = Date.now();

  await acquireSlot();

  try {
    const lhr = await runAudit({
      url: target.toString(),
      strategy,
      categories: readCategories(url),
    });

    if (lhr.runtimeError?.code && lhr.runtimeError.code !== 'NO_ERROR') {
      return sendError(
        response,
        500,
        `Lighthouse returned error: ${lhr.runtimeError.code}. ${lhr.runtimeError.message ?? ''}`.trim(),
      );
    }

    console.log(
      `Audited ${target.origin} (${strategy}) in ${Date.now() - startedAt} ms`,
    );

    return sendJson(response, 200, {
      id: target.toString(),
      analysisUTCTimestamp: new Date().toISOString(),
      lighthouseResult: trimResult(lhr),
    });
  } catch (error) {
    console.error(`Audit of ${target.origin} failed:`, error);

    return sendError(
      response,
      500,
      error instanceof Error ? error.message : 'The audit failed.',
    );
  } finally {
    releaseSlot();
  }
};

const server = createServer((request, response) => {
  const url = new URL(request.url ?? '/', 'http://runner');

  if (request.method === 'GET' && url.pathname === '/health') {
    return sendJson(response, 200, {
      status: 'ok',
      running: runningCount,
      queued: waiting.length,
    });
  }

  if (
    request.method === 'GET' &&
    (url.pathname === '/runPagespeed' || url.pathname.endsWith('/runPagespeed'))
  ) {
    request.socket.setTimeout(0);

    return void handleRunPagespeed(request, response, url).catch((error) => {
      console.error(error);

      if (!response.headersSent) {
        sendError(response, 500, 'Unexpected runner error.');
      }
    });
  }

  return sendError(response, 404, 'Not found.');
});

server.requestTimeout = 0;
server.listen(PORT, () => {
  console.log(
    `Lighthouse runner listening on :${PORT} (concurrency ${MAX_CONCURRENCY}, queue ${MAX_QUEUE}, token ${TOKEN ? 'required' : 'off'})`,
  );
});

const shutdown = () => server.close(() => process.exit(0));

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
