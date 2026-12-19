import type {
  CreateCustomFoodInput,
  CreateMealInput,
  CreateRecipeInput,
  DataTrustLevel,
  IngredientNutritionSource,
  Meal,
  MealItemInput,
  MealType,
  NormalizedFoodResult,
  NormalizedNutrientValues,
  NutritionItem,
  NutritionSource,
  RecipeIngredientInput,
  RecipeTotals,
} from '../types/nutrition.ts'

export const MEAL_TYPE_OPTIONS: ReadonlyArray<{
  value: MealType
  label: string
}> = [
  { value: 'breakfast', label: 'Breakfast' },
  { value: 'lunch', label: 'Lunch' },
  { value: 'dinner', label: 'Dinner' },
  { value: 'snack', label: 'Snack' },
]

export function getMealTypeLabel(mealType: MealType): string {
  return (
    MEAL_TYPE_OPTIONS.find((option) => option.value === mealType)?.label ??
    mealType
  )
}

export function getTrustBadgeLabel(trustLevel: DataTrustLevel): string {
  switch (trustLevel) {
    case 'verified_database':
      return 'Verified database'
    case 'community_database':
      return 'Community database'
    case 'user_entered':
      return 'User-entered'
    case 'calculated_from_ingredients':
      return 'Calculated from ingredients'
  }
}

export function getNutritionSourceLabel(source: NutritionSource): string {
  switch (source) {
    case 'manual':
      return 'Manual entry'
    case 'usda_fdc':
      return 'USDA FDC'
    case 'open_food_facts':
      return 'Open Food Facts'
    case 'custom_food':
      return 'Custom food'
    case 'recipe':
      return 'Recipe'
  }
}

export function isStrictDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  if (year < 1) return false
  const date = new Date(0)
  date.setUTCFullYear(year, month - 1, day)
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  )
}

export function shiftIsoDate(date: string, days: number): string {
  if (!isStrictDate(date)) return date
  const [year, month, day] = date.split('-').map(Number)
  const shifted = new Date(0)
  shifted.setUTCFullYear(year, month - 1, day + days)
  return shifted.toISOString().slice(0, 10)
}

export function roundNutrient(value: number): number {
  return Math.round(value * 10) / 10
}

export function formatNutrientValue(value: number): string {
  const rounded = roundNutrient(value)
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)
}

export function scaleNutrientsForGrams(
  food: Pick<
    NormalizedFoodResult,
    'nutrientsPer100g' | 'nutrientsPerServing' | 'serving'
  >,
  grams: number,
): NormalizedNutrientValues | null {
  if (!Number.isFinite(grams) || grams <= 0) return null

  const per100g = food.nutrientsPer100g
  if (per100g) {
    const factor = grams / 100
    return {
      caloriesKcal:
        per100g.caloriesKcal !== null
          ? roundNutrient(per100g.caloriesKcal * factor)
          : null,
      proteinG:
        per100g.proteinG !== null
          ? roundNutrient(per100g.proteinG * factor)
          : null,
      carbohydratesG:
        per100g.carbohydratesG !== null
          ? roundNutrient(per100g.carbohydratesG * factor)
          : null,
      fatG:
        per100g.fatG !== null ? roundNutrient(per100g.fatG * factor) : null,
    }
  }

  const gramsPerServing = food.serving?.gramsPerServing ?? null
  if (food.nutrientsPerServing && gramsPerServing && gramsPerServing > 0) {
    const factor = grams / gramsPerServing
    const perServing = food.nutrientsPerServing
    return {
      caloriesKcal:
        perServing.caloriesKcal !== null
          ? roundNutrient(perServing.caloriesKcal * factor)
          : null,
      proteinG:
        perServing.proteinG !== null
          ? roundNutrient(perServing.proteinG * factor)
          : null,
      carbohydratesG:
        perServing.carbohydratesG !== null
          ? roundNutrient(perServing.carbohydratesG * factor)
          : null,
      fatG:
        perServing.fatG !== null
          ? roundNutrient(perServing.fatG * factor)
          : null,
    }
  }

  return null
}

