import assert from 'node:assert/strict';
import { resolve, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const media = join(root, 'media');
const startedAt = Date.now();
const summary = {
  status: 'running',
  protocol: 'file:// (browser context offline)',
  browser: 'Playwright Google Chrome channel',
  screenshots: [],
};
const pageErrors = [];
const consoleErrors = [];
let browser;

const closeTo = (actual, expected, tolerance = 1e-12) => {
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance,
    `Expected ${actual} to be within ${tolerance} of ${expected}`);
};
const finiteVector = vector => Array.isArray(vector)
  && vector.length === 3 && vector.every(value => Number.isFinite(value) && Math.abs(value) <= 1.01);

try {
  browser = await chromium.launch({ headless: true, channel: process.env.CI ? 'chromium' : 'chrome' });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    screen: { width: 1440, height: 1000 },
    deviceScaleFactor: 1,
    colorScheme: 'dark',
    reducedMotion: 'reduce',
    acceptDownloads: true,
  });
  await context.setOffline(true);
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => pageErrors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });

  const settle = async () => {
    await page.evaluate(() => new Promise(resolveFrame => {
      requestAnimationFrame(() => requestAnimationFrame(resolveFrame));
    }));
    await page.waitForTimeout(200);
  };
  const overflow = async label => {
    const result = await page.evaluate(() => ({
      viewportWidth: document.documentElement.clientWidth,
      documentWidth: document.documentElement.scrollWidth,
      bodyWidth: document.body.scrollWidth,
    }));
    result.label = label;
    result.hasOverflow = Math.max(result.documentWidth, result.bodyWidth) > result.viewportWidth;
    assert.equal(result.hasOverflow, false, `Horizontal overflow at ${label}: ${JSON.stringify(result)}`);
    return result;
  };
  const readDownload = async selector => {
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.locator(selector).click(),
    ]);
    const stream = await download.createReadStream();
    const chunks = [];
    for await (const chunk of stream) chunks.push(chunk);
    assert.equal(await download.failure(), null);
    return {
      filename: download.suggestedFilename(),
      content: Buffer.concat(chunks).toString('utf8'),
    };
  };

  const url = pathToFileURL(join(root, 'index.html')).href;
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => window.qboundary
    && window.qboundary.epoch === 0
    && document.querySelector('#quantumAccuracy').textContent !== '—');
  summary.url = url;
  summary.initialQBoundary = await page.evaluate(() => Boolean(window.qboundary));
  assert.equal(summary.initialQBoundary, true);
  summary.overflow = [await overflow('desktop initial')];

  await page.locator('#trainBtn').click();
  await page.waitForFunction(() => window.qboundary.epoch === 60 && !window.qboundary.running,
    null, { timeout: 60000 });
  const metrics = await page.evaluate(() => window.qboundary.metrics);
  assert.equal(await page.evaluate(() => window.qboundary.epoch), 60);
  closeTo(metrics.quantum.accuracy, 22 / 24);
  closeTo(metrics.classical.accuracy, 19 / 24);
  assert.ok(Number.isFinite(metrics.rbf.accuracy) && metrics.rbf.accuracy >= 0.75,
    `RBF accuracy must be finite and >= 0.75, got ${metrics.rbf.accuracy}`);
  assert.ok(Number.isFinite(metrics.rbf.loss), `RBF loss is not finite: ${metrics.rbf.loss}`);
  summary.training = {
    epoch: 60,
    quantumCorrect: 22,
    linearCorrect: 19,
    heldOut: 24,
    quantumAccuracy: metrics.quantum.accuracy,
    linearAccuracy: metrics.classical.accuracy,
    rbfAccuracy: metrics.rbf.accuracy,
    rbfLoss: metrics.rbf.loss,
    displayed: {
      quantum: await page.locator('#quantumAccuracy').textContent(),
      linear: await page.locator('#classicalAccuracy').textContent(),
      rbf: await page.locator('#rbfAccuracy').textContent(),
    },
  };
  summary.overflow.push(await overflow('desktop after training'));
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    const top = document.querySelector('#lab').getBoundingClientRect().top + window.scrollY - 20;
    window.scrollTo({ top, behavior: 'instant' });
  });
  await settle();
  await page.screenshot({
    path: join(media, 'workbench-desktop.png'),
    animations: 'disabled',
  });
  summary.screenshots.push('media/workbench-desktop.png');

  const quantumPlot = page.locator('#quantumPlot');
  const box = await quantumPlot.boundingBox();
  assert.ok(box && box.width > 52 && box.height > 52);
  const clickPosition = { x: box.width * 0.63, y: box.height * 0.42 };
  await quantumPlot.click({ position: clickPosition });
  const clickedCoordinates = await page.locator('#probeX, #probeY').evaluateAll(inputs => inputs.map(input => Number(input.value)));
  const expectedClick = [
    (clickPosition.x - 26) / (box.width - 52) * 3 - 1.5,
    (box.height - 26 - clickPosition.y) / (box.height - 52) * 3 - 1.5,
  ];
  closeTo(clickedCoordinates[0], expectedClick[0], 0.011);
  closeTo(clickedCoordinates[1], expectedClick[1], 0.011);

  await page.locator('#probeX').fill('0.4');
  await page.locator('#probeY').fill('0.6');
  await page.locator('#probeForm button[type="submit"]').click();
  const state = await page.evaluate(() => ({
    coordinates: [Number(document.querySelector('#probeX').value), Number(document.querySelector('#probeY').value)],
    expectation: document.querySelector('#probeExpectation').textContent,
    predictedClass: document.querySelector('#probeClass').textContent,
    probabilities: [...document.querySelectorAll('#amplitudeList .probability-cell')]
      .map(cell => Number.parseFloat(cell.textContent)),
    bloch: ['#bloch0Coords', '#bloch1Coords'].map(selector =>
      document.querySelector(selector).textContent.match(/-?\d+(?:\.\d+)?/g)?.map(Number)),
    purities: [Number(document.querySelector('#purity0').textContent),
      Number(document.querySelector('#purity1').textContent)],
  }));
  assert.deepEqual(state.coordinates, [0.4, 0.6]);
  assert.equal(state.probabilities.length, 4);
  assert.ok(state.probabilities.every(value => Number.isFinite(value) && value >= 0 && value <= 100));
  state.probabilitySum = state.probabilities.reduce((sum, value) => sum + value, 0);
  closeTo(state.probabilitySum, 100, 0.05);
  assert.ok(state.bloch.every(finiteVector), `Invalid Bloch coordinates: ${JSON.stringify(state.bloch)}`);
  assert.ok(state.purities.every(value => Number.isFinite(value) && value >= 0.5 && value <= 1),
    `Purities outside [0.5, 1]: ${state.purities}`);
  assert.ok(Number.isFinite(Number(state.expectation)));
  assert.match(state.predictedClass, /^CLASS [01]$/);
  summary.stateLab = state;
  await page.locator('#state').screenshot({
    path: join(media, 'state-lab.png'),
    animations: 'disabled',
  });
  summary.screenshots.push('media/state-lab.png');

  const oldPlateauSeed = await page.evaluate(() => window.qboundary.plateauSeed);
  await page.locator('#plateauBtn').click();
  const newPlateauSeed = await page.evaluate(() => window.qboundary.plateauSeed);
  assert.notEqual(newPlateauSeed, oldPlateauSeed);
  assert.match(await page.locator('#plateauStudyLabel').textContent(), new RegExp(`SEED ${newPlateauSeed}$`));
  summary.plateau = { before: oldPlateauSeed, after: newPlateauSeed };

  assert.equal(await page.locator('#benchmarkCount').inputValue(), '10');
  await page.locator('#benchmarkBtn').click();
  await page.waitForFunction(() => window.qboundary.benchmarkComplete, null, { timeout: 60000 });
  assert.equal(await page.evaluate(() => window.qboundary.benchmarkRuns), 10);
  assert.match(await page.locator('#benchmarkStatus').textContent(), /Completed 10 independent initializations/);
  summary.benchmark = {
    runs: 10,
    status: await page.locator('#benchmarkStatus').textContent(),
    vqc: await page.locator('#benchmarkVqc').textContent(),
    loss: await page.locator('#benchmarkLoss').textContent(),
  };
  summary.overflow.push(await overflow('desktop after benchmark'));

  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await settle();
  summary.overflow.push(await overflow('mobile 390x844 hero'));
  await page.screenshot({ path: join(media, 'workbench-mobile.png'), animations: 'disabled' });
  summary.screenshots.push('media/workbench-mobile.png');
  await page.setViewportSize({ width: 1440, height: 1000 });
  await settle();

  const benchmarkCsv = await readDownload('#benchmarkExportBtn');
  assert.equal(benchmarkCsv.filename, 'qboundary-moons-benchmark.csv');
  const benchmarkLines = benchmarkCsv.content.trim().split(/\r?\n/);
  assert.equal(benchmarkLines[0], 'seed,test_accuracy,train_loss');
  assert.equal(benchmarkLines.length, 11);
  const benchmarkResults = benchmarkLines.slice(1).map(line => {
    const [seed, testAccuracy, trainLoss] = line.split(',').map(Number);
    assert.ok(Number.isInteger(seed));
    assert.ok(Number.isFinite(testAccuracy) && testAccuracy >= 0 && testAccuracy <= 1);
    assert.ok(Number.isFinite(trainLoss) && trainLoss >= 0);
    return { seed, testAccuracy, trainLoss };
  });
  assert.deepEqual(benchmarkResults.map(run => run.seed), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  summary.benchmark.results = benchmarkResults;
  summary.benchmark.export = { filename: benchmarkCsv.filename, rows: benchmarkResults.length };

  const experimentDownload = await readDownload('#exportJsonBtn');
  assert.equal(experimentDownload.filename, 'qboundary-moons-epoch-60.json');
  const experiment = JSON.parse(experimentDownload.content);
  assert.equal(experiment.schema, 'qboundary.experiment.v1');
  assert.equal(experiment.config.datasetName, 'moons');
  assert.equal(experiment.config.epoch, 60);
  assert.equal(experiment.model.params.length, 8);
  assert.ok(experiment.model.params.every(Number.isFinite));
  assert.equal(experiment.train.length, 48);
  assert.equal(experiment.test.length, 24);
  closeTo(experiment.metrics.quantum.test.accuracy, 22 / 24);
  closeTo(experiment.metrics.linear.test.accuracy, 19 / 24);
  assert.equal(experiment.history.quantum.length, 61);
  assert.ok(experiment.history.quantum.every(Number.isFinite));
  assert.ok(Number.isFinite(Date.parse(experiment.createdAt)));

  const notebookDownload = await readDownload('#notebookBtn');
  assert.equal(notebookDownload.filename, 'qboundary-moons.ipynb');
  const notebook = JSON.parse(notebookDownload.content);
  assert.equal(notebook.nbformat, 4);
  assert.equal(notebook.metadata.kernelspec.language, 'python');
  assert.equal(notebook.cells.length, 4);
  assert.ok(notebook.cells.filter(cell => cell.cell_type === 'code').length >= 3);
  const notebookSource = notebook.cells.flatMap(cell => cell.source).join('');
  assert.match(notebookSource, /from qiskit import QuantumCircuit/);
  assert.match(notebookSource, /Statevector\.from_instruction/);
  assert.match(notebookSource, /parameter_shift_gradient/);
  assert.match(notebookSource, /EPOCHS = 60/);
  summary.downloads = {
    experiment: {
      filename: experimentDownload.filename,
      bytes: Buffer.byteLength(experimentDownload.content),
      schema: experiment.schema,
      trainRows: experiment.train.length,
      testRows: experiment.test.length,
      parameterCount: experiment.model.params.length,
    },
    qiskit: {
      filename: notebookDownload.filename,
      bytes: Buffer.byteLength(notebookDownload.content),
      nbformat: notebook.nbformat,
      cells: notebook.cells.length,
    },
  };

  const csvRows = ['x1,x2,y'];
  for (let index = 0; index < 6; index++) {
    csvRows.push(`${-1.2 + index * 0.12},${-0.9 + index * 0.08},0`);
  }
  for (let index = 0; index < 6; index++) {
    csvRows.push(`${0.4 + index * 0.12},${0.3 + index * 0.08},1`);
  }
  await page.locator('#csvInput').setInputFiles({
    name: 'balanced-12.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(`${csvRows.join('\n')}\n`),
  });
  await page.waitForFunction(() => document.querySelector('#dataset').value === 'custom'
    && document.querySelector('#actionStatus').textContent.includes('Imported 12 local points'));
  const custom = await page.evaluate(() => ({
    selected: document.querySelector('#dataset').value,
    option: document.querySelector('#dataset option[value="custom"]').textContent,
    meta: document.querySelector('#datasetMeta').textContent,
    action: document.querySelector('#actionStatus').textContent,
    errorHidden: document.querySelector('#dataError').hidden,
    snapshot: window.qboundary.snapshot,
  }));
  assert.equal(custom.selected, 'custom');
  assert.match(custom.option, /balanced-12\.csv/);
  assert.match(custom.meta, /balanced-12\.csv · 8 train \/ 4 test · normalized locally/);
  assert.match(custom.action, /12 local points · 8 train \/ 4 test · features normalized/);
  assert.equal(custom.errorHidden, true);
  assert.equal(custom.snapshot.config.datasetName, 'balanced-12.csv');
  assert.equal(custom.snapshot.train.length, 8);
  assert.equal(custom.snapshot.test.length, 4);
  const customPoints = [...custom.snapshot.train, ...custom.snapshot.test];
  assert.equal(customPoints.length, 12);
  assert.ok(customPoints.every(point => point.x.every(value => Number.isFinite(value) && Math.abs(value) <= 1.2)));
  assert.deepEqual([0, 1].map(label => customPoints.filter(point => point.y === label).length), [6, 6]);
  summary.customCsv = {
    filename: custom.snapshot.config.datasetName,
    rows: customPoints.length,
    train: custom.snapshot.train.length,
    test: custom.snapshot.test.length,
    classCounts: [6, 6],
    meta: custom.meta,
  };

  const lessonProgress = [];
  for (let index = 0; index < 4; index++) {
    await page.locator(`#lesson-tab-${index}`).click();
    assert.equal(await page.locator(`#lesson-tab-${index}`).getAttribute('aria-selected'), 'true');
    await page.locator('#lessonCompleteBtn').click();
    assert.equal(await page.locator('#lessonProgressText').textContent(), `${index + 1} / 4`);
    assert.equal(await page.locator('#lessonProgress').evaluate(progress => progress.value), index + 1);
    assert.ok(await page.locator(`#lesson-tab-${index}`).evaluate(tab => tab.classList.contains('completed')));
    lessonProgress.push(index + 1);
  }
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('qboundary-lessons'))), [0, 1, 2, 3]);
  summary.lessons = { completed: lessonProgress.length, progress: '4 / 4', persisted: true };

  const initialTheme = await page.locator('html').getAttribute('data-theme');
  assert.equal(initialTheme, 'dark');
  await page.locator('#themeBtn').click();
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'light');
  assert.equal(await page.locator('#themeBtn').getAttribute('aria-pressed'), 'true');
  assert.equal(await page.evaluate(() => localStorage.getItem('qboundary-theme')), 'light');
  summary.overflow.push(await overflow('desktop light theme'));
  await page.locator('#themeBtn').click();
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
  assert.equal(await page.locator('#themeBtn').getAttribute('aria-pressed'), 'false');
  assert.equal(await page.evaluate(() => localStorage.getItem('qboundary-theme')), 'dark');
  summary.themes = ['dark', 'light', 'dark'];
  summary.overflow.push(await overflow('desktop final'));
  summary.overflowChecksPassed = summary.overflow.length;

  assert.deepEqual(pageErrors, [], `Page errors: ${pageErrors.join('; ')}`);
  assert.deepEqual(consoleErrors, [], `Console errors: ${consoleErrors.join('; ')}`);
  summary.status = 'pass';
} catch (error) {
  summary.status = 'fail';
  summary.failure = error.stack || error.message;
  process.exitCode = 1;
} finally {
  if (browser) await browser.close().catch(() => {});
  summary.pageErrors = pageErrors;
  summary.consoleErrors = consoleErrors;
  summary.durationMs = Date.now() - startedAt;
  console.log(JSON.stringify(summary, null, 2));
}
