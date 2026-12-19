import { useEffect, useState, type FormEvent } from 'react'
import DashboardShell from '../components/dashboard/DashboardShell'
import { ActivityIcon } from '../components/Icons'
import {
  ActivitiesApiError,
  createActivity,
  deleteActivity,
  listActivities,
  updateActivity,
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

  const [filterFrom, setFilterFrom] = useState('')
  const [filterTo, setFilterTo] = useState('')
  const [filterError, setFilterError] = useState('')

  const [editingId, setEditingId] = useState<number | null>(null)
  const [editCode, setEditCode] = useState('walking')
  const [editDuration, setEditDuration] = useState('')
  const [editDate, setEditDate] = useState('')
  const [editError, setEditError] = useState('')
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<number | null>(null)
  const [statusMessage, setStatusMessage] = useState('')

  const [error, setError] = useState('')
  const [details, setDetails] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)

  const load = async (from = filterFrom, to = filterTo) => {
    setLoading(true)
    setError('')
    try {
      const [activityResponse, summaryResponse] = await Promise.all([
        listActivities(from || undefined, to || undefined),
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

  const handleApplyFilter = (event: FormEvent) => {
    event.preventDefault()
    setFilterError('')
    if (filterFrom && !isValidDate(filterFrom)) {
      setFilterError('Use a valid start date in YYYY-MM-DD format.')
      return
    }
    if (filterTo && !isValidDate(filterTo)) {
      setFilterError('Use a valid end date in YYYY-MM-DD format.')
      return
    }
    if (filterFrom && filterTo && filterFrom > filterTo) {
      setFilterError('The start date must be on or before the end date.')
      return
    }
    void load(filterFrom, filterTo)
  }

  const handleClearFilter = () => {
    setFilterFrom('')
    setFilterTo('')
    setFilterError('')
    void load('', '')
  }

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault()
    if (submitting) return
    setSubmitting(true)
    setError('')
    setStatusMessage('')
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
      setStatusMessage('Activity recorded.')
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

  const startEditing = (activity: DashboardActivity) => {
    setEditingId(activity.id)
    setEditCode(activity.activityCode)
    setEditDuration(String(activity.durationMinutes))
    setEditDate(activity.activityDate)
    setEditError('')
  }

  const cancelEditing = () => {
    setEditingId(null)
    setEditError('')
  }

  const handleSaveEdit = async (event: FormEvent, activityId: number) => {
    event.preventDefault()
    if (submitting) return
    const duration = Number(editDuration)
    if (!Number.isInteger(duration) || duration < 1 || duration > 1440) {
      setEditError('Enter a duration between 1 and 1440 minutes.')
      return
    }
    if (!isValidDate(editDate)) {
      setEditError('Use a valid date in YYYY-MM-DD format.')
      return
    }
    setSubmitting(true)
    setEditError('')
    setError('')
    setStatusMessage('')
    try {
      await updateActivity(activityId, {
        activityCode: editCode,
        durationMinutes: duration,
        activityDate: editDate,
      })
      cancelEditing()
      setStatusMessage('Activity updated.')
      await load()
    } catch (requestError) {
      setEditError(
        requestError instanceof Error
          ? requestError.message
          : 'Could not update activity.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async (id: number) => {
    if (submitting) return
    setSubmitting(true)
    setError('')
    setStatusMessage('')
    try {
      await deleteActivity(id)
      if (editingId === id) cancelEditing()
      setConfirmingDeleteId(null)
      setStatusMessage('Activity deleted.')
      await load()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not delete activity.')
    } finally {
      setSubmitting(false)
    }
  }

  const hasFilter = Boolean(filterFrom || filterTo)

  return (
    <DashboardShell>
      <header className="dashboard-heading">
        <div><p className="dashboard-eyebrow">MOVEMENT</p><h1>Activities</h1></div>
      </header>

      {statusMessage && (
        <section className="dashboard-success" role="status" aria-live="polite">
          <p>{statusMessage}</p>
          <button type="button" onClick={() => setStatusMessage('')}>Dismiss</button>
        </section>
      )}

      {error && (
        <section className="dashboard-error" role="alert">
          <p>{error}</p>
          <button type="button" onClick={() => void load()}>Reload activities</button>
        </section>
      )}

      <section className="dashboard-panel habit-manager">
        <div className="panel-heading"><div><p>Record</p><h2>Add an activity</h2></div></div>
        <form className="dashboard-activity-form" onSubmit={(event) => void handleCreate(event)} noValidate>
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
        <div className="panel-heading">
          <div><p>History</p><h2>Recorded activities</h2></div>
        </div>

        <form className="dashboard-activity-form" onSubmit={handleApplyFilter} noValidate>
          <div className="form-field">
            <label htmlFor="activities-filter-from">From date</label>
            <input
              id="activities-filter-from"
              type="date"
              value={filterFrom}
              onChange={(event) => setFilterFrom(event.target.value)}
            />
          </div>
          <div className="form-field">
            <label htmlFor="activities-filter-to">To date</label>
            <input
              id="activities-filter-to"
              type="date"
              value={filterTo}
              onChange={(event) => setFilterTo(event.target.value)}
            />
          </div>
          <button className="dashboard-secondary-button" type="submit" disabled={loading}>
            Filter
          </button>
          {hasFilter && (
            <button
              className="dashboard-text-button"
              type="button"
              onClick={handleClearFilter}
              disabled={loading}
            >
              Clear
            </button>
          )}
        </form>
        {filterError && <p className="field-error">{filterError}</p>}

        {loading ? (
          <div className="dashboard-loading compact-state">Loading activities…</div>
        ) : error && activities.length === 0 ? null : activities.length === 0 ? (
          <div className="dashboard-empty">
            <h3>{hasFilter ? 'No activities in this date range' : 'No activities recorded'}</h3>
            <p>{hasFilter ? 'Adjust or clear the filter to view all sessions.' : 'Your real sessions will appear here.'}</p>
          </div>
        ) : (
          <div className="dashboard-activity-history">
            {activities.map((activity) => {
              const isEditing = editingId === activity.id
              if (isEditing) {
                return (
                  <div className="nutrition-add-item-box" key={activity.id}>
                    <form
                      className="dashboard-activity-form"
                      onSubmit={(event) => void handleSaveEdit(event, activity.id)}
                      noValidate
                    >
                      <div className="form-field">
                        <label htmlFor={`edit-activity-type-${activity.id}`}>Activity</label>
                        <select
                          id={`edit-activity-type-${activity.id}`}
                          value={editCode}
                          onChange={(event) => setEditCode(event.target.value)}
                        >
                          {ACTIVITY_OPTIONS.map(([code, label]) => (
                            <option value={code} key={code}>{label}</option>
                          ))}
                        </select>
                      </div>
                      <div className="form-field">
                        <label htmlFor={`edit-activity-duration-${activity.id}`}>Minutes</label>
                        <input
                          id={`edit-activity-duration-${activity.id}`}
                          type="number"
                          min="1"
                          max="1440"
                          value={editDuration}
                          onChange={(event) => setEditDuration(event.target.value)}
                        />
                      </div>
                      <div className="form-field">
                        <label htmlFor={`edit-activity-date-${activity.id}`}>Date</label>
                        <input
                          id={`edit-activity-date-${activity.id}`}
                          type="date"
                          value={editDate}
                          onChange={(event) => setEditDate(event.target.value)}
                        />
                      </div>
                      <div className="nutrition-item-buttons">
                        <button
                          className="dashboard-secondary-button"
                          type="button"
                          onClick={cancelEditing}
                          disabled={submitting}
                        >
                          Cancel
                        </button>
                        <button className="dashboard-action" type="submit" disabled={submitting}>
                          {submitting ? 'Saving…' : 'Save'}
                        </button>
                      </div>
                    </form>
                    {editError && <p className="field-error">{editError}</p>}
                  </div>
                )
              }

              return (
                <article key={activity.id}>
                  <span className="activity-mark" aria-hidden="true">
                    <ActivityIcon />
                  </span>
                  <div>
                    <strong>{activity.activityCode.replaceAll('_', ' ')}</strong>
                    <small>{activity.activityDate}</small>
                  </div>
                  <strong className="activity-duration-pill">{activity.durationMinutes} min</strong>
                  <div className="nutrition-item-buttons">
                    {confirmingDeleteId === activity.id ? (
                      <div className="nutrition-confirm-delete">
                        <span>Delete activity?</span>
                        <button
                          className="dashboard-text-button"
                          type="button"
                          onClick={() => void handleDelete(activity.id)}
                          disabled={submitting}
                        >
                          Confirm
                        </button>
                        <button
                          className="dashboard-secondary-button"
                          type="button"
                          onClick={() => setConfirmingDeleteId(null)}
                          disabled={submitting}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          className="dashboard-secondary-button"
                          type="button"
                          onClick={() => {
                            setConfirmingDeleteId(null)
                            startEditing(activity)
                          }}
                          disabled={submitting}
                        >
                          Edit
                        </button>
                        <button
                          className="dashboard-text-button"
                          type="button"
                          onClick={() => setConfirmingDeleteId(activity.id)}
                          disabled={submitting}
                        >
                          Delete
                        </button>
                      </>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>
    </DashboardShell>
  )
}
