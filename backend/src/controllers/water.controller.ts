import type { Request, Response } from "express";
import { getConfig } from "../config/env";
import { ApiError } from "../errors/api-error";
import { getTodayForUser } from "../models/habits.model";
import {
  createWaterEntry,
  deleteWaterEntry,
  getWaterDailySummary,
  getWaterSettings,
  listWaterEntriesForDate,
  listWaterHistory,
  updateWaterEntry,
  upsertWaterSettings,
  type WaterUnit,
} from "../models/water.model";
import { getLocalDate, isStrictDate } from "../utils/date";

const ML_PER_US_FL_OZ = 29.5735295625;
const MAX_HISTORY_RANGE_DAYS = 366;
const TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const REQUEST_ID_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getUserId(request: Request): number {
  if (typeof request.authUserId !== "number") {
    throw new ApiError(401, "Authentication required.");
  }
  return request.authUserId;
}

function getEntryId(request: Request): number {
  const id = Number(request.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new ApiError(400, "Invalid water entry.");
  }
  return id;
}

function getEffectiveToday(userId: number): string {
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
      return getLocalDate("UTC");
    }
    throw error;
  }
}

function parseUnit(
  value: unknown,
  field: string,
  details: Record<string, string>,
  fallback: WaterUnit = "ml",
): WaterUnit | undefined {
  if (value === undefined) return fallback;
  if (value === "ml" || value === "oz") return value;
  details[field] = "Choose either 'ml' or 'oz'.";
  return undefined;
}

function convertToMl(amount: number, unit: WaterUnit): number {
  return unit === "oz" ? Math.round(amount * ML_PER_US_FL_OZ) : Math.round(amount);
}

function validateAmountMl(
  value: unknown,
  unit: WaterUnit,
  field: string,
  minMl: number,
  maxMl: number,
  details: Record<string, string>,
): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    details[field] = `Enter a positive amount (${minMl}–${maxMl} ml).`;
    return undefined;
  }
  const amountMl = convertToMl(value, unit);
  if (!Number.isInteger(amountMl) || amountMl < minMl || amountMl > maxMl) {
    details[field] = `Enter an amount between ${minMl} and ${maxMl} ml.`;
    return undefined;
  }
  return amountMl;
}

function validateDate(
  value: unknown,
  userId: number,
  field: string,
  details: Record<string, string>,
): string | undefined {
  if (!isStrictDate(value)) {
    details[field] = "Use a valid date in YYYY-MM-DD format.";
    return undefined;
  }
  if (value > getEffectiveToday(userId)) {
    details[field] = "Date cannot be in the future.";
    return undefined;
  }
  return value;
}

function validateOptionalTime(
  value: unknown,
  field: string,
  details: Record<string, string>,
): string | null | undefined {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") {
    details[field] = "Use HH:MM 24-hour format.";
    return undefined;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) return null;
  if (!TIME_PATTERN.test(trimmed)) {
    details[field] = "Use HH:MM 24-hour format.";
    return undefined;
  }
  return trimmed;
}

function validateClientRequestId(
  value: unknown,
  details: Record<string, string>,
): string | null | undefined {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string" || !REQUEST_ID_PATTERN.test(value.trim())) {
    details.clientRequestId =
      "Use 8 to 64 letters, numbers, hyphens, or underscores.";
    return undefined;
  }
  return value.trim();
}

function daysBetweenInclusive(from: string, to: string): number {
  const start = new Date(`${from}T00:00:00Z`).getTime();
  const end = new Date(`${to}T00:00:00Z`).getTime();
  return Math.floor((end - start) / (24 * 60 * 60 * 1000)) + 1;
}

function shiftDate(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const shifted = new Date(0);
  shifted.setUTCFullYear(year, month - 1, day + days);
  return shifted.toISOString().slice(0, 10);
}

export function getWaterDayHandler(request: Request, response: Response): void {
  const userId = getUserId(request);
  const rawDate = request.query.date;
  let date: string;

  if (rawDate === undefined) {
    date = getEffectiveToday(userId);
  } else if (typeof rawDate !== "string" || !isStrictDate(rawDate)) {
    throw new ApiError(400, "Please correct the highlighted fields.", {
      date: "Use a valid date in YYYY-MM-DD format.",
    });
  } else {
    date = rawDate;
  }

  response.status(200).json({
    date,
    entries: listWaterEntriesForDate(userId, date),
    summary: getWaterDailySummary(userId, date),
    settings: getWaterSettings(userId),
  });
}

