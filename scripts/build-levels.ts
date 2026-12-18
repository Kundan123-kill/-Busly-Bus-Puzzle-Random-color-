import fs from 'node:fs';
import path from 'node:path';
import {
  getThemeIndexForLevel,
  getTrackShapeIndexForLevel,
} from '../src/config/constants';
import {
  computeDifficultyScore,
  computeQueueAlternation,
  DIFFICULTY_WEIGHTS,
  DIR_LIST,
  dirToCode,
  getLevelTargetParams,
  getMinSetupMovesForLevel,
  type LevelParamTarget,
  OBSTACLE_CELL,
  obsKindToCode,
  TIER_ORDER,
} from '../src/game/levelSpecs';
import {hashSeed, SeededRng} from '../src/game/rng';
import {
  analyzeLevel,
  computeDependencyGraph,
  type DependencyGraph,
  expandQueueBlocks,
  isRayClearOnGrid,
  type LevelAnalysis,
  mergeQueueBlocks,
  OPEN_BAYS,
  type SolverObstacle,
  type SolverVehicle,
  stampObstacle,
  stampVehicle,
  verifySolution,
} from '../src/game/solver';
import type {
  CompactLevelEntry,
  CompactLevelFile,
  CompactObstacle,
  CompactQueueBlock,
  CompactVehicle,
  Direction,
  ObstacleKind,
  TierId,
} from '../src/types/game';

const TOTAL_LEVELS = 1000;
const PALETTE = [0, 5, 2, 6, 4, 1, 3, 7] as const;

interface PlacedSlot {
  row: number;
  col: number;
  dir: Direction;
  length: 2 | 3 | 4;
}

const NEIGHBORS: readonly [number, number][] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

function isEmptyIsolated(grid: Int16Array, rows: number, cols: number, r: number, c: number): boolean {
  if (grid[r * cols + c] !== -1) return false;
  if (r > 0 && grid[(r - 1) * cols + c] === -1) return false;
  if (r < rows - 1 && grid[(r + 1) * cols + c] === -1) return false;
  if (c > 0 && grid[r * cols + (c - 1)] === -1) return false;
  if (c < cols - 1 && grid[r * cols + (c + 1)] === -1) return false;
  return true;
}

function canPlaceBody(
  grid: Int16Array,
  rows: number,
  cols: number,
  row: number,
  col: number,
  vertical: boolean,
  length: number,
): boolean {
  if (row < 0 || col < 0) return false;
  if (vertical && row + length > rows) return false;
  if (!vertical && col + length > cols) return false;
  for (let i = 0; i < length; i++) {
    const r = vertical ? row + i : row;
    const c = vertical ? col : col + i;
    if (grid[r * cols + c] !== -1) return false;
  }
  return true;
}

function placeObstacles(
  rows: number,
  cols: number,
  count: number,
  rng: SeededRng,
): SolverObstacle[] {
  if (count <= 0) return [];
  const grid = new Int16Array(rows * cols).fill(-1);
  const out: SolverObstacle[] = [];

  // Ensure at least one broken-down van (1x2) appears when count >= 2 for visual variety
  const kinds: ObstacleKind[] = [];
  if (count >= 2) {
    kinds.push('van');
    for (let i = 1; i < count; i++) {
      const roll = rng.next();
      kinds.push(roll < 0.44 ? 'cone' : roll < 0.84 ? 'barrier' : 'van');
    }
    rng.shuffle(kinds);
  } else {
    kinds.push(rng.chance(0.45) ? 'cone' : rng.chance(0.75) ? 'barrier' : 'van');
  }

  // Prefer mild interior positions (avoid outer rim corners and crowding together)
  for (const kind of kinds) {
    let placed = false;
    for (let tries = 0; tries < 80; tries++) {
      const orient: 'h' | 'v' = kind === 'van' && rng.chance(0.5) ? 'v' : 'h';
      const maxR = kind === 'van' && orient === 'v' ? rows - 3 : rows - 2;
      const maxC = kind === 'van' && orient === 'h' ? cols - 3 : cols - 2;
      const r = rng.int(1, Math.max(1, maxR));
      const c = rng.int(1, Math.max(1, maxC));
      // Keep >= 1 empty/vehicle cell spacing from existing obstacles when possible
      if (tries < 50) {
        let tooClose = false;
        const cells: Array<[number, number]> =
          kind === 'van'
            ? orient === 'v'
              ? [[r, c], [r + 1, c]]
              : [[r, c], [r, c + 1]]
            : [[r, c]];
        for (const [cr, cc] of cells) {
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              const nr = cr + dr;
              const nc = cc + dc;
              if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && grid[nr * cols + nc] === OBSTACLE_CELL) {
                tooClose = true;
              }
            }
          }
        }
        if (tooClose) continue;
      }
      const obs: SolverObstacle = {row: r, col: c, kind, orient};
      if (stampObstacle(grid, rows, cols, obs, OBSTACLE_CELL)) {
        out.push(obs);
        placed = true;
        break;
      }
    }
    if (!placed) {
      // Fallback: place 1x1 cone anywhere open
      for (let tries = 0; tries < 40; tries++) {
        const obs: SolverObstacle = {
          row: rng.int(1, rows - 2),
          col: rng.int(1, cols - 2),
          kind: 'cone',
          orient: 'h',
        };
        if (stampObstacle(grid, rows, cols, obs, OBSTACLE_CELL)) {
          out.push(obs);
          break;
        }
      }
    }
  }
  return out;
}

interface BuiltLayout {
  slots: PlacedSlot[];
  obstacles: SolverObstacle[];
  depth: number;
}

/**
 * Depth-guided inside-out reverse placement.
 * Every vehicle is placed with a clear ray past all previously placed vehicles & obstacles,
 * guaranteeing a deadlock-free DAG whose longest blocking chain equals `maxTailDepth`.
 */
