import { chromium } from 'playwright-core';

const token = process.env.BROWSER_TOKEN ?? '';

if (!/^[A-Za-z0-9_-]{32,}$/.test(token)) {
  console.error('BROWSER_TOKEN must be at least 32 URL-safe characters');
  process.exit(1);
}

const server = await chromium.launchServer({
  host: '0.0.0.0',
  port: 3000,
  wsPath: `/${token}`,
  headless: true,
  chromiumSandbox: true,
  args: ['--disable-dev-shm-usage', '--disable-blink-features=AutomationControlled'],
});

let isShuttingDown = false;

server.process().on('exit', () => {
  if (!isShuttingDown) {
    process.exit(1);
  }
});

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, async () => {
    isShuttingDown = true;

    try {
      await server.close();
    } finally {
      process.exit(0);
    }
  });
}

console.log('LinkedIn browser server listening on port 3000');
