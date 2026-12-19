import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import type { AddressInfo } from "node:net";

test("activities: CRUD, validation, history, and ownership", async () => {
  const tempDirectory = mkdtempSync(join(tmpdir(), "manora-activities-"));
  const frontendOrigin = "http://localhost:5173";
  process.env.DATABASE_PATH = join(tempDirectory, "activities.sqlite");
  process.env.FRONTEND_ORIGIN = frontendOrigin;
  process.env.JWT_SECRET = randomBytes(32).toString("hex");
  process.env.NODE_ENV = "test";

  const [{ createApp }, { closeDatabase, getDatabase }] =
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

    const jordanCookie = await register("Jordan Lee", "activity-jordan@example.com");
    const alexCookie = await register("Alex Morgan", "activity-alex@example.com");

    const unauthorized = await send("/api/activities", "GET");
    assert.equal(unauthorized.status, 401);

    const invalidCreate = await send(
      "/api/activities",
      "POST",
      {
        activityCode: "unknown",
        durationMinutes: 30,
        activityDate: "2026-11-21",
      },
      jordanCookie,
    );
    assert.equal(invalidCreate.status, 400);

    const invalidDate = await send(
      "/api/activities",
      "POST",
      {
        activityCode: "walking",
        durationMinutes: 30,
        activityDate: "2026-02-30",
      },
      jordanCookie,
    );
    assert.equal(invalidDate.status, 400);

    const invalidDuration = await send(
      "/api/activities",
      "POST",
      {
        activityCode: "walking",
        durationMinutes: 0,
        activityDate: "2026-11-21",
      },
      jordanCookie,
    );
    assert.equal(invalidDuration.status, 400);

    // Set timezone for Jordan so future-date guard executes
    const tzSave = await send(
      "/api/onboarding/profile",
      "PUT",
      { preferredName: "Jordan", timezone: "Europe/London" },
      jordanCookie,
    );
    assert.equal(tzSave.status, 200);

    const futureCreate = await send(
      "/api/activities",
      "POST",
      {
        activityCode: "walking",
        durationMinutes: 30,
        activityDate: "2099-01-01",
      },
      jordanCookie,
    );
    assert.equal(futureCreate.status, 400);

    const create = await send(
      "/api/activities",
      "POST",
      {
        activityCode: "walking",
        durationMinutes: 35,
        activityDate: "2026-11-21",
      },
      jordanCookie,
    );
    assert.equal(create.status, 201);
    const createdBody = (await create.json()) as {
      activity: {
        id: number;
        activityCode: string;
        durationMinutes: number;
        activityDate: string;
      };
    };
    assert.equal(createdBody.activity.activityCode, "walking");
    assert.equal(createdBody.activity.durationMinutes, 35);
    const activityId = createdBody.activity.id;

    const list = await send(
      "/api/activities?from=2026-11-01&to=2026-11-30",
      "GET",
      undefined,
      jordanCookie,
    );
    assert.equal(list.status, 200);
    const listBody = (await list.json()) as {
      activities: Array<{ id: number }>;
    };
    assert.equal(listBody.activities.length, 1);

    const invalidRange = await send(
      "/api/activities?from=2026-12-01&to=2026-11-30",
      "GET",
      undefined,
      jordanCookie,
    );
    assert.equal(invalidRange.status, 400);
    const repeatedRange = await send(
      "/api/activities?from=2026-11-01&from=2026-11-02",
      "GET",
      undefined,
      jordanCookie,
    );
    assert.equal(repeatedRange.status, 400);

    const crossUpdate = await send(
      `/api/activities/${activityId}`,
      "PATCH",
      { durationMinutes: 60 },
      alexCookie,
    );
    assert.equal(crossUpdate.status, 404);

    const crossDelete = await send(
      `/api/activities/${activityId}`,
      "DELETE",
      {},
      alexCookie,
    );
    assert.equal(crossDelete.status, 404);

    const update = await send(
      `/api/activities/${activityId}`,
      "PATCH",
      { durationMinutes: 45, activityDate: "2026-11-20" },
      jordanCookie,
    );
    assert.equal(update.status, 200);

    const futureUpdate = await send(
      `/api/activities/${activityId}`,
      "PATCH",
      { activityDate: "2099-01-01" },
      jordanCookie,
    );
    assert.equal(futureUpdate.status, 400);
    const updateBody = (await update.json()) as {
      activity: { durationMinutes: number; activityDate: string };
    };
    assert.equal(updateBody.activity.durationMinutes, 45);
    assert.equal(updateBody.activity.activityDate, "2026-11-20");

    const db = getDatabase();
    const stored = db.prepare(`
      SELECT activity_code, duration_minutes, activity_date
      FROM activities
      WHERE id = ?
    `).get(activityId) as {
      activity_code: string;
      duration_minutes: number;
      activity_date: string;
    };
    assert.equal(stored.activity_code, "walking");
    assert.equal(stored.duration_minutes, 45);
    assert.equal(stored.activity_date, "2026-11-20");

    for (const mutation of [
      {
        path: "/api/activities",
        method: "POST",
        body: {
          activityCode: "walking",
          durationMinutes: 20,
          activityDate: "2026-11-21",
        },
      },
      {
        path: `/api/activities/${activityId}`,
        method: "PATCH",
        body: { durationMinutes: 20 },
      },
      {
        path: `/api/activities/${activityId}`,
        method: "DELETE",
        body: {},
      },
    ]) {
      const originBlocked = await send(
        mutation.path,
        mutation.method,
        mutation.body,
        jordanCookie,
        "https://untrusted.example",
      );
      assert.equal(originBlocked.status, 403);
    }

    const deleted = await send(
      `/api/activities/${activityId}`,
      "DELETE",
      {},
      jordanCookie,
    );
    assert.equal(deleted.status, 204);

    const missing = await send(
      `/api/activities/${activityId}`,
      "PATCH",
      { durationMinutes: 20 },
      jordanCookie,
    );
    assert.equal(missing.status, 404);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
    closeDatabase();
    rmSync(tempDirectory, { recursive: true, force: true });
  }
});
