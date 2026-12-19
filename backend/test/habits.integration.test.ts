import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import type { AddressInfo } from "node:net";

test("habits: ownership, completion idempotency, and archive history", async () => {
  const tempDirectory = mkdtempSync(join(tmpdir(), "manora-habits-"));
  const frontendOrigin = "http://localhost:5173";
  process.env.DATABASE_PATH = join(tempDirectory, "habits.sqlite");
  process.env.FRONTEND_ORIGIN = frontendOrigin;
  process.env.JWT_SECRET = randomBytes(32).toString("hex");
  process.env.NODE_ENV = "test";

  const [{ createApp }, { closeDatabase, getDatabase }] =
    await Promise.all([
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

    const jordanCookie = await register("Jordan Lee", "habit-jordan@example.com");
    const alexCookie = await register("Alex Morgan", "habit-alex@example.com");

    const invalidTimezone = await send(
      "/api/onboarding/profile",
      "PUT",
      { preferredName: "Jordan", timezone: "Invalid/Timezone" },
      jordanCookie,
    );
    assert.equal(invalidTimezone.status, 400);

    await send(
      "/api/onboarding/profile",
      "PUT",
      { preferredName: "Jordan", timezone: "Europe/London" },
      jordanCookie,
    );

    const unauthorized = await send("/api/habits", "GET");
    assert.equal(unauthorized.status, 401);

    const create = await send(
      "/api/habits",
      "POST",
      { name: "Morning walk" },
      jordanCookie,
    );
    assert.equal(create.status, 201);
    const createdBody = (await create.json()) as {
      localDate: string;
      habit: { id: number; name: string; isActive: boolean };
    };
    assert.match(createdBody.localDate, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(createdBody.habit.name, "Morning walk");
    assert.equal(createdBody.habit.isActive, true);
    const habitId = createdBody.habit.id;

    const duplicateName = await send(
      "/api/habits",
      "POST",
      { name: "  morning WALK  " },
      jordanCookie,
    );
    assert.equal(duplicateName.status, 409);

    const invalidName = await send(
      "/api/habits",
      "POST",
      { name: " " },
      jordanCookie,
    );
    assert.equal(invalidName.status, 400);

    const crossUpdate = await send(
      `/api/habits/${habitId}`,
      "PATCH",
      { name: "Other user's habit" },
      alexCookie,
    );
    assert.equal(crossUpdate.status, 404);

    const crossDelete = await send(
      `/api/habits/${habitId}`,
      "DELETE",
      {},
      alexCookie,
    );
    assert.equal(crossDelete.status, 404);

    const complete = await send(
      `/api/habits/${habitId}/completions`,
      "PUT",
      { completionDate: createdBody.localDate },
      jordanCookie,
    );
    assert.equal(complete.status, 200);

    const duplicateComplete = await send(
      `/api/habits/${habitId}/completions`,
      "PUT",
      { completionDate: createdBody.localDate },
      jordanCookie,
    );
    assert.equal(duplicateComplete.status, 200);

    const invalidDate = await send(
      `/api/habits/${habitId}/completions`,
      "PUT",
      { completionDate: "2026-02-30" },
      jordanCookie,
    );
    assert.equal(invalidDate.status, 400);

    const archive = await send(
      `/api/habits/${habitId}`,
      "DELETE",
      {},
      jordanCookie,
    );
    assert.equal(archive.status, 200);
    const archivedBody = (await archive.json()) as {
      habit: { isActive: boolean; archivedAt: string | null };
    };
    assert.equal(archivedBody.habit.isActive, false);
    assert.ok(archivedBody.habit.archivedAt);

    const db = getDatabase();
    const me = await send("/api/auth/me", "GET", undefined, jordanCookie);
    const meBody = (await me.json()) as { user: { id: number } };
    const jordanId = meBody.user.id;
    const jordanHistory = db.prepare(`
      SELECT COUNT(*) AS count
      FROM habit_completions
      WHERE habit_id = ? AND user_id = ?
    `).get(habitId, jordanId) as { count: number };
    assert.equal(jordanHistory.count, 1);

    const completeArchived = await send(
      `/api/habits/${habitId}/completions`,
      "PUT",
      { completionDate: createdBody.localDate },
      jordanCookie,
    );
    assert.equal(completeArchived.status, 404);

    const removeCompletion = await send(
      `/api/habits/${habitId}/completions/${createdBody.localDate}`,
      "DELETE",
      {},
      jordanCookie,
    );
    assert.equal(removeCompletion.status, 200);

    for (const mutation of [
      {
        path: "/api/habits",
        method: "POST",
        body: { name: "Origin blocked" },
      },
      {
        path: `/api/habits/${habitId}`,
        method: "PATCH",
        body: { name: "Origin blocked" },
      },
      {
        path: `/api/habits/${habitId}`,
        method: "DELETE",
        body: {},
      },
      {
        path: `/api/habits/${habitId}/completions`,
        method: "PUT",
        body: { completionDate: createdBody.localDate },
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
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
    closeDatabase();
    rmSync(tempDirectory, { recursive: true, force: true });
  }
});