function buildDepthGuidedLayout(
  rows: number,
  cols: number,
  targetVeh: number,
  minDepth: number,
  targetDepth: number,
  maxDepth: number,
  obstacles: readonly SolverObstacle[],
  allowLongBus: boolean,
  longBusWeight: number,
  wCar: number,
  rng: SeededRng,
): BuiltLayout {
  const totalCells = rows * cols;
  const grid = new Int16Array(totalCells).fill(-1);
  for (const obs of obstacles) stampObstacle(grid, rows, cols, obs, OBSTACLE_CELL);

  const orientMask = new Uint8Array(totalCells);
  // Track max tailDepth+1 of any previously placed vehicle whose exit ray passes through cell i
  const rayDepth = new Uint8Array(totalCells);
  const seenStamp = new Uint16Array(totalCells);
  let stampSeq = 1;

  const placed: PlacedSlot[] = [];
  let filled = obstacles.reduce((a, o) => a + (o.kind === 'van' ? 2 : 1), 0);
  let hCount = 0;
  let vCount = 0;
  let currentMaxDepth = 0;

  let evalAdj = 0;
  let evalIsolated = 0;
  let evalSameOrient = 0;

  const markRayDepth = (row: number, col: number, dir: Direction, len: number, dPlus1: number) => {
    if (dir === 'up') {
      for (let r = row - 1; r >= 0; r--) {
        const idx = r * cols + col;
        if (dPlus1 > rayDepth[idx]) rayDepth[idx] = dPlus1;
      }
    } else if (dir === 'down') {
      for (let r = row + len; r < rows; r++) {
        const idx = r * cols + col;
        if (dPlus1 > rayDepth[idx]) rayDepth[idx] = dPlus1;
      }
    } else if (dir === 'left') {
      for (let c = col - 1; c >= 0; c--) {
        const idx = row * cols + c;
        if (dPlus1 > rayDepth[idx]) rayDepth[idx] = dPlus1;
      }
    } else {
      for (let c = col + len; c < cols; c++) {
        const idx = row * cols + c;
        if (dPlus1 > rayDepth[idx]) rayDepth[idx] = dPlus1;
      }
    }
  };

  const getBodyNewDepth = (row: number, col: number, vertical: boolean, len: number): number => {
    let best = 0;
    for (let i = 0; i < len; i++) {
      const r = vertical ? row + i : row;
      const c = vertical ? col : col + i;
      const rd = rayDepth[r * cols + c];
      if (rd > best) best = rd;
    }
    return best;
  };

  const evaluatePacking = (
    row: number,
    col: number,
    vertical: boolean,
    len: number,
    borderWeight: number,
  ) => {
    const dir: Direction = vertical ? 'down' : 'right';
    const myOrient = vertical ? 2 : 1;
    stampVehicle(grid, cols, row, col, dir, len, 999);
    stampSeq++;
    if (stampSeq >= 65000) {
      seenStamp.fill(0);
      stampSeq = 1;
    }
    let adj = 0;
    let isolated = 0;
    let sameOrient = 0;
    for (let i = 0; i < len; i++) {
      const r = vertical ? row + i : row;
      const c = vertical ? col : col + i;
      for (let k = 0; k < 4; k++) {
        const nr = r + NEIGHBORS[k][0];
        const nc = c + NEIGHBORS[k][1];
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) {
          adj += borderWeight;
          continue;
        }
        const idx = nr * cols + nc;
        const val = grid[idx];
        if (val !== -1 && val !== 999) {
          adj += 1.4;
          const isSide = vertical ? NEIGHBORS[k][0] === 0 : NEIGHBORS[k][1] === 0;
          if (isSide && orientMask[idx] === myOrient) sameOrient++;
        } else if (val === -1 && seenStamp[idx] !== stampSeq) {
          seenStamp[idx] = stampSeq;
          if (isEmptyIsolated(grid, rows, cols, nr, nc)) isolated++;
        }
      }
    }
    stampVehicle(grid, cols, row, col, dir, len, -1);
    evalAdj = adj;
    evalIsolated = isolated;
    evalSameOrient = sameOrient;
  };

  const centerR = (rows - 1) / 2;
  const centerC = (cols - 1) / 2;
  const MAX_TOP = 6;
  const topR = new Int16Array(MAX_TOP);
  const topC = new Int16Array(MAX_TOP);
  const topD = new Uint8Array(MAX_TOP);
  const topS = new Float64Array(MAX_TOP);
  const topDepth = new Uint8Array(MAX_TOP);

  const insertTop = (
    count: number,
    limit: number,
    r: number,
    c: number,
    dIdx: number,
    score: number,
    nd: number,
  ): number => {
    if (count === limit && score <= topS[count - 1]) return count;
    let pos = count < limit ? count : limit - 1;
    while (pos > 0 && score > topS[pos - 1]) {
      topR[pos] = topR[pos - 1];
      topC[pos] = topC[pos - 1];
      topD[pos] = topD[pos - 1];
      topS[pos] = topS[pos - 1];
      topDepth[pos] = topDepth[pos - 1];
      pos--;
    }
    topR[pos] = r;
    topC[pos] = c;
    topD[pos] = dIdx;
    topS[pos] = score;
    topDepth[pos] = nd;
    return count < limit ? count + 1 : limit;
  };

  const wShort = Math.max(0.05, 1 - wCar - (allowLongBus ? longBusWeight : 0));
  const wantHighDepth = targetDepth >= 11;

  for (let iter = 0; iter < targetVeh + 4 && placed.length < targetVeh; iter++) {
    const fillRatio = filled / totalCells;
    const remVeh = targetVeh - placed.length;
    const remCells = totalCells - filled;
    const avgNeeded = remCells / Math.max(1, remVeh);

    let prefLen: 2 | 3 | 4;
    if (allowLongBus && placed.length < 3 && avgNeeded >= 2.75 && rng.chance(longBusWeight)) {
      prefLen = 4;
    } else if (avgNeeded <= 2.8 || fillRatio > 0.56) {
      prefLen = 2;
    } else if (avgNeeded <= 3.15) {
      prefLen = rng.chance(Math.max(wCar, 0.76)) ? 2 : 3;
    } else {
      const roll = rng.next();
      prefLen = roll < wCar ? 2 : roll < wCar + wShort ? 3 : allowLongBus ? 4 : 3;
    }

    const lenOrder: Array<2 | 3 | 4> =
      avgNeeded <= 2.25
        ? allowLongBus
          ? [2, 3, 4]
          : [2, 3]
        : allowLongBus
          ? prefLen === 4
            ? [4, 3, 2]
            : prefLen === 3
              ? [3, 2, 4]
              : [2, 3, 4]
          : prefLen === 3
            ? [3, 2]
            : [2, 3];

    const isEarly = fillRatio < 0.25 && placed.length < 10;
    const topLimit = wantHighDepth && currentMaxDepth < targetDepth ? 2 : fillRatio > 0.7 ? 4 : MAX_TOP;
    // Keep borderWeight strictly below 1.4 during early/mid fill so interior fills before rim seals
    const borderWeight = fillRatio < 0.72 ? (wantHighDepth ? 0.52 : 0.7) : 1.0;
    const vBal = hCount - vCount >= 1 ? 1.8 : vCount - hCount >= 1 ? -1.2 : 0;
    const hBal = vCount - hCount >= 1 ? 2.0 : hCount - vCount >= 2 ? -1.0 : 0;
    const adjWeight = isEarly ? 1.2 : 1.65 + fillRatio * 0.9;
    const sidePenalty = fillRatio > 0.75 ? 0.85 : 1.15;

    const progress = placed.length / Math.max(1, targetVeh);
    const needDepthNow = currentMaxDepth < minDepth || (currentMaxDepth < targetDepth && progress > 0.15);
    const depthUrgency =
      currentMaxDepth < minDepth
        ? (wantHighDepth ? 16 : 10) + Math.max(0, minDepth - currentMaxDepth - remVeh * 0.4) * 3.5
        : currentMaxDepth < targetDepth
          ? wantHighDepth
            ? 10.5
            : 7.5
          : 0;

    let chosen: PlacedSlot | null = null;
    let chosenDepth = 0;

    for (const len of lenOrder) {
      let topCount = 0;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (grid[r * cols + c] !== -1) continue;
          for (let orient = 0; orient < 2; orient++) {
            const vertical = orient === 0;
            if (!canPlaceBody(grid, rows, cols, r, c, vertical, len)) continue;
            const dA = vertical ? 0 : 2;
            const dB = vertical ? 1 : 3;
            const dirA = DIR_LIST[dA];
            const dirB = DIR_LIST[dB];
            const clearA = isRayClearOnGrid(grid, rows, cols, r, c, dirA, len);
            const clearB = isRayClearOnGrid(grid, rows, cols, r, c, dirB, len);
            if (!clearA && !clearB) continue;

            const midR = vertical ? r + (len - 1) * 0.5 : r;
            const midC = vertical ? c : c + (len - 1) * 0.5;
            const distCenter = Math.abs(midR - centerR) / rows + Math.abs(midC - centerC) / cols;

            const nd = getBodyNewDepth(r, c, vertical, len);
            evaluatePacking(r, c, vertical, len, borderWeight);

            let baseScore =
              evalAdj * adjWeight -
              evalIsolated * 16 -
              evalSameOrient * sidePenalty +
              (vertical ? vBal : hBal);

            if (isEarly && !wantHighDepth) {
              baseScore += (1 - distCenter) * 4.0;
            } else {
              baseScore -= distCenter * (fillRatio < 0.7 ? 1.1 : 0.3);
            }

            // Depth guidance
            if (nd > maxDepth) {
              baseScore -= 85 * (nd - maxDepth);
            } else if (needDepthNow) {
              if (nd === currentMaxDepth + 1) {
                baseScore += depthUrgency;
                // Prefer perpendicular chain turns so rays cover fresh corridors instead of dead-ending at wall
                baseScore += (1 - distCenter) * (wantHighDepth ? 4.5 : 2.0);
              } else if (nd === currentMaxDepth && currentMaxDepth > 0) {
                baseScore += depthUrgency * 0.35;
              }
            } else if (nd > targetDepth) {
              baseScore -= 3.5 * (nd - targetDepth);
            }

            // Encourage rays of depth-extending vehicles to run across the board (more room for next link!)
            if (clearA) {
              let scA = baseScore + rng.next() * 1.1;
              if (wantHighDepth && nd >= currentMaxDepth) {
                const rayLenA = dA === 0 ? r : c;
                scA += Math.min(8, rayLenA) * 0.9;
              }
              topCount = insertTop(topCount, topLimit, r, c, dA, scA, nd);
            }
            if (clearB) {
              let scB = baseScore + rng.next() * 1.1;
              if (wantHighDepth && nd >= currentMaxDepth) {
                const rayLenB = dB === 1 ? rows - (r + len) : cols - (c + len);
                scB += Math.min(8, rayLenB) * 0.9;
              }
              topCount = insertTop(topCount, topLimit, r, c, dB, scB, nd);
            }
          }
        }
      }

      if (topCount > 0) {
        const pick = rng.int(0, topCount - 1);
        chosen = {row: topR[pick], col: topC[pick], dir: DIR_LIST[topD[pick]], length: len};
        chosenDepth = topDepth[pick];
        break;
      }
    }

    if (!chosen) break;
    const isVert = chosen.dir === 'up' || chosen.dir === 'down';
    stampVehicle(grid, cols, chosen.row, chosen.col, chosen.dir, chosen.length, placed.length);
    for (let i = 0; i < chosen.length; i++) {
      const rr = isVert ? chosen.row + i : chosen.row;
      const cc = isVert ? chosen.col : chosen.col + i;
      orientMask[rr * cols + cc] = isVert ? 2 : 1;
    }
    markRayDepth(chosen.row, chosen.col, chosen.dir, chosen.length, chosenDepth + 1);
    if (chosenDepth > currentMaxDepth) currentMaxDepth = chosenDepth;
    placed.push(chosen);
    filled += chosen.length;
    if (isVert) vCount++;
    else hCount++;
  }

  return {slots: placed, obstacles: obstacles.slice(), depth: currentMaxDepth};
}

