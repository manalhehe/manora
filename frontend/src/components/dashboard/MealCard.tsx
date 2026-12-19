import { useId, useState, type FormEvent } from 'react'
import { NutritionApiError } from '../../services/nutrition.service'
import type {
  Meal,
  MealItemInput,
  MealType,
  NutritionItem,
  UpdateMealInput,
} from '../../types/nutrition'
import {
  MEAL_TYPE_OPTIONS,
  computeItemsTotals,
  formatNutrientValue,
  getMealTypeLabel,
  getNutritionSourceLabel,
  validateMealForm,
  type NutrientAggregate,
} from '../../utils/nutrition'
import MealItemForm from './MealItemForm'
import { CookieIcon, MoonIcon, SunIcon, SunriseIcon } from '../Icons'

function MealTypeIcon({ mealType }: { mealType: MealType }) {
  switch (mealType) {
    case 'breakfast':
      return <SunriseIcon />
    case 'lunch':
      return <SunIcon />
    case 'dinner':
      return <MoonIcon />
    case 'snack':
      return <CookieIcon />
  }
}

interface MealCardProps {
  meal: Meal
  submitting: boolean
  onUpdateMeal: (mealId: number, input: UpdateMealInput) => Promise<void>
  onDeleteMeal: (mealId: number) => Promise<void>
  onCreateItem: (mealId: number, input: MealItemInput) => Promise<void>
  onUpdateItem: (itemId: number, input: MealItemInput) => Promise<void>
  onDeleteItem: (itemId: number) => Promise<void>
}

function formatAggregateTag(
  label: string,
  unit: string,
  aggregate: NutrientAggregate,
): string | null {
  if (aggregate.total === null) return null
  const partialSuffix =
    aggregate.knownCount < aggregate.itemCount
      ? ` (${aggregate.knownCount}/${aggregate.itemCount})`
      : ''
  return `${label} ${formatNutrientValue(aggregate.total)}${unit}${partialSuffix}`
}

function formatItemMetrics(item: NutritionItem): string[] {
  const parts: string[] = []
  if (item.caloriesKcal !== null) {
    parts.push(`${formatNutrientValue(item.caloriesKcal)} kcal`)
  }
  if (item.proteinG !== null) {
    parts.push(`${formatNutrientValue(item.proteinG)}g protein`)
  }
  if (item.carbohydratesG !== null) {
    parts.push(`${formatNutrientValue(item.carbohydratesG)}g carbs`)
  }
  if (item.fatG !== null) {
    parts.push(`${formatNutrientValue(item.fatG)}g fat`)
  }
  return parts
}

