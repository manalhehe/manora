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

interface OffNutriments {
  "energy-kcal_100g"?: unknown;
  energy_100g?: unknown;
  energy_unit?: unknown;
  proteins_100g?: unknown;
  carbohydrates_100g?: unknown;
  fat_100g?: unknown;
  "energy-kcal_serving"?: unknown;
  proteins_serving?: unknown;
  carbohydrates_serving?: unknown;
  fat_serving?: unknown;
}

interface OffProductRecord {
  code?: unknown;
  product_name?: unknown;
  product_name_en?: unknown;
  product_name_fr?: unknown;
  product_name_ar?: unknown;
  generic_name?: unknown;
  brands?: unknown;
  categories?: unknown;
  image_front_small_url?: unknown;
  image_small_url?: unknown;
  image_url?: unknown;
  serving_size?: unknown;
  serving_quantity?: unknown;
  nutriments?: OffNutriments;
}

const PROVIDER_ID = "open_food_facts" as const;
const PROVIDER_LABEL = "Open Food Facts";
const PROVIDER_ATTRIBUTION =
  "Data from Open Food Facts under the Open Database License (ODbL)";

const PRODUCT_FIELDS = [
  "code",
  "product_name",
  "product_name_en",
  "product_name_fr",
  "product_name_ar",
  "generic_name",
  "brands",
  "categories",
  "image_front_small_url",
  "image_small_url",
  "image_url",
  "serving_size",
  "serving_quantity",
  "nutriments",
].join(",");

const CACHE_TTL_MS = 5 * 60 * 1000;
const CACHE_MAX_ENTRIES = 100;
const SEARCH_RATE_LIMIT = 8;
const PRODUCT_RATE_LIMIT = 12;
const RATE_WINDOW_MS = 60 * 1000;

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

const searchCache = new Map<string, CacheEntry<ProviderSearchOutcome>>();
const productCache = new Map<string, CacheEntry<ProviderDetailOutcome>>();
const searchTimestamps: number[] = [];
const productTimestamps: number[] = [];

export function resetOpenFoodFactsState(): void {
  searchCache.clear();
  productCache.clear();
  searchTimestamps.length = 0;
  productTimestamps.length = 0;
}

function consumeRateSlot(timestamps: number[], maxRequests: number): boolean {
  const now = Date.now();
  while (timestamps.length > 0 && now - timestamps[0] >= RATE_WINDOW_MS) {
    timestamps.shift();
  }
  if (timestamps.length >= maxRequests) {
    return false;
  }
  timestamps.push(now);
  return true;
}

function readCache<T>(
  cache: Map<string, CacheEntry<T>>,
  key: string,
): T | undefined {
  const entry = cache.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt <= Date.now()) {
    cache.delete(key);
    return undefined;
  }
  return entry.value;
}

function writeCache<T>(
  cache: Map<string, CacheEntry<T>>,
  key: string,
  value: T,
): void {
  if (cache.size >= CACHE_MAX_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) {
      cache.delete(oldestKey);
    }
  }
  cache.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, value });
}

function readNonEmptyString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function toNonNegativeNumber(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) && value >= 0 ? roundNutrient(value) : null;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed >= 0 ? roundNutrient(parsed) : null;
  }
  return null;
}

