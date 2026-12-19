import { getDatabase } from "../database";
import { getHabits, getTodayForUser } from "./habits.model";
import { listMeals, type NutritionItem } from "./nutrition.model";

export interface DashboardNutrientAggregate {
  total: number | null;
  knownCount: number;
  itemCount: number;
}

function roundNutrient(value: number): number {
  return Math.round(value * 10) / 10;
}

function aggregateNutritionField(
  items: readonly NutritionItem[],
  field: "caloriesKcal" | "proteinG" | "carbohydratesG" | "fatG",
): DashboardNutrientAggregate {
  let sum = 0;
  let knownCount = 0;
  for (const item of items) {
    const value = item[field];
    if (typeof value === "number" && Number.isFinite(value)) {
      sum += value;
      knownCount += 1;
    }
  }
  return {
    total: knownCount > 0 ? roundNutrient(sum) : null,
    knownCount,
    itemCount: items.length,
  };
}

export interface DashboardGoal {
  code: string;
  label: string;
}

interface RecentActivityRow {
  id: number;
  activity_code: string;
  duration_minutes: number;
  activity_date: string;
  created_at: string;
}

const GOAL_LABELS: Record<string, string> = {
  stress_management: "Manage stress",
  better_sleep: "Sleep better",
  daily_movement: "Move every day",
  healthier_routines: "Build routines",
  general_wellbeing: "Feel better overall",
};

function shiftDate(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const shifted = new Date(0);
  shifted.setUTCFullYear(year, month - 1, day + days);
  return shifted.toISOString().slice(0, 10);
}

export function getDashboardSummary(userId: number) {
  const db = getDatabase();
  const localDate = getTodayForUser(userId);

  const goalRows = db.prepare(`
    SELECT goal_code
    FROM onboarding_goals
    WHERE user_id = ?
    ORDER BY goal_code
  `).all(userId) as Array<{ goal_code: string }>;
  const goals: DashboardGoal[] = goalRows.map((row) => ({
    code: row.goal_code,
    label: GOAL_LABELS[row.goal_code] ?? row.goal_code,
  }));

  const activeHabits = getHabits(userId, localDate, false);
  const todayCompleted = activeHabits.filter(
    (habit) => habit.completedToday,
  ).length;

  const todayActivities = db.prepare(`
    SELECT COUNT(*) AS count,
           COALESCE(SUM(duration_minutes), 0) AS duration
    FROM activities
    WHERE user_id = ? AND activity_date = ?
  `).get(userId, localDate) as { count: number; duration: number };

  const recentActivities = db.prepare(`
    SELECT id, activity_code, duration_minutes, activity_date, created_at
    FROM activities
    WHERE user_id = ?
    ORDER BY activity_date DESC, id DESC
    LIMIT 5
  `).all(userId) as RecentActivityRow[];

  const weekFrom = shiftDate(localDate, -6);
  const monthFrom = shiftDate(localDate, -29);

  const weekActivities = db.prepare(`
    SELECT COUNT(*) AS count,
           COALESCE(SUM(duration_minutes), 0) AS duration
    FROM activities
    WHERE user_id = ? AND activity_date >= ? AND activity_date <= ?
  `).get(userId, weekFrom, localDate) as {
    count: number;
    duration: number;
  };

  const monthActivities = db.prepare(`
    SELECT COUNT(*) AS count,
           COALESCE(SUM(duration_minutes), 0) AS duration
    FROM activities
    WHERE user_id = ? AND activity_date >= ? AND activity_date <= ?
  `).get(userId, monthFrom, localDate) as {
    count: number;
    duration: number;
  };

  const todayMeals = listMeals(userId, localDate);
  const todayMealItems = todayMeals.flatMap((meal) => meal.items);

  return {
    localDate,
    goals,
    today: {
      habits: {
        total: activeHabits.length,
        completed: todayCompleted,
      },
      activities: {
        count: todayActivities.count,
        durationMinutes: todayActivities.duration,
      },
      nutrition: {
        mealCount: todayMeals.length,
        itemCount: todayMealItems.length,
        caloriesKcal: aggregateNutritionField(todayMealItems, "caloriesKcal"),
        proteinG: aggregateNutritionField(todayMealItems, "proteinG"),
        carbohydratesG: aggregateNutritionField(todayMealItems, "carbohydratesG"),
        fatG: aggregateNutritionField(todayMealItems, "fatG"),
      },
    },
    week: {
      activityCount: weekActivities.count,
      durationMinutes: weekActivities.duration,
    },
    month: {
      activityCount: monthActivities.count,
      durationMinutes: monthActivities.duration,
    },
    activeHabits,
    recentActivities: recentActivities.map((row) => ({
      id: row.id,
      activityCode: row.activity_code,
      durationMinutes: row.duration_minutes,
      activityDate: row.activity_date,
      createdAt: row.created_at,
    })),
  };
}

export function getHabitTrend(
  userId: number,
  from: string,
  to: string,
) {
  const db = getDatabase();
  const dates: string[] = [];
  for (let date = from; date <= to; date = shiftDate(date, 1)) {
    dates.push(date);
  }

  const completions = db.prepare(`
    SELECT completion_date, COUNT(*) AS completed
    FROM habit_completions
    WHERE user_id = ? AND completion_date >= ? AND completion_date <= ?
    GROUP BY completion_date
    ORDER BY completion_date
  `).all(userId, from, to) as Array<{
    completion_date: string;
    completed: number;
  }>;
  const completionMap = new Map(
    completions.map((row) => [row.completion_date, row.completed]),
  );

  return dates.map((date) => ({
    date,
    completed: completionMap.get(date) ?? 0,
  }));
}
