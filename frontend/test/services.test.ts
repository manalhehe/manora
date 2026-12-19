import assert from 'node:assert/strict'
import test from 'node:test'
import {
  ActivitiesApiError,
  listActivities,
  updateActivity,
} from '../src/services/activities.service.ts'
import {
  DashboardApiError,
  getDashboardSummary,
} from '../src/services/dashboard.service.ts'
import {
  HabitsApiError,
  listHabits,
} from '../src/services/habits.service.ts'
import {
  updateCustomFood,
  updateRecipe,
} from '../src/services/nutrition.service.ts'
import {
  getOnboarding,
  OnboardingApiError,
} from '../src/services/onboarding.service.ts'
import {
  getWaterDay,
  WaterApiError,
} from '../src/services/water.service.ts'
import {
  createWeightMeasurement,
  deleteWeightMeasurement,
  getLatestWeight,
  listWeightMeasurements,
  updateWeightMeasurement,
  WeightApiError,
} from '../src/services/weight.service.ts'

async function withMockFetch(
  responder: () => Response,
  run: () => Promise<void>,
) {
  const originalFetch = globalThis.fetch
  globalThis.fetch = (async () => responder()) as typeof fetch
  try {
    await run()
  } finally {
    globalThis.fetch = originalFetch
  }
}

const SERVICES = [
  {
    name: 'onboarding.service',
    call: () => getOnboarding(),
    ErrorClass: OnboardingApiError,
  },
  {
    name: 'dashboard.service',
    call: () => getDashboardSummary(),
    ErrorClass: DashboardApiError,
  },
  {
    name: 'habits.service',
    call: () => listHabits(false),
    ErrorClass: HabitsApiError,
  },
  {
    name: 'activities.service',
    call: () => listActivities(),
    ErrorClass: ActivitiesApiError,
  },
  {
    name: 'weight.service',
    call: () => listWeightMeasurements(),
    ErrorClass: WeightApiError,
  },
  {
    name: 'water.service',
    call: () => getWaterDay(),
    ErrorClass: WaterApiError,
  },
] as const

for (const svc of SERVICES) {
  test(`${svc.name} handles empty 500 responses without JSON parse crash`, async () => {
    await withMockFetch(
      () => new Response('', { status: 500 }),
      async () => {
        await assert.rejects(svc.call, (error: unknown) => {
          assert.ok(error instanceof svc.ErrorClass)
          assert.equal(error.status, 500)
          assert.match(error.message, /MANORA server/i)
          return true
        })
      },
    )
  })

  test(`${svc.name} handles non-JSON HTML error responses cleanly`, async () => {
    await withMockFetch(
      () =>
        new Response('<html><body>Bad Gateway</body></html>', {
          status: 502,
          headers: { 'Content-Type': 'text/html' },
        }),
      async () => {
        await assert.rejects(svc.call, (error: unknown) => {
          assert.ok(error instanceof svc.ErrorClass)
          assert.equal(error.status, 502)
          assert.match(error.message, /MANORA server/i)
          return true
        })
      },
    )
  })

  test(`${svc.name} rejects empty or non-JSON 200 responses with 502`, async () => {
    await withMockFetch(
      () => new Response('', { status: 200 }),
      async () => {
        await assert.rejects(svc.call, (error: unknown) => {
          assert.ok(error instanceof svc.ErrorClass)
          assert.equal(error.status, 502)
          assert.match(error.message, /invalid/i)
          return true
        })
      },
    )
  })

  test(`${svc.name} preserves structured 4xx JSON error messages and details`, async () => {
    await withMockFetch(
      () =>
        new Response(
          JSON.stringify({
            error: 'Validation failed.',
            details: { field: 'Invalid value.' },
          }),
          {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
          },
        ),
      async () => {
        await assert.rejects(svc.call, (error: unknown) => {
          assert.ok(error instanceof svc.ErrorClass)
          assert.equal(error.status, 400)
          assert.equal(error.message, 'Validation failed.')
          assert.deepEqual(error.details, { field: 'Invalid value.' })
          return true
        })
      },
    )
  })
}

test('updateActivity, updateCustomFood, and updateRecipe send PATCH payloads', async () => {
  const originalFetch = globalThis.fetch
  const calls: Array<{ url: string; method?: string; body?: string }> = []
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({
      url: String(input),
      method: init?.method,
      body: typeof init?.body === 'string' ? init.body : undefined,
    })
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  }) as typeof fetch

  try {
    await updateActivity(7, { durationMinutes: 45 })
    await updateCustomFood(11, { name: 'Harira updated' })
    await updateRecipe(19, { servings: 4 })

    assert.equal(calls[0].url, '/api/activities/7')
    assert.equal(calls[0].method, 'PATCH')
    assert.deepEqual(JSON.parse(calls[0].body ?? '{}'), { durationMinutes: 45 })

    assert.equal(calls[1].url, '/api/nutrition/custom-foods/11')
    assert.equal(calls[1].method, 'PATCH')
    assert.deepEqual(JSON.parse(calls[1].body ?? '{}'), { name: 'Harira updated' })

    assert.equal(calls[2].url, '/api/nutrition/recipes/19')
    assert.equal(calls[2].method, 'PATCH')
    assert.deepEqual(JSON.parse(calls[2].body ?? '{}'), { servings: 4 })
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('weight.service builds URLs, methods, and payloads correctly', async () => {
  const originalFetch = globalThis.fetch
  const calls: Array<{ url: string; method?: string; body?: string }> = []
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({
      url: String(input),
      method: init?.method,
      body: typeof init?.body === 'string' ? init.body : undefined,
    })
    if (init?.method === 'DELETE') {
      return new Response(null, { status: 204 })
    }
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  }) as typeof fetch

  try {
    await listWeightMeasurements({ from: '2026-11-01', to: '2026-11-30', order: 'asc' })
    await getLatestWeight()
    await createWeightMeasurement({ weightKg: 70.5, measuredOn: '2026-11-10', note: 'Morning' })
    await updateWeightMeasurement(3, { weightKg: 70.2, note: null })
    await deleteWeightMeasurement(3)

    assert.equal(calls[0].url, '/api/weight?from=2026-11-01&to=2026-11-30&order=asc')
    assert.equal(calls[1].url, '/api/weight/latest')
    assert.equal(calls[2].url, '/api/weight')
    assert.equal(calls[2].method, 'POST')
    assert.deepEqual(JSON.parse(calls[2].body ?? '{}'), {
      weightKg: 70.5,
      measuredOn: '2026-11-10',
      note: 'Morning',
    })
    assert.equal(calls[3].url, '/api/weight/3')
    assert.equal(calls[3].method, 'PATCH')
    assert.deepEqual(JSON.parse(calls[3].body ?? '{}'), {
      weightKg: 70.2,
      note: null,
    })
    assert.equal(calls[4].url, '/api/weight/3')
    assert.equal(calls[4].method, 'DELETE')
  } finally {
    globalThis.fetch = originalFetch
  }
})
