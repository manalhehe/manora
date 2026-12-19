import { getDatabase } from "../database";

export interface Activity {
  id: number;
  activityCode: string;
  durationMinutes: number;
  activityDate: string;
  createdAt: string;
}

interface ActivityRow {
  id: number;
  activity_code: string;
  duration_minutes: number;
  activity_date: string;
  created_at: string;
}

function mapActivity(row: ActivityRow): Activity {
  return {
    id: row.id,
    activityCode: row.activity_code,
    durationMinutes: row.duration_minutes,
    activityDate: row.activity_date,
    createdAt: row.created_at,
  };
}

export function listActivities(
  userId: number,
  from?: string,
  to?: string,
): Activity[] {
  const db = getDatabase();
  const conditions = ["user_id = ?"];
  const parameters: (number | string)[] = [userId];
  if (from !== undefined) {
    conditions.push("activity_date >= ?");
    parameters.push(from);
  }
  if (to !== undefined) {
    conditions.push("activity_date <= ?");
    parameters.push(to);
  }
  return (db.prepare(`
    SELECT id, activity_code, duration_minutes, activity_date, created_at
    FROM activities
    WHERE ${conditions.join(" AND ")}
    ORDER BY activity_date DESC, id DESC
  `).all(...parameters) as ActivityRow[]).map(mapActivity);
}

export function createActivity(
  userId: number,
  activityCode: string,
  durationMinutes: number,
  activityDate: string,
): Activity {
  const db = getDatabase();
  const result = db.prepare(`
    INSERT INTO activities (
      user_id, activity_code, duration_minutes, activity_date
    )
    VALUES (?, ?, ?, ?)
  `).run(userId, activityCode, durationMinutes, activityDate);
  return getActivity(userId, Number(result.lastInsertRowid))!;
}

export function getActivity(
  userId: number,
  activityId: number,
): Activity | undefined {
  const row = getDatabase().prepare(`
    SELECT id, activity_code, duration_minutes, activity_date, created_at
    FROM activities
    WHERE id = ? AND user_id = ?
  `).get(activityId, userId) as ActivityRow | undefined;
  return row ? mapActivity(row) : undefined;
}

export function updateActivity(
  userId: number,
  activityId: number,
  values: {
    activityCode?: string;
    durationMinutes?: number;
    activityDate?: string;
  },
): Activity | undefined {
  const existing = getActivity(userId, activityId);
  if (!existing) return undefined;
  const next = {
    activityCode: values.activityCode ?? existing.activityCode,
    durationMinutes: values.durationMinutes ?? existing.durationMinutes,
    activityDate: values.activityDate ?? existing.activityDate,
  };
  getDatabase().prepare(`
    UPDATE activities
    SET activity_code = ?,
        duration_minutes = ?,
        activity_date = ?,
        updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    WHERE id = ? AND user_id = ?
  `).run(
    next.activityCode,
    next.durationMinutes,
    next.activityDate,
    activityId,
    userId,
  );
  return getActivity(userId, activityId);
}

export function deleteActivity(
  userId: number,
  activityId: number,
): boolean {
  if (!getActivity(userId, activityId)) return false;

  const result = getDatabase().prepare(`
    DELETE FROM activities
    WHERE id = ? AND user_id = ?
  `).run(activityId, userId);
  return result.changes > 0;
}
