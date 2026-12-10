const TECHNOLOGY_SIGNATURES: { name: string; pattern: RegExp }[] = [
  {
    name: 'Google Analytics',
    pattern: /googletagmanager\.com\/gtag|google-analytics\.com/i,
  },
  { name: 'Google Tag Manager', pattern: /googletagmanager\.com\/gtm\.js/i },
  { name: 'Segment', pattern: /cdn\.segment\.com|analytics\.js\/v1/i },
  { name: 'Mixpanel', pattern: /cdn\.mxpnl\.com|mixpanel/i },
  { name: 'Amplitude', pattern: /cdn\.amplitude\.com|amplitude\.com\/libs/i },
  { name: 'PostHog', pattern: /posthog/i },
  { name: 'Hotjar', pattern: /static\.hotjar\.com/i },
  { name: 'HubSpot', pattern: /js\.hs-scripts\.com|js\.hsforms\.net|hubspot/i },
  { name: 'Marketo', pattern: /munchkin\.marketo\.net|mktoForms/i },
  { name: 'Salesforce Pardot', pattern: /pi\.pardot\.com|pardot/i },
  { name: 'Intercom', pattern: /widget\.intercom\.io|intercomcdn/i },
  { name: 'Drift', pattern: /js\.driftt\.com/i },
  { name: 'Zendesk', pattern: /static\.zdassets\.com|zendesk/i },
  { name: 'Crisp', pattern: /client\.crisp\.chat/i },
  { name: 'Stripe', pattern: /js\.stripe\.com/i },
  { name: 'Paddle', pattern: /cdn\.paddle\.com/i },
  { name: 'Shopify', pattern: /cdn\.shopify\.com|myshopify\.com/i },
  { name: 'WordPress', pattern: /wp-content\/|wp-includes\//i },
  { name: 'Webflow', pattern: /webflow\.(com|io)|data-wf-page/i },
  { name: 'Framer', pattern: /framerusercontent\.com|framer\.com\/m\//i },
  { name: 'Wix', pattern: /static\.wixstatic\.com|wix\.com/i },
  { name: 'Squarespace', pattern: /static1\.squarespace\.com|squarespace/i },
  { name: 'Next.js', pattern: /\/_next\/static\//i },
  { name: 'Nuxt', pattern: /\/_nuxt\//i },
  { name: 'Gatsby', pattern: /___gatsby/i },
  { name: 'Vercel', pattern: /vercel-insights|_vercel\/insights/i },
  {
    name: 'Cloudflare',
    pattern: /cdnjs\.cloudflare\.com|cf-beacon|cloudflareinsights/i,
  },
  { name: 'Calendly', pattern: /assets\.calendly\.com/i },
  { name: 'Typeform', pattern: /embed\.typeform\.com/i },
  { name: 'LinkedIn Insight', pattern: /snap\.licdn\.com/i },
  { name: 'Meta Pixel', pattern: /connect\.facebook\.net\/[^"']*fbevents/i },
  { name: 'Sentry', pattern: /browser\.sentry-cdn\.com|sentry\.io/i },
  { name: 'Optimizely', pattern: /cdn\.optimizely\.com/i },
  { name: 'Cookiebot', pattern: /consent\.cookiebot\.com/i },
  { name: 'OneTrust', pattern: /cdn\.cookielaw\.org|onetrust/i },
];

export const detectTechnologies = (rawHtml: string | undefined): string[] => {
  if (!rawHtml) {
    return [];
  }

  return TECHNOLOGY_SIGNATURES.filter(({ pattern }) =>
    pattern.test(rawHtml),
  ).map(({ name }) => name);
};
