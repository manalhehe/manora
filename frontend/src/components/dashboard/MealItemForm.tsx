import { useId, useState, type FormEvent } from 'react'
import { NutritionApiError } from '../../services/nutrition.service'
import type { MealItemInput, NutritionItem } from '../../types/nutrition'
import { validateMealItemForm } from '../../utils/nutrition'

interface MealItemFormProps {
  initialItem?: NutritionItem
  submitLabel: string
  submitting: boolean
  onSubmit: (values: MealItemInput) => Promise<void>
  onCancel?: () => void
}

function toInputString(value: number | null | undefined): string {
  return value === null || value === undefined ? '' : String(value)
}

export default function MealItemForm({
  initialItem,
  submitLabel,
  submitting,
  onSubmit,
  onCancel,
}: MealItemFormProps) {
  const baseId = useId()
  const [foodName, setFoodName] = useState(initialItem?.foodName ?? '')
  const [quantity, setQuantity] = useState(
    initialItem ? String(initialItem.quantity) : '1',
  )
  const [unit, setUnit] = useState(initialItem?.unit ?? 'serving')
  const [caloriesKcal, setCaloriesKcal] = useState(
    toInputString(initialItem?.caloriesKcal),
  )
  const [proteinG, setProteinG] = useState(
    toInputString(initialItem?.proteinG),
  )
  const [carbohydratesG, setCarbohydratesG] = useState(
    toInputString(initialItem?.carbohydratesG),
  )
  const [fatG, setFatG] = useState(toInputString(initialItem?.fatG))
  const [error, setError] = useState('')
  const [details, setDetails] = useState<Record<string, string>>({})

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (submitting) return
    setError('')
    setDetails({})

    const validation = validateMealItemForm({
      foodName,
      quantity,
      unit,
      caloriesKcal,
      proteinG,
      carbohydratesG,
      fatG,
    })

    if (!validation.ok) {
      setDetails(validation.details)
      setError('Please correct the highlighted fields.')
      return
    }

    try {
      await onSubmit(validation.value)
      if (!initialItem) {
        setFoodName('')
        setQuantity('1')
        setUnit('serving')
        setCaloriesKcal('')
        setProteinG('')
        setCarbohydratesG('')
        setFatG('')
      }
    } catch (requestError) {
      if (requestError instanceof NutritionApiError && requestError.details) {
        setDetails(requestError.details)
      }
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Could not save food item.',
      )
    }
  }

  return (
    <form
      className="nutrition-item-form"
      onSubmit={(event) => void handleSubmit(event)}
      noValidate
    >
      {error && (
        <p className="field-error nutrition-form-alert" role="alert">
          {error}
        </p>
      )}
      <div className="nutrition-item-primary-row">
        <div className="form-field">
          <label htmlFor={`${baseId}-food`}>Food name</label>
          <input
            id={`${baseId}-food`}
            value={foodName}
            onChange={(event) => setFoodName(event.target.value)}
            placeholder="e.g., Rolled oats"
            maxLength={160}
            aria-invalid={Boolean(details.foodName)}
          />
          {details.foodName && <p className="field-error">{details.foodName}</p>}
        </div>
        <div className="form-field">
          <label htmlFor={`${baseId}-quantity`}>Quantity</label>
          <input
            id={`${baseId}-quantity`}
            type="number"
            min="0.01"
            step="any"
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
            aria-invalid={Boolean(details.quantity)}
          />
          {details.quantity && <p className="field-error">{details.quantity}</p>}
        </div>
        <div className="form-field">
          <label htmlFor={`${baseId}-unit`}>Unit</label>
          <input
            id={`${baseId}-unit`}
            value={unit}
            onChange={(event) => setUnit(event.target.value)}
            placeholder="g, bowl, serving"
            maxLength={32}
            aria-invalid={Boolean(details.unit)}
          />
          {details.unit && <p className="field-error">{details.unit}</p>}
        </div>
      </div>

      <div className="nutrition-item-macro-row">
        <div className="form-field">
          <label htmlFor={`${baseId}-kcal`}>Calories (kcal, optional)</label>
          <input
            id={`${baseId}-kcal`}
            type="number"
            min="0"
            step="any"
            value={caloriesKcal}
            onChange={(event) => setCaloriesKcal(event.target.value)}
            placeholder="Leave blank if unknown"
            aria-invalid={Boolean(details.caloriesKcal)}
          />
          {details.caloriesKcal && (
            <p className="field-error">{details.caloriesKcal}</p>
          )}
        </div>
        <div className="form-field">
          <label htmlFor={`${baseId}-protein`}>Protein (g, optional)</label>
          <input
            id={`${baseId}-protein`}
            type="number"
            min="0"
            step="any"
            value={proteinG}
            onChange={(event) => setProteinG(event.target.value)}
            placeholder="—"
            aria-invalid={Boolean(details.proteinG)}
          />
          {details.proteinG && <p className="field-error">{details.proteinG}</p>}
        </div>
        <div className="form-field">
          <label htmlFor={`${baseId}-carbs`}>Carbs (g, optional)</label>
          <input
            id={`${baseId}-carbs`}
            type="number"
            min="0"
            step="any"
            value={carbohydratesG}
            onChange={(event) => setCarbohydratesG(event.target.value)}
            placeholder="—"
            aria-invalid={Boolean(details.carbohydratesG)}
          />
          {details.carbohydratesG && (
            <p className="field-error">{details.carbohydratesG}</p>
          )}
        </div>
        <div className="form-field">
          <label htmlFor={`${baseId}-fat`}>Fat (g, optional)</label>
          <input
            id={`${baseId}-fat`}
            type="number"
            min="0"
            step="any"
            value={fatG}
            onChange={(event) => setFatG(event.target.value)}
            placeholder="—"
            aria-invalid={Boolean(details.fatG)}
          />
          {details.fatG && <p className="field-error">{details.fatG}</p>}
        </div>
      </div>

      <div className="nutrition-form-actions">
        {onCancel && (
          <button
            className="dashboard-secondary-button"
            type="button"
            onClick={onCancel}
            disabled={submitting}
          >
            Cancel
          </button>
        )}
        <button
          className="dashboard-action"
          type="submit"
          disabled={submitting}
        >
          {submitting ? 'Saving…' : submitLabel}
        </button>
      </div>
    </form>
  )
}