/**
 * Generates a topological exit order starting with `prefix` (guaranteed ray-clear sequentially).
 */
function completeExitOrder(
  n: number,
  dep: DependencyGraph,
  prefix: readonly number[],
  rng: SeededRng,
): number[] | null {
  let aliveLo = 0;
  let aliveHi = 0;
  for (let i = 0; i < n; i++) {
    if (i < 32) aliveLo = (aliveLo | (1 << i)) >>> 0;
    else aliveHi = (aliveHi | (1 << (i - 32))) >>> 0;
  }

  const order: number[] = [];
  for (let i = 0; i < prefix.length; i++) {
    const id = prefix[i];
    const isLo = id < 32;
    const bit = isLo ? 1 << id : 1 << (id - 32);
    if (isLo ? (aliveLo & bit) === 0 : (aliveHi & bit) === 0) return null;
    if ((dep.directLo[id] & aliveLo) !== 0 || (dep.directHi[id] & aliveHi) !== 0) return null;
    if (isLo) aliveLo = (aliveLo & ~bit) >>> 0;
    else aliveHi = (aliveHi & ~bit) >>> 0;
    order.push(id);
  }

  while (order.length < n) {
    const clear: number[] = [];
    for (let i = 0; i < n; i++) {
      const isLo = i < 32;
      const bit = isLo ? 1 << i : 1 << (i - 32);
      if (isLo ? (aliveLo & bit) === 0 : (aliveHi & bit) === 0) continue;
      if ((dep.directLo[i] & aliveLo) === 0 && (dep.directHi[i] & aliveHi) === 0) {
        clear.push(i);
      }
    }
    if (clear.length === 0) return null;
    const pick = clear[rng.int(0, clear.length - 1)];
    if (pick < 32) aliveLo = (aliveLo & ~(1 << pick)) >>> 0;
    else aliveHi = (aliveHi & ~(1 << (pick - 32))) >>> 0;
    order.push(pick);
  }
  return order;
}

function getBits(lo: number, hi: number): number[] {
  const out: number[] = [];
  let a = lo >>> 0;
  while (a !== 0) {
    out.push(31 - Math.clz32(a & -a));
    a = (a & (a - 1)) >>> 0;
  }
  let b = hi >>> 0;
  while (b !== 0) {
    out.push(32 + (31 - Math.clz32(b & -b)));
    b = (b & (b - 1)) >>> 0;
  }
  return out;
}

function hasBit(lo: number, hi: number, id: number): boolean {
  return id < 32 ? (lo & (1 << id)) !== 0 : (hi & (1 << (id - 32))) !== 0;
}

function standardCapacity(len: 2 | 3 | 4, tier: TierId, rng: SeededRng): number {
  if (len === 2) {
    if (tier === 'tutorial' || tier === 'easy') return 8;
    return rng.chance(0.35) ? 10 : 8;
  }
  if (len === 3) {
    if (tier === 'tutorial' || tier === 'easy') return 12;
    return rng.chance(0.45) ? 16 : 12;
  }
  return rng.chance(0.4) ? 24 : 20;
}

/**
 * Emits a wave of `ids` (all <= maxBays vehicles) into queue blocks.
 * If `reverseSetup` is true, vehicles are emitted in reverse order so the earlier vehicles
 * in exitOrder park as genuine setup moves before the anchor completes and triggers the cascade.
 * If `split` > 1, colors are interleaved in smaller chunks of size >= `minSubBlock`.
 */
function emitWaveBlocks(
  ids: readonly number[],
  colors: readonly number[],
  caps: readonly number[],
  reverseSetup: boolean,
  splitRounds: number,
  minSubBlock: number,
  out: CompactQueueBlock[],
): void {
  const k = ids.length;
  if (k === 1) {
    out.push([colors[ids[0]], caps[ids[0]]]);
    return;
  }

  // Remaining seats per vehicle in wave
  const rem = ids.map((id) => caps[id]);

  if (reverseSetup) {
    // Emit partial prefix of last..(1) first, then full anchor (0), then remainders in reverse
    for (let i = k - 1; i >= 1; i--) {
      const pre =
        minSubBlock <= 2
          ? Math.min(rem[i] - 2, 2)
          : Math.min(rem[i] - 2, Math.max(minSubBlock, Math.min(5, Math.floor(rem[i] * 0.5))));
      if (pre > 0) {
        out.push([colors[ids[i]], pre]);
        rem[i] -= pre;
      }
    }
    // Emit anchor (ids[0]) first to finish, or ids[k-1]?
    // Wait: ids[0] exits FIRST, ids[k-1] exits LAST.
    // Once all k are parked in bays, emitting the full seats of ids[0] clears ids[0] first!
    // Wait: during prefix, ids[k-1]..ids[1] are in front of queue, so ids[0] (exiting first)
    // does NOT match headRow -> genuine setup move!
  }

  if (splitRounds <= 1) {
    for (let i = 0; i < k; i++) {
      if (rem[i] > 0) out.push([colors[ids[i]], rem[i]]);
    }
    return;
  }

  // Interleave in `splitRounds` rounds so blocks are shorter & alternating while still <= k bays
  const orderIdx = reverseSetup
    ? Array.from({length: k}, (_, i) => k - 1 - i)
    : Array.from({length: k}, (_, i) => i);

  for (let round = 0; round < splitRounds; round++) {
    const roundsLeft = splitRounds - round;
    for (let j = 0; j < k; j++) {
      const i = orderIdx[j];
      if (rem[i] <= 0) continue;
      if (roundsLeft === 1) {
        out.push([colors[ids[i]], rem[i]]);
        rem[i] = 0;
      } else {
        const chunk = Math.max(minSubBlock, Math.ceil(rem[i] / roundsLeft));
        const take = Math.min(rem[i], chunk);
        if (rem[i] - take > 0 && rem[i] - take < minSubBlock) {
          out.push([colors[ids[i]], rem[i]]);
          rem[i] = 0;
        } else {
          out.push([colors[ids[i]], take]);
          rem[i] -= take;
        }
      }
    }
  }
}

interface CandidateLevel {
  vehicles: SolverVehicle[];
  obstacles: SolverObstacle[];
  rows: number;
  cols: number;
  blocks: CompactQueueBlock[];
  solution: number[];
  analysis: LevelAnalysis;
}

/**
 * Hand-crafted crisp tutorial layouts for L1..L5 (5x5..6x6, 4..8 vehicles, 2 colors, 1 bay, 0 traps).
 */
