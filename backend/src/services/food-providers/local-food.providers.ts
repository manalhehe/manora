import {
  findCustomFoodByBarcode,
  getCustomFood,
  listCustomFoods,
  type CustomFood,
} from "../../models/custom-foods.model";
import {
  getRecipe,
  listRecipes,
  type Recipe,
} from "../../models/recipes.model";
import {
  isNutrientIncomplete,
  roundNutrient,
  type FoodDataProvider,
  type FoodSearchContext,
  type NormalizedFoodResult,
  type NormalizedNutrientValues,
  type ProviderDetailOutcome,
  type ProviderSearchOutcome,
} from "./types";

function scaleByGrams(
  value: number | null,
  fromGrams: number,
  toGrams: number,
): number | null {
  if (value === null || fromGrams <= 0) return null;
  return roundNutrient((value * toGrams) / fromGrams);
}

export function normalizeCustomFood(food: CustomFood): NormalizedFoodResult {
  const nutrientsPer100g: NormalizedNutrientValues | null =
    food.caloriesKcal === null &&
    food.proteinG === null &&
    food.carbohydratesG === null &&
    food.fatG === null
      ? null
      : {
          caloriesKcal: scaleByGrams(
            food.caloriesKcal,
            food.basisQuantityG,
            100,
          ),
          proteinG: scaleByGrams(food.proteinG, food.basisQuantityG, 100),
          carbohydratesG: scaleByGrams(
            food.carbohydratesG,
            food.basisQuantityG,
            100,
          ),
          fatG: scaleByGrams(food.fatG, food.basisQuantityG, 100),
        };

  const gramsPerServing =
    food.servingSize !== null &&
    food.servingUnit?.trim().toLowerCase() === "g"
      ? food.servingSize
      : null;

  const nutrientsPerServing: NormalizedNutrientValues | null =
    gramsPerServing !== null && nutrientsPer100g !== null
      ? {
          caloriesKcal: scaleByGrams(
            nutrientsPer100g.caloriesKcal,
            100,
            gramsPerServing,
          ),
          proteinG: scaleByGrams(
            nutrientsPer100g.proteinG,
            100,
            gramsPerServing,
          ),
          carbohydratesG: scaleByGrams(
            nutrientsPer100g.carbohydratesG,
            100,
            gramsPerServing,
          ),
          fatG: scaleByGrams(nutrientsPer100g.fatG, 100, gramsPerServing),
        }
      : null;

  const incomplete = isNutrientIncomplete(nutrientsPer100g);

  return {
    id: `custom_food:${food.id}`,
    provider: "custom_food",
    providerLabel: "Your custom foods",
    sourceId: String(food.id),
    name: food.name,
    brand: food.brand,
    category: food.category,
    barcode: food.barcode,
    imageUrl: null,
    dataType: "custom",
    trustLevel: "user_entered",
    nutrientBasis: nutrientsPer100g ? "per_100g" : "unknown",
    nutrientsPer100g,
    nutrientsPerServing,
    serving:
      food.servingSize !== null || food.servingUnit !== null
        ? {
            servingSize: food.servingSize,
            servingUnit: food.servingUnit,
            householdServingText:
              food.servingSize !== null && food.servingUnit
                ? `${food.servingSize} ${food.servingUnit}`
                : food.servingUnit,
            gramsPerServing,
          }
        : null,
    attribution: "User-entered custom food",
    isIncomplete: incomplete,
    completenessNote: incomplete
      ? "Some nutrition fields were left blank when this custom food was saved."
      : null,
  };
}

