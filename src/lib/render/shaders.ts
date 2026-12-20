export const VERTEX = /* glsl */ `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

/**
 * Pass 1: grades every source pixel with the After Effects stack, in 8-bit
 * steps, the way src/lib/grade/pipeline.ts does. The PNG export uses that CPU
 * model, which matches After Effects exactly; this GPU version can differ by
 * one level on the rare value that sits within float32 error of a rounding
 * boundary.
 */
export const GRADE = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
in vec2 vUv;
out vec4 outColor;

uniform sampler2D uSource;
uniform int uRoles;
uniform bool uMatch;
uniform bool uTone;
uniform vec4 uMixR;
uniform vec4 uMixG;
uniform vec4 uMixB;
uniform float uMatchAlpha;
uniform vec3 uHigh;
uniform vec3 uMid;
uniform vec3 uShadow;
uniform float uBlend;
uniform float uToneAlpha;
uniform int uCount;
uniform vec3 uCenter[8];
uniform vec3 uRoleColor[8];

float rnd(float v) { return floor(v + 0.50001); }
vec3 rnd(vec3 v) { return floor(v + 0.50001); }

vec3 composite(vec3 below, vec3 above, float alpha) {
  return below + rnd((above - below) * alpha / 255.0);
}

vec3 toLinear(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
vec3 toLab(vec3 c) {
  c = toLinear(c);
  vec3 lms = vec3(
    0.4122214708 * c.r + 0.5363325363 * c.g + 0.0514459929 * c.b,
    0.2119034982 * c.r + 0.6806995451 * c.g + 0.1073969566 * c.b,
    0.0883024619 * c.r + 0.2817188376 * c.g + 0.6299787005 * c.b);
  lms = pow(max(lms, 0.0), vec3(1.0 / 3.0));
  return vec3(
    0.2104542553 * lms.x + 0.7936177850 * lms.y - 0.0040720468 * lms.z,
    1.9779984951 * lms.x - 2.4285922050 * lms.y + 0.4505937099 * lms.z,
    0.0259040371 * lms.x + 0.7827717662 * lms.y - 0.8086757660 * lms.z);
}

void main() {
  ivec2 size = textureSize(uSource, 0);
  ivec2 p = ivec2(vUv * vec2(size));
  vec3 c = floor(texelFetch(uSource, p, 0).rgb * 255.0 + 0.5);

  if (uRoles == 1) {
    vec3 lab = toLab(c / 255.0);
    float best = 1e9;
    vec3 color = c / 255.0;
    for (int k = 0; k < 8; k++) {
      if (k >= uCount) break;
      vec3 d = lab - uCenter[k];
      d.x *= 0.6;
      float dist = dot(d, d);
      if (dist < best) { best = dist; color = uRoleColor[k]; }
    }
    float shade = mix(0.55, 1.15, clamp(lab.x, 0.0, 1.0));
    outColor = vec4(clamp(color * shade, 0.0, 1.0), 1.0);
    return;
  }

  if (uMatch) {
    vec3 m = clamp(rnd(vec3(
      dot(uMixR.xyz, c) / 100.0 + uMixR.w * 2.55,
      dot(uMixG.xyz, c) / 100.0 + uMixG.w * 2.55,
      dot(uMixB.xyz, c) / 100.0 + uMixB.w * 2.55)), 0.0, 255.0);
    c = composite(c, m, uMatchAlpha);
  }
  if (uTone) {
    float luma = 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
    vec3 t = luma < 127.5 ? uShadow + (uMid - uShadow) * luma / 127.5 : uMid + (uHigh - uMid) * (luma - 127.5) / 127.5;
    vec3 toned = clamp(rnd(t * (1.0 - uBlend) + c * uBlend), 0.0, 255.0);
    c = composite(c, toned, uToneAlpha);
  }
  outColor = vec4(c / 255.0, 1.0);
}`;

/** Pass 2: scales the graded and original images to the canvas. */
export const PRESENT = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uGraded;
uniform sampler2D uOriginal;
uniform int uView;   // 0 graded, 1 original, 2 split
uniform float uSplit;
void main() {
  vec2 uv = vec2(vUv.x, 1.0 - vUv.y);
  bool original = uView == 1 || (uView == 2 && vUv.x < uSplit);
  outColor = original ? texture(uOriginal, uv) : texture(uGraded, uv);
}`;
