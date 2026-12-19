import type { SVGProps } from 'react'

type ArtProps = SVGProps<SVGSVGElement>

function svgBase(props: ArtProps): SVGProps<SVGSVGElement> {
  return {
    viewBox: '0 0 64 64',
    fill: 'none',
    'aria-hidden': true,
    ...props,
  }
}

/* ---------- Hero / Intro Emblems ---------- */
export function LotusAuraArt(props: ArtProps) {
  return (
    <svg {...svgBase(props)} viewBox="0 0 120 120">
      <defs>
        <linearGradient id="manora-lotus-a" x1="15%" y1="10%" x2="85%" y2="90%">
          <stop offset="0%" stopColor="#f4a8cc" />
          <stop offset="50%" stopColor="#b79df4" />
          <stop offset="100%" stopColor="#89bef4" />
        </linearGradient>
        <linearGradient id="manora-lotus-b" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#9ec8f8" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#f9d0e4" stopOpacity="0.9" />
        </linearGradient>
      </defs>
      <circle cx="60" cy="60" r="46" stroke="url(#manora-lotus-a)" strokeWidth="1" strokeDasharray="3 5" opacity="0.7" />
      <circle cx="60" cy="60" r="34" fill="url(#manora-lotus-b)" opacity="0.22" />
      <path d="M60 22c11 14 14 28 0 46-14-18-11-32 0-46Z" fill="url(#manora-lotus-a)" opacity="0.92" />
      <path d="M60 68C43 60 32 47 28 31c15 3 26 14 32 37Z" fill="url(#manora-lotus-b)" opacity="0.88" />
      <path d="M60 68c17-8 28-21 32-37-15 3-26 14-32 37Z" fill="url(#manora-lotus-b)" opacity="0.88" />
      <path d="M60 72C40 72 24 63 18 49c17-2 32 6 42 23Z" fill="#a8c9f7" opacity="0.6" />
      <path d="M60 72c20 0 36-9 42-23-17-2-32 6-42 23Z" fill="#f3bad8" opacity="0.6" />
      <circle cx="60" cy="48" r="4" fill="#ffffff" opacity="0.95" />
      <path d="M60 74v18" stroke="#7d6fa8" strokeWidth="1.8" strokeLinecap="round" opacity="0.45" />
      <circle cx="34" cy="28" r="2.5" fill="#f29cc6" opacity="0.8" />
      <circle cx="88" cy="30" r="2" fill="#8bbbf4" opacity="0.85" />
      <circle cx="94" cy="74" r="2.5" fill="#c0a5f7" opacity="0.7" />
    </svg>
  )
}

export function HorizonGlobeArt(props: ArtProps) {
  return (
    <svg {...svgBase(props)} viewBox="0 0 120 120">
      <defs>
        <linearGradient id="manora-globe-g" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#9ec8f8" />
          <stop offset="55%" stopColor="#b8a1f5" />
          <stop offset="100%" stopColor="#f4b4d2" />
        </linearGradient>
      </defs>
      <circle cx="60" cy="60" r="46" stroke="#b9a8e8" strokeWidth="1" strokeDasharray="3 6" opacity="0.6" />
      <circle cx="60" cy="60" r="32" fill="url(#manora-globe-g)" opacity="0.28" />
      <circle cx="60" cy="60" r="32" stroke="url(#manora-globe-g)" strokeWidth="2" />
      <ellipse cx="60" cy="60" rx="15" ry="32" stroke="url(#manora-globe-g)" strokeWidth="1.5" opacity="0.85" />
      <path d="M29 50h62M29 70h62" stroke="url(#manora-globe-g)" strokeWidth="1.4" opacity="0.75" />
      <circle cx="76" cy="40" r="5" fill="#ffffff" />
      <circle cx="76" cy="40" r="9" fill="#f4a8cc" opacity="0.35" />
      <path d="M22 80c12-10 26-10 38 0s26 10 38 0" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" opacity="0.7" />
    </svg>
  )
}

/* ---------- Goal Illustrations ---------- */
export function StressGoalArt(props: ArtProps) {
  return (
    <svg {...svgBase(props)}>
      <circle cx="32" cy="32" r="26" fill="currentColor" opacity="0.08" />
      <path d="M12 34c5-7 10-7 15 0s10 7 15 0 10-7 10 0" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M14 43c5-6 10-6 15 0s10 6 15 0 8-5 8 0" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity="0.62" />
      <circle cx="32" cy="20" r="6" fill="currentColor" opacity="0.28" />
      <circle cx="32" cy="20" r="3" fill="currentColor" />
    </svg>
  )
}