function extractNutrients100g(
  nutriments: OffNutriments | undefined,
): NormalizedNutrientValues | null {
  if (!nutriments || typeof nutriments !== "object") return null;

  let caloriesKcal = toNonNegativeNumber(nutriments["energy-kcal_100g"]);
  if (
    caloriesKcal === null &&
    typeof nutriments.energy_unit === "string" &&
    nutriments.energy_unit.trim().toLowerCase() === "kcal"
  ) {
    caloriesKcal = toNonNegativeNumber(nutriments.energy_100g);
  }

  const proteinG = toNonNegativeNumber(nutriments.proteins_100g);
  const carbohydratesG = toNonNegativeNumber(nutriments.carbohydrates_100g);
  const fatG = toNonNegativeNumber(nutriments.fat_100g);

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

function extractServingNutrients(
  nutriments: OffNutriments | undefined,
): NormalizedNutrientValues | null {
  if (!nutriments || typeof nutriments !== "object") return null;

  const caloriesKcal = toNonNegativeNumber(nutriments["energy-kcal_serving"]);
  const proteinG = toNonNegativeNumber(nutriments.proteins_serving);
  const carbohydratesG = toNonNegativeNumber(nutriments.carbohydrates_serving);
  const fatG = toNonNegativeNumber(nutriments.fat_serving);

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

function extractServingInfo(
  record: OffProductRecord,
): NormalizedServingInfo | null {
  const householdServingText = readNonEmptyString(record.serving_size);
  const servingQuantity = toNonNegativeNumber(record.serving_quantity);
  const gramsPerServing =
    servingQuantity !== null && servingQuantity > 0 ? servingQuantity : null;

  if (!householdServingText && gramsPerServing === null) {
    return null;
  }

  return {
    servingSize: gramsPerServing,
    servingUnit: gramsPerServing !== null ? "g" : null,
    householdServingText,
    gramsPerServing,
  };
}

export function normalizeOpenFoodFactsProduct(
  record: OffProductRecord,
  preferredLang: "en" | "fr" | "ar" | "all" = "all",
): NormalizedFoodResult | null {
  const code = readNonEmptyString(record.code);
  const langSpecificName =
    preferredLang === "en"
      ? readNonEmptyString(record.product_name_en)
      : preferredLang === "fr"
        ? readNonEmptyString(record.product_name_fr)
        : preferredLang === "ar"
          ? readNonEmptyString(record.product_name_ar)
          : null;

  const name =
    langSpecificName ??
    readNonEmptyString(record.product_name) ??
    readNonEmptyString(record.product_name_en) ??
    readNonEmptyString(record.product_name_fr) ??
    readNonEmptyString(record.product_name_ar) ??
    readNonEmptyString(record.generic_name);

  if (!code || !name) return null;

  const nutrientsPer100g = extractNutrients100g(record.nutriments);
  const nutrientsPerServing = extractServingNutrients(record.nutriments);
  const serving = extractServingInfo(record);
  const incomplete = isNutrientIncomplete(nutrientsPer100g);

  return {
    id: `${PROVIDER_ID}:${code}`,
    provider: PROVIDER_ID,
    providerLabel: PROVIDER_LABEL,
    sourceId: code,
    name,
    brand: readNonEmptyString(record.brands),
    category: readNonEmptyString(record.categories),
    barcode: code,
    imageUrl:
      readNonEmptyString(record.image_front_small_url) ??
      readNonEmptyString(record.image_small_url) ??
      readNonEmptyString(record.image_url),
    dataType: "packaged_product",
    trustLevel: "community_database",
    nutrientBasis: nutrientsPer100g ? "per_100g" : "unknown",
    nutrientsPer100g,
    nutrientsPerServing,
    serving,
    attribution: PROVIDER_ATTRIBUTION,
    isIncomplete: incomplete,
    completenessNote: incomplete
      ? "Some nutrition fields are missing on Open Food Facts for this product."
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
      message: "Open Food Facts rate limit reached. Please retry shortly.",
    };
  }
  if (status >= 500) {
    return {
      status: "unavailable",
      message: "Open Food Facts is temporarily unavailable.",
    };
  }
  return {
    status: "error",
    message: "Open Food Facts returned an unexpected error.",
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
      message: "Open Food Facts request timed out.",
    };
  }
  return {
    status: "unavailable",
    message: "Could not reach Open Food Facts.",
  };
}

export class OpenFoodFactsProvider implements FoodDataProvider {
  public readonly id = PROVIDER_ID;
  public readonly label = PROVIDER_LABEL;
  public readonly attribution = PROVIDER_ATTRIBUTION;

