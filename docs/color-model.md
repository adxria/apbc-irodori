# How Irodori picks and applies colors

Irodori builds every palette from three roles, the way color is planned for a
film frame:

| Role      | Share of frame | Job                                                  |
| --------- | -------------- | ---------------------------------------------------- |
| Primary   | about 60%      | Sets the mood. Usually the background or environment. |
| Secondary | about 30%      | Supports the primary and adds depth.                  |
| Accent    | about 10%      | Leads the eye to the subject.                         |

The proportions follow the 60-30-10 rule from interior and production design.
They are also Itten's *contrast of extension*: a color can carry strong
contrast only when it covers a small area, which is why the accent is the
smallest and the most intense role.

## Color space

All palette math runs in [OKLab and OKLCH](https://bottosson.github.io/posts/oklab/)
(Ottosson, 2020). OKLCH describes a color by lightness (L), chroma (C) and hue
(h) in a way that matches perception closely:

- Changing L does not shift the hue, so a darker blue stays blue.
- Equal hue steps look like equal steps, so harmony angles mean what they say.
- Chroma is comparable across hues, so "70% of the available saturation" is a
  fair amount for both yellow and blue.

Colors that fall outside sRGB are brought back in by lowering chroma while
keeping lightness and hue, so a palette never shifts in value or hue when it
is displayed.

## Wheels

Harmony rules are angles on a color wheel, so the wheel decides which colors
count as opposite:

- **Artist** is the red-yellow-blue wheel used in painting and taught by Itten.
  Red sits opposite green, yellow opposite violet, blue opposite orange. It
  gives the warm/cool pairings that read as classic in film, such as teal and
  orange.
- **Perceptual** is the OKLCH hue circle. Opposites are perceptual opposites,
  for example blue and yellow-orange.

The artist wheel is implemented as a piecewise-linear remapping of hue angles,
then converted to OKLCH hues, so both wheels share the same lightness and
chroma logic.

## Harmonies

Each harmony fixes the hue of the secondary and the accent relative to the
primary, measured on the active wheel:

| Harmony             | Secondary | Accent | Character                                      |
| ------------------- | --------- | ------ | ---------------------------------------------- |
| Complementary       | +15°      | 180°   | Strongest hue contrast                         |
| Split complementary | +150°     | +210°  | Strong contrast, less tension                  |
| Analogous           | −30°      | +30°   | Calm; accent separates by value and chroma     |
| Accented analogous  | +30°      | 180°   | Cohesive field, complementary subject          |
| Triadic             | +120°     | +240°  | Lively; works best with a muted field          |
| Monochromatic       | 0°        | 0°     | Contrast from lightness and chroma only        |
| From image          | —         | —      | The roles exactly as found in the image        |

**Generate** picks a new base hue and nudges both offsets by a few degrees, so
repeated variations stay within the harmony without being identical. Locked
roles are kept.

## Lightness and chroma

Hue alone does not make a palette work. A frame has to read in grayscale, and
the subject has to separate from its surroundings. Irodori sets lightness and
chroma from the role each color plays, after Itten's contrasts:

- **Light-dark.** The secondary sits a clear step of lightness away from the
  primary (about 0.12 to 0.18 in OKLCH L; more for monochromatic palettes).
- **Saturation.** The accent is always the most saturated color. Raising
  *Accent emphasis* mutes the primary and secondary, so the accent stands out
  without becoming louder itself.
- **Value separation.** The accent's lightness is tried both lighter and darker
  than the primary. The candidate that ends up perceptually further from the
  primary and secondary wins.

*Vividness* scales chroma for the whole palette, as a share of what sRGB allows
at each lightness and hue.

The palette panel reports the WCAG contrast ratio and the OKLab distance (ΔE)
between accent and primary. A ΔE below about 0.12 means the accent will not
stand out much.

## Reading an image

When an image is opened, Irodori finds its color regions and decides which
role each one plays:

1. **Regions.** The image is downscaled to about 200 pixels on the long side
   and its pixels are clustered in OKLab with k-means++ (k = 8, fixed seed, so
   the same image always gives the same result). Near-identical clusters are
   merged.
2. **Saliency.** Each region is scored after global-contrast saliency
   (Cheng et al., 2011): its area-weighted color distance to every other region,
   multiplied by how compact it is, how close to the center of the frame it
   sits, how saturated it is, and whether its area is plausible for a subject.
   Small, compact regions that differ strongly from their surroundings score
   highest. They are what the eye goes to first.
3. **Roles.** The most salient region becomes the accent. The largest remaining
   region becomes the primary, and the largest one that is clearly different
   from it becomes the secondary. Every other region joins whichever of these
   it is closest to in color.

Roles can be changed by hand in *Image regions*. The *Roles* preview shows where
each role lands in the frame.

## Recoloring

Recoloring runs in a fragment shader, per pixel, every time a control moves.

**By region.** Each pixel is softly assigned to the image's regions, with
Gaussian weights on OKLab distance (*Blend* sets the width). Every region
carries the transform of its role:

- Colored pixels are rotated in hue and scaled in chroma from the role's
  source color to its target color. Rotation keeps the hue variation inside a
  region, so skin, foliage or sky gradients keep their texture. *Hue unity*
  collapses that variation toward a single hue.
- Near-neutral pixels (whites, greys, blacks) are only tinted toward the role
  color, set by *Neutral tint*, so highlights and shadows stay clean.
- Lightness is kept by default, so the value structure of the frame does not
  change. *Lightness match* moves each region's lightness toward its target.

**By lightness.** Pixel lightness indexes a ramp built from the three palette
colors sorted by lightness. This is a gradient map; it works on any image,
including black and white.

Both modes are a function of input color only, which is what makes the LUT
export possible.

## LUT export

The *Recolor as 3D LUT* export samples the current recolor on a 33×33×33 grid
and writes an Adobe/Resolve `.cube` file. The LUT expects display-referred
Rec.709 or sRGB input, the same space the preview works in. In DaVinci Resolve,
apply it on a node after the primary correction; in Premiere Pro, load it in
Lumetri as a Creative look.

Because the LUT encodes the regions of the frame it was made from, it works
best on shots with a similar color layout: the same scene, location or
lighting.

## References

- Björn Ottosson. *A perceptual color space for image processing.* 2020.
- Johannes Itten. *The Art of Color.* 1961.
- Ming-Ming Cheng et al. *Global Contrast based Salient Region Detection.* CVPR 2011.
- Erik Reinhard et al. *Color Transfer between Images.* IEEE CG&A, 2001.
- W3C. *Web Content Accessibility Guidelines 2.1*, contrast ratio.
