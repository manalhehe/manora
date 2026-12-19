import { getDatabase } from "../database";

export type IngredientNutritionSource =
  | "manual"
  | "usda_fdc"
  | "open_food_facts"
  | "custom_food";

export interface RecipeIngredientInput {
  foodName: string;
  quantityGrams: number;
  nutritionSource: IngredientNutritionSource;
  sourceFoodId: string | null;
  caloriesKcal: number | null;
  proteinG: number | null;
  carbohydratesG: number | null;
  fatG: number | null;
}

export interface RecipeIngredient extends RecipeIngredientInput {
  id: number;
  recipeId: number;
  createdAt: string;
}

export interface NutrientAggregate {
  total: number | null;
  perServing: number | null;
  knownCount: number;
  ingredientCount: number;
}

export interface RecipeTotals {
  totalWeightGrams: number;
  isIncomplete: boolean;
  caloriesKcal: NutrientAggregate;
  proteinG: NutrientAggregate;
  carbohydratesG: NutrientAggregate;
  fatG: NutrientAggregate;
}

export interface Recipe {
  id: number;
  name: string;
  category: string | null;
  servings: number;
  notes: string | null;
  ingredients: RecipeIngredient[];
  totals: RecipeTotals;
  createdAt: string;
  updatedAt: string;
}

export interface RecipeValues {
  name: string;
  category: string | null;
  servings: number;
  notes: string | null;
  ingredients: RecipeIngredientInput[];
}

export type RecipeUpdates = Partial<RecipeValues>;

