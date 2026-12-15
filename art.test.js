'use strict';

const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const {readFileSync, readdirSync} = require('node:fs');
const {join} = require('node:path');
const test = require('node:test');
const {create, letters, lines, parseSketch, presets} = require('./render.js');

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
