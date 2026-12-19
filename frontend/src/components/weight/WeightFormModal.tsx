import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { WeightApiError } from '../../services/weight.service'
import type { CreateWeightInput, WeightMeasurement } from '../../types/weight'
import {
  DEFAULT_WEIGHT_MAX_KG,
  DEFAULT_WEIGHT_MIN_KG,
  MAX_WEIGHT_NOTE_LENGTH,
  validateWeightForm,
} from '../../utils/weight'
import { CloseIcon } from '../Icons'

interface WeightFormModalProps {
  open: boolean
  todayStr: string
  editingMeasurement: WeightMeasurement | null
  submitting: boolean
  onClose: () => void
  onSubmit: (values: CreateWeightInput) => Promise<void>
}

export default function WeightFormModal({
  open,
  todayStr,
  editingMeasurement,
  submitting,
  onClose,
  onSubmit,
}: WeightFormModalProps) {
  const titleId = useId()
  const weightInputRef = useRef<HTMLInputElement | null>(null)
  const weightId = useId()
  const dateId = useId()
  const noteId = useId()

  const [weightKg, setWeightKg] = useState(
    editingMeasurement ? String(editingMeasurement.weightKg) : '',
  )
  const [measuredOn, setMeasuredOn] = useState(
    editingMeasurement ? editingMeasurement.measuredOn : todayStr,
  )
  const [note, setNote] = useState(editingMeasurement?.note ?? '')
  const [error, setError] = useState('')
  const [details, setDetails] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!open) return
    const frame = window.requestAnimationFrame(() => {
      weightInputRef.current?.focus()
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

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (submitting) return
    setError('')
    setDetails({})

    const validation = validateWeightForm(
      { weightKg, measuredOn, note },
      todayStr,
    )
    if (!validation.ok) {
      setDetails(validation.details)
      setError('Please correct the highlighted fields.')
      return
    }

    try {
      await onSubmit(validation.value)
    } catch (requestError) {
      if (requestError instanceof WeightApiError) {
        if (requestError.details) setDetails(requestError.details)
        if (requestError.status === 409) {
          setError(
            'A measurement already exists for this date. Edit that entry from your history or pick another date.',
          )
          return
        }
        setError(requestError.message)
        return
      }
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Could not save weight measurement.',
      )
    }
  }

  const isEditing = editingMeasurement !== null

  return (
    <div
      className="weight-modal-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget && !submitting) {
          onClose()
        }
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
            <p className="weight-section-eyebrow">
              {isEditing ? 'Update entry' : 'New check-in'}
            </p>
            <h2 id={titleId}>
              {isEditing ? 'Edit weight measurement' : 'Log your weight'}
            </h2>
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

        <form className="weight-modal-form" onSubmit={(event) => void handleSubmit(event)} noValidate>
          {error && (
            <div className="dashboard-error weight-modal-alert" role="alert">
              <p>{error}</p>
            </div>
          )}

          <div className="weight-modal-row">
            <div className="form-field">
              <label htmlFor={weightId}>Weight (kg)</label>
              <input
                ref={weightInputRef}
                id={weightId}
                type="number"
                inputMode="decimal"
                step="0.1"
                min={DEFAULT_WEIGHT_MIN_KG}
                max={DEFAULT_WEIGHT_MAX_KG}
                placeholder="e.g., 68.4"
                value={weightKg}
                onChange={(event) => setWeightKg(event.target.value)}
                aria-invalid={Boolean(details.weightKg)}
                disabled={submitting}
              />
              {details.weightKg && (
                <p className="field-error">{details.weightKg}</p>
              )}
            </div>

            <div className="form-field">
              <label htmlFor={dateId}>Measurement date</label>
              <input
                id={dateId}
                type="date"
                max={todayStr}
                value={measuredOn}
                onChange={(event) => setMeasuredOn(event.target.value)}
                aria-invalid={Boolean(details.measuredOn)}
                disabled={submitting}
              />
              {details.measuredOn && (
                <p className="field-error">{details.measuredOn}</p>
              )}
            </div>
          </div>

          <div className="form-field">
            <div className="weight-note-label-row">
              <label htmlFor={noteId}>Note (optional)</label>
              <small aria-live="polite">
                {note.trim().length}/{MAX_WEIGHT_NOTE_LENGTH}
              </small>
            </div>
            <textarea
              id={noteId}
              rows={3}
              maxLength={MAX_WEIGHT_NOTE_LENGTH}
              placeholder="Morning check-in, after travel, or any gentle context…"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              aria-invalid={Boolean(details.note)}
              disabled={submitting}
            />
            {details.note && <p className="field-error">{details.note}</p>}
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
              {submitting
                ? 'Saving…'
                : isEditing
                  ? 'Save changes'
                  : 'Save measurement'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
