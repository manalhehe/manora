import { useCallback, useEffect, useState, type FormEvent } from 'react'
import DashboardShell from '../components/dashboard/DashboardShell'
import { CheckIcon } from '../components/Icons'
import {
  archiveHabit,
  completeHabit,
  createHabit,
  HabitsApiError,
  incompleteHabit,
  listHabits,
  updateHabit,
} from '../services/habits.service'
import type { DashboardHabit } from '../types/dashboard'

export default function DashboardHabits() {
  const [habits, setHabits] = useState<DashboardHabit[]>([])
  const [localDate, setLocalDate] = useState('')
  const [showArchived, setShowArchived] = useState(false)
  const [name, setName] = useState('')
  const [editingHabitId, setEditingHabitId] = useState<number | null>(null)
  const [editingName, setEditingName] = useState('')
  const [editError, setEditError] = useState('')
  const [confirmingArchiveId, setConfirmingArchiveId] = useState<number | null>(null)
  const [statusMessage, setStatusMessage] = useState('')
  const [error, setError] = useState('')
  const [details, setDetails] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)

  const load = useCallback(async (includeArchived = showArchived) => {
    setLoading(true)
    setError('')
    try {
      const response = await listHabits(includeArchived)
      setHabits(response.habits)
      setLocalDate(response.localDate)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not load habits.')
    } finally {
      setLoading(false)
    }
  }, [showArchived])

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const response = await listHabits(showArchived)
        if (!active) return
        setHabits(response.habits)
        setLocalDate(response.localDate)
        setError('')
      } catch (requestError) {
        if (!active) return
        setError(requestError instanceof Error ? requestError.message : 'Could not load habits.')
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [showArchived])

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault()
    if (submitting) return
    setSubmitting(true)
    setError('')
    setStatusMessage('')
    setDetails({})
    try {
      await createHabit(name)
      setName('')
      setStatusMessage('Habit added.')
      await load()
    } catch (requestError) {
      if (requestError instanceof HabitsApiError && requestError.details) {
        setDetails(requestError.details)
      }
      setError(requestError instanceof Error ? requestError.message : 'Could not create the habit.')
    } finally {
      setSubmitting(false)
    }
  }

  const startEditing = (habit: DashboardHabit) => {
    setEditingHabitId(habit.id)
    setEditingName(habit.name)
    setEditError('')
  }

  const cancelEditing = () => {
    setEditingHabitId(null)
    setEditingName('')
    setEditError('')
  }

  const handleSaveEdit = async (event: FormEvent, habitId: number) => {
    event.preventDefault()
    if (submitting) return
    const trimmed = editingName.trim()
    if (trimmed.length < 2 || trimmed.length > 100) {
      setEditError('Enter a habit name between 2 and 100 characters.')
      return
    }
    setSubmitting(true)
    setEditError('')
    setError('')
    setStatusMessage('')
    try {
      await updateHabit(habitId, trimmed)
      cancelEditing()
      setStatusMessage('Habit renamed.')
      await load()
    } catch (requestError) {
      setEditError(
        requestError instanceof Error
          ? requestError.message
          : 'Could not rename the habit.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  const toggleCompletion = async (habit: DashboardHabit) => {
    if (!localDate || submitting || !habit.isActive) return
    setSubmitting(true)
    setError('')
    try {
      if (habit.completedToday) {
        await incompleteHabit(habit.id, localDate)
      } else {
        await completeHabit(habit.id, localDate)
      }
      await load()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not update the habit.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleArchive = async (habitId: number) => {
    if (submitting) return
    setSubmitting(true)
    setError('')
    setStatusMessage('')
    try {
      await archiveHabit(habitId)
      if (editingHabitId === habitId) cancelEditing()
      setConfirmingArchiveId(null)
      setStatusMessage('Habit archived.')
      await load()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not archive the habit.')
    } finally {
      setSubmitting(false)
    }
  }

  const activeCount = habits.filter((habit) => habit.isActive).length
  const archivedCount = habits.filter((habit) => !habit.isActive).length

  return (
    <DashboardShell>
      <header className="dashboard-heading">
        <div>
          <p className="dashboard-eyebrow">DAILY PRACTICE</p>
          <h1>Habits</h1>
        </div>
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
          <button type="button" onClick={() => void load()}>Reload habits</button>
        </section>
      )}

      <section className="dashboard-panel habit-manager">
        <div className="panel-heading">
          <div><p>Today</p><h2>Create a daily habit</h2></div>
        </div>
        <form className="dashboard-inline-form" onSubmit={(event) => void handleCreate(event)} noValidate>
          <label htmlFor="habit-name">Habit name</label>
          <div>
            <input
              id="habit-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="For example, stretch for 10 minutes"
              maxLength={100}
              aria-invalid={Boolean(details.name)}
            />
            <button type="submit" disabled={submitting}>
              {submitting ? 'Saving…' : 'Add habit'}
            </button>
          </div>
          {details.name && <p className="field-error">{details.name}</p>}
        </form>
      </section>

      <section className="dashboard-panel">
        <div className="panel-heading">
          <div>
            <p>{localDate || 'Today'}</p>
            <h2>{showArchived ? 'Active & archived habits' : 'Active habits'}</h2>
          </div>
          <div className="nutrition-tab-group" role="tablist" aria-label="Filter habits">
            <button
              type="button"
              role="tab"
              aria-selected={!showArchived}
              className={`nutrition-filter-chip${!showArchived ? ' is-active' : ''}`}
              onClick={() => setShowArchived(false)}
            >
              Active
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={showArchived}
              className={`nutrition-filter-chip${showArchived ? ' is-active' : ''}`}
              onClick={() => setShowArchived(true)}
            >
              Include archived
            </button>
          </div>
        </div>
        {loading ? (
          <div className="dashboard-loading compact-state">Loading habits…</div>
        ) : error && habits.length === 0 ? null : habits.length === 0 ? (
          <div className="dashboard-empty">
            <span aria-hidden="true">
              <CheckIcon />
            </span>
            <h3>{showArchived ? 'No habits found' : 'No active habits'}</h3>
            <p>Add one simple action above to begin.</p>
          </div>
        ) : (
          <>
            {showArchived && (
              <p className="dashboard-muted">
                {activeCount} active · {archivedCount} archived
              </p>
            )}
            <div className="dashboard-habit-manager-list">
              {habits.map((habit) => {
                const isEditing = editingHabitId === habit.id
                return (
                  <article key={habit.id}>
                    <button
                      className={`habit-complete-button${habit.completedToday ? ' is-complete' : ''}`}
                      type="button"
                      onClick={() => void toggleCompletion(habit)}
                      disabled={submitting || !habit.isActive}
                      aria-label={
                        !habit.isActive
                          ? `${habit.name} is archived`
                          : habit.completedToday
                            ? `Mark ${habit.name} incomplete`
                            : `Mark ${habit.name} complete`
                      }
                    >
                      <CheckIcon />
                    </button>
                    {isEditing ? (
                      <form
                        className="nutrition-item-form"
                        onSubmit={(event) => void handleSaveEdit(event, habit.id)}
                        noValidate
                      >
                        <div className="nutrition-item-summary">
                          <input
                            aria-label="Edit habit name"
                            value={editingName}
                            onChange={(event) => setEditingName(event.target.value)}
                            maxLength={100}
                            autoFocus
                          />
                          <div className="nutrition-item-buttons">
                            <button
                              className="dashboard-secondary-button"
                              type="button"
                              onClick={cancelEditing}
                              disabled={submitting}
                            >
                              Cancel
                            </button>
                            <button
                              className="dashboard-action"
                              type="submit"
                              disabled={submitting}
                            >
                              {submitting ? 'Saving…' : 'Save'}
                            </button>
                          </div>
                        </div>
                        {editError && <p className="field-error">{editError}</p>}
                      </form>
                    ) : (
                      <div>
                        <strong>{habit.name}</strong>
                        <small>
                          {!habit.isActive
                            ? 'Archived'
                            : habit.completedToday
                              ? 'Completed today'
                              : 'Not completed today'}
                          {' · '}
                          {habit.completionCount} total
                        </small>
                      </div>
                    )}
                    {!isEditing && habit.isActive && (
                      <div className="nutrition-item-buttons">
                        {confirmingArchiveId === habit.id ? (
                          <div className="nutrition-confirm-delete">
                            <span>Archive habit?</span>
                            <button
                              className="dashboard-text-button"
                              type="button"
                              onClick={() => void handleArchive(habit.id)}
                              disabled={submitting}
                            >
                              Confirm
                            </button>
                            <button
                              className="dashboard-secondary-button"
                              type="button"
                              onClick={() => setConfirmingArchiveId(null)}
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
                                setConfirmingArchiveId(null)
                                startEditing(habit)
                              }}
                              disabled={submitting}
                            >
                              Rename
                            </button>
                            <button
                              className="dashboard-text-button"
                              type="button"
                              onClick={() => setConfirmingArchiveId(habit.id)}
                              disabled={submitting}
                            >
                              Archive
                            </button>
                          </>
                        )}
                      </div>
                    )}
                    {!isEditing && !habit.isActive && (
                      <span className="habit-status-pill">Archived</span>
                    )}
                  </article>
                )
              })}
            </div>
          </>
        )}
      </section>
    </DashboardShell>
  )
}