  async search(context: FoodSearchContext): Promise<ProviderSearchOutcome> {
    const config = getConfig();
    const cacheKey = `${config.openFoodFactsSearchBaseUrl}|${context.query.toLowerCase()}|${context.lang}|${context.limit}`;
    const cached = readCache(searchCache, cacheKey);
    if (cached) return cached;

    if (!consumeRateSlot(searchTimestamps, SEARCH_RATE_LIMIT)) {
      return {
        provider: this.id,
        label: this.label,
        status: "rate_limited",
        results: [],
        message:
          "Open Food Facts search rate limit protection is active. Please wait a moment.",
      };
    }

    const url = new URL(`${config.openFoodFactsSearchBaseUrl}/search`);
    url.searchParams.set("q", context.query);
    url.searchParams.set("page_size", String(context.limit));
    url.searchParams.set("fields", PRODUCT_FIELDS);
    if (context.lang !== "all") {
      url.searchParams.set("langs", context.lang);
    }

    let response: Response;
    try {
      response = await fetch(url, {
        headers: {
          "User-Agent": config.openFoodFactsUserAgent,
          Accept: "application/json",
        },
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
        message: "Open Food Facts returned invalid JSON.",
      };
    }

    const rawProducts =
      typeof payload === "object" && payload !== null
        ? Array.isArray((payload as { hits?: unknown }).hits)
          ? (payload as { hits: OffProductRecord[] }).hits
          : Array.isArray((payload as { products?: unknown }).products)
            ? (payload as { products: OffProductRecord[] }).products
            : null
        : null;

    if (!rawProducts) {
      return {
        provider: this.id,
        label: this.label,
        status: "error",
        results: [],
        message: "Open Food Facts returned an unexpected search payload.",
      };
    }

    const results = rawProducts
      .map((item) => normalizeOpenFoodFactsProduct(item, context.lang))
      .filter((item): item is NormalizedFoodResult => item !== null)
      .slice(0, context.limit);

    const outcome: ProviderSearchOutcome = {
      provider: this.id,
      label: this.label,
      status: "ok",
      results,
      attribution: results.length > 0 ? this.attribution : undefined,
    };
    writeCache(searchCache, cacheKey, outcome);
    return outcome;
  }

  async getById(
    _userId: number,
    sourceId: string,
  ): Promise<ProviderDetailOutcome> {
    return this.getByBarcode(_userId, sourceId);
  }

  async getByBarcode(
    _userId: number,
    barcode: string,
  ): Promise<ProviderDetailOutcome> {
    if (!/^\d{8,14}$/.test(barcode)) {
      return {
        provider: this.id,
        label: this.label,
        status: "error",
        food: null,
        message: "Invalid barcode format. Use 8 to 14 digits.",
      };
    }

    const config = getConfig();
    const cacheKey = `${config.openFoodFactsProductBaseUrl}|${barcode}`;
    const cached = readCache(productCache, cacheKey);
    if (cached) return cached;

    if (!consumeRateSlot(productTimestamps, PRODUCT_RATE_LIMIT)) {
      return {
        provider: this.id,
        label: this.label,
        status: "rate_limited",
        food: null,
        message:
          "Open Food Facts product rate limit protection is active. Please wait a moment.",
      };
    }

    const url = new URL(
      `${config.openFoodFactsProductBaseUrl}/api/v2/product/${encodeURIComponent(barcode)}.json`,
    );
    url.searchParams.set("fields", PRODUCT_FIELDS);

    let response: Response;
    try {
      response = await fetch(url, {
        headers: {
          "User-Agent": config.openFoodFactsUserAgent,
          Accept: "application/json",
        },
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
      const notFound: ProviderDetailOutcome = {
        provider: this.id,
        label: this.label,
        status: "ok",
        food: null,
      };
      writeCache(productCache, cacheKey, notFound);
      return notFound;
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
        message: "Open Food Facts returned invalid JSON.",
      };
    }

    const record =
      typeof payload === "object" && payload !== null
        ? (payload as { status?: unknown; product?: OffProductRecord })
        : {};
    if (record.status === 0 || !record.product) {
      const notFound: ProviderDetailOutcome = {
        provider: this.id,
        label: this.label,
        status: "ok",
        food: null,
      };
      writeCache(productCache, cacheKey, notFound);
      return notFound;
    }

    const food = normalizeOpenFoodFactsProduct({
      ...record.product,
      code: record.product.code ?? barcode,
    });
    const outcome: ProviderDetailOutcome = {
      provider: this.id,
      label: this.label,
      status: food ? "ok" : "error",
      food,
      attribution: food ? this.attribution : undefined,
      message: food ? undefined : "Product record could not be normalized.",
    };
    if (food) {
      writeCache(productCache, cacheKey, outcome);
    }
    return outcome;
  }
}
