import {useId} from 'react';
import {APP_CONFIG} from '../config/constants';

interface IconProps {
  className?: string;
}

export function LogoBadge({className = 'w-14 h-14'}: IconProps) {
  return (
    <img
      src={APP_CONFIG.LOGO_URL}
      alt={APP_CONFIG.NAME}
      draggable={false}
      className={`${className} rounded-[24%] object-cover border-[3px] border-white ring-[3px] ring-[#153166] shadow-[0_4px_0_rgba(12,28,58,0.45)] shrink-0`}
    />
  );
}

export function CoinIcon({className = 'w-12 h-12'}: IconProps) {
  const id = useId();
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-rim`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFF7BD" />
          <stop offset="45%" stopColor="#FFD026" />
          <stop offset="100%" stopColor="#D67E00" />
        </linearGradient>
        <radialGradient id={`${id}-face`} cx="36%" cy="28%" r="72%">
          <stop offset="0%" stopColor="#FFF08A" />
          <stop offset="56%" stopColor="#FFC21A" />
          <stop offset="100%" stopColor="#E08500" />
        </radialGradient>
        <linearGradient id={`${id}-let`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFCE0" />
          <stop offset="100%" stopColor="#FFE169" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="35" r="27" fill="#A65A00" />
      <circle cx="32" cy="31" r="27" fill={`url(#${id}-rim)`} />
      <circle cx="32" cy="31" r="25.5" fill="none" stroke="rgba(255,250,210,0.65)" strokeWidth="1.8" />
      <circle cx="32" cy="31" r="20.5" fill={`url(#${id}-face)`} />
      <circle cx="32" cy="31" r="20.5" fill="none" stroke="#BA6A00" strokeWidth="2" strokeOpacity="0.65" />
      <ellipse cx="23" cy="18.5" rx="10.5" ry="4.6" transform="rotate(-24 23 18.5)" fill="rgba(255,255,255,0.6)" />
      <text
        x="32"
        y="42"
        textAnchor="middle"
        fontFamily="'Lilita One', ui-rounded, sans-serif"
        fontSize="30"
        fontWeight="900"
        fill="#7D3E00"
        fillOpacity="0.82"
      >
        B
      </text>
      <text
        x="32"
        y="40"
        textAnchor="middle"
        fontFamily="'Lilita One', ui-rounded, sans-serif"
        fontSize="30"
        fontWeight="900"
        fill={`url(#${id}-let)`}
        stroke="#964B00"
        strokeWidth="3.6"
        paintOrder="stroke fill"
      >
        B
      </text>
    </svg>
  );
}

export function CoinStackIcon({className = 'w-28 h-24'}: IconProps) {
  return (
    <div className={`relative flex items-center justify-center ${className}`} aria-hidden="true">
      <CoinIcon className="w-[54%] h-[54%] absolute left-[6%] bottom-[10%] -rotate-12" />
      <CoinIcon className="w-[54%] h-[54%] absolute right-[6%] bottom-[10%] rotate-12" />
      <CoinIcon className="w-[62%] h-[62%] absolute top-[6%]" />
      <CoinIcon className="w-[58%] h-[58%] absolute bottom-[2%]" />
    </div>
  );
}

export function RestartIcon({className = 'w-9 h-9'}: IconProps) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <path
        d="M36 24a12 12 0 1 1-3.5-8.5"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="5.8"
        strokeLinecap="round"
      />
      <path
        d="M35.5 8.5v9.8h-9.8"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="5.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function OrangeReplayIcon({className = 'w-32 h-32'}: IconProps) {
  const id = useId();
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-og`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFC95C" />
          <stop offset="50%" stopColor="#FF8A1F" />
          <stop offset="100%" stopColor="#D65200" />
        </linearGradient>
      </defs>
      <circle cx="60" cy="64" r="50" fill="#B5D8EC" />
      <circle cx="60" cy="59" r="50" fill="#FFFFFF" stroke="#9ECBE6" strokeWidth="4" />
      <g transform="translate(60 59)">
        <path
          d="M27 0a27 27 0 1 1-8-19.2"
          fill="none"
          stroke="#7A2D00"
          strokeWidth="20"
          strokeLinecap="round"
        />
        <path
          d="M27 0a27 27 0 1 1-8-19.2"
          fill="none"
          stroke={`url(#${id}-og)`}
          strokeWidth="14"
          strokeLinecap="round"
        />
        <polygon
          points="28,-32 34,-8 10,-15"
          fill={`url(#${id}-og)`}
          stroke="#7A2D00"
          strokeWidth="4"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}

