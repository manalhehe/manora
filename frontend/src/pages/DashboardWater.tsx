import { useCallback, useEffect, useMemo, useState } from 'react'
import DashboardShell from '../components/dashboard/DashboardShell'
import { ChevronLeftIcon, ChevronRightIcon, DropIcon } from '../components/Icons'
import WaterEntryModal from '../components/water/WaterEntryModal'
import WaterProgressRing from '../components/water/WaterProgressRing'
import WaterQuickAdd from '../components/water/WaterQuickAdd'
import WaterSettingsPanel from '../components/water/WaterSettingsPanel'
import { useAuth } from '../contexts/useAuth'
import {
  createWaterEntry,
  deleteWaterEntry,
  getWaterDay,
  getWaterHistory,
  updateWaterEntry,
  updateWaterSettings,
  WaterApiError,
} from '../services/water.service'
import type {
  CreateWaterEntryInput,
  UpdateWaterEntryInput,
  UpdateWaterSettingsInput,
  WaterDailySummary,
  WaterEntry,
  WaterHistoryDay,
  WaterSettings,
} from '../types/water'
import {
  formatEditorialDate,
  formatShortWeekday,
  formatWaterAmount,
  getTodayInTimezone,
  shiftDateDays,
} from '../utils/water'
import './DashboardWeight.css'
import './DashboardWater.css'

