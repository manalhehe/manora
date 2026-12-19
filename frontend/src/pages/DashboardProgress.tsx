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

export default function DashboardProgress() {
  const [summary, setSummary] = useState<DashboardSummary | null>(null)
  const [trend, setTrend] = useState<HabitTrendPoint[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  const shiftDate = (date: string, days: number) => {
    const [year, month, day] = date.split('-').map(Number)
    const shifted = new Date(0)
    shifted.setUTCFullYear(year, month - 1, day + days)
    return shifted.toISOString().slice(0, 10)
  }

  useEffect(() => {
    void (async () => {
      setLoading(true)
      setError('')
      try {
        const summaryResponse = await getDashboardSummary()
        setSummary(summaryResponse.dashboard)
        const localDate = summaryResponse.dashboard.localDate
        const start = shiftDate(localDate, -29)
        const progressResponse = await getHabitProgress(start, localDate)
        setTrend(progressResponse.habitTrend)
      } catch (requestError) {
        setError(requestError instanceof Error ? requestError.message : 'Could not load progress.')
      } finally {
        setLoading(false)
      }
    })()
  }, [])

  const maxCompleted = Math.max(1, ...trend.map((point) => point.completed))

  return (
    <DashboardShell>
      <header className="dashboard-heading">
        <div><p className="dashboard-eyebrow">30-DAY VIEW</p><h1>Progress</h1></div>
      </header>

      {error && <section className="dashboard-error" role="alert"><p>{error}</p></section>}

      {loading ? (
        <section className="dashboard-loading">Loading progress…</section>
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
            </div>
            {trend.every((point) => point.completed === 0) ? (
              <div className="dashboard-empty">
                <h3>No habit completions yet</h3>
                <p>Completed habits will build this trend.</p>
              </div>
            ) : (
              <div className="progress-chart" role="img" aria-label="Habit completions over the last 30 days">
                {trend.map((point) => (
                  <span
                    key={point.date}
                    title={`${point.date}: ${point.completed} completion${point.completed === 1 ? '' : 's'}`}
                    style={{ height: `${Math.max(4, (point.completed / maxCompleted) * 100)}%` }}
                  />
                ))}
              </div>
            )}
          </section>
        </>
      ) : null}
    </DashboardShell>
  )
}
