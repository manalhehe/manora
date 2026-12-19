import { createContext } from 'react'
import type { UserProfile } from '../types/auth'
import type { OnboardingState } from '../types/onboarding'

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated' | 'error'

export interface AuthContextValue {
  status: AuthStatus
  user: UserProfile | null
  error: string | null
  onboarding: OnboardingState | null
  refresh: () => Promise<void>
  refreshOnboarding: () => Promise<void>
  signIn: (
    email: string,
    password: string,
    rememberMe: boolean,
  ) => Promise<OnboardingState>
  signUp: (fullName: string, email: string, password: string) => Promise<void>
  signOut: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)
