import { useId, useMemo, useState } from 'react'
import type { WeightMeasurement } from '../../types/weight'
import {
  WEIGHT_RANGE_OPTIONS,
  computeDeltaKg,
  computePercentageChange,
  filterMeasurementsByRange,
  formatEditorialDate,
  formatShortDate,
  formatSignedKg,
  formatSignedPercent,
  formatWeightKg,
  type WeightRange,
} from '../../utils/weight'

interface WeightChartProps {
  measurements: readonly WeightMeasurement[]
  todayStr: string
  range: WeightRange
  onRangeChange: (range: WeightRange) => void
  onOpenLogModal: () => void
}

const CHART_WIDTH = 720
const CHART_HEIGHT = 272
const PAD_LEFT = 54
const PAD_RIGHT = 24
const PAD_TOP = 24
const PAD_BOTTOM = 42

export default function WeightChart({
  measurements,
  todayStr,
  range,
  onRangeChange,
  onOpenLogModal,
}: WeightChartProps) {
  const gradientId = useId()
  const areaGradientId = useId()
  const [selectedId, setSelectedId] = useState<number | null>(null)

  const points = useMemo(
    () => filterMeasurementsByRange(measurements, range, todayStr),
    [measurements, range, todayStr],
  )

  const allChronological = useMemo(
    () =>
      [...measurements].sort((a, b) =>
        a.measuredOn === b.measuredOn
          ? a.id - b.id
          : a.measuredOn.localeCompare(b.measuredOn),
      ),
    [measurements],
  )

  const previousById = useMemo(() => {
    const map = new Map<number, WeightMeasurement | null>()
    allChronological.forEach((entry, index) => {
      map.set(entry.id, index > 0 ? allChronological[index - 1] : null)
    })
    return map
  }, [allChronological])

  const activePoint =
    points.find((entry) => entry.id === selectedId) ??
    (points.length > 0 ? points[points.length - 1] : null)

  const plotGeometry = useMemo(() => {
    if (points.length === 0) return null

    const innerW = CHART_WIDTH - PAD_LEFT - PAD_RIGHT
    const innerH = CHART_HEIGHT - PAD_TOP - PAD_BOTTOM
    const weights = points.map((p) => p.weightKg)
    const rawMin = Math.min(...weights)
    const rawMax = Math.max(...weights)
    const span = rawMax - rawMin
    const padding = span === 0 ? Math.max(1.5, rawMin * 0.025) : Math.max(0.5, span * 0.22)
    const yMin = Math.max(0, Math.floor((rawMin - padding) * 2) / 2)
    const yMax = Math.ceil((rawMax + padding) * 2) / 2
    const yRange = yMax - yMin || 1

    const minTime = new Date(`${points[0].measuredOn}T12:00:00Z`).getTime()
    const maxTime = new Date(
      `${points[points.length - 1].measuredOn}T12:00:00Z`,
    ).getTime()
    const timeRange = maxTime - minTime

    const coords = points.map((entry, idx) => {
      const entryTime = new Date(`${entry.measuredOn}T12:00:00Z`).getTime()
      const xRatio =
        points.length === 1
          ? 0.5
          : timeRange > 0
            ? (entryTime - minTime) / timeRange
            : idx / (points.length - 1)
      const yRatio = (entry.weightKg - yMin) / yRange
      return {
        entry,
        x: PAD_LEFT + xRatio * innerW,
        y: PAD_TOP + innerH - yRatio * innerH,
      }
    })

    const linePath = coords
      .map((coord, idx) => `${idx === 0 ? 'M' : 'L'} ${coord.x.toFixed(2)} ${coord.y.toFixed(2)}`)
      .join(' ')

    const areaPath =
      coords.length > 1
        ? `${linePath} L ${coords[coords.length - 1].x.toFixed(2)} ${(PAD_TOP + innerH).toFixed(2)} L ${coords[0].x.toFixed(2)} ${(PAD_TOP + innerH).toFixed(2)} Z`
        : ''

    const yTicks = [0, 0.5, 1].map((ratio) => ({
      value: yMin + ratio * yRange,
      y: PAD_TOP + innerH - ratio * innerH,
    }))

    const xTickIndices =
      coords.length <= 3
        ? coords.map((_, i) => i)
        : [0, Math.floor((coords.length - 1) / 2), coords.length - 1]

    const xTicks = Array.from(new Set(xTickIndices)).map((i) => ({
      label: formatShortDate(coords[i].entry.measuredOn),
      x: coords[i].x,
      align:
        i === 0 && coords.length > 1
          ? ('start' as const)
          : i === coords.length - 1 && coords.length > 1
            ? ('end' as const)
            : ('middle' as const),
    }))

    return { coords, linePath, areaPath, yTicks, xTicks }
  }, [points])

  const activePrevious = activePoint ? previousById.get(activePoint.id) ?? null : null
  const activeDeltaKg =
    activePoint && activePrevious
      ? computeDeltaKg(activePoint.weightKg, activePrevious.weightKg)
      : null
  const activeDeltaPct =
    activePoint && activePrevious
      ? computePercentageChange(activePoint.weightKg, activePrevious.weightKg)
      : null

  return (
    <section className="dashboard-panel weight-chart-panel" aria-labelledby="weight-chart-heading">
      <div className="weight-chart-head">
        <div>
          <p className="weight-section-eyebrow">Over time</p>
          <h2 id="weight-chart-heading">Weight progression</h2>
        </div>

        <div className="weight-range-tabs" role="tablist" aria-label="Time range">
          {WEIGHT_RANGE_OPTIONS.map((option) => {
            const isActive = range === option.value
            return (
              <button
                key={option.value}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={option.ariaLabel}
                className={`weight-range-tab${isActive ? ' is-active' : ''}`}
                onClick={() => onRangeChange(option.value)}
              >
                {option.label}
              </button>
            )
          })}
        </div>
      </div>

      {measurements.length === 0 ? (
        <div className="weight-chart-empty">
          <h3>Your trend line begins with one entry</h3>
          <p>Only real recorded measurements are plotted — never estimated points.</p>
          <button
            type="button"
            className="dashboard-secondary-button"
            onClick={onOpenLogModal}
          >
            Log your first weight
          </button>
        </div>
      ) : points.length === 0 ? (
        <div className="weight-chart-empty">
          <h3>No entries in this period</h3>
          <p>Switch to a wider range or record a measurement for this window.</p>
          <div className="weight-chart-empty-actions">
            {range !== 'all' && (
              <button
                type="button"
                className="dashboard-secondary-button"
                onClick={() => onRangeChange('all')}
              >
                View all history
              </button>
            )}
            <button
              type="button"
              className="dashboard-action"
              onClick={onOpenLogModal}
            >
              Log weight
            </button>
          </div>
        </div>
      ) : (
        <>
          {activePoint && (
            <div className="weight-tooltip-bar" role="status" aria-live="polite">
              <div className="weight-tooltip-primary">
                <span className="weight-tooltip-date">
                  {formatEditorialDate(activePoint.measuredOn)}
                </span>
                <strong className="weight-tooltip-value">
                  {formatWeightKg(activePoint.weightKg)}
                </strong>
              </div>
              <div className="weight-tooltip-meta">
                {activeDeltaKg !== null && activeDeltaPct !== null ? (
                  <span className="weight-delta-pill">
                    {formatSignedKg(activeDeltaKg)} ({formatSignedPercent(activeDeltaPct)}) vs previous
                  </span>
                ) : (
                  <span className="weight-delta-pill is-baseline">
                    First recorded measurement
                  </span>
                )}
                {activePoint.note && (
                  <span className="weight-tooltip-note">{activePoint.note}</span>
                )}
              </div>
            </div>
          )}

          <div className="weight-chart-stage">
            <svg
              className="weight-chart-svg"
              viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
              role="img"
              aria-label={`Weight chart showing ${points.length} ${points.length === 1 ? 'measurement' : 'measurements'}`}
            >
              <defs>
                <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#a34d72" />
                  <stop offset="52%" stopColor="#5a42a2" />
                  <stop offset="100%" stopColor="#3b71a6" />
                </linearGradient>
                <linearGradient id={areaGradientId} x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#7b62c4" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#f8f2eb" stopOpacity="0" />
                </linearGradient>
              </defs>

              {plotGeometry?.yTicks.map((tick) => (
                <g key={tick.value}>
                  <line
                    x1={PAD_LEFT}
                    y1={tick.y}
                    x2={CHART_WIDTH - PAD_RIGHT}
                    y2={tick.y}
                    className="weight-chart-gridline"
                  />
                  <text
                    x={PAD_LEFT - 10}
                    y={tick.y + 4}
                    textAnchor="end"
                    className="weight-chart-tick"
                  >
                    {tick.value.toFixed(1)}
                  </text>
                </g>
              ))}

              {plotGeometry?.areaPath && (
                <path
                  d={plotGeometry.areaPath}
                  fill={`url(#${areaGradientId})`}
                />
              )}

              {plotGeometry && plotGeometry.coords.length > 1 && (
                <path
                  d={plotGeometry.linePath}
                  fill="none"
                  stroke={`url(#${gradientId})`}
                  strokeWidth={2.75}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              {plotGeometry?.xTicks.map((tick, idx) => (
                <text
                  key={`${tick.label}-${idx}`}
                  x={tick.x}
                  y={CHART_HEIGHT - 12}
                  textAnchor={tick.align}
                  className="weight-chart-tick"
                >
                  {tick.label}
                </text>
              ))}

              {plotGeometry?.coords.map(({ entry, x, y }) => {
                const isSelected = activePoint?.id === entry.id
                return (
                  <g
                    key={entry.id}
                    className="weight-chart-point-group"
                    onClick={() => setSelectedId(entry.id)}
                    onMouseEnter={() => setSelectedId(entry.id)}
                  >
                    <circle cx={x} cy={y} r={18} fill="transparent" />
                    {isSelected && (
                      <circle cx={x} cy={y} r={10} className="weight-chart-halo" />
                    )}
                    <circle
                      cx={x}
                      cy={y}
                      r={isSelected ? 5.5 : 4}
                      className={`weight-chart-dot${isSelected ? ' is-selected' : ''}`}
                    />
                  </g>
                )
              })}
            </svg>
          </div>

          {points.length === 1 && (
            <p className="weight-chart-footnote">
              Only one measurement is recorded in this range. Add another entry whenever you’re ready to see the line unfold.
            </p>
          )}

          <div
            className="weight-point-strip"
            role="group"
            aria-label="Select a recorded measurement"
          >
            {points.map((entry) => {
              const isSelected = activePoint?.id === entry.id
              return (
                <button
                  key={entry.id}
                  type="button"
                  aria-pressed={isSelected}
                  className={`weight-point-chip${isSelected ? ' is-selected' : ''}`}
                  onClick={() => setSelectedId(entry.id)}
                  onFocus={() => setSelectedId(entry.id)}
                >
                  <span>{formatShortDate(entry.measuredOn)}</span>
                  <strong>{formatWeightKg(entry.weightKg)}</strong>
                </button>
              )
            })}
          </div>
        </>
      )}
    </section>
  )
}