function buildTutorialCandidate(
  level: number,
  prevScore: number,
): CandidateLevel {
  const configs: Record<
    number,
    {rows: number; cols: number; slots: Array<[number, number, 2 | 3, Direction, number, number]>; blocks: CompactQueueBlock[]; sol: number[]}
  > = {
    1: {
      rows: 5,
      cols: 5,
      // 4 unblocked cars, 2 yellow (0), 2 blue (5), 8 seats each = 32 pax, depth 0, 1 transition
      slots: [
        [0, 1, 2, 'up', 0, 8],
        [0, 3, 2, 'up', 0, 8],
        [3, 1, 2, 'down', 5, 8],
        [3, 3, 2, 'down', 5, 8],
      ],
      blocks: [
        [0, 16],
        [5, 16],
      ],
      sol: [0, 1, 2, 3],
    },
    2: {
      rows: 5,
      cols: 5,
      // 5 cars, depth 1 (car 0 blocks car 2) so blocked-tap tutorial hint works naturally, 1 transition
      slots: [
        [1, 0, 2, 'left', 0, 8],
        [0, 3, 2, 'up', 5, 8],
        [2, 1, 2, 'up', 0, 8],
        [2, 3, 2, 'right', 5, 8],
        [4, 2, 2, 'right', 0, 8],
      ],
      blocks: [
        [0, 24],
        [5, 16],
      ],
      sol: [0, 2, 4, 1, 3],
    },
    3: {
      rows: 5,
      cols: 5,
      // 6 vehicles, depth 1 (vehicle 1 blocks vehicle 2), 2 transitions
      slots: [
        [0, 0, 2, 'up', 0, 8],
        [0, 2, 3, 'right', 0, 12],
        [1, 3, 2, 'up', 5, 8],
        [2, 0, 2, 'left', 5, 8],
        [3, 0, 2, 'down', 5, 8],
        [3, 3, 2, 'down', 0, 8],
      ],
      blocks: [
        [0, 20],
        [5, 24],
        [0, 8],
      ],
      sol: [0, 1, 2, 3, 4, 5],
    },
    4: {
      rows: 6,
      cols: 6,
      // 7 vehicles, depth 1, 3 transitions
      slots: [
        [0, 0, 3, 'left', 0, 12],
        [0, 3, 3, 'right', 5, 12],
        [1, 1, 2, 'up', 5, 8],
        [1, 4, 2, 'up', 0, 8],
        [3, 0, 2, 'down', 0, 8],
        [4, 2, 2, 'down', 5, 8],
        [4, 4, 2, 'right', 5, 8],
      ],
      blocks: [
        [0, 12],
        [5, 20],
        [0, 16],
        [5, 16],
      ],
      sol: [0, 1, 2, 3, 4, 5, 6],
    },
    5: {
      rows: 6,
      cols: 6,
      // 8 vehicles, depth 1, 4 transitions
      slots: [
        [0, 0, 3, 'left', 0, 12],
        [0, 3, 3, 'right', 5, 12],
        [1, 1, 2, 'up', 0, 8],
        [1, 4, 2, 'up', 0, 8],
        [3, 0, 2, 'left', 5, 8],
        [3, 4, 2, 'right', 5, 8],
        [4, 1, 2, 'down', 0, 8],
        [4, 3, 2, 'down', 0, 8],
      ],
      blocks: [
        [0, 12],
        [5, 12],
        [0, 16],
        [5, 16],
        [0, 16],
      ],
      sol: [0, 1, 2, 3, 4, 5, 6, 7],
    },
  };

  const cfg = configs[level];
  const vehicles: SolverVehicle[] = cfg.slots.map(([row, col, length, dir, color, capacity], id) => ({
    id,
    row,
    col,
    dir,
    length,
    capacity,
    color,
  }));

  // Adjust alternating order slightly if needed so S strictly exceeds prevScore + 0.05
  const blocks = mergeQueueBlocks(cfg.blocks);
  const analysis = analyzeLevel(vehicles, [], cfg.rows, cfg.cols, blocks, {
    knownSolution: cfg.sol,
    hintBays: 1,
  });
  if (!analysis.solvable || !analysis.exact || analysis.metrics.baysNeeded !== 1 || analysis.metrics.trapRatio !== 0) {
    throw new Error(`Tutorial L${level} failed verification: ${JSON.stringify(analysis.metrics)} ${analysis.reason ?? ''}`);
  }
  if (level > 1 && analysis.metrics.score < prevScore + DIFFICULTY_WEIGHTS.MIN_STEP) {
    throw new Error(`Tutorial L${level} score ${analysis.metrics.score} <= prev ${prevScore}`);
  }
  return {
    vehicles,
    obstacles: [],
    rows: cfg.rows,
    cols: cfg.cols,
    blocks,
    solution: cfg.sol,
    analysis,
  };
}

/**
 * Constructively assigns colors, capacities, and wave-interleaved queue blocks
 * to achieve the requested `targetBays`, `targetTrap`, and `altLevel` (0..1) on a given layout.
 */
