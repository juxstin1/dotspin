'use strict';

// The studio supplies one RGBA sample per sketch cell. Light areas get
// more dots because the player draws on a dark background.
function photoRows({data, width, height}, {brightness = 0, contrast = 1, invert = false} = {}) {
  const tone = new Float32Array(width * height);
  const histogram = new Uint32Array(256);
  let visible = 0;
  for (let i = 0; i < tone.length; i++) {
    const p = 4 * i;
    tone[i] = Math.round(0.2126 * data[p] + 0.7152 * data[p+1] + 0.0722 * data[p+2]);
    const alpha = data[p+3];
    histogram[tone[i]] += alpha;
    visible += alpha;
  }
  if (!visible) throw Error('This photo is transparent. Choose another image.');

  // Ignore isolated highlights and shadows. Limit the gain on nearly
  // uniform photos so a small amount of sensor noise stays small.
  function percentile(fraction) {
    let remaining = visible * fraction;
    for (let i = 0; i < histogram.length; i++) {
      remaining -= histogram[i];
      if (remaining <= 0) return i;
    }
  }
  const low = percentile(0.02), high = percentile(0.98);
  const span = Math.max(96, high - low);
  const center = Math.max(span/2, Math.min(255 - span/2, (low + high)/2));

  // Bring back edges softened by shrinking the photo. Transparent
  // neighbors should have no influence on the local average.
  function sharpen(x, y) {
    let sum = 0, weight = 0;
    for (let v = Math.max(0, y-2); v <= Math.min(y+2, height-1); v++) {
      for (let u = Math.max(0, x-2); u <= Math.min(x+2, width-1); u++) {
        const n = v * width + u, a = data[4*n+3];
        sum += tone[n] * a;
        weight += a;
      }
    }
    const value = tone[y*width+x];
    return value + 1.4 * (value - sum / weight);
  }

  // Serpentine Floyd–Steinberg dithering. Reverse direction on alternate
  // rows so midtones don't develop a diagonal bias.
  const errors = new Float32Array(tone.length);
  const rows = [];
  for (let y = 0; y < height; y++) {
    const row = Array(width).fill('.');
    const step = y % 2 ? -1 : 1;
    for (let x = step > 0 ? 0 : width-1; x >= 0 && x < width; x += step) {
      const i = y * width + x, alpha = data[4*i+3] / 255;
      if (!alpha) continue;
      const level = (sharpen(x, y) - center) / span * contrast * (invert ? -1 : 1);
      const value = alpha * Math.max(0, Math.min(1, 0.5 + level + brightness)) + errors[i];
      const solid = value >= 0.5;
      if (solid) row[x] = '#';
      const error = (value - Number(solid)) / 16;
      const ahead = x + step >= 0 && x + step < width;
      if (ahead) errors[i+step] += 7 * error;
      if (y+1 < height) {
        if (x-step >= 0 && x-step < width) errors[i+width-step] += 3 * error;
        errors[i+width] += 5 * error;
        if (ahead) errors[i+width+step] += error;
      }
    }
    rows.push(row.join(''));
  }
  if (!rows.some(row => row.includes('#'))) throw Error('No dots. Increase brightness or invert the photo.');
  return rows;
}

if (typeof module !== 'undefined') module.exports = photoRows;
