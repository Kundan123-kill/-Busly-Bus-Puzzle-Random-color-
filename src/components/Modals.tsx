import {type ReactNode, useEffect, useId, useRef, useState} from 'react';
import {APP_CONFIG, LANGUAGES} from '../config/constants';
import {isHardOrAbove} from '../game/levelSpecs';
import type {TranslationDict} from '../i18n/translations';
import {audio} from '../services/audio';
import type {BoosterCounts, BoosterType, LanguageCode, Settings, TierId} from '../types/game';
import {
  CloseIcon,
  CoinIcon,
  CoinStackIcon,
  DoubleFlameIcon,
  FlameIcon,
  GlobeIcon,
  InstallIcon,
  LogoBadge,
  MusicIcon,
  OrangeReplayIcon,
  PassengersBoosterIcon,
  RestartIcon,
  SkullIcon,
  SlotIcon,
  SortBoosterIcon,
  SoundIcon,
  VibrateIcon,
  VipBoosterIcon,
  WingedCrownIcon,
} from './Icons';

interface SettingsDialogProps {
  t: TranslationDict;
  settings: Settings;
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  onToggle: (key: 'sound' | 'music' | 'vibration') => void;
  onOpenLanguage: () => void;
  onRequestReplay: () => void;
  onOpenLegal: (kind: 'privacy' | 'terms' | 'about') => void;
  onInstall: () => void;
  onClose: () => void;
}

