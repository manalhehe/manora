import type { WaterUnit } from '../types/water'

export const ML_PER_US_FL_OZ = 29.5735295625
export const WATER_MIN_ENTRY_ML = 10
export const WATER_MAX_ENTRY_ML = 5000
export const WATER_MIN_GOAL_ML = 250
export const WATER_MAX_GOAL_ML = 10000
export const WATER_MIN_REMINDER_MINUTES = 30
export const WATER_MAX_REMINDER_MINUTES = 480
export const DEFAULT_TIMEZONE = 'Africa/Casablanca'

const TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/

export interface WaterQuickAddPreset {
  amount: number
  unit: WaterUnit
  label: string
  sublabel: string
}

export const WATER_QUICK_ADD_PRESETS: Record<
  WaterUnit,
  readonly WaterQuickAddPreset[]
> = {
  ml: [
    { amount: 150, unit: 'ml', label: '+150 ml', sublabel: 'Small cup' },
    { amount: 250, unit: 'ml', label: '+250 ml', sublabel: 'Glass' },
    { amount: 350, unit: 'ml', label: '+350 ml', sublabel: 'Mug' },
    { amount: 500, unit: 'ml', label: '+500 ml', sublabel: 'Bottle' },
  ],
  oz: [
    { amount: 8, unit: 'oz', label: '+8 oz', sublabel: 'Cup' },
    { amount: 12, unit: 'oz', label: '+12 oz', sublabel: 'Glass' },
    { amount: 16, unit: 'oz', label: '+16 oz', sublabel: 'Pint' },
    { amount: 24, unit: 'oz', label: '+24 oz', sublabel: 'Bottle' },
  ],
}

export function mlToOz(ml: number): number {
  return Math.round((ml / ML_PER_US_FL_OZ) * 10) / 10
}

export function ozToMl(oz: number): number {
  return Math.round(oz * ML_PER_US_FL_OZ)
}

export function toDisplayAmount(amountMl: number, unit: WaterUnit): number {
  return unit === 'oz' ? mlToOz(amountMl) : Math.round(amountMl)
}

export function formatWaterAmount(amountMl: number, unit: WaterUnit): string {
  if (unit === 'oz') {
    const oz = mlToOz(amountMl)
    return `${Number.isInteger(oz) ? oz.toFixed(0) : oz.toFixed(1)} oz`
  }
  return `${Math.round(amountMl).toLocaleString('en-US')} ml`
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
  const shifted = new Date(0)
  shifted.setUTCFullYear(year, month - 1, day + days)
  return shifted.toISOString().slice(0, 10)
}

export function getCurrentTimeInTimezone(timezone?: string): string {
  const candidates = [
    timezone && timezone.trim().length > 0 ? timezone.trim() : DEFAULT_TIMEZONE,
    DEFAULT_TIMEZONE,
    'UTC',
  ]
  for (const candidate of candidates) {
    try {
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: candidate,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).formatToParts(new Date())
      const values = Object.fromEntries(
        parts
          .filter((part) => part.type !== 'literal')
          .map((part) => [part.type, part.value]),
      )
      const hour = values.hour === '24' ? '00' : values.hour
      return `${hour}:${values.minute}`
    } catch {
      continue
    }
  }
  return new Date().toISOString().slice(11, 16)
}

export function formatShortWeekday(dateStr: string): string {
  if (!isStrictDate(dateStr)) return dateStr
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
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

export function createClientRequestId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID()
  }
  return `water_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
}

export function validateWaterAmountInput(
  rawValue: string,
  unit: WaterUnit,
  minMl = WATER_MIN_ENTRY_ML,
  maxMl = WATER_MAX_ENTRY_ML,
): { ok: true; amount: number; amountMl: number } | { ok: false; error: string } {
  const normalized = rawValue.trim().replace(',', '.')
  const parsed = Number(normalized)
  if (normalized.length === 0 || !Number.isFinite(parsed) || parsed <= 0) {
    return { ok: false, error: 'Enter a positive amount.' }
  }
  const amountMl = unit === 'oz' ? ozToMl(parsed) : Math.round(parsed)
  if (amountMl < minMl || amountMl > maxMl) {
    const minDisplay = formatWaterAmount(minMl, unit)
    const maxDisplay = formatWaterAmount(maxMl, unit)
    return {
      ok: false,
      error: `Enter an amount between ${minDisplay} and ${maxDisplay}.`,
    }
  }
  return { ok: true, amount: parsed, amountMl }
}

export function validateWaterEntryForm(
  fields: {
    amount: string
    unit: WaterUnit
    consumedOn: string
    consumedTime: string
  },
  todayStr: string,
):
  | {
      ok: true
      value: {
        amount: number
        unit: WaterUnit
        consumedOn: string
        consumedTime: string | null
      }
    }
  | { ok: false; details: Record<string, string> } {
  const details: Record<string, string> = {}

  const amountCheck = validateWaterAmountInput(fields.amount, fields.unit)
  if (!amountCheck.ok) {
    details.amount = amountCheck.error
  }

  const consumedOn = fields.consumedOn.trim()
  if (!isStrictDate(consumedOn)) {
    details.consumedOn = 'Choose a valid date in YYYY-MM-DD format.'
  } else if (consumedOn > todayStr) {
    details.consumedOn = 'Date cannot be in the future.'
  }

  const consumedTime = fields.consumedTime.trim()
  if (consumedTime.length > 0 && !TIME_PATTERN.test(consumedTime)) {
    details.consumedTime = 'Use HH:MM 24-hour format.'
  }

  if (Object.keys(details).length > 0 || !amountCheck.ok) {
    return { ok: false, details }
  }

  return {
    ok: true,
    value: {
      amount: amountCheck.amount,
      unit: fields.unit,
      consumedOn,
      consumedTime: consumedTime.length > 0 ? consumedTime : null,
    },
  }
}

export function validateWaterSettingsForm(fields: {
  dailyGoal: string
  unit: WaterUnit
  reminderIntervalMinutes: string
  reminderStartTime: string
  reminderEndTime: string
}): { ok: true; dailyGoal: number; interval: number } | { ok: false; details: Record<string, string> } {
  const details: Record<string, string> = {}

  const goalCheck = validateWaterAmountInput(
    fields.dailyGoal,
    fields.unit,
    WATER_MIN_GOAL_ML,
    WATER_MAX_GOAL_ML,
  )
  if (!goalCheck.ok) {
    details.dailyGoal = goalCheck.error
  }

  const interval = Number(fields.reminderIntervalMinutes)
  if (
    !Number.isInteger(interval) ||
    interval < WATER_MIN_REMINDER_MINUTES ||
    interval > WATER_MAX_REMINDER_MINUTES
  ) {
    details.reminderIntervalMinutes = `Choose between ${WATER_MIN_REMINDER_MINUTES} and ${WATER_MAX_REMINDER_MINUTES} minutes.`
  }

  const start = fields.reminderStartTime.trim()
  const end = fields.reminderEndTime.trim()
  if (!TIME_PATTERN.test(start)) {
    details.reminderStartTime = 'Use HH:MM 24-hour format.'
  }
  if (!TIME_PATTERN.test(end)) {
    details.reminderEndTime = 'Use HH:MM 24-hour format.'
  }
  if (TIME_PATTERN.test(start) && TIME_PATTERN.test(end) && start >= end) {
    details.reminderEndTime = 'End time must be after start time.'
  }

  if (Object.keys(details).length > 0 || !goalCheck.ok) {
    return { ok: false, details }
  }

  return { ok: true, dailyGoal: goalCheck.amount, interval }
}
