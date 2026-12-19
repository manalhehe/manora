import { useEffect, useState, type FormEvent } from 'react'
import CustomFoodsAndRecipesPanel from '../components/dashboard/CustomFoodsAndRecipesPanel'
import DashboardShell from '../components/dashboard/DashboardShell'
import FoodSearchPanel from '../components/dashboard/FoodSearchPanel'
import MealCard from '../components/dashboard/MealCard'
import {
  BoltIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  DropIcon,
  FlameIcon,
  NutritionIcon,
  WheatIcon,
} from '../components/Icons'
import {
  createCustomFood,
  createMeal,
  createMealItem,
  createRecipe,
  deleteCustomFood,
  deleteMeal,
  deleteMealItem,
  deleteRecipe,
  listCustomFoods,
  listMeals,
  listRecipes,
  NutritionApiError,
  updateCustomFood,
  updateMeal,
  updateMealItem,
  updateRecipe,
} from '../services/nutrition.service'
import type {
  CreateCustomFoodInput,
  CreateRecipeInput,
  CustomFood,
  Meal,
  MealItemInput,
  MealType,
  NormalizedFoodResult,
  Recipe,
  UpdateMealInput,
} from '../types/nutrition'
import {
  MEAL_TYPE_OPTIONS,
  computeMealsTotals,
  createEmptyRecipeIngredient,
  formatNutrientValue,
  isStrictDate,
  scaleNutrientsForGrams,
  shiftIsoDate,
  validateMealForm,
  type NutrientAggregate,
  type RecipeIngredientFormFields,
} from '../utils/nutrition'

function renderAggregateSummary(
  aggregate: NutrientAggregate,
  unit: string,
): { value: string; note: string } {
  if (aggregate.total === null) {
    return {
      value: '—',
      note:
        aggregate.itemCount === 0
          ? 'No food items logged'
          : 'No stored values yet',
    }
  }

  return {
    value: `${formatNutrientValue(aggregate.total)}${unit}`,
    note:
      aggregate.knownCount < aggregate.itemCount
        ? `from ${aggregate.knownCount} of ${aggregate.itemCount} items`
        : `from ${aggregate.itemCount} ${
            aggregate.itemCount === 1 ? 'item' : 'items'
          }`,
  }
}