export function SettingsDialog({
  t,
  settings,
  isInstallable,
  isInstalled,
  isIOS,
  onToggle,
  onOpenLanguage,
  onRequestReplay,
  onOpenLegal,
  onInstall,
  onClose,
}: SettingsDialogProps) {
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const showInstallBtn = isInstallable || (isIOS && !isInstalled);

  return (
    <div
      className="absolute inset-0 z-40 pointer-events-auto animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={t.settings}
    >
      <div className="absolute inset-0 animate-dialog-pop">
        {/* Main pale-blue framed body (x 70-650, y 555-1255) */}
        <div
          className={`dialog-body-pale absolute left-[70px] top-[550px] w-[580px] ${
            showInstallBtn ? 'h-[735px]' : 'h-[695px]'
          }`}
        />

        {/* Blue tab header (x 110-610, y 455-555) */}
        <div className="dialog-tab-header absolute left-[110px] top-[455px] w-[500px] h-[102px] flex items-center justify-center px-5 z-10">
          <LogoBadge className="w-[54px] h-[54px] absolute start-5" />
          <h2 className="font-display text-white text-[48px] leading-none stroke-blue truncate px-16">
            {t.settings}
          </h2>
          <button
            type="button"
            onClick={() => {
              audio.click();
              onClose();
            }}
            aria-label={t.close}
            className="absolute end-4 w-[62px] h-[62px] rounded-full bg-[#123D85]/45 hover:bg-[#123D85]/65 flex items-center justify-center text-[#0D2E66] active:scale-90 transition-transform cursor-pointer"
          >
            <CloseIcon className="w-[36px] h-[36px] text-white" />
          </button>
        </div>

        {/* 3 glossy round blue toggle buttons (135px) centered at (200, 685), (360, 685), (520, 685) */}
        <button
          type="button"
          onClick={() => onToggle('sound')}
          aria-label={t.sound}
          aria-pressed={settings.sound}
          className={`${
            settings.sound ? 'glossy-circle-blue' : 'glossy-circle-muted'
          } absolute left-[132px] top-[617px] w-[135px] h-[135px] flex items-center justify-center cursor-pointer z-10`}
        >
          <SoundIcon enabled={settings.sound} className="w-[74px] h-[74px]" />
        </button>

        <button
          type="button"
          onClick={() => onToggle('music')}
          aria-label={t.music}
          aria-pressed={settings.music}
          className={`${
            settings.music ? 'glossy-circle-blue' : 'glossy-circle-muted'
          } absolute left-[292px] top-[617px] w-[135px] h-[135px] flex items-center justify-center cursor-pointer z-10`}
        >
          <MusicIcon enabled={settings.music} className="w-[74px] h-[74px]" />
        </button>

        <button
          type="button"
          onClick={() => onToggle('vibration')}
          aria-label={t.vibration}
          aria-pressed={settings.vibration}
          className={`${
            settings.vibration ? 'glossy-circle-blue' : 'glossy-circle-muted'
          } absolute left-[452px] top-[617px] w-[135px] h-[135px] flex items-center justify-center cursor-pointer z-10`}
        >
          <VibrateIcon enabled={settings.vibration} className="w-[74px] h-[74px]" />
        </button>

        {/* Green Language button (x 153-567, y 805-920, 414x115) */}
        <button
          type="button"
          onClick={() => {
            audio.click();
            onOpenLanguage();
          }}
          className="glossy-green absolute left-[153px] top-[805px] w-[414px] h-[115px] rounded-[34px] flex items-center justify-center gap-4 cursor-pointer z-10"
        >
          <GlobeIcon className="w-[46px] h-[46px]" />
          <span className="font-display text-white text-[44px] leading-none stroke-green">
            {t.language}
          </span>
        </button>

        {/* Green Replay button (x 153-567, y 943-1057, 414x114) */}
        <button
          type="button"
          onClick={() => {
            audio.click();
            onRequestReplay();
          }}
          className="glossy-green absolute left-[153px] top-[943px] w-[414px] h-[114px] rounded-[34px] flex items-center justify-center gap-4 cursor-pointer z-10"
        >
          <RestartIcon className="w-[46px] h-[46px]" />
          <span className="font-display text-white text-[44px] leading-none stroke-green">
            {t.replay}
          </span>
        </button>

        {/* Optional compact PWA Install button */}
        {showInstallBtn && (
          <button
            type="button"
            onClick={() => {
              audio.click();
              if (isInstallable) onInstall();
              else setShowIOSGuide((v) => !v);
            }}
            className="glossy-gold absolute left-[180px] top-[1080px] w-[360px] h-[68px] rounded-[24px] flex items-center justify-center gap-3 cursor-pointer z-10"
          >
            <InstallIcon className="w-[34px] h-[34px]" />
            <span className="font-display text-white text-[28px] leading-none stroke-sm">
              {isInstallable ? t.installApp : t.installIOS}
            </span>
          </button>
        )}

        {showIOSGuide && (
          <div className="absolute left-[110px] top-[1295px] w-[500px] bg-white border-[4px] border-[#3E9BEF] rounded-[22px] p-5 text-center shadow-xl z-20">
            <p className="font-display text-[#1B4E9B] text-[26px]">{t.installIOSTitle}</p>
            <p className="font-body text-[#223B63] text-[22px] mt-1">{t.installIOSStep1}</p>
            <p className="font-body text-[#223B63] text-[22px]">{t.installIOSStep2}</p>
          </div>
        )}

        {/* Underlined blue version string (~y 1145) */}
        <p
          className={`absolute left-1/2 -translate-x-1/2 ${
            showInstallBtn ? 'top-[1166px]' : 'top-[1112px]'
          } font-display text-[#1C64C9] text-[30px] underline underline-offset-4 z-10`}
        >
          {APP_CONFIG.VERSION}
        </p>

        {/* Legal links */}
        <div
          className={`absolute left-[96px] w-[528px] ${
            showInstallBtn ? 'top-[1216px]' : 'top-[1168px]'
          } flex items-center justify-center gap-4 text-[#1E56A8] text-[22px] font-display z-10 flex-wrap`}
        >
          <button
            type="button"
            onClick={() => {
              audio.click();
              onOpenLegal('privacy');
            }}
            className="underline underline-offset-4 hover:text-[#0F3670] cursor-pointer px-1 py-1"
          >
            {t.privacyPolicy}
          </button>
          <span aria-hidden="true">•</span>
          <button
            type="button"
            onClick={() => {
              audio.click();
              onOpenLegal('terms');
            }}
            className="underline underline-offset-4 hover:text-[#0F3670] cursor-pointer px-1 py-1"
          >
            {t.termsOfService}
          </button>
          <span aria-hidden="true">•</span>
          <button
            type="button"
            onClick={() => {
              audio.click();
              onOpenLegal('about');
            }}
            className="underline underline-offset-4 hover:text-[#0F3670] cursor-pointer px-1 py-1"
          >
            {t.about}
          </button>
        </div>
      </div>
    </div>
  );
}

