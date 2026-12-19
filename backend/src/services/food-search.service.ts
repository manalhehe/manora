import {
  CustomFoodProvider,
  RecipeFoodProvider,
} from "./food-providers/local-food.providers";
import { OpenFoodFactsProvider } from "./food-providers/open-food-facts.provider";
import type {
  FoodDataProvider,
  FoodProviderId,
  FoodSearchContext,
  NormalizedFoodResult,
  ProviderDetailOutcome,
  ProviderExecutionReport,
  ProviderSearchOutcome,
} from "./food-providers/types";
import { UsdaFdcProvider } from "./food-providers/usda-fdc.provider";

const PROVIDERS: readonly FoodDataProvider[] = [
  new CustomFoodProvider(),
  new RecipeFoodProvider(),
  new OpenFoodFactsProvider(),
  new UsdaFdcProvider(),
];

export const VALID_FOOD_PROVIDERS = new Set<FoodProviderId>(
  PROVIDERS.map((provider) => provider.id),
);

function getProvider(providerId: FoodProviderId): FoodDataProvider | undefined {
  return PROVIDERS.find((provider) => provider.id === providerId);
}

function deduplicateResults(
  results: readonly NormalizedFoodResult[],
): NormalizedFoodResult[] {
  const seenIds = new Set<string>();
  const seenKeys = new Set<string>();
  const deduplicated: NormalizedFoodResult[] = [];

  for (const item of results) {
    if (seenIds.has(item.id)) continue;
    const normalizedKey = `${item.provider}|${item.barcode ?? ""}|${item.name.trim().toLowerCase()}|${(item.brand ?? "").trim().toLowerCase()}`;
    if (seenKeys.has(normalizedKey)) continue;

    seenIds.add(item.id);
    seenKeys.add(normalizedKey);
    deduplicated.push(item);
  }

  return deduplicated;
}

export interface UnifiedFoodSearchResponse {
  query: string;
  results: NormalizedFoodResult[];
  providers: ProviderExecutionReport[];
  attributions: string[];
}

export async function searchFoods(
  context: FoodSearchContext,
  requestedProviders?: readonly FoodProviderId[],
): Promise<UnifiedFoodSearchResponse> {
  const activeProviders =
    requestedProviders && requestedProviders.length > 0
      ? PROVIDERS.filter((provider) => requestedProviders.includes(provider.id))
      : PROVIDERS;

  const perProviderLimit = Math.min(context.limit, 15);
  const settled = await Promise.allSettled(
    activeProviders.map((provider) =>
      provider.search({ ...context, limit: perProviderLimit }),
    ),
  );

  const reports: ProviderExecutionReport[] = [];
  const rawResults: NormalizedFoodResult[] = [];
  const attributions = new Set<string>();

  settled.forEach((outcome, index) => {
    const provider = activeProviders[index];
    if (outcome.status === "fulfilled") {
      const value: ProviderSearchOutcome = outcome.value;
      reports.push({
        provider: value.provider,
        label: value.label,
        status: value.status,
        count: value.results.length,
        ...(value.message ? { message: value.message } : {}),
      });
      if (value.attribution && value.results.length > 0) {
        attributions.add(value.attribution);
      }
      rawResults.push(...value.results);
    } else {
      reports.push({
        provider: provider.id,
        label: provider.label,
        status: "error",
        count: 0,
        message: "Food provider failed unexpectedly.",
      });
    }
  });

  const results = deduplicateResults(rawResults).slice(0, context.limit);

  return {
    query: context.query,
    results,
    providers: reports,
    attributions: [...attributions],
  };
}

export async function lookupFoodByBarcode(
  userId: number,
  barcode: string,
): Promise<{
  food: NormalizedFoodResult | null;
  providers: ProviderExecutionReport[];
  attributions: string[];
}> {
  const barcodeProviders = PROVIDERS.filter(
    (provider) => typeof provider.getByBarcode === "function",
  );

  const settled = await Promise.allSettled(
    barcodeProviders.map((provider) => provider.getByBarcode!(userId, barcode)),
  );

  const reports: ProviderExecutionReport[] = [];
  const attributions = new Set<string>();
  let matchedFood: NormalizedFoodResult | null = null;

  settled.forEach((outcome, index) => {
    const provider = barcodeProviders[index];
    if (outcome.status === "fulfilled") {
      const value = outcome.value;
      reports.push({
        provider: value.provider,
        label: value.label,
        status: value.status,
        count: value.food ? 1 : 0,
        ...(value.message ? { message: value.message } : {}),
      });
      if (value.food && !matchedFood) {
        matchedFood = value.food;
      }
      if (value.food && value.attribution) {
        attributions.add(value.attribution);
      }
    } else {
      reports.push({
        provider: provider.id,
        label: provider.label,
        status: "error",
        count: 0,
        message: "Barcode lookup failed unexpectedly.",
      });
    }
  });

  return {
    food: matchedFood,
    providers: reports,
    attributions: [...attributions],
  };
}

export async function getFoodDetails(
  userId: number,
  providerId: FoodProviderId,
  sourceId: string,
): Promise<ProviderDetailOutcome> {
  const provider = getProvider(providerId);
  if (!provider) {
    return {
      provider: providerId,
      label: providerId,
      status: "error",
      food: null,
      message: "Unknown food provider.",
    };
  }
  return provider.getById(userId, sourceId);
}
