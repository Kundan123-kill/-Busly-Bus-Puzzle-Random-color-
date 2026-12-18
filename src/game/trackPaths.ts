import type {TrackShape} from '../types/game';

export interface TrackSample {
  x: number;
  y: number;
  tx: number; // unit tangent toward exit
  ty: number;
  nx: number; // unit right normal perpendicular to tangent
  ny: number;
  distFromExit: number;
}

export interface Pt {
  x: number;
  y: number;
}

export interface IslandSpec {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  shape: 'arch' | 'ellipse';
  outline?: Pt[];
}

export interface BuiltTrack {
  shape: TrackShape;
  samples: TrackSample[]; // ordered EXIT (index 0, dist=0) -> TAIL (dist=totalLength)
  totalLength: number;
  roadWidth: number;
  exitX: number;
  exitY: number;
  island: IslandSpec | null;
  hasTailTunnel: boolean;
  showExitApron: boolean;
  // Two-layer tracks (e.g. Level 2 giant ring with outer wings passing beneath inner arch O)
  layerSplitIndex: number | null; // 0..layerSplitIndex-1 is front/top, layerSplitIndex..end is back/under
  layerSplitDist: number | null;
  frontLoopOutline: Pt[] | null; // optional closed centerline for seamless front O rendering
  sampleAt(distFromExit: number, out: TrackSample): void;
}

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function densifyCatmullRom(ctrl: readonly Pt[], stepsPerSeg = 24): Pt[] {
  const dense: Pt[] = [];
  for (let i = 0; i < ctrl.length - 1; i++) {
    const p0 = ctrl[Math.max(0, i - 1)];
    const p1 = ctrl[i];
    const p2 = ctrl[i + 1];
    const p3 = ctrl[Math.min(ctrl.length - 1, i + 2)];
    for (let s = 0; s < stepsPerSeg; s++) {
      const t = s / stepsPerSeg;
      dense.push({
        x: catmullRom(p0.x, p1.x, p2.x, p3.x, t),
        y: catmullRom(p0.y, p1.y, p2.y, p3.y, t),
      });
    }
  }
  dense.push(ctrl[ctrl.length - 1]);
  return dense;
}

function resampleSegment(
  dense: readonly Pt[],
  stepPx: number,
  distOffset: number,
  wrapTangents = false,
): {samples: TrackSample[]; length: number; step: number} {
  const cum: number[] = new Array(dense.length);
  cum[0] = 0;
  for (let i = 1; i < dense.length; i++) {
    cum[i] = cum[i - 1] + Math.hypot(dense[i].x - dense[i - 1].x, dense[i].y - dense[i - 1].y);
  }
  const length = Math.max(1, cum[cum.length - 1]);
  const count = Math.max(16, Math.ceil(length / stepPx) + 1);
  const actualStep = length / (count - 1);
  const samples: TrackSample[] = new Array(count);

  let j = 0;
  for (let i = 0; i < count; i++) {
    const d = i * actualStep;
    while (j < dense.length - 2 && cum[j + 1] < d) j++;
    const segLen = Math.max(0.0001, cum[j + 1] - cum[j]);
    const frac = (d - cum[j]) / segLen;
    samples[i] = {
      x: dense[j].x + (dense[j + 1].x - dense[j].x) * frac,
      y: dense[j].y + (dense[j + 1].y - dense[j].y) * frac,
      tx: 0,
      ty: 1,
      nx: -1,
      ny: 0,
      distFromExit: distOffset + d,
    };
  }

  // Smooth unit tangents pointing toward lower index (toward EXIT)
  for (let i = 0; i < count; i++) {
    const prevIdx = wrapTangents ? (i - 3 + count) % count : Math.max(0, i - 3);
    const nextIdx = wrapTangents ? (i + 3) % count : Math.min(count - 1, i + 3);
    const prev = samples[prevIdx];
    const next = samples[nextIdx];
    let dx = prev.x - next.x;
    let dy = prev.y - next.y;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    samples[i].tx = dx;
    samples[i].ty = dy;
    samples[i].nx = -dy;
    samples[i].ny = dx;
  }

  return {samples, length, step: actualStep};
}

// Rounded arch-notch ring geometry for Level 2: wide gently flat bottom, tapered dome top.
function evalRingArch(theta: number): Pt {
  const u = Math.cos(theta);
  const v = Math.sin(theta); // + is down, - is up
  const rx = 180 * (v < 0 ? 1 + v * 0.22 : 1 + v * 0.05);
  const ry = v < 0 ? 108 : 95;
  return {
    x: 360 + u * rx,
    y: 281 + v * ry,
  };
}

