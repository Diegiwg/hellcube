// HELLCUBE visual voxel modeler: orbit viewport, part editor, animation keyframe editor and
// palette preview. Reads/saves src/gamedata/models3d.json through scripts/modeler.ts.
import {
  compileModel,
  drawModelDef,
  makeRoles,
  partWorldPosition,
  type AnimDef,
  type CompiledModel,
  type Keyframe,
  type ModelDef,
  type ModelsFile,
  type PartDef,
} from "../src/game/voxel";
import { CHARACTERS } from "../src/game/data/characters";
import { ACTS } from "../src/game/data/acts";

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>("gl");
const gl = canvas.getContext("webgl2", { antialias: true, alpha: false })!;

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
let data: ModelsFile = { version: 1, models: [] };
let model: ModelDef | null = null;
let compiled: CompiledModel | null = null;
let partIndex = -1;
let animName = "";
let trackGroup = "";
let time = 0;
let playing = true;
let speed = 1;
let paletteChoice = "";
let showGrid = true;
let showBounds = true;
let refOverlayOn = false;
let refOpacity = 0.55;
let categoryFilter = "all";
let modelSearch = "";
let turntable = false;
let lastSaved = "";
let dirty = false;
let editBefore: string | null = null;
const undoStack: string[] = [];
const redoStack: string[] = [];

const cam = { yaw: 0.6, pitch: 0.32, dist: 6, tx: 0, ty: 1, tz: 0 };

function rolesFor(m: ModelDef): Uint32Array {
  if (m.palette === "heel") {
    const ch = CHARACTERS.find((c) => c.id === paletteChoice) ?? CHARACTERS[0];
    return makeRoles({ body: ch.palette.body, armor: ch.palette.armor, accent: ch.palette.accent, glow: ch.palette.glow, skin: ch.palette.skin });
  }
  if (m.palette === "enemy") {
    const act = ACTS.find((a) => String(a.id) === paletteChoice) ?? ACTS[0];
    const kind = (["grunt", "spitter", "brute", "wisp"].includes(m.id) ? m.id : "grunt") as "grunt" | "spitter" | "brute" | "wisp";
    const tint = act.tints[kind];
    const sh = (hex: number, f: number): number => {
      const r = Math.min(255, Math.round(((hex >> 16) & 255) * f));
      const g = Math.min(255, Math.round(((hex >> 8) & 255) * f));
      const b = Math.min(255, Math.round((hex & 255) * f));
      return (r << 16) | (g << 8) | b;
    };
    const accent = (Math.round(act.accent[0] * 255) << 16) | (Math.round(act.accent[1] * 255) << 8) | Math.round(act.accent[2] * 255);
    return makeRoles({ body: tint, armor: sh(tint, 0.62), accent, glow: act.palette.torch, skin: 0xe8dfc8, bone: 0xd9cdb4, tint, core: act.palette.torch });
  }
  if (m.palette === "boss") {
    const act = ACTS.find((a) => String(a.id) === paletteChoice) ?? ACTS[0];
    const p = act.boss.palette;
    return makeRoles({ body: p.body, armor: p.armor, accent: p.accent, glow: p.glow, skin: p.bone, bone: p.bone, tint: p.body, core: p.glow });
  }
  if (m.palette === "arena") {
    const p = (ACTS.find((a) => String(a.id) === paletteChoice) ?? ACTS[0]).palette;
    const glowHex = (Math.round(p.glow[0] * 255) << 16) | (Math.round(p.glow[1] * 255) << 8) | Math.round(p.glow[2] * 255);
    return makeRoles({ body: p.wallA, armor: p.wallB, accent: p.trim, glow: p.torch, skin: p.wallTop, bone: 0xd9cdb4, tint: p.abyss, core: glowHex });
  }
  return makeRoles({ body: 0x8a8a8a, armor: 0x555555, accent: 0xd9a441, glow: 0xffd24a, skin: 0xd9c8b0, bone: 0xd9cdb4, tint: 0x8a8a8a, core: 0xffd24a });
}

function recompile(): void {
  if (!model) return;
  compiled = compileModel(model);
  if (!model.anims.some((a) => a.name === animName)) animName = model.anims[0]?.name ?? "";
  const active = model.anims.find((a) => a.name === animName) ?? model.anims[0];
  if (!compiled.groups.includes(trackGroup) || !(active && active.tracks[trackGroup])) {
    const withKeys = active ? Object.keys(active.tracks).find((g) => compiled!.groups.includes(g)) : undefined;
    trackGroup = withKeys ?? compiled.groups[0] ?? "";
  }
}

function currentAnim(): AnimDef | null {
  if (!model) return null;
  return model.anims.find((a) => a.name === animName) ?? model.anims[0] ?? null;
}

function commitEdit(): void {
  if (editBefore !== null && editBefore !== JSON.stringify(data)) {
    undoStack.push(editBefore);
    if (undoStack.length > 50) undoStack.shift();
    redoStack.length = 0;
    dirty = JSON.stringify(data) !== lastSaved;
    updateStatus();
  }
  editBefore = null;
}

function beginEdit(): void {
  if (editBefore === null) editBefore = JSON.stringify(data);
}

function pushUndo(before: string): void {
  undoStack.push(before);
  if (undoStack.length > 50) undoStack.shift();
  redoStack.length = 0;
  dirty = JSON.stringify(data) !== lastSaved;
  updateStatus();
}

function updateStatus(text?: string): void {
  const el = $("fileStatus");
  el.textContent = text ?? `${data.models.length} models · ${model ? model.id : "—"}${dirty ? " · unsaved" : ""}`;
}

function paletteOptions(m: ModelDef): { value: string; label: string }[] {
  if (m.palette === "heel") return CHARACTERS.map((c) => ({ value: c.id, label: `Heel: ${c.name}` }));
  if (m.palette === "enemy" || m.palette === "boss" || m.palette === "arena") return ACTS.map((a) => ({ value: String(a.id), label: `Act ${a.id}: ${a.name}` }));
  return [{ value: "none", label: "Default" }];
}

