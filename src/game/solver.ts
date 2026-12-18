import {APP_CONFIG} from '../config/constants';
import type {
  ColorId,
  CompactQueueBlock,
  Direction,
  LevelMetrics,
  ObstacleDef,
  VehicleDef,
} from '../types/game';
import {computeDifficultyScore, computeQueueAlternation, OBSTACLE_CELL} from './levelSpecs';

export const HEAD_ROW_SIZE = APP_CONFIG.HEAD_ROW_SIZE;
export const OPEN_BAYS = APP_CONFIG.INITIAL_OPEN_SLOTS;

export interface SolverVehicle {
  id: number;
  row: number;
  col: number;
  dir: Direction;
  length: 2 | 3 | 4;
  capacity: number;
  color: number;
}

export type SolverObstacle = Pick<ObstacleDef, 'row' | 'col' | 'kind' | 'orient'>;

export function popcount32(x: number): number {
  let v = x | 0;
  v = v - ((v >>> 1) & 0x55555555);
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333);
  return (((v + (v >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

export function isRayClearOnGrid(
  grid: Int16Array,
  rows: number,
  cols: number,
  row: number,
  col: number,
  dir: Direction,
  length: number,
  ignoreId = -1,
): boolean {
  if (dir === 'up') {
    for (let r = row - 1; r >= 0; r--) {
      const v = grid[r * cols + col];
      if (v !== -1 && v !== ignoreId) return false;
    }
    return true;
  }
  if (dir === 'down') {
    for (let r = row + length; r < rows; r++) {
      const v = grid[r * cols + col];
      if (v !== -1 && v !== ignoreId) return false;
    }
    return true;
  }
  if (dir === 'left') {
    for (let c = col - 1; c >= 0; c--) {
      const v = grid[row * cols + c];
      if (v !== -1 && v !== ignoreId) return false;
    }
    return true;
  }
  for (let c = col + length; c < cols; c++) {
    const v = grid[row * cols + c];
    if (v !== -1 && v !== ignoreId) return false;
  }
  return true;
}

export function stampVehicle(
  grid: Int16Array,
  cols: number,
  row: number,
  col: number,
  dir: Direction,
  length: number,
  val: number,
): void {
  const vert = dir === 'up' || dir === 'down';
  for (let i = 0; i < length; i++) {
    const r = vert ? row + i : row;
    const c = vert ? col : col + i;
    grid[r * cols + c] = val;
  }
}

export function getObstacleCells(obs: SolverObstacle): Array<[number, number]> {
  if (obs.kind !== 'van') return [[obs.row, obs.col]];
  return obs.orient === 'v'
    ? [
        [obs.row, obs.col],
        [obs.row + 1, obs.col],
      ]
    : [
        [obs.row, obs.col],
        [obs.row, obs.col + 1],
      ];
}

export function stampObstacle(
  grid: Int16Array,
  rows: number,
  cols: number,
  obs: SolverObstacle,
  val = OBSTACLE_CELL,
): boolean {
  const cells = getObstacleCells(obs);
  for (let i = 0; i < cells.length; i++) {
    const [r, c] = cells[i];
    if (r < 0 || r >= rows || c < 0 || c >= cols) return false;
    if (val === OBSTACLE_CELL && grid[r * cols + c] !== -1) return false;
  }
  for (let i = 0; i < cells.length; i++) {
    const [r, c] = cells[i];
    grid[r * cols + c] = val;
  }
  return true;
}

export function buildInitialGrid(
  rows: number,
  cols: number,
  vehicles: readonly SolverVehicle[],
  obstacles: readonly SolverObstacle[],
): Int16Array | null {
  const grid = new Int16Array(rows * cols).fill(-1);
  for (let i = 0; i < obstacles.length; i++) {
    if (!stampObstacle(grid, rows, cols, obstacles[i], OBSTACLE_CELL)) return null;
  }
  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    const vert = v.dir === 'up' || v.dir === 'down';
    if (v.row < 0 || v.col < 0) return null;
    if (vert && v.row + v.length > rows) return null;
    if (!vert && v.col + v.length > cols) return null;
    for (let k = 0; k < v.length; k++) {
      const r = vert ? v.row + k : v.row;
      const c = vert ? v.col : v.col + k;
      if (grid[r * cols + c] !== -1) return null;
      grid[r * cols + c] = v.id;
    }
  }
  return grid;
}

export function expandQueueBlocks(blocks: readonly CompactQueueBlock[]): Uint8Array {
  let total = 0;
  for (let i = 0; i < blocks.length; i++) total += blocks[i][1];
  const out = new Uint8Array(total);
  let pos = 0;
  for (let i = 0; i < blocks.length; i++) {
    const c = blocks[i][0];
    const cnt = blocks[i][1];
    for (let k = 0; k < cnt; k++) out[pos++] = c;
  }
  return out;
}

export function compressQueue(queue: readonly number[] | Uint8Array): CompactQueueBlock[] {
  const out: CompactQueueBlock[] = [];
  for (let i = 0; i < queue.length; i++) {
    const c = queue[i];
    const last = out[out.length - 1];
    if (last && last[0] === c) last[1]++;
    else out.push([c, 1]);
  }
  return out;
}

export function mergeQueueBlocks(blocks: readonly CompactQueueBlock[]): CompactQueueBlock[] {
  const out: CompactQueueBlock[] = [];
  for (let i = 0; i < blocks.length; i++) {
    const [c, cnt] = blocks[i];
    if (cnt <= 0) continue;
    const last = out[out.length - 1];
    if (last && last[0] === c) last[1] += cnt;
    else out.push([c, cnt]);
  }
  return out;
}

export interface DependencyGraph {
  directLo: Uint32Array;
  directHi: Uint32Array;
  ancLo: Uint32Array;
  ancHi: Uint32Array;
  nodeDepth: Uint8Array;
  depth: number;
  hasCycle: boolean;
  mutualClusters: number;
}

function countColorSccs(adjMask: Uint8Array): number {
  let index = 0;
  const indices = new Int8Array(8).fill(-1);
  const lowlink = new Int8Array(8);
  const onStack = new Uint8Array(8);
  const stack: number[] = [];
  let clusters = 0;

  const strongConnect = (v: number) => {
    indices[v] = index;
    lowlink[v] = index;
    index++;
    stack.push(v);
    onStack[v] = 1;

    const neighbors = adjMask[v];
    for (let w = 0; w < 8; w++) {
      if ((neighbors & (1 << w)) === 0) continue;
      if (indices[w] === -1) {
        strongConnect(w);
        if (lowlink[w] < lowlink[v]) lowlink[v] = lowlink[w];
      } else if (onStack[w]) {
        if (indices[w] < lowlink[v]) lowlink[v] = indices[w];
      }
    }

    if (lowlink[v] === indices[v]) {
      let sz = 0;
      while (true) {
        const w = stack.pop()!;
        onStack[w] = 0;
        sz++;
        if (w === v) break;
      }
      if (sz >= 2) clusters++;
    }
  };

  for (let i = 0; i < 8; i++) {
    if (indices[i] === -1 && adjMask[i] !== 0) {
      strongConnect(i);
    }
  }
  return clusters;
}

export function computeDependencyGraph(
  vehicles: readonly SolverVehicle[],
  rows: number,
  cols: number,
  obstacles: readonly SolverObstacle[],
): DependencyGraph {
  const n = vehicles.length;
  const directLo = new Uint32Array(n);
  const directHi = new Uint32Array(n);
  const ancLo = new Uint32Array(n);
  const ancHi = new Uint32Array(n);
  const nodeDepth = new Uint8Array(n);
  const colorAdj = new Uint8Array(8);

  const grid = buildInitialGrid(rows, cols, vehicles, obstacles);
  if (!grid || n > 64) {
    return {directLo, directHi, ancLo, ancHi, nodeDepth, depth: 0, hasCycle: true, mutualClusters: 0};
  }

  let hasCycle = false;
  for (let i = 0; i < n; i++) {
    const v = vehicles[i];
    const recordBlocker = (cellVal: number) => {
      if (cellVal === OBSTACLE_CELL) {
        hasCycle = true;
        return;
      }
      if (cellVal >= 0 && cellVal !== v.id) {
        if (cellVal < 32) directLo[i] = (directLo[i] | (1 << cellVal)) >>> 0;
        else directHi[i] = (directHi[i] | (1 << (cellVal - 32))) >>> 0;
        const uc = vehicles[cellVal]?.color ?? 0;
        if (uc !== v.color) colorAdj[uc] |= 1 << v.color;
      }
    };

    if (v.dir === 'up') {
      for (let r = v.row - 1; r >= 0; r--) recordBlocker(grid[r * cols + v.col]);
    } else if (v.dir === 'down') {
      for (let r = v.row + v.length; r < rows; r++) recordBlocker(grid[r * cols + v.col]);
    } else if (v.dir === 'left') {
      for (let c = v.col - 1; c >= 0; c--) recordBlocker(grid[v.row * cols + c]);
    } else {
      for (let c = v.col + v.length; c < cols; c++) recordBlocker(grid[v.row * cols + c]);
    }
  }

  // 0 = unvisited, 1 = visiting, 2 = done
  const state = new Uint8Array(n);
  const visit = (v: number) => {
    if (state[v] === 2) return;
    if (state[v] === 1) {
      hasCycle = true;
      return;
    }
    state[v] = 1;
    let aLo = directLo[v];
    let aHi = directHi[v];
    let bestD = 0;

    let mLo = directLo[v];
    while (mLo !== 0) {
      const bit = 31 - Math.clz32(mLo & -mLo);
      mLo = (mLo & (mLo - 1)) >>> 0;
      visit(bit);
      aLo = (aLo | ancLo[bit]) >>> 0;
      aHi = (aHi | ancHi[bit]) >>> 0;
      const d = nodeDepth[bit] + 1;
      if (d > bestD) bestD = d;
    }
    let mHi = directHi[v];
    while (mHi !== 0) {
      const bit = 32 + (31 - Math.clz32(mHi & -mHi));
      mHi = (mHi & (mHi - 1)) >>> 0;
      visit(bit);
      aLo = (aLo | ancLo[bit]) >>> 0;
      aHi = (aHi | ancHi[bit]) >>> 0;
      const d = nodeDepth[bit] + 1;
      if (d > bestD) bestD = d;
    }

    ancLo[v] = aLo >>> 0;
    ancHi[v] = aHi >>> 0;
    nodeDepth[v] = bestD;
    state[v] = 2;
  };

  let maxDepth = 0;
  for (let i = 0; i < n; i++) {
    visit(i);
    if (nodeDepth[i] > maxDepth) maxDepth = nodeDepth[i];
  }

  return {
    directLo,
    directHi,
    ancLo,
    ancHi,
    nodeDepth,
    depth: maxDepth,
    hasCycle,
    mutualClusters: countColorSccs(colorAdj),
  };
}

// Parked entry code: (color << 7) | free (supports free seats up to 127, color 0..7 -> 10 bits)
export function packParked(color: number, free: number): number {
  return (color << 7) | free;
}

export function sortSmallInts(arr: number[]): number[] {
  for (let i = 1; i < arr.length; i++) {
    const x = arr[i];
    let j = i - 1;
    while (j >= 0 && arr[j] > x) {
      arr[j + 1] = arr[j];
      j--;
    }
    arr[j + 1] = x;
  }
  return arr;
}

export interface SettleResult {
  parked: number[];
  qBase: number;
  headMask: number;
  boarded: number;
  departed: number;
}

/**
 * Exact simulation of BuslyEngine.advanceHeadRowIfEmpty + stepBoarding.
 * qBase is always a multiple of HEAD_ROW_SIZE (5) pointing at the active headRow slice.
 * headMask is a 5-bit mask of passengers still waiting in that headRow slice.
 */
export function settleQueue(
  parkedIn: readonly number[],
  qBaseIn: number,
  headMaskIn: number,
  queue: Uint8Array,
): SettleResult {
  const qLen = queue.length;
  const parked = parkedIn.slice();
  let qBase = qBaseIn;
  let headMask = headMaskIn;
  let boarded = 0;
  let departed = 0;

  while (true) {
    let changed = false;
    if (headMask === 0) {
      if (qBase >= qLen) break;
      const take = Math.min(HEAD_ROW_SIZE, qLen - qBase);
      headMask = (1 << take) - 1;
    }

    const rowLen = Math.min(HEAD_ROW_SIZE, qLen - qBase);
    for (let i = 0; i < rowLen; i++) {
      const bit = 1 << i;
      if ((headMask & bit) === 0) continue;
      const c = queue[qBase + i];

      let bestP = -1;
      let bestFree = 9999;
      for (let p = 0; p < parked.length; p++) {
        const pk = parked[p];
        if (pk >>> 7 === c) {
          const free = pk & 0x7f;
          if (free > 0 && free < bestFree) {
            bestFree = free;
            bestP = p;
          }
        }
      }

      if (bestP !== -1) {
        headMask &= ~bit;
        const nextFree = bestFree - 1;
        boarded++;
        changed = true;
        if (nextFree === 0) {
          parked.splice(bestP, 1);
          departed++;
        } else {
          parked[bestP] = (c << 7) | nextFree;
        }
      }
    }

    if (headMask === 0) {
      qBase += rowLen;
      if (qBase < qLen) {
        const take = Math.min(HEAD_ROW_SIZE, qLen - qBase);
        headMask = (1 << take) - 1;
        changed = true;
      }
    }

    if (!changed) break;
  }

  if (parked.length > 1) sortSmallInts(parked);
  return {parked, qBase, headMask, boarded, departed};
}

export interface SolverContext {
  n: number;
  colors: Uint8Array;
  caps: Uint8Array;
  colorMaskLo: Uint32Array;
  colorMaskHi: Uint32Array;
  directLo: Uint32Array;
  directHi: Uint32Array;
  ancLo: Uint32Array;
  ancHi: Uint32Array;
  queue: Uint8Array;
  fullLo: number;
  fullHi: number;
  // Reusable scratch buffers for minFutureBaysExceeded
  minCap: Uint8Array;
  minParkedFree: Uint8Array;
  seenPrev: Uint16Array;
  seenCurr: Uint16Array;
  nextSeenDist: Uint16Array;
}

export function createSolverContext(
  vehicles: readonly SolverVehicle[],
  dep: DependencyGraph,
  queue: Uint8Array,
): SolverContext {
  const n = vehicles.length;
  const colors = new Uint8Array(n);
  const caps = new Uint8Array(n);
  const colorMaskLo = new Uint32Array(8);
  const colorMaskHi = new Uint32Array(8);
  let fullLo = 0;
  let fullHi = 0;
  for (let i = 0; i < n; i++) {
    const v = vehicles[i];
    colors[i] = v.color;
    caps[i] = v.capacity;
    if (i < 32) {
      fullLo = (fullLo | (1 << i)) >>> 0;
      colorMaskLo[v.color] = (colorMaskLo[v.color] | (1 << i)) >>> 0;
    } else {
      fullHi = (fullHi | (1 << (i - 32))) >>> 0;
      colorMaskHi[v.color] = (colorMaskHi[v.color] | (1 << (i - 32))) >>> 0;
    }
  }
  return {
    n,
    colors,
    caps,
    colorMaskLo,
    colorMaskHi,
    directLo: dep.directLo,
    directHi: dep.directHi,
    ancLo: dep.ancLo,
    ancHi: dep.ancHi,
    queue,
    fullLo,
    fullHi,
    minCap: new Uint8Array(8),
    minParkedFree: new Uint8Array(8),
    seenPrev: new Uint16Array(8),
    seenCurr: new Uint16Array(8),
    nextSeenDist: new Uint16Array(8),
  };
}

/**
 * 100% sound lower bound on bays simultaneously required before any bay can free up.
 * Never returns true on a solvable state (zero false positives).
 * Assumes state has already been passed through settleQueue.
 */
function minFutureBaysExceeded(
  ctx: SolverContext,
  aliveLo: number,
  aliveHi: number,
  parked: readonly number[],
  qBase: number,
  headMask: number,
  maxBays: number,
): boolean {
  const qLen = ctx.queue.length;
  if (qBase >= qLen && headMask === 0) return false;
  const pCount = parked.length;
  if (pCount >= maxBays) return true;

  const {minCap, minParkedFree, seenPrev, seenCurr, colorMaskLo, colorMaskHi, ancLo, ancHi, queue} =
    ctx;

  minCap.fill(255);
  for (let i = 0; i < ctx.n; i++) {
    const alive = i < 32 ? (aliveLo & (1 << i)) !== 0 : (aliveHi & (1 << (i - 32))) !== 0;
    if (!alive) continue;
    const c = ctx.colors[i];
    const cap = ctx.caps[i];
    if (cap < minCap[c]) minCap[c] = cap;
  }

  minParkedFree.fill(255);
  let parkedMask = 0;
  for (let p = 0; p < pCount; p++) {
    const pk = parked[p];
    const c = pk >>> 7;
    const free = pk & 0x7f;
    parkedMask |= 1 << c;
    if (free < minParkedFree[c]) minParkedFree[c] = free;
  }

  seenPrev.fill(0);
  seenCurr.fill(0);

  let rBase = qBase;
  let rMask = headMask;
  const maxRows = 28;
  for (let step = 0; step < maxRows && rBase < qLen; step++) {
    const rowLen = Math.min(HEAD_ROW_SIZE, qLen - rBase);
    let rowMaskColors = 0;
    for (let i = 0; i < rowLen; i++) {
      if ((rMask & (1 << i)) === 0) continue;
      const c = queue[rBase + i];
      seenCurr[c]++;
      rowMaskColors |= 1 << c;
    }

    // If any already-parked vehicle can depart inside this row, stop before applying row bound
    let parkedCanDepart = false;
    let pm = parkedMask;
    while (pm !== 0) {
      const c = 31 - Math.clz32(pm & -pm);
      pm &= pm - 1;
      if (seenCurr[c] >= minParkedFree[c]) {
        parkedCanDepart = true;
        break;
      }
    }
    if (parkedCanDepart) break;

    // Unparked colors from strictly prior rows that STILL cannot depart through this row
    let pinnedMask = 0;
    let pinnedCount = 0;
    let zeroAliveLo = aliveLo;
    let zeroAliveHi = aliveHi;
    for (let c = 0; c < 8; c++) {
      if (seenCurr[c] > 0) {
        zeroAliveLo = (zeroAliveLo & ~colorMaskLo[c]) >>> 0;
        zeroAliveHi = (zeroAliveHi & ~colorMaskHi[c]) >>> 0;
        if ((parkedMask & (1 << c)) === 0 && seenPrev[c] > 0 && seenCurr[c] < minCap[c]) {
          pinnedMask |= 1 << c;
          pinnedCount++;
        }
      }
    }

    // All unparked colors in this row with seenCurr[c] < minCap[c] must stay pinned simultaneously
    let newPinnedCount = 0;
    let anyNewCanDepart = false;
    let rm = rowMaskColors & ~parkedMask;
    while (rm !== 0) {
      const c = 31 - Math.clz32(rm & -rm);
      rm &= rm - 1;
      if (minCap[c] === 255) return true; // no vehicle of required color left
      const isPinned = (pinnedMask & (1 << c)) !== 0;
      const baseBays = pCount + pinnedCount + (isPinned ? 0 : 1);
      if (baseBays > maxBays) return true;

      if (seenCurr[c] < minCap[c]) {
        if (!isPinned) newPinnedCount++;
      } else {
        anyNewCanDepart = true;
      }

      // Check minimum unboardable transitive blockers required to extract ANY alive vehicle of color c
      if (baseBays < maxBays + 1) {
        let mLo = (aliveLo & colorMaskLo[c]) >>> 0;
        let mHi = (aliveHi & colorMaskHi[c]) >>> 0;
        let minExtra = 999;
        while (mLo !== 0) {
          const v = 31 - Math.clz32(mLo & -mLo);
          mLo = (mLo & (mLo - 1)) >>> 0;
          const ex =
            popcount32(ancLo[v] & zeroAliveLo) + popcount32(ancHi[v] & zeroAliveHi);
          if (ex < minExtra) {
            minExtra = ex;
            if (minExtra === 0) break;
          }
        }
        if (minExtra > 0) {
          while (mHi !== 0) {
            const v = 32 + (31 - Math.clz32(mHi & -mHi));
            mHi = (mHi & (mHi - 1)) >>> 0;
            const ex =
              popcount32(ancLo[v] & zeroAliveLo) + popcount32(ancHi[v] & zeroAliveHi);
            if (ex < minExtra) {
              minExtra = ex;
              if (minExtra === 0) break;
            }
          }
        }
        if (minExtra < 999 && baseBays + minExtra > maxBays) return true;
      }
    }

    if (pCount + pinnedCount + newPinnedCount > maxBays) return true;
    if (anyNewCanDepart) break;

    for (let c = 0; c < 8; c++) seenPrev[c] = seenCurr[c];
    rBase += rowLen;
    if (rBase < qLen) {
      rMask = (1 << Math.min(HEAD_ROW_SIZE, qLen - rBase)) - 1;
    }
  }

  return false;
}

function makeMemoKey(
  aliveLo: number,
  aliveHi: number,
  qBase: number,
  headMask: number,
  parked: readonly number[],
): string {
  // Pack up to 4 sorted 10-bit parked entries into an exact JS integer (<= 40 bits)
  let pCode = 0;
  let mult = 1;
  for (let i = 0; i < parked.length; i++) {
    pCode += parked[i] * mult;
    mult *= 1024;
  }
  return `${aliveLo},${aliveHi},${qBase},${headMask},${parked.length},${pCode}`;
}

export type SolveStatus = 'solved' | 'unsolvable' | 'timeout';

export interface SolveResult {
  status: SolveStatus;
  solution?: number[];
  nodes: number;
}

export function solveWithBays(
  ctx: SolverContext,
  startAliveLo: number,
  startAliveHi: number,
  startParked: readonly number[],
  startQBase: number,
  startHeadMask: number,
  maxBays: number,
  nodeBudget: number,
): SolveResult {
  const qLen = ctx.queue.length;
  const s0 = settleQueue(startParked, startQBase, startHeadMask, ctx.queue);
  if (s0.qBase >= qLen && s0.headMask === 0) {
    return {status: 'solved', solution: [], nodes: 1};
  }
  if (minFutureBaysExceeded(ctx, startAliveLo, startAliveHi, s0.parked, s0.qBase, s0.headMask, maxBays)) {
    return {status: 'unsolvable', nodes: 1};
  }

  const visited = new Set<string>();
  const path: number[] = [];
  let nodes = 0;
  let timedOut = false;

  const {n, directLo, directHi, colors, caps, queue, ancLo, ancHi, colorMaskLo, colorMaskHi} = ctx;

  const dfs = (
    aliveLo: number,
    aliveHi: number,
    parked: readonly number[],
    qBase: number,
    headMask: number,
  ): boolean => {
    nodes++;
    if (nodes > nodeBudget) {
      timedOut = true;
      return false;
    }

    const key = makeMemoKey(aliveLo, aliveHi, qBase, headMask, parked);
    if (visited.has(key)) return false;
    visited.add(key);

    if (parked.length >= maxBays) return false;

    // Gather headRow colors & nearest blocker mask for heuristic move ordering
    let headColorMask = 0;
    const rowLen = Math.min(HEAD_ROW_SIZE, qLen - qBase);
    for (let i = 0; i < rowLen; i++) {
      if ((headMask & (1 << i)) !== 0) headColorMask |= 1 << queue[qBase + i];
    }

    // Distance to next appearance of each color within next 40 passengers
    const dist = ctx.nextSeenDist;
    dist.fill(999);
    const lookEnd = Math.min(qLen, qBase + 45);
    for (let k = qBase; k < lookEnd; k++) {
      const c = queue[k];
      const d = k - qBase;
      if (d < dist[c]) dist[c] = d;
    }

    // Direct blockers of any alive vehicle of a headRow color
    let blockerOfHeadLo = 0;
    let blockerOfHeadHi = 0;
    let hm = headColorMask;
    while (hm !== 0) {
      const c = 31 - Math.clz32(hm & -hm);
      hm &= hm - 1;
      let mLo = (aliveLo & colorMaskLo[c]) >>> 0;
      while (mLo !== 0) {
        const v = 31 - Math.clz32(mLo & -mLo);
        mLo = (mLo & (mLo - 1)) >>> 0;
        blockerOfHeadLo = (blockerOfHeadLo | ancLo[v]) >>> 0;
        blockerOfHeadHi = (blockerOfHeadHi | ancHi[v]) >>> 0;
      }
      let mHi = (aliveHi & colorMaskHi[c]) >>> 0;
      while (mHi !== 0) {
        const v = 32 + (31 - Math.clz32(mHi & -mHi));
        mHi = (mHi & (mHi - 1)) >>> 0;
        blockerOfHeadLo = (blockerOfHeadLo | ancLo[v]) >>> 0;
        blockerOfHeadHi = (blockerOfHeadHi | ancHi[v]) >>> 0;
      }
    }

    // Collect ray-clear alive moves and their settled outcomes
    const moves: Array<{
      id: number;
      score: number;
      nLo: number;
      nHi: number;
      settled: SettleResult;
    }> = [];

    for (let i = 0; i < n; i++) {
      const isLo = i < 32;
      const bit = isLo ? 1 << i : 1 << (i - 32);
      if (isLo ? (aliveLo & bit) === 0 : (aliveHi & bit) === 0) continue;
      if ((directLo[i] & aliveLo) !== 0 || (directHi[i] & aliveHi) !== 0) continue;

      const c = colors[i];
      const cap = caps[i];
      const nextParked = parked.slice();
      nextParked.push(packParked(c, cap));
      const settled = settleQueue(nextParked, qBase, headMask, queue);

      const nLo = isLo ? (aliveLo & ~bit) >>> 0 : aliveLo;
      const nHi = isLo ? aliveHi : (aliveHi & ~bit) >>> 0;

      if (settled.qBase >= qLen && settled.headMask === 0) {
        path.push(i);
        return true;
      }
      if (minFutureBaysExceeded(ctx, nLo, nHi, settled.parked, settled.qBase, settled.headMask, maxBays)) {
        continue;
      }

      const isBlocker = isLo ? (blockerOfHeadLo & bit) !== 0 : (blockerOfHeadHi & bit) !== 0;
      const inHead = (headColorMask & (1 << c)) !== 0;
      const sc =
        settled.departed * 2000 +
        (inHead ? 600 : 0) +
        settled.boarded * 35 +
        (maxBays - settled.parked.length) * 180 +
        (isBlocker ? 260 : 0) -
        dist[c] * 4 -
        cap;

      moves.push({id: i, score: sc, nLo, nHi, settled});
    }

    if (moves.length > 1) {
      moves.sort((a, b) => b.score - a.score);
    }

    for (let m = 0; m < moves.length; m++) {
      const mv = moves[m];
      path.push(mv.id);
      if (dfs(mv.nLo, mv.nHi, mv.settled.parked, mv.settled.qBase, mv.settled.headMask)) {
        return true;
      }
      path.pop();
      if (timedOut) return false;
    }

    return false;
  };

  const ok = dfs(startAliveLo, startAliveHi, s0.parked, s0.qBase, s0.headMask);
  if (ok) return {status: 'solved', solution: path, nodes};
  if (timedOut) return {status: 'timeout', nodes};
  return {status: 'unsolvable', nodes};
}

export interface VerifySolutionResult {
  valid: boolean;
  setupMoves: number;
  maxBaysUsed: number;
  reason?: string;
}

export function verifySolution(
  vehicles: readonly SolverVehicle[],
  obstacles: readonly SolverObstacle[],
  rows: number,
  cols: number,
  queue: Uint8Array,
  solution: readonly number[],
  openBays: number = OPEN_BAYS,
): VerifySolutionResult {
  const n = vehicles.length;
  if (solution.length !== n) {
    return {valid: false, setupMoves: 0, maxBaysUsed: 0, reason: `len ${solution.length} != ${n}`};
  }
  const grid = buildInitialGrid(rows, cols, vehicles, obstacles);
  if (!grid) {
    return {valid: false, setupMoves: 0, maxBaysUsed: 0, reason: 'invalid grid/overlap'};
  }

  const used = new Uint8Array(n);
  let parked: number[] = [];
  let qBase = 0;
  let headMask = queue.length > 0 ? (1 << Math.min(HEAD_ROW_SIZE, queue.length)) - 1 : 0;
  let maxBaysUsed = 0;
  let setupMoves = 0;

  for (let step = 0; step < n; step++) {
    const id = solution[step];
    if (!Number.isInteger(id) || id < 0 || id >= n) {
      return {valid: false, setupMoves, maxBaysUsed, reason: `bad id ${id} at step ${step}`};
    }
    if (used[id]) {
      return {valid: false, setupMoves, maxBaysUsed, reason: `dup id ${id}`};
    }
    const v = vehicles[id];
    if (!isRayClearOnGrid(grid, rows, cols, v.row, v.col, v.dir, v.length, v.id)) {
      return {valid: false, setupMoves, maxBaysUsed, reason: `blocked id ${id} at step ${step}`};
    }
    if (parked.length >= openBays) {
      return {valid: false, setupMoves, maxBaysUsed, reason: `no free bay at step ${step}`};
    }

    // Check if this vehicle matches any currently waiting headRow passenger BEFORE boarding
    let matchesHead = false;
    const rowLen = Math.min(HEAD_ROW_SIZE, queue.length - qBase);
    for (let i = 0; i < rowLen; i++) {
      if ((headMask & (1 << i)) !== 0 && queue[qBase + i] === v.color) {
        matchesHead = true;
        break;
      }
    }
    if (!matchesHead) setupMoves++;

    used[id] = 1;
    stampVehicle(grid, cols, v.row, v.col, v.dir, v.length, -1);

    const nextParked = parked.slice();
    nextParked.push(packParked(v.color, v.capacity));
    if (nextParked.length > maxBaysUsed) maxBaysUsed = nextParked.length;

    const settled = settleQueue(nextParked, qBase, headMask, queue);
    parked = settled.parked;
    qBase = settled.qBase;
    headMask = settled.headMask;
  }

  if (qBase < queue.length || headMask !== 0 || parked.length !== 0) {
    return {
      valid: false,
      setupMoves,
      maxBaysUsed,
      reason: `leftover qBase=${qBase}/${queue.length} headMask=${headMask} parked=${parked.length}`,
    };
  }
  return {valid: true, setupMoves, maxBaysUsed};
}

export interface AnalyzeOptions {
  knownSolution?: readonly number[];
  hintBays?: number;
  maxBaysBudget?: number;
  proveLessBudget?: number;
  trapBudget?: number;
  skipTrapCheck?: boolean;
  /** Optional early-abort trap ratio upper bound (returns exact=false if exceeded) */
  maxAllowedTrapRatio?: number;
  /** Optional early-abort trap ratio lower bound (returns exact=false if unreachable) */
  minAllowedTrapRatio?: number;
  /** Must also run independent solveWithBays(..., 4) even if knownSolution is provided */
  independentSolve?: boolean;
}

export interface LevelAnalysis {
  solvable: boolean;
  exact: boolean;
  solution: number[];
  metrics: LevelMetrics;
  freeMoves: number;
  trapMoves: number;
  numColors: number;
  reason?: string;
}

export function analyzeLevel(
  vehicles: readonly SolverVehicle[],
  obstacles: readonly SolverObstacle[],
  rows: number,
  cols: number,
  queueBlocks: readonly CompactQueueBlock[],
  opts: AnalyzeOptions = {},
): LevelAnalysis {
  const emptyMetrics: LevelMetrics = {
    score: 0,
    baysNeeded: 0,
    depth: 0,
    trapRatio: 0,
    setupMoves: 0,
    mutualClusters: 0,
    solutionLength: vehicles.length,
    queueAlternation: 0,
  };

  const n = vehicles.length;
  const colorSet = new Uint8Array(8);
  const seatCounts = new Int32Array(8);
  for (let i = 0; i < n; i++) {
    colorSet[vehicles[i].color] = 1;
    seatCounts[vehicles[i].color] += vehicles[i].capacity;
  }
  let numColors = 0;
  for (let c = 0; c < 8; c++) if (colorSet[c]) numColors++;

  const queue = expandQueueBlocks(queueBlocks);
  const paxCounts = new Int32Array(8);
  for (let i = 0; i < queue.length; i++) paxCounts[queue[i]]++;
  for (let c = 0; c < 8; c++) {
    if (seatCounts[c] !== paxCounts[c]) {
      return {
        solvable: false,
        exact: false,
        solution: [],
        metrics: emptyMetrics,
        freeMoves: 0,
        trapMoves: 0,
        numColors,
        reason: `color ${c} mismatch seats=${seatCounts[c]} pax=${paxCounts[c]}`,
      };
    }
  }

  const dep = computeDependencyGraph(vehicles, rows, cols, obstacles);
  if (dep.hasCycle) {
    return {
      solvable: false,
      exact: true,
      solution: [],
      metrics: emptyMetrics,
      freeMoves: 0,
      trapMoves: 0,
      numColors,
      reason: 'cycle or obstacle on ray',
    };
  }

  const ctx = createSolverContext(vehicles, dep, queue);
  const maxBaysBudget = opts.maxBaysBudget ?? 20000;
  const proveLessBudget = opts.proveLessBudget ?? 20000;
  const trapBudget = opts.trapBudget ?? 10000;

  let solution: number[] | null = null;
  let upperBays = OPEN_BAYS;
  let setupMoves = 0;

  if (opts.knownSolution && opts.knownSolution.length === n) {
    const chk = verifySolution(vehicles, obstacles, rows, cols, queue, opts.knownSolution, OPEN_BAYS);
    if (chk.valid) {
      solution = opts.knownSolution.slice();
      upperBays = chk.maxBaysUsed;
      setupMoves = chk.setupMoves;
    } else if (!opts.independentSolve) {
      return {
        solvable: false,
        exact: false,
        solution: [],
        metrics: emptyMetrics,
        freeMoves: 0,
        trapMoves: 0,
        numColors,
        reason: `knownSolution invalid: ${chk.reason}`,
      };
    }
  }

  if (!solution || opts.independentSolve) {
    const res4 = solveWithBays(ctx, ctx.fullLo, ctx.fullHi, [], 0, 0, OPEN_BAYS, maxBaysBudget);
    if (res4.status !== 'solved' || !res4.solution) {
      return {
        solvable: false,
        exact: res4.status === 'unsolvable',
        solution: [],
        metrics: emptyMetrics,
        freeMoves: 0,
        trapMoves: 0,
        numColors,
        reason: `4-bay solve ${res4.status}`,
      };
    }
    if (!solution) {
      solution = res4.solution;
      const chk = verifySolution(vehicles, obstacles, rows, cols, queue, solution, OPEN_BAYS);
      upperBays = chk.maxBaysUsed;
      setupMoves = chk.setupMoves;
    }
  }

  // Exact baysNeeded: smallest b in 1..upperBays such that solvable(b) and provably unsolvable(b-1)
  let exact = true;
  let baysNeeded = upperBays;
  if (opts.hintBays && opts.hintBays >= 1 && opts.hintBays <= upperBays) {
    // Fast path: check hintBays - 1 first
    if (opts.hintBays > 1) {
      const less = solveWithBays(ctx, ctx.fullLo, ctx.fullHi, [], 0, 0, opts.hintBays - 1, proveLessBudget);
      if (less.status === 'unsolvable') {
        if (upperBays === opts.hintBays) {
          baysNeeded = opts.hintBays;
        } else {
          // upperBays > hintBays; check downward from upperBays - 1 to hintBays
          baysNeeded = upperBays;
          for (let b = upperBays - 1; b >= opts.hintBays; b--) {
            const rb = solveWithBays(ctx, ctx.fullLo, ctx.fullHi, [], 0, 0, b, proveLessBudget);
            if (rb.status === 'solved') baysNeeded = b;
            else if (rb.status === 'unsolvable') break;
            else {
              exact = false;
              break;
            }
          }
        }
      } else if (less.status === 'solved') {
        baysNeeded = opts.hintBays - 1;
        for (let b = baysNeeded - 1; b >= 1; b--) {
          const rb = solveWithBays(ctx, ctx.fullLo, ctx.fullHi, [], 0, 0, b, proveLessBudget);
          if (rb.status === 'solved') baysNeeded = b;
          else if (rb.status === 'unsolvable') break;
          else {
            exact = false;
            break;
          }
        }
      } else {
        exact = false;
      }
    } else {
      const r1 = solveWithBays(ctx, ctx.fullLo, ctx.fullHi, [], 0, 0, 1, proveLessBudget);
      if (r1.status === 'solved') baysNeeded = 1;
      else if (r1.status === 'timeout') exact = false;
    }
  } else {
    for (let b = upperBays - 1; b >= 1; b--) {
      const rb = solveWithBays(ctx, ctx.fullLo, ctx.fullHi, [], 0, 0, b, proveLessBudget);
      if (rb.status === 'solved') {
        baysNeeded = b;
      } else if (rb.status === 'unsolvable') {
        break;
      } else {
        exact = false;
        break;
      }
    }
  }

  // Exact trapRatio: share of initially ray-clear moves leading to an unsolvable state under 4 open bays
  let freeMoves = 0;
  let trapMoves = 0;
  if (!opts.skipTrapCheck && exact) {
    const freeIds: number[] = [];
    for (let i = 0; i < n; i++) {
      if (dep.directLo[i] === 0 && dep.directHi[i] === 0) freeIds.push(i);
    }
    freeMoves = freeIds.length;
    const solFirst = solution[0];

    for (let k = 0; k < freeIds.length; k++) {
      const id = freeIds[k];
      if (id === solFirst) continue; // known safe move
      const v = vehicles[id];

      // Fast exact O(n) safe-move check: splice id to front of known solution
      let provenSafe = false;
      const spliced: number[] = [id];
      for (let s = 0; s < solution.length; s++) {
        if (solution[s] !== id) spliced.push(solution[s]);
      }
      if (verifySolution(vehicles, obstacles, rows, cols, queue, spliced, OPEN_BAYS).valid) {
        provenSafe = true;
      } else {
        // Also try placing id first while swapping it with an earlier same-color same-capacity vehicle
        const idPos = solution.indexOf(id);
        for (let s = 0; s < idPos; s++) {
          const other = solution[s];
          if (vehicles[other].color === v.color && vehicles[other].capacity === v.capacity) {
            const swapped: number[] = [id];
            for (let t = 0; t < solution.length; t++) {
              if (t === s) continue;
              swapped.push(t === idPos ? other : solution[t]);
            }
            if (verifySolution(vehicles, obstacles, rows, cols, queue, swapped, OPEN_BAYS).valid) {
              provenSafe = true;
              break;
            }
          }
        }
      }

      if (!provenSafe) {
        const isLo = id < 32;
        const nLo = isLo ? (ctx.fullLo & ~(1 << id)) >>> 0 : ctx.fullLo;
        const nHi = isLo ? ctx.fullHi : (ctx.fullHi & ~(1 << (id - 32))) >>> 0;
        const res = solveWithBays(ctx, nLo, nHi, [packParked(v.color, v.capacity)], 0, 0, OPEN_BAYS, trapBudget);
        if (res.status === 'unsolvable') {
          trapMoves++;
          if (
            opts.maxAllowedTrapRatio !== undefined &&
            trapMoves / freeMoves > opts.maxAllowedTrapRatio + 1e-6
          ) {
            exact = false;
            break;
          }
        } else if (res.status === 'timeout') {
          exact = false;
          break;
        }
      }
      if (opts.minAllowedTrapRatio !== undefined) {
        const remaining = freeIds.length - 1 - k;
        if ((trapMoves + remaining) / freeMoves < opts.minAllowedTrapRatio - 1e-6) {
          exact = false;
          break;
        }
      }
    }
  }

  const trapRatio = freeMoves > 0 ? Math.round((trapMoves / freeMoves) * 1000) / 1000 : 0;
  const qa = computeQueueAlternation(queueBlocks);
  const {score, queueAlternation} = computeDifficultyScore({
    baysNeeded,
    depth: dep.depth,
    trapRatio,
    setupMoves,
    vehicleCount: n,
    colorCount: numColors,
    obstacles: obstacles.length,
    queueAlternation: qa,
  });

  return {
    solvable: true,
    exact,
    solution,
    freeMoves,
    trapMoves,
    numColors,
    metrics: {
      score,
      baysNeeded,
      depth: dep.depth,
      trapRatio,
      setupMoves,
      mutualClusters: dep.mutualClusters,
      solutionLength: solution.length,
      queueAlternation,
    },
  };
}

export function vehiclesToDefs(vehicles: readonly SolverVehicle[]): VehicleDef[] {
  return vehicles.map((v) => ({
    id: v.id,
    row: v.row,
    col: v.col,
    dir: v.dir,
    kind: v.length === 2 ? 'car' : v.length === 3 ? 'shortBus' : 'longBus',
    length: v.length,
    capacity: v.capacity,
    color: v.color as ColorId,
  }));
}
