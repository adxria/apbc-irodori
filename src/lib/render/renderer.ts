import { FRAGMENT, VERTEX } from './shaders';
import type { TransferUniforms } from './transfer';

export type ViewMode = 'recolored' | 'original' | 'split' | 'roles';
const VIEW_INDEX: Record<ViewMode, number> = { recolored: 0, original: 1, split: 2, roles: 3 };

type Source = TexImageSource;

/** WebGL2 renderer that applies the color transfer on the GPU. */
export class Renderer {
  readonly gl: WebGL2RenderingContext;
  private program: WebGLProgram;
  private texture: WebGLTexture;
  private loc: Record<string, WebGLUniformLocation | null> = {};
  private hasImage = false;

  constructor(readonly canvas: HTMLCanvasElement | OffscreenCanvas, preserve = false) {
    const gl = canvas.getContext('webgl2', {
      antialias: false,
      alpha: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: preserve,
    }) as WebGL2RenderingContext | null;
    if (!gl) throw new Error('WebGL 2 is not available on this system.');
    this.gl = gl;
    this.program = this.link();
    this.texture = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    for (const name of [
      'uImage', 'uCount', 'uMode', 'uView', 'uSplit', 'uSigma', 'uStrength',
      'uCenter', 'uP0', 'uP1', 'uRole', 'uStops',
    ]) {
      this.loc[name] = gl.getUniformLocation(this.program, name);
    }
  }

  get maxTextureSize(): number {
    return this.gl.getParameter(this.gl.MAX_TEXTURE_SIZE) as number;
  }

  private compile(type: number, source: string): WebGLShader {
    const gl = this.gl;
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(shader) ?? 'Shader compilation failed.');
    }
    return shader;
  }

  private link(): WebGLProgram {
    const gl = this.gl;
    const program = gl.createProgram()!;
    gl.attachShader(program, this.compile(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, this.compile(gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) ?? 'Shader linking failed.');
    }
    gl.bindVertexArray(gl.createVertexArray());
    return program;
  }

  setImage(source: Source): void {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source);
    this.hasImage = true;
  }

  render(u: TransferUniforms, view: ViewMode, split = 0.5): void {
    const gl = this.gl;
    const { width, height } = this.canvas;
    gl.viewport(0, 0, width, height);
    if (!this.hasImage) {
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      return;
    }
    gl.useProgram(this.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    const l = this.loc;
    gl.uniform1i(l.uImage, 0);
    gl.uniform1i(l.uCount, u.count);
    gl.uniform1i(l.uMode, u.mode);
    gl.uniform1i(l.uView, VIEW_INDEX[view]);
    gl.uniform1f(l.uSplit, split);
    gl.uniform1f(l.uSigma, u.sigma);
    gl.uniform1f(l.uStrength, u.strength);
    gl.uniform3fv(l.uCenter, u.center);
    gl.uniform4fv(l.uP0, u.p0);
    gl.uniform4fv(l.uP1, u.p1);
    gl.uniform3fv(l.uRole, u.role);
    gl.uniform3fv(l.uStops, u.stops);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  dispose(): void {
    const gl = this.gl;
    gl.deleteTexture(this.texture);
    gl.deleteProgram(this.program);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