interface RecipeRow {
  id: number;
  name: string;
  category: string | null;
  servings: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

interface RecipeIngredientRow {
  id: number;
  recipe_id: number;
  food_name: string;
  quantity_g: number;
  nutrition_source: IngredientNutritionSource;
  source_food_id: string | null;
  calories_kcal: number | null;
  protein_g: number | null;
  carbohydrates_g: number | null;
  fat_g: number | null;
  created_at: string;
}

function roundNutrient(value: number): number {
  return Math.round(value * 10) / 10;
}

function mapIngredient(row: RecipeIngredientRow): RecipeIngredient {
  return {
    id: row.id,
    recipeId: row.recipe_id,
    foodName: row.food_name,
    quantityGrams: row.quantity_g,
    nutritionSource: row.nutrition_source,
    sourceFoodId: row.source_food_id,
    caloriesKcal: row.calories_kcal,
    proteinG: row.protein_g,
    carbohydratesG: row.carbohydrates_g,
    fatG: row.fat_g,
    createdAt: row.created_at,
  };
}

function computeNutrientAggregate(
  ingredients: readonly RecipeIngredient[],
  servings: number,
  field: "caloriesKcal" | "proteinG" | "carbohydratesG" | "fatG",
): NutrientAggregate {
  let sum = 0;
  let knownCount = 0;

  for (const ingredient of ingredients) {
    const value = ingredient[field];
    if (typeof value === "number" && Number.isFinite(value)) {
      sum += value;
      knownCount += 1;
    }
  }

  const total = knownCount > 0 ? roundNutrient(sum) : null;
  return {
    total,
    perServing: total !== null ? roundNutrient(total / servings) : null,
    knownCount,
    ingredientCount: ingredients.length,
  };
}

export function computeRecipeTotals(
  ingredients: readonly RecipeIngredient[],
  servings: number,
): RecipeTotals {
  const totalWeightGrams = roundNutrient(
    ingredients.reduce((acc, item) => acc + item.quantityGrams, 0),
  );
  const caloriesKcal = computeNutrientAggregate(
    ingredients,
    servings,
    "caloriesKcal",
  );
  const proteinG = computeNutrientAggregate(ingredients, servings, "proteinG");
  const carbohydratesG = computeNutrientAggregate(
    ingredients,
    servings,
    "carbohydratesG",
  );
  const fatG = computeNutrientAggregate(ingredients, servings, "fatG");

  const isIncomplete =
    ingredients.length === 0 ||
    caloriesKcal.knownCount < ingredients.length ||
    proteinG.knownCount < ingredients.length ||
    carbohydratesG.knownCount < ingredients.length ||
    fatG.knownCount < ingredients.length;

  return {
    totalWeightGrams,
    isIncomplete,
    caloriesKcal,
    proteinG,
    carbohydratesG,
    fatG,
  };
}

function loadRecipes(
  userId: number,
  options: { query?: string; recipeId?: number; limit?: number } = {},
): Recipe[] {
  const db = getDatabase();
  const conditions = ["user_id = ?"];
  const params: Array<number | string> = [userId];

  if (options.recipeId !== undefined) {
    conditions.push("id = ?");
    params.push(options.recipeId);
  }

  const trimmed = options.query?.trim();
  if (trimmed) {
    const pattern = `%${trimmed}%`;
    conditions.push(
      "(name LIKE ? COLLATE NOCASE OR COALESCE(category, '') LIKE ? COLLATE NOCASE)",
    );
    params.push(pattern, pattern);
  }

  const limit = options.limit ?? 50;
  params.push(limit);

  const rows = db.prepare(`
    SELECT id, name, category, servings, notes, created_at, updated_at
    FROM recipes
    WHERE ${conditions.join(" AND ")}
    ORDER BY updated_at DESC, id DESC
    LIMIT ?
  `).all(...params) as RecipeRow[];

  if (rows.length === 0) return [];

  const ingredientRows = db.prepare(`
    SELECT id, recipe_id, food_name, quantity_g, nutrition_source,
      source_food_id, calories_kcal, protein_g, carbohydrates_g, fat_g,
      created_at
    FROM recipe_ingredients
    WHERE user_id = ? AND recipe_id IN (${rows.map(() => "?").join(",")})
    ORDER BY recipe_id, id
  `).all(userId, ...rows.map((row) => row.id)) as RecipeIngredientRow[];

  const byRecipe = new Map<number, RecipeIngredient[]>();
  for (const row of ingredientRows) {
    const list = byRecipe.get(row.recipe_id) ?? [];
    list.push(mapIngredient(row));
    byRecipe.set(row.recipe_id, list);
  }

  return rows.map((row) => {
    const ingredients = byRecipe.get(row.id) ?? [];
    return {
      id: row.id,
      name: row.name,
      category: row.category,
      servings: row.servings,
      notes: row.notes,
      ingredients,
      totals: computeRecipeTotals(ingredients, row.servings),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  });
}

export function listRecipes(
  userId: number,
  query?: string,
  limit = 50,
): Recipe[] {
  return loadRecipes(userId, { query, limit });
}

export function getRecipe(
  userId: number,
  recipeId: number,
): Recipe | undefined {
  return loadRecipes(userId, { recipeId, limit: 1 })[0];
}

function insertIngredients(
  userId: number,
  recipeId: number,
  ingredients: readonly RecipeIngredientInput[],
): void {
  const stmt = getDatabase().prepare(`
    INSERT INTO recipe_ingredients (
      recipe_id, user_id, food_name, quantity_g, nutrition_source,
      source_food_id, calories_kcal, protein_g, carbohydrates_g, fat_g
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const item of ingredients) {
    stmt.run(
      recipeId,
      userId,
      item.foodName,
      item.quantityGrams,
      item.nutritionSource,
      item.sourceFoodId,
      item.caloriesKcal,
      item.proteinG,
      item.carbohydratesG,
      item.fatG,
    );
  }
}

export function createRecipe(userId: number, values: RecipeValues): Recipe {
  const db = getDatabase();
  const recipeId = db.transaction(() => {
    const result = db.prepare(`
      INSERT INTO recipes (user_id, name, category, servings, notes)
      VALUES (?, ?, ?, ?, ?)
    `).run(
      userId,
      values.name,
      values.category,
      values.servings,
      values.notes,
    );
    const id = Number(result.lastInsertRowid);
    insertIngredients(userId, id, values.ingredients);
    return id;
  })();

  const created = getRecipe(userId, recipeId);
  if (!created) throw new Error("The new recipe could not be loaded.");
  return created;
}

export function updateRecipe(
  userId: number,
  recipeId: number,
  values: RecipeUpdates,
): Recipe | undefined {
  const existing = getRecipe(userId, recipeId);
  if (!existing) return undefined;

  const next = {
    name: values.name ?? existing.name,
    category:
      "category" in values ? values.category ?? null : existing.category,
    servings: values.servings ?? existing.servings,
    notes: "notes" in values ? values.notes ?? null : existing.notes,
  };

  const db = getDatabase();
  db.transaction(() => {
    db.prepare(`
      UPDATE recipes
      SET name = ?, category = ?, servings = ?, notes = ?,
          updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      WHERE id = ? AND user_id = ?
    `).run(
      next.name,
      next.category,
      next.servings,
      next.notes,
      recipeId,
      userId,
    );

    if (values.ingredients !== undefined) {
      db.prepare(`
        DELETE FROM recipe_ingredients WHERE recipe_id = ? AND user_id = ?
      `).run(recipeId, userId);
      insertIngredients(userId, recipeId, values.ingredients);
    }
  })();

  return getRecipe(userId, recipeId);
}

export function deleteRecipe(userId: number, recipeId: number): boolean {
  const result = getDatabase().prepare(`
    DELETE FROM recipes WHERE id = ? AND user_id = ?
  `).run(recipeId, userId);
  return result.changes > 0;
}
