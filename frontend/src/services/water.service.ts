import type {
  CreateWaterEntryInput,
  UpdateWaterEntryInput,
  UpdateWaterSettingsInput,
  WaterDayResponse,
  WaterEntryMutationResponse,
  WaterHistoryResponse,
  WaterSettingsResponse,
} from '../types/water'

export class WaterApiError extends Error {
  public readonly status: number
  public readonly details?: Record<string, string>

  constructor(
    message: string,
    status: number,
    details?: Record<string, string>,
  ) {
    super(message)
    this.name = 'WaterApiError'
    this.status = status
    this.details = details
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api/water${path}`, {
      ...init,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...init?.headers,
      },
    })
  } catch {
    throw new WaterApiError(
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
    throw new WaterApiError(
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
    throw new WaterApiError(
      'MANORA returned an invalid water tracking response.',
      502,
    )
  }

  return body as T
}

export function getWaterDay(date?: string): Promise<WaterDayResponse> {
  const query = date ? `?date=${encodeURIComponent(date)}` : ''
  return request(query)
}

export function getWaterHistory(options?: {
  from?: string
  to?: string
}): Promise<WaterHistoryResponse> {
  const params = new URLSearchParams()
  if (options?.from) params.set('from', options.from)
  if (options?.to) params.set('to', options.to)
  const query = params.size > 0 ? `?${params.toString()}` : ''
  return request(`/history${query}`)
}

export function getWaterSettings(): Promise<WaterSettingsResponse> {
  return request('/settings')
}

export function updateWaterSettings(
  input: UpdateWaterSettingsInput,
): Promise<WaterSettingsResponse> {
  return request('/settings', {
    method: 'PUT',
    body: JSON.stringify(input),
  })
}

export function createWaterEntry(
  input: CreateWaterEntryInput,
): Promise<WaterEntryMutationResponse> {
  return request('', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export function updateWaterEntry(
  id: number,
  input: UpdateWaterEntryInput,
): Promise<WaterEntryMutationResponse> {
  return request(`/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  })
}

export function deleteWaterEntry(id: number): Promise<void> {
  return request(`/${id}`, { method: 'DELETE' })
}
