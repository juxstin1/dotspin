// The terminal player and the offline editor use the same software renderer.
'use strict';

const DotArt = (() => {
  const bits = [1, 8, 2, 16, 4, 32, 64, 128];
  // Shadow, diffuse light, edge light and specular highlight.
  const palettes = {
    glacier: [0x29416e, 0x99ceff, 0x38f3ed, 0xfff9e8],
    citrus:  [0x315640, 0xb7e956, 0x1ee2b2, 0xffffcd],
    ember:   [0x73234b, 0xff8442, 0xff4272, 0xfff0af],
    orchid:  [0x4f307e, 0xca98ff, 0x758aff, 0xffe9f7],
    silver:  [0x454753, 0xd2d5dc, 0x9ba4b1, 0xffffff],
  };

  // Silhouettes are deliberately simple text files. Each # is one square.
  function sample(fn) {
    return Array.from({length: 128}, (_, j) =>
      Array.from({length: 128}, (_, i) =>
        fn((i - 63.5) / 64, (j - 63.5) / 64) ? '#' : '.'
      ).join(''));
  }

  const presets = {
    orbit: sample((x, y) => {
      const u = 0.94 * x - 0.341 * y, v = 0.341 * x + 0.94 * y;
      const ring = Math.hypot(u, v * 3.35), planet = Math.hypot(x, y);
      if (Math.abs(x + 0.69) + Math.abs(y + 0.42) < 0.115 ||
          Math.hypot(x - 0.72, y - 0.4) < 0.055) return true;
      if (v < 0 && planet < 0.66) return planet < 0.585;
      return (ring > 0.73 && ring < 0.99) || (planet < 0.585 && (ring < 0.53 || ring > 1.19));
    }),
    spark: sample((x, y) => {
      const star = (a, b, r) => Math.pow(Math.abs(a), 0.56) + Math.pow(Math.abs(b), 0.56) < r ** 0.56;
      return star(x + 0.1, y - 0.06, 0.91) || star(x - 0.52, y + 0.53, 0.34)
        || star(x - 0.57, y - 0.51, 0.2);
    }),
    pulse: sample((x, y) => [0.12,0.42,0.78,0.33,0.56,0.28,0.08].some((h, i) =>
      Math.hypot(x - (i - 3) * 0.28, Math.max(0, Math.abs(y) - h)) < 0.105)),
  };

  // Five columns of seven bits per glyph, top pixel first in the low bit.
  const glyphs = {
    A:'7e0909097e', B:'7f49494936', C:'3e41414122', D:'7f4141221c',
    E:'7f49494941', F:'7f09090901', G:'3e41415172', H:'7f0808087f',
    I:'00417f4100', J:'2040413f01', K:'7f08142241', L:'7f40404040',
    M:'7f020c027f', N:'7f0408107f', O:'3e4141413e', P:'7f09090906',
    Q:'3e4151215e', R:'7f09192946', S:'2649494932', T:'01017f0101',
    U:'3f4040403f', V:'1f2040201f', W:'7f2018207f', X:'6314081463',
    Y:'0304780403', Z:'6151494543', ' ':'0000000000', '-':'0808080808',
    0:'3e4549513e', 1:'00427f4000', 2:'6251494946', 3:'2241494936',
    4:'1814127f10', 5:'2745454539', 6:'3e49494932', 7:'0101710907',
    8:'3649494936', 9:'264949493e',
  };
  function letters(text) {
    const label = text.trim().toUpperCase();
    if (!/^[A-Z0-9 -]{1,10}$/.test(label)) throw Error('Use 1–10 letters A–Z, digits, spaces or hyphens.');
    const cols = [...label].flatMap(ch => [...glyphs[ch].match(/../g).map(hex => parseInt(hex, 16)), 0]);
    return Array.from({length: 7}, (_, y) => cols.map(col => col & (1 << y) ? '#' : '.').join(''));
  }

  // Approximate signed distance to the outline with two chamfer passes.
  // The same fixed coordinate system lets two unrelated masks morph.
  const N = 192, scale = 68;
  function parseSketch(text) {
    const rows = text.replace(/^\uFEFF/, '').replace(/[\r\n]+$/, '').split(/\r\n?|\n/);
    validateRows(rows);
    return rows;
  }

  function validateRows(rows) {
    if (!Array.isArray(rows) || !rows.length || rows.length > 512 ||
        rows.some(row => typeof row !== 'string' || row.length > 512 || /[^#. ]/.test(row))) {
      throw Error('Use up to 512 × 512 cells of # (solid), dots or spaces (empty).');
    }
  }
  function field(rows, depth) {
    validateRows(rows);
    let left = 512, top = 512, right = -1, bottom = -1;
    rows.forEach((row, y) => {
      if (row.includes('#')) {
        top = Math.min(top, y);
        bottom = y;
        left = Math.min(left, row.indexOf('#'));
        right = Math.max(right, row.lastIndexOf('#'));
      }
    });
    if (right < 0) throw Error('The shape is empty. Add some filled pixels.');
    const w = right - left + 1, h = bottom - top + 1;
    const step = Math.max(w / 2.5, h / 1.8) / scale;
    const mask = new Uint8Array(N*N), d = new Float32Array(N*N);
    d.fill(N);
    // Paint each solid run into the field. Keep very thin strokes at least
    // two samples wide so a one-pixel line cannot fall between sample centers.
    function bounds(start, width, extent) {
      const mid = N/2 + (start + width/2 - extent/2) / step;
      const span = Math.max(1, width/(2*step));
      return [Math.round(mid-span), Math.round(mid+span)];
    }
    // Wide photos often have dots right in the corners. On the forward
    // turn the top left rises and the bottom right drops. Bound their
    // projected height by 1.05, just inside the viewport's 1.075 half-height.
    let maxTilt = 0.26;
    function fitCorner(x, y) {
      const v = y / scale;
      // The two surface waves can add 0.045 + 0.025 to the half-depth.
      const reach = Math.hypot(Math.max(0, x) / scale, depth/2 + 0.07);
      if (v*Math.cos(maxTilt) + reach*Math.sin(maxTilt) > 1.05) {
        maxTilt = Math.asin(1.05 / Math.hypot(v, reach)) - Math.atan2(v, reach);
      }
    }
    for (let y = top; y <= bottom; y++) {
      const [y0, y1] = bounds(y-top, 1, h);
      for (const run of rows[y].matchAll(/#+/g)) {
        const [x0, x1] = bounds(run.index-left, run[0].length, w);
        fitCorner(N/2-x0, N/2-y0);
        fitCorner(x1-N/2, y1-N/2);
        for (let j = y0; j < y1; j++) mask.fill(1, j*N+x0, j*N+x1);
      }
    }
    for (const sign of [1, -1]) {
      for (let n = N + 1; n < N*N - N - 1; n++) {
        const i = sign === 1 ? n : N*N - 1 - n;
        const prev = i - sign * N;
        d[i] = mask[i] !== mask[i-sign] || mask[i] !== mask[prev] ? 0.5 :
          Math.min(d[i], d[i-sign]+1, d[prev]+1, d[prev-1]+Math.SQRT2, d[prev+1]+Math.SQRT2);
      }
    }
    for (let i = 0; i < d.length; i++) d[i] *= (mask[i] ? -1 : 1) / scale;
    return {distances: d, maxTilt};
  }

  const clamp = v => Math.min(1, Math.max(0, v));
  function ease(v) {
    const t = clamp(v);
    return t*t * (3 - 2*t);
  }

  function create({from, to, palette = 'glacier', seconds = 7.2, depth = 0.32}) {
    if (typeof palette !== 'string' || !Object.hasOwn(palettes, palette)) throw Error('Unknown palette.');
    if (!(Number.isFinite(seconds) && seconds >= 1 && seconds <= 60)) throw Error('Loop time must be 1–60 seconds.');
    if (!(Number.isFinite(depth) && depth >= 0.05 && depth <= 0.8)) throw Error('Depth must be 0.05–0.8.');
    const start = field(from, depth), end = to ? field(to, depth) : start;
    const a = start.distances, b = end.distances;
    const mix = new Float32Array(N*N);
    function frame(time, cols = 60, rows = 21, paint = palette) {
      const half = (time / seconds % 1) * 2;
      const turn = ease(((half % 1) - 0.065) / 0.87);
      const blend = ease((turn - 0.56) / 0.35);
      const weight = half < 1 ? blend : 1 - blend;
      const shape = a === b || weight === 0 ? a : weight === 1 ? b : mix;
      if (shape === mix) {
        for (let i = 0; i < mix.length; i++) mix[i] = a[i] + weight * (b[i] - a[i]);
      }
      const angle = turn * Math.PI * 2;
      const s = Math.sin(angle), c = Math.cos(angle);
      // Only the first half of a turn tilts this far, before the morph starts.
      const tilt = Math.min(0.09 + 0.17*s, half < 1 ? start.maxTilt : end.maxTilt);
      const st = Math.sin(tilt), ct = Math.cos(tilt);
      const bevel = Math.min(0.072, depth * 0.44);

      // Inverse rotation takes a viewing ray into the object's coordinates.
      // Combine the outline with a slab, rounding the front and back edges.
      function distance(x, y, z) {
        const v = y*ct + z*st, k = z*ct - y*st;
        const u = x*c - k*s, w = x*s + k*c;
        const fx = u*scale + (N-1)/2, fy = v*scale + (N-1)/2;
        if (fx < 0 || fx >= N-1 || fy < 0 || fy >= N-1) {
          return Math.max(Math.abs(u)-1.26, Math.abs(v)-0.91);
        }
        const ix = Math.floor(fx), iy = Math.floor(fy), i = iy*N+ix;
        const dx = fx-ix, dy = fy-iy;
        const outline = (shape[i]*(1-dx) + shape[i+1]*dx)*(1-dy)
          + (shape[i+N]*(1-dx) + shape[i+N+1]*dx)*dy;
        const side = outline + bevel;
        const face = Math.abs(w - 0.045*Math.sin(2.6*u + v) - 0.025*Math.sin(4*v)) - depth/2 + bevel;
        if (side <= 0 || face <= 0) return Math.max(side, face) - bevel;
        return Math.sqrt(side*side + face*face) - bevel;
      }

      const [dark, light, edge, shine] = palettes[paint].map(rgb => [rgb>>16, rgb>>8&255, rgb&255]);
      const pitch = Math.max(2.88/(cols*2), 2.15/(rows*4));
      const cells = new Uint32Array(cols*rows);
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          let mask = 0, count = 0, red = 0, green = 0, blue = 0;
          for (let j = 0; j < 8; j++) {
            const x = (2*col+(j&1)+0.5-cols)*pitch;
            const y = (4*row+(j>>1)+0.5-2*rows)*pitch;
            let z = 1.6, hit = false;
            for (let n = 0; n < 70 && z >= -1.6; n++) {
              const gap = distance(x, y, z);
              if (gap < 0.002) { hit = true; break; }
              z -= gap * 0.83;
            }
            if (!hit) continue;
            mask |= bits[j];
            count++;
            const e = 0.018;
            const nx = distance(x+e,y,z) - distance(x-e,y,z);
            const ny = distance(x,y+e,z) - distance(x,y-e,z);
            const nz = distance(x,y,z+e) - distance(x,y,z-e);
            const len = Math.sqrt(nx*nx + ny*ny + nz*nz) || 1;
            const key = clamp((-0.54*nx - 0.61*ny + 0.58*nz)/len);
            const rim = clamp((0.83*nx - 0.48*ny - 0.2*nz)/len);
            const gloss = clamp((-0.28*nx - 0.36*ny + 0.89*nz)/len) ** 18;
            const gain = clamp(0.96 + 0.14*z);
            const base = (1-gloss) * (1-rim);
            const color = channel => gain * (base * (dark[channel]*(1-key) + light[channel]*key)
              + (1-gloss)*rim*edge[channel] + gloss*shine[channel]);
            red += color(0); green += color(1); blue += color(2);
          }
          // Pack the eight coverage bits above one averaged RGB foreground.
          if (count) cells[row*cols+col] = mask<<24 | Math.round(red/count)<<16
            | Math.round(green/count)<<8 | Math.round(blue/count);
        }
      }
      return cells;
    }
    return {frame, seconds, palette};
  }

  function lines(cells, cols, {color = false, ascii = false} = {}) {
    const output = [], shades = '.:-=+*#%@';
    for (let i = 0; i < cells.length; i += cols) {
      let line = '', previous = -1;
      for (const cell of cells.subarray(i, i + cols)) {
        if (!cell) { line += ' '; continue; }
        const r = cell >> 16 & 255, g = cell >> 8 & 255, b = cell & 255;
        if (color && (cell & 0xffffff) !== previous) {
          line += '\x1b[38;2;' + r + ';' + g + ';' + b + 'm';
          previous = cell & 0xffffff;
        }
        line += ascii ? shades[Math.floor((r + 2*g + b)/1024 * shades.length)]
          : String.fromCharCode(0x2800 + (cell >>> 24));
      }
      output.push(line.trimEnd() + (color && previous !== -1 ? '\x1b[0m' : ''));
    }
    return output;
  }
  return {create, letters, lines, palettes, presets, bits, parseSketch};
})();

if (typeof module !== 'undefined') module.exports = DotArt;
