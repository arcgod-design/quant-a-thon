import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rename, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const DURATION_SECONDS = 220;
const ROOT = resolve(fileURLToPath(new URL('../', import.meta.url)));
const MEDIA = join(ROOT, 'media');
const NARRATION = join(MEDIA, 'narration.wav');
const OUTPUT = join(MEDIA, 'qboundary-demo.mp4');
const RAW = join(tmpdir(), 'qboundary-v2-demo-raw.webm');
const DEMO_URL = 'http://127.0.0.1:4173/?demo=1';
const log = message => console.log(`[qboundary-demo] ${message}`);

function run(command, args) {
  log(`Running: ${command} ${args.join(' ')}`);
  return new Promise((resolveRun, reject) => {
    const child = spawn(command, args, { stdio: 'inherit', windowsHide: true });
    child.once('error', reject);
    child.once('exit', (code, signal) => code === 0 ? resolveRun() : reject(new Error(`${command} exited ${code ?? signal}`)));
  });
}
async function ensureNarration() {
  await mkdir(MEDIA, { recursive: true });
  if (process.env.REUSE_AUDIO === '1' && existsSync(NARRATION)) return;
  await run('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(ROOT, 'scripts', 'narrate.ps1')]);
  if (!existsSync(NARRATION)) throw new Error('Narration was not created.');
}
async function startServer() {
  const types = { '.css': 'text/css', '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.mp4': 'video/mp4', '.png': 'image/png', '.svg': 'image/svg+xml', '.wav': 'audio/wav', '.webm': 'video/webm' };
  const server = createServer(async (request, response) => {
    try {
      const pathname = decodeURIComponent(new URL(request.url, DEMO_URL).pathname);
      const filePath = resolve(ROOT, pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, ''));
      if (filePath !== ROOT && !filePath.startsWith(`${ROOT}${sep}`)) return response.writeHead(403).end('Forbidden');
      const body = await readFile(filePath);
      response.writeHead(200, { 'Content-Type': `${types[extname(filePath)] || 'application/octet-stream'}; charset=utf-8`, 'Cache-Control': 'no-store' });
      response.end(body);
    } catch (error) { response.writeHead(error.code === 'ENOENT' ? 404 : 400).end('Not found'); }
  });
  await new Promise((resolveListen, reject) => { server.once('error', reject); server.listen(4173, '127.0.0.1', resolveListen); });
  return server;
}
async function settleScroll(page) {
  await page.evaluate(() => new Promise(resolveSettle => {
    let previous = window.scrollY, stable = 0;
    const check = () => {
      const current = window.scrollY;
      stable = Math.abs(current - previous) < 0.5 ? stable + 1 : 0;
      previous = current;
      stable >= 4 ? resolveSettle() : requestAnimationFrame(check);
    };
    requestAnimationFrame(check);
  }));
}
async function scrollTo(page, selector, block = 'start') {
  await page.locator(selector).first().evaluate((element, alignment) => element.scrollIntoView({ behavior: 'smooth', block: alignment }), block);
  await settleScroll(page);
}
async function runTimeline(page, startedAt) {
  const waitUntil = async second => {
    const remaining = Math.ceil(startedAt + second * 1000 - Date.now());
    if (remaining > 0) await page.waitForTimeout(remaining);
  };
  const caption = (chapter, text) => page.evaluate(({ chapter, text }) => window.qboundary.caption(chapter, text), { chapter, text });
  const beat = async (at, chapter, text, action) => {
    await waitUntil(at); log(`${at}s — ${chapter}`); await caption(chapter, text); if (action) await action();
  };
  await beat(0, 'QBOUNDARY 2.0 / QUANTUM ML WORKBENCH', 'The upgraded local-first workbench · real circuits, states, comparisons, and exports.');
  await beat(14, 'GUIDED LEARNING / FOUR LABS', 'A 25-minute course: linear limits, feature maps, quantum states, and trainability. Progress stays local.', async () => {
    await scrollTo(page, '#learn'); await page.locator('#lesson-tab-1').click(); await waitUntil(20); await page.locator('#lesson-tab-2').click();
  });
  await beat(30, 'WORKBENCH / THREE MODELS', 'Linear logistic regression, nonlinear RBF kernel ridge, and a two-qubit VQC share the same train/test split.', () => scrollTo(page, '#lab'));
  await beat(44, 'LIVE TRAINING / EXACT GRADIENTS', 'Every epoch updates all VQC angles with exact parameter-shift gradients. No canned boundary or metric.', async () => {
    await scrollTo(page, '#trainBtn', 'center'); await page.locator('#trainBtn').click();
    await page.waitForFunction(() => window.qboundary.epoch === 60 && !window.qboundary.running, null, { timeout: 20000 });
  });
  await beat(68, 'HELD-OUT RESULTS / HONEST CONTROL', 'Scores are computed now on 24 unseen points. RBF is a serious classical control, not a straw man.', async () => {
    await scrollTo(page, '.plot-grid', 'center');
    const metrics = await page.evaluate(() => window.qboundary.metrics);
    await caption('LIVE TEST RESULTS', `VQC ${Math.round(metrics.quantum.accuracy * 100)}% · linear ${Math.round(metrics.classical.accuracy * 100)}% · RBF ${Math.round(metrics.rbf.accuracy * 100)}%. A nonlinear boundary does not imply quantum advantage.`);
  });
  await beat(85, 'STATE LAB / BLOCH + AMPLITUDES', 'Probe the state: joint probabilities, phases, reduced Bloch vectors, expectation, and purity.', async () => {
    await page.evaluate(() => window.qboundary.setProbe(0.4, 0.6)); await scrollTo(page, '#state');
  });
  await beat(105, 'EXPORT / JSON + REAL QISKIT NOTEBOOK', 'Exports preserve the current data, parameters, metrics, circuit, and training loop.', async () => {
    await scrollTo(page, '.workbench-toolbar', 'center');
    const json = page.waitForEvent('download'); await page.locator('#exportJsonBtn').click(); (await json).suggestedFilename();
    const notebook = page.waitForEvent('download'); await page.locator('#notebookBtn').click(); (await notebook).suggestedFilename();
  });
  await beat(120, 'LOCAL CSV / YOUR OWN DATA', 'Import, validation, normalization, and splitting happen locally. Nothing is uploaded.', async () => {
    const rows = ['x1,x2,y', ...Array.from({ length: 12 }, (_, i) => `${i % 3},${Math.floor(i / 3)},${i < 6 ? 0 : 1}`)];
    await page.locator('#csvInput').setInputFiles({ name: 'classroom.csv', mimeType: 'text/csv', buffer: Buffer.from(rows.join('\n')) });
    await page.waitForFunction(() => document.querySelector('#dataset').value === 'custom'); await waitUntil(127);
    await page.locator('#dataset').selectOption('moons');
  });
  await beat(134, 'REPRODUCIBILITY / TEN INITIALIZATIONS', 'One lucky seed is not a result. Run a distribution with an unchanged protocol.', async () => {
    await scrollTo(page, '#benchmark'); await page.locator('#benchmarkBtn').click();
    await page.waitForFunction(() => window.qboundary.benchmarkComplete, null, { timeout: 60000 });
    await scrollTo(page, '.benchmark-grid', 'center');
  });
  await beat(158, 'OPTIMIZATION / LOSS GEOMETRY', 'Every landscape pixel is a full training-set evaluation. Only two angles vary; the others stay fixed.', async () => {
    await scrollTo(page, '#landscape'); await page.locator('#landscapeBtn').click();
  });
  await beat(174, 'TRAINABILITY / RANDOM GLOBAL CIRCUITS', 'A separate study: configurable depth, samples, and seeds with standard-error bars.', async () => {
    await scrollTo(page, '#trainability'); await page.locator('#plateauBtn').click();
    await page.locator('#plateauDepth').focus(); await page.locator('#plateauDepth').press('ArrowRight'); await page.locator('#plateauDepth').press('ArrowRight');
    await page.locator('#plateauSamples').selectOption('32'); await scrollTo(page, '.plateau-grid', 'center');
  });
  await beat(194, 'OPEN METHOD / LIGHT THEME', 'No account, telemetry, or runtime dependency. Light and dark themes support different teaching environments.', async () => {
    await page.locator('#themeBtn').click(); await scrollTo(page, '#method');
  });
  await beat(208, 'CONTINUE / LEARN, EXPORT, CONTRIBUTE', 'Read the educator guide, export to Qiskit, or contribute on GitHub. No quantum-advantage claims.', async () => {
    await page.locator('#themeBtn').click(); await scrollTo(page, 'footer', 'center');
  });
  await waitUntil(DURATION_SECONDS);
}
async function record() {
  await rm(RAW, { force: true });
  const server = await startServer();
  const directory = await mkdtemp(join(tmpdir(), 'qboundary-v2-record-'));
  let browser, context;
  try {
    browser = await chromium.launch({ headless: true, channel: process.env.CI ? 'chromium' : 'chrome' });
    context = await browser.newContext({ viewport: { width: 1280, height: 720 }, screen: { width: 1280, height: 720 }, deviceScaleFactor: 1, colorScheme: 'dark', acceptDownloads: true, recordVideo: { dir: directory, size: { width: 1280, height: 720 } } });
    const page = await context.newPage(), video = page.video();
    const errors = []; page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(20000);
    await page.goto(DEMO_URL, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.qboundary && !document.querySelector('#demoOverlay').hidden);
    const startedAt = Date.now(); log('Recording the 220-second v2 timeline at 1280×720.');
    await runTimeline(page, startedAt);
    if (errors.length) throw new Error(`Browser errors: ${errors.join(' | ')}`);
    await context.close(); context = null;
    const recorded = await video.path(); await rename(recorded, RAW);
    return RAW;
  } finally {
    if (context) await context.close().catch(() => {});
    if (browser) await browser.close().catch(() => {});
    await rm(directory, { recursive: true, force: true });
    await new Promise(resolveClose => server.close(resolveClose));
  }
}
async function mux(raw) {
  await run('ffmpeg', ['-y', '-i', raw, '-i', NARRATION,
    '-filter_complex', `[1:a]atempo=1.0,apad=whole_dur=${DURATION_SECONDS}[audio]`,
    '-map', '0:v:0', '-map', '[audio]', '-vf', 'tpad=stop_mode=clone:stop_duration=2',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '19', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-t', String(DURATION_SECONDS),
    '-movflags', '+faststart', '-metadata', 'title=QBoundary 2.0 - Quantum ML Workbench', OUTPUT]);
}
try {
  await ensureNarration();
  if (process.env.SKIP_RECORD === '1' && !existsSync(RAW)) throw new Error('SKIP_RECORD=1 requires a retained raw recording.');
  const raw = process.env.SKIP_RECORD === '1' ? RAW : await record();
  await mux(raw); await rm(raw, { force: true }); log(`Done: ${OUTPUT}`);
} catch (error) {
  console.error(`[qboundary-demo] ${error.stack || error.message}`);
  if (existsSync(RAW)) console.error(`[qboundary-demo] Retained raw recording: ${RAW}`);
  process.exitCode = 1;
}
