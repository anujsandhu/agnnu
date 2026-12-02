import { useId } from 'react';
import { motion } from 'framer-motion';

function cleanId(raw) {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '');
}

/**
 * Glossy 3D Heart (Us tab & Mood/Love accents)
 */
export function Heart3D({ className = 'w-6 h-6', active = false }) {
  const uid = cleanId(useId());
  return (
    <motion.svg
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      animate={
        active
          ? { scale: [1, 1.1, 1, 1.06, 1], y: [0, -1, 0] }
          : { scale: [1, 1.03, 1], y: [0, -0.5, 0] }
      }
      transition={{ duration: active ? 2.2 : 3.4, repeat: Infinity, ease: 'easeInOut' }}
    >
      <defs>
        <radialGradient id={`${uid}-bg`} cx="35%" cy="28%" r="72%">
          <stop offset="0%" stopColor="#ff9bb5" />
          <stop offset="48%" stopColor="#e84273" />
          <stop offset="100%" stopColor="#8f1239" />
        </radialGradient>
        <linearGradient id={`${uid}-rim`} x1="6" y1="5" x2="26" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="rgba(255,255,255,0.75)" />
          <stop offset="100%" stopColor="rgba(255,255,255,0.05)" />
        </linearGradient>
      </defs>
      <ellipse cx="16" cy="28.2" rx="7.5" ry="1.8" fill="rgba(143,18,57,0.28)" />
      <path
        d="M16 26.8C16 26.8 5 20.1 5 11.7C5 7.9 7.9 5 11.5 5C13.6 5 15.1 6 16 7.4C16.9 6 18.4 5 20.5 5C24.1 5 27 7.9 27 11.7C27 20.1 16 26.8 16 26.8Z"
        fill={`url(#${uid}-bg)`}
        stroke={`url(#${uid}-rim)`}
        strokeWidth="0.9"
      />
      <path
        d="M9.3 9.2C10.2 7.8 11.8 7.4 13.1 7.9"
        stroke="rgba(255,255,255,0.78)"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <circle cx="11.4" cy="12.1" r="1.15" fill="rgba(255,255,255,0.5)" />
    </motion.svg>
  );
}

/**
 * Sculpted 3D Camera (Daily tab & Snap prompts)
 */
export function Camera3D({ className = 'w-6 h-6', active = false }) {
  const uid = cleanId(useId());
  return (
    <motion.svg
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      animate={active ? { y: [0, -1.2, 0], rotate: [0, -2, 2, 0] } : { y: [0, -0.5, 0] }}
      transition={{ duration: active ? 2.6 : 4, repeat: Infinity, ease: 'easeInOut' }}
    >
      <defs>
        <linearGradient id={`${uid}-body`} x1="4" y1="8" x2="28" y2="27" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fdf2f8" />
          <stop offset="52%" stopColor="#e5b8c8" />
          <stop offset="100%" stopColor="#9e4765" />
        </linearGradient>
        <radialGradient id={`${uid}-lens`} cx="38%" cy="35%" r="65%">
          <stop offset="0%" stopColor="#7dd3fc" />
          <stop offset="48%" stopColor="#4338ca" />
          <stop offset="100%" stopColor="#1e1b4b" />
        </radialGradient>
      </defs>
      <ellipse cx="16" cy="28" rx="9" ry="1.7" fill="rgba(0,0,0,0.22)" />
      <rect x="11" y="6" width="10" height="4.5" rx="2.2" fill="#d98aa4" />
      <rect
        x="4"
        y="9"
        width="24"
        height="17"
        rx="5.5"
        fill={`url(#${uid}-body)`}
        stroke="rgba(255,255,255,0.65)"
        strokeWidth="0.9"
      />
      <circle cx="16" cy="17.5" r="5.6" fill="#311021" stroke="rgba(255,255,255,0.45)" strokeWidth="1" />
      <circle cx="16" cy="17.5" r="4.1" fill={`url(#${uid}-lens)`} />
      <circle cx="14.4" cy="15.8" r="1.2" fill="rgba(255,255,255,0.82)" />
      <motion.circle
        cx="23.5"
        cy="12.6"
        r="1.35"
        fill="#fde047"
        animate={{ opacity: active ? [0.65, 1, 0.65] : [0.5, 0.85, 0.5], scale: active ? [0.9, 1.2, 0.9] : 1 }}
        transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
      />
    </motion.svg>
  );
}