export interface NutrientAggregate {
  total: number | null
  knownCount: number
  itemCount: number
}

export interface NutritionTotals {
  itemCount: number
  caloriesKcal: NutrientAggregate
  proteinG: NutrientAggregate
  carbohydratesG: NutrientAggregate
  fatG: NutrientAggregate
}

function aggregateNutrient(
  items: readonly NutritionItem[],
  field: 'caloriesKcal' | 'proteinG' | 'carbohydratesG' | 'fatG',
): NutrientAggregate {
  let sum = 0
  let knownCount = 0

  for (const item of items) {
    const value = item[field]
    if (typeof value === 'number' && Number.isFinite(value)) {
      sum += value
      knownCount += 1
    }
  }

  return {
    total: knownCount > 0 ? roundNutrient(sum) : null,
    knownCount,
    itemCount: items.length,
  }
}

export function computeItemsTotals(
  items: readonly NutritionItem[],
): NutritionTotals {
  return {
    itemCount: items.length,
    caloriesKcal: aggregateNutrient(items, 'caloriesKcal'),
    proteinG: aggregateNutrient(items, 'proteinG'),
    carbohydratesG: aggregateNutrient(items, 'carbohydratesG'),
    fatG: aggregateNutrient(items, 'fatG'),
  }
}

export function computeMealsTotals(meals: readonly Meal[]): NutritionTotals {
  const allItems = meals.flatMap((meal) => meal.items)
  return computeItemsTotals(allItems)
}

export function computeRecipeDraftTotals(
  ingredients: readonly RecipeIngredientInput[],
  servings: number,
): RecipeTotals {
  const validServings =
    Number.isFinite(servings) && servings > 0 ? servings : 1
  const totalWeightGrams = roundNutrient(
    ingredients.reduce((acc, item) => acc + item.quantityGrams, 0),
  )

  const calc = (
    field: 'caloriesKcal' | 'proteinG' | 'carbohydratesG' | 'fatG',
  ) => {
    let sum = 0
    let knownCount = 0
    for (const item of ingredients) {
      const value = item[field]
      if (typeof value === 'number' && Number.isFinite(value)) {
        sum += value
        knownCount += 1
      }
    }
    const total = knownCount > 0 ? roundNutrient(sum) : null
    return {
      total,
      perServing: total !== null ? roundNutrient(total / validServings) : null,
      knownCount,
      ingredientCount: ingredients.length,
    }
  }

  const caloriesKcal = calc('caloriesKcal')
  const proteinG = calc('proteinG')
  const carbohydratesG = calc('carbohydratesG')
  const fatG = calc('fatG')

  const isIncomplete =
    ingredients.length === 0 ||
    caloriesKcal.knownCount < ingredients.length ||
    proteinG.knownCount < ingredients.length ||
    carbohydratesG.knownCount < ingredients.length ||
    fatG.knownCount < ingredients.length

  return {
    totalWeightGrams,
    isIncomplete,
    caloriesKcal,
    proteinG,
    carbohydratesG,
    fatG,
  }
}

export interface MealFormFields {
  mealType: string
  consumedOn: string
  notes: string
}

export interface MealItemFormFields {
  foodName: string
  quantity: string
  unit: string
  caloriesKcal: string
  proteinG: string
  carbohydratesG: string
  fatG: string
}

export interface CustomFoodFormFields {
  name: string
  brand: string
  category: string
  barcode: string
  basisQuantityG: string
  servingSize: string
  servingUnit: string
  caloriesKcal: string
  proteinG: string
  carbohydratesG: string
  fatG: string
  notes: string
}

export interface RecipeIngredientFormFields {
  foodName: string
  quantityGrams: string
  nutritionSource: IngredientNutritionSource
  sourceFoodId: string | null
  caloriesKcal: string
  proteinG: string
  carbohydratesG: string
  fatG: string
}

export interface RecipeFormFields {
  name: string
  category: string
  servings: string
  notes: string
  ingredients: RecipeIngredientFormFields[]
}

