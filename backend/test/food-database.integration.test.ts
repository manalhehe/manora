import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import Database from "better-sqlite3";

function startMockServer(
  handler: (req: IncomingMessage, res: ServerResponse) => void,
) {
  const server = createServer(handler);
  return new Promise<{
    server: ReturnType<typeof createServer>;
    baseUrl: string;
  }>((resolve, reject) => {
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address() as AddressInfo;
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function closeServer(server: ReturnType<typeof createServer>): Promise<void> {
  return new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
}

test("Stage D: global food search, provider failure isolation, custom foods, recipes, and migration", async () => {
  const tempDirectory = mkdtempSync(join(tmpdir(), "manora-stage-d-"));
  const databasePath = join(tempDirectory, "stage-d.sqlite");
  const frontendOrigin = "http://localhost:5173";
  const secretUsdaKey = "secret-usda-key-do-not-leak";

  // Seed an older database schema with the legacy meal_items CHECK constraint to verify safe migration.
  const legacyDb = new Database(databasePath);
  legacyDb.exec(`
    CREATE TABLE users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL COLLATE NOCASE UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );
    CREATE TABLE meals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      meal_type TEXT NOT NULL CHECK (meal_type IN ('breakfast', 'lunch', 'dinner', 'snack')),
      consumed_on TEXT NOT NULL,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      UNIQUE (id, user_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE TABLE meal_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      meal_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      food_name TEXT NOT NULL,
      quantity REAL NOT NULL CHECK (quantity > 0),
      unit TEXT NOT NULL,
      calories_kcal REAL CHECK (calories_kcal IS NULL OR calories_kcal >= 0),
      protein_g REAL CHECK (protein_g IS NULL OR protein_g >= 0),
      carbohydrates_g REAL CHECK (carbohydrates_g IS NULL OR carbohydrates_g >= 0),
      fat_g REAL CHECK (fat_g IS NULL OR fat_g >= 0),
      nutrition_source TEXT NOT NULL DEFAULT 'manual' CHECK (nutrition_source IN ('manual', 'usda_fdc')),
      source_food_id TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (meal_id, user_id) REFERENCES meals(id, user_id) ON DELETE CASCADE
    );
    INSERT INTO users (id, full_name, email, password_hash)
    VALUES (1, 'Legacy User', 'legacy@example.com', 'hash');
    INSERT INTO meals (id, user_id, meal_type, consumed_on, notes)
    VALUES (10, 1, 'breakfast', '2026-11-20', 'Legacy meal');
    INSERT INTO meal_items (id, meal_id, user_id, food_name, quantity, unit, calories_kcal, nutrition_source)
    VALUES (20, 10, 1, 'Legacy oats', 50, 'g', 185, 'manual');
  `);
  legacyDb.close();

  let usdaMode: "ok" | "error500" | "timeout" = "ok";
  let offMode: "ok" | "rate429" | "invalidJson" = "ok";
  let lastOffUserAgent: string | undefined;

  const usdaMock = await startMockServer((req, res) => {
    const reqUrl = new URL(req.url ?? "/", "http://127.0.0.1");
    assert.equal(reqUrl.searchParams.get("api_key"), secretUsdaKey);

    if (usdaMode === "error500") {
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Upstream failure" }));
      return;
    }
    if (usdaMode === "timeout") {
      setTimeout(() => {
        if (!res.writableEnded) {
          res.writeHead(200);
          res.end("{}");
        }
      }, 600);
      return;
    }

    if (reqUrl.pathname === "/foods/search") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          foods: [
            {
              fdcId: 170284,
              description: "Couscous, dry",
              dataType: "SR Legacy",
              foodCategory: "Cereal Grains and Pasta",
              foodNutrients: [
                { nutrientId: 1008, unitName: "KCAL", value: 376 },
                { nutrientId: 1003, unitName: "G", value: 12.8 },
                { nutrientId: 1005, unitName: "G", value: 77.4 },
                // Intentionally omit fat (1004) to verify null preservation
              ],
            },
          ],
        }),
      );
      return;
    }

    if (reqUrl.pathname === "/food/170284") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          fdcId: 170284,
          description: "Couscous, dry",
          dataType: "SR Legacy",
          foodCategory: { description: "Cereal Grains and Pasta" },
          foodPortions: [{ gramWeight: 173, portionDescription: "1 cup" }],
          foodNutrients: [
            {
              nutrient: { id: 1008, unitName: "kcal" },
              amount: 376,
            },
            {
              nutrient: { id: 1003, unitName: "g" },
              amount: 12.8,
            },
            {
              nutrient: { id: 1005, unitName: "g" },
              amount: 77.4,
            },
          ],
        }),
      );
      return;
    }

    res.writeHead(404);
    res.end("{}");
  });

  const offMock = await startMockServer((req, res) => {
    lastOffUserAgent = req.headers["user-agent"];
    const reqUrl = new URL(req.url ?? "/", "http://127.0.0.1");

    if (offMode === "rate429") {
      res.writeHead(429, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Too many requests" }));
      return;
    }
    if (offMode === "invalidJson") {
      res.writeHead(200, { "Content-Type": "text/plain" });
      res.end("not-json");
      return;
    }

    if (reqUrl.pathname === "/search") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          hits: [
            {
              code: "6111035000123",
              product_name: "Couscous Dari",
              product_name_fr: "Couscous Dari",
              product_name_ar: "كسكس داري",
              brands: "Dari",
              categories: "Couscous, Moroccan grains",
              serving_size: "75 g",
              serving_quantity: 75,
              nutriments: {
                "energy-kcal_100g": 356,
                proteins_100g: 12,
                carbohydrates_100g: 72,
                fat_100g: 1.8,
              },
            },
            {
              // Duplicate barcode entry should be deduplicated
              code: "6111035000123",
              product_name: "Couscous Dari",
              brands: "Dari",
              nutriments: { "energy-kcal_100g": 356 },
            },
          ],
        }),
      );
      return;
    }

    if (reqUrl.pathname === "/api/v2/product/6111035000123.json") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          status: 1,
          product: {
            code: "6111035000123",
            product_name: "Couscous Dari",
            brands: "Dari",
            categories: "Moroccan grains",
            image_front_small_url: "https://example.org/couscous.jpg",
            serving_size: "75 g",
            serving_quantity: 75,
            nutriments: {
              "energy-kcal_100g": 356,
              proteins_100g: 12,
              carbohydrates_100g: 72,
              fat_100g: 1.8,
            },
          },
        }),
      );
      return;
    }

    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ status: 0 }));
  });

  process.env.DATABASE_PATH = databasePath;
  process.env.FRONTEND_ORIGIN = frontendOrigin;
  process.env.JWT_SECRET = randomBytes(32).toString("hex");
  process.env.NODE_ENV = "test";
  process.env.USDA_FDC_API_KEY = secretUsdaKey;
  process.env.USDA_FDC_BASE_URL = usdaMock.baseUrl;
  process.env.OPEN_FOOD_FACTS_SEARCH_BASE_URL = offMock.baseUrl;
  process.env.OPEN_FOOD_FACTS_PRODUCT_BASE_URL = offMock.baseUrl;
  process.env.OPEN_FOOD_FACTS_USER_AGENT =
    "MANORA-Test/1.0 (test@manora.local)";
  process.env.FOOD_PROVIDER_TIMEOUT_MS = "250";

  const [
    { createApp },
    { closeDatabase, getDatabase },
    { resetOpenFoodFactsState },
  ] = await Promise.all([
    import("../src/app"),
    import("../src/database"),
    import("../src/services/food-providers/open-food-facts.provider"),
  ]);

  resetOpenFoodFactsState();
  const app = createApp();
  const server = app.listen(0);

  try {
    await once(server, "listening");
    const address = server.address() as AddressInfo;
    const apiOrigin = `http://127.0.0.1:${address.port}`;

    // Verify legacy meal_items row survived migration and schema accepts new sources
    const db = getDatabase();
    const legacyRow = db
      .prepare("SELECT food_name, calories_kcal FROM meal_items WHERE id = 20")
      .get() as { food_name: string; calories_kcal: number };
    assert.deepEqual(legacyRow, { food_name: "Legacy oats", calories_kcal: 185 });

    const send = (
      path: string,
      method: string,
      body?: Record<string, unknown>,
      cookie?: string,
      origin = frontendOrigin,
    ) =>
      fetch(`${apiOrigin}${path}`, {
        method,
        headers: {
          Origin: origin,
          ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
          ...(cookie ? { Cookie: cookie } : {}),
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });

    const register = async (name: string, email: string) => {
      const response = await send("/api/auth/register", "POST", {
        fullName: name,
        email,
        password: "secure-password-42",
      });
      assert.equal(response.status, 201);
      const cookie = response.headers.get("set-cookie")?.split(";")[0];
      assert.ok(cookie);
      return cookie;
    };

    const aliceCookie = await register("Alice", "stage-d-alice@example.com");
    const bobCookie = await register("Bob", "stage-d-bob@example.com");

    // 1. Auth & search validation
    assert.equal(
      (await send("/api/nutrition/foods/search?q=couscous", "GET")).status,
      401,
    );
    assert.equal(
      (
        await send(
          "/api/nutrition/foods/search?q=a",
          "GET",
          undefined,
          aliceCookie,
        )
      ).status,
      400,
    );
    assert.equal(
      (
        await send(
          "/api/nutrition/foods/search?q=couscous&providers=unknown",
          "GET",
          undefined,
          aliceCookie,
        )
      ).status,
      400,
    );
    assert.equal(
      (
        await send(
          "/api/nutrition/foods/barcode/123",
          "GET",
          undefined,
          aliceCookie,
        )
      ).status,
      400,
    );

    // 2. Custom food creation, scaling basis, and user isolation
    const createCustomResponse = await send(
      "/api/nutrition/custom-foods",
      "POST",
      {
        name: "Homemade Harira",
        category: "Moroccan soup",
        basisQuantityG: 250,
        servingSize: 250,
        servingUnit: "g",
        caloriesKcal: 210,
        proteinG: 11,
        carbohydratesG: 32,
        fatG: null,
      },
      aliceCookie,
    );
    assert.equal(createCustomResponse.status, 201);
    const customFood = (
      (await createCustomResponse.json()) as {
        customFood: { id: number; fatG: number | null; basisQuantityG: number };
      }
    ).customFood;
    assert.equal(customFood.fatG, null);
    assert.equal(customFood.basisQuantityG, 250);

    // Cross-user isolation on custom food
    assert.equal(
      (
        await send(
          `/api/nutrition/custom-foods/${customFood.id}`,
          "DELETE",
          {},
          bobCookie,
        )
      ).status,
      404,
    );

    // 3. Recipe creation, ingredient totals, incomplete labeling, and ownership
    const createRecipeResponse = await send(
      "/api/nutrition/recipes",
      "POST",
      {
        name: "Chicken Tagine",
        category: "Moroccan dinner",
        servings: 2,
        ingredients: [
          {
            foodName: "Chicken thigh",
            quantityGrams: 300,
            nutritionSource: "usda_fdc",
            sourceFoodId: "171450",
            caloriesKcal: 530,
            proteinG: 54,
            carbohydratesG: 0,
            fatG: 34,
          },
          {
            foodName: "Preserved lemon",
            quantityGrams: 40,
            nutritionSource: "manual",
            sourceFoodId: null,
            caloriesKcal: null,
            proteinG: null,
            carbohydratesG: null,
            fatG: null,
          },
        ],
      },
      aliceCookie,
    );
    assert.equal(createRecipeResponse.status, 201);
    const recipe = (
      (await createRecipeResponse.json()) as {
        recipe: {
          id: number;
          totals: {
            totalWeightGrams: number;
            isIncomplete: boolean;
            caloriesKcal: {
              total: number | null;
              perServing: number | null;
              knownCount: number;
              ingredientCount: number;
            };
          };
        };
      }
    ).recipe;
    assert.equal(recipe.totals.totalWeightGrams, 340);
    assert.equal(recipe.totals.isIncomplete, true);
    assert.deepEqual(recipe.totals.caloriesKcal, {
      total: 530,
      perServing: 265,
      knownCount: 1,
      ingredientCount: 2,
    });
    assert.equal(
      (
        await send(
          `/api/nutrition/recipes/${recipe.id}`,
          "DELETE",
          {},
          bobCookie,
        )
      ).status,
      404,
    );

    // 4. Unified global search across USDA + Open Food Facts + Custom + Recipes
    const searchResponse = await send(
      "/api/nutrition/foods/search?q=couscous&lang=fr",
      "GET",
      undefined,
      aliceCookie,
    );
    assert.equal(searchResponse.status, 200);
    const searchBody = (await searchResponse.json()) as {
      results: Array<{
        id: string;
        provider: string;
        name: string;
        nutrientsPer100g: {
          caloriesKcal: number | null;
          fatG: number | null;
        } | null;
        isIncomplete: boolean;
        attribution: string | null;
      }>;
      providers: Array<{ provider: string; status: string; count: number }>;
      attributions: string[];
    };

    assert.equal(
      lastOffUserAgent,
      "MANORA-Test/1.0 (test@manora.local)",
    );
    const usdaItem = searchBody.results.find((r) => r.provider === "usda_fdc");
    assert.ok(usdaItem);
    assert.equal(usdaItem.nutrientsPer100g?.caloriesKcal, 376);
    assert.equal(usdaItem.nutrientsPer100g?.fatG, null);
    assert.equal(usdaItem.isIncomplete, true);

    const offItems = searchBody.results.filter(
      (r) => r.provider === "open_food_facts",
    );
    assert.equal(offItems.length, 1); // deduplicated
    assert.equal(offItems[0].nutrientsPer100g?.caloriesKcal, 356);
    assert.ok(
      searchBody.attributions.some((entry) => entry.includes("ODbL")),
    );

    // 5. Barcode lookup & food detail endpoint
    const barcodeRes = await send(
      "/api/nutrition/foods/barcode/6111035000123",
      "GET",
      undefined,
      aliceCookie,
    );
    assert.equal(barcodeRes.status, 200);
    const barcodeBody = (await barcodeRes.json()) as {
      food: { id: string; barcode: string; imageUrl: string | null };
    };
    assert.equal(barcodeBody.food.id, "open_food_facts:6111035000123");
    assert.equal(
      barcodeBody.food.imageUrl,
      "https://example.org/couscous.jpg",
    );

    const detailRes = await send(
      "/api/nutrition/foods/usda_fdc/170284",
      "GET",
      undefined,
      aliceCookie,
    );
    assert.equal(detailRes.status, 200);
    const detailBody = (await detailRes.json()) as {
      food: { serving: { gramsPerServing: number | null } | null };
    };
    assert.equal(detailBody.food.serving?.gramsPerServing, 173);

    // 6. Partial provider failure & timeout isolation (USDA 500 + OFF 429, local providers still succeed)
    resetOpenFoodFactsState();
    usdaMode = "error500";
    offMode = "rate429";
    const partialRes = await send(
      "/api/nutrition/foods/search?q=harira",
      "GET",
      undefined,
      aliceCookie,
    );
    assert.equal(partialRes.status, 200);
    const partialBody = (await partialRes.json()) as {
      results: Array<{ provider: string; nutrientsPer100g: { caloriesKcal: number | null } | null }>;
      providers: Array<{ provider: string; status: string; message?: string }>;
    };
    assert.equal(
      partialBody.providers.find((p) => p.provider === "usda_fdc")?.status,
      "unavailable",
    );
    assert.equal(
      partialBody.providers.find((p) => p.provider === "open_food_facts")
        ?.status,
      "rate_limited",
    );
    // Custom food ("Homemade Harira") scaled from 250g -> 100g (210 * 100 / 250 = 84 kcal)
    const customMatch = partialBody.results.find(
      (r) => r.provider === "custom_food",
    );
    assert.ok(customMatch);
    assert.equal(customMatch.nutrientsPer100g?.caloriesKcal, 84);
    assert.ok(!JSON.stringify(partialBody).includes(secretUsdaKey));

    // USDA timeout + OFF invalid JSON isolation
    resetOpenFoodFactsState();
    usdaMode = "timeout";
    offMode = "invalidJson";
    const timeoutRes = await send(
      "/api/nutrition/foods/search?q=tagine",
      "GET",
      undefined,
      aliceCookie,
    );
    assert.equal(timeoutRes.status, 200);
    const timeoutBody = (await timeoutRes.json()) as {
      results: Array<{ provider: string }>;
      providers: Array<{ provider: string; status: string }>;
    };
    assert.equal(
      timeoutBody.providers.find((p) => p.provider === "usda_fdc")?.status,
      "timeout",
    );
    assert.equal(
      timeoutBody.providers.find((p) => p.provider === "open_food_facts")
        ?.status,
      "error",
    );
    assert.ok(timeoutBody.results.some((r) => r.provider === "recipe"));

    // 7. Log searched Open Food Facts item into meal_items and confirm nutritionSource preservation
    const mealRes = await send(
      "/api/nutrition/meals",
      "POST",
      { mealType: "lunch", consumedOn: "2026-11-21" },
      aliceCookie,
    );
    assert.equal(mealRes.status, 201);
    const mealId = ((await mealRes.json()) as { meal: { id: number } }).meal.id;

    const addItemRes = await send(
      `/api/nutrition/meals/${mealId}/items`,
      "POST",
      {
        foodName: "Couscous Dari (Dari)",
        quantity: 75,
        unit: "g",
        caloriesKcal: 267,
        proteinG: 9,
        carbohydratesG: 54,
        fatG: 1.4,
        nutritionSource: "open_food_facts",
        sourceFoodId: "6111035000123",
      },
      aliceCookie,
    );
    assert.equal(addItemRes.status, 201);
    const loggedItem = (
      (await addItemRes.json()) as {
        item: { nutritionSource: string; sourceFoodId: string | null };
      }
    ).item;
    assert.equal(loggedItem.nutritionSource, "open_food_facts");
    assert.equal(loggedItem.sourceFoodId, "6111035000123");
  } finally {
    await closeServer(server);
    await closeServer(usdaMock.server);
    await closeServer(offMock.server);
    closeDatabase();
    rmSync(tempDirectory, { recursive: true, force: true });
  }
});

