import { resolve } from "node:path";

export interface AppConfig {
  port: number;
  frontendOrigin: string;
  jwtSecret: string;
  databasePath: string;
  secureCookies: boolean;
  usdaFdcApiKey: string;
  usdaFdcBaseUrl: string;
  openFoodFactsSearchBaseUrl: string;
  openFoodFactsProductBaseUrl: string;
  openFoodFactsUserAgent: string;
  foodProviderTimeoutMs: number;
  weightMinKg: number;
  weightMaxKg: number;
  waterMinEntryMl: number;
  waterMaxEntryMl: number;
  waterMinGoalMl: number;
  waterMaxGoalMl: number;
}

export function getConfig(): AppConfig {
  const jwtSecret = process.env.JWT_SECRET ?? "";
  if (Buffer.byteLength(jwtSecret, "utf8") < 32) {
    throw new Error("JWT_SECRET must be set to at least 32 bytes.");
  }

  const frontendOrigin = process.env.FRONTEND_ORIGIN ?? "http://localhost:5173";
  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(frontendOrigin);
  } catch {
    throw new Error("FRONTEND_ORIGIN must be a valid HTTP or HTTPS origin.");
  }
  if (
    !["http:", "https:"].includes(parsedOrigin.protocol) ||
    parsedOrigin.origin !== frontendOrigin
  ) {
    throw new Error("FRONTEND_ORIGIN must contain only an HTTP or HTTPS origin.");
  }

  const port = Number(process.env.PORT ?? 5000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be a valid TCP port.");
  }

  const foodProviderTimeoutMs = Number(
    process.env.FOOD_PROVIDER_TIMEOUT_MS ?? 5000,
  );
  if (
    !Number.isInteger(foodProviderTimeoutMs) ||
    foodProviderTimeoutMs < 100 ||
    foodProviderTimeoutMs > 30000
  ) {
    throw new Error("FOOD_PROVIDER_TIMEOUT_MS must be between 100 and 30000.");
  }

  const weightMinKg = Number(process.env.WEIGHT_MIN_KG ?? 20);
  const weightMaxKg = Number(process.env.WEIGHT_MAX_KG ?? 500);
  if (!Number.isFinite(weightMinKg) || weightMinKg <= 0) {
    throw new Error("WEIGHT_MIN_KG must be a finite positive number.");
  }
  if (!Number.isFinite(weightMaxKg) || weightMaxKg <= weightMinKg) {
    throw new Error(
      "WEIGHT_MAX_KG must be a finite number greater than WEIGHT_MIN_KG.",
    );
  }

  const waterMinEntryMl = Number(process.env.WATER_MIN_ENTRY_ML ?? 10);
  const waterMaxEntryMl = Number(process.env.WATER_MAX_ENTRY_ML ?? 5000);
  if (!Number.isInteger(waterMinEntryMl) || waterMinEntryMl < 1) {
    throw new Error("WATER_MIN_ENTRY_ML must be a positive integer.");
  }
  if (!Number.isInteger(waterMaxEntryMl) || waterMaxEntryMl <= waterMinEntryMl) {
    throw new Error(
      "WATER_MAX_ENTRY_ML must be an integer greater than WATER_MIN_ENTRY_ML.",
    );
  }

  const waterMinGoalMl = Number(process.env.WATER_MIN_GOAL_ML ?? 250);
  const waterMaxGoalMl = Number(process.env.WATER_MAX_GOAL_ML ?? 10000);
  if (!Number.isInteger(waterMinGoalMl) || waterMinGoalMl < 1) {
    throw new Error("WATER_MIN_GOAL_ML must be a positive integer.");
  }
  if (!Number.isInteger(waterMaxGoalMl) || waterMaxGoalMl <= waterMinGoalMl) {
    throw new Error(
      "WATER_MAX_GOAL_ML must be an integer greater than WATER_MIN_GOAL_ML.",
    );
  }

  return {
    port,
    frontendOrigin,
    jwtSecret,
    databasePath: resolve(process.env.DATABASE_PATH ?? "./data/manora.sqlite"),
    secureCookies: process.env.NODE_ENV === "production",
    usdaFdcApiKey: (process.env.USDA_FDC_API_KEY ?? "").trim(),
    usdaFdcBaseUrl: (
      process.env.USDA_FDC_BASE_URL ?? "https://api.nal.usda.gov/fdc/v1"
    ).replace(/\/+$/, ""),
    openFoodFactsSearchBaseUrl: (
      process.env.OPEN_FOOD_FACTS_SEARCH_BASE_URL ??
      "https://search.openfoodfacts.org"
    ).replace(/\/+$/, ""),
    openFoodFactsProductBaseUrl: (
      process.env.OPEN_FOOD_FACTS_PRODUCT_BASE_URL ??
      "https://world.openfoodfacts.org"
    ).replace(/\/+$/, ""),
    openFoodFactsUserAgent:
      (process.env.OPEN_FOOD_FACTS_USER_AGENT ?? "").trim() ||
      "MANORA/1.0 (https://manora.app; support@manora.app)",
    foodProviderTimeoutMs,
    weightMinKg,
    weightMaxKg,
    waterMinEntryMl,
    waterMaxEntryMl,
    waterMinGoalMl,
    waterMaxGoalMl,
  };
}
