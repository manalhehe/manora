import type { DashboardActivity } from '../types/dashboard'

export class ActivitiesApiError extends Error {
  public readonly status: number
  public readonly details?: Record<string, string>

  constructor(
    message: string,
    status: number,
    details?: Record<string, string>,
  ) {
    super(message)
    this.name = 'ActivitiesApiError'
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
    response = await fetch(`/api/activities${path}`, {
      ...init,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...init?.headers,
      },
    })
  } catch {
    throw new ActivitiesApiError(
      'Could not connect to MANORA. Please try again.',
      0,
    )
  }
  if (response.status === 204) return undefined as T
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
    throw new ActivitiesApiError(
      typeof record.error === 'string'
        ? record.error
        : response.status >= 500
          ? 'Could not reach the MANORA server. Please try again.'
          : 'Something went wrong. Please try again.',
      response.status,
      isRecord(record.details)
        ? (record.details as Record<string, string>)
        : undefined,
    )
  }

  if (body === null) {
    throw new ActivitiesApiError(
      'MANORA returned an invalid activities response.',
      502,
    )
  }

  return body as T
}

export function listActivities(
  from?: string,
  to?: string,
): Promise<{ activities: DashboardActivity[] }> {
  const params = new URLSearchParams()
  if (from) params.set('from', from)
  if (to) params.set('to', to)
  const query = params.size > 0 ? `?${params.toString()}` : ''
  return request(query)
}

export function createActivity(input: {
  activityCode: string
  durationMinutes: number
  activityDate: string
}): Promise<{ activity: DashboardActivity }> {
  return request('', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export function updateActivity(
  id: number,
  input: Partial<{
    activityCode: string
    durationMinutes: number
    activityDate: string
  }>,
): Promise<{ activity: DashboardActivity }> {
  return request(`/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  })
}

export function deleteActivity(id: number): Promise<void> {
  return request(`/${id}`, { method: 'DELETE' })
}
