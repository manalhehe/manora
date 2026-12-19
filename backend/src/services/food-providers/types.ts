export type FoodProviderId =
  | "usda_fdc"
  | "open_food_facts"
  | "custom_food"
  | "recipe";

export type ProviderStatus =
  | "ok"
  | "unconfigured"
  | "rate_limited"
  | "timeout"
  | "unavailable"
  | "error";

export type DataTrustLevel =
  | "verified_database"
  | "community_database"
  | "user_entered"
  | "calculated_from_ingredients";

export type NutrientBasis = "per_100g" | "per_serving" | "per_recipe" | "unknown";

export interface NormalizedNutrientValues {
  caloriesKcal: number | null;
  proteinG: number | null;
  carbohydratesG: number | null;
  fatG: number | null;
}

export interface NormalizedServingInfo {
  servingSize: number | null;
  servingUnit: string | null;
  householdServingText: string | null;
  gramsPerServing: number | null;
}

export interface NormalizedRecipeIngredientSummary {
  id: number;
  foodName: string;
  quantityGrams: number;
  caloriesKcal: number | null;
  proteinG: number | null;
  carbohydratesG: number | null;
  fatG: number | null;
  isIncomplete: boolean;
}

export interface NormalizedFoodResult {
  id: string;
  provider: FoodProviderId;
  providerLabel: string;
  sourceId: string;
  name: string;
  brand: string | null;
  category: string | null;
  barcode: string | null;
  imageUrl: string | null;
  dataType: string | null;
  trustLevel: DataTrustLevel;
  nutrientBasis: NutrientBasis;
  nutrientsPer100g: NormalizedNutrientValues | null;
  nutrientsPerServing: NormalizedNutrientValues | null;
  serving: NormalizedServingInfo | null;
  attribution: string | null;
  isIncomplete: boolean;
  completenessNote: string | null;
  totalWeightGrams?: number;
  servings?: number;
  ingredients?: NormalizedRecipeIngredientSummary[];
}

export interface ProviderExecutionReport {
  provider: FoodProviderId;
  label: string;
  status: ProviderStatus;
  count: number;
  message?: string;
}

export interface FoodSearchContext {
  userId: number;
  query: string;
  limit: number;
  lang: "en" | "fr" | "ar" | "all";
}

export interface ProviderSearchOutcome {
  provider: FoodProviderId;
  label: string;
  status: ProviderStatus;
  results: NormalizedFoodResult[];
  attribution?: string;
  message?: string;
}

export interface ProviderDetailOutcome {
  provider: FoodProviderId;
  label: string;
  status: ProviderStatus;
  food: NormalizedFoodResult | null;
  attribution?: string;
  message?: string;
}

export interface FoodDataProvider {
  readonly id: FoodProviderId;
  readonly label: string;
  readonly attribution?: string;
  search(context: FoodSearchContext): Promise<ProviderSearchOutcome>;
  getById(userId: number, sourceId: string): Promise<ProviderDetailOutcome>;
  getByBarcode?(userId: number, barcode: string): Promise<ProviderDetailOutcome>;
}

export function roundNutrient(value: number): number {
  return Math.round(value * 10) / 10;
}

export function isNutrientIncomplete(
  nutrients: NormalizedNutrientValues | null,
): boolean {
  if (!nutrients) return true;
  return (
    nutrients.caloriesKcal === null ||
    nutrients.proteinG === null ||
    nutrients.carbohydratesG === null ||
    nutrients.fatG === null
  );
}
