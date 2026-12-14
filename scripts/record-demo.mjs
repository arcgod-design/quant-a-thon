import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rename, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const DURATION_SECONDS = 182;
const ROOT = resolve(fileURLToPath(new URL('../', import.meta.url)));
const MEDIA_DIR = join(ROOT, 'media');
const NARRATION_PATH = join(MEDIA_DIR, 'narration.wav');
const OUTPUT_PATH = join(MEDIA_DIR, 'qboundary-demo.mp4');
const RAW_WEBM_PATH = join(tmpdir(), 'qboundary-demo-raw.webm');
const DEMO_URL = 'http://127.0.0.1:4173/?demo=1';

function log(message) {
  console.log(`[qboundary-demo] ${message}`);
}

function run(command, args) {
  log(`Running: ${command} ${args.join(' ')}`);
  return new Promise((resolveCommand, reject) => {
    const child = spawn(command, args, { stdio: 'inherit', windowsHide: true });
    child.once('error', reject);
    child.once('exit', (code, signal) => {
      if (code === 0) resolveCommand();
      else reject(new Error(`${command} exited with code ${code ?? 'null'} (${signal ?? 'no signal'})`));
    });
  });
}

async function ensureNarration() {
  await mkdir(MEDIA_DIR, { recursive: true });
  if (existsSync(NARRATION_PATH)) {
    log(`Using existing narration: ${NARRATION_PATH}`);
    return;
  }
  log('Generating narration.wav with Windows System.Speech.');
  await run('powershell.exe', [
    '-NoProfile',
    '-ExecutionPolicy', 'Bypass',
    '-File', join(ROOT, 'scripts', 'narrate.ps1'),
  ]);
  if (!existsSync(NARRATION_PATH)) throw new Error(`Narration was not created at ${NARRATION_PATH}`);
}

