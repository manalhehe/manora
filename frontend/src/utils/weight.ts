import type {
  CreateWeightInput,
  WeightMeasurement,
  WeightStats,
} from '../types/weight'

export const DEFAULT_WEIGHT_MIN_KG = 20
export const DEFAULT_WEIGHT_MAX_KG = 500
export const MAX_WEIGHT_NOTE_LENGTH = 500
export const DEFAULT_TIMEZONE = 'Africa/Casablanca'

export type WeightRange = '7d' | '30d' | '3m' | '6m' | '1y' | 'all'

export const WEIGHT_RANGE_OPTIONS: ReadonlyArray<{
  value: WeightRange
  label: string
  ariaLabel: string
}> = [
  { value: '7d', label: '7D', ariaLabel: 'Last 7 days' },
  { value: '30d', label: '30D', ariaLabel: 'Last 30 days' },
  { value: '3m', label: '3M', ariaLabel: 'Last 3 months' },
  { value: '6m', label: '6M', ariaLabel: 'Last 6 months' },
  { value: '1y', label: '1Y', ariaLabel: 'Last 1 year' },
  { value: 'all', label: 'All', ariaLabel: 'All recorded history' },
]

export interface WeightSummaryMetrics {
  totalChangeKg: number | null
  totalChangePct: number | null
  previousChangeKg: number | null
  previousChangePct: number | null
}

export interface WeightHistoryEntry extends WeightMeasurement {
  previousWeightKg: number | null
  deltaFromPreviousKg: number | null
  deltaFromPreviousPct: number | null
  isBaseline: boolean
}

export interface WeightFormFields {
  weightKg: string
  measuredOn: string
  note: string
}

export type WeightValidationResult =
  | { ok: true; value: CreateWeightInput }
  | { ok: false; details: Record<string, string> }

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

export function getTodayInTimezone(timezone?: string): string {
  const candidates = [
    timezone && timezone.trim().length > 0 ? timezone.trim() : DEFAULT_TIMEZONE,
    DEFAULT_TIMEZONE,
    'UTC',
  ]
  for (const candidate of candidates) {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: candidate,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(new Date())
      const values = Object.fromEntries(
        parts
          .filter((part) => part.type !== 'literal')
          .map((part) => [part.type, part.value]),
      )
      return `${values.year}-${values.month}-${values.day}`
    } catch {
      continue
    }
  }
  return new Date().toISOString().slice(0, 10)
}

export function shiftDateDays(dateStr: string, days: number): string {
  const [year, month, day] = dateStr.split('-').map(Number)
  const date = new Date(0)
  date.setUTCFullYear(year, month - 1, day + days)
  return date.toISOString().slice(0, 10)
}

export function shiftDateMonths(dateStr: string, months: number): string {
  const [year, month, day] = dateStr.split('-').map(Number)
  const target = new Date(0)
  target.setUTCFullYear(year, month - 1 + months, 1)
  const maxDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate()
  target.setUTCDate(Math.min(day, maxDay))
  return target.toISOString().slice(0, 10)
}

export function computeDeltaKg(
  currentKg: number,
  baselineKg: number,
): number | null {
  if (!Number.isFinite(currentKg) || !Number.isFinite(baselineKg)) return null
  return Math.round((currentKg - baselineKg) * 10) / 10
}

export function computePercentageChange(
  currentKg: number,
  baselineKg: number,
): number | null {
  if (
    !Number.isFinite(currentKg) ||
    !Number.isFinite(baselineKg) ||
    baselineKg <= 0
  ) {
    return null
  }
  return Math.round(((currentKg - baselineKg) / baselineKg) * 1000) / 10
}

export function formatWeightKg(value: number): string {
  return `${value.toFixed(1)} kg`
}

export function formatSignedKg(value: number): string {
  const rounded = Math.round(value * 10) / 10
  const normalized = Object.is(rounded, -0) ? 0 : rounded
  const sign = normalized > 0 ? '+' : ''
  return `${sign}${normalized.toFixed(1)} kg`
}

export function formatSignedPercent(value: number): string {
  const rounded = Math.round(value * 10) / 10
  const normalized = Object.is(rounded, -0) ? 0 : rounded
  const sign = normalized > 0 ? '+' : ''
  return `${sign}${normalized.toFixed(1)}%`
}

export function getRangeStartDate(
  range: WeightRange,
  todayStr: string,
): string | null {
  switch (range) {
    case '7d':
      return shiftDateDays(todayStr, -6)
    case '30d':
      return shiftDateDays(todayStr, -29)
    case '3m':
      return shiftDateMonths(todayStr, -3)
    case '6m':
      return shiftDateMonths(todayStr, -6)
    case '1y':
      return shiftDateMonths(todayStr, -12)
    case 'all':
      return null
  }
}

