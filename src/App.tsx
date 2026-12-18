import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {DevToolsPanel} from './components/DevToolsPanel';
import {
  CoinIcon,
  DoubleFlameIcon,
  FlameIcon,
  GearIcon,
  PassengersBoosterIcon,
  RestartIcon,
  SkullIcon,
  SortBoosterIcon,
  VipBoosterIcon,
} from './components/Icons';
import {
  AllClearedDialog,
  FailDialog,
  LanguageDialog,
  LegalDialog,
  ReplayConfirmDialog,
  SettingsDialog,
  ShopDialog,
  UnlockConfirmDialog,
} from './components/Modals';
import {SplashScreen} from './components/SplashScreen';
import {WinDialog} from './components/WinDialog';
import {APP_CONFIG, DEV_TOOLS, getThemeForLevel, STAGE} from './config/constants';
import {BuslyEngine} from './game/BuslyEngine';
import {getCompactLevel, getLevelCount} from './game/levelLoader';
import {getRewardCoinsForLevel, getTierForLevel, isHardOrAbove} from './game/levelSpecs';
import {usePWAInstall} from './hooks/usePWAInstall';
import {isRtlLanguage, TRANSLATIONS, type TranslationDict} from './i18n/translations';
import {audio} from './services/audio';
import {loadSaveState, persistSaveState} from './services/storage';
import type {
  BoosterType,
  GameScreen,
  LanguageCode,
  ModalType,
  SaveState,
  TierId,
} from './types/game';

interface ToastState {
  id: number;
  text: string;
}

