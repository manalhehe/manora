import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import type { ReactNode } from 'react'
import { AuthProvider } from './contexts/AuthContext'
import { useAuth } from './contexts/useAuth'
import ForgotPassword from './pages/ForgotPassword'
import LandingPage from './pages/LandingPage'
import Login from './pages/Login'
import Register from './pages/Register'
import Onboarding from './pages/Onboarding'
import Dashboard from './pages/Dashboard'
import DashboardGoals from './pages/DashboardGoals'
import DashboardHabits from './pages/DashboardHabits'
import DashboardActivities from './pages/DashboardActivities'
import DashboardNutrition from './pages/DashboardNutrition'
import DashboardWater from './pages/DashboardWater'
import DashboardWeight from './pages/DashboardWeight'
import DashboardProgress from './pages/DashboardProgress'

function LoadingState() {
  return (
    <main className="auth-loading" role="status">
      <span className="loading-mark" aria-hidden="true" />
      <span>Checking your MANORA session…</span>
    </main>
  )
}

function AuthErrorState() {
  const { error, refresh } = useAuth()

  return (
    <main className="auth-loading">
      <section className="auth-error-state">
        <h1>We couldn’t verify your session.</h1>
        <p>{error ?? 'Please check your connection and try again.'}</p>
        <button className="auth-submit" type="button" onClick={() => void refresh()}>
          Try again
        </button>
      </section>
    </main>
  )
}

function RequireAuth() {
  const { status, onboarding } = useAuth()
  const location = useLocation()

  if (status === 'loading') return <LoadingState />
  if (status === 'error') return <AuthErrorState />
  if (status === 'unauthenticated') {
    return <Navigate to="/login" replace state={{ from: location }} />
  }
  if (!onboarding) return <LoadingState />
  if (
    (location.pathname === '/welcome' ||
      location.pathname.startsWith('/dashboard')) &&
    !onboarding.completed
  ) {
    return <Navigate to="/onboarding" replace />
  }
  if (location.pathname === '/onboarding' && onboarding.completed) {
    return <Navigate to="/dashboard" replace />
  }
  if (location.pathname === '/onboarding') return <Onboarding />
  if (location.pathname === '/welcome') return <Navigate to="/dashboard" replace />
  if (location.pathname === '/dashboard') return <Dashboard />
  if (location.pathname === '/dashboard/goals') return <DashboardGoals />
  if (location.pathname === '/dashboard/habits') return <DashboardHabits />
  if (location.pathname === '/dashboard/activities') return <DashboardActivities />
  if (location.pathname === '/dashboard/nutrition') return <DashboardNutrition />
  if (location.pathname === '/dashboard/water') return <DashboardWater />
  if (location.pathname === '/dashboard/weight') return <DashboardWeight />
  if (location.pathname === '/dashboard/progress') return <DashboardProgress />
  return <Navigate to="/dashboard" replace />
}

function GuestOnly({ children }: { children: ReactNode }) {
  const { status, onboarding } = useAuth()

  if (status === 'loading') return <LoadingState />
  if (status === 'error') return <AuthErrorState />
  if (status === 'authenticated') {
    if (!onboarding) return <LoadingState />
    return (
      <Navigate
        to={onboarding.completed ? '/dashboard' : '/onboarding'}
        replace
      />
    )
  }
  return children
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<GuestOnly><Login /></GuestOnly>} />
      <Route path="/register" element={<GuestOnly><Register /></GuestOnly>} />
      <Route path="/forgot-password" element={<GuestOnly><ForgotPassword /></GuestOnly>} />
      <Route path="/welcome" element={<RequireAuth />} />
      <Route path="/onboarding" element={<RequireAuth />} />
      <Route path="/dashboard" element={<RequireAuth />} />
      <Route path="/dashboard/goals" element={<RequireAuth />} />
      <Route path="/dashboard/habits" element={<RequireAuth />} />
      <Route path="/dashboard/activities" element={<RequireAuth />} />
      <Route path="/dashboard/nutrition" element={<RequireAuth />} />
      <Route path="/dashboard/water" element={<RequireAuth />} />
      <Route path="/dashboard/weight" element={<RequireAuth />} />
      <Route path="/dashboard/progress" element={<RequireAuth />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
