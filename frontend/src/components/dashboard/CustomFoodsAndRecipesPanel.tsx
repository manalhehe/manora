import { useId, useState, type FormEvent } from 'react'
import { NutritionApiError } from '../../services/nutrition.service'
import type {
  CreateCustomFoodInput,
  CreateRecipeInput,
  CustomFood,
  Meal,
  MealItemInput,
  MealType,
  Recipe,
} from '../../types/nutrition'
import {
  MEAL_TYPE_OPTIONS,
  computeRecipeDraftTotals,
  createEmptyRecipeIngredient,
  formatNutrientValue,
  getMealTypeLabel,
  validateCustomFoodForm,
  validateRecipeForm,
  type RecipeIngredientFormFields,
} from '../../utils/nutrition'

interface CustomFoodsAndRecipesPanelProps {
  activeTab: 'custom' | 'recipes'
  onTabChange: (tab: 'custom' | 'recipes') => void
  customFoodName: string
  onCustomFoodNameChange: (name: string) => void
  recipeIngredients: RecipeIngredientFormFields[]
  onRecipeIngredientsChange: (
    updater: (
      current: RecipeIngredientFormFields[],
    ) => RecipeIngredientFormFields[],
  ) => void
  customFoods: CustomFood[]
  recipes: Recipe[]
  meals: Meal[]
  selectedDate: string
  submitting: boolean
  onCreateCustomFood: (input: CreateCustomFoodInput) => Promise<void>
  onDeleteCustomFood: (foodId: number) => Promise<void>
  onCreateRecipe: (input: CreateRecipeInput) => Promise<void>
  onDeleteRecipe: (recipeId: number) => Promise<void>
  onLogToMeal: (
    target: { mealId: number } | { mealType: MealType; consumedOn: string },
    item: MealItemInput,
  ) => Promise<void>
}

