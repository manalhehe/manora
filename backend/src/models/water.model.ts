import { getDatabase } from "../database";

export type WaterUnit = "ml" | "oz";

export interface WaterSettings {
  dailyGoalMl: number;
  preferredUnit: WaterUnit;
  remindersEnabled: boolean;
  reminderIntervalMinutes: number;
  reminderStartTime: string;
  reminderEndTime: string;
  deliveryAvailable: boolean;
  updatedAt: string | null;
}

export interface WaterEntry {
  id: number;
  amountMl: number;
  consumedOn: string;
  consumedTime: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WaterDailySummary {
  date: string;
  totalMl: number;
  goalMl: number;
  remainingMl: number;
  overGoalMl: number;
  progressPct: number;
  entryCount: number;
  goalMet: boolean;
}

export interface WaterHistoryDay {
  date: string;
  totalMl: number;
  entryCount: number;
  goalMet: boolean;
}

export const DEFAULT_WATER_SETTINGS: Omit<WaterSettings, "updatedAt"> = {
  dailyGoalMl: 2000,
  preferredUnit: "ml",
  remindersEnabled: false,
  reminderIntervalMinutes: 120,
  reminderStartTime: "08:00",
  reminderEndTime: "21:00",
  deliveryAvailable: false,
};

interface WaterSettingsRow {
  daily_goal_ml: number;
  preferred_unit: WaterUnit;
  reminders_enabled: number;
  reminder_interval_minutes: number;
  reminder_start_time: string;
  reminder_end_time: string;
  updated_at: string;
}

interface WaterEntryRow {
  id: number;
  amount_ml: number;
  consumed_on: string;
  consumed_time: string | null;
  created_at: string;
  updated_at: string;
}

interface WaterHistoryRow {
  consumed_on: string;
  total_ml: number;
  entry_count: number;
}

function mapSettings(row: WaterSettingsRow | undefined): WaterSettings {
  if (!row) {
    return {
      ...DEFAULT_WATER_SETTINGS,
      updatedAt: null,
    };
  }
  return {
    dailyGoalMl: row.daily_goal_ml,
    preferredUnit: row.preferred_unit,
    remindersEnabled: row.reminders_enabled === 1,
    reminderIntervalMinutes: row.reminder_interval_minutes,
    reminderStartTime: row.reminder_start_time,
    reminderEndTime: row.reminder_end_time,
    deliveryAvailable: false,
    updatedAt: row.updated_at,
  };
}

function mapEntry(row: WaterEntryRow): WaterEntry {
  return {
    id: row.id,
    amountMl: row.amount_ml,
    consumedOn: row.consumed_on,
    consumedTime: row.consumed_time,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error.code === "SQLITE_CONSTRAINT_UNIQUE" ||
      error.code === "SQLITE_CONSTRAINT")
  );
}

export function getWaterSettings(userId: number): WaterSettings {
  const row = getDatabase()
    .prepare(`
      SELECT
        daily_goal_ml,
        preferred_unit,
        reminders_enabled,
        reminder_interval_minutes,
        reminder_start_time,
        reminder_end_time,
        updated_at
      FROM water_settings
      WHERE user_id = ?
    `)
    .get(userId) as WaterSettingsRow | undefined;

  return mapSettings(row);
}

export function upsertWaterSettings(
  userId: number,
  values: {
    dailyGoalMl?: number;
    preferredUnit?: WaterUnit;
    remindersEnabled?: boolean;
    reminderIntervalMinutes?: number;
    reminderStartTime?: string;
    reminderEndTime?: string;
  },
): WaterSettings {
  const current = getWaterSettings(userId);
  const next = {
    dailyGoalMl: values.dailyGoalMl ?? current.dailyGoalMl,
    preferredUnit: values.preferredUnit ?? current.preferredUnit,
    remindersEnabled: values.remindersEnabled ?? current.remindersEnabled,
    reminderIntervalMinutes:
      values.reminderIntervalMinutes ?? current.reminderIntervalMinutes,
    reminderStartTime: values.reminderStartTime ?? current.reminderStartTime,
    reminderEndTime: values.reminderEndTime ?? current.reminderEndTime,
  };

  getDatabase()
    .prepare(`
      INSERT INTO water_settings (
        user_id,
        daily_goal_ml,
        preferred_unit,
        reminders_enabled,
        reminder_interval_minutes,
        reminder_start_time,
        reminder_end_time
      )
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        daily_goal_ml = excluded.daily_goal_ml,
        preferred_unit = excluded.preferred_unit,
        reminders_enabled = excluded.reminders_enabled,
        reminder_interval_minutes = excluded.reminder_interval_minutes,
        reminder_start_time = excluded.reminder_start_time,
        reminder_end_time = excluded.reminder_end_time,
        updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    `)
    .run(
      userId,
      next.dailyGoalMl,
      next.preferredUnit,
      next.remindersEnabled ? 1 : 0,
      next.reminderIntervalMinutes,
      next.reminderStartTime,
      next.reminderEndTime,
    );

  return getWaterSettings(userId);
}

export function listWaterEntriesForDate(
  userId: number,
  date: string,
): WaterEntry[] {
  const rows = getDatabase()
    .prepare(`
      SELECT
        id,
        amount_ml,
        consumed_on,
        consumed_time,
        created_at,
        updated_at
      FROM water_entries
      WHERE user_id = ? AND consumed_on = ?
      ORDER BY COALESCE(consumed_time, '99:99') DESC, id DESC
    `)
    .all(userId, date) as WaterEntryRow[];

  return rows.map(mapEntry);
}

