import { getConfig } from "../../config/env";
import {
  isNutrientIncomplete,
  roundNutrient,
  type FoodDataProvider,
  type FoodSearchContext,
  type NormalizedFoodResult,
  type NormalizedNutrientValues,
  type NormalizedServingInfo,
  type ProviderDetailOutcome,
  type ProviderSearchOutcome,
} from "./types";

interface UsdaFoodNutrient {
  nutrientId?: number;
  nutrientNumber?: string;
  nutrientName?: string;
  unitName?: string;
  value?: number;
  amount?: number;
  nutrient?: {
    id?: number;
    number?: string;
    name?: string;
    unitName?: string;
  };
}

interface UsdaFoodPortion {
  gramWeight?: number;
  portionDescription?: string;
  modifier?: string;
}

interface UsdaLabelNutrients {
  calories?: { value?: number };
  protein?: { value?: number };
  carbohydrates?: { value?: number };
  fat?: { value?: number };
}

interface UsdaFoodRecord {
  fdcId?: number;
  description?: string;
  dataType?: string;
  brandOwner?: string;
  brandName?: string;
  gtinUpc?: string;
  foodCategory?: string | { description?: string };
  servingSize?: number;
  servingSizeUnit?: string;
  householdServingFullText?: string;
  foodNutrients?: UsdaFoodNutrient[];
  foodPortions?: UsdaFoodPortion[];
  labelNutrients?: UsdaLabelNutrients;
}

const PROVIDER_ID = "usda_fdc" as const;
const PROVIDER_LABEL = "USDA FoodData Central";
const PROVIDER_ATTRIBUTION = "USDA FoodData Central";

function toFiniteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? roundNutrient(value)
    : null;
}

function readNutrientMeta(item: UsdaFoodNutrient): {
  id?: number;
  number?: string;
  unit?: string;
  amount: number | null;
} {
  const id = item.nutrientId ?? item.nutrient?.id;
  const number = item.nutrientNumber ?? item.nutrient?.number;
  const unit = (item.unitName ?? item.nutrient?.unitName ?? "").toUpperCase();
  const amount = toFiniteNumber(item.value ?? item.amount);
  return { id, number, unit, amount };
}

function extractUsdaNutrients(
  nutrients: UsdaFoodNutrient[] | undefined,
): NormalizedNutrientValues | null {
  if (!Array.isArray(nutrients) || nutrients.length === 0) return null;

  let caloriesKcal: number | null = null;
  let atwaterCaloriesKcal: number | null = null;
  let proteinG: number | null = null;
  let carbohydratesG: number | null = null;
  let fatG: number | null = null;

  for (const item of nutrients) {
    const { id, number, unit, amount } = readNutrientMeta(item);
    if (amount === null) continue;

    if ((id === 1008 || number === "208") && (!unit || unit === "KCAL")) {
      caloriesKcal = amount;
    } else if ((id === 2047 || id === 2048) && unit === "KCAL") {
      atwaterCaloriesKcal ??= amount;
    } else if ((id === 1003 || number === "203") && (!unit || unit === "G")) {
      proteinG = amount;
    } else if ((id === 1005 || number === "205") && (!unit || unit === "G")) {
      carbohydratesG = amount;
    } else if ((id === 1004 || number === "204") && (!unit || unit === "G")) {
      fatG = amount;
    }
  }

  const finalCalories = caloriesKcal ?? atwaterCaloriesKcal;
  if (
    finalCalories === null &&
    proteinG === null &&
    carbohydratesG === null &&
    fatG === null
  ) {
    return null;
  }

  return {
    caloriesKcal: finalCalories,
    proteinG,
    carbohydratesG,
    fatG,
  };
}