export function filterMeasurementsByRange(
  measurements: readonly WeightMeasurement[],
  range: WeightRange,
  todayStr: string,
): WeightMeasurement[] {
  const startDate = getRangeStartDate(range, todayStr)
  const filtered =
    startDate === null
      ? [...measurements]
      : measurements.filter(
          (entry) =>
            entry.measuredOn >= startDate && entry.measuredOn <= todayStr,
        )
  return filtered.sort((a, b) =>
    a.measuredOn === b.measuredOn
      ? a.id - b.id
      : a.measuredOn.localeCompare(b.measuredOn),
  )
}

export function computeWeightSummary(
  stats: WeightStats | null,
): WeightSummaryMetrics {
  if (!stats || stats.count < 2 || !stats.latest) {
    return {
      totalChangeKg: null,
      totalChangePct: null,
      previousChangeKg: null,
      previousChangePct: null,
    }
  }

  const totalChangeKg = stats.first
    ? computeDeltaKg(stats.latest.weightKg, stats.first.weightKg)
    : null
  const totalChangePct = stats.first
    ? computePercentageChange(stats.latest.weightKg, stats.first.weightKg)
    : null

  const previousChangeKg = stats.previous
    ? computeDeltaKg(stats.latest.weightKg, stats.previous.weightKg)
    : null
  const previousChangePct = stats.previous
    ? computePercentageChange(stats.latest.weightKg, stats.previous.weightKg)
    : null

  return {
    totalChangeKg,
    totalChangePct,
    previousChangeKg,
    previousChangePct,
  }
}

export function buildHistoryWithDeltas(
  measurements: readonly WeightMeasurement[],
): WeightHistoryEntry[] {
  const chronological = [...measurements].sort((a, b) =>
    a.measuredOn === b.measuredOn
      ? a.id - b.id
      : a.measuredOn.localeCompare(b.measuredOn),
  )

  const enriched: WeightHistoryEntry[] = chronological.map((entry, index) => {
    const previous = index > 0 ? chronological[index - 1] : null
    return {
      ...entry,
      previousWeightKg: previous ? previous.weightKg : null,
      deltaFromPreviousKg: previous
        ? computeDeltaKg(entry.weightKg, previous.weightKg)
        : null,
      deltaFromPreviousPct: previous
        ? computePercentageChange(entry.weightKg, previous.weightKg)
        : null,
      isBaseline: index === 0,
    }
  })

  return enriched.reverse()
}

export function formatShortDate(dateStr: string): string {
  if (!isStrictDate(dateStr)) return dateStr
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${dateStr}T12:00:00Z`))
}

export function formatEditorialDate(dateStr: string): string {
  if (!isStrictDate(dateStr)) return dateStr
  return new Intl.DateTimeFormat(undefined, {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${dateStr}T12:00:00Z`))
}

export function validateWeightForm(
  fields: WeightFormFields,
  todayStr: string,
): WeightValidationResult {
  const details: Record<string, string> = {}

  const rawWeight = fields.weightKg.trim().replace(',', '.')
  const parsedWeight = Number(rawWeight)
  if (
    rawWeight.length === 0 ||
    !Number.isFinite(parsedWeight) ||
    parsedWeight < DEFAULT_WEIGHT_MIN_KG ||
    parsedWeight > DEFAULT_WEIGHT_MAX_KG
  ) {
    details.weightKg = `Enter a weight between ${DEFAULT_WEIGHT_MIN_KG} and ${DEFAULT_WEIGHT_MAX_KG} kg.`
  }

  const measuredOn = fields.measuredOn.trim()
  if (!isStrictDate(measuredOn)) {
    details.measuredOn = 'Choose a valid date in YYYY-MM-DD format.'
  } else if (measuredOn > todayStr) {
    details.measuredOn = 'Measurement date cannot be in the future.'
  }

  const note = fields.note.trim()
  if (note.length > MAX_WEIGHT_NOTE_LENGTH) {
    details.note = `Note must be at most ${MAX_WEIGHT_NOTE_LENGTH} characters.`
  }

  if (Object.keys(details).length > 0) {
    return { ok: false, details }
  }

  return {
    ok: true,
    value: {
      weightKg: Math.round(parsedWeight * 100) / 100,
      measuredOn,
      note: note.length > 0 ? note : null,
    },
  }
}
