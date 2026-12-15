/**
 * Anonymous usage data (only after the user agreed) and the occasional "does everything work?"
 * question (D-048). Both need the receiver (FEEDBACK_URL); without it nothing here runs.
 */
import { create } from 'zustand'
import { FEEDBACK_URL } from '@shared/feedback'
import { APP_VERSION } from '@shared/version'
import { buildUsagePing, shouldCheckIn, snoozeUntil, type CheckInState, type UsagePing } from '@core/feedback'
import { useProject } from '@renderer/store/project'
import { useRestore } from '@renderer/store/session'

export const feedbackAvailable = (): boolean => !!FEEDBACK_URL && !!window.tracemill

interface FeedbackUi {
  /** null = not asked yet. */
  consent: boolean | null
  consentOpen: boolean
  checkInOpen: boolean
}

export const useFeedback = create<FeedbackUi>()(() => ({
  consent: null,
  consentOpen: false,
  checkInOpen: false
}))

// test / automation hook (like window.__tm): open the questions without waiting for their moment
declare global {
  interface Window {
    __tmFeedback?: typeof useFeedback
  }
}
window.__tmFeedback = useFeedback

const api = (): NonNullable<typeof window.tracemill> | null => window.tracemill ?? null

async function installId(): Promise<string> {
  const a = api()!
  let id = await a.settingsGet<string>('installId', '')
  if (!id) {
    id = crypto.randomUUID()
    await a.settingsSet('installId', id)
  }
  return id
}

/** Exactly what one usage message holds (also shown in the question window). */
export async function currentUsage(): Promise<UsagePing> {
  const p = useProject.getState()
  return buildUsagePing({
    install: api() ? await installId() : '00000000-0000-4000-8000-000000000000',
    app: APP_VERSION,
    platform: api()?.platform ?? 'other',
    machine: p.machine,
    eda: p.settings.edaTool,
    units: p.settings.units ?? 'mm'
  })
}

/** Sends the usage data at most once a day per machine, and only with consent. Never throws. */
export async function sendUsage(): Promise<void> {
  const a = api()
  if (!a || !FEEDBACK_URL || useFeedback.getState().consent !== true) return
  try {
    const ping = await currentUsage()
    const key = `${new Date().toISOString().slice(0, 10)}|${ping.machine?.preset ?? '-'}`
    if ((await a.settingsGet<string>('usageLastSent', '')) === key) return
    if ((await a.feedbackSend('usage', ping)).ok) await a.settingsSet('usageLastSent', key)
  } catch {
    /* offline: try again another time */
  }
}

export async function setConsent(v: boolean): Promise<void> {
  useFeedback.setState({ consent: v, consentOpen: false })
  await api()?.settingsSet('usageConsent', v)
  if (v) void sendUsage()
}

/**
 * At start: read the choice; ask once, but not on top of the welcome tour (then next time) or the
 * "restore last session" question (then right after it).
 */
export async function startFeedback(tourShown: boolean): Promise<void> {
  const a = api()
  if (!a || !FEEDBACK_URL) return
  const consent = await a.settingsGet<boolean | null>('usageConsent', null)
  useFeedback.setState({ consent })
  if (consent === true) return void sendUsage()
  if (consent !== null || tourShown || a.noStartupPrompts) return
  const ask = (): void => useFeedback.setState({ consentOpen: true })
  if (!useRestore.getState().offer) return void setTimeout(ask, 1500)
  const off = useRestore.subscribe((s) => {
    if (!s.offer) {
      off()
      setTimeout(ask, 800)
    }
  })
}

const CHECK_KEY = 'checkIn'
const NO_CHECK: CheckInState = { exports: 0, lastAsked: 0, snoozedUntil: 0, off: false }

async function checkInState(): Promise<CheckInState> {
  return { ...NO_CHECK, ...(await api()!.settingsGet<Partial<CheckInState>>(CHECK_KEY, {})) }
}

/** G-code was saved: count it, send the day's usage, maybe ask how it went. */
export async function noteExport(): Promise<void> {
  const a = api()
  if (!a) return
  const s = await checkInState()
  s.exports++
  const ask = !!FEEDBACK_URL && !a.noStartupPrompts && shouldCheckIn(s, Date.now())
  if (ask) s.lastAsked = Date.now()
  await a.settingsSet(CHECK_KEY, s)
  void sendUsage()
  if (ask) setTimeout(() => useFeedback.setState({ checkInOpen: true }), 2500)
}

export async function checkInLater(off = false): Promise<void> {
  useFeedback.setState({ checkInOpen: false })
  const a = api()
  if (!a) return
  const s = await checkInState()
  await a.settingsSet(CHECK_KEY, off ? { ...s, off: true } : { ...s, snoozedUntil: snoozeUntil(Date.now()) })
}