export function createEmptyRecipeIngredient(): RecipeIngredientFormFields {
  return {
    foodName: '',
    quantityGrams: '100',
    nutritionSource: 'manual',
    sourceFoodId: null,
    caloriesKcal: '',
    proteinG: '',
    carbohydratesG: '',
    fatG: '',
  }
}

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; details: Record<string, string> }

const VALID_MEAL_TYPES = new Set<string>(['breakfast', 'lunch', 'dinner', 'snack'])

export function validateMealForm(
  fields: MealFormFields,
): ValidationResult<CreateMealInput> {
  const details: Record<string, string> = {}

  if (!VALID_MEAL_TYPES.has(fields.mealType)) {
    details.mealType = 'Choose breakfast, lunch, dinner, or snack.'
  }

  if (!isStrictDate(fields.consumedOn)) {
    details.consumedOn = 'Use a valid date in YYYY-MM-DD format.'
  }

  const trimmedNotes = fields.notes.trim()
  if (trimmedNotes.length > 500) {
    details.notes = 'Notes must be 500 characters or fewer.'
  }

  if (Object.keys(details).length > 0) {
    return { ok: false, details }
  }

  return {
    ok: true,
    value: {
      mealType: fields.mealType as MealType,
      consumedOn: fields.consumedOn,
      notes: trimmedNotes.length > 0 ? trimmedNotes : null,
    },
  }
}

function parseOptionalNutrient(
  raw: string,
  field: string,
  details: Record<string, string>,
): number | null {
  const trimmed = raw.trim()
  if (trimmed === '') return null
  const value = Number(trimmed)
  if (!Number.isFinite(value) || value < 0) {
    details[field] = 'Enter a nonnegative value or leave it blank.'
    return null
  }
  return value
}

export function validateMealItemForm(
  fields: MealItemFormFields,
): ValidationResult<MealItemInput> {
  const details: Record<string, string> = {}

  const foodName = fields.foodName.trim()
  if (foodName.length < 1 || foodName.length > 160) {
    details.foodName = 'Enter a food name between 1 and 160 characters.'
  }

  const trimmedQuantity = fields.quantity.trim()
  const quantity = trimmedQuantity === '' ? Number.NaN : Number(trimmedQuantity)
  if (!Number.isFinite(quantity) || quantity <= 0) {
    details.quantity = 'Enter a positive quantity.'
  }

  const unit = fields.unit.trim()
  if (unit.length < 1 || unit.length > 32) {
    details.unit = 'Enter a quantity unit between 1 and 32 characters.'
  }

  const caloriesKcal = parseOptionalNutrient(
    fields.caloriesKcal,
    'caloriesKcal',
    details,
  )
  const proteinG = parseOptionalNutrient(fields.proteinG, 'proteinG', details)
  const carbohydratesG = parseOptionalNutrient(
    fields.carbohydratesG,
    'carbohydratesG',
    details,
  )
  const fatG = parseOptionalNutrient(fields.fatG, 'fatG', details)

  if (Object.keys(details).length > 0) {
    return { ok: false, details }
  }

  return {
    ok: true,
    value: {
      foodName,
      quantity,
      unit,
      caloriesKcal,
      proteinG,
      carbohydratesG,
      fatG,
    },
  }
}

