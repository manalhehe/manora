import type {
  OnboardingErrorResponse,
  OnboardingResponse,
  OnboardingState,
} from '../types/onboarding'

export class OnboardingApiError extends Error {
  public readonly status: number
  public readonly details?: Record<string, string>

  constructor(
    message: string,
    status: number,
    details?: Record<string, string>,
  ) {
    super(message)
    this.name = 'OnboardingApiError'
    this.status = status
    this.details = details
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isOnboarding(value: unknown): value is OnboardingState {
  if (!isRecord(value) || !isRecord(value.profile)) return false
  return (
    typeof value.profile.preferredName === 'string' &&
    typeof value.profile.timezone === 'string' &&
    Array.isArray(value.goals) &&
    Array.isArray(value.activities) &&
    Array.isArray(value.lifestyle) &&
    typeof value.currentStep === 'number' &&
    typeof value.completed === 'boolean' &&
    (typeof value.completedAt === 'string' || value.completedAt === null)
  )
}

function parseOnboardingResponse(value: unknown): OnboardingResponse {
  if (!isRecord(value) || !isOnboarding(value.onboarding)) {
    throw new OnboardingApiError(
      'MANORA returned an invalid onboarding response.',
      502,
    )
  }
  return { onboarding: value.onboarding }
}

function parseErrorResponse(value: unknown): OnboardingErrorResponse {
  if (!isRecord(value)) return {}
  const details = isRecord(value.details)
    ? Object.fromEntries(
        Object.entries(value.details).filter(
          (entry): entry is [string, string] => typeof entry[1] === 'string',
        ),
      )
    : undefined
  return {
    error: typeof value.error === 'string' ? value.error : undefined,
    details,
  }
}

async function request(
  path: string,
  init?: RequestInit,
): Promise<OnboardingResponse> {
  let response: Response
  try {
    response = await fetch(`/api/onboarding${path}`, {
      ...init,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...init?.headers,
      },
    })
  } catch {
    throw new OnboardingApiError(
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
    const errorBody = parseErrorResponse(body)
    throw new OnboardingApiError(
      errorBody.error ??
        (response.status >= 500
          ? 'Could not reach the MANORA server. Please try again.'
          : 'Something went wrong. Please try again.'),
      response.status,
      errorBody.details,
    )
  }

  if (body === null) {
    throw new OnboardingApiError(
      'MANORA returned an invalid onboarding response.',
      502,
    )
  }

  return parseOnboardingResponse(body)
}

export function getOnboarding(): Promise<OnboardingResponse> {
  return request('')
}

export function saveProfile(
  preferredName: string,
  timezone: string,
): Promise<OnboardingResponse> {
  return request('/profile', {
    method: 'PUT',
    body: JSON.stringify({ preferredName, timezone }),
  })
}

export function saveGoals(
  goals: string[],
): Promise<OnboardingResponse> {
  return request('/goals', {
    method: 'PUT',
    body: JSON.stringify({ goals }),
  })
}

export function saveActivities(
  activities: string[],
): Promise<OnboardingResponse> {
  return request('/activities', {
    method: 'PUT',
    body: JSON.stringify({ activities }),
  })
}

export function saveLifestyle(
  lifestyle: string[],
): Promise<OnboardingResponse> {
  return request('/lifestyle', {
    method: 'PUT',
    body: JSON.stringify({ lifestyle }),
  })
}

export function completeOnboarding(): Promise<OnboardingResponse> {
  return request('/complete', { method: 'POST', body: '{}' })
}
