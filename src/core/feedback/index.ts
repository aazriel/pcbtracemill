/**
 * Anonymous usage data and private reports (D-048). Shared by the app (what it sends) and the
 * receiving Cloudflare Worker in services/feedback (what it accepts), so both apply the same rules.
 *
 * Usage data is only sent after the user agreed. It says which kind of machine and control program
 * people use; it holds no names, no paths, no board data and no custom machine names.
 */
import type { EdaTool, MachineProfile, PostProcessorId } from '../model/types'
import { machineKind, type MachineKind } from '../machines'
import { checkAttachment, MAX_ATTACHMENTS, MAX_BODY_LENGTH } from '../report'

export interface UsagePing {
  v: 1
  /** Random id made on this computer (counts installs, not people). */
  install: string
  app: string
  os: 'windows' | 'macos' | 'linux' | 'other'
  machine: {
    /** Built-in machine id; 'custom' for the user's own machines (their names are never sent). */
    preset: string
    post: PostProcessorId
    kind: MachineKind
    /** Work area rounded to 10 mm. */
    area: [number, number, number]
  } | null
  eda: EdaTool | null
  units: 'mm' | 'inch'
}

const OS = ['windows', 'macos', 'linux', 'other'] as const
const POSTS: PostProcessorId[] = ['mach3', 'grbl', 'linuxcnc', 'generic']
const KINDS: MachineKind[] = ['router', 'desktop', 'enclosed', 'atc']
const EDAS: EdaTool[] = ['kicad', 'altium', 'eagle', 'easyeda', 'other']
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const VERSION = /^\d{1,3}\.\d{1,3}\.\d{1,3}(?:-[0-9A-Za-z.]{1,20})?$/
const PRESET_ID = /^(?:preset|cat)-[a-z0-9-]{1,60}$/

export function osName(platform: string): UsagePing['os'] {
  return platform === 'win32'
    ? 'windows'
    : platform === 'darwin'
      ? 'macos'
      : platform === 'linux'
        ? 'linux'
        : 'other'
}

const round10 = (v: number): number => Math.max(0, Math.min(5000, Math.round(v / 10) * 10))

export function machineUsage(m: MachineProfile | null): UsagePing['machine'] {
  if (!m) return null
  return {
    preset: m.builtIn && PRESET_ID.test(m.id) ? m.id : 'custom',
    post: m.postProcessor,
    kind: machineKind(m),
    area: [round10(m.workArea.x), round10(m.workArea.y), round10(m.workArea.z)]
  }
}

export function buildUsagePing(input: {
  install: string
  app: string
  platform: string
  machine: MachineProfile | null
  eda: EdaTool | null
  units: 'mm' | 'inch'
}): UsagePing {
  return {
    v: 1,
    install: input.install,
    app: input.app,
    os: osName(input.platform),
    machine: machineUsage(input.machine),
    eda: input.eda,
    units: input.units
  }
}

const isObj = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x)

/** The ping as the receiver stores it, or null when anything is off (unknown fields are dropped). */
export function validateUsage(x: unknown): UsagePing | null {
  if (!isObj(x) || x.v !== 1) return null
  if (typeof x.install !== 'string' || !UUID.test(x.install)) return null
  if (typeof x.app !== 'string' || !VERSION.test(x.app)) return null
  if (!OS.includes(x.os as UsagePing['os'])) return null
  if (x.eda !== null && !EDAS.includes(x.eda as EdaTool)) return null
  if (x.units !== 'mm' && x.units !== 'inch') return null
  let machine: UsagePing['machine'] = null
  if (x.machine !== null) {
    const m = x.machine
    if (!isObj(m)) return null
    if (typeof m.preset !== 'string' || (m.preset !== 'custom' && !PRESET_ID.test(m.preset))) return null
    if (!POSTS.includes(m.post as PostProcessorId) || !KINDS.includes(m.kind as MachineKind)) return null
    const a = m.area
    if (!Array.isArray(a) || a.length !== 3 || !a.every((n) => Number.isFinite(n))) return null
    machine = {
      preset: m.preset,
      post: m.post as PostProcessorId,
      kind: m.kind as MachineKind,
      area: [round10(a[0]), round10(a[1]), round10(a[2])]
    }
  }
  return {
    v: 1,
    install: x.install,
    app: x.app,
    os: x.os as UsagePing['os'],
    machine,
    eda: x.eda as EdaTool | null,
    units: x.units
  }
}

