import type { ReactNode } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../../contexts/useAuth'
import {
  ActivityIcon,
  BrandLeafIcon,
  ChartIcon,
  CheckCircleIcon,
  DropIcon,
  HomeIcon,
  LogOutIcon,
  NutritionIcon,
  ScaleIcon,
  TargetIcon,
} from '../Icons'
import '../../pages/Dashboard.css'

const navigation = [
  { to: '/dashboard', label: 'Overview', end: true, Icon: HomeIcon },
  { to: '/dashboard/goals', label: 'Goals', Icon: TargetIcon },
  { to: '/dashboard/habits', label: 'Habits', Icon: CheckCircleIcon },
  { to: '/dashboard/activities', label: 'Activities', Icon: ActivityIcon },
  { to: '/dashboard/nutrition', label: 'Nutrition', Icon: NutritionIcon },
  { to: '/dashboard/water', label: 'Water', Icon: DropIcon },
  { to: '/dashboard/weight', label: 'Weight', Icon: ScaleIcon },
  { to: '/dashboard/progress', label: 'Progress', Icon: ChartIcon },
]

export default function DashboardShell({
  children,
}: {
  children: ReactNode
}) {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()

  const handleSignOut = async () => {
    try {
      await signOut()
    } finally {
      navigate('/login', { replace: true })
    }
  }

  return (
    <main className="dashboard-page">
      <aside className="dashboard-sidebar">
        <NavLink className="dashboard-brand" to="/dashboard" aria-label="MANORA dashboard">
          <span className="dashboard-brand-badge">
            <BrandLeafIcon />
          </span>
          <span>MANORA</span>
        </NavLink>

        <div className="dashboard-nav-group">
          <p className="dashboard-nav-label">Workspace</p>
          <nav className="dashboard-nav" aria-label="Dashboard navigation">
            {navigation.map(({ to, label, end, Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `dashboard-nav-link${isActive ? ' is-active' : ''}`
                }
              >
                <span className="dashboard-nav-icon" aria-hidden="true">
                  <Icon />
                </span>
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="dashboard-sidebar-card">
          <p className="dashboard-sidebar-card-label">Daily rhythm</p>
          <p className="dashboard-sidebar-card-text">
            Small, consistent choices build lasting change.
          </p>
        </div>

        <div className="dashboard-user">
          <span className="dashboard-avatar" aria-hidden="true">
            {user?.fullName?.charAt(0).toUpperCase() ?? 'M'}
          </span>
          <div className="dashboard-user-info">
            <strong>{user?.fullName ?? 'Member'}</strong>
            <button
              className="dashboard-signout-btn"
              type="button"
              onClick={() => void handleSignOut()}
            >
              <LogOutIcon />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </aside>

      <section className="dashboard-content">
        {children}
      </section>

      <nav className="dashboard-mobile-nav" aria-label="Mobile dashboard navigation">
        {navigation.map(({ to, label, end, Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `dashboard-mobile-link${isActive ? ' is-active' : ''}`
            }
          >
            <Icon aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </main>
  )
}