/**
 * Layered 3D Photo Album (Album tab)
 */
export function Album3D({ className = 'w-6 h-6', active = false }) {
  const uid = cleanId(useId());
  return (
    <motion.svg
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      animate={active ? { y: [0, -1.2, 0] } : { y: [0, -0.4, 0] }}
      transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
    >
      <defs>
        <linearGradient id={`${uid}-back`} x1="4" y1="5" x2="22" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#c4b5fd" />
          <stop offset="100%" stopColor="#6d28d9" />
        </linearGradient>
        <linearGradient id={`${uid}-sky`} x1="8" y1="8" x2="27" y2="25" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fbcfe8" />
          <stop offset="55%" stopColor="#f472b6" />
          <stop offset="100%" stopColor="#9d174d" />
        </linearGradient>
      </defs>
      <rect
        x="4.5"
        y="6.5"
        width="17"
        height="16.5"
        rx="4"
        transform="rotate(-9 13 14.5)"
        fill={`url(#${uid}-back)`}
        stroke="rgba(255,255,255,0.5)"
        strokeWidth="0.8"
      />
      <rect
        x="9"
        y="8"
        width="18.5"
        height="17.5"
        rx="4.5"
        fill={`url(#${uid}-sky)`}
        stroke="rgba(255,255,255,0.75)"
        strokeWidth="1"
      />
      <path d="M10.5 22.8L15.4 17.1L18.7 20.4L21.9 16.5L26 22.8H10.5Z" fill="rgba(80, 7, 36, 0.55)" />
      <motion.circle
        cx="22.4"
        cy="12.7"
        r="2.1"
        fill="#fef08a"
        animate={{ scale: active ? [1, 1.15, 1] : 1 }}
        transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
      />
    </motion.svg>
  );
}

/**
 * 3D Golden Padlock & Crimson Body (Secret Whisper card)
 */
export function LockHeart3D({ className = 'w-6 h-6' }) {
  const uid = cleanId(useId());
  return (
    <motion.svg
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      animate={{ rotate: [0, -3, 3, 0], y: [0, -0.8, 0] }}
      transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
    >
      <defs>
        <linearGradient id={`${uid}-shackle`} x1="11" y1="4" x2="21" y2="14" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="100%" stopColor="#d97706" />
        </linearGradient>
        <radialGradient id={`${uid}-lock`} cx="35%" cy="28%" r="75%">
          <stop offset="0%" stopColor="#fb7185" />
          <stop offset="55%" stopColor="#be123c" />
          <stop offset="100%" stopColor="#4c0519" />
        </radialGradient>
      </defs>
      <path
        d="M11 13.5V10.5C11 7.7 13.2 5.5 16 5.5C18.8 5.5 21 7.7 21 10.5V13.5"
        stroke={`url(#${uid}-shackle)`}
        strokeWidth="3.1"
        strokeLinecap="round"
      />
      <rect
        x="6.5"
        y="12.5"
        width="19"
        height="15"
        rx="5"
        fill={`url(#${uid}-lock)`}
        stroke="rgba(255,255,255,0.45)"
        strokeWidth="0.9"
      />
      <circle cx="16" cy="19.2" r="2.1" fill="#fde68a" />
      <rect x="15.1" y="20.4" width="1.8" height="3.2" rx="0.9" fill="#fde68a" />
      <path d="M9.5 15.2H15" stroke="rgba(255,255,255,0.55)" strokeWidth="1.5" strokeLinecap="round" />
    </motion.svg>
  );
}

