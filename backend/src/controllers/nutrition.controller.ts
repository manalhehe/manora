import type { Request, Response } from "express";
import { ApiError } from "../errors/api-error";
import {
  createMeal,
  createMealItem,
  deleteMeal,
  deleteMealItem,
  listMeals,
  type MealItemNutritionSource,
  type MealType,
  updateMeal,
  updateMealItem,
  type MealItemUpdates,
} from "../models/nutrition.model";
import { getTodayForUser } from "../models/habits.model";
import { isStrictDate } from "../utils/date";

const MEAL_TYPES = new Set<MealType>([
  "breakfast",
  "lunch",
  "dinner",
  "snack",
]);
const NUTRITION_SOURCES = new Set<MealItemNutritionSource>([
  "manual",
  "usda_fdc",
  "open_food_facts",
  "custom_food",
  "recipe",
]);
const NUTRIENT_FIELDS = [
  ["caloriesKcal", "caloriesKcal"],
  ["proteinG", "proteinG"],
  ["carbohydratesG", "carbohydratesG"],
  ["fatG", "fatG"],
] as const;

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

function getToday(userId: number): string {
  try {
    return getTodayForUser(userId);
  } catch (error) {
    if (
      !(error instanceof Error) ||
      ![
        "A timezone is required for dashboard date handling.",
        "The user's timezone is invalid.",
      ].includes(error.message)
    ) {
      throw error;
    }
    throw new ApiError(400, error.message);
  }
}

function getMealType(value: unknown): MealType {
  if (typeof value !== "string" || !MEAL_TYPES.has(value as MealType)) {
    throw new ApiError(400, "Please correct the highlighted fields.", {
      mealType: "Choose breakfast, lunch, dinner, or snacks.",
    });
  }
  return value as MealType;
}

function getConsumedOn(value: unknown): string {
  if (!isStrictDate(value)) {
    throw new ApiError(400, "Please correct the highlighted fields.", {
      consumedOn: "Use a valid date in YYYY-MM-DD format.",
    });
  }
  return value;
}

function getNotes(value: unknown): string | null {
  if (value === null) return null;
  if (typeof value !== "string" || value.trim().length > 500) {
    throw new ApiError(400, "Please correct the highlighted fields.", {
      notes: "Notes must be 500 characters or fewer.",
    });
  }
  const notes = value.trim();
  return notes.length > 0 ? notes : null;
}

function getFoodName(value: unknown): string {
  if (typeof value !== "string") {
    throw new ApiError(400, "Please correct the highlighted fields.", {
      foodName: "Enter a food name.",
    });
  }
  const foodName = value.trim();
  if (foodName.length < 1 || foodName.length > 160) {
    throw new ApiError(400, "Please correct the highlighted fields.", {
      foodName: "Enter a food name between 1 and 160 characters.",
    });
  }
  return foodName;
}

function getQuantity(value: unknown): number {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value <= 0
  ) {
    throw new ApiError(400, "Please correct the highlighted fields.", {
      quantity: "Enter a positive quantity.",
    });
  }
  return value;
}

function getUnit(value: unknown): string {
  if (typeof value !== "string") {
    throw new ApiError(400, "Please correct the highlighted fields.", {
      unit: "Enter a quantity unit.",
    });
  }
  const unit = value.trim();
  if (unit.length < 1 || unit.length > 32) {
    throw new ApiError(400, "Please correct the highlighted fields.", {
      unit: "Enter a quantity unit between 1 and 32 characters.",
    });
  }
  return unit;
}

function getNutrient(value: unknown, field: string): number | null {
  if (value === null) return null;
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    throw new ApiError(400, "Please correct the highlighted fields.", {
      [field]: "Enter a nonnegative value or leave it blank.",
    });
  }
  return value;
}

export function listMealsHandler(
  request: Request,
  response: Response,
): void {
  const userId = getUserId(request);
  const rawDate = request.query.date;
  if (rawDate !== undefined && typeof rawDate !== "string") {
    throw new ApiError(400, "Use a valid YYYY-MM-DD date.");
  }
  const date = rawDate === undefined
    ? getToday(userId)
    : getConsumedOn(rawDate);
  response.status(200).json({ date, meals: listMeals(userId, date) });
}

