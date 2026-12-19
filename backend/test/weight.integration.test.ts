import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import type { AddressInfo } from "node:net";

test("weight: CRUD, validation, stats, duplicate-date policy, isolation, and restart persistence", async () => {
  const tempDirectory = mkdtempSync(join(tmpdir(), "manora-weight-"));
  const dbPath = join(tempDirectory, "weight.sqlite");
  const frontendOrigin = "http://localhost:5173";
  process.env.DATABASE_PATH = dbPath;
  process.env.FRONTEND_ORIGIN = frontendOrigin;
  process.env.JWT_SECRET = randomBytes(32).toString("hex");
  process.env.NODE_ENV = "test";
  delete process.env.WEIGHT_MIN_KG;
  delete process.env.WEIGHT_MAX_KG;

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
      ["/api/weight", "GET"],
      ["/api/weight/latest", "GET"],
      ["/api/weight", "POST"],
      ["/api/weight/1", "PATCH"],
      ["/api/weight/1", "DELETE"],
    ] as const) {
      const res = await send(path, method, method === "GET" ? undefined : {});
      assert.equal(res.status, 401);
    }

    let nadiaCookie = await register("Nadia", "weight-nadia@example.com");
    const youssefCookie = await register("Youssef", "weight-youssef@example.com");

    // Empty history & stats before any records
    const emptyList = await send("/api/weight", "GET", undefined, nadiaCookie);
    assert.equal(emptyList.status, 200);
    const emptyBody = (await emptyList.json()) as {
      measurements: unknown[];
      stats: {
        count: number;
        latest: null;
        previous: null;
        first: null;
        totalChangeKg: null;
        previousChangeKg: null;
      };
    };
    assert.deepEqual(emptyBody.measurements, []);
    assert.deepEqual(emptyBody.stats, {
      count: 0,
      latest: null,
      previous: null,
      first: null,
      totalChangeKg: null,
      previousChangeKg: null,
    });

    const emptyLatest = await send("/api/weight/latest", "GET", undefined, nadiaCookie);
    assert.equal(emptyLatest.status, 200);
    const emptyLatestBody = (await emptyLatest.json()) as {
      latest: null;
      stats: { count: number };
    };
    assert.equal(emptyLatestBody.latest, null);
    assert.equal(emptyLatestBody.stats.count, 0);

    // Future date rejected even before user sets a timezone (UTC fallback)
    const futureNoTz = await send(
      "/api/weight",
      "POST",
      { weightKg: 70, measuredOn: "2099-01-01" },
      nadiaCookie,
    );
    assert.equal(futureNoTz.status, 400);
    const futureNoTzBody = (await futureNoTz.json()) as {
      details: Record<string, string>;
    };
    assert.ok(futureNoTzBody.details.measuredOn);

    // Set Nadia's timezone
    const tzRes = await send(
      "/api/onboarding/profile",
      "PUT",
      { preferredName: "Nadia", timezone: "Africa/Casablanca" },
      nadiaCookie,
    );
    assert.equal(tzRes.status, 200);

    // Invalid weights rejected
    for (const badWeight of [0, -5, 19.9, 500.1, "70", null]) {
      const res = await send(
        "/api/weight",
        "POST",
        { weightKg: badWeight, measuredOn: "2026-11-01" },
        nadiaCookie,
      );
      assert.equal(res.status, 400, `Expected 400 for weightKg=${String(badWeight)}`);
      const body = (await res.json()) as { details: Record<string, string> };
      assert.ok(body.details.weightKg);
    }

    // Custom configurable range respected via env vars
    process.env.WEIGHT_MIN_KG = "30";
    process.env.WEIGHT_MAX_KG = "250";
    const belowCustomMin = await send(
      "/api/weight",
      "POST",
      { weightKg: 25, measuredOn: "2026-11-01" },
      nadiaCookie,
    );
    assert.equal(belowCustomMin.status, 400);
    delete process.env.WEIGHT_MIN_KG;
    delete process.env.WEIGHT_MAX_KG;

    // Invalid date and future date (with timezone) rejected
    for (const badDate of ["2026-02-30", "11-01-2026", "2099-05-01"]) {
      const res = await send(
        "/api/weight",
        "POST",
        { weightKg: 68, measuredOn: badDate },
        nadiaCookie,
      );
      assert.equal(res.status, 400, `Expected 400 for measuredOn=${badDate}`);
      const body = (await res.json()) as { details: Record<string, string> };
      assert.ok(body.details.measuredOn);
    }

    // Note length limit & type validation
    const longNote = await send(
      "/api/weight",
      "POST",
      { weightKg: 68, measuredOn: "2026-11-01", note: "a".repeat(501) },
      nadiaCookie,
    );
    assert.equal(longNote.status, 400);
    const badNoteType = await send(
      "/api/weight",
      "POST",
      { weightKg: 68, measuredOn: "2026-11-01", note: 123 },
      nadiaCookie,
    );
    assert.equal(badNoteType.status, 400);

    // Untrusted origin blocked
    const originBlocked = await send(
      "/api/weight",
      "POST",
      { weightKg: 68, measuredOn: "2026-11-01" },
      nadiaCookie,
      "https://untrusted.example",
    );
    assert.equal(originBlocked.status, 403);

    // Create first measurement (stats: previous & changes remain null)
    const create1 = await send(
      "/api/weight",
      "POST",
      { weightKg: 72.3, measuredOn: "2026-11-01", note: "  Baseline  " },
      nadiaCookie,
    );
    assert.equal(create1.status, 201);
    const body1 = (await create1.json()) as {
      measurement: { id: number; weightKg: number; measuredOn: string; note: string | null };
      stats: {
        count: number;
        latest: { weightKg: number };
        previous: null;
        first: { weightKg: number };
        totalChangeKg: null;
        previousChangeKg: null;
      };
    };
    assert.equal(body1.measurement.note, "Baseline");
    assert.equal(body1.stats.count, 1);
    assert.equal(body1.stats.latest.weightKg, 72.3);
    assert.equal(body1.stats.first.weightKg, 72.3);
    assert.equal(body1.stats.previous, null);
    assert.equal(body1.stats.totalChangeKg, null);
    assert.equal(body1.stats.previousChangeKg, null);
    const firstId = body1.measurement.id;

    // Duplicate date for same user rejected with 409
    const duplicate = await send(
      "/api/weight",
      "POST",
      { weightKg: 72.0, measuredOn: "2026-11-01" },
      nadiaCookie,
    );
    assert.equal(duplicate.status, 409);
    const dupBody = (await duplicate.json()) as {
      error: string;
      details: Record<string, string>;
    };
    assert.ok(dupBody.details.measuredOn);

    // Another user CAN create a measurement on the same date
    const youssefCreate = await send(
      "/api/weight",
      "POST",
      { weightKg: 81.5, measuredOn: "2026-11-01" },
      youssefCookie,
    );
    assert.equal(youssefCreate.status, 201);

    // Create second & third measurements (inserted out of chronological order)
    const create3 = await send(
      "/api/weight",
      "POST",
      { weightKg: 70.4, measuredOn: "2026-11-15", note: "   " },
      nadiaCookie,
    );
    assert.equal(create3.status, 201);
    const body3 = (await create3.json()) as {
      measurement: { id: number; note: string | null };
    };
    assert.equal(body3.measurement.note, null);
    const thirdId = body3.measurement.id;

    const create2 = await send(
      "/api/weight",
      "POST",
      { weightKg: 71.1, measuredOn: "2026-11-08" },
      nadiaCookie,
    );
    assert.equal(create2.status, 201);
    const secondId = (
      (await create2.json()) as { measurement: { id: number } }
    ).measurement.id;

    // List default DESC order & full stats calculation
    const listDesc = await send("/api/weight", "GET", undefined, nadiaCookie);
    assert.equal(listDesc.status, 200);
    const descBody = (await listDesc.json()) as {
      measurements: Array<{ measuredOn: string; weightKg: number }>;
      stats: {
        count: number;
        latest: { measuredOn: string; weightKg: number };
        previous: { measuredOn: string; weightKg: number };
        first: { measuredOn: string; weightKg: number };
        totalChangeKg: number;
        previousChangeKg: number;
      };
    };
    assert.deepEqual(
      descBody.measurements.map((m) => m.measuredOn),
      ["2026-11-15", "2026-11-08", "2026-11-01"],
    );
    assert.equal(descBody.stats.count, 3);
    assert.equal(descBody.stats.latest.weightKg, 70.4);
    assert.equal(descBody.stats.previous.weightKg, 71.1);
    assert.equal(descBody.stats.first.weightKg, 72.3);
    assert.equal(descBody.stats.totalChangeKg, -1.9);
    assert.equal(descBody.stats.previousChangeKg, -0.7);

    // List ASC order & date range filter
    const listAsc = await send(
      "/api/weight?order=asc&from=2026-11-01&to=2026-11-08",
      "GET",
      undefined,
      nadiaCookie,
    );
    assert.equal(listAsc.status, 200);
    const ascBody = (await listAsc.json()) as {
      measurements: Array<{ measuredOn: string }>;
      stats: { count: number };
    };
    assert.deepEqual(
      ascBody.measurements.map((m) => m.measuredOn),
      ["2026-11-01", "2026-11-08"],
    );
    // Stats reflect full user history even when list is filtered
    assert.equal(ascBody.stats.count, 3);

    // Invalid query params
    assert.equal(
      (await send("/api/weight?order=sideways", "GET", undefined, nadiaCookie)).status,
      400,
    );
    assert.equal(
      (await send("/api/weight?from=2026-12-01&to=2026-11-01", "GET", undefined, nadiaCookie)).status,
      400,
    );

    // Latest endpoint
    const latestRes = await send("/api/weight/latest", "GET", undefined, nadiaCookie);
    assert.equal(latestRes.status, 200);
    const latestBody = (await latestRes.json()) as {
      latest: { measuredOn: string; weightKg: number };
      stats: { totalChangeKg: number };
    };
    assert.equal(latestBody.latest.measuredOn, "2026-11-15");
    assert.equal(latestBody.latest.weightKg, 70.4);
    assert.equal(latestBody.stats.totalChangeKg, -1.9);

    // Update: duplicate date collision returns 409
    const moveConflict = await send(
      `/api/weight/${secondId}`,
      "PATCH",
      { measuredOn: "2026-11-01" },
      nadiaCookie,
    );
    assert.equal(moveConflict.status, 409);

    // Empty PATCH body returns 400; invalid ID returns 400
    assert.equal(
      (await send(`/api/weight/${secondId}`, "PATCH", {}, nadiaCookie)).status,
      400,
    );
    assert.equal(
      (await send("/api/weight/not-an-id", "PATCH", { weightKg: 70 }, nadiaCookie)).status,
      400,
    );

    // Valid PATCH updates weight & clears note with null
    const updated = await send(
      `/api/weight/${firstId}`,
      "PATCH",
      { weightKg: 72.4, note: null },
      nadiaCookie,
    );
    assert.equal(updated.status, 200);
    const updatedBody = (await updated.json()) as {
      measurement: { weightKg: number; note: string | null };
      stats: { totalChangeKg: number };
    };
    assert.equal(updatedBody.measurement.weightKg, 72.4);
    assert.equal(updatedBody.measurement.note, null);
    assert.equal(updatedBody.stats.totalChangeKg, -2);

    // Cross-user isolation
    assert.equal(
      (await send(`/api/weight/${firstId}`, "PATCH", { weightKg: 99 }, youssefCookie)).status,
      404,
    );
    assert.equal(
      (await send(`/api/weight/${firstId}`, "DELETE", {}, youssefCookie)).status,
      404,
    );
    const youssefList = (await (
      await send("/api/weight", "GET", undefined, youssefCookie)
    ).json()) as { measurements: Array<{ weightKg: number }> };
    assert.equal(youssefList.measurements.length, 1);
    assert.equal(youssefList.measurements[0].weightKg, 81.5);

    // Logout → simulated backend & DB restart → login → verify persistence
    assert.equal(
      (await send("/api/auth/logout", "POST", {}, nadiaCookie)).status,
      204,
    );
    await stopServer(firstServer.server);
    closeDatabase();
    // Re-running database initialization is idempotent
    getDatabase();
    secondServer = await startServer();
    const sendAfterRestart = makeSender(secondServer.apiOrigin);

    const loginRes = await sendAfterRestart("/api/auth/login", "POST", {
      email: "weight-nadia@example.com",
      password: "secure-password-42",
    });
    assert.equal(loginRes.status, 200);
    nadiaCookie = loginRes.headers.get("set-cookie")?.split(";")[0];
    assert.ok(nadiaCookie);

    const afterRestart = (await (
      await sendAfterRestart("/api/weight", "GET", undefined, nadiaCookie)
    ).json()) as {
      measurements: Array<{ id: number; weightKg: number }>;
      stats: { count: number; totalChangeKg: number };
    };
    assert.equal(afterRestart.stats.count, 3);
    assert.equal(afterRestart.stats.totalChangeKg, -2);

    // Delete & verify 204 and 404 on repeat
    assert.equal(
      (await sendAfterRestart(`/api/weight/${thirdId}`, "DELETE", {}, nadiaCookie)).status,
      204,
    );
    assert.equal(
      (await sendAfterRestart(`/api/weight/${thirdId}`, "DELETE", {}, nadiaCookie)).status,
      404,
    );

    const afterDelete = (await (
      await sendAfterRestart("/api/weight", "GET", undefined, nadiaCookie)
    ).json()) as {
      stats: { count: number; latest: { weightKg: number }; previous: { weightKg: number }; previousChangeKg: number };
    };
    assert.equal(afterDelete.stats.count, 2);
    assert.equal(afterDelete.stats.latest.weightKg, 71.1);
    assert.equal(afterDelete.stats.previous.weightKg, 72.4);
    assert.equal(afterDelete.stats.previousChangeKg, -1.3);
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
