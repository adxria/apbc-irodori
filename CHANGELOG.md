# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[semantic versioning](https://semver.org/).

## [2.0.0] - 2026-12-20

### Added

- One-click After Effects bridge: Get frame brings in the active
  composition's current frame, Send to After Effects builds Irodori Match
  (Channel Mixer) and Irodori Tone (Tritone) adjustment layers and updates
  them in place on later sends.
- Color Hunt library tab with the full collection, its color and theme
  categories, new, popular and random feeds, tag and hex search, saved
  palettes, and refresh from Color Hunt with an offline fallback.
- Export of a standalone After Effects script (.jsx).
- After Effects reference frames and tests that check the engine against them.

### Changed

- The grading engine now uses only native After Effects effects whose
  arithmetic has been measured and reproduced, so the preview, the PNG export
  and the After Effects render match pixel for pixel in 8 bpc projects.
- Redesigned interface with Studio and Library tabs and a tabbed inspector.
- Images are read without color conversion, as After Effects reads them.
- The 3D LUT is now sampled from the exact grade on a 52-point lattice.

### Removed

- The OKLab region recolor and gradient map, which After Effects cannot
  reproduce natively.
- The browser version and the macOS and Linux builds. Irodori is a Windows
  app.

## [1.0.0] - 2026-12-20

### Added

- Primary, secondary and accent palettes at 60-30-10 proportions.
- Complementary, split complementary, analogous, accented analogous, triadic
  and monochromatic harmonies, plus palettes taken from the image.
- Artist (red-yellow-blue) and perceptual (OKLCH) hue wheels.
- Image analysis with OKLab clustering, saliency ranking and editable roles.
- GPU recoloring by region or by lightness, with compare, recolored, original
  and role views.
- Open, paste and drag-and-drop for images; three procedural sample scenes.
- Lightness, chroma and hue editing, color locks, history with undo and redo.
- Export to PNG, `.cube` 3D LUT, `.ase` swatches, CSS and JSON.
- Desktop builds for Windows, macOS and Linux, and a browser version.

[2.0.0]: https://github.com/adxria/apbc-irodori/releases/tag/v2.0.0
[1.0.0]: https://github.com/adxria/apbc-irodori/releases/tag/v1.0.0