function defaultPalette(m: ModelDef): string {
  if (m.palette === "heel") {
    const suffix = m.id.replace(/^heel_/, "");
    return CHARACTERS.some((c) => c.id === suffix) ? suffix : CHARACTERS[0].id;
  }
  if (m.palette === "boss") {
    const map: Record<string, string> = { boss_butcher: "1", boss_glutton: "2", boss_crowned: "3" };
    return map[m.id] ?? "1";
  }
  if (m.palette === "none") return "none";
  return "1";
}

function selectModel(id: string): void {
  model = data.models.find((m) => m.id === id) ?? null;
  partIndex = -1;
  if (!model) {
    compiled = null;
    renderAll();
    return;
  }
  paletteChoice = defaultPalette(model);
  animName = model.anims.find((a) => a.name === "idle")?.name ?? model.anims[0]?.name ?? "";
  time = 0;
  trackGroup = "";
  recompile();
  cam.dist = model.category === "icon" ? 5.2 : Math.max(3.5, (compiled?.top ?? 1.8) * 2.3 + 1.2);
  cam.ty = Math.max(0.7, (compiled?.top ?? 1.8) * 0.48);
  cam.tx = 0;
  cam.tz = 0;
  if (model.category === "icon") {
    cam.yaw = Math.PI / 4;
    cam.pitch = 0.615;
  } else {
    cam.yaw = 0.6;
    cam.pitch = 0.32;
  }
  renderAll();
}

