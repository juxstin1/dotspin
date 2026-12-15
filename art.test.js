'use strict';

const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const {readFileSync, readdirSync} = require('node:fs');
const {join} = require('node:path');
const test = require('node:test');
const {bits, create, letters, lines, parseSketch, presets} = require('./render.js');
const photoRows = require('./photo.js');

function run(...args) {
  return spawnSync(process.execPath, ['art.js', ...args], {
    cwd: __dirname, encoding: 'utf8',
  });
}

test('the first mark returns after one loop and the second is face-on halfway', () => {
  const from = presets.orbit, to = letters('JUX');
  const {frame, seconds} = create({from, to});
  const first = frame(0);
  assert.equal(first.length, 60 * 21);
  assert.deepEqual(first, create({from}).frame(0));
  assert.notDeepEqual(first, frame(seconds / 4));
  assert.deepEqual(frame(seconds / 2), create({from: to}).frame(0));
  assert.deepEqual(first, frame(seconds));
});

test('every frame in the sample loop has visible dots and stays in bounds', () => {
  const {frame} = create({from: presets.orbit, to: letters('JUX')});
  for (let n = 0; n < 144; n++) {
    const cells = frame(n / 20);
    assert.ok(cells.some(c => c >>> 24), 'empty frame ' + n);
    assert.ok(cells.every((c, i) => !c || (i >= 60 && i < 1200 && i % 60 > 0 && i % 60 < 59)),
      'frame touches the edge at ' + n);
  }
});

test('thin horizontal and vertical strokes survive downsampling', () => {
  for (const from of [['#'.repeat(512)], Array(512).fill('#')]) {
    assert.ok(create({from}).frame(0).some(c => c >>> 24));
  }
});

function grayscale(width, height, value, alpha = () => 255) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const gray = value(x, y);
      data.set([gray, gray, gray, alpha(x, y)], (y*width+x)*4);
    }
  }
  return {width, height, data};
}

