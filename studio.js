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

function sampleImage(source, size) {
  const canvas = document.createElement('canvas');
  const width = source.naturalWidth || source.width, height = source.naturalHeight || source.height;
  const scale = size / Math.max(width, height);
  const w = canvas.width = Math.max(1, Math.round(width * scale));
  const h = canvas.height = Math.max(1, Math.round(height * scale));
  const pen = canvas.getContext('2d');
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(source, 0, 0, w, h);
  return {canvas, pixels: pen.getImageData(0, 0, w, h)};
}

async function readImage(file) {
  if (file.size > 10*1024*1024) throw Error('Choose a PNG, JPEG, WebP or SVG up to 10 MB.');
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const {canvas, pixels} = sampleImage(img, 192);
    const transparent = pixels.data.some((channel, i) => i % 4 === 3 && channel < 16);
    return {canvas, pixels, transparent, name: file.name};
  } finally { URL.revokeObjectURL(url); }
}

// Hold on to the exact grid shown in the preview for editing and download.
// Palette and motion changes don't require resampling the photo.
function photoEditor(panel, onSketch) {
  const detail = panel.querySelector('.detail'), invert = panel.querySelector('.invert');
  const brightness = panel.querySelector('.brightness'), contrast = panel.querySelector('.contrast');
  const edit = panel.querySelector('.edit-grid'), save = panel.querySelector('.save-photo');
  let grid, problem;
  edit.onclick = () => onSketch(grid);
  save.onclick = () => download('photo.txt', 'text/plain', grid.join('\n') + '\n');
  function convert(canvas) {
    const {pixels} = sampleImage(canvas, Number(detail.value));
    detail.nextElementSibling.textContent = pixels.width + ' × ' + pixels.height;
    brightness.nextElementSibling.textContent = brightness.value + '%';
    contrast.nextElementSibling.textContent = contrast.value + '%';
    try {
      grid = photoRows(pixels, {
        brightness: Number(brightness.value)/100,
        contrast: Number(contrast.value)/100,
        invert: invert.checked,
      });
      problem = null;
    } catch (error) {
      grid = null;
      problem = error;
    }
    edit.disabled = save.disabled = !grid;
  }
  function rows() {
    if (problem) throw problem;
    if (!grid) throw Error('Choose a photo to turn it into dots.');
    return grid;
  }
  return {convert, rows};
}

let defaultMorph = true;
function editor(label, initial, position) {
  const panel = $('shape').content.firstElementChild.cloneNode(true);
  const select = panel.querySelector('select');
  const text = panel.querySelector('[type=text]');
  const box = panel.querySelector('.image');
  const photo = box.querySelector('.photo');
  const importError = panel.querySelector('.import-error');
  const sketch = panel.querySelector('.sketch');
  const drawing = sketchEditor(sketch, label, () => {
    setPlaying(false);
    edit();
  });
  const file = panel.querySelector('[type=file]');
  const light = box.querySelector('.light-pixels'), cutoff = box.querySelector('.cutoff');
  const conversion = photoEditor(photo, grid => {
    select.value = 'sketch';
    drawing.replace(grid);
  });
  let image, stored, importMode;
  panel.querySelector('span').textContent = label;
  text.setAttribute('aria-label', label + ' text');
  file.setAttribute('aria-label', label + ' image');
  box.setAttribute('aria-label', label + ' image settings');
  if (position === 0) select.querySelector('[value=same]').remove();
  select.value = initial;
  $('shapes').append(panel);
  function display() {
    importError.textContent = '';
    text.hidden = select.value !== 'text';
    sketch.hidden = select.value !== 'sketch';
    const isPhoto = select.value === 'photo';
    box.hidden = !isPhoto && select.value !== 'image';
    photo.hidden = !image || !isPhoto;
    box.querySelector('.silhouette').hidden = !image || isPhoto;
    light.parentElement.hidden = !!image?.transparent;
    const kind = isPhoto ? 'photo' : 'image';
    box.querySelector('strong').textContent = image ? image.name : 'Choose ' + kind;
    box.querySelector('.file-info span').textContent = image ? 'Change ' + kind : 'PNG, JPEG, WebP or SVG · Up to 10 MB';
  }
  function edit() {
    if (position !== 0) defaultMorph = false;
    if (select.value === 'photo') {
      setPlaying(false);
      if (image) {
        conversion.convert(image.canvas);
        // Replace the demo spark only until the user picks a destination.
        if (defaultMorph) {
          end.load();
          defaultMorph = false;
        }
      }
    }
    display();
    phase = position;
    update();
  }
  select.onchange = () => { file.value = ''; edit(); };
  text.oninput = photo.oninput = cutoff.oninput = light.oninput = edit;
  function choose(mode) {
    importMode = mode;
    file.click();
  }
  box.querySelector('.pick').onclick = () => choose(select.value);
  if (position === 0) $('import-photo').onclick = () => choose('photo');
  file.onchange = async () => {
    const item = file.files[0];
    if (!item) return;
    const mode = importMode || select.value;
    try {
      const loaded = await readImage(item);
      if (item !== file.files[0]) return;
      image = loaded;
      box.querySelector('.thumbnail').replaceChildren(image.canvas);
      select.value = mode;
      edit();
    } catch (error) {
      if (item === file.files[0]) importError.textContent = 'Could not read this image. ' + error.message;
    } finally {
      if (item === file.files[0]) file.value = '';
    }
  };
  function rows() {
    if (select.value === 'same') return undefined;
    if (select.value === 'text') return DotArt.letters(text.value);
    if (select.value === 'stored') return stored;
    if (select.value === 'sketch') return drawing.rows();
    if (select.value === 'photo') return conversion.rows();
    if (select.value !== 'image') return DotArt.presets[select.value];
    if (!image) throw Error('Choose a logo with a transparent or high-contrast background.');
    const {pixels: {data: rgba, width: w, height: h}, transparent} = image;
    const threshold = Number(cutoff.value);
    return Array.from({length: h}, (_, y) => Array.from({length: w}, (_, x) => {
      const i = 4 * (y*w+x);
      const luma = (rgba[i] + 2*rgba[i+1] + rgba[i+2]) / 4;
      const value = transparent ? rgba[i+3] : light.checked ? luma : 255-luma;
      return value >= threshold ? '#' : '.';
    }).join(''));
  }
  function load(data, asSketch = false) {
    file.value = '';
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
    defaultMorph = false;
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
