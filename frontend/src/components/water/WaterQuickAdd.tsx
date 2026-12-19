import { useId, useRef, useState, type FormEvent } from 'react'
import { WaterApiError } from '../../services/water.service'
import type { CreateWaterEntryInput, WaterUnit } from '../../types/water'
import {
  WATER_QUICK_ADD_PRESETS,
  createClientRequestId,
  getCurrentTimeInTimezone,
  validateWaterEntryForm,
} from '../../utils/water'
import { DropIcon, PlusIcon } from '../Icons'

interface WaterQuickAddProps {
  unit: WaterUnit
  selectedDate: string
  todayStr: string
  timezone?: string
  submitting: boolean
  onAdd: (input: CreateWaterEntryInput) => Promise<void>
}

export default function WaterQuickAdd({
  unit,
  selectedDate,
  todayStr,
  timezone,
  submitting,
  onAdd,
}: WaterQuickAddProps) {
  const formId = useId()
  const [customAmount, setCustomAmount] = useState('')
  const [customTime, setCustomTime] = useState('')
  const [error, setError] = useState('')
  const [details, setDetails] = useState<Record<string, string>>({})
  const pendingCustomReqId = useRef<string | null>(null)

  const presets = WATER_QUICK_ADD_PRESETS[unit]

  const handleQuickAdd = async (amount: number, presetUnit: WaterUnit) => {
    if (submitting) return
    setError('')
    setDetails({})
    try {
      await onAdd({
        amount,
        unit: presetUnit,
        consumedOn: selectedDate,
        consumedTime:
          selectedDate === todayStr ? getCurrentTimeInTimezone(timezone) : null,
        clientRequestId: createClientRequestId(),
      })
    } catch (requestError) {
      setError(
        requestError instanceof WaterApiError
          ? requestError.message
          : 'Could not log water.',
      )
    }
  }

  const handleCustomSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (submitting) return
    setError('')
    setDetails({})

    const validation = validateWaterEntryForm(
      {
        amount: customAmount,
        unit,
        consumedOn: selectedDate,
        consumedTime: customTime,
      },
      todayStr,
    )

    if (!validation.ok) {
      setDetails(validation.details)
      setError('Please correct the highlighted fields.')
      return
    }

    if (!pendingCustomReqId.current) {
      pendingCustomReqId.current = createClientRequestId()
    }

    try {
      await onAdd({
        ...validation.value,
        clientRequestId: pendingCustomReqId.current,
      })
      pendingCustomReqId.current = null
      setCustomAmount('')
      setCustomTime('')
    } catch (requestError) {
      if (requestError instanceof WaterApiError && requestError.details) {
        setDetails(requestError.details)
      }
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Could not log water.',
      )
    }
  }

  return (
    <section className="dashboard-panel water-quick-panel" aria-labelledby="water-quick-heading">
      <div className="panel-heading">
        <div>
          <p className="water-section-eyebrow">Quick log</p>
          <h2 id="water-quick-heading">Add water</h2>
        </div>
        <span className="water-unit-badge">Unit: {unit}</span>
      </div>

      <div className="water-preset-grid" role="group" aria-label="Quick add water amounts">
        {presets.map((preset) => (
          <button
            key={preset.label}
            type="button"
            className="water-preset-btn"
            disabled={submitting}
            onClick={() => void handleQuickAdd(preset.amount, preset.unit)}
          >
            <span className="water-preset-icon" aria-hidden="true">
              <DropIcon />
            </span>
            <strong>{preset.label}</strong>
            <small>{preset.sublabel}</small>
          </button>
        ))}
      </div>

      <form
        className="water-custom-form"
        onSubmit={(event) => void handleCustomSubmit(event)}
        noValidate
      >
        <div className="form-field">
          <label htmlFor={`${formId}-amount`}>Custom amount ({unit})</label>
          <input
            id={`${formId}-amount`}
            type="number"
            inputMode="decimal"
            min="0.1"
            step={unit === 'oz' ? '0.5' : '10'}
            placeholder={unit === 'oz' ? 'e.g., 10' : 'e.g., 300'}
            value={customAmount}
            onChange={(event) => {
              setCustomAmount(event.target.value)
              pendingCustomReqId.current = null
            }}
            aria-invalid={Boolean(details.amount)}
            disabled={submitting}
          />
          {details.amount && <p className="field-error">{details.amount}</p>}
        </div>

        <div className="form-field">
          <label htmlFor={`${formId}-time`}>Time (optional)</label>
          <input
            id={`${formId}-time`}
            type="time"
            value={customTime}
            onChange={(event) => {
              setCustomTime(event.target.value)
              pendingCustomReqId.current = null
            }}
            aria-invalid={Boolean(details.consumedTime)}
            disabled={submitting}
          />
          {details.consumedTime && (
            <p className="field-error">{details.consumedTime}</p>
          )}
        </div>

        <button
          type="submit"
          className="dashboard-action water-custom-submit"
          disabled={submitting}
        >
          <PlusIcon width={16} height={16} />
          <span>{submitting ? 'Saving…' : 'Add amount'}</span>
        </button>
      </form>

      {error && (
        <p className="field-error water-quick-error" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}
