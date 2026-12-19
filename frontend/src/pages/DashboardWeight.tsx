import { useCallback, useEffect, useMemo, useState } from 'react'
import DashboardShell from '../components/dashboard/DashboardShell'
import { PlusIcon, ScaleIcon } from '../components/Icons'
import WeightChart from '../components/weight/WeightChart'
import WeightFormModal from '../components/weight/WeightFormModal'
import { useAuth } from '../contexts/useAuth'
import {
  createWeightMeasurement,
  deleteWeightMeasurement,
  listWeightMeasurements,
  updateWeightMeasurement,
  WeightApiError,
} from '../services/weight.service'
import type {
  CreateWeightInput,
  WeightMeasurement,
  WeightStats,
} from '../types/weight'
import {
  buildHistoryWithDeltas,
  computeWeightSummary,
  formatEditorialDate,
  formatSignedKg,
  formatSignedPercent,
  formatWeightKg,
  getTodayInTimezone,
  type WeightRange,
} from '../utils/weight'
import './DashboardWeight.css'

export default function DashboardWeight() {
  const { onboarding } = useAuth()
  const todayStr = useMemo(
    () => getTodayInTimezone(onboarding?.profile.timezone),
    [onboarding?.profile.timezone],
  )

  const [measurements, setMeasurements] = useState<WeightMeasurement[]>([])
  const [stats, setStats] = useState<WeightStats | null>(null)
  const [range, setRange] = useState<WeightRange>('30d')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [statusMessage, setStatusMessage] = useState('')

  const [modalOpen, setModalOpen] = useState(false)
  const [editingMeasurement, setEditingMeasurement] =
    useState<WeightMeasurement | null>(null)
  const [modalSessionKey, setModalSessionKey] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<number | null>(
    null,
  )

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await listWeightMeasurements({ order: 'desc' })
      setMeasurements(response.measurements)
      setStats(response.stats)
    } catch (requestError) {
      setError(
        requestError instanceof WeightApiError
          ? requestError.message
          : 'Could not load your weight measurements.',
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const response = await listWeightMeasurements({ order: 'desc' })
        if (!active) return
        setMeasurements(response.measurements)
        setStats(response.stats)
        setError('')
      } catch (requestError) {
        if (!active) return
        setError(
          requestError instanceof WeightApiError
            ? requestError.message
            : 'Could not load your weight measurements.',
        )
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [])

  const openCreateModal = () => {
    setEditingMeasurement(null)
    setModalSessionKey((key) => key + 1)
    setModalOpen(true)
  }

  const openEditModal = (entry: WeightMeasurement) => {
    setConfirmingDeleteId(null)
    setEditingMeasurement(entry)
    setModalSessionKey((key) => key + 1)
    setModalOpen(true)
  }

  const handleSave = async (values: CreateWeightInput) => {
    setSubmitting(true)
    setStatusMessage('')
    setError('')
    try {
      if (editingMeasurement) {
        await updateWeightMeasurement(editingMeasurement.id, values)
        setStatusMessage('Weight measurement updated.')
      } else {
        await createWeightMeasurement(values)
        setStatusMessage('Weight measurement recorded.')
      }
      setModalOpen(false)
      setEditingMeasurement(null)
      await load()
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
      await deleteWeightMeasurement(id)
      setConfirmingDeleteId(null)
      setStatusMessage('Weight measurement removed.')
      await load()
    } catch (requestError) {
      setError(
        requestError instanceof WeightApiError
          ? requestError.message
          : 'Could not delete weight measurement.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  const summary = useMemo(() => computeWeightSummary(stats), [stats])
  const history = useMemo(
    () => buildHistoryWithDeltas(measurements),
    [measurements],
  )
  const latest = stats?.latest ?? null

  return (
    <DashboardShell>
      <header className="weight-page-header">
        <div>
          <p className="dashboard-eyebrow">BODY CHECK-INS</p>
          <h1>Your Weight Journey</h1>
          <p className="weight-page-subtitle">
            A calm record of your real measurements over time — informative, neutral, and completely yours.
          </p>
        </div>
        <button
          type="button"
          className="dashboard-action weight-log-trigger"
          onClick={openCreateModal}
        >
          <PlusIcon width={17} height={17} />
          <span>Log weight</span>
        </button>
      </header>

      {statusMessage && (
        <section className="dashboard-success" role="status" aria-live="polite">
          <p>{statusMessage}</p>
          <button type="button" onClick={() => setStatusMessage('')}>
            Dismiss
          </button>
        </section>
      )}

      {error && (
        <section className="dashboard-error" role="alert">
          <p>{error}</p>
          <button type="button" onClick={() => void load()}>
            Try again
          </button>
        </section>
      )}

      {loading ? (
        <section className="dashboard-loading" role="status">
          <span className="loading-mark" aria-hidden="true" />
          Loading your weight history…
        </section>
      ) : (
        <div className="weight-page-stack">
          {/* Editorial Current Weight Feature */}
          {!latest ? (
            <section className="weight-hero weight-hero-empty" aria-label="Current weight">
              <div className="weight-hero-empty-icon" aria-hidden="true">
                <ScaleIcon />
              </div>
              <div>
                <p className="weight-hero-eyebrow">BEGIN WHEN READY</p>
                <h2>Record your first measurement</h2>
                <p>
                  Your starting point establishes the baseline for tracking changes in kg and percentage over time. No sample data is shown.
                </p>
              </div>
              <button
                type="button"
                className="weight-hero-cta"
                onClick={openCreateModal}
              >
                <PlusIcon width={17} height={17} />
                <span>Log first weight</span>
              </button>
            </section>
          ) : (
            <section className="weight-hero" aria-label="Current weight overview">
              <div className="weight-hero-primary">
                <p className="weight-hero-eyebrow">LATEST RECORDED</p>
                <div className="weight-hero-figure">
                  <span className="weight-hero-number">
                    {latest.weightKg.toFixed(1)}
                  </span>
                  <span className="weight-hero-unit">kg</span>
                </div>
                <p className="weight-hero-date">
                  {formatEditorialDate(latest.measuredOn)}
                </p>
                {latest.note && (
                  <p className="weight-hero-note">“{latest.note}”</p>
                )}
              </div>

              <div className="weight-hero-metrics">
                <div className="weight-metric-cell">
                  <span>Change from start</span>
                  {summary.totalChangeKg !== null &&
                  summary.totalChangePct !== null ? (
                    <>
                      <strong>{formatSignedKg(summary.totalChangeKg)}</strong>
                      <small>{formatSignedPercent(summary.totalChangePct)}</small>
                    </>
                  ) : (
                    <>
                      <strong className="is-muted">Baseline</strong>
                      <small>Log a second entry for change</small>
                    </>
                  )}
                </div>

                <div className="weight-metric-cell">
                  <span>Since previous</span>
                  {summary.previousChangeKg !== null &&
                  summary.previousChangePct !== null ? (
                    <>
                      <strong>{formatSignedKg(summary.previousChangeKg)}</strong>
                      <small>{formatSignedPercent(summary.previousChangePct)}</small>
                    </>
                  ) : (
                    <>
                      <strong className="is-muted">—</strong>
                      <small>No previous entry yet</small>
                    </>
                  )}
                </div>

                <div className="weight-metric-cell">
                  <span>Check-ins</span>
                  <strong>{stats?.count ?? 0}</strong>
                  <small>
                    {stats?.first
                      ? `Since ${formatEditorialDate(stats.first.measuredOn)}`
                      : 'Stored securely'}
                  </small>
                </div>
              </div>
            </section>
          )}

          {/* Interactive Historical Chart */}
          <WeightChart
            measurements={measurements}
            todayStr={todayStr}
            range={range}
            onRangeChange={setRange}
            onOpenLogModal={openCreateModal}
          />

          {/* Measurement History */}
          <section
            className="dashboard-panel weight-history-panel"
            aria-labelledby="weight-history-heading"
          >
            <div className="panel-heading">
              <div>
                <p>History</p>
                <h2 id="weight-history-heading">Recorded measurements</h2>
              </div>
              {history.length > 0 && (
                <span className="weight-history-count">
                  {history.length} {history.length === 1 ? 'entry' : 'entries'} · newest first
                </span>
              )}
            </div>

            {history.length === 0 ? (
              <div className="dashboard-empty compact">
                <h3>No measurements yet</h3>
                <p>Entries you log will appear here with previous-entry comparisons.</p>
                <button
                  type="button"
                  className="dashboard-secondary-button"
                  onClick={openCreateModal}
                >
                  Log weight
                </button>
              </div>
            ) : (
              <ul className="weight-history-list">
                {history.map((entry) => {
                  const isConfirming = confirmingDeleteId === entry.id
                  return (
                    <li className="weight-history-row" key={entry.id}>
                      <div className="weight-history-date-col">
                        <strong>{formatEditorialDate(entry.measuredOn)}</strong>
                        {entry.note && <p className="weight-history-note">{entry.note}</p>}
                      </div>

                      <div className="weight-history-value-col">
                        <span className="weight-history-kg">
                          {formatWeightKg(entry.weightKg)}
                        </span>
                        {entry.deltaFromPreviousKg !== null &&
                        entry.deltaFromPreviousPct !== null ? (
                          <span className="weight-delta-pill">
                            {formatSignedKg(entry.deltaFromPreviousKg)} ·{' '}
                            {formatSignedPercent(entry.deltaFromPreviousPct)}
                          </span>
                        ) : (
                          <span className="weight-delta-pill is-baseline">
                            Baseline
                          </span>
                        )}
                      </div>

                      <div className="weight-history-actions">
                        {isConfirming ? (
                          <div className="nutrition-confirm-delete">
                            <span>Delete entry?</span>
                            <button
                              type="button"
                              className="dashboard-text-button"
                              onClick={() => void handleDelete(entry.id)}
                              disabled={submitting}
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              className="dashboard-secondary-button"
                              onClick={() => setConfirmingDeleteId(null)}
                              disabled={submitting}
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="dashboard-secondary-button"
                              onClick={() => openEditModal(entry)}
                              disabled={submitting}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="dashboard-text-button"
                              onClick={() => setConfirmingDeleteId(entry.id)}
                              disabled={submitting}
                            >
                              Delete
                            </button>
                          </>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        </div>
      )}

      {modalOpen && (
        <WeightFormModal
          key={`${modalSessionKey}-${editingMeasurement?.id ?? 'new'}`}
          open={modalOpen}
          todayStr={todayStr}
          editingMeasurement={editingMeasurement}
          submitting={submitting}
          onClose={() => {
            if (!submitting) {
              setModalOpen(false)
              setEditingMeasurement(null)
            }
          }}
          onSubmit={handleSave}
        />
      )}
    </DashboardShell>
  )
}