function extractServingInfo(record: UsdaFoodRecord): NormalizedServingInfo | null {
  const servingSize =
    typeof record.servingSize === "number" &&
    Number.isFinite(record.servingSize) &&
    record.servingSize > 0
      ? roundNutrient(record.servingSize)
      : null;
  const servingUnit =
    typeof record.servingSizeUnit === "string" && record.servingSizeUnit.trim()
      ? record.servingSizeUnit.trim()
      : null;
  const householdServingText =
    typeof record.householdServingFullText === "string" &&
    record.householdServingFullText.trim()
      ? record.householdServingFullText.trim()
      : null;

  let gramsPerServing =
    servingSize !== null && servingUnit?.toLowerCase() === "g"
      ? servingSize
      : null;

  let portionText = householdServingText;
  if (gramsPerServing === null && Array.isArray(record.foodPortions)) {
    const gramPortion = record.foodPortions.find(
      (portion) =>
        typeof portion.gramWeight === "number" &&
        Number.isFinite(portion.gramWeight) &&
        portion.gramWeight > 0,
    );
    if (gramPortion?.gramWeight) {
      gramsPerServing = roundNutrient(gramPortion.gramWeight);
      portionText ??=
        gramPortion.portionDescription?.trim() ||
        gramPortion.modifier?.trim() ||
        null;
    }
  }

  if (
    servingSize === null &&
    servingUnit === null &&
    portionText === null &&
    gramsPerServing === null
  ) {
    return null;
  }

  return {
    servingSize,
    servingUnit,
    householdServingText: portionText,
    gramsPerServing,
  };
}

function extractLabelNutrients(
  label: UsdaLabelNutrients | undefined,
): NormalizedNutrientValues | null {
  if (!label) return null;
  const caloriesKcal = toFiniteNumber(label.calories?.value);
  const proteinG = toFiniteNumber(label.protein?.value);
  const carbohydratesG = toFiniteNumber(label.carbohydrates?.value);
  const fatG = toFiniteNumber(label.fat?.value);
  if (
    caloriesKcal === null &&
    proteinG === null &&
    carbohydratesG === null &&
    fatG === null
  ) {
    return null;
  }
  return { caloriesKcal, proteinG, carbohydratesG, fatG };
}

export function normalizeUsdaFood(
  record: UsdaFoodRecord,
): NormalizedFoodResult | null {
  if (
    typeof record.fdcId !== "number" ||
    !Number.isFinite(record.fdcId) ||
    typeof record.description !== "string" ||
    !record.description.trim()
  ) {
    return null;
  }

  const nutrientsPer100g = extractUsdaNutrients(record.foodNutrients);
  const nutrientsPerServing = extractLabelNutrients(record.labelNutrients);
  const serving = extractServingInfo(record);
  const category =
    typeof record.foodCategory === "string"
      ? record.foodCategory.trim() || null
      : typeof record.foodCategory?.description === "string"
        ? record.foodCategory.description.trim() || null
        : null;
  const brand =
    (record.brandName?.trim() || record.brandOwner?.trim()) ?? null;
  const barcode = record.gtinUpc?.trim() || null;
  const sourceId = String(record.fdcId);
  const incomplete = isNutrientIncomplete(nutrientsPer100g);

  return {
    id: `${PROVIDER_ID}:${sourceId}`,
    provider: PROVIDER_ID,
    providerLabel: PROVIDER_LABEL,
    sourceId,
    name: record.description.trim(),
    brand: brand || null,
    category,
    barcode,
    imageUrl: null,
    dataType: record.dataType?.trim() || null,
    trustLevel: "verified_database",
    nutrientBasis: nutrientsPer100g ? "per_100g" : "unknown",
    nutrientsPer100g,
    nutrientsPerServing,
    serving,
    attribution: PROVIDER_ATTRIBUTION,
    isIncomplete: incomplete,
    completenessNote: incomplete
      ? "Some macronutrients or calories are not reported by USDA for this record."
      : null,
  };
}

function classifyHttpError(status: number): {
  status: ProviderSearchOutcome["status"];
  message: string;
} {
  if (status === 429) {
    return {
      status: "rate_limited",
      message: "USDA FoodData Central rate limit reached. Please retry shortly.",
    };
  }
  if (status === 401 || status === 403) {
    return {
      status: "error",
      message: "USDA FoodData Central credentials were rejected.",
    };
  }
  if (status >= 500) {
    return {
      status: "unavailable",
      message: "USDA FoodData Central is temporarily unavailable.",
    };
  }
  return {
    status: "error",
    message: "USDA FoodData Central returned an unexpected error.",
  };
}

function classifyFetchException(error: unknown): {
  status: ProviderSearchOutcome["status"];
  message: string;
} {
  if (
    error instanceof Error &&
    (error.name === "TimeoutError" || error.name === "AbortError")
  ) {
    return {
      status: "timeout",
      message: "USDA FoodData Central request timed out.",
    };
  }
  return {
    status: "unavailable",
    message: "Could not reach USDA FoodData Central.",
  };
}