function buildGiantRingTrack(): BuiltTrack {
  const roadWidth = 108;
  const halfW = roadWidth * 0.5;
  const stepPx = 4;

  // Full closed 360-deg centerline for crisp seamless front-loop asphalt/curb drawing
  const frontLoopOutline: Pt[] = [];
  const islandOutline: Pt[] = [];
  const loopSteps = 128;
  for (let i = 0; i < loopSteps; i++) {
    const a = (i / loopSteps) * Math.PI * 2;
    const p = evalRingArch(a);
    frontLoopOutline.push(p);

    // Exact inward normal for the rounded arch-notch paved inner island
    const pPrev = evalRingArch(a - 0.02);
    const pNext = evalRingArch(a + 0.02);
    let tx = pNext.x - pPrev.x;
    let ty = pNext.y - pPrev.y;
    const len = Math.hypot(tx, ty) || 1;
    tx /= len;
    ty /= len;
    // Clockwise in screen coords (+Y down) -> inward normal is (-ty, tx)
    islandOutline.push({
      x: p.x - ty * halfW,
      y: p.y + tx * halfW,
    });
  }

  // Front segment (EXIT -> split): runs counter-clockwise from bottom-left (yellow exit) around
  // bottom -> right -> top -> left (wrapping right up behind EXIT so no bare asphalt gap shows).
  const startAng = 1.98; // ~113 deg (x ~ 284, y ~ 368)
  const endAng = -4.22; // ~118 deg — wraps directly behind EXIT with zero bare gap
  const frontDense: Pt[] = [];
  const frontSteps = 148;
  for (let i = 0; i <= frontSteps; i++) {
    const t = i / frontSteps;
    frontDense.push(evalRingArch(startAng + (endAng - startAng) * t));
  }
  const front = resampleSegment(frontDense, stepPx, 0, false);

  // Back segment (split -> TAIL): wide outer wings hugging screen edges (x ~ 8..712),
  // running high off the top of the screen so both wings stay densely packed even on tall viewports.
  const backCtrl: Pt[] = [
    {x: 204, y: 268}, // tucked cleanly behind inner-left loop
    {x: 146, y: 214},
    {x: 94, y: 124},
    {x: 64, y: 14},
    {x: 60, y: -120},
    {x: 88, y: -235},
    {x: 210, y: -310},
    {x: 360, y: -332},
    {x: 510, y: -310},
    {x: 632, y: -235},
    {x: 660, y: -120},
    {x: 656, y: 14},
    {x: 626, y: 124},
    {x: 574, y: 214},
    {x: 516, y: 268}, // tucked cleanly behind inner-right loop
  ];
  const backDense = densifyCatmullRom(backCtrl, 20);
  const back = resampleSegment(backDense, stepPx, front.length, false);

  const layerSplitIndex = front.samples.length;
  const layerSplitDist = front.length;
  const samples = front.samples.concat(back.samples);
  const totalLength = front.length + back.length;

  const sampleFromRange = (
    arr: TrackSample[],
    step: number,
    localDist: number,
    absDist: number,
    out: TrackSample,
  ) => {
    const count = arr.length;
    if (localDist <= 0) {
      const s = arr[0];
      out.x = s.x + s.tx * -localDist;
      out.y = s.y + s.ty * -localDist;
      out.tx = s.tx;
      out.ty = s.ty;
      out.nx = s.nx;
      out.ny = s.ny;
      out.distFromExit = absDist;
      return;
    }
    const maxD = (count - 1) * step;
    if (localDist >= maxD) {
      const s = arr[count - 1];
      const extra = localDist - maxD;
      out.x = s.x - s.tx * extra;
      out.y = s.y - s.ty * extra;
      out.tx = s.tx;
      out.ty = s.ty;
      out.nx = s.nx;
      out.ny = s.ny;
      out.distFromExit = absDist;
      return;
    }
    const fIdx = localDist / step;
    const idx = Math.floor(fIdx);
    const frac = fIdx - idx;
    const a = arr[idx];
    const b = arr[Math.min(count - 1, idx + 1)];
    out.x = a.x + (b.x - a.x) * frac;
    out.y = a.y + (b.y - a.y) * frac;
    let tx = a.tx + (b.tx - a.tx) * frac;
    let ty = a.ty + (b.ty - a.ty) * frac;
    const len = Math.hypot(tx, ty) || 1;
    tx /= len;
    ty /= len;
    out.tx = tx;
    out.ty = ty;
    out.nx = -ty;
    out.ny = tx;
    out.distFromExit = absDist;
  };

  return {
    shape: 'ring',
    samples,
    totalLength,
    roadWidth,
    exitX: front.samples[0].x,
    exitY: front.samples[0].y,
    island: {
      cx: 360,
      cy: 270,
      rx: 108,
      ry: 56,
      shape: 'arch',
      outline: islandOutline,
    },
    hasTailTunnel: false,
    showExitApron: false,
    layerSplitIndex,
    layerSplitDist,
    frontLoopOutline,
    sampleAt(distFromExit: number, out: TrackSample): void {
      if (distFromExit < layerSplitDist) {
        sampleFromRange(front.samples, front.step, distFromExit, distFromExit, out);
      } else {
        sampleFromRange(back.samples, back.step, distFromExit - layerSplitDist, distFromExit, out);
      }
    },
  };
}

