import { getDatabase } from "../database";
import { getLocalDate, validateTimezone } from "../utils/date";

export interface Habit {
  id: number;
  name: string;
  isActive: boolean;
  archivedAt: string | null;
  createdAt: string;
  completedToday: boolean;
  completionCount: number;
}

interface HabitRow {
  id: number;
  name: string;
  is_active: number;
  archived_at: string | null;
  created_at: string;
  completed_today: number;
  completion_count: number;
}

function mapHabit(row: HabitRow): Habit {
  return {
    id: row.id,
    name: row.name,
    isActive: row.is_active === 1,
    archivedAt: row.archived_at,
    createdAt: row.created_at,
    completedToday: row.completed_today === 1,
    completionCount: row.completion_count,
  };
}

export function getHabits(
  userId: number,
  localDate: string,
  includeArchived = false,
): Habit[] {
  const rows = getDatabase()
    .prepare(`
      SELECT h.id, h.name, h.is_active, h.archived_at, h.created_at,
        EXISTS (
          SELECT 1 FROM habit_completions hc
          WHERE hc.habit_id = h.id
            AND hc.user_id = h.user_id
            AND hc.completion_date = ?
        ) AS completed_today,
        (SELECT COUNT(*) FROM habit_completions hc
          WHERE hc.habit_id = h.id AND hc.user_id = h.user_id
        ) AS completion_count
      FROM daily_habits h
      WHERE h.user_id = ?
        ${includeArchived ? "" : "AND h.archived_at IS NULL"}
      ORDER BY h.is_active DESC, h.created_at DESC, h.id DESC
    `)
    .all(localDate, userId) as HabitRow[];
  return rows.map(mapHabit);
}

export function createHabit(
  userId: number,
  name: string,
): Habit | undefined {
  const db = getDatabase();
  const insert = db.prepare(`
    INSERT INTO daily_habits (user_id, name)
    VALUES (?, ?)
  `);
  const result = insert.run(userId, name);
  return getHabits(userId, getTodayForUser(userId)).find(
    (habit) => habit.id === Number(result.lastInsertRowid),
  );
}

export function getHabitForUser(
  userId: number,
  habitId: number,
  localDate?: string,
): Habit | undefined {
  const row = localDate
    ? (getDatabase()
        .prepare(`
          SELECT h.id, h.name, h.is_active, h.archived_at, h.created_at,
            EXISTS (
              SELECT 1 FROM habit_completions hc
              WHERE hc.habit_id = h.id
                AND hc.user_id = h.user_id
                AND hc.completion_date = ?
            ) AS completed_today,
            (SELECT COUNT(*) FROM habit_completions hc
              WHERE hc.habit_id = h.id AND hc.user_id = h.user_id
            ) AS completion_count
          FROM daily_habits h
          WHERE h.id = ? AND h.user_id = ?
        `)
        .get(localDate, habitId, userId) as HabitRow | undefined)
    : (getDatabase()
        .prepare(`
          SELECT h.id, h.name, h.is_active, h.archived_at, h.created_at,
            0 AS completed_today,
            (SELECT COUNT(*) FROM habit_completions hc
              WHERE hc.habit_id = h.id AND hc.user_id = h.user_id
            ) AS completion_count
          FROM daily_habits h
          WHERE h.id = ? AND h.user_id = ?
        `)
        .get(habitId, userId) as HabitRow | undefined);
  return row ? mapHabit(row) : undefined;
}

export function updateHabitName(
  userId: number,
  habitId: number,
  name: string,
  localDate?: string,
): Habit | undefined {
  const existing = getHabitForUser(userId, habitId, localDate);
  if (!existing || existing.archivedAt !== null) return undefined;

  const db = getDatabase();
  const result = db.prepare(`
    UPDATE daily_habits
    SET name = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    WHERE id = ? AND user_id = ? AND archived_at IS NULL
  `).run(name, habitId, userId);
  return result.changes > 0
    ? getHabitForUser(userId, habitId, localDate)
    : undefined;
}

export function archiveHabit(
  userId: number,
  habitId: number,
  localDate?: string,
): Habit | undefined {
  const existing = getHabitForUser(userId, habitId, localDate);
  if (!existing) return undefined;
  if (existing.archivedAt !== null) return existing;

  const db = getDatabase();
  const result = db.prepare(`
    UPDATE daily_habits
    SET is_active = 0,
        archived_at = COALESCE(
          archived_at,
          strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
        ),
        updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    WHERE id = ? AND user_id = ?
  `).run(habitId, userId);
  return result.changes > 0
    ? getHabitForUser(userId, habitId, localDate)
    : undefined;
}

export function setHabitCompletion(
  userId: number,
  habitId: number,
  completionDate: string,
): boolean {
  const db = getDatabase();
  const habit = db.prepare(`
    SELECT 1
    FROM daily_habits
    WHERE id = ? AND user_id = ? AND is_active = 1 AND archived_at IS NULL
  `).get(habitId, userId);
  if (!habit) return false;

  db.prepare(`
    INSERT OR IGNORE INTO habit_completions (
      habit_id, user_id, completion_date
    )
    VALUES (?, ?, ?)
  `).run(habitId, userId, completionDate);
  return true;
}

export function removeHabitCompletion(
  userId: number,
  habitId: number,
  completionDate: string,
): boolean {
  if (!getHabitForUser(userId, habitId)) return false;

  getDatabase().prepare(`
    DELETE FROM habit_completions
    WHERE habit_id = ? AND user_id = ? AND completion_date = ?
  `).run(habitId, userId, completionDate);
  return true;
}

export function getTodayForUser(userId: number): string {
  const row = getDatabase()
    .prepare("SELECT timezone FROM user_onboarding WHERE user_id = ?")
    .get(userId) as { timezone: string } | undefined;
  if (!row?.timezone) {
    throw new Error("A timezone is required for dashboard date handling.");
  }
  if (!validateTimezone(row.timezone)) {
    throw new Error("The user's timezone is invalid.");
  }
  return getLocalDate(row.timezone);
}