// ───────────────────────────────────────── private reports

export interface FeedbackAttachment {
  name: string
  kind: 'image' | 'text'
  /** base64 for images, the text itself for text files. */
  data: string
}

export interface FeedbackPost {
  v: 1
  /** 'ok' = "everything works" from the check-in; 'problem' = a report. */
  kind: 'ok' | 'problem'
  app: string
  os: UsagePing['os']
  title: string
  /** The report text (same as a GitHub issue would get). */
  body: string
  /** Only when the user wants an answer. */
  contact: string
  attachments: FeedbackAttachment[]
}

/** Everything in one private report, after base64 decoding. */
export const MAX_FEEDBACK_BYTES = 15 * 1024 * 1024

function base64Bytes(b64: string): Uint8Array | null {
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(b64)) return null
  try {
    const bin = atob(b64)
    const out = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
    return out
  } catch {
    return null
  }
}

/**
 * The report as the receiver stores it, or the reason it is refused. Attachments are checked again
 * here by content, so only real pictures and plain text are kept whatever sent them.
 */
export function validateFeedback(
  x: unknown
): { ok: true; post: FeedbackPost } | { ok: false; reason: string } {
  if (!isObj(x) || x.v !== 1) return { ok: false, reason: 'not a report' }
  if (x.kind !== 'ok' && x.kind !== 'problem') return { ok: false, reason: 'unknown kind' }
  if (typeof x.app !== 'string' || !VERSION.test(x.app)) return { ok: false, reason: 'bad version' }
  if (!OS.includes(x.os as UsagePing['os'])) return { ok: false, reason: 'bad os' }
  const str = (v: unknown, max: number): string | null =>
    typeof v === 'string' && v.length <= max ? v : null
  const title = str(x.title, 200)
  const body = str(x.body, MAX_BODY_LENGTH + 1000)
  const contact = str(x.contact ?? '', 200)
  if (title === null || body === null || contact === null) return { ok: false, reason: 'text too long' }
  if (x.kind === 'problem' && !body.trim()) return { ok: false, reason: 'empty report' }
  if (!Array.isArray(x.attachments) || x.attachments.length > MAX_ATTACHMENTS + 12)
    return { ok: false, reason: 'too many files' }
  const attachments: FeedbackAttachment[] = []
  let total = body.length
  for (const a of x.attachments as unknown[]) {
    if (!isObj(a) || typeof a.name !== 'string' || typeof a.data !== 'string')
      return { ok: false, reason: 'bad file' }
    const bytes = a.kind === 'image' ? base64Bytes(a.data) : new TextEncoder().encode(a.data)
    if (!bytes) return { ok: false, reason: `${a.name}: bad picture data` }
    total += bytes.length
    if (total > MAX_FEEDBACK_BYTES) return { ok: false, reason: 'the files are larger than 15 MB together' }
    const check = checkAttachment(a.name, bytes)
    if (!check.ok) return { ok: false, reason: `${a.name}: ${check.reason}` }
    if (check.kind !== a.kind) return { ok: false, reason: `${a.name}: wrong file type` }
    attachments.push({ name: check.uploadName, kind: check.kind, data: a.data })
  }
  return {
    ok: true,
    post: {
      v: 1,
      kind: x.kind,
      app: x.app,
      os: x.os as UsagePing['os'],
      title,
      body,
      contact: contact.trim(),
      attachments
    }
  }
}

// ───────────────────────────────────────── when to ask "does everything work?"

export interface CheckInState {
  /** G-code saves so far. */
  exports: number
  /** When the last check-in was shown (ms), or 0. */
  lastAsked: number
  /** Not before this time (ms): "ask me later". */
  snoozedUntil: number
  off: boolean
}

export const CHECK_IN_AFTER_EXPORTS = 2
export const CHECK_IN_EVERY_DAYS = 30
export const CHECK_IN_SNOOZE_DAYS = 7
const DAY = 24 * 3600 * 1000

/** Ask after the second saved G-code, then at most once a month; never after "don't ask again". */
export function shouldCheckIn(s: CheckInState, now: number): boolean {
  if (s.off || s.exports < CHECK_IN_AFTER_EXPORTS) return false
  if (now < s.snoozedUntil) return false
  return !s.lastAsked || now - s.lastAsked >= CHECK_IN_EVERY_DAYS * DAY
}

export function snoozeUntil(now: number): number {
  return now + CHECK_IN_SNOOZE_DAYS * DAY
}
