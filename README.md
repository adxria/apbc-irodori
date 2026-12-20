<p align="center">
  <img src="assets/icon.png" width="96" alt="" />
</p>

<h1 align="center">APBC Irodori</h1>

<p align="center">
  Palettes for video, graded with native After Effects effects and sent to After Effects in one click.
</p>

<p align="center">
  <a href="https://github.com/adxria/apbc-irodori/releases/latest">Download for Windows</a> ·
  <a href="docs/after-effects.md">How the After Effects match works</a> ·
  <a href="docs/color-model.md">How colors are chosen</a>
</p>

<p align="center">
  <a href="https://github.com/adxria/apbc-irodori/actions/workflows/ci.yml"><img src="https://github.com/adxria/apbc-irodori/actions/workflows/ci.yml/badge.svg" alt="CI status" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-lightgrey.svg" alt="MIT license" /></a>
</p>

![The Studio comparing a frame with its graded version](docs/screenshot-studio.jpg)

*Irodori* (彩り) is Japanese for the coloring of something: how its colors are
chosen and arranged.

Bring in a frame from After Effects, pick a palette from color theory or the
Color Hunt library, and Irodori grades the frame live. One click rebuilds the
grade in After Effects with native effects, and the render matches the
preview pixel for pixel.

## Features

- **One-click After Effects bridge.** *Get frame* brings in the active
  composition's current frame. *Send to After Effects* builds two adjustment
  layers, Channel Mixer and Tritone, on that composition. Sending again updates
  them in place.
- **Pixel-exact preview.** Every effect's arithmetic was measured in After
  Effects 2026 and reproduced; the test suite checks the engine against frames
  After Effects rendered. See [docs/after-effects.md](docs/after-effects.md).
- **Three roles.** Every palette has a primary (about 60% of the frame), a
  secondary (30%) and an accent (10%).
- **Color theory.** Seven harmonies on the painter's red-yellow-blue wheel or
  the perceptual OKLCH wheel. The accent is placed where it separates most from
  the field.
- **Image analysis.** Regions are found in OKLab and ranked by saliency, so a
  small, high-contrast subject gets the accent. Any role can be reassigned.
- **Color Hunt library.** The full Color Hunt collection, with its color and
  theme categories, sorting by new, popular or random, search by tag or by hex
  color, and saved favorites. It ships with the app and works offline; *Check
  for new palettes* pulls in anything added since.
- **Exports.** Graded PNG at full resolution, a standalone `.jsx` that builds
  the same layers, a `.cube` LUT for Resolve, Premiere and Final Cut, `.ase`
  swatches, CSS and JSON.

![The Color Hunt library filtered to teal palettes](docs/screenshot-library.jpg)

## Working with After Effects

1. Open your project in After Effects and make the composition you are grading
   active.
2. In Irodori, choose **Get frame**. The current frame appears in the Studio.
3. Build the palette: pick a harmony, edit the colors, or choose **Use** on a
   library palette.
4. Adjust the grade in the **Grade** tab.
5. Choose **Send to After Effects**. The *Irodori Match* and *Irodori Tone*
   layers appear at the top of the composition.

Irodori finds After Effects in `Program Files\Adobe` automatically. If it is
installed elsewhere, choose its `AfterFX.exe` in the **Image** tab.

The match is exact in 8 bpc projects with no working color space, which is the
After Effects default. Details and limits are in
[docs/after-effects.md](docs/after-effects.md).

## Keyboard shortcuts

| Keys | Action |
| --- | --- |
| <kbd>Ctrl</kbd> <kbd>Enter</kbd> | Send to After Effects |
| <kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>G</kbd> | Get frame from After Effects |
| <kbd>Ctrl</kbd> <kbd>1</kbd> / <kbd>Ctrl</kbd> <kbd>2</kbd> | Studio / Library |
| <kbd>Space</kbd> | New palette variation |
| <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> | Select primary, secondary or accent |
| <kbd>L</kbd> | Lock or unlock the selected color |
| Hold <kbd>B</kbd> | Show the original frame |
| <kbd>V</kbd> | Cycle preview mode |
| <kbd>Ctrl</kbd> <kbd>O</kbd> / <kbd>Ctrl</kbd> <kbd>V</kbd> | Open or paste an image |
| <kbd>Ctrl</kbd> <kbd>Z</kbd> / <kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>Z</kbd> | Undo / redo palette change |
| <kbd>?</kbd> | Show all shortcuts |

## Install

Download the installer from the
[latest release](https://github.com/adxria/apbc-irodori/releases/latest):
`-setup.exe` installs for the current user, `.msi` for all users.

Irodori runs on Windows 10 and 11 and uses the system WebView2 runtime. The
installer is not code-signed yet, so SmartScreen asks for confirmation the
first time it runs.

## Build from source

Requirements: [Node.js](https://nodejs.org) 20 or later, the
[Rust toolchain](https://rustup.rs) with the MSVC build tools, and
[WebView2](https://developer.microsoft.com/microsoft-edge/webview2/).

```sh
npm install
npm run tauri dev     # app with hot reload
npm run tauri build   # installers in src-tauri/target/release/bundle
npm test              # engine, analysis and After Effects match tests
npm run check         # type-check
```

To refresh the built-in library from Color Hunt:

```sh
node scripts/library.mjs
```

## Project layout

```
src/
  lib/grade/       After Effects effect stack: exact model, matrix fit
  lib/ae/          ExtendScript generation and the bridge to After Effects
  lib/library/     Color Hunt library and its built-in snapshot
  lib/color/       OKLab and OKLCH, gamut mapping, wheels, contrast
  lib/palette/     harmonies and palette generation
  lib/analysis/    region clustering, saliency and role assignment
  lib/render/      WebGL 2 viewer
  lib/export/      LUT, swatch and palette writers
  components/      interface
src-tauri/         desktop shell (Rust): file access, After Effects, Color Hunt
tests/             unit tests and After Effects reference frames
```

Svelte 5 and TypeScript for the interface, WebGL 2 for the live preview, and a
Tauri 2 shell in Rust.

## Credits

The palette library comes from [Color Hunt](https://colorhunt.co), an open
collection of palettes curated by Gal Shir. Palettes on Color Hunt are public
and not owned by their creators or by Color Hunt.

## License

[MIT](LICENSE) © APBC