async function startStaticServer() {
  const contentTypes = {
    '.css': 'text/css; charset=utf-8',
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.mp4': 'video/mp4',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.wav': 'audio/wav',
    '.webm': 'video/webm',
  };
  const server = createServer(async (request, response) => {
    try {
      const pathname = decodeURIComponent(new URL(request.url, DEMO_URL).pathname);
      const relativePath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
      const filePath = resolve(ROOT, relativePath);
      if (filePath !== ROOT && !filePath.startsWith(`${ROOT}${sep}`)) {
        response.writeHead(403).end('Forbidden');
        return;
      }
      const body = await readFile(filePath);
      response.writeHead(200, {
        'Content-Type': contentTypes[extname(filePath).toLowerCase()] ?? 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      response.end(body);
    } catch (error) {
      response.writeHead(error.code === 'ENOENT' ? 404 : 400).end('Not found');
    }
  });

  await new Promise((resolveListen, reject) => {
    const onError = (error) => reject(error);
    server.once('error', onError);
    server.listen(4173, '127.0.0.1', () => {
      server.off('error', onError);
      resolveListen();
    });
  });
  log(`Static server listening at ${DEMO_URL}`);
  return server;
}

async function closeServer(server) {
  if (!server.listening) return;
  await new Promise((resolveClose) => server.close(resolveClose));
}

async function settleScroll(page) {
  await page.evaluate(() => new Promise((resolveScroll) => {
    let previous = window.scrollY;
    let stableFrames = 0;
    const check = () => {
      const current = window.scrollY;
      stableFrames = Math.abs(current - previous) < 0.5 ? stableFrames + 1 : 0;
      previous = current;
      if (stableFrames >= 4) resolveScroll();
      else requestAnimationFrame(check);
    };
    requestAnimationFrame(check);
  }));
}

async function scrollTo(page, selector, block = 'start') {
  await page.locator(selector).first().evaluate((element, alignment) => {
    element.scrollIntoView({ behavior: 'smooth', block: alignment });
  }, block);
  await settleScroll(page);
}

async function runTimeline(page, startedAt) {
  const waitUntil = async (second) => {
    const remaining = Math.ceil(startedAt + second * 1000 - Date.now());
    if (remaining > 0) await page.waitForTimeout(remaining); // Narration pacing only.
  };
  const caption = async (chapter, text) => {
    await page.evaluate(({ chapter: nextChapter, text: nextText }) => {
      window.qboundary.caption(nextChapter, nextText);
    }, { chapter, text });
  };
  const beat = async (at, chapter, text, action) => {
    await waitUntil(at);
    log(`${String(at).padStart(3, '0')}s — ${chapter}`);
    await caption(chapter, text);
    if (action) await action();
  };

  await beat(0, 'QBOUNDARY / LIVE DEMO',
    'The actual local website · a noiseless two-qubit statevector VQC, evaluated in your browser.');

  await beat(14, '01 / DATASET & PROBLEM',
    'Two curved classes · 48 training points + 24 held-out test points · identical splits for both models.',
    () => scrollTo(page, '#lab'));

  await beat(30, '01 / TWO MODELS, ONE SPLIT',
    'Logistic regression: raw x₁, x₂ and one linear boundary. VQC: nonlinear re-uploading features, entanglement and ⟨Z₀⟩ readout.',
    () => scrollTo(page, '.plot-grid', 'center'));

  await beat(43, '01 / LIVE TRAINING',
    'Start training: every epoch updates all angles with exact parameter-shift gradients. No canned metrics.',
    async () => {
      await scrollTo(page, '#trainBtn', 'center');
      await page.locator('#trainBtn').click();
      await page.waitForFunction(() => window.qboundary.epoch >= 3);
    });

  await beat(52, '01 / EXACT GRADIENTS',
    'Parameter shift evaluates each angle at θ ± π/2. The loss curve and both decision fields come from this live run.',
    async () => {
      await waitUntil(58); // Let viewers see the live run before the results beat.
      await page.waitForFunction(
        () => window.qboundary.epoch === 60 && !window.qboundary.running,
        null,
        { timeout: 15000 },
      );
    });

  await beat(69, '01 / HELD-OUT TEST RESULTS',
    'Accuracy is computed now on 24 unseen points, never hardcoded.',
    async () => {
      await scrollTo(page, '.plot-grid', 'center');
      const metrics = await page.evaluate(() => window.qboundary.metrics);
      const quantum = Math.round(metrics.quantum.accuracy * 100);
      const classical = Math.round(metrics.classical.accuracy * 100);
      await caption('01 / LIVE TEST RESULTS',
        `Computed now on the same 24 held-out points: VQC ${quantum}% · logistic regression ${classical}%. No accuracy value is hardcoded.`);
    });

  await beat(84, '01 / CHANGE THE EXPERIMENT',
    'Switch dataset, increase depth, then reset: incompatible parameters are never silently reused.',
    async () => {
      await scrollTo(page, '#dataset', 'center');
      await waitUntil(86);
      await page.locator('#dataset').selectOption('circles');
      await waitUntil(90);
      await page.locator('#depth').focus();
      await page.locator('#depth').press('ArrowRight');
      await page.waitForFunction(() => document.querySelector('#depthValue').textContent === '3 layers');
      await waitUntil(94);
      await page.locator('#resetBtn').click();
    });

  await beat(96, '01 / RESET & RETRAIN',
    'Concentric circles · three re-uploading layers · a fresh live training run.',
    async () => {
      await scrollTo(page, '#trainBtn', 'center');
      await page.locator('#trainBtn').click();
      await page.waitForFunction(() => window.qboundary.epoch >= 3);
    });

  await beat(104, '01 / NEW CONFIGURATION, NEW RESULTS',
    'The changed model is evaluated live on its own held-out split.',
    async () => {
      if (await page.evaluate(() => window.qboundary.running)) await page.locator('#trainBtn').click();
      const epoch = await page.evaluate(() => window.qboundary.epoch);
      await caption('01 / NEW CONFIGURATION, NEW RESULTS',
        `Concentric circles · depth 3 · live run reached epoch ${epoch}/60. Resampling next uses these actual parameters.`);
    });

  await beat(109, '02 / LOSS LANDSCAPE',
    'A real 23 × 23 grid: every pixel is a full training-set evaluation, not decoration.',
    async () => {
      await scrollTo(page, '#landscape');
      await waitUntil(115);
      await scrollTo(page, '#landscapeBtn', 'center');
      await page.locator('#landscapeBtn').click();
    });

  await beat(121, '02 / TWO-PARAMETER SLICE',
    'Only the first RY and RZ angles vary; other parameters stay fixed. Markers show the current θ and grid minimum.');

  await beat(130, '03 / BARREN PLATEAUS — SEPARATE STUDY',
    'Depth-8 random global circuits · 16 samples per qubit count · one parameter-shift gradient per sample.',
    () => scrollTo(page, '#plateau'));

  await beat(137, '03 / MEASURED GRADIENT VARIANCE',
    'A finite-sample scaling trend, not proof that every circuit is barren. This is not the two-qubit classifier.',
    async () => {
      await scrollTo(page, '#plateauBtn', 'center');
      await page.locator('#plateauBtn').click();
      await page.waitForFunction(() => document.querySelector('#plateauRatio').textContent !== '—');
    });

  await beat(151, '04 / METHOD & LIMITS',
    'Re-uploaded features · ring CNOTs · MSE optimization · exact parameter-shift gradients · held-out evaluation.',
    () => scrollTo(page, '#method'));

  await beat(161, '04 / NO QUANTUM-ADVANTAGE CLAIM',
    'Noiseless classical simulation. Two qubits cannot establish speedup; transparency is the goal.',
    () => scrollTo(page, '.limits', 'center'));

  await beat(173, 'SOURCE & DEMO REPOSITORY',
    'Run it and inspect the math: github.com/arcgod-design/quant-a-thon',
    () => scrollTo(page, 'footer', 'center'));

  await waitUntil(DURATION_SECONDS);
}

async function recordDemo() {
  await rm(RAW_WEBM_PATH, { force: true });
  const server = await startStaticServer();
  const recordingDir = await mkdtemp(join(tmpdir(), 'qboundary-record-'));
  let browser;
  let context;
  try {
    try {
      browser = await chromium.launch({ headless: true, channel: 'chrome' });
    } catch (error) {
      throw new Error(`Playwright Chromium could not launch. Install it with "npx playwright install chromium" when ready.\n${error.message}`);
    }
    context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      screen: { width: 1280, height: 720 },
      deviceScaleFactor: 1,
      reducedMotion: 'no-preference',
      recordVideo: { dir: recordingDir, size: { width: 1280, height: 720 } },
    });
    const startedAt = Date.now();
    const page = await context.newPage();
    const video = page.video();
    if (!video) throw new Error('Playwright did not create a video recording.');
    page.setDefaultTimeout(15000);
    await page.goto(DEMO_URL, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.qboundary
      && !document.querySelector('#demoOverlay').hidden
      && document.querySelector('#quantumAccuracy').textContent !== '—');
    log('Recording the 182-second timeline at 1280×720.');
    await runTimeline(page, startedAt);
    await context.close();
    context = null;
    const recordedPath = await video.path();
    await rename(recordedPath, RAW_WEBM_PATH);
    log(`Raw WebM finalized at ${RAW_WEBM_PATH}`);
    return RAW_WEBM_PATH;
  } finally {
    if (context) await context.close().catch(() => {});
    if (browser) await browser.close().catch(() => {});
    await rm(recordingDir, { recursive: true, force: true });
    await closeServer(server);
  }
}

