import { useId } from 'react';

function cleanId(raw) {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '');
}

/**
 * Tactile 3D Clay Heart (Us Nav & Couple Accents)
 */
export function Heart3D({ className = 'w-6 h-6', active = false }) {
  const uid = cleanId(useId());
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      className={active ? `${className} scale-105` : className}
    >
      <defs>
        <radialGradient id={`${uid}-body`} cx="32%" cy="24%" r="76%">
          <stop offset="0%" stopColor="#ffc2d1" />
          <stop offset="38%" stopColor="#fb4b7f" />
          <stop offset="82%" stopColor="#c81e53" />
          <stop offset="100%" stopColor="#7a0e32" />
        </radialGradient>
        <linearGradient id={`${uid}-rim`} x1="5" y1="5" x2="27" y2="27" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="rgba(255,255,255,0.85)" />
          <stop offset="55%" stopColor="rgba(255,255,255,0.18)" />
          <stop offset="100%" stopColor="rgba(255,255,255,0.02)" />
        </linearGradient>
      </defs>
      <ellipse cx="16" cy="28.6" rx="7.2" ry="1.5" fill="rgba(122,14,50,0.34)" />
      <path
        d="M16 26.8C16 26.8 5 20.1 5 11.7C5 7.9 7.9 5 11.5 5C13.6 5 15.1 6 16 7.4C16.9 6 18.4 5 20.5 5C24.1 5 27 7.9 27 11.7C27 20.1 16 26.8 16 26.8Z"
        fill="#660b29"
        transform="translate(0 1.2)"
      />
      <path
        d="M16 26.8C16 26.8 5 20.1 5 11.7C5 7.9 7.9 5 11.5 5C13.6 5 15.1 6 16 7.4C16.9 6 18.4 5 20.5 5C24.1 5 27 7.9 27 11.7C27 20.1 16 26.8 16 26.8Z"
        fill={`url(#${uid}-body)`}
        stroke={`url(#${uid}-rim)`}
        strokeWidth="0.95"
      />
      <path
        d="M9.1 9.1C10.1 7.6 11.7 7.2 13 7.7"
        stroke="rgba(255,255,255,0.88)"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <circle cx="11.4" cy="12" r="1.15" fill="rgba(255,255,255,0.55)" />
    </svg>
  );
}

/**
 * Tactile 3D Camera (Daily Nav & Snap Prompts)
 */
export function Camera3D({ className = 'w-6 h-6', active = false }) {
  const uid = cleanId(useId());
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      className={active ? `${className} scale-105` : className}
    >
      <defs>
        <linearGradient id={`${uid}-shell`} x1="4" y1="8" x2="28" y2="27" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fff7fa" />
          <stop offset="52%" stopColor="#eabbc9" />
          <stop offset="100%" stopColor="#9d4c68" />
        </linearGradient>
        <radialGradient id={`${uid}-glass`} cx="35%" cy="32%" r="68%">
          <stop offset="0%" stopColor="#93c5fd" />
          <stop offset="45%" stopColor="#4f46e5" />
          <stop offset="100%" stopColor="#1e1b4b" />
        </radialGradient>
      </defs>
      <ellipse cx="16" cy="28.3" rx="9" ry="1.5" fill="rgba(0,0,0,0.24)" />
      <rect x="4" y="10.2" width="24" height="17" rx="5.5" fill="#5e2438" />
      <rect x="11" y="6" width="10" height="4.5" rx="2.2" fill="#d98aa4" />
      <rect
        x="4"
        y="9"
        width="24"
        height="17"
        rx="5.5"
        fill={`url(#${uid}-shell)`}
        stroke="rgba(255,255,255,0.75)"
        strokeWidth="0.95"
      />
      <circle cx="16" cy="17.5" r="5.7" fill="#2c0d1c" stroke="rgba(255,255,255,0.5)" strokeWidth="1" />
      <circle cx="16" cy="17.5" r="4.1" fill={`url(#${uid}-glass)`} />
      <circle
        cx="14.3"
        cy="15.8"
        r="1.3"
        fill="rgba(255,255,255,0.88)"
      />
      <circle
        cx="23.4"
        cy="12.6"
        r="1.3"
        fill="#fde047"
      />
    </svg>
  );
}

/**
 * Tactile 3D Stacked Album Frames (Album Nav)
 */
export function Album3D({ className = 'w-6 h-6', active = false }) {
  const uid = cleanId(useId());
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      className={active ? `${className} scale-105` : className}
    >
      <defs>
        <linearGradient id={`${uid}-back`} x1="4" y1="5" x2="22" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ddd6fe" />
          <stop offset="100%" stopColor="#6d28d9" />
        </linearGradient>
        <linearGradient id={`${uid}-front`} x1="8" y1="8" x2="27" y2="25" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fce7f3" />
          <stop offset="50%" stopColor="#f472b6" />
          <stop offset="100%" stopColor="#9d174d" />
        </linearGradient>
      </defs>
      <ellipse cx="17" cy="28.1" rx="8.5" ry="1.4" fill="rgba(0,0,0,0.22)" />
      <rect
        x="4.5"
        y="6.5"
        width="17"
        height="16.5"
        rx="4"
        transform="rotate(-9 13 14.5)"
        fill={`url(#${uid}-back)`}
        stroke="rgba(255,255,255,0.55)"
        strokeWidth="0.8"
      />
      <rect x="9" y="9.2" width="18.5" height="17.5" rx="4.5" fill="#6b0f35" />
      <rect
        x="9"
        y="8"
        width="18.5"
        height="17.5"
        rx="4.5"
        fill={`url(#${uid}-front)`}
        stroke="rgba(255,255,255,0.82)"
        strokeWidth="1"
      />
      <path d="M10.6 22.8L15.4 17.1L18.7 20.4L21.9 16.5L26 22.8H10.6Z" fill="rgba(76, 5, 34, 0.56)" />
      <circle
        cx="22.4"
        cy="12.7"
        r="2.05"
        fill="#fef08a"
      />
    </svg>
  );
}