export function createMealHandler(
  request: Request,
  response: Response,
): void {
  const userId = getUserId(request);
  const body = isRecord(request.body) ? request.body : {};
  const meal = createMeal(userId, {
    mealType: getMealType(body.mealType),
    consumedOn: getConsumedOn(body.consumedOn),
    notes: body.notes === undefined ? null : getNotes(body.notes),
  });
  response.status(201).json({ meal });
}

export function updateMealHandler(
  request: Request,
  response: Response,
): void {
  const userId = getUserId(request);
  const mealId = getResourceId(request.params.mealId, "Invalid meal.");
  const body = isRecord(request.body) ? request.body : {};
  const updates: {
    mealType?: MealType;
    consumedOn?: string;
    notes?: string | null;
  } = {};
  if ("mealType" in body) updates.mealType = getMealType(body.mealType);
  if ("consumedOn" in body) {
    updates.consumedOn = getConsumedOn(body.consumedOn);
  }
  if ("notes" in body) updates.notes = getNotes(body.notes);
  if (Object.keys(updates).length === 0) {
    throw new ApiError(400, "Provide at least one meal field to update.");
  }
  const meal = updateMeal(userId, mealId, updates);
  if (!meal) throw new ApiError(404, "Meal not found.");
  response.status(200).json({ meal });
}

export function deleteMealHandler(
  request: Request,
  response: Response,
): void {
  const userId = getUserId(request);
  const mealId = getResourceId(request.params.mealId, "Invalid meal.");
  if (!deleteMeal(userId, mealId)) {
    throw new ApiError(404, "Meal not found.");
  }
  response.status(204).end();
}

function getNutritionSource(value: unknown): MealItemNutritionSource {
  if (value === undefined || value === null) return "manual";
  if (
    typeof value !== "string" ||
    !NUTRITION_SOURCES.has(value as MealItemNutritionSource)
  ) {
    throw new ApiError(400, "Please correct the highlighted fields.", {
      nutritionSource: "Choose a valid nutrition source.",
    });
  }
  return value as MealItemNutritionSource;
}

function getSourceFoodId(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string" || value.trim().length > 120) {
    throw new ApiError(400, "Please correct the highlighted fields.", {
      sourceFoodId: "Source food ID must be 120 characters or fewer.",
    });
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function createMealItemHandler(
  request: Request,
  response: Response,
): void {
  const userId = getUserId(request);
  const mealId = getResourceId(request.params.mealId, "Invalid meal.");
  const body = isRecord(request.body) ? request.body : {};
  const item = createMealItem(userId, mealId, {
    foodName: getFoodName(body.foodName),
    quantity: getQuantity(body.quantity),
    unit: getUnit(body.unit),
    caloriesKcal: getNutrient(body.caloriesKcal, "caloriesKcal"),
    proteinG: getNutrient(body.proteinG, "proteinG"),
    carbohydratesG: getNutrient(
      body.carbohydratesG,
      "carbohydratesG",
    ),
    fatG: getNutrient(body.fatG, "fatG"),
    nutritionSource: getNutritionSource(body.nutritionSource),
    sourceFoodId: getSourceFoodId(body.sourceFoodId),
  });
  if (!item) throw new ApiError(404, "Meal not found.");
  response.status(201).json({ item });
}

export function updateMealItemHandler(
  request: Request,
  response: Response,
): void {
  const userId = getUserId(request);
  const itemId = getResourceId(request.params.itemId, "Invalid food item.");
  const body = isRecord(request.body) ? request.body : {};
  const updates: MealItemUpdates = {};
  if ("foodName" in body) updates.foodName = getFoodName(body.foodName);
  if ("quantity" in body) updates.quantity = getQuantity(body.quantity);
  if ("unit" in body) updates.unit = getUnit(body.unit);
  for (const [bodyField, updateField] of NUTRIENT_FIELDS) {
    if (bodyField in body) {
      updates[updateField] = getNutrient(body[bodyField], bodyField);
    }
  }
  if (Object.keys(updates).length === 0) {
    throw new ApiError(400, "Provide at least one food item field to update.");
  }
  const item = updateMealItem(userId, itemId, updates);
  if (!item) throw new ApiError(404, "Food item not found.");
  response.status(200).json({ item });
}

export function deleteMealItemHandler(
  request: Request,
  response: Response,
): void {
  const userId = getUserId(request);
  const itemId = getResourceId(request.params.itemId, "Invalid food item.");
  if (!deleteMealItem(userId, itemId)) {
    throw new ApiError(404, "Food item not found.");
  }
  response.status(204).end();
}