export default function App() {
  const [save, setSave] = useState<SaveState>(() => loadSaveState());
  const [screen, setScreen] = useState<GameScreen>('splash');
  const [hasEnteredGame, setHasEnteredGame] = useState(false);
  const [activeLevel, setActiveLevel] = useState<number>(() => save.level);
  const [completedLevel, setCompletedLevel] = useState<number>(1);
  const [modal, setModal] = useState<ModalType>(null);
  const [previousModal, setPreviousModal] = useState<ModalType>(null);
  const [vipActive, setVipActive] = useState(false);
  const [rushStage, setRushStage] = useState<0 | 1 | 2 | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [coinPopKey, setCoinPopKey] = useState(0);
  const [tutorialHint, setTutorialHint] = useState<1 | 2 | null>(null);
  const [stageScale, setStageScale] = useState(1);
  const [tierBanner, setTierBanner] = useState<{id: number; tier: 'hard' | 'superHard' | 'extreme'} | null>(null);
  const [devOpen, setDevOpen] = useState(false);
  const [autoSolving, setAutoSolving] = useState(false);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const coinPillRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BuslyEngine | null>(null);
  const saveRef = useRef<SaveState>(save);
  const screenRef = useRef<GameScreen>(screen);
  const syncLayoutRef = useRef<() => void>(() => {});
  const toastTimerRef = useRef<number | null>(null);
  const tutorialTimerRef = useRef<number | null>(null);
  const rushTimersRef = useRef<number[]>([]);
  const toastSeqRef = useRef(0);
  const bannerTimerRef = useRef<number | null>(null);
  const unlockToastTimerRef = useRef<number | null>(null);
  const bannerSeqRef = useRef(0);
  const longPressTimerRef = useRef<number | null>(null);
  const enteredBannerShownRef = useRef(false);

  saveRef.current = save;
  screenRef.current = screen;

  const t = TRANSLATIONS[save.settings.language];
  const isRtl = isRtlLanguage(save.settings.language);
  const maxLevel = getLevelCount();
  const activeEntry = useMemo(() => getCompactLevel(activeLevel), [activeLevel]);
  const activeTier: TierId = activeEntry.t;
  const theme = useMemo(() => getThemeForLevel(activeLevel), [activeLevel]);
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();

  const clearRushTimers = useCallback(() => {
    for (const id of rushTimersRef.current) window.clearTimeout(id);
    rushTimersRef.current = [];
  }, []);

  const clearTierTimers = useCallback(() => {
    if (bannerTimerRef.current !== null) {
      window.clearTimeout(bannerTimerRef.current);
      bannerTimerRef.current = null;
    }
    if (unlockToastTimerRef.current !== null) {
      window.clearTimeout(unlockToastTimerRef.current);
      unlockToastTimerRef.current = null;
    }
  }, []);

  const cancelLongPress = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  const clearToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const showToast = useCallback((text: string) => {
    toastSeqRef.current += 1;
    setToast({id: toastSeqRef.current, text});
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 1880);
  }, []);

  const showToastByKey = useCallback(
    (key: string) => {
      const dict = TRANSLATIONS[saveRef.current.settings.language] as unknown as Record<string, unknown>;
      const val = dict[key];
      if (typeof val === 'string') showToast(val);
    },
    [showToast],
  );

  const triggerLevelStartEffects = useCallback(
    (lvl: number, isDevJump: boolean) => {
      const tier = getTierForLevel(lvl);
      clearTierTimers();
      setTierBanner(null);

      const hardBanner = isHardOrAbove(tier);
      if (hardBanner) {
        bannerSeqRef.current += 1;
        setTierBanner({id: bannerSeqRef.current, tier});
        audio.tierSting(tier);
        bannerTimerRef.current = window.setTimeout(() => {
          setTierBanner(null);
          bannerTimerRef.current = null;
        }, 1550);
      }

      if (!isDevJump && lvl > 1 && !saveRef.current.unlockedTiers.includes(tier)) {
        setSave((prev) => {
          if (prev.unlockedTiers.includes(tier)) return prev;
          return {
            ...prev,
            unlockedTiers: [...prev.unlockedTiers, tier],
            boosters: {
              sort: prev.boosters.sort + 1,
              vip: prev.boosters.vip + 1,
              passengers: prev.boosters.passengers + 1,
            },
          };
        });
        unlockToastTimerRef.current = window.setTimeout(() => {
          showToastByKey('toastNewTierUnlocked');
          unlockToastTimerRef.current = null;
        }, hardBanner ? 1550 : 180);
      }
    },
    [clearTierTimers, showToastByKey],
  );

  // Persist save state & sync WebAudio preferences
  useEffect(() => {
    persistSaveState(save);
    audio.configure({
      sound: save.settings.sound,
      music: save.settings.music,
      vibration: save.settings.vibration,
    });
  }, [save]);

  // Sync seamless outer margin background & browser theme-color meta tag
  useEffect(() => {
    const bg = screen === 'game' ? theme.pavementLower : '#2A8CF0';
    document.documentElement.style.setProperty('--stage-bg', bg);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', bg);
  }, [screen, theme.pavementLower]);

  // Sync document language attribute
  useEffect(() => {
    document.documentElement.lang = save.settings.language;
  }, [save.settings.language]);

  // Uniformly scale exact 720x1600 logical stage inside full-bleed viewport
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const updateScale = () => {
      const style = window.getComputedStyle(el);
      const padLeft = parseFloat(style.paddingLeft || '0');
      const padRight = parseFloat(style.paddingRight || '0');
      const padTop = parseFloat(style.paddingTop || '0');
      const padBottom = parseFloat(style.paddingBottom || '0');
      const availW = Math.max(100, el.clientWidth - padLeft - padRight);
      const availH = Math.max(100, el.clientHeight - padTop - padBottom);
      const s = Math.min(availW / STAGE.W, availH / STAGE.H);
      const ox = padLeft + (availW - STAGE.W * s) * 0.5;
      const oy =
        screenRef.current === 'game'
          ? padTop + (availH > STAGE.H * s ? Math.min(18, (availH - STAGE.H * s) * 0.05) : 0)
          : padTop + (availH - STAGE.H * s) * 0.5;
      document.documentElement.style.setProperty('--stage-scale', s.toFixed(5));
      document.documentElement.style.setProperty('--stage-x', `${ox.toFixed(2)}px`);
      document.documentElement.style.setProperty('--stage-y', `${oy.toFixed(2)}px`);
      setStageScale(s);
      engineRef.current?.resize(el.clientWidth, el.clientHeight, ox, oy, s);
    };
    syncLayoutRef.current = updateScale;
    updateScale();
    const ro = new ResizeObserver(updateScale);
    ro.observe(el);
    window.addEventListener('orientationchange', updateScale);
    return () => {
      ro.disconnect();
      window.removeEventListener('orientationchange', updateScale);
    };
  }, []);

  // Re-anchor vertical offset when switching between splash/loading and gameplay
  useEffect(() => {
    syncLayoutRef.current();
  }, [screen]);

  // Pause simulation & audio cleanly when tab is hidden
  useEffect(() => {
    const onVisibility = () => {
      const hidden = document.hidden;
      audio.setHidden(hidden);
      engineRef.current?.setPaused(hidden);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Mount Canvas 2D engine once the player enters the game (stays mounted underneath replay loading screen)
  useEffect(() => {
    if (!hasEnteredGame) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new BuslyEngine(canvas, {
      onWin: (lvl) => {
        clearToast();
        clearTierTimers();
        setTierBanner(null);
        setCompletedLevel(lvl);
        setVipActive(false);
        setTutorialHint(null);
        setSave((prev) => ({
          ...prev,
          level: Math.min(maxLevel, Math.max(prev.level, lvl + 1)),
        }));
        setModal(lvl >= maxLevel ? 'allCleared' : 'win');
      },
      onLose: () => {
        clearToast();
        clearTierTimers();
        setTierBanner(null);
        setVipActive(false);
        setModal('fail');
      },
      onLockedSlotTap: () => {
        clearToast();
        setModal('unlockConfirm');
      },
      onVipStateChange: (active) => {
        setVipActive(active);
      },
      onVipUsed: () => {
        setSave((prev) => ({
          ...prev,
          boosters: {
            ...prev.boosters,
            vip: Math.max(0, prev.boosters.vip - 1),
          },
        }));
      },
      onTutorialStep: (lvl, remaining) => {
        if (lvl === 1) {
          if (remaining <= 0) {
            setTutorialHint(null);
            setSave((prev) => (prev.tutorialLevel1Seen ? prev : {...prev, tutorialLevel1Seen: true}));
          }
        } else if (lvl === 2) {
          setSave((prev) => (prev.tutorialLevel2Seen ? prev : {...prev, tutorialLevel2Seen: true}));
          setTutorialHint(2);
          if (tutorialTimerRef.current !== null) window.clearTimeout(tutorialTimerRef.current);
          tutorialTimerRef.current = window.setTimeout(() => setTutorialHint(null), 3200);
        }
      },
      onToast: (key) => {
        showToastByKey(key);
      },
      onAutoSolveChange: setAutoSolving,
    });

    engineRef.current = engine;
    engine.setUnlockLabel(TRANSLATIONS[saveRef.current.settings.language].unlock);
    syncLayoutRef.current();
    const cur = saveRef.current;
    engine.loadLevel(activeLevel, cur.unlockedSlots, {
      tutorial1: !cur.tutorialLevel1Seen,
      tutorial2: !cur.tutorialLevel2Seen,
    });
    if (activeLevel === 1 && !cur.tutorialLevel1Seen) {
      setTutorialHint(1);
    }
    if (!enteredBannerShownRef.current) {
      enteredBannerShownRef.current = true;
      triggerLevelStartEffects(activeLevel, false);
    }
    engine.start();

    return () => {
      clearRushTimers();
      clearTierTimers();
      engine.destroy();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasEnteredGame]);

  // Sync localized UNLOCK label & unlocked bay count into engine
  useEffect(() => {
    engineRef.current?.setUnlockLabel(t.unlock);
  }, [t.unlock]);

  useEffect(() => {
    engineRef.current?.setUnlockedSlots(save.unlockedSlots);
  }, [save.unlockedSlots]);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (tutorialTimerRef.current !== null) window.clearTimeout(tutorialTimerRef.current);
      clearRushTimers();
      clearTierTimers();
      cancelLongPress();
    };
  }, [cancelLongPress, clearRushTimers, clearTierTimers]);

  // Keyboard Escape handler for dismissing modals, dev panel, or cancelling VIP mode
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (screen !== 'game') return;
      if (modal === 'privacy' || modal === 'terms' || modal === 'about' || modal === 'language') {
        setModal(previousModal ?? 'settings');
      } else if (
        modal === 'settings' ||
        modal === 'replayConfirm' ||
        modal === 'shop' ||
        modal === 'unlockConfirm'
      ) {
        setModal(null);
      } else if (devOpen) {
        setDevOpen(false);
      } else if (vipActive) {
        engineRef.current?.toggleVipMode(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [devOpen, modal, previousModal, screen, vipActive]);

  const loadFreshLevel = useCallback(
    (rawLvl: number, isDevJump = false) => {
      const lvl = Math.max(1, Math.min(maxLevel, Math.floor(rawLvl)));
      clearRushTimers();
      clearTierTimers();
      clearToast();
      setTierBanner(null);
      setRushStage(null);
      setVipActive(false);
      setAutoSolving(false);
      setModal(null);
      setActiveLevel(lvl);
      const cur = saveRef.current;
      engineRef.current?.loadLevel(lvl, cur.unlockedSlots, {
        tutorial1: lvl === 1 && !cur.tutorialLevel1Seen,
        tutorial2: lvl === 2 && !cur.tutorialLevel2Seen,
      });
      setTutorialHint(lvl === 1 && !cur.tutorialLevel1Seen ? 1 : null);
      triggerLevelStartEffects(lvl, isDevJump);
    },
    [clearRushTimers, clearTierTimers, clearToast, maxLevel, triggerLevelStartEffects],
  );

  const handlePlay = useCallback(() => {
    setHasEnteredGame(true);
    setScreen('game');
  }, []);

  const handleConfirmReplay = useCallback(() => {
    clearRushTimers();
    clearTierTimers();
    clearToast();
    setTierBanner(null);
    setRushStage(null);
    setVipActive(false);
    setAutoSolving(false);
    setModal(null);
    setTutorialHint(null);
    engineRef.current?.toggleVipMode(false);
    setScreen('loading');
  }, [clearRushTimers, clearTierTimers, clearToast]);

  const handleReloadComplete = useCallback(() => {
    loadFreshLevel(activeLevel);
    setScreen('game');
  }, [activeLevel, loadFreshLevel]);

  const handleAwardCoins = useCallback((amount: number) => {
    setSave((prev) => ({...prev, coins: prev.coins + amount}));
    setCoinPopKey((k) => k + 1);
  }, []);

  const handleClaimStarterPack = useCallback(() => {
    setSave((prev) => {
      if (prev.welcomeGiftClaimed) return prev;
      return {
        ...prev,
        welcomeGiftClaimed: true,
        coins: prev.coins + APP_CONFIG.WELCOME_GIFT_COINS,
        boosters: {
          sort: prev.boosters.sort + APP_CONFIG.WELCOME_GIFT_BOOSTERS,
          vip: prev.boosters.vip + APP_CONFIG.WELCOME_GIFT_BOOSTERS,
          passengers: prev.boosters.passengers + APP_CONFIG.WELCOME_GIFT_BOOSTERS,
        },
      };
    });
    setCoinPopKey((k) => k + 1);
    showToastByKey('toastGiftClaimed');
  }, [showToastByKey]);

  const handleNextLevel = useCallback(() => {
    loadFreshLevel(completedLevel + 1);
  }, [completedLevel, loadFreshLevel]);

  const handleToggleSetting = useCallback((key: 'sound' | 'music' | 'vibration') => {
    setSave((prev) => {
      const nextVal = !prev.settings[key];
      const updated = {...prev, settings: {...prev.settings, [key]: nextVal}};
      audio.configure({
        sound: updated.settings.sound,
        music: updated.settings.music,
        vibration: updated.settings.vibration,
      });
      if (key === 'vibration' && nextVal) audio.vibrate(18);
      if (key !== 'sound' || nextVal) audio.click();
      return updated;
    });
  }, []);

  const handleSelectLanguage = useCallback((code: LanguageCode) => {
    setSave((prev) => ({...prev, settings: {...prev.settings, language: code}}));
    setModal('settings');
  }, []);

  const unlockNextSlot = useCallback(
    (closeModal: boolean) => {
      const cur = saveRef.current;
      if (cur.unlockedSlots >= APP_CONFIG.TOTAL_SLOTS) return;
      if (cur.coins < APP_CONFIG.SLOT_UNLOCK_COST) {
        audio.blocked();
        showToastByKey('notEnoughCoins');
        return;
      }
      const newIdx = cur.unlockedSlots;
      audio.unlockSlot();
      setSave((prev) => ({
        ...prev,
        coins: prev.coins - APP_CONFIG.SLOT_UNLOCK_COST,
        unlockedSlots: prev.unlockedSlots + 1,
      }));
      engineRef.current?.spawnUnlockBurst(newIdx);
      showToastByKey('toastSlotUnlocked');
      if (closeModal) setModal(null);
    },
    [showToastByKey],
  );

  const handleBuyBooster = useCallback(
    (type: BoosterType) => {
      const cur = saveRef.current;
      if (cur.coins < APP_CONFIG.BOOSTER_COST) {
        showToastByKey('notEnoughCoins');
        return;
      }
      audio.coin();
      setSave((prev) => ({
        ...prev,
        coins: prev.coins - APP_CONFIG.BOOSTER_COST,
        boosters: {
          ...prev.boosters,
          [type]: prev.boosters[type] + 1,
        },
      }));
      showToastByKey('toastPurchased');
    },
    [showToastByKey],
  );

  const handleBoosterPress = useCallback(
    (type: BoosterType) => {
      if (screen !== 'game' || modal !== null || rushStage !== null) return;
      const engine = engineRef.current;
      if (!engine) return;
      audio.unlock();

      const count = saveRef.current.boosters[type];
      if (type === 'vip' && vipActive) {
        engine.toggleVipMode(false);
        return;
      }
      if (count <= 0) {
        audio.click();
        setModal('shop');
        return;
      }

      if (type === 'sort') {
        const acted = engine.useSort();
        if (acted) {
          setSave((prev) => ({
            ...prev,
            boosters: {...prev.boosters, sort: Math.max(0, prev.boosters.sort - 1)},
          }));
        }
        return;
      }

      if (type === 'vip') {
        engine.toggleVipMode(true);
        return;
      }

      // Passengers Rush: verify at least one parked vehicle has free seats before consuming
      if (!engine.canTriggerPassengersRush()) {
        audio.blocked();
        showToastByKey('toastParkFirst');
        return;
      }

      if (vipActive) engine.toggleVipMode(false);
      engine.setRushBannerBusy(true);
      setSave((prev) => ({
        ...prev,
        boosters: {...prev.boosters, passengers: Math.max(0, prev.boosters.passengers - 1)},
      }));

      clearRushTimers();
      setRushStage(0);
      audio.trafficBeep(0);

      rushTimersRef.current.push(
        window.setTimeout(() => {
          setRushStage(1);
          audio.trafficBeep(1);
        }, 400),
      );
      rushTimersRef.current.push(
        window.setTimeout(() => {
          setRushStage(2);
          audio.trafficBeep(2);
        }, 800),
      );
      rushTimersRef.current.push(
        window.setTimeout(() => {
          engineRef.current?.executePassengersRush();
        }, 1020),
      );
      rushTimersRef.current.push(
        window.setTimeout(() => {
          setRushStage(null);
          engineRef.current?.setRushBannerBusy(false);
        }, 1360),
      );
    },
    [clearRushTimers, modal, rushStage, screen, showToastByKey, vipActive],
  );

  const handleInstall = useCallback(async () => {
    await install();
  }, [install]);

  const langClass = isRtl ? 'lang-rtl' : save.settings.language === 'hi' ? 'lang-hi' : '';
  const coinFontSize = save.coins >= 10000 ? 'text-[26px]' : save.coins >= 1000 ? 'text-[30px]' : 'text-[35px]';

  const getBoosterBadge = (count: number) => (count > 0 ? String(count) : '+');

  return (
    <div
      ref={viewportRef}
      className={`fixed inset-0 w-full h-[100dvh] overflow-hidden safe-viewport ${
        screen === 'game' ? 'stage-outer-game' : 'bg-splash-sky'
      } ${langClass}`}
    >
      {/* Full-bleed HTML5 Canvas 2D scene filling edge-to-edge on all aspect ratios */}
      {hasEnteredGame && (
        <canvas
          ref={canvasRef}
          onPointerDown={(e) => engineRef.current?.handlePointerDown(e.clientX, e.clientY)}
          className="absolute inset-0 w-full h-full block touch-none cursor-pointer z-0"
        />
      )}

      {/* Exact 720x1600 uniformly scaled logical overlay stage */}
      <div
        className={`stage-720x1600 z-10 ${
          screen === 'game' ? 'overflow-visible pointer-events-none' : 'overflow-hidden pointer-events-auto'
        }`}
      >
        {/* Gameplay HUD overlays (exact 720x1600 coordinates; fixed LTR row layout) */}
        {hasEnteredGame && screen === 'game' && (
          <>
            {/* Coin pill (x 22-200, y 66-126) with overlapping 64px gold coin & green "+" badge */}
            <div
              ref={coinPillRef}
              dir="ltr"
              className={`absolute left-[22px] top-[66px] w-[178px] h-[60px] ${
                modal === 'win' || modal === 'allCleared'
                  ? 'z-50 pointer-events-none'
                  : 'z-20 pointer-events-auto'
              }`}
            >
              <button
                type="button"
                disabled={modal !== null || rushStage !== null}
                onClick={() => {
                  audio.click();
                  clearToast();
                  setModal('shop');
                }}
                aria-label={`${t.shop} — ${save.coins}`}
                className="hud-coin-pill relative w-full h-full flex items-center justify-center ps-[56px] pe-[14px] cursor-pointer active:scale-95 transition-transform after:content-[''] after:absolute after:-inset-2"
              >
                <span className="absolute -left-[8px] top-1/2 -translate-y-1/2 w-[64px] h-[64px] pointer-events-none">
                  <CoinIcon className="w-[64px] h-[64px]" />
                </span>
                {modal !== 'win' && modal !== 'allCleared' && (
                  <span
                    aria-hidden="true"
                    className="absolute left-[36px] top-[34px] w-[28px] h-[28px] rounded-full bg-gradient-to-b from-[#55F244] to-[#0FA806] border-[2.5px] border-white ring-[2px] ring-[#0D7006] shadow-[0_2px_4px_rgba(10,30,18,0.35)] flex items-center justify-center pointer-events-none"
                  >
                    <span className="font-display text-white text-[21px] leading-none -mt-0.5">+</span>
                  </span>
                )}
                <span
                  key={coinPopKey}
                  className={`relative z-10 font-display text-white ${coinFontSize} leading-none stroke-sm animate-coin-pop tabular-nums`}
                >
                  {save.coins}
                </span>
              </button>
            </div>

            {/* Centered "Level N" at (360, 97); long-press opens dev tools when DEV_TOOLS is true */}
            <div
              dir={isRtl ? 'rtl' : 'ltr'}
              onPointerDown={() => {
                if (!DEV_TOOLS) return;
                cancelLongPress();
                longPressTimerRef.current = window.setTimeout(() => {
                  longPressTimerRef.current = null;
                  setDevOpen((v) => !v);
                }, 550);
              }}
              onPointerUp={cancelLongPress}
              onPointerLeave={cancelLongPress}
              onPointerCancel={cancelLongPress}
              className={`absolute left-1/2 -translate-x-1/2 top-[66px] h-[62px] px-4 flex items-center justify-center z-20 select-none ${
                DEV_TOOLS ? 'pointer-events-auto touch-none cursor-pointer' : 'pointer-events-none'
              }`}
            >
              <h1 className="font-display text-white text-[40px] leading-none tracking-wide stroke-dark whitespace-nowrap">
                {t.level} {activeLevel}
              </h1>
            </div>

            {/* Tier tag directly under "Level N" for Hard, Super Hard, and Extreme */}
            {isHardOrAbove(activeTier) && (
              <div
                dir={isRtl ? 'rtl' : 'ltr'}
                className={`absolute left-1/2 -translate-x-1/2 top-[128px] z-20 pointer-events-none rounded-[12px] px-3 py-1 flex items-center gap-1.5 ${
                  activeTier === 'hard'
                    ? 'tier-tag-hard'
                    : activeTier === 'superHard'
                      ? 'tier-tag-superhard'
                      : 'tier-tag-extreme'
                }`}
              >
                {activeTier === 'hard' && <FlameIcon className="w-[22px] h-[22px] shrink-0" />}
                {activeTier === 'superHard' && <DoubleFlameIcon className="w-[26px] h-[22px] shrink-0" />}
                {activeTier === 'extreme' && <SkullIcon className="w-[22px] h-[22px] shrink-0" />}
                <span className="font-display text-white text-[20px] leading-none tracking-wider stroke-sm whitespace-nowrap">
                  {activeTier === 'hard'
                    ? t.tierHard
                    : activeTier === 'superHard'
                      ? t.tierSuperHard
                      : t.tierExtreme}
                </span>
              </div>
            )}

            {/* Restart button: glossy blue circle 62px at (582, 96) */}
            <button
              type="button"
              onClick={() => {
                if (modal !== null || rushStage !== null) return;
                audio.click();
                clearToast();
                setModal('replayConfirm');
              }}
              aria-label={t.replay}
              className="glossy-circle-blue absolute left-[551px] top-[65px] w-[62px] h-[62px] flex items-center justify-center z-20 cursor-pointer pointer-events-auto after:content-[''] after:absolute after:-inset-3"
            >
              <RestartIcon className="relative z-10 w-[38px] h-[38px]" />
            </button>

            {/* Settings button: glossy blue circle 62px at (670, 96) */}
            <button
              type="button"
              onClick={() => {
                if (modal !== null || rushStage !== null) return;
                audio.click();
                clearToast();
                setModal('settings');
              }}
              aria-label={t.settings}
              className="glossy-circle-blue absolute left-[639px] top-[65px] w-[62px] h-[62px] flex items-center justify-center z-20 cursor-pointer pointer-events-auto after:content-[''] after:absolute after:-inset-3"
            >
              <GearIcon className="relative z-10 w-[38px] h-[38px]" />
            </button>

            {/* Light-blue VIP instruction banner directly below road strip (y 716) */}
            {vipActive && (
              <div
                dir={isRtl ? 'rtl' : 'ltr'}
                className="absolute left-[-1200px] right-[-1200px] top-[716px] bg-[#D6EEFF] border-y-[3px] border-white shadow-[0_6px_14px_rgba(14,32,64,0.28)] py-1.5 px-6 text-center z-20 pointer-events-none animate-fade-in"
              >
                <p className="font-display text-[#E65C00] text-[25px] leading-tight drop-shadow-[0_2px_0_#FFFFFF] max-w-[680px] mx-auto">
                  {t.vipBanner}
                </p>
              </div>
            )}

            {/* 1.5s pulsing tier start banner on Hard / Super Hard / Extreme */}
            {tierBanner && modal === null && rushStage === null && (
              <div
                key={tierBanner.id}
                dir={isRtl ? 'rtl' : 'ltr'}
                className={`absolute left-[-1200px] right-[-1200px] top-[476px] py-4 px-6 flex items-center justify-center gap-5 z-30 pointer-events-none animate-tier-banner ${
                  tierBanner.tier === 'hard'
                    ? 'tier-banner-hard'
                    : tierBanner.tier === 'superHard'
                      ? 'tier-banner-superhard'
                      : 'tier-banner-extreme'
                }`}
              >
                {tierBanner.tier === 'hard' && <FlameIcon className="w-[52px] h-[52px] shrink-0" />}
                {tierBanner.tier === 'superHard' && <DoubleFlameIcon className="w-[62px] h-[52px] shrink-0" />}
                {tierBanner.tier === 'extreme' && <SkullIcon className="w-[52px] h-[52px] shrink-0" />}
                <span
                  className={`font-display text-[#FFE985] text-[44px] leading-none tracking-wider whitespace-nowrap ${
                    tierBanner.tier === 'hard'
                      ? 'stroke-orange'
                      : tierBanner.tier === 'superHard'
                        ? 'stroke-red'
                        : 'stroke-purple'
                  }`}
                >
                  {tierBanner.tier === 'hard'
                    ? t.bannerHard
                    : tierBanner.tier === 'superHard'
                      ? t.bannerSuperHard
                      : t.bannerExtreme}
                </span>
                {tierBanner.tier === 'hard' && <FlameIcon className="w-[52px] h-[52px] shrink-0" />}
                {tierBanner.tier === 'superHard' && <DoubleFlameIcon className="w-[62px] h-[52px] shrink-0" />}
                {tierBanner.tier === 'extreme' && <SkullIcon className="w-[52px] h-[52px] shrink-0" />}
              </div>
            )}

            {/* "PASSENGERS are coming" dark full-width banner with 3 traffic-light lamps */}
            {rushStage !== null && (
              <div
                dir={isRtl ? 'rtl' : 'ltr'}
                className="absolute left-[-1200px] right-[-1200px] top-[490px] bg-[#0D1B36]/90 border-y-[5px] border-[#FFD147] py-4 px-6 flex items-center justify-center gap-6 z-30 pointer-events-none animate-fade-in shadow-[0_12px_24px_rgba(0,0,0,0.45)]"
              >
                <div className="flex flex-col items-center leading-none">
                  <span className="font-display text-[#FFE047] text-[40px] tracking-wide stroke-dark">
                    {t.passengersBannerLead}
                  </span>
                  <span className="font-display text-white text-[28px] tracking-wide stroke-sm mt-0.5">
                    {t.passengersBannerSub}
                  </span>
                </div>
                <div
                  dir="ltr"
                  className="flex items-center gap-2.5 bg-[#081020] border-[3px] border-[#3F5378] rounded-full px-3.5 py-2"
                  aria-hidden="true"
                >
                  {[0, 1, 2].map((lamp) => {
                    const colorClass =
                      rushStage === 2
                        ? 'bg-[#17D90B] border-[#9CFF94]'
                        : rushStage === 1 && lamp <= 1
                          ? 'bg-[#FF941A] border-[#FFD899]'
                          : rushStage === 0 && lamp === 0
                            ? 'bg-[#FF8A1F] border-[#FFD18A]'
                            : 'bg-[#2A374F] border-[#1A2438]';
                    return (
                      <span
                        key={lamp}
                        className={`w-[36px] h-[36px] rounded-full border-[4px] transition-colors duration-150 ${colorClass}`}
                      />
                    );
                  })}
                </div>
              </div>
            )}

            {/* Tutorial hints (Level 1 tap hint & Level 2 blocked-vehicle hint) */}
            {tutorialHint !== null && modal === null && !vipActive && rushStage === null && (
              <div
                dir={isRtl ? 'rtl' : 'ltr'}
                className={`absolute left-1/2 -translate-x-1/2 ${
                  tutorialHint === 1 ? 'top-[720px] py-1' : 'top-[620px] py-1.5'
                } max-w-[660px] bg-[#16418A]/94 border-[3px] border-[#8BD2FF] rounded-full px-6 text-center shadow-[0_6px_14px_rgba(10,24,52,0.35)] pointer-events-none z-20 animate-fade-in whitespace-nowrap`}
              >
                <p className="font-body font-bold text-white text-[20px] leading-snug">
                  {tutorialHint === 1 ? t.tutorialTap : t.tutorialBlocked}
                </p>
              </div>
            )}

            {/* Booster bar (y 1380-1480): 3 glossy blue buttons (144x100, radius 28) */}
            <BoosterButton
              leftClass="left-[104px]"
              label={t.boosterSort}
              badge={getBoosterBadge(save.boosters.sort)}
              active={false}
              onClick={() => handleBoosterPress('sort')}
            >
              <SortBoosterIcon className="w-[116px] h-[88px]" />
            </BoosterButton>

            <BoosterButton
              leftClass="left-[288px]"
              label={t.boosterVip}
              badge={getBoosterBadge(save.boosters.vip)}
              active={vipActive}
              onClick={() => handleBoosterPress('vip')}
            >
              <VipBoosterIcon className="w-[116px] h-[88px]" />
            </BoosterButton>

            <BoosterButton
              leftClass="left-[472px]"
              label={t.boosterPassengers}
              badge={getBoosterBadge(save.boosters.passengers)}
              active={false}
              onClick={() => handleBoosterPress('passengers')}
            >
              <PassengersBoosterIcon className="w-[116px] h-[88px]" />
            </BoosterButton>
          </>
        )}

        {/* Toast notification centered around y = 640 */}
        {toast && (
          <div
            key={toast.id}
            dir={isRtl ? 'rtl' : 'ltr'}
            role="status"
            aria-live="polite"
            className="animate-toast absolute left-1/2 top-[618px] max-w-[640px] bg-black/74 text-white font-body font-bold text-[26px] leading-snug px-7 py-3 rounded-full text-center shadow-lg z-50 pointer-events-none"
          >
            {toast.text}
          </div>
        )}

        {/* Unified full-bleed dim scrim covering tall/wide viewports cleanly inside stage stacking context */}
        {screen === 'game' && modal !== null && (
          <div
            aria-hidden="true"
            className={`absolute -inset-[2400px] ${
              modal === 'win' || modal === 'allCleared' ? 'bg-[#0B1733]/82' : 'bg-[#0B1733]/75'
            } z-30 pointer-events-auto animate-fade-in`}
          />
        )}

        {/* Dialogs (respect RTL inside dialog overlays) */}
        {screen === 'game' && (
          <div dir={isRtl ? 'rtl' : 'ltr'}>
            {modal === 'win' && (
              <WinDialog
                t={t}
                level={completedLevel}
                rewardCoins={getRewardCoinsForLevel(completedLevel)}
                showStarterPack={!save.welcomeGiftClaimed}
                stageScale={stageScale}
                coinTargetRef={coinPillRef}
                onAwardCoins={handleAwardCoins}
                onClaimStarterPack={handleClaimStarterPack}
                onNext={handleNextLevel}
              />
            )}

            {modal === 'allCleared' && (
              <AllClearedDialog
                t={t}
                rewardCoins={getRewardCoinsForLevel(completedLevel)}
                onAwardCoins={handleAwardCoins}
                onReplay={() => loadFreshLevel(maxLevel)}
              />
            )}

            {modal === 'fail' && (
              <FailDialog
                t={t}
                tier={activeTier}
                canUnlockSlot={save.unlockedSlots < APP_CONFIG.TOTAL_SLOTS}
                coins={save.coins}
                onUnlockSlot={() => unlockNextSlot(true)}
                onRetry={handleConfirmReplay}
              />
            )}

            {modal === 'settings' && (
              <SettingsDialog
                t={t}
                settings={save.settings}
                isInstallable={isInstallable}
                isInstalled={isInstalled}
                isIOS={isIOS}
                onToggle={handleToggleSetting}
                onOpenLanguage={() => {
                  setPreviousModal('settings');
                  setModal('language');
                }}
                onRequestReplay={() => setModal('replayConfirm')}
                onOpenLegal={(kind) => {
                  setPreviousModal('settings');
                  setModal(kind);
                }}
                onInstall={handleInstall}
                onClose={() => setModal(null)}
              />
            )}

            {modal === 'replayConfirm' && (
              <ReplayConfirmDialog
                t={t}
                onConfirm={handleConfirmReplay}
                onClose={() => setModal(null)}
              />
            )}

            {modal === 'language' && (
              <LanguageDialog
                t={t}
                current={save.settings.language}
                onSelect={handleSelectLanguage}
                onClose={() => setModal('settings')}
              />
            )}

            {modal === 'shop' && (
              <ShopDialog
                t={t}
                coins={save.coins}
                boosters={save.boosters}
                unlockedSlots={save.unlockedSlots}
                onBuyBooster={handleBuyBooster}
                onBuySlot={() => unlockNextSlot(false)}
                onClose={() => setModal(null)}
              />
            )}

            {modal === 'unlockConfirm' && (
              <UnlockConfirmDialog
                t={t}
                coins={save.coins}
                onConfirm={() => unlockNextSlot(true)}
                onClose={() => setModal(null)}
              />
            )}

            {(modal === 'privacy' || modal === 'terms' || modal === 'about') && (
              <LegalDialog t={t} kind={modal} onClose={() => setModal('settings')} />
            )}
          </div>
        )}

        {/* Floating Dev Tools panel (long-press "Level N" when DEV_TOOLS is true) */}
        {DEV_TOOLS && devOpen && screen === 'game' && modal === null && (
          <DevToolsPanel
            entry={activeEntry}
            maxLevel={maxLevel}
            autoSolving={autoSolving}
            onJump={(lvl) => loadFreshLevel(lvl, true)}
            onToggleAutoSolve={() => {
              if (autoSolving) engineRef.current?.stopAutoSolve(true);
              else engineRef.current?.startAutoSolve();
            }}
            onClose={() => setDevOpen(false)}
          />
        )}

        {/* Splash & Replay Loading screens */}
        {screen !== 'game' && (
          <div className="absolute inset-0 overflow-hidden z-50 pointer-events-auto">
            <SplashScreen
              t={t as TranslationDict}
              mode={screen === 'splash' ? 'boot' : 'reloading'}
              onPlay={handlePlay}
              onReloadComplete={handleReloadComplete}
            />
          </div>
        )}
      </div>
    </div>
  );
}

interface BoosterButtonProps {
  leftClass: string;
  label: string;
  badge: string;
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}

function BoosterButton({leftClass, label, badge, active, onClick, children}: BoosterButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${label} (${badge})`}
      aria-pressed={active}
      className={`${
        active ? 'glossy-gold ring-[6px] ring-[#FFF099]' : 'glossy-blue'
      } booster-btn absolute ${leftClass} top-[1380px] w-[144px] h-[100px] flex items-center justify-center z-20 cursor-pointer pointer-events-auto`}
    >
      <span className="relative z-10 flex items-center justify-center pointer-events-none">{children}</span>
      <span
        aria-hidden="true"
        className="absolute -top-[12px] -right-[10px] w-[38px] h-[38px] rounded-full bg-gradient-to-b from-[#FF545C] via-[#E61E2A] to-[#BD0F1B] border-[2.5px] border-white shadow-[0_3px_8px_rgba(12,24,48,0.34),inset_0_3px_0_rgba(255,255,255,0.4)] flex items-center justify-center z-20 pointer-events-none"
      >
        <span className="font-display text-white text-[23px] leading-none drop-shadow-[0_1.5px_0_rgba(110,8,16,0.75)]">{badge}</span>
      </span>
    </button>
  );
}
