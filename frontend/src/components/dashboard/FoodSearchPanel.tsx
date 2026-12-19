import { useId, useState, type FormEvent } from 'react'
import {
  getFoodDetails,
  lookupFoodByBarcode,
  NutritionApiError,
  searchFoods,
} from '../../services/nutrition.service'
import type {
  FoodProviderId,
  Meal,
  MealItemInput,
  MealType,
  NormalizedFoodResult,
  ProviderExecutionReport,
} from '../../types/nutrition'
import {
  MEAL_TYPE_OPTIONS,
  formatNutrientValue,
  getMealTypeLabel,
  getTrustBadgeLabel,
  scaleNutrientsForGrams,
  validateMealItemForm,
} from '../../utils/nutrition'

interface FoodSearchPanelProps {
  meals: Meal[]
  selectedDate: string
  submitting: boolean
  onAddFoodToMeal: (
    target: { mealId: number } | { mealType: MealType; consumedOn: string },
    item: MealItemInput,
  ) => Promise<void>
  onOpenCustomFood: (prefillName?: string) => void
  onUseFoodInRecipe?: (
    food: NormalizedFoodResult,
    grams: number,
  ) => void
}

const PROVIDER_FILTERS: ReadonlyArray<{
  id: FoodProviderId
  label: string
}> = [
  { id: 'usda_fdc', label: 'USDA FDC' },
  { id: 'open_food_facts', label: 'Open Food Facts' },
  { id: 'custom_food', label: 'Custom foods' },
  { id: 'recipe', label: 'Recipes' },
]

function toOptionalInput(value: number | null | undefined): string {
  return value === null || value === undefined ? '' : String(value)
}

function summarizePer100g(food: NormalizedFoodResult): string {
  const n = food.nutrientsPer100g
  if (!n) return 'Nutrition per 100g not stored'
  const parts: string[] = []
  if (n.caloriesKcal !== null) {
    parts.push(`${formatNutrientValue(n.caloriesKcal)} kcal`)
  }
  if (n.proteinG !== null) parts.push(`${formatNutrientValue(n.proteinG)}g P`)
  if (n.carbohydratesG !== null) {
    parts.push(`${formatNutrientValue(n.carbohydratesG)}g C`)
  }
  if (n.fatG !== null) parts.push(`${formatNutrientValue(n.fatG)}g F`)
  return parts.length > 0
    ? `${parts.join(' · ')} / 100g`
    : 'Nutrition per 100g not stored'
}

