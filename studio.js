'use strict';

const $ = id => document.getElementById(id);
const ctx = $('screen').getContext('2d');
let scene, design, palette = 'glacier', phase = 0;
let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;

function progress(slider) {
  slider.style.setProperty('--fill', 100 * (slider.value - slider.min) / (slider.max - slider.min) + '%');
}

function draw() {
  const time = phase * scene.seconds;
  const cells = scene.frame(time);
  ctx.clearRect(0, 0, 1200, 840);
  cells.forEach((cell, i) => {
    if (!cell) return;
    ctx.fillStyle = '#' + (cell & 0xffffff).toString(16).padStart(6, '0');
    ctx.beginPath();
    DotArt.bits.forEach((bit, j) => {
      if (!(bit & (cell >>> 24))) return;
      const x = (i % 60) * 20 + (j % 2) * 10 + 5;
      const y = Math.floor(i / 60) * 40 + Math.floor(j / 2) * 10 + 5;
      ctx.moveTo(x + 3.75, y);
      ctx.arc(x, y, 3.75, 0, 2 * Math.PI);
    });
    ctx.fill();
  });
  $('seek').value = phase * 1000;
  progress($('seek'));
  $('clock').textContent = time.toFixed(1) + ' / ' + scene.seconds.toFixed(1) + ' s';
}

function update() {
  const seconds = Number($('duration').value), depth = Number($('depth').value);
  $('seconds').textContent = seconds.toFixed(1) + ' s';
  $('amount').textContent = Math.round(depth * 100) + '%';
  $('tone').textContent = palette;
  for (const swatch of $('swatches').children) {
    swatch.setAttribute('aria-pressed', swatch.title === palette);
  }
  document.querySelectorAll('input[type=range]').forEach(progress);
  try {
    const next = {from: start.rows(), to: end.rows(), palette, seconds, depth};
    scene = DotArt.create(next);
    design = next;
    $('save').disabled = false;
    $('play').disabled = $('seek').disabled = false;
    $('error').hidden = true;
    $('message').textContent = '';
    draw();
  } catch (error) {
    scene = null;
    ctx.clearRect(0, 0, 1200, 840);
    $('error').textContent = error.message;
    $('error').hidden = false;
    $('play').disabled = $('seek').disabled = true;
    $('save').disabled = true;
  }
}

async function pixels(file) {
  if (!file || file.size > 10*1024*1024) throw Error('Choose a PNG, JPEG, WebP or SVG under 10 MB.');
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    const scale = 192 / Math.max(img.naturalWidth, img.naturalHeight);
    const w = canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const pen = canvas.getContext('2d');
    pen.drawImage(img, 0, 0, w, h);
    const rgba = pen.getImageData(0, 0, w, h).data;
    const transparent = rgba.some((channel, i) => i % 4 === 3 && channel < 16);
    return {rgba, w, h, transparent};
  } finally { URL.revokeObjectURL(url); }
}

function editor(label, initial, position) {
  const panel = $('shape').content.firstElementChild.cloneNode(true);
  const select = panel.querySelector('select');
  const text = panel.querySelector('[type=text]');
  const photo = panel.querySelector('.image');
  const sketch = panel.querySelector('.sketch');
  const drawing = sketchEditor(sketch, label, () => {
    setPlaying(false);
    edit();
  });
  const file = panel.querySelector('[type=file]');
  const light = panel.querySelector('[type=checkbox]');
  const cutoff = panel.querySelector('[type=range]');
  let image, stored;
  panel.querySelector('span').textContent = label;
  text.setAttribute('aria-label', label + ' text');
  file.setAttribute('aria-label', label + ' image');
  if (position === 0) select.querySelector('[value=same]').remove();
  select.value = initial;
  $('shapes').append(panel);
  function display() {
    text.hidden = select.value !== 'text';
    photo.hidden = select.value !== 'image';
    sketch.hidden = select.value !== 'sketch';
    light.parentElement.hidden = !!image?.transparent;
  }
  function edit() {
    display();
    phase = position;
    update();
  }
  select.onchange = text.oninput = cutoff.oninput = light.oninput = edit;
  file.onchange = async () => {
    const item = file.files[0];
    if (!item) return;
    image = null;
    edit();
    try {
      const loaded = await pixels(item);
      if (item !== file.files[0]) return;
      image = loaded;
      edit();
    } catch (error) {
      $('message').textContent = 'Could not read this image. ' + error.message;
    }
  };
  function rows() {
    if (select.value === 'same') return undefined;
    if (select.value === 'text') return DotArt.letters(text.value);
    if (select.value === 'stored') return stored;
    if (select.value === 'sketch') return drawing.rows();
    if (select.value !== 'image') return DotArt.presets[select.value];
    if (!image) throw Error('Choose a logo with a transparent or high-contrast background.');
    const {rgba, w, h, transparent} = image;
    const threshold = Number(cutoff.value);
    return Array.from({length: h}, (_, y) => Array.from({length: w}, (_, x) => {
      const i = 4 * (y*w+x);
      const luma = (rgba[i] + 2*rgba[i+1] + rgba[i+2]) / 4;
      const value = transparent ? rgba[i+3] : light.checked ? luma : 255-luma;
      return value >= threshold ? '#' : '.';
    }).join(''));
  }
  function load(data, asSketch = false) {
    // Small saved silhouettes can go straight back into the drawing grid.
    asSketch ||= data && data.length <= 64 && data.every(row => row.length <= 64);
    stored = data;
    select.querySelector('[value=stored]').hidden = !data || asSketch;
    select.value = asSketch ? 'sketch' : data ? 'stored' : 'same';
    if (asSketch) drawing.load(data);
    display();
  }
  return {rows, load};
}

