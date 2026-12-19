import { useEffect, useState, type FormEvent } from 'react'
import DashboardShell from '../components/dashboard/DashboardShell'
import { ActivityIcon } from '../components/Icons'
import {
  ActivitiesApiError,
  createActivity,
  deleteActivity,
  listActivities,
} from '../services/activities.service'
import { getDashboardSummary } from '../services/dashboard.service'
import type { DashboardActivity } from '../types/dashboard'

const ACTIVITY_OPTIONS = [
  ['walking', 'Walking'],
  ['strength', 'Strength'],
  ['mobility', 'Mobility'],
  ['yoga', 'Yoga'],
  ['team_sport', 'Team sports'],
  ['gentle_movement', 'Gentle movement'],
] as const

function isValidDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  if (year < 1) return false
  const date = new Date(0)
  date.setUTCFullYear(year, month - 1, day)
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  )
}

export default function DashboardActivities() {
  const [activities, setActivities] = useState<DashboardActivity[]>([])
  const [activityCode, setActivityCode] = useState('walking')
  const [durationMinutes, setDurationMinutes] = useState('')
  const [activityDate, setActivityDate] = useState('')
  const [error, setError] = useState('')
  const [details, setDetails] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const [activityResponse, summaryResponse] = await Promise.all([
        listActivities(),
        getDashboardSummary(),
      ])
      setActivities(activityResponse.activities)
      setActivityDate((current) => current || summaryResponse.dashboard.localDate)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not load activities.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void (async () => {
      try {
        const [activityResponse, summaryResponse] = await Promise.all([
          listActivities(),
          getDashboardSummary(),
        ])
        setActivities(activityResponse.activities)
        setActivityDate(summaryResponse.dashboard.localDate)
      } catch (requestError) {
        setError(requestError instanceof Error ? requestError.message : 'Could not load activities.')
      } finally {
        setLoading(false)
      }
    })()
  }, [])

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault()
    if (submitting) return
    setSubmitting(true)
    setError('')
    setDetails({})
    const duration = Number(durationMinutes)
    if (!Number.isInteger(duration) || duration < 1 || duration > 1440) {
      setDetails({ durationMinutes: 'Enter a duration between 1 and 1440 minutes.' })
      setError('Please correct the highlighted fields.')
      setSubmitting(false)
      return
    }
    if (!isValidDate(activityDate)) {
      setDetails({ activityDate: 'Use a valid date in YYYY-MM-DD format.' })
      setError('Please correct the highlighted fields.')
      setSubmitting(false)
      return
    }
    try {
      await createActivity({ activityCode, durationMinutes: duration, activityDate })
      setDurationMinutes('')
      await load()
    } catch (requestError) {
      if (requestError instanceof ActivitiesApiError && requestError.details) {
        setDetails(requestError.details)
      }
      setError(requestError instanceof Error ? requestError.message : 'Could not record activity.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (id: number) => {
    if (submitting) return
    setSubmitting(true)
    setError('')
    try {
      await deleteActivity(id)
      await load()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not delete activity.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <DashboardShell>
      <header className="dashboard-heading">
        <div><p className="dashboard-eyebrow">MOVEMENT</p><h1>Activities</h1></div>
      </header>

      {error && (
        <section className="dashboard-error" role="alert">
          <p>{error}</p>
          <button type="button" onClick={() => void load()}>Reload activities</button>
        </section>
      )}

      <section className="dashboard-panel habit-manager">
        <div className="panel-heading"><div><p>Record</p><h2>Add an activity</h2></div></div>
        <form className="dashboard-activity-form" onSubmit={(event) => void handleCreate(event)}>
          <div className="form-field">
            <label htmlFor="activity-type">Activity</label>
            <select id="activity-type" value={activityCode} onChange={(event) => setActivityCode(event.target.value)}>
              {ACTIVITY_OPTIONS.map(([code, label]) => <option value={code} key={code}>{label}</option>)}
            </select>
          </div>
          <div className="form-field">
            <label htmlFor="activity-duration">Duration (minutes)</label>
            <input
              id="activity-duration"
              type="number"
              min="1"
              max="1440"
              value={durationMinutes}
              onChange={(event) => setDurationMinutes(event.target.value)}
              aria-invalid={Boolean(details.durationMinutes)}
            />
            {details.durationMinutes && <p className="field-error">{details.durationMinutes}</p>}
          </div>
          <div className="form-field">
            <label htmlFor="activity-date">Date</label>
            <input
              id="activity-date"
              type="date"
              value={activityDate}
              onChange={(event) => setActivityDate(event.target.value)}
              aria-invalid={Boolean(details.activityDate)}
            />
            {details.activityDate && <p className="field-error">{details.activityDate}</p>}
          </div>
          <button className="dashboard-action" type="submit" disabled={submitting}>
            {submitting ? 'Saving…' : 'Record activity'}
          </button>
        </form>
      </section>

      <section className="dashboard-panel">
        <div className="panel-heading"><div><p>History</p><h2>Recorded activities</h2></div></div>
        {loading ? (
          <div className="dashboard-loading compact-state">Loading activities…</div>
        ) : error && activities.length === 0 ? null : activities.length === 0 ? (
          <div className="dashboard-empty">
            <h3>No activities recorded</h3>
            <p>Your real sessions will appear here.</p>
          </div>
        ) : (
          <div className="dashboard-activity-history">
            {activities.map((activity) => (
              <article key={activity.id}>
                <span className="activity-mark" aria-hidden="true">
                  <ActivityIcon />
                </span>
                <div>
                  <strong>{activity.activityCode.replaceAll('_', ' ')}</strong>
                  <small>{activity.activityDate}</small>
                </div>
                <strong className="activity-duration-pill">{activity.durationMinutes} min</strong>
                <button
                  className="dashboard-text-button"
                  type="button"
                  onClick={() => void handleDelete(activity.id)}
                  disabled={submitting}
                >
                  Delete
                </button>
              </article>
            ))}
          </div>
        )}
      </section>
    </DashboardShell>
  )
}