/**
 * 3D Amber Bell with gentle ring chime (One-click Alarm card)
 */
export function Bell3D({ className = 'w-6 h-6' }) {
  const uid = cleanId(useId());
  return (
    <motion.svg
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      style={{ transformOrigin: '16px 6px' }}
      animate={{ rotate: [0, -7, 7, -4, 4, 0] }}
      transition={{ duration: 3.2, repeat: Infinity, repeatDelay: 1.4, ease: 'easeInOut' }}
    >
      <defs>
        <radialGradient id={`${uid}-bell`} cx="36%" cy="28%" r="72%">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="50%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#92400e" />
        </radialGradient>
      </defs>
      <circle cx="16" cy="25.2" r="2.7" fill="#b45309" />
      <path
        d="M16 5.2C11.7 5.2 9.2 8.2 8.7 13.1L7.3 19.6C6.9 21.3 8.1 22.8 9.8 22.8H22.2C23.9 22.8 25.1 21.3 24.7 19.6L23.3 13.1C22.8 8.2 20.3 5.2 16 5.2Z"
        fill={`url(#${uid}-bell)`}
        stroke="rgba(255,255,255,0.65)"
        strokeWidth="0.9"
      />
      <path d="M11.6 10.1C11.1 12.2 10.6 15.3 10.3 17.5" stroke="rgba(255,255,255,0.72)" strokeWidth="1.8" strokeLinecap="round" />
    </motion.svg>
  );
}

/**
 * 3D Sparkling Crystal Heart (Mood & Pings card)
 */
export function HeartSpark3D({ className = 'w-6 h-6' }) {
  const uid = cleanId(useId());
  return (
    <motion.svg
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      animate={{ y: [0, -1, 0], scale: [1, 1.04, 1] }}
      transition={{ duration: 3.1, repeat: Infinity, ease: 'easeInOut' }}
    >
      <defs>
        <radialGradient id={`${uid}-hs`} cx="35%" cy="30%" r="72%">
          <stop offset="0%" stopColor="#fbcfe8" />
          <stop offset="55%" stopColor="#ec4899" />
          <stop offset="100%" stopColor="#831843" />
        </radialGradient>
      </defs>
      <path
        d="M15 26C15 26 5.5 20.1 5.5 12.8C5.5 9.4 8 6.8 11.2 6.8C13.1 6.8 14.3 7.7 15 8.9C15.7 7.7 16.9 6.8 18.8 6.8C22 6.8 24.5 9.4 24.5 12.8C24.5 20.1 15 26 15 26Z"
        fill={`url(#${uid}-hs)`}
        stroke="rgba(255,255,255,0.6)"
        strokeWidth="0.9"
      />
      <path d="M9.1 10.8C9.8 9.6 11 9.1 12.1 9.4" stroke="rgba(255,255,255,0.75)" strokeWidth="1.8" strokeLinecap="round" />
      <motion.path
        d="M25.2 5.2L26 7.5L28.3 8.3L26 9.1L25.2 11.4L24.4 9.1L22.1 8.3L24.4 7.5L25.2 5.2Z"
        fill="#fde047"
        animate={{ scale: [0.85, 1.25, 0.85], rotate: [0, 20, 0] }}
        transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
      />
    </motion.svg>
  );
}

/**
 * 3D Frosted Chat Bubble (Daily Question card)
 */