export class UsdaFdcProvider implements FoodDataProvider {
  public readonly id = PROVIDER_ID;
  public readonly label = PROVIDER_LABEL;
  public readonly attribution = PROVIDER_ATTRIBUTION;

  async search(context: FoodSearchContext): Promise<ProviderSearchOutcome> {
    const config = getConfig();
    if (!config.usdaFdcApiKey) {
      return {
        provider: this.id,
        label: this.label,
        status: "unconfigured",
        results: [],
        message: "USDA FoodData Central API key is not configured.",
      };
    }

    const url = new URL(`${config.usdaFdcBaseUrl}/foods/search`);
    url.searchParams.set("api_key", config.usdaFdcApiKey);
    url.searchParams.set("query", context.query);
    url.searchParams.set("pageSize", String(context.limit));

    let response: Response;
    try {
      response = await fetch(url, {
        signal: AbortSignal.timeout(config.foodProviderTimeoutMs),
      });
    } catch (error) {
      const classified = classifyFetchException(error);
      return {
        provider: this.id,
        label: this.label,
        status: classified.status,
        results: [],
        message: classified.message,
      };
    }

    if (!response.ok) {
      const classified = classifyHttpError(response.status);
      return {
        provider: this.id,
        label: this.label,
        status: classified.status,
        results: [],
        message: classified.message,
      };
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      return {
        provider: this.id,
        label: this.label,
        status: "error",
        results: [],
        message: "USDA FoodData Central returned invalid JSON.",
      };
    }

    const foods =
      typeof payload === "object" &&
      payload !== null &&
      Array.isArray((payload as { foods?: unknown }).foods)
        ? ((payload as { foods: UsdaFoodRecord[] }).foods)
        : null;

    if (!foods) {
      return {
        provider: this.id,
        label: this.label,
        status: "error",
        results: [],
        message: "USDA FoodData Central returned an unexpected payload.",
      };
    }

    const results = foods
      .map((item) => normalizeUsdaFood(item))
      .filter((item): item is NormalizedFoodResult => item !== null)
      .slice(0, context.limit);

    return {
      provider: this.id,
      label: this.label,
      status: "ok",
      results,
      attribution: results.length > 0 ? this.attribution : undefined,
    };
  }

  async getById(
    _userId: number,
    sourceId: string,
  ): Promise<ProviderDetailOutcome> {
    const config = getConfig();
    if (!config.usdaFdcApiKey) {
      return {
        provider: this.id,
        label: this.label,
        status: "unconfigured",
        food: null,
        message: "USDA FoodData Central API key is not configured.",
      };
    }

    if (!/^\d+$/.test(sourceId)) {
      return {
        provider: this.id,
        label: this.label,
        status: "error",
        food: null,
        message: "Invalid USDA FoodData Central food ID.",
      };
    }

    const url = new URL(
      `${config.usdaFdcBaseUrl}/food/${encodeURIComponent(sourceId)}`,
    );
    url.searchParams.set("api_key", config.usdaFdcApiKey);

    let response: Response;
    try {
      response = await fetch(url, {
        signal: AbortSignal.timeout(config.foodProviderTimeoutMs),
      });
    } catch (error) {
      const classified = classifyFetchException(error);
      return {
        provider: this.id,
        label: this.label,
        status: classified.status,
        food: null,
        message: classified.message,
      };
    }

    if (response.status === 404) {
      return {
        provider: this.id,
        label: this.label,
        status: "ok",
        food: null,
      };
    }

    if (!response.ok) {
      const classified = classifyHttpError(response.status);
      return {
        provider: this.id,
        label: this.label,
        status: classified.status,
        food: null,
        message: classified.message,
      };
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      return {
        provider: this.id,
        label: this.label,
        status: "error",
        food: null,
        message: "USDA FoodData Central returned invalid JSON.",
      };
    }

    const food = normalizeUsdaFood(payload as UsdaFoodRecord);
    return {
      provider: this.id,
      label: this.label,
      status: food ? "ok" : "error",
      food,
      attribution: food ? this.attribution : undefined,
      message: food ? undefined : "USDA FoodData Central record could not be parsed.",
    };
  }
}
