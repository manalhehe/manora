import type { NextFunction, Request, Response } from "express";
import { ApiError } from "../errors/api-error";
import {
  createCustomFood,
  deleteCustomFood,
  listCustomFoods,
  updateCustomFood,
  type CustomFoodUpdates,
} from "../models/custom-foods.model";
import {
  createRecipe,
  deleteRecipe,
  listRecipes,
  updateRecipe,
  type IngredientNutritionSource,
  type RecipeIngredientInput,
  type RecipeUpdates,
} from "../models/recipes.model";
import type { FoodProviderId } from "../services/food-providers/types";
import {
  getFoodDetails,
  lookupFoodByBarcode,
  searchFoods,
  VALID_FOOD_PROVIDERS,
} from "../services/food-search.service";

const INGREDIENT_SOURCES = new Set<IngredientNutritionSource>([
  "manual",
  "usda_fdc",
  "open_food_facts",
  "custom_food",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getUserId(request: Request): number {
  if (typeof request.authUserId !== "number") {
    throw new ApiError(401, "Authentication required.");
  }
  return request.authUserId;
}

function getResourceId(value: unknown, message: string): number {
  if (typeof value !== "string") {
    throw new ApiError(400, message);
  }
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new ApiError(400, message);
  }
  return id;
}

function getRequiredText(
  value: unknown,
  field: string,
  min: number,
  max: number,
  message: string,
): string {
  if (typeof value !== "string") {
    throw new ApiError(400, "Please correct the highlighted fields.", {
      [field]: message,
    });
  }
  const trimmed = value.trim();
  if (trimmed.length < min || trimmed.length > max) {
    throw new ApiError(400, "Please correct the highlighted fields.", {
      [field]: message,
    });
  }
  return trimmed;
}

function getOptionalText(
  value: unknown,
  field: string,
  max: number,
): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string" || value.trim().length > max) {
    throw new ApiError(400, "Please correct the highlighted fields.", {
      [field]: `Must be ${max} characters or fewer.`,
    });
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function getOptionalBarcode(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") {
    throw new ApiError(400, "Please correct the highlighted fields.", {
      barcode: "Barcode must be 8 to 14 digits.",
    });
  }
  const trimmed = value.trim();
  if (trimmed === "") return null;
  if (!/^\d{8,14}$/.test(trimmed)) {
    throw new ApiError(400, "Please correct the highlighted fields.", {
      barcode: "Barcode must be 8 to 14 digits.",
    });
  }
  return trimmed;
}

function getPositiveNumber(
  value: unknown,
  field: string,
  message: string,
): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new ApiError(400, "Please correct the highlighted fields.", {
      [field]: message,
    });
  }
  return value;
}

function getOptionalPositiveNumber(
  value: unknown,
  field: string,
  message: string,
): number | null {
  if (value === undefined || value === null) return null;
  return getPositiveNumber(value, field, message);
}

function getOptionalNutrient(value: unknown, field: string): number | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw new ApiError(400, "Please correct the highlighted fields.", {
      [field]: "Enter a nonnegative value or leave it blank.",
    });
  }
  return value;
}

function parseSearchLimit(rawLimit: unknown): number {
  if (rawLimit === undefined) return 15;
  if (typeof rawLimit !== "string" || !/^\d+$/.test(rawLimit)) {
    throw new ApiError(400, "Please correct the highlighted fields.", {
      limit: "Limit must be an integer between 1 and 25.",
    });
  }
  const parsed = Number(rawLimit);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 25) {
    throw new ApiError(400, "Please correct the highlighted fields.", {
      limit: "Limit must be an integer between 1 and 25.",
    });
  }
  return parsed;
}

function parseSearchLang(rawLang: unknown): "en" | "fr" | "ar" | "all" {
  if (rawLang === undefined) return "all";
  if (
    typeof rawLang !== "string" ||
    !["en", "fr", "ar", "all"].includes(rawLang)
  ) {
    throw new ApiError(400, "Please correct the highlighted fields.", {
      lang: "Language must be en, fr, ar, or all.",
    });
  }
  return rawLang as "en" | "fr" | "ar" | "all";
}

