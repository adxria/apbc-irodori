import type { Region } from '../analysis/analyze';
import type { Stack } from '../grade/stack';
import { GRADE, PRESENT, VERTEX } from './shaders';

export type ViewerMode = 'graded' | 'original' | 'split' | 'roles';

export interface Frame {
  stack: Stack;
  regions: Region[];
  roleColors: Record<string, [number, number, number]>;
  mode: ViewerMode;
  split: number;
}

type Uniforms = Record<string, WebGLUniformLocation | null>;

/**
 * Two-pass WebGL 2 viewer: pass one grades the preview image at its own
 * resolution, pass two scales the result (and the original, for comparison)
 * to the canvas with linear filtering.
 */
export class Viewer {
  private gl: WebGL2RenderingContext;
  private grade: WebGLProgram;
  private present: WebGLProgram;
  private gu: Uniforms = {};
  private pu: Uniforms = {};
  private source: WebGLTexture;
  private graded: WebGLTexture;
  private fbo: WebGLFramebuffer;
  private size = { w: 0, h: 0 };

  constructor(private canvas: HTMLCanvasElement) {
    // Keeping the buffer avoids blank frames in WebView2 and WebKit, which
    // can composite an on-demand WebGL canvas before it is drawn.
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error('WebGL 2 is not available on this system.');
    this.gl = gl;
    this.grade = this.link(GRADE);
    this.present = this.link(PRESENT);
    for (const n of ['uSource', 'uRoles', 'uMatch', 'uTone', 'uMixR', 'uMixG', 'uMixB', 'uMatchAlpha', 'uHigh', 'uMid', 'uShadow', 'uBlend', 'uToneAlpha', 'uCount', 'uCenter', 'uRoleColor']) {
      this.gu[n] = gl.getUniformLocation(this.grade, n);
    }
    for (const n of ['uGraded', 'uOriginal', 'uView', 'uSplit']) this.pu[n] = gl.getUniformLocation(this.present, n);
    this.source = this.texture();
    this.graded = this.texture();
    this.fbo = gl.createFramebuffer()!;
    gl.bindVertexArray(gl.createVertexArray());
  }

  private texture(): WebGLTexture {
    const gl = this.gl;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  private link(fragment: string): WebGLProgram {
    const gl = this.gl;
    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'Shader error');
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, compile(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fragment));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'Link error');
    return p;
  }

  setImage(image: TexImageSource & { width: number; height: number }) {
    const gl = this.gl;
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.bindTexture(gl.TEXTURE_2D, this.source);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
    this.size = { w: image.width, h: image.height };
    gl.bindTexture(gl.TEXTURE_2D, this.graded);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, image.width, image.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.graded, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  render(f: Frame) {
    const gl = this.gl;
    if (!this.size.w) return;
    const u = this.gu;
    const { match, tone } = f.stack;

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, this.size.w, this.size.h);
    gl.useProgram(this.grade);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.source);
    gl.uniform1i(u.uSource, 0);
    gl.uniform1i(u.uRoles, f.mode === 'roles' ? 1 : 0);
    gl.uniform1i(u.uMatch, match.enabled ? 1 : 0);
    gl.uniform1i(u.uTone, tone.enabled ? 1 : 0);
    const m = match.mixer;
    gl.uniform4f(u.uMixR, m[0], m[1], m[2], m[3]);
    gl.uniform4f(u.uMixG, m[4], m[5], m[6], m[7]);
    gl.uniform4f(u.uMixB, m[8], m[9], m[10], m[11]);
    gl.uniform1f(u.uMatchAlpha, Math.floor(match.opacity * 2.55 + 0.5));
    gl.uniform3fv(u.uHigh, tone.highlights);
    gl.uniform3fv(u.uMid, tone.midtones);
    gl.uniform3fv(u.uShadow, tone.shadows);
    gl.uniform1f(u.uBlend, tone.blend / 100);
    gl.uniform1f(u.uToneAlpha, Math.floor(tone.opacity * 2.55 + 0.5));
    const regions = f.regions.slice(0, 8);
    const centers = new Float32Array(24);
    const colors = new Float32Array(24);
    regions.forEach((r, i) => {
      centers.set(r.lab, i * 3);
      colors.set(f.roleColors[r.role].map((v) => v / 255), i * 3);
    });
    gl.uniform1i(u.uCount, regions.length);
    gl.uniform3fv(u.uCenter, centers);
    gl.uniform3fv(u.uRoleColor, colors);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(this.present);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.graded);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.source);
    gl.uniform1i(this.pu.uGraded, 0);
    gl.uniform1i(this.pu.uOriginal, 1);
    gl.uniform1i(this.pu.uView, f.mode === 'original' ? 1 : f.mode === 'split' ? 2 : 0);
    gl.uniform1f(this.pu.uSplit, f.split);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  dispose() {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
