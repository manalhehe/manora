import type { Request, Response } from "express";
import { ApiError } from "../errors/api-error";
import {
  getDashboardSummary,
  getHabitTrend,
} from "../models/dashboard.model";
import { getTodayForUser } from "../models/habits.model";
import { isStrictDate } from "../utils/date";

const MAX_PROGRESS_RANGE_DAYS = 365;

function getUserId(request: Request): number {
  if (typeof request.authUserId !== "number") {
    throw new ApiError(401, "Authentication required.");
  }
  return request.authUserId;
}

export function dashboardSummary(
  request: Request,
  response: Response,
): void {
  const userId = getUserId(request);
  try {
    response.status(200).json({ dashboard: getDashboardSummary(userId) });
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

export function dashboardProgress(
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
    throw new ApiError(400, "Use a valid YYYY-MM-DD date range.");
  }
  const fromQuery = typeof rawFrom === "string" ? rawFrom : undefined;
  const toQuery = typeof rawTo === "string" ? rawTo : undefined;
  if ((fromQuery === undefined) !== (toQuery === undefined)) {
    throw new ApiError(400, "Provide both the start and end dates.");
  }
  let from = fromQuery;
  let to = toQuery;
  if (fromQuery === undefined && toQuery === undefined) {
    let localDate: string;
    try {
      localDate = getTodayForUser(userId);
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
    from = localDate.slice(0, 8) + "01";
    to = localDate;
  }
  if (!isStrictDate(from) || !isStrictDate(to) || from > to) {
    throw new ApiError(400, "Use a valid YYYY-MM-DD date range.");
  }
  const rangeDays =
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
    86_400_000;
  if (rangeDays > MAX_PROGRESS_RANGE_DAYS) {
    throw new ApiError(400, "Progress date ranges cannot exceed 366 days.");
  }
  response.status(200).json({
    habitTrend: getHabitTrend(userId, from, to),
  });
}