export default function DashboardNutrition() {
  const [meals, setMeals] = useState<Meal[]>([])
  const [customFoods, setCustomFoods] = useState<CustomFood[]>([])
  const [recipes, setRecipes] = useState<Recipe[]>([])
  const [selectedDate, setSelectedDate] = useState('')
  const [todayDate, setTodayDate] = useState('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const [libraryTab, setLibraryTab] = useState<'custom' | 'recipes'>('custom')
  const [customFoodName, setCustomFoodName] = useState('')
  const [recipeIngredients, setRecipeIngredients] = useState<
    RecipeIngredientFormFields[]
  >([createEmptyRecipeIngredient()])

  const [mealType, setMealType] = useState<MealType>('breakfast')
  const [consumedOn, setConsumedOn] = useState('')
  const [notes, setNotes] = useState('')
  const [formError, setFormError] = useState('')
  const [formDetails, setFormDetails] = useState<Record<string, string>>({})

  const loadLibrary = async (query?: string) => {
    const [customResponse, recipesResponse] = await Promise.all([
      listCustomFoods(query),
      listRecipes(query),
    ])
    setCustomFoods(customResponse.customFoods)
    setRecipes(recipesResponse.recipes)
  }

  const loadMealsForDate = async (date?: string) => {
    setLoading(true)
    setError('')
    try {
      const response = await listMeals(date)
      setMeals(response.meals)
      setSelectedDate(response.date)
      if (!date) {
        setTodayDate(response.date)
      }
      setConsumedOn((current) => current || response.date)
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Could not load meals.',
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void (async () => {
      try {
        const [mealsResponse, customResponse, recipesResponse] =
          await Promise.all([listMeals(), listCustomFoods(), listRecipes()])
        setMeals(mealsResponse.meals)
        setSelectedDate(mealsResponse.date)
        setTodayDate(mealsResponse.date)
        setConsumedOn(mealsResponse.date)
        setCustomFoods(customResponse.customFoods)
        setRecipes(recipesResponse.recipes)
      } catch (requestError) {
        setError(
          requestError instanceof Error
            ? requestError.message
            : 'Could not load nutrition data.',
        )
      } finally {
        setLoading(false)
      }
    })()
  }, [])

  const handleDateSelect = (nextDate: string) => {
    setSelectedDate(nextDate)
    setConsumedOn(nextDate)
    if (isStrictDate(nextDate)) {
      void loadMealsForDate(nextDate)
    }
  }

  const handleCreateMeal = async (event: FormEvent) => {
    event.preventDefault()
    if (submitting) return
    setFormError('')
    setFormDetails({})

    const validation = validateMealForm({
      mealType,
      consumedOn,
      notes,
    })

    if (!validation.ok) {
      setFormDetails(validation.details)
      setFormError('Please correct the highlighted fields.')
      return
    }

    setSubmitting(true)
    try {
      const response = await createMeal(validation.value)
      setNotes('')
      const targetDate = response.meal.consumedOn
      setSelectedDate(targetDate)
      await loadMealsForDate(targetDate)
    } catch (requestError) {
      if (requestError instanceof NutritionApiError && requestError.details) {
        setFormDetails(requestError.details)
      }
      setFormError(
        requestError instanceof Error
          ? requestError.message
          : 'Could not create meal.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  const runMutation = async (
    action: () => Promise<unknown>,
    fallbackMessage: string,
    rethrowForInlineForm = false,
    reloadLibraryAfter = false,
  ) => {
    if (submitting) return
    setSubmitting(true)
    setError('')
    try {
      await action()
      await Promise.all([
        loadMealsForDate(
          isStrictDate(selectedDate) ? selectedDate : undefined,
        ),
        ...(reloadLibraryAfter ? [loadLibrary()] : []),
      ])
    } catch (requestError) {
      if (rethrowForInlineForm) {
        throw requestError
      }
      setError(
        requestError instanceof Error ? requestError.message : fallbackMessage,
      )
    } finally {
      setSubmitting(false)
    }
  }

  const handleUpdateMeal = (mealId: number, input: UpdateMealInput) =>
    runMutation(
      () => updateMeal(mealId, input),
      'Could not update meal.',
      true,
    )

  const handleDeleteMeal = (mealId: number) =>
    runMutation(() => deleteMeal(mealId), 'Could not delete meal.')

  const handleCreateItem = (mealId: number, input: MealItemInput) =>
    runMutation(
      () => createMealItem(mealId, input),
      'Could not add food item.',
      true,
    )

  const handleUpdateItem = (itemId: number, input: MealItemInput) =>
    runMutation(
      () => updateMealItem(itemId, input),
      'Could not update food item.',
      true,
    )

  const handleDeleteItem = (itemId: number) =>
    runMutation(() => deleteMealItem(itemId), 'Could not delete food item.')

  const handleAddFoodToMeal = (
    target: { mealId: number } | { mealType: MealType; consumedOn: string },
    item: MealItemInput,
  ) =>
    runMutation(
      async () => {
        let mealId: number
        if ('mealId' in target) {
          mealId = target.mealId
        } else {
          const created = await createMeal({
            mealType: target.mealType,
            consumedOn: target.consumedOn,
            notes: null,
          })
          mealId = created.meal.id
        }
        await createMealItem(mealId, item)
      },
      'Could not add food to meal.',
      true,
    )

  const handleCreateCustomFood = (input: CreateCustomFoodInput) =>
    runMutation(
      () => createCustomFood(input),
      'Could not save custom food.',
      true,
      true,
    )

  const handleUpdateCustomFood = (foodId: number, input: CreateCustomFoodInput) =>
    runMutation(
      () => updateCustomFood(foodId, input),
      'Could not update custom food.',
      true,
      true,
    )

  const handleDeleteCustomFood = (foodId: number) =>
    runMutation(
      () => deleteCustomFood(foodId),
      'Could not delete custom food.',
      false,
      true,
    )

  const handleCreateRecipe = (input: CreateRecipeInput) =>
    runMutation(
      () => createRecipe(input),
      'Could not save recipe.',
      true,
      true,
    )

  const handleUpdateRecipe = (recipeId: number, input: CreateRecipeInput) =>
    runMutation(
      () => updateRecipe(recipeId, input),
      'Could not update recipe.',
      true,
      true,
    )

  const handleDeleteRecipe = (recipeId: number) =>
    runMutation(
      () => deleteRecipe(recipeId),
      'Could not delete recipe.',
      false,
      true,
    )

  const handleSearchLibrary = async (query: string) => {
    setError('')
    try {
      await loadLibrary(query.trim() || undefined)
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : 'Could not filter personal food library.',
      )
    }
  }

  const handleUseFoodInRecipe = (
    food: NormalizedFoodResult,
    grams: number,
  ) => {
    const scaled = scaleNutrientsForGrams(food, grams)
    const source = food.provider === 'recipe' ? 'manual' : food.provider
    const nextIngredient: RecipeIngredientFormFields = {
      foodName: food.brand ? `${food.name} (${food.brand})` : food.name,
      quantityGrams: String(grams),
      nutritionSource: source,
      sourceFoodId: food.sourceId,
      caloriesKcal:
        scaled?.caloriesKcal !== null && scaled?.caloriesKcal !== undefined
          ? String(scaled.caloriesKcal)
          : '',
      proteinG:
        scaled?.proteinG !== null && scaled?.proteinG !== undefined
          ? String(scaled.proteinG)
          : '',
      carbohydratesG:
        scaled?.carbohydratesG !== null &&
        scaled?.carbohydratesG !== undefined
          ? String(scaled.carbohydratesG)
          : '',
      fatG:
        scaled?.fatG !== null && scaled?.fatG !== undefined
          ? String(scaled.fatG)
          : '',
    }

    setLibraryTab('recipes')
    setRecipeIngredients((current) => {
      if (
        current.length === 1 &&
        current[0].foodName.trim() === '' &&
        current[0].caloriesKcal === ''
      ) {
        return [nextIngredient]
      }
      return [...current, nextIngredient]
    })
  }

  const dailyTotals = computeMealsTotals(meals)
  const caloriesCard = renderAggregateSummary(dailyTotals.caloriesKcal, ' kcal')
  const proteinCard = renderAggregateSummary(dailyTotals.proteinG, 'g')
  const carbsCard = renderAggregateSummary(dailyTotals.carbohydratesG, 'g')
  const fatCard = renderAggregateSummary(dailyTotals.fatG, 'g')

  const dateLabel = isStrictDate(selectedDate)
    ? new Intl.DateTimeFormat(undefined, {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
      }).format(new Date(`${selectedDate}T12:00:00`))
    : 'Select a day'

  const macroProtein = dailyTotals.proteinG.total ?? 0
  const macroCarbs = dailyTotals.carbohydratesG.total ?? 0
  const macroFat = dailyTotals.fatG.total ?? 0
  const macroTotalGrams = macroProtein + macroCarbs + macroFat
  const hasMacroDistribution = macroTotalGrams > 0

  return (
    <DashboardShell>
      <header className="dashboard-heading nutrition-heading">
        <div>
          <p className="dashboard-eyebrow">NOURISHMENT</p>
          <h1>Nutrition</h1>
          <p className="nutrition-date-caption">{dateLabel}</p>
        </div>

        <div className="nutrition-date-controls" aria-label="Meal date navigation">
          <button
            className="dashboard-secondary-button"
            type="button"
            onClick={() => handleDateSelect(shiftIsoDate(selectedDate, -1))}
            disabled={!isStrictDate(selectedDate) || loading}
          >
            <ChevronLeftIcon />
            Prev
          </button>
          <input
            aria-label="Filter meals by date"
            type="date"
            value={selectedDate}
            onChange={(event) => handleDateSelect(event.target.value)}
          />
          <button
            className="dashboard-secondary-button"
            type="button"
            onClick={() => handleDateSelect(shiftIsoDate(selectedDate, 1))}
            disabled={!isStrictDate(selectedDate) || loading}
          >
            Next
            <ChevronRightIcon />
          </button>
          {todayDate && selectedDate !== todayDate && (
            <button
              className="dashboard-secondary-button"
              type="button"
              onClick={() => handleDateSelect(todayDate)}
              disabled={loading}
            >
              Today
            </button>
          )}
        </div>
      </header>

      {error && (
        <section className="dashboard-error" role="alert">
          <p>{error}</p>
          <button
            type="button"
            onClick={() =>
              void loadMealsForDate(
                isStrictDate(selectedDate) ? selectedDate : undefined,
              )
            }
          >
            Reload meals
          </button>
        </section>
      )}

      <section
        className="dashboard-stats nutrition-stats"
        aria-label="Daily stored nutritional totals"
      >
        <article className="dashboard-stat-card accent-amber">
          <div className="stat-card-top">
            <span>Calories</span>
            <span className="stat-icon-badge" aria-hidden="true">
              <FlameIcon />
            </span>
          </div>
          <div>
            <strong>{caloriesCard.value}</strong>
            <p>{caloriesCard.note}</p>
          </div>
        </article>
        <article className="dashboard-stat-card accent-sage">
          <div className="stat-card-top">
            <span>Protein</span>
            <span className="stat-icon-badge" aria-hidden="true">
              <BoltIcon />
            </span>
          </div>
          <div>
            <strong>{proteinCard.value}</strong>
            <p>{proteinCard.note}</p>
          </div>
        </article>
        <article className="dashboard-stat-card accent-amber">
          <div className="stat-card-top">
            <span>Carbs</span>
            <span className="stat-icon-badge" aria-hidden="true">
              <WheatIcon />
            </span>
          </div>
          <div>
            <strong>{carbsCard.value}</strong>
            <p>{carbsCard.note}</p>
          </div>
        </article>
        <article className="dashboard-stat-card accent-terracotta">
          <div className="stat-card-top">
            <span>Fat</span>
            <span className="stat-icon-badge" aria-hidden="true">
              <DropIcon />
            </span>
          </div>
          <div>
            <strong>{fatCard.value}</strong>
            <p>{fatCard.note}</p>
          </div>
        </article>
      </section>

      {hasMacroDistribution && (
        <section className="nutrition-macro-bar-card" aria-label="Stored macro distribution">
          <div className="nutrition-macro-bar-head">
            <span>Stored macro balance (by gram weight)</span>
            <div className="nutrition-macro-bar-legend">
              <span>
                <i style={{ background: '#6d52ba' }} />
                Protein {Math.round((macroProtein / macroTotalGrams) * 100)}%
              </span>
              <span>
                <i style={{ background: '#b85d83' }} />
                Carbs {Math.round((macroCarbs / macroTotalGrams) * 100)}%
              </span>
              <span>
                <i style={{ background: '#4f88bd' }} />
                Fat {Math.round((macroFat / macroTotalGrams) * 100)}%
              </span>
            </div>
          </div>
          <div className="nutrition-macro-track">
            {macroProtein > 0 && (
              <div
                className="nutrition-macro-seg-protein"
                style={{ width: `${(macroProtein / macroTotalGrams) * 100}%` }}
              />
            )}
            {macroCarbs > 0 && (
              <div
                className="nutrition-macro-seg-carbs"
                style={{ width: `${(macroCarbs / macroTotalGrams) * 100}%` }}
              />
            )}
            {macroFat > 0 && (
              <div
                className="nutrition-macro-seg-fat"
                style={{ width: `${(macroFat / macroTotalGrams) * 100}%` }}
              />
            )}
          </div>
        </section>
      )}

      <FoodSearchPanel
        meals={meals}
        selectedDate={selectedDate}
        submitting={submitting}
        onAddFoodToMeal={handleAddFoodToMeal}
        onOpenCustomFood={(prefillName) => {
          setLibraryTab('custom')
          if (prefillName) setCustomFoodName(prefillName)
        }}
        onUseFoodInRecipe={handleUseFoodInRecipe}
      />

      <CustomFoodsAndRecipesPanel
        activeTab={libraryTab}
        onTabChange={setLibraryTab}
        customFoodName={customFoodName}
        onCustomFoodNameChange={setCustomFoodName}
        recipeIngredients={recipeIngredients}
        onRecipeIngredientsChange={setRecipeIngredients}
        customFoods={customFoods}
        recipes={recipes}
        meals={meals}
        selectedDate={selectedDate}
        submitting={submitting}
        onCreateCustomFood={handleCreateCustomFood}
        onUpdateCustomFood={handleUpdateCustomFood}
        onDeleteCustomFood={handleDeleteCustomFood}
        onCreateRecipe={handleCreateRecipe}
        onUpdateRecipe={handleUpdateRecipe}
        onDeleteRecipe={handleDeleteRecipe}
        onSearchLibrary={handleSearchLibrary}
        onLogToMeal={handleAddFoodToMeal}
      />

      <section className="dashboard-panel habit-manager">
        <div className="panel-heading">
          <div>
            <p>Log a meal</p>
            <h2>Create a meal</h2>
          </div>
        </div>
        <form
          className="nutrition-create-meal-form"
          onSubmit={(event) => void handleCreateMeal(event)}
          noValidate
        >
          {formError && (
            <p className="field-error nutrition-form-alert" role="alert">
              {formError}
            </p>
          )}
          <div className="nutrition-meal-form-grid">
            <div className="form-field">
              <label htmlFor="nutrition-meal-type">Meal</label>
              <select
                id="nutrition-meal-type"
                value={mealType}
                onChange={(event) =>
                  setMealType(event.target.value as MealType)
                }
                aria-invalid={Boolean(formDetails.mealType)}
              >
                {MEAL_TYPE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              {formDetails.mealType && (
                <p className="field-error">{formDetails.mealType}</p>
              )}
            </div>
            <div className="form-field">
              <label htmlFor="nutrition-meal-date">Date</label>
              <input
                id="nutrition-meal-date"
                type="date"
                value={consumedOn}
                onChange={(event) => setConsumedOn(event.target.value)}
                aria-invalid={Boolean(formDetails.consumedOn)}
              />
              {formDetails.consumedOn && (
                <p className="field-error">{formDetails.consumedOn}</p>
              )}
            </div>
            <div className="form-field">
              <label htmlFor="nutrition-meal-notes">Notes (optional)</label>
              <input
                id="nutrition-meal-notes"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="e.g., Homemade breakfast"
                maxLength={500}
                aria-invalid={Boolean(formDetails.notes)}
              />
              {formDetails.notes && (
                <p className="field-error">{formDetails.notes}</p>
              )}
            </div>
            <button
              className="dashboard-action"
              type="submit"
              disabled={submitting}
            >
              {submitting ? 'Saving…' : 'Add meal'}
            </button>
          </div>
        </form>
      </section>

      {loading ? (
        <section className="dashboard-loading" role="status">
          <span className="loading-mark" aria-hidden="true" />
          Loading meals…
        </section>
      ) : meals.length === 0 ? (
        <section className="dashboard-panel">
          <div className="dashboard-empty">
            <span aria-hidden="true">
              <NutritionIcon />
            </span>
            <h3>No meals logged for {selectedDate || 'this day'}</h3>
            <p>
              Search global foods above, log a custom food or recipe, or create a
              meal manually.
            </p>
          </div>
        </section>
      ) : (
        <section className="nutrition-meals-stack" aria-label="Meals list">
          {meals.map((meal) => (
            <MealCard
              key={meal.id}
              meal={meal}
              submitting={submitting}
              onUpdateMeal={handleUpdateMeal}
              onDeleteMeal={handleDeleteMeal}
              onCreateItem={handleCreateItem}
              onUpdateItem={handleUpdateItem}
              onDeleteItem={handleDeleteItem}
            />
          ))}
        </section>
      )}
    </DashboardShell>
  )
}
