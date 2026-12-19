import assert from 'node:assert/strict'
import test from 'node:test'
import {
  buildHistoryWithDeltas,
  computeDeltaKg,
  computePercentageChange,
  computeWeightSummary,
  filterMeasurementsByRange,
  formatSignedKg,
  formatSignedPercent,
  formatWeightKg,
  getTodayInTimezone,
  shiftDateMonths,
  validateWeightForm,
} from '../src/utils/weight.ts'
import {
  createWeightMeasurement,
  deleteWeightMeasurement,
  updateWeightMeasurement,
  WeightApiError,
} from '../src/services/weight.service.ts'
import type { WeightMeasurement, WeightStats } from '../src/types/weight.ts'

function entry(
  id: number,
  measuredOn: string,
  weightKg: number,
  note: string | null = null,
): WeightMeasurement {
  return {
    id,
    measuredOn,
    weightKg,
    note,
    createdAt: `${measuredOn}T08:00:00.000Z`,
    updatedAt: `${measuredOn}T08:00:00.000Z`,
  }
}

test('empty history produces null summary metrics and empty list', () => {
  const emptyStats: WeightStats = {
    count: 0,
    latest: null,
    previous: null,
    first: null,
    totalChangeKg: null,
    previousChangeKg: null,
  }
  assert.deepEqual(computeWeightSummary(emptyStats), {
    totalChangeKg: null,
    totalChangePct: null,
    previousChangeKg: null,
    previousChangePct: null,
  })
  assert.deepEqual(computeWeightSummary(null), {
    totalChangeKg: null,
    totalChangePct: null,
    previousChangeKg: null,
    previousChangePct: null,
  })
  assert.deepEqual(buildHistoryWithDeltas([]), [])
})

test('single measurement shows no change rather than 0%', () => {
  const first = entry(1, '2026-11-01', 84.0)
  const stats: WeightStats = {
    count: 1,
    latest: first,
    previous: null,
    first,
    totalChangeKg: null,
    previousChangeKg: null,
  }
  const summary = computeWeightSummary(stats)
  assert.equal(summary.totalChangeKg, null)
  assert.equal(summary.totalChangePct, null)
  assert.equal(summary.previousChangeKg, null)
  assert.equal(summary.previousChangePct, null)

  const history = buildHistoryWithDeltas([first])
  assert.equal(history.length, 1)
  assert.equal(history[0].isBaseline, true)
  assert.equal(history[0].deltaFromPreviousKg, null)
  assert.equal(history[0].deltaFromPreviousPct, null)
})

test('multiple measurements compute negative and positive kg and percentage changes accurately', () => {
  const first = entry(1, '2026-10-01', 84.0, 'Starting point')
  const second = entry(2, '2026-10-15', 85.2)
  const latest = entry(3, '2026-11-01', 79.8)

  const stats: WeightStats = {
    count: 3,
    latest,
    previous: second,
    first,
    totalChangeKg: -4.2,
    previousChangeKg: -5.4,
  }
  const summary = computeWeightSummary(stats)
  assert.equal(summary.totalChangeKg, -4.2)
  assert.equal(summary.totalChangePct, -5.0)
  assert.equal(summary.previousChangeKg, -5.4)
  assert.equal(summary.previousChangePct, -6.3)

  assert.equal(formatSignedKg(summary.totalChangeKg!), '-4.2 kg')
  assert.equal(formatSignedPercent(summary.totalChangePct!), '-5.0%')
  assert.equal(formatSignedKg(1.2), '+1.2 kg')
  assert.equal(formatSignedPercent(1.4), '+1.4%')
  assert.equal(formatSignedKg(-0), '0.0 kg')
  assert.equal(formatSignedPercent(-0), '0.0%')
  assert.equal(formatWeightKg(70), '70.0 kg')

  // History ordered newest first with deltas vs immediately preceding chronological entry
  const history = buildHistoryWithDeltas([second, latest, first])
  assert.deepEqual(
    history.map((item) => item.measuredOn),
    ['2026-11-01', '2026-10-15', '2026-10-01'],
  )
  assert.equal(history[0].deltaFromPreviousKg, -5.4)
  assert.equal(history[1].deltaFromPreviousKg, 1.2)
  assert.equal(history[1].deltaFromPreviousPct, 1.4)
  assert.equal(history[2].isBaseline, true)
  assert.equal(history[2].deltaFromPreviousKg, null)
})