export default function DashboardWater() {
  const { onboarding } = useAuth()
  const timezone = onboarding?.profile.timezone
  const todayStr = useMemo(() => getTodayInTimezone(timezone), [timezone])

  const [selectedDate, setSelectedDate] = useState(todayStr)
  const [entries, setEntries] = useState<WaterEntry[]>([])
  const [summary, setSummary] = useState<WaterDailySummary | null>(null)
  const [settings, setSettings] = useState<WaterSettings | null>(null)
  const [historyDays, setHistoryDays] = useState<WaterHistoryDay[]>([])

  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [statusMessage, setStatusMessage] = useState('')

  const [editingEntry, setEditingEntry] = useState<WaterEntry | null>(null)
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<number | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [modalKey, setModalKey] = useState(0)

  const load = useCallback(async (targetDate: string) => {
    setLoading(true)
    setError('')
    try {
      const historyFrom = shiftDateDays(targetDate, -6)
      const [dayRes, historyRes] = await Promise.all([
        getWaterDay(targetDate),
        getWaterHistory({ from: historyFrom, to: targetDate }),
      ])
      setEntries(dayRes.entries)
      setSummary(dayRes.summary)
      setSettings(dayRes.settings)
      setHistoryDays(historyRes.days)
    } catch (requestError) {
      setError(
        requestError instanceof WaterApiError
          ? requestError.message
          : 'Could not load your hydration data.',
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const historyFrom = shiftDateDays(selectedDate, -6)
        const [dayRes, historyRes] = await Promise.all([
          getWaterDay(selectedDate),
          getWaterHistory({ from: historyFrom, to: selectedDate }),
        ])
        if (!active) return
        setEntries(dayRes.entries)
        setSummary(dayRes.summary)
        setSettings(dayRes.settings)
        setHistoryDays(historyRes.days)
        setError('')
      } catch (requestError) {
        if (!active) return
        setError(
          requestError instanceof WaterApiError
            ? requestError.message
            : 'Could not load your hydration data.',
        )
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => {
      active = false
    }
  }, [selectedDate])

  const unit = settings?.preferredUnit ?? 'ml'

  const handleAdd = async (input: CreateWaterEntryInput) => {
    setSubmitting(true)
    setStatusMessage('')
    setError('')
    try {
      const res = await createWaterEntry(input)
      setStatusMessage(
        res.deduplicated
          ? 'Already recorded — no duplicate added.'
          : `Added ${formatWaterAmount(res.entry.amountMl, unit)}.`,
      )
      await load(selectedDate)
    } finally {
      setSubmitting(false)
    }
  }

  const handleUpdateEntry = async (
    id: number,
    values: UpdateWaterEntryInput,
  ) => {
    setSubmitting(true)
    setStatusMessage('')
    setError('')
    try {
      await updateWaterEntry(id, values)
      setEditingEntry(null)
      setStatusMessage('Water entry updated.')
      await load(selectedDate)
    } finally {
      setSubmitting(false)
    }
  }

  const handleDeleteEntry = async (id: number) => {
    if (submitting) return
    setSubmitting(true)
    setError('')
    setStatusMessage('')
    try {
      await deleteWaterEntry(id)
      setConfirmingDeleteId(null)
      setStatusMessage('Water entry removed.')
      await load(selectedDate)
    } catch (requestError) {
      setError(
        requestError instanceof WaterApiError
          ? requestError.message
          : 'Could not delete water entry.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  const handleSaveSettings = async (values: UpdateWaterSettingsInput) => {
    setSubmitting(true)
    setError('')
    setStatusMessage('')
    try {
      await updateWaterSettings(values)
      setSettingsOpen(false)
      setStatusMessage('Hydration preferences saved.')
      await load(selectedDate)
    } finally {
      setSubmitting(false)
    }
  }

  const weekBars = useMemo(() => {
    const byDate = new Map(historyDays.map((d) => [d.date, d]))
    const goalMl = settings?.dailyGoalMl ?? 2000
    const dates: string[] = []
    for (let offset = -6; offset <= 0; offset += 1) {
      dates.push(shiftDateDays(selectedDate, offset))
    }
    const maxTotal = Math.max(goalMl, ...historyDays.map((d) => d.totalMl), 1)
    return dates.map((date) => {
      const found = byDate.get(date)
      const totalMl = found?.totalMl ?? 0
      return {
        date,
        label: formatShortWeekday(date),
        totalMl,
        entryCount: found?.entryCount ?? 0,
        goalMet: found?.goalMet ?? false,
        heightPct: totalMl > 0 ? Math.max(8, Math.round((totalMl / maxTotal) * 100)) : 0,
      }
    })
  }, [historyDays, selectedDate, settings?.dailyGoalMl])

  const canGoNext = selectedDate < todayStr

  return (
    <DashboardShell>
      <header className="weight-page-header">
        <div>
          <p className="dashboard-eyebrow">HYDRATION</p>
          <h1>Daily Hydration</h1>
          <p className="weight-page-subtitle">
            Track your water intake calmly in {unit === 'oz' ? 'ounces' : 'milliliters'} — every sip stored accurately in ml.
          </p>
        </div>

        <div className="water-header-actions">
          <div className="nutrition-date-controls" aria-label="Choose hydration date">
            <button
              type="button"
              className="nutrition-date-btn"
              onClick={() => setSelectedDate((current) => shiftDateDays(current, -1))}
              aria-label="Previous day"
            >
              <ChevronLeftIcon />
            </button>
            <input
              type="date"
              max={todayStr}
              value={selectedDate}
              onChange={(event) => {
                if (event.target.value && event.target.value <= todayStr) {
                  setSelectedDate(event.target.value)
                }
              }}
              aria-label="Selected date"
            />
            <button
              type="button"
              className="nutrition-date-btn"
              onClick={() => {
                if (canGoNext) {
                  setSelectedDate((current) => shiftDateDays(current, 1))
                }
              }}
              disabled={!canGoNext}
              aria-label="Next day"
            >
              <ChevronRightIcon />
            </button>
          </div>

          <button
            type="button"
            className="dashboard-secondary-button"
            onClick={() => {
              setModalKey((key) => key + 1)
              setSettingsOpen(true)
            }}
          >
            Goal &amp; settings
          </button>
        </div>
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
          <button type="button" onClick={() => void load(selectedDate)}>
            Try again
          </button>
        </section>
      )}

      {loading ? (
        <section className="dashboard-loading" role="status">
          <span className="loading-mark" aria-hidden="true" />
          Loading your hydration log…
        </section>
      ) : (
        <div className="weight-page-stack">
          {/* Deep-Plum Hydration Progress Hero */}
          {summary && (
            <section className="water-hero" aria-label="Daily hydration progress">
              <WaterProgressRing summary={summary} unit={unit} />

              <div className="water-hero-details">
                <p className="weight-hero-eyebrow">
                  {selectedDate === todayStr
                    ? 'TODAY'
                    : formatEditorialDate(selectedDate).toUpperCase()}
                </p>
                <div className="water-hero-total">
                  <strong>{formatWaterAmount(summary.totalMl, unit)}</strong>
                  <span>of {formatWaterAmount(summary.goalMl, unit)}</span>
                </div>
                <p className="water-hero-status">
                  {summary.goalMet
                    ? summary.overGoalMl > 0
                      ? `Daily goal reached (+${formatWaterAmount(summary.overGoalMl, unit)} above goal).`
                      : 'Daily hydration goal reached.'
                    : `${formatWaterAmount(summary.remainingMl, unit)} remaining today.`}
                </p>

                <div className="water-hero-metrics">
                  <div className="weight-metric-cell">
                    <span>Remaining</span>
                    <strong>
                      {summary.goalMet
                        ? '0 ' + unit
                        : formatWaterAmount(summary.remainingMl, unit)}
                    </strong>
                    <small>{summary.goalMet ? 'Goal met' : 'To reach daily goal'}</small>
                  </div>
                  <div className="weight-metric-cell">
                    <span>Entries</span>
                    <strong>{summary.entryCount}</strong>
                    <small>
                      {summary.entryCount === 1 ? 'Log today' : 'Logs today'}
                    </small>
                  </div>
                  <div className="weight-metric-cell">
                    <span>Reminders</span>
                    <strong className="is-muted">
                      {settings?.remindersEnabled ? 'Saved' : 'Off'}
                    </strong>
                    <small>Preference only · not active</small>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Quick-Add & Custom Logging */}
          <WaterQuickAdd
            unit={unit}
            selectedDate={selectedDate}
            todayStr={todayStr}
            timezone={timezone}
            submitting={submitting}
            onAdd={handleAdd}
          />

          {/* 7-Day Real Intake Strip */}
          <section className="dashboard-panel water-week-panel" aria-labelledby="water-week-heading">
            <div className="panel-heading">
              <div>
                <p className="water-section-eyebrow">7-day rhythm</p>
                <h2 id="water-week-heading">Daily intake history</h2>
              </div>
              <span className="weight-history-count">
                Goal: {formatWaterAmount(settings?.dailyGoalMl ?? 2000, unit)}
              </span>
            </div>

            <div className="water-week-grid">
              {weekBars.map((day) => {
                const isSelected = day.date === selectedDate
                return (
                  <button
                    key={day.date}
                    type="button"
                    className={`water-week-col${isSelected ? ' is-selected' : ''}${day.goalMet ? ' is-met' : ''}`}
                    aria-pressed={isSelected}
                    aria-label={`${formatEditorialDate(day.date)}: ${formatWaterAmount(day.totalMl, unit)}`}
                    onClick={() => setSelectedDate(day.date)}
                  >
                    <div className="water-week-track" aria-hidden="true">
                      <div
                        className="water-week-fill"
                        style={{ height: `${day.heightPct}%` }}
                      />
                    </div>
                    <span className="water-week-label">{day.label}</span>
                    <small className="water-week-val">
                      {day.totalMl > 0
                        ? formatWaterAmount(day.totalMl, unit)
                        : '—'}
                    </small>
                  </button>
                )
              })}
            </div>
          </section>

          {/* Day Entry List */}
          <section className="dashboard-panel" aria-labelledby="water-entries-heading">
            <div className="panel-heading">
              <div>
                <p>{formatEditorialDate(selectedDate)}</p>
                <h2 id="water-entries-heading">Logged entries</h2>
              </div>
              {entries.length > 0 && (
                <span className="weight-history-count">
                  {entries.length} {entries.length === 1 ? 'entry' : 'entries'}
                </span>
              )}
            </div>

            {entries.length === 0 ? (
              <div className="dashboard-empty compact">
                <span aria-hidden="true">
                  <DropIcon />
                </span>
                <h3>No water logged for this day</h3>
                <p>Use a quick-add button or enter a custom amount above to begin.</p>
              </div>
            ) : (
              <ul className="weight-history-list">
                {entries.map((entry) => {
                  const isConfirming = confirmingDeleteId === entry.id
                  return (
                    <li className="water-entry-row" key={entry.id}>
                      <span className="water-entry-icon" aria-hidden="true">
                        <DropIcon />
                      </span>
                      <div className="water-entry-main">
                        <strong>{formatWaterAmount(entry.amountMl, unit)}</strong>
                        <small>
                          {entry.consumedTime ?? 'Time not specified'}
                          {unit === 'oz'
                            ? ` · ${formatWaterAmount(entry.amountMl, 'ml')} stored`
                            : ''}
                        </small>
                      </div>
                      <div className="weight-history-actions">
                        {isConfirming ? (
                          <div className="nutrition-confirm-delete">
                            <span>Delete entry?</span>
                            <button
                              type="button"
                              className="dashboard-text-button"
                              onClick={() => void handleDeleteEntry(entry.id)}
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
                              onClick={() => {
                                setConfirmingDeleteId(null)
                                setModalKey((key) => key + 1)
                                setEditingEntry(entry)
                              }}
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

      {editingEntry && (
        <WaterEntryModal
          key={`edit-${modalKey}-${editingEntry.id}`}
          open={Boolean(editingEntry)}
          entry={editingEntry}
          preferredUnit={unit}
          todayStr={todayStr}
          submitting={submitting}
          onClose={() => {
            if (!submitting) setEditingEntry(null)
          }}
          onSubmit={handleUpdateEntry}
        />
      )}

      {settingsOpen && settings && (
        <WaterSettingsPanel
          key={`settings-${modalKey}`}
          open={settingsOpen}
          settings={settings}
          submitting={submitting}
          onClose={() => {
            if (!submitting) setSettingsOpen(false)
          }}
          onSave={handleSaveSettings}
        />
      )}
    </DashboardShell>
  )
}
