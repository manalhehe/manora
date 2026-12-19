import { useEffect, useId, useState, type FormEvent } from 'react'
import { WaterApiError } from '../../services/water.service'
import type {
  UpdateWaterSettingsInput,
  WaterSettings,
  WaterUnit,
} from '../../types/water'
import {
  WATER_MAX_REMINDER_MINUTES,
  WATER_MIN_REMINDER_MINUTES,
  formatWaterAmount,
  toDisplayAmount,
  validateWaterSettingsForm,
} from '../../utils/water'
import { CloseIcon } from '../Icons'

interface WaterSettingsPanelProps {
  open: boolean
  settings: WaterSettings
  submitting: boolean
  onClose: () => void
  onSave: (input: UpdateWaterSettingsInput) => Promise<void>
}

export default function WaterSettingsPanel({
  open,
  settings,
  submitting,
  onClose,
  onSave,
}: WaterSettingsPanelProps) {
  const titleId = useId()
  const goalId = useId()
  const intervalId = useId()
  const startId = useId()
  const endId = useId()

  const [preferredUnit, setPreferredUnit] = useState<WaterUnit>(
    settings.preferredUnit,
  )
  const [dailyGoal, setDailyGoal] = useState(
    String(toDisplayAmount(settings.dailyGoalMl, settings.preferredUnit)),
  )
  const [goalDirty, setGoalDirty] = useState(false)
  const [remindersEnabled, setRemindersEnabled] = useState(
    settings.remindersEnabled,
  )
  const [interval, setInterval] = useState(
    String(settings.reminderIntervalMinutes),
  )
  const [startTime, setStartTime] = useState(settings.reminderStartTime)
  const [endTime, setEndTime] = useState(settings.reminderEndTime)
  const [error, setError] = useState('')
  const [details, setDetails] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!open) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, submitting, onClose])

  if (!open) return null

  const handleUnitSwitch = (nextUnit: WaterUnit) => {
    setPreferredUnit(nextUnit)
    if (!goalDirty) {
      setDailyGoal(String(toDisplayAmount(settings.dailyGoalMl, nextUnit)))
    }
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (submitting) return
    setError('')
    setDetails({})

    const validation = validateWaterSettingsForm({
      dailyGoal,
      unit: preferredUnit,
      reminderIntervalMinutes: interval,
      reminderStartTime: startTime,
      reminderEndTime: endTime,
    })

    if (!validation.ok) {
      setDetails(validation.details)
      setError('Please correct the highlighted fields.')
      return
    }

    const payload: UpdateWaterSettingsInput = {
      preferredUnit,
      remindersEnabled,
      reminderIntervalMinutes: validation.interval,
      reminderStartTime: startTime.trim(),
      reminderEndTime: endTime.trim(),
    }
    // Preserve exact canonical dailyGoalMl if the user only switched display unit
    if (goalDirty) {
      payload.dailyGoal = validation.dailyGoal
      payload.goalUnit = preferredUnit
    }

    try {
      await onSave(payload)
    } catch (requestError) {
      if (requestError instanceof WaterApiError && requestError.details) {
        setDetails(requestError.details)
      }
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Could not save water settings.',
      )
    }
  }

  return (
    <div
      className="weight-modal-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget && !submitting) onClose()
      }}
    >
      <div
        className="weight-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="weight-modal-head">
          <div>
            <p className="water-section-eyebrow">Preferences</p>
            <h2 id={titleId}>Goal &amp; reminder settings</h2>
          </div>
          <button
            type="button"
            className="weight-modal-close"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close settings"
          >
            <CloseIcon />
          </button>
        </div>

        <form
          className="weight-modal-form"
          onSubmit={(event) => void handleSubmit(event)}
          noValidate
        >
          {error && (
            <div className="dashboard-error weight-modal-alert" role="alert">
              <p>{error}</p>
            </div>
          )}

          <div className="form-field">
            <span>Display unit</span>
            <div className="water-unit-toggle" role="group" aria-label="Preferred measurement unit">
              <button
                type="button"
                aria-pressed={preferredUnit === 'ml'}
                className={preferredUnit === 'ml' ? 'is-active' : ''}
                onClick={() => handleUnitSwitch('ml')}
                disabled={submitting}
              >
                Milliliters (ml)
              </button>
              <button
                type="button"
                aria-pressed={preferredUnit === 'oz'}
                className={preferredUnit === 'oz' ? 'is-active' : ''}
                onClick={() => handleUnitSwitch('oz')}
                disabled={submitting}
              >
                Fluid ounces (oz)
              </button>
            </div>
            <small className="water-field-note">
              Switching units only changes display — saved entries stay stored as exact ml.
            </small>
          </div>

          <div className="form-field">
            <label htmlFor={goalId}>Daily water goal ({preferredUnit})</label>
            <input
              id={goalId}
              type="number"
              inputMode="decimal"
              min="1"
              step={preferredUnit === 'oz' ? '1' : '50'}
              value={dailyGoal}
              onChange={(event) => {
                setDailyGoal(event.target.value)
                setGoalDirty(true)
              }}
              aria-invalid={Boolean(details.dailyGoal)}
              disabled={submitting}
            />
            {details.dailyGoal && (
              <p className="field-error">{details.dailyGoal}</p>
            )}
            <small className="water-field-note">
              Current stored goal: {formatWaterAmount(settings.dailyGoalMl, 'ml')} ({formatWaterAmount(settings.dailyGoalMl, 'oz')}).
            </small>
          </div>

          <div className="water-reminder-box">
            <div className="water-reminder-head">
              <label className="water-checkbox-label">
                <input
                  type="checkbox"
                  checked={remindersEnabled}
                  onChange={(event) => setRemindersEnabled(event.target.checked)}
                  disabled={submitting}
                />
                <span>Save hydration reminder preferences</span>
              </label>
              <span className="water-pref-badge">Preference only</span>
            </div>

            <p className="water-reminder-disclaimer">
              Push and background notifications are not active yet in MANORA. These settings are saved to your account so they’re ready when delivery is enabled.
            </p>

            <div className="weight-modal-row">
              <div className="form-field">
                <label htmlFor={intervalId}>Interval (minutes)</label>
                <input
                  id={intervalId}
                  type="number"
                  min={WATER_MIN_REMINDER_MINUTES}
                  max={WATER_MAX_REMINDER_MINUTES}
                  step="15"
                  value={interval}
                  onChange={(event) => setInterval(event.target.value)}
                  aria-invalid={Boolean(details.reminderIntervalMinutes)}
                  disabled={submitting}
                />
                {details.reminderIntervalMinutes && (
                  <p className="field-error">{details.reminderIntervalMinutes}</p>
                )}
              </div>

              <div className="form-field">
                <label htmlFor={startId}>Start time</label>
                <input
                  id={startId}
                  type="time"
                  value={startTime}
                  onChange={(event) => setStartTime(event.target.value)}
                  aria-invalid={Boolean(details.reminderStartTime)}
                  disabled={submitting}
                />
                {details.reminderStartTime && (
                  <p className="field-error">{details.reminderStartTime}</p>
                )}
              </div>
            </div>

            <div className="form-field">
              <label htmlFor={endId}>End time</label>
              <input
                id={endId}
                type="time"
                value={endTime}
                onChange={(event) => setEndTime(event.target.value)}
                aria-invalid={Boolean(details.reminderEndTime)}
                disabled={submitting}
              />
              {details.reminderEndTime && (
                <p className="field-error">{details.reminderEndTime}</p>
              )}
            </div>
          </div>

          <div className="weight-modal-actions">
            <button
              type="button"
              className="dashboard-secondary-button"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="dashboard-action"
              disabled={submitting}
            >
              {submitting ? 'Saving…' : 'Save preferences'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
