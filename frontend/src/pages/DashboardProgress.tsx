import { useEffect, useState } from 'react'
import DashboardShell from '../components/dashboard/DashboardShell'
import { ActivityIcon, ChartIcon, FlameIcon } from '../components/Icons'
import {
  getHabitProgress,
  getDashboardSummary,
} from '../services/dashboard.service'
import type {
  DashboardSummary,
  HabitTrendPoint,
} from '../types/dashboard'

function shiftDate(date: string, days: number) {
  const [year, month, day] = date.split('-').map(Number)
  const shifted = new Date(0)
  shifted.setUTCFullYear(year, month - 1, day + days)
  return shifted.toISOString().slice(0, 10)
}

export default function DashboardProgress() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null)
  const [trend, setTrend] = useState<HabitTrendPoint[]>([])
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const summaryResponse = await getDashboardSummary()
      setSummary(summaryResponse.dashboard)
      const localDate = summaryResponse.dashboard.localDate
      const start = shiftDate(localDate, -29)
      const progressResponse = await getHabitProgress(start, localDate)
      setTrend(progressResponse.habitTrend)
      setSelectedDate((current) =>
        current && progressResponse.habitTrend.some((point) => point.date === current)
          ? current
          : localDate,
      )
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not load progress.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const summaryResponse = await getDashboardSummary()
        if (!active) return
        setSummary(summaryResponse.dashboard)
        const localDate = summaryResponse.dashboard.localDate
        const start = shiftDate(localDate, -29)
        const progressResponse = await getHabitProgress(start, localDate)
        if (!active) return
        setTrend(progressResponse.habitTrend)
        setSelectedDate(localDate)
      } catch (requestError) {
        if (!active) return
        setError(requestError instanceof Error ? requestError.message : 'Could not load progress.')
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [])

  const maxCompleted = Math.max(1, ...trend.map((point) => point.completed))
  const selectedPoint =
    trend.find((point) => point.date === selectedDate) ??
    trend[trend.length - 1] ??
    null
  const firstPoint = trend[0]
  const midPoint = trend.length > 2 ? trend[Math.floor(trend.length / 2)] : undefined
  const lastPoint = trend[trend.length - 1]

  return (
    <DashboardShell>
      <header className="dashboard-heading">
        <div><p className="dashboard-eyebrow">30-DAY VIEW</p><h1>Progress</h1></div>
      </header>

      {error && (
        <section className="dashboard-error" role="alert">
          <p>{error}</p>
          <button type="button" onClick={() => void load()}>Reload progress</button>
        </section>
      )}

      {loading ? (
        <section className="dashboard-loading" role="status">
          <span className="loading-mark" aria-hidden="true" />
          Loading progress…
        </section>
      ) : summary ? (
        <>
          <section className="dashboard-stats" aria-label="Progress summary">
            <article className="dashboard-stat-card accent-sage">
              <div className="stat-card-top">
                <span>Weekly activity</span>
                <span className="stat-icon-badge" aria-hidden="true">
                  <ActivityIcon />
                </span>
              </div>
              <div>
                <strong>{summary.week.activityCount}</strong>
                <p>sessions in the past 7 days</p>
              </div>
            </article>
            <article className="dashboard-stat-card accent-amber">
              <div className="stat-card-top">
                <span>Weekly duration</span>
                <span className="stat-icon-badge" aria-hidden="true">
                  <FlameIcon />
                </span>
              </div>
              <div>
                <strong>{summary.week.durationMinutes}</strong>
                <p>minutes recorded</p>
              </div>
            </article>
            <article className="dashboard-stat-card accent-terracotta">
              <div className="stat-card-top">
                <span>Monthly duration</span>
                <span className="stat-icon-badge" aria-hidden="true">
                  <ChartIcon />
                </span>
              </div>
              <div>
                <strong>{summary.month.durationMinutes}</strong>
                <p>minutes recorded</p>
              </div>
            </article>
          </section>

          <section className="dashboard-panel progress-panel">
            <div className="panel-heading">
              <div><p>Habit completions</p><h2>Last 30 days</h2></div>
              {selectedPoint && (
                <span className="habit-status-pill is-complete" aria-live="polite">
                  {selectedPoint.date}: {selectedPoint.completed}{' '}
                  {selectedPoint.completed === 1 ? 'completion' : 'completions'}
                </span>
              )}
            </div>
            {trend.every((point) => point.completed === 0) ? (
              <div className="dashboard-empty">
                <h3>No habit completions yet</h3>
                <p>Completed habits will build this trend.</p>
              </div>
            ) : (
              <>
                <div className="progress-chart-scroll">
                  <div
                    className="progress-chart"
                    role="group"
                    aria-label="Habit completions over the last 30 days. Tap or focus a bar to inspect that day."
                  >
                    {trend.map((point) => {
                      const isSelected = selectedPoint?.date === point.date
                      const label = `${point.date}: ${point.completed} completion${point.completed === 1 ? '' : 's'}`
                      return (
                        <button
                          key={point.date}
                          type="button"
                          className={`progress-bar${isSelected ? ' is-selected' : ''}`}
                          title={label}
                          aria-label={label}
                          aria-pressed={isSelected}
                          onClick={() => setSelectedDate(point.date)}
                          onFocus={() => setSelectedDate(point.date)}
                          style={{ height: `${Math.max(8, (point.completed / maxCompleted) * 100)}%` }}
                        />
                      )
                    })}
                  </div>
                </div>
                <div className="progress-chart-axis" aria-hidden="true">
                  <span>{firstPoint?.date.slice(5)}</span>
                  <span>{midPoint?.date.slice(5)}</span>
                  <span>Max: {maxCompleted} · {lastPoint?.date.slice(5)}</span>
                </div>
              </>
            )}
          </section>
        </>
      ) : null}
    </DashboardShell>
  )
}