export function GearIcon({className = 'w-9 h-9'}: IconProps) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <path
        fill="#FFFFFF"
        d="M20.4 6.5h7.2l1.2 4.9c1.2.4 2.4.9 3.4 1.5l4.4-2.5 5.1 5.1-2.5 4.4c.6 1 1.1 2.2 1.5 3.4l4.9 1.2v7.2l-4.9 1.2c-.4 1.2-.9 2.4-1.5 3.4l2.5 4.4-5.1 5.1-4.4-2.5c-1 .6-2.2 1.1-3.4 1.5l-1.2 4.9h-7.2l-1.2-4.9c-1.2-.4-2.4-.9-3.4-1.5l-4.4 2.5-5.1-5.1 2.5-4.4c-.6-1-1.1-2.2-1.5-3.4L2.4 31.6v-7.2l4.9-1.2c.4-1.2.9-2.4 1.5-3.4l-2.5-4.4 5.1-5.1 4.4 2.5c1-.6 2.2-1.1 3.4-1.5l1.2-4.9ZM24 20a8 8 0 1 0 0 16 8 8 0 0 0 0-16Z"
        transform="translate(0 -4)"
      />
    </svg>
  );
}

export function CloseIcon({className = 'w-9 h-9'}: IconProps) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <path
        d="M10 10l20 20M30 10L10 30"
        stroke="currentColor"
        strokeWidth="7"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function SoundIcon({enabled, className = 'w-16 h-16'}: IconProps & {enabled: boolean}) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <path
        d="M12 24h11l14-12v40L23 40H12a4 4 0 0 1-4-4v-8a4 4 0 0 1 4-4Z"
        fill="#FFFFFF"
        stroke="#133D82"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      {enabled ? (
        <>
          <path d="M44 23a12 12 0 0 1 0 18" fill="none" stroke="#FFFFFF" strokeWidth="5.5" strokeLinecap="round" />
          <path d="M51 16a21 21 0 0 1 0 32" fill="none" stroke="#FFFFFF" strokeWidth="5.5" strokeLinecap="round" />
        </>
      ) : (
        <path d="M10 10L54 54" stroke="#FF3B47" strokeWidth="7.5" strokeLinecap="round" />
      )}
    </svg>
  );
}

export function MusicIcon({enabled, className = 'w-16 h-16'}: IconProps & {enabled: boolean}) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <path
        d="M24 44V16l26-5v28"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="6.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <ellipse cx="18" cy="46" rx="8.5" ry="6.8" fill="#FFFFFF" stroke="#133D82" strokeWidth="3" />
      <ellipse cx="44" cy="41" rx="8.5" ry="6.8" fill="#FFFFFF" stroke="#133D82" strokeWidth="3" />
      {!enabled && <path d="M10 10L54 54" stroke="#FF3B47" strokeWidth="7.5" strokeLinecap="round" />}
    </svg>
  );
}

export function VibrateIcon({enabled, className = 'w-16 h-16'}: IconProps & {enabled: boolean}) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <rect x="20" y="10" width="24" height="44" rx="6" fill="#FFFFFF" stroke="#133D82" strokeWidth="3.5" />
      <rect x="24" y="16" width="16" height="28" rx="2.5" fill="#9BD8FF" />
      <circle cx="32" cy="49" r="2.2" fill="#133D82" />
      {enabled ? (
        <>
          <path d="M12 21c-4 6-4 16 0 22M52 21c4 6 4 16 0 22" fill="none" stroke="#FFFFFF" strokeWidth="5.2" strokeLinecap="round" />
        </>
      ) : (
        <path d="M10 10L54 54" stroke="#FF3B47" strokeWidth="7.5" strokeLinecap="round" />
      )}
    </svg>
  );
}

export function GlobeIcon({className = 'w-10 h-10'}: IconProps) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <circle cx="24" cy="24" r="18" fill="none" stroke="#FFFFFF" strokeWidth="4.2" />
      <ellipse cx="24" cy="24" rx="8.5" ry="18" fill="none" stroke="#FFFFFF" strokeWidth="3.6" />
      <path d="M7 18h34M7 30h34" stroke="#FFFFFF" strokeWidth="3.6" />
    </svg>
  );
}

export function InstallIcon({className = 'w-8 h-8'}: IconProps) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <path d="M20 6v19M12 18l8 8 8-8" fill="none" stroke="#FFFFFF" strokeWidth="4.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M8 31h24" stroke="#FFFFFF" strokeWidth="4.6" strokeLinecap="round" />
    </svg>
  );
}