/**
 * Sculpted 3D Golden Padlock (Secret Whisper card)
 */
export function LockHeart3D({ className = 'w-6 h-6' }) {
  const uid = cleanId(useId());
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      className={className}
    >
      <defs>
        <linearGradient id={`${uid}-shackle`} x1="11" y1="4" x2="21" y2="14" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fef9c3" />
          <stop offset="55%" stopColor="#fbbf24" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
        <radialGradient id={`${uid}-lock`} cx="32%" cy="25%" r="76%">
          <stop offset="0%" stopColor="#fda4af" />
          <stop offset="48%" stopColor="#e11d48" />
          <stop offset="100%" stopColor="#4c0519" />
        </radialGradient>
      </defs>
      <ellipse cx="16" cy="28.7" rx="7.6" ry="1.4" fill="rgba(76,5,25,0.34)" />
      <path
        d="M11 13.5V10.5C11 7.7 13.2 5.5 16 5.5C18.8 5.5 21 7.7 21 10.5V13.5"
        stroke={`url(#${uid}-shackle)`}
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <rect x="6.5" y="13.7" width="19" height="15" rx="5" fill="#3a0312" />
      <rect
        x="6.5"
        y="12.5"
        width="19"
        height="15"
        rx="5"
        fill={`url(#${uid}-lock)`}
        stroke="rgba(255,255,255,0.55)"
        strokeWidth="0.95"
      />
      <circle
        cx="16"
        cy="19"
        r="2.1"
        fill="#fef08a"
      />
      <rect x="15.1" y="20.2" width="1.8" height="3.2" rx="0.9" fill="#fef08a" />
      <path d="M9.6 15.1H15.2" stroke="rgba(255,255,255,0.65)" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

/**
 * 3D Burnished Bell with gentle chime motion (One-click Alarm card)
 */
export function Bell3D({ className = 'w-6 h-6' }) {
  const uid = cleanId(useId());
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      className={className}
    >
      <defs>
        <radialGradient id={`${uid}-bell`} cx="34%" cy="26%" r="74%">
          <stop offset="0%" stopColor="#fef9c3" />
          <stop offset="46%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#78350f" />
        </radialGradient>
      </defs>
      <circle cx="16" cy="25.4" r="2.7" fill="#92400e" />
      <path
        d="M16 5.2C11.7 5.2 9.2 8.2 8.7 13.1L7.3 19.6C6.9 21.3 8.1 22.8 9.8 22.8H22.2C23.9 22.8 25.1 21.3 24.7 19.6L23.3 13.1C22.8 8.2 20.3 5.2 16 5.2Z"
        fill={`url(#${uid}-bell)`}
        stroke="rgba(255,255,255,0.72)"
        strokeWidth="0.95"
      />
      <path d="M11.6 10.1C11.1 12.2 10.6 15.3 10.3 17.5" stroke="rgba(255,255,255,0.8)" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

/**
 * 3D Faceted Heart + Floating Twinkle (Mood & Pings card)
 */
export function HeartSpark3D({ className = 'w-6 h-6' }) {
  const uid = cleanId(useId());
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      className={className}
    >
      <defs>
        <radialGradient id={`${uid}-hs`} cx="32%" cy="26%" r="74%">
          <stop offset="0%" stopColor="#fbcfe8" />
          <stop offset="50%" stopColor="#ec4899" />
          <stop offset="100%" stopColor="#831843" />
        </radialGradient>
      </defs>
      <path
        d="M15 26C15 26 5.5 20.1 5.5 12.8C5.5 9.4 8 6.8 11.2 6.8C13.1 6.8 14.3 7.7 15 8.9C15.7 7.7 16.9 6.8 18.8 6.8C22 6.8 24.5 9.4 24.5 12.8C24.5 20.1 15 26 15 26Z"
        fill="#5c0c2e"
        transform="translate(0 1)"
      />
      <path
        d="M15 26C15 26 5.5 20.1 5.5 12.8C5.5 9.4 8 6.8 11.2 6.8C13.1 6.8 14.3 7.7 15 8.9C15.7 7.7 16.9 6.8 18.8 6.8C22 6.8 24.5 9.4 24.5 12.8C24.5 20.1 15 26 15 26Z"
        fill={`url(#${uid}-hs)`}
        stroke="rgba(255,255,255,0.68)"
        strokeWidth="0.95"
      />
      <path d="M9.1 10.8C9.8 9.6 11 9.1 12.1 9.4" stroke="rgba(255,255,255,0.82)" strokeWidth="1.8" strokeLinecap="round" />
      <path
        d="M25.2 5.2L26 7.5L28.3 8.3L26 9.1L25.2 11.4L24.4 9.1L22.1 8.3L24.4 7.5L25.2 5.2Z"
        fill="#fde047"
      />
    </svg>
  );
}

/**
 * 3D Translucent Chat Cloud (Daily Question card)
 */
export function ChatBubble3D({ className = 'w-6 h-6' }) {
  const uid = cleanId(useId());
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      className={className}
    >
      <defs>
        <linearGradient id={`${uid}-chat`} x1="5" y1="6" x2="27" y2="25" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f5d0fe" />
          <stop offset="52%" stopColor="#c084fc" />
          <stop offset="100%" stopColor="#6b21a8" />
        </linearGradient>
      </defs>
      <path
        d="M16 6.6C9.4 6.6 4.2 11 4.2 16.4C4.2 19.2 5.6 21.7 7.9 23.4L6.6 27.8L11.6 25.5C13 25.9 14.5 26.2 16 26.2C22.6 26.2 27.8 21.8 27.8 16.4C27.8 11 22.6 6.6 16 6.6Z"
        fill="#4a1478"
      />
      <path
        d="M16 5.5C9.4 5.5 4.2 9.9 4.2 15.3C4.2 18.1 5.6 20.6 7.9 22.3L6.6 26.8L11.6 24.4C13 24.8 14.5 25.1 16 25.1C22.6 25.1 27.8 20.7 27.8 15.3C27.8 9.9 22.6 5.5 16 5.5Z"
        fill={`url(#${uid}-chat)`}
        stroke="rgba(255,255,255,0.72)"
        strokeWidth="0.95"
      />
      {[11.6, 16, 20.4].map((cx) => (
        <circle
          key={cx}
          cx={cx}
          cy="15.3"
          r="1.45"
          fill="#ffffff"
        />
      ))}
    </svg>
  );
}

