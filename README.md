<p align="center">
  <img src="assets/icon.png" width="96" alt="" />
</p>

<h1 align="center">APBC Irodori</h1>

<p align="center">
  Palettes for video scenes, built from color theory and previewed live on your own frames.
</p>

<p align="center">
  <a href="https://github.com/adxria/apbc-irodori/releases/latest">Download</a> ·
  <a href="https://adxria.github.io/apbc-irodori/">Open in the browser</a> ·
  <a href="docs/color-model.md">How it works</a>
</p>

<p align="center">
  <a href="https://github.com/adxria/apbc-irodori/actions/workflows/ci.yml"><img src="https://github.com/adxria/apbc-irodori/actions/workflows/ci.yml/badge.svg" alt="CI status" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-lightgrey.svg" alt="MIT license" /></a>
</p>

![APBC Irodori comparing an original frame with its recolored version](docs/screenshot.jpg)

*Irodori* (彩り) is Japanese for the coloring of something: how its colors are
chosen and arranged.

Open a frame, and Irodori finds its color regions, works out which one the eye
lands on, and builds a primary, secondary and accent palette around it. The
frame is recolored on the GPU as you change anything, so you see the palette
on your shot rather than as swatches in isolation.

## Features

- **Three roles.** Every palette has a primary (about 60% of the frame), a
  secondary (30%) and an accent (10%), shown at those proportions.
- **Seven harmonies.** Complementary, split complementary, analogous, accented
  analogous, triadic, monochromatic, or the image's own colors.
- **Two wheels.** The painter's red-yellow-blue wheel, where blue pairs with
  orange, or the perceptual OKLCH hue circle.
- **Contrast-aware accents.** The accent is the most saturated color and is
  placed in lightness where it separates furthest from the field. Accent
  emphasis mutes the rest of the frame to push it further.
- **Image analysis.** Regions are found in OKLab and ranked by saliency, so a
  small, high-contrast subject is picked as the accent. Any role can be
  reassigned by hand.
- **Live recoloring.** By region, which keeps texture and value structure, or
  by lightness, as a gradient map. Compare, recolored, original and role views.
- **Sample scenes.** Three procedurally drawn frames to try palettes without an
  image of your own.
- **Exports.** Full-resolution PNG, a `.cube` 3D LUT of the recolor for
  DaVinci Resolve, Premiere Pro and Final Cut Pro, `.ase` swatches for Adobe
  apps, CSS variables and JSON.

## Getting images in

- **Open image** or <kbd>Ctrl</kbd> <kbd>O</kbd>
- Paste with <kbd>Ctrl</kbd> <kbd>V</kbd>: screenshots, images copied from a
  browser, or files copied in the file manager
- Drag and drop onto the window

PNG, JPEG, WebP, AVIF, GIF and BMP are supported. Embedded color profiles are
converted to sRGB.

## Keyboard shortcuts

| Keys | Action |
| --- | --- |
| <kbd>Space</kbd> | Generate a new variation |
| <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> | Select primary, secondary or accent |
| <kbd>L</kbd> | Lock or unlock the selected color |
| Hold <kbd>B</kbd> | Show the original image |
| <kbd>V</kbd> | Cycle preview mode |
| <kbd>Ctrl</kbd> <kbd>Z</kbd> / <kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>Z</kbd> | Undo / redo palette change |
| <kbd>Ctrl</kbd> <kbd>C</kbd> | Copy palette as hex |
| <kbd>?</kbd> | Show all shortcuts |

On macOS, use <kbd>Cmd</kbd> in place of <kbd>Ctrl</kbd>.

## How colors are chosen

The short version:

1. Hues come from the harmony, measured on the chosen wheel.
2. Lightness and chroma come from the role. The secondary is a clear step of
   value away from the primary so the frame still reads in grayscale. The
   accent is the most saturated color, and its lightness is chosen to separate
   it as far as possible from the primary.
3. When recoloring, each region of the image is moved from its source color to
   the color of its role, keeping its lightness, so the frame keeps its light.

The full description, with references, is in [docs/color-model.md](docs/color-model.md).

## Install

Download the installer for your system from the
[latest release](https://github.com/adxria/apbc-irodori/releases/latest):

| System | File |
| --- | --- |
| Windows 10 and 11 | `.msi` or `-setup.exe` |
| macOS, Apple silicon | `aarch64.dmg` |
| macOS, Intel | `x64.dmg` |
| Linux | `.AppImage`, `.deb` or `.rpm` |

Windows uses the system WebView2 runtime, which ships with Windows 11 and
current Windows 10. The installers are not code-signed yet, so Windows
SmartScreen and macOS Gatekeeper ask for confirmation on first launch.

The same app runs in any browser with WebGL 2 at
[adxria.github.io/apbc-irodori](https://adxria.github.io/apbc-irodori/).
Images are processed locally and never uploaded.

## Build from source

Requirements: [Node.js](https://nodejs.org) 20 or later, the
[Rust toolchain](https://rustup.rs), and the
[Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your
system.

```sh
npm install
npm run tauri dev     # desktop app with hot reload
npm run tauri build   # installers in src-tauri/target/release/bundle
```

To work on the interface in a browser only:

```sh
npm run dev           # http://localhost:1420
npm test              # color, palette, analysis and export tests
npm run check         # type-check
```

## Project layout

```
src/
  lib/color/       OKLab and OKLCH conversions, gamut mapping, wheels, contrast
  lib/palette/     harmonies and palette generation
  lib/analysis/    region clustering, saliency and role assignment
  lib/render/      WebGL 2 renderer, recolor shader and its CPU mirror
  lib/export/      PNG, CUBE, ASE, CSS and JSON writers
  lib/scenes/      procedural sample scenes
  components/      interface
src-tauri/         desktop shell (Rust)
tests/             unit tests
```

The interface is Svelte 5 and TypeScript, the recolor runs in a WebGL 2
fragment shader, and the desktop app is a Tauri 2 shell around the system
webview. Installers are about 2 MB; the Linux AppImage is larger because it
bundles its own webview.

## License

[MIT](LICENSE) © APBC