export function SortBoosterIcon({className = 'w-20 h-16'}: IconProps) {
  const id = useId();
  return (
    <svg viewBox="0 0 108 82" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-roof`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFF7B8" />
          <stop offset="55%" stopColor="#FFE042" />
          <stop offset="100%" stopColor="#FFC014" />
        </linearGradient>
        <linearGradient id={`${id}-front`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFD92E" />
          <stop offset="65%" stopColor="#FFB00A" />
          <stop offset="100%" stopColor="#DB7D00" />
        </linearGradient>
        <linearGradient id={`${id}-side`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFC114" />
          <stop offset="100%" stopColor="#CC6D00" />
        </linearGradient>
        <linearGradient id={`${id}-glass`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#69D6FF" />
          <stop offset="48%" stopColor="#1D82B8" />
          <stop offset="100%" stopColor="#0E4466" />
        </linearGradient>
        <linearGradient id={`${id}-grn`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#72FF59" />
          <stop offset="55%" stopColor="#22D617" />
          <stop offset="100%" stopColor="#0D9608" />
        </linearGradient>
      </defs>
      {/* Ground contact shadow */}
      <ellipse cx="48" cy="65" rx="34" ry="8" fill="rgba(7,35,84,0.34)" />
      {/* Rear & side wheels */}
      <ellipse cx="24" cy="59" rx="6.5" ry="7.5" fill="#232D3D" />
      <ellipse cx="41" cy="62" rx="7" ry="8" fill="#232D3D" />
      <ellipse cx="42" cy="62" rx="3.4" ry="4" fill="#B8C7D9" />
      <ellipse cx="67" cy="55" rx="6.2" ry="7.2" fill="#232D3D" />
      <ellipse cx="68" cy="55" rx="3" ry="3.5" fill="#B8C7D9" />
      {/* 3/4 yellow bus body: right side face */}
      <path d="M51 22 L76 16 C81 15 84 19 84 25 L82 47 C82 51 79 54 75 55 L50 61 Z" fill={`url(#${id}-side)`} />
      {/* 3/4 yellow bus body: front face */}
      <path d="M18 28 C18 21 22 17 29 17 L48 19 C53 20 55 24 55 30 L54 55 C54 60 50 63 44 62 L23 58 C18 57 16 53 16 48 Z" fill={`url(#${id}-front)`} />
      {/* Glossy roof cap */}
      <path d="M22 22 C24 15 31 12 40 12 L68 12 C76 12 81 15 82 19 L54 24 C50 25 46 25 41 24 Z" fill={`url(#${id}-roof)`} />
      <ellipse cx="49" cy="15.5" rx="18" ry="2.8" fill="rgba(255,255,255,0.62)" />
      {/* Front windshield */}
      <path d="M21 28 C21 25 23 23 26 23.5 L45 25.5 C48 26 50 28 50 31 L49.5 41 C49.5 43.5 47.5 45 45 44.5 L23.5 41.5 C21 41 20 39 20 36.5 Z" fill={`url(#${id}-glass)`} />
      <path d="M25 25 L34 26 L28 41 L22 40 Z" fill="rgba(255,255,255,0.34)" />
      <path d="M37 26.5 L41 27 L35 42 L32 41.5 Z" fill="rgba(255,255,255,0.2)" />
      {/* Side windows */}
      <path d="M57 27 L67 24.5 L66.5 39 L56.5 41.5 Z" fill={`url(#${id}-glass)`} />
      <path d="M70 23.8 L79 21.5 L78.2 35.8 L69.5 38 Z" fill={`url(#${id}-glass)`} />
      <path d="M58.5 27.5 L62.5 26.5 L59.5 39.5 L57.5 40 Z" fill="rgba(255,255,255,0.24)" />
      {/* Grille, headlights & bumper */}
      <rect x="27" y="47" width="14" height="7" rx="2.5" fill="#B56300" />
      <rect x="29" y="48.8" width="10" height="1.5" rx="0.7" fill="#4F2B00" />
      <rect x="29" y="51.4" width="10" height="1.5" rx="0.7" fill="#4F2B00" />
      <ellipse cx="21.5" cy="49" rx="3.4" ry="3.8" fill="#FFFDF0" />
      <ellipse cx="46.5" cy="52" rx="3.8" ry="4.2" fill="#FFFDF0" />
      <path d="M16 54 L51 60 L50 64 L16 58 Z" fill="#D5E2F0" />
      {/* Glossy green circular swap arrows on front-right */}
      <g transform="translate(72 56)">
        <circle cx="0" cy="3" r="19" fill="rgba(6,44,18,0.26)" />
        {/* Top arc */}
        <path d="M-12 -3 A13 13 0 0 1 11 -6" fill="none" stroke="#0B6E06" strokeWidth="9.5" strokeLinecap="round" transform="translate(0 2)" />
        <path d="M-12 -3 A13 13 0 0 1 11 -6" fill="none" stroke={`url(#${id}-grn)`} strokeWidth="7.5" strokeLinecap="round" />
        <polygon points="18,-2 13,-14 3,-7" fill="#0B6E06" transform="translate(0 2)" />
        <polygon points="18,-2 13,-14 3,-7" fill={`url(#${id}-grn)`} />
        {/* Bottom arc */}
        <path d="M12 5 A13 13 0 0 1 -11 8" fill="none" stroke="#0B6E06" strokeWidth="9.5" strokeLinecap="round" transform="translate(0 2)" />
        <path d="M12 5 A13 13 0 0 1 -11 8" fill="none" stroke={`url(#${id}-grn)`} strokeWidth="7.5" strokeLinecap="round" />
        <polygon points="-18,4 -13,16 -3,9" fill="#0B6E06" transform="translate(0 2)" />
        <polygon points="-18,4 -13,16 -3,9" fill={`url(#${id}-grn)`} />
      </g>
    </svg>
  );
}

export function VipBoosterIcon({className = 'w-20 h-16'}: IconProps) {
  const id = useId();
  return (
    <svg viewBox="0 0 108 82" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-body`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FF7A80" />
          <stop offset="42%" stopColor="#F02C36" />
          <stop offset="100%" stopColor="#A60E17" />
        </linearGradient>
        <linearGradient id={`${id}-cab`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#A8ECFF" />
          <stop offset="45%" stopColor="#28A4E6" />
          <stop offset="100%" stopColor="#0D4F85" />
        </linearGradient>
        <linearGradient id={`${id}-vip`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFF7A8" />
          <stop offset="50%" stopColor="#FFC81F" />
          <stop offset="100%" stopColor="#F06E00" />
        </linearGradient>
      </defs>
      {/* Shadow */}
      <ellipse cx="52" cy="64" rx="34" ry="7.5" fill="rgba(7,35,84,0.34)" />
      {/* Spinning rotor blades */}
      <ellipse cx="54" cy="15" rx="40" ry="5.5" fill="rgba(220,242,255,0.42)" />
      <rect x="16" y="13" width="76" height="4.8" rx="2.4" fill="#2A3B52" />
      <rect x="28" y="13.8" width="52" height="1.8" rx="0.9" fill="rgba(255,255,255,0.55)" />
      <rect x="51" y="15" width="6" height="10" rx="2" fill="#233145" />
      <circle cx="54" cy="15" r="4" fill="#FFC81F" />
      {/* Tail boom & fin (pointing right/back) */}
      <path d="M62 31 L90 25 L92 31 L65 40 Z" fill={`url(#${id}-body)`} />
      <path d="M88 26 L94 15 L100 18 L94 31 Z" fill={`url(#${id}-body)`} />
      <circle cx="95" cy="21" r="4.8" fill="rgba(230,245,255,0.65)" />
      <circle cx="95" cy="21" r="2" fill="#FFC81F" />
      {/* Landing skids */}
      <path d="M34 51 L31 59 M56 50 L54 57 M19 59 L62 56" stroke="#D9E6F2" strokeWidth="4.2" strokeLinecap="round" />
      <path d="M19 59 L62 56" stroke="#7A94B0" strokeWidth="1.2" strokeLinecap="round" />
      {/* Sleek 3/4 glossy red cabin facing front-left */}
      <path
        d="M22 41 C22 27 36 20 53 21 C67 22 73 30 71 42 C69 51 58 55 43 54 C28 53 21 49 22 41 Z"
        fill={`url(#${id}-body)`}
      />
      {/* Top specular glint */}
      <ellipse cx="48" cy="25" rx="14" ry="3.2" fill="rgba(255,255,255,0.45)" />
      {/* Curved bubble cockpit windshield */}
      <path
        d="M24 39 C25 29 34 24 44 25 L48 40 C48 43 45 45 41 45 L27 43 C24 42.5 23.5 41 24 39 Z"
        fill={`url(#${id}-cab)`}
      />
      <path d="M29 29 C32 27 36 26.5 39 27 L33 41 L27 40 Z" fill="rgba(255,255,255,0.46)" />
      {/* Side cabin window & gold racing stripe */}
      <rect x="52" y="29" width="12" height="10" rx="4" fill={`url(#${id}-cab)`} />
      <path d="M25 47 Q48 50 69 44" fill="none" stroke="#FFD633" strokeWidth="3.2" strokeLinecap="round" />
      {/* Bold glossy gold VIP text */}
      <text
        x="62"
        y="71"
        textAnchor="middle"
        fontFamily="'Lilita One', ui-rounded, sans-serif"
        fontSize="29"
        fontWeight="900"
        letterSpacing="1"
        fill="#7A2B00"
        stroke="#7A2B00"
        strokeWidth="6"
        strokeLinejoin="round"
        paintOrder="stroke fill"
      >
        VIP
      </text>
      <text
        x="62"
        y="68"
        textAnchor="middle"
        fontFamily="'Lilita One', ui-rounded, sans-serif"
        fontSize="29"
        fontWeight="900"
        letterSpacing="1"
        fill={`url(#${id}-vip)`}
        stroke="#9C3C00"
        strokeWidth="2.8"
        strokeLinejoin="round"
        paintOrder="stroke fill"
      >
        VIP
      </text>
    </svg>
  );
}

export function PassengersBoosterIcon({className = 'w-20 h-16'}: IconProps) {
  const id = useId();
  return (
    <svg viewBox="0 0 108 82" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-roof`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFF7B8" />
          <stop offset="60%" stopColor="#FFE042" />
          <stop offset="100%" stopColor="#FFC014" />
        </linearGradient>
        <linearGradient id={`${id}-front`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFD92E" />
          <stop offset="65%" stopColor="#FFB00A" />
          <stop offset="100%" stopColor="#DB7D00" />
        </linearGradient>
        <linearGradient id={`${id}-side`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFC114" />
          <stop offset="100%" stopColor="#CC6D00" />
        </linearGradient>
        <linearGradient id={`${id}-glass`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#69D6FF" />
          <stop offset="50%" stopColor="#1D82B8" />
          <stop offset="100%" stopColor="#0E4466" />
        </linearGradient>
      </defs>
      {/* Contact shadow */}
      <ellipse cx="52" cy="66" rx="38" ry="8" fill="rgba(7,35,84,0.34)" />
      {/* Wheels */}
      <ellipse cx="22" cy="59" rx="6.2" ry="7.2" fill="#232D3D" />
      <ellipse cx="39" cy="62" rx="6.8" ry="7.8" fill="#232D3D" />
      <ellipse cx="40" cy="62" rx="3.2" ry="3.8" fill="#B8C7D9" />
      <ellipse cx="64" cy="55" rx="6" ry="7" fill="#232D3D" />
      {/* 3/4 yellow bus */}
      <path d="M49 22 L75 16 C80 15 83 19 83 25 L81 47 C81 51 78 54 74 55 L48 61 Z" fill={`url(#${id}-side)`} />
      <path d="M16 28 C16 21 20 17 27 17 L46 19 C51 20 53 24 53 30 L52 55 C52 60 48 63 42 62 L21 58 C16 57 14 53 14 48 Z" fill={`url(#${id}-front)`} />
      <path d="M20 22 C22 15 29 12 38 12 L67 12 C75 12 80 15 81 19 L52 24 C48 25 44 25 39 24 Z" fill={`url(#${id}-roof)`} />
      <ellipse cx="47" cy="15.5" rx="18" ry="2.8" fill="rgba(255,255,255,0.62)" />
      {/* Windshield with tiny passengers peeking inside */}
      <path d="M19 28 C19 25 21 23 24 23.5 L43 25.5 C46 26 48 28 48 31 L47.5 41 C47.5 43.5 45.5 45 43 44.5 L21.5 41.5 C19 41 18 39 18 36.5 Z" fill={`url(#${id}-glass)`} />
      <circle cx="29" cy="36" r="5" fill="#FF66B0" />
      <circle cx="27.5" cy="34.2" r="1.6" fill="rgba(255,255,255,0.6)" />
      <circle cx="39" cy="37" r="5" fill="#33C4FF" />
      <circle cx="37.5" cy="35.2" r="1.6" fill="rgba(255,255,255,0.6)" />
      <path d="M22 25 L31 26 L25 40 L20 39 Z" fill="rgba(255,255,255,0.28)" />
      {/* Open side doorway & window */}
      <path d="M55 27 L66 24.5 L65.5 39 L54.5 41.5 Z" fill={`url(#${id}-glass)`} />
      <circle cx="60.5" cy="35" r="4.8" fill="#52E64E" />
      <path d="M69 23.8 L78 21.5 L77 50 L68 52 Z" fill="#103954" />
      {/* Grille & headlights */}
      <rect x="25" y="47" width="14" height="7" rx="2.5" fill="#B56300" />
      <ellipse cx="19.5" cy="49" rx="3.2" ry="3.6" fill="#FFFDF0" />
      <ellipse cx="44.5" cy="52" rx="3.6" ry="4" fill="#FFFDF0" />
      <path d="M14 54 L49 60 L48 64 L14 58 Z" fill="#D5E2F0" />
      {/* Cheerful glossy 3D outline-free passengers hopping in on the right */}
      <g transform="translate(76 42)">
        <rect x="-5.5" y="4" width="11" height="14" rx="5" fill="#218BFF" />
        <circle cx="0" cy="-1" r="7" fill="#38A4FF" />
        <ellipse cx="-2.2" cy="-3.4" rx="2.6" ry="1.8" transform="rotate(-22 -2.2 -3.4)" fill="rgba(255,255,255,0.68)" />
      </g>
      <g transform="translate(88 47)">
        <rect x="-5.5" y="4" width="11" height="14" rx="5" fill="#E63B8B" />
        <circle cx="0" cy="-1" r="7" fill="#FF6BB3" />
        <ellipse cx="-2.2" cy="-3.4" rx="2.6" ry="1.8" transform="rotate(-22 -2.2 -3.4)" fill="rgba(255,255,255,0.68)" />
      </g>
      <g transform="translate(69 54)">
        <rect x="-5.5" y="4" width="11" height="13" rx="5" fill="#E06810" />
        <circle cx="0" cy="-1" r="6.8" fill="#FF9238" />
        <ellipse cx="-2.2" cy="-3.4" rx="2.5" ry="1.7" transform="rotate(-22 -2.2 -3.4)" fill="rgba(255,255,255,0.68)" />
      </g>
    </svg>
  );
}

export function SlotIcon({className = 'w-16 h-16'}: IconProps) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <g transform="rotate(-14 32 32)">
        <rect x="14" y="6" width="36" height="52" rx="10" fill="#D7EEF8" stroke="#1F5EC4" strokeWidth="4" strokeDasharray="6 4" />
        <circle cx="32" cy="36" r="13" fill="#17D90B" stroke="#0C6B06" strokeWidth="3" />
        <path d="M32 29v14M25 36h14" stroke="#FFFFFF" strokeWidth="4.5" strokeLinecap="round" />
      </g>
    </svg>
  );
}

export function WingedCrownIcon({className = 'w-72 h-44'}: IconProps) {
  const id = useId();
  return (
    <svg viewBox="0 0 320 190" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-gold`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFF7BA" />
          <stop offset="45%" stopColor="#FFC926" />
          <stop offset="100%" stopColor="#C97800" />
        </linearGradient>
        <linearGradient id={`${id}-wing`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="70%" stopColor="#DCEBFF" />
          <stop offset="100%" stopColor="#9BC0ED" />
        </linearGradient>
        <radialGradient id={`${id}-gem`} cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#FF9CA0" />
          <stop offset="45%" stopColor="#E5242B" />
          <stop offset="100%" stopColor="#7D090E" />
        </radialGradient>
      </defs>
      {/* Left wing */}
      <path
        d="M98 118C52 114 18 90 12 58c24 8 44 10 64 2-20-6-36-20-44-36 30 6 58 24 78 54Z"
        fill={`url(#${id}-wing)`}
        stroke="#27508A"
        strokeWidth="5.5"
        strokeLinejoin="round"
      />
      <path
        d="M102 138c-36 4-68-8-82-32 22 4 42 2 62-8Z"
        fill={`url(#${id}-wing)`}
        stroke="#27508A"
        strokeWidth="5"
        strokeLinejoin="round"
      />
      {/* Right wing */}
      <path
        d="M222 118c46-4 80-28 86-60-24 8-44 10-64 2 20-6 36-20 44-36-30 6-58 24-78 54Z"
        fill={`url(#${id}-wing)`}
        stroke="#27508A"
        strokeWidth="5.5"
        strokeLinejoin="round"
      />
      <path
        d="M218 138c36 4 68-8 82-32-22 4-42 2-62-8Z"
        fill={`url(#${id}-wing)`}
        stroke="#27508A"
        strokeWidth="5"
        strokeLinejoin="round"
      />
      {/* Crown body */}
      <path
        d="M96 154L78 72l48 36 34-62 34 62 48-36-18 82Z"
        fill={`url(#${id}-gold)`}
        stroke="#6E3B00"
        strokeWidth="6.5"
        strokeLinejoin="round"
      />
      <rect x="92" y="144" width="136" height="28" rx="12" fill={`url(#${id}-gold)`} stroke="#6E3B00" strokeWidth="6.5" />
      {/* Crown tip orbs */}
      <circle cx="78" cy="68" r="11" fill="#FFE875" stroke="#6E3B00" strokeWidth="5" />
      <circle cx="160" cy="40" r="13" fill="#FFE875" stroke="#6E3B00" strokeWidth="5" />
      <circle cx="242" cy="68" r="11" fill="#FFE875" stroke="#6E3B00" strokeWidth="5" />
      {/* Center ruby gem */}
      <ellipse cx="160" cy="122" rx="15" ry="19" fill={`url(#${id}-gem)`} stroke="#590609" strokeWidth="4.5" />
      <ellipse cx="154" cy="114" rx="5" ry="7" transform="rotate(-20 154 114)" fill="rgba(255,255,255,0.62)" />
      {/* Side teal & blue pearls */}
      <circle cx="122" cy="158" r="7" fill="#32C5FF" stroke="#10447A" strokeWidth="3.2" />
      <circle cx="160" cy="158" r="8" fill="#FF3B47" stroke="#6E0A10" strokeWidth="3.2" />
      <circle cx="198" cy="158" r="7" fill="#32C5FF" stroke="#10447A" strokeWidth="3.2" />
    </svg>
  );
}

export function BuslyWordmark({className = 'w-[540px] h-[225px]'}: IconProps) {
  const id = useId();
  return (
    <svg viewBox="0 0 560 240" className={className} role="img" aria-label={APP_CONFIG.NAME}>
      <defs>
        <linearGradient id={`${id}-txt`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFF7B2" />
          <stop offset="35%" stopColor="#FFD426" />
          <stop offset="72%" stopColor="#FF9B1A" />
          <stop offset="100%" stopColor="#F06800" />
        </linearGradient>
        <linearGradient id={`${id}-van`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFE875" />
          <stop offset="60%" stopColor="#FFC21A" />
          <stop offset="100%" stopColor="#D68600" />
        </linearGradient>
      </defs>

      {/* Crossed checkered flag & cheerful yellow mini-van emblem crowning the wordmark */}
      <g transform="translate(280 48)">
        {/* Left pennant flag */}
        <g transform="rotate(-24)">
          <rect x="-78" y="-22" width="7" height="58" rx="3" fill="#7A4720" stroke="#2D1607" strokeWidth="3" />
          <rect x="-72" y="-22" width="46" height="26" rx="4" fill="#FFFFFF" stroke="#1A2B4C" strokeWidth="3.5" />
          <rect x="-70" y="-20" width="10" height="10" fill="#1A2B4C" />
          <rect x="-50" y="-20" width="10" height="10" fill="#1A2B4C" />
          <rect x="-60" y="-10" width="10" height="12" fill="#1A2B4C" />
          <rect x="-40" y="-10" width="12" height="12" fill="#1A2B4C" />
        </g>
        {/* Right pennant flag */}
        <g transform="rotate(24)">
          <rect x="71" y="-22" width="7" height="58" rx="3" fill="#7A4720" stroke="#2D1607" strokeWidth="3" />
          <rect x="26" y="-22" width="46" height="26" rx="4" fill="#FFFFFF" stroke="#1A2B4C" strokeWidth="3.5" />
          <rect x="28" y="-20" width="10" height="10" fill="#1A2B4C" />
          <rect x="48" y="-20" width="10" height="10" fill="#1A2B4C" />
          <rect x="38" y="-10" width="10" height="12" fill="#1A2B4C" />
          <rect x="58" y="-10" width="12" height="12" fill="#1A2B4C" />
        </g>
        {/* Cute yellow mini-van matching user logo colors */}
        <rect x="-44" y="-24" width="88" height="48" rx="16" fill={`url(#${id}-van)`} stroke="#5E3500" strokeWidth="5" />
        <rect x="-32" y="-14" width="64" height="20" rx="7" fill="#2A7CE0" stroke="#0F2D5E" strokeWidth="3.2" />
        {/* Tiny blue passenger heads inside */}
        <circle cx="-14" cy="-2" r="7" fill="#7CC4FF" stroke="#0F2D5E" strokeWidth="2.5" />
        <circle cx="0" cy="-3" r="7.5" fill="#7CC4FF" stroke="#0F2D5E" strokeWidth="2.5" />
        <circle cx="14" cy="-2" r="7" fill="#7CC4FF" stroke="#0F2D5E" strokeWidth="2.5" />
        {/* Headlights & wheels */}
        <circle cx="-28" cy="14" r="5" fill="#FFFBE0" stroke="#5E3500" strokeWidth="2" />
        <circle cx="28" cy="14" r="5" fill="#FFFBE0" stroke="#5E3500" strokeWidth="2" />
        <circle cx="-24" cy="24" r="9" fill="#1E2838" stroke="#FFFFFF" strokeWidth="3" />
        <circle cx="24" cy="24" r="9" fill="#1E2838" stroke="#FFFFFF" strokeWidth="3" />
      </g>

      {/* Deep blue 3D extrusion layer */}
      <text
        x="280"
        y="204"
        textAnchor="middle"
        fontFamily="'Lilita One', ui-rounded, 'Arial Rounded MT Bold', sans-serif"
        fontSize="148"
        fontWeight="900"
        letterSpacing="4"
        fill="#10347A"
        stroke="#10347A"
        strokeWidth="36"
        strokeLinejoin="round"
        paintOrder="stroke fill"
      >
        BUSLY
      </text>

      {/* Royal blue outer outline */}
      <text
        x="280"
        y="190"
        textAnchor="middle"
        fontFamily="'Lilita One', ui-rounded, 'Arial Rounded MT Bold', sans-serif"
        fontSize="148"
        fontWeight="900"
        letterSpacing="4"
        fill="#1C56BD"
        stroke="#154299"
        strokeWidth="34"
        strokeLinejoin="round"
        paintOrder="stroke fill"
      >
        BUSLY
      </text>

      {/* Crisp thick white border */}
      <text
        x="280"
        y="188"
        textAnchor="middle"
        fontFamily="'Lilita One', ui-rounded, 'Arial Rounded MT Bold', sans-serif"
        fontSize="148"
        fontWeight="900"
        letterSpacing="4"
        fill="#FFFFFF"
        stroke="#FFFFFF"
        strokeWidth="20"
        strokeLinejoin="round"
        paintOrder="stroke fill"
      >
        BUSLY
      </text>

      {/* Warm glossy yellow-to-orange fill */}
      <text
        x="280"
        y="188"
        textAnchor="middle"
        fontFamily="'Lilita One', ui-rounded, 'Arial Rounded MT Bold', sans-serif"
        fontSize="148"
        fontWeight="900"
        letterSpacing="4"
        fill={`url(#${id}-txt)`}
        stroke="#8F4300"
        strokeWidth="5"
        strokeLinejoin="round"
        paintOrder="stroke fill"
      >
        BUSLY
      </text>

      {/* Crisp glossy white top specular reflection */}
      <text
        x="280"
        y="182"
        textAnchor="middle"
        fontFamily="'Lilita One', ui-rounded, 'Arial Rounded MT Bold', sans-serif"
        fontSize="148"
        fontWeight="900"
        letterSpacing="4"
        fill="rgba(255,255,255,0.28)"
      >
        BUSLY
      </text>
    </svg>
  );
}

export function FlameIcon({className = 'w-6 h-6'}: IconProps) {
  const id = useId();
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-out`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFE14D" />
          <stop offset="48%" stopColor="#FF7A00" />
          <stop offset="100%" stopColor="#D63200" />
        </linearGradient>
        <linearGradient id={`${id}-in`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFDE0" />
          <stop offset="65%" stopColor="#FFD230" />
          <stop offset="100%" stopColor="#FF8C00" />
        </linearGradient>
      </defs>
      <path
        d="M21 3C19 10 12 13 10.5 21.5C9.5 27.5 14 35.5 20.5 35.5C27.5 35.5 31.8 29.2 31.2 22.5C30.6 16.2 27.2 13 25.8 11.2C25.5 14 23.8 15.8 22.2 16C24.2 12 24.5 6.8 21 3Z"
        fill={`url(#${id}-out)`}
        stroke="#6B1900"
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      <path
        d="M20.2 18.2C18.8 22 15.2 24 15.2 28C15.2 31.2 17.6 33.4 20.5 33.4C23.8 33.4 25.8 30.8 25.4 27.5C25 24.2 22.5 21.8 20.2 18.2Z"
        fill={`url(#${id}-in)`}
      />
      <ellipse cx="16.2" cy="19.5" rx="1.6" ry="3.2" transform="rotate(18 16.2 19.5)" fill="rgba(255,255,255,0.5)" />
    </svg>
  );
}

export function DoubleFlameIcon({className = 'w-7 h-6'}: IconProps) {
  const id = useId();
  return (
    <svg viewBox="0 0 48 40" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-back`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FF9E2C" />
          <stop offset="55%" stopColor="#F02E2E" />
          <stop offset="100%" stopColor="#990918" />
        </linearGradient>
        <linearGradient id={`${id}-front`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFF58A" />
          <stop offset="48%" stopColor="#FF7B00" />
          <stop offset="100%" stopColor="#D91B24" />
        </linearGradient>
      </defs>
      {/* Left flame */}
      <path
        d="M17.5 4.5C15.5 11 9.2 14 8 22C7.2 28.2 11.4 35.5 17.5 35.5C23.8 35.5 27.6 29.5 26.8 22.8C26.2 17.5 22.8 14.2 21.2 12C20.5 14.8 19.2 16 17.8 16.2C19.8 12.6 20.2 8 17.5 4.5Z"
        fill={`url(#${id}-back)`}
        stroke="#57050D"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      {/* Right taller overlapping flame */}
      <path
        d="M31 2.5C28.8 9.8 21.5 13 20.2 21.8C19.2 28.4 23.6 35.8 30.2 35.8C37 35.8 41 29.4 40.4 22.6C39.8 16.4 36.2 12.8 34.6 10.8C34.2 13.8 32.6 15.5 31 15.8C33.4 11.6 34 6.4 31 2.5Z"
        fill={`url(#${id}-front)`}
        stroke="#57050D"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      <path
        d="M16.6 20.5C15.2 23.8 12.8 25.5 12.8 28.8C12.8 31.4 14.8 33.2 17.2 33.2C19.5 33.2 21.2 31.2 20.8 28.6C20.5 26 18.6 23.4 16.6 20.5Z"
        fill="#FFE45E"
      />
      <path
        d="M29.8 17.8C28.2 21.8 24.8 24 24.8 28.2C24.8 31.4 27.2 33.6 30.2 33.6C33.4 33.6 35.4 31 35 27.6C34.6 24.2 32.2 21.5 29.8 17.8Z"
        fill="#FFFCE0"
      />
    </svg>
  );
}

export function SkullIcon({className = 'w-6 h-6'}: IconProps) {
  const id = useId();
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-sk`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="58%" stopColor="#F0E6FF" />
          <stop offset="100%" stopColor="#C4A8F0" />
        </linearGradient>
      </defs>
      <path
        d="M20 4.5C11.4 4.5 6 10.2 6 18.2C6 23 8.4 26.8 12 28.8V32.5C12 34.4 13.4 35.6 15.2 35.6H24.8C26.6 35.6 28 34.4 28 32.5V28.8C31.6 26.8 34 23 34 18.2C34 10.2 28.6 4.5 20 4.5Z"
        fill={`url(#${id}-sk)`}
        stroke="#220A3D"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <ellipse cx="14.5" cy="11.2" rx="4.5" ry="2.2" transform="rotate(-24 14.5 11.2)" fill="rgba(255,255,255,0.85)" />
      {/* Expressive dark eye sockets */}
      <ellipse cx="14" cy="19.5" rx="4" ry="4.4" transform="rotate(-8 14 19.5)" fill="#220A3D" />
      <ellipse cx="26" cy="19.5" rx="4" ry="4.4" transform="rotate(8 26 19.5)" fill="#220A3D" />
      <circle cx="12.8" cy="18" r="1.2" fill="#D5B8FF" />
      <circle cx="24.8" cy="18" r="1.2" fill="#D5B8FF" />
      {/* Nose */}
      <path d="M20 22.8L17.8 26.6H22.2Z" fill="#220A3D" />
      {/* Teeth notches */}
      <line x1="16.5" y1="30.2" x2="16.5" y2="35.2" stroke="#220A3D" strokeWidth="2.4" strokeLinecap="round" />
      <line x1="20" y1="30.2" x2="20" y2="35.2" stroke="#220A3D" strokeWidth="2.4" strokeLinecap="round" />
      <line x1="23.5" y1="30.2" x2="23.5" y2="35.2" stroke="#220A3D" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

