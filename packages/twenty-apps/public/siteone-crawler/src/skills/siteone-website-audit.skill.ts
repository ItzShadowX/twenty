import { defineSkill } from 'twenty-sdk/define';

import { UI_IDS } from 'src/constants/universal-identifiers';

export default defineSkill({
  universalIdentifier: UI_IDS.skill,
  name: 'siteone-website-audit',
  label: 'SiteOne Website Audit',
  description:
    'Crawl company websites with SiteOne Crawler and turn technical SEO, broken links, security and site health findings into personalized outreach.',
  icon: 'IconSitemap',
  content: [
    'You have the `siteone_audit_website` tool. It crawls a whole website with SiteOne Crawler and returns quality scores (0-10) for performance, SEO, security, accessibility and best practices, broken links, server errors, pages missing titles, meta descriptions or H1 headings, slow pages, the biggest fixes and outreach talking points.',
    '',
    'Guidelines:',
    '- For a Company already in the CRM, read its SiteOne fields first (siteoneQualityScore, siteoneSeoScore, siteoneBrokenLinks, siteoneInsights, siteoneCrawledAt). Call the tool with `companyId` to get the latest saved crawl with full findings. It queues a new crawl only when there is none, or when you pass `refresh: true`; a queued crawl takes a few minutes and is saved on the company.',
    '- Use `url` without `companyId` for a site that is not in the CRM; it crawls right away (1 to 10 minutes) and saves nothing. Keep `maxUrls` small (50-100) for a quick look.',
    '- Scores of 9-10 are excellent, 7-8.9 good, 5-6.9 fair and below 5 poor.',
    '- When writing outreach, lead with one or two concrete, verifiable findings (for example "/pricing links to /old-plans, which returns 404" or "12 pages have no meta description"), explain the business cost (lost visitors, weaker Google listings, trust warnings) and suggest the fix. Quote paths and counts, not raw scores.',
    '- If the site is in good shape, say so and pick another angle instead of inventing problems.',
  ].join('\n'),
});
