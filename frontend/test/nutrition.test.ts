import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  createMealItem,
  lookupFoodByBarcode,
  searchFoods,
} from '../src/services/nutrition.service.ts'
import type { Meal, NormalizedFoodResult, NutritionItem } from '../src/types/nutrition.ts'
import {
  computeItemsTotals,
  computeMealsTotals,
  computeRecipeDraftTotals,
  formatNutrientValue,
  getNutritionSourceLabel,
  getTrustBadgeLabel,
  scaleNutrientsForGrams,
  shiftIsoDate,
  validateCustomFoodForm,
  validateMealForm,
  validateMealItemForm,
  validateRecipeForm,
} from '../src/utils/nutrition.ts'

function makeItem(overrides: Partial<NutritionItem> = {}): NutritionItem {
  return {
    id: 1,
    mealId: 1,
    foodName: 'Sample food',
    quantity: 1,
    unit: 'serving',
    caloriesKcal: null,
    proteinG: null,
    carbohydratesG: null,
    fatG: null,
    nutritionSource: 'manual',
    sourceFoodId: null,
    createdAt: '2026-11-21T08:00:00.000Z',
    updatedAt: '2026-11-21T08:00:00.000Z',
    ...overrides,
  }
}

function makeMeal(overrides: Partial<Meal> = {}): Meal {
  return {
    id: 1,
    mealType: 'breakfast',
    consumedOn: '2026-11-21',
    notes: null,
    createdAt: '2026-11-21T08:00:00.000Z',
    updatedAt: '2026-11-21T08:00:00.000Z',
    items: [],
    ...overrides,
  }
}

function makeNormalizedFood(
  overrides: Partial<NormalizedFoodResult> = {},
): NormalizedFoodResult {
  return {
    id: 'open_food_facts:6111035000123',
    provider: 'open_food_facts',
    providerLabel: 'Open Food Facts',
    sourceId: '6111035000123',
    name: 'Couscous Dari',
    brand: 'Dari',
    category: 'Moroccan grains',
    barcode: '6111035000123',
    imageUrl: null,
    dataType: 'packaged_product',
    trustLevel: 'community_database',
    nutrientBasis: 'per_100g',
    nutrientsPer100g: {
      caloriesKcal: 356,
      proteinG: 12,
      carbohydratesG: 72,
      fatG: null,
    },
    nutrientsPerServing: null,
    serving: {
      servingSize: 75,
      servingUnit: 'g',
      householdServingText: '75 g',
      gramsPerServing: 75,
    },
    attribution: 'Data from Open Food Facts under the Open Database License (ODbL)',
    isIncomplete: true,
    completenessNote: 'Fat is missing.',
    ...overrides,
  }
}

test('computeItemsTotals keeps unknown nutrients null instead of fabricating zero', () => {
  const emptyTotals = computeItemsTotals([])
  assert.equal(emptyTotals.itemCount, 0)
  assert.equal(emptyTotals.caloriesKcal.total, null)
  assert.equal(emptyTotals.proteinG.total, null)

  const unknownOnly = computeItemsTotals([makeItem()])
  assert.equal(unknownOnly.itemCount, 1)
  assert.equal(unknownOnly.caloriesKcal.total, null)
  assert.equal(unknownOnly.caloriesKcal.knownCount, 0)

  const zeroRecorded = computeItemsTotals([makeItem({ caloriesKcal: 0 })])
  assert.equal(zeroRecorded.caloriesKcal.total, 0)
  assert.equal(zeroRecorded.caloriesKcal.knownCount, 1)
})