export function ChatBubble3D({ className = 'w-6 h-6' }) {
  const uid = cleanId(useId());
  return (
    <motion.svg
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      animate={{ y: [0, -0.9, 0] }}
      transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
    >
      <defs>
        <linearGradient id={`${uid}-chat`} x1="5" y1="6" x2="27" y2="25" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f5d0fe" />
          <stop offset="52%" stopColor="#c084fc" />
          <stop offset="100%" stopColor="#6b21a8" />
        </linearGradient>
      </defs>
      <path
        d="M16 5.5C9.4 5.5 4.2 9.9 4.2 15.3C4.2 18.1 5.6 20.6 7.9 22.3L6.6 26.8L11.6 24.4C13 24.8 14.5 25.1 16 25.1C22.6 25.1 27.8 20.7 27.8 15.3C27.8 9.9 22.6 5.5 16 5.5Z"
        fill={`url(#${uid}-chat)`}
        stroke="rgba(255,255,255,0.65)"
        strokeWidth="0.9"
      />
      {[11.6, 16, 20.4].map((cx, i) => (
        <motion.circle
          key={cx}
          cx={cx}
          cy="15.3"
          r="1.45"
          fill="#ffffff"
          animate={{ opacity: [0.45, 1, 0.45], y: [0, -1, 0] }}
          transition={{ duration: 1.5, delay: i * 0.22, repeat: Infinity, ease: 'easeInOut' }}
        />
      ))}
    </motion.svg>
  );
}

/**
 * 3D Golden Faceted Sparkle Star (Quick Notes & Album spotlight)
 */
export function SparkStar3D({ className = 'w-6 h-6' }) {
  const uid = cleanId(useId());
  return (
    <motion.svg
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      animate={{ rotate: [0, 8, -8, 0], scale: [1, 1.07, 1] }}
      transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
    >
      <defs>
        <radialGradient id={`${uid}-star`} cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#fef9c3" />
          <stop offset="50%" stopColor="#fbbf24" />
          <stop offset="100%" stopColor="#b45309" />
        </radialGradient>
      </defs>
      <path
        d="M15.5 4.2L18.4 12.6L26.8 15.5L18.4 18.4L15.5 26.8L12.6 18.4L4.2 15.5L12.6 12.6L15.5 4.2Z"
        fill={`url(#${uid}-star)`}
        stroke="rgba(255,255,255,0.75)"
        strokeWidth="0.85"
      />
      <motion.circle
        cx="25"
        cy="8"
        r="1.9"
        fill="#fde047"
        animate={{ scale: [0.7, 1.25, 0.7], opacity: [0.6, 1, 0.6] }}
        transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
      />
    </motion.svg>
  );
}

/**
 * 3D Glossy Tear-off Calendar with Heart (Special Days card)
 */
export function Calendar3D({ className = 'w-6 h-6' }) {
  const uid = cleanId(useId());
  return (
    <motion.svg
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      animate={{ y: [0, -0.9, 0] }}
      transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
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
      <rect
        x="5"
        y="7.5"
        width="22"
        height="19.5"
        rx="5"
        fill={`url(#${uid}-cal-body)`}
        stroke="rgba(255,255,255,0.7)"
        strokeWidth="0.9"
      />
      <path d="M5 12.5C5 9.7 7.2 7.5 10 7.5H22C24.8 7.5 27 9.7 27 12.5V14H5V12.5Z" fill={`url(#${uid}-cal-top)`} />
      <rect x="9.5" y="4.8" width="2.6" height="5" rx="1.3" fill="#fde68a" />
      <rect x="19.9" y="4.8" width="2.6" height="5" rx="1.3" fill="#fde68a" />
      <motion.path
        d="M16 24C16 24 11.4 21 11.4 18C11.4 16.5 12.5 15.5 13.8 15.5C14.7 15.5 15.5 16 16 16.7C16.5 16 17.3 15.5 18.2 15.5C19.5 15.5 20.6 16.5 20.6 18C20.6 21 16 24 16 24Z"
        fill="#e11d48"
        animate={{ scale: [1, 1.14, 1] }}
        transition={{ duration: 2.3, repeat: Infinity, ease: 'easeInOut' }}
      />
    </motion.svg>
  );
}

/**
 * 3D Checklist & Floating Compass Star (Bucket List card)
 */
