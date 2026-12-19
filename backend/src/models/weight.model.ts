import { getDatabase } from "../database";

export interface WeightMeasurement {
  id: number;
  weightKg: number;
  measuredOn: string;
  note: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WeightStats {
  count: number;
  latest: WeightMeasurement | null;
  previous: WeightMeasurement | null;
  first: WeightMeasurement | null;
  totalChangeKg: number | null;
  previousChangeKg: number | null;
}

interface WeightMeasurementRow {
  id: number;
  weight_kg: number;
  measured_on: string;
  note: string | null;
  created_at: string;
  updated_at: string;
}

function mapMeasurement(row: WeightMeasurementRow): WeightMeasurement {
  return {
    id: row.id,
    weightKg: row.weight_kg,
    measuredOn: row.measured_on,
    note: row.note,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function roundKg(value: number): number {
  return Math.round(value * 100) / 100;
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

export class DuplicateWeightDateError extends Error {
  constructor() {
    super("A weight measurement already exists for this date.");
    this.name = "DuplicateWeightDateError";
  }
}

export function listWeightMeasurements(
  userId: number,
  options?: {
    from?: string;
    to?: string;
    order?: "asc" | "desc";
  },
): WeightMeasurement[] {
  const db = getDatabase();
  const conditions = ["user_id = ?"];
  const parameters: (number | string)[] = [userId];

  if (options?.from !== undefined) {
    conditions.push("measured_on >= ?");
    parameters.push(options.from);
  }
  if (options?.to !== undefined) {
    conditions.push("measured_on <= ?");
    parameters.push(options.to);
  }

  const direction = options?.order === "asc" ? "ASC" : "DESC";
  const rows = db
    .prepare(`
      SELECT id, weight_kg, measured_on, note, created_at, updated_at
      FROM weight_measurements
      WHERE ${conditions.join(" AND ")}
      ORDER BY measured_on ${direction}, id ${direction}
    `)
    .all(...parameters) as WeightMeasurementRow[];

  return rows.map(mapMeasurement);
}

export function getWeightMeasurement(
  userId: number,
  measurementId: number,
): WeightMeasurement | undefined {
  const row = getDatabase()
    .prepare(`
      SELECT id, weight_kg, measured_on, note, created_at, updated_at
      FROM weight_measurements
      WHERE id = ? AND user_id = ?
    `)
    .get(measurementId, userId) as WeightMeasurementRow | undefined;

  return row ? mapMeasurement(row) : undefined;
}

export function getWeightStats(userId: number): WeightStats {
  const db = getDatabase();

  const countRow = db
    .prepare(`
      SELECT COUNT(*) AS count
      FROM weight_measurements
      WHERE user_id = ?
    `)
    .get(userId) as { count: number };

  const count = countRow.count;
  if (count === 0) {
    return {
      count: 0,
      latest: null,
      previous: null,
      first: null,
      totalChangeKg: null,
      previousChangeKg: null,
    };
  }

  const recentRows = db
    .prepare(`
      SELECT id, weight_kg, measured_on, note, created_at, updated_at
      FROM weight_measurements
      WHERE user_id = ?
      ORDER BY measured_on DESC, id DESC
      LIMIT 2
    `)
    .all(userId) as WeightMeasurementRow[];

  const firstRow = db
    .prepare(`
      SELECT id, weight_kg, measured_on, note, created_at, updated_at
      FROM weight_measurements
      WHERE user_id = ?
      ORDER BY measured_on ASC, id ASC
      LIMIT 1
    `)
    .get(userId) as WeightMeasurementRow;

  const latest = mapMeasurement(recentRows[0]);
  const previous = recentRows.length > 1 ? mapMeasurement(recentRows[1]) : null;
  const first = mapMeasurement(firstRow);

  return {
    count,
    latest,
    previous,
    first,
    totalChangeKg:
      count >= 2 ? roundKg(latest.weightKg - first.weightKg) : null,
    previousChangeKg: previous
      ? roundKg(latest.weightKg - previous.weightKg)
      : null,
  };
}

export function createWeightMeasurement(
  userId: number,
  values: {
    weightKg: number;
    measuredOn: string;
    note: string | null;
  },
): WeightMeasurement {
  const db = getDatabase();
  try {
    const result = db
      .prepare(`
        INSERT INTO weight_measurements (
          user_id, weight_kg, measured_on, note
        )
        VALUES (?, ?, ?, ?)
      `)
      .run(userId, values.weightKg, values.measuredOn, values.note);
    return getWeightMeasurement(userId, Number(result.lastInsertRowid))!;
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new DuplicateWeightDateError();
    }
    throw error;
  }
}

export function updateWeightMeasurement(
  userId: number,
  measurementId: number,
  values: {
    weightKg?: number;
    measuredOn?: string;
    note?: string | null;
  },
): WeightMeasurement | undefined {
  const existing = getWeightMeasurement(userId, measurementId);
  if (!existing) return undefined;

  const next = {
    weightKg: values.weightKg ?? existing.weightKg,
    measuredOn: values.measuredOn ?? existing.measuredOn,
    note: "note" in values ? (values.note ?? null) : existing.note,
  };

  try {
    getDatabase()
      .prepare(`
        UPDATE weight_measurements
        SET weight_kg = ?,
            measured_on = ?,
            note = ?,
            updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
        WHERE id = ? AND user_id = ?
      `)
      .run(
        next.weightKg,
        next.measuredOn,
        next.note,
        measurementId,
        userId,
      );
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new DuplicateWeightDateError();
    }
    throw error;
  }

  return getWeightMeasurement(userId, measurementId);
}

export function deleteWeightMeasurement(
  userId: number,
  measurementId: number,
): boolean {
  if (!getWeightMeasurement(userId, measurementId)) return false;

  const result = getDatabase()
    .prepare(`
      DELETE FROM weight_measurements
      WHERE id = ? AND user_id = ?
    `)
    .run(measurementId, userId);

  return result.changes > 0;
}