async function mux(rawPath) {
  log('Muxing H.264 video and AAC narration; padding audio to exactly 182 seconds.');
  await run('ffmpeg', [
    '-y',
    '-i', rawPath,
    '-i', NARRATION_PATH,
    '-filter_complex', `[1:a]atempo=1.14,apad=whole_dur=${DURATION_SECONDS}[audio]`,
    '-map', '0:v:0',
    '-map', '[audio]',
    '-vf', 'tpad=stop_mode=clone:stop_duration=1',
    '-c:v', 'libx264',
    '-preset', 'medium',
    '-crf', '19',
    '-pix_fmt', 'yuv420p',
    '-c:a', 'aac',
    '-b:a', '160k',
    '-ar', '48000',
    '-t', String(DURATION_SECONDS),
    '-movflags', '+faststart',
    '-metadata', 'title=QBoundary - See a quantum model learn',
    OUTPUT_PATH,
  ]);
}

try {
  await ensureNarration();
  const skipRecording = process.env.SKIP_RECORD === '1';
  if (skipRecording && !existsSync(RAW_WEBM_PATH)) {
    throw new Error(`SKIP_RECORD=1 needs a retained raw recording at ${RAW_WEBM_PATH}. Run once without SKIP_RECORD first.`);
  }
  const rawPath = skipRecording ? RAW_WEBM_PATH : await recordDemo();
  if (skipRecording) log(`Skipping recording; using retained raw WebM: ${rawPath}`);
  await mux(rawPath);
  await rm(rawPath, { force: true });
  log(`Done: ${OUTPUT_PATH}`);
} catch (error) {
  console.error(`[qboundary-demo] ${error.stack ?? error.message}`);
  if (existsSync(RAW_WEBM_PATH)) console.error(`[qboundary-demo] Retained raw recording for SKIP_RECORD=1: ${RAW_WEBM_PATH}`);
  process.exitCode = 1;
}
