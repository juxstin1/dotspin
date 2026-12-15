<h1 align="center">Dotspin</h1>

<p align="center">Turn a logo, a sketch, or your initials into spinning 3D terminal art.</p>

<p align="center">
  <img src="preview.gif" alt="A blue ringed planet spins into the letters JUX and back again" width="600">
</p>

<p align="center">
  <a href="https://github.com/juxstin1/dotspin/actions/workflows/test.yml"><img alt="Tests" src="https://github.com/juxstin1/dotspin/actions/workflows/test.yml/badge.svg"></a>
  &nbsp; Node.js 22+ &nbsp; · &nbsp; No package installs &nbsp; · &nbsp; Offline editor
</p>

## Try it

With [Node.js](https://nodejs.org/) installed, run the animation above in PowerShell, Bash, or Zsh.

```sh
git clone https://github.com/juxstin1/dotspin.git
cd dotspin
node art.js orbit --to JUX --color
```

Replace `JUX` with your initials. Press **Space** to pause, **C** to cycle colors, **A** to switch between Braille and ASCII, and **Q** or **Esc** to quit.

| Try this | Command |
| --- | --- |
| Spin a word in warm light | `node art.js HELLO --palette ember --color` |
| Turn headphones into a waveform | `node art.js examples/headphones.json --color` |
| Morph a hand-drawn heart into stars | `node art.js example.txt --to spark --palette orchid --color` |
| Play a single four-second loop | `node art.js pulse --to orbit --seconds 4 --once` |
| Save a plain ASCII frame | `node art.js orbit --ascii --still > orbit.txt` |

## Make your own

**In the browser** — Open `studio.html` in the downloaded folder. The editor runs from disk and processes images locally.

1. Under **Start**, choose **Text** or **Import image**. Try a transparent PNG or SVG. For solid backgrounds, adjust **Cutoff** and **Use light pixels** to isolate your logo.
2. Under **Morph to**, choose a second shape or **Same as start**. Drag the timeline to inspect a frame. Pick a palette, thickness, and loop time.
3. Select **Export design**. Save `dotspin.json` in the project folder and run `node art.js dotspin.json --color`. **Open design** loads it again. The JSON stores the silhouettes and animation settings, so you can share it without the original image.

**In a text editor** — Edit [example.txt](example.txt). Each `#` is a filled square. Dots and spaces leave gaps. Preserve leading spaces. For two shapes in one file, see [examples/headphones.json](examples/headphones.json).

## Player reference

```text
node art.js [orbit | spark | pulse | TEXT | drawing.txt | design.json] [options]
```

| Option | Effect |
| --- | --- |
| `--to SHAPE` | Morph to a preset, text, or a second drawing, then return |
| `--palette NAME` | Choose `glacier`, `citrus`, `ember`, `orchid`, or `silver` |
| `--seconds N` | Set the loop length from 1 to 60 seconds, default 7.2 |
| `--once` | Play one loop and return to the shell |
| `--still` | Print one frame, also the default when output is piped |
| `--ascii` | Use plain characters if your font shows boxes instead of Braille |
| `--color` | Force 24-bit ANSI color, including when `NO_COLOR` is set |

The pixel font accepts up to ten letters, digits, spaces, or hyphens. For the most detail, use short words and a terminal at least 61 columns wide and 23 rows tall.

## How it works

The spinning welcome mark in [Codex CLI](https://github.com/openai/codex/blob/rust-v0.177.4/codex-rs/tui/src/empty_state_animation/renderer.rs) inspired Dotspin. Dotspin runs independently and shares one [JavaScript renderer](render.js) between the browser and terminal.

The renderer measures each point’s distance from a silhouette’s outline. Blending two sets of distances makes one shape flow into the other. It adds depth and rounded edges, then casts a ray through each dot to light the visible surface as it turns.

Each Unicode Braille character holds a 2 × 4 pattern of dots and one foreground color. That gives a 60 × 21 terminal grid **120 × 84 dots**. The browser draws the same pattern with circles. The exact spacing in a terminal depends on its font.

## Development

Run `npm test` from the project folder. The tests cover all 144 frames in the preview loop, Braille encoding, thin strokes, CLI errors, and text and JSON playback. To check the editor, open the headphones example, change its palette, export it, and compare the terminal playback with the preview.