test('computeMealsTotals sums stored values and tracks partial coverage', () => {
  const meals = [
    makeMeal({
      id: 1,
      items: [
        makeItem({
          id: 1,
          caloriesKcal: 57,
          proteinG: 0.7,
          carbohydratesG: 14.5,
          fatG: 0.3,
        }),
        makeItem({ id: 2, foodName: 'Homemade soup' }),
      ],
    }),
    makeMeal({
      id: 2,
      mealType: 'lunch',
      items: [
        makeItem({
          id: 3,
          mealId: 2,
          caloriesKcal: 320,
          proteinG: 24.3,
          carbohydratesG: null,
          fatG: 9.2,
        }),
      ],
    }),
  ]

  const totals = computeMealsTotals(meals)
  assert.equal(totals.itemCount, 3)
  assert.deepEqual(totals.caloriesKcal, {
    total: 377,
    knownCount: 2,
    itemCount: 3,
  })
  assert.deepEqual(totals.proteinG, {
    total: 25,
    knownCount: 2,
    itemCount: 3,
  })
  assert.deepEqual(totals.carbohydratesG, {
    total: 14.5,
    knownCount: 1,
    itemCount: 3,
  })
  assert.deepEqual(totals.fatG, {
    total: 9.5,
    knownCount: 2,
    itemCount: 3,
  })
})

test('scaleNutrientsForGrams scales stored nutrients and preserves nulls', () => {
  const food = makeNormalizedFood()
  const scaled75 = scaleNutrientsForGrams(food, 75)
  assert.deepEqual(scaled75, {
    caloriesKcal: 267,
    proteinG: 9,
    carbohydratesG: 54,
    fatG: null,
  })

  assert.equal(scaleNutrientsForGrams(food, 0), null)

  const servingOnlyFood = makeNormalizedFood({
    nutrientsPer100g: null,
    nutrientsPerServing: {
      caloriesKcal: 150,
      proteinG: 6,
      carbohydratesG: 20,
      fatG: 5,
    },
    serving: {
      servingSize: 50,
      servingUnit: 'g',
      householdServingText: '50 g',
      gramsPerServing: 50,
    },
  })
  assert.deepEqual(scaleNutrientsForGrams(servingOnlyFood, 100), {
    caloriesKcal: 300,
    proteinG: 12,
    carbohydratesG: 40,
    fatG: 10,
  })
})

test('computeRecipeDraftTotals and validation handle incomplete recipe ingredients', () => {
  const preview = computeRecipeDraftTotals(
    [
      {
        foodName: 'Chickpeas',
        quantityGrams: 150,
        nutritionSource: 'usda_fdc',
        sourceFoodId: '173757',
        caloriesKcal: 246,
        proteinG: 13.3,
        carbohydratesG: 41.1,
        fatG: 3.9,
      },
      {
        foodName: 'Fresh cilantro',
        quantityGrams: 20,
        nutritionSource: 'manual',
        sourceFoodId: null,
        caloriesKcal: null,
        proteinG: null,
        carbohydratesG: null,
        fatG: null,
      },
    ],
    2,
  )

  assert.equal(preview.totalWeightGrams, 170)
  assert.equal(preview.isIncomplete, true)
  assert.equal(preview.caloriesKcal.total, 246)
  assert.equal(preview.caloriesKcal.perServing, 123)
  assert.equal(preview.caloriesKcal.knownCount, 1)

  const customFoodValid = validateCustomFoodForm({
    name: 'Msemen',
    brand: '',
    category: 'Moroccan flatbread',
    barcode: '',
    basisQuantityG: '100',
    servingSize: '80',
    servingUnit: 'g',
    caloriesKcal: '310',
    proteinG: '7.5',
    carbohydratesG: '48',
    fatG: '',
    notes: '',
  })
  assert.equal(customFoodValid.ok, true)
  if (customFoodValid.ok) {
    assert.equal(customFoodValid.value.fatG, null)
    assert.equal(customFoodValid.value.basisQuantityG, 100)
  }

  const recipeInvalid = validateRecipeForm({
    name: '',
    category: '',
    servings: '0',
    notes: '',
    ingredients: [],
  })
  assert.equal(recipeInvalid.ok, false)
})

test('validateMealForm enforces mealType, strict YYYY-MM-DD date, and notes length', () => {
  const invalid = validateMealForm({
    mealType: 'brunch',
    consumedOn: '2026-02-30',
    notes: 'x'.repeat(501),
  })
  assert.equal(invalid.ok, false)
  if (!invalid.ok) {
    assert.ok(invalid.details.mealType)
    assert.ok(invalid.details.consumedOn)
    assert.ok(invalid.details.notes)
  }

  const valid = validateMealForm({
    mealType: 'dinner',
    consumedOn: '2026-11-21',
    notes: '   ',
  })
  assert.deepEqual(valid, {
    ok: true,
    value: {
      mealType: 'dinner',
      consumedOn: '2026-11-21',
      notes: null,
    },
  })
})

