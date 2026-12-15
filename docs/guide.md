# Dotspin guide

[← Back to the quick start](../README.md)

## Edit your sketch

Open `studio.html` and choose **Open design** to load any of the [example files](../examples). Choose **Draw or paste** under either shape to make a fresh sketch. Painting pauses the animation so you can inspect your changes. Press **Play** when you’re ready.

![A purple moth and its editable grid in Dotspin](studio.png)

- **Edit text** shows the exact rows behind the grid. Paste a plain drawing here and select **Draw** to switch back.
- **Clear** gives you a blank 17 × 17 grid. For a custom size, paste rows of dots into **Edit text** with at least one `#` for the first mark.
- **Same as start** spins a single sketch. To morph into another one, set **Morph to** to **Draw or paste**, click **Edit text** and paste a different drawing.

Use a monospace font for hand editing. Keep rows the same width so it’s easy to spot mistakes. Spaces work like dots. Leave two or three cells of space for eyes and other cutouts to keep them visible during a turn. Blank outer borders get cropped automatically.

## Give your coding agent feedback

Ask for one change at a time. For example, after trying the moth prompt in the [README](../README.md#make-one-with-a-coding-agent), try this follow-up.

```text
Edit only moth.txt. Keep the outline and antennae.
Cut a 2 × 2 square of dots near the center of each upper wing.
Mirror the holes left to right. Keep every row 25 characters wide.
Run node art.js moth.txt --still and show me the result.
```

Look for two distinct holes at the start of the loop. If they disappear when you press **Play**, widen each hole by one cell and try again. The [gallery moth](../examples/moth.txt) started as an agent draft. We reshaped the wings and added those two spots by hand.

If your agent only returns text, copy the rows without the surrounding code fences and paste them into **Edit text**. The app supplies the spin and lighting.

## Start from an image

Click **Import photo** to choose a JPEG, PNG, WebP or SVG up to 10 MB. Both **Start** and **Morph to** also have a **Photo** option. Everything runs in the browser. Exports contain the resulting dots, without the source image or filename.

The studio uses more dots for brighter areas. Try a close-up with a simple background. The preview pauses facing you while you adjust the image.

- **Detail** sets the longest side of the sketch from 16 to 64 cells and keeps the photo’s proportions. Try fewer cells for bigger marks.
- **Brightness** adds or removes dots. Lower it to clear a speckled background.
- **Contrast** increases or reduces the difference between light and dark areas.
- **Invert** gives dark areas more dots. Try it for a building against a bright sky.

![An inverted photo of a pavilion rendered in the Ember palette](photo.png)

The example uses **Invert**, **Ember** and **10%** thickness. The thumbnail and dot sketch come from [a photograph by danielbuechele](https://www.flickr.com/photos/danielbuechele/6061409035/) ([CC BY 2.0](https://creativecommons.org/licenses/by/2.0/)).

**Edit grid** copies the result into **Draw or paste**. Use **Undo** to recover the previous drawing. **Save .txt** downloads one grid as `photo.txt`. **Export design** keeps both grids, the lighting palette and motion settings. When you reopen the design, the grids are editable. Pick the original photo again to redo the conversion.

For logos, select **Logo / silhouette** under either shape. A transparent image uses opacity to decide which pixels to fill. For opaque images, adjust **Cutoff** and tick **Use light pixels** if the background gets filled instead of the subject. You can switch between **Photo** and **Logo / silhouette** with the same image.

## Play the gallery

Run each command from the project folder. Press **Q** before trying another.

```sh
node art.js examples/cat.txt --to examples/mug.txt --palette ember --seconds 6 --color
node art.js examples/moth.txt --to examples/diamond.txt --palette orchid --seconds 7 --color
node art.js examples/sprout.txt --to spark --palette citrus --seconds 8 --color
node art.js examples/headphones.json --color
node art.js orbit --to JUX --color
```

## Save both shapes in one file

The studio writes JSON that you can also edit by hand. Save this as `swap.json` and run `node art.js swap.json --color`. A plus sign should turn into a square ring and back.

```json
{
  "from": ["..#..", "..#..", "#####", "..#..", "..#.."],
  "to": ["#####", "#...#", "#...#", "#...#", "#####"],
  "palette": "glacier",
  "seconds": 5,
  "depth": 0.25
}
```

Each string is one row. Omit `to` to keep a single shape. The `depth` value controls thickness and ranges from 0.05 to 0.8. Open [the headphones example](../examples/headphones.json) for a larger design.

## Troubleshooting

| Symptom | Try this |
| --- | --- |
| Boxes instead of dots | Press **A** or start with `--ascii`. |
| The terminal shows a single frame | Run the command directly in a terminal. Captured and piped output prints one frame. |
| A file can’t be found | Run from the folder containing `art.js`. Put quotes around paths with spaces. |
| The drawing looks like a solid block | Widen the gaps, remove background pixels, or invert the image selection. |
| The grid is hidden | Drawings over 64 columns or rows use text mode. The renderer accepts up to 512 × 512 cells. |
| You see JS source when opening the editor | Unzip the whole project, then open `studio.html` in your browser. Keep the other files beside it. |

## Terminal options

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

The spinning welcome mark in [Codex CLI](https://github.com/openai/codex/blob/rust-v0.177.4/codex-rs/tui/src/empty_state_animation/renderer.rs) inspired Dotspin. Dotspin runs independently and shares one [JavaScript renderer](../render.js) between the browser and terminal.

The renderer measures each point’s distance from a silhouette’s outline. Blending two sets of distances makes one shape flow into the other. It adds depth and rounded edges, then casts a ray through each dot to light the visible surface as it turns.

Each Unicode Braille character holds a 2 × 4 pattern of dots and one foreground color. That gives a 60 × 21 terminal grid **120 × 84 dots**. The browser draws the same pattern with circles. The exact spacing in a terminal depends on its font.

## Development

Run `npm test` from the project folder. The tests cover all 144 frames of the [original loop](../preview.gif), the gallery sketches, photo gradients and transparency, Braille encoding, thin strokes, CLI errors, and text and JSON playback. To check the editor, import a photo, change its palette, export it, and compare the terminal playback with the preview.
