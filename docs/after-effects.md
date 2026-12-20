# Matching After Effects pixel for pixel

Irodori grades frames only with native After Effects effects whose arithmetic
has been measured and reproduced exactly. What you see in the Studio is what
After Effects renders, value for value, in an 8 bpc project.

## The layers Irodori builds

**Send to After Effects** adds two adjustment layers to the top of the active
composition, or updates them if they are already there:

| Layer | Effect | Controlled by |
| --- | --- | --- |
| Irodori Match | Channel Mixer, plus three Color Controls holding the palette | Match strength (layer opacity), Keep values, Protect neutrals |
| Irodori Tone | Tritone | Tone strength (Blend With Original), Layer opacity, tone order |

The layers are found again by their layer comment (`irodori:match`,
`irodori:tone`), so you can rename, recolor or move them, and sending again
updates them in place. Each send is one undo step.

When no composition is open, Irodori imports the frame, makes a composition
from it, and builds the layers there.

**Get frame** saves the active composition's current frame with the Irodori
layers switched off, and opens it in the Studio. The preview then starts from
exactly the pixels After Effects has.

## How the effects compute

The formulas below were fitted to frames rendered by After Effects 2026 from
a test image holding a 16-level RGB lattice, a full grey ramp and random
colors (`tests/fixtures/ae-2026/`). `src/lib/grade/pipeline.ts` implements
them, and `tests/grade.test.ts` checks the implementation against those
frames on every build.

Values are 8-bit (0 to 255), and "round" means round half up.

**Channel Mixer.** Each output channel is

```
round( (kR·R + kG·G + kB·B) / 100 + const · 2.55 ), clamped to 0..255
```

with the coefficients in percent. After Effects accepts −200 to 200.

**Layer opacity.** The opacity percentage is quantized to an 8-bit alpha,
`a = round(opacity · 2.55)`, and the layer is composited as

```
below + round( (above − below) · a / 255 )
```

**Tritone.** Luma is `0.299 R + 0.587 G + 0.114 B`, not rounded. Below 127.5
the result runs linearly from Shadows to Midtones, above it from Midtones to
Highlights. Blend With Original mixes the input back in before rounding:

```
round( tritone · (1 − blend) + input · blend )
```

## Rounding ties

After Effects computes these effects in floating point. When an exact result
is a whole number plus one half, its own floating-point error decides which
way it rounds, and that cannot be predicted. Irodori avoids the case
altogether:

- Channel Mixer coefficients are written on a 0.1% grid, which puts every
  result on a 1/1000 grid of levels.
- Every constant is offset by 0.000196%, half a grid step (0.0005 levels), so
  no result ever lands on .5.

With these rules every Channel Mixer test frame matches After Effects
exactly. Across the whole test set, one channel value in 49,152 differs by
one level, where a Tritone result sits 0.00003 from a rounding boundary.

## Scope

- **Bit depth.** The match is exact in 8 bpc projects. In 16 bpc projects the
  effects compute at higher precision and After Effects dithers when it writes
  8-bit files, so individual pixels can differ by one level. 32 bpc projects
  do not clamp between effects; Get frame is not available there.
- **Color management.** The measurements assume no working color space, the
  After Effects default. With a working space set, footage is converted before
  the effects run.
- **Input pixels.** Irodori reads images without color conversion, as After
  Effects does. PNG and other lossless formats decode identically everywhere.
  JPEG decoders differ slightly between applications, so for exact results
  bring frames in with Get frame or as PNG.

## Exports

- **Graded image (PNG)** runs the exact model on the full-resolution frame.
- **After Effects script (.jsx)** builds the same two layers when run from
  File > Scripts > Run Script File, for machines where the one-click bridge is
  not set up.
- **3D LUT (.cube)** samples the grade on a 52-point lattice, which puts every
  grid point on an 8-bit code value. It is exact at the grid points; the editor
  interpolates between them.
