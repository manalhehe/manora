import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import DashboardShell from '../components/dashboard/DashboardShell'
import {
  ActivityIcon,
  ArrowUpRightIcon,
  ChartIcon,
  CheckCircleIcon,
  CheckIcon,
  SparkleIcon,
} from '../components/Icons'
import { useAuth } from '../contexts/useAuth'
import {
  DashboardApiError,
  getDashboardSummary,
} from '../services/dashboard.service'
import type { DashboardSummary } from '../types/dashboard'

export default function Dashboard() {
  const { user } = useAuth()
  const [summary, setSummary] = useState<DashboardSummary | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const response = await getDashboardSummary()
      setSummary(response.dashboard)
    } catch (requestError) {
      setError(
        requestError instanceof DashboardApiError
          ? requestError.message
          : 'Could not load your dashboard.',
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void (async () => {
      try {
        const response = await getDashboardSummary()
        setSummary(response.dashboard)
      } catch (requestError) {
        setError(
          requestError instanceof DashboardApiError
            ? requestError.message
            : 'Could not load your dashboard.',
        )
      } finally {
        setLoading(false)
      }
    })()
  }, [])

  const dateLabel = summary
    ? new Intl.DateTimeFormat(undefined, {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
      }).format(new Date(`${summary.localDate}T12:00:00`))
    : 'Today'

  const firstName = user?.fullName?.split(' ')[0] ?? 'friend'
  const habitPct =
    summary && summary.today.habits.total > 0
      ? Math.round((summary.today.habits.completed / summary.today.habits.total) * 100)
      : 0

  return (
    <DashboardShell>
      <header className="dashboard-hero-banner">
        <div>
          <p className="dashboard-eyebrow">{dateLabel}</p>
          <h1>
            Welcome back, <em>{firstName}.</em>
          </h1>
          <p className="dashboard-hero-sub">
            {summary && summary.today.habits.total > 0
              ? `You’ve completed ${summary.today.habits.completed} of ${summary.today.habits.total} habits today. Keep your momentum gentle and steady.`
              : 'Every calm, consistent choice builds lasting momentum.'}
          </p>
          {summary && summary.today.habits.total > 0 && (
            <div className="dashboard-hero-progress">
              <div className="dashboard-hero-progress-head">
                <span>Daily habit progress</span>
                <span>{habitPct}%</span>
              </div>
              <div className="dashboard-hero-track" aria-hidden="true">
                <div
                  className="dashboard-hero-fill"
                  style={{ width: `${habitPct}%` }}
                />
              </div>
            </div>
          )}
        </div>

        <div className="dashboard-hero-actions">
          <Link className="dashboard-hero-btn" to="/dashboard/habits">
            <span>Add a habit</span>
            <ArrowUpRightIcon />
          </Link>
          <Link className="dashboard-hero-link" to="/dashboard/nutrition">
            Log today’s nutrition <ArrowUpRightIcon width={14} height={14} />
          </Link>
        </div>
      </header>

      {loading && (
        <section className="dashboard-loading" role="status">
          <span className="loading-mark" aria-hidden="true" />
          Loading your journey…
        </section>
      )}
      {error && (
        <section className="dashboard-error" role="alert">
          <p>{error}</p>
          <button type="button" onClick={() => void load()}>Try again</button>
        </section>
      )}

      {!loading && !error && summary && (
        <>
          <section className="dashboard-stats" aria-label="Today's overview">
            <article className="dashboard-stat-card accent-sage">
              <div className="stat-card-top">
                <span>Daily habits</span>
                <span className="stat-icon-badge" aria-hidden="true">
                  <CheckCircleIcon />
                </span>
              </div>
              <div>
                <strong>{summary.today.habits.completed}/{summary.today.habits.total}</strong>
                <p>{summary.today.habits.total === 0 ? 'No habits yet' : 'completed today'}</p>
              </div>
            </article>
            <article className="dashboard-stat-card accent-amber">
              <div className="stat-card-top">
                <span>Today’s activity</span>
                <span className="stat-icon-badge" aria-hidden="true">
                  <ActivityIcon />
                </span>
              </div>
              <div>
                <strong>{summary.today.activities.durationMinutes}</strong>
                <p>minutes recorded</p>
              </div>
            </article>
            <article className="dashboard-stat-card accent-terracotta">
              <div className="stat-card-top">
                <span>Monthly activity</span>
                <span className="stat-icon-badge" aria-hidden="true">
                  <ChartIcon />
                </span>
              </div>
              <div>
                <strong>{summary.month.activityCount}</strong>
                <p>sessions recorded</p>
              </div>
            </article>
          </section>

          <section className="dashboard-grid">
            <article className="dashboard-panel">
              <div className="panel-heading">
                <div>
                  <p>Today</p>
                  <h2>Your habits</h2>
                </div>
                <Link to="/dashboard/habits">Manage</Link>
              </div>
              {summary.activeHabits.length === 0 ? (
                <div className="dashboard-empty">
                  <span aria-hidden="true">
                    <CheckIcon />
                  </span>
                  <h3>Start with one small habit.</h3>
                  <p>Create a daily action that feels realistic.</p>
                  <Link to="/dashboard/habits">Create your first habit</Link>
                </div>
              ) : (
                <div className="dashboard-habit-list">
                  {summary.activeHabits.map((habit) => (
                    <div className="dashboard-habit-row" key={habit.id}>
                      <span
                        className={`habit-status-dot${habit.completedToday ? ' is-complete' : ''}`}
                        aria-hidden="true"
                      >
                        <CheckIcon />
                      </span>
                      <strong>{habit.name}</strong>
                      <small className={`habit-status-pill${habit.completedToday ? ' is-complete' : ''}`}>
                        {habit.completedToday ? 'Done' : 'Open'}
                      </small>
                    </div>
                  ))}
                </div>
              )}
            </article>

            <article className="dashboard-panel">
              <div className="panel-heading">
                <div>
                  <p>Journey</p>
                  <h2>Your goals</h2>
                </div>
                <Link to="/dashboard/goals">View</Link>
              </div>
              {summary.goals.length === 0 ? (
                <div className="dashboard-empty compact">
                  <h3>No goals selected</h3>
                  <p>Complete or update onboarding to set goals.</p>
                  <Link to="/dashboard/goals">Review goals</Link>
                </div>
              ) : (
                <div className="dashboard-goal-list">
                  {summary.goals.map((goal) => (
                    <div key={goal.code}>
                      <span className="goal-chip-icon" aria-hidden="true">
                        <SparkleIcon />
                      </span>
                      <strong>{goal.label}</strong>
                    </div>
                  ))}
                </div>
              )}
            </article>

            <article className="dashboard-panel wide">
              <div className="panel-heading">
                <div>
                  <p>Recent</p>
                  <h2>Activity history</h2>
                </div>
                <Link to="/dashboard/activities">View all</Link>
              </div>
              {summary.recentActivities.length === 0 ? (
                <div className="dashboard-empty compact">
                  <h3>No activities recorded</h3>
                  <p>Your first real session will appear here.</p>
                  <Link to="/dashboard/activities">Record activity</Link>
                </div>
              ) : (
                <div className="dashboard-activity-list">
                  {summary.recentActivities.map((activity) => (
                    <div key={activity.id}>
                      <span>{activity.activityCode.replaceAll('_', ' ')}</span>
                      <strong>{activity.durationMinutes} min</strong>
                      <small>{activity.activityDate}</small>
                    </div>
                  ))}
                </div>
              )}
            </article>
          </section>
        </>
      )}
    </DashboardShell>
  )
}
