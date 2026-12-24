import { ARENA_X, ARENA_Z, Obstacle, segmentBlocked } from "./layout";

const CELL = 0.5;
const COLS = Math.ceil((ARENA_X * 2) / CELL);
const ROWS = Math.ceil((ARENA_Z * 2) / CELL);
const N = COLS * ROWS;
const HEAP_CAP = N * 10;

// 8-way neighbours: [dcol, drow, cost]
const DIRS: readonly [number, number, number][] = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, 1.4142],
  [1, -1, 1.4142],
  [-1, 1, 1.4142],
  [-1, -1, 1.4142],
];

/**
 * Grid navigation for enemies: a flow field (Dijkstra distance map toward the player)
 * rebuilt only when the player changes cell. Enemies read a direction with dirAt().
 * All buffers are preallocated: rebuilding allocates nothing.
 */
export class NavGrid {
  readonly cols = COLS;
  readonly rows = ROWS;
  readonly cell = CELL;
  private blocked = new Uint8Array(N);
  private dist = new Float32Array(N);
  private dirX = new Float32Array(N);
  private dirZ = new Float32Array(N);
  private heapNode = new Int32Array(HEAP_CAP);
  private heapCost = new Float32Array(HEAP_CAP);
  private heapSize = 0;
  private poppedCost = 0;
  private lastStart = -1;
  private obstacles: Obstacle[] = [];