// Control points in exact 720x1600 logical space inside y <= 440, ordered TAIL -> EXIT.
function getSimpleControlPoints(shape: Exclude<TrackShape, 'ring'>): {
  pts: Pt[];
  island: IslandSpec | null;
  roadWidth: number;
  hasTailTunnel: boolean;
  showExitApron: boolean;
} {
  switch (shape) {
    case 'oval':
      // Wide grand single-ribbon horseshoe arch entering high off the top-right
      return {
        roadWidth: 94,
        island: null,
        hasTailTunnel: false,
        showExitApron: true,
        pts: [
          {x: 642, y: -320},
          {x: 636, y: -40},
          {x: 604, y: 120},
          {x: 500, y: 170},
          {x: 360, y: 158},
          {x: 214, y: 174},
          {x: 156, y: 266},
          {x: 196, y: 360},
          {x: 312, y: 392},
          {x: 356, y: 408},
          {x: 360, y: 428},
        ],
      };
    case 'heart':
      // Wide stylized heart curve entering off-screen top-left and sweeping to bottom center
      return {
        roadWidth: 82,
        island: null,
        hasTailTunnel: false,
        showExitApron: true,
        pts: [
          {x: 78, y: -320},
          {x: 84, y: -20},
          {x: 128, y: 146},
          {x: 216, y: 174},
          {x: 294, y: 176},
          {x: 360, y: 212},
          {x: 426, y: 176},
          {x: 518, y: 178},
          {x: 568, y: 248},
          {x: 524, y: 342},
          {x: 422, y: 392},
          {x: 368, y: 410},
          {x: 360, y: 428},
        ],
      };
    case 'spiral':
      // Spacious non-overlapping curl emerging from a sleek stone tunnel
      return {
        roadWidth: 68,
        island: null,
        hasTailTunnel: true,
        showExitApron: true,
        pts: [
          {x: 312, y: 264},
          {x: 432, y: 274},
          {x: 536, y: 254},
          {x: 564, y: 196},
          {x: 486, y: 164},
          {x: 350, y: 162},
          {x: 204, y: 184},
          {x: 142, y: 254},
          {x: 162, y: 346},
          {x: 248, y: 388},
          {x: 340, y: 398},
          {x: 358, y: 412},
          {x: 360, y: 428},
        ],
      };
    case 'scurve':
    default:
      // Wide welcoming S-sweep entering off-screen top-left (Level 1 tutorial)
      return {
        roadWidth: 84,
        island: null,
        hasTailTunnel: false,
        showExitApron: true,
        pts: [
          {x: 96, y: -280},
          {x: 112, y: 60},
          {x: 184, y: 158},
          {x: 356, y: 162},
          {x: 518, y: 176},
          {x: 558, y: 232},
          {x: 504, y: 278},
          {x: 334, y: 280},
          {x: 196, y: 294},
          {x: 166, y: 344},
          {x: 224, y: 384},
          {x: 334, y: 392},
          {x: 358, y: 410},
          {x: 360, y: 428},
        ],
      };
  }
}

export function buildTrack(shape: TrackShape): BuiltTrack {
  if (shape === 'ring') return buildGiantRingTrack();

  const {pts: ctrl, island, roadWidth, hasTailTunnel, showExitApron} = getSimpleControlPoints(shape);
  const dense = densifyCatmullRom(ctrl, 22);
  dense.reverse(); // index 0 = EXIT, last = TAIL

  const {samples, length: totalLength, step: actualStep} = resampleSegment(dense, 4, 0, false);
  const count = samples.length;

  return {
    shape,
    samples,
    totalLength,
    roadWidth,
    exitX: samples[0].x,
    exitY: samples[0].y,
    island,
    hasTailTunnel,
    showExitApron,
    layerSplitIndex: null,
    layerSplitDist: null,
    frontLoopOutline: null,
    sampleAt(distFromExit: number, out: TrackSample): void {
      if (distFromExit <= 0) {
        const s = samples[0];
        out.x = s.x + s.tx * -distFromExit;
        out.y = s.y + s.ty * -distFromExit;
        out.tx = s.tx;
        out.ty = s.ty;
        out.nx = s.nx;
        out.ny = s.ny;
        out.distFromExit = distFromExit;
        return;
      }
      if (distFromExit >= totalLength) {
        const s = samples[count - 1];
        const extra = distFromExit - totalLength;
        out.x = s.x - s.tx * extra;
        out.y = s.y - s.ty * extra;
        out.tx = s.tx;
        out.ty = s.ty;
        out.nx = s.nx;
        out.ny = s.ny;
        out.distFromExit = distFromExit;
        return;
      }
      const fIdx = distFromExit / actualStep;
      const idx = Math.floor(fIdx);
      const frac = fIdx - idx;
      const a = samples[idx];
      const b = samples[Math.min(count - 1, idx + 1)];
      out.x = a.x + (b.x - a.x) * frac;
      out.y = a.y + (b.y - a.y) * frac;
      let tx = a.tx + (b.tx - a.tx) * frac;
      let ty = a.ty + (b.ty - a.ty) * frac;
      const len = Math.hypot(tx, ty) || 1;
      tx /= len;
      ty /= len;
      out.tx = tx;
      out.ty = ty;
      out.nx = -ty;
      out.ny = tx;
      out.distFromExit = distFromExit;
    },
  };
}
