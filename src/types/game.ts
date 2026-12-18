export type ColorId = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type Direction = 'up' | 'down' | 'left' | 'right';

export type VehicleKind = 'car' | 'shortBus' | 'longBus';

export type SeatCapacity = number;

export type TierId = 'tutorial' | 'easy' | 'normal' | 'hard' | 'superHard' | 'extreme';

export type ObstacleKind = 'cone' | 'barrier' | 'van';

export type BoosterType = 'sort' | 'vip' | 'passengers';

export type LanguageCode = 'en' | 'ur' | 'hi' | 'es' | 'ar' | 'pt';

export type TrackShape = 'ring' | 'scurve' | 'heart' | 'spiral' | 'oval';

export type GameScreen = 'splash' | 'loading' | 'game';

export type ModalType =
  | null
  | 'win'
  | 'allCleared'
  | 'fail'
  | 'settings'
  | 'replayConfirm'
  | 'language'
  | 'shop'
  | 'unlockConfirm'
  | 'privacy'
  | 'terms'
  | 'about';

export interface VehicleDef {
  id: number;
  row: number;
  col: number;
  dir: Direction;
  kind: VehicleKind;
  length: 2 | 3 | 4;
  capacity: SeatCapacity;
  color: ColorId;
}

export interface ObstacleDef {
  id: number;
  row: number;
  col: number;
  kind: ObstacleKind;
  orient: 'h' | 'v'; // only relevant for 1x2 broken-down van; 1x1 obstacles use 'h'
}

export interface LevelMetrics {
  score: number;
  baysNeeded: number;
  depth: number;
  trapRatio: number;
  setupMoves: number;
  mutualClusters: number;
  solutionLength: number;
  queueAlternation: number;
}

export interface LevelData {
  level: number;
  seed: number;
  rows: number;
  cols: number;
  numColors: number;
  tier: TierId;
  trackShape: TrackShape;
  themeIndex: number;
  vehicles: VehicleDef[];
  obstacles: ObstacleDef[];
  queue: ColorId[];
  metrics: LevelMetrics;
  solution: number[];
}

// Compact build-time serialized level tuple formats (extendable beyond 1000 levels)
// Vehicle tuple: [x(col), y(row), length, dirCode(0:up,1:down,2:left,3:right), color, seats]
export type CompactVehicle = [number, number, 2 | 3 | 4, 0 | 1 | 2 | 3, number, number];
// Obstacle tuple: [x(col), y(row), kindCode(0:cone,1:barrier,2:van), orient(0:h,1:v)]
export type CompactObstacle = [number, number, 0 | 1 | 2, 0 | 1];
// Queue run-length block: [color, count]
export type CompactQueueBlock = [number, number];

export interface CompactLevelEntry {
  l: number;
  w: number;
  h: number;
  t: TierId;
  s: number;
  tk: number;
  th: number;
  b: number;
  d: number;
  tr: number;
  sm: number;
  mc: number;
  v: CompactVehicle[];
  o?: CompactObstacle[];
  q: CompactQueueBlock[];
  sol: number[];
}

export interface CompactLevelFile {
  version: number;
  count: number;
  levels: CompactLevelEntry[];
}

export interface BoosterCounts {
  sort: number;
  vip: number;
  passengers: number;
}

export interface Settings {
  sound: boolean;
  music: boolean;
  vibration: boolean;
  language: LanguageCode;
}

export interface SaveState {
  level: number;
  coins: number;
  boosters: BoosterCounts;
  unlockedSlots: number;
  welcomeGiftClaimed: boolean;
  settings: Settings;
  tutorialLevel1Seen: boolean;
  tutorialLevel2Seen: boolean;
  unlockedTiers: TierId[];
}

export interface ColorSwatch {
  id: ColorId;
  name: string;
  base: string;
  light: string;
  dark: string;
  rim: string;
}

export interface ThemeDef {
  id: string;
  pavement: string;
  pavementLower: string;
  pavementLine: string;
  curbLine: string;
  islandGrass: string;
  islandGrassLight: string;
  islandGrassDark: string;
  cliff: string;
  cliffDark: string;
  asphalt: string;
  asphaltDark: string;
  asphaltLine: string;
  trackCurb: string;
  trackCurbShade: string;
  road: string;
  roadEdge: string;
  roadDash: string;
  planter: string;
  planterRim: string;
  planterShade: string;
  treeCone: string;
  treeConeLight: string;
  treeConeDark: string;
  treeRound: string;
  treeRoundLight: string;
  treeRoundDark: string;
  flowers: readonly string[];
  lampColor: string;
  lampBulb: string;
  flag: string;
  isNight: boolean;
}

export interface EngineCallbacks {
  onWin: (level: number) => void;
  onLose: () => void;
  onLockedSlotTap: (slotIndex: number) => void;
  onVipStateChange: (active: boolean) => void;
  onVipUsed: () => void;
  onTutorialStep: (level: 1 | 2, remainingTaps: number) => void;
  onToast: (messageKey: string) => void;
  onAutoSolveChange?: (active: boolean) => void;
}
