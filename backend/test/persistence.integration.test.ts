import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import type { AddressInfo } from "node:net";

test("persistence: user data survives logout, login, and simulated backend restart with isolation", async () => {
  const tempDirectory = mkdtempSync(join(tmpdir(), "manora-persist-"));
  const dbPath = join(tempDirectory, "persist.sqlite");
  const frontendOrigin = "http://localhost:5173";
  process.env.DATABASE_PATH = dbPath;
  process.env.FRONTEND_ORIGIN = frontendOrigin;
  process.env.JWT_SECRET = randomBytes(32).toString("hex");
  process.env.NODE_ENV = "test";

  const [{ createApp }, { closeDatabase }] = await Promise.all([
    import("../src/app"),
    import("../src/database"),
  ]);

  const startServer = async () => {
    const server = createApp().listen(0);
    await once(server, "listening");
    const address = server.address() as AddressInfo;
    return { server, apiOrigin: `http://127.0.0.1:${address.port}` };
  };

  const stopServer = async (server: ReturnType<ReturnType<typeof createApp>["listen"]>) => {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  };

  const makeSender = (apiOrigin: string) =>
    (
      path: string,
      method: string,
      body?: Record<string, unknown>,
      cookie?: string,
    ) =>
      fetch(`${apiOrigin}${path}`, {
        method,
        headers: {
          Origin: frontendOrigin,
          ...(body ? { "Content-Type": "application/json" } : {}),
          ...(cookie ? { Cookie: cookie } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });

  let firstServer = await startServer();
  let secondServer: Awaited<ReturnType<typeof startServer>> | null = null;

  try {
    const send = makeSender(firstServer.apiOrigin);

    // 1. Register user A and populate every table
    const regA = await send("/api/auth/register", "POST", {
      fullName: "Nadia El Amrani",
      email: "nadia-persist@example.com",
      password: "secure-password-42",
    });
    assert.equal(regA.status, 201);
    let cookieA = regA.headers.get("set-cookie")?.split(";")[0];
    assert.ok(cookieA);

    assert.equal(
      (await send("/api/onboarding/profile", "PUT", { preferredName: "Nadia", timezone: "Africa/Casablanca" }, cookieA)).status,
      200,
    );
    assert.equal(
      (await send("/api/onboarding/goals", "PUT", { goals: ["daily_movement", "healthier_routines"] }, cookieA)).status,
      200,
    );
    assert.equal(
      (await send("/api/onboarding/activities", "PUT", { activities: ["walking", "yoga"] }, cookieA)).status,
      200,
    );
    assert.equal(
      (await send("/api/onboarding/lifestyle", "PUT", { lifestyle: ["morning"] }, cookieA)).status,
      200,
    );
    assert.equal(
      (await send("/api/onboarding/complete", "POST", {}, cookieA)).status,
      200,
    );

    const habitRes = await send("/api/habits", "POST", { name: "Morning mint tea walk" }, cookieA);
    assert.equal(habitRes.status, 201);
    const { localDate, habit } = (await habitRes.json()) as {
      localDate: string;
      habit: { id: number };
    };
    assert.equal(
      (await send(`/api/habits/${habit.id}/completions`, "PUT", { completionDate: localDate }, cookieA)).status,
      200,
    );

    const activityRes = await send(
      "/api/activities",
      "POST",
      { activityCode: "walking", durationMinutes: 40, activityDate: localDate },
      cookieA,
    );
    assert.equal(activityRes.status, 201);

    const customFoodRes = await send(
      "/api/nutrition/custom-foods",
      "POST",
      {
        name: "Homemade Msemen",
        category: "Moroccan breakfast",
        basisQuantityG: 100,
        caloriesKcal: 310,
        proteinG: 7.2,
        carbohydratesG: 48,
        fatG: 9.8,
      },
      cookieA,
    );
    assert.equal(customFoodRes.status, 201);
    const { customFood } = (await customFoodRes.json()) as { customFood: { id: number } };

    const recipeRes = await send(
      "/api/nutrition/recipes",
      "POST",
      {
        name: "Harira Soup",
        category: "Moroccan soup",
        servings: 2,
        ingredients: [
          {
            foodName: "Chickpeas",
            quantityGrams: 150,
            nutritionSource: "manual",
            caloriesKcal: 240,
            proteinG: 12,
            carbohydratesG: 40,
            fatG: 3,
          },
        ],
      },
      cookieA,
    );
    assert.equal(recipeRes.status, 201);
    const { recipe } = (await recipeRes.json()) as { recipe: { id: number } };

    const mealRes = await send(
      "/api/nutrition/meals",
      "POST",
      { mealType: "dinner", consumedOn: localDate, notes: "Family meal" },
      cookieA,
    );
    assert.equal(mealRes.status, 201);
    const { meal } = (await mealRes.json()) as { meal: { id: number } };

    const itemRes = await send(
      `/api/nutrition/meals/${meal.id}/items`,
      "POST",
      {
        foodName: "Harira Soup (1 serving)",
        quantity: 75,
        unit: "g",
        caloriesKcal: 120,
        proteinG: 6,
        carbohydratesG: 20,
        fatG: 1.5,
        nutritionSource: "recipe",
        sourceFoodId: String(recipe.id),
      },
      cookieA,
    );
    assert.equal(itemRes.status, 201);

    // 2. Logout user A
    assert.equal((await send("/api/auth/logout", "POST", {}, cookieA)).status, 204);

    // 3. Simulate backend restart: close HTTP server & SQLite handle, then reopen both
    await stopServer(firstServer.server);
    closeDatabase();
    secondServer = await startServer();
    const sendAfterRestart = makeSender(secondServer.apiOrigin);

    // 4. Login user A again and verify all stored records survived verbatim
    const loginA = await sendAfterRestart("/api/auth/login", "POST", {
      email: "nadia-persist@example.com",
      password: "secure-password-42",
    });
    assert.equal(loginA.status, 200);
    cookieA = loginA.headers.get("set-cookie")?.split(";")[0];
    assert.ok(cookieA);

    const onboardingAfter = (await (await sendAfterRestart("/api/onboarding", "GET", undefined, cookieA)).json()) as {
      onboarding: {
        profile: { preferredName: string; timezone: string };
        completedAt: string | null;
        goals: string[];
        lifestyle: string[];
      };
    };
    assert.equal(onboardingAfter.onboarding.profile.preferredName, "Nadia");
    assert.equal(onboardingAfter.onboarding.profile.timezone, "Africa/Casablanca");
    assert.ok(onboardingAfter.onboarding.completedAt);
    assert.deepEqual(onboardingAfter.onboarding.goals.sort(), ["daily_movement", "healthier_routines"]);
    assert.deepEqual(onboardingAfter.onboarding.lifestyle, ["morning"]);

    const habitsAfter = (await (await sendAfterRestart("/api/habits", "GET", undefined, cookieA)).json()) as {
      habits: Array<{ name: string; completedToday: boolean }>;
    };
    assert.equal(habitsAfter.habits.length, 1);
    assert.equal(habitsAfter.habits[0].name, "Morning mint tea walk");
    assert.equal(habitsAfter.habits[0].completedToday, true);

    const activitiesAfter = (await (await sendAfterRestart("/api/activities", "GET", undefined, cookieA)).json()) as {
      activities: Array<{ activityCode: string; durationMinutes: number }>;
    };
    assert.equal(activitiesAfter.activities.length, 1);
    assert.equal(activitiesAfter.activities[0].durationMinutes, 40);

    const customFoodsAfter = (await (await sendAfterRestart("/api/nutrition/custom-foods", "GET", undefined, cookieA)).json()) as {
      customFoods: Array<{ id: number; name: string }>;
    };
    assert.equal(customFoodsAfter.customFoods.length, 1);
    assert.equal(customFoodsAfter.customFoods[0].name, "Homemade Msemen");

    const recipesAfter = (await (await sendAfterRestart("/api/nutrition/recipes", "GET", undefined, cookieA)).json()) as {
      recipes: Array<{ id: number; name: string; ingredients: Array<{ foodName: string }> }>;
    };
    assert.equal(recipesAfter.recipes.length, 1);
    assert.equal(recipesAfter.recipes[0].name, "Harira Soup");
    assert.equal(recipesAfter.recipes[0].ingredients[0].foodName, "Chickpeas");

    const mealsAfter = (await (await sendAfterRestart(`/api/nutrition/meals?date=${localDate}`, "GET", undefined, cookieA)).json()) as {
      meals: Array<{ id: number; notes: string | null; items: Array<{ foodName: string; caloriesKcal: number | null }> }>;
    };
    assert.equal(mealsAfter.meals.length, 1);
    assert.equal(mealsAfter.meals[0].notes, "Family meal");
    assert.equal(mealsAfter.meals[0].items.length, 1);
    assert.equal(mealsAfter.meals[0].items[0].caloriesKcal, 120);

    // 5. Register user B and verify strict isolation
    const regB = await sendAfterRestart("/api/auth/register", "POST", {
      fullName: "Youssef Idrissi",
      email: "youssef-persist@example.com",
      password: "secure-password-42",
    });
    assert.equal(regB.status, 201);
    const cookieB = regB.headers.get("set-cookie")?.split(";")[0];
    assert.ok(cookieB);

    assert.equal((await sendAfterRestart(`/api/nutrition/custom-foods/${customFood.id}`, "DELETE", {}, cookieB)).status, 404);
    assert.equal((await sendAfterRestart(`/api/nutrition/recipes/${recipe.id}`, "DELETE", {}, cookieB)).status, 404);
    assert.equal((await sendAfterRestart(`/api/nutrition/meals/${meal.id}`, "DELETE", {}, cookieB)).status, 404);
    const mealsB = (await (await sendAfterRestart(`/api/nutrition/meals?date=${localDate}`, "GET", undefined, cookieB)).json()) as {
      meals: unknown[];
    };
    assert.equal(mealsB.meals.length, 0);
  } finally {
    if (secondServer) {
      await stopServer(secondServer.server);
    } else {
      await stopServer(firstServer.server);
    }
    closeDatabase();
    rmSync(tempDirectory, { recursive: true, force: true });
  }
});