function buildColoredCandidate(
  layout: BuiltLayout,
  rows: number,
  cols: number,
  dep: DependencyGraph,
  target: LevelParamTarget,
  targetBays: number,
  numColors: number,
  altLevel: number,
  wantExtraSetup: boolean,
  rng: SeededRng,
): {vehicles: SolverVehicle[]; blocks: CompactQueueBlock[]; solution: number[]} | null {
  const slots = layout.slots;
  const n = slots.length;
  const palette = rng.shuffle(PALETTE.slice(0, numColors));
  const freeIds: number[] = [];
  for (let i = 0; i < n; i++) {
    if (dep.directLo[i] === 0 && dep.directHi[i] === 0) freeIds.push(i);
  }
  if (freeIds.length === 0) return null;

  const freeSet = new Set<number>(freeIds);
  const colors = new Int8Array(n).fill(-1);
  const caps = new Int16Array(n);
  for (let i = 0; i < n; i++) {
    caps[i] = standardCapacity(slots[i].length, target.tier, rng);
  }

  const openingPrefix: number[] = [];
  const openingBlocks: CompactQueueBlock[] = [];
  const reservedSet = new Set<number>();

  // 1. Construct opening mechanism matching targetBays & targetTrap
  if (targetBays === 1) {
    // Simple 1-bay: no traps
    const first = freeIds[rng.int(0, freeIds.length - 1)];
    colors[first] = palette[0];
    openingPrefix.push(first);
    reservedSet.add(first);
    openingBlocks.push([palette[0], caps[first]]);
  } else if (targetBays === 2) {
    // 2-bay lock wave [c0×5, c1×s1, c0×(s0-5)]
    // If targetTrap > 0, prepend 2 small keys k0a(4), k0b(4) of color cK both blocking L1
    const wantTraps = target.maxTrap > 0 && target.targetTrap > 0.01;
    let builtTrap = false;

    if (wantTraps && freeIds.length >= 4 && numColors >= 3) {
      // Find L1 whose ancestors are EXACTLY 2 distinct vehicles {k0a, k0b}
      const candidatesL1: number[] = [];
      for (let v = 0; v < n; v++) {
        const ancs = getBits(dep.ancLo[v], dep.ancHi[v]);
        if (ancs.length === 2) {
          // Ensure at least one other free vehicle exists for L0
          const freeOutside = freeIds.filter((f) => f !== ancs[0] && f !== ancs[1]);
          if (freeOutside.length >= 2) candidatesL1.push(v);
        }
      }
      rng.shuffle(candidatesL1);
      if (candidatesL1.length > 0) {
        const L1 = candidatesL1[0];
        const [a, b] = getBits(dep.ancLo[L1], dep.ancHi[L1]);
        // Order a before b if a blocks b
        const k0a = hasBit(dep.ancLo[b], dep.ancHi[b], a) ? a : freeSet.has(a) ? a : b;
        const k0b = k0a === a ? b : a;
        const cK = palette[0];
        const c0 = palette[1];
        const c1 = palette[2];

        const freeOutside = rng.shuffle(freeIds.filter((f) => f !== k0a && f !== k0b));
        const L0 = freeOutside[0];
        const decoyPool = freeOutside.slice(1);

        // Pick desired decoy count so decoyCount / freeIds.length ~ targetTrap
        const desiredTraps = Math.max(
          1,
          Math.min(decoyPool.length, Math.round(target.targetTrap * freeIds.length)),
        );
        const decoys = decoyPool.slice(0, desiredTraps);

        colors[k0a] = cK;
        caps[k0a] = 4;
        colors[k0b] = cK;
        caps[k0b] = 4;
        colors[L0] = c0;
        caps[L0] = Math.max(8, caps[L0]);
        colors[L1] = c1;
        caps[L1] = Math.max(8, caps[L1]);

        for (const d of decoys) {
          colors[d] = cK;
          caps[d] = slots[d].length === 2 ? 12 : 16; // strictly > 8 (k0a + k0b)
        }
        // Remaining free vehicles: avoid cK (unless no other) and avoid c1 (so L1 can't be bypassed!)
        for (const f of decoyPool.slice(desiredTraps)) {
          colors[f] = c0;
          caps[f] = Math.max(12, caps[f]);
        }

        // Emit k0a + k0b then lock wave [c1×5, c0×s0, c1×(s1-5)] -> wait: L0 exits before L1!
        // Emit [c0×5, c1×s1, c0×(s0-5)] so L0 sits pinned (5 < 8), L1 must exit to clear c1×s1 (needs k0a & k0b!)
        openingPrefix.push(k0a, k0b, L0, L1);
        reservedSet.add(k0a);
        reservedSet.add(k0b);
        reservedSet.add(L0);
        reservedSet.add(L1);

        openingBlocks.push([cK, 8]);
        openingBlocks.push([c0, 5]);
        openingBlocks.push([c1, caps[L1]]);
        openingBlocks.push([c0, caps[L0] - 5]);

        // For any OTHER unassigned vehicle NOT blocked by {k0a, k0b} (and <2 outside blockers), forbid c1!
        for (let i = 0; i < n; i++) {
          if (colors[i] !== -1) continue;
          const ancs = getBits(dep.ancLo[i], dep.ancHi[i]);
          const hasBothKeys = hasBit(dep.ancLo[i], dep.ancHi[i], k0a) && hasBit(dep.ancLo[i], dep.ancHi[i], k0b);
          const outside = ancs.filter((x) => x !== k0a && x !== k0b && x !== L0).length;
          if (!hasBothKeys && outside < 2) {
            // Restrict to colors other than c1 (and avoid cK with cap <= 4)
            const allowed = palette.filter((c) => c !== c1 && c !== cK);
            colors[i] = allowed.length > 0 ? allowed[rng.int(0, allowed.length - 1)] : c0;
            caps[i] = Math.max(8, caps[i]);
          }
        }
        builtTrap = true;
      }
    }

    if (!builtTrap) {
      if (target.minTrap > 0) return null;
      // Clean 0-trap 2-bay lock wave
      const order2 = completeExitOrder(n, dep, [], rng);
      if (!order2 || order2.length < 2) return null;
      const L0 = order2[0];
      const L1 = order2[1];
      const c0 = palette[0];
      const c1 = palette[1];
      colors[L0] = c0;
      caps[L0] = Math.max(8, caps[L0]);
      colors[L1] = c1;
      caps[L1] = Math.max(8, caps[L1]);
      openingPrefix.push(L0, L1);
      reservedSet.add(L0);
      reservedSet.add(L1);
      openingBlocks.push([c0, 5]);
      openingBlocks.push([c1, caps[L1]]);
      openingBlocks.push([c0, caps[L0] - 5]);
    }
  } else if (targetBays === 3) {
    // 3-bay lock wave [c0×5, c1×5, c2×s2, c1×(s1-5), c0×(s0-5)]
    // Prepend 1 key k0(4) of color cK0 (or 2 keys k0(4), k1(4) if we want >= 7 traps) blocking L2
    if (numColors < 4 || freeIds.length < 4) return null;
    const desiredTraps = Math.max(
      1,
      Math.min(freeIds.length - 2, Math.round(target.targetTrap * freeIds.length)),
    );
    const useTwoKeys = desiredTraps >= 7 && numColors >= 5;

    let k0 = -1;
    let k1 = -1;
    let L2 = -1;

    if (!useTwoKeys) {
      // Find L2 with exactly 1 ancestor k0 (so k0 is free!)
      const cands: Array<[number, number]> = [];
      for (let v = 0; v < n; v++) {
        const ancs = getBits(dep.ancLo[v], dep.ancHi[v]);
        if (ancs.length === 1 && freeSet.has(ancs[0])) {
          cands.push([ancs[0], v]);
        }
      }
      rng.shuffle(cands);
      if (cands.length > 0) {
        [k0, L2] = cands[0];
      }
    } else {
      // Find L2 with exactly 2 ancestors {a, b}
      const cands: Array<[number, number, number]> = [];
      for (let v = 0; v < n; v++) {
        const ancs = getBits(dep.ancLo[v], dep.ancHi[v]);
        if (ancs.length === 2) {
          const [a, b] = ancs;
          const first = hasBit(dep.ancLo[b], dep.ancHi[b], a) ? a : freeSet.has(a) ? a : b;
          const second = first === a ? b : a;
          cands.push([first, second, v]);
        }
      }
      rng.shuffle(cands);
      if (cands.length > 0) {
        [k0, k1, L2] = cands[0];
      }
    }

    // Fallback to 1-key if 2-key wasn't found
    if (L2 === -1) {
      const cands: Array<[number, number]> = [];
      for (let v = 0; v < n; v++) {
        const ancs = getBits(dep.ancLo[v], dep.ancHi[v]);
        if (ancs.length === 1 && freeSet.has(ancs[0])) {
          cands.push([ancs[0], v]);
        }
      }
      rng.shuffle(cands);
      if (cands.length === 0) return null;
      [k0, L2] = cands[0];
      k1 = -1;
    }

    const keys = k1 !== -1 ? [k0, k1] : [k0];
    const keySet = new Set(keys);
    const freeOutside = rng.shuffle(freeIds.filter((f) => !keySet.has(f)));
    if (freeOutside.length < 2) return null;

    // Pick L0, L1 from freeOutside (or unlocked right after keys, even better: fewer safe free moves!)
    const unlockedAfterKeys: number[] = [];
    for (let v = 0; v < n; v++) {
      if (keySet.has(v) || v === L2 || freeSet.has(v)) continue;
      const ancs = getBits(dep.ancLo[v], dep.ancHi[v]);
      if (ancs.length > 0 && ancs.every((x) => keySet.has(x))) unlockedAfterKeys.push(v);
    }
    rng.shuffle(unlockedAfterKeys);

    const pickPool = [...unlockedAfterKeys, ...freeOutside];
    const L0 = pickPool[0];
    const L1 = pickPool[1];
    if (L0 === undefined || L1 === undefined) return null;

    const cK0 = palette[0];
    const cK1 = k1 !== -1 ? palette[4] : cK0;
    const c0 = palette[1];
    const c1 = palette[2];
    const c2 = palette[3];
    const safeExtraColors = palette.filter((c) => c !== cK0 && c !== cK1 && c !== c0 && c !== c1 && c !== c2);

    colors[k0] = cK0;
    caps[k0] = 4;
    if (k1 !== -1) {
      colors[k1] = cK1;
      caps[k1] = 4;
    }
    colors[L0] = c0;
    caps[L0] = Math.max(8, caps[L0]);
    colors[L1] = c1;
    caps[L1] = Math.max(8, caps[L1]);
    colors[L2] = c2;
    caps[L2] = Math.max(8, caps[L2]);

    const remFree = rng.shuffle(freeOutside.filter((f) => f !== L0 && f !== L1));
    const numDecoys = Math.max(1, Math.min(remFree.length, desiredTraps));
    for (let i = 0; i < remFree.length; i++) {
      const f = remFree[i];
      if (i < numDecoys) {
        colors[f] = k1 !== -1 && i % 2 === 1 ? cK1 : cK0;
        caps[f] = Math.max(8, caps[f]); // strictly > 4 (steals key & stays pinned!)
      } else {
        // Non-trap free move: use a non-key, non-c2 color (so pulling it sits in 4th bay cleanly)
        if (safeExtraColors.length > 0) {
          colors[f] = safeExtraColors[i % safeExtraColors.length];
          caps[f] = Math.max(8, caps[f]);
        } else {
          colors[f] = c0;
          caps[f] = caps[L0];
        }
      }
    }

    // Keep L2 non-bypassable: no other free or 0-outside-blocker vehicle may share c2
    // Also no other free vehicle may be cK0/cK1 (already handled above); ensure L0/L1 colors never get cap <= 5
    for (const f of freeIds) {
      if (f === k0 || f === k1) continue;
      if (colors[f] === -1) {
        colors[f] = safeExtraColors.length > 0 ? safeExtraColors[0] : c0;
      }
    }

    // Order prefix: keys..., then L0, L1, L2
    for (const kv of keys) {
      openingPrefix.push(kv);
      reservedSet.add(kv);
    }
    openingPrefix.push(L0, L1, L2);
    reservedSet.add(L0);
    reservedSet.add(L1);
    reservedSet.add(L2);

    openingBlocks.push([cK0, 4]);
    if (k1 !== -1) openingBlocks.push([cK1, 4]);
    // Lock wave: [c0×5, c1×5, c2×s2, c1×(s1-5), c0×(s0-5)]
    openingBlocks.push([c0, 5]);
    openingBlocks.push([c1, 5]);
    openingBlocks.push([c2, caps[L2]]);
    openingBlocks.push([c1, caps[L1] - 5]);
    openingBlocks.push([c0, caps[L0] - 5]);

    // Pre-constrain remaining shallow vehicles (avoid c2 if < 1 outside blocker, avoid c0/c1/cK0/cK1 with cap <= 5)
    for (let i = 0; i < n; i++) {
      if (colors[i] !== -1) continue;
      caps[i] = Math.max(8, caps[i]);
      const ancs = getBits(dep.ancLo[i], dep.ancHi[i]);
      const blockedByKey = keys.some((kv) => hasBit(dep.ancLo[i], dep.ancHi[i], kv));
      const outside = ancs.filter((x) => !reservedSet.has(x)).length;
      if (!blockedByKey && outside === 0) {
        const allowed = palette.filter((c) => c !== c2 && c !== cK0 && c !== cK1);
        colors[i] = allowed[rng.int(0, allowed.length - 1)];
      }
    }
  } else {
    // targetBays === 4: 4-color lock wave right at front [c3×5, c2×5, c1×5, c0×s0, c1×b1, c2×b2, c3×b3]
    // Every non-wave free vehicle is an instant 1-node trap!
    if (numColors < 5 || freeIds.length < 4) return null;

    const F = freeIds.length;
    const minSafe = Math.max(1, Math.ceil(F * (1 - target.maxTrap) - 1e-6));
    const maxSafe = Math.max(minSafe, Math.floor(F * (1 - target.minTrap) + 1e-6));
    const desiredSafe = Math.max(minSafe, Math.min(maxSafe, Math.round(F * (1 - target.targetTrap))));

    // Build a 4-vehicle valid exit chain [L0, L1, L2, L3] where exact count in `freeSet` is <= min(4, desiredSafe)
    const wantFreeInWave = Math.min(4, desiredSafe);
    let wave: number[] | null = null;
    for (let tries = 0; tries < 24; tries++) {
      const ord = completeExitOrder(n, dep, [], rng);
      if (!ord || ord.length < 4) continue;
      // Pick greedily to hit wantFreeInWave free vehicles in the first 4 exits
      const picked: number[] = [];
      const pSet = new Set<number>();
      let freeUsed = 0;
      for (let step = 0; step < 4; step++) {
        const avail: number[] = [];
        for (let i = 0; i < n; i++) {
          if (pSet.has(i)) continue;
          const ancs = getBits(dep.directLo[i], dep.directHi[i]);
          if (ancs.every((x) => pSet.has(x))) avail.push(i);
        }
        const availNonFree = avail.filter((x) => !freeSet.has(x));
        const availFree = avail.filter((x) => freeSet.has(x));
        let ch: number;
        if (freeUsed >= wantFreeInWave && availNonFree.length > 0) {
          ch = availNonFree[rng.int(0, availNonFree.length - 1)];
        } else if (4 - step <= wantFreeInWave - freeUsed && availFree.length > 0) {
          ch = availFree[rng.int(0, availFree.length - 1)];
        } else if (availFree.length > 0 && freeUsed < wantFreeInWave) {
          ch = availFree[rng.int(0, availFree.length - 1)];
        } else {
          ch = avail[rng.int(0, avail.length - 1)];
        }
        picked.push(ch);
        pSet.add(ch);
        if (freeSet.has(ch)) freeUsed++;
      }
      if (freeUsed === wantFreeInWave || tries === 23) {
        wave = picked;
        if (freeUsed === wantFreeInWave) break;
      }
    }
    if (!wave) return null;

    const [L0, L1, L2, L3] = wave;
    const waveColors = [palette[0], palette[1], palette[2], palette[3]];
    const decoyColors = palette.slice(4); // >= 1 non-wave color (3..4 on Super Hard/Extreme)

    for (let i = 0; i < 4; i++) {
      const id = wave[i];
      colors[id] = waveColors[i];
      caps[id] = Math.max(8, caps[id]);
      openingPrefix.push(id);
      reservedSet.add(id);
    }

    // If desiredSafe > freeInWave (e.g. Super Hard 50..65% traps), grant extra free vehicles
    // the exact color+capacity of an unblocked wave vehicle that has NO descendants in `wave`
    const interchangeable: number[] = [];
    for (let i = 0; i < 4; i++) {
      const wid = wave[i];
      if (!freeSet.has(wid)) continue;
      const blocksWave = wave.some((other) => other !== wid && hasBit(dep.ancLo[other], dep.ancHi[other], wid));
      if (!blocksWave) interchangeable.push(wid);
    }

    const freeInWave = wave.filter((x) => freeSet.has(x)).length;
    const extraSafeNeeded = Math.max(0, desiredSafe - freeInWave);
    const remFree = rng.shuffle(freeIds.filter((f) => !reservedSet.has(f)));
    for (let i = 0; i < remFree.length; i++) {
      const f = remFree[i];
      if (i < extraSafeNeeded && interchangeable.length > 0) {
        const ref = interchangeable[i % interchangeable.length];
        colors[f] = colors[ref];
        caps[f] = caps[ref];
      } else {
        colors[f] = decoyColors[i % decoyColors.length];
        caps[f] = Math.max(8, caps[f]);
      }
    }

    // Emit opening 4-bay lock wave in reverse of exit order so L0, L1, L2 are genuine setup moves!
    openingBlocks.push([colors[L3], 5]);
    openingBlocks.push([colors[L2], 5]);
    openingBlocks.push([colors[L1], 5]);
    openingBlocks.push([colors[L0], caps[L0]]);
    openingBlocks.push([colors[L1], caps[L1] - 5]);
    openingBlocks.push([colors[L2], caps[L2] - 5]);
    openingBlocks.push([colors[L3], caps[L3] - 5]);
  }

  // 2. Complete the rest of the topological exit order & assign remaining colors/capacities
  const fullOrder = completeExitOrder(n, dep, openingPrefix, rng);
  if (!fullOrder) return null;

  // Ensure all `numColors` are represented
  const usedColor = new Uint8Array(8);
  for (let i = 0; i < n; i++) {
    if (colors[i] >= 0) usedColor[colors[i]] = 1;
  }
  const missingColors = palette.filter((c) => !usedColor[c]);
  const unassigned: number[] = [];
  for (let i = openingPrefix.length; i < n; i++) {
    const id = fullOrder[i];
    if (colors[id] === -1) unassigned.push(id);
  }
  for (let i = 0; i < unassigned.length; i++) {
    const id = unassigned[i];
    caps[id] = Math.max(8, caps[id]);
    if (i < missingColors.length) {
      colors[id] = missingColors[i];
    } else if (targetBays === 1 && numColors >= 2) {
      const orderPos = openingPrefix.length + i;
      const prevColor = orderPos > 0 ? colors[fullOrder[orderPos - 1]] : -1;
      if (prevColor >= 0 && altLevel < 0.35 && rng.chance((0.4 - altLevel) * 1.4)) {
        colors[id] = prevColor;
      } else if (prevColor >= 0 && altLevel > 0.45 && rng.chance(Math.min(0.95, (altLevel - 0.2) * 1.15))) {
        const diff = palette.filter((c) => c !== prevColor);
        colors[id] = diff[rng.int(0, diff.length - 1)];
      } else {
        colors[id] = palette[rng.int(0, numColors - 1)];
      }
    } else {
      colors[id] = palette[rng.int(0, numColors - 1)];
    }
  }

  // 3. Emit trailing waves (each of size 1..targetBays, capped at 3 for speed/cleanliness)
  const blocks: CompactQueueBlock[] = openingBlocks.slice();
  const maxWave = targetBays === 1 ? 1 : targetBays === 2 ? 2 : targetBays === 3 ? 3 : 4;
  let cursor = openingPrefix.length;
  let waveIdx = 0;

  while (cursor < n) {
    const rem = n - cursor;
    let wSize: number;
    if (targetBays === 1) {
      wSize = 1;
    } else if (altLevel >= 0.45 && rem >= 2) {
      // Slightly larger waves when high alternation or setupMoves are desired
      wSize = Math.min(rem, maxWave >= 3 ? (waveIdx % 2 === 0 ? 3 : Math.min(maxWave, 4)) : 2);
    } else if (wantExtraSetup && rem >= 2) {
      wSize = Math.min(rem, maxWave >= 3 ? 3 : 2);
    } else {
      wSize = Math.min(rem, rng.chance(0.55) ? 2 : maxWave >= 3 ? 3 : 2);
    }

    const waveIds = fullOrder.slice(cursor, cursor + wSize);
    cursor += wSize;
    waveIdx++;

    // How many split rounds for this wave based on altLevel (0..1)
    let splitRounds = 1;
    if (wSize >= 2 && targetBays >= 2) {
      // Check distinct colors in wave (splitting same-color adjacent doesn't add transitions)
      const distinct = new Set(waveIds.map((id) => colors[id])).size;
      if (distinct >= 2) {
        const threshold = (waveIdx * 0.6180339) % 1;
        if (target.minSubBlock <= 2) {
          const exactSplit = 1 + altLevel * 4;
          const baseSplit = Math.floor(exactSplit);
          splitRounds = Math.min(5, baseSplit + (threshold < exactSplit - baseSplit ? 1 : 0));
        } else if (altLevel > 0.85 && threshold < (altLevel - 0.6) * 2.5) splitRounds = 4;
        else if (altLevel > 0.7 && threshold < (altLevel - 0.35) * 2) splitRounds = 3;
        else if (altLevel > 0.1 && threshold < altLevel) splitRounds = 2;
      }
    }

    const reverseSetup =
      wSize >= 2 &&
      (wantExtraSetup || altLevel > 0.25) &&
      colors[waveIds[0]] !== colors[waveIds[wSize - 1]];

    emitWaveBlocks(
      waveIds,
      colors as unknown as number[],
      caps as unknown as number[],
      reverseSetup,
      splitRounds,
      target.minSubBlock,
      blocks,
    );
  }

  const merged = mergeQueueBlocks(blocks);
  const vehicles: SolverVehicle[] = slots.map((s, id) => ({
    id,
    row: s.row,
    col: s.col,
    dir: s.dir,
    length: s.length,
    capacity: caps[id],
    color: colors[id],
  }));

  return {vehicles, blocks: merged, solution: fullOrder};
}

