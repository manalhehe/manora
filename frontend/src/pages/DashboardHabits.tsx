import { useEffect, useState, type FormEvent } from 'react'
import DashboardShell from '../components/dashboard/DashboardShell'
import { CheckIcon } from '../components/Icons'
import {
  archiveHabit,
  completeHabit,
  createHabit,
  HabitsApiError,
  incompleteHabit,
  listHabits,
} from '../services/habits.service'
import type { DashboardHabit } from '../types/dashboard'

export default function DashboardHabits() {
  const [habits, setHabits] = useState<DashboardHabit[]>([])
  const [localDate, setLocalDate] = useState('')
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [details, setDetails] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const response = await listHabits(false)
      setHabits(response.habits)
      setLocalDate(response.localDate)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not load habits.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void (async () => {
      try {
        const response = await listHabits(false)
        setHabits(response.habits)
        setLocalDate(response.localDate)
      } catch (requestError) {
        setError(requestError instanceof Error ? requestError.message : 'Could not load habits.')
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
    try {
      await createHabit(name)
      setName('')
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

  const toggleCompletion = async (habit: DashboardHabit) => {
    if (!localDate || submitting) return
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
    try {
      await archiveHabit(habitId)
      await load()
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not archive the habit.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <DashboardShell>
      <header className="dashboard-heading">
        <div>
          <p className="dashboard-eyebrow">DAILY PRACTICE</p>
          <h1>Habits</h1>
        </div>
      </header>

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
        <form className="dashboard-inline-form" onSubmit={(event) => void handleCreate(event)}>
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
          <div><p>{localDate || 'Today'}</p><h2>Active habits</h2></div>
        </div>
        {loading ? (
          <div className="dashboard-loading compact-state">Loading habits…</div>
        ) : error && habits.length === 0 ? null : habits.length === 0 ? (
          <div className="dashboard-empty">
            <span aria-hidden="true">
              <CheckIcon />
            </span>
            <h3>No active habits</h3>
            <p>Add one simple action above to begin.</p>
          </div>
        ) : (
          <div className="dashboard-habit-manager-list">
            {habits.map((habit) => (
              <article key={habit.id}>
                <button
                  className={`habit-complete-button${habit.completedToday ? ' is-complete' : ''}`}
                  type="button"
                  onClick={() => void toggleCompletion(habit)}
                  disabled={submitting}
                  aria-label={habit.completedToday ? `Mark ${habit.name} incomplete` : `Mark ${habit.name} complete`}
                >
                  <CheckIcon />
                </button>
                <div>
                  <strong>{habit.name}</strong>
                  <small>{habit.completedToday ? 'Completed today' : 'Not completed today'} · {habit.completionCount} total</small>
                </div>
                <button
                  className="dashboard-text-button"
                  type="button"
                  onClick={() => void handleArchive(habit.id)}
                  disabled={submitting}
                >
                  Archive
                </button>
              </article>
            ))}
          </div>
        )}
      </section>
    </DashboardShell>
  )
}
