import {type RefObject, useEffect, useRef, useState} from 'react';
import {APP_CONFIG} from '../config/constants';
import type {TranslationDict} from '../i18n/translations';
import {audio} from '../services/audio';
import {
  CoinIcon,
  CoinStackIcon,
  LogoBadge,
  PassengersBoosterIcon,
  SortBoosterIcon,
  VipBoosterIcon,
  WingedCrownIcon,
} from './Icons';

interface WinDialogProps {
  t: TranslationDict;
  level: number;
  rewardCoins?: number;
  showStarterPack: boolean;
  stageScale: number;
  coinTargetRef: RefObject<HTMLDivElement | null>;
  onAwardCoins: (amount: number) => void;
  onClaimStarterPack: () => void;
  onNext: () => void;
}

function FireworkBurst({className, primary, secondary}: {className: string; primary: string; secondary: string}) {
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
      <g strokeLinecap="round">
        {[0, 45, 90, 135, 180, 225, 270, 315].map((deg, idx) => (
          <line
            key={deg}
            x1="60"
            y1="26"
            x2="60"
            y2={idx % 2 === 0 ? '8' : '15'}
            stroke={idx % 2 === 0 ? primary : secondary}
            strokeWidth={idx % 2 === 0 ? '7' : '5'}
            transform={`rotate(${deg} 60 60)`}
          />
        ))}
        <circle cx="60" cy="60" r="9" fill="#FFFFFF" />
      </g>
    </svg>
  );
}