test('validateMealItemForm preserves blank nutrients as null and validates numbers', () => {
  const invalid = validateMealItemForm({
    foodName: ' ',
    quantity: '0',
    unit: '',
    caloriesKcal: '-5',
    proteinG: '',
    carbohydratesG: '',
    fatG: 'abc',
  })
  assert.equal(invalid.ok, false)
  if (!invalid.ok) {
    assert.ok(invalid.details.foodName)
    assert.ok(invalid.details.quantity)
    assert.ok(invalid.details.unit)
    assert.ok(invalid.details.caloriesKcal)
    assert.ok(invalid.details.fatG)
    assert.equal(invalid.details.proteinG, undefined)
  }

  const valid = validateMealItemForm({
    foodName: '  Rolled oats  ',
    quantity: '50',
    unit: ' g ',
    caloriesKcal: '0',
    proteinG: '',
    carbohydratesG: '34.2',
    fatG: '',
  })
  assert.deepEqual(valid, {
    ok: true,
    value: {
      foodName: 'Rolled oats',
      quantity: 50,
      unit: 'g',
      caloriesKcal: 0,
      proteinG: null,
      carbohydratesG: 34.2,
      fatG: null,
    },
  })
})

test('date shifting, nutrient formatting, and source labels stay consistent', () => {
  assert.equal(shiftIsoDate('2026-03-01', -1), '2026-02-28')
  assert.equal(shiftIsoDate('2026-11-30', 1), '2026-12-01')
  assert.equal(formatNutrientValue(14.500000000000002), '14.5')
  assert.equal(formatNutrientValue(25), '25')
  assert.equal(getTrustBadgeLabel('verified_database'), 'Verified database')
  assert.equal(getTrustBadgeLabel('community_database'), 'Community database')
  assert.equal(getNutritionSourceLabel('open_food_facts'), 'Open Food Facts')
})

test('nutrition service sends food search, barcode lookup, and meal item source fields', async () => {
  const originalFetch = globalThis.fetch
  const calls: Array<{ url: string; init?: RequestInit }> = []

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    calls.push({ url, init })

    if (url.startsWith('/api/nutrition/foods/search')) {
      return new Response(
        JSON.stringify({
          query: 'harira',
          results: [makeNormalizedFood({ name: 'Harira' })],
          providers: [],
          attributions: [],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }
    if (url.startsWith('/api/nutrition/foods/barcode/')) {
      return new Response(
        JSON.stringify({
          food: makeNormalizedFood(),
          providers: [],
          attributions: [],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }
    return new Response(
      JSON.stringify({
        item: makeItem({
          foodName: 'Couscous Dari',
          nutritionSource: 'open_food_facts',
          sourceFoodId: '6111035000123',
        }),
      }),
      { status: 201, headers: { 'Content-Type': 'application/json' } },
    )
  }) as typeof fetch

  try {
    const searchRes = await searchFoods({
      q: 'harira',
      lang: 'fr',
      providers: ['open_food_facts', 'custom_food'],
    })
    assert.equal(searchRes.results[0].name, 'Harira')
    assert.match(calls[0].url, /q=harira/)
    assert.match(calls[0].url, /lang=fr/)
    assert.match(calls[0].url, /providers=open_food_facts%2Ccustom_food/)

    const barcodeRes = await lookupFoodByBarcode('6111035000123')
    assert.equal(barcodeRes.food.barcode, '6111035000123')

    const itemRes = await createMealItem(9, {
      foodName: 'Couscous Dari',
      quantity: 75,
      unit: 'g',
      caloriesKcal: 267,
      proteinG: 9,
      carbohydratesG: 54,
      fatG: null,
      nutritionSource: 'open_food_facts',
      sourceFoodId: '6111035000123',
    })
    assert.equal(itemRes.item.nutritionSource, 'open_food_facts')
    assert.equal(calls[2].init?.method, 'POST')
  } finally {
    globalThis.fetch = originalFetch
  }
})
