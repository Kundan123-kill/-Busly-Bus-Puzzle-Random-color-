import type {CompactQueueBlock, Direction, ObstacleKind, TierId, VehicleKind} from '../types/game';

export const OBSTACLE_CELL = -2;

export const DIR_LIST: readonly Direction[] = ['up', 'down', 'left', 'right'] as const;
export const OBS_KIND_LIST: readonly ObstacleKind[] = ['cone', 'barrier', 'van'] as const;

export interface TierMeta {
  readonly id: TierId;
  readonly minLevel: number;
  readonly maxLevel: number;
  readonly rewardCoins: number;
  readonly hasTag: boolean;
  readonly hasBanner: boolean;
}

export const TIERS: readonly TierMeta[] = [
  {id: 'tutorial', minLevel: 1, maxLevel: 5, rewardCoins: 10, hasTag: false, hasBanner: false},
  {id: 'easy', minLevel: 6, maxLevel: 40, rewardCoins: 10, hasTag: false, hasBanner: false},
  {id: 'normal', minLevel: 41, maxLevel: 150, rewardCoins: 15, hasTag: false, hasBanner: false},
  {id: 'hard', minLevel: 151, maxLevel: 400, rewardCoins: 25, hasTag: true, hasBanner: true},
  {id: 'superHard', minLevel: 401, maxLevel: 700, rewardCoins: 40, hasTag: true, hasBanner: true},
  {id: 'extreme', minLevel: 701, maxLevel: 1000, rewardCoins: 60, hasTag: true, hasBanner: true},
] as const;

export const TIER_ORDER: readonly TierId[] = TIERS.map((t) => t.id);

export const TIER_MAP: Record<TierId, TierMeta> = {
  tutorial: TIERS[0],
  easy: TIERS[1],
  normal: TIERS[2],
  hard: TIERS[3],
  superHard: TIERS[4],
  extreme: TIERS[5],
};

// Tunable constants for the numeric difficulty score S
// S = baysNeededWeight + 1.5*depth + 40*trapRatio + 0.5*setupMoves
//   + 0.3*vehicleCount + 3*colorCount + 4*obstacles + queueAlternation
export const DIFFICULTY_WEIGHTS = {
  BAYS_NEEDED_WEIGHT: {
    1: 4,
    2: 14,
    3: 28,
    4: 48,
  } as Record<number, number>,
  DEPTH: 1.5,
  TRAP_RATIO: 40,
  SETUP_MOVES: 0.5,
  VEHICLE_COUNT: 0.3,
  COLOR_COUNT: 3,
  OBSTACLES: 4,
  QUEUE_TRANSITION: 0.72,
  QUEUE_DENSITY: 45,
  MIN_STEP: 0.05,
} as const;

export function getTierForLevel(level: number): TierId {
  if (level <= 5) return 'tutorial';
  if (level <= 40) return 'easy';
  if (level <= 150) return 'normal';
  if (level <= 400) return 'hard';
  if (level <= 700) return 'superHard';
  return 'extreme';
}

export function getTierStartLevel(tier: TierId): number {
  return TIER_MAP[tier].minLevel;
}

export function isTierStartLevel(level: number): boolean {
  return TIERS.some((t) => t.minLevel === level);
}

export function getUnlockedTiersUpTo(level: number): TierId[] {
  const out: TierId[] = [];
  for (const t of TIERS) {
    if (level >= t.minLevel) out.push(t.id);
  }
  return out.length > 0 ? out : ['tutorial'];
}

export function getRewardCoinsForLevel(level: number): number {
  return TIER_MAP[getTierForLevel(level)].rewardCoins;
}

export function isHardOrAbove(tier: TierId): tier is 'hard' | 'superHard' | 'extreme' {
  return tier === 'hard' || tier === 'superHard' || tier === 'extreme';
}

export function lengthToKind(len: 2 | 3 | 4): VehicleKind {
  if (len === 2) return 'car';
  if (len === 3) return 'shortBus';
  return 'longBus';
}

export function dirToCode(dir: Direction): 0 | 1 | 2 | 3 {
  if (dir === 'up') return 0;
  if (dir === 'down') return 1;
  if (dir === 'left') return 2;
  return 3;
}

export function obsKindToCode(kind: ObstacleKind): 0 | 1 | 2 {
  if (kind === 'cone') return 0;
  if (kind === 'barrier') return 1;
  return 2;
}

