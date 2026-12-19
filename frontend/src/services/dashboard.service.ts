import type {
  DashboardSummary,
  HabitTrendPoint,
} from '../types/dashboard'

export class DashboardApiError extends Error {
  public readonly status: number
  public readonly details?: Record<string, string>

  constructor(
    message: string,
    status: number,
    details?: Record<string, string>,
  ) {
    super(message)
    this.name = 'DashboardApiError'
    this.status = status
    this.details = details
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function request<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api/dashboard${path}`, {
      ...init,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...init?.headers,
      },
    })
  } catch {
    throw new DashboardApiError(
      'Could not connect to MANORA. Please try again.',
      0,
    )
  }
  let body: unknown = null
  const text = await response.text()
  if (text.trim().length > 0) {
    try {
      body = JSON.parse(text)
    } catch {
      body = null
    }
  }

  if (!response.ok) {
    const record = isRecord(body) ? body : {}
    const details = isRecord(record.details)
      ? Object.fromEntries(
          Object.entries(record.details).filter(
            (entry): entry is [string, string] =>
              typeof entry[1] === 'string',
          ),
        )
      : undefined
    throw new DashboardApiError(
      typeof record.error === 'string'
        ? record.error
        : response.status >= 500
          ? 'Could not reach the MANORA server. Please try again.'
          : 'Something went wrong. Please try again.',
      response.status,
      details,
    )
  }

  if (body === null) {
    throw new DashboardApiError(
      'MANORA returned an invalid dashboard response.',
      502,
    )
  }

  return body as T
}

export function getDashboardSummary(): Promise<{
  dashboard: DashboardSummary
}> {
  return request('/summary')
}

export function getHabitProgress(
  from: string,
  to: string,
): Promise<{ habitTrend: HabitTrendPoint[] }> {
  return request(`/progress?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`)
}
