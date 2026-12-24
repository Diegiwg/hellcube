/**
 * Lightweight frame-time and CPU-segment profiler. All per-frame storage is preallocated
 * ring buffers; only snapshot() allocates (and it is called a few times per second).
 */
export interface PerfSnapshot {
  fpsNow: number;
  fpsAvg: number;
  /** 1% low: 1000 / mean of the slowest 1% frames in the window. */
  fpsLow1: number;
  /** 0.1% low: 1000 / mean of the slowest 0.1% frames in the window. */
  fpsLow01: number;
  frameMs: number;
  avgMs: number;
  maxMs: number;
  minMs: number;
  jankPct: number;
  samples: number;
  windowSeconds: number;
  simMs: number;
  buildMs: number;
  submitMs: number;
  hudMs: number;
  uiMs: number;
  inputMs: number;
  cpuMs: number;
  cpuPct: number;
  bottleneck: string;
  history: Float32Array;
  historyCount: number;
  historyStart: number;
}

export type PerfSegment = "sim" | "build" | "submit" | "hud" | "ui" | "input";

const CAP = 600;

export class PerfMeter {
  private intervals = new Float32Array(CAP);
  private idx = 0;
  private count = 0;
  private total = 0;

  private ema: Record<PerfSegment, number> = { sim: 0, build: 0, submit: 0, hud: 0, ui: 0, input: 0 };
  private cur: Record<PerfSegment, number> = { sim: 0, build: 0, submit: 0, hud: 0, ui: 0, input: 0 };
  private emaInit = false;
  /** Smoothed "other" CPU time (event handling, rendering setup outside the measured segments). */
  private emaOther = 0;

  /** Records one rendered frame. intervalMs is the real time since the previous frame. */
  endFrame(intervalMs: number, totalCpuMs: number): void {
    const ms = Math.max(0.01, Math.min(2000, intervalMs));
    if (this.count < CAP) {
      this.intervals[(this.idx + this.count) % CAP] = ms;
      this.count++;
    } else {
      this.intervals[this.idx] = ms;
    }
    this.idx = (this.idx + 1) % CAP;
    this.total += ms;

    const alpha = this.emaInit ? 0.12 : 1;
    let measured = 0;
    for (const k of Object.keys(this.cur) as PerfSegment[]) {
      this.ema[k] = this.ema[k] * (1 - alpha) + this.cur[k] * alpha;
      measured += this.cur[k];
      this.cur[k] = 0;
    }
    const other = Math.max(0, totalCpuMs - measured);
    this.emaOther = this.emaOther * (1 - alpha) + other * alpha;
    this.emaInit = true;
  }

  /** Adds elapsed milliseconds to a CPU segment for the current frame. */
  add(segment: PerfSegment, ms: number): void {
    this.cur[segment] += ms;
  }

  reset(): void {
    this.idx = 0;
    this.count = 0;
    this.total = 0;
    this.emaInit = false;
    for (const k of Object.keys(this.ema) as PerfSegment[]) {
      this.ema[k] = 0;
      this.cur[k] = 0;
    }
    this.emaOther = 0;
  }

  snapshot(): PerfSnapshot {
    const n = this.count;
    const history = new Float32Array(CAP);
    let sum = 0;
    let min = Infinity;
    let max = 0;
    let jank = 0;
    let last = 16.7;
    for (let i = 0; i < n; i++) {
      const v = this.intervals[(this.idx - n + i + CAP) % CAP];
      history[i] = v;
      sum += v;
      if (v < min) min = v;
      if (v > max) max = v;
      if (v > 33.4) jank++;
      last = v;
    }
    if (n === 0) {
      min = 0;
      last = 16.7;
    }
    // Percentile lows: sort the window (allocation happens only on snapshot calls).
    const sorted = Array.from(history.subarray(0, n)).sort((a, b) => a - b);
    const worstMean = (frac: number): number => {
      const k = Math.max(1, Math.floor(n * frac));
      let s = 0;
      for (let i = n - k; i < n; i++) s += sorted[i];
      return s / k;
    };
    const avgMs = n > 0 ? sum / n : 0;
    const low1Ms = n > 0 ? worstMean(0.01) : 16.7;
    const low01Ms = n > 0 ? worstMean(0.001) : 16.7;
    const cpuMs = this.ema.sim + this.ema.build + this.ema.submit + this.ema.hud + this.ema.ui + this.ema.input + this.emaOther;
    const cpuPct = avgMs > 0 ? (cpuMs / avgMs) * 100 : 0;

    let bottleneck: string;
    const segs: [string, number][] = [
      ["simulation", this.ema.sim],
      ["cube building", this.ema.build],
      ["GL submit", this.ema.submit],
      ["HUD", this.ema.hud],
      ["UI", this.ema.ui + this.ema.input + this.emaOther],
    ];
    let topName = "";
    let topVal = 0;
    for (const [name, v] of segs) {
      if (v > topVal) {
        topVal = v;
        topName = name;
      }
    }
    if (n === 0) bottleneck = "warming up…";
    else if (cpuPct >= 65) bottleneck = `CPU-bound · ${topName}`;
    else if (avgMs > 22) bottleneck = `GPU / vsync-bound (${avgMs.toFixed(1)} ms frames)`;
    else bottleneck = "GPU + CPU balanced · smooth";

    return {
      fpsNow: 1000 / Math.max(0.01, last),
      fpsAvg: avgMs > 0 ? 1000 / avgMs : 0,
      fpsLow1: 1000 / Math.max(0.01, low1Ms),
      fpsLow01: 1000 / Math.max(0.01, low01Ms),
      frameMs: last,
      avgMs,
      maxMs: max,
      minMs: min,
      jankPct: n > 0 ? (jank / n) * 100 : 0,
      samples: n,
      windowSeconds: sum / 1000,
      simMs: this.ema.sim,
      buildMs: this.ema.build,
      submitMs: this.ema.submit,
      hudMs: this.ema.hud,
      uiMs: this.ema.ui,
      inputMs: this.ema.input,
      cpuMs,
      cpuPct,
      bottleneck,
      history,
      historyCount: n,
      historyStart: (this.idx - n + CAP) % CAP,
    };
  }
}