export default function FoodSearchPanel({
  meals,
  selectedDate,
  submitting,
  onAddFoodToMeal,
  onOpenCustomFood,
  onUseFoodInRecipe,
}: FoodSearchPanelProps) {
  const formId = useId()
  const [query, setQuery] = useState('')
  const [lang, setLang] = useState<'all' | 'en' | 'fr' | 'ar'>('all')
  const [selectedProviders, setSelectedProviders] = useState<FoodProviderId[]>(
    [],
  )

  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState('')
  const [hasSearched, setHasSearched] = useState(false)
  const [results, setResults] = useState<NormalizedFoodResult[]>([])
  const [providerReports, setProviderReports] = useState<
    ProviderExecutionReport[]
  >([])
  const [attributions, setAttributions] = useState<string[]>([])

  const [selectedFood, setSelectedFood] =
    useState<NormalizedFoodResult | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [gramsInput, setGramsInput] = useState('100')
  const [reviewFoodName, setReviewFoodName] = useState('')
  const [reviewCalories, setReviewCalories] = useState('')
  const [reviewProtein, setReviewProtein] = useState('')
  const [reviewCarbs, setReviewCarbs] = useState('')
  const [reviewFat, setReviewFat] = useState('')
  const [targetMealChoice, setTargetMealChoice] = useState<string>('')
  const [newMealType, setNewMealType] = useState<MealType>('lunch')
  const [addError, setAddError] = useState('')
  const [addDetails, setAddDetails] = useState<Record<string, string>>({})

  const syncReviewFields = (food: NormalizedFoodResult, grams: number) => {
    const scaled = scaleNutrientsForGrams(food, grams)
    setReviewFoodName(food.brand ? `${food.name} (${food.brand})` : food.name)
    setReviewCalories(toOptionalInput(scaled?.caloriesKcal))
    setReviewProtein(toOptionalInput(scaled?.proteinG))
    setReviewCarbs(toOptionalInput(scaled?.carbohydratesG))
    setReviewFat(toOptionalInput(scaled?.fatG))
  }

  const selectFood = async (food: NormalizedFoodResult) => {
    const defaultGrams = food.serving?.gramsPerServing ?? 100
    setSelectedFood(food)
    setGramsInput(String(defaultGrams))
    setAddError('')
    setAddDetails({})
    syncReviewFields(food, defaultGrams)

    if (meals.length > 0 && !targetMealChoice) {
      setTargetMealChoice(String(meals[0].id))
    }

    if (food.provider === 'usda_fdc' || food.provider === 'open_food_facts') {
      setLoadingDetail(true)
      try {
        const detail = await getFoodDetails(food.provider, food.sourceId)
        setSelectedFood(detail.food)
        const nextGrams = detail.food.serving?.gramsPerServing ?? defaultGrams
        setGramsInput(String(nextGrams))
        syncReviewFields(detail.food, nextGrams)
      } catch {
        // Keep the search summary record if optional detail refresh fails.
      } finally {
        setLoadingDetail(false)
      }
    }
  }

  const handleGramsChange = (nextRaw: string) => {
    setGramsInput(nextRaw)
    if (!selectedFood) return
    const parsed = Number(nextRaw)
    if (Number.isFinite(parsed) && parsed > 0) {
      const scaled = scaleNutrientsForGrams(selectedFood, parsed)
      if (scaled) {
        setReviewCalories(toOptionalInput(scaled.caloriesKcal))
        setReviewProtein(toOptionalInput(scaled.proteinG))
        setReviewCarbs(toOptionalInput(scaled.carbohydratesG))
        setReviewFat(toOptionalInput(scaled.fatG))
      }
    }
  }

  const toggleProvider = (providerId: FoodProviderId) => {
    setSelectedProviders((current) =>
      current.includes(providerId)
        ? current.filter((item) => item !== providerId)
        : [...current, providerId],
    )
  }

  const handleSearch = async (event: FormEvent) => {
    event.preventDefault()
    if (searching) return
    const trimmed = query.trim()
    setSearchError('')

    if (trimmed.length < 2) {
      setSearchError('Enter at least 2 characters or an 8–14 digit barcode.')
      return
    }

    setSearching(true)
    setHasSearched(true)
    setSelectedFood(null)

    try {
      if (/^\d{8,14}$/.test(trimmed)) {
        const response = await lookupFoodByBarcode(trimmed)
        setResults(response.food ? [response.food] : [])
        setProviderReports(response.providers)
        setAttributions(response.attributions)
        if (response.food) {
          void selectFood(response.food)
        }
      } else {
        const response = await searchFoods({
          q: trimmed,
          limit: 15,
          lang,
          providers:
            selectedProviders.length > 0 ? selectedProviders : undefined,
        })
        setResults(response.results)
        setProviderReports(response.providers)
        setAttributions(response.attributions)
      }
    } catch (requestError) {
      setResults([])
      setProviderReports([])
      setAttributions([])
      setSearchError(
        requestError instanceof Error
          ? requestError.message
          : 'Could not search foods.',
      )
    } finally {
      setSearching(false)
    }
  }

  const handleAddSelected = async (event: FormEvent) => {
    event.preventDefault()
    if (!selectedFood || submitting) return
    setAddError('')
    setAddDetails({})

    const validation = validateMealItemForm({
      foodName: reviewFoodName,
      quantity: gramsInput,
      unit: 'g',
      caloriesKcal: reviewCalories,
      proteinG: reviewProtein,
      carbohydratesG: reviewCarbs,
      fatG: reviewFat,
    })

    if (!validation.ok) {
      setAddDetails(validation.details)
      setAddError('Please correct the highlighted fields.')
      return
    }

    const effectiveChoice =
      targetMealChoice || (meals.length > 0 ? String(meals[0].id) : 'new')

    try {
      const target =
        effectiveChoice === 'new'
          ? { mealType: newMealType, consumedOn: selectedDate }
          : { mealId: Number(effectiveChoice) }

      await onAddFoodToMeal(target, {
        ...validation.value,
        nutritionSource: selectedFood.provider,
        sourceFoodId: selectedFood.sourceId,
      })
      setSelectedFood(null)
    } catch (requestError) {
      if (requestError instanceof NutritionApiError && requestError.details) {
        setAddDetails(requestError.details)
      }
      setAddError(
        requestError instanceof Error
          ? requestError.message
          : 'Could not add food to meal.',
      )
    }
  }

  return (
    <section className="dashboard-panel habit-manager">
      <div className="panel-heading">
        <div>
          <p>Global database</p>
          <h2>Search foods &amp; barcodes</h2>
        </div>
        <button
          className="dashboard-secondary-button"
          type="button"
          onClick={() => onOpenCustomFood(query.trim() || undefined)}
        >
          + Create custom food
        </button>
      </div>

      <form
        className="nutrition-search-form"
        onSubmit={(event) => void handleSearch(event)}
        noValidate
      >
        <div className="nutrition-search-bar">
          <div className="form-field">
            <label htmlFor={`${formId}-q`}>
              Food name, cuisine, brand, or barcode
            </label>
            <input
              id={`${formId}-q`}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="e.g., couscous, harira, sushi, avocado, or barcode 3017620422003"
              maxLength={100}
            />
          </div>
          <div className="form-field">
            <label htmlFor={`${formId}-lang`}>Language</label>
            <select
              id={`${formId}-lang`}
              value={lang}
              onChange={(event) =>
                setLang(event.target.value as 'all' | 'en' | 'fr' | 'ar')
              }
            >
              <option value="all">All languages</option>
              <option value="en">English</option>
              <option value="fr">French</option>
              <option value="ar">Arabic</option>
            </select>
          </div>
          <button
            className="dashboard-action"
            type="submit"
            disabled={searching}
          >
            {searching ? 'Searching…' : 'Search foods'}
          </button>
        </div>

        <div
          className="nutrition-provider-filters"
          aria-label="Filter food providers"
        >
          {PROVIDER_FILTERS.map((provider) => {
            const active = selectedProviders.includes(provider.id)
            return (
              <button
                key={provider.id}
                type="button"
                className={`nutrition-filter-chip${active ? ' is-active' : ''}`}
                aria-pressed={active}
                onClick={() => toggleProvider(provider.id)}
              >
                {provider.label}
              </button>
            )
          })}
        </div>
      </form>

      {searchError && (
        <p className="field-error nutrition-form-alert" role="alert">
          {searchError}
        </p>
      )}

      {providerReports.length > 0 && (
        <div
          className="nutrition-provider-status-row"
          aria-label="Provider search status"
        >
          {providerReports.map((report) => (
            <span
              key={report.provider}
              className={`nutrition-status-pill is-${report.status}`}
              title={report.message}
            >
              {report.label}:{' '}
              {report.status === 'ok'
                ? `${report.count}`
                : report.message ?? report.status}
            </span>
          ))}
        </div>
      )}

      {searching && (
        <div className="dashboard-loading compact-state" role="status">
          Searching global and personal food sources…
        </div>
      )}

      {!searching && hasSearched && !searchError && results.length === 0 && (
        <div className="dashboard-empty compact">
          <h3>No matching foods found</h3>
          <p>
            Try another language or spelling, or save this food manually so it
            is always available in your account.
          </p>
          <button
            className="dashboard-secondary-button"
            type="button"
            onClick={() => onOpenCustomFood(query.trim() || undefined)}
          >
            Create custom food “{query.trim()}”
          </button>
        </div>
      )}

      {!searching && results.length > 0 && (
        <div className="nutrition-search-workspace">
          <div className="nutrition-search-results" role="list">
            {results.map((food) => {
              const isSelected = selectedFood?.id === food.id
              return (
                <button
                  key={food.id}
                  type="button"
                  role="listitem"
                  className={`nutrition-result-card${
                    isSelected ? ' is-selected' : ''
                  }`}
                  onClick={() => void selectFood(food)}
                >
                  <div className="nutrition-result-top">
                    <strong>{food.name}</strong>
                    <span className="nutrition-source-badge">
                      {food.providerLabel}
                    </span>
                  </div>
                  <p className="nutrition-result-meta">
                    {[food.brand, food.category, food.barcode]
                      .filter(Boolean)
                      .join(' · ') || 'General food'}
                  </p>
                  <p className="nutrition-result-macros">
                    {summarizePer100g(food)}
                  </p>
                  <div className="nutrition-result-flags">
                    <span className={`trust-pill trust-${food.trustLevel}`}>
                      {getTrustBadgeLabel(food.trustLevel)}
                    </span>
                    {food.isIncomplete && (
                      <span className="trust-pill trust-incomplete">
                        Incomplete data
                      </span>
                    )}
                  </div>
                </button>
              )
            })}
          </div>

          {selectedFood && (
            <div className="nutrition-detail-drawer">
              <div className="nutrition-detail-header">
                <div>
                  <p className="nutrition-meal-date">
                    {selectedFood.providerLabel} ·{' '}
                    {getTrustBadgeLabel(selectedFood.trustLevel)}
                  </p>
                  <h3>{selectedFood.name}</h3>
                  {(selectedFood.brand ||
                    selectedFood.category ||
                    selectedFood.barcode) && (
                    <p className="nutrition-result-meta">
                      {[
                        selectedFood.brand,
                        selectedFood.category,
                        selectedFood.barcode
                          ? `Barcode: ${selectedFood.barcode}`
                          : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  )}
                </div>
                {selectedFood.imageUrl && (
                  <img
                    className="nutrition-detail-image"
                    src={selectedFood.imageUrl}
                    alt={selectedFood.name}
                  />
                )}
              </div>

              {loadingDetail && (
                <p className="nutrition-no-macros" role="status">
                  Loading full nutrient details…
                </p>
              )}

              {selectedFood.completenessNote && (
                <p className="nutrition-completeness-note">
                  {selectedFood.completenessNote}
                </p>
              )}

              {selectedFood.ingredients &&
                selectedFood.ingredients.length > 0 && (
                  <div className="nutrition-detail-ingredients">
                    <strong>
                      Ingredients ({selectedFood.ingredients.length})
                    </strong>
                    <ul>
                      {selectedFood.ingredients.map((ingredient) => (
                        <li key={ingredient.id}>
                          {ingredient.foodName} ({ingredient.quantityGrams}g)
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

              <form
                className="nutrition-item-form"
                onSubmit={(event) => void handleAddSelected(event)}
                noValidate
              >
                {addError && (
                  <p className="field-error nutrition-form-alert" role="alert">
                    {addError}
                  </p>
                )}

                <div className="nutrition-detail-quantity-row">
                  <div className="form-field">
                    <label htmlFor={`${formId}-grams`}>Quantity (grams)</label>
                    <input
                      id={`${formId}-grams`}
                      type="number"
                      min="0.1"
                      step="any"
                      value={gramsInput}
                      onChange={(event) =>
                        handleGramsChange(event.target.value)
                      }
                      aria-invalid={Boolean(addDetails.quantity)}
                    />
                    {addDetails.quantity && (
                      <p className="field-error">{addDetails.quantity}</p>
                    )}
                  </div>

                  <div className="nutrition-preset-buttons">
                    <button
                      className="dashboard-secondary-button"
                      type="button"
                      onClick={() => handleGramsChange('100')}
                    >
                      100g
                    </button>
                    {selectedFood.serving?.gramsPerServing && (
                      <button
                        className="dashboard-secondary-button"
                        type="button"
                        onClick={() =>
                          handleGramsChange(
                            String(selectedFood.serving!.gramsPerServing),
                          )
                        }
                      >
                        1 serving ({selectedFood.serving.gramsPerServing}g)
                      </button>
                    )}
                  </div>
                </div>

                <div className="form-field">
                  <label htmlFor={`${formId}-review-name`}>
                    Food name (editable before saving)
                  </label>
                  <input
                    id={`${formId}-review-name`}
                    value={reviewFoodName}
                    onChange={(event) => setReviewFoodName(event.target.value)}
                    maxLength={160}
                    aria-invalid={Boolean(addDetails.foodName)}
                  />
                  {addDetails.foodName && (
                    <p className="field-error">{addDetails.foodName}</p>
                  )}
                </div>

                <div className="nutrition-item-macro-row">
                  <div className="form-field">
                    <label htmlFor={`${formId}-kcal`}>Calories (kcal)</label>
                    <input
                      id={`${formId}-kcal`}
                      type="number"
                      min="0"
                      step="any"
                      value={reviewCalories}
                      onChange={(event) =>
                        setReviewCalories(event.target.value)
                      }
                      placeholder="Unknown"
                      aria-invalid={Boolean(addDetails.caloriesKcal)}
                    />
                    {addDetails.caloriesKcal && (
                      <p className="field-error">{addDetails.caloriesKcal}</p>
                    )}
                  </div>
                  <div className="form-field">
                    <label htmlFor={`${formId}-protein`}>Protein (g)</label>
                    <input
                      id={`${formId}-protein`}
                      type="number"
                      min="0"
                      step="any"
                      value={reviewProtein}
                      onChange={(event) => setReviewProtein(event.target.value)}
                      placeholder="Unknown"
                      aria-invalid={Boolean(addDetails.proteinG)}
                    />
                    {addDetails.proteinG && (
                      <p className="field-error">{addDetails.proteinG}</p>
                    )}
                  </div>
                  <div className="form-field">
                    <label htmlFor={`${formId}-carbs`}>Carbs (g)</label>
                    <input
                      id={`${formId}-carbs`}
                      type="number"
                      min="0"
                      step="any"
                      value={reviewCarbs}
                      onChange={(event) => setReviewCarbs(event.target.value)}
                      placeholder="Unknown"
                      aria-invalid={Boolean(addDetails.carbohydratesG)}
                    />
                    {addDetails.carbohydratesG && (
                      <p className="field-error">{addDetails.carbohydratesG}</p>
                    )}
                  </div>
                  <div className="form-field">
                    <label htmlFor={`${formId}-fat`}>Fat (g)</label>
                    <input
                      id={`${formId}-fat`}
                      type="number"
                      min="0"
                      step="any"
                      value={reviewFat}
                      onChange={(event) => setReviewFat(event.target.value)}
                      placeholder="Unknown"
                      aria-invalid={Boolean(addDetails.fatG)}
                    />
                    {addDetails.fatG && (
                      <p className="field-error">{addDetails.fatG}</p>
                    )}
                  </div>
                </div>

                <div className="nutrition-target-meal-row">
                  <div className="form-field">
                    <label htmlFor={`${formId}-target-meal`}>
                      Add to meal ({selectedDate})
                    </label>
                    <select
                      id={`${formId}-target-meal`}
                      value={
                        targetMealChoice ||
                        (meals.length > 0 ? String(meals[0].id) : 'new')
                      }
                      onChange={(event) =>
                        setTargetMealChoice(event.target.value)
                      }
                    >
                      {meals.map((meal) => (
                        <option key={meal.id} value={String(meal.id)}>
                          {getMealTypeLabel(meal.mealType)} ({meal.items.length}{' '}
                          items)
                        </option>
                      ))}
                      <option value="new">+ Create a new meal</option>
                    </select>
                  </div>

                  {(targetMealChoice === 'new' || meals.length === 0) && (
                    <div className="form-field">
                      <label htmlFor={`${formId}-new-meal-type`}>
                        New meal type
                      </label>
                      <select
                        id={`${formId}-new-meal-type`}
                        value={newMealType}
                        onChange={(event) =>
                          setNewMealType(event.target.value as MealType)
                        }
                      >
                        {MEAL_TYPE_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div className="nutrition-form-actions">
                  {onUseFoodInRecipe && selectedFood.provider !== 'recipe' && (
                    <button
                      className="dashboard-secondary-button"
                      type="button"
                      onClick={() => {
                        const parsed = Number(gramsInput)
                        onUseFoodInRecipe(
                          selectedFood,
                          Number.isFinite(parsed) && parsed > 0 ? parsed : 100,
                        )
                      }}
                    >
                      + Use as recipe ingredient
                    </button>
                  )}
                  <button
                    className="dashboard-action"
                    type="submit"
                    disabled={submitting}
                  >
                    {submitting ? 'Adding…' : 'Add food to meal'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {attributions.length > 0 && (
        <p className="nutrition-attribution-footer">
          Sources: {attributions.join(' · ')}
        </p>
      )}
    </section>
  )
}
