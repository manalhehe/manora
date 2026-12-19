import type { SVGProps } from 'react'

type IconProps = SVGProps<SVGSVGElement>

function base(props: IconProps): SVGProps<SVGSVGElement> {
  return {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.75,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true,
    ...props,
  }
}

export function HomeIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5.5 9.5V20a1 1 0 0 0 1 1H10v-5.5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1V21h3.5a1 1 0 0 0 1-1V9.5" />
    </svg>
  )
}

export function TargetIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
    </svg>
  )
}

export function CheckCircleIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="12" cy="12" r="9" />
      <path d="m8.5 12.5 2.4 2.4 4.8-5.1" />
    </svg>
  )
}

export function CheckIcon(props: IconProps) {
  return (
    <svg {...base(props)} strokeWidth={2.25}>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  )
}

export function ActivityIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M3 12h4l2.5-6 5 12 2.5-6H21" />
    </svg>
  )
}

export function NutritionIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M12 21c-4.5-2.6-7-6-7-9.8A6.5 6.5 0 0 1 12 5a6.5 6.5 0 0 1 7 6.2c0 3.8-2.5 7.2-7 9.8Z" />
      <path d="M12 5c0-1.6 1-3 2.8-3.5" />
      <path d="M12 20v-7" />
    </svg>
  )
}

export function ChartIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M4 20h16" />
      <rect x="6" y="12" width="3" height="8" rx="1" />
      <rect x="10.5" y="7" width="3" height="13" rx="1" />
      <rect x="15" y="4" width="3" height="16" rx="1" />
    </svg>
  )
}

export function FlameIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M12 2.5c1.5 3 4.5 4.5 5.5 8A6 6 0 0 1 12 20.5a6 6 0 0 1-5.5-8.5c.8-1.8 2-2.8 2.5-4.5 1 1.5 2 2 2 2s.5-4 1-7Z" />
    </svg>
  )
}

export function BoltIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M13 2.5 4.5 13.5H11l-.5 8L19.5 10.5H13l0-8Z" />
    </svg>
  )
}

export function WheatIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M12 21V3" />
      <path d="M12 8c-3 0-5-1.5-5-4 3 0 5 1.5 5 4Z" />
      <path d="M12 8c3 0 5-1.5 5-4-3 0-5 1.5-5 4Z" />
      <path d="M12 13c-3 0-5-1.5-5-4 3 0 5 1.5 5 4Z" />
      <path d="M12 13c3 0 5-1.5 5-4-3 0-5 1.5-5 4Z" />
      <path d="M12 18c-3 0-5-1.5-5-4 3 0 5 1.5 5 4Z" />
      <path d="M12 18c3 0 5-1.5 5-4-3 0-5 1.5-5 4Z" />
    </svg>
  )
}

export function DropIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M12 3s6.5 7.2 6.5 11.5a6.5 6.5 0 0 1-13 0C5.5 10.2 12 3 12 3Z" />
    </svg>
  )
}

export function SparkleIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M12 3l1.9 5.3L19 10.2l-5.1 1.9L12 17.5l-1.9-5.4L5 10.2l5.1-1.9L12 3Z" />
    </svg>
  )
}

export function SearchIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.8-3.8" />
    </svg>
  )
}

export function PlusIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  )
}

export function ArrowUpRightIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M7 17 17 7M8 7h9v9" />
    </svg>
  )
}

export function ChevronLeftIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="m15 6-6 6 6 6" />
    </svg>
  )
}

export function ChevronRightIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="m9 6 6 6-6 6" />
    </svg>
  )
}

export function LogOutIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="m16 17 5-5-5-5" />
      <path d="M21 12H9" />
    </svg>
  )
}

export function SunriseIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M12 3v3M4.9 8.9l2.1 2.1M19.1 8.9 17 11M3 18h18M7 18a5 5 0 0 1 10 0" />
    </svg>
  )
}

export function SunIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2.5 12h2M19.5 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  )
}

export function MoonIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M20.2 14.3A8.5 8.5 0 0 1 9.7 3.8a8.5 8.5 0 1 0 10.5 10.5Z" />
    </svg>
  )
}

export function CookieIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="12" cy="12" r="9" />
      <circle cx="9" cy="10" r="1" fill="currentColor" stroke="none" />
      <circle cx="14.5" cy="9" r="1" fill="currentColor" stroke="none" />
      <circle cx="13" cy="14.5" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="8.5" cy="14.5" r="0.8" fill="currentColor" stroke="none" />
    </svg>
  )
}

export function CalendarIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="3" y="5" width="18" height="16" rx="3" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </svg>
  )
}

export function ScaleIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="3.5" y="4.5" width="17" height="16" rx="3.5" />
      <path d="M7.5 11.5a4.5 4.5 0 0 1 9 0" />
      <path d="m12 11.5 2-2.2" />
      <circle cx="12" cy="11.5" r="0.9" fill="currentColor" stroke="none" />
      <path d="M8.5 16.5h7" />
    </svg>
  )
}

export function CloseIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  )
}

export function BrandLeafIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M18 3.5c0 8-4.5 12.5-12.5 12.5C5.5 8 10 3.5 18 3.5Z" />
      <path d="M18 3.5c0 8 4.5 12.5 12.5 12.5C30.5 8 26 3.5 18 3.5Z" />
      <path d="M18 32.5V12" />
      <path d="M18 19.5c-4.8 0-7.5 2.7-7.5 7.5 4.8 0 7.5-2.7 7.5-7.5Z" />
      <path d="M18 24.5c4.8 0 7.5 2.7 7.5 7.5-4.8 0-7.5-2.7-7.5-7.5Z" />
    </svg>
  )
}