/**
 * 3D Faceted Golden Sparkle (Quick Notes & Album spotlight)
 */
export function SparkStar3D({ className = 'w-6 h-6' }) {
  const uid = cleanId(useId());
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      className={className}
    >
      <defs>
        <radialGradient id={`${uid}-star`} cx="35%" cy="30%" r="72%">
          <stop offset="0%" stopColor="#fef9c3" />
          <stop offset="50%" stopColor="#fbbf24" />
          <stop offset="100%" stopColor="#b45309" />
        </radialGradient>
      </defs>
      <path
        d="M15.5 5.2L18.4 13.6L26.8 16.5L18.4 19.4L15.5 27.8L12.6 19.4L4.2 16.5L12.6 13.6L15.5 5.2Z"
        fill="#78350f"
      />
      <path
        d="M15.5 4.2L18.4 12.6L26.8 15.5L18.4 18.4L15.5 26.8L12.6 18.4L4.2 15.5L12.6 12.6L15.5 4.2Z"
        fill={`url(#${uid}-star)`}
        stroke="rgba(255,255,255,0.8)"
        strokeWidth="0.9"
      />
      <circle
        cx="25"
        cy="8"
        r="1.8"
        fill="#fde047"
      />
    </svg>
  );
}

/**
 * 3D Sculpted Tear-off Calendar (Special Days card)
 */
export function Calendar3D({ className = 'w-6 h-6' }) {
  const uid = cleanId(useId());
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      className={className}
    >
      <defs>
        <linearGradient id={`${uid}-cal-top`} x1="5" y1="7" x2="27" y2="14" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fb7185" />
          <stop offset="100%" stopColor="#be123c" />
        </linearGradient>
        <linearGradient id={`${uid}-cal-body`} x1="5" y1="12" x2="27" y2="27" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#f3d8e2" />
        </linearGradient>
      </defs>
      <rect x="5" y="8.7" width="22" height="19.5" rx="5" fill="#9d174d" opacity="0.32" />
      <rect
        x="5"
        y="7.5"
        width="22"
        height="19.5"
        rx="5"
        fill={`url(#${uid}-cal-body)`}
        stroke="rgba(255,255,255,0.75)"
        strokeWidth="0.95"
      />
      <path d="M5 12.5C5 9.7 7.2 7.5 10 7.5H22C24.8 7.5 27 9.7 27 12.5V14H5V12.5Z" fill={`url(#${uid}-cal-top)`} />
      <rect x="9.5" y="4.8" width="2.6" height="5" rx="1.3" fill="#fde68a" />
      <rect x="19.9" y="4.8" width="2.6" height="5" rx="1.3" fill="#fde68a" />
      <path
        d="M16 24C16 24 11.4 21 11.4 18C11.4 16.5 12.5 15.5 13.8 15.5C14.7 15.5 15.5 16 16 16.7C16.5 16 17.3 15.5 18.2 15.5C19.5 15.5 20.6 16.5 20.6 18C20.6 21 16 24 16 24Z"
        fill="#e11d48"
      />
    </svg>
  );
}

/**
 * 3D Elevated Checklist Tile (Bucket List card)
 */
