export interface OnboardingProfile {
  preferredName: string
  timezone: string
}

export interface OnboardingState {
  profile: OnboardingProfile
  goals: string[]
  activities: string[]
  lifestyle: string[]
  currentStep: number
  completed: boolean
  completedAt: string | null
}

export interface OnboardingResponse {
  onboarding: OnboardingState
}

export interface OnboardingErrorResponse {
  error?: string
  details?: Record<string, string>
}
