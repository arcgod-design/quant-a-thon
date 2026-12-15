import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, makeCustomDataset } from './data.js';

const validCsv = (header = 'x1,x2,y') => [
  header,
  '0,0,0', '1,1,0', '2,2,0', '3,3,0',
  '4,4,1', '5,5,1', '6,6,1', '7,7,1',
].join('\n');

test('parseCsv accepts quoted headers/fields, CRLF, blank lines, and both signatures', () => {
  const quoted = validCsv('"x1","x2","y"')
    .split('\n')
    .map((row, i) => i ? row.split(',').map(value => `"${value}"`).join(',') : row)
    .join('\r\n');
  const points = parseCsv(`\r\n${quoted}\r\n\r\n`);
  assert.equal(points.length, 8);
  assert.deepEqual(points[0], { x: [0, 0], y: 0 });
  assert.deepEqual(points.at(-1), { x: [7, 7], y: 1 });
  assert.deepEqual(parseCsv(validCsv('x0,x1,label')), points);
});

test('parseCsv accepts exactly three numeric columns without a header', () => {
  const points = parseCsv(validCsv().split('\n').slice(1).join('\n'));
  assert.equal(points.length, 8);
  assert.deepEqual(points[3], { x: [3, 3], y: 0 });
  assert.deepEqual(points[4], { x: [4, 4], y: 1 });
});

test('parseCsv rejects malformed quoting and escaped quotes do not bypass numeric validation', () => {
  assert.throws(() => parseCsv(validCsv().replace('0,0,0', '"0,0,0')), /unterminated quoted field/i);
  assert.throws(() => parseCsv(validCsv().replace('0,0,0', '0"0,0,0')), /malformed quoting/i);
  assert.throws(() => parseCsv(validCsv().replace('0,0,0', '"0"x,0,0')), /malformed quoting/i);
  assert.throws(() => parseCsv(validCsv().replace('0,0,0', '"0""0",0,0')), /non-finite/i);
});

test('parseCsv reports invalid values, headers, labels, dimensions, and class sizes', () => {
  assert.throws(() => parseCsv(validCsv().replace('0,0,0', ',0,0')), /empty cell/i);
  assert.throws(() => parseCsv(validCsv().replace('0,0,0', 'Infinity,0,0')), /non-finite/i);
  assert.throws(() => parseCsv(validCsv().replace('0,0,0', '0,0,2')), /label.*0 or 1/i);
  assert.throws(() => parseCsv(validCsv('x1,x1,y')), /duplicate.*headers/i);
  assert.throws(() => parseCsv(validCsv('a,b,c')), /expected headers/i);
  assert.throws(() => parseCsv(validCsv().replace('x1,x2,y', 'x1,x2')), /exactly 3 columns/i);
  assert.throws(() => parseCsv(validCsv().replace('3,3,0\n', '')), /at least 4 points/i);
});

test('parseCsv enforces the 300 data-row limit', () => {
  const rows = Array.from({ length: 301 }, (_, i) => `${i},${i + 1},${i % 2}`);
  assert.throws(() => parseCsv(['x1,x2,y', ...rows].join('\n')), /300 data-row limit/i);
});

test('makeCustomDataset is deterministic, normalized, split per class, and non-mutating', () => {
  const points = Array.from({ length: 12 }, (_, i) => ({ x: [i * 2 - 10, 7], y: i < 6 ? 0 : 1 }));
  const original = structuredClone(points);
  const first = makeCustomDataset(points);
  const second = makeCustomDataset(points);

  assert.deepEqual(first, second);
  assert.deepEqual(points, original);
  assert.deepEqual(first.normalization, [{ min: -10, max: 12 }, { min: 7, max: 7 }]);
  assert.equal(first.train.length, 8);
  assert.equal(first.test.length, 4);
  for (const y of [0, 1]) {
    assert.equal(first.train.filter(point => point.y === y).length, 4);
    assert.equal(first.test.filter(point => point.y === y).length, 2);
  }
  const all = [...first.train, ...first.test];
  assert.ok(all.every(point => point.x[0] >= -1.2 && point.x[0] <= 1.2 && point.x[1] === 0));
  assert.ok(all.some(point => point.x[0] === -1.2));
  assert.ok(all.some(point => point.x[0] === 1.2));
  assert.notEqual(first.train[0].x, points[0].x);
  assert.deepEqual(Object.keys(first.train), first.train.map((_, i) => String(i)));
});

test('makeCustomDataset guarantees a held-out point and validates direct input', () => {
  const tiny = makeCustomDataset([
    { x: [0, 0], y: 0 }, { x: [1, 1], y: 0 },
    { x: [2, 2], y: 1 }, { x: [3, 3], y: 1 },
  ]);
  assert.equal(tiny.test.filter(point => point.y === 0).length, 1);
  assert.equal(tiny.test.filter(point => point.y === 1).length, 1);
  assert.throws(() => makeCustomDataset([{ x: [NaN, 0], y: 0 }]), /non-finite/i);
  assert.throws(() => makeCustomDataset([{ x: [0, 0], y: 2 }]), /label/i);
  assert.throws(() => makeCustomDataset([{ x: [0], y: 0 }]), /two features/i);
});