export function computeQueueAlternation(blocks: readonly CompactQueueBlock[]): number {
  if (blocks.length === 0) return 0;
  let totalPax = 0;
  let transitions = 0;
  let prevColor = -1;
  for (let i = 0; i < blocks.length; i++) {
    const c = blocks[i][0];
    const cnt = blocks[i][1];
    if (cnt <= 0) continue;
    totalPax += cnt;
    if (prevColor !== -1 && prevColor !== c) {
      transitions++;
    }
    prevColor = c;
  }
  if (totalPax === 0) return 0;
  const raw =
    transitions * DIFFICULTY_WEIGHTS.QUEUE_TRANSITION +
    (transitions / totalPax) * DIFFICULTY_WEIGHTS.QUEUE_DENSITY;
  return Math.round(raw * 100) / 100;
}

export function computeDifficultyScore(params: {
  baysNeeded: number;
  depth: number;
  trapRatio: number;
  setupMoves: number;
  vehicleCount: number;
  colorCount: number;
  obstacles: number;
  queueAlternation: number;
}): {score: number; queueAlternation: number} {
  const bw = DIFFICULTY_WEIGHTS.BAYS_NEEDED_WEIGHT[params.baysNeeded] ?? params.baysNeeded * 18;
  const raw =
    bw +
    DIFFICULTY_WEIGHTS.DEPTH * params.depth +
    DIFFICULTY_WEIGHTS.TRAP_RATIO * params.trapRatio +
    DIFFICULTY_WEIGHTS.SETUP_MOVES * params.setupMoves +
    DIFFICULTY_WEIGHTS.VEHICLE_COUNT * params.vehicleCount +
    DIFFICULTY_WEIGHTS.COLOR_COUNT * params.colorCount +
    DIFFICULTY_WEIGHTS.OBSTACLES * params.obstacles +
    params.queueAlternation;
  return {
    score: Math.round(raw * 100) / 100,
    queueAlternation: Math.round(params.queueAlternation * 100) / 100,
  };
}

export interface TierBounds {
  readonly tier: TierId;
  readonly minCols: number;
  readonly maxCols: number;
  readonly minRows: number;
  readonly maxRows: number;
  readonly minVeh: number;
  readonly maxVeh: number;
  readonly minColors: number;
  readonly maxColors: number;
  readonly minBays: number;
  readonly maxBays: number;
  readonly minTrap: number;
  readonly maxTrap: number;
  readonly minDepth: number;
  readonly maxDepth: number;
  readonly minObs: number;
  readonly maxObs: number;
  readonly allowLongBus: boolean;
}

export const TIER_BOUNDS: Record<TierId, TierBounds> = {
  tutorial: {
    tier: 'tutorial',
    minCols: 5,
    maxCols: 6,
    minRows: 5,
    maxRows: 6,
    minVeh: 4,
    maxVeh: 8,
    minColors: 2,
    maxColors: 2,
    minBays: 1,
    maxBays: 1,
    minTrap: 0,
    maxTrap: 0,
    minDepth: 0,
    maxDepth: 2,
    minObs: 0,
    maxObs: 0,
    allowLongBus: false,
  },
  easy: {
    tier: 'easy',
    minCols: 6,
    maxCols: 8,
    minRows: 6,
    maxRows: 8,
    minVeh: 8,
    maxVeh: 20,
    minColors: 2,
    maxColors: 3,
    minBays: 1,
    maxBays: 2,
    minTrap: 0,
    maxTrap: 0.1,
    minDepth: 2,
    maxDepth: 3,
    minObs: 0,
    maxObs: 0,
    allowLongBus: false,
  },
  normal: {
    tier: 'normal',
    minCols: 8,
    maxCols: 10,
    minRows: 8,
    maxRows: 10,
    minVeh: 20,
    maxVeh: 36,
    minColors: 3,
    maxColors: 5,
    minBays: 2,
    maxBays: 3,
    minTrap: 0.1,
    maxTrap: 0.3,
    minDepth: 4,
    maxDepth: 6,
    minObs: 0,
    maxObs: 0,
    allowLongBus: false,
  },
  hard: {
    tier: 'hard',
    minCols: 10,
    maxCols: 12,
    minRows: 10,
    maxRows: 12,
    minVeh: 36,
    maxVeh: 46,
    minColors: 5,
    maxColors: 6,
    minBays: 3,
    maxBays: 3,
    minTrap: 0.3,
    maxTrap: 0.5,
    minDepth: 7,
    maxDepth: 10,
    minObs: 0,
    maxObs: 0,
    allowLongBus: true,
  },
  superHard: {
    tier: 'superHard',
    minCols: 12,
    maxCols: 12,
    minRows: 12,
    maxRows: 12,
    minVeh: 44,
    maxVeh: 52,
    minColors: 6,
    maxColors: 7,
    minBays: 3,
    maxBays: 4,
    minTrap: 0.5,
    maxTrap: 0.7,
    minDepth: 11,
    maxDepth: 16,
    minObs: 0,
    maxObs: 3,
    allowLongBus: true,
  },
  extreme: {
    tier: 'extreme',
    minCols: 12,
    maxCols: 12,
    minRows: 12,
    maxRows: 13,
    minVeh: 50,
    maxVeh: 58,
    minColors: 7,
    maxColors: 8,
    minBays: 4,
    maxBays: 4,
    minTrap: 0.7,
    maxTrap: 0.85,
    minDepth: 17,
    maxDepth: 40,
    minObs: 2,
    maxObs: 5,
    allowLongBus: true,
  },
};