function parseProviders(rawProviders: unknown): FoodProviderId[] | undefined {
  if (rawProviders === undefined) return undefined;
  if (typeof rawProviders !== "string" || !rawProviders.trim()) {
    throw new ApiError(400, "Please correct the highlighted fields.", {
      providers: "Provide a comma-separated list of food providers.",
    });
  }
  const items = rawProviders
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  if (
    items.length === 0 ||
    items.some((entry) => !VALID_FOOD_PROVIDERS.has(entry as FoodProviderId))
  ) {
    throw new ApiError(400, "Please correct the highlighted fields.", {
      providers: "Choose valid providers: usda_fdc, open_food_facts, custom_food, recipe.",
    });
  }
  return items as FoodProviderId[];
}

export async function searchFoodsHandler(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = getUserId(request);
    const rawQuery = request.query.q;
    if (typeof rawQuery !== "string") {
      throw new ApiError(400, "Please correct the highlighted fields.", {
        q: "Enter at least 2 characters to search foods.",
      });
    }
    const query = rawQuery.trim();
    if (query.length < 2 || query.length > 100) {
      throw new ApiError(400, "Please correct the highlighted fields.", {
        q: "Search query must be between 2 and 100 characters.",
      });
    }

    const limit = parseSearchLimit(request.query.limit);
    const lang = parseSearchLang(request.query.lang);
    const providers = parseProviders(request.query.providers);

    const result = await searchFoods(
      { userId, query, limit, lang },
      providers,
    );
    response.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function lookupBarcodeHandler(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = getUserId(request);
    const rawBarcode = request.params.barcode;
    if (typeof rawBarcode !== "string" || !/^\d{8,14}$/.test(rawBarcode.trim())) {
      throw new ApiError(400, "Please correct the highlighted fields.", {
        barcode: "Barcode must be 8 to 14 digits.",
      });
    }
    const barcode = rawBarcode.trim();
    const outcome = await lookupFoodByBarcode(userId, barcode);

    if (!outcome.food) {
      const rateLimited = outcome.providers.some(
        (provider) => provider.status === "rate_limited",
      );
      const anyOk = outcome.providers.some(
        (provider) => provider.status === "ok",
      );
      if (!anyOk) {
        response.status(rateLimited ? 429 : 503).json({
          error:
            outcome.providers.find((provider) => provider.message)?.message ??
            "Food lookup providers are temporarily unavailable.",
          providers: outcome.providers,
        });
        return;
      }
      response.status(404).json({
        error: "No food product matched that barcode.",
        providers: outcome.providers,
      });
      return;
    }

    response.status(200).json(outcome);
  } catch (error) {
    next(error);
  }
}

export async function getFoodDetailsHandler(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = getUserId(request);
    const provider = request.params.provider;
    const sourceId = request.params.sourceId;

    if (
      typeof provider !== "string" ||
      !VALID_FOOD_PROVIDERS.has(provider as FoodProviderId)
    ) {
      throw new ApiError(400, "Invalid food provider.");
    }
    if (
      typeof sourceId !== "string" ||
      sourceId.trim().length < 1 ||
      sourceId.trim().length > 120
    ) {
      throw new ApiError(400, "Invalid food identifier.");
    }

    const outcome = await getFoodDetails(
      userId,
      provider as FoodProviderId,
      sourceId.trim(),
    );

    if (outcome.status === "rate_limited") {
      throw new ApiError(429, outcome.message ?? "Provider rate limit reached.");
    }
    if (
      outcome.status === "timeout" ||
      outcome.status === "unavailable" ||
      outcome.status === "unconfigured"
    ) {
      throw new ApiError(503, outcome.message ?? "Food provider is unavailable.");
    }
    if (outcome.status === "error") {
      throw new ApiError(400, outcome.message ?? "Invalid food lookup.");
    }
    if (!outcome.food) {
      throw new ApiError(404, "Food not found.");
    }

    response.status(200).json({
      food: outcome.food,
      attributions: outcome.attribution ? [outcome.attribution] : [],
    });
  } catch (error) {
    next(error);
  }
}

export function listCustomFoodsHandler(
  request: Request,
  response: Response,
): void {
  const userId = getUserId(request);
  const query =
    typeof request.query.q === "string" ? request.query.q : undefined;
  response.status(200).json({ customFoods: listCustomFoods(userId, query) });
}

