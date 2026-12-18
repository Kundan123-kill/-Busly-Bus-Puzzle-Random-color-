import {STAGE, VEHICLE_COLORS} from '../config/constants';
import type {ColorId, ObstacleKind, ThemeDef} from '../types/game';
import type {ParticlePool, ReactionPop} from './pools';
import {ARROW_SPRITE_DIM, sprites, VEHICLE_SPRITE_DIM, type VehicleView} from './sprites';
import type {BuiltTrack, Pt} from './trackPaths';

export interface BayGeom {
  index: number;
  x: number;
  y: number;
  w: number;
  h: number;
  angle: number;
  isVip: boolean;
}

export interface SceneLayout {
  bays: BayGeom[];
  vipBay: BayGeom;
  gridBoxX: number;
  gridBoxY: number;
  gridBoxW: number;
  gridBoxH: number;
  rows: number;
  cols: number;
  cellSize: number;
  gridOriginX: number;
  gridOriginY: number;
  gridPixelW: number;
  gridPixelH: number;
}

export interface ViewBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export function buildSceneLayout(rows: number, cols: number): SceneLayout {
  const bays: BayGeom[] = STAGE.BAY_CENTERS_X.map((cx, idx) => ({
    index: idx,
    x: cx,
    y: STAGE.BAY_Y,
    w: STAGE.BAY_W,
    h: STAGE.BAY_H,
    angle: STAGE.BAY_ANGLE_RAD,
    isVip: false,
  }));

  const vipBay: BayGeom = {
    index: STAGE.VIP_SLOT_INDEX,
    x: STAGE.VIP_BAY_X,
    y: STAGE.VIP_BAY_Y,
    w: STAGE.VIP_BAY_W,
    h: STAGE.VIP_BAY_H,
    angle: STAGE.BAY_ANGLE_RAD,
    isVip: true,
  };

  // Uniform ~46.67px cellSize across all grids (5x5..12x13 centered cleanly inside x 80..640, y 728..1336)
  const cellSize = Math.min(STAGE.TILE_SIZE, STAGE.GRID_W / cols, STAGE.GRID_H / rows);
  const gridPixelW = cellSize * cols;
  const gridPixelH = cellSize * rows;
  const gridOriginX = STAGE.GRID_X + (STAGE.GRID_W - gridPixelW) * 0.5;
  const gridOriginY = STAGE.GRID_Y + (STAGE.GRID_H - gridPixelH) * 0.5;

  return {
    bays,
    vipBay,
    gridBoxX: STAGE.GRID_X,
    gridBoxY: STAGE.GRID_Y,
    gridBoxW: STAGE.GRID_W,
    gridBoxH: STAGE.GRID_H,
    rows,
    cols,
    cellSize,
    gridOriginX,
    gridOriginY,
    gridPixelW,
    gridPixelH,
  };
}

export function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawTileGrid(
  ctx: CanvasRenderingContext2D,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
  theme: ThemeDef,
): void {
  const step = STAGE.TILE_SIZE;
  const startX = Math.floor(minX / step) * step;
  const startY = Math.floor(minY / step) * step;
  ctx.strokeStyle = theme.pavementLine;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let x = startX; x <= maxX + step; x += step) {
    ctx.moveTo(x, minY);
    ctx.lineTo(x, maxY);
  }
  for (let y = startY; y <= maxY + step; y += step) {
    ctx.moveTo(minX, y);
    ctx.lineTo(maxX, y);
  }
  ctx.stroke();
}

function tracePoints(ctx: CanvasRenderingContext2D, pts: readonly Pt[], startIdx: number, endIdx: number, close = false): void {
  ctx.beginPath();
  for (let i = startIdx; i < endIdx; i++) {
    if (i === startIdx) ctx.moveTo(pts[i].x, pts[i].y);
    else ctx.lineTo(pts[i].x, pts[i].y);
  }
  if (close) ctx.closePath();
}

function strokeTrackBand(
  ctx: CanvasRenderingContext2D,
  trace: () => void,
  rw: number,
  theme: ThemeDef,
  strongShadow = false,
): void {
  ctx.save();
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';

  // Soft 2-layer ambient drop shadow beneath track band (zero shadowBlur)
  ctx.save();
  ctx.translate(2, strongShadow ? 10 : 8);
  trace();
  ctx.strokeStyle = `rgba(18, 30, 52, ${strongShadow ? 0.14 : 0.08})`;
  ctx.lineWidth = rw + 28;
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.translate(1.5, strongShadow ? 5 : 4.5);
  trace();
  ctx.strokeStyle = `rgba(18, 30, 52, ${strongShadow ? 0.2 : 0.14})`;
  ctx.lineWidth = rw + 24;
  ctx.stroke();
  ctx.restore();

  // Subtle darker outer edge line framing the pale curb
  trace();
  ctx.strokeStyle = theme.isNight ? 'rgba(18, 28, 48, 0.55)' : 'rgba(72, 86, 112, 0.44)';
  ctx.lineWidth = rw + 22;
  ctx.stroke();

  // Subtle shaded lower curb bevel
  ctx.save();
  ctx.translate(0, 2);
  trace();
  ctx.strokeStyle = theme.trackCurbShade;
  ctx.lineWidth = rw + 19.5;
  ctx.stroke();
  ctx.restore();

  // Crisp pale raised curb (#F2F5FA, ~9.5px visible each side)
  trace();
  ctx.strokeStyle = theme.trackCurb;
  ctx.lineWidth = rw + 18;
  ctx.stroke();

  // Thin recessed inner asphalt lip
  trace();
  ctx.strokeStyle = theme.asphaltDark;
  ctx.lineWidth = rw + 2;
  ctx.stroke();

  // Smooth asphalt road floor
  trace();
  ctx.strokeStyle = theme.asphalt;
  ctx.lineWidth = rw - 1;
  ctx.stroke();

  // Faint dashed center lane guide
  trace();
  ctx.strokeStyle = theme.asphaltLine;
  ctx.lineWidth = 2.6;
  ctx.setLineDash([12, 16]);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.restore();
}

function drawPavedIsland(ctx: CanvasRenderingContext2D, track: BuiltTrack, theme: ThemeDef): void {
  const isl = track.island;
  if (!isl) return;

  const traceIsland = () => {
    if (isl.outline && isl.outline.length > 3) {
      tracePoints(ctx, isl.outline, 0, isl.outline.length, true);
    } else {
      ctx.beginPath();
      ctx.ellipse(isl.cx, isl.cy, isl.rx, isl.ry, 0, 0, Math.PI * 2);
      ctx.closePath();
    }
  };

  ctx.save();

  // Fill exact same upper pavement + world-aligned 46.7px tile grid inside the island opening
  traceIsland();
  ctx.fillStyle = theme.pavement;
  ctx.fill();

  ctx.save();
  traceIsland();
  ctx.clip();
  drawTileGrid(ctx, isl.cx - isl.rx - 40, isl.cy - isl.ry - 40, isl.cx + isl.rx + 40, isl.cy + isl.ry + 40, theme);
  // Subtle recessed ambient shadow hugging the inner top/left edge from the raised curb
  ctx.save();
  ctx.translate(0, 6);
  traceIsland();
  ctx.strokeStyle = 'rgba(22, 34, 58, 0.14)';
  ctx.lineWidth = 14;
  ctx.stroke();
  ctx.restore();
  ctx.restore();

  // Crisp pale raised inner curb framing the arch notch (NO grass, NO trees!)
  traceIsland();
  ctx.strokeStyle = theme.trackCurbShade;
  ctx.lineWidth = 13;
  ctx.lineJoin = 'round';
  ctx.stroke();

  traceIsland();
  ctx.strokeStyle = theme.trackCurb;
  ctx.lineWidth = 9.5;
  ctx.lineJoin = 'round';
  ctx.stroke();

  traceIsland();
  ctx.strokeStyle = theme.isNight ? 'rgba(18, 28, 48, 0.45)' : 'rgba(78, 92, 118, 0.34)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.restore();
}

