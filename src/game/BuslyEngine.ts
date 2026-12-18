import {
  APP_CONFIG,
  getThemeForLevel,
  OBSTACLES_ENABLED,
  STAGE,
  THEMES,
  VEHICLE_COLORS,
} from '../config/constants';
import {audio} from '../services/audio';
import type {
  ColorId,
  Direction,
  EngineCallbacks,
  LevelData,
  ObstacleKind,
  SeatCapacity,
  ThemeDef,
} from '../types/game';
import {getLevelData} from './levelLoader';
import {OBSTACLE_CELL} from './levelSpecs';
import {HopperPool, ParticlePool, type ReactionPop} from './pools';
import {
  type BayGeom,
  buildSceneLayout,
  drawBay,
  drawEntranceTunnel,
  drawExitCounter,
  drawHelicopter,
  drawObstacle,
  drawParticles,
  drawReactions,
  drawStaticScene,
  drawTrackFrontLayer,
  drawTutorialHand,
  drawVehicleFromSprite,
  type SceneLayout,
} from './renderer';
import {isRayClearOnGrid} from './solver';
import {type ReactionKind, sprites, type VehicleView} from './sprites';
import {buildTrack, type BuiltTrack, type TrackSample} from './trackPaths';

type VehicleState =
  | 'on_grid'
  | 'driving'
  | 'airlifting'
  | 'sorting'
  | 'parked'
  | 'departing'
  | 'gone';

interface PathPoint {
  x: number;
  y: number;
  dist: number;
  angle: number;
}

interface VehicleEntity {
  id: number;
  row: number;
  col: number;
  dir: Direction;
  length: 2 | 3 | 4;
  capacity: SeatCapacity;
  color: ColorId;
  state: VehicleState;
  slotIndex: number; // -1 none, 0..6 regular, STAGE.VIP_SLOT_INDEX (-2) VIP
  x: number;
  y: number;
  angle: number; // radians, 0 = UP (-Y)
  w: number; // current drawn body width (perpendicular to heading)
  h: number; // current drawn body length (along heading)
  gridW: number;
  gridH: number;
  parkW: number;
  parkH: number;
  reserved: number;
  boarded: number;
  scaleX: number;
  scaleY: number;
  lift: number;
  shakeTimer: number;
  arrowFlashTimer: number;
  bounceTimer: number;
  streakAccum: number;
  // Driving / departing curved path
  path: PathPoint[];
  pathLen: number;
  pathElapsed: number;
  pathDuration: number;
  startAngle: number;
  endAngle: number;
  // Airlift (helicopter)
  airStartX: number;
  airStartY: number;
  airEndX: number;
  airEndY: number;
  airElapsed: number;
  airDuration: number;
  // Sort arc
  sortStartX: number;
  sortStartY: number;
  sortEndX: number;
  sortEndY: number;
  sortElapsed: number;
  sortDuration: number;
  // Full departure lurch delay
  departDelay: number;
}

interface ObstacleEntity {
  id: number;
  row: number;
  col: number;
  kind: ObstacleKind;
  orient: 'h' | 'v';
  x: number;
  y: number;
  w: number;
  h: number;
  wobbleTimer: number;
}

type GridDrawable =
  | {kind: 'vehicle'; bottomRow: number; col: number; v: VehicleEntity}
  | {kind: 'obstacle'; bottomRow: number; col: number; o: ObstacleEntity};

function dirToAngle(dir: Direction): number {
  if (dir === 'up') return 0;
  if (dir === 'right') return Math.PI * 0.5;
  if (dir === 'down') return Math.PI;
  return -Math.PI * 0.5;
}

function lerpAngle(a: number, b: number, t: number): number {
  const diff = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
  return a + diff * t;
}

function easeOutCubic(t: number): number {
  const u = 1 - t;
  return 1 - u * u * u;
}

function easeInOutQuad(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function buildFilletedPath(
  rawPts: Array<{x: number; y: number}>,
  cornerRadius = 40,
): {pts: PathPoint[]; totalLen: number} {
  // Remove near-duplicate consecutive waypoints
  const pts: Array<{x: number; y: number}> = [];
  for (const p of rawPts) {
    const last = pts[pts.length - 1];
    if (!last || Math.hypot(p.x - last.x, p.y - last.y) > 2) pts.push(p);
  }
  if (pts.length < 2) {
    const p = pts[0] ?? {x: 0, y: 0};
    return {pts: [{x: p.x, y: p.y, dist: 0, angle: 0}], totalLen: 0};
  }

  const dense: Array<{x: number; y: number}> = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const next = pts[i + 1];
    const d1 = Math.hypot(curr.x - prev.x, curr.y - prev.y);
    const d2 = Math.hypot(next.x - curr.x, next.y - curr.y);
    const r = Math.min(cornerRadius, d1 * 0.44, d2 * 0.44);
    if (r < 4) {
      dense.push(curr);
      continue;
    }
    const ax = curr.x - ((curr.x - prev.x) / d1) * r;
    const ay = curr.y - ((curr.y - prev.y) / d1) * r;
    const bx = curr.x + ((next.x - curr.x) / d2) * r;
    const by = curr.y + ((next.y - curr.y) / d2) * r;
    const steps = 8;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const mt = 1 - t;
      dense.push({
        x: mt * mt * ax + 2 * mt * t * curr.x + t * t * bx,
        y: mt * mt * ay + 2 * mt * t * curr.y + t * t * by,
      });
    }
  }
  dense.push(pts[pts.length - 1]);

  const out: PathPoint[] = [];
  let total = 0;
  for (let i = 0; i < dense.length; i++) {
    if (i > 0) {
      total += Math.hypot(dense[i].x - dense[i - 1].x, dense[i].y - dense[i - 1].y);
    }
    const a = dense[Math.max(0, i - 1)];
    const b = dense[Math.min(dense.length - 1, i + 1)];
    // Angle where 0 = UP (-Y), matching sprites
    const ang = Math.atan2(b.x - a.x, -(b.y - a.y));
    out.push({x: dense[i].x, y: dense[i].y, dist: total, angle: ang});
  }
  return {pts: out, totalLen: Math.max(0.001, total)};
}

function samplePath(
  pts: readonly PathPoint[],
  dist: number,
  out: {x: number; y: number; angle: number},
): void {
  if (pts.length === 0) return;
  if (dist <= 0 || pts.length === 1) {
    out.x = pts[0].x;
    out.y = pts[0].y;
    out.angle = pts[0].angle;
    return;
  }
  const last = pts[pts.length - 1];
  if (dist >= last.dist) {
    out.x = last.x;
    out.y = last.y;
    out.angle = last.angle;
    return;
  }
  let lo = 0;
  let hi = pts.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (pts[mid].dist <= dist) lo = mid;
    else hi = mid;
  }
  const a = pts[lo];
  const b = pts[hi];
  const span = Math.max(0.0001, b.dist - a.dist);
  const f = (dist - a.dist) / span;
  out.x = a.x + (b.x - a.x) * f;
  out.y = a.y + (b.y - a.y) * f;
  out.angle = lerpAngle(a.angle, b.angle, f);
}

const FIXED_DT = 1 / 60;
const CELEBRATION_COLORS = ['#FFC21A', '#2F8CF2', '#FF5FA8', '#17D90B', '#FF8A2A', '#FFFFFF'];