export function createCustomFoodHandler(
  request: Request,
  response: Response,
): void {
  const userId = getUserId(request);
  const body = isRecord(request.body) ? request.body : {};
  const customFood = createCustomFood(userId, {
    name: getRequiredText(
      body.name,
      "name",
      1,
      160,
      "Enter a food name between 1 and 160 characters.",
    ),
    brand: getOptionalText(body.brand, "brand", 120),
    category: getOptionalText(body.category, "category", 120),
    barcode: getOptionalBarcode(body.barcode),
    basisQuantityG:
      body.basisQuantityG === undefined
        ? 100
        : getPositiveNumber(
            body.basisQuantityG,
            "basisQuantityG",
            "Enter a positive gram basis (e.g., 100).",
          ),
    servingSize: getOptionalPositiveNumber(
      body.servingSize,
      "servingSize",
      "Serving size must be positive.",
    ),
    servingUnit: getOptionalText(body.servingUnit, "servingUnit", 32),
    caloriesKcal: getOptionalNutrient(body.caloriesKcal, "caloriesKcal"),
    proteinG: getOptionalNutrient(body.proteinG, "proteinG"),
    carbohydratesG: getOptionalNutrient(body.carbohydratesG, "carbohydratesG"),
    fatG: getOptionalNutrient(body.fatG, "fatG"),
    notes: getOptionalText(body.notes, "notes", 500),
  });
  response.status(201).json({ customFood });
}

export function updateCustomFoodHandler(
  request: Request,
  response: Response,
): void {
  const userId = getUserId(request);
  const foodId = getResourceId(request.params.foodId, "Invalid custom food.");
  const body = isRecord(request.body) ? request.body : {};
  const updates: CustomFoodUpdates = {};

  if ("name" in body) {
    updates.name = getRequiredText(
      body.name,
      "name",
      1,
      160,
      "Enter a food name between 1 and 160 characters.",
    );
  }
  if ("brand" in body) updates.brand = getOptionalText(body.brand, "brand", 120);
  if ("category" in body) {
    updates.category = getOptionalText(body.category, "category", 120);
  }
  if ("barcode" in body) updates.barcode = getOptionalBarcode(body.barcode);
  if ("basisQuantityG" in body) {
    updates.basisQuantityG = getPositiveNumber(
      body.basisQuantityG,
      "basisQuantityG",
      "Enter a positive gram basis.",
    );
  }
  if ("servingSize" in body) {
    updates.servingSize = getOptionalPositiveNumber(
      body.servingSize,
      "servingSize",
      "Serving size must be positive.",
    );
  }
  if ("servingUnit" in body) {
    updates.servingUnit = getOptionalText(body.servingUnit, "servingUnit", 32);
  }
  if ("caloriesKcal" in body) {
    updates.caloriesKcal = getOptionalNutrient(body.caloriesKcal, "caloriesKcal");
  }
  if ("proteinG" in body) {
    updates.proteinG = getOptionalNutrient(body.proteinG, "proteinG");
  }
  if ("carbohydratesG" in body) {
    updates.carbohydratesG = getOptionalNutrient(
      body.carbohydratesG,
      "carbohydratesG",
    );
  }
  if ("fatG" in body) {
    updates.fatG = getOptionalNutrient(body.fatG, "fatG");
  }
  if ("notes" in body) updates.notes = getOptionalText(body.notes, "notes", 500);

  if (Object.keys(updates).length === 0) {
    throw new ApiError(400, "Provide at least one custom food field to update.");
  }

  const customFood = updateCustomFood(userId, foodId, updates);
  if (!customFood) throw new ApiError(404, "Custom food not found.");
  response.status(200).json({ customFood });
}

export function deleteCustomFoodHandler(
  request: Request,
  response: Response,
): void {
  const userId = getUserId(request);
  const foodId = getResourceId(request.params.foodId, "Invalid custom food.");
  if (!deleteCustomFood(userId, foodId)) {
    throw new ApiError(404, "Custom food not found.");
  }
  response.status(204).end();
}