  setObstacles(obstacles: Obstacle[]): void {
    this.obstacles = obstacles;
    const pad = 0.42;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const x = -ARENA_X + (c + 0.5) * CELL;
        const z = -ARENA_Z + (r + 0.5) * CELL;
        let b = 0;
        for (const o of obstacles) {
          if (Math.abs(x - o.x) < o.hx + pad && Math.abs(z - o.z) < o.hz + pad) {
            b = 1;
            break;
          }
        }
        this.blocked[r * COLS + c] = b;
      }
    }
    this.lastStart = -1;
    this.dist.fill(Infinity);
    this.dirX.fill(0);
    this.dirZ.fill(0);
  }

  private index(x: number, z: number): number {
    const c = Math.max(0, Math.min(COLS - 1, Math.floor((x + ARENA_X) / CELL)));
    const r = Math.max(0, Math.min(ROWS - 1, Math.floor((z + ARENA_Z) / CELL)));
    return r * COLS + c;
  }

  /** Rebuilds the flow field toward (tx,tz) if the target moved to a different cell. */
  update(tx: number, tz: number): void {
    const start = this.index(tx, tz);
    if (start === this.lastStart) return;
    this.lastStart = start;
    const dist = this.dist;
    dist.fill(Infinity);
    dist[start] = 0;
    this.heapSize = 0;
    this.push(start, 0);
    while (this.heapSize > 0) {
      const cur = this.pop();
      const curCost = this.poppedCost;
      if (curCost > dist[cur]) continue;
      const cc = cur % COLS;
      const cr = (cur / COLS) | 0;
      for (let k = 0; k < 8; k++) {
        const d = DIRS[k];
        const nc = cc + d[0];
        const nr = cr + d[1];
        if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
        const ni = nr * COLS + nc;
        if (this.blocked[ni] && ni !== start) continue;
        if (d[0] !== 0 && d[1] !== 0) {
          // Never cut corners through blocked cells.
          if (this.blocked[cr * COLS + nc] || this.blocked[nr * COLS + cc]) continue;
        }
        const nd = curCost + d[2];
        if (nd < dist[ni]) {
          dist[ni] = nd;
          this.push(ni, nd);
        }
      }
    }
    // Direction field: each cell points to its cheapest walkable neighbour.
    this.dirX.fill(0);
    this.dirZ.fill(0);
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const i = r * COLS + c;
        if (!isFinite(dist[i])) continue;
        // Pick the neighbour that actually lies on a shortest path (its dist + step cost == our dist).
        let best = Infinity;
        let bx = 0;
        let bz = 0;
        for (let k = 0; k < 8; k++) {
          const d = DIRS[k];
          const nc = c + d[0];
          const nr = r + d[1];
          if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
          const ni = nr * COLS + nc;
          if (this.blocked[ni]) continue;
          if (d[0] !== 0 && d[1] !== 0 && (this.blocked[r * COLS + nc] || this.blocked[nr * COLS + c])) continue;
          const nd = dist[ni] + d[2];
          if (nd < best) {
            best = nd;
            bx = d[0];
            bz = d[1];
          }
        }
        if (bx !== 0 || bz !== 0) {
          const l = Math.hypot(bx, bz);
          this.dirX[i] = bx / l;
          this.dirZ[i] = bz / l;
        }
      }
    }
  }

  /**
   * Flow direction from (x,z) toward the current target.
   * If the enemy is pressed into an inflated obstacle cell (bigger enemies, corners, walls right next
   * to the cell border) the cell itself is marked blocked; in that case we look for the best nearby
   * free cell that is reachable in a straight line and steer toward it, so enemies slide around
   * walls instead of pushing into them forever.
   */
  dirAt(x: number, z: number): { x: number; z: number } | null {
    const c0 = Math.max(0, Math.min(COLS - 1, Math.floor((x + ARENA_X) / CELL)));
    const r0 = Math.max(0, Math.min(ROWS - 1, Math.floor((z + ARENA_Z) / CELL)));
    const i = r0 * COLS + c0;
    if (!this.blocked[i] && isFinite(this.dist[i])) {
      const dx = this.dirX[i];
      const dz = this.dirZ[i];
      if (dx !== 0 || dz !== 0) return { x: dx, z: dz };
    }
    for (let rad = 1; rad <= 4; rad++) {
      let bestScore = Infinity;
      let bx = 0;
      let bz = 0;
      for (let dr = -rad; dr <= rad; dr++) {
        for (let dc = -rad; dc <= rad; dc++) {
          if (Math.max(Math.abs(dr), Math.abs(dc)) !== rad) continue;
          const nc = c0 + dc;
          const nr = r0 + dr;
          if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
          const ni = nr * COLS + nc;
          if (this.blocked[ni] || !isFinite(this.dist[ni])) continue;
          const cx = -ARENA_X + (nc + 0.5) * CELL;
          const cz = -ARENA_Z + (nr + 0.5) * CELL;
          if (segmentBlocked(x, z, cx, cz, this.obstacles, 0.04)) continue;
          const score = this.dist[ni] + rad * 0.4;
          if (score < bestScore) {
            bestScore = score;
            bx = cx - x;
            bz = cz - z;
          }
        }
      }
      if (bestScore < Infinity) {
        const l = Math.hypot(bx, bz) || 1;
        return { x: bx / l, z: bz / l };
      }
    }
    return null;
  }

  /** Remaining path cost in cells from a point to the target (Infinity if unreachable). */
  distanceAt(x: number, z: number): number {
    return this.dist[this.index(x, z)];
  }

  /** True when the straight line between two points is not blocked by obstacles. */
  static hasLineOfSight(ax: number, az: number, bx: number, bz: number, obstacles: Obstacle[], pad = 0.05): boolean {
    return !segmentBlocked(ax, az, bx, bz, obstacles, pad);
  }

  get obstacleList(): Obstacle[] {
    return this.obstacles;
  }

  private push(node: number, cost: number): void {
    let i = this.heapSize++;
    if (i >= HEAP_CAP) {
      this.heapSize = HEAP_CAP;
      return;
    }
    const hn = this.heapNode;
    const hc = this.heapCost;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (hc[p] <= cost) break;
      hn[i] = hn[p];
      hc[i] = hc[p];
      i = p;
    }
    hn[i] = node;
    hc[i] = cost;
  }

  private pop(): number {
    const hn = this.heapNode;
    const hc = this.heapCost;
    const top = hn[0];
    this.poppedCost = hc[0];
    const n = --this.heapSize;
    if (n > 0) {
      const node = hn[n];
      const cost = hc[n];
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && hc[c + 1] < hc[c]) c++;
        if (hc[c] >= cost) break;
        hn[i] = hn[c];
        hc[i] = hc[c];
        i = c;
      }
      hn[i] = node;
      hc[i] = cost;
    }
    return top;
  }
}
