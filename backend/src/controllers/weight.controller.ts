import type { Request, Response } from "express";
import { getConfig } from "../config/env";
import { ApiError } from "../errors/api-error";
import { getTodayForUser } from "../models/habits.model";
import {
  DuplicateWeightDateError,
  createWeightMeasurement,
  deleteWeightMeasurement,
  getWeightStats,
  listWeightMeasurements,
  updateWeightMeasurement,
} from "../models/weight.model";
import { getLocalDate, isStrictDate } from "../utils/date";

const MAX_NOTE_LENGTH = 500;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getUserId(request: Request): number {
  if (typeof request.authUserId !== "number") {
    throw new ApiError(401, "Authentication required.");
  }
  return request.authUserId;
}

function getMeasurementId(request: Request): number {
  const id = Number(request.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new ApiError(400, "Invalid weight measurement.");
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

function validateWeightKg(value: unknown, details: Record<string, string>): number | undefined {
  const { weightMinKg, weightMaxKg } = getConfig();
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < weightMinKg ||
    value > weightMaxKg
  ) {
    details.weightKg = `Enter a weight between ${weightMinKg} and ${weightMaxKg} kg.`;
    return undefined;
  }
  return value;
}

function validateMeasuredOn(
  value: unknown,
  userId: number,
  details: Record<string, string>,
): string | undefined {
  if (!isStrictDate(value)) {
    details.measuredOn = "Use a valid date in YYYY-MM-DD format.";
    return undefined;
  }
  const today = getEffectiveToday(userId);
  if (value > today) {
    details.measuredOn = "Measurement date cannot be in the future.";
    return undefined;
  }
  return value;
}

function validateNote(
  value: unknown,
  details: Record<string, string>,
): string | null | undefined {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== "string") {
    details.note = `Note must be text up to ${MAX_NOTE_LENGTH} characters.`;
    return undefined;
  }
  const trimmed = value.trim();
  if (trimmed.length > MAX_NOTE_LENGTH) {
    details.note = `Note must be at most ${MAX_NOTE_LENGTH} characters.`;
    return undefined;
  }
  return trimmed.length > 0 ? trimmed : null;
}

export function listWeightHandler(request: Request, response: Response): void {
  const userId = getUserId(request);
  const rawFrom = request.query.from;
  const rawTo = request.query.to;
  const rawOrder = request.query.order;

  if (
    (rawFrom !== undefined && typeof rawFrom !== "string") ||
    (rawTo !== undefined && typeof rawTo !== "string") ||
    (rawOrder !== undefined && typeof rawOrder !== "string")
  ) {
    throw new ApiError(400, "Use valid query parameters.");
  }

  const from = typeof rawFrom === "string" ? rawFrom : undefined;
  const to = typeof rawTo === "string" ? rawTo : undefined;
  const order = rawOrder === undefined ? "desc" : rawOrder;

  if (
    (from !== undefined && !isStrictDate(from)) ||
    (to !== undefined && !isStrictDate(to))
  ) {
    throw new ApiError(400, "Use valid YYYY-MM-DD date ranges.");
  }
  if (from && to && from > to) {
    throw new ApiError(400, "The start date must be on or before the end date.");
  }
  if (order !== "asc" && order !== "desc") {
    throw new ApiError(400, "Order must be 'asc' or 'desc'.");
  }

  response.status(200).json({
    measurements: listWeightMeasurements(userId, { from, to, order }),
    stats: getWeightStats(userId),
  });
}

export function getLatestWeightHandler(
  request: Request,
  response: Response,
): void {
  const userId = getUserId(request);
  const stats = getWeightStats(userId);
  response.status(200).json({
    latest: stats.latest,
    stats,
  });
}

export function createWeightHandler(
  request: Request,
  response: Response,
): void {
  const userId = getUserId(request);
  const body = isRecord(request.body) ? request.body : {};
  const details: Record<string, string> = {};

  const weightKg = validateWeightKg(body.weightKg, details);
  const measuredOn = validateMeasuredOn(body.measuredOn, userId, details);
  const note = validateNote(body.note, details);

  if (Object.keys(details).length > 0) {
    throw new ApiError(400, "Please correct the highlighted fields.", details);
  }

  try {
    const measurement = createWeightMeasurement(userId, {
      weightKg: weightKg!,
      measuredOn: measuredOn!,
      note: note ?? null,
    });
    response.status(201).json({
      measurement,
      stats: getWeightStats(userId),
    });
  } catch (error) {
    if (error instanceof DuplicateWeightDateError) {
      throw new ApiError(409, error.message, {
        measuredOn: "Update the existing entry or choose another date.",
      });
    }
    throw error;
  }
}

export function updateWeightHandler(
  request: Request,
  response: Response,
): void {
  const userId = getUserId(request);
  const measurementId = getMeasurementId(request);
  const body = isRecord(request.body) ? request.body : {};
  const details: Record<string, string> = {};
  const updates: {
    weightKg?: number;
    measuredOn?: string;
    note?: string | null;
  } = {};

  if ("weightKg" in body) {
    updates.weightKg = validateWeightKg(body.weightKg, details);
  }
  if ("measuredOn" in body) {
    updates.measuredOn = validateMeasuredOn(body.measuredOn, userId, details);
  }
  if ("note" in body) {
    updates.note = validateNote(body.note, details);
  }

  if (Object.keys(details).length > 0) {
    throw new ApiError(400, "Please correct the highlighted fields.", details);
  }
  if (Object.keys(updates).length === 0) {
    throw new ApiError(
      400,
      "Provide at least one weight measurement field to update.",
    );
  }

  try {
    const measurement = updateWeightMeasurement(userId, measurementId, updates);
    if (!measurement) {
      throw new ApiError(404, "Weight measurement not found.");
    }
    response.status(200).json({
      measurement,
      stats: getWeightStats(userId),
    });
  } catch (error) {
    if (error instanceof DuplicateWeightDateError) {
      throw new ApiError(409, error.message, {
        measuredOn: "Update the existing entry or choose another date.",
      });
    }
    throw error;
  }
}

export function deleteWeightHandler(
  request: Request,
  response: Response,
): void {
  const userId = getUserId(request);
  const measurementId = getMeasurementId(request);
  if (!deleteWeightMeasurement(userId, measurementId)) {
    throw new ApiError(404, "Weight measurement not found.");
  }
  response.status(204).end();
}
