import { useEffect, useMemo, useRef, useState, type ComponentType, type CSSProperties, type FormEvent, type SVGProps } from 'react'
import { useNavigate } from 'react-router-dom'
import { BrandLeafIcon, CheckIcon, ChevronLeftIcon, ArrowUpRightIcon, SparkleIcon } from '../components/Icons'
import {
  CelebrationSparkArt,
  GentleArt,
  HorizonGlobeArt,
  LifestyleArt,
  LotusAuraArt,
  MobilityArt,
  MovementGoalArt,
  RoutineGoalArt,
  SleepGoalArt,
  StrengthArt,
  StressGoalArt,
  TeamSportArt,
  WalkingArt,
  WellbeingGoalArt,
  YogaArt,
} from '../components/onboarding/OnboardingIllustrations'
import { useAuth } from '../contexts/useAuth'
import {
  completeOnboarding,
  OnboardingApiError,
  saveActivities,
  saveGoals,
  saveLifestyle,
  saveProfile,
} from '../services/onboarding.service'
import type { OnboardingResponse } from '../types/onboarding'
import './Onboarding.css'

type StageId = 'name' | 'timezone' | 'goals' | 'activities' | 'lifestyle' | 'review'

const STAGES: StageId[] = ['name', 'timezone', 'goals', 'activities', 'lifestyle', 'review']

interface VisualChoice {
  code: string
  label: string
  caption: string
  theme: 'pink' | 'lavender' | 'blue' | 'rose-blue'
  Art: ComponentType<SVGProps<SVGSVGElement>>
}

const GOALS: VisualChoice[] = [
  {
    code: 'stress_management',
    label: 'Manage stress',
    caption: 'Breathe easier & slow down',
    theme: 'blue',
    Art: StressGoalArt,
  },
  {
    code: 'better_sleep',
    label: 'Sleep better',
    caption: 'Rest deeper, wake lighter',
    theme: 'lavender',
    Art: SleepGoalArt,
  },
  {
    code: 'daily_movement',
    label: 'Move every day',
    caption: 'Gentle, joyful energy',
    theme: 'pink',
    Art: MovementGoalArt,
  },
  {
    code: 'healthier_routines',
    label: 'Build routines',
    caption: 'Small rituals that stick',
    theme: 'rose-blue',
    Art: RoutineGoalArt,
  },
  {
    code: 'general_wellbeing',
    label: 'Feel better overall',
    caption: 'Harmony for mind & body',
    theme: 'lavender',
    Art: WellbeingGoalArt,
  },
]

const ACTIVITIES: VisualChoice[] = [
  {
    code: 'walking',
    label: 'Walking',
    caption: 'Clear your head outside',
    theme: 'blue',
    Art: WalkingArt,
  },
  {
    code: 'strength',
    label: 'Strength',
    caption: 'Feel grounded & strong',
    theme: 'pink',
    Art: StrengthArt,
  },
  {
    code: 'mobility',
    label: 'Mobility',
    caption: 'Open, fluid movement',
    theme: 'lavender',
    Art: MobilityArt,
  },
  {
    code: 'yoga',
    label: 'Yoga',
    caption: 'Balance breath & body',
    theme: 'rose-blue',
    Art: YogaArt,
  },
  {
    code: 'team_sport',
    label: 'Team sports',
    caption: 'Play & shared energy',
    theme: 'blue',
    Art: TeamSportArt,
  },
  {
    code: 'gentle_movement',
    label: 'Gentle movement',
    caption: 'Soft, low-pressure flow',
    theme: 'pink',
    Art: GentleArt,
  },
]

