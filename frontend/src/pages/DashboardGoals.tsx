import { useEffect, useState } from 'react'
import DashboardShell from '../components/dashboard/DashboardShell'
import { SparkleIcon } from '../components/Icons'
import { useAuth } from '../contexts/useAuth'
import { OnboardingApiError, saveGoals } from '../services/onboarding.service'
import { getDashboardSummary } from '../services/dashboard.service'
import type { DashboardGoal } from '../types/dashboard'

const GOALS = [
  ['stress_management', 'Manage stress'],
  ['better_sleep', 'Sleep better'],
  ['daily_movement', 'Move every day'],
  ['healthier_routines', 'Build routines'],
  ['general_wellbeing', 'Feel better overall'],
] as const

export default function DashboardGoals() {
  const { refreshOnboarding } = useAuth()
  const [goals, setGoals] = useState<DashboardGoal[]>([])
  const [selected, setSelected] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [statusMessage, setStatusMessage] = useState('')
  const [error, setError] = useState('')

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const response = await getDashboardSummary()
      setGoals(response.dashboard.goals)
      setSelected(response.dashboard.goals.map((goal) => goal.code))
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not load goals.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void (async () => {
      try {
        const response = await getDashboardSummary()
        setGoals(response.dashboard.goals)
        setSelected(response.dashboard.goals.map((goal) => goal.code))
      } catch (requestError) {
        setError(requestError instanceof Error ? requestError.message : 'Could not load goals.')
      } finally {
        setLoading(false)
      }
    })()
  }, [])

  const toggle = (code: string) => {
    setSelected((current) =>
      current.includes(code)
        ? current.filter((item) => item !== code)
        : [...current, code],
    )
  }

  const handleSave = async () => {
    if (submitting) return
    if (selected.length === 0) {
      setError('Choose at least one wellness goal.')
      return
    }
    setSubmitting(true)
    setError('')
    setStatusMessage('')
    try {
      await saveGoals(selected)
      await refreshOnboarding()
      setStatusMessage('Wellness goals saved.')
      await load()
    } catch (requestError) {
      setError(
        requestError instanceof OnboardingApiError
          ? requestError.message
          : 'Could not update goals.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <DashboardShell>
      <header className="dashboard-heading">
        <div><p className="dashboard-eyebrow">YOUR JOURNEY</p><h1>Wellness goals</h1></div>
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
          <button type="button" onClick={() => void load()}>Reload goals</button>
        </section>
      )}

      {loading ? (
        <section className="dashboard-loading">Loading goals…</section>
      ) : (
        <section className="dashboard-panel goal-manager">
          <div className="panel-heading">
            <div><p>Selected goals</p><h2>What matters now?</h2></div>
          </div>
          {goals.length === 0 && (
            <p className="dashboard-muted">No goals are currently selected.</p>
          )}
          <div className="dashboard-choice-grid">
            {GOALS.map(([code, label]) => {
              const active = selected.includes(code)
              return (
                <button
                  type="button"
                  className={active ? 'is-selected' : ''}
                  aria-pressed={active}
                  onClick={() => toggle(code)}
                  key={code}
                >
                  <span aria-hidden="true">
                    <SparkleIcon />
                  </span>
                  <strong>{label}</strong>
                  <small>{active ? 'Selected' : 'Select'}</small>
                </button>
              )
            })}
          </div>
          <div className="goal-save-actions">
            <button
              className="dashboard-action"
              type="button"
              onClick={() => void handleSave()}
              disabled={submitting}
            >
              {submitting ? 'Saving…' : 'Save goals'}
            </button>
          </div>
        </section>
      )}
    </DashboardShell>
  )
}
