import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const browser = await chromium.launch({ headless: true, channel: process.env.CI ? 'chromium' : 'chrome' });
const results = [];
try {
  for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
    for (const colorScheme of ['dark', 'light']) {
      const context = await browser.newContext({ viewport, colorScheme, reducedMotion: 'reduce' });
      const page = await context.newPage();
      await page.goto(pathToFileURL(resolve('index.html')).href);
      await page.waitForFunction(() => window.qboundary);
      const report = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      results.push({ viewport: `${viewport.width}x${viewport.height}`, colorScheme, violations: report.violations.map(item => ({ id: item.id, impact: item.impact, help: item.help, nodes: item.nodes.map(node => node.target) })) });
      await context.close();
    }
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 2));
const violations = results.flatMap(result => result.violations);
if (violations.length) throw new Error(`${violations.length} accessibility rule violations found.`);
console.log('Accessibility: PASS — dark/light, desktop/mobile, WCAG A/AA rules.');