export function getWaterHistoryHandler(
  request: Request,
  response: Response,
): void {
  const userId = getUserId(request);
  const today = getEffectiveToday(userId);
  const rawFrom = request.query.from;
  const rawTo = request.query.to;

  if (
    (rawFrom !== undefined && typeof rawFrom !== "string") ||
    (rawTo !== undefined && typeof rawTo !== "string")
  ) {
    throw new ApiError(400, "Use valid YYYY-MM-DD date ranges.");
  }

  const to = typeof rawTo === "string" ? rawTo : today;
  const from = typeof rawFrom === "string" ? rawFrom : shiftDate(to, -6);

  if (!isStrictDate(from) || !isStrictDate(to)) {
    throw new ApiError(400, "Use valid YYYY-MM-DD date ranges.");
  }
  if (from > to) {
    throw new ApiError(400, "The start date must be on or before the end date.");
  }
  if (daysBetweenInclusive(from, to) > MAX_HISTORY_RANGE_DAYS) {
    throw new ApiError(
      400,
      `Date range cannot exceed ${MAX_HISTORY_RANGE_DAYS} days.`,
    );
  }

  response.status(200).json({
    from,
    to,
    days: listWaterHistory(userId, from, to),
    settings: getWaterSettings(userId),
  });
}

export function getWaterSettingsHandler(
  request: Request,
  response: Response,
): void {
  const userId = getUserId(request);
  response.status(200).json({
    settings: getWaterSettings(userId),
  });
}

export function updateWaterSettingsHandler(
  request: Request,
  response: Response,
): void {
  const userId = getUserId(request);
  const { waterMinGoalMl, waterMaxGoalMl } = getConfig();
  const body = isRecord(request.body) ? request.body : {};
  const details: Record<string, string> = {};
  const current = getWaterSettings(userId);

  const updates: {
    dailyGoalMl?: number;
    preferredUnit?: WaterUnit;
    remindersEnabled?: boolean;
    reminderIntervalMinutes?: number;
    reminderStartTime?: string;
    reminderEndTime?: string;
  } = {};

  if ("preferredUnit" in body) {
    const unit = parseUnit(body.preferredUnit, "preferredUnit", details);
    if (unit) updates.preferredUnit = unit;
  }

  const goalUnit =
    "goalUnit" in body
      ? parseUnit(body.goalUnit, "goalUnit", details, current.preferredUnit)
      : updates.preferredUnit ?? current.preferredUnit;

  if ("dailyGoalMl" in body) {
    const goalMl = validateAmountMl(
      body.dailyGoalMl,
      "ml",
      "dailyGoalMl",
      waterMinGoalMl,
      waterMaxGoalMl,
      details,
    );
    if (goalMl !== undefined) updates.dailyGoalMl = goalMl;
  } else if ("dailyGoal" in body && goalUnit) {
    const goalMl = validateAmountMl(
      body.dailyGoal,
      goalUnit,
      "dailyGoal",
      waterMinGoalMl,
      waterMaxGoalMl,
      details,
    );
    if (goalMl !== undefined) updates.dailyGoalMl = goalMl;
  }

  if ("remindersEnabled" in body) {
    if (typeof body.remindersEnabled !== "boolean") {
      details.remindersEnabled = "Choose true or false.";
    } else {
      updates.remindersEnabled = body.remindersEnabled;
    }
  }

  if ("reminderIntervalMinutes" in body) {
    const interval = body.reminderIntervalMinutes;
    if (
      typeof interval !== "number" ||
      !Number.isInteger(interval) ||
      interval < 30 ||
      interval > 480
    ) {
      details.reminderIntervalMinutes =
        "Enter an interval between 30 and 480 minutes.";
    } else {
      updates.reminderIntervalMinutes = interval;
    }
  }

  if ("reminderStartTime" in body) {
    if (
      typeof body.reminderStartTime !== "string" ||
      !TIME_PATTERN.test(body.reminderStartTime.trim())
    ) {
      details.reminderStartTime = "Use HH:MM 24-hour format.";
    } else {
      updates.reminderStartTime = body.reminderStartTime.trim();
    }
  }

  if ("reminderEndTime" in body) {
    if (
      typeof body.reminderEndTime !== "string" ||
      !TIME_PATTERN.test(body.reminderEndTime.trim())
    ) {
      details.reminderEndTime = "Use HH:MM 24-hour format.";
    } else {
      updates.reminderEndTime = body.reminderEndTime.trim();
    }
  }

  const effectiveStart = updates.reminderStartTime ?? current.reminderStartTime;
  const effectiveEnd = updates.reminderEndTime ?? current.reminderEndTime;
  if (!details.reminderStartTime && !details.reminderEndTime && effectiveStart >= effectiveEnd) {
    details.reminderEndTime = "End time must be after start time.";
  }

  if (Object.keys(details).length > 0) {
    throw new ApiError(400, "Please correct the highlighted fields.", details);
  }
  if (Object.keys(updates).length === 0) {
    throw new ApiError(400, "Provide at least one water setting to update.");
  }

  response.status(200).json({
    settings: upsertWaterSettings(userId, updates),
  });
}

