const MAX_ROWS_PER_TABLE = 50;
const MAX_CELL_LENGTH = 300;

// Tables the Twenty app reads. The rest (per-header values, caching, analysis stats) can be megabytes on big sites.
const KEPT_TABLES = [
  '404',
  'redirects',
  'seo',
  'seo-headings',
  'non-unique-titles',
  'non-unique-descriptions',
  'security',
  'best-practices',
  'accessibility',
  'slowest-urls',
  'certificate-info',
  'content-types',
  'technologies',
];

// The app counts SEO gaps across every page, so this table keeps all rows, cut down to the columns it reads.
const UNCAPPED_TABLE_COLUMNS = {
  seo: [
    'urlPathAndQuery',
    'title',
    'description',
    'h1',
    'robotsIndex',
    'deniedByRobotsTxt',
    'indexing',
  ],
};

const HTML_RESULT_TYPE = 1;

const truncateRow = (row) =>
  Object.fromEntries(
    Object.entries(row).map(([key, value]) => [
      key,
      typeof value === 'string' && value.length > MAX_CELL_LENGTH
        ? `${value.slice(0, MAX_CELL_LENGTH)}…`
        : value,
    ]),
  );

export const trimReport = (report) => {
  const results = Array.isArray(report.results) ? report.results : [];
  const tables = Object.fromEntries(
    KEPT_TABLES.filter((key) => report.tables?.[key]).map((key) => {
      const table = report.tables[key];
      const rows = Array.isArray(table.rows) ? table.rows : [];
      const columns = UNCAPPED_TABLE_COLUMNS[key];
      const keptRows = columns
        ? rows.map((row) =>
            Object.fromEntries(
              columns
                .filter((column) => column in row)
                .map((column) => [column, row[column]]),
            ),
          )
        : rows.slice(0, MAX_ROWS_PER_TABLE);

      return [
        key,
        {
          title: table.title,
          totalRows: rows.length,
          rows: keptRows.map(truncateRow),
        },
      ];
    }),
  );

  return {
    crawler: {
      name: report.crawler?.name,
      version: report.crawler?.version,
      executedAt: report.crawler?.executedAt,
    },
    url: report.options?.url,
    qualityScores: report.qualityScores ?? null,
    stats: {
      ...report.stats,
      htmlPages: results.filter((result) => result.type === HTML_RESULT_TYPE)
        .length,
    },
    summary: {
      items: Array.isArray(report.summary?.items) ? report.summary.items : [],
    },
    tables,
  };
};

// Status -1 means no HTTP answer: DNS, TLS (often an incomplete certificate chain) or connection failure.
export const describeFailedReport = (report) => {
  const countByStatus = report?.stats?.countByStatus ?? {};
  const totalUrls = report?.stats?.totalUrls ?? 0;

  if (totalUrls > 0 && (countByStatus['-1'] ?? 0) === totalUrls) {
    return 'The website could not be reached. The domain may be wrong, the site may be down, or its SSL certificate chain may be incomplete.';
  }

  const critical = (report?.summary?.items ?? []).find(
    (item) => item.aplCode === 'analysis-manager-error',
  );

  return critical?.text ?? null;
};
