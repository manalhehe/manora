import type { DashboardHabit } from '../types/dashboard'

export class HabitsApiError extends Error {
  public readonly status: number
  public readonly details?: Record<string, string>

  constructor(
    message: string,
    status: number,
    details?: Record<string, string>,
  ) {
    super(message)
    this.name = 'HabitsApiError'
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
    response = await fetch(`/api/habits${path}`, {
      ...init,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...init?.headers,
      },
    })
  } catch {
    throw new HabitsApiError(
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
    throw new HabitsApiError(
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
    throw new HabitsApiError(
      'MANORA returned an invalid habits response.',
      502,
    )
  }

  return body as T
}

export function listHabits(includeArchived = false): Promise<{
  localDate: string
  habits: DashboardHabit[]
}> {
  return request(includeArchived ? '?includeArchived=true' : '')
}

export function createHabit(name: string): Promise<{
  localDate: string
  habit: DashboardHabit
}> {
  return request('', {
    method: 'POST',
    body: JSON.stringify({ name }),
  })
}

export function updateHabit(
  id: number,
  name: string,
): Promise<{ habit: DashboardHabit }> {
  return request(`/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ name }),
  })
}

export function archiveHabit(
  id: number,
): Promise<{ habit: DashboardHabit }> {
  return request(`/${id}`, { method: 'DELETE' })
}

export function completeHabit(
  id: number,
  completionDate: string,
): Promise<{ localDate: string; habit: DashboardHabit }> {
  return request(`/${id}/completions`, {
    method: 'PUT',
    body: JSON.stringify({ completionDate }),
  })
}

export function incompleteHabit(
  id: number,
  completionDate: string,
): Promise<{ localDate: string; habit: DashboardHabit }> {
  return request(`/${id}/completions/${completionDate}`, {
    method: 'DELETE',
  })
}
