export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack'

export type NutritionSource =
  | 'manual'
  | 'usda_fdc'
  | 'open_food_facts'
  | 'custom_food'
  | 'recipe'

export type FoodProviderId =
  | 'usda_fdc'
  | 'open_food_facts'
  | 'custom_food'
  | 'recipe'

export type ProviderStatus =
  | 'ok'
  | 'unconfigured'
  | 'rate_limited'
  | 'timeout'
  | 'unavailable'
  | 'error'

export type DataTrustLevel =
  | 'verified_database'
  | 'community_database'
  | 'user_entered'
  | 'calculated_from_ingredients'

export type NutrientBasis = 'per_100g' | 'per_serving' | 'per_recipe' | 'unknown'

export interface NutritionItem {
  id: number
  mealId: number
  foodName: string
  quantity: number
  unit: string
  caloriesKcal: number | null
  proteinG: number | null
  carbohydratesG: number | null
  fatG: number | null
  nutritionSource: NutritionSource
  sourceFoodId: string | null
  createdAt: string
  updatedAt: string
}

export interface Meal {
  id: number
  mealType: MealType
  consumedOn: string
  notes: string | null
  createdAt: string
  updatedAt: string
  items: NutritionItem[]
}

export interface CreateMealInput {
  mealType: MealType
  consumedOn: string
  notes: string | null
}

export interface UpdateMealInput {
  mealType?: MealType
  consumedOn?: string
  notes?: string | null
}

export interface MealItemInput {
  foodName: string
  quantity: number
  unit: string
  caloriesKcal: number | null
  proteinG: number | null
  carbohydratesG: number | null
  fatG: number | null
  nutritionSource?: NutritionSource
  sourceFoodId?: string | null
}

export type UpdateMealItemInput = Partial<MealItemInput>

export interface NormalizedNutrientValues {
  caloriesKcal: number | null
  proteinG: number | null
  carbohydratesG: number | null
  fatG: number | null
}

export interface NormalizedServingInfo {
  servingSize: number | null
  servingUnit: string | null
  householdServingText: string | null
  gramsPerServing: number | null
}

export interface NormalizedRecipeIngredientSummary {
  id: number
  foodName: string
  quantityGrams: number
  caloriesKcal: number | null
  proteinG: number | null
  carbohydratesG: number | null
  fatG: number | null
  isIncomplete: boolean
}

export interface NormalizedFoodResult {
  id: string
  provider: FoodProviderId
  providerLabel: string
  sourceId: string
  name: string
  brand: string | null
  category: string | null
  barcode: string | null
  imageUrl: string | null
  dataType: string | null
  trustLevel: DataTrustLevel
  nutrientBasis: NutrientBasis
  nutrientsPer100g: NormalizedNutrientValues | null
  nutrientsPerServing: NormalizedNutrientValues | null
  serving: NormalizedServingInfo | null
  attribution: string | null
  isIncomplete: boolean
  completenessNote: string | null
  totalWeightGrams?: number
  servings?: number
  ingredients?: NormalizedRecipeIngredientSummary[]
}

export interface ProviderExecutionReport {
  provider: FoodProviderId
  label: string
  status: ProviderStatus
  count: number
  message?: string
}

export interface UnifiedFoodSearchResponse {
  query: string
  results: NormalizedFoodResult[]
  providers: ProviderExecutionReport[]
  attributions: string[]
}

export interface CustomFood {
  id: number
  name: string
  brand: string | null
  category: string | null
  barcode: string | null
  basisQuantityG: number
  servingSize: number | null
  servingUnit: string | null
  caloriesKcal: number | null
  proteinG: number | null
  carbohydratesG: number | null
  fatG: number | null
  notes: string | null
  createdAt: string
  updatedAt: string
}

export interface CreateCustomFoodInput {
  name: string
  brand: string | null
  category: string | null
  barcode: string | null
  basisQuantityG: number
  servingSize: number | null
  servingUnit: string | null
  caloriesKcal: number | null
  proteinG: number | null
  carbohydratesG: number | null
  fatG: number | null
  notes: string | null
}

export type IngredientNutritionSource =
  | 'manual'
  | 'usda_fdc'
  | 'open_food_facts'
  | 'custom_food'

export interface RecipeIngredientInput {
  foodName: string
  quantityGrams: number
  nutritionSource: IngredientNutritionSource
  sourceFoodId: string | null
  caloriesKcal: number | null
  proteinG: number | null
  carbohydratesG: number | null
  fatG: number | null
}

export interface RecipeIngredient extends RecipeIngredientInput {
  id: number
  recipeId: number
  createdAt: string
}

export interface RecipeNutrientAggregate {
  total: number | null
  perServing: number | null
  knownCount: number
  ingredientCount: number
}

export interface RecipeTotals {
  totalWeightGrams: number
  isIncomplete: boolean
  caloriesKcal: RecipeNutrientAggregate
  proteinG: RecipeNutrientAggregate
  carbohydratesG: RecipeNutrientAggregate
  fatG: RecipeNutrientAggregate
}

export interface Recipe {
  id: number
  name: string
  category: string | null
  servings: number
  notes: string | null
  ingredients: RecipeIngredient[]
  totals: RecipeTotals
  createdAt: string
  updatedAt: string
}

export interface CreateRecipeInput {
  name: string
  category: string | null
  servings: number
  notes: string | null
  ingredients: RecipeIngredientInput[]
}