const LIFESTYLE_GROUPS: ReadonlyArray<{
  label: string
  options: ReadonlyArray<{
    code: string
    label: string
    caption: string
    tint: string
    soft: string
    bg: string
    shadow: string
  }>
}> = [
  {
    label: 'Favorite time of day',
    options: [
      {
        code: 'morning',
        label: 'Morning',
        caption: 'Fresh start energy',
        tint: '#cf5c96',
        soft: '#fce6f1',
        bg: 'linear-gradient(135deg, #ea7fb3 0%, #c887ed 100%)',
        shadow: 'rgb(207 92 150 / 42%)',
      },
      {
        code: 'afternoon',
        label: 'Afternoon',
        caption: 'Midday reset',
        tint: '#3d7fc7',
        soft: '#e6f2fe',
        bg: 'linear-gradient(135deg, #68aef5 0%, #8e8cf0 100%)',
        shadow: 'rgb(61 127 199 / 40%)',
      },
      {
        code: 'evening',
        label: 'Evening',
        caption: 'Calm unwind',
        tint: '#6b4fd1',
        soft: '#efeafe',
        bg: 'linear-gradient(135deg, #8b6ce8 0%, #618fe6 100%)',
        shadow: 'rgb(107 79 209 / 44%)',
      },
    ],
  },
  {
    label: 'Preferred rhythm',
    options: [
      {
        code: 'short_sessions',
        label: 'Short sessions',
        caption: 'Quick & doable',
        tint: '#cf5c96',
        soft: '#fce6f1',
        bg: 'linear-gradient(135deg, #e577af 0%, #a580ef 100%)',
        shadow: 'rgb(207 92 150 / 40%)',
      },
      {
        code: 'flexible_sessions',
        label: 'Flexible sessions',
        caption: 'Flow with your day',
        tint: '#6b4fd1',
        soft: '#efeafe',
        bg: 'linear-gradient(135deg, #8a72e8 0%, #67b0f3 100%)',
        shadow: 'rgb(107 79 209 / 40%)',
      },
    ],
  },
  {
    label: 'Where you feel best',
    options: [
      {
        code: 'home',
        label: 'At home',
        caption: 'Cozy & private',
        tint: '#8b5cd1',
        soft: '#f2ecfe',
        bg: 'linear-gradient(135deg, #a77ef0 0%, #ec89be 100%)',
        shadow: 'rgb(139 92 209 / 40%)',
      },
      {
        code: 'outdoors',
        label: 'Outdoors',
        caption: 'Fresh air & light',
        tint: '#3d7fc7',
        soft: '#e6f2fe',
        bg: 'linear-gradient(135deg, #5ba9f2 0%, #8f7ee8 100%)',
        shadow: 'rgb(61 127 199 / 40%)',
      },
      {
        code: 'gym',
        label: 'At a gym',
        caption: 'Focused & equipped',
        tint: '#cf5c96',
        soft: '#fce6f1',
        bg: 'linear-gradient(135deg, #d867a1 0%, #7d79e8 100%)',
        shadow: 'rgb(207 92 150 / 40%)',
      },
    ],
  },
]

const LIFESTYLE_LABELS = new Map(
  LIFESTYLE_GROUPS.flatMap((group) =>
    group.options.map((option) => [option.code, option.label] as const),
  ),
)

const QUICK_TIMEZONES = [
  'Africa/Casablanca',
  'Europe/Paris',
  'Europe/London',
  'America/New_York',
  'America/Los_Angeles',
  'Asia/Dubai',
  'UTC',
]

function isValidTimezone(value: string) {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value }).format()
    return true
  } catch (error) {
    if (error instanceof RangeError) return false
    throw error
  }
}

function getLocalTimePreview(value: string): string | null {
  const trimmed = value.trim()
  if (!trimmed || !isValidTimezone(trimmed)) return null
  try {
    return new Intl.DateTimeFormat(undefined, {
      timeZone: trimmed,
      hour: 'numeric',
      minute: '2-digit',
      weekday: 'short',
    }).format(new Date())
  } catch {
    return null
  }
}

function mapStepToStage(step: number): StageId {
  switch (step) {
    case 2:
      return 'goals'
    case 3:
      return 'activities'
    case 4:
      return 'lifestyle'
    case 5:
      return 'review'
    default:
      return 'name'
  }
}