test('photo gradients survive sketch parsing, JSON export and both face-on frames', () => {
  const ramp = grayscale(64, 40, x => 255*x/63);
  const settings = {brightness: -0.1, contrast: 1.1};
  const from = photoRows(ramp, settings);
  const to = photoRows(ramp, {...settings, invert: true});
  assert.equal(from.length, 40);
  assert.ok(from.every(row => /^[.#]{64}$/.test(row)));
  assert.deepEqual(parseSketch(from.join('\n')), from);
  assert.deepEqual(photoRows(ramp, settings), from);

  const scene = create(JSON.parse(JSON.stringify({from, to})));
  // Count dots in the four central 10-column bands, ignoring outer margins.
  function coverage(time) {
    const counts = [0, 0, 0, 0];
    scene.frame(time).forEach((cell, i) => {
      const band = Math.floor(i % 60 / 10) - 1;
      if (band >= 0 && band < 4) counts[band] += bits.filter(bit => bit & (cell >>> 24)).length;
    });
    return counts;
  }
  for (const bands of [coverage(0), coverage(scene.seconds/2).reverse()]) {
    assert.ok(bands.every((count, i) => !i || count > bands[i-1]), bands.join(', '));
  }
});

test('brightness changes dot density and contrast separates midtones', () => {
  const ramp = grayscale(48, 32, x => 255*x/47);
  const count = (options, start = 0, end = 48) =>
    photoRows(ramp, options).map(row => row.slice(start, end)).join('').replaceAll('.', '').length;
  assert.ok(count({brightness: -0.2}) < count({}));
  assert.ok(count({brightness: 0.2}) > count({}));
  assert.ok(count({contrast: 2}, 0, 24) < count({contrast: 0.5}, 0, 24));
  assert.ok(count({contrast: 2}, 24) > count({contrast: 0.5}, 24));
});

test('a wide photo keeps its corners in view through a full turn at maximum thickness', () => {
  const image = grayscale(64, 46, x => x === 0 ? 255 : 255*x/63);
  const {frame, seconds} = create({from: photoRows(image), depth: 0.8});
  for (let i = 0; i < 72; i++) {
    const cells = frame(seconds*i/144);
    // Each terminal row is four dots tall. Check the outermost dot on each side.
    const top = cells.subarray(0, 60), bottom = cells.subarray(-60);
    assert.ok(top.every(c => !((c >>> 24) & (bits[0] | bits[1]))), 'top at ' + i);
    assert.ok(bottom.every(c => !((c >>> 24) & (bits[6] | bits[7]))), 'bottom at ' + i);
  }
});

test('transparent pixels stay empty even when inverted and blank photos explain how to recover', () => {
  const image = grayscale(5, 3, x => x < 2 ? 255 : 0, x => x === 2 ? 0 : 255);
  assert.deepEqual(photoRows(image), Array(3).fill('##...'));
  assert.deepEqual(photoRows(image, {invert: true}), Array(3).fill('...##'));
  assert.throws(() => photoRows(grayscale(2, 3, () => 255, () => 0)), /transparent/);
  const black = grayscale(1, 12, () => 0);
  assert.throws(() => photoRows(black), /brightness or invert/);
  assert.deepEqual(photoRows(black, {invert: true}), Array(12).fill('#'));
});

test('dot masks become Braille with one RGB foreground per cell', () => {
  const cells = new Uint32Array([0x0100ff80, 0xff00ff80, 0]);
  assert.deepEqual(lines(cells, 3), ['⠁⣿']);
  assert.deepEqual(lines(cells, 3, {color: true}), ['\x1b[38;2;0;255;128m⠁⣿\x1b[0m']);
  assert.match(lines(cells, 3, {ascii: true})[0], /^[ -~]+$/);
});

test('invalid shapes and settings are rejected', () => {
  assert.throws(() => letters('!'), /letters/);
  assert.throws(() => create({from: ['...']}), /empty/);
  assert.throws(() => create({from: ['#\x1b']}), /solid/);
  assert.throws(() => create({from: ['#'], seconds: 0}), /Loop time/);
  assert.throws(() => create({from: ['#'], palette: 'missing'}), /palette/);
});

test('piping the player writes one plain frame and supports text file art', () => {
  const result = run('example.txt', '--ascii');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^[\r\n -~]+$/);
  assert.ok(result.stdout.trim().length > 100);
  assert.ok(result.stdout.trim().split('\n').length <= 21);
});

test('the example design plays with the same colors as the studio and accepts overrides', () => {
  const design = require('./examples/headphones.json');
  for (const palette of [design.palette, 'ember']) {
    const flags = palette === design.palette ? [] : ['--palette', palette];
    const result = run('examples/headphones.json', '--color', ...flags);
    assert.equal(result.status, 0, result.stderr);
    const frame = create({...design, palette}).frame(0);
    const expected = lines(frame, 60, {color: true}).join('\n').replace(/^\n+|\n+$/g, '');
    assert.equal(result.stdout.replace(/\r\n/g, '\n'), expected + '\n');
  }
});

test('invalid options fail before entering the alternate screen', () => {
  const result = run('pulse', '--seconds', '0');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Loop time/);
  assert.equal(result.stdout, '');
});

test('the player points photo inputs to the offline converter', () => {
  const result = run('vacation.JPG');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /studio\.html.*Import photo.*Save \.txt/);
  assert.equal(result.stdout, '');
});

test('sketch files and pasted grids preserve spaces across line endings', () => {
  assert.deepEqual(parseSketch('\uFEFF #.\r\n#. \r\n'), [' #.', '#. ']);
  assert.deepEqual(parseSketch('.#\r##\n'), ['.#', '##']);
  assert.throws(() => parseSketch('#?'), /solid/);
  assert.throws(() => parseSketch('#'.repeat(513)), /512/);
  assert.throws(() => parseSketch('#\n'.repeat(513)), /512/);
});

test('every gallery sketch has even rows and renders through the CLI', () => {
  for (const file of readdirSync(join(__dirname, 'examples')).filter(name => name.endsWith('.txt'))) {
    const path = join('examples', file);
    const rows = parseSketch(readFileSync(join(__dirname, path), 'utf8'));
    assert.ok(rows.every(row => row.length === rows[0].length), file);
    const result = run(path, '--still');
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /[\u2801-\u28ff]/);
  }
});

test('the beginner examples render as documented', () => {
  const readme = readFileSync(join(__dirname, 'README.md'), 'utf8');
  const drawing = readme.match(/```text\r?\n([#.\r\n]+)```/)[1];
  const diamond = readFileSync(join(__dirname, 'examples/diamond.txt'), 'utf8');
  assert.deepEqual(parseSketch(drawing), parseSketch(diamond));
  const guide = readFileSync(join(__dirname, 'docs/guide.md'), 'utf8');
  const swap = JSON.parse(guide.match(/```json\s*([\s\S]*?)```/)[1]);
  const scene = create(swap);
  assert.notDeepEqual(scene.frame(0), scene.frame(scene.seconds / 2));
  assert.deepEqual(scene.frame(0), scene.frame(scene.seconds));
});