export default function CustomFoodsAndRecipesPanel({
  activeTab,
  onTabChange,
  customFoodName,
  onCustomFoodNameChange,
  recipeIngredients,
  onRecipeIngredientsChange,
  customFoods,
  recipes,
  meals,
  selectedDate,
  submitting,
  onCreateCustomFood,
  onDeleteCustomFood,
  onCreateRecipe,
  onDeleteRecipe,
  onLogToMeal,
}: CustomFoodsAndRecipesPanelProps) {
  const formId = useId()

  const [brand, setBrand] = useState('')
  const [category, setCategory] = useState('')
  const [barcode, setBarcode] = useState('')
  const [basisQuantityG, setBasisQuantityG] = useState('100')
  const [servingSize, setServingSize] = useState('')
  const [servingUnit, setServingUnit] = useState('')
  const [caloriesKcal, setCaloriesKcal] = useState('')
  const [proteinG, setProteinG] = useState('')
  const [carbohydratesG, setCarbohydratesG] = useState('')
  const [fatG, setFatG] = useState('')
  const [foodNotes, setFoodNotes] = useState('')
  const [foodError, setFoodError] = useState('')
  const [foodDetails, setFoodDetails] = useState<Record<string, string>>({})

  const [recipeName, setRecipeName] = useState('')
  const [recipeCategory, setRecipeCategory] = useState('')
  const [recipeServings, setRecipeServings] = useState('2')
  const [recipeNotes, setRecipeNotes] = useState('')
  const [recipeError, setRecipeError] = useState('')
  const [recipeDetails, setRecipeDetails] = useState<Record<string, string>>(
    {},
  )

  const [targetMealChoice, setTargetMealChoice] = useState('')
  const [newMealType, setNewMealType] = useState<MealType>('lunch')

  const handleCreateCustomFood = async (event: FormEvent) => {
    event.preventDefault()
    if (submitting) return
    setFoodError('')
    setFoodDetails({})

    const validation = validateCustomFoodForm({
      name: customFoodName,
      brand,
      category,
      barcode,
      basisQuantityG,
      servingSize,
      servingUnit,
      caloriesKcal,
      proteinG,
      carbohydratesG,
      fatG,
      notes: foodNotes,
    })

    if (!validation.ok) {
      setFoodDetails(validation.details)
      setFoodError('Please correct the highlighted fields.')
      return
    }

    try {
      await onCreateCustomFood(validation.value)
      onCustomFoodNameChange('')
      setBrand('')
      setCategory('')
      setBarcode('')
      setBasisQuantityG('100')
      setServingSize('')
      setServingUnit('')
      setCaloriesKcal('')
      setProteinG('')
      setCarbohydratesG('')
      setFatG('')
      setFoodNotes('')
    } catch (requestError) {
      if (requestError instanceof NutritionApiError && requestError.details) {
        setFoodDetails(requestError.details)
      }
      setFoodError(
        requestError instanceof Error
          ? requestError.message
          : 'Could not save custom food.',
      )
    }
  }

  const handleCreateRecipe = async (event: FormEvent) => {
    event.preventDefault()
    if (submitting) return
    setRecipeError('')
    setRecipeDetails({})

    const validation = validateRecipeForm({
      name: recipeName,
      category: recipeCategory,
      servings: recipeServings,
      notes: recipeNotes,
      ingredients: recipeIngredients,
    })

    if (!validation.ok) {
      setRecipeDetails(validation.details)
      setRecipeError('Please correct the highlighted fields.')
      return
    }

    try {
      await onCreateRecipe(validation.value)
      setRecipeName('')
      setRecipeCategory('')
      setRecipeServings('2')
      setRecipeNotes('')
      onRecipeIngredientsChange(() => [createEmptyRecipeIngredient()])
    } catch (requestError) {
      if (requestError instanceof NutritionApiError && requestError.details) {
        setRecipeDetails(requestError.details)
      }
      setRecipeError(
        requestError instanceof Error
          ? requestError.message
          : 'Could not save recipe.',
      )
    }
  }

  const updateIngredient = (
    index: number,
    patch: Partial<RecipeIngredientFormFields>,
  ) => {
    onRecipeIngredientsChange((current) =>
      current.map((item, idx) => (idx === index ? { ...item, ...patch } : item)),
    )
  }

  const getMealTarget = ():
    | { mealId: number }
    | { mealType: MealType; consumedOn: string } => {
    const choice =
      targetMealChoice || (meals.length > 0 ? String(meals[0].id) : 'new')
    if (choice === 'new') {
      return { mealType: newMealType, consumedOn: selectedDate }
    }
    return { mealId: Number(choice) }
  }

  const draftPreview = computeRecipeDraftTotals(
    recipeIngredients.map((entry) => ({
      foodName: entry.foodName,
      quantityGrams:
        Number(entry.quantityGrams) > 0 ? Number(entry.quantityGrams) : 0,
      nutritionSource: entry.nutritionSource,
      sourceFoodId: entry.sourceFoodId,
      caloriesKcal:
        entry.caloriesKcal.trim() !== '' &&
        Number.isFinite(Number(entry.caloriesKcal))
          ? Number(entry.caloriesKcal)
          : null,
      proteinG:
        entry.proteinG.trim() !== '' && Number.isFinite(Number(entry.proteinG))
          ? Number(entry.proteinG)
          : null,
      carbohydratesG:
        entry.carbohydratesG.trim() !== '' &&
        Number.isFinite(Number(entry.carbohydratesG))
          ? Number(entry.carbohydratesG)
          : null,
      fatG:
        entry.fatG.trim() !== '' && Number.isFinite(Number(entry.fatG))
          ? Number(entry.fatG)
          : null,
    })),
    Number(recipeServings) > 0 ? Number(recipeServings) : 1,
  )

  return (
    <section className="dashboard-panel habit-manager">
      <div className="panel-heading">
        <div>
          <p>Personal library</p>
          <h2>Custom foods &amp; homemade recipes</h2>
        </div>
        <div className="nutrition-tab-group" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'custom'}
            className={`nutrition-filter-chip${
              activeTab === 'custom' ? ' is-active' : ''
            }`}
            onClick={() => onTabChange('custom')}
          >
            Custom foods ({customFoods.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'recipes'}
            className={`nutrition-filter-chip${
              activeTab === 'recipes' ? ' is-active' : ''
            }`}
            onClick={() => onTabChange('recipes')}
          >
            Recipes ({recipes.length})
          </button>
        </div>
      </div>

      <div className="nutrition-target-meal-row library-target-row">
        <div className="form-field">
          <label htmlFor={`${formId}-library-meal`}>
            Quick-log destination ({selectedDate})
          </label>
          <select
            id={`${formId}-library-meal`}
            value={
              targetMealChoice ||
              (meals.length > 0 ? String(meals[0].id) : 'new')
            }
            onChange={(event) => setTargetMealChoice(event.target.value)}
          >
            {meals.map((meal) => (
              <option key={meal.id} value={String(meal.id)}>
                {getMealTypeLabel(meal.mealType)} ({meal.items.length} items)
              </option>
            ))}
            <option value="new">+ Create a new meal</option>
          </select>
        </div>
        {(targetMealChoice === 'new' || meals.length === 0) && (
          <div className="form-field">
            <label htmlFor={`${formId}-library-new-meal`}>New meal type</label>
            <select
              id={`${formId}-library-new-meal`}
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

      {activeTab === 'custom' ? (
        <div className="nutrition-library-grid">
          <form
            className="nutrition-item-form"
            onSubmit={(event) => void handleCreateCustomFood(event)}
            noValidate
          >
            <h3>Save a custom food</h3>
            {foodError && (
              <p className="field-error nutrition-form-alert" role="alert">
                {foodError}
              </p>
            )}

            <div className="nutrition-item-primary-row">
              <div className="form-field">
                <label htmlFor={`${formId}-cf-name`}>Food name</label>
                <input
                  id={`${formId}-cf-name`}
                  value={customFoodName}
                  onChange={(event) =>
                    onCustomFoodNameChange(event.target.value)
                  }
                  placeholder="e.g., Homemade harira"
                  maxLength={160}
                  aria-invalid={Boolean(foodDetails.name)}
                />
                {foodDetails.name && (
                  <p className="field-error">{foodDetails.name}</p>
                )}
              </div>
              <div className="form-field">
                <label htmlFor={`${formId}-cf-brand`}>Brand (optional)</label>
                <input
                  id={`${formId}-cf-brand`}
                  value={brand}
                  onChange={(event) => setBrand(event.target.value)}
                  maxLength={120}
                />
              </div>
              <div className="form-field">
                <label htmlFor={`${formId}-cf-cat`}>Category (optional)</label>
                <input
                  id={`${formId}-cf-cat`}
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                  placeholder="e.g., Moroccan soup"
                  maxLength={120}
                />
              </div>
            </div>

            <div className="nutrition-item-primary-row">
              <div className="form-field">
                <label htmlFor={`${formId}-cf-basis`}>
                  Nutrition basis (g)
                </label>
                <input
                  id={`${formId}-cf-basis`}
                  type="number"
                  min="1"
                  step="any"
                  value={basisQuantityG}
                  onChange={(event) => setBasisQuantityG(event.target.value)}
                  aria-invalid={Boolean(foodDetails.basisQuantityG)}
                />
                {foodDetails.basisQuantityG && (
                  <p className="field-error">{foodDetails.basisQuantityG}</p>
                )}
              </div>
              <div className="form-field">
                <label htmlFor={`${formId}-cf-serving-size`}>
                  Serving size (optional)
                </label>
                <input
                  id={`${formId}-cf-serving-size`}
                  type="number"
                  min="0.1"
                  step="any"
                  value={servingSize}
                  onChange={(event) => setServingSize(event.target.value)}
                  placeholder="e.g., 250"
                />
              </div>
              <div className="form-field">
                <label htmlFor={`${formId}-cf-serving-unit`}>
                  Serving unit (optional)
                </label>
                <input
                  id={`${formId}-cf-serving-unit`}
                  value={servingUnit}
                  onChange={(event) => setServingUnit(event.target.value)}
                  placeholder="e.g., g or bowl"
                />
              </div>
            </div>

            <div className="nutrition-item-macro-row">
              <div className="form-field">
                <label htmlFor={`${formId}-cf-kcal`}>Calories (kcal)</label>
                <input
                  id={`${formId}-cf-kcal`}
                  type="number"
                  min="0"
                  step="any"
                  value={caloriesKcal}
                  onChange={(event) => setCaloriesKcal(event.target.value)}
                  placeholder="Blank if unknown"
                />
              </div>
              <div className="form-field">
                <label htmlFor={`${formId}-cf-pro`}>Protein (g)</label>
                <input
                  id={`${formId}-cf-pro`}
                  type="number"
                  min="0"
                  step="any"
                  value={proteinG}
                  onChange={(event) => setProteinG(event.target.value)}
                  placeholder="—"
                />
              </div>
              <div className="form-field">
                <label htmlFor={`${formId}-cf-carb`}>Carbs (g)</label>
                <input
                  id={`${formId}-cf-carb`}
                  type="number"
                  min="0"
                  step="any"
                  value={carbohydratesG}
                  onChange={(event) => setCarbohydratesG(event.target.value)}
                  placeholder="—"
                />
              </div>
              <div className="form-field">
                <label htmlFor={`${formId}-cf-fat`}>Fat (g)</label>
                <input
                  id={`${formId}-cf-fat`}
                  type="number"
                  min="0"
                  step="any"
                  value={fatG}
                  onChange={(event) => setFatG(event.target.value)}
                  placeholder="—"
                />
              </div>
            </div>

            <div className="nutrition-item-primary-row">
              <div className="form-field">
                <label htmlFor={`${formId}-cf-barcode`}>
                  Barcode (optional)
                </label>
                <input
                  id={`${formId}-cf-barcode`}
                  value={barcode}
                  onChange={(event) => setBarcode(event.target.value)}
                  placeholder="8–14 digits"
                  aria-invalid={Boolean(foodDetails.barcode)}
                />
                {foodDetails.barcode && (
                  <p className="field-error">{foodDetails.barcode}</p>
                )}
              </div>
              <div className="form-field">
                <label htmlFor={`${formId}-cf-notes`}>Notes (optional)</label>
                <input
                  id={`${formId}-cf-notes`}
                  value={foodNotes}
                  onChange={(event) => setFoodNotes(event.target.value)}
                  maxLength={500}
                />
              </div>
              <div className="nutrition-form-actions">
                <button
                  className="dashboard-action"
                  type="submit"
                  disabled={submitting}
                >
                  {submitting ? 'Saving…' : 'Save custom food'}
                </button>
              </div>
            </div>
          </form>

          <div className="nutrition-library-list">
            {customFoods.length === 0 ? (
              <div className="dashboard-empty compact">
                <h3>No custom foods yet</h3>
                <p>Save regional dishes, staples, or personal items above.</p>
              </div>
            ) : (
              customFoods.map((food) => (
                <article className="nutrition-library-card" key={food.id}>
                  <div>
                    <strong>
                      {food.name}
                      {food.brand ? ` (${food.brand})` : ''}
                    </strong>
                    <small>
                      Basis: {food.basisQuantityG}g ·{' '}
                      {food.caloriesKcal !== null
                        ? `${formatNutrientValue(food.caloriesKcal)} kcal`
                        : 'Calories unknown'}
                      {food.category ? ` · ${food.category}` : ''}
                    </small>
                  </div>
                  <div className="nutrition-item-buttons">
                    <button
                      className="dashboard-secondary-button"
                      type="button"
                      disabled={submitting}
                      onClick={() =>
                        void onLogToMeal(getMealTarget(), {
                          foodName: food.name,
                          quantity: food.basisQuantityG,
                          unit: 'g',
                          caloriesKcal: food.caloriesKcal,
                          proteinG: food.proteinG,
                          carbohydratesG: food.carbohydratesG,
                          fatG: food.fatG,
                          nutritionSource: 'custom_food',
                          sourceFoodId: String(food.id),
                        })
                      }
                    >
                      Log {food.basisQuantityG}g
                    </button>
                    <button
                      className="dashboard-text-button"
                      type="button"
                      disabled={submitting}
                      onClick={() => void onDeleteCustomFood(food.id)}
                    >
                      Delete
                    </button>
                  </div>
                </article>
              ))
            )}
          </div>
        </div>
      ) : (
        <div className="nutrition-library-grid">
          <form
            className="nutrition-item-form"
            onSubmit={(event) => void handleCreateRecipe(event)}
            noValidate
          >
            <h3>Build a homemade recipe or composite meal</h3>
            {recipeError && (
              <p className="field-error nutrition-form-alert" role="alert">
                {recipeError}
              </p>
            )}

            <div className="nutrition-item-primary-row">
              <div className="form-field">
                <label htmlFor={`${formId}-rec-name`}>Recipe name</label>
                <input
                  id={`${formId}-rec-name`}
                  value={recipeName}
                  onChange={(event) => setRecipeName(event.target.value)}
                  placeholder="e.g., Chicken tagine with olives"
                  maxLength={160}
                  aria-invalid={Boolean(recipeDetails.name)}
                />
                {recipeDetails.name && (
                  <p className="field-error">{recipeDetails.name}</p>
                )}
              </div>
              <div className="form-field">
                <label htmlFor={`${formId}-rec-cat`}>Category (optional)</label>
                <input
                  id={`${formId}-rec-cat`}
                  value={recipeCategory}
                  onChange={(event) => setRecipeCategory(event.target.value)}
                  placeholder="e.g., Homemade dinner"
                  maxLength={120}
                />
              </div>
              <div className="form-field">
                <label htmlFor={`${formId}-rec-servings`}>Servings</label>
                <input
                  id={`${formId}-rec-servings`}
                  type="number"
                  min="0.1"
                  step="any"
                  value={recipeServings}
                  onChange={(event) => setRecipeServings(event.target.value)}
                  aria-invalid={Boolean(recipeDetails.servings)}
                />
                {recipeDetails.servings && (
                  <p className="field-error">{recipeDetails.servings}</p>
                )}
              </div>
            </div>

            <div className="nutrition-recipe-ingredients">
              <div className="nutrition-recipe-ingredients-head">
                <strong>Ingredients</strong>
                <button
                  className="dashboard-secondary-button"
                  type="button"
                  onClick={() =>
                    onRecipeIngredientsChange((current) => [
                      ...current,
                      createEmptyRecipeIngredient(),
                    ])
                  }
                >
                  + Add ingredient
                </button>
              </div>

              {recipeIngredients.map((ingredient, index) => (
                <div className="nutrition-ingredient-row" key={index}>
                  <div className="nutrition-item-primary-row">
                    <div className="form-field">
                      <label htmlFor={`${formId}-ing-name-${index}`}>
                        Ingredient
                      </label>
                      <input
                        id={`${formId}-ing-name-${index}`}
                        value={ingredient.foodName}
                        onChange={(event) =>
                          updateIngredient(index, {
                            foodName: event.target.value,
                          })
                        }
                        placeholder="e.g., Semolina couscous"
                        aria-invalid={Boolean(
                          recipeDetails[`ingredients.${index}.foodName`],
                        )}
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor={`${formId}-ing-grams-${index}`}>
                        Grams
                      </label>
                      <input
                        id={`${formId}-ing-grams-${index}`}
                        type="number"
                        min="0.1"
                        step="any"
                        value={ingredient.quantityGrams}
                        onChange={(event) =>
                          updateIngredient(index, {
                            quantityGrams: event.target.value,
                          })
                        }
                        aria-invalid={Boolean(
                          recipeDetails[`ingredients.${index}.quantityGrams`],
                        )}
                      />
                    </div>
                    <div className="nutrition-form-actions">
                      {recipeIngredients.length > 1 && (
                        <button
                          className="dashboard-text-button"
                          type="button"
                          onClick={() =>
                            onRecipeIngredientsChange((current) =>
                              current.filter((_, idx) => idx !== index),
                            )
                          }
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="nutrition-item-macro-row">
                    <div className="form-field">
                      <label htmlFor={`${formId}-ing-kcal-${index}`}>
                        Calories (for grams)
                      </label>
                      <input
                        id={`${formId}-ing-kcal-${index}`}
                        type="number"
                        min="0"
                        step="any"
                        value={ingredient.caloriesKcal}
                        onChange={(event) =>
                          updateIngredient(index, {
                            caloriesKcal: event.target.value,
                          })
                        }
                        placeholder="Blank if unknown"
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor={`${formId}-ing-pro-${index}`}>
                        Protein (g)
                      </label>
                      <input
                        id={`${formId}-ing-pro-${index}`}
                        type="number"
                        min="0"
                        step="any"
                        value={ingredient.proteinG}
                        onChange={(event) =>
                          updateIngredient(index, {
                            proteinG: event.target.value,
                          })
                        }
                        placeholder="—"
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor={`${formId}-ing-carb-${index}`}>
                        Carbs (g)
                      </label>
                      <input
                        id={`${formId}-ing-carb-${index}`}
                        type="number"
                        min="0"
                        step="any"
                        value={ingredient.carbohydratesG}
                        onChange={(event) =>
                          updateIngredient(index, {
                            carbohydratesG: event.target.value,
                          })
                        }
                        placeholder="—"
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor={`${formId}-ing-fat-${index}`}>
                        Fat (g)
                      </label>
                      <input
                        id={`${formId}-ing-fat-${index}`}
                        type="number"
                        min="0"
                        step="any"
                        value={ingredient.fatG}
                        onChange={(event) =>
                          updateIngredient(index, { fatG: event.target.value })
                        }
                        placeholder="—"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="nutrition-recipe-preview">
              <strong>
                Calculated preview ({draftPreview.totalWeightGrams}g total):{' '}
                {draftPreview.caloriesKcal.perServing !== null
                  ? `${formatNutrientValue(draftPreview.caloriesKcal.perServing)} kcal / serving`
                  : 'Calories unknown'}
              </strong>
              {draftPreview.isIncomplete && (
                <span>
                  Incomplete estimate: missing ingredient values stay blank.
                </span>
              )}
            </div>

            <div className="nutrition-item-primary-row">
              <div className="form-field">
                <label htmlFor={`${formId}-rec-notes`}>Notes (optional)</label>
                <input
                  id={`${formId}-rec-notes`}
                  value={recipeNotes}
                  onChange={(event) => setRecipeNotes(event.target.value)}
                  maxLength={500}
                />
              </div>
              <div className="nutrition-form-actions">
                <button
                  className="dashboard-action"
                  type="submit"
                  disabled={submitting}
                >
                  {submitting ? 'Saving…' : 'Save recipe'}
                </button>
              </div>
            </div>
          </form>

          <div className="nutrition-library-list">
            {recipes.length === 0 ? (
              <div className="dashboard-empty compact">
                <h3>No saved recipes yet</h3>
                <p>
                  Build a composite dish with real ingredients above or from
                  search results.
                </p>
              </div>
            ) : (
              recipes.map((recipe) => (
                <article className="nutrition-library-card" key={recipe.id}>
                  <div>
                    <strong>{recipe.name}</strong>
                    <small>
                      {recipe.ingredients.length} ingredients ·{' '}
                      {recipe.totals.totalWeightGrams}g · {recipe.servings}{' '}
                      servings ·{' '}
                      {recipe.totals.caloriesKcal.perServing !== null
                        ? `${formatNutrientValue(
                            recipe.totals.caloriesKcal.perServing,
                          )} kcal/serving`
                        : 'Calories unknown'}
                      {recipe.totals.isIncomplete ? ' · Incomplete estimate' : ''}
                    </small>
                  </div>
                  <div className="nutrition-item-buttons">
                    <button
                      className="dashboard-secondary-button"
                      type="button"
                      disabled={submitting}
                      onClick={() =>
                        void onLogToMeal(getMealTarget(), {
                          foodName: `${recipe.name} (1 serving)`,
                          quantity:
                            recipe.totals.totalWeightGrams > 0
                              ? Math.round(
                                  (recipe.totals.totalWeightGrams /
                                    recipe.servings) *
                                    10,
                                ) / 10
                              : 1,
                          unit:
                            recipe.totals.totalWeightGrams > 0 ? 'g' : 'serving',
                          caloriesKcal: recipe.totals.caloriesKcal.perServing,
                          proteinG: recipe.totals.proteinG.perServing,
                          carbohydratesG:
                            recipe.totals.carbohydratesG.perServing,
                          fatG: recipe.totals.fatG.perServing,
                          nutritionSource: 'recipe',
                          sourceFoodId: String(recipe.id),
                        })
                      }
                    >
                      Log 1 serving
                    </button>
                    <button
                      className="dashboard-text-button"
                      type="button"
                      disabled={submitting}
                      onClick={() => void onDeleteRecipe(recipe.id)}
                    >
                      Delete
                    </button>
                  </div>
                </article>
              ))
            )}
          </div>
        </div>
      )}
    </section>
  )
}
