import {OBSTACLES_ENABLED, THEMES, TRACK_SHAPES} from '../config/constants';
import rawLevels from '../data/levels.json';
import type {
  ColorId,
  CompactLevelEntry,
  LevelData,
  ObstacleDef,
  VehicleDef,
} from '../types/game';
import {computeQueueAlternation, DIR_LIST, lengthToKind, OBS_KIND_LIST} from './levelSpecs';
import {hashSeed} from './rng';

export function getLevelCount(): number {
  return rawLevels.levels.length;
}

export function getCompactLevel(level: number): CompactLevelEntry {
  const list = rawLevels.levels;
  const idx = Math.max(0, Math.min(list.length - 1, Math.floor(level) - 1));
  return list[idx];
}

export function decodeCompactLevel(entry: CompactLevelEntry): LevelData {
  const colorMask = new Uint8Array(8);
  const vehicles: VehicleDef[] = entry.v.map((tup, idx) => {
    const [col, row, length, dirCode, color, capacity] = tup;
    colorMask[color] = 1;
    return {
      id: idx,
      row,
      col,
      dir: DIR_LIST[dirCode] ?? 'up',
      kind: lengthToKind(length),
      length,
      capacity,
      color: color as ColorId,
    };
  });

  let numColors = 0;
  for (let c = 0; c < 8; c++) if (colorMask[c]) numColors++;

  const obstacles: ObstacleDef[] =
    OBSTACLES_ENABLED && entry.o
      ? entry.o.map((tup, idx) => {
          const [col, row, kindCode, orientCode] = tup;
          return {
            id: idx,
            row,
            col,
            kind: OBS_KIND_LIST[kindCode] ?? 'cone',
            orient: orientCode === 1 ? 'v' : 'h',
          };
        })
      : [];

  let totalPax = 0;
  for (let i = 0; i < entry.q.length; i++) totalPax += entry.q[i][1];
  const queue: ColorId[] = new Array(totalPax);
  let pos = 0;
  for (let i = 0; i < entry.q.length; i++) {
    const c = entry.q[i][0] as ColorId;
    const cnt = entry.q[i][1];
    for (let k = 0; k < cnt; k++) queue[pos++] = c;
  }

  return {
    level: entry.l,
    seed: hashSeed(entry.l, 0),
    rows: entry.h,
    cols: entry.w,
    numColors,
    tier: entry.t,
    trackShape: TRACK_SHAPES[entry.tk % TRACK_SHAPES.length] ?? 'ring',
    themeIndex: entry.th % THEMES.length,
    vehicles,
    obstacles,
    queue,
    metrics: {
      score: entry.s,
      baysNeeded: entry.b,
      depth: entry.d,
      trapRatio: entry.tr,
      setupMoves: entry.sm,
      mutualClusters: entry.mc,
      solutionLength: entry.sol.length,
      queueAlternation: computeQueueAlternation(entry.q),
    },
    solution: entry.sol.slice(),
  };
}

export function getLevelData(level: number): LevelData {
  return decodeCompactLevel(getCompactLevel(level));
}
