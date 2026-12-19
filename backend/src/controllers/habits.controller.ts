import type { Request, Response } from "express";
import { ApiError } from "../errors/api-error";
import {
  archiveHabit,
  createHabit,
  getHabits,
  getTodayForUser,
  removeHabitCompletion,
  setHabitCompletion,
  updateHabitName,
} from "../models/habits.model";
import { isStrictDate } from "../utils/date";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getUserId(request: Request): number {
  if (typeof request.authUserId !== "number") {
    throw new ApiError(401, "Authentication required.");
  }
  return request.authUserId;
}

function getLocalDateForUser(userId: number): string {
  try {
    return getTodayForUser(userId);
  } catch (error) {
    if (
      !(error instanceof Error) ||
      ![
        "A timezone is required for dashboard date handling.",
        "The user's timezone is invalid.",
      ].includes(error.message)
    ) {
      throw error;
    }
    throw new ApiError(
      400,
      error.message,
    );
  }
}

function getOptionalLocalDateForUser(userId: number): string | undefined {
  try {
    return getTodayForUser(userId);
  } catch (error) {
    if (
      error instanceof Error &&
      [
        "A timezone is required for dashboard date handling.",
        "The user's timezone is invalid.",
      ].includes(error.message)
    ) {
      return undefined;
    }
    throw error;
  }
}

function getHabitId(request: Request): number {
  const habitId = Number(request.params.habitId);
  if (!Number.isSafeInteger(habitId) || habitId < 1) {
    throw new ApiError(400, "Invalid habit.");
  }
  return habitId;
}

function validateName(value: unknown): string {
  if (typeof value !== "string") {
    throw new ApiError(400, "Please correct the highlighted fields.", {
      name: "Enter a habit name.",
    });
  }
  const name = value.trim();
  if (name.length < 2 || name.length > 100) {
    throw new ApiError(400, "Please correct the highlighted fields.", {
      name: "Enter a habit name between 2 and 100 characters.",
    });
  }
  return name;
}

export function listHabits(request: Request, response: Response): void {
  const userId = getUserId(request);
  const localDate = getLocalDateForUser(userId);
  const includeArchived =
    request.query.includeArchived === "true";
  response.status(200).json({
    localDate,
    habits: getHabits(userId, localDate, includeArchived),
  });
}

export function createHabitHandler(
  request: Request,
  response: Response,
): void {
  const userId = getUserId(request);
  const body = isRecord(request.body) ? request.body : {};
  const name = validateName(body.name);
  const localDate = getLocalDateForUser(userId);
  let habit;
  try {
    habit = createHabit(userId, name);
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes("UNIQUE constraint failed")
    ) {
      throw new ApiError(409, "A habit with this name already exists.");
    }
    throw error;
  }
  if (!habit) {
    throw new ApiError(409, "A habit with this name already exists.");
  }
  response.status(201).json({ localDate, habit });
}

export function updateHabit(
  request: Request,
  response: Response,
): void {
  const userId = getUserId(request);
  const habitId = getHabitId(request);
  const body = isRecord(request.body) ? request.body : {};
  if (!Object.prototype.hasOwnProperty.call(body, "name")) {
    throw new ApiError(400, "Please correct the highlighted fields.", {
      name: "Enter a habit name.",
    });
  }
  const localDate = getOptionalLocalDateForUser(userId);
  let habit;
  try {
    habit = updateHabitName(
      userId,
      habitId,
      validateName(body.name),
      localDate,
    );
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes("UNIQUE constraint failed")
    ) {
      throw new ApiError(409, "A habit with this name already exists.");
    }
    throw error;
  }
  if (!habit) {
    throw new ApiError(404, "Habit not found.");
  }
  response.status(200).json({ habit });
}

export function deleteHabit(
  request: Request,
  response: Response,
): void {
  const userId = getUserId(request);
  const localDate = getOptionalLocalDateForUser(userId);
  const habit = archiveHabit(userId, getHabitId(request), localDate);
  if (!habit) {
    throw new ApiError(404, "Habit not found.");
  }
  response.status(200).json({ habit });
}

export function completeHabit(
  request: Request,
  response: Response,
): void {
  const userId = getUserId(request);
  const habitId = getHabitId(request);
  const body = isRecord(request.body) ? request.body : {};
  if (!isStrictDate(body.completionDate)) {
    throw new ApiError(400, "Please correct the highlighted fields.", {
      completionDate: "Use a valid date in YYYY-MM-DD format.",
    });
  }
  const localDate = getLocalDateForUser(userId);
  if (body.completionDate > localDate) {
    throw new ApiError(400, "Please correct the highlighted fields.", {
      completionDate: "Completion date cannot be in the future.",
    });
  }
  const updated = setHabitCompletion(
    userId,
    habitId,
    body.completionDate,
  );
  if (!updated) {
    throw new ApiError(404, "Active habit not found.");
  }
  const habit = getHabits(userId, localDate, true)
    .find((item) => item.id === habitId);
  response.status(200).json({ localDate, habit });
}

export function incompleteHabit(
  request: Request,
  response: Response,
): void {
  const userId = getUserId(request);
  const habitId = getHabitId(request);
  const completionDate = request.params.date;
  if (!isStrictDate(completionDate)) {
    throw new ApiError(400, "Use a valid date in YYYY-MM-DD format.");
  }
  const localDate = getLocalDateForUser(userId);
  const found = removeHabitCompletion(
    userId,
    habitId,
    completionDate,
  );
  if (!found) {
    throw new ApiError(404, "Habit not found.");
  }
  response.status(200).json({
    localDate,
    habit: getHabits(userId, localDate, true)
      .find((item) => item.id === habitId),
  });
}