/**
 * Drawn dynamically between Pass 1 (outer wings) and Pass 2 (inner arch O) passengers on two-layer
 * tracks like Level 2's giant ring so the inner O curb cleanly overlaps back-wing crowds at all times.
 */
export function drawTrackFrontLayer(ctx: CanvasRenderingContext2D, track: BuiltTrack, theme: ThemeDef): void {
  if (track.layerSplitIndex === null) return;
  const rw = track.roadWidth;

  if (track.frontLoopOutline && track.frontLoopOutline.length > 3) {
    strokeTrackBand(
      ctx,
      () => tracePoints(ctx, track.frontLoopOutline!, 0, track.frontLoopOutline!.length, true),
      rw,
      theme,
      true,
    );
  } else {
    strokeTrackBand(
      ctx,
      () => tracePoints(ctx, track.samples, 0, track.layerSplitIndex!, false),
      rw,
      theme,
      true,
    );
  }
  drawPavedIsland(ctx, track, theme);
}

function drawPlumpConeTree(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  theme: ThemeDef,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Soft layered circular ground shadow on the tan planter
  ctx.fillStyle = 'rgba(32, 28, 20, 0.14)';
  ctx.beginPath();
  ctx.ellipse(2, 22, 34, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(32, 28, 20, 0.22)';
  ctx.beginPath();
  ctx.ellipse(1, 21, 24, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  if (theme.id === 'desert') {
    // Outline-free plump glossy saguaro cactus
    const drawArm = (rx: number, ry: number, rw: number, rh: number, r: number) => {
      const g = ctx.createLinearGradient(rx, ry, rx + rw, ry + rh);
      g.addColorStop(0, theme.treeConeLight);
      g.addColorStop(0.55, theme.treeCone);
      g.addColorStop(1, theme.treeConeDark);
      ctx.fillStyle = g;
      drawRoundRect(ctx, rx, ry, rw, rh, r);
      ctx.fill();
    };
    drawArm(-27, -20, 17, 11, 5.5);
    drawArm(-27, -34, 11, 22, 5.5);
    drawArm(10, -14, 17, 11, 5.5);
    drawArm(16, -28, 11, 22, 5.5);
    drawArm(-11, -42, 22, 62, 11);
    ctx.restore();
    return;
  }

  // Short sturdy warm-brown trunk base
  const tg = ctx.createLinearGradient(-7, 6, 7, 22);
  tg.addColorStop(0, '#8A562C');
  tg.addColorStop(1, '#543216');
  ctx.fillStyle = tg;
  drawRoundRect(ctx, -6.5, 6, 13, 16, 4);
  ctx.fill();

  // 4 plump soft-rounded velvety gumdrop-pine tiers (outline-free 3D toy look, no sharp pointy tips)
  const tiers: Array<[number, number, number]> = [
    [13, 33, 27],
    [-2, 27.5, 24],
    [-16, 21.5, 22],
    [-28, 15.5, 19],
  ];
  for (let i = 0; i < tiers.length; i++) {
    const [baseY, halfW, h] = tiers[i];
    const isTop = i === tiers.length - 1;

    // Soft ambient shadow cast onto tier below
    if (i > 0) {
      ctx.fillStyle = 'rgba(10, 32, 16, 0.2)';
      ctx.beginPath();
      ctx.ellipse(0, baseY + 1.5, halfW * 0.88, 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const g = ctx.createRadialGradient(-halfW * 0.3, baseY - h * 0.58, 2, halfW * 0.1, baseY - h * 0.08, halfW * 1.4);
    g.addColorStop(0, theme.treeConeLight);
    g.addColorStop(0.58, theme.treeCone);
    g.addColorStop(1, theme.treeConeDark);
    ctx.fillStyle = g;
    ctx.beginPath();
    if (isTop) {
      ctx.moveTo(0, baseY - h);
      ctx.bezierCurveTo(halfW * 0.55, baseY - h, halfW * 1.02, baseY - h * 0.36, halfW, baseY - 2);
      ctx.quadraticCurveTo(0, baseY + 10, -halfW, baseY - 2);
      ctx.bezierCurveTo(-halfW * 1.02, baseY - h * 0.36, -halfW * 0.55, baseY - h, 0, baseY - h);
    } else {
      ctx.moveTo(0, baseY - h);
      ctx.bezierCurveTo(halfW * 0.65, baseY - h * 0.82, halfW * 1.04, baseY - h * 0.34, halfW, baseY - 1);
      ctx.quadraticCurveTo(0, baseY + 11, -halfW, baseY - 1);
      ctx.bezierCurveTo(-halfW * 1.04, baseY - h * 0.34, -halfW * 0.65, baseY - h * 0.82, 0, baseY - h);
    }
    ctx.closePath();
    ctx.fill();

    if (theme.id === 'snow') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.beginPath();
      ctx.moveTo(0, baseY - h + 0.5);
      ctx.quadraticCurveTo(halfW * 0.5, baseY - h * 0.5, halfW * 0.62, baseY - h * 0.34);
      ctx.quadraticCurveTo(0, baseY - h * 0.14, -halfW * 0.62, baseY - h * 0.34);
      ctx.quadraticCurveTo(-halfW * 0.5, baseY - h * 0.5, 0, baseY - h + 0.5);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.beginPath();
      ctx.ellipse(-halfW * 0.28, baseY - h * 0.44, halfW * 0.2, h * 0.22, 0.28, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

function drawStadiumPlanter(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  theme: ThemeDef,
): void {
  const r = h * 0.5;
  const rim = 11;

  // Soft 2-layer ground contact shadow (outline-free)
  ctx.fillStyle = 'rgba(20, 32, 54, 0.1)';
  drawRoundRect(ctx, x, y + 9, w + 4, h + 2, r + 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(20, 32, 54, 0.18)';
  drawRoundRect(ctx, x, y + 5, w + 2, h, r);
  ctx.fill();

  // Outer cool lavender-grey raised stone curb wall
  const wallGrad = ctx.createLinearGradient(0, y, 0, y + h);
  wallGrad.addColorStop(0, theme.planterRim);
  wallGrad.addColorStop(1, 'rgba(92, 104, 128, 0.92)');
  ctx.fillStyle = wallGrad;
  drawRoundRect(ctx, x, y, w, h, r);
  ctx.fill();

  // Subtle top bevel sheen on the stone curb rim
  ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
  drawRoundRect(ctx, x, y, w, h - 3, r);
  ctx.fill();

  // Inner smooth warm tan sandstone bed
  const ix = x + rim;
  const iy = y + rim;
  const iw = w - rim * 2;
  const ih = h - rim * 2;
  const ir = ih * 0.5;
  const tanGrad = ctx.createLinearGradient(0, iy, 0, iy + ih);
  tanGrad.addColorStop(0, theme.planterShade);
  tanGrad.addColorStop(0.28, theme.planter);
  tanGrad.addColorStop(1, theme.planter);
  ctx.fillStyle = tanGrad;
  drawRoundRect(ctx, ix, iy, iw, ih, ir);
  ctx.fill();

  // Soft thin inner edge shadow cast by curb lip onto sand
  ctx.strokeStyle = 'rgba(62, 50, 36, 0.2)';
  ctx.lineWidth = 2.4;
  drawRoundRect(ctx, ix + 1, iy + 1, iw - 2, ih - 2, ir - 1);
  ctx.stroke();
}

function drawPerimeterDecor(ctx: CanvasRenderingContext2D, theme: ThemeDef, bounds: ViewBounds): void {
  // 1. Left & right rounded-stadium tan planters extending cleanly off the viewport edges
  const planterY = 324;
  const planterH = 88;
  const leftStart = Math.min(-40, bounds.minX - 40);
  drawStadiumPlanter(ctx, leftStart, planterY, 114 - leftStart, planterH, theme);

  const rightEnd = Math.max(STAGE.W + 40, bounds.maxX + 40);
  drawStadiumPlanter(ctx, 606, planterY, rightEnd - 606, planterH, theme);

  // 2. Left red/white angled striped barrier (drawn behind trees, comfortably clear above tree crown)
  ctx.save();
  ctx.translate(38, 254);
  ctx.scale(1.06, 1.06);
  ctx.rotate(-0.24);
  // Soft shadow
  ctx.fillStyle = 'rgba(20, 32, 54, 0.2)';
  ctx.beginPath();
  ctx.ellipse(3, 18, 22, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Tapered light-grey metal legs
  ctx.fillStyle = '#6D7A92';
  drawRoundRect(ctx, -17, 4, 6.5, 16, 2.2);
  ctx.fill();
  drawRoundRect(ctx, 10.5, 4, 6.5, 16, 2.2);
  ctx.fill();
  // Slight 3D bottom plank extrusion
  ctx.fillStyle = '#B8242E';
  drawRoundRect(ctx, -22, -11, 44, 21, 5);
  ctx.fill();
  // Red & white diagonally striped front face
  drawRoundRect(ctx, -22, -14, 44, 20, 5);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(-24, -16, 48, 26);
  ctx.fillStyle = '#E8404A';
  for (let sx = -28; sx < 28; sx += 15) {
    ctx.beginPath();
    ctx.moveTo(sx, -16);
    ctx.lineTo(sx + 8, -16);
    ctx.lineTo(sx - 2, 10);
    ctx.lineTo(sx - 10, 10);
    ctx.closePath();
    ctx.fill();
  }
  // Subtle top highlight sheen
  ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.fillRect(-24, -14, 48, 5);
  ctx.restore();
  ctx.restore();

  // 4. Right double street lamp with warm golden-orange curved twin crossbar & slate-blue lanterns
  ctx.save();
  const lx = 674;
  const baseY = 308;
  const topY = 222;

  if (theme.isNight) {
    ctx.fillStyle = 'rgba(255, 232, 138, 0.16)';
    ctx.beginPath();
    ctx.ellipse(lx - 26, 294, 30, 14, 0, 0, Math.PI * 2);
    ctx.ellipse(lx + 24, 294, 26, 14, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft shadow behind pole base
  ctx.fillStyle = 'rgba(20, 32, 54, 0.2)';
  ctx.beginPath();
  ctx.ellipse(lx + 2, baseY + 4, 12, 4.8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Sleek tapered slate-blue pole
  const poleGrad = ctx.createLinearGradient(lx - 5, 0, lx + 5, 0);
  poleGrad.addColorStop(0, '#8592AC');
  poleGrad.addColorStop(0.5, theme.lampColor);
  poleGrad.addColorStop(1, '#475269');
  ctx.fillStyle = poleGrad;
  ctx.beginPath();
  ctx.moveTo(lx - 3.6, topY);
  ctx.lineTo(lx + 3.6, topY);
  ctx.lineTo(lx + 5.2, baseY);
  ctx.lineTo(lx - 5.2, baseY);
  ctx.closePath();
  ctx.fill();
  // Pedestal base collar
  drawRoundRect(ctx, lx - 9.5, baseY - 7, 19, 10, 4);
  ctx.fill();

  // Warm golden-orange curved twin crossbar (outline-free 3D)
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#C97B0E';
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.moveTo(lx - 28, topY + 2);
  ctx.quadraticCurveTo(lx - 15, topY - 12, lx, topY + 1);
  ctx.quadraticCurveTo(lx + 15, topY - 12, lx + 28, topY + 2);
  ctx.stroke();

  ctx.strokeStyle = '#F7AE2B';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Small slate-blue center finial orb
  ctx.fillStyle = theme.lampColor;
  ctx.beginPath();
  ctx.arc(lx, topY - 2, 4.6, 0, Math.PI * 2);
  ctx.fill();

  // Two cute 3D hexagonal hanging slate-blue lanterns
  for (const hx of [lx - 28, lx + 28]) {
    const ly = topY + 13;
    // Soft lantern shadow
    ctx.fillStyle = 'rgba(20, 32, 54, 0.16)';
    ctx.beginPath();
    ctx.ellipse(hx + 1, ly + 15, 9, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Hanging finial cap
    ctx.fillStyle = '#4B576E';
    ctx.beginPath();
    ctx.moveTo(hx, ly - 15);
    ctx.lineTo(hx + 12.5, ly - 5);
    ctx.lineTo(hx - 12.5, ly - 5);
    ctx.closePath();
    ctx.fill();

    // Tapered hexagonal lantern body
    const lg = ctx.createLinearGradient(hx - 11, ly - 5, hx + 11, ly + 12);
    lg.addColorStop(0, '#6B7994');
    lg.addColorStop(0.55, '#4A566E');
    lg.addColorStop(1, '#364054');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.moveTo(hx - 10.5, ly - 5);
    ctx.lineTo(hx + 10.5, ly - 5);
    ctx.lineTo(hx + 6.5, ly + 12);
    ctx.lineTo(hx - 6.5, ly + 12);
    ctx.closePath();
    ctx.fill();

    // Subtle warm glass window slit inside lantern
    ctx.fillStyle = theme.isNight ? '#FFE37A' : 'rgba(255, 240, 190, 0.34)';
    ctx.beginPath();
    ctx.moveTo(hx - 4.5, ly - 2.5);
    ctx.lineTo(hx + 4.5, ly - 2.5);
    ctx.lineTo(hx + 2.8, ly + 9);
    ctx.lineTo(hx - 2.8, ly + 9);
    ctx.closePath();
    ctx.fill();

    // Golden tiny roof bead
    ctx.fillStyle = '#F7AE2B';
    ctx.beginPath();
    ctx.arc(hx, ly - 15.5, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 5. Plump 4-tier rounded cone pine trees on BOTH sides (drawn in front of barrier/lamp bases)
  drawPlumpConeTree(ctx, 56, 346, 1.22, theme);
  drawPlumpConeTree(ctx, 664, 346, 1.22, theme);
}

export function drawEntranceTunnel(ctx: CanvasRenderingContext2D, track: BuiltTrack, theme: ThemeDef): void {
  const tail = track.samples[track.samples.length - 1];
  const ang = Math.atan2(tail.ty, tail.tx);
  const halfW = track.roadWidth * 0.5 + 11;
  const depth = 26;
  ctx.save();
  ctx.translate(tail.x, tail.y);
  ctx.rotate(ang - Math.PI * 0.5);

  // Soft shadow behind portal hood
  ctx.fillStyle = 'rgba(18, 30, 52, 0.2)';
  ctx.beginPath();
  ctx.ellipse(2, -1, halfW + 4, depth + 4, 0, Math.PI, 0);
  ctx.lineTo(halfW + 4, 10);
  ctx.lineTo(-halfW - 4, 10);
  ctx.closePath();
  ctx.fill();

  // Outline-free glossy stone tunnel hood
  const hoodGrad = ctx.createLinearGradient(0, -depth - 4, 0, 8);
  hoodGrad.addColorStop(0, '#FFFFFF');
  hoodGrad.addColorStop(0.5, theme.trackCurb);
  hoodGrad.addColorStop(1, theme.trackCurbShade);
  ctx.fillStyle = hoodGrad;
  ctx.beginPath();
  ctx.ellipse(0, 2, halfW, depth, 0, Math.PI, 0);
  ctx.lineTo(halfW, 8);
  ctx.lineTo(-halfW, 8);
  ctx.closePath();
  ctx.fill();

  // Dark recessed portal opening facing forward down the queue
  ctx.fillStyle = '#1E2738';
  ctx.beginPath();
  ctx.ellipse(0, 1, halfW - 10, 11, 0, 0, Math.PI);
  ctx.closePath();
  ctx.fill();

  // Glossy arch collar rim
  const trim = ctx.createLinearGradient(0, -8, 0, 4);
  trim.addColorStop(0, '#FFFFFF');
  trim.addColorStop(0.65, theme.trackCurb);
  trim.addColorStop(1, '#9BA9BF');
  ctx.fillStyle = trim;
  drawRoundRect(ctx, -halfW - 2, -6, (halfW + 2) * 2, 9, 4.5);
  ctx.fill();

  ctx.restore();
}

export function drawStaticScene(
  ctx: CanvasRenderingContext2D,
  _layout: SceneLayout,
  theme: ThemeDef,
  track: BuiltTrack,
  bounds: ViewBounds,
): void {
  const {minX, minY, maxX, maxY} = bounds;
  const fullW = maxX - minX;
  const divY = STAGE.TRACK_BOTTOM;

  // 1. Upper tiled sidewalk zone (minY .. STAGE.TRACK_BOTTOM)
  ctx.fillStyle = theme.pavement;
  ctx.fillRect(minX, minY, fullW, divY - minY);

  const sheen = ctx.createLinearGradient(0, Math.min(0, minY), 0, divY);
  sheen.addColorStop(0, theme.isNight ? 'rgba(18, 28, 48, 0.2)' : 'rgba(255, 255, 255, 0.08)');
  sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(minX, minY, fullW, divY - minY);

  drawTileGrid(ctx, minX, minY, maxX, divY, theme);

  // 2. Lower smooth matte pavement zone (STAGE.TRACK_BOTTOM .. maxY) — NO harsh grid behind bays/vehicles
  ctx.fillStyle = theme.pavementLower;
  ctx.fillRect(minX, divY, fullW, maxY - divY);

  // Raised horizontal sidewalk curb divider with soft bottom shadow at y = STAGE.TRACK_BOTTOM
  ctx.fillStyle = theme.curbLine;
  ctx.fillRect(minX, divY - 3, fullW, 4);
  ctx.fillStyle = theme.isNight ? 'rgba(18, 28, 48, 0.36)' : 'rgba(92, 108, 136, 0.22)';
  ctx.fillRect(minX, divY + 1, fullW, 3);
  ctx.fillStyle = 'rgba(20, 34, 58, 0.1)';
  ctx.fillRect(minX, divY + 4, fullW, 5);
  ctx.fillStyle = 'rgba(20, 34, 58, 0.04)';
  ctx.fillRect(minX, divY + 9, fullW, 6);

  // 3. Passenger track (clipped at divY so aprons meet curb flush; back-only if two-layer ring)
  const rw = track.roadWidth;
  ctx.save();
  ctx.beginPath();
  ctx.rect(minX, minY, fullW, divY - minY);
  ctx.clip();

  if (track.layerSplitIndex !== null) {
    // Draw outer wings only; the inner O front layer draws dynamically above back-wing passengers
    strokeTrackBand(
      ctx,
      () => tracePoints(ctx, track.samples, track.layerSplitIndex!, track.samples.length, false),
      rw,
      theme,
      false,
    );
  } else {
    strokeTrackBand(
      ctx,
      () => tracePoints(ctx, track.samples, 0, track.samples.length, false),
      rw,
      theme,
      false,
    );
    if (track.showExitApron) {
      const apronW = rw - 1;
      ctx.fillStyle = theme.trackCurb;
      ctx.fillRect(track.exitX - apronW * 0.5 - 9, track.exitY - 12, apronW + 18, divY - track.exitY + 14);
      ctx.fillStyle = theme.asphalt;
      ctx.fillRect(track.exitX - apronW * 0.5, track.exitY - 14, apronW, divY - track.exitY + 16);
      // Subtle exit crosswalk dashes at the apron mouth
      ctx.fillStyle = 'rgba(242, 245, 250, 0.42)';
      for (let i = -2; i <= 2; i++) {
        ctx.fillRect(track.exitX + i * 13 - 3.5, divY - 10, 7, 9);
      }
    }
    drawPavedIsland(ctx, track, theme);
  }
  ctx.restore();

  // 4. Perimeter street decor (extended stadium tan planters, cone pines on both sides, barrier, twin lamp)
  drawPerimeterDecor(ctx, theme, bounds);

  // 5. Horizontal road strip (y 652..718, spanning full visible width)
  ctx.fillStyle = theme.roadEdge;
  ctx.fillRect(minX, STAGE.ROAD_Y - 5, fullW, 5);
  ctx.fillRect(minX, STAGE.ROAD_Y + STAGE.ROAD_H, fullW, 5);
  ctx.fillStyle = theme.isNight ? 'rgba(18, 28, 48, 0.3)' : 'rgba(66, 78, 102, 0.2)';
  ctx.fillRect(minX, STAGE.ROAD_Y - 6, fullW, 1.5);
  ctx.fillRect(minX, STAGE.ROAD_Y + STAGE.ROAD_H + 5, fullW, 2.5);

  const roadGrad = ctx.createLinearGradient(0, STAGE.ROAD_Y, 0, STAGE.ROAD_Y + STAGE.ROAD_H);
  roadGrad.addColorStop(0, theme.road);
  roadGrad.addColorStop(1, theme.isNight ? '#404B61' : theme.road);
  ctx.fillStyle = roadGrad;
  ctx.fillRect(minX, STAGE.ROAD_Y, fullW, STAGE.ROAD_H);

  // Clean dashed center line (interrupted cleanly by left & right 3-bar crosswalk stripes)
  const leftCw0 = 60;
  const leftCw1 = 162;
  const rightCw0 = 558;
  const rightCw1 = 660;

  ctx.save();
  ctx.strokeStyle = theme.roadDash;
  ctx.lineWidth = 5;
  ctx.lineCap = 'butt';
  ctx.setLineDash([48, 26]);
  ctx.beginPath();
  // Left of crosswalk
  if (minX < leftCw0 - 14) {
    ctx.moveTo(leftCw0 - 18, STAGE.ROAD_CENTER_Y);
    ctx.lineTo(minX, STAGE.ROAD_CENTER_Y);
  }
  // Center between crosswalks
  ctx.moveTo(leftCw1 + 18, STAGE.ROAD_CENTER_Y);
  ctx.lineTo(rightCw0 - 18, STAGE.ROAD_CENTER_Y);
  // Right of crosswalk
  if (maxX > rightCw1 + 14) {
    ctx.moveTo(rightCw1 + 18, STAGE.ROAD_CENTER_Y);
    ctx.lineTo(maxX, STAGE.ROAD_CENTER_Y);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  // Crisp stacked 3-bar horizontal crosswalk markings at left and right
  ctx.fillStyle = theme.roadDash;
  const barH = 9;
  const barYs = [STAGE.ROAD_Y + 8.5, STAGE.ROAD_CENTER_Y - barH * 0.5, STAGE.ROAD_Y + STAGE.ROAD_H - 8.5 - barH];
  for (const by of barYs) {
    drawRoundRect(ctx, leftCw0, by, leftCw1 - leftCw0, barH, 2);
    ctx.fill();
    drawRoundRect(ctx, rightCw0, by, rightCw1 - rightCw0, barH, 2);
    ctx.fill();
  }
  ctx.restore();

  // (NO frame box or inner cell lines around the vehicle grid — vehicles sit directly on smooth lower pavement!)

  // 6. Very soft ~5% dark edge vignette framing the full visible viewport
  const vig = 96;
  const topV = ctx.createLinearGradient(0, minY, 0, minY + vig);
  topV.addColorStop(0, 'rgba(12, 22, 42, 0.065)');
  topV.addColorStop(1, 'rgba(12, 22, 42, 0)');
  ctx.fillStyle = topV;
  ctx.fillRect(minX, minY, fullW, vig);

  const botV = ctx.createLinearGradient(0, maxY, 0, maxY - vig);
  botV.addColorStop(0, 'rgba(12, 22, 42, 0.06)');
  botV.addColorStop(1, 'rgba(12, 22, 42, 0)');
  ctx.fillStyle = botV;
  ctx.fillRect(minX, maxY - vig, fullW, vig);

  const leftV = ctx.createLinearGradient(minX, 0, minX + vig, 0);
  leftV.addColorStop(0, 'rgba(12, 22, 42, 0.055)');
  leftV.addColorStop(1, 'rgba(12, 22, 42, 0)');
  ctx.fillStyle = leftV;
  ctx.fillRect(minX, minY, vig, maxY - minY);

  const rightV = ctx.createLinearGradient(maxX, 0, maxX - vig, 0);
  rightV.addColorStop(0, 'rgba(12, 22, 42, 0.055)');
  rightV.addColorStop(1, 'rgba(12, 22, 42, 0)');
  ctx.fillStyle = rightV;
  ctx.fillRect(maxX - vig, minY, vig, maxY - minY);
}

export function drawBay(
  ctx: CanvasRenderingContext2D,
  bay: BayGeom,
  opts: {
    locked: boolean;
    occupied: boolean;
    unlockLabel: string;
    vipPulse?: number;
  },
): void {
  const {x, y, w, h, angle, isVip} = bay;
  const hw = w * 0.5;
  const hh = h * 0.5;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  if (isVip) {
    const pulse = opts.vipPulse ?? 0;
    ctx.fillStyle = opts.occupied
      ? 'rgba(255, 214, 92, 0.2)'
      : `rgba(255, 220, 102, ${0.22 + pulse * 0.14})`;
    drawRoundRect(ctx, -hw, -hh, w, h, STAGE.BAY_RADIUS);
    ctx.fill();

    ctx.strokeStyle = '#FFD21F';
    ctx.lineWidth = 3.2;
    if (!opts.occupied) ctx.setLineDash([10, 7]);
    drawRoundRect(ctx, -hw, -hh, w, h, STAGE.BAY_RADIUS);
    ctx.stroke();
    ctx.setLineDash([]);

    if (!opts.occupied) {
      ctx.font = '800 18px "Lilita One", ui-rounded, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(122, 72, 0, 0.55)';
      ctx.fillText('VIP', 0, -2);
      ctx.fillStyle = '#FFE573';
      ctx.fillText('VIP', 0, -4);
    }
    ctx.restore();
    return;
  }

  // Sleek glass-like frosted translucent rounded bay (no busy dashed inner line)
  const fillGrad = ctx.createLinearGradient(-hw, -hh, hw, hh);
  if (opts.locked) {
    fillGrad.addColorStop(0, 'rgba(255, 255, 255, 0.26)');
    fillGrad.addColorStop(1, 'rgba(220, 230, 245, 0.14)');
  } else {
    fillGrad.addColorStop(0, opts.occupied ? 'rgba(255, 255, 255, 0.16)' : 'rgba(255, 255, 255, 0.24)');
    fillGrad.addColorStop(1, opts.occupied ? 'rgba(220, 230, 245, 0.08)' : 'rgba(220, 230, 245, 0.12)');
  }
  ctx.fillStyle = fillGrad;
  drawRoundRect(ctx, -hw, -hh, w, h, STAGE.BAY_RADIUS);
  ctx.fill();

  // Subtle recessed inner top-left highlight & bottom-right shade
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
  ctx.lineWidth = 1.6;
  drawRoundRect(ctx, -hw + 2, -hh + 2, w - 4, h - 4, STAGE.BAY_RADIUS - 1.5);
  ctx.stroke();

  // Crisp thin solid pale-slate border
  ctx.strokeStyle = opts.locked ? 'rgba(84, 100, 128, 0.42)' : 'rgba(84, 100, 128, 0.38)';
  ctx.lineWidth = 2.4;
  drawRoundRect(ctx, -hw, -hh, w, h, STAGE.BAY_RADIUS);
  ctx.stroke();

  if (opts.locked) {
    // "UNLOCK" reading cleanly top-to-bottom toward the green "+" button (soft shadow, no heavy stroke)
    ctx.save();
    ctx.translate(0, -18);
    ctx.rotate(Math.PI * 0.5);
    const label = opts.unlockLabel.slice(0, 8);
    const fontSize = label.length > 6 ? 13 : 15;
    ctx.font = `700 ${fontSize}px ui-rounded, 'Arial Rounded MT Bold', system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(42, 58, 86, 0.22)';
    ctx.fillText(label, 0, 1.2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.fillText(label, 0, 0);
    ctx.restore();

    // Glossy green circle with crisp white ring and white "+" at bottom
    const py = hh - 25;
    const pr = 15;
    ctx.fillStyle = 'rgba(18, 34, 58, 0.24)';
    ctx.beginPath();
    ctx.arc(0, py + 2.5, pr + 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(0, py, pr + 2.4, 0, Math.PI * 2);
    ctx.fill();

    const gg = ctx.createLinearGradient(0, py - pr, 0, py + pr);
    gg.addColorStop(0, '#4AF03B');
    gg.addColorStop(0.55, '#19C90E');
    gg.addColorStop(1, '#0F9407');
    ctx.fillStyle = gg;
    ctx.beginPath();
    ctx.arc(0, py, pr, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.beginPath();
    ctx.ellipse(0, py - 6.5, 9, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    drawRoundRect(ctx, -2.6, py - 8, 5.2, 16, 2);
    ctx.fill();
    drawRoundRect(ctx, -8, py - 2.6, 16, 5.2, 2);
    ctx.fill();
  }

  ctx.restore();
}

export function drawVehicleFromSprite(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  bodyW: number,
  bodyH: number,
  angle: number,
  color: ColorId,
  length: 2 | 3 | 4,
  opts: {
    view?: VehicleView;
    flipX?: boolean;
    wobble?: number;
    showArrow: boolean;
    arrowRed?: boolean;
    scaleX?: number;
    scaleY?: number;
    lift?: number;
    vipHighlight?: number; // 0..1
    tutorialHighlight?: number; // 0..1
    parkedFreeSeats?: number | null;
  },
): void {
  const pad = VEHICLE_SPRITE_DIM.PAD;
  const srcShort = VEHICLE_SPRITE_DIM.BODY_W;
  const srcLong = VEHICLE_SPRITE_DIM.lenPx(length);
  const lift = opts.lift ?? 0;
  const scX = opts.scaleX ?? 1;
  const scY = opts.scaleY ?? 1;
  const isGridView = opts.view !== undefined;

  if (isGridView) {
    const view = opts.view!;
    const isSide = view === 'side';
    const sprite = sprites.getVehicle(color, length, view, true);
    const drawW = isSide ? bodyH : bodyW;
    const drawH = isSide ? bodyW : bodyH;
    const sx = drawW / (isSide ? srcLong : srcShort);
    const sy = drawH / (isSide ? srcShort : srcLong);

    ctx.save();
    ctx.translate(x, y - lift);
    if (opts.wobble) ctx.rotate(opts.wobble);
    ctx.scale(scX, scY);

    // Subtle pulsing selection halo when VIP is armed or tutorial targets this vehicle
    const hl = Math.max(opts.vipHighlight ?? 0, opts.tutorialHighlight ?? 0);
    if (hl > 0.01) {
      const hp = 3 + hl * 2;
      ctx.strokeStyle =
        (opts.vipHighlight ?? 0) > 0
          ? `rgba(255, 210, 46, ${0.72 + hl * 0.28})`
          : `rgba(255, 255, 255, ${0.8 + hl * 0.2})`;
      ctx.lineWidth = 3.5;
      drawRoundRect(ctx, -drawW * 0.5 - hp, -drawH * 0.5 - hp, drawW + hp * 2, drawH + hp * 2, 14);
      ctx.stroke();
    }

    ctx.save();
    if (isSide && opts.flipX) ctx.scale(-1, 1);
    ctx.drawImage(
      sprite,
      -drawW * 0.5 - pad * sx,
      -drawH * 0.5 - pad * sy,
      sprite.width * sx,
      sprite.height * sy,
    );
    ctx.restore();

    if (opts.showArrow) {
      const arrow = sprites.getArrow(Boolean(opts.arrowRed));
      const aLen = Math.min(bodyH * 0.42, length === 2 ? 37 : length === 3 ? 52 : 64);
      const aWid = aLen * (ARROW_SPRITE_DIM.W / ARROW_SPRITE_DIM.H);
      ctx.save();
      if (isSide) {
        // Center squarely on the large bright high-angle 3/4 roof panel
        const roofShiftX = length === 2 ? drawW * (opts.flipX ? 0.025 : -0.025) : 0;
        ctx.translate(roofShiftX, length === 2 ? -drawH * 0.17 : -drawH * 0.16);
        ctx.rotate(opts.flipX ? -Math.PI * 0.5 : Math.PI * 0.5);
      } else if (view === 'down') {
        ctx.translate(0, length === 2 ? -drawH * 0.06 : -drawH * 0.04);
        ctx.rotate(Math.PI);
      } else {
        ctx.translate(0, length === 2 ? drawH * 0.04 : drawH * 0.03);
      }
      ctx.drawImage(arrow, -aWid * 0.5, -aLen * 0.5, aWid, aLen);
      ctx.restore();
    }

    ctx.restore();
    return;
  }

  // Dynamic (driving / airlifting / parked / departing): separate ground-plane shadow + rotated 'up' sprite
  const sprite = sprites.getVehicle(color, length, 'up', false);
  const sx = bodyW / srcShort;
  const sy = bodyH / srcLong;

  ctx.save();
  ctx.translate(x + 3 + lift * 0.14, y + 6 + lift * 0.2);
  ctx.rotate(angle);
  const shScale = Math.max(0.66, 1 - lift * 0.0028);
  ctx.scale(scX * shScale, scY * shScale);
  const baseA = Math.max(0.08, 0.24 - lift * 0.0012);
  ctx.fillStyle = `rgba(14, 24, 44, ${(baseA * 0.45).toFixed(3)})`;
  drawRoundRect(ctx, -bodyW * 0.52, -bodyH * 0.51, bodyW * 1.04, bodyH * 1.04, 15);
  ctx.fill();
  ctx.fillStyle = `rgba(14, 24, 44, ${(baseA * 0.72).toFixed(3)})`;
  drawRoundRect(ctx, -bodyW * 0.48, -bodyH * 0.48, bodyW * 0.96, bodyH * 0.98, 13);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(x, y - lift);
  ctx.rotate(angle);
  ctx.scale(scX, scY);
  ctx.drawImage(
    sprite,
    -bodyW * 0.5 - pad * sx,
    -bodyH * 0.5 - pad * sy,
    sprite.width * sx,
    sprite.height * sy,
  );
  if (opts.showArrow) {
    const arrow = sprites.getArrow(Boolean(opts.arrowRed));
    const aLen = Math.min(bodyH * 0.36, 42);
    const aWid = aLen * (ARROW_SPRITE_DIM.W / ARROW_SPRITE_DIM.H);
    ctx.drawImage(arrow, -aWid * 0.5, bodyH * 0.03 - aLen * 0.5, aWid, aLen);
  }
  ctx.restore();

  // Upright round free-seat countdown badge at rear-right corner when parked
  if (opts.parkedFreeSeats !== null && opts.parkedFreeSeats !== undefined && opts.parkedFreeSeats > 0) {
    const swatch = VEHICLE_COLORS[color];
    const lx = bodyW * 0.36;
    const ly = bodyH * 0.4;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const bx = x + lx * cos - ly * sin;
    const by = y - lift + lx * sin + ly * cos;
    const r = 15.5;

    ctx.save();
    ctx.fillStyle = 'rgba(14, 26, 48, 0.28)';
    ctx.beginPath();
    ctx.arc(bx, by + 2.5, r, 0, Math.PI * 2);
    ctx.fill();

    const bg = ctx.createLinearGradient(bx, by - r, bx, by + r);
    bg.addColorStop(0, swatch.dark);
    bg.addColorStop(1, swatch.rim);
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    ctx.font = '800 17px "Lilita One", ui-rounded, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(String(opts.parkedFreeSeats), bx, by + 1);
    ctx.restore();
  }
}

/**
 * Compact, non-occluding remaining-passenger counter tucked neatly below the track curb
 * (y = 446..470, safely clear of the bays starting at y = 489) so passengers are never covered.
 */
export function drawExitCounter(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  remainingCount: number,
): void {
  if (remainingCount <= 0) return;
  const text = String(remainingCount);
  const pillW = Math.max(66, text.length * 13 + 38);
  const pillH = 26;
  const pillX = centerX - pillW * 0.5;
  const pillY = STAGE.TRACK_BOTTOM + 6;

  ctx.save();
  ctx.fillStyle = 'rgba(18, 32, 56, 0.16)';
  drawRoundRect(ctx, pillX, pillY + 2.5, pillW, pillH, 13);
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  drawRoundRect(ctx, pillX, pillY, pillW, pillH, 13);
  ctx.fill();

  ctx.strokeStyle = 'rgba(84, 102, 132, 0.34)';
  ctx.lineWidth = 1.8;
  drawRoundRect(ctx, pillX, pillY, pillW, pillH, 13);
  ctx.stroke();

  // Tiny crisp passenger silhouette glyph on left
  const gx = pillX + 16;
  const gy = pillY + pillH * 0.5;
  ctx.fillStyle = '#2B4470';
  ctx.beginPath();
  ctx.arc(gx, gy - 3.6, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(gx, gy + 4.2, 5.4, 4, 0, Math.PI, 0);
  ctx.closePath();
  ctx.fill();

  ctx.font = '800 17px "Lilita One", ui-rounded, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#1E355E';
  ctx.fillText(text, pillX + 25 + (pillW - 29) * 0.5, gy + 1);
  ctx.restore();
}

export function drawHelicopter(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  ropeLen: number,
  facingLeft: boolean,
  time: number,
): void {
  ctx.save();
  ctx.translate(x, y);

  if (ropeLen > 4) {
    ctx.strokeStyle = '#3B485E';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(0, 12);
    ctx.lineTo(0, 12 + ropeLen);
    ctx.stroke();

    ctx.fillStyle = '#FFD21F';
    ctx.beginPath();
    ctx.arc(0, 12 + ropeLen, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.scale(facingLeft ? -1 : 1, 1);
  ctx.rotate(0.1);

  // Gold landing skids
  ctx.strokeStyle = '#B87800';
  ctx.lineWidth = 6.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-24, 24);
  ctx.lineTo(26, 24);
  ctx.stroke();
  ctx.strokeStyle = '#FFD84D';
  ctx.lineWidth = 3.2;
  ctx.stroke();

  ctx.strokeStyle = '#7A5200';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-12, 14);
  ctx.lineTo(-14, 24);
  ctx.moveTo(14, 14);
  ctx.lineTo(16, 24);
  ctx.stroke();

  // Tail boom
  const tailGrad = ctx.createLinearGradient(0, -10, 0, 8);
  tailGrad.addColorStop(0, '#FF7D85');
  tailGrad.addColorStop(0.5, '#E8404A');
  tailGrad.addColorStop(1, '#B8242E');
  ctx.fillStyle = tailGrad;
  ctx.beginPath();
  ctx.moveTo(-18, -8);
  ctx.lineTo(-64, -3);
  ctx.lineTo(-64, 6);
  ctx.lineTo(-18, 10);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-60, -2);
  ctx.lineTo(-68, -16);
  ctx.lineTo(-56, -16);
  ctx.lineTo(-52, -2);
  ctx.closePath();
  ctx.fill();

  ctx.save();
  ctx.translate(-63, -8);
  ctx.rotate(time * 28);
  ctx.fillStyle = 'rgba(240, 246, 255, 0.85)';
  drawRoundRect(ctx, -2, -11, 4, 22, 2);
  ctx.fill();
  ctx.restore();

  // Glossy red cabin (outline-free 3D)
  const cabGrad = ctx.createRadialGradient(4, -12, 6, 0, 2, 34);
  cabGrad.addColorStop(0, '#FF949B');
  cabGrad.addColorStop(0.45, '#E8404A');
  cabGrad.addColorStop(1, '#A81C26');
  ctx.fillStyle = cabGrad;
  drawRoundRect(ctx, -26, -18, 56, 36, 17);
  ctx.fill();

  ctx.fillStyle = '#FFD21F';
  ctx.fillRect(-23, 5, 48, 5.5);

  const gl = ctx.createLinearGradient(2, -14, 26, 8);
  gl.addColorStop(0, '#5AD1EB');
  gl.addColorStop(0.5, '#1D5E70');
  gl.addColorStop(1, '#0F3642');
  ctx.fillStyle = gl;
  ctx.beginPath();
  ctx.moveTo(4, -14);
  ctx.lineTo(18, -14);
  ctx.quadraticCurveTo(28, -10, 27, 4);
  ctx.lineTo(4, 4);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.beginPath();
  ctx.ellipse(14, -9, 6, 2.5, -0.35, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.scale(facingLeft ? -1 : 1, 1);
  ctx.font = '800 10px "Lilita One", ui-rounded, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFE875';
  ctx.fillText('VIP', facingLeft ? 11 : -11, -3);
  ctx.restore();

  ctx.fillStyle = '#2B3648';
  drawRoundRect(ctx, -4, -27, 8, 11, 2);
  ctx.fill();

  const bladeSpan = 64;
  const phase = Math.cos(time * 34);
  ctx.fillStyle = 'rgba(235, 245, 255, 0.35)';
  ctx.beginPath();
  ctx.ellipse(0, -27, bladeSpan, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#1E2A3D';
  drawRoundRect(ctx, -bladeSpan * Math.abs(phase) - 8, -30, (bladeSpan * Math.abs(phase) + 8) * 2, 6, 3);
  ctx.fill();

  ctx.fillStyle = '#FFD21F';
  ctx.beginPath();
  ctx.arc(0, -27, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export function drawTutorialHand(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  time: number,
): void {
  const cycle = (time * 1.45) % 1;
  const press = cycle < 0.35 ? Math.sin((cycle / 0.35) * Math.PI) : 0;

  if (cycle > 0.14 && cycle < 0.78) {
    const rt = (cycle - 0.14) / 0.64;
    ctx.save();
    ctx.strokeStyle = `rgba(255, 240, 140, ${(1 - rt) * 0.92})`;
    ctx.lineWidth = 4.5 * (1 - rt * 0.5);
    ctx.beginPath();
    ctx.arc(x, y, 14 + rt * 36, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(x + 12 - press * 5, y + 18 - press * 10);
  const sc = 1 - press * 0.1;
  ctx.scale(sc, sc);
  ctx.rotate(-0.42);

  ctx.fillStyle = 'rgba(14, 26, 48, 0.28)';
  ctx.beginPath();
  ctx.ellipse(3, 24, 20, 22, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = 'rgba(36, 56, 92, 0.72)';
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';

  ctx.beginPath();
  ctx.moveTo(-6, -18);
  ctx.quadraticCurveTo(0, -26, 6, -18);
  ctx.lineTo(8, 2);
  ctx.quadraticCurveTo(16, -2, 19, 6);
  ctx.quadraticCurveTo(26, 6, 25, 16);
  ctx.quadraticCurveTo(24, 34, 6, 38);
  ctx.lineTo(-10, 38);
  ctx.quadraticCurveTo(-22, 32, -21, 16);
  ctx.quadraticCurveTo(-20, 6, -11, 6);
  ctx.lineTo(-6, -18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#1E96FF';
  drawRoundRect(ctx, -14, 35, 28, 12, 5);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

export function drawParticles(ctx: CanvasRenderingContext2D, pool: ParticlePool): void {
  if (pool.activeCount === 0) return;
  for (let i = 0; i < pool.items.length; i++) {
    const p = pool.items[i];
    if (!p.active) continue;
    const t = p.life / p.maxLife;
    const alpha = Math.max(0, 1 - t);

    ctx.save();
    ctx.globalAlpha = p.shape === 'smoke' ? alpha * 0.72 : alpha;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);

    if (p.shape === 'smoke') {
      const r = p.size * (0.55 + t * 0.95);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.shape === 'streak') {
      const len = p.size * (1 - t * 0.4);
      ctx.fillStyle = p.color;
      drawRoundRect(ctx, -2.5, -len * 0.5, 5, len, 2.5);
      ctx.fill();
    } else if (p.shape === 'circle') {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(0, 0, p.size * 0.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.shape === 'rect') {
      const s = p.size;
      ctx.fillStyle = p.color;
      ctx.fillRect(-s * 0.5, -s * 0.32, s, s * 0.64);
    } else {
      const s = p.size * 0.62;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const ang = (k * Math.PI) / 4;
        const rad = k % 2 === 0 ? s : s * 0.42;
        if (k === 0) ctx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
        else ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
      }
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }
}

export function drawReactions(ctx: CanvasRenderingContext2D, reactions: readonly ReactionPop[]): void {
  for (let i = 0; i < reactions.length; i++) {
    const r = reactions[i];
    if (!r.active) continue;
    const t = r.life / r.maxLife;
    const pop = t < 0.2 ? (t / 0.2) * 1.18 : t < 0.32 ? 1.18 - ((t - 0.2) / 0.12) * 0.18 : 1;
    const alpha = t > 0.72 ? Math.max(0, 1 - (t - 0.72) / 0.28) : 1;
    const rise = t * 44;
    const img = sprites.getEmoji(r.kind);
    const sz = 46 * pop;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(img, r.x - sz * 0.5, r.y - rise - sz * 0.5, sz, sz);
    ctx.restore();
  }
}

function drawSingleTrafficCone(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  // Soft contact shadow (no shadowBlur)
  ctx.fillStyle = 'rgba(18, 28, 48, 0.22)';
  ctx.beginPath();
  ctx.ellipse(x + 1, y + r * 0.72, r * 1.15, r * 0.44, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rounded square rubber/orange base
  const bw = r * 1.9;
  const bh = r * 0.85;
  ctx.fillStyle = '#B83C06';
  drawRoundRect(ctx, x - bw * 0.5, y + r * 0.12, bw, bh, r * 0.28);
  ctx.fill();
  ctx.fillStyle = '#E8530E';
  drawRoundRect(ctx, x - bw * 0.5, y, bw, bh * 0.82, r * 0.26);
  ctx.fill();

  // Glossy tapered cone body
  const cg = ctx.createLinearGradient(x - r, y - r * 1.5, x + r, y + r * 0.4);
  cg.addColorStop(0, '#FF9B42');
  cg.addColorStop(0.45, '#FF6814');
  cg.addColorStop(1, '#BD3704');
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.moveTo(x - r * 0.74, y + r * 0.42);
  ctx.quadraticCurveTo(x - r * 0.42, y - r * 0.9, x - r * 0.16, y - r * 1.48);
  ctx.quadraticCurveTo(x, y - r * 1.66, x + r * 0.16, y - r * 1.48);
  ctx.quadraticCurveTo(x + r * 0.42, y - r * 0.9, x + r * 0.74, y + r * 0.42);
  ctx.quadraticCurveTo(x, y + r * 0.62, x - r * 0.74, y + r * 0.42);
  ctx.closePath();
  ctx.fill();

  // Crisp reflective white collar band
  ctx.fillStyle = '#F7FAFF';
  ctx.beginPath();
  ctx.moveTo(x - r * 0.48, y - r * 0.36);
  ctx.quadraticCurveTo(x, y - r * 0.2, x + r * 0.48, y - r * 0.36);
  ctx.lineTo(x + r * 0.35, y - r * 0.82);
  ctx.quadraticCurveTo(x, y - r * 0.69, x - r * 0.35, y - r * 0.82);
  ctx.closePath();
  ctx.fill();

  // Soft glossy specular streak
  ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
  ctx.beginPath();
  ctx.ellipse(x - r * 0.24, y - r * 0.56, r * 0.13, r * 0.56, 0.2, 0, Math.PI * 2);
  ctx.fill();
}

export function drawObstacle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  kind: ObstacleKind,
  orient: 'h' | 'v',
  wobble: number,
  time: number,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  if (wobble !== 0) {
    ctx.rotate(wobble * 0.11);
    ctx.scale(1 + Math.abs(wobble) * 0.05, 1 - Math.abs(wobble) * 0.04);
  }

  if (kind === 'cone') {
    const r = Math.min(w, h) * 0.215;
    drawSingleTrafficCone(ctx, -w * 0.2, -h * 0.1, r * 0.94);
    drawSingleTrafficCone(ctx, w * 0.2, h * 0.1, r);
    drawSingleTrafficCone(ctx, -w * 0.1, h * 0.24, r * 0.9);
    ctx.restore();
    return;
  }

  if (kind === 'barrier') {
    const bw = w * 0.94;
    const bh = h * 0.68;
    // Soft grounded contact shadow
    ctx.fillStyle = 'rgba(18, 28, 48, 0.18)';
    drawRoundRect(ctx, -bw * 0.52, -bh * 0.22, bw * 1.04, bh * 0.88, 10);
    ctx.fill();
    ctx.fillStyle = 'rgba(18, 28, 48, 0.24)';
    drawRoundRect(ctx, -bw * 0.48, -bh * 0.12, bw * 0.96, bh * 0.72, 8);
    ctx.fill();

    // Concrete flared Jersey block base
    const baseG = ctx.createLinearGradient(0, -bh * 0.1, 0, bh * 0.54);
    baseG.addColorStop(0, '#CBD4E0');
    baseG.addColorStop(0.55, '#9AA7B8');
    baseG.addColorStop(1, '#6C7A8C');
    ctx.fillStyle = baseG;
    drawRoundRect(ctx, -bw * 0.48, bh * 0.02, bw * 0.96, bh * 0.5, 6);
    ctx.fill();

    // Dark rubber anchor notches
    ctx.fillStyle = '#3B4554';
    drawRoundRect(ctx, -bw * 0.34, bh * 0.32, bw * 0.18, bh * 0.2, 3);
    ctx.fill();
    drawRoundRect(ctx, bw * 0.16, bh * 0.32, bw * 0.18, bh * 0.2, 3);
    ctx.fill();

    // Red/white diagonal hazard top rail (clipped)
    const railX = -bw * 0.46;
    const railY = -bh * 0.48;
    const railW = bw * 0.92;
    const railH = bh * 0.58;
    ctx.save();
    drawRoundRect(ctx, railX, railY, railW, railH, 6);
    ctx.clip();
    ctx.fillStyle = '#F7F9FC';
    ctx.fillRect(railX, railY, railW, railH);
    ctx.fillStyle = '#E0313A';
    const stripeW = railW * 0.24;
    for (let sx = -railW; sx < railW * 1.6; sx += stripeW * 2) {
      ctx.beginPath();
      ctx.moveTo(railX + sx, railY + railH);
      ctx.lineTo(railX + sx + stripeW, railY + railH);
      ctx.lineTo(railX + sx + stripeW + railH * 0.72, railY);
      ctx.lineTo(railX + sx + railH * 0.72, railY);
      ctx.closePath();
      ctx.fill();
    }
    // Top glossy highlight band
    ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.fillRect(railX, railY, railW, railH * 0.28);
    // Bottom bevel shade
    ctx.fillStyle = 'rgba(42, 16, 22, 0.18)';
    ctx.fillRect(railX, railY + railH * 0.78, railW, railH * 0.22);
    ctx.restore();

    ctx.restore();
    return;
  }

  // Broken-down 1x2 utility van: muted dusty slate-grey, NO arrow, popped hood, amber hazard lamps
  if (orient === 'h') ctx.rotate(-Math.PI * 0.5);
  const vw = orient === 'h' ? h * 0.9 : w * 0.9;
  const vh = orient === 'h' ? w * 0.94 : h * 0.94;
  const hw = vw * 0.5;
  const hh = vh * 0.5;

  // Dual-layer soft contact shadow (no shadowBlur)
  ctx.fillStyle = 'rgba(18, 26, 40, 0.16)';
  drawRoundRect(ctx, -hw - 1, -hh + 3, vw + 4, vh + 3, 12);
  ctx.fill();
  ctx.fillStyle = 'rgba(18, 26, 40, 0.26)';
  drawRoundRect(ctx, -hw + 1, -hh + 5, vw + 1, vh - 1, 10);
  ctx.fill();

  // Four dark matte rubber tires
  ctx.fillStyle = '#262E3B';
  const tw = vw * 0.14;
  const th = vh * 0.19;
  drawRoundRect(ctx, -hw - tw * 0.25, -hh + vh * 0.14, tw, th, 3);
  ctx.fill();
  drawRoundRect(ctx, hw - tw * 0.75, -hh + vh * 0.14, tw, th, 3);
  ctx.fill();
  drawRoundRect(ctx, -hw - tw * 0.25, hh - vh * 0.33, tw, th, 3);
  ctx.fill();
  drawRoundRect(ctx, hw - tw * 0.75, hh - vh * 0.33, tw, th, 3);
  ctx.fill();

  // Lower chassis side skirt (desaturated cool slate)
  ctx.fillStyle = '#4A5564';
  drawRoundRect(ctx, -hw, -hh + 2, vw, vh - 2, 10);
  ctx.fill();

  // Main upper body shell
  const bodyG = ctx.createLinearGradient(-hw, -hh, hw, hh);
  bodyG.addColorStop(0, '#92A0B0');
  bodyG.addColorStop(0.5, '#738192');
  bodyG.addColorStop(1, '#525E6E');
  ctx.fillStyle = bodyG;
  drawRoundRect(ctx, -hw + 1, -hh, vw - 2, vh - 4, 9);
  ctx.fill();

  // Dark slightly popped front engine bay (top end)
  ctx.fillStyle = '#2B323D';
  drawRoundRect(ctx, -hw + vw * 0.14, -hh + vh * 0.04, vw * 0.72, vh * 0.18, 5);
  ctx.fill();
  // Slightly tilted popped hood resting ajar
  ctx.save();
  ctx.translate(0, -hh + vh * 0.14);
  ctx.rotate(-0.08);
  const hoodG = ctx.createLinearGradient(-hw, -6, hw, 6);
  hoodG.addColorStop(0, '#AAB6C4');
  hoodG.addColorStop(1, '#6E7B8C');
  ctx.fillStyle = hoodG;
  drawRoundRect(ctx, -vw * 0.35, -vh * 0.07, vw * 0.7, vh * 0.14, 4);
  ctx.fill();
  ctx.restore();

  // Cracked/tinted dark windshield
  ctx.fillStyle = '#314252';
  drawRoundRect(ctx, -hw + vw * 0.13, -hh + vh * 0.24, vw * 0.74, vh * 0.15, 4);
  ctx.fill();
  ctx.strokeStyle = 'rgba(220, 232, 245, 0.45)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-vw * 0.14, -hh + vh * 0.27);
  ctx.lineTo(-vw * 0.02, -hh + vh * 0.33);
  ctx.lineTo(vw * 0.1, -hh + vh * 0.31);
  ctx.stroke();

  // Muted flat cargo roof panel
  const roofG = ctx.createLinearGradient(-hw, 0, hw, hh);
  roofG.addColorStop(0, '#A5B2C0');
  roofG.addColorStop(1, '#7D8B9B');
  ctx.fillStyle = roofG;
  drawRoundRect(ctx, -hw + vw * 0.12, -hh + vh * 0.41, vw * 0.76, vh * 0.47, 6);
  ctx.fill();

  // Distinct warning triangle decal on roof (signals broken-down / immovable, NO arrow!)
  const ty = -hh + vh * 0.65;
  const tr = vw * 0.23;
  ctx.fillStyle = '#FFD22E';
  ctx.beginPath();
  ctx.moveTo(0, ty - tr * 0.95);
  ctx.lineTo(tr, ty + tr * 0.78);
  ctx.lineTo(-tr, ty + tr * 0.78);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#302514';
  drawRoundRect(ctx, -tr * 0.12, ty - tr * 0.36, tr * 0.24, tr * 0.56, 1.5);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, ty + tr * 0.44, tr * 0.14, 0, Math.PI * 2);
  ctx.fill();

  // Blinking amber hazard corner lights
  const blink = Math.floor(time * 2.8) % 2 === 0;
  ctx.fillStyle = blink ? '#FFB81C' : '#6B5220';
  const lr = vw * 0.11;
  ctx.beginPath();
  ctx.arc(-hw + vw * 0.16, -hh + vh * 0.055, lr, 0, Math.PI * 2);
  ctx.arc(hw - vw * 0.16, -hh + vh * 0.055, lr, 0, Math.PI * 2);
  ctx.arc(-hw + vw * 0.16, hh - vh * 0.075, lr, 0, Math.PI * 2);
  ctx.arc(hw - vw * 0.16, hh - vh * 0.075, lr, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}
