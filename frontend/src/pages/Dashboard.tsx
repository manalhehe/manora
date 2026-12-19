import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import DashboardShell from '../components/dashboard/DashboardShell'
import {
  ActivityIcon,
  ArrowUpRightIcon,
  BoltIcon,
  ChartIcon,
  CheckCircleIcon,
  CheckIcon,
  DropIcon,
  FlameIcon,
  SparkleIcon,
  WheatIcon,
} from '../components/Icons'
import { formatNutrientValue } from '../utils/nutrition'
import {
  computeWeightSummary,
  formatEditorialDate,
  formatSignedKg,
  formatSignedPercent,
  formatWeightKg,
} from '../utils/weight'
import { useAuth } from '../contexts/useAuth'
import {
  DashboardApiError,
  getDashboardSummary,
} from '../services/dashboard.service'
import { getLatestWeight } from '../services/weight.service'
import { getWaterDay } from '../services/water.service'
import { formatWaterAmount } from '../utils/water'
import type { DashboardSummary } from '../types/dashboard'
import type { WeightStats } from '../types/weight'
import type { WaterDailySummary, WaterSettings } from '../types/water'
import './DashboardWeight.css'
import './DashboardWater.css'

export default function Dashboard() {
  const { user } = useAuth()
  const [summary, setSummary] = useState<DashboardSummary | null>(null)
  const [weightStats, setWeightStats] = useState<WeightStats | null>(null)
  const [weightError, setWeightError] = useState('')
  const [waterSummary, setWaterSummary] = useState<WaterDailySummary | null>(null)
  const [waterSettings, setWaterSettings] = useState<WaterSettings | null>(null)
  const [waterError, setWaterError] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  const load = async () => {
    setLoading(true)
    setError('')
    setWeightError('')
    setWaterError('')
    try {
      const [dashboardResult, weightResult, waterResult] = await Promise.allSettled([
        getDashboardSummary(),
        getLatestWeight(),
        getWaterDay(),
      ])
      if (dashboardResult.status === 'fulfilled') {
        setSummary(dashboardResult.value.dashboard)
      } else {
        throw dashboardResult.reason
      }
      if (weightResult.status === 'fulfilled') {
        setWeightStats(weightResult.value.stats)
      } else {
        setWeightStats(null)
        setWeightError('Could not load weight summary.')
      }
      if (waterResult.status === 'fulfilled') {
        setWaterSummary(waterResult.value.summary)
        setWaterSettings(waterResult.value.settings)
      } else {
        setWaterSummary(null)
        setWaterSettings(null)
        setWaterError('Could not load hydration summary.')
      }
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
        const [dashboardResult, weightResult, waterResult] = await Promise.allSettled([
          getDashboardSummary(),
          getLatestWeight(),
          getWaterDay(),
        ])
        if (dashboardResult.status === 'fulfilled') {
          setSummary(dashboardResult.value.dashboard)
        } else {
          throw dashboardResult.reason
        }
        if (weightResult.status === 'fulfilled') {
          setWeightStats(weightResult.value.stats)
        } else {
          setWeightStats(null)
          setWeightError('Could not load weight summary.')
        }
        if (waterResult.status === 'fulfilled') {
          setWaterSummary(waterResult.value.summary)
          setWaterSettings(waterResult.value.settings)
        } else {
          setWaterSummary(null)
          setWaterSettings(null)
          setWaterError('Could not load hydration summary.')
        }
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
                  <p>Today</p>
                  <h2>Nutrition snapshot</h2>
                </div>
                <Link to="/dashboard/nutrition">Open nutrition</Link>
              </div>
              {!summary.today.nutrition || summary.today.nutrition.mealCount === 0 ? (
                <div className="dashboard-empty compact">
                  <h3>No meals logged today</h3>
                  <p>Log meals or search global foods to track real stored nutrition.</p>
                  <Link to="/dashboard/nutrition">Log nutrition</Link>
                </div>
              ) : (
                <>
                  <section
                    className="dashboard-stats nutrition-stats"
                    aria-label="Today's stored nutritional totals"
                  >
                    <article className="dashboard-stat-card accent-amber">
                      <div className="stat-card-top">
                        <span>Calories</span>
                        <span className="stat-icon-badge" aria-hidden="true">
                          <FlameIcon />
                        </span>
                      </div>
                      <div>
                        <strong>
                          {summary.today.nutrition.caloriesKcal.total !== null
                            ? `${formatNutrientValue(summary.today.nutrition.caloriesKcal.total)} kcal`
                            : '—'}
                        </strong>
                        <p>
                          {summary.today.nutrition.caloriesKcal.total === null
                            ? 'No stored values yet'
                            : `from ${summary.today.nutrition.caloriesKcal.knownCount} of ${summary.today.nutrition.caloriesKcal.itemCount} items`}
                        </p>
                      </div>
                    </article>
                    <article className="dashboard-stat-card accent-sage">
                      <div className="stat-card-top">
                        <span>Protein</span>
                        <span className="stat-icon-badge" aria-hidden="true">
                          <BoltIcon />
                        </span>
                      </div>
                      <div>
                        <strong>
                          {summary.today.nutrition.proteinG.total !== null
                            ? `${formatNutrientValue(summary.today.nutrition.proteinG.total)}g`
                            : '—'}
                        </strong>
                        <p>
                          {summary.today.nutrition.proteinG.total === null
                            ? 'No stored values yet'
                            : `from ${summary.today.nutrition.proteinG.knownCount} of ${summary.today.nutrition.proteinG.itemCount} items`}
                        </p>
                      </div>
                    </article>
                    <article className="dashboard-stat-card accent-amber">
                      <div className="stat-card-top">
                        <span>Carbs</span>
                        <span className="stat-icon-badge" aria-hidden="true">
                          <WheatIcon />
                        </span>
                      </div>
                      <div>
                        <strong>
                          {summary.today.nutrition.carbohydratesG.total !== null
                            ? `${formatNutrientValue(summary.today.nutrition.carbohydratesG.total)}g`
                            : '—'}
                        </strong>
                        <p>
                          {summary.today.nutrition.carbohydratesG.total === null
                            ? 'No stored values yet'
                            : `from ${summary.today.nutrition.carbohydratesG.knownCount} of ${summary.today.nutrition.carbohydratesG.itemCount} items`}
                        </p>
                      </div>
                    </article>
                    <article className="dashboard-stat-card accent-terracotta">
                      <div className="stat-card-top">
                        <span>Fat</span>
                        <span className="stat-icon-badge" aria-hidden="true">
                          <DropIcon />
                        </span>
                      </div>
                      <div>
                        <strong>
                          {summary.today.nutrition.fatG.total !== null
                            ? `${formatNutrientValue(summary.today.nutrition.fatG.total)}g`
                            : '—'}
                        </strong>
                        <p>
                          {summary.today.nutrition.fatG.total === null
                            ? 'No stored values yet'
                            : `from ${summary.today.nutrition.fatG.knownCount} of ${summary.today.nutrition.fatG.itemCount} items`}
                        </p>
                      </div>
                    </article>
                  </section>
                  <p className="dashboard-muted">
                    {summary.today.nutrition.mealCount}{' '}
                    {summary.today.nutrition.mealCount === 1 ? 'meal' : 'meals'} logged ·{' '}
                    {summary.today.nutrition.itemCount}{' '}
                    {summary.today.nutrition.itemCount === 1 ? 'item' : 'items'}.
                    Missing nutrient values stay blank rather than zero.
                  </p>
                </>
              )}
            </article>

            <article className="dashboard-panel wide">
              <div className="panel-heading">
                <div>
                  <p>Today</p>
                  <h2>Hydration</h2>
                </div>
                <Link to="/dashboard/water">Open water</Link>
              </div>
              {waterError ? (
                <p className="dashboard-muted">{waterError}</p>
              ) : !waterSummary || !waterSettings ? (
                <div className="dashboard-empty compact">
                  <h3>Start tracking your hydration</h3>
                  <p>Log your water intake to track daily progress.</p>
                  <Link to="/dashboard/water">Open water tracker</Link>
                </div>
              ) : (
                <div className="water-summary-row">
                  <div className="water-summary-top">
                    <strong>
                      {formatWaterAmount(waterSummary.totalMl, waterSettings.preferredUnit)}
                    </strong>
                    <span>
                      of {formatWaterAmount(waterSummary.goalMl, waterSettings.preferredUnit)} ·{' '}
                      {waterSummary.goalMet
                        ? 'Daily goal reached'
                        : `${formatWaterAmount(waterSummary.remainingMl, waterSettings.preferredUnit)} remaining`}
                    </span>
                  </div>
                  <div
                    className="water-summary-track"
                    role="progressbar"
                    aria-label="Today's water progress"
                    aria-valuemin={0}
                    aria-valuemax={waterSummary.goalMl}
                    aria-valuenow={Math.min(waterSummary.totalMl, waterSummary.goalMl)}
                  >
                    <div
                      className="water-summary-fill"
                      style={{
                        width: `${Math.min(100, Math.max(0, waterSummary.progressPct))}%`,
                      }}
                    />
                  </div>
                </div>
              )}
            </article>

            <article className="dashboard-panel wide">
              <div className="panel-heading">
                <div>
                  <p>Check-ins</p>
                  <h2>Weight progress</h2>
                </div>
                <Link to="/dashboard/weight">Open weight</Link>
              </div>
              {weightError ? (
                <p className="dashboard-muted">{weightError}</p>
              ) : !weightStats || !weightStats.latest ? (
                <div className="dashboard-empty compact">
                  <h3>No weight recorded yet</h3>
                  <p>Record your first measurement to establish your baseline.</p>
                  <Link to="/dashboard/weight">Log weight</Link>
                </div>
              ) : (
                (() => {
                  const wSummary = computeWeightSummary(weightStats)
                  return (
                    <div className="weight-summary-strip">
                      <div className="weight-summary-tile">
                        <span>Latest weight</span>
                        <strong>{formatWeightKg(weightStats.latest.weightKg)}</strong>
                        <small>{formatEditorialDate(weightStats.latest.measuredOn)}</small>
                      </div>
                      <div className="weight-summary-tile">
                        <span>Total change</span>
                        <strong>
                          {wSummary.totalChangeKg !== null
                            ? formatSignedKg(wSummary.totalChangeKg)
                            : '—'}
                        </strong>
                        <small>
                          {wSummary.totalChangeKg !== null
                            ? 'From first recorded'
                            : 'Baseline recorded'}
                        </small>
                      </div>
                      <div className="weight-summary-tile">
                        <span>Percent change</span>
                        <strong>
                          {wSummary.totalChangePct !== null
                            ? formatSignedPercent(wSummary.totalChangePct)
                            : '—'}
                        </strong>
                        <small>
                          {weightStats.count}{' '}
                          {weightStats.count === 1 ? 'entry' : 'entries'} recorded
                        </small>
                      </div>
                    </div>
                  )
                })()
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
