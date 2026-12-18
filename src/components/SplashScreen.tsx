import {useEffect, useRef, useState} from 'react';
import {APP_CONFIG} from '../config/constants';
import {sprites} from '../game/sprites';
import type {TranslationDict} from '../i18n/translations';
import {audio} from '../services/audio';
import {BuslyWordmark} from './Icons';

interface SplashScreenProps {
  t: TranslationDict;
  mode: 'boot' | 'reloading';
  onPlay: () => void;
  onReloadComplete: () => void;
}

export function SplashScreen({t, mode, onPlay, onReloadComplete}: SplashScreenProps) {
  const [ready, setReady] = useState(false);
  const fillRectRef = useRef<SVGRectElement | null>(null);
  const shineRectRef = useRef<SVGRectElement | null>(null);
  const doneCalledRef = useRef(false);

  useEffect(() => {
    setReady(false);
    doneCalledRef.current = false;
    let cancelled = false;
    let rafId = 0;

    // Preload hero logo & bake offscreen 3D-cartoon sprites during boot
    let assetsReady = mode === 'reloading';
    if (mode === 'boot') {
      const imgPromise = new Promise<void>((resolve) => {
        const img = new Image();
        img.onload = () => resolve();
        img.onerror = () => resolve();
        img.src = APP_CONFIG.LOGO_URL;
      });
      const fontPromise =
        typeof document !== 'undefined' && document.fonts?.ready
          ? Promise.race([
              document.fonts.ready.then(() => undefined),
              new Promise<void>((r) => window.setTimeout(r, 900)),
            ])
          : Promise.resolve();

      try {
        sprites.warmup();
      } catch {
        // Fallback: engine warms up on mount
      }

      Promise.all([imgPromise, fontPromise]).then(() => {
        assetsReady = true;
      });
    }

    const durationMs = mode === 'reloading' ? 1450 : 1050;
    const startMs = performance.now();

    const setBar = (pct: number) => {
      const clamped = Math.max(0.03, Math.min(1, pct));
      const w = 502 * clamped;
      if (fillRectRef.current) fillRectRef.current.setAttribute('width', w.toFixed(1));
      if (shineRectRef.current) shineRectRef.current.setAttribute('width', Math.max(0, w - 12).toFixed(1));
    };

    setBar(0.04);

    const tick = (now: number) => {
      if (cancelled) return;
      const elapsed = now - startMs;
      let progress = Math.min(1, elapsed / durationMs);
      if (mode === 'boot' && !assetsReady) {
        progress = Math.min(progress, 0.88);
      }
      // Smooth ease-out curve
      const eased = 1 - Math.pow(1 - progress, 2.2);
      setBar(eased);

      if (progress >= 1) {
        if (mode === 'reloading') {
          if (!doneCalledRef.current) {
            doneCalledRef.current = true;
            onReloadComplete();
          }
        } else {
          setReady(true);
        }
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
    };
  }, [mode, onReloadComplete]);

  const handlePlayClick = () => {
    audio.click();
    onPlay();
  };

  return (
    <div className="absolute inset-0 bg-splash-sky overflow-hidden z-50">
      {/* Subtle bright sky rays radiating behind hero */}
      <svg
        viewBox="0 0 720 1600"
        className="absolute inset-0 w-full h-full pointer-events-none"
        aria-hidden="true"
      >
        <g opacity="0.16" fill="#FFFFFF">
          <polygon points="360,820 120,0 240,0" />
          <polygon points="360,820 340,0 440,0" />
          <polygon points="360,820 560,0 690,0" />
          <polygon points="360,820 0,320 0,480" />
          <polygon points="360,820 720,340 720,520" />
        </g>
      </svg>

      {/* Soft white drifting clouds — left (y 480-780) & right (y 650-900) */}
      <svg
        viewBox="0 0 260 120"
        className="absolute -left-[42px] top-[480px] w-[310px] h-[145px] animate-cloud-left pointer-events-none"
        aria-hidden="true"
      >
        <path
          d="M36 104h184c22 0 36-13 36-31 0-16-12-28-28-30-6-22-26-37-50-37-20 0-38 10-47 26-6-3-13-5-21-5-22 0-40 16-43 37-20 2-36 14-36 28 0 7 2 12 5 12Z"
          fill="#FFFFFF"
          opacity="0.94"
        />
      </svg>

      <svg
        viewBox="0 0 220 100"
        className="absolute left-[18px] top-[660px] w-[210px] h-[96px] animate-cloud-right pointer-events-none"
        aria-hidden="true"
      >
        <path
          d="M28 86h156c18 0 30-11 30-26 0-13-10-23-24-25-5-18-22-30-42-30-17 0-32 9-40 22-18-2-36 10-40 28-17 2-30 12-30 23 0 4-3 8-10 8Z"
          fill="#EAF7FF"
          opacity="0.88"
        />
      </svg>

      <svg
        viewBox="0 0 280 130"
        className="absolute -right-[46px] top-[650px] w-[320px] h-[150px] animate-cloud-right pointer-events-none"
        aria-hidden="true"
      >
        <path
          d="M34 112h206c22 0 36-14 36-33 0-17-12-30-29-32-7-23-29-40-54-40-22 0-41 12-50 29-7-3-15-5-23-5-24 0-44 17-47 39-22 3-39 16-39 31 0 6 0 11 0 11Z"
          fill="#FFFFFF"
          opacity="0.94"
        />
      </svg>

      <svg
        viewBox="0 0 200 90"
        className="absolute right-[34px] top-[102px] w-[190px] h-[86px] animate-cloud-left pointer-events-none"
        aria-hidden="true"
      >
        <path
          d="M24 76h144c17 0 28-10 28-24 0-12-9-21-22-23-4-16-20-26-38-26-16 0-30 8-37 20-16-2-32 9-36 25-15 2-27 11-27 21 0 4-4 7-12 7Z"
          fill="#FFFFFF"
          opacity="0.55"
        />
      </svg>

      {/* Scenic bottom cartoon neighborhood: left grey-blue house, right salmon house, orange bushes, lime grass, dark navy road */}
      <svg
        viewBox="0 0 720 840"
        className="absolute bottom-0 left-0 w-[720px] h-[840px] pointer-events-none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="sp-grass-back" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#94E84A" />
            <stop offset="100%" stopColor="#58B82B" />
          </linearGradient>
          <linearGradient id="sp-grass-front" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#7DE038" />
            <stop offset="100%" stopColor="#3E9B1C" />
          </linearGradient>
          <linearGradient id="sp-road" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2A385C" />
            <stop offset="100%" stopColor="#162038" />
          </linearGradient>
        </defs>

        {/* Distant rolling lime grass hills (starts around stage y = 1080) */}
        <path d="M-20 400 Q160 310 360 360 T740 340 L740 840 L-20 840 Z" fill="url(#sp-grass-back)" />

        {/* Left grey-blue cartoon house (stage x 0-200, y 870-1170 -> local y 110-410) */}
        <g transform="translate(-18 128)">
          <rect x="44" y="10" width="28" height="60" rx="4" fill="#6E7F9B" stroke="#223047" strokeWidth="5" />
          <rect x="22" y="108" width="188" height="176" rx="8" fill="#A9BBD4" stroke="#223047" strokeWidth="6" />
          <polygon points="0,116 116,18 232,116" fill="#52698A" stroke="#223047" strokeWidth="6" strokeLinejoin="round" />
          <polygon points="18,112 116,32 214,112" fill="#6882A8" />
          {/* Warm lit windows */}
          <rect x="48" y="142" width="46" height="46" rx="8" fill="#FFE675" stroke="#223047" strokeWidth="5" />
          <path d="M71 142v46M48 165h46" stroke="#223047" strokeWidth="4" />
          <rect x="128" y="142" width="46" height="46" rx="8" fill="#FFE675" stroke="#223047" strokeWidth="5" />
          <path d="M151 142v46M128 165h46" stroke="#223047" strokeWidth="4" />
          {/* Door */}
          <rect x="92" y="212" width="44" height="72" rx="8" fill="#5D3E28" stroke="#223047" strokeWidth="5" />
          <circle cx="126" cy="248" r="4" fill="#FFD147" />
        </g>

        {/* Right salmon/red cartoon house with porch (stage x 520-720, y 800-1200 -> local y 40-440) */}
        <g transform="translate(510 70)">
          <rect x="150" y="18" width="32" height="70" rx="5" fill="#B5483A" stroke="#3D1A18" strokeWidth="5" />
          <rect x="18" y="118" width="214" height="230" rx="8" fill="#F08375" stroke="#3D1A18" strokeWidth="6" />
          <polygon points="-6,126 126,12 252,126" fill="#C44137" stroke="#3D1A18" strokeWidth="6" strokeLinejoin="round" />
          <polygon points="16,120 126,28 232,120" fill="#DE5449" />
          {/* Second-floor windows */}
          <rect x="46" y="148" width="48" height="50" rx="8" fill="#FFF099" stroke="#3D1A18" strokeWidth="5" />
          <path d="M70 148v50M46 173h48" stroke="#3D1A18" strokeWidth="4" />
          <rect x="128" y="148" width="48" height="50" rx="8" fill="#FFF099" stroke="#3D1A18" strokeWidth="5" />
          <path d="M152 148v50M128 173h48" stroke="#3D1A18" strokeWidth="4" />
          {/* Cozy porch awning & white posts */}
          <polygon points="4,228 202,228 214,254 -4,254" fill="#9E2D26" stroke="#3D1A18" strokeWidth="5" strokeLinejoin="round" />
          <rect x="20" y="254" width="14" height="90" fill="#FFFFFF" stroke="#3D1A18" strokeWidth="4" />
          <rect x="116" y="254" width="14" height="90" fill="#FFFFFF" stroke="#3D1A18" strokeWidth="4" />
          <rect x="52" y="266" width="48" height="78" rx="8" fill="#633622" stroke="#3D1A18" strokeWidth="5" />
        </g>

        {/* Orange-leaf & green accent bushes flanking the houses */}
        <g>
          <circle cx="38" cy="408" r="46" fill="#FF8C24" stroke="#6E3300" strokeWidth="5" />
          <circle cx="96" cy="418" r="38" fill="#FFA63B" stroke="#6E3300" strokeWidth="5" />
          <circle cx="152" cy="426" r="30" fill="#FF7A14" stroke="#6E3300" strokeWidth="5" />
          <circle cx="548" cy="422" r="34" fill="#FF7A14" stroke="#6E3300" strokeWidth="5" />
          <circle cx="606" cy="412" r="44" fill="#FF982E" stroke="#6E3300" strokeWidth="5" />
          <circle cx="678" cy="404" r="50" fill="#FF821A" stroke="#6E3300" strokeWidth="5" />
        </g>

        {/* Foreground lime grass mound */}
        <path
          d="M-20 448 Q190 400 360 426 T740 436 L740 840 L-20 840 Z"
          fill="url(#sp-grass-front)"
          stroke="#276B10"
          strokeWidth="6"
        />

        {/* Bottom dark navy curving road with pale beige curb */}
        <path d="M-20 538 Q360 478 740 538 L740 840 L-20 840 Z" fill="#EFE0C6" stroke="#8C7858" strokeWidth="5" />
        <path d="M-20 562 Q360 502 740 562 L740 840 L-20 840 Z" fill="url(#sp-road)" stroke="#10182C" strokeWidth="5" />

        {/* Crisp white/cream dashed center road line */}
        <path
          d="M-10 692 Q360 632 730 692"
          fill="none"
          stroke="#F7EEDB"
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray="44 38"
          opacity="0.88"
        />
      </svg>

      {/* Chunky BUSLY wordmark (y 210-430, ~535px wide) */}
      <div className="absolute left-1/2 -translate-x-1/2 top-[200px] w-[548px] flex justify-center pointer-events-none">
        <BuslyWordmark className="w-[548px] h-[230px] drop-shadow-[0_12px_18px_rgba(12,26,64,0.35)]" />
      </div>

      {/* Floating hero user logo (y 620-1135, rounded-square frame) */}
      <div className="absolute left-1/2 -translate-x-1/2 top-[605px] w-[520px] h-[520px] animate-float-hero pointer-events-none">
        <img
          src={APP_CONFIG.LOGO_URL}
          alt={APP_CONFIG.NAME}
          draggable={false}
          className="w-full h-full rounded-[88px] object-cover border-[12px] border-white ring-[10px] ring-[#153166] shadow-[0_22px_0_rgba(14,32,68,0.42),0_34px_46px_rgba(10,24,54,0.46)]"
        />
      </div>

      {/* Big green Play button (x 195-525, y 1175-1283, 330x108, radius 35) */}
      {mode === 'boot' && ready && (
        <button
          type="button"
          onClick={handlePlayClick}
          className="glossy-green animate-cta-pulse animate-fade-in absolute left-[195px] top-[1175px] w-[330px] h-[108px] rounded-[35px] flex items-center justify-center cursor-pointer"
        >
          <span className="font-display text-white text-[58px] leading-none tracking-wide stroke-green">
            {t.play}
          </span>
        </button>
      )}

      {/* Loading label & bar (x 103-617, y 1375-1398, 514x24) */}
      {(mode === 'reloading' || !ready) && (
        <div className="absolute inset-0 pointer-events-none animate-fade-in">
          <p className="absolute left-1/2 -translate-x-1/2 top-[1324px] font-display text-white text-[34px] tracking-wide stroke-dark whitespace-nowrap">
            {t.loading}
          </p>
          <svg
            viewBox="0 0 514 28"
            className="absolute left-[103px] top-[1375px] w-[514px] h-[28px] drop-shadow-[0_6px_0_rgba(10,24,52,0.45)]"
            role="progressbar"
            aria-label={t.loading}
          >
            <defs>
              <linearGradient id="sp-bar-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#6BFF5C" />
                <stop offset="50%" stopColor="#17D90B" />
                <stop offset="100%" stopColor="#0E9E06" />
              </linearGradient>
            </defs>
            <rect x="2" y="2" width="510" height="24" rx="12" fill="#12274D" stroke="#FFFFFF" strokeWidth="4" />
            <rect ref={fillRectRef} x="6" y="6" width="24" height="16" rx="8" fill="url(#sp-bar-fill)" />
            <rect ref={shineRectRef} x="12" y="8" width="12" height="5" rx="2.5" fill="rgba(255,255,255,0.48)" />
          </svg>
        </div>
      )}
    </div>
  );
}
