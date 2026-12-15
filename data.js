function parseRows(text) {
  const rows = [];
  let row = [], field = '', inQuotes = false, afterQuote = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
          afterQuote = true;
        }
      } else {
        field += char;
      }
      continue;
    }

    const newline = char === '\n' || char === '\r';
    if (afterQuote) {
      if (char === ',') {
        row.push(field);
        field = '';
        afterQuote = false;
      } else if (newline) {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
        afterQuote = false;
        if (char === '\r' && text[i + 1] === '\n') i++;
      } else {
        throw new Error(`Malformed quoting in CSV record ${rows.length + 1}`);
      }
      continue;
    }

    if (char === '"') {
      if (field.length) throw new Error(`Malformed quoting in CSV record ${rows.length + 1}`);
      inQuotes = true;
    } else if (char === ',') {
      row.push(field);
      field = '';
    } else if (newline) {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      if (char === '\r' && text[i + 1] === '\n') i++;
    } else {
      field += char;
    }
  }

  if (inQuotes) throw new Error('Malformed quoting: unterminated quoted field');
  row.push(field);
  rows.push(row);
  return rows.filter(row => row.length !== 1 || row[0].trim() !== '');
}

function numericCell(cell, row, column) {
  const text = cell.trim();
  if (!text) throw new Error(`Empty cell at CSV record ${row}, column ${column}`);
  const value = Number(text);
  if (!Number.isFinite(value)) throw new Error(`Non-finite value at CSV record ${row}, column ${column}`);
  return value;
}

export function parseCsv(text) {
  if (typeof text !== 'string') throw new TypeError('CSV input must be a string');
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const rows = parseRows(text);
  if (!rows.length) throw new Error('CSV contains no data');
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].length !== 3) throw new Error(`CSV record ${i + 1} must contain exactly 3 columns`);
  }

  // Numeric-looking invalid values (NaN/Infinity) still count as data, so they
  // receive a value error rather than being mistaken for an unknown header.
  const numericLike = cell => {
    const value = cell.trim();
    return !value || !Number.isNaN(Number(value)) || /^[+-]?(?:Infinity|NaN)$/i.test(value);
  };
  const hasHeader = !rows[0].every(numericLike);
  let dataRows = rows;
  let firstDataRecord = 1;

  if (hasHeader) {
    const header = rows[0].map(cell => cell.trim().toLowerCase());
    if (new Set(header).size !== header.length) throw new Error('Duplicate CSV headers are not allowed');
    const valid = [['x1', 'x2', 'y'], ['x0', 'x1', 'label']]
      .some(signature => signature.every((name, i) => header[i] === name));
    if (!valid) throw new Error('Expected headers x1,x2,y or x0,x1,label, or exactly 3 columns without a header');
    dataRows = rows.slice(1);
    firstDataRecord = 2;
  }

  if (dataRows.length > 300) throw new Error('CSV exceeds the 300 data-row limit for stable in-browser RBF fitting');
  const points = dataRows.map((row, i) => {
    const record = firstDataRecord + i;
    const values = row.map((cell, column) => numericCell(cell, record, column + 1));
    if (values[2] !== 0 && values[2] !== 1) {
      throw new Error(`Label at CSV record ${record} must be 0 or 1`);
    }
    return { x: [values[0], values[1]], y: values[2] };
  });

  const counts = [0, 0];
  for (const point of points) counts[point.y]++;
  if (counts[0] < 4 || counts[1] < 4) {
    throw new Error(`Each class needs at least 4 points (class 0: ${counts[0]}, class 1: ${counts[1]})`);
  }
  return points;
}

function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shufflePoints(items, random) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
}

export function makeCustomDataset(points) {
  if (!Array.isArray(points) || !points.length) throw new Error('Custom dataset must be a nonempty array');
  const cloned = points.map((point, i) => {
    if (!point || !Array.isArray(point.x) || point.x.length !== 2) {
      throw new Error(`Point ${i + 1} must have exactly two features`);
    }
    if (!point.x.every(Number.isFinite)) throw new Error(`Point ${i + 1} contains a non-finite feature`);
    if (point.y !== 0 && point.y !== 1) throw new Error(`Point ${i + 1} label must be 0 or 1`);
    return { x: [...point.x], y: point.y };
  });

  const normalization = [0, 1].map(feature => {
    let min = Infinity, max = -Infinity;
    for (const point of cloned) {
      min = Math.min(min, point.x[feature]);
      max = Math.max(max, point.x[feature]);
    }
    return { min, max };
  });

  const classes = [[], []];
  for (const point of cloned) {
    const x = point.x.map((value, feature) => {
      const { min, max } = normalization[feature];
      if (min === max) return 0;
      const midpoint = (min + max) / 2;
      const halfRange = (max - min) / 2;
      const scaled = (value - midpoint) / halfRange * 1.2;
      return Math.max(-1.2, Math.min(1.2, scaled));
    });
    classes[point.y].push({ x, y: point.y });
  }
  if (!classes[0].length || !classes[1].length) throw new Error('Custom dataset needs points from both classes');

  const random = seededRandom(0x5eed);
  const train = [], test = [];
  for (const classPoints of classes) {
    shufflePoints(classPoints, random);
    const split = Math.min(classPoints.length - 1, Math.floor(classPoints.length * 2 / 3));
    train.push(...classPoints.slice(0, split));
    test.push(...classPoints.slice(split));
  }
  return { train, test, normalization };
}
