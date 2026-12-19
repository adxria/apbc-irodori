export const VERTEX = /* glsl */ `#version 300 es
out vec2 vUv;
void main() {
  // One triangle that covers the viewport.
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = vec2(p.x, 1.0 - p.y);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

/** Mirrors `transferLab` and `labToDisplay` in transfer.ts. */
export const FRAGMENT = /* glsl */ `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 outColor;

uniform sampler2D uImage;
uniform int uCount;
uniform int uMode;      // 0 regions, 1 gradient
uniform int uView;      // 0 recolored, 1 original, 2 split, 3 roles
uniform float uSplit;
uniform float uSigma;
uniform float uStrength;
uniform vec3 uCenter[8];
uniform vec4 uP0[8];
uniform vec4 uP1[8];
uniform vec3 uRole[8];
uniform vec3 uStops[3];

vec3 toLinear(vec3 c) {
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
}
vec3 toSrgb(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
vec3 linearToOklab(vec3 c) {
  vec3 lms = vec3(
    0.4122214708 * c.r + 0.5363325363 * c.g + 0.0514459929 * c.b,
    0.2119034982 * c.r + 0.6806995451 * c.g + 0.1073969566 * c.b,
    0.0883024619 * c.r + 0.2817188376 * c.g + 0.6299787005 * c.b);
  lms = sign(lms) * pow(abs(lms), vec3(1.0 / 3.0));
  return vec3(
    0.2104542553 * lms.x + 0.7936177850 * lms.y - 0.0040720468 * lms.z,
    1.9779984951 * lms.x - 2.4285922050 * lms.y + 0.4505937099 * lms.z,
    0.0259040371 * lms.x + 0.7827717662 * lms.y - 0.8086757660 * lms.z);
}
vec3 oklabToLinear(vec3 c) {
  float l = c.x + 0.3963377774 * c.y + 0.2158037573 * c.z;
  float m = c.x - 0.1055613458 * c.y - 0.0638541728 * c.z;
  float s = c.x - 0.0894841775 * c.y - 1.2914855480 * c.z;
  l = l * l * l; m = m * m * m; s = s * s * s;
  return vec3(
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
   -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
   -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s);
}
bool inGamut(vec3 c) {
  return all(greaterThanEqual(c, vec3(-1e-5))) && all(lessThanEqual(c, vec3(1.0 + 1e-5)));
}
vec3 toDisplay(vec3 lab) {
  lab.x = clamp(lab.x, 0.0, 1.0);
  vec3 lin = oklabToLinear(lab);
  if (!inGamut(lin)) {
    float lo = 0.0, hi = 1.0;
    for (int i = 0; i < 10; i++) {
      float mid = 0.5 * (lo + hi);
      if (inGamut(oklabToLinear(vec3(lab.x, lab.yz * mid)))) lo = mid; else hi = mid;
    }
    lin = oklabToLinear(vec3(lab.x, lab.yz * lo));
  }
  return clamp(lin, 0.0, 1.0);
}

vec3 gradientMap(vec3 lab) {
  float pos[5] = float[5](0.0, uStops[0].x, uStops[1].x, uStops[2].x, 1.0);
  vec2 ab[5] = vec2[5](uStops[0].yz * 0.35, uStops[0].yz, uStops[1].yz, uStops[2].yz, uStops[2].yz * 0.35);
  vec2 r = ab[4];
  for (int i = 0; i < 4; i++) {
    if (lab.x <= pos[i + 1]) {
      float t = clamp((lab.x - pos[i]) / max(1e-4, pos[i + 1] - pos[i]), 0.0, 1.0);
      r = mix(ab[i], ab[i + 1], t);
      break;
    }
  }
  return vec3(lab.x, mix(lab.yz, r, uStrength));
}

vec3 transfer(vec3 lab, bool roleView) {
  if (uMode == 1 && !roleView) return gradientMap(lab);
  if (uCount == 0) return lab;

  float C = length(lab.yz);
  float d2[8];
  float dmin = 1e9;
  for (int k = 0; k < 8; k++) {
    if (k >= uCount) break;
    vec3 d = lab - uCenter[k];
    d.x *= 0.6;
    d2[k] = dot(d, d);
    dmin = min(dmin, d2[k]);
  }

  float inv = 1.0 / (2.0 * uSigma * uSigma);
  float chromatic = smoothstep(0.012, 0.05, C);
  float wsum = 0.0, dL = 0.0;
  vec2 nab = vec2(0.0);
  vec3 role = vec3(0.0);
  for (int k = 0; k < 8; k++) {
    if (k >= uCount) break;
    float w = exp(-(d2[k] - dmin) * inv);
    vec4 p0 = uP0[k];
    vec4 p1 = uP1[k];
    vec2 rot = vec2(p0.x * lab.y - p0.y * lab.z, p0.y * lab.y + p0.x * lab.z) * p0.z;
    vec2 ch = mix(rot, p1.xy * C * p0.z, p0.w);
    vec2 ne = lab.yz + p1.xy * p1.z;
    nab += w * mix(ne, ch, chromatic);
    dL += w * p1.w;
    role += w * uRole[k];
    wsum += w;
  }
  nab /= wsum;
  dL /= wsum;
  role /= wsum;

  if (roleView) return vec3(mix(lab.x, role.x, 0.45), role.yz);
  return vec3(lab.x + dL * uStrength, mix(lab.yz, nab, uStrength));
}

void main() {
  vec3 src = texture(uImage, vUv).rgb;
  vec3 lin = toLinear(src);
  bool original = uView == 1 || (uView == 2 && vUv.x < uSplit);
  if (original) {
    outColor = vec4(src, 1.0);
    return;
  }
  vec3 lab = linearToOklab(lin);
  vec3 outLab = transfer(lab, uView == 3);
  outColor = vec4(toSrgb(toDisplay(outLab)), 1.0);
}`;
