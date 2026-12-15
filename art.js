#!/usr/bin/env node
'use strict';

const {readFileSync, statSync} = require('node:fs');
const {parseArgs} = require('node:util');
const {stdin, stdout} = process;
const art = require('./render.js');

function read(file) {
  if (statSync(file).size > 1024 * 1024) throw Error('Use a file smaller than 1 MB.');
  return readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
}

function shape(name) {
  if (/\.txt$/i.test(name)) return art.parseSketch(read(name));
  if (/\.(png|jpe?g|webp|svg)$/i.test(name)) {
    throw Error('Open studio.html, choose Import photo, then Save .txt. Play the saved sketch with node art.js photo.txt.');
  }
  if (Object.hasOwn(art.presets, name)) return art.presets[name];
  return art.letters(name);
}

function main() {
  const {values, positionals} = parseArgs({
    allowPositionals: true,
    options: {
      to: {type: 'string'}, palette: {type: 'string'}, seconds: {type: 'string'},
      still: {type: 'boolean'}, once: {type: 'boolean'}, ascii: {type: 'boolean'},
      color: {type: 'boolean'}, help: {type: 'boolean', short: 'h'},
    },
  });
  if (values.help) {
    console.log([
      'node art.js [TEXT | name.txt | design.json | orbit | spark | pulse]',
      '  --to SHAPE       Morph into text, a .txt drawing or a preset and back',
      '  --palette NAME   ' + Object.keys(art.palettes).join(', '),
      '  --seconds N      Seconds for two turns, 1 to 60 (default 7.2)',
      '  --still          Print one frame, also the default when piped',
      '  --once           Play one cycle and return to the shell',
      '  --ascii          Use plain ASCII shading instead of Unicode Braille',
      '  --color          Force 24-bit ANSI color even if NO_COLOR is set',
      '',
      'Draw with # and dots in a .txt file, or open studio.html to import a photo, draw or paste.',
      'Try: node art.js examples/moth.txt --to spark --palette orchid --color',
      'During playback, Space pauses, C cycles colors, A switches glyphs, Q exits.',
    ].join('\n'));
    return;
  }
  if (positionals.length > 1) throw Error('Use --to between two shapes. See node art.js -h.');
  const source = positionals[0];
  const design = /\.json$/i.test(source) ? JSON.parse(read(source))
    : source ? {from: shape(source)} : {from: art.presets.orbit, to: art.presets.spark};
  if (values.to !== undefined) design.to = shape(values.to);
  if (values.palette !== undefined) design.palette = values.palette;
  if (values.seconds !== undefined) design.seconds = Number(values.seconds);
  const scene = art.create(design);
  const opts = {color: values.color || (stdout.isTTY && !process.env.NO_COLOR), ascii: values.ascii};
  const cols = () => Math.min(60, Math.max(1, (stdout.columns || 80) - 1));
  if (!stdout.isTTY || values.still) {
    const width = cols();
    const lines = art.lines(scene.frame(0, width), width, opts);
    console.log(lines.join('\n').replace(/^\n+|\n+$/g, ''));
    return;
  }
  const colors = Object.keys(art.palettes);
  const interactive = stdin.isTTY;
  const previousRaw = stdin.isRaw;
  let time = 0, last = performance.now(), palette = scene.palette;
  let paused = false, dirty = true, timer;
  const esc = '\x1b[';
  const finish = () => {
    clearInterval(timer);
    if (interactive) {
      stdin.setRawMode(previousRaw);
      stdin.pause();
    }
    stdout.write(esc + '0m' + esc + '?25h' + esc + '?1049l');
  };
  const exit = () => process.exit(0);
  function paint() {
    const now = performance.now();
    if (!paused) time += (now-last) / 1000;
    last = now;
    if ((values.once || !interactive) && time >= scene.seconds) return exit();
    if (stdout.writableNeedDrain || (paused && !dirty)) return;
    const width = cols(), height = Math.max(1, Math.min(21, stdout.rows - 2));
    const left = Math.floor((stdout.columns-width)/2) + 1;
    const top = Math.floor((stdout.rows-height)/2) + 1;
    const frame = scene.frame(time, width, height, palette);
    const lines = art.lines(frame, width, opts);
    const hint = (paused ? 'Space play' : 'Space pause') + '    C color    A glyphs    Q quit';
    let out = dirty ? esc+'2J' : '';
    lines.forEach((line, row) => { out += esc+(row+top)+';'+left+'H'+line+esc+'K'; });
    if (interactive && hint.length < stdout.columns && stdout.rows >= 4) {
      out += esc+stdout.rows+';'+(1+Math.floor((stdout.columns-hint.length)/2))+'H'+esc+'2m'+hint+esc+'0m';
    }
    stdout.write(out);
    dirty = false;
  }
  process.once('exit', finish);
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(signal, exit);
  stdout.on('resize', () => { dirty = true; });
  if (interactive) {
    stdin.setRawMode(true);
    stdin.on('data', chunk => {
      const key = chunk.toString().toLowerCase();
      if (['q', '\x03', '\x1b'].includes(key)) return exit();
      if (key === ' ') paused = !paused;
      if (key === 'c') {
        opts.color = true;
        palette = colors[(colors.indexOf(palette)+1) % colors.length];
      }
      if (key === 'a') opts.ascii = !opts.ascii;
      dirty = true;
    });
  }
  stdout.write(esc+'?1049h'+esc+'?25l');
  paint();
  timer = setInterval(paint, 50);
}

try { main(); }
catch (err) {
  console.error('art.js — ' + err.message);
  process.exitCode = 1;
}