export function getWaterDailySummary(
  userId: number,
  date: string,
): WaterDailySummary {
  const settings = getWaterSettings(userId);
  const row = getDatabase()
    .prepare(`
      SELECT
        COALESCE(SUM(amount_ml), 0) AS total_ml,
        COUNT(*) AS entry_count
      FROM water_entries
      WHERE user_id = ? AND consumed_on = ?
    `)
    .get(userId, date) as { total_ml: number; entry_count: number };

  const totalMl = row.total_ml;
  const goalMl = settings.dailyGoalMl;
  const remainingMl = Math.max(0, goalMl - totalMl);
  const overGoalMl = Math.max(0, totalMl - goalMl);
  const progressPct =
    goalMl > 0 ? Math.round((totalMl / goalMl) * 1000) / 10 : 0;

  return {
    date,
    totalMl,
    goalMl,
    remainingMl,
    overGoalMl,
    progressPct,
    entryCount: row.entry_count,
    goalMet: totalMl >= goalMl,
  };
}

export function listWaterHistory(
  userId: number,
  from: string,
  to: string,
): WaterHistoryDay[] {
  const settings = getWaterSettings(userId);
  const rows = getDatabase()
    .prepare(`
      SELECT
        consumed_on,
        SUM(amount_ml) AS total_ml,
        COUNT(*) AS entry_count
      FROM water_entries
      WHERE user_id = ? AND consumed_on >= ? AND consumed_on <= ?
      GROUP BY consumed_on
      ORDER BY consumed_on ASC
    `)
    .all(userId, from, to) as WaterHistoryRow[];

  return rows.map((row) => ({
    date: row.consumed_on,
    totalMl: row.total_ml,
    entryCount: row.entry_count,
    goalMet: row.total_ml >= settings.dailyGoalMl,
  }));
}

export function getWaterEntry(
  userId: number,
  entryId: number,
): WaterEntry | undefined {
  const row = getDatabase()
    .prepare(`
      SELECT
        id,
        amount_ml,
        consumed_on,
        consumed_time,
        created_at,
        updated_at
      FROM water_entries
      WHERE id = ? AND user_id = ?
    `)
    .get(entryId, userId) as WaterEntryRow | undefined;

  return row ? mapEntry(row) : undefined;
}

function getWaterEntryByRequestId(
  userId: number,
  clientRequestId: string,
): WaterEntry | undefined {
  const row = getDatabase()
    .prepare(`
      SELECT
        id,
        amount_ml,
        consumed_on,
        consumed_time,
        created_at,
        updated_at
      FROM water_entries
      WHERE user_id = ? AND client_request_id = ?
    `)
    .get(userId, clientRequestId) as WaterEntryRow | undefined;

  return row ? mapEntry(row) : undefined;
}

export function createWaterEntry(
  userId: number,
  values: {
    amountMl: number;
    consumedOn: string;
    consumedTime: string | null;
    clientRequestId: string | null;
  },
): { entry: WaterEntry; deduplicated: boolean } {
  if (values.clientRequestId) {
    const existing = getWaterEntryByRequestId(userId, values.clientRequestId);
    if (existing) {
      return { entry: existing, deduplicated: true };
    }
  }

  try {
    const result = getDatabase()
      .prepare(`
        INSERT INTO water_entries (
          user_id,
          amount_ml,
          consumed_on,
          consumed_time,
          client_request_id
        )
        VALUES (?, ?, ?, ?, ?)
      `)
      .run(
        userId,
        values.amountMl,
        values.consumedOn,
        values.consumedTime,
        values.clientRequestId,
      );

    return {
      entry: getWaterEntry(userId, Number(result.lastInsertRowid))!,
      deduplicated: false,
    };
  } catch (error) {
    if (values.clientRequestId && isUniqueConstraintError(error)) {
      const existing = getWaterEntryByRequestId(userId, values.clientRequestId);
      if (existing) {
        return { entry: existing, deduplicated: true };
      }
    }
    throw error;
  }
}

export function updateWaterEntry(
  userId: number,
  entryId: number,
  values: {
    amountMl?: number;
    consumedOn?: string;
    consumedTime?: string | null;
  },
): WaterEntry | undefined {
  const existing = getWaterEntry(userId, entryId);
  if (!existing) return undefined;

  const next = {
    amountMl: values.amountMl ?? existing.amountMl,
    consumedOn: values.consumedOn ?? existing.consumedOn,
    consumedTime:
      "consumedTime" in values
        ? (values.consumedTime ?? null)
        : existing.consumedTime,
  };

  getDatabase()
    .prepare(`
      UPDATE water_entries
      SET amount_ml = ?,
          consumed_on = ?,
          consumed_time = ?,
          updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      WHERE id = ? AND user_id = ?
    `)
    .run(next.amountMl, next.consumedOn, next.consumedTime, entryId, userId);

  return getWaterEntry(userId, entryId);
}

export function deleteWaterEntry(
  userId: number,
  entryId: number,
): WaterEntry | undefined {
  const existing = getWaterEntry(userId, entryId);
  if (!existing) return undefined;

  const result = getDatabase()
    .prepare(`
      DELETE FROM water_entries
      WHERE id = ? AND user_id = ?
    `)
    .run(entryId, userId);

  return result.changes > 0 ? existing : undefined;
}
