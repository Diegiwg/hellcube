import { RGB } from "./color";
import { Camera, Vec3 } from "./math";
import { mat4LookAt, mat4Multiply, mat4Perspective, projectPoint } from "./math";

const MAX_INSTANCES = 26000;
const FLOATS_PER_INSTANCE = 11;
const STRIDE = FLOATS_PER_INSTANCE * 4;

const SCENE_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
layout(location=2) in vec3 iOffset;
layout(location=3) in vec3 iSize;
layout(location=4) in float iYaw;
layout(location=5) in vec3 iColor;
layout(location=6) in float iGlow;
uniform mat4 uViewProj;
out vec3 vNormal;
out vec3 vColor;
out float vGlow;
out vec3 vWorld;
void main() {
  float c = cos(iYaw), s = sin(iYaw);
  vec3 p = aPos * iSize;
  p = vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c) + iOffset;
  vec3 n = aNormal;
  n = vec3(n.x * c + n.z * s, n.y, -n.x * s + n.z * c);
  vNormal = n;
  vColor = iColor;
  vGlow = iGlow;
  vWorld = p;
  gl_Position = uViewProj * vec4(p, 1.0);
}`;

const SCENE_FS = `#version 300 es
precision highp float;
in vec3 vNormal;
in vec3 vColor;
in float vGlow;
in vec3 vWorld;
uniform vec3 uEye;
uniform vec3 uLightDir;
out vec4 outColor;
void main() {
  vec3 n = normalize(vNormal);
  vec3 L = normalize(uLightDir);
  float diff = max(dot(n, L), 0.0);
  float hemi = 0.5 + 0.5 * n.y;
  vec3 light = vec3(0.36, 0.34, 0.43) * (0.62 + 0.28 * hemi) + vec3(1.0, 0.90, 0.78) * diff * 1.02;
  vec3 col = vColor * light;
  // top faces read slightly brighter, undersides darker
  col *= 0.90 + 0.10 * n.y;
  // emissive cubes ignore lighting and push into bloom range
  col = mix(col, vColor * 2.15, clamp(vGlow, 0.0, 1.0));
  // distance haze so the diorama melts into the void
  float d = distance(uEye, vWorld);
  float fog = smoothstep(36.0, 68.0, d);
  col = mix(col, vec3(0.012, 0.007, 0.014), fog * 0.7);
  outColor = vec4(col, 1.0);
}`;

const FS_TRI_VS = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const BRIGHT_FS = `#version 300 es
precision highp float;
uniform sampler2D uScene;
uniform float uThreshold;
in vec2 vUv;
out vec4 o;
void main() {
  vec3 c = texture(uScene, vUv).rgb;
  float l = max(c.r, max(c.g, c.b));
  float k = max(l - uThreshold, 0.0) / max(l, 0.0001);
  o = vec4(c * k, 1.0);
}`;

const BLUR_FS = `#version 300 es
precision highp float;
uniform sampler2D uTex;
uniform vec2 uDir;
in vec2 vUv;
out vec4 o;
void main() {
  vec3 c = texture(uTex, vUv).rgb * 0.227027;
  c += (texture(uTex, vUv + uDir * 1.3846).rgb + texture(uTex, vUv - uDir * 1.3846).rgb) * 0.316216;
  c += (texture(uTex, vUv + uDir * 3.2307).rgb + texture(uTex, vUv - uDir * 3.2307).rgb) * 0.070270;
  o = vec4(c, 1.0);
}`;

const COMPOSITE_FS = `#version 300 es
precision highp float;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform float uTime;
uniform float uFlash;
uniform float uBloomStrength;
uniform float uVignette;
uniform vec3 uFlashColor;
in vec2 vUv;
out vec4 o;
float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}
void main() {
  vec2 uv = vUv;
  vec3 col = texture(uScene, uv).rgb;
  vec3 bloom = texture(uBloom, uv).rgb;
  col += bloom * uBloomStrength;
  // Filmic tonemap (ACES fit) keeps glowing cubes saturated instead of clipping to white.
  vec3 x = col * 1.12;
  col = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);
  // saturation + gentle contrast
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(lum), col, 1.14);
  col = (col - 0.5) * 1.04 + 0.5;
  // vignette
  vec2 q = uv - 0.5;
  float r = length(q * vec2(1.12, 1.0));
  float vig = smoothstep(0.84, 0.30, r);
  col *= mix(1.0 - 0.48 * uVignette, 1.0, vig);
  // edge-weighted screen flash (damage, boss transitions)
  col = mix(col, uFlashColor, clamp(uFlash * (0.22 + 0.58 * smoothstep(0.25, 0.75, r)), 0.0, 0.88));
  // film grain
  float g = (hash(uv * vec2(1920.0, 1080.0) + fract(uTime * 0.37) * 91.7) - 0.5) * 0.03;
  col += g;
  o = vec4(max(col, 0.0), 1.0);
}`;

export interface RendererInfo {
  gpu: string;
  vendor: string;
  version: string;
  instances: number;
  maxInstances: number;
  width: number;
  height: number;
  cssWidth: number;
  cssHeight: number;
  hdr: boolean;
  passes: number;
}

export interface PostOptions {
  time: number;
  flash?: number;
  flashColor?: RGB;
  bloom?: number;
  vignette?: number;
}

interface Target {
  fbo: WebGLFramebuffer;
  tex: WebGLTexture;
  depth: WebGLRenderbuffer | null;
  w: number;
  h: number;
}

export class CubeRenderer {
  readonly canvas: HTMLCanvasElement;
  readonly gl: WebGL2RenderingContext;
  private instData = new Float32Array(MAX_INSTANCES * FLOATS_PER_INSTANCE);
  private instBuf: WebGLBuffer;
  private count = 0;
  private overflow = 0;

  private sceneProg: WebGLProgram;
  private brightProg: WebGLProgram;
  private blurProg: WebGLProgram;
  private compositeProg: WebGLProgram;
  private uScene: Record<string, WebGLUniformLocation | null> = {};
  private uBright: Record<string, WebGLUniformLocation | null> = {};
  private uBlur: Record<string, WebGLUniformLocation | null> = {};
  private uComp: Record<string, WebGLUniformLocation | null> = {};

  private sceneTarget: Target | null = null;
  private bloomA: Target | null = null;
  private bloomB: Target | null = null;

  private vaoScene: WebGLVertexArrayObject;
  private vaoEmpty: WebGLVertexArrayObject;
  private vaoInst: WebGLVertexArrayObject;

  private hdr = false;
  private gpuVendor = "unknown";
  private gpuRenderer = "unknown";
  private glVersion = "";
  private w = 1;
  private h = 1;
  private cssW = 1;
  private cssH = 1;
  private viewProj: Float32Array = new Float32Array(16);
  private lastCam: Camera | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const gl = canvas.getContext("webgl2", {
      antialias: false,
      alpha: false,
      depth: true,
      stencil: false,
      powerPreference: "high-performance",
    });
    if (!gl) throw new Error("WebGL2 is required to run HELLCUBE.");
    this.gl = gl;
    try {
      this.glVersion = String(gl.getParameter(gl.VERSION) ?? "");
      const dbg = gl.getExtension("WEBGL_debug_renderer_info");
      if (dbg) {
        this.gpuVendor = String(gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) ?? "unknown");
        this.gpuRenderer = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) ?? "unknown");
      } else {
        this.gpuRenderer = String(gl.getParameter(gl.RENDERER) ?? "unknown");
      }
    } catch {
      // Renderer info is optional (some browsers hide it).
    }

    this.sceneProg = this.createProgram(SCENE_VS, SCENE_FS, "scene");
    this.brightProg = this.createProgram(FS_TRI_VS, BRIGHT_FS, "bright");
    this.blurProg = this.createProgram(FS_TRI_VS, BLUR_FS, "blur");
    this.compositeProg = this.createProgram(FS_TRI_VS, COMPOSITE_FS, "composite");

    for (const k of ["uViewProj", "uEye", "uLightDir"]) {
      this.uScene[k] = gl.getUniformLocation(this.sceneProg, k);
    }
    this.uBright.uScene = gl.getUniformLocation(this.brightProg, "uScene");
    this.uBright.uThreshold = gl.getUniformLocation(this.brightProg, "uThreshold");
    this.uBlur.uTex = gl.getUniformLocation(this.blurProg, "uTex");
    this.uBlur.uDir = gl.getUniformLocation(this.blurProg, "uDir");
    for (const k of ["uScene", "uBloom", "uTime", "uFlash", "uBloomStrength", "uVignette", "uFlashColor"]) {
      this.uComp[k] = gl.getUniformLocation(this.compositeProg, k);
    }

    // --- Geometry: unit cube with normals (36 non-indexed vertices) ---
    const geo = new Float32Array(36 * 6);
    let go = 0;
    const quad = (a: Vec3, b: Vec3, c: Vec3, d: Vec3, n: Vec3) => {
      for (const v of [a, b, c, a, c, d]) {
        geo.set([v[0], v[1], v[2], n[0], n[1], n[2]], go);
        go += 6;
      }
    };
    quad([-0.5, 0.5, -0.5], [-0.5, 0.5, 0.5], [0.5, 0.5, 0.5], [0.5, 0.5, -0.5], [0, 1, 0]); // top
    quad([-0.5, -0.5, 0.5], [-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, -0.5, 0.5], [0, -1, 0]); // bottom
    quad([0.5, -0.5, 0.5], [0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [0.5, 0.5, 0.5], [1, 0, 0]); // +x
    quad([-0.5, -0.5, -0.5], [-0.5, -0.5, 0.5], [-0.5, 0.5, 0.5], [-0.5, 0.5, -0.5], [-1, 0, 0]); // -x
    quad([-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5], [0, 0, 1]); // +z
    quad([0.5, -0.5, -0.5], [-0.5, -0.5, -0.5], [-0.5, 0.5, -0.5], [0.5, 0.5, -0.5], [0, 0, -1]); // -z

    const vaoScene = gl.createVertexArray();
    if (!vaoScene) throw new Error("Failed to create VAO");
    this.vaoScene = vaoScene;
    gl.bindVertexArray(vaoScene);

    const geoBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, geoBuf);
    gl.bufferData(gl.ARRAY_BUFFER, geo, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);

    const instBuf = gl.createBuffer();
    if (!instBuf) throw new Error("Failed to create instance buffer");
    this.instBuf = instBuf;
    gl.bindBuffer(gl.ARRAY_BUFFER, instBuf);
    gl.bufferData(gl.ARRAY_BUFFER, this.instData.byteLength, gl.DYNAMIC_DRAW);

    // 2: offset (3), 3: size (3), 4: yaw (1), 5: color (3), 6: glow (1)
    const layout: Array<[number, number, number]> = [
      [2, 3, 0],
      [3, 3, 12],
      [4, 1, 24],
      [5, 3, 28],
      [6, 1, 40],
    ];
    for (const [loc, size, off] of layout) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, STRIDE, off);
      gl.vertexAttribDivisor(loc, 1);
    }

    const vaoInst = gl.createVertexArray();
    if (!vaoInst) throw new Error("Failed to create VAO");
    this.vaoInst = vaoInst;
    gl.bindVertexArray(vaoInst);
    // Same buffers, bound again for the instanced pass.
    gl.bindBuffer(gl.ARRAY_BUFFER, geoBuf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    gl.bindBuffer(gl.ARRAY_BUFFER, instBuf);
    for (const [loc, size, off] of layout) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, STRIDE, off);
      gl.vertexAttribDivisor(loc, 1);
    }

    const vaoEmpty = gl.createVertexArray();
    if (!vaoEmpty) throw new Error("Failed to create VAO");
    this.vaoEmpty = vaoEmpty;
    gl.bindVertexArray(null);

    this.hdr = !!gl.getExtension("EXT_color_buffer_float");
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    gl.depthFunc(gl.LEQUAL);
    gl.clearColor(0.012, 0.007, 0.014, 1);
  }

  private compile(type: number, src: string, label: string): WebGLShader {
    const gl = this.gl;
    const sh = gl.createShader(type);
    if (!sh) throw new Error("createShader failed");
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh);
      throw new Error(`Shader compile error (${label}): ${log}`);
    }
    return sh;
  }

  private createProgram(vsSrc: string, fsSrc: string, label: string): WebGLProgram {
    const gl = this.gl;
    const vs = this.compile(gl.VERTEX_SHADER, vsSrc, label + ".vs");
    const fs = this.compile(gl.FRAGMENT_SHADER, fsSrc, label + ".fs");
    const prog = gl.createProgram();
    if (!prog) throw new Error("createProgram failed");
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error(`Program link error (${label}): ${gl.getProgramInfoLog(prog)}`);
    }
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return prog;
  }

  private makeTarget(w: number, h: number, withDepth: boolean, floatTarget = false): Target {
    const gl = this.gl;
    const tex = gl.createTexture();
    const fbo = gl.createFramebuffer();
    if (!tex || !fbo) throw new Error("Failed to allocate render target");
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (floatTarget && this.hdr) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    } else {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    let depth: WebGLRenderbuffer | null = null;
    if (withDepth) {
      depth = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    }
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (status !== gl.FRAMEBUFFER_COMPLETE) throw new Error("Framebuffer incomplete: 0x" + status.toString(16));
    return { fbo, tex, depth, w, h };
  }

  private destroyTarget(t: Target | null): void {
    if (!t) return;
    const gl = this.gl;
    gl.deleteFramebuffer(t.fbo);
    gl.deleteTexture(t.tex);
    if (t.depth) gl.deleteRenderbuffer(t.depth);
  }

  resize(cssW: number, cssH: number, dpr = 1): void {
    const gl = this.gl;
    this.cssW = Math.max(1, cssW);
    this.cssH = Math.max(1, cssH);
    const ratio = Math.min(dpr, 2);
    const w = Math.max(1, Math.round(this.cssW * ratio));
    const h = Math.max(1, Math.round(this.cssH * ratio));
    if (w === this.w && h === this.h && this.sceneTarget) return;
    this.w = w;
    this.h = h;
    this.canvas.width = w;
    this.canvas.height = h;

    this.destroyTarget(this.sceneTarget);
    this.destroyTarget(this.bloomA);
    this.destroyTarget(this.bloomB);
    this.sceneTarget = this.makeTarget(w, h, true, true);
    const bw = Math.max(1, w >> 1);
    const bh = Math.max(1, h >> 1);
    this.bloomA = this.makeTarget(bw, bh, false);
    this.bloomB = this.makeTarget(bw, bh, false);
    void gl;
  }

  begin(): void {
    this.count = 0;
    this.overflow = 0;
  }

  get instanceCount(): number {
    return this.count;
  }

  info(): RendererInfo {
    return {
      gpu: this.gpuRenderer,
      vendor: this.gpuVendor,
      version: this.glVersion,
      instances: this.count,
      maxInstances: MAX_INSTANCES,
      width: this.w,
      height: this.h,
      cssWidth: this.cssW,
      cssHeight: this.cssH,
      hdr: this.hdr,
      passes: 5,
    };
  }

  /**
   * Runs fn against this renderer and returns a copy of the instances it produced.
   * Used to cache static geometry (floor, walls, obstacles) once per room.
   * Must be called while the current frame buffer is empty (right after begin()).
   */
  capture(fn: (r: CubeRenderer) => void): Float32Array {
    const savedCount = this.count;
    const savedOverflow = this.overflow;
    this.count = 0;
    this.overflow = 0;
    fn(this);
    const out = this.instData.slice(0, this.count * FLOATS_PER_INSTANCE);
    this.count = savedCount;
    this.overflow = savedOverflow;
    return out;
  }

  /** Appends previously captured instance data (see capture()). */
  appendRaw(data: Float32Array): void {
    const n = Math.floor(data.length / FLOATS_PER_INSTANCE);
    if (n <= 0) return;
    if (this.count + n > MAX_INSTANCES) {
      this.overflow += n;
      return;
    }
    this.instData.set(data, this.count * FLOATS_PER_INSTANCE);
    this.count += n;
  }

  /** Adds one cuboid centered at (x, y, z). Color is a 0..1 RGB tuple. */
  cube(x: number, y: number, z: number, sx: number, sy: number, sz: number, c: RGB, yaw = 0, glow = 0): void {
    if (this.count >= MAX_INSTANCES) {
      this.overflow++;
      return;
    }
    const o = this.count * FLOATS_PER_INSTANCE;
    const d = this.instData;
    d[o] = x;
    d[o + 1] = y;
    d[o + 2] = z;
    d[o + 3] = sx;
    d[o + 4] = sy;
    d[o + 5] = sz;
    d[o + 6] = yaw;
    d[o + 7] = c[0];
    d[o + 8] = c[1];
    d[o + 9] = c[2];
    d[o + 10] = glow;
    this.count++;
  }

  end(cam: Camera, post: PostOptions): void {
    const gl = this.gl;
    if (!this.sceneTarget || !this.bloomA || !this.bloomB) this.resize(this.cssW, this.cssH, 1);
    const sceneT = this.sceneTarget!;
    const a = this.bloomA!;
    const b = this.bloomB!;

    const aspect = this.w / this.h;
    const view = mat4LookAt(cam.eye, cam.target, [0, 1, 0]);
    const proj = mat4Perspective(cam.fov, aspect, 0.1, 160);
    this.viewProj = mat4Multiply(proj, view);
    this.lastCam = cam;

    if (this.count > 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.instBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.instData, 0, this.count * FLOATS_PER_INSTANCE);
    }

    // 1) Scene pass
    gl.bindFramebuffer(gl.FRAMEBUFFER, sceneT.fbo);
    gl.viewport(0, 0, this.w, this.h);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.clearColor(0.012, 0.007, 0.014, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.sceneProg);
    gl.uniformMatrix4fv(this.uScene.uViewProj, false, this.viewProj);
    gl.uniform3f(this.uScene.uEye, cam.eye[0], cam.eye[1], cam.eye[2]);
    gl.uniform3f(this.uScene.uLightDir, -0.42, 0.86, 0.38);
    gl.bindVertexArray(this.vaoInst);
    if (this.count > 0) gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, this.count);

    // 2) Bright pass -> bloomA
    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(this.vaoEmpty);
    gl.bindFramebuffer(gl.FRAMEBUFFER, a.fbo);
    gl.viewport(0, 0, a.w, a.h);
    gl.useProgram(this.brightProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sceneT.tex);
    gl.uniform1i(this.uBright.uScene, 0);
    gl.uniform1f(this.uBright.uThreshold, 0.52);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // 3) Blur ping-pong
    gl.useProgram(this.blurProg);
    gl.uniform1i(this.uBlur.uTex, 0);
    for (let i = 0; i < 2; i++) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, b.fbo);
      gl.viewport(0, 0, b.w, b.h);
      gl.bindTexture(gl.TEXTURE_2D, a.tex);
      gl.uniform2f(this.uBlur.uDir, 1 / a.w, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.bindFramebuffer(gl.FRAMEBUFFER, a.fbo);
      gl.viewport(0, 0, a.w, a.h);
      gl.bindTexture(gl.TEXTURE_2D, b.tex);
      gl.uniform2f(this.uBlur.uDir, 0, 1 / a.h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // 4) Composite to screen
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.w, this.h);
    gl.useProgram(this.compositeProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sceneT.tex);
    gl.uniform1i(this.uComp.uScene, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, a.tex);
    gl.uniform1i(this.uComp.uBloom, 1);
    gl.uniform1f(this.uComp.uTime, post.time);
    gl.uniform1f(this.uComp.uFlash, post.flash ?? 0);
    const fc = post.flashColor ?? [0.8, 0.05, 0.05];
    gl.uniform3f(this.uComp.uFlashColor, fc[0], fc[1], fc[2]);
    gl.uniform1f(this.uComp.uBloomStrength, post.bloom ?? 1.05);
    gl.uniform1f(this.uComp.uVignette, post.vignette ?? 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindVertexArray(null);
  }

  /** Projects a world point into CSS pixels relative to the canvas. */
  project(x: number, y: number, z: number): { x: number; y: number; visible: boolean } {
    const [nx, ny, nz] = projectPoint(this.viewProj, x, y, z);
    return {
      x: (nx * 0.5 + 0.5) * this.cssW,
      y: (1 - (ny * 0.5 + 0.5)) * this.cssH,
      visible: nz > -1 && nz < 1,
    };
  }

  /** Casts a ray from a CSS-pixel screen position onto the horizontal plane y = planeY. */
  screenToGround(px: number, py: number, planeY = 0.5): { x: number; z: number } | null {
    const cam = this.lastCam;
    if (!cam) return null;
    const nx = (px / this.cssW) * 2 - 1;
    const ny = 1 - (py / this.cssH) * 2;
    const fx = cam.target[0] - cam.eye[0];
    const fy = cam.target[1] - cam.eye[1];
    const fz = cam.target[2] - cam.eye[2];
    const fl = Math.hypot(fx, fy, fz) || 1;
    const f: Vec3 = [fx / fl, fy / fl, fz / fl];
    // right = normalize(cross(forward, up))
    let rx = -f[2];
    let rz = f[0];
    const rl = Math.hypot(rx, rz) || 1;
    rx /= rl;
    rz /= rl;
    // up' = cross(right, forward)
    const ux = -rz * f[1];
    const uy = rz * f[0] - rx * f[2];
    const uz = rx * f[1];
    const tan = Math.tan(cam.fov / 2);
    const aspect = this.cssW / this.cssH;
    const dx = f[0] + rx * nx * aspect * tan + ux * ny * tan;
    const dy = f[1] + 0 * ny * tan + uy * ny * tan;
    const dz = f[2] + rz * nx * aspect * tan + uz * ny * tan;
    if (Math.abs(dy) < 1e-6) return null;
    const t = (planeY - cam.eye[1]) / dy;
    if (t <= 0) return null;
    return { x: cam.eye[0] + dx * t, z: cam.eye[2] + dz * t };
  }
}
