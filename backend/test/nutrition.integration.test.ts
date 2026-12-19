import assert from "node:assert/strict";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { AddressInfo } from "node:net";

test("nutrition manual CRUD, validation, origin protection, and ownership", async () => {
  const tempDirectory = mkdtempSync(join(tmpdir(), "manora-nutrition-"));
  const frontendOrigin = "http://localhost:5173";
  process.env.DATABASE_PATH = join(tempDirectory, "nutrition.sqlite");
  process.env.FRONTEND_ORIGIN = frontendOrigin;
  process.env.JWT_SECRET = randomBytes(32).toString("hex");
  process.env.NODE_ENV = "test";

  const [{ createApp }, { closeDatabase, getDatabase }] = await Promise.all([
    import("../src/app"),
    import("../src/database"),
  ]);
  const server = createApp().listen(0);

  try {
    await once(server, "listening");
    const address = server.address() as AddressInfo;
    const apiOrigin = `http://127.0.0.1:${address.port}`;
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

    const aliceCookie = await register(
      "Alice Example",
      "nutrition-alice@example.com",
    );
    const bobCookie = await register(
      "Bob Example",
      "nutrition-bob@example.com",
    );
    const aliceResponse = await send(
      "/api/auth/me",
      "GET",
      undefined,
      aliceCookie,
    );
    const bobResponse = await send(
      "/api/auth/me",
      "GET",
      undefined,
      bobCookie,
    );
    assert.equal(aliceResponse.status, 200);
    assert.equal(bobResponse.status, 200);
    const aliceBody = await aliceResponse.json() as { user: { id: number } };
    const bobBody = await bobResponse.json() as { user: { id: number } };
    const aliceId = aliceBody.user.id;
    const bobId = bobBody.user.id;

    const unauthorized = await send(
      "/api/nutrition/meals?date=2026-11-21",
      "GET",
    );
    assert.equal(unauthorized.status, 401);

    const emptyMeals = await send(
      "/api/nutrition/meals?date=2026-11-21",
      "GET",
      undefined,
      aliceCookie,
    );
    assert.equal(emptyMeals.status, 200);
    assert.deepEqual(await emptyMeals.json(), {
      date: "2026-11-21",
      meals: [],
    });

    for (const invalidDate of ["2026-02-30", "11/21/2026", "2026-1-01"]) {
      const invalid = await send(
        `/api/nutrition/meals?date=${encodeURIComponent(invalidDate)}`,
        "GET",
        undefined,
        aliceCookie,
      );
      assert.equal(invalid.status, 400);
    }
    const repeatedDate = await send(
      "/api/nutrition/meals?date=2026-11-20&date=2026-11-21",
      "GET",
      undefined,
      aliceCookie,
    );
    assert.equal(repeatedDate.status, 400);

    const invalidMealType = await send(
      "/api/nutrition/meals",
      "POST",
      { mealType: "brunch", consumedOn: "2026-11-21" },
      aliceCookie,
    );
    assert.equal(invalidMealType.status, 400);
    const invalidMealDate = await send(
      "/api/nutrition/meals",
      "POST",
      { mealType: "lunch", consumedOn: "2026-02-30" },
      aliceCookie,
    );
    assert.equal(invalidMealDate.status, 400);

    const createMealResponse = await send(
      "/api/nutrition/meals",
      "POST",
      {
        mealType: "breakfast",
        consumedOn: "2026-11-21",
        notes: "Oatmeal and berries",
        userId: bobId,
      },
      aliceCookie,
    );
    assert.equal(createMealResponse.status, 201);
    const createdMealBody = await createMealResponse.json() as {
      meal: {
        id: number;
        mealType: string;
        consumedOn: string;
        notes: string | null;
        items: unknown[];
      };
    };
    const createdMeal = createdMealBody.meal;
    assert.equal(createdMeal.mealType, "breakfast");
    assert.equal(createdMeal.consumedOn, "2026-11-21");
    assert.equal(createdMeal.notes, "Oatmeal and berries");
    assert.deepEqual(createdMeal.items, []);

    const db = getDatabase();
    const storedMealOwner = db.prepare(`
      SELECT user_id FROM meals WHERE id = ?
    `).get(createdMeal.id) as { user_id: number };
    assert.equal(storedMealOwner.user_id, aliceId);

    const createUnknownNutritionItem = await send(
      `/api/nutrition/meals/${createdMeal.id}/items`,
      "POST",
      {
        foodName: "Homemade soup",
        quantity: 1,
        unit: "bowl",
        caloriesKcal: null,
        proteinG: null,
        carbohydratesG: null,
        fatG: null,
      },
      aliceCookie,
    );
    assert.equal(createUnknownNutritionItem.status, 201);
    const unknownItemBody = await createUnknownNutritionItem.json() as {
      item: {
        id: number;
        foodName: string;
        quantity: number;
        unit: string;
        caloriesKcal: number | null;
        proteinG: number | null;
        carbohydratesG: number | null;
        fatG: number | null;
        nutritionSource: string;
        sourceFoodId: string | null;
      };
    };
    const unknownItem = unknownItemBody.item;
    assert.equal(unknownItem.foodName, "Homemade soup");
    assert.equal(unknownItem.caloriesKcal, null);
    assert.equal(unknownItem.proteinG, null);
    assert.equal(unknownItem.carbohydratesG, null);
    assert.equal(unknownItem.fatG, null);
    assert.equal(unknownItem.nutritionSource, "manual");
    assert.equal(unknownItem.sourceFoodId, null);

    const invalidItem = await send(
      `/api/nutrition/meals/${createdMeal.id}/items`,
      "POST",
      {
        foodName: "Soup",
        quantity: 0,
        unit: "bowl",
        caloriesKcal: -1,
        proteinG: null,
        carbohydratesG: null,
        fatG: null,
      },
      aliceCookie,
    );
    assert.equal(invalidItem.status, 400);

    const createKnownNutritionItem = await send(
      `/api/nutrition/meals/${createdMeal.id}/items`,
      "POST",
      {
        foodName: "Blueberries",
        quantity: 100,
        unit: "g",
        caloriesKcal: 57,
        proteinG: 0.7,
        carbohydratesG: 14.5,
        fatG: 0.3,
      },
      aliceCookie,
    );
    assert.equal(createKnownNutritionItem.status, 201);
    const knownItemBody = await createKnownNutritionItem.json() as {
      item: { id: number };
    };
    const knownItemId = knownItemBody.item.id;

    const aliceList = await send(
      "/api/nutrition/meals?date=2026-11-21",
      "GET",
      undefined,
      aliceCookie,
    );
    assert.equal(aliceList.status, 200);
    const aliceListBody = await aliceList.json() as {
      meals: Array<{
        id: number;
        items: Array<{ id: number; caloriesKcal: number | null }>;
      }>;
    };
    const listedMeals = aliceListBody.meals;
    assert.equal(listedMeals.length, 1);
    assert.equal(listedMeals[0].id, createdMeal.id);
    assert.equal(listedMeals[0].items.length, 2);
    assert.equal(
      listedMeals[0].items.find(({ id }) => id === unknownItem.id)
        ?.caloriesKcal,
      null,
    );

    const bobList = await send(
      "/api/nutrition/meals?date=2026-11-21",
      "GET",
      undefined,
      bobCookie,
    );
    assert.equal(bobList.status, 200);
    assert.deepEqual(
      (await bobList.json() as { meals: unknown[] }).meals,
      [],
    );

    const updateMealResponse = await send(
      `/api/nutrition/meals/${createdMeal.id}`,
      "PATCH",
      { mealType: "lunch", notes: null },
      aliceCookie,
    );
    assert.equal(updateMealResponse.status, 200);
    const updatedMealBody = await updateMealResponse.json() as {
      meal: { mealType: string; notes: string | null };
    };
    const updatedMeal = updatedMealBody.meal;
    assert.equal(updatedMeal.mealType, "lunch");
    assert.equal(updatedMeal.notes, null);

    const updateItemResponse = await send(
      `/api/nutrition/items/${knownItemId}`,
      "PATCH",
      {
        foodName: "Wild blueberries",
        quantity: 125,
        caloriesKcal: null,
      },
      aliceCookie,
    );
    assert.equal(updateItemResponse.status, 200);
    const updatedItemBody = await updateItemResponse.json() as {
      item: {
        foodName: string;
        quantity: number;
        caloriesKcal: number | null;
        proteinG: number | null;
      };
    };
    const updatedItem = updatedItemBody.item;
    assert.equal(updatedItem.foodName, "Wild blueberries");
    assert.equal(updatedItem.quantity, 125);
    assert.equal(updatedItem.caloriesKcal, null);
    assert.equal(updatedItem.proteinG, 0.7);

    for (const [path, method, body] of [
      [`/api/nutrition/meals/${createdMeal.id}`, "PATCH", { notes: "Nope" }],
      [`/api/nutrition/meals/${createdMeal.id}`, "DELETE", {}],
      [
        `/api/nutrition/meals/${createdMeal.id}/items`,
        "POST",
        {
          foodName: "Other user's food",
          quantity: 1,
          unit: "serving",
          caloriesKcal: null,
          proteinG: null,
          carbohydratesG: null,
          fatG: null,
        },
      ],
      [`/api/nutrition/items/${knownItemId}`, "PATCH", { foodName: "Nope" }],
      [`/api/nutrition/items/${knownItemId}`, "DELETE", {}],
    ] as Array<[string, string, Record<string, unknown>]>) {
      const crossUserMutation = await send(path, method, body, bobCookie);
      assert.equal(crossUserMutation.status, 404);
    }

    for (const [path, method, body] of [
      ["/api/nutrition/meals", "POST", {
        mealType: "snack",
        consumedOn: "2026-11-21",
      }],
      [`/api/nutrition/meals/${createdMeal.id}`, "PATCH", { notes: "Nope" }],
      [`/api/nutrition/meals/${createdMeal.id}`, "DELETE", {}],
      [
        `/api/nutrition/meals/${createdMeal.id}/items`,
        "POST",
        {
          foodName: "Test food",
          quantity: 1,
          unit: "serving",
          caloriesKcal: null,
          proteinG: null,
          carbohydratesG: null,
          fatG: null,
        },
      ],
      [`/api/nutrition/items/${knownItemId}`, "PATCH", { foodName: "Nope" }],
      [`/api/nutrition/items/${knownItemId}`, "DELETE", {}],
    ] as Array<[string, string, Record<string, unknown>]>) {
      const blocked = await send(
        path,
        method,
        body,
        aliceCookie,
        "https://untrusted.example",
      );
      assert.equal(blocked.status, 403);
    }

    const deleteItemResponse = await send(
      `/api/nutrition/items/${knownItemId}`,
      "DELETE",
      {},
      aliceCookie,
    );
    assert.equal(deleteItemResponse.status, 204);
    const deleteMealResponse = await send(
      `/api/nutrition/meals/${createdMeal.id}`,
      "DELETE",
      {},
      aliceCookie,
    );
    assert.equal(deleteMealResponse.status, 204);
    assert.equal(
      (db.prepare("SELECT COUNT(*) AS count FROM meals WHERE id = ?")
        .get(createdMeal.id) as { count: number }).count,
      0,
    );
    assert.equal(
      (db.prepare("SELECT COUNT(*) AS count FROM meal_items WHERE meal_id = ?")
        .get(createdMeal.id) as { count: number }).count,
      0,
    );
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
    closeDatabase();
    rmSync(tempDirectory, { recursive: true, force: true });
  }
});
