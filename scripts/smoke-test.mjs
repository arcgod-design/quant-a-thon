import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const browser = await chromium.launch({ headless: true, channel: process.env.CI ? 'chromium' : 'chrome' });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
try {
  await page.goto(pathToFileURL(resolve('index.html')).href);
  await page.waitForFunction(() => window.qboundary && document.querySelector('#quantumAccuracy').textContent !== '—');
  await page.locator('#trainBtn').click();
  await page.waitForFunction(() => window.qboundary.epoch === 60 && !window.qboundary.running, null, { timeout: 20000 });
  const result = await page.evaluate(() => ({
    epoch: window.qboundary.epoch,
    quantum: window.qboundary.metrics.quantum.accuracy,
    classical: window.qboundary.metrics.classical.accuracy,
    plateau: document.querySelector('#plateauRatio').textContent,
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth
  }));
  if (result.quantum < 0.75 || errors.length || result.overflow) throw new Error(JSON.stringify({ result, errors }));
  console.log(JSON.stringify({ fileProtocol: 'PASS', ...result, errors }, null, 2));
} finally {
  await browser.close();
}
