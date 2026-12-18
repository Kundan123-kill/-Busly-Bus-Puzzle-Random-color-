import {APP_CONFIG, LANGUAGES} from '../config/constants';
import {getLevelCount} from '../game/levelLoader';
import {getUnlockedTiersUpTo, TIER_ORDER} from '../game/levelSpecs';
import type {LanguageCode, SaveState, TierId} from '../types/game';

const VALID_LANGS = new Set<string>(LANGUAGES.map((l) => l.code));
const VALID_TIERS = new Set<string>(TIER_ORDER);

export function getDefaultSaveState(): SaveState {
  return {
    level: 1,
    coins: APP_CONFIG.STARTING_COINS,
    boosters: {
      sort: APP_CONFIG.STARTING_BOOSTERS,
      vip: APP_CONFIG.STARTING_BOOSTERS,
      passengers: APP_CONFIG.STARTING_BOOSTERS,
    },
    unlockedSlots: APP_CONFIG.INITIAL_OPEN_SLOTS,
    welcomeGiftClaimed: false,
    settings: {
      sound: true,
      music: true,
      vibration: true,
      language: 'en',
    },
    tutorialLevel1Seen: false,
    tutorialLevel2Seen: false,
    unlockedTiers: ['tutorial'],
  };
}

function clampInt(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(val)));
}

export function loadSaveState(): SaveState {
  const defaults = getDefaultSaveState();
  try {
    if (typeof window === 'undefined' || !window.localStorage) return defaults;
    const raw = window.localStorage.getItem(APP_CONFIG.STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<SaveState> & {
      boosters?: Partial<SaveState['boosters']> & {
        reshuffle?: number;
        airlift?: number;
        crowdCall?: number;
      };
    };
    if (!parsed || typeof parsed !== 'object') return defaults;

    const langRaw = parsed.settings?.language;
    const language: LanguageCode =
      typeof langRaw === 'string' && VALID_LANGS.has(langRaw) ? (langRaw as LanguageCode) : 'en';

    const b = parsed.boosters;
    const maxLevel = Math.max(1, getLevelCount());
    const level = clampInt(parsed.level, 1, maxLevel, defaults.level);
    const unlockedTiers: TierId[] = Array.isArray(parsed.unlockedTiers)
      ? Array.from(
          new Set<TierId>([
            'tutorial',
            ...parsed.unlockedTiers.filter(
              (t): t is TierId => typeof t === 'string' && VALID_TIERS.has(t),
            ),
          ]),
        )
      : getUnlockedTiersUpTo(level);

    return {
      level,
      coins: clampInt(parsed.coins, 0, 9999999, defaults.coins),
      boosters: {
        sort: clampInt(b?.sort ?? b?.reshuffle, 0, 999, defaults.boosters.sort),
        vip: clampInt(b?.vip ?? b?.airlift, 0, 999, defaults.boosters.vip),
        passengers: clampInt(b?.passengers ?? b?.crowdCall, 0, 999, defaults.boosters.passengers),
      },
      unlockedSlots: clampInt(
        parsed.unlockedSlots,
        APP_CONFIG.INITIAL_OPEN_SLOTS,
        APP_CONFIG.TOTAL_SLOTS,
        defaults.unlockedSlots,
      ),
      welcomeGiftClaimed: Boolean(parsed.welcomeGiftClaimed),
      settings: {
        sound: typeof parsed.settings?.sound === 'boolean' ? parsed.settings.sound : true,
        music: typeof parsed.settings?.music === 'boolean' ? parsed.settings.music : true,
        vibration: typeof parsed.settings?.vibration === 'boolean' ? parsed.settings.vibration : true,
        language,
      },
      tutorialLevel1Seen: Boolean(parsed.tutorialLevel1Seen),
      tutorialLevel2Seen: Boolean(parsed.tutorialLevel2Seen),
      unlockedTiers,
    };
  } catch {
    return defaults;
  }
}

export function persistSaveState(state: SaveState): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(APP_CONFIG.STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or private-browsing errors cleanly
  }
}
