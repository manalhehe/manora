import type {
  CreateWeightInput,
  UpdateWeightInput,
  WeightHistoryResponse,
  WeightLatestResponse,
  WeightMutationResponse,
} from '../types/weight'

export class WeightApiError extends Error {
  public readonly status: number
  public readonly details?: Record<string, string>

  constructor(
    message: string,
    status: number,
    details?: Record<string, string>,
  ) {
    super(message)
    this.name = 'WeightApiError'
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
    response = await fetch(`/api/weight${path}`, {
      ...init,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...init?.headers,
      },
    })
  } catch {
    throw new WeightApiError(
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
    throw new WeightApiError(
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
    throw new WeightApiError(
      'MANORA returned an invalid weight response.',
      502,
    )
  }

  return body as T
}

export function listWeightMeasurements(options?: {
  from?: string
  to?: string
  order?: 'asc' | 'desc'
}): Promise<WeightHistoryResponse> {
  const params = new URLSearchParams()
  if (options?.from) params.set('from', options.from)
  if (options?.to) params.set('to', options.to)
  if (options?.order) params.set('order', options.order)
  const query = params.size > 0 ? `?${params.toString()}` : ''
  return request(query)
}

export function getLatestWeight(): Promise<WeightLatestResponse> {
  return request('/latest')
}

export function createWeightMeasurement(
  input: CreateWeightInput,
): Promise<WeightMutationResponse> {
  return request('', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export function updateWeightMeasurement(
  id: number,
  input: UpdateWeightInput,
): Promise<WeightMutationResponse> {
  return request(`/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  })
}

export function deleteWeightMeasurement(id: number): Promise<void> {
  return request(`/${id}`, { method: 'DELETE' })
}