export function normalizeRecipeFood(recipe: Recipe): NormalizedFoodResult {
  const { totalWeightGrams, isIncomplete, caloriesKcal, proteinG, carbohydratesG, fatG } =
    recipe.totals;

  const nutrientsPer100g: NormalizedNutrientValues | null =
    totalWeightGrams > 0 &&
    (caloriesKcal.total !== null ||
      proteinG.total !== null ||
      carbohydratesG.total !== null ||
      fatG.total !== null)
      ? {
          caloriesKcal: scaleByGrams(
            caloriesKcal.total,
            totalWeightGrams,
            100,
          ),
          proteinG: scaleByGrams(proteinG.total, totalWeightGrams, 100),
          carbohydratesG: scaleByGrams(
            carbohydratesG.total,
            totalWeightGrams,
            100,
          ),
          fatG: scaleByGrams(fatG.total, totalWeightGrams, 100),
        }
      : null;

  const nutrientsPerServing: NormalizedNutrientValues | null =
    caloriesKcal.perServing !== null ||
    proteinG.perServing !== null ||
    carbohydratesG.perServing !== null ||
    fatG.perServing !== null
      ? {
          caloriesKcal: caloriesKcal.perServing,
          proteinG: proteinG.perServing,
          carbohydratesG: carbohydratesG.perServing,
          fatG: fatG.perServing,
        }
      : null;

  const gramsPerServing =
    totalWeightGrams > 0 && recipe.servings > 0
      ? roundNutrient(totalWeightGrams / recipe.servings)
      : null;

  return {
    id: `recipe:${recipe.id}`,
    provider: "recipe",
    providerLabel: "Your recipes",
    sourceId: String(recipe.id),
    name: recipe.name,
    brand: null,
    category: recipe.category ?? "Homemade recipe",
    barcode: null,
    imageUrl: null,
    dataType: "recipe",
    trustLevel: "calculated_from_ingredients",
    nutrientBasis: nutrientsPer100g
      ? "per_100g"
      : nutrientsPerServing
        ? "per_recipe"
        : "unknown",
    nutrientsPer100g,
    nutrientsPerServing,
    serving: {
      servingSize: gramsPerServing,
      servingUnit: gramsPerServing !== null ? "g" : "serving",
      householdServingText: `1 serving (${recipe.servings} total)`,
      gramsPerServing,
    },
    attribution: "Calculated from your recipe ingredients",
    isIncomplete,
    completenessNote: isIncomplete
      ? "Incomplete estimate: one or more ingredients lack stored nutrition values."
      : null,
    totalWeightGrams,
    servings: recipe.servings,
    ingredients: recipe.ingredients.map((ingredient) => ({
      id: ingredient.id,
      foodName: ingredient.foodName,
      quantityGrams: ingredient.quantityGrams,
      caloriesKcal: ingredient.caloriesKcal,
      proteinG: ingredient.proteinG,
      carbohydratesG: ingredient.carbohydratesG,
      fatG: ingredient.fatG,
      isIncomplete:
        ingredient.caloriesKcal === null ||
        ingredient.proteinG === null ||
        ingredient.carbohydratesG === null ||
        ingredient.fatG === null,
    })),
  };
}

export class CustomFoodProvider implements FoodDataProvider {
  public readonly id = "custom_food" as const;
  public readonly label = "Your custom foods";
  public readonly attribution = "User-entered custom food";

  async search(context: FoodSearchContext): Promise<ProviderSearchOutcome> {
    const foods = listCustomFoods(context.userId, context.query, context.limit);
    const results = foods.map(normalizeCustomFood);
    return {
      provider: this.id,
      label: this.label,
      status: "ok",
      results,
      attribution: results.length > 0 ? this.attribution : undefined,
    };
  }

  async getById(
    userId: number,
    sourceId: string,
  ): Promise<ProviderDetailOutcome> {
    const id = Number(sourceId);
    if (!Number.isSafeInteger(id) || id < 1) {
      return {
        provider: this.id,
        label: this.label,
        status: "error",
        food: null,
        message: "Invalid custom food ID.",
      };
    }
    const food = getCustomFood(userId, id);
    return {
      provider: this.id,
      label: this.label,
      status: "ok",
      food: food ? normalizeCustomFood(food) : null,
      attribution: food ? this.attribution : undefined,
    };
  }

  async getByBarcode(
    userId: number,
    barcode: string,
  ): Promise<ProviderDetailOutcome> {
    const food = findCustomFoodByBarcode(userId, barcode);
    return {
      provider: this.id,
      label: this.label,
      status: "ok",
      food: food ? normalizeCustomFood(food) : null,
      attribution: food ? this.attribution : undefined,
    };
  }
}

export class RecipeFoodProvider implements FoodDataProvider {
  public readonly id = "recipe" as const;
  public readonly label = "Your recipes";
  public readonly attribution = "Calculated from your recipe ingredients";

  async search(context: FoodSearchContext): Promise<ProviderSearchOutcome> {
    const recipes = listRecipes(context.userId, context.query, context.limit);
    const results = recipes.map(normalizeRecipeFood);
    return {
      provider: this.id,
      label: this.label,
      status: "ok",
      results,
      attribution: results.length > 0 ? this.attribution : undefined,
    };
  }

  async getById(
    userId: number,
    sourceId: string,
  ): Promise<ProviderDetailOutcome> {
    const id = Number(sourceId);
    if (!Number.isSafeInteger(id) || id < 1) {
      return {
        provider: this.id,
        label: this.label,
        status: "error",
        food: null,
        message: "Invalid recipe ID.",
      };
    }
    const recipe = getRecipe(userId, id);
    return {
      provider: this.id,
      label: this.label,
      status: "ok",
      food: recipe ? normalizeRecipeFood(recipe) : null,
      attribution: recipe ? this.attribution : undefined,
    };
  }
}
