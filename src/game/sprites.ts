import {VEHICLE_COLORS} from '../config/constants';
import type {ColorId, ColorSwatch} from '../types/game';

export type ReactionKind = 'happy' | 'worried' | 'crying';
export type VehicleView = 'up' | 'down' | 'side';

// Uniform oversampled sprite geometry constants (2x logical size, zero shadowBlur).
export const VEHICLE_SPRITE_DIM = {
  PAD: 18,
  BODY_W: 86,
  lenPx: (length: 2 | 3 | 4): number => (length === 2 ? 178 : length === 3 ? 270 : 362),
} as const;

export const ARROW_SPRITE_DIM = {
  W: 54,
  H: 112,
} as const;

function roundRect(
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

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Offscreen 2D sprite context unavailable');
  return [c, ctx];
}

function drawSoftShadowRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  ox: number,
  oy: number,
  alphaScale = 1,
): void {
  // 4 layered translucent rounded rects simulate a smooth ~6px blurred contact shadow without shadowBlur
  const layers = [
    {spread: 8, a: 0.045, dx: ox + 2, dy: oy + 3},
    {spread: 5, a: 0.06, dx: ox + 1.2, dy: oy + 2},
    {spread: 2.5, a: 0.075, dx: ox + 0.5, dy: oy + 1},
    {spread: 0.5, a: 0.085, dx: ox, dy: oy},
  ];
  for (const l of layers) {
    ctx.fillStyle = `rgba(14, 24, 44, ${(l.a * alphaScale).toFixed(3)})`;
    roundRect(ctx, x - l.spread + l.dx, y - l.spread + l.dy, w + l.spread * 2, h + l.spread * 2, r + l.spread * 0.7);
    ctx.fill();
  }
}

function drawGlassSheen(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  alpha = 0.24,
): void {
  ctx.fillStyle = `rgba(195, 242, 255, ${alpha})`;
  ctx.beginPath();
  ctx.moveTo(x + w * 0.14, y - 2);
  ctx.lineTo(x + w * 0.36, y - 2);
  ctx.lineTo(x + w * 0.12, y + h + 2);
  ctx.lineTo(x - w * 0.08, y + h + 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = `rgba(195, 242, 255, ${alpha * 0.55})`;
  ctx.beginPath();
  ctx.moveTo(x + w * 0.44, y - 2);
  ctx.lineTo(x + w * 0.54, y - 2);
  ctx.lineTo(x + w * 0.3, y + h + 2);
  ctx.lineTo(x + w * 0.2, y + h + 2);
  ctx.closePath();
  ctx.fill();
}

function drawSideWheel(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  // Subtle dark wheel-well arch behind tire
  ctx.fillStyle = 'rgba(12, 18, 28, 0.72)';
  ctx.beginPath();
  ctx.arc(cx, cy - 1, r + 2.4, Math.PI, 0);
  ctx.closePath();
  ctx.fill();

  // Tire rubber with soft sheen
  const tg = ctx.createRadialGradient(cx - r * 0.28, cy - r * 0.32, r * 0.1, cx, cy, r);
  tg.addColorStop(0, '#4A5568');
  tg.addColorStop(0.55, '#1F2733');
  tg.addColorStop(1, '#0F141C');
  ctx.fillStyle = tg;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // Metallic grey hubcap
  const hg = ctx.createRadialGradient(cx - r * 0.18, cy - r * 0.2, 1, cx, cy, r * 0.52);
  hg.addColorStop(0, '#E2E8F2');
  hg.addColorStop(0.65, '#9AA6BA');
  hg.addColorStop(1, '#5D687A');
  ctx.fillStyle = hg;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.48, 0, Math.PI * 2);
  ctx.fill();

  // Center lug cap
  ctx.fillStyle = '#3B4554';
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.16, 0, Math.PI * 2);
  ctx.fill();
}

