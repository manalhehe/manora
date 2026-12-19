export type WaterUnit = 'ml' | 'oz'

export interface WaterSettings {
  dailyGoalMl: number
  preferredUnit: WaterUnit
  remindersEnabled: boolean
  reminderIntervalMinutes: number
  reminderStartTime: string
  reminderEndTime: string
  deliveryAvailable: boolean
  updatedAt: string | null
}

export interface WaterEntry {
  id: number
  amountMl: number
  consumedOn: string
  consumedTime: string | null
  createdAt: string
  updatedAt: string
}

export interface WaterDailySummary {
  date: string
  totalMl: number
  goalMl: number
  remainingMl: number
  overGoalMl: number
  progressPct: number
  entryCount: number
  goalMet: boolean
}

export interface WaterHistoryDay {
  date: string
  totalMl: number
  entryCount: number
  goalMet: boolean
}

export interface WaterDayResponse {
  date: string
  entries: WaterEntry[]
  summary: WaterDailySummary
  settings: WaterSettings
}

export interface WaterHistoryResponse {
  from: string
  to: string
  days: WaterHistoryDay[]
  settings: WaterSettings
}

export interface WaterSettingsResponse {
  settings: WaterSettings
}

export interface CreateWaterEntryInput {
  amount: number
  unit: WaterUnit
  consumedOn: string
  consumedTime?: string | null
  clientRequestId?: string
}

export interface UpdateWaterEntryInput {
  amount?: number
  unit?: WaterUnit
  consumedOn?: string
  consumedTime?: string | null
}

export interface UpdateWaterSettingsInput {
  dailyGoal?: number
  goalUnit?: WaterUnit
  dailyGoalMl?: number
  preferredUnit?: WaterUnit
  remindersEnabled?: boolean
  reminderIntervalMinutes?: number
  reminderStartTime?: string
  reminderEndTime?: string
}

export interface WaterEntryMutationResponse {
  entry: WaterEntry
  summary: WaterDailySummary
  deduplicated?: boolean
}
