import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import Database from "better-sqlite3";
import { getConfig } from "./config/env";

let database: Database.Database | undefined;

export function getDatabase(): Database.Database {
  if (database) {
    return database;
  }

  const databasePath = getConfig().databasePath;
  mkdirSync(dirname(databasePath), { recursive: true });
  database = new Database(databasePath);
  database.pragma("journal_mode = WAL");
  database.pragma("foreign_keys = ON");
  database.pragma("busy_timeout = 5000");
  database.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL COLLATE NOCASE UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS user_onboarding (
      user_id INTEGER PRIMARY KEY,
      preferred_name TEXT NOT NULL DEFAULT '',
      timezone TEXT NOT NULL DEFAULT '',
      current_step INTEGER NOT NULL DEFAULT 1
        CHECK (current_step BETWEEN 1 AND 5),
      completed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS onboarding_goals (
      user_id INTEGER NOT NULL,
      goal_code TEXT NOT NULL,
      PRIMARY KEY (user_id, goal_code),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS onboarding_activity_preferences (
      user_id INTEGER NOT NULL,
      activity_code TEXT NOT NULL,
      PRIMARY KEY (user_id, activity_code),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS onboarding_lifestyle_preferences (
      user_id INTEGER NOT NULL,
      lifestyle_code TEXT NOT NULL,
      PRIMARY KEY (user_id, lifestyle_code),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS daily_habits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1
        CHECK (is_active IN (0, 1)),
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      archived_at TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS habit_completions (
      habit_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      completion_date TEXT NOT NULL,
      completed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      PRIMARY KEY (habit_id, completion_date),
      FOREIGN KEY (habit_id) REFERENCES daily_habits(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_daily_habits_user_active
      ON daily_habits(user_id, is_active, created_at);

    CREATE INDEX IF NOT EXISTS idx_habit_completions_user_date
      ON habit_completions(user_id, completion_date);

    CREATE UNIQUE INDEX IF NOT EXISTS uq_active_habit_name
      ON daily_habits(user_id, name COLLATE NOCASE)
      WHERE archived_at IS NULL;

    CREATE TABLE IF NOT EXISTS activities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      activity_code TEXT NOT NULL,
      duration_minutes INTEGER NOT NULL
        CHECK (duration_minutes BETWEEN 1 AND 1440),
      activity_date TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_activities_user_date
      ON activities(user_id, activity_date);

    CREATE TABLE IF NOT EXISTS meals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      meal_type TEXT NOT NULL
        CHECK (meal_type IN ('breakfast', 'lunch', 'dinner', 'snack')),
      consumed_on TEXT NOT NULL,
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      UNIQUE (id, user_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS meal_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      meal_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      food_name TEXT NOT NULL,
      quantity REAL NOT NULL CHECK (quantity > 0),
      unit TEXT NOT NULL,
      calories_kcal REAL CHECK (
        calories_kcal IS NULL OR calories_kcal >= 0
      ),
      protein_g REAL CHECK (protein_g IS NULL OR protein_g >= 0),
      carbohydrates_g REAL CHECK (
        carbohydrates_g IS NULL OR carbohydrates_g >= 0
      ),
      fat_g REAL CHECK (fat_g IS NULL OR fat_g >= 0),
      nutrition_source TEXT NOT NULL DEFAULT 'manual'
        CHECK (nutrition_source IN (
          'manual',
          'usda_fdc',
          'open_food_facts',
          'custom_food',
          'recipe'
        )),
      source_food_id TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (meal_id, user_id)
        REFERENCES meals(id, user_id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_meals_user_date
      ON meals(user_id, consumed_on);

    CREATE INDEX IF NOT EXISTS idx_meal_items_user_meal
      ON meal_items(user_id, meal_id);

    CREATE TABLE IF NOT EXISTS custom_foods (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      brand TEXT,
      category TEXT,
      barcode TEXT,
      basis_quantity_g REAL NOT NULL DEFAULT 100
        CHECK (basis_quantity_g > 0),
      serving_size REAL CHECK (serving_size IS NULL OR serving_size > 0),
      serving_unit TEXT,
      calories_kcal REAL CHECK (
        calories_kcal IS NULL OR calories_kcal >= 0
      ),
      protein_g REAL CHECK (protein_g IS NULL OR protein_g >= 0),
      carbohydrates_g REAL CHECK (
        carbohydrates_g IS NULL OR carbohydrates_g >= 0
      ),
      fat_g REAL CHECK (fat_g IS NULL OR fat_g >= 0),
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_custom_foods_user_name
      ON custom_foods(user_id, name COLLATE NOCASE);

    CREATE TABLE IF NOT EXISTS recipes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      category TEXT,
      servings REAL NOT NULL DEFAULT 1 CHECK (servings > 0),
      notes TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      UNIQUE (id, user_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS recipe_ingredients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      recipe_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      food_name TEXT NOT NULL,
      quantity_g REAL NOT NULL CHECK (quantity_g > 0),
      nutrition_source TEXT NOT NULL DEFAULT 'manual'
        CHECK (nutrition_source IN (
          'manual',
          'usda_fdc',
          'open_food_facts',
          'custom_food'
        )),
      source_food_id TEXT,
      calories_kcal REAL CHECK (
        calories_kcal IS NULL OR calories_kcal >= 0
      ),
      protein_g REAL CHECK (protein_g IS NULL OR protein_g >= 0),
      carbohydrates_g REAL CHECK (
        carbohydrates_g IS NULL OR carbohydrates_g >= 0
      ),
      fat_g REAL CHECK (fat_g IS NULL OR fat_g >= 0),
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (recipe_id, user_id)
        REFERENCES recipes(id, user_id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_recipes_user_name
      ON recipes(user_id, name COLLATE NOCASE);

    CREATE INDEX IF NOT EXISTS idx_recipe_ingredients_user_recipe
      ON recipe_ingredients(user_id, recipe_id);

    CREATE TABLE IF NOT EXISTS weight_measurements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      weight_kg REAL NOT NULL CHECK (weight_kg > 0),
      measured_on TEXT NOT NULL,
      note TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      UNIQUE (user_id, measured_on),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_weight_measurements_user_date
      ON weight_measurements(user_id, measured_on DESC, id DESC);

    CREATE TABLE IF NOT EXISTS water_settings (
      user_id INTEGER PRIMARY KEY,
      daily_goal_ml INTEGER NOT NULL DEFAULT 2000
        CHECK (daily_goal_ml > 0),
      preferred_unit TEXT NOT NULL DEFAULT 'ml'
        CHECK (preferred_unit IN ('ml', 'oz')),
      reminders_enabled INTEGER NOT NULL DEFAULT 0
        CHECK (reminders_enabled IN (0, 1)),
      reminder_interval_minutes INTEGER NOT NULL DEFAULT 120
        CHECK (reminder_interval_minutes BETWEEN 30 AND 480),
      reminder_start_time TEXT NOT NULL DEFAULT '08:00',
      reminder_end_time TEXT NOT NULL DEFAULT '21:00',
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS water_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      amount_ml INTEGER NOT NULL
        CHECK (amount_ml > 0),
      consumed_on TEXT NOT NULL,
      consumed_time TEXT,
      client_request_id TEXT,
      created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_water_entries_user_date
      ON water_entries(user_id, consumed_on DESC, id DESC);

    CREATE UNIQUE INDEX IF NOT EXISTS uq_water_entries_user_request_id
      ON water_entries(user_id, client_request_id)
      WHERE client_request_id IS NOT NULL;
  `);

  migrateUserOnboardingCurrentStep(database);
  migrateMealItemsNutritionSource(database);
  return database;
}

function migrateUserOnboardingCurrentStep(db: Database.Database): void {
  const tableRow = db.prepare(`
    SELECT sql FROM sqlite_master
    WHERE type = 'table' AND name = 'user_onboarding'
  `).get() as { sql: string | null } | undefined;

  if (!tableRow?.sql || tableRow.sql.includes("BETWEEN 1 AND 5")) {
    return;
  }

  db.transaction(() => {
    db.exec(`
      CREATE TABLE user_onboarding_migrated (
        user_id INTEGER PRIMARY KEY,
        preferred_name TEXT NOT NULL DEFAULT '',
        timezone TEXT NOT NULL DEFAULT '',
        current_step INTEGER NOT NULL DEFAULT 1
          CHECK (current_step BETWEEN 1 AND 5),
        completed_at TEXT,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );

      INSERT INTO user_onboarding_migrated (
        user_id, preferred_name, timezone, current_step,
        completed_at, created_at, updated_at
      )
      SELECT
        user_id, preferred_name, timezone, current_step,
        completed_at, created_at, updated_at
      FROM user_onboarding;

      DROP TABLE user_onboarding;
      ALTER TABLE user_onboarding_migrated RENAME TO user_onboarding;
    `);
  })();
}

function migrateMealItemsNutritionSource(db: Database.Database): void {
  const tableRow = db.prepare(`
    SELECT sql FROM sqlite_master
    WHERE type = 'table' AND name = 'meal_items'
  `).get() as { sql: string | null } | undefined;

  if (!tableRow?.sql || tableRow.sql.includes("'open_food_facts'")) {
    return;
  }

  db.transaction(() => {
    db.exec(`
      CREATE TABLE meal_items_migrated (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        meal_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        food_name TEXT NOT NULL,
        quantity REAL NOT NULL CHECK (quantity > 0),
        unit TEXT NOT NULL,
        calories_kcal REAL CHECK (
          calories_kcal IS NULL OR calories_kcal >= 0
        ),
        protein_g REAL CHECK (protein_g IS NULL OR protein_g >= 0),
        carbohydrates_g REAL CHECK (
          carbohydrates_g IS NULL OR carbohydrates_g >= 0
        ),
        fat_g REAL CHECK (fat_g IS NULL OR fat_g >= 0),
        nutrition_source TEXT NOT NULL DEFAULT 'manual'
          CHECK (nutrition_source IN (
            'manual',
            'usda_fdc',
            'open_food_facts',
            'custom_food',
            'recipe'
          )),
        source_food_id TEXT,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (meal_id, user_id)
          REFERENCES meals(id, user_id) ON DELETE CASCADE
      );

      INSERT INTO meal_items_migrated (
        id, meal_id, user_id, food_name, quantity, unit,
        calories_kcal, protein_g, carbohydrates_g, fat_g,
        nutrition_source, source_food_id, created_at, updated_at
      )
      SELECT
        id, meal_id, user_id, food_name, quantity, unit,
        calories_kcal, protein_g, carbohydrates_g, fat_g,
        nutrition_source, source_food_id, created_at, updated_at
      FROM meal_items;

      DROP TABLE meal_items;
      ALTER TABLE meal_items_migrated RENAME TO meal_items;

      CREATE INDEX IF NOT EXISTS idx_meal_items_user_meal
        ON meal_items(user_id, meal_id);
    `);
  })();
}

export function closeDatabase(): void {
  database?.close();
  database = undefined;
}
