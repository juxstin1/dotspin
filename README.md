# Dotspin

Draw with `#` and `.` and watch your sketch spin in 3D. Make it by hand, ask your coding agent, or start from a photo or logo.

| [Cat](examples/cat.txt) → [Mug](examples/mug.txt) | [Moth](examples/moth.txt) → [Diamond](examples/diamond.txt) | [Sprout](examples/sprout.txt) → Spark |
| :---: | :---: | :---: |
| ![Orange cat turns into a steaming mug](docs/cat.gif) | ![Purple luna moth turns into a hollow diamond](docs/moth.gif) | ![Green sprout turns into stars](docs/sprout.gif) |

## Try it

**Browser** · [Download the ZIP](https://github.com/juxstin1/dotspin/archive/refs/heads/main.zip), unzip it, and double-click `studio.html`. Pick **Open design** and choose `examples/cat.txt`. Everything runs locally.

**Terminal** · With [Node.js 22 or newer](https://nodejs.org/) and Git installed, run these commands. No package install needed.

```sh
git clone https://github.com/juxstin1/dotspin.git
cd dotspin
node art.js examples/cat.txt --to examples/mug.txt --palette ember --seconds 6 --color
```

Press **Q** to quit, **Space** to pause, **C** to change colors, or **A** for plain ASCII if the dots look like boxes.

## Turn a photo into dots

Open `studio.html`, click **Import photo** and choose a close-up. The preview pauses so you can adjust the dots. Try **Invert** for a dark subject against a bright sky. Press **Play** to spin it.

Choose **Edit grid** to touch up individual dots or **Save .txt** to keep the sketch. To turn one photo into another, set **Morph to** to **Photo** and pick a second image. [See the photo controls](docs/guide.md#start-from-an-image).

## Draw by hand

1. Open `studio.html`. Under **Start**, choose **Draw or paste** and click **Clear**.
2. Drag from a dark cell to draw or a green cell to erase. **Undo** reverses the last stroke.
3. Set **Morph to** to **Text** and enter your initials. Press **Play** to see the transition.

Prefer a text editor? Save this as `gem.txt` beside `art.js`, or paste it into **Edit text** in the browser. Each `#` fills one square. Each `.` leaves one empty.

```text
....#....
...###...
..##.##..
.##...##.
##.....##
.##...##.
..##.##..
...###...
....#....
```

```sh
node art.js gem.txt --to JUX --palette orchid --color
```

Try replacing `##.....##` with `#########`. You’ll see a bar across the middle. Replace `JUX` with your initials.

## Make one with a coding agent

Open the Dotspin folder in your coding agent and paste this prompt. Change the subject to make it yours.

```text
Create only moth.txt in the project root for Dotspin.
Draw an original luna moth with two antennae, a narrow body,
broad upper wings and a pair of trailing tails.
Use 25 columns and 17 rows. Each # is a filled square and
each dot is empty. Use only # and . in the file.
Leave two-dot gaps where details should stay separate.
Check every row is 25 characters wide. Run node art.js moth.txt --still
and tell me how to play it. Leave the application code alone.
```

Open `moth.txt` with **Open design** to touch up the wings, or run the animation below. [See our finished moth](examples/moth.txt).

```sh
node art.js moth.txt --to examples/diamond.txt --palette orchid --seconds 7 --color
```

## Save and share

- **Save .txt** saves one editable drawing.
- **Export design** saves both shapes, colors, and timing in `dotspin.json`. Open it in the studio or put it beside `art.js` and run `node art.js dotspin.json --color`.

[More recipes and troubleshooting](docs/guide.md) · [All terminal options](docs/guide.md#terminal-options) · [How it works](docs/guide.md#how-it-works) · [Tests](https://github.com/juxstin1/dotspin/actions/workflows/test.yml)