export function BucketStar3D({ className = 'w-6 h-6' }) {
  const uid = cleanId(useId());
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      className={className}
    >
      <defs>
        <linearGradient id={`${uid}-card`} x1="5" y1="5" x2="27" y2="27" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#bae6fd" />
          <stop offset="55%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#0369a1" />
        </linearGradient>
      </defs>
      <rect x="5.5" y="6.8" width="21" height="21" rx="6" fill="#0c4a6e" />
      <rect
        x="5.5"
        y="5.5"
        width="21"
        height="21"
        rx="6"
        fill={`url(#${uid}-card)`}
        stroke="rgba(255,255,255,0.78)"
        strokeWidth="0.95"
      />
      <path
        d="M10.8 16.3L14.4 19.9L21.6 12.3"
        stroke="#ffffff"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * 3D Wax-Sealed Love Envelope (Love Notes card)
 */
export function EnvelopeLove3D({ className = 'w-6 h-6' }) {
  const uid = cleanId(useId());
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      className={className}
    >
      <defs>
        <linearGradient id={`${uid}-env`} x1="4" y1="8" x2="28" y2="25" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fff1f2" />
          <stop offset="55%" stopColor="#fecdd3" />
          <stop offset="100%" stopColor="#fda4af" />
        </linearGradient>
      </defs>
      <rect x="4.5" y="9.7" width="23" height="16.5" rx="4" fill="#9f1239" opacity="0.28" />
      <rect
        x="4.5"
        y="8.5"
        width="23"
        height="16.5"
        rx="4"
        fill={`url(#${uid}-env)`}
        stroke="rgba(255,255,255,0.85)"
        strokeWidth="0.95"
      />
      <path d="M5.5 10L16 17.5L26.5 10" stroke="#e11d48" strokeOpacity="0.45" strokeWidth="1.5" strokeLinecap="round" />
      <circle
        cx="16"
        cy="17.5"
        r="3.3"
        fill="#e11d48"
      />
      <circle cx="15" cy="16.4" r="0.95" fill="rgba(255,255,255,0.72)" />
    </svg>
  );
}

/**
 * 3D Glowing Distance Location Pin (Us Hero distance well)
 */
export function Pin3D({ className = 'w-5 h-5' }) {
  const uid = cleanId(useId());
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      className={className}
    >
      <defs>
        <radialGradient id={`${uid}-pin`} cx="35%" cy="28%" r="72%">
          <stop offset="0%" stopColor="#fda4af" />
          <stop offset="55%" stopColor="#e11d48" />
          <stop offset="100%" stopColor="#881337" />
        </radialGradient>
      </defs>
      <ellipse
        cx="14"
        cy="24.6"
        rx="5"
        ry="1.4"
        fill="rgba(225,29,72,0.34)"
      />
      <path
        d="M14 3.5C9.6 3.5 6 7 6 11.4C6 16.9 14 23.8 14 23.8C14 23.8 22 16.9 22 11.4C22 7 18.4 3.5 14 3.5Z"
        fill={`url(#${uid}-pin)`}
        stroke="rgba(255,255,255,0.75)"
        strokeWidth="0.95"
      />
      <circle cx="14" cy="11.2" r="2.9" fill="#fff1f2" />
    </svg>
  );
}

/**
 * 3D Flickering Streak Flame (Daily header)
 */
export function Flame3D({ className = 'w-4 h-4' }) {
  const uid = cleanId(useId());
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
    >
      <defs>
        <linearGradient id={`${uid}-flame`} x1="12" y1="2" x2="12" y2="21" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fde047" />
          <stop offset="52%" stopColor="#fb923c" />
          <stop offset="100%" stopColor="#dc2626" />
        </linearGradient>
      </defs>
      <path
        d="M12.7 2.2C12.7 2.2 17.5 6.4 17.5 11.5C17.5 15.6 15 19.8 11.8 19.8C8.3 19.8 6 16.5 6 12.8C6 9.8 8 7.3 9.2 6.2C9.2 6.2 8.7 9 10.3 9.8C11.9 10.6 11.4 6.5 12.7 2.2Z"
        fill={`url(#${uid}-flame)`}
      />
      <path
        d="M12 12.2C12 12.2 14.3 14.1 14.3 16.1C14.3 17.8 13.3 19.2 11.9 19.2C10.5 19.2 9.6 17.8 9.6 16.2C9.6 14.6 12 12.2 12 12.2Z"
        fill="#fef08a"
      />
    </svg>
  );
}

/**
 * 3D Glossy Security Shield (Settings Controls)
 */
export function ShieldLock3D({ className = 'w-5 h-5' }) {
  const uid = cleanId(useId());
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      className={className}
    >
      <defs>
        <linearGradient id={`${uid}-sh`} x1="5" y1="4" x2="23" y2="25" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#a7f3d0" />
          <stop offset="50%" stopColor="#10b981" />
          <stop offset="100%" stopColor="#065f46" />
        </linearGradient>
      </defs>
      <path
        d="M14 4L22.5 7.3V13.8C22.5 18.9 18.8 22.9 14 24.5C9.2 22.9 5.5 18.9 5.5 13.8V7.3L14 4Z"
        fill={`url(#${uid}-sh)`}
        stroke="rgba(255,255,255,0.72)"
        strokeWidth="0.9"
      />
      <path d="M10.8 14.1L13.1 16.4L17.4 11.8" stroke="#ffffff" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * 3D Aesthetic Swatch Palette (Settings Theme & Wallpaper)
 */
export function Palette3D({ className = 'w-5 h-5' }) {
  const uid = cleanId(useId());
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      className={className}
    >
      <defs>
        <radialGradient id={`${uid}-pal`} cx="35%" cy="30%" r="72%">
          <stop offset="0%" stopColor="#fde68a" />
          <stop offset="55%" stopColor="#fb7185" />
          <stop offset="100%" stopColor="#be185d" />
        </radialGradient>
      </defs>
      <circle cx="14" cy="14" r="9.5" fill={`url(#${uid}-pal)`} stroke="rgba(255,255,255,0.75)" strokeWidth="0.9" />
      <circle cx="10.2" cy="11" r="1.5" fill="#fff1f2" />
      <circle cx="15" cy="9.5" r="1.4" fill="#fef08a" />
      <circle cx="18.5" cy="13" r="1.4" fill="#bae6fd" />
      <circle cx="14.2" cy="17.8" r="1.8" fill="#4c0519" fillOpacity="0.45" />
    </svg>
  );
}