export function BucketStar3D({ className = 'w-6 h-6' }) {
  const uid = cleanId(useId());
  return (
    <motion.svg
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      animate={{ y: [0, -0.9, 0] }}
      transition={{ duration: 3.3, repeat: Infinity, ease: 'easeInOut' }}
    >
      <defs>
        <linearGradient id={`${uid}-card`} x1="5" y1="5" x2="27" y2="27" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#bae6fd" />
          <stop offset="55%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#0369a1" />
        </linearGradient>
      </defs>
      <rect
        x="5.5"
        y="5.5"
        width="21"
        height="21"
        rx="6"
        fill={`url(#${uid}-card)`}
        stroke="rgba(255,255,255,0.72)"
        strokeWidth="0.9"
      />
      <motion.path
        d="M10.8 16.3L14.4 19.9L21.6 12.3"
        stroke="#ffffff"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        animate={{ scale: [1, 1.07, 1] }}
        transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
      />
    </motion.svg>
  );
}

/**
 * 3D Wax-Sealed Love Envelope (Love Notes card)
 */
export function EnvelopeLove3D({ className = 'w-6 h-6' }) {
  const uid = cleanId(useId());
  return (
    <motion.svg
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      animate={{ y: [0, -0.8, 0], rotate: [0, -1.5, 1.5, 0] }}
      transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
    >
      <defs>
        <linearGradient id={`${uid}-env`} x1="4" y1="8" x2="28" y2="25" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fff1f2" />
          <stop offset="55%" stopColor="#fecdd3" />
          <stop offset="100%" stopColor="#fda4af" />
        </linearGradient>
      </defs>
      <rect
        x="4.5"
        y="8.5"
        width="23"
        height="16.5"
        rx="4"
        fill={`url(#${uid}-env)`}
        stroke="rgba(255,255,255,0.8)"
        strokeWidth="0.9"
      />
      <path d="M5.5 10L16 17.5L26.5 10" stroke="#e11d48" strokeOpacity="0.45" strokeWidth="1.5" strokeLinecap="round" />
      <motion.circle
        cx="16"
        cy="17.5"
        r="3.3"
        fill="#e11d48"
        animate={{ scale: [1, 1.12, 1] }}
        transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
      />
      <circle cx="15" cy="16.4" r="0.9" fill="rgba(255,255,255,0.65)" />
    </motion.svg>
  );
}

/**
 * 3D Glowing Distance Location Pin (Us Hero distance well)
 */
export function Pin3D({ className = 'w-5 h-5' }) {
  const uid = cleanId(useId());
  return (
    <motion.svg
      viewBox="0 0 28 28"
      fill="none"
      className={className}
      animate={{ y: [0, -1.5, 0] }}
      transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
    >
      <defs>
        <radialGradient id={`${uid}-pin`} cx="35%" cy="28%" r="72%">
          <stop offset="0%" stopColor="#fda4af" />
          <stop offset="55%" stopColor="#e11d48" />
          <stop offset="100%" stopColor="#881337" />
        </radialGradient>
      </defs>
      <motion.ellipse
        cx="14"
        cy="24.5"
        rx="5.2"
        ry="1.5"
        fill="rgba(225,29,72,0.32)"
        animate={{ scale: [1, 1.25, 1], opacity: [0.35, 0.7, 0.35] }}
        transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
      />
      <path
        d="M14 3.5C9.6 3.5 6 7 6 11.4C6 16.9 14 23.8 14 23.8C14 23.8 22 16.9 22 11.4C22 7 18.4 3.5 14 3.5Z"
        fill={`url(#${uid}-pin)`}
        stroke="rgba(255,255,255,0.7)"
        strokeWidth="0.9"
      />
      <circle cx="14" cy="11.2" r="2.9" fill="#fff1f2" />
    </motion.svg>
  );
}

/**
 * 3D Flickering Streak Flame (Daily header)
 */
export function Flame3D({ className = 'w-4 h-4' }) {
  const uid = cleanId(useId());
  return (
    <motion.svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      animate={{ scale: [1, 1.12, 0.97, 1.08, 1], rotate: [0, -3, 3, 0] }}
      transition={{ duration: 1.9, repeat: Infinity, ease: 'easeInOut' }}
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
    </motion.svg>
  );
}