test("Stage D: 50-ingredient recipe payload limit and per-user food endpoint rate limits", async () => {
  const tempDirectory = mkdtempSync(join(tmpdir(), "manora-stage-d-limits-"));
  const databasePath = join(tempDirectory, "limits.sqlite");
  const offMock = await startMockServer((_req, res) => {
    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ status: 0 }));
  });
  process.env.DATABASE_PATH = databasePath;
  process.env.JWT_SECRET = "c".repeat(48);
  process.env.FRONTEND_ORIGIN = "http://localhost:5173";
  process.env.USDA_FDC_API_KEY = "";
  process.env.OPEN_FOOD_FACTS_SEARCH_BASE_URL = offMock.baseUrl;
  process.env.OPEN_FOOD_FACTS_PRODUCT_BASE_URL = offMock.baseUrl;
  process.env.FOOD_PROVIDER_TIMEOUT_MS = "1000";

  const [{ createApp }, { closeDatabase }] = await Promise.all([
    import("../src/app"),
    import("../src/database"),
  ]);

  const app = createApp();
  const server = app.listen(0);
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const send = (
    path: string,
    method: string,
    body?: unknown,
    cookie?: string,
  ) =>
    fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        Origin: "http://localhost:5173",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

  try {
    const userAReg = await send("/api/auth/register", "POST", {
      fullName: "Rate User A",
      email: "rate-a@example.com",
      password: "Password123!",
    });
    assert.equal(userAReg.status, 201);
    const cookieA = userAReg.headers.getSetCookie()[0].split(";")[0];

    const userBReg = await send("/api/auth/register", "POST", {
      fullName: "Rate User B",
      email: "rate-b@example.com",
      password: "Password123!",
    });
    assert.equal(userBReg.status, 201);
    const cookieB = userBReg.headers.getSetCookie()[0].split(";")[0];

    // 1. Valid 50-ingredient recipe (>10 KB JSON) succeeds with 201
    const fiftyIngredients = Array.from({ length: 50 }, (_, index) => ({
      foodName: `Ingredient Number ${index + 1} With Realistic Descriptive Label`,
      quantityGrams: 10 + index,
      nutritionSource: "manual" as const,
      sourceFoodId: `manual-ingredient-ref-${String(index + 1).padStart(4, "0")}-abcdefgh`,
      caloriesKcal: 25,
      proteinG: 2,
      carbohydratesG: 3,
      fatG: 0.5,
    }));
    const largeRecipePayload = {
      name: "Grand 50-Ingredient Feast",
      category: "Composite meal",
      servings: 6,
      notes: "Tests JSON body limit above 10kb for valid 50-ingredient recipes.",
      ingredients: fiftyIngredients,
    };
    assert.ok(
      Buffer.byteLength(JSON.stringify(largeRecipePayload), "utf8") > 10 * 1024,
      "Test payload must exceed the global 10kb limit",
    );

    const largeRecipeRes = await send(
      "/api/nutrition/recipes",
      "POST",
      largeRecipePayload,
      cookieA,
    );
    assert.equal(largeRecipeRes.status, 201);
    const createdRecipeBody = (await largeRecipeRes.json()) as {
      recipe: { id: number; ingredients: unknown[] };
    };
    assert.equal(createdRecipeBody.recipe.ingredients.length, 50);

    // Oversized recipe payload (>64 KB) is still rejected with 413
    const oversizedRes = await send(
      "/api/nutrition/recipes",
      "POST",
      {
        ...largeRecipePayload,
        notes: "x".repeat(70 * 1024),
      },
      cookieA,
    );
    assert.equal(oversizedRes.status, 413);

    // 2. Per-user, per-route rate limit on GET /foods/search (30/min)
    for (let i = 0; i < 30; i += 1) {
      const res = await send(
        "/api/nutrition/foods/search?q=feast&providers=recipe",
        "GET",
        undefined,
        cookieA,
      );
      assert.equal(res.status, 200);
    }
    const searchLimitedA = await send(
      "/api/nutrition/foods/search?q=feast&providers=recipe",
      "GET",
      undefined,
      cookieA,
    );
    assert.equal(searchLimitedA.status, 429);

    // Another user is NOT blocked by User A's rate limit
    const searchAllowedB = await send(
      "/api/nutrition/foods/search?q=feast&providers=recipe",
      "GET",
      undefined,
      cookieB,
    );
    assert.equal(searchAllowedB.status, 200);

    // Separate route (/foods/:provider/:sourceId) is NOT blocked by /foods/search limit
    const detailsAllowedA = await send(
      `/api/nutrition/foods/recipe/${createdRecipeBody.recipe.id}`,
      "GET",
      undefined,
      cookieA,
    );
    assert.equal(detailsAllowedA.status, 200);

    // 3. Barcode endpoint rate limit (30/min)
    for (let i = 0; i < 30; i += 1) {
      const res = await send(
        "/api/nutrition/foods/barcode/00000000",
        "GET",
        undefined,
        cookieA,
      );
      assert.notEqual(res.status, 429);
    }
    const barcodeLimitedA = await send(
      "/api/nutrition/foods/barcode/00000000",
      "GET",
      undefined,
      cookieA,
    );
    assert.equal(barcodeLimitedA.status, 429);

    // 4. Food details endpoint rate limit (60/min; 1 already sent above)
    for (let i = 0; i < 59; i += 1) {
      const res = await send(
        `/api/nutrition/foods/recipe/${createdRecipeBody.recipe.id}`,
        "GET",
        undefined,
        cookieA,
      );
      assert.equal(res.status, 200);
    }
    const detailsLimitedA = await send(
      `/api/nutrition/foods/recipe/${createdRecipeBody.recipe.id}`,
      "GET",
      undefined,
      cookieA,
    );
    assert.equal(detailsLimitedA.status, 429);
  } finally {
    await closeServer(server);
    await closeServer(offMock.server);
    closeDatabase();
    rmSync(tempDirectory, { recursive: true, force: true });
  }
});
