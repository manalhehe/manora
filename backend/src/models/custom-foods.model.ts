import { getDatabase } from "../database";

export interface CustomFood {
  id: number;
  name: string;
  brand: string | null;
  category: string | null;
  barcode: string | null;
  basisQuantityG: number;
  servingSize: number | null;
  servingUnit: string | null;
  caloriesKcal: number | null;
  proteinG: number | null;
  carbohydratesG: number | null;
  fatG: number | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CustomFoodValues {
  name: string;
  brand: string | null;
  category: string | null;
  barcode: string | null;
  basisQuantityG: number;
  servingSize: number | null;
  servingUnit: string | null;
  caloriesKcal: number | null;
  proteinG: number | null;
  carbohydratesG: number | null;
  fatG: number | null;
  notes: string | null;
}

export type CustomFoodUpdates = Partial<CustomFoodValues>;

interface CustomFoodRow {
  id: number;
  name: string;
  brand: string | null;
  category: string | null;
  barcode: string | null;
  basis_quantity_g: number;
  serving_size: number | null;
  serving_unit: string | null;
  calories_kcal: number | null;
  protein_g: number | null;
  carbohydrates_g: number | null;
  fat_g: number | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

function mapCustomFood(row: CustomFoodRow): CustomFood {
  return {
    id: row.id,
    name: row.name,
    brand: row.brand,
    category: row.category,
    barcode: row.barcode,
    basisQuantityG: row.basis_quantity_g,
    servingSize: row.serving_size,
    servingUnit: row.serving_unit,
    caloriesKcal: row.calories_kcal,
    proteinG: row.protein_g,
    carbohydratesG: row.carbohydrates_g,
    fatG: row.fat_g,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function listCustomFoods(
  userId: number,
  query?: string,
  limit = 50,
): CustomFood[] {
  const db = getDatabase();
  const trimmed = query?.trim();
  if (!trimmed) {
    const rows = db.prepare(`
      SELECT id, name, brand, category, barcode, basis_quantity_g,
        serving_size, serving_unit, calories_kcal, protein_g,
        carbohydrates_g, fat_g, notes, created_at, updated_at
      FROM custom_foods
      WHERE user_id = ?
      ORDER BY updated_at DESC, id DESC
      LIMIT ?
    `).all(userId, limit) as CustomFoodRow[];
    return rows.map(mapCustomFood);
  }

  const pattern = `%${trimmed}%`;
  const rows = db.prepare(`
    SELECT id, name, brand, category, barcode, basis_quantity_g,
      serving_size, serving_unit, calories_kcal, protein_g,
      carbohydrates_g, fat_g, notes, created_at, updated_at
    FROM custom_foods
    WHERE user_id = ?
      AND (
        name LIKE ? COLLATE NOCASE
        OR COALESCE(brand, '') LIKE ? COLLATE NOCASE
        OR COALESCE(category, '') LIKE ? COLLATE NOCASE
        OR COALESCE(barcode, '') = ?
      )
    ORDER BY
      CASE WHEN name LIKE ? COLLATE NOCASE THEN 0 ELSE 1 END,
      updated_at DESC,
      id DESC
    LIMIT ?
  `).all(
    userId,
    pattern,
    pattern,
    pattern,
    trimmed,
    `${trimmed}%`,
    limit,
  ) as CustomFoodRow[];
  return rows.map(mapCustomFood);
}

export function findCustomFoodByBarcode(
  userId: number,
  barcode: string,
): CustomFood | undefined {
  const row = getDatabase().prepare(`
    SELECT id, name, brand, category, barcode, basis_quantity_g,
      serving_size, serving_unit, calories_kcal, protein_g,
      carbohydrates_g, fat_g, notes, created_at, updated_at
    FROM custom_foods
    WHERE user_id = ? AND barcode = ?
    ORDER BY updated_at DESC, id DESC
    LIMIT 1
  `).get(userId, barcode) as CustomFoodRow | undefined;
  return row ? mapCustomFood(row) : undefined;
}

export function getCustomFood(
  userId: number,
  foodId: number,
): CustomFood | undefined {
  const row = getDatabase().prepare(`
    SELECT id, name, brand, category, barcode, basis_quantity_g,
      serving_size, serving_unit, calories_kcal, protein_g,
      carbohydrates_g, fat_g, notes, created_at, updated_at
    FROM custom_foods
    WHERE id = ? AND user_id = ?
  `).get(foodId, userId) as CustomFoodRow | undefined;
  return row ? mapCustomFood(row) : undefined;
}

export function createCustomFood(
  userId: number,
  values: CustomFoodValues,
): CustomFood {
  const result = getDatabase().prepare(`
    INSERT INTO custom_foods (
      user_id, name, brand, category, barcode, basis_quantity_g,
      serving_size, serving_unit, calories_kcal, protein_g,
      carbohydrates_g, fat_g, notes
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    userId,
    values.name,
    values.brand,
    values.category,
    values.barcode,
    values.basisQuantityG,
    values.servingSize,
    values.servingUnit,
    values.caloriesKcal,
    values.proteinG,
    values.carbohydratesG,
    values.fatG,
    values.notes,
  );
  const created = getCustomFood(userId, Number(result.lastInsertRowid));
  if (!created) throw new Error("The new custom food could not be loaded.");
  return created;
}

export function updateCustomFood(
  userId: number,
  foodId: number,
  values: CustomFoodUpdates,
): CustomFood | undefined {
  const existing = getCustomFood(userId, foodId);
  if (!existing) return undefined;

  const next: CustomFoodValues = {
    name: values.name ?? existing.name,
    brand: "brand" in values ? values.brand ?? null : existing.brand,
    category:
      "category" in values ? values.category ?? null : existing.category,
    barcode: "barcode" in values ? values.barcode ?? null : existing.barcode,
    basisQuantityG: values.basisQuantityG ?? existing.basisQuantityG,
    servingSize:
      "servingSize" in values
        ? values.servingSize ?? null
        : existing.servingSize,
    servingUnit:
      "servingUnit" in values
        ? values.servingUnit ?? null
        : existing.servingUnit,
    caloriesKcal:
      "caloriesKcal" in values
        ? values.caloriesKcal ?? null
        : existing.caloriesKcal,
    proteinG:
      "proteinG" in values ? values.proteinG ?? null : existing.proteinG,
    carbohydratesG:
      "carbohydratesG" in values
        ? values.carbohydratesG ?? null
        : existing.carbohydratesG,
    fatG: "fatG" in values ? values.fatG ?? null : existing.fatG,
    notes: "notes" in values ? values.notes ?? null : existing.notes,
  };

  const result = getDatabase().prepare(`
    UPDATE custom_foods
    SET name = ?, brand = ?, category = ?, barcode = ?, basis_quantity_g = ?,
        serving_size = ?, serving_unit = ?, calories_kcal = ?, protein_g = ?,
        carbohydrates_g = ?, fat_g = ?, notes = ?,
        updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    WHERE id = ? AND user_id = ?
  `).run(
    next.name,
    next.brand,
    next.category,
    next.barcode,
    next.basisQuantityG,
    next.servingSize,
    next.servingUnit,
    next.caloriesKcal,
    next.proteinG,
    next.carbohydratesG,
    next.fatG,
    next.notes,
    foodId,
    userId,
  );
  return result.changes > 0 ? getCustomFood(userId, foodId) : undefined;
}

export function deleteCustomFood(userId: number, foodId: number): boolean {
  const result = getDatabase().prepare(`
    DELETE FROM custom_foods WHERE id = ? AND user_id = ?
  `).run(foodId, userId);
  return result.changes > 0;
}
