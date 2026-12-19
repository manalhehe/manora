import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import * as authService from '../services/auth.service'
import { AuthApiError } from '../services/auth.service'
import type { UserProfile } from '../types/auth'
import type { OnboardingState } from '../types/onboarding'
import * as onboardingService from '../services/onboarding.service'
import { OnboardingApiError } from '../services/onboarding.service'
import { AuthContext, type AuthContextValue } from './auth-context'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthContextValue['status']>('loading')
  const [user, setUser] = useState<UserProfile | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [onboarding, setOnboarding] = useState<OnboardingState | null>(null)

  const refreshOnboarding = useCallback(async () => {
    const response = await onboardingService.getOnboarding()
    setOnboarding(response.onboarding)
  }, [])

  const handleSessionError = useCallback((requestError: unknown) => {
    setUser(null)
    setOnboarding(null)
    if (
      (requestError instanceof AuthApiError ||
        requestError instanceof OnboardingApiError) &&
      requestError.status === 401
    ) {
      setStatus('unauthenticated')
      return
    }
    setStatus('error')
    setError(
      requestError instanceof Error
        ? requestError.message
        : 'Could not verify your session. Please try again.',
    )
  }, [])

  const refresh = useCallback(async () => {
    setStatus('loading')
    setError(null)
    try {
      const [userResponse, onboardingResponse] = await Promise.all([
        authService.getCurrentUser(),
        onboardingService.getOnboarding(),
      ])
      setUser(userResponse.user)
      setOnboarding(onboardingResponse.onboarding)
      setStatus('authenticated')
    } catch (requestError) {
      handleSessionError(requestError)
    }
  }, [handleSessionError])

  useEffect(() => {
    let active = true
    void Promise.all([
      authService.getCurrentUser(),
      onboardingService.getOnboarding(),
    ]).then(
      ([userResponse, onboardingResponse]) => {
        if (!active) return
        setUser(userResponse.user)
        setOnboarding(onboardingResponse.onboarding)
        setStatus('authenticated')
      },
      (requestError: unknown) => {
        if (active) handleSessionError(requestError)
      },
    )
    return () => {
      active = false
    }
  }, [handleSessionError])

  const signIn = useCallback(
    async (email: string, password: string, rememberMe: boolean) => {
      const response = await authService.login(email, password, rememberMe)
      setUser(response.user)
      const onboardingResponse = await onboardingService.getOnboarding()
      setOnboarding(onboardingResponse.onboarding)
      setStatus('authenticated')
      setError(null)
      return onboardingResponse.onboarding
    },
    [],
  )

  const signUp = useCallback(
    async (fullName: string, email: string, password: string) => {
      const response = await authService.register(fullName, email, password)
      setUser(response.user)
      const onboardingResponse = await onboardingService.getOnboarding()
      setOnboarding(onboardingResponse.onboarding)
      setStatus('authenticated')
      setError(null)
    },
    [],
  )

  const signOut = useCallback(async () => {
    try {
      await authService.logout()
    } catch {
      // Clear local session state even if the network request fails.
    } finally {
      setUser(null)
      setOnboarding(null)
      setStatus('unauthenticated')
      setError(null)
    }
  }, [])

  const value = useMemo(
    () => ({
      status,
      user,
      error,
      onboarding,
      refresh,
      refreshOnboarding,
      signIn,
      signUp,
      signOut,
    }),
    [
      status,
      user,
      error,
      onboarding,
      refresh,
      refreshOnboarding,
      signIn,
      signUp,
      signOut,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
