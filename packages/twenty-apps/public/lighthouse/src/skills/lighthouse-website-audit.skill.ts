import { defineSkill } from 'twenty-sdk/define';

import { UI_IDS } from 'src/constants/universal-identifiers';

export default defineSkill({
  universalIdentifier: UI_IDS.skill,
  name: 'lighthouse-website-audit',
  label: 'Lighthouse Website Audit',
  description:
    'Audit company websites with Google Lighthouse and turn performance, Core Web Vitals, accessibility and SEO findings into personalized outreach.',
  icon: 'IconGauge',
  content: [
    'You have the `lighthouse_audit_website` tool. It runs Google Lighthouse on a website and returns scores (0-100) for performance, accessibility, best practices and SEO, lab Core Web Vitals (LCP, CLS, TBT), real-user field data when Google has it, the biggest speed fixes, failing checks and outreach talking points.',
    '',
    'Guidelines:',
    '- For a Company already in the CRM, read its Lighthouse fields first (lighthousePerformanceScore, lighthouseSeoScore, lighthouseLcpSeconds, lighthouseInsights, lighthouseAuditedAt). Run the tool with `companyId` only when they are missing, failed or older than about 30 days. Passing `companyId` saves the result on the company.',
    '- Use `url` without `companyId` for a quick look at a site that is not in the CRM; nothing is saved.',
    '- An audit takes 20 to 60 seconds. Audit one site at a time unless the user asks for more.',
    '- Scores of 90+ are good, 50-89 need improvement and below 50 are poor. LCP over 2.5 s, CLS over 0.1 and TBT over 200 ms fail Google thresholds.',
    '- When writing outreach, lead with one or two concrete, verifiable findings in plain language (for example "your homepage takes 5.8 s to show its main content on mobile"), tie them to a business cost (lost visitors, lower Google rankings, fewer conversions) and suggest the top fix. Do not paste raw scores without context, and never overstate: Lighthouse lab data varies between runs.',
    '- If a site already scores well, say so and recommend another angle instead of inventing problems.',
  ].join('\n'),
});
