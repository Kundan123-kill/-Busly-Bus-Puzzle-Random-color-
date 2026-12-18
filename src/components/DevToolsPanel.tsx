import {type FormEvent, useEffect, useState} from 'react';
import type {CompactLevelEntry} from '../types/game';

interface DevToolsPanelProps {
  entry: CompactLevelEntry;
  maxLevel: number;
  autoSolving: boolean;
  onJump: (level: number) => void;
  onToggleAutoSolve: () => void;
  onClose: () => void;
}

const QUICK_LEVELS = [1, 20, 40, 150, 151, 401, 491, 700, 701, 1000] as const;

export function DevToolsPanel({
  entry,
  maxLevel,
  autoSolving,
  onJump,
  onToggleAutoSolve,
  onClose,
}: DevToolsPanelProps) {
  const [value, setValue] = useState(String(entry.l));

  useEffect(() => {
    setValue(String(entry.l));
  }, [entry.l]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = Math.floor(Number(value));
    if (!Number.isFinite(parsed)) return;
    const clamped = Math.max(1, Math.min(maxLevel, parsed));
    setValue(String(clamped));
    onJump(clamped);
  };

  const stats: ReadonlyArray<[string, string]> = [
    ['Tier', entry.t],
    ['Score S', entry.s.toFixed(2)],
    ['Bays', String(entry.b)],
    ['Depth', String(entry.d)],
    ['Traps', `${(entry.tr * 100).toFixed(1)}%`],
    ['Setup', String(entry.sm)],
    ['Solution', String(entry.sol.length)],
    ['Obstacles', String(entry.o?.length ?? 0)],
    ['Grid', `${entry.w}×${entry.h}`],
  ];

  return (
    <div
      dir="ltr"
      role="region"
      aria-label="Developer tools"
      className="dev-panel absolute left-1/2 -translate-x-1/2 top-[172px] w-[620px] rounded-[22px] p-4 z-50 pointer-events-auto text-white font-body"
    >
      <div className="flex items-center justify-between mb-3">
        <span className="font-display text-[24px] tracking-wider text-[#8EC5FF] leading-none">
          DEV TOOLS
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close developer tools"
          className="w-[38px] h-[38px] rounded-full bg-[#243B66] hover:bg-[#315087] border border-[#5B87D1] text-white text-[26px] leading-none flex items-center justify-center cursor-pointer"
        >
          ×
        </button>
      </div>

      <form onSubmit={handleSubmit} className="flex items-center gap-2.5 mb-3">
        <label htmlFor="dev-level-input" className="text-[20px] font-bold text-[#C5D8F5] shrink-0">
          Level (1–{maxLevel}):
        </label>
        <input
          id="dev-level-input"
          type="number"
          min={1}
          max={maxLevel}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="flex-1 min-w-0 h-[44px] rounded-[12px] bg-[#091224] border-2 border-[#4C75B8] px-3 text-[22px] font-bold text-white tabular-nums focus:outline-none focus:border-[#8EC5FF]"
        />
        <button
          type="submit"
          className="h-[44px] px-5 rounded-[12px] bg-[#1F7AE0] hover:bg-[#2E8CF5] border-2 border-[#7CC0FF] font-display text-[22px] leading-none text-white cursor-pointer shrink-0"
        >
          Go
        </button>
      </form>

      <div className="grid grid-cols-5 gap-1.5 mb-3">
        {QUICK_LEVELS.map((lvl) => {
          const active = entry.l === lvl;
          return (
            <button
              key={lvl}
              type="button"
              onClick={() => onJump(Math.min(maxLevel, lvl))}
              className={`h-[34px] rounded-[10px] text-[18px] font-bold tabular-nums border cursor-pointer ${
                active
                  ? 'bg-[#2B82E8] border-[#A8D8FF] text-white'
                  : 'bg-[#192A4A] hover:bg-[#243B66] border-[#3F629E] text-[#D2E2FA]'
              }`}
            >
              L{lvl}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-3 gap-2 mb-3">
        {stats.map(([label, val]) => (
          <div
            key={label}
            className="rounded-[12px] bg-[#0A1428] border border-[#2F4B7D] px-3 py-1.5 flex items-center justify-between gap-2"
          >
            <span className="text-[16px] font-semibold text-[#8EA9D1]">{label}</span>
            <span className="text-[18px] font-extrabold text-white tabular-nums">{val}</span>
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={onToggleAutoSolve}
        className={`w-full h-[48px] rounded-[14px] border-2 font-display text-[24px] leading-none text-white cursor-pointer ${
          autoSolving
            ? 'bg-[#D93829] hover:bg-[#EB4738] border-[#FF9E94]'
            : 'bg-[#179E4B] hover:bg-[#1EB85A] border-[#79F2A6]'
        }`}
      >
        {autoSolving ? 'Stop solution' : 'Show solution'}
      </button>
    </div>
  );
}