/**
 * 3D Clay Music Note (Song of the Day)
 */
export function MusicNote3D({ className = 'w-5 h-5' }) {
  const uid = cleanId(useId());
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      className={className}
    >
      <defs>
        <linearGradient id={`${uid}-beam`} x1="8" y1="4" x2="23" y2="23" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fecdd3" />
          <stop offset="45%" stopColor="#fb7185" />
          <stop offset="100%" stopColor="#9f1239" />
        </linearGradient>
        <radialGradient id={`${uid}-disc`} cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#ffe4e6" />
          <stop offset="50%" stopColor="#f43f5e" />
          <stop offset="100%" stopColor="#881337" />
        </radialGradient>
      </defs>
      <ellipse cx="14" cy="25.2" rx="8.5" ry="1.4" fill="rgba(136,19,55,0.22)" />
      <path
        d="M11 7.6L22 5.4V18.2"
        stroke="#660b29"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        transform="translate(0 1)"
      />
      <path
        d="M11 7.6V19.2"
        stroke="#660b29"
        strokeWidth="2.8"
        strokeLinecap="round"
        transform="translate(0 1)"
      />
      <path
        d="M11 7.4L22 5.2V18"
        stroke={`url(#${uid}-beam)`}
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M11 7.4V19"
        stroke={`url(#${uid}-beam)`}
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <circle cx="8.6" cy="20" r="3.4" fill={`url(#${uid}-disc)`} stroke="rgba(255,255,255,0.75)" strokeWidth="0.8" />
      <circle cx="19.6" cy="18.2" r="3.4" fill={`url(#${uid}-disc)`} stroke="rgba(255,255,255,0.75)" strokeWidth="0.8" />
      <circle cx="7.7" cy="18.8" r="0.9" fill="rgba(255,255,255,0.75)" />
      <circle cx="18.7" cy="17" r="0.9" fill="rgba(255,255,255,0.75)" />
    </svg>
  );
}

/**
 * 3D Clay Rising Sun (Morning Check-In)
 */
export function SunMorning3D({ className = 'w-7 h-7' }) {
  const uid = cleanId(useId());
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      className={className}
    >
      <defs>
        <radialGradient id={`${uid}-sun`} cx="35%" cy="30%" r="72%">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="55%" stopColor="#fb923c" />
          <stop offset="100%" stopColor="#c2410c" />
        </radialGradient>
      </defs>
      <circle cx="14" cy="14" r="6.2" fill={`url(#${uid}-sun)`} stroke="rgba(255,255,255,0.78)" strokeWidth="0.85" />
      <path
        d="M14 3.2V5.4M14 22.6V24.8M3.2 14H5.4M22.6 14H24.8M6.4 6.4L8 8M20 20L21.6 21.6M21.6 6.4L20 8M8 20L6.4 21.6"
        stroke="#fb923c"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <circle cx="11.8" cy="11.6" r="1.4" fill="rgba(255,255,255,0.68)" />
    </svg>
  );
}

/**
 * 3D Clay Crescent Moon & Star (Evening Check-In)
 */
export function MoonEvening3D({ className = 'w-7 h-7' }) {
  const uid = cleanId(useId());
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      className={className}
    >
      <defs>
        <linearGradient id={`${uid}-moon`} x1="6" y1="4" x2="22" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#e0e7ff" />
          <stop offset="55%" stopColor="#a78bfa" />
          <stop offset="100%" stopColor="#5b21b6" />
        </linearGradient>
      </defs>
      <path
        d="M19.8 18.6C18.5 19.2 17 19.5 15.5 19.5C10.5 19.5 6.5 15.5 6.5 10.5C6.5 8.1 7.4 6 8.9 4.4C5.7 5.7 3.5 8.9 3.5 12.6C3.5 17.5 7.5 21.5 12.4 21.5C15.5 21.5 18.2 19.9 19.8 18.6Z"
        fill="#4c1d95"
        transform="translate(1 1)"
      />
      <path
        d="M19.8 18.6C18.5 19.2 17 19.5 15.5 19.5C10.5 19.5 6.5 15.5 6.5 10.5C6.5 8.1 7.4 6 8.9 4.4C5.7 5.7 3.5 8.9 3.5 12.6C3.5 17.5 7.5 21.5 12.4 21.5C15.5 21.5 18.2 19.9 19.8 18.6Z"
        fill={`url(#${uid}-moon)`}
        stroke="rgba(255,255,255,0.75)"
        strokeWidth="0.85"
      />
      <path d="M21 6.5L21.7 8.4L23.6 9.1L21.7 9.8L21 11.7L20.3 9.8L18.4 9.1L20.3 8.4L21 6.5Z" fill="#fde68a" />
    </svg>
  );
}

