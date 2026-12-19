import { useId } from 'react'
import type { WaterDailySummary, WaterUnit } from '../../types/water'
import { formatWaterAmount } from '../../utils/water'

interface WaterProgressRingProps {
  summary: WaterDailySummary
  unit: WaterUnit
}

const SIZE = 188
const STROKE = 14
const RADIUS = (SIZE - STROKE) / 2
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

export default function WaterProgressRing({
  summary,
  unit,
}: WaterProgressRingProps) {
  const gradientId = useId()
  const clampedPct = Math.min(100, Math.max(0, summary.progressPct))
  const offset = CIRCUMFERENCE * (1 - clampedPct / 100)

  return (
    <div
      className="water-ring-wrap"
      role="progressbar"
      aria-label="Daily water progress"
      aria-valuemin={0}
      aria-valuemax={summary.goalMl}
      aria-valuenow={Math.min(summary.totalMl, summary.goalMl)}
      aria-valuetext={`${formatWaterAmount(summary.totalMl, unit)} of ${formatWaterAmount(summary.goalMl, unit)} (${summary.progressPct}%)`}
    >
      <svg
        className="water-ring-svg"
        width={SIZE}
        height={SIZE}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#9ec5ea" />
            <stop offset="55%" stopColor="#6b9fd1" />
            <stop offset="100%" stopColor="#c97b9b" />
          </linearGradient>
        </defs>
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          stroke="rgb(248 242 235 / 14%)"
          strokeWidth={STROKE}
        />
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={RADIUS}
          fill="none"
          stroke={`url(#${gradientId})`}
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
          className="water-ring-arc"
        />
      </svg>

      <div className="water-ring-center">
        <strong className="water-ring-pct">
          {Math.round(summary.progressPct)}%
        </strong>
        <span>of daily goal</span>
      </div>
    </div>
  )
}
