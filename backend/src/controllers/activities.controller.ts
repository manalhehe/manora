import type { Request, Response } from "express";
import { ApiError } from "../errors/api-error";
import {
  createActivity,
  deleteActivity,
  listActivities,
  updateActivity,
} from "../models/activities.model";
import { getTodayForUser } from "../models/habits.model";
import { isStrictDate } from "../utils/date";

const ACTIVITY_CODES = new Set([
  "walking",
  "strength",
  "mobility",
  "yoga",
  "team_sport",
  "gentle_movement",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getUserId(request: Request): number {
  if (typeof request.authUserId !== "number") {
    throw new ApiError(401, "Authentication required.");
  }
  return request.authUserId;
}

function getActivityId(request: Request): number {
  const id = Number(request.params.activityId);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new ApiError(400, "Invalid activity.");
  }
  return id;
}

function validateActivityCode(value: unknown): string {
  if (typeof value !== "string" || !ACTIVITY_CODES.has(value)) {
    throw new ApiError(400, "Please correct the highlighted fields.", {
      activityCode: "Choose a supported activity type.",
    });
  }
  return value;
}

function validateDuration(value: unknown): number {
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < 1 ||
    value > 1440
  ) {
    throw new ApiError(400, "Please correct the highlighted fields.", {
      durationMinutes: "Enter a duration between 1 and 1440 minutes.",
    });
  }
  return value;
}

function validateDate(value: unknown, userId: number): string {
  if (!isStrictDate(value)) {
    throw new ApiError(400, "Please correct the highlighted fields.", {
      activityDate: "Use a valid date in YYYY-MM-DD format.",
    });
  }
  let localDate: string | undefined;
  try {
    localDate = getTodayForUser(userId);
  } catch (error) {
    if (
      !(
        error instanceof Error &&
        [
          "A timezone is required for dashboard date handling.",
          "The user's timezone is invalid.",
        ].includes(error.message)
      )
    ) {
      throw error;
    }
  }
  if (localDate && value > localDate) {
    throw new ApiError(400, "Please correct the highlighted fields.", {
      activityDate: "Activity date cannot be in the future.",
    });
  }
  return value;
}

export function listActivitiesHandler(
  request: Request,
  response: Response,
): void {
  const userId = getUserId(request);
  const rawFrom = request.query.from;
  const rawTo = request.query.to;
  if (
    (rawFrom !== undefined && typeof rawFrom !== "string") ||
    (rawTo !== undefined && typeof rawTo !== "string")
  ) {
    throw new ApiError(400, "Use valid YYYY-MM-DD date ranges.");
  }
  const from = typeof rawFrom === "string" ? rawFrom : undefined;
  const to = typeof rawTo === "string" ? rawTo : undefined;
  if (
    (from !== undefined && !isStrictDate(from)) ||
    (to !== undefined && !isStrictDate(to))
  ) {
    throw new ApiError(400, "Use valid YYYY-MM-DD date ranges.");
  }
  if (from && to && from > to) {
    throw new ApiError(400, "The start date must be before the end date.");
  }
  response.status(200).json({
    activities: listActivities(userId, from, to),
  });
}

export function createActivityHandler(
  request: Request,
  response: Response,
): void {
  const userId = getUserId(request);
  const body = isRecord(request.body) ? request.body : {};
  const activity = createActivity(
    userId,
    validateActivityCode(body.activityCode),
    validateDuration(body.durationMinutes),
    validateDate(body.activityDate, userId),
  );
  response.status(201).json({ activity });
}

export function updateActivityHandler(
  request: Request,
  response: Response,
): void {
  const userId = getUserId(request);
  const activityId = getActivityId(request);
  const body = isRecord(request.body) ? request.body : {};
  const updates: {
    activityCode?: string;
    durationMinutes?: number;
    activityDate?: string;
  } = {};
  if ("activityCode" in body) {
    updates.activityCode = validateActivityCode(body.activityCode);
  }
  if ("durationMinutes" in body) {
    updates.durationMinutes = validateDuration(body.durationMinutes);
  }
  if ("activityDate" in body) {
    updates.activityDate = validateDate(body.activityDate, userId);
  }
  if (Object.keys(updates).length === 0) {
    throw new ApiError(400, "Provide at least one activity field to update.");
  }
  const activity = updateActivity(userId, activityId, updates);
  if (!activity) {
    throw new ApiError(404, "Activity not found.");
  }
  response.status(200).json({ activity });
}

export function deleteActivityHandler(
  request: Request,
  response: Response,
): void {
  const userId = getUserId(request);
  const activityId = getActivityId(request);
  if (!deleteActivity(userId, activityId)) {
    throw new ApiError(404, "Activity not found.");
  }
  response.status(204).end();
}