function VisualChoiceGrid({
  choices,
  selected,
  onToggle,
  isGoals = false,
}: {
  choices: VisualChoice[]
  selected: string[]
  onToggle: (code: string) => void
  isGoals?: boolean
}) {
  return (
    <div className={`ob-card-grid${isGoals ? ' is-goals' : ''}`}>
      {choices.map(({ code, label, caption, theme, Art }) => {
        const active = selected.includes(code)
        return (
          <button
            className={`ob-visual-card ob-theme-${theme}${active ? ' is-selected' : ''}`}
            type="button"
            key={code}
            aria-pressed={active}
            onClick={() => onToggle(code)}
          >
            <div className="ob-card-top">
              <Art className="ob-card-art" />
              <span className="ob-card-badge" aria-hidden="true">
                {active ? <CheckIcon width={14} height={14} /> : '+'}
              </span>
            </div>
            <div className="ob-card-copy">
              <strong>{label}</strong>
              <span>{caption}</span>
            </div>
          </button>
        )
      })}
    </div>
  )
}

function Onboarding() {
  const { user, onboarding, refreshOnboarding, signOut } = useAuth()
  const navigate = useNavigate()
  const initialized = useRef(false)
  const submissionInProgress = useRef(false)

  const [stage, setStage] = useState<StageId>('name')
  const [direction, setDirection] = useState<'forward' | 'back'>('forward')
  const [preferredName, setPreferredName] = useState('')
  const [timezone, setTimezone] = useState('')
  const [goals, setGoals] = useState<string[]>([])
  const [activities, setActivities] = useState<string[]>([])
  const [lifestyle, setLifestyle] = useState<string[]>([])
  const [details, setDetails] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isSigningOut, setIsSigningOut] = useState(false)

  const detectedTimezone = useMemo(() => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
      return tz && isValidTimezone(tz) ? tz : 'UTC'
    } catch {
      return 'UTC'
    }
  }, [])

  const quickTimezoneOptions = useMemo(() => {
    const items = [detectedTimezone, ...QUICK_TIMEZONES]
    return [...new Set(items)].slice(0, 6)
  }, [detectedTimezone])

  const localTimePreview = useMemo(() => getLocalTimePreview(timezone), [timezone])

  useEffect(() => {
    if (!onboarding || initialized.current) return
    initialized.current = true
    const fallbackName = user?.fullName?.split(' ')[0] ?? ''
    setPreferredName(onboarding.profile.preferredName || fallbackName)
    setTimezone(onboarding.profile.timezone || detectedTimezone)
    setGoals(onboarding.goals)
    setActivities(onboarding.activities)
    setLifestyle(onboarding.lifestyle)
    setStage(mapStepToStage(onboarding.currentStep || 1))
    setIsLoading(false)
  }, [onboarding, user, detectedTimezone])

  const goToStage = (next: StageId, dir: 'forward' | 'back' = 'forward') => {
    setFormError('')
    setDetails({})
    setDirection(dir)
    setStage(next)
  }

  const showSavedToast = (text: string) => {
    setToast({ id: Date.now(), text })
  }

  const applyError = (error: unknown) => {
    if (error instanceof OnboardingApiError) {
      if (error.details) setDetails(error.details)
      setFormError(error.message)
    } else {
      setFormError(
        error instanceof Error
          ? error.message
          : 'Something went wrong. Please try again.',
      )
    }
  }

  const toggleChoice = (
    values: string[],
    setter: (value: string[]) => void,
    code: string,
  ) => {
    setFormError('')
    setDetails({})
    setter(
      values.includes(code)
        ? values.filter((value) => value !== code)
        : [...values, code],
    )
  }

  const saveAndContinue = async (
    action: () => Promise<OnboardingResponse>,
    nextStage: StageId,
  ) => {
    if (submissionInProgress.current) return
    submissionInProgress.current = true
    setIsSubmitting(true)
    setDetails({})
    setFormError('')
    try {
      await action()
      await refreshOnboarding()
      showSavedToast('Saved')
      setDirection('forward')
      setStage(nextStage)
    } catch (error) {
      applyError(error)
    } finally {
      submissionInProgress.current = false
      setIsSubmitting(false)
    }
  }

  const handleNameNext = (event: FormEvent) => {
    event.preventDefault()
    const trimmed = preferredName.trim()
    if (trimmed.length < 2 || trimmed.length > 100) {
      setDetails({
        preferredName: 'Enter a preferred name between 2 and 100 characters.',
      })
      setFormError('Please enter at least 2 characters so we can greet you properly.')
      return
    }
    goToStage('timezone', 'forward')
  }

  const handleProfileSave = (event: FormEvent) => {
    event.preventDefault()
    const nextDetails: Record<string, string> = {}
    const trimmedName = preferredName.trim()
    if (trimmedName.length < 2 || trimmedName.length > 100) {
      nextDetails.preferredName =
        'Enter a preferred name between 2 and 100 characters.'
    }
    const timezoneValue = timezone.trim()
    const timezonePattern =
      /^(?:UTC|[A-Za-z][A-Za-z0-9_+-]*(?:\/[A-Za-z0-9_+-]+)+)$/
    if (
      timezoneValue.length < 1 ||
      timezoneValue.length > 64 ||
      !timezonePattern.test(timezoneValue) ||
      !isValidTimezone(timezoneValue)
    ) {
      nextDetails.timezone = 'Enter an IANA timezone, such as Europe/London.'
    }
    if (Object.keys(nextDetails).length > 0) {
      setDetails(nextDetails)
      setFormError(nextDetails.timezone ?? 'Please correct the highlighted fields.')
      if (nextDetails.preferredName && !nextDetails.timezone) {
        goToStage('name', 'back')
      }
      return
    }
    void saveAndContinue(() => saveProfile(trimmedName, timezoneValue), 'goals')
  }

  const handleGoals = () => {
    if (goals.length === 0) {
      setDetails({ goals: 'Choose at least one wellness goal.' })
      setFormError('Pick at least one intention that speaks to you.')
      return
    }
    void saveAndContinue(() => saveGoals(goals), 'activities')
  }

  const handleActivities = () => {
    if (activities.length === 0) {
      setDetails({ activities: 'Choose at least one activity.' })
      setFormError('Choose at least one way you enjoy moving.')
      return
    }
    void saveAndContinue(() => saveActivities(activities), 'lifestyle')
  }

  const handleLifestyle = () => {
    if (lifestyle.length === 0) {
      setDetails({ lifestyle: 'Choose at least one lifestyle option.' })
      setFormError('Select at least one rhythm or space that fits your life.')
      return
    }
    void saveAndContinue(() => saveLifestyle(lifestyle), 'review')
  }

  const handleComplete = async () => {
    if (submissionInProgress.current) return
    submissionInProgress.current = true
    setIsSubmitting(true)
    setFormError('')
    try {
      await completeOnboarding()
      await refreshOnboarding()
      navigate('/dashboard', { replace: true })
    } catch (error) {
      applyError(error)
    } finally {
      submissionInProgress.current = false
      setIsSubmitting(false)
    }
  }

  const handleSignOut = async () => {
    if (isSigningOut) return
    setIsSigningOut(true)
    try {
      await signOut()
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : 'Could not sign out. Please try again.',
      )
    } finally {
      setIsSigningOut(false)
    }
  }

  if (isLoading) {
    return (
      <main className="ob-loading" role="status">
        <span className="ob-spinner" aria-hidden="true" />
        <span>Preparing your sanctuary…</span>
      </main>
    )
  }

  const stageIndex = STAGES.indexOf(stage)
  const progressPct = ((stageIndex + 1) / STAGES.length) * 100
  const greetingName = preferredName.trim() || user?.fullName?.split(' ')[0] || 'friend'

  return (
    <main className="ob-root">
      <div className="ob-aurora ob-aurora-pink" aria-hidden="true" />
      <div className="ob-aurora ob-aurora-lavender" aria-hidden="true" />
      <div className="ob-aurora ob-aurora-blue" aria-hidden="true" />

      <div
        className="ob-progress-ribbon"
        role="progressbar"
        aria-label="Onboarding progress"
        aria-valuenow={Math.round(progressPct)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div className="ob-progress-ribbon-fill" style={{ width: `${progressPct}%` }} />
      </div>

      {toast && (
        <div key={toast.id} className="ob-saved-toast" role="status">
          <CheckIcon width={14} height={14} />
          <span>{toast.text}</span>
        </div>
      )}

      <header className="ob-header">
        <a className="ob-brand" href="/" aria-label="MANORA home">
          <span className="ob-brand-gem">
            <BrandLeafIcon />
          </span>
          <span>MANORA</span>
        </a>

        <div className="ob-dots-pill" aria-hidden="true">
          {STAGES.map((item, idx) => (
            <span
              key={item}
              className={`ob-dot${idx === stageIndex ? ' is-current' : idx < stageIndex ? ' is-done' : ''}`}
            />
          ))}
        </div>

        <button
          className="ob-signout"
          type="button"
          onClick={() => void handleSignOut()}
          disabled={isSigningOut}
        >
          {isSigningOut ? 'Signing out…' : 'Sign out'}
        </button>
      </header>

      <div className="ob-stage-wrap">
        <section
          key={stage}
          className={`ob-stage${direction === 'back' ? ' dir-back' : ''}`}
          aria-live="polite"
        >
          {formError && (
            <p className="ob-alert" role="alert">
              {formError}
            </p>
          )}

          {/* ---------- MOMENT 1: PREFERRED NAME ---------- */}
          {stage === 'name' && (
            <form className="ob-input-stage" onSubmit={handleNameNext} noValidate>
              <div className="ob-art-wrap">
                <LotusAuraArt />
              </div>
              <p className="ob-kicker">
                <span className="ob-kicker-dot" />
                Welcome to MANORA
              </p>
              <h1 className="ob-title">
                First, what should we <em>call you?</em>
              </h1>
              <p className="ob-subtitle">
                Let’s shape a gentle, personal space around your real rhythm — no pressure, just you.
              </p>
              <input
                id="preferred-name"
                name="preferredName"
                className="ob-big-input"
                value={preferredName}
                onChange={(event) => {
                  setPreferredName(event.target.value)
                  if (formError) setFormError('')
                }}
                placeholder="Your first name or nickname"
                autoComplete="nickname"
                maxLength={100}
                autoFocus
                aria-label="Preferred name"
                aria-invalid={Boolean(details.preferredName)}
              />
              {details.preferredName && (
                <p className="ob-field-error">{details.preferredName}</p>
              )}
              <div className="ob-actions">
                <button className="ob-btn-primary" type="submit">
                  <span>Nice to meet you</span>
                  <ArrowUpRightIcon width={18} height={18} />
                </button>
              </div>
              <p className="ob-hint">Press Enter to continue</p>
            </form>
          )}

          {/* ---------- MOMENT 2: TIMEZONE ---------- */}
          {stage === 'timezone' && (
            <form className="ob-input-stage" onSubmit={handleProfileSave} noValidate>
              <div className="ob-art-wrap">
                <HorizonGlobeArt />
              </div>
              <p className="ob-kicker">
                <span className="ob-kicker-dot" />
                Hi, {greetingName}
              </p>
              <h1 className="ob-title">
                Where in the world are <em>you tuning in?</em>
              </h1>
              <p className="ob-subtitle">
                We’ll align your daily habits, meals, and check-ins to your natural day.
              </p>
              <input
                id="timezone"
                name="timezone"
                className="ob-big-input is-tz"
                value={timezone}
                onChange={(event) => {
                  setTimezone(event.target.value)
                  if (formError) setFormError('')
                }}
                placeholder="Europe/Paris"
                maxLength={64}
                aria-label="Timezone"
                aria-invalid={Boolean(details.timezone)}
              />
              {details.timezone && (
                <p className="ob-field-error">{details.timezone}</p>
              )}
              {localTimePreview && (
                <p className="ob-local-time">Local time right now · {localTimePreview}</p>
              )}
              <div className="ob-tz-chips" role="group" aria-label="Suggested timezones">
                {quickTimezoneOptions.map((tz) => {
                  const isActive = timezone.trim() === tz
                  const isDetected = tz === detectedTimezone
                  return (
                    <button
                      key={tz}
                      type="button"
                      className={`ob-tz-chip${isActive ? ' is-active' : ''}${isDetected ? ' is-detected' : ''}`}
                      onClick={() => {
                        setTimezone(tz)
                        setFormError('')
                        setDetails({})
                      }}
                    >
                      <span>{tz.replaceAll('_', ' ')}</span>
                      {isDetected && <small>• yours</small>}
                    </button>
                  )
                })}
              </div>
              <div className="ob-actions">
                <button
                  className="ob-btn-back"
                  type="button"
                  onClick={() => goToStage('name', 'back')}
                  disabled={isSubmitting}
                >
                  <ChevronLeftIcon width={16} height={16} />
                  Back
                </button>
                <button className="ob-btn-primary" type="submit" disabled={isSubmitting}>
                  <span>{isSubmitting ? 'Saving…' : 'Continue'}</span>
                  <ArrowUpRightIcon width={18} height={18} />
                </button>
              </div>
            </form>
          )}

          {/* ---------- MOMENT 3: WELLNESS GOALS ---------- */}
          {stage === 'goals' && (
            <>
              <p className="ob-kicker">
                <span className="ob-kicker-dot" />
                Your intentions
              </p>
              <h1 className="ob-title">
                What does your soul <em>need most right now?</em>
              </h1>
              <p className="ob-subtitle">
                Choose as many as feel true for this season of your life, {greetingName}.
              </p>
              {goals.length > 0 && (
                <span className="ob-selection-count">
                  <SparkleIcon width={14} height={14} />
                  {goals.length} {goals.length === 1 ? 'intention' : 'intentions'} selected
                </span>
              )}
              <VisualChoiceGrid
                choices={GOALS}
                selected={goals}
                isGoals
                onToggle={(code) => toggleChoice(goals, setGoals, code)}
              />
              <div className="ob-actions">
                <button
                  className="ob-btn-back"
                  type="button"
                  onClick={() => goToStage('timezone', 'back')}
                  disabled={isSubmitting}
                >
                  <ChevronLeftIcon width={16} height={16} />
                  Back
                </button>
                <button
                  className="ob-btn-primary"
                  type="button"
                  onClick={handleGoals}
                  disabled={isSubmitting}
                >
                  <span>{isSubmitting ? 'Saving…' : 'Next'}</span>
                  <ArrowUpRightIcon width={18} height={18} />
                </button>
              </div>
            </>
          )}

          {/* ---------- MOMENT 4: ACTIVITIES ---------- */}
          {stage === 'activities' && (
            <>
              <p className="ob-kicker">
                <span className="ob-kicker-dot" />
                Movement
              </p>
              <h1 className="ob-title">
                How does joy <em>move you?</em>
              </h1>
              <p className="ob-subtitle">
                Forget punishing workouts. Pick the kinds of movement you genuinely want to come back to.
              </p>
              {activities.length > 0 && (
                <span className="ob-selection-count">
                  <SparkleIcon width={14} height={14} />
                  {activities.length} {activities.length === 1 ? 'activity' : 'activities'} chosen
                </span>
              )}
              <VisualChoiceGrid
                choices={ACTIVITIES}
                selected={activities}
                onToggle={(code) => toggleChoice(activities, setActivities, code)}
              />
              <div className="ob-actions">
                <button
                  className="ob-btn-back"
                  type="button"
                  onClick={() => goToStage('goals', 'back')}
                  disabled={isSubmitting}
                >
                  <ChevronLeftIcon width={16} height={16} />
                  Back
                </button>
                <button
                  className="ob-btn-primary"
                  type="button"
                  onClick={handleActivities}
                  disabled={isSubmitting}
                >
                  <span>{isSubmitting ? 'Saving…' : 'Next'}</span>
                  <ArrowUpRightIcon width={18} height={18} />
                </button>
              </div>
            </>
          )}

          {/* ---------- MOMENT 5: LIFESTYLE ---------- */}
          {stage === 'lifestyle' && (
            <>
              <p className="ob-kicker">
                <span className="ob-kicker-dot" />
                Your real rhythm
              </p>
              <h1 className="ob-title">
                When &amp; where do you <em>feel most alive?</em>
              </h1>
              <p className="ob-subtitle">
                Tap anything that matches your week — we’ll bend around your real life.
              </p>
              <div className="ob-lifestyle-groups">
                {LIFESTYLE_GROUPS.map((group) => (
                  <div className="ob-lifestyle-cluster" key={group.label}>
                    <p className="ob-cluster-label">{group.label}</p>
                    <div className="ob-pill-row">
                      {group.options.map((option) => {
                        const active = lifestyle.includes(option.code)
                        return (
                          <button
                            key={option.code}
                            type="button"
                            className={`ob-lifestyle-pill${active ? ' is-selected' : ''}`}
                            aria-pressed={active}
                            style={
                              {
                                '--pill-tint': option.tint,
                                '--pill-soft': option.soft,
                                '--pill-bg': option.bg,
                                '--pill-shadow': option.shadow,
                              } as CSSProperties
                            }
                            onClick={() => toggleChoice(lifestyle, setLifestyle, option.code)}
                          >
                            <span className="ob-pill-icon" aria-hidden="true">
                              <LifestyleArt code={option.code} />
                            </span>
                            <span>
                              <strong>{option.label}</strong>
                              <small>{option.caption}</small>
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
              <div className="ob-actions">
                <button
                  className="ob-btn-back"
                  type="button"
                  onClick={() => goToStage('activities', 'back')}
                  disabled={isSubmitting}
                >
                  <ChevronLeftIcon width={16} height={16} />
                  Back
                </button>
                <button
                  className="ob-btn-primary"
                  type="button"
                  onClick={handleLifestyle}
                  disabled={isSubmitting}
                >
                  <span>{isSubmitting ? 'Saving…' : 'See my chapter'}</span>
                  <ArrowUpRightIcon width={18} height={18} />
                </button>
              </div>
            </>
          )}

          {/* ---------- MOMENT 6: REVIEW / BLUEPRINT ---------- */}
          {stage === 'review' && (
            <>
              <div className="ob-art-wrap">
                <CelebrationSparkArt />
              </div>
              <p className="ob-kicker">
                <span className="ob-kicker-dot" />
                Ready for you
              </p>
              <h1 className="ob-title">
                Your new chapter begins, <em>{greetingName}.</em>
              </h1>
              <p className="ob-subtitle">
                Everything below is softly tailored around you. Tweak anything anytime.
              </p>
              <div className="ob-blueprint">
                <div className="ob-blueprint-card ob-bp-pink">
                  <div className="ob-blueprint-head">
                    <span>You &amp; your rhythm</span>
                    <button type="button" onClick={() => goToStage('name', 'back')}>
                      Edit
                    </button>
                  </div>
                  <div className="ob-blueprint-name">{preferredName}</div>
                  <p className="ob-blueprint-meta">
                    {timezone.replaceAll('_', ' ')}
                    {localTimePreview ? ` · ${localTimePreview}` : ''}
                  </p>
                </div>

                <div className="ob-blueprint-card ob-bp-lavender">
                  <div className="ob-blueprint-head">
                    <span>Intentions</span>
                    <button type="button" onClick={() => goToStage('goals', 'back')}>
                      Edit
                    </button>
                  </div>
                  <div className="ob-chip-cloud">
                    {goals.map((code) => (
                      <span key={code}>
                        {GOALS.find((item) => item.code === code)?.label ?? code}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="ob-blueprint-card ob-bp-blue">
                  <div className="ob-blueprint-head">
                    <span>How you move</span>
                    <button type="button" onClick={() => goToStage('activities', 'back')}>
                      Edit
                    </button>
                  </div>
                  <div className="ob-chip-cloud">
                    {activities.map((code) => (
                      <span key={code}>
                        {ACTIVITIES.find((item) => item.code === code)?.label ?? code}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="ob-blueprint-card ob-bp-mix">
                  <div className="ob-blueprint-head">
                    <span>Real-life flow</span>
                    <button type="button" onClick={() => goToStage('lifestyle', 'back')}>
                      Edit
                    </button>
                  </div>
                  <div className="ob-chip-cloud">
                    {lifestyle.map((code) => (
                      <span key={code}>{LIFESTYLE_LABELS.get(code) ?? code}</span>
                    ))}
                  </div>
                </div>
              </div>
              <div className="ob-actions">
                <button
                  className="ob-btn-back"
                  type="button"
                  onClick={() => goToStage('lifestyle', 'back')}
                  disabled={isSubmitting}
                >
                  <ChevronLeftIcon width={16} height={16} />
                  Back
                </button>
                <button
                  className="ob-btn-primary"
                  type="button"
                  onClick={() => void handleComplete()}
                  disabled={isSubmitting}
                >
                  <span>{isSubmitting ? 'Starting your journey…' : 'Begin my journey'}</span>
                  <SparkleIcon width={18} height={18} />
                </button>
              </div>
            </>
          )}
        </section>
      </div>
    </main>
  )
}

export default Onboarding
