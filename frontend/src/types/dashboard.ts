export interface DashboardGoal {
  code: string
  label: string
}

export interface DashboardHabit {
  id: number
  name: string
  isActive: boolean
  archivedAt: string | null
  createdAt: string
  completedToday: boolean
  completionCount: number
}

export interface DashboardActivity {
  id: number
  activityCode: string
  durationMinutes: number
  activityDate: string
  createdAt: string
}

export interface DashboardSummary {
  localDate: string
  goals: DashboardGoal[]
  today: {
    habits: { total: number; completed: number }
    activities: { count: number; durationMinutes: number }
  }
  week: { activityCount: number; durationMinutes: number }
  month: { activityCount: number; durationMinutes: number }
  activeHabits: DashboardHabit[]
  recentActivities: DashboardActivity[]
}

export interface HabitTrendPoint {
  date: string
  completed: number
}