export function WinDialog({
  t,
  level,
  rewardCoins = APP_CONFIG.LEVEL_REWARD_COINS,
  showStarterPack,
  stageScale,
  coinTargetRef,
  onAwardCoins,
  onClaimStarterPack,
  onNext,
}: WinDialogProps) {
  const [bonusClaimed, setBonusClaimed] = useState(false);
  const [packClaimed, setPackClaimed] = useState(false);
  const flyLayerRef = useRef<HTMLDivElement | null>(null);
  const baseGrantedRef = useRef(false);
  const bonusGrantedRef = useRef(false);

  const launchFlyingCoins = (count: number, startX: number, startY: number) => {
    const layer = flyLayerRef.current;
    const target = coinTargetRef.current;
    if (!layer || !target) return;

    const layerRect = layer.getBoundingClientRect();
    const targetRect = target.getBoundingClientRect();
    const safeScale = Math.max(0.15, stageScale || layerRect.width / 720);

    const endX = (targetRect.left - layerRect.left) / safeScale + 32;
    const endY = (targetRect.top + targetRect.height * 0.5 - layerRect.top) / safeScale;

    for (let i = 0; i < count; i++) {
      const node = document.createElement('div');
      node.className =
        'absolute w-[48px] h-[48px] rounded-full bg-[#FFC21A] border-[4px] border-[#6E3B00] shadow-[inset_0_5px_0_#FFF3A6,0_4px_0_#7D4500] flex items-center justify-center font-display text-[#FFF6CC] text-[24px] leading-none pointer-events-none';
      node.textContent = 'B';
      node.setAttribute('aria-hidden', 'true');
      layer.appendChild(node);

      const jitterX = (Math.random() - 0.5) * 95;
      const jitterY = (Math.random() - 0.5) * 70;
      const dx = endX - startX;
      const dy = endY - startY;
      const delay = i * 65;

      const anim = node.animate(
        [
          {transform: `translate(${startX - 24}px, ${startY - 24}px) scale(0.45)`, opacity: 0},
          {
            transform: `translate(${startX + jitterX - 24}px, ${startY + jitterY - 24}px) scale(1.12)`,
            opacity: 1,
            offset: 0.25,
          },
          {
            transform: `translate(${startX + dx * 0.65 - 24}px, ${startY + dy * 0.35 - 24}px) scale(1)`,
            opacity: 1,
            offset: 0.68,
          },
          {transform: `translate(${endX - 24}px, ${endY - 24}px) scale(0.55)`, opacity: 0.2},
        ],
        {
          duration: 640,
          delay,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          fill: 'forwards',
        },
      );
      window.setTimeout(() => audio.coin(), delay + 540);
      anim.onfinish = () => node.remove();
    }
  };

  useEffect(() => {
    if (baseGrantedRef.current) return;
    const t1 = window.setTimeout(() => {
      launchFlyingCoins(6, 360, 665);
    }, 260);
    const t2 = window.setTimeout(() => {
      if (!baseGrantedRef.current) {
        baseGrantedRef.current = true;
        onAwardCoins(rewardCoins);
      }
    }, 880);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleClaimBonus = () => {
    if (bonusClaimed) return;
    audio.click();
    setBonusClaimed(true);
    launchFlyingCoins(8, 512, 1005);
    window.setTimeout(() => {
      if (!bonusGrantedRef.current) {
        bonusGrantedRef.current = true;
        onAwardCoins(APP_CONFIG.BONUS_CLAIM_COINS);
      }
    }, 620);
  };

  const handleClaimPack = () => {
    if (packClaimed) return;
    audio.unlockSlot();
    setPackClaimed(true);
    launchFlyingCoins(12, 190, 1210);
    onClaimStarterPack();
  };

  const handleNext = () => {
    audio.click();
    if (!baseGrantedRef.current) {
      baseGrantedRef.current = true;
      onAwardCoins(rewardCoins);
    }
    if (bonusClaimed && !bonusGrantedRef.current) {
      bonusGrantedRef.current = true;
      onAwardCoins(APP_CONFIG.BONUS_CLAIM_COINS);
    }
    onNext();
  };

  return (
    <div
      className="absolute inset-0 z-40 pointer-events-auto animate-fade-in overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={t.wellDone}
    >
      {/* Flying coins layer in exact 720x1600 logical space */}
      <div ref={flyLayerRef} className="absolute inset-0 pointer-events-none z-50" />

      {/* Celebratory blue & orange firework bursts framed cleanly around the crown & coin stack */}
      <FireworkBurst
        className="absolute left-[90px] top-[240px] w-[120px] h-[120px] animate-spark pointer-events-none"
        primary="#4BC8FF"
        secondary="#FFC21A"
      />
      <FireworkBurst
        className="absolute left-[548px] top-[246px] w-[112px] h-[112px] animate-spark [animation-delay:420ms] pointer-events-none"
        primary="#FF9436"
        secondary="#FFE66D"
      />
      <FireworkBurst
        className="absolute left-[456px] top-[706px] w-[108px] h-[108px] animate-spark [animation-delay:820ms] pointer-events-none"
        primary="#59C3FF"
        secondary="#FF7A29"
      />

      <div className="absolute inset-0 animate-dialog-pop">
        {/* Gold winged crown with red gem (y 195-385) */}
        <div className="absolute left-1/2 -translate-x-1/2 top-[195px] w-[320px] h-[190px] flex items-center justify-center">
          <WingedCrownIcon className="w-[320px] h-[190px] drop-shadow-[0_12px_18px_rgba(0,0,0,0.45)]" />
        </div>

        {/* Glossy red celebration ribbon (x 60-660, y 380-515) */}
        <div className="absolute left-[60px] top-[380px] w-[600px] h-[135px] flex items-center justify-center">
          <svg viewBox="0 0 600 135" className="absolute inset-0 w-full h-full" aria-hidden="true">
            <defs>
              <linearGradient id="win-rib" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FF5967" />
                <stop offset="48%" stopColor="#D91E30" />
                <stop offset="100%" stopColor="#8F0E1B" />
              </linearGradient>
            </defs>
            {/* Left & right ribbon tails */}
            <polygon points="8,36 96,26 96,114 8,124 38,80" fill="#9E1120" stroke="#590810" strokeWidth="6" strokeLinejoin="round" />
            <polygon points="592,36 504,26 504,114 592,124 562,80" fill="#9E1120" stroke="#590810" strokeWidth="6" strokeLinejoin="round" />
            {/* Main arched banner with gold trim */}
            <path
              d="M62 24 Q300 4 538 24 L526 112 Q300 94 74 112 Z"
              fill="url(#win-rib)"
              stroke="#FFC926"
              strokeWidth="9"
              strokeLinejoin="round"
            />
            <path
              d="M62 24 Q300 4 538 24 L526 112 Q300 94 74 112 Z"
              fill="none"
              stroke="#6E0913"
              strokeWidth="4"
              strokeLinejoin="round"
            />
            <path
              d="M92 34 Q300 18 508 34 L504 49 Q300 34 96 49 Z"
              fill="rgba(255,255,255,0.22)"
            />
          </svg>
          <span className="relative font-display text-[#FFE97D] text-[56px] leading-none tracking-wide stroke-red text-center px-10 -mt-2">
            {t.wellDone}
          </span>
        </div>

        {/* Small Busly logo badge + completed level caption */}
        <div className="absolute left-1/2 -translate-x-1/2 top-[524px] flex items-center gap-3 bg-[#153166]/85 border-[3px] border-[#5EA4F5] rounded-full px-5 py-1.5 shadow-[0_6px_0_rgba(8,18,40,0.45)]">
          <LogoBadge className="w-[42px] h-[42px]" />
          <span className="font-display text-white text-[30px] leading-none stroke-sm">
            {t.level} {level}
          </span>
        </div>

        {/* Coin stack & "+10" reward (x 275-445, y 600-745) */}
        <div className="absolute left-[235px] top-[600px] w-[250px] h-[220px] flex flex-col items-center justify-start gap-2">
          <CoinStackIcon className="w-[170px] h-[145px] drop-shadow-[0_12px_14px_rgba(0,0,0,0.45)]" />
          <span className="font-display text-[#FFE45E] text-[64px] leading-none stroke-dark">
            +{rewardCoins}
          </span>
        </div>

        {/* Next (glossy blue, x 63-348, y 953-1062) & Claim +20 (glossy green, x 370-655, y 953-1062) */}
        <button
          type="button"
          onClick={handleNext}
          className="glossy-blue absolute left-[63px] top-[953px] w-[285px] h-[109px] rounded-[32px] flex items-center justify-center cursor-pointer"
        >
          <span className="font-display text-white text-[44px] leading-none stroke-blue">
            {t.next}
          </span>
        </button>

        <button
          type="button"
          onClick={handleClaimBonus}
          disabled={bonusClaimed}
          className={`${
            bonusClaimed ? 'glossy-disabled' : 'glossy-green'
          } absolute left-[370px] top-[953px] w-[285px] h-[109px] rounded-[32px] flex items-center justify-center gap-2.5 cursor-pointer`}
        >
          <span className="font-display text-white text-[36px] leading-none stroke-green">
            {bonusClaimed ? t.claimed : t.claim}
          </span>
          {!bonusClaimed && (
            <span className="flex items-center gap-1 bg-[#0C6B06]/65 rounded-full px-3 py-1 border-2 border-[#A8FF9E]">
              <CoinIcon className="w-[34px] h-[34px]" />
              <span className="font-display text-[#FFE875] text-[30px] leading-none stroke-sm">
                +{APP_CONFIG.BONUS_CLAIM_COINS}
              </span>
            </span>
          )}
        </button>

        {/* One-time FREE Starter Pack welcome gift card (x 72-650, y 1100-1390) */}
        {showStarterPack && !packClaimed && (
          <div className="starter-card absolute left-[72px] top-[1100px] w-[578px] h-[290px] flex flex-col justify-between">
            {/* Tilted red FREE badge at top-end corner */}
            <div className="absolute -top-[18px] -end-[16px] rotate-12 bg-[#E5242B] border-[4px] border-white ring-[3px] ring-[#7D090E] rounded-2xl px-4 py-1 shadow-[0_6px_0_rgba(12,24,48,0.4)]">
              <span className="font-display text-white text-[26px] leading-none tracking-wide stroke-sm">
                {t.free}
              </span>
            </div>

            {/* Contents row: 400 coins + 3 boosters x2 */}
            <div className="flex-1 flex items-center justify-between px-6 pt-3 pb-2 gap-4">
              <div className="flex flex-col items-center justify-center w-[155px] shrink-0">
                <CoinStackIcon className="w-[120px] h-[98px]" />
                <span className="font-display text-[#FFE047] text-[42px] leading-none stroke-dark -mt-1">
                  {APP_CONFIG.WELCOME_GIFT_COINS}
                </span>
              </div>

              <div className="flex-1 bg-[#F2DFB6] border-[4px] border-[#DFC082] rounded-[22px] h-[152px] px-3 flex items-center justify-around gap-1">
                <div className="flex flex-col items-center">
                  <SortBoosterIcon className="w-[86px] h-[68px]" />
                  <span className="font-display text-[#8F4A00] text-[28px] leading-none mt-1">
                    x{APP_CONFIG.WELCOME_GIFT_BOOSTERS}
                  </span>
                </div>
                <div className="flex flex-col items-center">
                  <VipBoosterIcon className="w-[86px] h-[68px]" />
                  <span className="font-display text-[#8F4A00] text-[28px] leading-none mt-1">
                    x{APP_CONFIG.WELCOME_GIFT_BOOSTERS}
                  </span>
                </div>
                <div className="flex flex-col items-center">
                  <PassengersBoosterIcon className="w-[86px] h-[68px]" />
                  <span className="font-display text-[#8F4A00] text-[28px] leading-none mt-1">
                    x{APP_CONFIG.WELCOME_GIFT_BOOSTERS}
                  </span>
                </div>
              </div>
            </div>

            {/* Bottom orange bar: STARTER PACK + green FREE button */}
            <div className="starter-bar h-[86px] px-6 flex items-center justify-between gap-4">
              <span className="font-display text-white text-[34px] leading-none tracking-wide stroke-sm truncate">
                {t.starterPack}
              </span>
              <button
                type="button"
                onClick={handleClaimPack}
                className="glossy-green w-[176px] h-[64px] rounded-[20px] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <span className="font-display text-white text-[32px] leading-none stroke-green">
                  {t.free}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
