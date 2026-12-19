import assert from 'node:assert/strict'
import test from 'node:test'
import {
  createClientRequestId,
  formatWaterAmount,
  getCurrentTimeInTimezone,
  getTodayInTimezone,
  mlToOz,
  ozToMl,
  shiftDateDays,
  toDisplayAmount,
  validateWaterEntryForm,
  validateWaterSettingsForm,
  WATER_QUICK_ADD_PRESETS,
} from '../src/utils/water.ts'
import {
  createWaterEntry,
  deleteWaterEntry,
  getWaterDay,
  getWaterHistory,
  updateWaterEntry,
  updateWaterSettings,
  WaterApiError,
} from '../src/services/water.service.ts'

test('ml and oz conversion stays accurate without mutating canonical integers', () => {
  assert.equal(ozToMl(8), 237)
  assert.equal(ozToMl(16), 473)
  assert.equal(ozToMl(64), 1893)
  assert.equal(mlToOz(250), 8.5)
  assert.equal(mlToOz(500), 16.9)
  assert.equal(toDisplayAmount(250, 'ml'), 250)
  assert.equal(toDisplayAmount(250, 'oz'), 8.5)
  assert.equal(formatWaterAmount(2000, 'ml'), '2,000 ml')
  assert.equal(formatWaterAmount(250, 'oz'), '8.5 oz')
  assert.equal(WATER_QUICK_ADD_PRESETS.ml.length, 4)
  assert.equal(WATER_QUICK_ADD_PRESETS.oz.length, 4)
})

test('timezone and date helpers return valid formats with safe fallbacks', () => {
  assert.match(getTodayInTimezone('Africa/Casablanca'), /^\d{4}-\d{2}-\d{2}$/)
  assert.match(getTodayInTimezone('Invalid/Zone'), /^\d{4}-\d{2}-\d{2}$/)
  assert.match(getCurrentTimeInTimezone('Africa/Casablanca'), /^(?:[01]\d|2[0-3]):[0-5]\d$/)
  assert.equal(shiftDateDays('2026-12-19', -6), '2026-12-13')
  assert.match(createClientRequestId(), /^[A-Za-z0-9_-]{8,64}$/)
})

test('validateWaterEntryForm validates amount, unit bounds, date, and optional time', () => {
  const today = '2026-12-19'

  const valid = validateWaterEntryForm(
    { amount: '12,5', unit: 'oz', consumedOn: today, consumedTime: '09:30' },
    today,
  )
  assert.equal(valid.ok, true)
  if (valid.ok) {
    assert.equal(valid.value.amount, 12.5)
    assert.equal(valid.value.unit, 'oz')
    assert.equal(valid.value.consumedTime, '09:30')
  }

  const invalid = validateWaterEntryForm(
    { amount: '0', unit: 'ml', consumedOn: '2026-12-25', consumedTime: '25:99' },
    today,
  )
  assert.equal(invalid.ok, false)
  if (!invalid.ok) {
    assert.ok(invalid.details.amount)
    assert.ok(invalid.details.consumedOn)
    assert.ok(invalid.details.consumedTime)
  }

  const badDate = validateWaterEntryForm(
    { amount: '250', unit: 'ml', consumedOn: '2026-02-30', consumedTime: '' },
    today,
  )
  assert.equal(badDate.ok, false)
  if (!badDate.ok) assert.ok(badDate.details.consumedOn)
})

test('validateWaterSettingsForm checks goal bounds, interval, and time window', () => {
  const valid = validateWaterSettingsForm({
    dailyGoal: '2500',
    unit: 'ml',
    reminderIntervalMinutes: '120',
    reminderStartTime: '08:00',
    reminderEndTime: '21:00',
  })
  assert.equal(valid.ok, true)

  const invalid = validateWaterSettingsForm({
    dailyGoal: '50',
    unit: 'ml',
    reminderIntervalMinutes: '15',
    reminderStartTime: '20:00',
    reminderEndTime: '08:00',
  })
  assert.equal(invalid.ok, false)
  if (!invalid.ok) {
    assert.ok(invalid.details.dailyGoal)
    assert.ok(invalid.details.reminderIntervalMinutes)
    assert.ok(invalid.details.reminderEndTime)
  }
})

test('water.service sends correct URLs, methods, payloads, and surfaces errors cleanly', async () => {
  const originalFetch = globalThis.fetch
  const calls: Array<{ url: string; method?: string; body?: string }> = []
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({
      url: String(input),
      method: init?.method,
      body: typeof init?.body === 'string' ? init.body : undefined,
    })
    if (init?.method === 'DELETE') return new Response(null, { status: 204 })
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  }) as typeof fetch

  try {
    await getWaterDay('2026-12-19')
    await getWaterHistory({ from: '2026-12-13', to: '2026-12-19' })
    await updateWaterSettings({ preferredUnit: 'oz' })
    await createWaterEntry({
      amount: 250,
      unit: 'ml',
      consumedOn: '2026-12-19',
      consumedTime: '10:00',
      clientRequestId: 'req_12345678',
    })
    await updateWaterEntry(4, { amount: 300, unit: 'ml', consumedTime: null })
    await deleteWaterEntry(4)

    assert.equal(calls[0].url, '/api/water?date=2026-12-19')
    assert.equal(calls[1].url, '/api/water/history?from=2026-12-13&to=2026-12-19')
    assert.equal(calls[2].url, '/api/water/settings')
    assert.equal(calls[2].method, 'PUT')
    assert.deepEqual(JSON.parse(calls[2].body ?? '{}'), { preferredUnit: 'oz' })
    assert.equal(calls[3].url, '/api/water')
    assert.equal(calls[3].method, 'POST')
    assert.equal(calls[4].url, '/api/water/4')
    assert.equal(calls[4].method, 'PATCH')
    assert.equal(calls[5].url, '/api/water/4')
    assert.equal(calls[5].method, 'DELETE')

    globalThis.fetch = (async () => new Response('', { status: 500 })) as typeof fetch
    await assert.rejects(
      () => getWaterDay(),
      (error: unknown) => {
        assert.ok(error instanceof WaterApiError)
        assert.equal(error.status, 500)
        return true
      },
    )
  } finally {
    globalThis.fetch = originalFetch
  }
})