export interface LevelParamTarget {
  tier: TierId;
  bounds: TierBounds;
  t: number;
  cols: number;
  rows: number;
  targetVeh: number;
  minVeh: number;
  maxVeh: number;
  targetColors: number;
  targetBays: number;
  targetTrap: number;
  minTrap: number;
  maxTrap: number;
  targetDepth: number;
  minDepth: number;
  maxDepth: number;
  targetObs: number;
  allowLongBus: boolean;
  longBusWeight: number;
  minSetupMoves: number;
  targetScore: number;
  minSubBlock: number;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function getMinSetupMovesForLevel(level: number): number {
  if (level <= 5) return 0;
  if (level <= 40) return Math.floor(lerp(0, 2, (level - 6) / 34));
  if (level <= 150) return Math.floor(lerp(2, 6, (level - 41) / 109));
  if (level <= 400) return Math.floor(lerp(5, 11, (level - 151) / 249));
  if (level <= 700) return Math.floor(lerp(10, 17, (level - 401) / 299));
  return Math.floor(lerp(16, 24, (level - 701) / 299));
}

export function getLevelTargetParams(level: number): LevelParamTarget {
  const tier = getTierForLevel(level);
  const meta = TIER_MAP[tier];
  const bounds = TIER_BOUNDS[tier];
  const span = Math.max(1, meta.maxLevel - meta.minLevel);
  const t = clamp((level - meta.minLevel) / span, 0, 1);

  if (tier === 'tutorial') {
    const size = level <= 3 ? 5 : 6;
    const veh = 3 + level; // 4, 5, 6, 7, 8
    const depth = level === 1 ? 0 : 1;
    return {
      tier,
      bounds,
      t,
      cols: size,
      rows: size,
      targetVeh: veh,
      minVeh: veh,
      maxVeh: veh,
      targetColors: 2,
      targetBays: 1,
      targetTrap: 0,
      minTrap: 0,
      maxTrap: 0,
      targetDepth: depth,
      minDepth: depth,
      maxDepth: level === 1 ? 0 : 2,
      targetObs: 0,
      allowLongBus: false,
      longBusWeight: 0,
      minSetupMoves: 0,
      targetScore: lerp(12.5, 19.5, t),
      minSubBlock: 8,
    };
  }

  if (tier === 'easy') {
    const size = level <= 15 ? 6 : level <= 28 ? 7 : 8;
    const tv = Math.round(lerp(8, 20, t));
    const tc = level <= 18 ? 2 : 3;
    const tb = level <= 22 ? 1 : 2;
    const trap = level <= 26 ? 0 : lerp(0.05, 0.1, (level - 27) / 13);
    const td = level <= 17 ? 2 : 3;
    const targetScore =
      tb === 1
        ? lerp(20.0, 28.5, (level - 6) / 16)
        : lerp(42.0, 52.0, (level - 23) / 17);
    return {
      tier,
      bounds,
      t,
      cols: size,
      rows: size,
      targetVeh: tv,
      minVeh: clamp(tv - 1, bounds.minVeh, bounds.maxVeh),
      maxVeh: clamp(tv + 1, bounds.minVeh, bounds.maxVeh),
      targetColors: tc,
      targetBays: tb,
      targetTrap: trap,
      minTrap: 0,
      maxTrap: level <= 22 ? 0 : 0.1,
      targetDepth: td,
      minDepth: 2,
      maxDepth: 3,
      targetObs: 0,
      allowLongBus: false,
      longBusWeight: 0,
      minSetupMoves: getMinSetupMovesForLevel(level),
      targetScore,
      minSubBlock: 6,
    };
  }

  if (tier === 'normal') {
    const size = level <= 60 ? 8 : level <= 98 ? 9 : 10;
    const tv = Math.round(lerp(20, 36, t));
    const tc = level <= 65 ? 3 : level <= 115 ? 4 : 5;
    const tb = level <= 92 ? 2 : 3;
    const trap = lerp(0.11, 0.29, t);
    const td = level <= 68 ? 4 : level <= 114 ? 5 : 6;
    const targetScore =
      tb === 2
        ? lerp(55.5, 76.0, (level - 41) / 51)
        : lerp(85.0, 108.0, (level - 93) / 57);
    return {
      tier,
      bounds,
      t,
      cols: size,
      rows: size,
      targetVeh: tv,
      minVeh: clamp(tv - 2, bounds.minVeh, bounds.maxVeh),
      maxVeh: clamp(tv + 2, bounds.minVeh, bounds.maxVeh),
      targetColors: tc,
      targetBays: tb,
      targetTrap: trap,
      minTrap: 0.1,
      maxTrap: 0.3,
      targetDepth: td,
      minDepth: Math.max(4, td - 1),
      maxDepth: 6,
      targetObs: 0,
      allowLongBus: false,
      longBusWeight: 0,
      minSetupMoves: getMinSetupMovesForLevel(level),
      targetScore,
      minSubBlock: 5,
    };
  }

  if (tier === 'hard') {
    const size = level <= 185 ? 10 : level <= 265 ? 11 : 12;
    const tv = Math.round(lerp(36, 46, t));
    const tc = level <= 275 ? 5 : 6;
    const trap = lerp(0.31, 0.49, t);
    const td = Math.round(lerp(7, 10, t));
    return {
      tier,
      bounds,
      t,
      cols: size,
      rows: size,
      targetVeh: tv,
      minVeh: clamp(tv - 2, bounds.minVeh, bounds.maxVeh),
      maxVeh: clamp(tv + 2, bounds.minVeh, bounds.maxVeh),
      targetColors: tc,
      targetBays: 3,
      targetTrap: trap,
      minTrap: 0.3,
      maxTrap: 0.5,
      targetDepth: td,
      minDepth: 7,
      maxDepth: 10,
      targetObs: 0,
      allowLongBus: true,
      longBusWeight: lerp(0.08, 0.18, t),
      minSetupMoves: getMinSetupMovesForLevel(level),
      targetScore: lerp(111.0, 162.0, t),
      minSubBlock: 3,
    };
  }

  if (tier === 'superHard') {
    const tv = Math.round(lerp(44, 52, t));
    const tc = level <= 550 ? 6 : 7;
    const tb = level <= 490 ? 3 : 4;
    const trap = lerp(0.51, 0.69, t);
    const td = Math.round(lerp(11, 16, t));
    const obs = level <= 450 ? 0 : level <= 540 ? 1 : level <= 625 ? 2 : 3;
    const targetScore =
      tb === 3
        ? lerp(163.0, 184.0, (level - 401) / 89)
        : lerp(186.0, 232.0, (level - 491) / 209);
    return {
      tier,
      bounds,
      t,
      cols: 12,
      rows: 12,
      targetVeh: tv,
      minVeh: clamp(tv - 2, bounds.minVeh, bounds.maxVeh),
      maxVeh: clamp(tv + 2, bounds.minVeh, bounds.maxVeh),
      targetColors: tc,
      targetBays: tb,
      targetTrap: trap,
      minTrap: 0.5,
      maxTrap: 0.7,
      targetDepth: td,
      minDepth: 11,
      maxDepth: 16,
      targetObs: obs,
      allowLongBus: true,
      longBusWeight: lerp(0.1, 0.14, t),
      minSetupMoves: getMinSetupMovesForLevel(level),
      targetScore,
      minSubBlock: 3,
    };
  }

  // extreme: L701..1000
  const rows = level <= 740 ? 12 : 13;
  const tv = Math.round(lerp(50, 58, t));
  const tc = level <= 850 ? 7 : 8;
  const trap = lerp(0.71, 0.84, t);
  const td = Math.round(lerp(17, 25, t));
  const obs = level <= 775 ? 2 : level <= 855 ? 3 : level <= 930 ? 4 : 5;
  return {
    tier,
    bounds,
    t,
    cols: 12,
    rows,
    targetVeh: tv,
    minVeh: clamp(tv - 2, bounds.minVeh, bounds.maxVeh),
    maxVeh: clamp(tv + 2, bounds.minVeh, bounds.maxVeh),
    targetColors: tc,
    targetBays: 4,
    targetTrap: trap,
    minTrap: 0.7,
    maxTrap: 0.85,
    targetDepth: td,
    minDepth: 17,
    maxDepth: 40,
    targetObs: obs,
    allowLongBus: true,
    longBusWeight: rows === 12 ? 0.04 : 0.08,
    minSetupMoves: getMinSetupMovesForLevel(level),
    targetScore: lerp(234.0, 286.0, t),
    minSubBlock: 2,
  };
}