/**
 * Tactile 3D Study Notebook & Spark (Study Nav & Learning Tracker)
 */
export function StudyBook3D({ className = 'w-6 h-6', active = false }) {
  const uid = cleanId(useId());
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      className={active ? `${className} scale-105` : className}
    >
      <defs>
        <linearGradient id={`${uid}-cover`} x1="6" y1="5" x2="26" y2="27" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fde68a" />
          <stop offset="48%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
        <linearGradient id={`${uid}-spine`} x1="5" y1="5" x2="10" y2="27" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fb7185" />
          <stop offset="100%" stopColor="#9f1239" />
        </linearGradient>
      </defs>
      <ellipse cx="16" cy="28.4" rx="8.8" ry="1.4" fill="rgba(0,0,0,0.24)" />
      <rect x="6.5" y="6" width="19.5" height="21" rx="4" fill="#78350f" />
      <rect
        x="6.5"
        y="4.8"
        width="19.5"
        height="21"
        rx="4"
        fill={`url(#${uid}-cover)`}
        stroke="rgba(255,255,255,0.75)"
        strokeWidth="0.9"
      />
      <rect x="6.5" y="4.8" width="4.4" height="21" rx="2.2" fill={`url(#${uid}-spine)`} />
      <rect x="13" y="9" width="9.5" height="2.6" rx="1.3" fill="rgba(255,255,255,0.85)" />
      <rect x="13" y="13.5" width="7.2" height="2" rx="1" fill="rgba(255,255,255,0.58)" />
      <path d="M22.5 18L23.3 20.1L25.4 20.9L23.3 21.7L22.5 23.8L21.7 21.7L19.6 20.9L21.7 20.1L22.5 18Z" fill="#fffbeb" />
    </svg>
  );
}

/**
 * Tactile 3D Graduation Cap (Subjects & Stream Recommendations)
 */
export function StudyCap3D({ className = 'w-6 h-6', active = false }) {
  const uid = cleanId(useId());
  return (
    <svg viewBox="0 0 32 32" fill="none" className={active ? `${className} scale-105` : className}>
      <defs>
        <linearGradient id={`${uid}-top`} x1="4" y1="6" x2="28" y2="18" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#93c5fd" />
          <stop offset="50%" stopColor="#3b82f6" />
          <stop offset="100%" stopColor="#1d4ed8" />
        </linearGradient>
        <linearGradient id={`${uid}-base`} x1="9" y1="15" x2="23" y2="25" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60a5fa" />
          <stop offset="100%" stopColor="#1e3a8a" />
        </linearGradient>
      </defs>
      <ellipse cx="16" cy="28.4" rx="8.5" ry="1.4" fill="rgba(30,58,138,0.28)" />
      <path d="M9 15.5V21.5C9 23.4 12.1 25 16 25C19.9 25 23 23.4 23 21.5V15.5H9Z" fill={`url(#${uid}-base)`} stroke="rgba(255,255,255,0.55)" strokeWidth="0.8" />
      <path d="M16 5.8L3.6 11.8L16 17.8L28.4 11.8L16 5.8Z" fill="#1e3a8a" transform="translate(0 1)" />
      <path d="M16 5L3.6 11L16 17L28.4 11L16 5Z" fill={`url(#${uid}-top)`} stroke="rgba(255,255,255,0.82)" strokeWidth="0.9" />
      <path d="M25.8 12.5V20.5" stroke="#fbbf24" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="25.8" cy="21.4" r="2" fill="#f59e0b" stroke="rgba(255,255,255,0.7)" strokeWidth="0.6" />
    </svg>
  );
}

/**
 * Tactile 3D Emerald Streak Flame (LeetCode-style Study Streak Chart)
 */
export function StudyFlame3D({ className = 'w-6 h-6', active = false }) {
  const uid = cleanId(useId());
  return (
    <svg viewBox="0 0 32 32" fill="none" className={active ? `${className} scale-105` : className}>
      <defs>
        <radialGradient id={`${uid}-outer`} cx="45%" cy="32%" r="70%">
          <stop offset="0%" stopColor="#86efac" />
          <stop offset="48%" stopColor="#22c55e" />
          <stop offset="100%" stopColor="#15803d" />
        </radialGradient>
        <radialGradient id={`${uid}-core`} cx="50%" cy="40%" r="60%">
          <stop offset="0%" stopColor="#fef9c3" />
          <stop offset="100%" stopColor="#86efac" />
        </radialGradient>
      </defs>
      <ellipse cx="16" cy="28.5" rx="6.8" ry="1.4" fill="rgba(21,128,61,0.3)" />
      <path
        d="M17.2 4.4C17.2 4.4 23.6 9.5 23.6 17C23.6 22.3 20.2 26.8 16 26.8C11.8 26.8 8.4 22.8 8.4 17.6C8.4 13.7 10.7 10.6 12.2 9.4C12.2 9.4 12.4 12.2 14.1 13.2C14.1 13.2 13.6 8.2 17.2 4.4Z"
        fill="#14532d"
        transform="translate(0 1)"
      />
      <path
        d="M17.2 3.8C17.2 3.8 23.6 8.9 23.6 16.4C23.6 21.7 20.2 26.2 16 26.2C11.8 26.2 8.4 22.2 8.4 17C8.4 13.1 10.7 10 12.2 8.8C12.2 8.8 12.4 11.6 14.1 12.6C14.1 12.6 13.6 7.6 17.2 3.8Z"
        fill={`url(#${uid}-outer)`}
        stroke="rgba(255,255,255,0.78)"
        strokeWidth="0.9"
      />
      <path
        d="M16 14.5C18.2 16.4 19.3 18.6 19.3 20.8C19.3 23 17.8 24.7 16 24.7C14.2 24.7 12.7 23 12.7 20.8C12.7 18.4 14.3 16.4 16 14.5Z"
        fill={`url(#${uid}-core)`}
      />
    </svg>
  );
}

