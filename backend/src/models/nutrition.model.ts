import { getDatabase } from "../database";

export type MealType = "breakfast" | "lunch" | "dinner" | "snack";

export type MealItemNutritionSource =
  | "manual"
  | "usda_fdc"
  | "open_food_facts"
  | "custom_food"
  | "recipe";

export interface NutritionItem {
  id: number;
  mealId: number;
  foodName: string;
  quantity: number;
  unit: string;
  caloriesKcal: number | null;
  proteinG: number | null;
  carbohydratesG: number | null;
  fatG: number | null;
  nutritionSource: MealItemNutritionSource;
  sourceFoodId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Meal {
  id: number;
  mealType: MealType;
  consumedOn: string;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  items: NutritionItem[];
}

interface MealRow {
  id: number;
  meal_type: MealType;
  consumed_on: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

interface NutritionItemRow {
  id: number;
  meal_id: number;
  food_name: string;
  quantity: number;
  unit: string;
  calories_kcal: number | null;
  protein_g: number | null;
  carbohydrates_g: number | null;
  fat_g: number | null;
  nutrition_source: MealItemNutritionSource;
  source_food_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface MealItemValues {
  foodName: string;
  quantity: number;
  unit: string;
  caloriesKcal: number | null;
  proteinG: number | null;
  carbohydratesG: number | null;
  fatG: number | null;
  nutritionSource?: MealItemNutritionSource;
  sourceFoodId?: string | null;
}

export type MealItemUpdates = Partial<MealItemValues>;

function mapNutritionItem(row: NutritionItemRow): NutritionItem {
  return {
    id: row.id,
    mealId: row.meal_id,
    foodName: row.food_name,
    quantity: row.quantity,
    unit: row.unit,
    caloriesKcal: row.calories_kcal,
    proteinG: row.protein_g,
    carbohydratesG: row.carbohydrates_g,
    fatG: row.fat_g,
    nutritionSource: row.nutrition_source,
    sourceFoodId: row.source_food_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function loadMeals(
  userId: number,
  consumedOn?: string,
  mealId?: number,
): Meal[] {
  const conditions = ["user_id = ?"];
  const parameters: (number | string)[] = [userId];
  if (consumedOn !== undefined) {
    conditions.push("consumed_on = ?");
    parameters.push(consumedOn);
  }
  if (mealId !== undefined) {
    conditions.push("id = ?");
    parameters.push(mealId);
  }

  const db = getDatabase();
  const rows = db.prepare(`
    SELECT id, meal_type, consumed_on, notes, created_at, updated_at
    FROM meals
    WHERE ${conditions.join(" AND ")}
    ORDER BY consumed_on DESC,
      CASE meal_type
        WHEN 'breakfast' THEN 0
        WHEN 'lunch' THEN 1
        WHEN 'dinner' THEN 2
        ELSE 3
      END,
      id DESC
  `).all(...parameters) as MealRow[];

  if (rows.length === 0) return [];

  const items = db.prepare(`
    SELECT id, meal_id, food_name, quantity, unit, calories_kcal,
      protein_g, carbohydrates_g, fat_g, nutrition_source,
      source_food_id, created_at, updated_at
    FROM meal_items
    WHERE user_id = ? AND meal_id IN (${rows.map(() => "?").join(",")})
    ORDER BY meal_id, id
  `).all(userId, ...rows.map((row) => row.id)) as NutritionItemRow[];
  const itemsByMeal = new Map<number, NutritionItem[]>();
  for (const row of items) {
    const mealItems = itemsByMeal.get(row.meal_id) ?? [];
    mealItems.push(mapNutritionItem(row));
    itemsByMeal.set(row.meal_id, mealItems);
  }

  return rows.map((row) => ({
    id: row.id,
    mealType: row.meal_type,
    consumedOn: row.consumed_on,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    items: itemsByMeal.get(row.id) ?? [],
  }));
}

export function listMeals(userId: number, consumedOn: string): Meal[] {
  return loadMeals(userId, consumedOn);
}

export function getMeal(userId: number, mealId: number): Meal | undefined {
  return loadMeals(userId, undefined, mealId)[0];
}

export function createMeal(
  userId: number,
  values: {
    mealType: MealType;
    consumedOn: string;
    notes: string | null;
  },
): Meal {
  const result = getDatabase().prepare(`
    INSERT INTO meals (user_id, meal_type, consumed_on, notes)
    VALUES (?, ?, ?, ?)
  `).run(userId, values.mealType, values.consumedOn, values.notes);
  const meal = getMeal(userId, Number(result.lastInsertRowid));
  if (!meal) throw new Error("The new meal could not be loaded.");
  return meal;
}

export function updateMeal(
  userId: number,
  mealId: number,
  values: {
    mealType?: MealType;
    consumedOn?: string;
    notes?: string | null;
  },
): Meal | undefined {
  const existing = getMeal(userId, mealId);
  if (!existing) return undefined;

  const next = {
    mealType: values.mealType ?? existing.mealType,
    consumedOn: values.consumedOn ?? existing.consumedOn,
    notes: "notes" in values ? values.notes ?? null : existing.notes,
  };
  const result = getDatabase().prepare(`
    UPDATE meals
    SET meal_type = ?, consumed_on = ?, notes = ?,
        updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    WHERE id = ? AND user_id = ?
  `).run(
    next.mealType,
    next.consumedOn,
    next.notes,
    mealId,
    userId,
  );
  return result.changes > 0 ? getMeal(userId, mealId) : undefined;
}

export function deleteMeal(userId: number, mealId: number): boolean {
  if (!getMeal(userId, mealId)) return false;
  const result = getDatabase().prepare(`
    DELETE FROM meals WHERE id = ? AND user_id = ?
  `).run(mealId, userId);
  return result.changes > 0;
}

function getNutritionItem(
  userId: number,
  itemId: number,
): NutritionItem | undefined {
  const row = getDatabase().prepare(`
    SELECT i.id, i.meal_id, i.food_name, i.quantity, i.unit,
      i.calories_kcal, i.protein_g, i.carbohydrates_g, i.fat_g,
      i.nutrition_source, i.source_food_id, i.created_at, i.updated_at
    FROM meal_items i
    INNER JOIN meals m
      ON m.id = i.meal_id AND m.user_id = i.user_id
    WHERE i.id = ? AND m.user_id = ?
  `).get(itemId, userId) as NutritionItemRow | undefined;
  return row ? mapNutritionItem(row) : undefined;
}

export function createMealItem(
  userId: number,
  mealId: number,
  values: MealItemValues,
): NutritionItem | undefined {
  if (!getMeal(userId, mealId)) return undefined;
  const result = getDatabase().prepare(`
    INSERT INTO meal_items (
      meal_id, user_id, food_name, quantity, unit, calories_kcal,
      protein_g, carbohydrates_g, fat_g, nutrition_source, source_food_id
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    mealId,
    userId,
    values.foodName,
    values.quantity,
    values.unit,
    values.caloriesKcal,
    values.proteinG,
    values.carbohydratesG,
    values.fatG,
    values.nutritionSource ?? "manual",
    values.sourceFoodId ?? null,
  );
  return getNutritionItem(userId, Number(result.lastInsertRowid));
}

export function updateMealItem(
  userId: number,
  itemId: number,
  values: MealItemUpdates,
): NutritionItem | undefined {
  const existing = getNutritionItem(userId, itemId);
  if (!existing) return undefined;

  const next = {
    foodName: values.foodName ?? existing.foodName,
    quantity: values.quantity ?? existing.quantity,
    unit: values.unit ?? existing.unit,
    caloriesKcal: "caloriesKcal" in values
      ? values.caloriesKcal ?? null
      : existing.caloriesKcal,
    proteinG: "proteinG" in values
      ? values.proteinG ?? null
      : existing.proteinG,
    carbohydratesG: "carbohydratesG" in values
      ? values.carbohydratesG ?? null
      : existing.carbohydratesG,
    fatG: "fatG" in values ? values.fatG ?? null : existing.fatG,
  };
  const result = getDatabase().prepare(`
    UPDATE meal_items
    SET food_name = ?, quantity = ?, unit = ?, calories_kcal = ?,
        protein_g = ?, carbohydrates_g = ?, fat_g = ?,
        updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    WHERE id = ? AND user_id = ?
  `).run(
    next.foodName,
    next.quantity,
    next.unit,
    next.caloriesKcal,
    next.proteinG,
    next.carbohydratesG,
    next.fatG,
    itemId,
    userId,
  );
  return result.changes > 0 ? getNutritionItem(userId, itemId) : undefined;
}

export function deleteMealItem(userId: number, itemId: number): boolean {
  if (!getNutritionItem(userId, itemId)) return false;
  const result = getDatabase().prepare(`
    DELETE FROM meal_items WHERE id = ? AND user_id = ?
  `).run(itemId, userId);
  return result.changes > 0;
}