function parseIngredients(value: unknown): RecipeIngredientInput[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 50) {
    throw new ApiError(400, "Please correct the highlighted fields.", {
      ingredients: "Add between 1 and 50 recipe ingredients.",
    });
  }

  return value.map((entry, index) => {
    if (!isRecord(entry)) {
      throw new ApiError(400, "Please correct the highlighted fields.", {
        ingredients: `Ingredient ${index + 1} is invalid.`,
      });
    }
    const sourceRaw = entry.nutritionSource ?? "manual";
    if (
      typeof sourceRaw !== "string" ||
      !INGREDIENT_SOURCES.has(sourceRaw as IngredientNutritionSource)
    ) {
      throw new ApiError(400, "Please correct the highlighted fields.", {
        ingredients: `Ingredient ${index + 1} has an invalid nutrition source.`,
      });
    }
    return {
      foodName: getRequiredText(
        entry.foodName,
        `ingredients.${index}.foodName`,
        1,
        160,
        "Enter an ingredient name between 1 and 160 characters.",
      ),
      quantityGrams: getPositiveNumber(
        entry.quantityGrams,
        `ingredients.${index}.quantityGrams`,
        "Enter a positive gram quantity.",
      ),
      nutritionSource: sourceRaw as IngredientNutritionSource,
      sourceFoodId: getOptionalText(
        entry.sourceFoodId,
        `ingredients.${index}.sourceFoodId`,
        120,
      ),
      caloriesKcal: getOptionalNutrient(
        entry.caloriesKcal,
        `ingredients.${index}.caloriesKcal`,
      ),
      proteinG: getOptionalNutrient(
        entry.proteinG,
        `ingredients.${index}.proteinG`,
      ),
      carbohydratesG: getOptionalNutrient(
        entry.carbohydratesG,
        `ingredients.${index}.carbohydratesG`,
      ),
      fatG: getOptionalNutrient(entry.fatG, `ingredients.${index}.fatG`),
    };
  });
}

export function listRecipesHandler(
  request: Request,
  response: Response,
): void {
  const userId = getUserId(request);
  const query =
    typeof request.query.q === "string" ? request.query.q : undefined;
  response.status(200).json({ recipes: listRecipes(userId, query) });
}

export function createRecipeHandler(
  request: Request,
  response: Response,
): void {
  const userId = getUserId(request);
  const body = isRecord(request.body) ? request.body : {};
  const recipe = createRecipe(userId, {
    name: getRequiredText(
      body.name,
      "name",
      1,
      160,
      "Enter a recipe name between 1 and 160 characters.",
    ),
    category: getOptionalText(body.category, "category", 120),
    servings:
      body.servings === undefined
        ? 1
        : getPositiveNumber(
            body.servings,
            "servings",
            "Enter a positive number of servings.",
          ),
    notes: getOptionalText(body.notes, "notes", 500),
    ingredients: parseIngredients(body.ingredients),
  });
  response.status(201).json({ recipe });
}

export function updateRecipeHandler(
  request: Request,
  response: Response,
): void {
  const userId = getUserId(request);
  const recipeId = getResourceId(request.params.recipeId, "Invalid recipe.");
  const body = isRecord(request.body) ? request.body : {};
  const updates: RecipeUpdates = {};

  if ("name" in body) {
    updates.name = getRequiredText(
      body.name,
      "name",
      1,
      160,
      "Enter a recipe name between 1 and 160 characters.",
    );
  }
  if ("category" in body) {
    updates.category = getOptionalText(body.category, "category", 120);
  }
  if ("servings" in body) {
    updates.servings = getPositiveNumber(
      body.servings,
      "servings",
      "Enter a positive number of servings.",
    );
  }
  if ("notes" in body) updates.notes = getOptionalText(body.notes, "notes", 500);
  if ("ingredients" in body) {
    updates.ingredients = parseIngredients(body.ingredients);
  }

  if (Object.keys(updates).length === 0) {
    throw new ApiError(400, "Provide at least one recipe field to update.");
  }

  const recipe = updateRecipe(userId, recipeId, updates);
  if (!recipe) throw new ApiError(404, "Recipe not found.");
  response.status(200).json({ recipe });
}

export function deleteRecipeHandler(
  request: Request,
  response: Response,
): void {
  const userId = getUserId(request);
  const recipeId = getResourceId(request.params.recipeId, "Invalid recipe.");
  if (!deleteRecipe(userId, recipeId)) {
    throw new ApiError(404, "Recipe not found.");
  }
  response.status(204).end();
}
