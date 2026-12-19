import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { WaterApiError } from '../../services/water.service'
import type {
  UpdateWaterEntryInput,
  WaterEntry,
  WaterUnit,
} from '../../types/water'
import {
  formatWaterAmount,
  toDisplayAmount,
  validateWaterEntryForm,
} from '../../utils/water'
import { CloseIcon } from '../Icons'

interface WaterEntryModalProps {
  open: boolean
  entry: WaterEntry
  preferredUnit: WaterUnit
  todayStr: string
  submitting: boolean
  onClose: () => void
  onSubmit: (id: number, values: UpdateWaterEntryInput) => Promise<void>
}

export default function WaterEntryModal({
  open,
  entry,
  preferredUnit,
  todayStr,
  submitting,
  onClose,
  onSubmit,
}: WaterEntryModalProps) {
  const titleId = useId()
  const amountInputRef = useRef<HTMLInputElement | null>(null)
  const amountId = useId()
  const unitId = useId()
  const dateId = useId()
  const timeId = useId()

  const [unit, setUnit] = useState<WaterUnit>(preferredUnit)
  const [amount, setAmount] = useState(
    String(toDisplayAmount(entry.amountMl, preferredUnit)),
  )
  const [amountDirty, setAmountDirty] = useState(false)
  const [consumedOn, setConsumedOn] = useState(entry.consumedOn)
  const [consumedTime, setConsumedTime] = useState(entry.consumedTime ?? '')
  const [error, setError] = useState('')
  const [details, setDetails] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!open) return
    const frame = window.requestAnimationFrame(() => {
      amountInputRef.current?.focus()
    })
    return () => window.cancelAnimationFrame(frame)
  }, [open])

  useEffect(() => {
    if (!open) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, submitting, onClose])

  if (!open) return null

  const handleUnitChange = (nextUnit: WaterUnit) => {
    setUnit(nextUnit)
    if (!amountDirty) {
      setAmount(String(toDisplayAmount(entry.amountMl, nextUnit)))
    }
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (submitting) return
    setError('')
    setDetails({})

    const validation = validateWaterEntryForm(
      { amount, unit, consumedOn, consumedTime },
      todayStr,
    )
    if (!validation.ok) {
      setDetails(validation.details)
      setError('Please correct the highlighted fields.')
      return
    }

    const payload: UpdateWaterEntryInput = {
      consumedOn: validation.value.consumedOn,
      consumedTime: validation.value.consumedTime,
    }
    // Only send amount when edited so switching units or editing time never introduces oz→ml rounding drift
    if (amountDirty) {
      payload.amount = validation.value.amount
      payload.unit = validation.value.unit
    }

    try {
      await onSubmit(entry.id, payload)
    } catch (requestError) {
      if (requestError instanceof WaterApiError && requestError.details) {
        setDetails(requestError.details)
      }
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Could not update water entry.',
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
            <p className="water-section-eyebrow">Update entry</p>
            <h2 id={titleId}>Edit water entry</h2>
          </div>
          <button
            type="button"
            className="weight-modal-close"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close dialog"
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

          <p className="water-modal-hint">
            Stored value: <strong>{formatWaterAmount(entry.amountMl, 'ml')}</strong> ({formatWaterAmount(entry.amountMl, 'oz')}).
            Changing display unit alone will not alter the stored amount.
          </p>

          <div className="weight-modal-row">
            <div className="form-field">
              <label htmlFor={amountId}>Amount</label>
              <input
                ref={amountInputRef}
                id={amountId}
                type="number"
                inputMode="decimal"
                step={unit === 'oz' ? '0.5' : '10'}
                min="0.1"
                value={amount}
                onChange={(event) => {
                  setAmount(event.target.value)
                  setAmountDirty(true)
                }}
                aria-invalid={Boolean(details.amount)}
                disabled={submitting}
              />
              {details.amount && <p className="field-error">{details.amount}</p>}
            </div>

            <div className="form-field">
              <label htmlFor={unitId}>Unit</label>
              <select
                id={unitId}
                value={unit}
                onChange={(event) => handleUnitChange(event.target.value as WaterUnit)}
                disabled={submitting}
              >
                <option value="ml">Milliliters (ml)</option>
                <option value="oz">Fluid ounces (oz)</option>
              </select>
            </div>
          </div>

          <div className="weight-modal-row">
            <div className="form-field">
              <label htmlFor={dateId}>Date</label>
              <input
                id={dateId}
                type="date"
                max={todayStr}
                value={consumedOn}
                onChange={(event) => setConsumedOn(event.target.value)}
                aria-invalid={Boolean(details.consumedOn)}
                disabled={submitting}
              />
              {details.consumedOn && (
                <p className="field-error">{details.consumedOn}</p>
              )}
            </div>

            <div className="form-field">
              <label htmlFor={timeId}>Time (optional)</label>
              <input
                id={timeId}
                type="time"
                value={consumedTime}
                onChange={(event) => setConsumedTime(event.target.value)}
                aria-invalid={Boolean(details.consumedTime)}
                disabled={submitting}
              />
              {details.consumedTime && (
                <p className="field-error">{details.consumedTime}</p>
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
              {submitting ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
