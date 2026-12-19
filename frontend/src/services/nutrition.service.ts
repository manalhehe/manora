import type {
  CreateCustomFoodInput,
  CreateMealInput,
  CreateRecipeInput,
  CustomFood,
  FoodProviderId,
  Meal,
  MealItemInput,
  NormalizedFoodResult,
  NutritionItem,
  ProviderExecutionReport,
  Recipe,
  UnifiedFoodSearchResponse,
  UpdateMealInput,
  UpdateMealItemInput,
} from '../types/nutrition'

export class NutritionApiError extends Error {
  public readonly status: number
  public readonly details?: Record<string, string>

  constructor(
    message: string,
    status: number,
    details?: Record<string, string>,
  ) {
    super(message)
    this.name = 'NutritionApiError'
    this.status = status
    this.details = details
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function request<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api/nutrition${path}`, {
      ...init,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...init?.headers,
      },
    })
  } catch {
    throw new NutritionApiError(
      'Could not connect to MANORA. Please try again.',
      0,
    )
  }

  if (response.status === 204) return undefined as T

  let body: unknown = null
  try {
    body = await response.json()
  } catch {
    if (!response.ok) {
      throw new NutritionApiError(
        'Something went wrong. Please try again.',
        response.status,
      )
    }
  }

  if (!response.ok) {
    const record = isRecord(body) ? body : {}
    const details = isRecord(record.details)
      ? Object.fromEntries(
          Object.entries(record.details).filter(
            (entry): entry is [string, string] =>
              typeof entry[1] === 'string',
          ),
        )
      : undefined
    throw new NutritionApiError(
      typeof record.error === 'string'
        ? record.error
        : 'Something went wrong. Please try again.',
      response.status,
      details,
    )
  }

  return body as T
}

export function listMeals(date?: string): Promise<{
  date: string
  meals: Meal[]
}> {
  const query = date ? `?date=${encodeURIComponent(date)}` : ''
  return request(`/meals${query}`)
}

export function createMeal(input: CreateMealInput): Promise<{ meal: Meal }> {
  return request('/meals', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export function updateMeal(
  mealId: number,
  input: UpdateMealInput,
): Promise<{ meal: Meal }> {
  return request(`/meals/${mealId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  })
}

export function deleteMeal(mealId: number): Promise<void> {
  return request(`/meals/${mealId}`, { method: 'DELETE' })
}

export function createMealItem(
  mealId: number,
  input: MealItemInput,
): Promise<{ item: NutritionItem }> {
  return request(`/meals/${mealId}/items`, {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export function updateMealItem(
  itemId: number,
  input: UpdateMealItemInput,
): Promise<{ item: NutritionItem }> {
  return request(`/items/${itemId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  })
}

export function deleteMealItem(itemId: number): Promise<void> {
  return request(`/items/${itemId}`, { method: 'DELETE' })
}

export function searchFoods(params: {
  q: string
  limit?: number
  lang?: 'en' | 'fr' | 'ar' | 'all'
  providers?: FoodProviderId[]
}): Promise<UnifiedFoodSearchResponse> {
  const searchParams = new URLSearchParams()
  searchParams.set('q', params.q)
  if (params.limit !== undefined) {
    searchParams.set('limit', String(params.limit))
  }
  if (params.lang !== undefined) {
    searchParams.set('lang', params.lang)
  }
  if (params.providers && params.providers.length > 0) {
    searchParams.set('providers', params.providers.join(','))
  }
  return request(`/foods/search?${searchParams.toString()}`)
}

export function lookupFoodByBarcode(barcode: string): Promise<{
  food: NormalizedFoodResult
  providers: ProviderExecutionReport[]
  attributions: string[]
}> {
  return request(`/foods/barcode/${encodeURIComponent(barcode)}`)
}

export function getFoodDetails(
  provider: FoodProviderId,
  sourceId: string,
): Promise<{
  food: NormalizedFoodResult
  attributions: string[]
}> {
  return request(
    `/foods/${encodeURIComponent(provider)}/${encodeURIComponent(sourceId)}`,
  )
}

export function listCustomFoods(
  q?: string,
): Promise<{ customFoods: CustomFood[] }> {
  const query = q ? `?q=${encodeURIComponent(q)}` : ''
  return request(`/custom-foods${query}`)
}

export function createCustomFood(
  input: CreateCustomFoodInput,
): Promise<{ customFood: CustomFood }> {
  return request('/custom-foods', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export function updateCustomFood(
  foodId: number,
  input: Partial<CreateCustomFoodInput>,
): Promise<{ customFood: CustomFood }> {
  return request(`/custom-foods/${foodId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  })
}

export function deleteCustomFood(foodId: number): Promise<void> {
  return request(`/custom-foods/${foodId}`, { method: 'DELETE' })
}

export function listRecipes(q?: string): Promise<{ recipes: Recipe[] }> {
  const query = q ? `?q=${encodeURIComponent(q)}` : ''
  return request(`/recipes${query}`)
}

export function createRecipe(
  input: CreateRecipeInput,
): Promise<{ recipe: Recipe }> {
  return request('/recipes', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export function updateRecipe(
  recipeId: number,
  input: Partial<CreateRecipeInput>,
): Promise<{ recipe: Recipe }> {
  return request(`/recipes/${recipeId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  })
}

export function deleteRecipe(recipeId: number): Promise<void> {
  return request(`/recipes/${recipeId}`, { method: 'DELETE' })
}