interface ReplayConfirmDialogProps {
  t: TranslationDict;
  onConfirm: () => void;
  onClose: () => void;
}

export function ReplayConfirmDialog({t, onConfirm, onClose}: ReplayConfirmDialogProps) {
  return (
    <div
      className="absolute inset-0 z-40 pointer-events-auto animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={t.replay}
    >
      <div className="absolute inset-0 animate-dialog-pop">
        <div className="dialog-body-pale absolute left-[110px] top-[615px] w-[500px] h-[465px]" />

        <div className="dialog-tab-header absolute left-[155px] top-[525px] w-[410px] h-[96px] flex items-center justify-center px-4 z-10">
          <h2 className="font-display text-white text-[46px] leading-none stroke-blue truncate px-12">
            {t.replay}
          </h2>
          <button
            type="button"
            onClick={() => {
              audio.click();
              onClose();
            }}
            aria-label={t.close}
            className="absolute end-3.5 w-[58px] h-[58px] rounded-full bg-[#123D85]/45 flex items-center justify-center active:scale-90 transition-transform cursor-pointer"
          >
            <CloseIcon className="w-[34px] h-[34px] text-white" />
          </button>
        </div>

        <div className="absolute left-[135px] top-[645px] w-[450px] h-[410px] flex flex-col items-center justify-between py-3 px-4 z-10 text-center">
          <OrangeReplayIcon className="w-[144px] h-[144px]" />
          <p className="font-display text-[#1B4E9B] text-[33px] leading-snug px-2">
            {t.replayQuestion}
          </p>
          <button
            type="button"
            onClick={() => {
              audio.click();
              onConfirm();
            }}
            className="glossy-green w-[280px] h-[96px] rounded-[30px] flex items-center justify-center cursor-pointer"
          >
            <span className="font-display text-white text-[46px] leading-none stroke-green">
              {t.yes}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

interface FailDialogProps {
  t: TranslationDict;
  tier: TierId;
  canUnlockSlot: boolean;
  coins: number;
  onUnlockSlot: () => void;
  onRetry: () => void;
}

export function FailDialog({t, tier, canUnlockSlot, coins, onUnlockSlot, onRetry}: FailDialogProps) {
  const canAfford = coins >= APP_CONFIG.SLOT_UNLOCK_COST;
  const [shake, setShake] = useState(false);
  const isHardTier = isHardOrAbove(tier);
  const cssTier = tier === 'superHard' ? 'superhard' : tier;
  const bodyClass = isHardTier ? `dialog-body-${cssTier}` : 'dialog-body-pale';
  const tabClass = isHardTier ? `dialog-tab-${cssTier}` : 'dialog-tab-header';
  const titleStroke =
    tier === 'hard'
      ? 'stroke-orange'
      : tier === 'superHard'
        ? 'stroke-red'
        : tier === 'extreme'
          ? 'stroke-purple'
          : 'stroke-blue';
  const descColor =
    tier === 'hard'
      ? 'text-[#5E2200]'
      : tier === 'superHard'
        ? 'text-[#660E18]'
        : tier === 'extreme'
          ? 'text-[#F4ECFF]'
          : 'text-[#1B427D]';
  const tipBoxClass =
    tier === 'hard'
      ? 'bg-[#FFF3DB] border-[#FF9B33] text-[#6E2A00]'
      : tier === 'superHard'
        ? 'bg-[#FFE5E8] border-[#F04856] text-[#730D17]'
        : 'bg-[#2A1447] border-[#9B6BFF] text-[#F2E8FF]';

  const handleUnlock = () => {
    if (!canAfford) {
      audio.blocked();
      setShake(false);
      window.requestAnimationFrame(() => setShake(true));
      return;
    }
    audio.unlockSlot();
    onUnlockSlot();
  };

  return (
    <div
      className="absolute inset-0 z-40 pointer-events-auto animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={t.outOfSpace}
    >
      <div className="absolute inset-0 animate-dialog-pop">
        <div
          className={`${bodyClass} absolute left-[85px] w-[550px] ${
            isHardTier ? 'top-[535px] h-[615px]' : 'top-[575px] h-[515px]'
          }`}
        />

        <div
          className={`${tabClass} absolute left-[125px] w-[470px] h-[98px] flex items-center justify-center gap-3 px-6 z-10 ${
            isHardTier ? 'top-[442px]' : 'top-[482px]'
          }`}
        >
          {tier === 'hard' && <FlameIcon className="w-[44px] h-[44px] shrink-0" />}
          {tier === 'superHard' && <DoubleFlameIcon className="w-[52px] h-[44px] shrink-0" />}
          {tier === 'extreme' && <SkullIcon className="w-[44px] h-[44px] shrink-0" />}
          <h2 className={`font-display text-[#FFE875] text-[42px] leading-none ${titleStroke} truncate`}>
            {t.outOfSpace}
          </h2>
        </div>

        <div
          className={`absolute left-[115px] w-[490px] flex flex-col items-center justify-between py-4 px-4 text-center z-10 ${
            isHardTier ? 'top-[570px] h-[545px]' : 'top-[615px] h-[445px]'
          }`}
        >
          <div className="flex flex-col items-center gap-4 w-full">
            <p className={`font-body font-bold ${descColor} text-[28px] leading-snug`}>
              {t.outOfSpaceDesc}
            </p>
            {isHardTier && (
              <div className={`w-full rounded-[20px] border-[3px] px-4 py-3 ${tipBoxClass}`}>
                <p className="font-body font-bold text-[22px] leading-snug">{t.hardFailTip}</p>
              </div>
            )}
          </div>

          <div className="flex flex-col items-center gap-5 w-full">
            {canUnlockSlot && (
              <button
                type="button"
                onClick={handleUnlock}
                className={`${canAfford ? 'glossy-gold' : 'glossy-disabled'} ${
                  shake ? 'animate-shake' : ''
                } w-[420px] h-[100px] rounded-[30px] flex items-center justify-center gap-3 cursor-pointer`}
              >
                <span className="font-display text-white text-[34px] leading-none stroke-sm">
                  {t.unlockSlot}
                </span>
                <span className="flex items-center gap-1.5 bg-[#6E3B00]/55 rounded-full px-3.5 py-1 border-2 border-[#FFF3B0]">
                  <CoinIcon className="w-[34px] h-[34px]" />
                  <span className="font-display text-[#FFE875] text-[28px] leading-none">
                    {APP_CONFIG.SLOT_UNLOCK_COST}
                  </span>
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                audio.click();
                onRetry();
              }}
              className="glossy-green w-[420px] h-[106px] rounded-[32px] flex items-center justify-center gap-3 cursor-pointer"
            >
              <RestartIcon className="w-[42px] h-[42px]" />
              <span className="font-display text-white text-[42px] leading-none stroke-green">
                {t.retry}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface LanguageDialogProps {
  t: TranslationDict;
  current: LanguageCode;
  onSelect: (code: LanguageCode) => void;
  onClose: () => void;
}

export function LanguageDialog({t, current, onSelect, onClose}: LanguageDialogProps) {
  return (
    <div
      className="absolute inset-0 z-40 pointer-events-auto animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={t.language}
    >
      <div className="absolute inset-0 animate-dialog-pop">
        <div className="dialog-body-pale absolute left-[85px] top-[510px] w-[550px] h-[610px]" />

        <div className="dialog-tab-header absolute left-[130px] top-[418px] w-[460px] h-[98px] flex items-center justify-center px-4 z-10">
          <h2 className="font-display text-white text-[46px] leading-none stroke-blue truncate px-12">
            {t.language}
          </h2>
          <button
            type="button"
            onClick={() => {
              audio.click();
              onClose();
            }}
            aria-label={t.close}
            className="absolute end-4 w-[58px] h-[58px] rounded-full bg-[#123D85]/45 flex items-center justify-center active:scale-90 transition-transform cursor-pointer"
          >
            <CloseIcon className="w-[34px] h-[34px] text-white" />
          </button>
        </div>

        <div className="absolute left-[118px] top-[548px] w-[484px] grid grid-cols-1 gap-3.5 z-10">
          {LANGUAGES.map((lang) => {
            const active = lang.code === current;
            return (
              <button
                key={lang.code}
                type="button"
                onClick={() => {
                  audio.click();
                  onSelect(lang.code);
                }}
                className={
                  active
                    ? 'glossy-blue h-[78px] rounded-[24px] flex items-center justify-center cursor-pointer'
                    : 'bg-white border-[4px] border-[#8CC6F2] h-[78px] rounded-[24px] flex items-center justify-center shadow-[0_6px_0_#A6D2F2] active:translate-y-1 transition-transform cursor-pointer'
                }
              >
                <span
                  className={
                    active
                      ? 'font-body font-extrabold text-white text-[34px] stroke-sm'
                      : 'font-body font-extrabold text-[#1A4B94] text-[34px]'
                  }
                >
                  {lang.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface ShopDialogProps {
  t: TranslationDict;
  coins: number;
  boosters: BoosterCounts;
  unlockedSlots: number;
  onBuyBooster: (type: BoosterType) => void;
  onBuySlot: () => void;
  onClose: () => void;
}

export function ShopDialog({
  t,
  coins,
  boosters,
  unlockedSlots,
  onBuyBooster,
  onBuySlot,
  onClose,
}: ShopDialogProps) {
  const [shakeKey, setShakeKey] = useState<string | null>(null);
  const allOpen = unlockedSlots >= APP_CONFIG.TOTAL_SLOTS;

  const triggerShake = (k: string) => {
    audio.blocked();
    setShakeKey(null);
    window.requestAnimationFrame(() => setShakeKey(k));
  };

  const rows: Array<{
    key: string;
    title: string;
    desc: string;
    ownedText: string;
    cost: number;
    disabled: boolean;
    disabledLabel?: string;
    icon: ReactNode;
    onBuy: () => void;
  }> = [
    {
      key: 'sort',
      title: t.boosterSort,
      desc: t.boosterSortDesc,
      ownedText: `${t.owned}: ${boosters.sort}`,
      cost: APP_CONFIG.BOOSTER_COST,
      disabled: false,
      icon: <SortBoosterIcon className="w-[86px] h-[68px]" />,
      onBuy: () => onBuyBooster('sort'),
    },
    {
      key: 'vip',
      title: t.boosterVip,
      desc: t.boosterVipDesc,
      ownedText: `${t.owned}: ${boosters.vip}`,
      cost: APP_CONFIG.BOOSTER_COST,
      disabled: false,
      icon: <VipBoosterIcon className="w-[86px] h-[68px]" />,
      onBuy: () => onBuyBooster('vip'),
    },
    {
      key: 'passengers',
      title: t.boosterPassengers,
      desc: t.boosterPassengersDesc,
      ownedText: `${t.owned}: ${boosters.passengers}`,
      cost: APP_CONFIG.BOOSTER_COST,
      disabled: false,
      icon: <PassengersBoosterIcon className="w-[86px] h-[68px]" />,
      onBuy: () => onBuyBooster('passengers'),
    },
    {
      key: 'slot',
      title: t.extraSlot,
      desc: t.extraSlotDesc,
      ownedText: `${unlockedSlots}/${APP_CONFIG.TOTAL_SLOTS}`,
      cost: APP_CONFIG.SLOT_UNLOCK_COST,
      disabled: allOpen,
      disabledLabel: t.allSlotsUnlocked,
      icon: <SlotIcon className="w-[74px] h-[74px]" />,
      onBuy: onBuySlot,
    },
  ];

  return (
    <div
      className="absolute inset-0 z-40 pointer-events-auto animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={t.shop}
    >
      <div className="absolute inset-0 animate-dialog-pop">
        <div className="dialog-body-pale absolute left-[48px] top-[395px] w-[624px] h-[755px]" />

        <div className="dialog-tab-header absolute left-[86px] top-[304px] w-[548px] h-[98px] flex items-center justify-center px-4 z-10">
          <div className="absolute start-4 flex items-center gap-1.5 bg-[#123B82] border-[3px] border-[#7FC2FF] rounded-full px-2.5 py-1">
            <CoinIcon className="w-[30px] h-[30px]" />
            <span className="font-display text-white text-[24px] leading-none">{coins}</span>
          </div>
          <h2 className="font-display text-white text-[46px] leading-none stroke-blue ps-10">
            {t.shop}
          </h2>
          <button
            type="button"
            onClick={() => {
              audio.click();
              onClose();
            }}
            aria-label={t.close}
            className="absolute end-4 w-[58px] h-[58px] rounded-full bg-[#123D85]/45 flex items-center justify-center active:scale-90 transition-transform cursor-pointer"
          >
            <CloseIcon className="w-[34px] h-[34px] text-white" />
          </button>
        </div>

        <div className="absolute left-[76px] top-[432px] w-[568px] flex flex-col gap-4 z-10">
          {rows.map((item) => {
            const afford = coins >= item.cost;
            return (
              <div
                key={item.key}
                className="bg-white border-[4px] border-[#96CCF5] rounded-[26px] p-4 flex items-center gap-3.5 shadow-[0_6px_0_#AED8F7]"
              >
                <div className="w-[100px] h-[100px] rounded-[22px] bg-[#E3F3FC] border-[3px] border-[#A8D6F7] flex items-center justify-center shrink-0">
                  {item.icon}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <p className="font-display text-[#16458F] text-[30px] leading-tight">
                      {item.title}
                    </p>
                    <span className="font-body font-bold text-[#2F76C7] text-[20px]">
                      ({item.ownedText})
                    </span>
                  </div>
                  <p className="font-body font-semibold text-[#3B5980] text-[20px] leading-snug mt-0.5">
                    {item.desc}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={item.disabled}
                  onClick={() => {
                    if (item.disabled) return;
                    if (!afford) {
                      triggerShake(item.key);
                      return;
                    }
                    item.onBuy();
                  }}
                  className={`${
                    item.disabled || !afford ? 'glossy-disabled' : 'glossy-green'
                  } ${
                    shakeKey === item.key ? 'animate-shake' : ''
                  } w-[138px] h-[84px] rounded-[24px] flex items-center justify-center gap-1.5 shrink-0 cursor-pointer`}
                >
                  {item.disabled ? (
                    <span className="font-display text-white text-[22px] leading-tight text-center px-1">
                      {item.disabledLabel}
                    </span>
                  ) : (
                    <>
                      <CoinIcon className="w-[34px] h-[34px]" />
                      <span className="font-display text-white text-[30px] leading-none stroke-sm">
                        {item.cost}
                      </span>
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface UnlockConfirmDialogProps {
  t: TranslationDict;
  coins: number;
  onConfirm: () => void;
  onClose: () => void;
}

export function UnlockConfirmDialog({t, coins, onConfirm, onClose}: UnlockConfirmDialogProps) {
  const canAfford = coins >= APP_CONFIG.SLOT_UNLOCK_COST;
  const [shake, setShake] = useState(false);

  return (
    <div
      className="absolute inset-0 z-40 pointer-events-auto animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={t.unlockSlotTitle}
    >
      <div className="absolute inset-0 animate-dialog-pop">
        <div className="dialog-body-pale absolute left-[95px] top-[585px] w-[530px] h-[465px]" />

        <div className="dialog-tab-header absolute left-[135px] top-[495px] w-[450px] h-[96px] flex items-center justify-center px-4 z-10">
          <h2 className="font-display text-white text-[42px] leading-none stroke-blue truncate px-10">
            {t.unlockSlotTitle}
          </h2>
          <button
            type="button"
            onClick={() => {
              audio.click();
              onClose();
            }}
            aria-label={t.close}
            className="absolute end-3.5 w-[56px] h-[56px] rounded-full bg-[#123D85]/45 flex items-center justify-center cursor-pointer"
          >
            <CloseIcon className="w-[32px] h-[32px] text-white" />
          </button>
        </div>

        <div className="absolute left-[125px] top-[620px] w-[470px] h-[405px] flex flex-col items-center justify-between py-2 text-center z-10">
          <SlotIcon className="w-[126px] h-[126px]" />
          <p className="font-body font-bold text-[#1B427D] text-[28px] leading-snug">
            {t.unlockSlotConfirm.replace('{cost}', String(APP_CONFIG.SLOT_UNLOCK_COST))}
          </p>
          {!canAfford && (
            <p className="font-display text-[#D9202B] text-[24px]">{t.notEnoughCoins}</p>
          )}
          <div className="flex items-center gap-4 w-full justify-center">
            <button
              type="button"
              onClick={() => {
                audio.click();
                onClose();
              }}
              className="glossy-blue flex-1 h-[86px] rounded-[26px] flex items-center justify-center cursor-pointer"
            >
              <span className="font-display text-white text-[32px] leading-none stroke-blue">
                {t.cancel}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (!canAfford) {
                  audio.blocked();
                  setShake(false);
                  window.requestAnimationFrame(() => setShake(true));
                  return;
                }
                audio.unlockSlot();
                onConfirm();
              }}
              className={`${canAfford ? 'glossy-green' : 'glossy-disabled'} ${
                shake ? 'animate-shake' : ''
              } flex-1 h-[86px] rounded-[26px] flex items-center justify-center gap-2 cursor-pointer`}
            >
              <CoinIcon className="w-[34px] h-[34px]" />
              <span className="font-display text-white text-[32px] leading-none stroke-green">
                {APP_CONFIG.SLOT_UNLOCK_COST}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface LegalDialogProps {
  t: TranslationDict;
  kind: 'privacy' | 'terms' | 'about';
  onClose: () => void;
}

export function LegalDialog({t, kind, onClose}: LegalDialogProps) {
  const title = kind === 'privacy' ? t.privacyPolicy : kind === 'terms' ? t.termsOfService : t.about;
  const paragraphs = kind === 'privacy' ? t.privacyBody : kind === 'terms' ? t.termsBody : t.aboutBody;

  return (
    <div
      className="absolute inset-0 z-50 pointer-events-auto animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="absolute inset-0 animate-dialog-pop">
        <div className="dialog-body-pale absolute left-[52px] top-[310px] w-[616px] h-[950px]" />

        <div className="dialog-tab-header absolute left-[95px] top-[218px] w-[530px] h-[98px] flex items-center justify-center px-5 z-10">
          <h2 className="font-display text-white text-[42px] leading-none stroke-blue truncate px-12">
            {title}
          </h2>
          <button
            type="button"
            onClick={() => {
              audio.click();
              onClose();
            }}
            aria-label={t.close}
            className="absolute end-4 w-[58px] h-[58px] rounded-full bg-[#123D85]/45 flex items-center justify-center cursor-pointer"
          >
            <CloseIcon className="w-[34px] h-[34px] text-white" />
          </button>
        </div>

        <div className="absolute left-[82px] top-[348px] w-[556px] h-[882px] flex flex-col gap-5 z-10">
          {/* App brand header featuring user logo */}
          <div className="flex items-center gap-4 bg-white border-[4px] border-[#96CCF5] rounded-[24px] p-4 shrink-0">
            <LogoBadge className="w-[74px] h-[74px]" />
            <div>
              <p className="font-display text-[#16458F] text-[36px] leading-none">{APP_CONFIG.NAME}</p>
              <p className="font-body font-bold text-[#2F64AD] text-[22px] mt-1">
                {t.developerLabel}: {APP_CONFIG.DEVELOPER}
              </p>
              <p className="font-body font-semibold text-[#5579A8] text-[20px]">
                {t.version} {APP_CONFIG.VERSION}
              </p>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto busly-scroll pe-3 flex flex-col gap-4">
            {paragraphs.map((p, idx) => (
              <p key={idx} className="font-body font-semibold text-[#1E3B66] text-[25px] leading-relaxed">
                {p}
              </p>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              audio.click();
              onClose();
            }}
            className="glossy-blue w-full h-[84px] rounded-[26px] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <span className="font-display text-white text-[36px] leading-none stroke-blue">
              {t.close}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

interface AllClearedDialogProps {
  t: TranslationDict;
  rewardCoins: number;
  onAwardCoins: (amount: number) => void;
  onReplay: () => void;
}

export function AllClearedDialog({t, rewardCoins, onAwardCoins, onReplay}: AllClearedDialogProps) {
  const gradId = useId();
  const grantedRef = useRef(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!grantedRef.current) {
        grantedRef.current = true;
        audio.coin();
        onAwardCoins(rewardCoins);
      }
    }, 320);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleReplay = () => {
    audio.click();
    if (!grantedRef.current) {
      grantedRef.current = true;
      onAwardCoins(rewardCoins);
    }
    onReplay();
  };

  return (
    <div
      className="absolute inset-0 z-40 pointer-events-auto animate-fade-in overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={t.allClearedTitle}
    >
      <div className="absolute inset-0 animate-dialog-pop">
        {/* Crown */}
        <div className="absolute left-1/2 -translate-x-1/2 top-[220px] w-[340px] h-[200px] flex items-center justify-center">
          <WingedCrownIcon className="w-[340px] h-[200px] drop-shadow-[0_12px_18px_rgba(0,0,0,0.45)]" />
        </div>

        {/* Grand celebration ribbon */}
        <div className="absolute left-[36px] top-[406px] w-[648px] h-[142px] flex items-center justify-center">
          <svg viewBox="0 0 600 135" className="absolute inset-0 w-full h-full" aria-hidden="true">
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FF7B24" />
                <stop offset="48%" stopColor="#D91E30" />
                <stop offset="100%" stopColor="#800C1C" />
              </linearGradient>
            </defs>
            <polygon points="8,36 96,26 96,114 8,124 38,80" fill="#8C0E1E" stroke="#4F0610" strokeWidth="6" strokeLinejoin="round" />
            <polygon points="592,36 504,26 504,114 592,124 562,80" fill="#8C0E1E" stroke="#4F0610" strokeWidth="6" strokeLinejoin="round" />
            <path
              d="M52 24 Q300 4 548 24 L536 112 Q300 94 64 112 Z"
              fill={`url(#${gradId})`}
              stroke="#FFD43B"
              strokeWidth="9"
              strokeLinejoin="round"
            />
            <path
              d="M52 24 Q300 4 548 24 L536 112 Q300 94 64 112 Z"
              fill="none"
              stroke="#630812"
              strokeWidth="4"
              strokeLinejoin="round"
            />
          </svg>
          <span className="relative font-display text-[#FFE97D] text-[44px] leading-none tracking-wide stroke-red text-center px-12 -mt-2">
            {t.allClearedTitle}
          </span>
        </div>

        {/* Level 1000 badge */}
        <div className="absolute left-1/2 -translate-x-1/2 top-[564px] flex items-center gap-3 bg-[#153166]/90 border-[3px] border-[#FFD43B] rounded-full px-6 py-2 shadow-[0_6px_0_rgba(8,18,40,0.45)]">
          <LogoBadge className="w-[46px] h-[46px]" />
          <span className="font-display text-white text-[34px] leading-none stroke-sm whitespace-nowrap">
            {t.level} 1000
          </span>
        </div>

        {/* Coin stack reward */}
        <div className="absolute left-[235px] top-[652px] w-[250px] flex flex-col items-center gap-2">
          <CoinStackIcon className="w-[170px] h-[145px] drop-shadow-[0_12px_14px_rgba(0,0,0,0.45)]" />
          <span className="font-display text-[#FFE45E] text-[64px] leading-none stroke-dark">
            +{rewardCoins}
          </span>
        </div>

        {/* Completion message card */}
        <div className="starter-card absolute left-[76px] top-[904px] w-[568px] px-7 py-6 text-center">
          <p className="font-display text-[#7A3500] text-[31px] leading-snug">
            {t.allClearedDesc}
          </p>
        </div>

        {/* Replay Level 1000 button */}
        <button
          type="button"
          onClick={handleReplay}
          className="glossy-green absolute left-[120px] top-[1098px] w-[480px] h-[112px] rounded-[34px] flex items-center justify-center gap-3.5 cursor-pointer"
        >
          <RestartIcon className="w-[44px] h-[44px]" />
          <span className="font-display text-white text-[38px] leading-none stroke-green">
            {t.replayLevel1000}
          </span>
        </button>
      </div>
    </div>
  );
}