export function createWaterEntryHandler(
  request: Request,
  response: Response,
): void {
  const userId = getUserId(request);
  const { waterMinEntryMl, waterMaxEntryMl } = getConfig();
  const body = isRecord(request.body) ? request.body : {};
  const details: Record<string, string> = {};

  const unit = parseUnit(body.unit, "unit", details, "ml");
  const amountMl = unit
    ? validateAmountMl(
        body.amount,
        unit,
        "amount",
        waterMinEntryMl,
        waterMaxEntryMl,
        details,
      )
    : undefined;
  const consumedOn = validateDate(
    body.consumedOn,
    userId,
    "consumedOn",
    details,
  );
  const consumedTime = validateOptionalTime(
    body.consumedTime,
    "consumedTime",
    details,
  );
  const clientRequestId = validateClientRequestId(
    body.clientRequestId,
    details,
  );

  if (Object.keys(details).length > 0) {
    throw new ApiError(400, "Please correct the highlighted fields.", details);
  }

  const { entry, deduplicated } = createWaterEntry(userId, {
    amountMl: amountMl!,
    consumedOn: consumedOn!,
    consumedTime: consumedTime ?? null,
    clientRequestId: clientRequestId ?? null,
  });

  response.status(deduplicated ? 200 : 201).json({
    entry,
    summary: getWaterDailySummary(userId, entry.consumedOn),
    deduplicated,
  });
}

export function updateWaterEntryHandler(
  request: Request,
  response: Response,
): void {
  const userId = getUserId(request);
  const entryId = getEntryId(request);
  const { waterMinEntryMl, waterMaxEntryMl } = getConfig();
  const body = isRecord(request.body) ? request.body : {};
  const details: Record<string, string> = {};
  const updates: {
    amountMl?: number;
    consumedOn?: string;
    consumedTime?: string | null;
  } = {};

  const unit = parseUnit(body.unit, "unit", details, "ml");
  if ("amount" in body && unit) {
    updates.amountMl = validateAmountMl(
      body.amount,
      unit,
      "amount",
      waterMinEntryMl,
      waterMaxEntryMl,
      details,
    );
  }
  if ("consumedOn" in body) {
    updates.consumedOn = validateDate(
      body.consumedOn,
      userId,
      "consumedOn",
      details,
    );
  }
  if ("consumedTime" in body) {
    updates.consumedTime = validateOptionalTime(
      body.consumedTime,
      "consumedTime",
      details,
    );
  }

  if (Object.keys(details).length > 0) {
    throw new ApiError(400, "Please correct the highlighted fields.", details);
  }
  if (Object.keys(updates).length === 0) {
    throw new ApiError(400, "Provide at least one water entry field to update.");
  }

  const entry = updateWaterEntry(userId, entryId, updates);
  if (!entry) {
    throw new ApiError(404, "Water entry not found.");
  }

  response.status(200).json({
    entry,
    summary: getWaterDailySummary(userId, entry.consumedOn),
  });
}

export function deleteWaterEntryHandler(
  request: Request,
  response: Response,
): void {
  const userId = getUserId(request);
  const entryId = getEntryId(request);
  const deleted = deleteWaterEntry(userId, entryId);
  if (!deleted) {
    throw new ApiError(404, "Water entry not found.");
  }
  response.status(204).end();
}