export default function MealCard({
  meal,
  submitting,
  onUpdateMeal,
  onDeleteMeal,
  onCreateItem,
  onUpdateItem,
  onDeleteItem,
}: MealCardProps) {
  const editId = useId()
  const [editingMeal, setEditingMeal] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [addingItem, setAddingItem] = useState(false)
  const [editingItemId, setEditingItemId] = useState<number | null>(null)
  const [confirmingDeleteItemId, setConfirmingDeleteItemId] = useState<number | null>(null)

  const [editMealType, setEditMealType] = useState<MealType>(meal.mealType)
  const [editConsumedOn, setEditConsumedOn] = useState(meal.consumedOn)
  const [editNotes, setEditNotes] = useState(meal.notes ?? '')
  const [mealError, setMealError] = useState('')
  const [mealDetails, setMealDetails] = useState<Record<string, string>>({})

  const totals = computeItemsTotals(meal.items)
  const mealTotalTags = [
    formatAggregateTag('Calories', ' kcal', totals.caloriesKcal),
    formatAggregateTag('Protein', 'g', totals.proteinG),
    formatAggregateTag('Carbs', 'g', totals.carbohydratesG),
    formatAggregateTag('Fat', 'g', totals.fatG),
  ].filter((tag): tag is string => tag !== null)

  const openMealEditor = () => {
    setEditMealType(meal.mealType)
    setEditConsumedOn(meal.consumedOn)
    setEditNotes(meal.notes ?? '')
    setMealError('')
    setMealDetails({})
    setConfirmingDelete(false)
    setEditingMeal(true)
  }

  const handleSaveMeal = async (event: FormEvent) => {
    event.preventDefault()
    if (submitting) return
    setMealError('')
    setMealDetails({})

    const validation = validateMealForm({
      mealType: editMealType,
      consumedOn: editConsumedOn,
      notes: editNotes,
    })

    if (!validation.ok) {
      setMealDetails(validation.details)
      setMealError('Please correct the highlighted fields.')
      return
    }

    try {
      await onUpdateMeal(meal.id, validation.value)
      setEditingMeal(false)
    } catch (requestError) {
      if (requestError instanceof NutritionApiError && requestError.details) {
        setMealDetails(requestError.details)
      }
      setMealError(
        requestError instanceof Error
          ? requestError.message
          : 'Could not update meal.',
      )
    }
  }

  return (
    <article className="dashboard-panel nutrition-meal-card">
      <div className="nutrition-meal-header">
        <div className="nutrition-meal-title-group">
          <span className="nutrition-meal-icon" aria-hidden="true">
            <MealTypeIcon mealType={meal.mealType} />
          </span>
          <div>
            <p className="nutrition-meal-date">
              {meal.consumedOn} · {meal.items.length}{' '}
              {meal.items.length === 1 ? 'item' : 'items'}
            </p>
            <h2>{getMealTypeLabel(meal.mealType)}</h2>
            {meal.notes && <p className="nutrition-meal-notes">{meal.notes}</p>}
          </div>
        </div>

        <div className="nutrition-meal-actions">
          {!editingMeal && !confirmingDelete && (
            <>
              <button
                className="dashboard-secondary-button"
                type="button"
                onClick={() => {
                  setAddingItem((current) => !current)
                  setEditingItemId(null)
                }}
                disabled={submitting}
              >
                {addingItem ? 'Close item form' : '+ Add food'}
              </button>
              <button
                className="dashboard-secondary-button"
                type="button"
                onClick={openMealEditor}
                disabled={submitting}
              >
                Edit meal
              </button>
              <button
                className="dashboard-text-button"
                type="button"
                onClick={() => setConfirmingDelete(true)}
                disabled={submitting}
              >
                Delete
              </button>
            </>
          )}
          {confirmingDelete && (
            <div className="nutrition-confirm-delete">
              <span>Delete this meal?</span>
              <button
                className="dashboard-text-button"
                type="button"
                onClick={() => void onDeleteMeal(meal.id)}
                disabled={submitting}
              >
                Confirm
              </button>
              <button
                className="dashboard-secondary-button"
                type="button"
                onClick={() => setConfirmingDelete(false)}
                disabled={submitting}
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {mealTotalTags.length > 0 ? (
        <div className="nutrition-macro-pills" aria-label="Meal stored totals">
          {mealTotalTags.map((tag) => (
            <span key={tag}>{tag}</span>
          ))}
        </div>
      ) : meal.items.length > 0 ? (
        <p className="nutrition-no-macros">
          No stored nutrition values for this meal’s items yet.
        </p>
      ) : null}

      {editingMeal && (
        <form
          className="nutrition-edit-meal-form"
          onSubmit={(event) => void handleSaveMeal(event)}
          noValidate
        >
          {mealError && (
            <p className="field-error nutrition-form-alert" role="alert">
              {mealError}
            </p>
          )}
          <div className="nutrition-meal-form-grid">
            <div className="form-field">
              <label htmlFor={`${editId}-type`}>Meal type</label>
              <select
                id={`${editId}-type`}
                value={editMealType}
                onChange={(event) =>
                  setEditMealType(event.target.value as MealType)
                }
                aria-invalid={Boolean(mealDetails.mealType)}
              >
                {MEAL_TYPE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              {mealDetails.mealType && (
                <p className="field-error">{mealDetails.mealType}</p>
              )}
            </div>
            <div className="form-field">
              <label htmlFor={`${editId}-date`}>Date</label>
              <input
                id={`${editId}-date`}
                type="date"
                value={editConsumedOn}
                onChange={(event) => setEditConsumedOn(event.target.value)}
                aria-invalid={Boolean(mealDetails.consumedOn)}
              />
              {mealDetails.consumedOn && (
                <p className="field-error">{mealDetails.consumedOn}</p>
              )}
            </div>
            <div className="form-field">
              <label htmlFor={`${editId}-notes`}>Notes (optional)</label>
              <input
                id={`${editId}-notes`}
                value={editNotes}
                onChange={(event) => setEditNotes(event.target.value)}
                placeholder="Optional context or meal notes"
                maxLength={500}
                aria-invalid={Boolean(mealDetails.notes)}
              />
              {mealDetails.notes && (
                <p className="field-error">{mealDetails.notes}</p>
              )}
            </div>
          </div>
          <div className="nutrition-form-actions">
            <button
              className="dashboard-secondary-button"
              type="button"
              onClick={() => setEditingMeal(false)}
              disabled={submitting}
            >
              Cancel
            </button>
            <button
              className="dashboard-action"
              type="submit"
              disabled={submitting}
            >
              {submitting ? 'Saving…' : 'Save meal'}
            </button>
          </div>
        </form>
      )}

      {meal.items.length === 0 ? (
        <div className="dashboard-empty compact nutrition-empty-items">
          <h3>No food items in this meal</h3>
          <p>Add an item manually with quantity and optional nutrition values.</p>
          {!addingItem && (
            <button
              className="dashboard-secondary-button"
              type="button"
              onClick={() => setAddingItem(true)}
              disabled={submitting}
            >
              + Add first food item
            </button>
          )}
        </div>
      ) : (
        <div className="nutrition-items-list">
          {meal.items.map((item) => {
            const metrics = formatItemMetrics(item)
            const isEditingThis = editingItemId === item.id

            return (
              <div className="nutrition-item-row" key={item.id}>
                {isEditingThis ? (
                  <MealItemForm
                    initialItem={item}
                    submitLabel="Save item"
                    submitting={submitting}
                    onSubmit={async (values) => {
                      await onUpdateItem(item.id, values)
                      setEditingItemId(null)
                    }}
                    onCancel={() => setEditingItemId(null)}
                  />
                ) : (
                  <div className="nutrition-item-summary">
                    <div>
                      <strong>{item.foodName}</strong>
                      <small>
                        {formatNutrientValue(item.quantity)} {item.unit}
                        {metrics.length > 0
                          ? ` · ${metrics.join(' · ')}`
                          : ' · Nutrition values not recorded'}
                        {' · '}
                        {getNutritionSourceLabel(item.nutritionSource)}
                      </small>
                    </div>
                    <div className="nutrition-item-buttons">
                      {confirmingDeleteItemId === item.id ? (
                        <div className="nutrition-confirm-delete">
                          <span>Delete item?</span>
                          <button
                            className="dashboard-text-button"
                            type="button"
                            onClick={() => {
                              setConfirmingDeleteItemId(null)
                              void onDeleteItem(item.id)
                            }}
                            disabled={submitting}
                          >
                            Confirm
                          </button>
                          <button
                            className="dashboard-secondary-button"
                            type="button"
                            onClick={() => setConfirmingDeleteItemId(null)}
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
                              setConfirmingDeleteItemId(null)
                              setEditingItemId(item.id)
                              setAddingItem(false)
                            }}
                            disabled={submitting}
                          >
                            Edit
                          </button>
                          <button
                            className="dashboard-text-button"
                            type="button"
                            onClick={() => setConfirmingDeleteItemId(item.id)}
                            disabled={submitting}
                          >
                            Delete
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {addingItem && (
        <div className="nutrition-add-item-box">
          <h3>Add food item</h3>
          <MealItemForm
            submitLabel="Add food item"
            submitting={submitting}
            onSubmit={async (values) => {
              await onCreateItem(meal.id, values)
              setAddingItem(false)
            }}
            onCancel={() => setAddingItem(false)}
          />
        </div>
      )}
    </article>
  )
}