export function SleepGoalArt(props: ArtProps) {
  return (
    <svg {...svgBase(props)}>
      <circle cx="32" cy="32" r="26" fill="currentColor" opacity="0.08" />
      <path
        d="M39.5 16.5A15.5 15.5 0 1 0 47.5 40a12.5 12.5 0 0 1-8-23.5Z"
        fill="currentColor"
        opacity="0.88"
      />
      <circle cx="44" cy="20" r="2" fill="currentColor" opacity="0.75" />
      <path d="M47 26v4M45 28h4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="20" cy="18" r="1.6" fill="currentColor" opacity="0.55" />
    </svg>
  )
}

export function MovementGoalArt(props: ArtProps) {
  return (
    <svg {...svgBase(props)}>
      <circle cx="32" cy="32" r="26" fill="currentColor" opacity="0.08" />
      <path d="M14 42h36" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" opacity="0.45" />
      <path d="M21 42a11 11 0 0 1 22 0" fill="currentColor" opacity="0.85" />
      <path d="M32 16v5M19 22l3.5 3.5M45 22l-3.5 3.5M14 33h4M46 33h4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  )
}

export function RoutineGoalArt(props: ArtProps) {
  return (
    <svg {...svgBase(props)}>
      <circle cx="32" cy="32" r="26" fill="currentColor" opacity="0.08" />
      <circle cx="32" cy="32" r="16" stroke="currentColor" strokeWidth="2" strokeDasharray="4 4" opacity="0.6" />
      <circle cx="32" cy="32" r="9.5" stroke="currentColor" strokeWidth="2.2" />
      <circle cx="32" cy="16" r="3.5" fill="currentColor" />
      <circle cx="45" cy="40" r="2.8" fill="currentColor" opacity="0.65" />
      <circle cx="32" cy="32" r="3" fill="currentColor" />
    </svg>
  )
}

export function WellbeingGoalArt(props: ArtProps) {
  return (
    <svg {...svgBase(props)}>
      <circle cx="32" cy="32" r="26" fill="currentColor" opacity="0.08" />
      <path d="M32 12 36.2 26.5 50 32l-13.8 5.5L32 52l-4.2-14.5L14 32l13.8-5.5L32 12Z" fill="currentColor" opacity="0.86" />
      <circle cx="46" cy="18" r="2.4" fill="currentColor" opacity="0.6" />
      <circle cx="18" cy="46" r="2" fill="currentColor" opacity="0.5" />
    </svg>
  )
}

/* ---------- Activity Illustrations ---------- */
export function WalkingArt(props: ArtProps) {
  return (
    <svg {...svgBase(props)}>
      <circle cx="32" cy="32" r="25" fill="currentColor" opacity="0.08" />
      <path d="M16 46c8-4 12-11 16-18s8-10 16-12" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeDasharray="1 0" />
      <circle cx="48" cy="16" r="3.5" fill="currentColor" />
      <circle cx="24" cy="40" r="2.5" fill="currentColor" opacity="0.55" />
      <circle cx="36" cy="24" r="2.2" fill="currentColor" opacity="0.4" />
    </svg>
  )
}

export function StrengthArt(props: ArtProps) {
  return (
    <svg {...svgBase(props)}>
      <circle cx="32" cy="32" r="25" fill="currentColor" opacity="0.08" />
      <rect x="14" y="23" width="6" height="18" rx="3" fill="currentColor" />
      <rect x="44" y="23" width="6" height="18" rx="3" fill="currentColor" />
      <rect x="21" y="19" width="5" height="26" rx="2.5" fill="currentColor" opacity="0.65" />
      <rect x="38" y="19" width="5" height="26" rx="2.5" fill="currentColor" opacity="0.65" />
      <path d="M26 32h12" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
    </svg>
  )
}

export function MobilityArt(props: ArtProps) {
  return (
    <svg {...svgBase(props)}>
      <circle cx="32" cy="32" r="25" fill="currentColor" opacity="0.08" />
      <path d="M18 42a14 14 0 1 1 28-4" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M46 38a14 14 0 0 1-24 9" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" opacity="0.45" />
      <path d="M41 34l5 4.5 4.5-5" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="32" cy="32" r="4" fill="currentColor" />
    </svg>
  )
}

export function YogaArt(props: ArtProps) {
  return (
    <svg {...svgBase(props)}>
      <circle cx="32" cy="32" r="25" fill="currentColor" opacity="0.08" />
      <circle cx="32" cy="18" r="4.5" fill="currentColor" />
      <path d="M32 24c-6 4-10 10-10 15h20c0-5-4-11-10-15Z" fill="currentColor" opacity="0.82" />
      <path d="M16 44c5-4 10-5 16-5s11 1 16 5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  )
}

export function TeamSportArt(props: ArtProps) {
  return (
    <svg {...svgBase(props)}>
      <circle cx="32" cy="32" r="25" fill="currentColor" opacity="0.08" />
      <circle cx="24" cy="28" r="9" fill="currentColor" opacity="0.72" />
      <circle cx="40" cy="28" r="9" fill="currentColor" opacity="0.42" />
      <circle cx="32" cy="40" r="8" fill="currentColor" opacity="0.9" />
    </svg>
  )
}

export function GentleArt(props: ArtProps) {
  return (
    <svg {...svgBase(props)}>
      <circle cx="32" cy="32" r="25" fill="currentColor" opacity="0.08" />
      <path d="M32 48c0-14 0-22 14-28-4 14-8 22-14 28Z" fill="currentColor" opacity="0.86" />
      <path d="M32 48c0-12 0-19-12-24 2 12 6 19 12 24Z" fill="currentColor" opacity="0.48" />
    </svg>
  )
}

/* ---------- Lifestyle Mini Icons ---------- */
export function LifestyleArt({ code, ...props }: ArtProps & { code: string }) {
  switch (code) {
    case 'morning':
      return (
        <svg {...svgBase(props)} viewBox="0 0 36 36">
          <path d="M6 25h24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity="0.45" />
          <path d="M11 25a7 7 0 0 1 14 0" fill="currentColor" />
          <path d="M18 8v4M10 12l2.5 2.5M26 12l-2.5 2.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      )
    case 'afternoon':
      return (
        <svg {...svgBase(props)} viewBox="0 0 36 36">
          <circle cx="18" cy="18" r="6" fill="currentColor" />
          <path d="M18 6v3M18 27v3M6 18h3M27 18h3M9.5 9.5l2.2 2.2M24.3 24.3l2.2 2.2M26.5 9.5l-2.2 2.2M11.7 24.3l-2.2 2.2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      )
    case 'evening':
      return (
        <svg {...svgBase(props)} viewBox="0 0 36 36">
          <path d="M23 9.5A9.5 9.5 0 1 0 28 24a7.5 7.5 0 0 1-5-14.5Z" fill="currentColor" />
          <circle cx="26" cy="11" r="1.5" fill="currentColor" opacity="0.7" />
        </svg>
      )
    case 'short_sessions':
      return (
        <svg {...svgBase(props)} viewBox="0 0 36 36">
          <circle cx="18" cy="19" r="10" stroke="currentColor" strokeWidth="2" opacity="0.35" />
          <path d="M18 19V11a8 8 0 0 1 6.8 3.8L18 19Z" fill="currentColor" />
          <path d="M15 6h6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      )
    case 'flexible_sessions':
      return (
        <svg {...svgBase(props)} viewBox="0 0 36 36">
          <path d="M6 20c4-6 8-6 12 0s8 6 12 0" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M6 13c4-5 8-5 12 0s8 5 12 0" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" opacity="0.45" />
        </svg>
      )
    case 'home':
      return (
        <svg {...svgBase(props)} viewBox="0 0 36 36">
          <path d="M6 17 18 7l12 10" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M9 16v12a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V16" fill="currentColor" opacity="0.2" stroke="currentColor" strokeWidth="1.8" />
        </svg>
      )
    case 'outdoors':
      return (
        <svg {...svgBase(props)} viewBox="0 0 36 36">
          <path d="M18 30V15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <path d="M18 6c-6 6-9 11-9 15a9 9 0 0 0 18 0c0-4-3-9-9-15Z" fill="currentColor" opacity="0.78" />
        </svg>
      )
    case 'gym':
    default:
      return (
        <svg {...svgBase(props)} viewBox="0 0 36 36">
          <rect x="6" y="13" width="4.5" height="10" rx="2" fill="currentColor" />
          <rect x="25.5" y="13" width="4.5" height="10" rx="2" fill="currentColor" />
          <path d="M10.5 18h15" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
        </svg>
      )
  }
}

export function CelebrationSparkArt(props: ArtProps) {
  return (
    <svg {...svgBase(props)} viewBox="0 0 120 120">
      <defs>
        <linearGradient id="manora-spark-g" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#f29cc6" />
          <stop offset="50%" stopColor="#a98cf2" />
          <stop offset="100%" stopColor="#77b6f4" />
        </linearGradient>
      </defs>
      <circle cx="60" cy="60" r="44" fill="url(#manora-spark-g)" opacity="0.16" />
      <circle cx="60" cy="60" r="32" stroke="url(#manora-spark-g)" strokeWidth="1.5" strokeDasharray="4 5" />
      <path d="M60 22l7 25 25 7-25 7-7 25-7-25-25-7 25-7 7-25Z" fill="url(#manora-spark-g)" />
      <circle cx="28" cy="30" r="3.5" fill="#f29cc6" />
      <circle cx="94" cy="34" r="3" fill="#77b6f4" />
      <circle cx="90" cy="88" r="3.5" fill="#b49cf5" />
    </svg>
  )
}
