import assert from 'node:assert/strict'
import test from 'node:test'
import {
  ActivitiesApiError,
  listActivities,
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
  getOnboarding,
  OnboardingApiError,
} from '../src/services/onboarding.service.ts'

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