function bakePassengerSprite(swatch: ColorSwatch): HTMLCanvasElement {
  // High-res glossy 3D toy figure seen from ~45 deg above-front (no harsh black outlines).
  // Stamped at ~48x57 logical px -> head diameter ~34px, shoulder/arm width ~42px.
  const W = 88;
  const H = 104;
  const [c, ctx] = makeCanvas(W, H);
  const cx = W * 0.5;

  // 1. Soft layered ground contact shadow under feet
  ctx.fillStyle = 'rgba(12, 20, 36, 0.14)';
  ctx.beginPath();
  ctx.ellipse(cx + 2, 91, 26, 9.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(12, 20, 36, 0.22)';
  ctx.beginPath();
  ctx.ellipse(cx + 1, 90, 19, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // 2. Two cute stubby rounded feet / legs peeking from below torso
  for (const [lx, ly, tilt] of [
    [cx - 9.5, 81.5, 0.14],
    [cx + 9.5, 81.5, -0.14],
  ] as const) {
    const lg = ctx.createLinearGradient(lx - 6, ly - 10, lx + 6, ly + 10);
    lg.addColorStop(0, swatch.base);
    lg.addColorStop(1, swatch.dark);
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.ellipse(lx, ly, 8.6, 12, tilt, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.globalAlpha = 0.2;
    ctx.strokeStyle = swatch.rim;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();
  }

  // 3. Soft rounded stubby arms resting slightly outward
  for (const [ax, ay, tilt] of [
    [cx - 26, 62, 0.3],
    [cx + 26, 62, -0.3],
  ] as const) {
    const ag = ctx.createRadialGradient(ax - 3, ay - 6, 2, ax, ay + 2, 16);
    ag.addColorStop(0, swatch.light);
    ag.addColorStop(0.5, swatch.base);
    ag.addColorStop(1, swatch.dark);
    ctx.fillStyle = ag;
    ctx.beginPath();
    ctx.ellipse(ax, ay, 8.8, 14.5, tilt, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.globalAlpha = 0.28;
    ctx.strokeStyle = swatch.rim;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }

  // 4. Plump rounded torso / shoulders
  const bodyGrad = ctx.createRadialGradient(cx - 8, 52, 4, cx, 66, 30);
  bodyGrad.addColorStop(0, swatch.light);
  bodyGrad.addColorStop(0.45, swatch.base);
  bodyGrad.addColorStop(0.88, swatch.dark);
  bodyGrad.addColorStop(1, swatch.rim);
  ctx.fillStyle = bodyGrad;
  roundRect(ctx, cx - 23.5, 45, 47, 37, 19);
  ctx.fill();
  ctx.save();
  ctx.globalAlpha = 0.3;
  ctx.strokeStyle = swatch.rim;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.restore();

  // Ambient occlusion shadow tucked under chin onto upper chest
  ctx.fillStyle = 'rgba(18, 16, 30, 0.22)';
  ctx.beginPath();
  ctx.ellipse(cx, 62, 22, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // 5. Soft velvety-glossy spherical head (dominant in dense overhead-45 crowd)
  const headY = 34;
  const headR = 31.2;
  const headGrad = ctx.createRadialGradient(cx - 10, headY - 12, 3, cx + 1, headY + 4, headR * 1.18);
  headGrad.addColorStop(0, '#FFFFFF');
  headGrad.addColorStop(0.24, swatch.light);
  headGrad.addColorStop(0.62, swatch.base);
  headGrad.addColorStop(0.94, swatch.dark);
  headGrad.addColorStop(1, swatch.dark);
  ctx.fillStyle = headGrad;
  ctx.beginPath();
  ctx.arc(cx, headY, headR, 0, Math.PI * 2);
  ctx.fill();

  // Soft glossy white specular spot on top-left crown
  ctx.fillStyle = 'rgba(255, 255, 255, 0.44)';
  ctx.beginPath();
  ctx.ellipse(cx - 9.5, headY - 12.5, 10.5, 6.2, -0.52, 0, Math.PI * 2);
  ctx.fill();

  // Subtle bounced-light crescent at lower-right edge for plush 3D toy roundness
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.beginPath();
  ctx.ellipse(cx + 11.5, headY + 13.5, 9.5, 4.4, -0.62, 0, Math.PI * 2);
  ctx.fill();

  // Whisper-thin darker-shade rim so neighboring same-color heads read crisply without black outlines
  ctx.save();
  ctx.globalAlpha = 0.24;
  ctx.strokeStyle = swatch.rim;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(cx, headY, headR - 0.8, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  return c;
}

function bakeVerticalVehicle(
  swatch: ColorSwatch,
  length: 2 | 3 | 4,
  facing: 'up' | 'down',
  bakeShadow: boolean,
): HTMLCanvasElement {
  const pad = VEHICLE_SPRITE_DIM.PAD;
  const bodyW = VEHICLE_SPRITE_DIM.BODY_W;
  const bodyH = VEHICLE_SPRITE_DIM.lenPx(length);
  const W = bodyW + pad * 2;
  const H = bodyH + pad * 2;
  const [c, ctx] = makeCanvas(W, H);

  const bx = pad;
  const by = pad;
  const isCar = length === 2;
  const isDown = facing === 'down';
  const rad = isCar ? 24 : 18;

  // 1. Pre-baked soft contact shadow (offset +3, +5 in 1x -> +6, +10 in 2x)
  if (bakeShadow) {
    drawSoftShadowRect(ctx, bx, by + 2, bodyW, bodyH - 2, rad, 5, 8, 1);
  }

  // 2. Subtle tucked black tires at sides
  const wheelW = 7;
  const wheelH = isCar ? 26 : 28;
  const wheelYs =
    length === 4
      ? [by + 28, by + bodyH * 0.5 - wheelH * 0.5, by + bodyH - 28 - wheelH]
      : [by + 26, by + bodyH - 26 - wheelH];
  for (const wy of wheelYs) {
    for (const wx of [bx - 2.6, bx + bodyW - wheelW + 2.6]) {
      ctx.fillStyle = '#1E2633';
      roundRect(ctx, wx, wy, wheelW, wheelH, 3.2);
      ctx.fill();
    }
  }

  // 3. Cute tiny side mirrors near the windshield
  const mirrorY = isDown ? by + bodyH - (isCar ? 48 : 40) : by + (isCar ? 38 : 30);
  ctx.fillStyle = swatch.dark;
  roundRect(ctx, bx - 5.5, mirrorY, 8, 11, 3.5);
  ctx.fill();
  roundRect(ctx, bx + bodyW - 2.5, mirrorY, 8, 11, 3.5);
  ctx.fill();

  // 4. Lower 2.5D vertical face extrusion (visible at bottom edge +Y in both views!)
  const extrudeH = 12;
  const extGrad = ctx.createLinearGradient(bx, by + bodyH - extrudeH, bx, by + bodyH + 4);
  extGrad.addColorStop(0, swatch.dark);
  extGrad.addColorStop(1, swatch.rim);
  ctx.fillStyle = extGrad;
  roundRect(ctx, bx + 1, by + 6, bodyW - 2, bodyH - 2, rad);
  ctx.fill();

  // 5. Main glossy rounded chassis body
  const chassisH = bodyH - 6;
  const bodyGrad = ctx.createLinearGradient(bx, by, bx + bodyW, by + chassisH * 0.16);
  bodyGrad.addColorStop(0, swatch.light);
  bodyGrad.addColorStop(0.22, swatch.base);
  bodyGrad.addColorStop(0.8, swatch.base);
  bodyGrad.addColorStop(1, swatch.dark);
  ctx.fillStyle = bodyGrad;
  roundRect(ctx, bx, by, bodyW, chassisH, rad);
  ctx.fill();

  // Vertical soft directional lighting (brighter top, richer lower edge)
  const vLight = ctx.createLinearGradient(0, by, 0, by + chassisH);
  vLight.addColorStop(0, 'rgba(255, 255, 255, 0.24)');
  vLight.addColorStop(0.16, 'rgba(255, 255, 255, 0)');
  vLight.addColorStop(0.82, 'rgba(0, 0, 0, 0)');
  vLight.addColorStop(1, 'rgba(0, 0, 0, 0.14)');
  ctx.fillStyle = vLight;
  roundRect(ctx, bx, by, bodyW, chassisH, rad);
  ctx.fill();

  // Helper for curved dark teal windshield / rear glass
  const drawWindow = (x: number, y: number, w: number, h: number, r: number, sheenAlpha: number) => {
    const wg = ctx.createLinearGradient(x, y, x + w * 0.4, y + h);
    wg.addColorStop(0, '#276B7E');
    wg.addColorStop(0.5, '#174958');
    wg.addColorStop(1, '#0E2E38');
    ctx.fillStyle = wg;
    roundRect(ctx, x, y, w, h, r);
    ctx.fill();
    ctx.save();
    roundRect(ctx, x, y, w, h, r);
    ctx.clip();
    drawGlassSheen(ctx, x, y, w, h, sheenAlpha);
    ctx.restore();
    // Thin soft glass seal rim
    ctx.strokeStyle = 'rgba(10, 32, 40, 0.55)';
    ctx.lineWidth = 1.6;
    roundRect(ctx, x, y, w, h, r);
    ctx.stroke();
  };

  if (isCar) {
    // Sleek stepped 2-cell sedan/hatchback
    const frontAtBot = isDown;
    const topGlassY = frontAtBot ? by + 18 : by + 26;
    const topGlassH = frontAtBot ? 18 : 26;
    const botGlassY = frontAtBot ? by + chassisH - 52 : by + chassisH - 36;
    const botGlassH = frontAtBot ? 28 : 18;
    const roofTop = topGlassY + topGlassH + 5;
    const roofBot = botGlassY - 5;
    const roofH = Math.max(40, roofBot - roofTop);

    // Subtle hood/trunk contour creases
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    if (frontAtBot) {
      roundRect(ctx, bx + 16, by + chassisH - 22, bodyW - 32, 12, 6);
    } else {
      roundRect(ctx, bx + 16, by + 8, bodyW - 32, 14, 6);
    }
    ctx.fill();

    // Top & bottom windows
    drawWindow(bx + 12, topGlassY, bodyW - 24, topGlassH, 9, frontAtBot ? 0.16 : 0.3);
    drawWindow(bx + 10, botGlassY, bodyW - 20, botGlassH, 10, frontAtBot ? 0.32 : 0.18);

    // Soft subtle side window slivers
    const segGap = 6;
    const segH = (roofH - segGap) * 0.5;
    ctx.save();
    ctx.globalAlpha = 0.72;
    ctx.fillStyle = '#205666';
    for (let i = 0; i < 2; i++) {
      const sy = roofTop + i * (segH + segGap);
      roundRect(ctx, bx + 5, sy, 5, segH, 2.2);
      ctx.fill();
      roundRect(ctx, bx + bodyW - 10, sy, 5, segH, 2.2);
      ctx.fill();
    }
    ctx.restore();

    // Raised stepped glossy cabin roof (even bright silky top matching reference)
    const rx = bx + 13;
    const rw = bodyW - 26;
    const rg = ctx.createLinearGradient(rx, roofTop, rx, roofBot);
    rg.addColorStop(0, swatch.light);
    rg.addColorStop(0.35, swatch.base);
    rg.addColorStop(1, swatch.base);
    ctx.fillStyle = rg;
    roundRect(ctx, rx, roofTop, rw, roofH, 13);
    ctx.fill();

    // Soft top sheen & crisp subtle bevel
    ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
    roundRect(ctx, rx + 5, roofTop + 4, rw - 10, 14, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.lineWidth = 1.6;
    roundRect(ctx, rx + 1, roofTop + 1, rw - 2, roofH - 2, 12);
    ctx.stroke();

    // Headlights & taillights + softer lower bumper fascia
    if (frontAtBot) {
      // Rear ruby taillights at top
      ctx.fillStyle = '#FF424E';
      roundRect(ctx, bx + 12, by + 4, 16, 6, 3);
      ctx.fill();
      roundRect(ctx, bx + bodyW - 28, by + 4, 16, 6, 3);
      ctx.fill();
      // Front face on lower extrusion: softer slate grille, bright headlights, pale bumper
      ctx.fillStyle = '#334054';
      roundRect(ctx, bx + 30, by + chassisH - 6.5, bodyW - 60, 6.5, 3);
      ctx.fill();
      ctx.fillStyle = '#FFF9D6';
      roundRect(ctx, bx + 10, by + chassisH - 8, 15, 7, 3.5);
      ctx.fill();
      roundRect(ctx, bx + bodyW - 25, by + chassisH - 8, 15, 7, 3.5);
      ctx.fill();
      ctx.fillStyle = 'rgba(235, 242, 252, 0.55)';
      roundRect(ctx, bx + 22, by + bodyH - 3.5, bodyW - 44, 4, 2);
      ctx.fill();
    } else {
      // Front headlights at top
      ctx.fillStyle = '#FFF9D6';
      roundRect(ctx, bx + 11, by + 3.5, 16, 6.5, 3);
      ctx.fill();
      roundRect(ctx, bx + bodyW - 27, by + 3.5, 16, 6.5, 3);
      ctx.fill();
      // Rear face on lower extrusion: taillights, small license plate, bumper
      ctx.fillStyle = '#FF3542';
      roundRect(ctx, bx + 10, by + chassisH - 8, 16, 7, 3);
      ctx.fill();
      roundRect(ctx, bx + bodyW - 26, by + chassisH - 8, 16, 7, 3);
      ctx.fill();
      ctx.fillStyle = '#E8EEF5';
      roundRect(ctx, bx + 33, by + chassisH - 6.5, bodyW - 66, 6, 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(30, 42, 62, 0.35)';
      roundRect(ctx, bx + 18, by + bodyH - 3.5, bodyW - 36, 4, 2);
      ctx.fill();
    }
  } else {
    // Boxy flat-roof 3-cell (or 4-cell) bus
    const frontAtBot = isDown;
    const topGlassY = frontAtBot ? by + 10 : by + 12;
    const topGlassH = frontAtBot ? 14 : 24;
    const botGlassY = frontAtBot ? by + chassisH - 38 : by + chassisH - 25;
    const botGlassH = frontAtBot ? 26 : 14;
    const roofTop = topGlassY + topGlassH + 6;
    const roofBot = botGlassY - 6;
    const roofH = roofBot - roofTop;

    drawWindow(bx + 10, topGlassY, bodyW - 20, topGlassH, 8, frontAtBot ? 0.14 : 0.3);
    drawWindow(bx + 9, botGlassY, bodyW - 18, botGlassH, 8, frontAtBot ? 0.32 : 0.16);

    // Subtle side window strips along left & right roof edges
    const segCount = length === 4 ? 5 : 4;
    const segGap = 6;
    const segH = (roofH - segGap * (segCount - 1)) / segCount;
    ctx.save();
    ctx.globalAlpha = 0.7;
    ctx.fillStyle = '#205666';
    for (let i = 0; i < segCount; i++) {
      const sy = roofTop + i * (segH + segGap);
      roundRect(ctx, bx + 4.5, sy, 4.8, segH, 2.2);
      ctx.fill();
      roundRect(ctx, bx + bodyW - 9.3, sy, 4.8, segH, 2.2);
      ctx.fill();
    }
    ctx.restore();

    // Crisp raised boxy glossy roof panel (bright even silky finish)
    const rx = bx + 11.5;
    const rw = bodyW - 23;
    const rg = ctx.createLinearGradient(rx, roofTop, rx, roofBot);
    rg.addColorStop(0, swatch.light);
    rg.addColorStop(0.28, swatch.base);
    rg.addColorStop(1, swatch.base);
    ctx.fillStyle = rg;
    roundRect(ctx, rx, roofTop, rw, roofH, 10);
    ctx.fill();

    // Subtle embossed roof AC hatches / vents
    const hatchYs =
      length === 4 ? [roofTop + 16, roofTop + roofH * 0.5 - 12, roofBot - 36] : [roofTop + 16, roofBot - 36];
    for (const hy of hatchYs) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
      roundRect(ctx, rx + 11, hy, rw - 22, 19, 5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(20, 30, 48, 0.14)';
      ctx.lineWidth = 1.6;
      roundRect(ctx, rx + 11, hy, rw - 22, 19, 5);
      ctx.stroke();
    }

    // Subtle glossy roof edge highlight
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.lineWidth = 1.6;
    roundRect(ctx, rx + 1, roofTop + 1, rw - 2, roofH - 2, 9);
    ctx.stroke();

    // Front/rear lights & lower bumper fascia
    if (frontAtBot) {
      ctx.fillStyle = '#FF3844';
      roundRect(ctx, bx + 11, by + 3, 15, 5, 2.5);
      ctx.fill();
      roundRect(ctx, bx + bodyW - 26, by + 3, 15, 5, 2.5);
      ctx.fill();

      ctx.fillStyle = '#222B3A';
      roundRect(ctx, bx + 28, by + chassisH - 7, bodyW - 56, 7.5, 2.5);
      ctx.fill();
      ctx.fillStyle = '#FFF9D6';
      roundRect(ctx, bx + 10, by + chassisH - 8, 14, 7, 3);
      ctx.fill();
      roundRect(ctx, bx + bodyW - 24, by + chassisH - 8, 14, 7, 3);
      ctx.fill();
      ctx.fillStyle = 'rgba(220, 230, 245, 0.5)';
      roundRect(ctx, bx + 14, by + bodyH - 3.5, bodyW - 28, 4, 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#FFF9D6';
      roundRect(ctx, bx + 11, by + 3, 15, 5.5, 2.5);
      ctx.fill();
      roundRect(ctx, bx + bodyW - 26, by + 3, 15, 5.5, 2.5);
      ctx.fill();

      ctx.fillStyle = '#FF3542';
      roundRect(ctx, bx + 10, by + chassisH - 8, 15, 6.5, 2.5);
      ctx.fill();
      roundRect(ctx, bx + bodyW - 25, by + chassisH - 8, 15, 6.5, 2.5);
      ctx.fill();
      ctx.fillStyle = '#E8EEF5';
      roundRect(ctx, bx + 33, by + chassisH - 6.5, bodyW - 66, 5.5, 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(30, 42, 62, 0.35)';
      roundRect(ctx, bx + 14, by + bodyH - 3.5, bodyW - 28, 4, 2);
      ctx.fill();
    }
  }

  // 6. Subtle darker-shade outer seam rim (NO harsh black outline!)
  ctx.save();
  ctx.globalAlpha = 0.26;
  ctx.strokeStyle = swatch.rim;
  ctx.lineWidth = 1.8;
  roundRect(ctx, bx + 0.8, by + 0.8, bodyW - 1.6, bodyH + 2.4, rad);
  ctx.stroke();
  ctx.restore();

  return c;
}

function bakeSideVehicle(swatch: ColorSwatch, length: 2 | 3 | 4): HTMLCanvasElement {
  // High-angle ~55-deg top-down 3/4 horizontal vehicle facing RIGHT (+X).
  // Bright flat glossy roof dominates top ~62% of height; compact shaded side panel + tucked wheels
  // fill bottom ~32% so horizontal vehicles match the vertical vehicles' camera pitch seamlessly.
  // Purely vertical lighting keeps left-flipping 100% consistent.
  const pad = VEHICLE_SPRITE_DIM.PAD;
  const bodyW = VEHICLE_SPRITE_DIM.lenPx(length);
  const bodyH = VEHICLE_SPRITE_DIM.BODY_W;
  const W = bodyW + pad * 2;
  const H = bodyH + pad * 2;
  const [c, ctx] = makeCanvas(W, H);

  const bx = pad;
  const by = pad;
  const isCar = length === 2;
  const rad = isCar ? 20 : 15;
  const skirtBottom = by + bodyH - 5;

  // 1. Pre-baked soft contact shadow (offset downward)
  drawSoftShadowRect(ctx, bx + 1, by + 6, bodyW - 2, bodyH - 6, rad, 0, 8, 1.0);

  // 2. Lower 3D shaded side wall & outer silhouette (bottom ~32% exposed below roof)
  const topY = by + (isCar ? 4 : 2);
  const sideGrad = ctx.createLinearGradient(0, by + 44, 0, skirtBottom);
  sideGrad.addColorStop(0, swatch.base);
  sideGrad.addColorStop(0.55, swatch.dark);
  sideGrad.addColorStop(1, swatch.rim);
  ctx.fillStyle = sideGrad;
  roundRect(ctx, bx, topY + 6, bodyW, skirtBottom - (topY + 6), rad);
  ctx.fill();

  if (isCar) {
    // High-angle 3/4 2-cell toy sedan: bright trunk (left), large flat-glossy cabin roof (center),
    // rounded bright hood (right), sloped dark-teal windshields, sleek side panes & compact wheels.
    const deckH = 54;
    const deckGrad = ctx.createLinearGradient(0, topY, 0, topY + deckH);
    deckGrad.addColorStop(0, swatch.light);
    deckGrad.addColorStop(0.32, swatch.base);
    deckGrad.addColorStop(0.88, swatch.base);
    deckGrad.addColorStop(1, swatch.dark);
    ctx.fillStyle = deckGrad;
    roundRect(ctx, bx, topY, bodyW, deckH, 20);
    ctx.fill();

    // Subtle glossy hood highlight (right) & trunk sheen (left)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    roundRect(ctx, bx + bodyW - 34, topY + 8, 22, 34, 8);
    ctx.fill();
    roundRect(ctx, bx + 10, topY + 10, 16, 30, 7);
    ctx.fill();

    // Raised trapezoidal glass greenhouse (top-down wrap: rear window + front windshield + side strip)
    const roofX = bx + 44;
    const roofW = bodyW - 96; // 82px wide bright roof for crisp arrow
    const roofY = topY + 4;
    const roofH = 40;

    // Front-right sloped windshield (trapezoid wrapping from roof right edge down onto hood)
    const fwGrad = ctx.createLinearGradient(roofX + roofW, roofY, roofX + roofW + 24, roofY + roofH + 10);
    fwGrad.addColorStop(0, '#2B748A');
    fwGrad.addColorStop(0.55, '#174857');
    fwGrad.addColorStop(1, '#0F303B');
    ctx.fillStyle = fwGrad;
    ctx.beginPath();
    ctx.moveTo(roofX + roofW - 2, roofY + 3);
    ctx.lineTo(roofX + roofW + 20, roofY + 7);
    ctx.quadraticCurveTo(roofX + roofW + 26, roofY + roofH * 0.55, roofX + roofW + 19, roofY + roofH + 10);
    ctx.lineTo(roofX + roofW - 4, roofY + roofH + 4);
    ctx.closePath();
    ctx.fill();
    ctx.save();
    ctx.clip();
    drawGlassSheen(ctx, roofX + roofW - 2, roofY, 28, roofH + 12, 0.28);
    ctx.restore();

    // Rear-left sloped window
    const rwGrad = ctx.createLinearGradient(roofX - 18, roofY, roofX, roofY + roofH);
    rwGrad.addColorStop(0, '#1B5263');
    rwGrad.addColorStop(1, '#0F303B');
    ctx.fillStyle = rwGrad;
    ctx.beginPath();
    ctx.moveTo(roofX + 2, roofY + 4);
    ctx.lineTo(roofX - 16, roofY + 9);
    ctx.quadraticCurveTo(roofX - 20, roofY + roofH * 0.55, roofX - 15, roofY + roofH + 9);
    ctx.lineTo(roofX + 4, roofY + roofH + 4);
    ctx.closePath();
    ctx.fill();

    // Far-top subtle side window sliver (gives full 3D cabin thickness)
    ctx.fillStyle = 'rgba(20, 62, 74, 0.65)';
    roundRect(ctx, roofX + 8, roofY - 1.5, roofW - 16, 4.5, 2);
    ctx.fill();

    // Near-bottom compact dark-teal side windows split by body-color B-pillar
    const swY = roofY + roofH + 2;
    const swH = 12.5;
    const swGrad = ctx.createLinearGradient(0, swY, 0, swY + swH);
    swGrad.addColorStop(0, '#24667A');
    swGrad.addColorStop(1, '#0E2E38');
    ctx.fillStyle = swGrad;
    ctx.beginPath();
    ctx.moveTo(roofX - 10, swY + swH);
    ctx.lineTo(roofX + 2, swY);
    ctx.lineTo(roofX + roofW - 2, swY);
    ctx.lineTo(roofX + roofW + 12, swY + swH);
    ctx.closePath();
    ctx.fill();
    ctx.save();
    ctx.clip();
    drawGlassSheen(ctx, roofX - 10, swY, roofW + 22, swH, 0.22);
    ctx.restore();
    // Body-colored B-pillar
    ctx.fillStyle = swatch.base;
    ctx.fillRect(roofX + roofW * 0.48 - 3, swY - 1, 6, swH + 2);

    // Large bright silky-glossy cabin roof centered between windshields
    const rg = ctx.createLinearGradient(0, roofY, 0, roofY + roofH);
    rg.addColorStop(0, swatch.light);
    rg.addColorStop(0.32, swatch.base);
    rg.addColorStop(1, swatch.base);
    ctx.fillStyle = rg;
    roundRect(ctx, roofX, roofY, roofW, roofH, 12);
    ctx.fill();

    // Top roof specular sheen & soft edge bevel
    ctx.fillStyle = 'rgba(255, 255, 255, 0.26)';
    roundRect(ctx, roofX + 8, roofY + 4, roofW - 16, 10, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.44)';
    ctx.lineWidth = 1.6;
    roundRect(ctx, roofX + 1, roofY + 1, roofW - 2, roofH - 2, 11);
    ctx.stroke();

    // Subtle tiny side mirror nub
    ctx.fillStyle = swatch.dark;
    roundRect(ctx, roofX + roofW + 8, swY + 4, 8, 6, 2.5);
    ctx.fill();

    // Subtle beltline sheen crease on lower side panel
    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.fillRect(bx + 18, swY + swH + 3, bodyW - 36, 2);

    // Warm headlight (front-right) & ruby taillight (rear-left) + subtle bumpers
    ctx.fillStyle = '#FFF9D6';
    roundRect(ctx, bx + bodyW - 10, topY + 26, 8, 12, 3.5);
    ctx.fill();
    roundRect(ctx, bx + bodyW - 9, topY + 52, 7.5, 9, 3);
    ctx.fill();
    ctx.fillStyle = '#FF3D49';
    roundRect(ctx, bx + 2, topY + 30, 7, 11, 3);
    ctx.fill();
    roundRect(ctx, bx + 2, topY + 52, 7, 9, 3);
    ctx.fill();

    ctx.fillStyle = '#334054';
    roundRect(ctx, bx + bodyW - 5.5, skirtBottom - 10, 7, 8, 3);
    ctx.fill();
    roundRect(ctx, bx - 1.5, skirtBottom - 10, 7, 8, 3);
    ctx.fill();

    // 2 crisp compact wheels tucked neatly under the bottom skirt
    drawSideWheel(ctx, bx + 38, skirtBottom - 1, 10.5);
    drawSideWheel(ctx, bx + bodyW - 38, skirtBottom - 1, 10.5);
  } else {
    // High-angle 3/4 3-cell (or 4-cell) boxy toy bus: huge bright glossy roof (~62% height),
    // compact shaded side wall (~32% height) with neat row of small side windows & tucked wheels.
    const roofH = 52;
    const roofGrad = ctx.createLinearGradient(0, topY, 0, topY + roofH);
    roofGrad.addColorStop(0, swatch.light);
    roofGrad.addColorStop(0.28, swatch.base);
    roofGrad.addColorStop(0.92, swatch.base);
    roofGrad.addColorStop(1, swatch.dark);
    ctx.fillStyle = roofGrad;
    roundRect(ctx, bx, topY, bodyW, roofH, 15);
    ctx.fill();

    // Narrow curved front-right windshield visible along the front nose edge
    const fx = bx + bodyW - 15;
    const fg = ctx.createLinearGradient(fx, topY + 5, fx + 13, topY + roofH + 14);
    fg.addColorStop(0, '#2B748A');
    fg.addColorStop(0.55, '#174857');
    fg.addColorStop(1, '#0F303B');
    ctx.fillStyle = fg;
    roundRect(ctx, fx, topY + 6, 12.5, roofH - 12, 4.5);
    ctx.fill();
    ctx.save();
    roundRect(ctx, fx, topY + 6, 12.5, roofH - 12, 4.5);
    ctx.clip();
    drawGlassSheen(ctx, fx, topY + 6, 12.5, roofH - 12, 0.28);
    ctx.restore();

    // Subtle narrow rear-left window strip
    ctx.fillStyle = 'rgba(20, 62, 74, 0.72)';
    roundRect(ctx, bx + 3, topY + 9, 6.5, roofH - 18, 3);
    ctx.fill();

    // Large smooth bright inner roof cap
    const rx = bx + 13;
    const rw = bodyW - 31;
    const ry = topY + 4;
    const rh = roofH - 8;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    roundRect(ctx, rx, ry, rw, rh, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.lineWidth = 1.6;
    roundRect(ctx, rx + 0.8, ry + 0.8, rw - 1.6, rh - 1.6, 9);
    ctx.stroke();

    // Subtle embossed roof AC hatches near ends (keeping center clear for the white arrow)
    const hatchXs =
      length === 4 ? [rx + 16, rx + rw * 0.5 - 12, rx + rw - 40] : [rx + 16, rx + rw - 40];
    for (const hx of hatchXs) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      roundRect(ctx, hx, ry + 8, 22, rh - 16, 4.5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(18, 28, 46, 0.12)';
      ctx.lineWidth = 1.4;
      roundRect(ctx, hx, ry + 8, 22, rh - 16, 4.5);
      ctx.stroke();
    }

    // Sleek compact row of dark-teal side windows along the lower exposed side wall
    const winCount = length === 4 ? 6 : 4;
    const winStartX = bx + 16;
    const winTotalW = bodyW - 38;
    const winGap = 6;
    const winW = (winTotalW - winGap * (winCount - 1)) / winCount;
    const winY = topY + roofH + 2.5;
    const winH = 11.5;
    for (let i = 0; i < winCount; i++) {
      const wx = winStartX + i * (winW + winGap);
      const wg = ctx.createLinearGradient(wx, winY, wx, winY + winH);
      wg.addColorStop(0, '#24667A');
      wg.addColorStop(1, '#0F323D');
      ctx.fillStyle = wg;
      roundRect(ctx, wx, winY, winW, winH, 3);
      ctx.fill();
      ctx.save();
      roundRect(ctx, wx, winY, winW, winH, 3);
      ctx.clip();
      drawGlassSheen(ctx, wx, winY, winW, winH, 0.2);
      ctx.restore();
    }

    // Front-right corner door pane
    ctx.fillStyle = '#143E4C';
    roundRect(ctx, bx + bodyW - 18, winY, 13, winH + 1.5, 3);
    ctx.fill();

    // Subtle crisp bright beltline stripe below side windows
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.fillRect(bx + 12, winY + winH + 2.5, bodyW - 24, 1.8);

    // Compact headlight/taillight + bumpers
    ctx.fillStyle = '#FFF9D6';
    roundRect(ctx, bx + bodyW - 8, winY + winH + 3, 6.5, 6.5, 2.5);
    ctx.fill();
    ctx.fillStyle = '#FF3D49';
    roundRect(ctx, bx + 2, winY + 2, 6, 9, 2.5);
    ctx.fill();
    ctx.fillStyle = '#334054';
    roundRect(ctx, bx + bodyW - 5, skirtBottom - 8, 6.5, 7, 2.5);
    ctx.fill();
    roundRect(ctx, bx - 1.5, skirtBottom - 8, 6.5, 7, 2.5);
    ctx.fill();

    // Compact round dark wheels with metallic grey hubcaps tucked under bottom skirt
    const wheelXs =
      length === 4 ? [bx + 54, bx + bodyW * 0.5, bx + bodyW - 54] : [bx + 48, bx + bodyW - 48];
    for (const wx of wheelXs) {
      drawSideWheel(ctx, wx, skirtBottom - 1, 9.8);
    }
  }

  // Whisper-thin darker-shade outer rim (NO harsh black outline!)
  ctx.save();
  ctx.globalAlpha = 0.26;
  ctx.strokeStyle = swatch.rim;
  ctx.lineWidth = 1.8;
  roundRect(ctx, bx + 0.8, topY + 0.8, bodyW - 1.6, skirtBottom - topY - 1, rad);
  ctx.stroke();
  ctx.restore();

  return c;
}

function bakeArrowSprite(isRed: boolean): HTMLCanvasElement {
  // Sleek slim crisp arrow pointing UP (-Y), ~1:2.1 aspect, soft thin grey edge.
  const {W, H} = ARROW_SPRITE_DIM;
  const [c, ctx] = makeCanvas(W, H);
  const cx = W * 0.5;
  const cy = H * 0.5;

  const drawShape = (oy: number) => {
    ctx.beginPath();
    ctx.moveTo(cx, cy - 43 + oy);
    ctx.lineTo(cx + 21, cy - 10 + oy);
    ctx.lineTo(cx + 8.6, cy - 10 + oy);
    ctx.lineTo(cx + 8.6, cy + 41 + oy);
    ctx.lineTo(cx - 8.6, cy + 41 + oy);
    ctx.lineTo(cx - 8.6, cy - 10 + oy);
    ctx.lineTo(cx - 21, cy - 10 + oy);
    ctx.closePath();
  };

  // Delicate soft drop shadow underneath
  ctx.fillStyle = isRed ? 'rgba(95, 0, 10, 0.42)' : 'rgba(20, 32, 54, 0.24)';
  ctx.lineJoin = 'round';
  drawShape(3);
  ctx.fill();

  // Crisp bold white fill + thin soft grey edge
  ctx.fillStyle = isRed ? '#FF2B3A' : '#FFFFFF';
  ctx.strokeStyle = isRed ? '#FFFFFF' : 'rgba(42, 56, 78, 0.5)';
  ctx.lineWidth = isRed ? 3.8 : 3;
  ctx.lineJoin = 'round';
  drawShape(0);
  ctx.fill();
  ctx.stroke();

  return c;
}

function bakeEmojiSprite(kind: ReactionKind): HTMLCanvasElement {
  const S = 64;
  const [c, ctx] = makeCanvas(S, S);
  const cx = S * 0.5;
  const cy = S * 0.5;
  const r = 24;

  ctx.fillStyle = 'rgba(16, 30, 56, 0.24)';
  ctx.beginPath();
  ctx.arc(cx, cy + 4, r, 0, Math.PI * 2);
  ctx.fill();

  const g = ctx.createRadialGradient(cx - 8, cy - 9, 3, cx, cy + 2, r * 1.1);
  g.addColorStop(0, '#FFF29C');
  g.addColorStop(0.55, '#FFD21F');
  g.addColorStop(1, '#E0A000');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 92, 0, 0.65)';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.beginPath();
  ctx.ellipse(cx - 7, cy - 11, 8, 4.5, -0.45, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#523000';
  ctx.fillStyle = '#523000';
  ctx.lineCap = 'round';
  ctx.lineWidth = 3.2;

  if (kind === 'happy') {
    ctx.fillStyle = 'rgba(255, 95, 130, 0.45)';
    ctx.beginPath();
    ctx.arc(cx - 12, cy + 2, 4.2, 0, Math.PI * 2);
    ctx.arc(cx + 12, cy + 2, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx - 8.5, cy - 4, 4.2, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + 8.5, cy - 4, 4.2, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.fillStyle = '#85281C';
    ctx.beginPath();
    ctx.arc(cx, cy + 3, 10, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (kind === 'worried') {
    ctx.beginPath();
    ctx.arc(cx - 8, cy - 3, 3.2, 0, Math.PI * 2);
    ctx.arc(cx + 8, cy - 3, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(cx - 13, cy - 9);
    ctx.lineTo(cx - 5, cy - 12);
    ctx.moveTo(cx + 13, cy - 9);
    ctx.lineTo(cx + 5, cy - 12);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy + 12, 6.5, Math.PI * 1.2, Math.PI * 1.8);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#47C1FF';
    ctx.beginPath();
    ctx.ellipse(cx - 9, cy + 5, 3, 6.5, 0.15, 0, Math.PI * 2);
    ctx.ellipse(cx + 9, cy + 5, 3, 6.5, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#523000';
    ctx.beginPath();
    ctx.arc(cx - 8.5, cy - 3, 3.2, 0, Math.PI * 2);
    ctx.arc(cx + 8.5, cy - 3, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy + 13, 6.5, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  }

  return c;
}

class SpriteCache {
  private passengers: Array<HTMLCanvasElement | null> = new Array(8).fill(null);
  private vehicles = new Map<string, HTMLCanvasElement>();
  private arrowWhite: HTMLCanvasElement | null = null;
  private arrowRed: HTMLCanvasElement | null = null;
  private emojis = new Map<ReactionKind, HTMLCanvasElement>();
  private warmed = false;

  public warmup(): void {
    if (this.warmed) return;
    this.warmed = true;
    const views: VehicleView[] = ['up', 'down', 'side'];
    for (let i = 0; i < VEHICLE_COLORS.length; i++) {
      this.getPassenger(i as ColorId);
      for (const len of [2, 3, 4] as const) {
        for (const view of views) {
          this.getVehicle(i as ColorId, len, view);
        }
      }
    }
    this.getArrow(false);
    this.getArrow(true);
    this.getEmoji('happy');
    this.getEmoji('worried');
    this.getEmoji('crying');
  }

  public getPassenger(color: ColorId): HTMLCanvasElement {
    let s = this.passengers[color];
    if (!s) {
      s = bakePassengerSprite(VEHICLE_COLORS[color]);
      this.passengers[color] = s;
    }
    return s;
  }

  public getVehicle(
    color: ColorId,
    length: 2 | 3 | 4,
    view: VehicleView = 'up',
    withShadow = true,
  ): HTMLCanvasElement {
    const sh = view === 'up' ? (withShadow ? 1 : 0) : 1;
    const key = `${color}_${length}_${view}_${sh}`;
    let s = this.vehicles.get(key);
    if (!s) {
      const swatch = VEHICLE_COLORS[color];
      s =
        view === 'side'
          ? bakeSideVehicle(swatch, length)
          : bakeVerticalVehicle(swatch, length, view, sh === 1);
      this.vehicles.set(key, s);
    }
    return s;
  }

  public getArrow(red: boolean): HTMLCanvasElement {
    if (red) {
      if (!this.arrowRed) this.arrowRed = bakeArrowSprite(true);
      return this.arrowRed;
    }
    if (!this.arrowWhite) this.arrowWhite = bakeArrowSprite(false);
    return this.arrowWhite;
  }

  public getEmoji(kind: ReactionKind): HTMLCanvasElement {
    let s = this.emojis.get(kind);
    if (!s) {
      s = bakeEmojiSprite(kind);
      this.emojis.set(kind, s);
    }
    return s;
  }
}

export const sprites = new SpriteCache();