export function validateCustomFoodForm(
  fields: CustomFoodFormFields,
): ValidationResult<CreateCustomFoodInput> {
  const details: Record<string, string> = {}

  const name = fields.name.trim()
  if (name.length < 1 || name.length > 160) {
    details.name = 'Enter a food name between 1 and 160 characters.'
  }

  const brand = fields.brand.trim()
  if (brand.length > 120) {
    details.brand = 'Brand must be 120 characters or fewer.'
  }

  const category = fields.category.trim()
  if (category.length > 120) {
    details.category = 'Category must be 120 characters or fewer.'
  }

  const barcode = fields.barcode.trim()
  if (barcode !== '' && !/^\d{8,14}$/.test(barcode)) {
    details.barcode = 'Barcode must be 8 to 14 digits.'
  }

  const basisQuantityG = Number(fields.basisQuantityG.trim())
  if (!Number.isFinite(basisQuantityG) || basisQuantityG <= 0) {
    details.basisQuantityG = 'Enter a positive gram basis (e.g., 100).'
  }

  let servingSize: number | null = null
  if (fields.servingSize.trim() !== '') {
    const parsed = Number(fields.servingSize.trim())
    if (!Number.isFinite(parsed) || parsed <= 0) {
      details.servingSize = 'Serving size must be positive.'
    } else {
      servingSize = parsed
    }
  }

  const servingUnit = fields.servingUnit.trim()
  if (servingUnit.length > 32) {
    details.servingUnit = 'Serving unit must be 32 characters or fewer.'
  }

  const caloriesKcal = parseOptionalNutrient(
    fields.caloriesKcal,
    'caloriesKcal',
    details,
  )
  const proteinG = parseOptionalNutrient(fields.proteinG, 'proteinG', details)
  const carbohydratesG = parseOptionalNutrient(
    fields.carbohydratesG,
    'carbohydratesG',
    details,
  )
  const fatG = parseOptionalNutrient(fields.fatG, 'fatG', details)

  const notes = fields.notes.trim()
  if (notes.length > 500) {
    details.notes = 'Notes must be 500 characters or fewer.'
  }

  if (Object.keys(details).length > 0) {
    return { ok: false, details }
  }

  return {
    ok: true,
    value: {
      name,
      brand: brand || null,
      category: category || null,
      barcode: barcode || null,
      basisQuantityG,
      servingSize,
      servingUnit: servingUnit || null,
      caloriesKcal,
      proteinG,
      carbohydratesG,
      fatG,
      notes: notes || null,
    },
  }
}

export function validateRecipeForm(
  fields: RecipeFormFields,
): ValidationResult<CreateRecipeInput> {
  const details: Record<string, string> = {}

  const name = fields.name.trim()
  if (name.length < 1 || name.length > 160) {
    details.name = 'Enter a recipe name between 1 and 160 characters.'
  }

  const category = fields.category.trim()
  if (category.length > 120) {
    details.category = 'Category must be 120 characters or fewer.'
  }

  const servings = Number(fields.servings.trim())
  if (!Number.isFinite(servings) || servings <= 0) {
    details.servings = 'Enter a positive number of servings.'
  }

  const notes = fields.notes.trim()
  if (notes.length > 500) {
    details.notes = 'Notes must be 500 characters or fewer.'
  }

  if (fields.ingredients.length < 1 || fields.ingredients.length > 50) {
    details.ingredients = 'Add at least 1 ingredient to the recipe.'
  }

  const ingredients: RecipeIngredientInput[] = fields.ingredients.map(
    (entry, index) => {
      const foodName = entry.foodName.trim()
      if (foodName.length < 1 || foodName.length > 160) {
        details[`ingredients.${index}.foodName`] =
          'Enter an ingredient name between 1 and 160 characters.'
      }

      const quantityGrams = Number(entry.quantityGrams.trim())
      if (!Number.isFinite(quantityGrams) || quantityGrams <= 0) {
        details[`ingredients.${index}.quantityGrams`] =
          'Enter a positive gram quantity.'
      }

      const caloriesKcal = parseOptionalNutrient(
        entry.caloriesKcal,
        `ingredients.${index}.caloriesKcal`,
        details,
      )
      const proteinG = parseOptionalNutrient(
        entry.proteinG,
        `ingredients.${index}.proteinG`,
        details,
      )
      const carbohydratesG = parseOptionalNutrient(
        entry.carbohydratesG,
        `ingredients.${index}.carbohydratesG`,
        details,
      )
      const fatG = parseOptionalNutrient(
        entry.fatG,
        `ingredients.${index}.fatG`,
        details,
      )

      return {
        foodName,
        quantityGrams,
        nutritionSource: entry.nutritionSource,
        sourceFoodId: entry.sourceFoodId,
        caloriesKcal,
        proteinG,
        carbohydratesG,
        fatG,
      }
    },
  )

  if (Object.keys(details).length > 0) {
    return { ok: false, details }
  }

  return {
    ok: true,
    value: {
      name,
      category: category || null,
      servings,
      notes: notes || null,
      ingredients,
    },
  }
}
