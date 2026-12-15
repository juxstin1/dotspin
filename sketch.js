'use strict';

// Keep plain text as the source for both the pointer grid and the text editor.
function sketchEditor(panel, label, onEdit) {
  const pad = panel.querySelector('.pad'), text = panel.querySelector('textarea');
  const toggle = panel.querySelector('.switch'), undo = panel.querySelector('.undo');
  const save = panel.querySelector('.download'), hint = panel.querySelector('small');
  const empty = Array(17).fill('.'.repeat(17));
  const history = [];
  let rows, columns, stroke;
  text.setAttribute('aria-label', label + ' sketch text');

  function display() {
    let problem;
    try { rows = DotArt.parseSketch(text.value); }
    catch (error) { problem = error.message; rows = []; }
    columns = Math.max(0, ...rows.map(row => row.length));
    const large = columns > 64 || rows.length > 64;
    const canPaint = columns && !large && !problem;
    if (!canPaint) text.hidden = false;
    toggle.disabled = !canPaint;
    toggle.textContent = text.hidden ? 'Edit text' : 'Draw';
    undo.disabled = !history.length;
    pad.hidden = !text.hidden;
    save.disabled = !!problem || !text.value.includes('#');
    hint.textContent = problem || (large ? 'Use text mode for sketches over 64 cells wide or tall.'
      : text.hidden ? 'Drag from an empty cell to draw or a filled cell to erase.'
      : 'Paste a sketch here. Use # to fill and . for gaps.');
    if (pad.hidden) return;
    const size = 24;
    pad.width = columns * size;
    pad.height = rows.length * size;
    pad.style.width = Math.min(360, 224 * columns / rows.length) + 'px';
    const pen = pad.getContext('2d');
    rows.forEach((row, y) => {
      for (let x = 0; x < columns; x++) {
        pen.fillStyle = row[x] === '#' ? '#c1f77b' : '#303239';
        pen.fillRect(x*size+1, y*size+1, size-2, size-2);
      }
    });
  }
  function remember() {
    if (history.at(-1) !== text.value) history.push(text.value);
    if (history.length > 40) history.shift();
  }
  function change(value) {
    text.value = value;
    display();
    onEdit();
  }
  function load(data) {
    history.length = 0;
    text.value = data.join('\n');
    text.hidden = true;
    display();
  }
  toggle.onclick = () => {
    text.hidden = !text.hidden;
    display();
    if (!text.hidden) text.select();
  };
  text.onbeforeinput = remember;
  text.oninput = () => { display(); onEdit(); };
  undo.onclick = () => { if (history.length) change(history.pop()); };
  function replace(data) {
    remember();
    text.hidden = true;
    change(data.join('\n'));
  }
  panel.querySelector('.clear').onclick = () => replace(empty);
  save.onclick = () => download('sketch.txt', 'text/plain', rows.join('\n') + '\n');

  function point(event) {
    const rect = pad.getBoundingClientRect();
    const index = (ratio, count) => Math.max(0, Math.min(count-1, Math.floor(ratio*count)));
    return [index((event.clientX-rect.left)/rect.width, columns),
      index((event.clientY-rect.top)/rect.height, rows.length)];
  }
  function paint(event) {
    if (stroke?.id !== event.pointerId) return;
    const [x, y] = point(event);
    const dx = x - stroke.x, dy = y - stroke.y;
    // Connect samples so a quick swipe can't leave holes in a stroke.
    const steps = Math.max(1, Math.abs(dx), Math.abs(dy));
    for (let i = 1; i <= steps; i++) {
      const u = Math.round(stroke.x + dx*i/steps), v = Math.round(stroke.y + dy*i/steps);
      const row = rows[v].padEnd(columns, '.');
      rows[v] = row.slice(0, u) + stroke.ink + row.slice(u+1);
    }
    stroke.x = x;
    stroke.y = y;
    const value = rows.join('\n');
    if (text.value !== value) change(value);
  }
  pad.onpointerdown = event => {
    if (event.button !== 0 || stroke) return;
    const [x,y] = point(event);
    remember();
    stroke = {id: event.pointerId, x, y, ink: rows[y][x] === '#' ? '.' : '#'};
    pad.setPointerCapture(event.pointerId);
    paint(event);
  };
  pad.onpointermove = paint;
  pad.onlostpointercapture = () => { stroke = null; };

  load(empty.map((row, y) => [...row].map((_, x) => {
    const distance = Math.abs(x-8) + Math.abs(y-8);
    return distance === 5 || distance === 6 ? '#' : '.';
  }).join('')));
  return {load, replace, rows: () => DotArt.parseSketch(text.value)};
}