/**
 * Tactile 3D Headphones (Audio-Only Study Music Player)
 */
export function StudyHeadphones3D({ className = 'w-6 h-6', active = false }) {
  const uid = cleanId(useId());
  return (
    <svg viewBox="0 0 32 32" fill="none" className={active ? `${className} scale-105` : className}>
      <defs>
        <linearGradient id={`${uid}-band`} x1="6" y1="5" x2="26" y2="19" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f9a8d4" />
          <stop offset="55%" stopColor="#ec4899" />
          <stop offset="100%" stopColor="#9d174d" />
        </linearGradient>
        <linearGradient id={`${uid}-cup`} x1="5" y1="15" x2="11" y2="25" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fde68a" />
          <stop offset="100%" stopColor="#db2777" />
        </linearGradient>
      </defs>
      <ellipse cx="16" cy="28.3" rx="8.6" ry="1.4" fill="rgba(157,23,77,0.28)" />
      <path d="M6.8 18V15C6.8 9.9 10.9 5.8 16 5.8C21.1 5.8 25.2 9.9 25.2 15V18" stroke={`url(#${uid}-band)`} strokeWidth="3.4" strokeLinecap="round" />
      <rect x="4.5" y="15.2" width="5.4" height="9.4" rx="2.7" fill={`url(#${uid}-cup)`} stroke="rgba(255,255,255,0.8)" strokeWidth="0.9" />
      <rect x="22.1" y="15.2" width="5.4" height="9.4" rx="2.7" fill={`url(#${uid}-cup)`} stroke="rgba(255,255,255,0.8)" strokeWidth="0.9" />
      <circle cx="7.2" cy="18.2" r="1" fill="rgba(255,255,255,0.7)" />
      <circle cx="24.8" cy="18.2" r="1" fill="rgba(255,255,255,0.7)" />
    </svg>
  );
}

/**
 * Tactile 3D Stopwatch Timer (Focus Study Timer)
 */
export function StudyTimer3D({ className = 'w-6 h-6', active = false }) {
  const uid = cleanId(useId());
  return (
    <svg viewBox="0 0 32 32" fill="none" className={active ? `${className} scale-105` : className}>
      <defs>
        <radialGradient id={`${uid}-dial`} cx="35%" cy="28%" r="74%">
          <stop offset="0%" stopColor="#e0f2fe" />
          <stop offset="52%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#0369a1" />
        </radialGradient>
      </defs>
      <ellipse cx="16" cy="28.4" rx="7.8" ry="1.4" fill="rgba(3,105,161,0.28)" />
      <rect x="13" y="3.5" width="6" height="2.6" rx="1.3" fill="#0284c7" stroke="rgba(255,255,255,0.7)" strokeWidth="0.6" />
      <circle cx="16" cy="17.2" r="10.2" fill="#075985" transform="translate(0 1)" />
      <circle cx="16" cy="16.5" r="10.2" fill={`url(#${uid}-dial)`} stroke="rgba(255,255,255,0.82)" strokeWidth="0.95" />
      <circle cx="16" cy="16.5" r="7" fill="rgba(255,255,255,0.9)" />
      <path d="M16 12V16.6L19.4 18.6" stroke="#0369a1" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="16" cy="16.6" r="1.4" fill="#f59e0b" />
    </svg>
  );
}

/**
 * Tactile 3D Quiz Spark Card (Groq AI Quiz Generator)
 */