function formatCsvRow(e: CompactLevelEntry): string {
  return `${e.l},${e.t},${e.s.toFixed(2)},${e.b},${e.d},${e.tr.toFixed(3)},${e.sm},${e.sol.length}`;
}

function main(): void {
  const t0 = Date.now();
  const entries: CompactLevelEntry[] = [];
  let prevScore = 0;

  const tierStats = new Map<
    TierId,
    {count: number; minS: number; maxS: number; minD: number; maxD: number; minTr: number; maxTr: number; minB: number; maxB: number; minSm: number; maxSm: number; minObs: number; maxObs: number}
  >();
  for (const tid of TIER_ORDER) {
    tierStats.set(tid, {
      count: 0,
      minS: 1e9,
      maxS: -1e9,
      minD: 1e9,
      maxD: -1e9,
      minTr: 1e9,
      maxTr: -1e9,
      minB: 1e9,
      maxB: -1e9,
      minSm: 1e9,
      maxSm: -1e9,
      minObs: 1e9,
      maxObs: -1e9,
    });
  }

  let minStep = 1e9;
  let totalLayouts = 0;
  let totalColorings = 0;

  for (let level = 1; level <= TOTAL_LEVELS; level++) {
    let chosen: CandidateLevel | null = null;

    if (level <= 5) {
      chosen = buildTutorialCandidate(level, prevScore);
    } else {
      const target = getLevelTargetParams(level);
      const {bounds} = target;
      const minRequiredScore = Math.round((prevScore + DIFFICULTY_WEIGHTS.MIN_STEP) * 100) / 100;
      const aheadOfCurve = minRequiredScore > target.targetScore + 0.05;
      const desiredScore = aheadOfCurve ? minRequiredScore : target.targetScore;
      const minSetup = getMinSetupMovesForLevel(level);

      // Search with escalating relaxation based on VALID layouts tested (never relaxing S >= prev + 0.05)
      const altSweep =
        target.tier === 'extreme'
          ? Array.from({length: 26}, (_, i) => Math.round((i / 25) * 100) / 100)
          : [0.0, 0.08, 0.16, 0.25, 0.34, 0.43, 0.52, 0.61, 0.7, 0.78, 0.86, 0.93, 1.0];
      const isJumpLevel =
        level === 6 ||
        level === 23 ||
        level === 41 ||
        level === 93 ||
        level === 151 ||
        level === 401 ||
        level === 491 ||
        level === 701;
      let bestCost = 1e9;
      let validLayouts = 0;
      const maxLayoutAttempts = 320;
      const rej = {veh: 0, dep: 0, trapInt: 0, built: 0, chk: 0, sm: 0, loS: 0, hiS: 0, inexact: 0, bays: 0, tr: 0, scHi: 0, minLo: 1e9, maxHi: 0};

      for (let attempt = 0; attempt < maxLayoutAttempts; attempt++) {
        const rng = new SeededRng(hashSeed(level * 13 + 7, attempt));
        const relaxed = validLayouts >= 10 || attempt >= 65;
        const superRelaxed = validLayouts >= 24 || attempt >= 150;
        const emergency = validLayouts >= 40 || attempt >= 230;
        const effProgress = Math.max(validLayouts, Math.floor(attempt / 6));
        const maxOvershoot = isJumpLevel
          ? effProgress < 25
            ? 8.0
            : 18.0
          : target.tier === 'extreme'
            ? effProgress < 12
              ? 0.35
              : effProgress < 26
                ? 0.75
                : effProgress < 44
                  ? 1.6
                  : 4.5
            : effProgress < 10
              ? 0.45
              : effProgress < 22
                ? 1.0
                : effProgress < 36
                  ? 2.2
                  : 10.0;

        // Pick layout dimensions & counts within tier bounds
        const cols = target.cols;
        const rows =
          superRelaxed && target.tier === 'extreme'
            ? bounds.maxRows
            : target.rows;
        const obsCount = superRelaxed
          ? rng.int(bounds.minObs, bounds.maxObs)
          : relaxed
            ? Math.max(bounds.minObs, Math.min(bounds.maxObs, target.targetObs + (attempt % 3 === 0 ? 1 : 0)))
            : target.targetObs;

        const vehTarget = superRelaxed
          ? rng.int(bounds.minVeh, bounds.maxVeh)
          : relaxed
            ? rng.int(Math.max(bounds.minVeh, target.minVeh - 1), Math.min(bounds.maxVeh, target.maxVeh + 1))
            : target.targetVeh;

        const depthMin = relaxed ? bounds.minDepth : target.minDepth;
        const depthMax = bounds.maxDepth;
        const depthGoal =
          superRelaxed
            ? Math.min(depthMax, bounds.minDepth + rng.int(0, Math.min(8, depthMax - bounds.minDepth)))
            : desiredScore > prevScore + 1.5
              ? Math.min(depthMax, target.targetDepth + 1)
              : target.targetDepth;

        // Car proportion tuned so targetVeh packs cleanly into rows*cols minus obstacle cells
        const availCells = rows * cols - obsCount * 1.4;
        const avgLen = availCells / Math.max(1, vehTarget);
        const wCar = avgLen <= 2.6 ? 0.94 : avgLen <= 2.95 ? 0.88 : avgLen <= 3.25 ? 0.68 : 0.48;

        const obstacles = placeObstacles(rows, cols, obsCount, rng);
        const layout = buildDepthGuidedLayout(
          rows,
          cols,
          vehTarget,
          depthMin,
          depthGoal,
          depthMax,
          obstacles,
          target.allowLongBus,
          avgLen <= 2.75 ? 0.02 : target.longBusWeight,
          wCar,
          rng,
        );
        totalLayouts++;

        if (layout.slots.length < bounds.minVeh || layout.slots.length > bounds.maxVeh) { rej.veh++; continue; }
        if (!relaxed && (layout.slots.length < target.minVeh || layout.slots.length > target.maxVeh)) { rej.veh++; continue; }
        if (layout.depth < bounds.minDepth || layout.depth > bounds.maxDepth) { rej.dep++; continue; }

        // Build dummy vehicles to compute layout DAG once
        const dummy: SolverVehicle[] = layout.slots.map((s, id) => ({
          id,
          row: s.row,
          col: s.col,
          dir: s.dir,
          length: s.length,
          capacity: 8,
          color: 0,
        }));
        const dep = computeDependencyGraph(dummy, rows, cols, layout.obstacles);
        if (dep.hasCycle || dep.depth < bounds.minDepth || dep.depth > bounds.maxDepth) { rej.dep++; continue; }

        // Determine bays & color count (never prematurely jump bays before emergency fallback)
        const bays =
          emergency && bounds.minBays !== bounds.maxBays && attempt % 3 === 0
            ? bounds.maxBays
            : target.targetBays;
        const needHigherS = minRequiredScore > target.targetScore + 0.4;
        const numColors = superRelaxed
          ? rng.int(bounds.minColors, bounds.maxColors)
          : relaxed && needHigherS && bounds.minColors !== bounds.maxColors && attempt % 3 === 1
            ? Math.min(bounds.maxColors, target.targetColors + 1)
            : target.targetColors;

        // Quick feasibility check on trap ratio bounds against freeIds count
        let freeCount = 0;
        for (let i = 0; i < dummy.length; i++) {
          if (dep.directLo[i] === 0 && dep.directHi[i] === 0) freeCount++;
        }
        const minTr = relaxed ? bounds.minTrap : target.minTrap;
        const maxTr = relaxed ? bounds.maxTrap : target.maxTrap;
        const minTrapsInt = Math.ceil(freeCount * minTr - 1e-6);
        const maxTrapsInt = Math.floor(freeCount * maxTr + 1e-6);
        if (minTrapsInt > maxTrapsInt) { rej.trapInt++; continue; }
        validLayouts++;

        // Sweep altLevel to hit desiredScore tightly
        const localTarget: LevelParamTarget = {
          ...target,
          minTrap: minTr,
          maxTrap: maxTr,
          targetTrap: superRelaxed
            ? minTr + ((maxTr - minTr) * (attempt % 5)) / 4
            : relaxed
              ? Math.max(minTr, Math.min(maxTr, target.targetTrap + ((attempt % 3) - 1) * 0.04))
              : target.targetTrap,
        };

        for (let aIdx = 0; aIdx < altSweep.length; aIdx++) {
          const alt = altSweep[aIdx];
          const wantSetup = minSetup >= 4 || aIdx >= 3;
          const built = buildColoredCandidate(
            layout,
            rows,
            cols,
            dep,
            localTarget,
            bays,
            numColors,
            alt,
            wantSetup,
            rng,
          );
          if (!built) { rej.built++; continue; }
          totalColorings++;

          // Quick solution check + upper-bound score estimate before running full trap analysis
          const queueArr = expandQueueBlocks(built.blocks);
          const chk = verifySolution(
            built.vehicles,
            layout.obstacles,
            rows,
            cols,
            queueArr,
            built.solution,
            OPEN_BAYS,
          );
          if (!chk.valid) { rej.chk++; continue; }
          if (chk.setupMoves < minSetup) { rej.sm++; continue; }

          const qa = computeQueueAlternation(built.blocks);
          const maxPossibleS = computeDifficultyScore({
            baysNeeded: bays,
            depth: dep.depth,
            trapRatio: maxTr,
            setupMoves: chk.setupMoves,
            vehicleCount: built.vehicles.length,
            colorCount: numColors,
            obstacles: layout.obstacles.length,
            queueAlternation: qa,
          }).score;
          if (maxPossibleS > rej.maxHi) rej.maxHi = maxPossibleS;
          if (maxPossibleS < minRequiredScore) { rej.loS++; continue; }

          const minPossibleS = computeDifficultyScore({
            baysNeeded: bays,
            depth: dep.depth,
            trapRatio: minTr,
            setupMoves: chk.setupMoves,
            vehicleCount: built.vehicles.length,
            colorCount: numColors,
            obstacles: layout.obstacles.length,
            queueAlternation: qa,
          }).score;
          if (minPossibleS < rej.minLo) rej.minLo = minPossibleS;
          if (minPossibleS > desiredScore + maxOvershoot) { rej.hiS++; continue; }
          if (chosen && minPossibleS > desiredScore + bestCost + 0.5) continue;

          const analysis = analyzeLevel(
            built.vehicles,
            layout.obstacles,
            rows,
            cols,
            built.blocks,
            {
              knownSolution: built.solution,
              hintBays: bays,
              proveLessBudget: 4000,
              trapBudget: 2500,
              minAllowedTrapRatio: minTr,
              maxAllowedTrapRatio: maxTr,
            },
          );
          if (!analysis.solvable || !analysis.exact) { rej.inexact++; continue; }

          const m = analysis.metrics;
          if (m.baysNeeded < bounds.minBays || m.baysNeeded > bounds.maxBays) { rej.bays++; continue; }
          if (!emergency && m.baysNeeded !== bays) { rej.bays++; continue; }
          if (m.trapRatio < minTr - 1e-6 || m.trapRatio > maxTr + 1e-6) { rej.tr++; continue; }
          if (m.depth < bounds.minDepth || m.depth > bounds.maxDepth) continue;
          if (analysis.numColors < bounds.minColors || analysis.numColors > bounds.maxColors) continue;
          if (m.setupMoves < minSetup) continue;
          if (m.score < minRequiredScore) { rej.loS++; continue; }
          if (m.score > desiredScore + maxOvershoot) { rej.scHi++; continue; }

          const diff = m.score - desiredScore;
          // Strongly penalize overshooting desiredScore so we preserve monotonic headroom!
          const cost = diff >= 0 ? diff * (aheadOfCurve ? 6.0 : 3.2) : Math.abs(diff) * 0.6;
          if (cost < bestCost) {
            bestCost = cost;
            chosen = {
              vehicles: built.vehicles,
              obstacles: layout.obstacles,
              rows,
              cols,
              blocks: built.blocks,
              solution: built.solution,
              analysis,
            };
          }

          if (chosen && bestCost < 0.25) break;
        }

        if (chosen && bestCost < 0.3 && validLayouts >= 2) break;
        if (chosen && validLayouts >= 10 && bestCost < 1.0) break;
        if (chosen && validLayouts >= 24 && bestCost < 2.8) break;
        if (chosen && validLayouts >= 45) break;
      }

      if (!chosen) {
        throw new Error(
          `Failed to generate level ${level} (tier=${target.tier}, prevS=${prevScore.toFixed(2)}, targetS=${target.targetScore.toFixed(2)}) rej=${JSON.stringify(rej)}`,
        );
      }
    }

    const m = chosen.analysis.metrics;
    if (level > 1) {
      const step = Math.round((m.score - prevScore) * 100) / 100;
      if (step < DIFFICULTY_WEIGHTS.MIN_STEP - 1e-9) {
        throw new Error(`Monotonicity broken at L${level}: ${m.score} vs prev ${prevScore}`);
      }
      if (step < minStep) minStep = step;
    }
    prevScore = m.score;

    const compV: CompactVehicle[] = chosen.vehicles.map((v) => [
      v.col,
      v.row,
      v.length,
      dirToCode(v.dir),
      v.color,
      v.capacity,
    ]);
    const compO: CompactObstacle[] | undefined =
      chosen.obstacles.length > 0
        ? chosen.obstacles.map((o) => [o.col, o.row, obsKindToCode(o.kind), o.orient === 'v' ? 1 : 0])
        : undefined;

    const tier = getLevelTargetParams(level).tier;
    const entry: CompactLevelEntry = {
      l: level,
      w: chosen.cols,
      h: chosen.rows,
      t: tier,
      s: m.score,
      tk: getTrackShapeIndexForLevel(level),
      th: getThemeIndexForLevel(level),
      b: m.baysNeeded,
      d: m.depth,
      tr: m.trapRatio,
      sm: m.setupMoves,
      mc: m.mutualClusters,
      v: compV,
      ...(compO ? {o: compO} : {}),
      q: chosen.blocks,
      sol: chosen.solution,
    };
    entries.push(entry);

    const st = tierStats.get(tier)!;
    st.count++;
    st.minS = Math.min(st.minS, m.score);
    st.maxS = Math.max(st.maxS, m.score);
    st.minD = Math.min(st.minD, m.depth);
    st.maxD = Math.max(st.maxD, m.depth);
    st.minTr = Math.min(st.minTr, m.trapRatio);
    st.maxTr = Math.max(st.maxTr, m.trapRatio);
    st.minB = Math.min(st.minB, m.baysNeeded);
    st.maxB = Math.max(st.maxB, m.baysNeeded);
    st.minSm = Math.min(st.minSm, m.setupMoves);
    st.maxSm = Math.max(st.maxSm, m.setupMoves);
    st.minObs = Math.min(st.minObs, chosen.obstacles.length);
    st.maxObs = Math.max(st.maxObs, chosen.obstacles.length);

    if (level % 50 === 0 || level === 1 || level === 5 || level === 40 || level === 151 || level === 401 || level === 701) {
      const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
      console.log(
        `[${elapsed}s] L${level} (${tier}) ${chosen.cols}x${chosen.rows} v=${chosen.vehicles.length} c=${chosen.analysis.numColors} b=${m.baysNeeded} d=${m.depth} tr=${m.trapRatio.toFixed(3)} sm=${m.setupMoves} obs=${chosen.obstacles.length} S=${m.score.toFixed(2)}`,
      );
    }
  }

  const outFile: CompactLevelFile = {
    version: 1,
    count: entries.length,
    levels: entries,
  };

  const jsonPath = path.resolve(process.cwd(), 'src/data/levels.json');
  fs.mkdirSync(path.dirname(jsonPath), {recursive: true});
  const jsonStr = JSON.stringify(outFile);
  fs.writeFileSync(jsonPath, jsonStr, 'utf8');

  const csvPath = path.resolve(process.cwd(), 'levels-report.csv');
  const csvLines = ['level,tier,S,baysNeeded,depth,trapRatio,setupMoves,solutionLength'];
  for (const e of entries) csvLines.push(formatCsvRow(e));
  fs.writeFileSync(csvPath, csvLines.join('\n') + '\n', 'utf8');

  const elapsed = ((Date.now() - t0) / 1000).toFixed(2);
  console.log('\n=== BUILD SUMMARY ===');
  console.log(`Levels: ${entries.length}, min step: ${minStep.toFixed(2)}, elapsed: ${elapsed}s`);
  console.log(`Layouts tried: ${totalLayouts}, colorings tried: ${totalColorings}`);
  console.log(`src/data/levels.json: ${(Buffer.byteLength(jsonStr, 'utf8') / 1024).toFixed(1)} KB`);
  console.log(`levels-report.csv: ${csvLines.length} lines`);
  for (const tid of TIER_ORDER) {
    const st = tierStats.get(tid)!;
    console.log(
      `  ${tid.padEnd(10)} n=${String(st.count).padEnd(3)} S=[${st.minS.toFixed(2)}..${st.maxS.toFixed(2)}] b=[${st.minB}..${st.maxB}] d=[${st.minD}..${st.maxD}] tr=[${st.minTr.toFixed(2)}..${st.maxTr.toFixed(2)}] sm=[${st.minSm}..${st.maxSm}] obs=[${st.minObs}..${st.maxObs}]`,
    );
  }
}

main();