// ---------------------------------------------------------------------------
// WebGL cube renderer
// ---------------------------------------------------------------------------
const VS = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 iOffset;
layout(location=2) in vec3 iSize;
layout(location=3) in float iYaw;
layout(location=4) in vec3 iColor;
layout(location=5) in float iGlow;
uniform mat4 uVP;
out vec3 vNormal;
out vec3 vColor;
out float vGlow;
out vec3 vWorld;
void main() {
  float c = cos(iYaw), s = sin(iYaw);
  vec3 lp = aPos * iSize;
  vec3 wp = vec3(lp.x * c + lp.z * s, lp.y, -lp.x * s + lp.z * c) + iOffset;
  vec3 ln = normalize(aPos);
  vNormal = vec3(ln.x * c + ln.z * s, ln.y, -ln.x * s + ln.z * c);
  vColor = iColor;
  vGlow = iGlow;
  vWorld = wp;
  gl_Position = uVP * vec4(wp, 1.0);
}`;
const FS = `#version 300 es
precision highp float;
in vec3 vNormal;
in vec3 vColor;
in float vGlow;
in vec3 vWorld;
out vec4 outColor;
void main() {
  vec3 n = normalize(vNormal);
  vec3 L = normalize(vec3(0.45, 0.85, 0.35));
  float diff = max(dot(n, L), 0.0);
  float up = 0.5 + 0.5 * n.y;
  float light = 0.42 + diff * 0.55 + up * 0.18;
  vec3 col = vColor * light + vColor * vGlow * 0.85 + vec3(1.0, 0.95, 0.85) * vGlow * 0.08;
  float fade = smoothstep(18.0, 6.0, length(vWorld.xz - vec2(0.0)));
  outColor = vec4(col * mix(0.55, 1.0, fade), 1.0);
}`;

function compileShader(type: number, src: string): WebGLShader {
  const sh = gl.createShader(type)!;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? "shader error");
  return sh;
}
const prog = gl.createProgram()!;
gl.attachShader(prog, compileShader(gl.VERTEX_SHADER, VS));
gl.attachShader(prog, compileShader(gl.FRAGMENT_SHADER, FS));
gl.linkProgram(prog);
gl.useProgram(prog);
const uVP = gl.getUniformLocation(prog, "uVP");

// Unit cube (36 vertices, CCW)
const CUBE: number[] = [];
{
  const faces: [number[], number[]][] = [
    [[1, 0, 0], [0.5, -0.5, -0.5, 0.5, -0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, -0.5]],
    [[-1, 0, 0], [-0.5, -0.5, 0.5, -0.5, -0.5, -0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5]],
    [[0, 1, 0], [-0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, -0.5, -0.5, 0.5, -0.5]],
    [[0, -1, 0], [-0.5, -0.5, -0.5, 0.5, -0.5, -0.5, 0.5, -0.5, 0.5, -0.5, -0.5, 0.5]],
    [[0, 0, 1], [-0.5, -0.5, 0.5, 0.5, -0.5, 0.5, 0.5, 0.5, 0.5, -0.5, 0.5, 0.5]],
    [[0, 0, -1], [0.5, -0.5, -0.5, -0.5, -0.5, -0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5]],
  ];
  for (const [, q] of faces) {
    const idx = [0, 1, 2, 0, 2, 3];
    for (const i of idx) CUBE.push(q[i * 3], q[i * 3 + 1], q[i * 3 + 2]);
  }
}
const vao = gl.createVertexArray()!;
gl.bindVertexArray(vao);
const vbo = gl.createBuffer()!;
gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(CUBE), gl.STATIC_DRAW);
gl.enableVertexAttribArray(0);
gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

const FLOATS = 11;
const MAX_INST = 12000;
const instData = new Float32Array(MAX_INST * FLOATS);
const instBuf = gl.createBuffer()!;
gl.bindBuffer(gl.ARRAY_BUFFER, instBuf);
gl.bufferData(gl.ARRAY_BUFFER, instData.byteLength, gl.DYNAMIC_DRAW);
for (let i = 0; i < 5; i++) gl.enableVertexAttribArray(1 + i);
gl.vertexAttribPointer(1, 3, gl.FLOAT, false, FLOATS * 4, 0);
gl.vertexAttribPointer(2, 3, gl.FLOAT, false, FLOATS * 4, 3 * 4);
gl.vertexAttribPointer(3, 1, gl.FLOAT, false, FLOATS * 4, 6 * 4);
gl.vertexAttribPointer(4, 3, gl.FLOAT, false, FLOATS * 4, 7 * 4);
gl.vertexAttribPointer(5, 1, gl.FLOAT, false, FLOATS * 4, 10 * 4);
for (let i = 1; i <= 5; i++) gl.vertexAttribDivisor(i, 1);

let instCount = 0;
function addCube(x: number, y: number, z: number, sx: number, sy: number, sz: number, r: number, g: number, b: number, yaw = 0, glow = 0): void {
  if (instCount >= MAX_INST) return;
  const o = instCount * FLOATS;
  instData[o] = x;
  instData[o + 1] = y;
  instData[o + 2] = z;
  instData[o + 3] = sx;
  instData[o + 4] = sy;
  instData[o + 5] = sz;
  instData[o + 6] = yaw;
  instData[o + 7] = r;
  instData[o + 8] = g;
  instData[o + 9] = b;
  instData[o + 10] = glow;
  instCount++;
}

const sink = {
  cube(x: number, y: number, z: number, sx: number, sy: number, sz: number, c: [number, number, number], yaw = 0, glow = 0): void {
    addCube(x, y, z, sx, sy, sz, c[0], c[1], c[2], yaw, glow);
  },
};

function mat4Mul(a: Float32Array, b: Float32Array): Float32Array {
  // Column-major multiplication: result = a * b.
  const o = new Float32Array(16);
  for (let col = 0; col < 4; col++)
    for (let row = 0; row < 4; row++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + row] * b[col * 4 + k];
      o[col * 4 + row] = s;
    }
  return o;
}
function perspective(fov: number, aspect: number, near: number, far: number) {
  const f = 1 / Math.tan(fov / 2);
  const o = new Float32Array(16);
  o[0] = f / aspect;
  o[5] = f;
  o[10] = (far + near) / (near - far);
  o[11] = -1;
  o[14] = (2 * far * near) / (near - far);
  return o;
}
function lookAt(eye: number[], target: number[]) {
  const zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
  let zl = Math.hypot(zx, zy, zz) || 1;
  const z = [zx / zl, zy / zl, zz / zl];
  const xr = [z[1] * 0 - z[2] * 1, z[2] * 0 - z[0] * 0, z[0] * 1 - z[1] * 0];
  // up = (0,1,0): x = up × z
  const x = [z[2], 0, -z[0]];
  let xl = Math.hypot(x[0], x[1], x[2]) || 1;
  x[0] /= xl; x[1] /= xl; x[2] /= xl;
  const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  const o = new Float32Array(16);
  o[0] = x[0]; o[4] = x[1]; o[8] = x[2]; o[12] = -(x[0] * eye[0] + x[1] * eye[1] + x[2] * eye[2]);
  o[1] = y[0]; o[5] = y[1]; o[9] = y[2]; o[13] = -(y[0] * eye[0] + y[1] * eye[1] + y[2] * eye[2]);
  o[2] = z[0]; o[6] = z[1]; o[10] = z[2]; o[14] = -(z[0] * eye[0] + z[1] * eye[1] + z[2] * eye[2]);
  o[3] = 0; o[7] = 0; o[11] = 0; o[15] = 1;
  void xr; void zl;
  return o;
}
function camEye(): number[] {
  const cp = Math.cos(cam.pitch);
  return [cam.tx + Math.sin(cam.yaw) * cp * cam.dist, cam.ty + Math.sin(cam.pitch) * cam.dist, cam.tz + Math.cos(cam.yaw) * cp * cam.dist];
}
let lastView = new Float32Array(16);
let lastProj = new Float32Array(16);

function projectPoint(p: [number, number, number]): [number, number, number] {
  const x = p[0], y = p[1], z = p[2];
  const v = [lastView[0] * x + lastView[4] * y + lastView[8] * z + lastView[12], lastView[1] * x + lastView[5] * y + lastView[9] * z + lastView[13], lastView[2] * x + lastView[6] * y + lastView[10] * z + lastView[14], lastView[3] * x + lastView[7] * y + lastView[11] * z + lastView[15]];
  const c = [lastProj[0] * v[0] + lastProj[4] * v[1] + lastProj[8] * v[2] + lastProj[12] * v[3], lastProj[1] * v[0] + lastProj[5] * v[1] + lastProj[9] * v[2] + lastProj[13] * v[3], lastProj[2] * v[0] + lastProj[6] * v[1] + lastProj[10] * v[2] + lastProj[14] * v[3], lastProj[3] * v[0] + lastProj[7] * v[1] + lastProj[11] * v[2] + lastProj[15] * v[3]];
  if (Math.abs(c[3]) < 1e-6) return [-999, -999, 1];
  const nx = c[0] / c[3], ny = c[1] / c[3], nz = c[2] / c[3];
  return [((nx + 1) * 0.5) * canvas.clientWidth, ((1 - ny) * 0.5) * canvas.clientHeight, nz];
}

function drawScene(): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.floor(canvas.clientWidth * dpr));
  const h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  gl.viewport(0, 0, w, h);
  gl.clearColor(0.027, 0.016, 0.027, 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST);
  gl.disable(gl.CULL_FACE);

  instCount = 0;
  // Floor grid + axes
  if (showGrid) {
    const g = 0.16, gb = 0.13, gd = 0.17;
    for (let i = -6; i <= 6; i++) {
      addCube(i, -0.02, 0, 0.03, 0.02, 12, g, gb, gd);
      addCube(0, -0.02, i, 12, 0.02, 0.03, g, gb, gd);
    }
    addCube(0, -0.015, 3, 0.05, 0.03, 6, 0.55, 0.18, 0.16);
    addCube(0, -0.015, -3, 0.05, 0.03, 6, 0.2, 0.22, 0.4);
  }
  if (model && compiled) {
    const roles = rolesFor(model);
    // Shadow blob
    addCube(0, 0.012, 0, 1.5, 0.02, 1.3, 0.02, 0.01, 0.02);
    drawModelDef(sink, compiled, { x: 0, z: 0, yaw: 0, roles, anim: animName, time, flash: 0 });
    if (showBounds) {
      let x0 = 99, x1 = -99, y0 = 99, y1 = -99, z0 = 99, z1 = -99;
      for (const p of compiled.parts) {
        x0 = Math.min(x0, p.px - p.sx / 2); x1 = Math.max(x1, p.px + p.sx / 2);
        y0 = Math.min(y0, p.py - p.sy / 2); y1 = Math.max(y1, p.py + p.sy / 2);
        z0 = Math.min(z0, p.pz - p.sz / 2); z1 = Math.max(z1, p.pz + p.sz / 2);
      }
      const t = 0.025;
      const bc = [0.9, 0.75, 0.35];
      for (const y of [y0, y1]) {
        for (const z of [z0, z1]) addCube((x0 + x1) / 2, y, z, x1 - x0, t, t, bc[0], bc[1], bc[2], 0, 0.4);
        for (const x of [x0, x1]) addCube(x, y, (z0 + z1) / 2, t, t, z1 - z0, bc[0], bc[1], bc[2], 0, 0.4);
      }
      for (const x of [x0, x1]) for (const z of [z0, z1]) addCube(x, (y0 + y1) / 2, z, t, y1 - y0, t, bc[0], bc[1], bc[2], 0, 0.4);
    }
    if (partIndex >= 0 && partIndex < compiled.parts.length) {
      const p = compiled.parts[partIndex];
      addCube(p.px, p.py, p.pz, p.sx + 0.06, p.sy + 0.06, p.sz + 0.06, 0.2, 1.0, 0.8, 0, 0.15);
    }
  }

  const aspect = w / h;
  const proj = perspective((45 * Math.PI) / 180, aspect, 0.05, 120);
  const view = lookAt(camEye(), [cam.tx, cam.ty, cam.tz]);
  const vp = mat4Mul(proj, view);
  lastProj = proj;
  lastView = view;
  gl.uniformMatrix4fv(uVP, false, vp);
  gl.bindBuffer(gl.ARRAY_BUFFER, instBuf);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, instData.subarray(0, instCount * FLOATS));
  gl.bindVertexArray(vao);
  gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, instCount);
}

// ---------------------------------------------------------------------------
// UI rendering
// ---------------------------------------------------------------------------
const CATS = ["all", "heel", "enemy", "boss", "weapon", "icon", "prop", "vfx"];
function renderCategoryFilter(): void {
  $("catFilter").innerHTML = CATS.map(
    (c) => `<button data-cat="${c}" class="${categoryFilter === c ? "active" : ""}">${c === "all" ? "all" : c}</button>`,
  ).join("");
}
function renderModelList(): void {
  const el = $("modelList");
  const q = modelSearch.trim().toLowerCase();
  const list = data.models.filter(
    (m) => (categoryFilter === "all" || m.category === categoryFilter) && (!q || m.id.toLowerCase().includes(q) || m.name.toLowerCase().includes(q)),
  );
  el.innerHTML = list
    .map(
      (m) => `<div class="model-item ${model && m.id === model.id ? "selected" : ""}" data-model="${esc(m.id)}"><span>${esc(m.name)}</span><span class="cat">${m.category}</span></div>`,
    )
    .join("") || `<div class="hint">No matching models.</div>`;
  renderCategoryFilter();
}

function renderRef(): void {
  const box = $("refBox");
  const ov = $<HTMLImageElement>("refOverlay");
  const ref = model?.ref ?? "";
  if (ref) {
    box.innerHTML = `<img src="/ref/${encodeURIComponent(ref)}" alt="" />`;
    ov.src = `/ref/${encodeURIComponent(ref)}`;
  } else {
    box.innerHTML = `<div class="hint">No reference image set on this model.</div>`;
    ov.removeAttribute("src");
  }
  ov.style.display = ref && refOverlayOn ? "block" : "none";
  ov.style.opacity = String(refOpacity);
}

function esc(s: string): string {
  return String(s).replace(/[&<>"']/g, (c) => (c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : c === '"' ? "&quot;" : "&#39;"));
}

function num(v: number): string {
  return String(Math.round(v * 1000) / 1000);
}

function renderPartsPanel(): void {
  const el = $("panelParts");
  if (!model) {
    el.innerHTML = `<div class="hint">No model selected.</div>`;
    return;
  }
  const parts = model.parts;
  let html = `<div class="section"><h3>Parts (${parts.length}) <span class="sp"></span>
    <button data-act="add-part" title="Add cube part">+ Add</button>
    <button data-act="dup-part" title="Duplicate selected part">Dup</button>
    <button data-act="del-part" class="danger" title="Delete selected part">Del</button></h3>
    <div id="partList">${parts
      .map((p, i) => `<div class="part-item ${i === partIndex ? "selected" : ""}" data-part="${i}"><span>${esc(p.id)}</span><span class="g">${esc(p.group ?? p.id)}</span></div>`)
      .join("")}</div></div>`;
  if (partIndex >= 0 && parts[partIndex]) {
    const p = parts[partIndex];
    const pivot = p.pivot ?? [0, 0, 0];
    const isHex = p.color.startsWith("#");
    const hex6 = isHex && p.color.length === 7 ? p.color : "#ffd76a";
    html += `<div class="section"><h3>Part: ${esc(p.id)}</h3>
      <div class="row"><label>id</label><div class="fields"><input type="text" data-field="id" value="${esc(p.id)}" /></div></div>
      <div class="row"><label>group</label><div class="fields"><input type="text" data-field="group" value="${esc(p.group ?? p.id)}" /></div></div>
      ${axisRow("pos", "pos", p.pos)}
      ${axisRow("size", "size", p.size)}
      <div class="row"><label>color</label><div class="fields color-cell"><input type="text" data-field="color" value="${esc(p.color)}" list="roleList" /><input type="color" data-field="colorHex" value="${hex6}" /></div></div>
      <div class="row"><label>shade</label><div class="fields"><input type="number" step="0.05" data-field="shade" value="${num(p.shade ?? 1)}" /><label style="width:auto">glow</label><input type="number" step="0.05" min="0" max="1" data-field="glow" value="${num(p.glow ?? 0)}" /></div></div>
      <div class="row"><label>yaw°</label><div class="fields"><input type="number" step="5" data-field="yaw" value="${num(p.yaw ?? 0)}" /></div></div>
      ${axisRow("pivot", "pivot", pivot as [number, number, number])}
      <datalist id="roleList"><option value="@body"></option><option value="@armor"></option><option value="@accent"></option><option value="@glow"></option><option value="@skin"></option><option value="@bone"></option><option value="@tint"></option><option value="@core"></option></datalist>
    </div>`;
  } else {
    html += `<div class="hint">Click a part in the list or in the viewport to edit it.</div>`;
  }
  el.innerHTML = html;
}

function axisRow(label: string, field: string, v: number[] | undefined): string {
  const a = v ?? [0, 0, 0];
  return `<div class="row"><label>${label}</label><div class="fields">
    <input type="number" step="0.05" data-field="${field}" data-axis="0" value="${num(a[0])}" />
    <input type="number" step="0.05" data-field="${field}" data-axis="1" value="${num(a[1])}" />
    <input type="number" step="0.05" data-field="${field}" data-axis="2" value="${num(a[2])}" />
  </div></div>`;
}

function renderAnimPanel(): void {
  const el = $("panelAnim");
  if (!model || !compiled) {
    el.innerHTML = `<div class="hint">No model selected.</div>`;
    return;
  }
  const anim = currentAnim();
  let html = `<div class="section"><h3>Animation <span class="sp"></span>
    <button data-act="add-anim">+ Anim</button><button data-act="del-anim" class="danger">Del</button></h3>
    <div class="row"><label>name</label><div class="fields"><input type="text" data-anim="name" value="${esc(anim?.name ?? "")}" /></div></div>
    <div class="row"><label>dur (s)</label><div class="fields"><input type="number" step="0.05" min="0.05" data-anim="duration" value="${num(anim?.duration ?? 1)}" /><label style="width:auto"><input type="checkbox" data-anim="loop" ${anim?.loop !== false ? "checked" : ""} /> loop</label></div></div>
  </div>`;
  if (anim) {
    const groups = compiled.groups;
    const keys = anim.tracks[trackGroup] ?? [];
    html += `<div class="section"><h3>Track: ${esc(trackGroup || "—")} <span class="sp"></span><button data-act="add-key">+ Key @ ${time.toFixed(2)}s</button></h3>
      <div class="row"><label>group</label><div class="fields"><select data-track-group>${groups.map((g) => `<option value="${esc(g)}" ${g === trackGroup ? "selected" : ""}>${esc(g)}</option>`).join("")}</select></div></div>
      <table class="kf-table"><thead><tr><th>t</th><th colspan="3">pos</th><th colspan="3">scale</th><th>yaw</th><th></th></tr></thead><tbody>
      ${keys
        .map((k, i) => {
          const pos = k.pos ?? [0, 0, 0];
          const sc = k.scale ?? [1, 1, 1];
          return `<tr data-key="${i}">
            <td><input type="number" step="0.02" data-kf="t" value="${num(k.t)}" /></td>
            <td><input type="number" step="0.02" data-kf="pos" data-axis="0" value="${num(pos[0])}" /></td>
            <td><input type="number" step="0.02" data-kf="pos" data-axis="1" value="${num(pos[1])}" /></td>
            <td><input type="number" step="0.02" data-kf="pos" data-axis="2" value="${num(pos[2])}" /></td>
            <td><input type="number" step="0.02" data-kf="scale" data-axis="0" value="${num(sc[0])}" /></td>
            <td><input type="number" step="0.02" data-kf="scale" data-axis="1" value="${num(sc[1])}" /></td>
            <td><input type="number" step="0.02" data-kf="scale" data-axis="2" value="${num(sc[2])}" /></td>
            <td><input type="number" step="5" data-kf="yaw" value="${num(k.yaw ?? 0)}" /></td>
            <td><button data-act="del-key" data-key="${i}" class="danger">×</button></td>
          </tr>`;
        })
        .join("")}
      </tbody></table>
      <div class="hint" style="margin-top:6px">Keys interpolate linearly. pos = offset added to part position, scale multiplies size, yaw rotates around the part pivot (degrees). Groups without keys stay static.</div>
    </div>`;
  }
  el.innerHTML = html;
}

function renderModelPanel(): void {
  const el = $("panelModel");
  if (!model) {
    el.innerHTML = `<div class="hint">No model selected.</div>`;
    return;
  }
  el.innerHTML = `<div class="section"><h3>Model</h3>
    <div class="row"><label>id</label><div class="fields"><input type="text" data-mf="id" value="${esc(model.id)}" /></div></div>
    <div class="row"><label>name</label><div class="fields"><input type="text" data-mf="name" value="${esc(model.name)}" /></div></div>
    <div class="row"><label>category</label><div class="fields"><select data-mf="category">
      ${["heel", "enemy", "boss", "weapon", "prop"].map((c) => `<option value="${c}" ${model!.category === c ? "selected" : ""}>${c}</option>`).join("")}
    </select></div></div>
    <div class="row"><label>palette</label><div class="fields"><select data-mf="palette">
      ${["heel", "enemy", "boss", "none"].map((c) => `<option value="${c}" ${model!.palette === c ? "selected" : ""}>${c}</option>`).join("")}
    </select></div></div>
    <div class="row"><label>ref</label><div class="fields"><input type="text" data-mf="ref" value="${esc(model.ref ?? "")}" placeholder="char-01_the-heel.png" /></div></div>
    <div class="hint">parts: ${model.parts.length} · groups: ${compiled?.groupCount ?? 0} · height: ${(compiled?.top ?? 0).toFixed(2)}</div>
    <div class="row" style="margin-top:8px"><button data-act="dup-model">Duplicate model</button><button data-act="del-model" class="danger">Delete model</button></div>
  </div>`;
}

function renderAnimSelect(): void {
  const sel = $<HTMLSelectElement>("animSelect");
  sel.innerHTML = (model?.anims ?? []).map((a) => `<option value="${esc(a.name)}" ${a.name === animName ? "selected" : ""}>${esc(a.name)} (${a.duration}s)</option>`).join("");
  const pal = $<HTMLSelectElement>("paletteSelect");
  if (model) {
    pal.innerHTML = paletteOptions(model).map((o) => `<option value="${o.value}" ${o.value === paletteChoice ? "selected" : ""}>${esc(o.label)}</option>`).join("");
  }
}

function renderAll(): void {
  renderModelList();
  renderPartsPanel();
  renderAnimPanel();
  renderModelPanel();
  renderAnimSelect();
  renderRef();
  updateStatus();
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------
function selectPart(i: number): void {
  partIndex = i;
  renderPartsPanel();
  showTab("parts");
}

function showTab(tab: "parts" | "anim" | "model"): void {
  $("panelParts").hidden = tab !== "parts";
  $("panelAnim").hidden = tab !== "anim";
  $("panelModel").hidden = tab !== "model";
  $("tabParts").classList.toggle("active", tab === "parts");
  $("tabAnim").classList.toggle("active", tab === "anim");
  $("tabModel").classList.toggle("active", tab === "model");
}

$("tabParts").onclick = () => showTab("parts");
$("tabAnim").onclick = () => showTab("anim");
$("tabModel").onclick = () => showTab("model");

$("catFilter").addEventListener("click", (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>("[data-cat]");
  if (!b) return;
  categoryFilter = b.dataset.cat!;
  renderModelList();
});
$("modelSearch").addEventListener("input", (e) => {
  modelSearch = (e.target as HTMLInputElement).value;
  renderModelList();
});
$("btnIso").onclick = () => { cam.yaw = Math.PI / 4; cam.pitch = 0.615; };
$("btnResetCam").onclick = () => {
  cam.dist = model?.category === "icon" ? 5.2 : Math.max(3.5, (compiled?.top ?? 1.8) * 2.3 + 1.2);
  cam.ty = Math.max(0.7, (compiled?.top ?? 1.8) * 0.48);
  cam.yaw = model?.category === "icon" ? Math.PI / 4 : 0.6;
  cam.pitch = model?.category === "icon" ? 0.615 : 0.32;
  cam.tx = 0; cam.tz = 0;
};
$("chkSpin").onchange = (e) => (turntable = (e.target as HTMLInputElement).checked);

$("modelList").addEventListener("click", (e) => {
  const item = (e.target as HTMLElement).closest<HTMLElement>("[data-model]");
  if (item) selectModel(item.dataset.model!);
});

$("btnNewModel").onclick = () => {
  const before = JSON.stringify(data);
  const id = prompt("New model id (e.g. prop_torch)", `model_${data.models.length + 1}`);
  if (!id) return;
  const m: ModelDef = {
    id,
    name: id,
    category: "prop",
    palette: "none",
    parts: [{ id: "cube", group: "body", pos: [0, 0.5, 0], size: [1, 1, 1], color: "#ffd76a" }],
    anims: [{ name: "idle", duration: 2, loop: true, tracks: {} }],
  };
  data.models.push(m);
  pushUndo(before);
  selectModel(id);
};

$("btnUndo").onclick = () => {
  const prev = undoStack.pop();
  if (!prev) return;
  redoStack.push(JSON.stringify(data));
  data = JSON.parse(prev) as ModelsFile;
  dirty = JSON.stringify(data) !== lastSaved;
  const cur = model?.id ?? data.models[0]?.id ?? "";
  const keepAnim = animName;
  selectModel(cur);
  if (data.models.find((m) => m.id === cur)?.anims.some((a) => a.name === keepAnim)) {
    animName = keepAnim;
    recompile();
    renderAll();
  }
};
$("btnRedo").onclick = () => {
  const next = redoStack.pop();
  if (!next) return;
  undoStack.push(JSON.stringify(data));
  data = JSON.parse(next) as ModelsFile;
  dirty = JSON.stringify(data) !== lastSaved;
  selectModel(model?.id ?? data.models[0]?.id ?? "");
};

$("btnSave").onclick = async () => {
  updateStatus("saving…");
  try {
    const res = await fetch("/api/models", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
    const j = await res.json();
    if (!j.ok) throw new Error(j.error ?? "save failed");
    lastSaved = JSON.stringify(data);
    dirty = false;
    updateStatus(`saved (${(j.bytes / 1024).toFixed(0)} KB)`);
  } catch (err) {
    updateStatus(`save failed: ${String(err)}`);
  }
};

$("btnExport").onclick = () => {
  const blob = new Blob([JSON.stringify(data, null, 1)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "models3d.json";
  a.click();
  URL.revokeObjectURL(a.href);
};

window.addEventListener("keydown", (e) => {
  if ((e.target as HTMLElement)?.tagName === "INPUT" || (e.target as HTMLElement)?.tagName === "SELECT") return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
    e.preventDefault();
    $("btnSave").click();
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
    e.preventDefault();
    if (e.shiftKey) $("btnRedo").click();
    else $("btnUndo").click();
  } else if (e.code === "Space") {
    e.preventDefault();
    togglePlay();
  }
});

function togglePlay(): void {
  playing = !playing;
  const b = $("btnPlay");
  b.textContent = playing ? "⏸ Pause" : "▶ Play";
  b.classList.toggle("active", playing);
}
$("btnPlay").onclick = togglePlay;

$("animSelect").onchange = (e) => {
  animName = (e.target as HTMLSelectElement).value;
  time = 0;
  renderAnimPanel();
};
$("paletteSelect").onchange = (e) => {
  paletteChoice = (e.target as HTMLSelectElement).value;
};
$("timeSlider").addEventListener("input", (e) => {
  time = parseFloat((e.target as HTMLInputElement).value);
  playing = false;
  $("btnPlay").textContent = "▶ Play";
  $("btnPlay").classList.remove("active");
});
$("chkGrid").onchange = (e) => (showGrid = (e.target as HTMLInputElement).checked);
$("chkBounds").onchange = (e) => (showBounds = (e.target as HTMLInputElement).checked);
$("chkRef").onchange = (e) => {
  refOverlayOn = (e.target as HTMLInputElement).checked;
  renderRef();
};
$("refOpacity").addEventListener("input", (e) => {
  refOpacity = parseFloat((e.target as HTMLInputElement).value);
  $("refOverlay").style.opacity = String(refOpacity);
});

// Panels: focusin/change for undo, input for live updates, click for actions.
const right = document.querySelector(".side.right") as HTMLElement;
right.addEventListener("focusin", () => beginEdit());

right.addEventListener("input", (e) => {
  if (!model) return;
  const t = e.target as HTMLInputElement | HTMLSelectElement;
  const field = (t as HTMLInputElement).dataset.field;
  if (field && partIndex >= 0) {
    const p = model.parts[partIndex];
    const axis = parseInt((t as HTMLInputElement).dataset.axis ?? "-1", 10);
    const val = t.value;
    if (field === "id") p.id = val;
    else if (field === "group") p.group = val;
    else if (field === "pos" || field === "size" || field === "pivot") {
      if (field === "pivot" && !p.pivot) p.pivot = [0, 0, 0];
      const arr = (field === "pos" ? p.pos : field === "size" ? p.size : p.pivot) as [number, number, number];
      const n = parseFloat(val);
      if (Number.isFinite(n)) arr[axis] = n;
    } else if (field === "color") p.color = val.trim();
    else if (field === "colorHex") p.color = val;
    else if (field === "shade") p.shade = parseFloat(val) || 1;
    else if (field === "glow") p.glow = Math.max(0, Math.min(1, parseFloat(val) || 0));
    else if (field === "yaw") p.yaw = parseFloat(val) || 0;
    recompile();
    if (field === "id" || field === "group") {
      // update list label without rebuilding focused input
      const row = document.querySelector(`.part-item[data-part="${partIndex}"]`);
      if (row) row.innerHTML = `<span>${esc(p.id)}</span><span class="g">${esc(p.group ?? p.id)}</span>`;
    }
    return;
  }
  const mf = (t as HTMLInputElement).dataset.mf;
  if (mf) {
    const val = t.value;
    if (mf === "id") {
      const old = model.id;
      model.id = val;
      if (data.models.includes(model)) data.models = data.models.map((m) => (m.id === old ? { ...model!, id: val } : m));
      model = data.models.find((m) => m.id === val) ?? model;
    } else if (mf === "name") model.name = val;
    else if (mf === "category") model.category = val as ModelDef["category"];
    else if (mf === "palette") {
      model.palette = val as ModelDef["palette"];
      paletteChoice = defaultPalette(model);
      renderAnimSelect();
    } else if (mf === "ref") {
      model.ref = val;
      renderRef();
    }
    if (mf === "name") renderModelList();
    return;
  }
  const an = (t as HTMLInputElement).dataset.anim;
  const anim = currentAnim();
  if (an && anim) {
    if (an === "name") anim.name = t.value;
    else if (an === "duration") anim.duration = Math.max(0.05, parseFloat(t.value) || 1);
    else if (an === "loop") anim.loop = (t as HTMLInputElement).checked;
    recompile();
    renderAnimSelect();
    return;
  }
  const kf = (t as HTMLInputElement).dataset.kf;
  const tr = (t as HTMLElement).closest<HTMLElement>("tr[data-key]");
  if (kf && tr && anim) {
    const keys = anim.tracks[trackGroup];
    const i = parseInt(tr.dataset.key ?? "-1", 10);
    if (!keys || !keys[i]) return;
    const k = keys[i];
    const axis = parseInt((t as HTMLInputElement).dataset.axis ?? "-1", 10);
    if (kf === "t") k.t = Math.max(0, parseFloat(t.value) || 0);
    else if (kf === "pos") {
      if (!k.pos) k.pos = [0, 0, 0];
      k.pos[axis] = parseFloat(t.value) || 0;
    } else if (kf === "scale") {
      if (!k.scale) k.scale = [1, 1, 1];
      k.scale[axis] = parseFloat(t.value) || 0;
    } else if (kf === "yaw") k.yaw = parseFloat(t.value) || 0;
    recompile();
  }
});

right.addEventListener("change", (e) => {
  if (!model) return;
  const t = e.target as HTMLInputElement | HTMLSelectElement;
  if (t.dataset.trackGroup !== undefined) {
    trackGroup = t.value;
    renderAnimPanel();
    return;
  }
  const anim = currentAnim();
  const tr = (t as HTMLElement).closest<HTMLElement>("tr[data-key]");
  if (t.dataset.kf === "t" && anim && tr) {
    const keys = anim.tracks[trackGroup];
    if (keys) keys.sort((a, b) => a.t - b.t);
    recompile();
    renderAnimPanel();
  }
  if ((t as HTMLInputElement).dataset.field === "color") {
    renderPartsPanel();
  }
  commitEdit();
  updateStatus();
});

right.addEventListener("click", (e) => {
  if (!model) return;
  const btn = (e.target as HTMLElement).closest<HTMLElement>("[data-act]");
  const partEl = (e.target as HTMLElement).closest<HTMLElement>("[data-part]");
  if (partEl && !btn) {
    selectPart(parseInt(partEl.dataset.part!, 10));
    return;
  }
  if (!btn) return;
  const act = btn.dataset.act!;
  const before = JSON.stringify(data);
  if (act === "add-part") {
    const id = `part_${model.parts.length + 1}`;
    model.parts.push({ id, group: "body", pos: [0, 1, 0], size: [0.3, 0.3, 0.3], color: "#ffd76a" });
    partIndex = model.parts.length - 1;
  } else if (act === "dup-part" && partIndex >= 0) {
    const src = model.parts[partIndex];
    const copy: PartDef = JSON.parse(JSON.stringify(src));
    copy.id = `${src.id}_copy`;
    copy.pos = [src.pos[0] + 0.2, src.pos[1], src.pos[2]];
    model.parts.splice(partIndex + 1, 0, copy);
    partIndex++;
  } else if (act === "del-part" && partIndex >= 0) {
    model.parts.splice(partIndex, 1);
    partIndex = Math.max(0, partIndex - 1);
    if (model.parts.length === 0) partIndex = -1;
  } else if (act === "add-anim") {
    const name = prompt("Animation name", "new_anim");
    if (!name) return;
    model.anims.push({ name, duration: 1, loop: true, tracks: {} });
    animName = name;
  } else if (act === "del-anim") {
    if (model.anims.length <= 1) return;
    const idx = model.anims.findIndex((a) => a.name === animName);
    if (idx >= 0) model.anims.splice(idx, 1);
    animName = model.anims[0].name;
  } else if (act === "add-key") {
    const anim = currentAnim();
    if (anim && trackGroup) {
      const keys = anim.tracks[trackGroup] ?? [];
      const t = Math.round(time * 1000) / 1000;
      let existing = keys.find((k) => Math.abs(k.t - t) < 0.02);
      if (!existing) {
        existing = { t, pos: [0, 0, 0], scale: [1, 1, 1], yaw: 0 };
        keys.push(existing);
        keys.sort((a, b) => a.t - b.t);
        anim.tracks[trackGroup] = keys;
      }
    }
  } else if (act === "del-key") {
    const anim = currentAnim();
    const i = parseInt(btn.dataset.key ?? "-1", 10);
    if (anim && anim.tracks[trackGroup] && i >= 0) {
      anim.tracks[trackGroup].splice(i, 1);
      if (anim.tracks[trackGroup].length === 0) delete anim.tracks[trackGroup];
    }
  } else if (act === "dup-model") {
    const copy: ModelDef = JSON.parse(JSON.stringify(model));
    copy.id = `${model.id}_copy`;
    copy.name = `${model.name} Copy`;
    data.models.push(copy);
    pushUndo(before);
    selectModel(copy.id);
    return;
  } else if (act === "del-model") {
    if (!confirm(`Delete model "${model.id}"?`)) return;
    data.models = data.models.filter((m) => m !== model);
    pushUndo(before);
    selectModel(data.models[0]?.id ?? "");
    return;
  } else {
    return;
  }
  recompile();
  pushUndo(before);
  renderAll();
});

// ---------------------------------------------------------------------------
// Viewport input
// ---------------------------------------------------------------------------
let dragging = false;
let dragMoved = 0;
let dragMode: "orbit" | "pan" = "orbit";
let lastX = 0, lastY = 0;

canvas.addEventListener("contextmenu", (e) => e.preventDefault());
canvas.addEventListener("pointerdown", (e) => {
  dragging = true;
  dragMoved = 0;
  dragMode = e.button === 2 || e.shiftKey ? "pan" : "orbit";
  lastX = e.clientX;
  lastY = e.clientY;
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener("pointermove", (e) => {
  if (!dragging) return;
  const dx = e.clientX - lastX;
  const dy = e.clientY - lastY;
  lastX = e.clientX;
  lastY = e.clientY;
  dragMoved += Math.abs(dx) + Math.abs(dy);
  if (dragMode === "orbit") {
    cam.yaw -= dx * 0.008;
    cam.pitch = Math.max(-0.15, Math.min(1.35, cam.pitch + dy * 0.006));
  } else {
    const k = cam.dist * 0.0018;
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
    cam.tx -= (dx * cy) * k;
    cam.tz += (dx * sy) * k;
    cam.ty = Math.max(-1, Math.min(8, cam.ty + dy * k));
  }
});
canvas.addEventListener("pointerup", (e) => {
  dragging = false;
  if (dragMoved < 5 && model && compiled) {
    // Pick nearest part center in screen space.
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const roles = rolesFor(model);
    let best = -1;
    let bestD = 28;
    for (let i = 0; i < compiled.parts.length; i++) {
      const wp = partWorldPosition(compiled, i, { x: 0, z: 0, yaw: 0, roles, anim: animName, time });
      const p = projectPoint(wp);
      const d = Math.hypot(p[0] - mx, p[1] - my);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best >= 0) selectPart(best);
  }
});
canvas.addEventListener("wheel", (e) => {
  e.preventDefault();
  cam.dist = Math.max(1.2, Math.min(30, cam.dist * (1 + Math.sign(e.deltaY) * 0.1)));
}, { passive: false });
window.addEventListener("resize", () => {
  // canvas resizes automatically in drawScene
});

// ---------------------------------------------------------------------------
// Boot + animation loop
// ---------------------------------------------------------------------------
async function boot(): Promise<void> {
  const res = await fetch("/api/models");
  data = (await res.json()) as ModelsFile;
  if (!Array.isArray(data.models)) data.models = [];
  lastSaved = JSON.stringify(data);
  selectModel(data.models.find((m) => m.id === "heel_heel")?.id ?? data.models[0]?.id ?? "");
  let last = performance.now();
  const frame = (now: number): void => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (turntable && !dragging) cam.yaw += dt * 0.65;
    const anim = currentAnim();
    if (playing && anim) {
      time += dt * speed;
      if (anim.loop) {
        time = time % anim.duration;
      } else if (time > anim.duration) {
        time = anim.duration;
      }
    }
    const dur = anim?.duration ?? 1;
    const slider = $<HTMLInputElement>("timeSlider");
    slider.max = String(dur);
    if (document.activeElement !== slider) slider.value = String(Math.min(time, dur));
    $("timeLabel").textContent = `${time.toFixed(2)}s / ${dur.toFixed(2)}s`;
    drawScene();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

boot().catch((err) => {
  document.body.innerHTML = `<pre style="color:#f88;padding:16px">Modeler failed to start: ${esc(String(err))}</pre>`;
});
