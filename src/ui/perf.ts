import { PerfMeter, PerfSnapshot } from "../engine/perf";
import { RendererInfo } from "../engine/renderer";

export interface PerfCounts {
  enemies: number;
  bullets: number;
  particles: number;
  decals: number;
  floaters: number;
  screen: string;
}

/**
 * Toggleable performance overlay: FPS, 1% / 0.1% lows, frame-time graph, CPU breakdown
 * (simulation / cube building / GL submit / HUD / UI), GPU renderer string and scene counts.
 */
export class PerfOverlay {
  private root: HTMLDivElement;
  private fpsEl: HTMLElement;
  private graph: HTMLCanvasElement;
  private gctx: CanvasRenderingContext2D | null;
  private gridEl: HTMLElement;
  private footEl: HTMLElement;
  private visible = false;
  private lastTextUpdate = 0;
  private visibleSamples = 0;

  constructor(parent: HTMLElement) {
    const root = document.createElement("div");
    root.id = "perf";
    root.hidden = true;
    root.innerHTML = `
      <div class="perf-head">
        <span class="perf-title">PERFORMANCE</span>
        <span class="perf-fps">— FPS</span>
      </div>
      <canvas class="perf-graph" width="264" height="44"></canvas>
      <div class="perf-grid"></div>
      <div class="perf-foot"></div>`;
    parent.appendChild(root);
    this.root = root;
    this.fpsEl = root.querySelector(".perf-fps") as HTMLElement;
    this.graph = root.querySelector(".perf-graph") as HTMLCanvasElement;
    this.gctx = this.graph.getContext("2d");
    this.gridEl = root.querySelector(".perf-grid") as HTMLElement;
    this.footEl = root.querySelector(".perf-foot") as HTMLElement;
  }

  hide(): void {
    if (this.visible) {
      this.visible = false;
      this.root.hidden = true;
    }
  }

  reset(): void {
    this.visibleSamples = 0;
    this.lastTextUpdate = 0;
  }

  update(perf: PerfMeter, info: RendererInfo, counts: PerfCounts, nowMs: number): void {
    if (!this.visible) {
      this.visible = true;
      this.root.hidden = false;
      this.reset();
    }
    const snap = perf.snapshot();
    this.drawGraph(snap);
    // Text updates at ~8 Hz so the overlay itself stays cheap.
    if (nowMs - this.lastTextUpdate < 120 && this.visibleSamples > 0) return;
    this.lastTextUpdate = nowMs;
    this.visibleSamples++;

    const fpsClass = snap.fpsAvg >= 55 ? "good" : snap.fpsAvg >= 30 ? "ok" : "bad";
    this.fpsEl.className = `perf-fps ${fpsClass}`;
    this.fpsEl.textContent = `${snap.fpsAvg.toFixed(0)} FPS · ${snap.frameMs.toFixed(1)} ms`;
    this.gridEl.innerHTML = `
      <div class="perf-row"><span>Average</span><b>${snap.fpsAvg.toFixed(1)} fps · ${snap.avgMs.toFixed(2)} ms</b></div>
      <div class="perf-row"><span>1% low</span><b>${snap.fpsLow1.toFixed(1)} fps · ${(1000 / Math.max(0.01, snap.fpsLow1)).toFixed(1)} ms</b></div>
      <div class="perf-row"><span>0.1% low</span><b>${snap.fpsLow01.toFixed(1)} fps</b></div>
      <div class="perf-row"><span>Worst / best</span><b>${snap.maxMs.toFixed(1)} / ${snap.minMs.toFixed(1)} ms</b></div>
      <div class="perf-row"><span>Jank (&gt;33 ms)</span><b>${snap.jankPct.toFixed(1)}%</b></div>
      <div class="perf-sep"></div>
      <div class="perf-row"><span>CPU total</span><b>${snap.cpuMs.toFixed(2)} ms (${snap.cpuPct.toFixed(0)}%)</b></div>
      <div class="perf-row"><span>· simulation</span><b>${snap.simMs.toFixed(2)} ms</b></div>
      <div class="perf-row"><span>· cube building</span><b>${snap.buildMs.toFixed(2)} ms</b></div>
      <div class="perf-row"><span>· GL submit</span><b>${snap.submitMs.toFixed(2)} ms</b></div>
      <div class="perf-row"><span>· HUD / UI</span><b>${(snap.hudMs + snap.uiMs + snap.inputMs).toFixed(2)} ms</b></div>
      <div class="perf-sep"></div>
      <div class="perf-row"><span>GPU</span><b class="perf-gpu">${escapeHtml(shortGpu(info.gpu))}</b></div>
      <div class="perf-row"><span>Draw</span><b>${info.width}×${info.height}${info.hdr ? " HDR" : ""} · ${info.passes} passes</b></div>
      <div class="perf-row"><span>Cubes</span><b>${info.instances} / ${info.maxInstances}</b></div>
      <div class="perf-row"><span>Scene</span><b>${counts.enemies}E · ${counts.bullets}B · ${counts.particles}P · ${counts.decals}D</b></div>`;
    this.footEl.textContent = snap.bottleneck;
    this.footEl.className = `perf-foot ${snap.bottleneck.startsWith("CPU") ? "cpu" : snap.bottleneck.startsWith("GPU") ? "gpu" : "ok"}`;
  }

  private drawGraph(snap: PerfSnapshot): void {
    const ctx = this.gctx;
    if (!ctx) return;
    const w = this.graph.width;
    const h = this.graph.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fillRect(0, 0, w, h);
    const n = snap.historyCount;
    if (n < 2) return;
    const show = Math.min(n, 180);
    let peak = 33.4;
    for (let i = n - show; i < n; i++) {
      const v = snap.history[(snap.historyStart + i) % snap.history.length];
      if (v > peak) peak = v;
    }
    const y = (ms: number): number => h - 2 - (Math.min(ms, peak) / peak) * (h - 6);
    // 60 fps guide line
    ctx.strokeStyle = "rgba(116, 224, 138, 0.45)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, y(16.7) + 0.5);
    ctx.lineTo(w, y(16.7) + 0.5);
    ctx.stroke();
    // 30 fps guide line
    ctx.strokeStyle = "rgba(255, 210, 74, 0.3)";
    ctx.beginPath();
    ctx.moveTo(0, y(33.4) + 0.5);
    ctx.lineTo(w, y(33.4) + 0.5);
    ctx.stroke();
    // Frame-time line
    ctx.strokeStyle = "#7cc4ff";
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    for (let i = 0; i < show; i++) {
      const v = snap.history[(snap.historyStart + n - show + i) % snap.history.length];
      const px = (i / (show - 1)) * (w - 2) + 1;
      const py = y(v);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.font = "9px monospace";
    ctx.fillText(`${peak.toFixed(0)} ms max`, 4, 10);
    ctx.fillText(`${show} frames`, w - 62, h - 4);
  }
}

function shortGpu(gpu: string): string {
  if (!gpu) return "unknown";
  // Trim long ANGLE strings a bit while keeping vendor + device recognizable.
  return gpu.replace(/^ANGLE \(/, "").replace(/\)$/, "").replace(/, Direct3D.*$/, "").slice(0, 64);
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"]/g, (c) => (c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : "&quot;"));
}