test('percentage calculation guards against zero and non-finite baseline', () => {
  assert.equal(computePercentageChange(70, 0), null)
  assert.equal(computePercentageChange(70, -10), null)
  assert.equal(computePercentageChange(Number.NaN, 70), null)
  assert.equal(computeDeltaKg(Number.POSITIVE_INFINITY, 70), null)
})

test('date-range filtering preserves sparse real points and clamps month-end dates', () => {
  const today = '2026-12-19'
  const entries = [
    entry(1, '2025-10-01', 82.0),
    entry(2, '2026-03-10', 80.5),
    entry(3, '2026-08-20', 78.2),
    entry(4, '2026-11-25', 76.9),
    entry(5, '2026-12-15', 76.1),
  ]

  assert.deepEqual(
    filterMeasurementsByRange(entries, '7d', today).map((e) => e.id),
    [5],
  )
  assert.deepEqual(
    filterMeasurementsByRange(entries, '30d', today).map((e) => e.id),
    [4, 5],
  )
  assert.deepEqual(
    filterMeasurementsByRange(entries, '3m', today).map((e) => e.id),
    [4, 5],
  )
  assert.deepEqual(
    filterMeasurementsByRange(entries, '6m', today).map((e) => e.id),
    [3, 4, 5],
  )
  assert.deepEqual(
    filterMeasurementsByRange(entries, '1y', today).map((e) => e.id),
    [2, 3, 4, 5],
  )
  assert.deepEqual(
    filterMeasurementsByRange(entries, 'all', today).map((e) => e.id),
    [1, 2, 3, 4, 5],
  )
  assert.equal(shiftDateMonths('2026-05-31', -3), '2026-02-28')
})

test('getTodayInTimezone returns strict YYYY-MM-DD and falls back safely', () => {
  assert.match(getTodayInTimezone('Africa/Casablanca'), /^\d{4}-\d{2}-\d{2}$/)
  assert.match(getTodayInTimezone('Invalid/Zone'), /^\d{4}-\d{2}-\d{2}$/)
  assert.match(getTodayInTimezone(''), /^\d{4}-\d{2}-\d{2}$/)
})

test('validateWeightForm enforces decimals, range, non-future date, and note length', () => {
  const today = '2026-12-19'

  const valid = validateWeightForm(
    { weightKg: '72,45', measuredOn: '2026-12-18', note: '  Morning check-in  ' },
    today,
  )
  assert.equal(valid.ok, true)
  if (valid.ok) {
    assert.equal(valid.value.weightKg, 72.45)
    assert.equal(valid.value.note, 'Morning check-in')
  }

  const invalid = validateWeightForm(
    { weightKg: '10', measuredOn: '2026-12-25', note: 'x'.repeat(501) },
    today,
  )
  assert.equal(invalid.ok, false)
  if (!invalid.ok) {
    assert.ok(invalid.details.weightKg)
    assert.ok(invalid.details.measuredOn)
    assert.ok(invalid.details.note)
  }

  const badDate = validateWeightForm(
    { weightKg: '70', measuredOn: '2026-02-30', note: '' },
    today,
  )
  assert.equal(badDate.ok, false)
  if (!badDate.ok) {
    assert.ok(badDate.details.measuredOn)
  }
})

test('weight.service surfaces 409 duplicate-date and handles add/edit/delete/network errors', async () => {
  const originalFetch = globalThis.fetch

  try {
    // 409 Conflict
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          error: 'A weight measurement already exists for this date.',
          details: { measuredOn: 'Update the existing entry or choose another date.' },
        }),
        { status: 409, headers: { 'Content-Type': 'application/json' } },
      )) as typeof fetch

    await assert.rejects(
      () => createWeightMeasurement({ weightKg: 70, measuredOn: '2026-12-01' }),
      (error: unknown) => {
        assert.ok(error instanceof WeightApiError)
        assert.equal(error.status, 409)
        assert.ok(error.details?.measuredOn)
        return true
      },
    )

    // Network failure
    globalThis.fetch = (async () => {
      throw new TypeError('Failed to fetch')
    }) as typeof fetch

    await assert.rejects(
      () => updateWeightMeasurement(1, { weightKg: 71 }),
      (error: unknown) => {
        assert.ok(error instanceof WeightApiError)
        assert.equal(error.status, 0)
        return true
      },
    )

    // Delete 204
    globalThis.fetch = (async () => new Response(null, { status: 204 })) as typeof fetch
    await deleteWeightMeasurement(1)
  } finally {
    globalThis.fetch = originalFetch
  }
})
