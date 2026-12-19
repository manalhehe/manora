import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { test } from "node:test";

test("database migrations preserve existing data and can be rerun", async () => {
  const tempDirectory = mkdtempSync(join(tmpdir(), "manora-migrations-"));
  const databasePath = join(tempDirectory, "existing.sqlite");
  process.env.DATABASE_PATH = databasePath;
  process.env.JWT_SECRET = randomBytes(32).toString("hex");
  process.env.NODE_ENV = "test";

  const existingDatabase = new Database(databasePath);
  existingDatabase.exec(`
    CREATE TABLE users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL COLLATE NOCASE UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      )
    );
    CREATE TABLE user_onboarding (
      user_id INTEGER PRIMARY KEY,
      preferred_name TEXT NOT NULL DEFAULT '',
      timezone TEXT NOT NULL DEFAULT '',
      current_step INTEGER NOT NULL DEFAULT 1
        CHECK (current_step BETWEEN 1 AND 4),
      completed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      ),
      updated_at TEXT NOT NULL DEFAULT (
        strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      ),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE TABLE onboarding_goals (
      user_id INTEGER NOT NULL,
      goal_code TEXT NOT NULL,
      PRIMARY KEY (user_id, goal_code),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    INSERT INTO users (id, full_name, email, password_hash)
    VALUES (17, 'Existing User', 'existing@example.com', 'existing-hash');
    INSERT INTO user_onboarding (
      user_id, preferred_name, timezone, current_step, completed_at
    )
    VALUES (17, 'Existing', 'Europe/London', 4, '2026-01-15T12:00:00.000Z');
    INSERT INTO onboarding_goals (user_id, goal_code)
    VALUES (17, 'better_sleep');
  `);
  existingDatabase.close();

  const { closeDatabase, getDatabase } = await import("../src/database");

  try {
    for (let run = 0; run < 2; run += 1) {
      const database = getDatabase();
      const user = database.prepare(`
        SELECT id, full_name, email, password_hash
        FROM users WHERE id = 17
      `).get() as {
        id: number;
        full_name: string;
        email: string;
        password_hash: string;
      };
      assert.deepEqual(user, {
        id: 17,
        full_name: "Existing User",
        email: "existing@example.com",
        password_hash: "existing-hash",
      });
      assert.equal(
        (database.prepare(`
          SELECT COUNT(*) AS count FROM user_onboarding
          WHERE user_id = 17 AND completed_at IS NOT NULL
        `).get() as { count: number }).count,
        1,
      );
      const onboardingSchema = database.prepare(`
        SELECT sql FROM sqlite_master
        WHERE type = 'table' AND name = 'user_onboarding'
      `).get() as { sql: string };
      assert.ok(onboardingSchema.sql.includes("BETWEEN 1 AND 5"));
      database.prepare(`
        UPDATE user_onboarding SET current_step = 5 WHERE user_id = 17
      `).run();
      const updatedStep = database.prepare(`
        SELECT current_step FROM user_onboarding WHERE user_id = 17
      `).get() as { current_step: number };
      assert.equal(updatedStep.current_step, 5);
      database.prepare(`
        UPDATE user_onboarding SET current_step = 4 WHERE user_id = 17
      `).run();
      assert.equal(
        (database.prepare(`
          SELECT COUNT(*) AS count FROM onboarding_goals
          WHERE user_id = 17 AND goal_code = 'better_sleep'
        `).get() as { count: number }).count,
        1,
      );
      assert.ok(database.prepare(`
        SELECT 1 FROM sqlite_master
        WHERE type = 'table' AND name = 'daily_habits'
      `).get());
      assert.ok(database.prepare(`
        SELECT 1 FROM sqlite_master
        WHERE type = 'table' AND name = 'habit_completions'
      `).get());
      assert.ok(database.prepare(`
        SELECT 1 FROM sqlite_master
        WHERE type = 'table' AND name = 'activities'
      `).get());
      assert.ok(database.prepare(`
        SELECT 1 FROM sqlite_master
        WHERE type = 'table' AND name = 'meals'
      `).get());
      assert.ok(database.prepare(`
        SELECT 1 FROM sqlite_master
        WHERE type = 'table' AND name = 'meal_items'
      `).get());
      for (const indexName of [
        "idx_daily_habits_user_active",
        "uq_active_habit_name",
        "idx_habit_completions_user_date",
        "idx_activities_user_date",
        "idx_meals_user_date",
        "idx_meal_items_user_meal",
      ]) {
        assert.ok(database.prepare(`
          SELECT 1 FROM sqlite_master
          WHERE type = 'index' AND name = ?
        `).get(indexName));
      }
      const completionForeignKeys = database.pragma(
        "foreign_key_list(habit_completions)",
      ) as Array<{ table: string; from: string; to: string }>;
      assert.deepEqual(
        completionForeignKeys.map(({ table, from, to }) => ({
          table,
          from,
          to,
        })).sort((left, right) => left.table.localeCompare(right.table)),
        [
          { table: "daily_habits", from: "habit_id", to: "id" },
          { table: "users", from: "user_id", to: "id" },
        ],
      );
      const activityForeignKeys = database.pragma(
        "foreign_key_list(activities)",
      ) as Array<{ table: string; from: string; to: string }>;
      assert.deepEqual(
        activityForeignKeys.map(({ table, from, to }) => ({
          table,
          from,
          to,
        })),
        [{ table: "users", from: "user_id", to: "id" }],
      );
      const mealItemForeignKeys = database.pragma(
        "foreign_key_list(meal_items)",
      ) as Array<{ table: string; from: string; to: string }>;
      assert.ok(mealItemForeignKeys.some(
        ({ table, from, to }) =>
          table === "meals" && from === "meal_id" && to === "id",
      ));
      assert.ok(mealItemForeignKeys.some(
        ({ table, from, to }) =>
          table === "meals" && from === "user_id" && to === "user_id",
      ));
      assert.ok(mealItemForeignKeys.some(
        ({ table, from, to }) =>
          table === "users" && from === "user_id" && to === "id",
      ));
      const mealItemColumns = database.pragma(
        "table_info(meal_items)",
      ) as Array<{ name: string; notnull: number }>;
      for (const nullableNutrient of [
        "calories_kcal",
        "protein_g",
        "carbohydrates_g",
        "fat_g",
      ]) {
        assert.equal(
          mealItemColumns.find(({ name }) => name === nullableNutrient)?.notnull,
          0,
        );
      }
      assert.equal(
        (database.pragma("foreign_key_check") as unknown[]).length,
        0,
      );
      closeDatabase();
    }
  } finally {
    closeDatabase();
    rmSync(tempDirectory, { recursive: true, force: true });
  }
});
