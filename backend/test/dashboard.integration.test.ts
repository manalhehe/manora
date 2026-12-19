import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import type { AddressInfo } from "node:net";

test("dashboard: real goals, habits, activities, and empty states", async () => {
  const tempDirectory = mkdtempSync(join(tmpdir(), "manora-dashboard-"));
  const frontendOrigin = "http://localhost:5173";
  process.env.DATABASE_PATH = join(tempDirectory, "dashboard.sqlite");
  process.env.FRONTEND_ORIGIN = frontendOrigin;
  process.env.JWT_SECRET = randomBytes(32).toString("hex");
  process.env.NODE_ENV = "test";

  const [{ createApp }, { closeDatabase }] =
    await Promise.all([import("../src/app"), import("../src/database")]);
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

    const jordanCookie = await register("Jordan Lee", "dashboard-jordan@example.com");
    const alexCookie = await register("Alex Morgan", "dashboard-alex@example.com");
    await send(
      "/api/onboarding/profile",
      "PUT",
      { preferredName: "Alex", timezone: "UTC" },
      alexCookie,
    );

    await send(
      "/api/onboarding/profile",
      "PUT",
      { preferredName: "Jordan", timezone: "Europe/London" },
      jordanCookie,
    );
    await send(
      "/api/onboarding/goals",
      "PUT",
      { goals: ["better_sleep", "daily_movement"] },
      jordanCookie,
    );
    await send(
      "/api/onboarding/activities",
      "PUT",
      { activities: ["walking"] },
      jordanCookie,
    );
    await send(
      "/api/onboarding/lifestyle",
      "PUT",
      { lifestyle: ["morning"] },
      jordanCookie,
    );
    const onboardingComplete = await send(
      "/api/onboarding/complete",
      "POST",
      {},
      jordanCookie,
    );
    assert.equal(onboardingComplete.status, 200);

    const unauthorized = await send("/api/dashboard/summary", "GET");
    assert.equal(unauthorized.status, 401);

    const initialSummary = await send(
      "/api/dashboard/summary",
      "GET",
      undefined,
      jordanCookie,
    );
    assert.equal(initialSummary.status, 200);
    const initialBody = (await initialSummary.json()) as {
      dashboard: {
        localDate: string;
        goals: Array<{ code: string; label: string }>;
        today: {
          habits: { total: number; completed: number };
          activities: { count: number; durationMinutes: number };
        };
        activeHabits: unknown[];
        recentActivities: unknown[];
      };
    };
    assert.match(initialBody.dashboard.localDate, /^\d{4}-\d{2}-\d{2}$/);
    assert.deepEqual(
      initialBody.dashboard.goals.map((goal) => goal.code),
      ["better_sleep", "daily_movement"],
    );
    const saveGoalsAfterOnboarding = await send(
      "/api/onboarding/goals",
      "PUT",
      { goals: ["better_sleep", "daily_movement"] },
      jordanCookie,
    );
    assert.equal(saveGoalsAfterOnboarding.status, 200);
    const onboardingAfterGoalEdit = await send(
      "/api/onboarding",
      "GET",
      undefined,
      jordanCookie,
    );
    const onboardingAfterGoalEditBody = (await onboardingAfterGoalEdit.json()) as {
      onboarding: { completed: boolean };
    };
    assert.equal(onboardingAfterGoalEditBody.onboarding.completed, true);
    assert.equal(initialBody.dashboard.today.habits.total, 0);
    assert.equal(initialBody.dashboard.today.habits.completed, 0);
    assert.equal(initialBody.dashboard.today.activities.count, 0);
    assert.deepEqual(initialBody.dashboard.activeHabits, []);
    assert.deepEqual(initialBody.dashboard.recentActivities, []);

    const createHabit = await send(
      "/api/habits",
      "POST",
      { name: "Evening walk" },
      jordanCookie,
    );
    assert.equal(createHabit.status, 201);
    const habitBody = (await createHabit.json()) as {
      localDate: string;
      habit: { id: number };
    };
    const habitId = habitBody.habit.id;

    const completeHabit = await send(
      `/api/habits/${habitId}/completions`,
      "PUT",
      { completionDate: habitBody.localDate },
      jordanCookie,
    );
    assert.equal(completeHabit.status, 200);

    const createActivity = await send(
      "/api/activities",
      "POST",
      {
        activityCode: "walking",
        durationMinutes: 25,
        activityDate: habitBody.localDate,
      },
      jordanCookie,
    );
    assert.equal(createActivity.status, 201);

    const createMeal = await send(
      "/api/nutrition/meals",
      "POST",
      { mealType: "breakfast", consumedOn: habitBody.localDate },
      jordanCookie,
    );
    assert.equal(createMeal.status, 201);
    const mealId = ((await createMeal.json()) as { meal: { id: number } }).meal.id;
    const addMealItem = await send(
      `/api/nutrition/meals/${mealId}/items`,
      "POST",
      {
        foodName: "Oats",
        quantity: 60,
        unit: "g",
        caloriesKcal: 230,
        proteinG: 8,
        carbohydratesG: 40,
        fatG: null,
      },
      jordanCookie,
    );
    assert.equal(addMealItem.status, 201);

    const populatedSummary = await send(
      "/api/dashboard/summary",
      "GET",
      undefined,
      jordanCookie,
    );
    const populatedBody = (await populatedSummary.json()) as {
      dashboard: {
        today: {
          habits: { total: number; completed: number };
          activities: { count: number; durationMinutes: number };
          nutrition: {
            mealCount: number;
            itemCount: number;
            caloriesKcal: { total: number | null; knownCount: number; itemCount: number };
            proteinG: { total: number | null };
            carbohydratesG: { total: number | null };
            fatG: { total: number | null };
          };
        };
        recentActivities: Array<{ activityCode: string }>;
      };
    };
    assert.equal(populatedBody.dashboard.today.habits.total, 1);
    assert.equal(populatedBody.dashboard.today.habits.completed, 1);
    assert.equal(populatedBody.dashboard.today.activities.count, 1);
    assert.equal(
      populatedBody.dashboard.today.activities.durationMinutes,
      25,
    );
    assert.equal(populatedBody.dashboard.today.nutrition.mealCount, 1);
    assert.equal(populatedBody.dashboard.today.nutrition.itemCount, 1);
    assert.equal(populatedBody.dashboard.today.nutrition.caloriesKcal.total, 230);
    assert.equal(populatedBody.dashboard.today.nutrition.caloriesKcal.knownCount, 1);
    assert.equal(populatedBody.dashboard.today.nutrition.proteinG.total, 8);
    assert.equal(populatedBody.dashboard.today.nutrition.carbohydratesG.total, 40);
    assert.equal(populatedBody.dashboard.today.nutrition.fatG.total, null);
    assert.equal(
      populatedBody.dashboard.recentActivities[0].activityCode,
      "walking",
    );

    const monthProgress = await send(
      `/api/dashboard/progress?from=${habitBody.localDate.slice(0, 8)}01&to=${habitBody.localDate}`,
      "GET",
      undefined,
      jordanCookie,
    );
    assert.equal(monthProgress.status, 200);
    const progressBody = (await monthProgress.json()) as {
      habitTrend: Array<{
        date: string;
        completed: number;
      }>;
    };
    assert.ok(progressBody.habitTrend.length >= 1);
    const todayTrend = progressBody.habitTrend.find(
      (row) => row.date === habitBody.localDate,
    );
    assert.ok(todayTrend);
    assert.equal(todayTrend.completed, 1);

    const archiveHabit = await send(
      `/api/habits/${habitId}`,
      "DELETE",
      {},
      jordanCookie,
    );
    assert.equal(archiveHabit.status, 200);
    const archivedProgress = await send(
      `/api/dashboard/progress?from=${habitBody.localDate}&to=${habitBody.localDate}`,
      "GET",
      undefined,
      jordanCookie,
    );
    const archivedProgressBody = (await archivedProgress.json()) as {
      habitTrend: Array<{ date: string; completed: number }>;
    };
    assert.equal(archivedProgressBody.habitTrend[0].completed, 1);

    const invalidProgress = await send(
      "/api/dashboard/progress?from=2026-02-30&to=2026-11-21",
      "GET",
      undefined,
      jordanCookie,
    );
    assert.equal(invalidProgress.status, 400);
    const partialProgressRange = await send(
      `/api/dashboard/progress?from=${habitBody.localDate}`,
      "GET",
      undefined,
      jordanCookie,
    );
    assert.equal(partialProgressRange.status, 400);
    const oversizedProgressRange = await send(
      "/api/dashboard/progress?from=2025-01-01&to=2026-01-02",
      "GET",
      undefined,
      jordanCookie,
    );
    assert.equal(oversizedProgressRange.status, 400);

    const emptySummary = await send(
      "/api/dashboard/summary",
      "GET",
      undefined,
      alexCookie,
    );
    assert.equal(emptySummary.status, 200);
    const emptyBody = (await emptySummary.json()) as {
      dashboard: {
        today: {
          habits: { total: number; completed: number };
          activities: { count: number; durationMinutes: number };
        };
        activeHabits: unknown[];
        recentActivities: unknown[];
      };
    };
    assert.equal(emptyBody.dashboard.today.habits.total, 0);
    assert.equal(emptyBody.dashboard.today.activities.count, 0);
    assert.deepEqual(emptyBody.dashboard.activeHabits, []);
    assert.deepEqual(emptyBody.dashboard.recentActivities, []);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
    closeDatabase();
    rmSync(tempDirectory, { recursive: true, force: true });
  }
});
