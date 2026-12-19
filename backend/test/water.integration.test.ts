import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import type { AddressInfo } from "node:net";

test("water: settings, canonical integer ml, oz conversion, idempotency, history, isolation, and restart persistence", async () => {
  const tempDirectory = mkdtempSync(join(tmpdir(), "manora-water-"));
  const dbPath = join(tempDirectory, "water.sqlite");
  const frontendOrigin = "http://localhost:5173";
  process.env.DATABASE_PATH = dbPath;
  process.env.FRONTEND_ORIGIN = frontendOrigin;
  process.env.JWT_SECRET = randomBytes(32).toString("hex");
  process.env.NODE_ENV = "test";
  delete process.env.WATER_MIN_ENTRY_ML;
  delete process.env.WATER_MAX_ENTRY_ML;
  delete process.env.WATER_MIN_GOAL_ML;
  delete process.env.WATER_MAX_GOAL_ML;

  const [{ createApp }, { closeDatabase, getDatabase }] = await Promise.all([
    import("../src/app"),
    import("../src/database"),
  ]);

  const startServer = async () => {
    const server = createApp().listen(0);
    await once(server, "listening");
    const address = server.address() as AddressInfo;
    return { server, apiOrigin: `http://127.0.0.1:${address.port}` };
  };

  const stopServer = async (
    server: ReturnType<ReturnType<typeof createApp>["listen"]>,
  ) => {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  };

  const makeSender =
    (apiOrigin: string) =>
    (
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
          ...(body ? { "Content-Type": "application/json" } : {}),
          ...(cookie ? { Cookie: cookie } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });

  const firstServer = await startServer();
  let secondServer: Awaited<ReturnType<typeof startServer>> | null = null;

  try {
    const send = makeSender(firstServer.apiOrigin);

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

    // Unauthenticated access rejected on all endpoints
    for (const [path, method] of [
      ["/api/water", "GET"],
      ["/api/water/history", "GET"],
      ["/api/water/settings", "GET"],
      ["/api/water/settings", "PUT"],
      ["/api/water", "POST"],
      ["/api/water/1", "PATCH"],
      ["/api/water/1", "DELETE"],
    ] as const) {
      const res = await send(path, method, method === "GET" ? undefined : {});
      assert.equal(res.status, 401);
    }

    let nadiaCookie = await register("Nadia", "water-nadia@example.com");
    const youssefCookie = await register("Youssef", "water-youssef@example.com");

    // Lazy default settings before saving anything
    const defaultSettingsRes = await send("/api/water/settings", "GET", undefined, nadiaCookie);
    assert.equal(defaultSettingsRes.status, 200);
    const defaultSettings = (await defaultSettingsRes.json()) as {
      settings: {
        dailyGoalMl: number;
        preferredUnit: string;
        remindersEnabled: boolean;
        reminderIntervalMinutes: number;
        reminderStartTime: string;
        reminderEndTime: string;
        deliveryAvailable: boolean;
        updatedAt: null;
      };
    };
    assert.deepEqual(defaultSettings.settings, {
      dailyGoalMl: 2000,
      preferredUnit: "ml",
      remindersEnabled: false,
      reminderIntervalMinutes: 120,
      reminderStartTime: "08:00",
      reminderEndTime: "21:00",
      deliveryAvailable: false,
      updatedAt: null,
    });

    // Empty day summary
    const emptyDayRes = await send("/api/water?date=2026-11-10", "GET", undefined, nadiaCookie);
    assert.equal(emptyDayRes.status, 200);
    const emptyDay = (await emptyDayRes.json()) as {
      entries: unknown[];
      summary: {
        totalMl: number;
        goalMl: number;
        remainingMl: number;
        overGoalMl: number;
        progressPct: number;
        entryCount: number;
        goalMet: boolean;
      };
    };
    assert.deepEqual(emptyDay.entries, []);
    assert.deepEqual(emptyDay.summary, {
      date: "2026-11-10",
      totalMl: 0,
      goalMl: 2000,
      remainingMl: 2000,
      overGoalMl: 0,
      progressPct: 0,
      entryCount: 0,
      goalMet: false,
    });

    // Future date rejected even without timezone set (UTC fallback)
    const futureNoTz = await send(
      "/api/water",
      "POST",
      { amount: 250, consumedOn: "2099-01-01" },
      nadiaCookie,
    );
    assert.equal(futureNoTz.status, 400);

    // Set Nadia's timezone to Africa/Casablanca
    assert.equal(
      (
        await send(
          "/api/onboarding/profile",
          "PUT",
          { preferredName: "Nadia", timezone: "Africa/Casablanca" },
          nadiaCookie,
        )
      ).status,
      200,
    );

    // Untrusted origin blocked
    assert.equal(
      (
        await send(
          "/api/water",
          "POST",
          { amount: 250, consumedOn: "2026-11-10" },
          nadiaCookie,
          "https://untrusted.example",
        )
      ).status,
      403,
    );

    // Invalid amounts, dates, times, and request IDs rejected
    for (const badBody of [
      { amount: 0, consumedOn: "2026-11-10" },
      { amount: -100, consumedOn: "2026-11-10" },
      { amount: 5, consumedOn: "2026-11-10" }, // below default min 10ml
      { amount: 6000, consumedOn: "2026-11-10" }, // above default max 5000ml
      { amount: "250", consumedOn: "2026-11-10" },
      { amount: 250, unit: "cups", consumedOn: "2026-11-10" },
      { amount: 250, consumedOn: "2026-02-30" },
      { amount: 250, consumedOn: "2099-05-01" },
      { amount: 250, consumedOn: "2026-11-10", consumedTime: "25:00" },
      { amount: 250, consumedOn: "2026-11-10", consumedTime: "noon" },
      { amount: 250, consumedOn: "2026-11-10", clientRequestId: "bad" },
    ]) {
      const res = await send("/api/water", "POST", badBody, nadiaCookie);
      assert.equal(res.status, 400, `Expected 400 for ${JSON.stringify(badBody)}`);
    }

    // Create entry in ml + verify canonical integer storage
    const reqId = "req_quick_add_001";
    const create1 = await send(
      "/api/water",
      "POST",
      {
        amount: 250,
        unit: "ml",
        consumedOn: "2026-11-10",
        consumedTime: "08:30",
        clientRequestId: reqId,
      },
      nadiaCookie,
    );
    assert.equal(create1.status, 201);
    const body1 = (await create1.json()) as {
      entry: { id: number; amountMl: number; consumedTime: string | null };
      summary: { totalMl: number; remainingMl: number; progressPct: number; goalMet: boolean };
      deduplicated: boolean;
    };
    assert.equal(body1.entry.amountMl, 250);
    assert.equal(body1.entry.consumedTime, "08:30");
    assert.equal(body1.deduplicated, false);
    assert.equal(body1.summary.totalMl, 250);
    assert.equal(body1.summary.remainingMl, 1750);
    assert.equal(body1.summary.progressPct, 12.5);
    assert.equal(body1.summary.goalMet, false);
    const entry1Id = body1.entry.id;

    // Duplicate clientRequestId for same user returns 200 & deduplicated: true without double insert
    const dupRes = await send(
      "/api/water",
      "POST",
      {
        amount: 250,
        unit: "ml",
        consumedOn: "2026-11-10",
        consumedTime: "08:30",
        clientRequestId: reqId,
      },
      nadiaCookie,
    );
    assert.equal(dupRes.status, 200);
    const dupBody = (await dupRes.json()) as {
      entry: { id: number };
      summary: { totalMl: number; entryCount: number };
      deduplicated: boolean;
    };
    assert.equal(dupBody.entry.id, entry1Id);
    assert.equal(dupBody.deduplicated, true);
    assert.equal(dupBody.summary.totalMl, 250);
    assert.equal(dupBody.summary.entryCount, 1);

    // Another user CAN reuse the same clientRequestId independently
    const youssefCreate = await send(
      "/api/water",
      "POST",
      {
        amount: 500,
        consumedOn: "2026-11-10",
        clientRequestId: reqId,
      },
      youssefCookie,
    );
    assert.equal(youssefCreate.status, 201);

    // Create entry in oz (16 oz -> 473 ml integer)
    const createOz = await send(
      "/api/water",
      "POST",
      {
        amount: 16,
        unit: "oz",
        consumedOn: "2026-11-10",
        consumedTime: "12:15",
      },
      nadiaCookie,
    );
    assert.equal(createOz.status, 201);
    const ozBody = (await createOz.json()) as {
      entry: { id: number; amountMl: number };
      summary: { totalMl: number };
    };
    assert.equal(ozBody.entry.amountMl, 473);
    assert.equal(Number.isInteger(ozBody.entry.amountMl), true);
    assert.equal(ozBody.summary.totalMl, 723);
    const entry2Id = ozBody.entry.id;

    // Switching preferredUnit to oz does NOT silently change saved goal or entry ml values
    const switchUnit = await send(
      "/api/water/settings",
      "PUT",
      { preferredUnit: "oz" },
      nadiaCookie,
    );
    assert.equal(switchUnit.status, 200);
    const switchedSettings = (await switchUnit.json()) as {
      settings: { preferredUnit: string; dailyGoalMl: number; deliveryAvailable: boolean };
    };
    assert.equal(switchedSettings.settings.preferredUnit, "oz");
    assert.equal(switchedSettings.settings.dailyGoalMl, 2000);
    assert.equal(switchedSettings.settings.deliveryAvailable, false);

    // Invalid settings rejected
    for (const badSettings of [
      { dailyGoalMl: 100 },
      { dailyGoalMl: 20000 },
      { preferredUnit: "liters" },
      { remindersEnabled: "yes" },
      { reminderIntervalMinutes: 10 },
      { reminderStartTime: "21:00", reminderEndTime: "08:00" },
      {},
    ]) {
      assert.equal(
        (await send("/api/water/settings", "PUT", badSettings, nadiaCookie)).status,
        400,
      );
    }

    // Update goal in oz & reminder preferences (deliveryAvailable stays false)
    const saveSettings = await send(
      "/api/water/settings",
      "PUT",
      {
        dailyGoal: 64,
        goalUnit: "oz",
        remindersEnabled: true,
        reminderIntervalMinutes: 90,
        reminderStartTime: "09:00",
        reminderEndTime: "20:00",
      },
      nadiaCookie,
    );
    assert.equal(saveSettings.status, 200);
    const savedSettingsBody = (await saveSettings.json()) as {
      settings: {
        dailyGoalMl: number;
        remindersEnabled: boolean;
        reminderIntervalMinutes: number;
        reminderStartTime: string;
        reminderEndTime: string;
        deliveryAvailable: boolean;
      };
    };
    assert.equal(savedSettingsBody.settings.dailyGoalMl, 1893);
    assert.equal(savedSettingsBody.settings.remindersEnabled, true);
    assert.equal(savedSettingsBody.settings.reminderIntervalMinutes, 90);
    assert.equal(savedSettingsBody.settings.deliveryAvailable, false);

    // Confirm previous entry ml was untouched by unit/goal changes
    const dayAfterSettings = (await (
      await send("/api/water?date=2026-11-10", "GET", undefined, nadiaCookie)
    ).json()) as { entries: Array<{ id: number; amountMl: number }> };
    assert.equal(
      dayAfterSettings.entries.find((e) => e.id === entry1Id)?.amountMl,
      250,
    );

    // Over-goal calculation on a second day
    const bigEntry = await send(
      "/api/water",
      "POST",
      { amount: 2000, consumedOn: "2026-11-11", consumedTime: "15:00" },
      nadiaCookie,
    );
    assert.equal(bigEntry.status, 201);
    const bigBody = (await bigEntry.json()) as {
      summary: { totalMl: number; remainingMl: number; overGoalMl: number; goalMet: boolean };
    };
    assert.equal(bigBody.summary.totalMl, 2000);
    assert.equal(bigBody.summary.remainingMl, 0);
    assert.equal(bigBody.summary.overGoalMl, 107);
    assert.equal(bigBody.summary.goalMet, true);

    // History aggregation & max range guard
    const historyRes = await send(
      "/api/water/history?from=2026-11-09&to=2026-11-12",
      "GET",
      undefined,
      nadiaCookie,
    );
    assert.equal(historyRes.status, 200);
    const historyBody = (await historyRes.json()) as {
      days: Array<{ date: string; totalMl: number; entryCount: number; goalMet: boolean }>;
    };
    assert.deepEqual(historyBody.days, [
      { date: "2026-11-10", totalMl: 723, entryCount: 2, goalMet: false },
      { date: "2026-11-11", totalMl: 2000, entryCount: 1, goalMet: true },
    ]);
    assert.equal(
      (await send("/api/water/history?from=2024-01-01&to=2026-01-01", "GET", undefined, nadiaCookie)).status,
      400,
    );

    // Update entry amount & clear time
    const updatedRes = await send(
      `/api/water/${entry2Id}`,
      "PATCH",
      { amount: 500, unit: "ml", consumedTime: null },
      nadiaCookie,
    );
    assert.equal(updatedRes.status, 200);
    const updatedBody = (await updatedRes.json()) as {
      entry: { amountMl: number; consumedTime: string | null };
      summary: { totalMl: number };
    };
    assert.equal(updatedBody.entry.amountMl, 500);
    assert.equal(updatedBody.entry.consumedTime, null);
    assert.equal(updatedBody.summary.totalMl, 750);

    // Cross-user isolation
    assert.equal(
      (await send(`/api/water/${entry1Id}`, "PATCH", { amount: 100 }, youssefCookie)).status,
      404,
    );
    assert.equal(
      (await send(`/api/water/${entry1Id}`, "DELETE", {}, youssefCookie)).status,
      404,
    );
    const youssefDay = (await (
      await send("/api/water?date=2026-11-10", "GET", undefined, youssefCookie)
    ).json()) as { entries: Array<{ amountMl: number }> };
    assert.equal(youssefDay.entries.length, 1);
    assert.equal(youssefDay.entries[0].amountMl, 500);

    // Logout → simulated restart → login → verify persistence & idempotent init
    assert.equal(
      (await send("/api/auth/logout", "POST", {}, nadiaCookie)).status,
      204,
    );
    await stopServer(firstServer.server);
    closeDatabase();
    getDatabase(); // idempotent rerun
    secondServer = await startServer();
    const sendAfterRestart = makeSender(secondServer.apiOrigin);

    const loginRes = await sendAfterRestart("/api/auth/login", "POST", {
      email: "water-nadia@example.com",
      password: "secure-password-42",
    });
    assert.equal(loginRes.status, 200);
    nadiaCookie = loginRes.headers.get("set-cookie")?.split(";")[0];
    assert.ok(nadiaCookie);

    const afterRestart = (await (
      await sendAfterRestart("/api/water?date=2026-11-10", "GET", undefined, nadiaCookie)
    ).json()) as {
      summary: { totalMl: number; goalMl: number };
      settings: { preferredUnit: string; remindersEnabled: boolean };
    };
    assert.equal(afterRestart.summary.totalMl, 750);
    assert.equal(afterRestart.summary.goalMl, 1893);
    assert.equal(afterRestart.settings.preferredUnit, "oz");
    assert.equal(afterRestart.settings.remindersEnabled, true);

    // Delete entry
    assert.equal(
      (await sendAfterRestart(`/api/water/${entry1Id}`, "DELETE", {}, nadiaCookie)).status,
      204,
    );
    assert.equal(
      (await sendAfterRestart(`/api/water/${entry1Id}`, "DELETE", {}, nadiaCookie)).status,
      404,
    );
    const afterDelete = (await (
      await sendAfterRestart("/api/water?date=2026-11-10", "GET", undefined, nadiaCookie)
    ).json()) as { summary: { totalMl: number; entryCount: number } };
    assert.equal(afterDelete.summary.totalMl, 500);
    assert.equal(afterDelete.summary.entryCount, 1);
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