const start = editor('Start', 'orbit', 0);
const end = editor('Morph to', 'spark', 0.5);
for (const [name, rgb] of Object.entries(DotArt.palettes)) {
  const button = document.createElement('button');
  button.title = name;
  button.setAttribute('aria-label', name);
  const [base, body, rim, highlight] = rgb.map(c => '#' + c.toString(16).padStart(6, '0'));
  button.style.background = 'radial-gradient(circle at 32% 22%, ' + highlight + ', ' + body
    + ' 30%, ' + rim + ' 58%, ' + base + ' 82%)';
  button.onclick = () => { palette = name; update(); };
  $('swatches').append(button);
}
$('duration').oninput = $('depth').oninput = update;
function setPlaying(on) {
  playing = on;
  $('viewer').classList.toggle('paused', !on);
  $('play').setAttribute('aria-label', on ? 'Pause' : 'Play');
  $('play').querySelector('path').setAttribute('d', on ? 'M8 5v14M16 5v14' : 'M7 5L18 12L7 19Z');
}
$('play').onclick = () => setPlaying(!playing);
$('seek').oninput = () => {
  setPlaying(false);
  phase = Number($('seek').value) / 1000;
  draw();
};
function download(filename, type, contents) {
  const link = document.createElement('a');
  link.download = filename;
  link.href = URL.createObjectURL(new Blob([contents], {type}));
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}
$('save').onclick = () => {
  download('dotspin.json', 'application/json', JSON.stringify(design, null, 2));
  $('message').textContent = 'If your browser renames the download, use that filename in the command.';
};
$('open').onclick = () => $('load').click();
$('load').onchange = async () => {
  const file = $('load').files[0];
  if (!file) return;
  try {
    if (file.size > 1024*1024) throw Error('Use a design smaller than 1 MB.');
    const asSketch = /\.txt$/i.test(file.name);
    const contents = await file.text();
    const data = asSketch ? {from: DotArt.parseSketch(contents)} : JSON.parse(contents);
    const parsed = DotArt.create(data);
    start.load(data.from, asSketch);
    end.load(data.to);
    palette = parsed.palette;
    $('duration').value = parsed.seconds;
    $('depth').value = data.depth ?? 0.32;
    phase = 0;
    update();
  } catch (error) {
    $('message').textContent = 'Could not open the design. ' + error.message;
  } finally { $('load').value = ''; }
};
$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('cmd').textContent);
    $('copy').textContent = 'Copied';
  } catch {
    const range = document.createRange();
    range.selectNodeContents($('cmd'));
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    $('message').textContent = 'Press Ctrl+C to copy the selected command.';
  }
};

update();
setPlaying(playing);
let previous = performance.now();
setInterval(() => {
  const now = performance.now();
  if (playing && !document.hidden && scene) {
    phase = (phase + Math.min(100, now-previous) / (scene.seconds*1000)) % 1;
    draw();
  }
  previous = now;
}, 50);