export function StudyQuizBrain3D({ className = 'w-6 h-6', active = false }) {
  const uid = cleanId(useId());
  return (
    <svg viewBox="0 0 32 32" fill="none" className={active ? `${className} scale-105` : className}>
      <defs>
        <radialGradient id={`${uid}-orb`} cx="34%" cy="26%" r="76%">
          <stop offset="0%" stopColor="#ddd6fe" />
          <stop offset="48%" stopColor="#8b5cf6" />
          <stop offset="100%" stopColor="#4c1d95" />
        </radialGradient>
      </defs>
      <ellipse cx="16" cy="28.4" rx="7.6" ry="1.4" fill="rgba(76,29,149,0.3)" />
      <rect x="5" y="5.5" width="22" height="21" rx="6.5" fill="#3b0764" transform="translate(0 1)" />
      <rect x="5" y="4.5" width="22" height="21" rx="6.5" fill={`url(#${uid}-orb)`} stroke="rgba(255,255,255,0.8)" strokeWidth="0.9" />
      <path d="M17.2 8.8L11.5 16.3H16L14.8 21.8L20.5 14.3H16L17.2 8.8Z" fill="#fef08a" stroke="rgba(255,255,255,0.85)" strokeWidth="0.7" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Tactile 3D Gold Trophy (Partner Scoreboard & Shared Quizzes)
 */
export function StudyTrophy3D({ className = 'w-6 h-6', active = false }) {
  const uid = cleanId(useId());
  return (
    <svg viewBox="0 0 32 32" fill="none" className={active ? `${className} scale-105` : className}>
      <defs>
        <linearGradient id={`${uid}-cup`} x1="8" y1="5" x2="24" y2="23" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="45%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>
      </defs>
      <ellipse cx="16" cy="28.4" rx="7.6" ry="1.4" fill="rgba(180,83,9,0.28)" />
      <path d="M9 8.5H6C5 8.5 4.4 9.5 4.8 10.6C5.6 13.1 7.4 14.8 9.6 15" stroke="#f59e0b" strokeWidth="2.1" strokeLinecap="round" />
      <path d="M23 8.5H26C27 8.5 27.6 9.5 27.2 10.6C26.4 13.1 24.6 14.8 22.4 15" stroke="#d97706" strokeWidth="2.1" strokeLinecap="round" />
      <path d="M9.5 5.6H22.5V12.5C22.5 16.4 19.6 19.3 16 19.3C12.4 19.3 9.5 16.4 9.5 12.5V5.6Z" fill={`url(#${uid}-cup)`} stroke="rgba(255,255,255,0.82)" strokeWidth="0.9" />
      <rect x="14.2" y="19.2" width="3.6" height="4.2" fill="#d97706" />
      <rect x="10.4" y="23.2" width="11.2" height="3.2" rx="1.6" fill="#92400e" stroke="rgba(255,255,255,0.55)" strokeWidth="0.7" />
      <path d="M16 9L16.9 11L19 11.3L17.5 12.8L17.9 14.9L16 13.9L14.1 14.9L14.5 12.8L13 11.3L15.1 11L16 9Z" fill="#fffbeb" />
    </svg>
  );
}

/**
 * Tactile 3D Checklist Clipboard (Study Tasks)
 */
export function StudyChecklist3D({ className = 'w-6 h-6', active = false }) {
  const uid = cleanId(useId());
  return (
    <svg viewBox="0 0 32 32" fill="none" className={active ? `${className} scale-105` : className}>
      <defs>
        <linearGradient id={`${uid}-board`} x1="7" y1="5" x2="25" y2="27" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#99f6e4" />
          <stop offset="50%" stopColor="#14b8a6" />
          <stop offset="100%" stopColor="#0f766e" />
        </linearGradient>
      </defs>
      <ellipse cx="16" cy="28.4" rx="8" ry="1.4" fill="rgba(15,118,110,0.28)" />
      <rect x="7" y="6.5" width="18" height="20.5" rx="4.2" fill="#115e59" transform="translate(0 1)" />
      <rect x="7" y="5.4" width="18" height="20.5" rx="4.2" fill={`url(#${uid}-board)`} stroke="rgba(255,255,255,0.8)" strokeWidth="0.9" />
      <rect x="12" y="3.5" width="8" height="3.4" rx="1.7" fill="#fef08a" stroke="rgba(255,255,255,0.85)" strokeWidth="0.7" />
      <path d="M11 13L13 15L17 11" stroke="#ffffff" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="18.5" y="12.2" width="4.2" height="2" rx="1" fill="rgba(255,255,255,0.8)" />
      <path d="M11 19L13 21L17 17" stroke="#ffffff" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="18.5" y="18.2" width="4.2" height="2" rx="1" fill="rgba(255,255,255,0.75)" />
    </svg>
  );
}

/**
 * Tactile 3D Study Bell (Reminders & Partner Nudges)
 */
export function StudyBell3D({ className = 'w-6 h-6', active = false }) {
  const uid = cleanId(useId());
  return (
    <svg viewBox="0 0 32 32" fill="none" className={active ? `${className} scale-105` : className}>
      <defs>
        <radialGradient id={`${uid}-bell`} cx="34%" cy="26%" r="76%">
          <stop offset="0%" stopColor="#fecdd3" />
          <stop offset="46%" stopColor="#fb7185" />
          <stop offset="100%" stopColor="#be123c" />
        </radialGradient>
      </defs>
      <ellipse cx="16" cy="28.4" rx="7.2" ry="1.4" fill="rgba(190,18,60,0.28)" />
      <circle cx="16" cy="24.8" r="2.7" fill="#f59e0b" stroke="rgba(255,255,255,0.75)" strokeWidth="0.7" />
      <path d="M16 5C11.4 5 8.4 8.6 8.4 13.2V18L6.2 21.6H25.8L23.6 18V13.2C23.6 8.6 20.6 5 16 5Z" fill="#881337" transform="translate(0 1)" />
      <path d="M16 4.2C11.4 4.2 8.4 7.8 8.4 12.4V17.2L6.2 20.8H25.8L23.6 17.2V12.4C23.6 7.8 20.6 4.2 16 4.2Z" fill={`url(#${uid}-bell)`} stroke="rgba(255,255,255,0.82)" strokeWidth="0.9" />
      <path d="M11.4 9.2C12.2 7.5 13.7 6.8 15 6.8" stroke="rgba(255,255,255,0.85)" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
}