export class BuslyEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly callbacks: EngineCallbacks;
  private readonly staticCanvas: HTMLCanvasElement;
  private readonly staticCtx: CanvasRenderingContext2D;

  private stageScale = 1;
  private stageOffsetX = 0;
  private stageOffsetY = 0;
  private dpr = 1;
  private viewW: number = STAGE.W;
  private viewH: number = STAGE.H;
  private viewMinX = 0;
  private viewMinY = 0;
  private viewMaxX: number = STAGE.W;
  private viewMaxY: number = STAGE.H;
  private rafId: number | null = null;
  private lastFrameMs = 0;
  private accumulator = 0;
  private elapsedTime = 0;
  private paused = false;

  private levelData!: LevelData;
  private theme!: ThemeDef;
  private track!: BuiltTrack;
  private layout!: SceneLayout;
  private vehicles: VehicleEntity[] = [];
  private obstacles: ObstacleEntity[] = [];
  private gridDrawables: GridDrawable[] = [];
  private vehicleById = new Map<number, VehicleEntity>();
  private grid = new Int16Array(0);
  private autoSolveActive = false;
  private autoSolveIndex = 0;
  private autoSolveTimer = 0;

  private unlockedSlots: number = APP_CONFIG.INITIAL_OPEN_SLOTS;
  private slotOwners: Array<number | null> = new Array(APP_CONFIG.TOTAL_SLOTS).fill(null);
  private vipOwner: number | null = null;
  private vipMode = false;
  private unlockLabel = 'UNLOCK';

  private headRow: number[] = [];
  private tailQueue: ColorId[] = [];
  private queueHeadPtr = 0; // O(1) dequeue pointer into tailQueue
  private queueAdvanceVisual = 0;
  private boardCooldown = 0;
  private hopPitchStep = 0;

  private readonly particles = new ParticlePool(440);
  private readonly hoppers = new HopperPool(420);
  private readonly reactions: ReactionPop[] = [];
  private lastHappyReactionAt = -10;
  private lastWorriedReactionAt = -10;

  private status: 'playing' | 'winning' | 'won' | 'lost' = 'playing';
  private winTimer = 0;
  private loseTimer = 0;
  private loseCheckPending = false;
  private rushBannerBusy = false;

  private tutorial1TapsLeft = 0;
  private tutorial2Active = false;

  private readonly tmpSample: TrackSample = {x: 0, y: 0, tx: 0, ty: 1, nx: -1, ny: 0, distFromExit: 0};
  private readonly tmpPathPt = {x: 0, y: 0, angle: 0};
  private readonly paxScratch: Array<{x: number; y: number; color: ColorId}> = [];

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d', {alpha: false});
    if (!ctx) throw new Error('2D canvas context unavailable');
    this.ctx = ctx;
    this.callbacks = callbacks;

    this.staticCanvas = document.createElement('canvas');
    const sCtx = this.staticCanvas.getContext('2d', {alpha: false});
    if (!sCtx) throw new Error('Offscreen 2D static context unavailable');
    this.staticCtx = sCtx;

    sprites.warmup();
    for (let i = 0; i < 8; i++) {
      this.reactions.push({active: false, kind: 'happy', x: 0, y: 0, life: 0, maxLife: 0.85});
    }
  }

  public start(): void {
    if (this.rafId !== null) return;
    this.lastFrameMs = performance.now();
    const tick = (now: number) => {
      this.rafId = window.requestAnimationFrame(tick);
      if (this.paused) {
        this.lastFrameMs = now;
        return;
      }
      const rawDt = Math.min(0.05, Math.max(0, (now - this.lastFrameMs) / 1000));
      this.lastFrameMs = now;
      this.accumulator += rawDt;
      while (this.accumulator >= FIXED_DT) {
        this.step(FIXED_DT);
        this.accumulator -= FIXED_DT;
      }
      this.render();
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (!paused) {
      this.lastFrameMs = performance.now();
      this.accumulator = 0;
    }
  }

  public setRushBannerBusy(busy: boolean): void {
    this.rushBannerBusy = busy;
  }

  public setUnlockLabel(label: string): void {
    this.unlockLabel = label;
  }

  public setUnlockedSlots(count: number): void {
    const prev = this.unlockedSlots;
    this.unlockedSlots = Math.max(APP_CONFIG.INITIAL_OPEN_SLOTS, Math.min(APP_CONFIG.TOTAL_SLOTS, count));
    if (this.unlockedSlots > prev && this.status === 'lost') {
      this.status = 'playing';
      this.loseTimer = 0;
      this.loseCheckPending = false;
    }
  }

  public getUnlockBayCenter(slotIndex: number): {x: number; y: number} {
    const bay = this.layout?.bays[Math.max(0, Math.min(STAGE.BAY_CENTERS_X.length - 1, slotIndex))];
    return bay ? {x: bay.x, y: bay.y} : {x: 478, y: 555};
  }

  public spawnUnlockBurst(slotIndex: number): void {
    const pos = this.getUnlockBayCenter(slotIndex);
    this.particles.burst(pos.x, pos.y, ['#17D90B', '#FFE066', '#FFFFFF', '#59C3FF'], 22, 230);
  }

  public resize(viewW: number, viewH: number, offsetX: number, offsetY: number, scale: number): void {
    const safeW = Math.max(100, viewW);
    const safeH = Math.max(100, viewH);
    const safeScale = Math.max(0.1, scale);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const bw = Math.max(1, Math.round(safeW * dpr));
    const bh = Math.max(1, Math.round(safeH * dpr));

    const changed =
      this.canvas.width !== bw ||
      this.canvas.height !== bh ||
      Math.abs(this.stageScale - safeScale) > 0.0001 ||
      Math.abs(this.stageOffsetX - offsetX) > 0.25 ||
      Math.abs(this.stageOffsetY - offsetY) > 0.25 ||
      this.dpr !== dpr;

    this.viewW = safeW;
    this.viewH = safeH;
    this.stageScale = safeScale;
    this.stageOffsetX = offsetX;
    this.stageOffsetY = offsetY;
    this.dpr = dpr;
    this.viewMinX = -offsetX / safeScale;
    this.viewMinY = -offsetY / safeScale;
    this.viewMaxX = (safeW - offsetX) / safeScale;
    this.viewMaxY = (safeH - offsetY) / safeScale;

    if (changed) {
      this.canvas.width = bw;
      this.canvas.height = bh;
      if (this.layout && this.track && this.theme) {
        this.rebuildStaticCache();
        this.render();
      }
    }
  }

  private rebuildStaticCache(): void {
    const bw = Math.max(1, Math.round(this.viewW * this.dpr));
    const bh = Math.max(1, Math.round(this.viewH * this.dpr));
    this.staticCanvas.width = bw;
    this.staticCanvas.height = bh;
    const s = this.stageScale * this.dpr;
    this.staticCtx.setTransform(s, 0, 0, s, this.stageOffsetX * this.dpr, this.stageOffsetY * this.dpr);
    drawStaticScene(this.staticCtx, this.layout, this.theme, this.track, {
      minX: this.viewMinX - 4,
      minY: this.viewMinY - 4,
      maxX: this.viewMaxX + 4,
      maxY: this.viewMaxY + 4,
    });
  }

  public getLevelData(): LevelData | null {
    return this.levelData ?? null;
  }

  public startAutoSolve(): void {
    if (!this.levelData) return;
    const lvl = this.levelData.level;
    this.loadLevel(lvl, this.unlockedSlots, {tutorial1: false, tutorial2: false}, true);
    this.autoSolveActive = true;
    this.autoSolveIndex = 0;
    this.autoSolveTimer = 0.14;
    this.callbacks.onAutoSolveChange?.(true);
  }

  public stopAutoSolve(notify = true): void {
    if (!this.autoSolveActive) return;
    this.autoSolveActive = false;
    this.autoSolveIndex = 0;
    this.autoSolveTimer = 0;
    if (notify) this.callbacks.onAutoSolveChange?.(false);
  }

  public loadLevel(
    level: number,
    unlockedSlots: number,
    opts: {tutorial1: boolean; tutorial2: boolean},
    preserveAutoSolve = false,
  ): void {
    if (!preserveAutoSolve) {
      this.stopAutoSolve(false);
    }
    this.unlockedSlots = Math.max(
      APP_CONFIG.INITIAL_OPEN_SLOTS,
      Math.min(APP_CONFIG.TOTAL_SLOTS, unlockedSlots),
    );
    this.levelData = getLevelData(level);
    this.theme = THEMES[this.levelData.themeIndex] ?? getThemeForLevel(level);
    this.layout = buildSceneLayout(this.levelData.rows, this.levelData.cols);
    this.track = buildTrack(this.levelData.trackShape);

    this.slotOwners.fill(null);
    this.vipOwner = null;
    if (this.vipMode) {
      this.vipMode = false;
      this.callbacks.onVipStateChange(false);
    }

    this.particles.clear();
    this.hoppers.clear();
    for (const r of this.reactions) r.active = false;

    this.status = 'playing';
    this.winTimer = 0;
    this.loseTimer = 0;
    this.loseCheckPending = false;
    this.rushBannerBusy = false;
    this.boardCooldown = 0.08;
    this.hopPitchStep = 0;
    this.queueAdvanceVisual = 0;
    this.tutorial1TapsLeft =
      level === 1 && opts.tutorial1 ? Math.min(3, this.levelData.vehicles.length) : 0;
    this.tutorial2Active = level === 2 && opts.tutorial2;

    // Build queue with O(1) dequeue pointer
    const headCount = Math.min(APP_CONFIG.HEAD_ROW_SIZE, this.levelData.queue.length);
    this.headRow = this.levelData.queue.slice(0, headCount);
    this.tailQueue = this.levelData.queue.slice(headCount);
    this.queueHeadPtr = 0;

    // Build vehicles & fixed obstacles in exact grid positions (inset ~2px each side)
    this.vehicles = [];
    this.obstacles = [];
    this.vehicleById.clear();
    this.grid = new Int16Array(this.levelData.rows * this.levelData.cols).fill(-1);

    const cs = this.layout.cellSize;
    const inset = cs <= 50 ? 2 : 3.5;

    if (OBSTACLES_ENABLED && this.levelData.obstacles.length > 0) {
      for (const def of this.levelData.obstacles) {
        const isVan = def.kind === 'van';
        const vert = isVan && def.orient === 'v';
        const spanR = vert ? 2 : 1;
        const spanC = isVan && !vert ? 2 : 1;
        const ow = cs * spanC - inset * 2;
        const oh = cs * spanR - inset * 2;
        const ox = this.layout.gridOriginX + (def.col + spanC * 0.5) * cs;
        const oy = this.layout.gridOriginY + (def.row + spanR * 0.5) * cs;
        this.obstacles.push({
          id: def.id,
          row: def.row,
          col: def.col,
          kind: def.kind,
          orient: def.orient,
          x: ox,
          y: oy,
          w: ow,
          h: oh,
          wobbleTimer: 0,
        });
        for (let dr = 0; dr < spanR; dr++) {
          for (let dc = 0; dc < spanC; dc++) {
            const rr = def.row + dr;
            const cc = def.col + dc;
            if (rr >= 0 && rr < this.levelData.rows && cc >= 0 && cc < this.levelData.cols) {
              this.grid[rr * this.levelData.cols + cc] = OBSTACLE_CELL;
            }
          }
        }
      }
    }

    for (const def of this.levelData.vehicles) {
      const vertical = def.dir === 'up' || def.dir === 'down';
      const gridW = cs - inset * 2;
      const gridH = cs * def.length - inset * 2;
      const cx = this.layout.gridOriginX + (def.col + (vertical ? 0.5 : def.length * 0.5)) * cs;
      const cy = this.layout.gridOriginY + (def.row + (vertical ? def.length * 0.5 : 0.5)) * cs;

      // Parked vehicle scaled neatly to fit inside a 70x125 bay while preserving silhouette
      const aspect = gridW / Math.max(1, gridH);
      const maxParkH = def.length === 2 ? 96 : def.length === 3 ? 106 : 112;
      const maxParkW = 54;
      let parkW = Math.min(maxParkW, maxParkH * aspect);
      let parkH = maxParkH;
      if (parkW < 40) {
        parkW = 42;
      }

      const ent: VehicleEntity = {
        id: def.id,
        row: def.row,
        col: def.col,
        dir: def.dir,
        length: def.length,
        capacity: def.capacity,
        color: def.color,
        state: 'on_grid',
        slotIndex: -1,
        x: cx,
        y: cy,
        angle: dirToAngle(def.dir),
        w: gridW,
        h: gridH,
        gridW,
        gridH,
        parkW,
        parkH,
        reserved: 0,
        boarded: 0,
        scaleX: 1,
        scaleY: 1,
        lift: 0,
        shakeTimer: 0,
        arrowFlashTimer: 0,
        bounceTimer: 0,
        streakAccum: 0,
        path: [],
        pathLen: 0,
        pathElapsed: 0,
        pathDuration: 0.65,
        startAngle: 0,
        endAngle: 0,
        airStartX: 0,
        airStartY: 0,
        airEndX: 0,
        airEndY: 0,
        airElapsed: 0,
        airDuration: 0.78,
        sortStartX: 0,
        sortStartY: 0,
        sortEndX: 0,
        sortEndY: 0,
        sortElapsed: 0,
        sortDuration: 0.4,
        departDelay: 0,
      };
      this.vehicles.push(ent);
      this.vehicleById.set(ent.id, ent);

      for (let i = 0; i < def.length; i++) {
        const r = vertical ? def.row + i : def.row;
        const c = vertical ? def.col : def.col + i;
        this.grid[r * this.levelData.cols + c] = def.id;
      }
    }

    // Cache top-to-bottom draw order so vehicles and fixed obstacles overlap cleanly in 2.5D
    const drawables: GridDrawable[] = [];
    for (const v of this.vehicles) {
      drawables.push({
        kind: 'vehicle',
        bottomRow: v.row + (v.dir === 'up' || v.dir === 'down' ? v.length : 1),
        col: v.col,
        v,
      });
    }
    for (const o of this.obstacles) {
      drawables.push({
        kind: 'obstacle',
        bottomRow: o.row + (o.kind === 'van' && o.orient === 'v' ? 2 : 1),
        col: o.col,
        o,
      });
    }
    drawables.sort((a, b) => (a.bottomRow !== b.bottomRow ? a.bottomRow - b.bottomRow : a.col - b.col));
    this.gridDrawables = drawables;

    this.rebuildStaticCache();
    this.render();
  }

  private getBay(slotIndex: number): BayGeom {
    if (slotIndex === STAGE.VIP_SLOT_INDEX) return this.layout.vipBay;
    return this.layout.bays[slotIndex];
  }

  private findFreeOpenSlot(): number {
    for (let i = 0; i < this.unlockedSlots; i++) {
      if (this.slotOwners[i] === null) return i;
    }
    return -1;
  }

  private getTailLength(): number {
    return this.tailQueue.length - this.queueHeadPtr;
  }

  private getWaitingCount(): number {
    let headAlive = 0;
    for (let i = 0; i < this.headRow.length; i++) {
      if (this.headRow[i] >= 0) headAlive++;
    }
    return headAlive + this.getTailLength();
  }

  private clearVehicleFromGrid(v: VehicleEntity): void {
    const vertical = v.dir === 'up' || v.dir === 'down';
    for (let i = 0; i < v.length; i++) {
      const r = vertical ? v.row + i : v.row;
      const c = vertical ? v.col : v.col + i;
      if (this.grid[r * this.levelData.cols + c] === v.id) {
        this.grid[r * this.levelData.cols + c] = -1;
      }
    }
  }

  private spawnReaction(kind: ReactionKind, x: number, y: number): void {
    if (!APP_CONFIG.EMOJI_REACTIONS) return;
    if (kind === 'happy') {
      if (this.elapsedTime - this.lastHappyReactionAt < 1.6) return;
      this.lastHappyReactionAt = this.elapsedTime;
    } else {
      if (this.elapsedTime - this.lastWorriedReactionAt < 1.0) return;
      this.lastWorriedReactionAt = this.elapsedTime;
    }
    for (const r of this.reactions) {
      if (!r.active) {
        r.active = true;
        r.kind = kind;
        r.x = Math.max(90, Math.min(STAGE.W - 90, x));
        r.y = Math.max(180, Math.min(STAGE.H - 180, y));
        r.life = 0;
        r.maxLife = 0.85;
        return;
      }
    }
  }

  public handlePointerDown(clientX: number, clientY: number): void {
    if (this.paused || this.status !== 'playing' || !this.layout || this.rushBannerBusy) return;
    audio.unlock();

    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = (clientX - rect.left - this.stageOffsetX) / this.stageScale;
    const y = (clientY - rect.top - this.stageOffsetY) / this.stageScale;

    // 1. Check locked parking bays (generous rotated hit test)
    if (!this.vipMode) {
      for (let i = this.unlockedSlots; i < APP_CONFIG.TOTAL_SLOTS; i++) {
        const bay = this.layout.bays[i];
        if (this.pointInRotatedRect(x, y, bay.x, bay.y, bay.w + 10, bay.h + 10, bay.angle)) {
          audio.click();
          this.callbacks.onLockedSlotTap(i);
          return;
        }
      }
    }

    if (this.autoSolveActive) {
      this.stopAutoSolve(true);
    }

    // 2. Exact grid vehicle hit first so adjacent touch forgiveness never steals obstacle taps
    const exactVeh = this.findVehicleAtExact(x, y);
    if (exactVeh) {
      if (this.vipMode) {
        this.launchVipAirlift(exactVeh);
        return;
      }
      this.tryDriveVehicle(exactVeh);
      return;
    }

    // 3. Fixed obstacle tap: subtle wobble only (no toast, never lifted by VIP)
    const obs = this.findObstacleAt(x, y);
    if (obs) {
      obs.wobbleTimer = 0.28;
      audio.obstacleBump();
      return;
    }

    // 4. Forgiving edge pad vehicle hit (helps on dense 12x12/12x13 phones)
    const tapped = this.findVehicleAtNear(x, y);
    if (tapped) {
      if (this.vipMode) {
        this.launchVipAirlift(tapped);
        return;
      }
      this.tryDriveVehicle(tapped);
      return;
    }

    // Tapping outside cancels armed VIP mode without consuming
    if (this.vipMode) {
      this.vipMode = false;
      this.callbacks.onVipStateChange(false);
      audio.click();
    }
  }

  private pointInRotatedRect(
    px: number,
    py: number,
    cx: number,
    cy: number,
    w: number,
    h: number,
    angle: number,
  ): boolean {
    const dx = px - cx;
    const dy = py - cy;
    const cos = Math.cos(-angle);
    const sin = Math.sin(-angle);
    const lx = dx * cos - dy * sin;
    const ly = dx * sin + dy * cos;
    return Math.abs(lx) <= w * 0.5 && Math.abs(ly) <= h * 0.5;
  }

  private findVehicleAtExact(x: number, y: number): VehicleEntity | null {
    for (let i = this.vehicles.length - 1; i >= 0; i--) {
      const v = this.vehicles[i];
      if (v.state !== 'on_grid') continue;
      const vertical = v.dir === 'up' || v.dir === 'down';
      const bw = vertical ? v.gridW : v.gridH;
      const bh = vertical ? v.gridH : v.gridW;
      if (Math.abs(x - v.x) <= bw * 0.5 + 3 && Math.abs(y - v.y) <= bh * 0.5 + 3) {
        return v;
      }
    }
    return null;
  }

  private findObstacleAt(x: number, y: number): ObstacleEntity | null {
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const o = this.obstacles[i];
      if (Math.abs(x - o.x) <= o.w * 0.5 + 3 && Math.abs(y - o.y) <= o.h * 0.5 + 3) {
        return o;
      }
    }
    return null;
  }

  private findVehicleAtNear(x: number, y: number): VehicleEntity | null {
    let best: VehicleEntity | null = null;
    let bestDist = 14;
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v.state !== 'on_grid') continue;
      const vertical = v.dir === 'up' || v.dir === 'down';
      const hw = (vertical ? v.gridW : v.gridH) * 0.5;
      const hh = (vertical ? v.gridH : v.gridW) * 0.5;
      const dx = Math.max(0, Math.abs(x - v.x) - hw);
      const dy = Math.max(0, Math.abs(y - v.y) - hh);
      const d = Math.hypot(dx, dy);
      if (d < bestDist) {
        bestDist = d;
        best = v;
      }
    }
    return best;
  }

  private tryDriveVehicle(v: VehicleEntity): void {
    const clear = isRayClearOnGrid(
      this.grid,
      this.levelData.rows,
      this.levelData.cols,
      v.row,
      v.col,
      v.dir,
      v.length,
      v.id,
    );

    if (!clear) {
      v.shakeTimer = 0.3;
      v.arrowFlashTimer = 0.34;
      audio.blocked();
      const freeCount = this.countFreeOpenSlots();
      this.spawnReaction(freeCount <= 1 ? 'crying' : 'worried', v.x, Math.min(v.y - 36, STAGE.GRID_Y - 12));
      if (this.tutorial2Active) {
        this.tutorial2Active = false;
        this.callbacks.onTutorialStep(2, 0);
      }
      return;
    }

    const slot = this.findFreeOpenSlot();
    if (slot === -1) {
      v.shakeTimer = 0.28;
      v.arrowFlashTimer = 0.28;
      audio.blocked();
      this.spawnReaction('crying', STAGE.W * 0.5, STAGE.GRID_Y - 18);
      this.loseCheckPending = true;
      return;
    }

    // Reserve slot and build smooth curved exit path onto road strip -> bay
    this.clearVehicleFromGrid(v);
    this.slotOwners[slot] = v.id;
    v.slotIndex = slot;
    v.state = 'driving';
    v.scaleX = 0.84;
    v.scaleY = 1.18;
    v.streakAccum = 0;

    const bay = this.getBay(slot);
    const leftLane = Math.max(38, this.layout.gridOriginX - 38);
    const rightLane = Math.min(STAGE.W - 38, this.layout.gridOriginX + this.layout.gridPixelW + 38);
    const bottomLane = Math.min(1358, this.layout.gridOriginY + this.layout.gridPixelH + 26);
    const roadY = STAGE.ROAD_CENTER_Y;
    const raw: Array<{x: number; y: number}> = [{x: v.x, y: v.y}];

    if (v.dir === 'up') {
      raw.push({x: v.x, y: roadY});
    } else if (v.dir === 'left') {
      raw.push({x: leftLane, y: v.y});
      raw.push({x: leftLane, y: roadY});
    } else if (v.dir === 'right') {
      raw.push({x: rightLane, y: v.y});
      raw.push({x: rightLane, y: roadY});
    } else {
      // 'down': swing around the closer outer side lane onto the road strip
      const sideX = v.x < STAGE.W * 0.5 ? leftLane : rightLane;
      raw.push({x: v.x, y: bottomLane});
      raw.push({x: sideX, y: bottomLane});
      raw.push({x: sideX, y: roadY});
    }

    // Approach point right below bay matching the -20deg entry line
    raw.push({x: bay.x + 26, y: roadY});
    raw.push({x: bay.x, y: bay.y});

    const built = buildFilletedPath(raw, 42);
    v.path = built.pts;
    v.pathLen = built.totalLen;
    v.pathElapsed = 0;
    const baseDur = Math.max(0.54, Math.min(0.76, built.totalLen / 1380 + 0.16));
    v.pathDuration = this.autoSolveActive ? baseDur * 0.36 : baseDur;
    v.startAngle = v.angle;
    v.endAngle = bay.angle;

    audio.tapVehicle();
    this.loseCheckPending = false;

    if (this.tutorial1TapsLeft > 0) {
      this.tutorial1TapsLeft--;
      this.callbacks.onTutorialStep(1, this.tutorial1TapsLeft);
    }
  }

  private countFreeOpenSlots(): number {
    let free = 0;
    for (let i = 0; i < this.unlockedSlots; i++) {
      if (this.slotOwners[i] === null) free++;
    }
    return free;
  }

  // --- Boosters ---

  public useSort(): boolean {
    if (this.status !== 'playing' || this.rushBannerBusy) return false;

    const parkedVehicles: VehicleEntity[] = [];
    const availableSlots: number[] = [];

    for (let s = 0; s < this.unlockedSlots; s++) {
      const ownerId = this.slotOwners[s];
      if (ownerId === null) {
        availableSlots.push(s);
      } else {
        const v = this.vehicleById.get(ownerId);
        if (v && v.state === 'parked') {
          parkedVehicles.push(v);
          availableSlots.push(s);
        }
      }
    }

    if (parkedVehicles.length === 0) {
      this.callbacks.onToast('toastNoCarToSort');
      audio.blocked();
      return false;
    }

    // Earliest appearance of each color in headRow then tailQueue
    const firstSeen = new Int32Array(8).fill(999999);
    for (let i = 0; i < this.headRow.length; i++) {
      const c = this.headRow[i];
      if (c >= 0 && firstSeen[c] === 999999) firstSeen[c] = i;
    }
    for (let k = this.queueHeadPtr; k < this.tailQueue.length; k++) {
      const c = this.tailQueue[k];
      if (firstSeen[c] === 999999) {
        firstSeen[c] = APP_CONFIG.HEAD_ROW_SIZE + (k - this.queueHeadPtr);
      }
    }

    const sorted = parkedVehicles.slice().sort((a, b) => {
      const fa = firstSeen[a.color];
      const fb = firstSeen[b.color];
      if (fa !== fb) return fa - fb;
      const freeA = a.capacity - a.reserved;
      const freeB = b.capacity - b.reserved;
      if (freeA !== freeB) return freeA - freeB;
      return a.slotIndex - b.slotIndex;
    });

    let anyMoved = false;
    for (let i = 0; i < sorted.length; i++) {
      if (sorted[i].slotIndex !== availableSlots[i]) {
        anyMoved = true;
        break;
      }
    }

    if (!anyMoved) {
      this.callbacks.onToast('toastAlreadySorted');
      audio.blocked();
      return false;
    }

    // Clear all available slots, then assign sorted vehicles to leftmost available slots
    for (const s of availableSlots) this.slotOwners[s] = null;

    for (let i = 0; i < sorted.length; i++) {
      const v = sorted[i];
      const newSlot = availableSlots[i];
      this.slotOwners[newSlot] = v.id;
      if (v.slotIndex !== newSlot) {
        const bay = this.getBay(newSlot);
        v.slotIndex = newSlot;
        v.state = 'sorting';
        v.sortStartX = v.x;
        v.sortStartY = v.y;
        v.sortEndX = bay.x;
        v.sortEndY = bay.y;
        v.sortElapsed = 0;
        v.sortDuration = 0.42;
      }
    }

    if (this.vipMode) {
      this.vipMode = false;
      this.callbacks.onVipStateChange(false);
    }

    audio.sortWhoosh();
    this.loseCheckPending = false;
    return true;
  }

  public toggleVipMode(force?: boolean): boolean {
    if (this.status !== 'playing' || this.rushBannerBusy) return false;
    const next = force !== undefined ? force : !this.vipMode;
    if (!next) {
      if (this.vipMode) {
        this.vipMode = false;
        this.callbacks.onVipStateChange(false);
      }
      return false;
    }
    if (this.vipOwner !== null) {
      this.callbacks.onToast('toastVipOccupied');
      audio.blocked();
      return false;
    }
    const hasGridVehicle = this.vehicles.some((v) => v.state === 'on_grid');
    if (!hasGridVehicle) {
      this.callbacks.onToast('toastNoVehicles');
      audio.blocked();
      return false;
    }
    this.vipMode = true;
    this.callbacks.onVipStateChange(true);
    audio.click();
    return true;
  }

  private launchVipAirlift(v: VehicleEntity): void {
    if (this.vipOwner !== null) {
      this.vipMode = false;
      this.callbacks.onVipStateChange(false);
      this.callbacks.onToast('toastVipOccupied');
      return;
    }

    this.clearVehicleFromGrid(v);
    this.vipOwner = v.id;
    v.slotIndex = STAGE.VIP_SLOT_INDEX;
    v.state = 'airlifting';
    v.airStartX = v.x;
    v.airStartY = v.y;
    v.airEndX = this.layout.vipBay.x;
    v.airEndY = this.layout.vipBay.y;
    v.airElapsed = 0;
    v.airDuration = 0.84;
    v.startAngle = v.angle;
    v.endAngle = this.layout.vipBay.angle;

    this.vipMode = false;
    this.callbacks.onVipStateChange(false);
    this.callbacks.onVipUsed();
    audio.helicopter();
    this.particles.smoke(v.x, v.y, 7, '#E3E9F2');
    this.loseCheckPending = false;
  }

  public canTriggerPassengersRush(): boolean {
    if (this.status !== 'playing') return false;
    for (const v of this.vehicles) {
      if ((v.state === 'parked' || v.state === 'sorting') && v.reserved < v.capacity) {
        return true;
      }
    }
    return false;
  }

  public executePassengersRush(): boolean {
    if (this.status !== 'playing') return false;
    const targets = this.vehicles.filter(
      (v) => (v.state === 'parked' || v.state === 'sorting') && v.reserved < v.capacity,
    );
    if (targets.length === 0) return false;

    let waveIdx = 0;
    const rowSpacing = this.getRowSpacing();
    const spawnRushHopper = (color: ColorId, target: VehicleEntity, sx: number, sy: number) => {
      target.reserved++;
      const delay = Math.min(0.85, waveIdx * 0.024);
      waveIdx++;
      const door = this.getVehicleDoor(target);
      const laneX = (sx + door.x) * 0.5;
      const laneY = Math.min(sy, door.y) - 30;
      if (this.hoppers.activeCount < this.hoppers.items.length) {
        this.hoppers.spawn(color, sx, sy, laneX, laneY, door.x, door.y, target.id, delay, true);
      } else {
        // Pool saturated safety: board immediately so zero passengers are ever dropped
        this.creditBoardedPassenger(target.id);
      }
    };

    const pickTargetForColor = (c: ColorId): VehicleEntity | null => {
      let best: VehicleEntity | null = null;
      let bestFree = 9999;
      for (const t of targets) {
        const free = t.capacity - t.reserved;
        if (t.color === c && free > 0 && free < bestFree) {
          bestFree = free;
          best = t;
        }
      }
      return best;
    };

    // 1. Pull from headRow first
    for (let i = 0; i < this.headRow.length; i++) {
      const c = this.headRow[i];
      if (c < 0) continue;
      const t = pickTargetForColor(c as ColorId);
      if (!t) continue;
      this.headRow[i] = -1;
      const pos = this.getQueueSlotPos(0, i, rowSpacing);
      spawnRushHopper(c as ColorId, t, pos.x, pos.y);
    }

    // 2. Pull matching colors from anywhere in tailQueue
    const tailLen = this.getTailLength();
    const kept: ColorId[] = [];
    for (let rel = 0; rel < tailLen; rel++) {
      const c = this.tailQueue[this.queueHeadPtr + rel];
      const t = pickTargetForColor(c);
      if (t) {
        const row = 1 + Math.floor(rel / APP_CONFIG.HEAD_ROW_SIZE);
        const lane = rel % APP_CONFIG.HEAD_ROW_SIZE;
        const dist = (row + this.queueAdvanceVisual) * rowSpacing;
        let sx: number;
        let sy: number;
        if (dist <= this.track.totalLength) {
          const pos = this.getQueueSlotPos(row, lane, rowSpacing);
          sx = pos.x;
          sy = pos.y;
        } else {
          const tailPt = this.track.samples[this.track.samples.length - 1];
          sx = tailPt.x;
          sy = tailPt.y;
        }
        spawnRushHopper(c, t, sx, sy);
      } else {
        kept.push(c);
      }
    }
    this.tailQueue = kept;
    this.queueHeadPtr = 0;

    this.advanceHeadRowIfEmpty();
    audio.booster();
    this.loseCheckPending = false;
    return true;
  }

  private getVehicleDoor(v: VehicleEntity): {x: number; y: number} {
    const bay = v.slotIndex !== -1 ? this.getBay(v.slotIndex) : null;
    const tx = bay ? bay.x : v.x;
    const ty = bay ? bay.y : v.y;
    const ang = bay ? bay.angle : v.angle;
    // Upper side of slanted bay facing the track exit
    return {
      x: tx + Math.sin(ang) * 14,
      y: ty - Math.cos(ang) * 14,
    };
  }

  private getRowSpacing(): number {
    if (this.track.roadWidth >= 96) return 25;
    if (this.track.roadWidth >= 82) return 24;
    return 21;
  }

  private getQueueSlotPos(
    row: number,
    lane: number,
    rowSpacing: number,
  ): {x: number; y: number} {
    const dist = Math.max(0, (row + this.queueAdvanceVisual) * rowSpacing + 6);
    this.track.sampleAt(dist, this.tmpSample);
    const spread = this.track.roadWidth * 0.62;
    const frac = lane / (APP_CONFIG.HEAD_ROW_SIZE - 1) - 0.5;
    const lateral = frac * spread;
    return {
      x: this.tmpSample.x + this.tmpSample.nx * lateral,
      y: this.tmpSample.y + this.tmpSample.ny * lateral,
    };
  }

  private advanceHeadRowIfEmpty(): boolean {
    for (let i = 0; i < this.headRow.length; i++) {
      if (this.headRow[i] >= 0) return false;
    }
    const tailLen = this.getTailLength();
    if (tailLen <= 0) {
      this.headRow.length = 0;
      return false;
    }
    const take = Math.min(APP_CONFIG.HEAD_ROW_SIZE, tailLen);
    this.headRow.length = 0;
    for (let i = 0; i < take; i++) {
      this.headRow.push(this.tailQueue[this.queueHeadPtr++]);
    }
    // Compact periodically to keep memory tight on huge queues
    if (this.queueHeadPtr > 256) {
      this.tailQueue = this.tailQueue.slice(this.queueHeadPtr);
      this.queueHeadPtr = 0;
    }
    this.queueAdvanceVisual += 1;
    return true;
  }

  private creditBoardedPassenger(vehicleId: number): void {
    const v = this.vehicleById.get(vehicleId);
    if (!v || v.state === 'departing' || v.state === 'gone') return;
    v.boarded++;
    v.bounceTimer = 0.14;
    audio.boardHop(this.hopPitchStep++);

    if (v.boarded >= v.capacity) {
      this.startVehicleDeparture(v);
    }
  }

  private startVehicleDeparture(v: VehicleEntity): void {
    const isVip = v.slotIndex === STAGE.VIP_SLOT_INDEX;
    const bay = this.getBay(v.slotIndex);
    v.state = 'departing';
    v.departDelay = this.autoSolveActive ? 0.03 : 0.12; // quick forward lurch & smoke before zooming off
    v.scaleX = 1.18;
    v.scaleY = 0.84;
    v.lift = 0;
    v.x = bay.x;
    v.y = bay.y;
    v.angle = bay.angle;
    v.streakAccum = 0;

    // Puff of grey smoke at rear of vehicle
    const rearX = v.x - Math.sin(v.angle) * (v.parkH * 0.45);
    const rearY = v.y + Math.cos(v.angle) * (v.parkH * 0.45);
    this.particles.smoke(rearX, rearY, 10, '#8E99AD');
    this.particles.burst(
      v.x,
      v.y - 12,
      [VEHICLE_COLORS[v.color].base, '#FFE066', '#FFFFFF'],
      10,
      160,
    );

    audio.honk();
    this.spawnReaction('happy', v.x, v.y - 68);

    // Free its bay immediately? Better: free once it pulls out (~0.18s) so cars never overlap visually!
    const exitLeft = isVip || v.x < STAGE.W * 0.5;
    const roadY = STAGE.ROAD_CENTER_Y;
    const farLeft = Math.min(-160, this.viewMinX - 160);
    const farRight = Math.max(STAGE.W + 160, this.viewMaxX + 160);
    const raw = [
      {x: v.x, y: v.y},
      {x: v.x + (exitLeft ? -8 : 18), y: roadY},
      {x: exitLeft ? farLeft : farRight, y: roadY},
    ];
    const built = buildFilletedPath(raw, 40);
    v.path = built.pts;
    v.pathLen = built.totalLen;
    v.pathElapsed = 0;
    const depDur = Math.max(0.46, Math.min(0.68, built.totalLen / 1180 + 0.1));
    v.pathDuration = this.autoSolveActive ? depDur * 0.35 : depDur;
    v.startAngle = v.angle;
  }

  private releaseVehicleSlot(v: VehicleEntity): void {
    if (v.slotIndex === STAGE.VIP_SLOT_INDEX) {
      if (this.vipOwner === v.id) this.vipOwner = null;
    } else if (v.slotIndex >= 0 && v.slotIndex < this.slotOwners.length) {
      if (this.slotOwners[v.slotIndex] === v.id) this.slotOwners[v.slotIndex] = null;
    }
    v.slotIndex = -1;
  }

  private step(dt: number): void {
    this.elapsedTime += dt;
    this.particles.update(dt);

    // Update emoji reactions
    for (const r of this.reactions) {
      if (!r.active) continue;
      r.life += dt;
      if (r.life >= r.maxLife) r.active = false;
    }

    // Smoothly slide passenger queue forward when a row clears
    if (this.queueAdvanceVisual > 0.001) {
      this.queueAdvanceVisual *= Math.pow(0.0005, dt);
      if (this.queueAdvanceVisual < 0.01) this.queueAdvanceVisual = 0;
    }

    // Decay fixed obstacle wobble timers
    for (let i = 0; i < this.obstacles.length; i++) {
      const o = this.obstacles[i];
      if (o.wobbleTimer > 0) o.wobbleTimer = Math.max(0, o.wobbleTimer - dt);
    }

    // Update vehicles
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v.state === 'gone') continue;

      // Relax squash & stretch smoothly back to (1, 1)
      const relax = 1 - Math.pow(0.0001, dt);
      v.scaleX += (1 - v.scaleX) * relax;
      v.scaleY += (1 - v.scaleY) * relax;

      if (v.shakeTimer > 0) v.shakeTimer = Math.max(0, v.shakeTimer - dt);
      if (v.arrowFlashTimer > 0) v.arrowFlashTimer = Math.max(0, v.arrowFlashTimer - dt);
      if (v.bounceTimer > 0) {
        v.bounceTimer = Math.max(0, v.bounceTimer - dt);
        const bt = v.bounceTimer / 0.14;
        const bump = Math.sin(bt * Math.PI) * 0.1;
        v.scaleX = 1 + bump;
        v.scaleY = 1 - bump * 0.7;
      }

      if (v.state === 'driving') {
        v.pathElapsed += dt;
        const t = Math.min(1, v.pathElapsed / v.pathDuration);
        const eased = t < 0.12 ? (t / 0.12) * 0.1 : 0.1 + easeOutCubic((t - 0.12) / 0.88) * 0.9;
        samplePath(v.path, eased * v.pathLen, this.tmpPathPt);
        v.x = this.tmpPathPt.x;
        v.y = this.tmpPathPt.y;
        // Blend smoothly from tangent angle to final bay -20deg angle in last 22%
        const alignT = t > 0.78 ? easeOutCubic((t - 0.78) / 0.22) : 0;
        v.angle = lerpAngle(this.tmpPathPt.angle, v.endAngle, alignT);
        // Morph size smoothly from grid dimensions to parked bay dimensions
        const sizeT = t > 0.6 ? easeOutCubic((t - 0.6) / 0.4) : 0;
        v.w = v.gridW + (v.parkW - v.gridW) * sizeT;
        v.h = v.gridH + (v.parkH - v.gridH) * sizeT;

        // Short white speed-line / dust trail
        v.streakAccum += dt;
        if (v.streakAccum >= 0.045 && t < 0.88) {
          v.streakAccum = 0;
          const rx = v.x - Math.sin(v.angle) * (v.h * 0.42);
          const ry = v.y + Math.cos(v.angle) * (v.h * 0.42);
          this.particles.speedStreak(rx, ry, v.angle);
        }

        if (t >= 1) {
          const bay = this.getBay(v.slotIndex);
          v.state = 'parked';
          v.x = bay.x;
          v.y = bay.y;
          v.angle = bay.angle;
          v.w = v.parkW;
          v.h = v.parkH;
          v.scaleX = 1.14;
          v.scaleY = 0.88;
          audio.park();
          this.loseCheckPending = true;
        }
      } else if (v.state === 'airlifting') {
        v.airElapsed += dt;
        const t = Math.min(1, v.airElapsed / v.airDuration);
        const moveT = easeInOutQuad(t);
        v.x = v.airStartX + (v.airEndX - v.airStartX) * moveT;
        v.y = v.airStartY + (v.airEndY - v.airStartY) * moveT;
        v.lift = Math.sin(t * Math.PI) * 145;
        v.angle = lerpAngle(v.startAngle, v.endAngle, moveT);
        v.w = v.gridW + (v.parkW - v.gridW) * moveT;
        v.h = v.gridH + (v.parkH - v.gridH) * moveT;

        if (t >= 1) {
          v.state = 'parked';
          v.x = v.airEndX;
          v.y = v.airEndY;
          v.angle = v.endAngle;
          v.lift = 0;
          v.w = v.parkW;
          v.h = v.parkH;
          v.scaleX = 1.16;
          v.scaleY = 0.86;
          audio.park();
          this.particles.burst(v.x, v.y, ['#FFC21A', '#FFE875', '#FFFFFF'], 14, 170);
          this.loseCheckPending = true;
        }
      } else if (v.state === 'sorting') {
        v.sortElapsed += dt;
        const t = Math.min(1, v.sortElapsed / v.sortDuration);
        const e = easeInOutQuad(t);
        v.x = v.sortStartX + (v.sortEndX - v.sortStartX) * e;
        v.y = v.sortStartY + (v.sortEndY - v.sortStartY) * e;
        v.lift = Math.sin(t * Math.PI) * 28;
        if (t >= 1) {
          v.state = 'parked';
          v.x = v.sortEndX;
          v.y = v.sortEndY;
          v.lift = 0;
          v.scaleX = 1.1;
          v.scaleY = 0.92;
        }
      } else if (v.state === 'departing') {
        if (v.departDelay > 0) {
          v.departDelay -= dt;
          // Quick forward lurch before pulling onto the road
          const lt = Math.max(0, 1 - v.departDelay / 0.12);
          v.y -= Math.sin(lt * Math.PI) * 1.1;
          continue;
        }
        v.pathElapsed += dt;
        const t = Math.min(1, v.pathElapsed / v.pathDuration);
        const eased = t * t * (2.2 - 1.2 * t); // punchy acceleration off-screen
        samplePath(v.path, Math.min(1, eased) * v.pathLen, this.tmpPathPt);
        v.x = this.tmpPathPt.x;
        v.y = this.tmpPathPt.y;
        v.angle = lerpAngle(v.angle, this.tmpPathPt.angle, Math.min(1, dt * 14));

        // Release bay once clear of bay footprint
        if (t > 0.28 && v.slotIndex !== -1) {
          this.releaseVehicleSlot(v);
        }

        v.streakAccum += dt;
        if (v.streakAccum >= 0.04) {
          v.streakAccum = 0;
          const rx = v.x - Math.sin(v.angle) * (v.h * 0.45);
          const ry = v.y + Math.cos(v.angle) * (v.h * 0.45);
          this.particles.speedStreak(rx, ry, v.angle);
        }

        if (t >= 1) {
          this.releaseVehicleSlot(v);
          v.state = 'gone';
        }
      }
    }

    // Update hopping passengers (tracking target vehicle smoothly even if sorted mid-flight)
    let activeHoppers = 0;
    for (let i = 0; i < this.hoppers.items.length; i++) {
      const h = this.hoppers.items[i];
      if (!h.active) continue;
      if (h.delay > 0) {
        h.delay -= dt;
        activeHoppers++;
        continue;
      }
      const target = this.vehicleById.get(h.vehicleId);
      if (target && (target.state === 'parked' || target.state === 'sorting')) {
        h.x1 = target.x + Math.sin(target.angle) * 14;
        h.y1 = target.y - Math.cos(target.angle) * 14;
      }
      h.elapsed += this.autoSolveActive ? dt * 2.4 : dt;
      if (h.elapsed >= h.duration) {
        h.active = false;
        this.creditBoardedPassenger(h.vehicleId);
      } else {
        activeHoppers++;
      }
    }
    this.hoppers.activeCount = activeHoppers;

    // Continuous boarding from head row
    if (this.status === 'playing' && !this.rushBannerBusy) {
      this.stepBoarding(dt);
      this.stepAutoSolve(dt);
      this.checkWinAndLose(dt);
    } else if (this.status === 'winning') {
      this.winTimer -= dt;
      if (this.winTimer <= 0) {
        this.status = 'won';
        this.callbacks.onWin(this.levelData.level);
      }
    }
  }

  private stepAutoSolve(dt: number): void {
    if (!this.autoSolveActive || this.status !== 'playing' || !this.levelData) return;
    if (this.hoppers.activeCount > 0) return;
    for (let i = 0; i < this.vehicles.length; i++) {
      const st = this.vehicles[i].state;
      if (st === 'driving' || st === 'airlifting' || st === 'sorting' || st === 'departing') return;
    }
    this.advanceHeadRowIfEmpty();
    // Wait until any parked vehicle finishes matching current headRow passengers (matches solver settleQueue)
    for (let i = 0; i < this.headRow.length; i++) {
      const c = this.headRow[i];
      if (c < 0) continue;
      for (let k = 0; k < this.vehicles.length; k++) {
        const v = this.vehicles[k];
        if (v.state === 'parked' && v.color === c && v.reserved < v.capacity) return;
      }
    }
    if (this.findFreeOpenSlot() === -1) return;

    this.autoSolveTimer -= dt;
    if (this.autoSolveTimer > 0) return;

    const sol = this.levelData.solution;
    if (this.autoSolveIndex >= sol.length) {
      this.stopAutoSolve(true);
      return;
    }
    const nextId = sol[this.autoSolveIndex];
    const v = this.vehicleById.get(nextId);
    if (!v || v.state !== 'on_grid') {
      this.stopAutoSolve(true);
      return;
    }
    this.autoSolveIndex++;
    this.autoSolveTimer = 0.05;
    this.tryDriveVehicle(v);
  }

  private stepBoarding(dt: number): void {
    this.advanceHeadRowIfEmpty();
    if (this.headRow.length === 0) return;

    this.boardCooldown -= dt;
    if (this.boardCooldown > 0) return;

    const rowSpacing = this.getRowSpacing();
    // Pick first matching passenger in head row and pair with parked vehicle having fewest free seats
    for (let i = 0; i < this.headRow.length; i++) {
      const c = this.headRow[i];
      if (c < 0) continue;

      let best: VehicleEntity | null = null;
      let bestFree = 9999;
      for (let k = 0; k < this.vehicles.length; k++) {
        const v = this.vehicles[k];
        if (v.state !== 'parked' && v.state !== 'sorting') continue;
        const free = v.capacity - v.reserved;
        if (v.color === c && free > 0 && free < bestFree) {
          bestFree = free;
          best = v;
        }
      }
      if (!best) continue;

      this.headRow[i] = -1;
      best.reserved++;
      const start = this.getQueueSlotPos(0, i, rowSpacing);
      const door = this.getVehicleDoor(best);
      // Narrow boarding lane control point directly below exit arch curving smoothly to bay door
      const laneX =
        this.track.layerSplitIndex !== null
          ? start.x + (door.x - start.x) * 0.42
          : this.track.exitX + (door.x - this.track.exitX) * 0.45;
      const laneY = STAGE.TRACK_BOTTOM + 12;
      if (this.hoppers.activeCount < this.hoppers.items.length) {
        this.hoppers.spawn(c as ColorId, start.x, start.y, laneX, laneY, door.x, door.y, best.id, 0, false);
      } else {
        this.creditBoardedPassenger(best.id);
      }

      // Snappy chain cadence (faster on high-capacity buses and during dev auto-solve)
      this.boardCooldown = this.autoSolveActive
        ? 0.015
        : best.capacity >= 24
          ? 0.048
          : APP_CONFIG.BOARD_STAGGER_SEC;
      this.loseCheckPending = false;
      return;
    }

    // No match right now; reset pitch sequence after brief idle
    if (this.hoppers.activeCount === 0) {
      this.hopPitchStep = 0;
    }
  }

  private checkWinAndLose(dt: number): void {
    // Win: every passenger exited & boarded
    if (this.getWaitingCount() === 0 && this.hoppers.activeCount === 0) {
      this.status = 'winning';
      this.winTimer = 0.52;
      this.stopAutoSolve(true);
      if (this.vipMode) {
        this.vipMode = false;
        this.callbacks.onVipStateChange(false);
      }
      audio.win();
      this.particles.confetti(180, 420, CELEBRATION_COLORS, 30);
      this.particles.confetti(540, 420, CELEBRATION_COLORS, 30);
      this.particles.confetti(360, 560, CELEBRATION_COLORS, 34);
      return;
    }

    // Lose check strictly on the 7 regular open bays
    if (!this.loseCheckPending && this.findFreeOpenSlot() !== -1) {
      this.loseTimer = 0;
      return;
    }
    if (this.findFreeOpenSlot() !== -1) {
      this.loseCheckPending = false;
      this.loseTimer = 0;
      return;
    }
    if (this.hoppers.activeCount > 0) {
      this.loseTimer = 0;
      return;
    }
    for (const v of this.vehicles) {
      if (
        v.state === 'driving' ||
        v.state === 'airlifting' ||
        v.state === 'sorting' ||
        v.state === 'departing'
      ) {
        this.loseTimer = 0;
        return;
      }
    }
    // Check if any parked vehicle (including VIP) matches any head-row passenger
    for (let i = 0; i < this.headRow.length; i++) {
      const c = this.headRow[i];
      if (c < 0) continue;
      for (const v of this.vehicles) {
        if (v.state === 'parked' && v.color === c && v.reserved < v.capacity) {
          this.loseTimer = 0;
          return;
        }
      }
    }

    this.loseTimer += dt;
    if (this.loseTimer >= 0.36) {
      this.status = 'lost';
      this.stopAutoSolve(true);
      if (this.vipMode) {
        this.vipMode = false;
        this.callbacks.onVipStateChange(false);
      }
      audio.lose();
      this.callbacks.onLose();
    }
  }

  private getTutorialTargetVehicle(): VehicleEntity | null {
    if (this.tutorial1TapsLeft <= 0 || this.status !== 'playing') return null;
    const frontColor = this.headRow.find((c) => c >= 0) ?? 0;
    let fallback: VehicleEntity | null = null;
    for (const v of this.vehicles) {
      if (v.state !== 'on_grid') continue;
      const clear = isRayClearOnGrid(
        this.grid,
        this.levelData.rows,
        this.levelData.cols,
        v.row,
        v.col,
        v.dir,
        v.length,
        v.id,
      );
      if (!clear) continue;
      if (v.color === frontColor) return v;
      if (!fallback) fallback = v;
    }
    return fallback;
  }

  private render(): void {
    if (!this.layout || !this.track || !this.theme) return;
    const ctx = this.ctx;

    // Blit pre-rendered static background in 1 GPU call
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.staticCanvas, 0, 0);

    // Switch to exact 720x1600 logical coordinate space anchored inside the full-bleed viewport
    const s = this.stageScale * this.dpr;
    ctx.setTransform(s, 0, 0, s, this.stageOffsetX * this.dpr, this.stageOffsetY * this.dpr);

    const t = this.elapsedTime;
    const pulse = (Math.sin(t * 6.2) + 1) * 0.5;

    // 1. Slanted parking bays (7 regular + conditional far-left VIP bay)
    if (this.vipMode || this.vipOwner !== null) {
      drawBay(ctx, this.layout.vipBay, {
        locked: false,
        occupied: this.vipOwner !== null,
        unlockLabel: this.unlockLabel,
        vipPulse: this.vipMode ? pulse : 0,
      });
    }
    for (let i = 0; i < this.layout.bays.length; i++) {
      drawBay(ctx, this.layout.bays[i], {
        locked: i >= this.unlockedSlots,
        occupied: this.slotOwners[i] !== null,
        unlockLabel: this.unlockLabel,
      });
    }

    // 2. Large glossy Y-sorted passenger crowd (with 2-layer overpass occlusion on Level 2 ring)
    if (this.track.layerSplitDist !== null) {
      this.renderPassengerQueue(ctx, t, 'back');
      drawTrackFrontLayer(ctx, this.track, this.theme);
      this.renderPassengerQueue(ctx, t, 'front');
    } else {
      this.renderPassengerQueue(ctx, t, 'all');
      if (this.track.hasTailTunnel) {
        drawEntranceTunnel(ctx, this.track, this.theme);
      }
    }

    // 3. Compact non-occluding remaining-passenger counter tucked neatly below the bottom curb
    drawExitCounter(
      ctx,
      this.track.layerSplitDist !== null ? STAGE.W * 0.5 : this.track.exitX,
      this.getWaitingCount(),
    );

    // 4. Grid, parked & moving vehicles
    const tutorialTarget = this.getTutorialTargetVehicle();
    const vipHl = this.vipMode ? pulse : 0;

    // Pass A: on-grid vehicles & fixed obstacles in top-to-bottom 2.5D order
    for (let i = 0; i < this.gridDrawables.length; i++) {
      const item = this.gridDrawables[i];
      if (item.kind === 'obstacle') {
        const o = item.o;
        const wob = o.wobbleTimer > 0 ? Math.sin((o.wobbleTimer / 0.28) * Math.PI * 5) * (o.wobbleTimer / 0.28) : 0;
        drawObstacle(ctx, o.x, o.y, o.w, o.h, o.kind, o.orient, wob, t);
        continue;
      }
      const v = item.v;
      if (v.state !== 'on_grid') continue;
      let ox = 0;
      let oy = 0;
      let wobble = 0;
      if (v.shakeTimer > 0) {
        const st = v.shakeTimer / 0.3;
        const nudge = Math.sin(st * Math.PI * 2.5) * 7.5 * st;
        if (v.dir === 'up') oy = -nudge;
        else if (v.dir === 'down') oy = nudge;
        else if (v.dir === 'left') ox = -nudge;
        else ox = nudge;
        wobble = Math.sin(st * Math.PI * 4) * 0.045 * st;
      }
      const view: VehicleView = v.dir === 'up' ? 'up' : v.dir === 'down' ? 'down' : 'side';
      drawVehicleFromSprite(ctx, v.x + ox, v.y + oy, v.w, v.h, v.angle, v.color, v.length, {
        view,
        flipX: v.dir === 'left',
        wobble,
        showArrow: true,
        arrowRed: v.arrowFlashTimer > 0 && Math.floor(v.arrowFlashTimer * 18) % 2 === 0,
        scaleX: v.scaleX,
        scaleY: v.scaleY,
        vipHighlight: vipHl,
        tutorialHighlight: tutorialTarget?.id === v.id ? pulse : 0,
        parkedFreeSeats: null,
      });
    }

    // Pass B: parked vehicles
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v.state !== 'parked') continue;
      drawVehicleFromSprite(ctx, v.x, v.y, v.w, v.h, v.angle, v.color, v.length, {
        showArrow: false,
        scaleX: v.scaleX,
        scaleY: v.scaleY,
        parkedFreeSeats: Math.max(0, v.capacity - v.boarded),
      });
    }

    // Pass C: moving (driving, sorting, departing) vehicles above parked ones
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v.state !== 'driving' && v.state !== 'sorting' && v.state !== 'departing') continue;
      drawVehicleFromSprite(ctx, v.x, v.y, v.w, v.h, v.angle, v.color, v.length, {
        showArrow: v.state === 'driving',
        scaleX: v.scaleX,
        scaleY: v.scaleY,
        lift: v.lift,
        parkedFreeSeats: v.state === 'sorting' ? Math.max(0, v.capacity - v.boarded) : null,
      });
    }

    // 5. Hopping passengers streaming along narrow boarding lane into doors
    this.renderHoppers(ctx);

    // 6. Airlifted VIP vehicle + red helicopter on top of everything
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v.state !== 'airlifting') continue;
      drawVehicleFromSprite(ctx, v.x, v.y, v.w, v.h, v.angle, v.color, v.length, {
        showArrow: true,
        scaleX: v.scaleX,
        scaleY: v.scaleY,
        lift: v.lift,
      });
      const ropeLen = 54 + Math.sin((v.airElapsed / v.airDuration) * Math.PI) * 18;
      drawHelicopter(ctx, v.x, v.y - v.lift - ropeLen - 12, ropeLen, v.airEndX < v.airStartX, t);
    }

    // 7. Particles (smoke, speed streaks, bursts, confetti) & emoji reactions
    drawParticles(ctx, this.particles);
    drawReactions(ctx, this.reactions);

    // 8. Level 1 tutorial pointing hand cursor (first 3 taps)
    if (tutorialTarget && !this.vipMode) {
      drawTutorialHand(ctx, tutorialTarget.x, tutorialTarget.y, t);
    }
  }

  private renderPassengerQueue(
    ctx: CanvasRenderingContext2D,
    time: number,
    pass: 'all' | 'back' | 'front',
  ): void {
    const rowSpacing = this.getRowSpacing();
    const maxDist = this.track.totalLength - (this.track.layerSplitDist !== null ? 16 : 8);
    const maxVisibleRows = Math.floor(maxDist / rowSpacing);
    const tailLen = this.getTailLength();
    const totalTailRows = Math.ceil(tailLen / APP_CONFIG.HEAD_ROW_SIZE);
    const lastRow = Math.min(maxVisibleRows, totalTailRows);

    const splitDist = this.track.layerSplitDist;
    const spread = this.track.roadWidth * 0.62;
    // Head diameter ~35px & shoulders ~43px on wide ring tracks (50x59 logical px)
    const pW = this.track.roadWidth >= 96 ? 50 : this.track.roadWidth >= 82 ? 44 : 38;
    const pH = pW * (104 / 88);
    const minVisY = this.viewMinY - pH - 18;
    const scratch = this.paxScratch;
    let count = 0;

    const pushItem = (px: number, py: number, color: ColorId) => {
      if (count < scratch.length) {
        const slot = scratch[count];
        slot.x = px;
        slot.y = py;
        slot.color = color;
      } else {
        scratch.push({x: px, y: py, color});
      }
      count++;
    };

    const pushRow = (row: number, isHead: boolean) => {
      const dist = (row + this.queueAdvanceVisual) * rowSpacing + 6;
      if (dist > maxDist) return;
      if (splitDist !== null) {
        if (pass === 'front' && dist >= splitDist) return;
        if (pass === 'back' && dist < splitDist) return;
      }
      // Subtle forward walking drift wave so the crowd feels alive along the track
      const drift = Math.sin(time * 2.2 - row * 0.42) * 1.1;
      this.track.sampleAt(Math.max(0, dist + drift), this.tmpSample);
      const sx = this.tmpSample.x;
      const sy = this.tmpSample.y;
      if (sy < minVisY - this.track.roadWidth) return;
      const nx = this.tmpSample.nx;
      const ny = this.tmpSample.ny;

      if (isHead) {
        for (let lane = 0; lane < this.headRow.length; lane++) {
          const c = this.headRow[lane];
          if (c < 0) continue;
          const frac = lane / (APP_CONFIG.HEAD_ROW_SIZE - 1) - 0.5;
          const bob = Math.sin(time * 4.2 + lane * 1.15) * 1.6;
          const px = sx + nx * (frac * spread);
          const py = sy + ny * (frac * spread) + bob;
          if (py >= minVisY) pushItem(px, py, c as ColorId);
        }
        return;
      }

      const baseIdx = (row - 1) * APP_CONFIG.HEAD_ROW_SIZE;
      const rowEnd = Math.min(tailLen, baseIdx + APP_CONFIG.HEAD_ROW_SIZE);
      for (let lane = 0; lane < rowEnd - baseIdx; lane++) {
        const c = this.tailQueue[this.queueHeadPtr + baseIdx + lane];
        const frac = lane / (APP_CONFIG.HEAD_ROW_SIZE - 1) - 0.5;
        const bob = Math.sin(time * 3.1 + row * 0.68 + lane * 1.24) * 1.25;
        const jitterX = ((row * 7 + lane * 13) % 5 - 2) * 0.65;
        const px = sx + nx * (frac * spread) + jitterX;
        const py = sy + ny * (frac * spread) + bob;
        if (py >= minVisY) pushItem(px, py, c);
      }
    };

    for (let row = lastRow; row >= 1; row--) pushRow(row, false);
    if (this.headRow.length > 0) pushRow(0, true);

    // Zero-GC insertion sort by foot/anchor Y ascending so lower/front heads cleanly overlap back heads
    for (let i = 1; i < count; i++) {
      const cur = scratch[i];
      let j = i - 1;
      while (j >= 0 && scratch[j].y > cur.y) {
        scratch[j + 1] = scratch[j];
        j--;
      }
      scratch[j + 1] = cur;
    }

    const halfW = pW * 0.5;
    const anchorY = pH * 0.58;
    for (let i = 0; i < count; i++) {
      const item = scratch[i];
      ctx.drawImage(sprites.getPassenger(item.color), item.x - halfW, item.y - anchorY, pW, pH);
    }
  }

  private renderHoppers(ctx: CanvasRenderingContext2D): void {
    if (this.hoppers.activeCount === 0) return;
    const baseW = 34;
    const baseH = 40;

    for (let i = 0; i < this.hoppers.items.length; i++) {
      const h = this.hoppers.items[i];
      if (!h.active || h.delay > 0) continue;
      const t = Math.min(1, h.elapsed / h.duration);
      const mt = 1 - t;
      // Quadratic Bezier curved boarding lane
      const gx = mt * mt * h.x0 + 2 * mt * t * h.cx + t * t * h.x1;
      const gy = mt * mt * h.y0 + 2 * mt * t * h.cy + t * t * h.y1;
      // Bouncy little hop arc (2 cheerful hops for rush, 1 smooth arc for normal)
      const hop = h.isRush
        ? Math.sin(t * Math.PI) * h.arcHeight
        : Math.abs(Math.sin(t * Math.PI * 2)) * (h.arcHeight * 0.65) + Math.sin(t * Math.PI) * 12;
      // Shrink slightly in final 25% as passenger steps into the vehicle door
      const shrink = t > 0.75 ? 1 - ((t - 0.75) / 0.25) * 0.55 : 1 + Math.sin(t * Math.PI) * 0.12;
      const w = baseW * shrink;
      const hh = baseH * shrink;

      ctx.drawImage(sprites.getPassenger(h.color), gx - w * 0.5, gy - hop - hh * 0.65, w, hh);
    }
  }
}
