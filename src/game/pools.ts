import type {ColorId} from '../types/game';
import type {ReactionKind} from './sprites';

export type ParticleShape = 'rect' | 'circle' | 'star' | 'smoke' | 'streak';

export interface Particle {
  active: boolean;
  shape: ParticleShape;
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  size: number;
  color: string;
  stroke: boolean;
  rot: number;
  vrot: number;
  life: number;
  maxLife: number;
}

export class ParticlePool {
  public readonly items: Particle[];
  public activeCount = 0;

  constructor(capacity = 440) {
    this.items = new Array(capacity);
    for (let i = 0; i < capacity; i++) {
      this.items[i] = {
        active: false,
        shape: 'circle',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        gravity: 0,
        size: 8,
        color: '#FFFFFF',
        stroke: false,
        rot: 0,
        vrot: 0,
        life: 0,
        maxLife: 1,
      };
    }
  }

  public clear(): void {
    for (let i = 0; i < this.items.length; i++) this.items[i].active = false;
    this.activeCount = 0;
  }

  public spawn(
    shape: ParticleShape,
    x: number,
    y: number,
    vx: number,
    vy: number,
    size: number,
    color: string,
    maxLife: number,
    gravity = 0,
    stroke = false,
    rot?: number,
  ): void {
    for (let i = 0; i < this.items.length; i++) {
      const p = this.items[i];
      if (!p.active) {
        p.active = true;
        p.shape = shape;
        p.x = x;
        p.y = y;
        p.vx = vx;
        p.vy = vy;
        p.gravity = gravity;
        p.size = size;
        p.color = color;
        p.stroke = stroke;
        p.rot = rot ?? Math.random() * Math.PI * 2;
        p.vrot = shape === 'streak' || shape === 'smoke' ? 0 : (Math.random() - 0.5) * 11;
        p.life = 0;
        p.maxLife = maxLife;
        this.activeCount++;
        return;
      }
    }
  }

  public burst(x: number, y: number, colors: readonly string[], count: number, speed = 220): void {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const spd = speed * (0.45 + Math.random() * 0.7);
      const col = colors[i % colors.length];
      this.spawn(
        i % 3 === 0 ? 'star' : i % 2 === 0 ? 'circle' : 'rect',
        x,
        y,
        Math.cos(ang) * spd,
        Math.sin(ang) * spd - 60,
        8 + Math.random() * 8,
        col,
        0.42 + Math.random() * 0.35,
        420,
        true,
      );
    }
  }

  public smoke(x: number, y: number, count = 8, color = '#9AA5B8'): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 28 + Math.random() * 68;
      this.spawn(
        'smoke',
        x + (Math.random() - 0.5) * 18,
        y + (Math.random() - 0.5) * 14,
        Math.cos(ang) * spd,
        Math.sin(ang) * spd - 24,
        14 + Math.random() * 14,
        i % 2 === 0 ? color : '#CBD3E0',
        0.4 + Math.random() * 0.25,
        -30,
        false,
      );
    }
  }

  public speedStreak(x: number, y: number, angle: number): void {
    this.spawn(
      'streak',
      x + (Math.random() - 0.5) * 12,
      y + (Math.random() - 0.5) * 12,
      -Math.sin(angle) * 60,
      Math.cos(angle) * 60,
      18 + Math.random() * 12,
      'rgba(255, 255, 255, 0.85)',
      0.18 + Math.random() * 0.08,
      0,
      false,
      angle,
    );
  }

  public confetti(x: number, y: number, colors: readonly string[], count = 36): void {
    for (let i = 0; i < count; i++) {
      const ang = -Math.PI * 0.5 + (Math.random() - 0.5) * Math.PI * 1.45;
      const spd = 180 + Math.random() * 380;
      this.spawn(
        i % 4 === 0 ? 'circle' : 'rect',
        x,
        y,
        Math.cos(ang) * spd,
        Math.sin(ang) * spd - 90,
        10 + Math.random() * 9,
        colors[i % colors.length],
        1.0 + Math.random() * 0.85,
        460,
        true,
      );
    }
  }

  public update(dt: number): void {
    let alive = 0;
    for (let i = 0; i < this.items.length; i++) {
      const p = this.items[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      p.vy += p.gravity * dt;
      p.vx *= 1 - Math.min(0.4, dt * 1.3);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
      alive++;
    }
    this.activeCount = alive;
  }
}

export interface HopperPassenger {
  active: boolean;
  color: ColorId;
  x0: number;
  y0: number;
  cx: number; // control point along narrow boarding lane
  cy: number;
  x1: number;
  y1: number;
  delay: number;
  elapsed: number;
  duration: number;
  arcHeight: number;
  vehicleId: number;
  isRush: boolean;
}

export class HopperPool {
  public readonly items: HopperPassenger[];
  public activeCount = 0;

  constructor(capacity = 420) {
    this.items = new Array(capacity);
    for (let i = 0; i < capacity; i++) {
      this.items[i] = {
        active: false,
        color: 0,
        x0: 0,
        y0: 0,
        cx: 0,
        cy: 0,
        x1: 0,
        y1: 0,
        delay: 0,
        elapsed: 0,
        duration: 0.36,
        arcHeight: 28,
        vehicleId: -1,
        isRush: false,
      };
    }
  }

  public clear(): void {
    for (let i = 0; i < this.items.length; i++) this.items[i].active = false;
    this.activeCount = 0;
  }

  public spawn(
    color: ColorId,
    x0: number,
    y0: number,
    laneX: number,
    laneY: number,
    x1: number,
    y1: number,
    vehicleId: number,
    delay = 0,
    isRush = false,
  ): void {
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const dur = isRush
      ? Math.max(0.32, Math.min(0.62, dist / 760))
      : Math.max(0.28, Math.min(0.52, dist / 640));

    for (let i = 0; i < this.items.length; i++) {
      const h = this.items[i];
      if (!h.active) {
        h.active = true;
        h.color = color;
        h.x0 = x0;
        h.y0 = y0;
        h.cx = laneX;
        h.cy = laneY;
        h.x1 = x1;
        h.y1 = y1;
        h.delay = delay;
        h.elapsed = 0;
        h.duration = dur;
        h.arcHeight = isRush ? 76 : 30;
        h.vehicleId = vehicleId;
        h.isRush = isRush;
        this.activeCount++;
        return;
      }
    }
  }
}

export interface ReactionPop {
  active: boolean;
  kind: ReactionKind;
  x: number;
  y: number;
  life: number;
  maxLife: number;
}
