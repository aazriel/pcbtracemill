/**
 * Problem reports (D-047): what the in-app "Report a problem" window collects, which files may be
 * attached, and the text of the GitHub issue. Pure, so it is tested without Electron.
 *
 * Attachments are limited to things anyone can look at in the browser on GitHub without running
 * anything: PNG/JPEG pictures (re-encoded by the app, which also drops their EXIF data such as GPS
 * position) and plain text (G-code, Gerber, drill files, logs), which is checked byte by byte and
 * uploaded as `.txt`.
 */

export const ISSUES_NEW_URL = 'https://github.com/aazriel/pcbtracemill/issues/new'

/** The longest issue link handed to the browser; longer reports go through the clipboard. */
export const MAX_URL_LENGTH = 1900
/** GitHub refuses issue texts longer than 65 536 characters. */
export const MAX_BODY_LENGTH = 60000
export const MAX_ATTACHMENTS = 10
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024
export const MAX_TEXT_BYTES = 5 * 1024 * 1024
/** Pictures larger than this (pixels, either side) are scaled down. */
export const MAX_IMAGE_SIDE = 2560

export const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg']
/** Text files that help with a report: G-code, board files, project, logs. */
export const TEXT_EXTENSIONS = [
  'nc',
  'ngc',
  'gcode',
  'gc',
  'tap',
  'cnc',
  'txt',
  'log',
  'csv',
  'json',
  'tmill',
  'gbr',
  'ger',
  'gtl',
  'gbl',
  'gko',
  'gm1',
  'gml',
  'gm',
  'gto',
  'gbo',
  'gts',
  'gbs',
  'gtp',
  'gbp',
  'gbx',
  'cmp',
  'sol',
  'art',
  'pho',
  'g1',
  'g2',
  'drl',
  'xln',
  'exc',
  'drd'
]

/** Where in the work the problem showed up. */
export const PROCESS_PARTS = [
  { id: 'start', label: 'Installing or starting PCB TraceMill' },
  { id: 'board', label: '1. Board: importing the design files' },
  { id: 'manufacture', label: '2. Manufacture: machine, material, tools, steps' },
  { id: 'simulation', label: '3. Simulation' },
  { id: 'export', label: '4. Export: saving the files' },
  { id: 'autolevel', label: 'Auto-levelling (probing)' },
  { id: 'machining', label: 'Running the files on my machine' },
  { id: 'other', label: 'Something else' }
] as const
export type ProcessPart = (typeof PROCESS_PARTS)[number]['id']

/** The program that sends the files to the machine. */
export const CONTROL_PROGRAMS = [
  'Not run on the machine yet',
  'Candle (GRBL)',
  'Universal Gcode Sender (GRBL)',
  'bCNC (GRBL)',
  'CNCjs (GRBL)',
  'OpenBuilds Control (GRBL)',
  'Carbide Motion',
  'gSender',
  'Mach3',
  'Mach4',
  'LinuxCNC',
  'Other'
] as const

/** What helps most for each part of the work, shown under the choice. */
export const PART_HINTS: Record<ProcessPart, string> = {
  start:
    'Say which installer you used (setup .exe, portable, .dmg, AppImage…) and copy any message exactly as it appears.',
  board:
    'Tell us which design program and version made the files. Ticking "my project" below sends the board files, which usually shows the problem at once.',
  manufacture:
    'Name the step (Isolation, Drill, Cutout…) and the setting that behaves oddly. A screenshot of the step window helps.',
  simulation: 'Say what looks wrong in the simulation and where on the board. A screenshot helps a lot.',
  export:
    'Say which button you pressed and what happened. Copy any error message exactly; tick "the G-code files" below.',
  autolevel:
    'Say which probing step you were at, attach the probe log your control program wrote (a .txt file) and tick "the G-code files".',
  machining:
    'Say what the machine did (did not move, wrong place, too deep, not deep enough, broke a bit…) and copy any error from the control program. A photo of the board helps a lot.',
  other: 'Tell us what you tried to do, what you expected and what happened instead.'
}

export interface ReportAnswers {
  title: string
  part: ProcessPart
  /** What happened. */
  what: string
  expected: string
  steps: string
  controlProgram: string
  /** Firmware or controller version, e.g. "GRBL 1.1h". */
  firmware: string
  /** The machine's real name when the profile in the app is a general one. */
  realMachine: string
}

export type AttachmentCheck =
  | { ok: true; kind: 'image'; format: 'png' | 'jpeg'; uploadName: string }
  | { ok: true; kind: 'text'; uploadName: string }
  | { ok: false; reason: string }

/** File name GitHub accepts and that says nothing about the computer it came from. */
export function safeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? ''
  const clean = base
    .replace(/[^A-Za-z0-9._-]+/g, '_')
    .replace(/^[._]+/, '')
    .slice(-80)
  return clean || 'file'
}

function extOf(name: string): string {
  const m = /\.([^.\\/]+)$/.exec(name)
  return m ? m[1].toLowerCase() : ''
}

const isPng = (b: Uint8Array): boolean =>
  b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47
const isJpeg = (b: Uint8Array): boolean => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff

/** Plain text: valid UTF-8 without NUL or other binary control bytes. */
export function isPlainText(bytes: Uint8Array): boolean {
  for (const b of bytes) {
    // tab, LF, VT, FF, CR and ESC are fine in text; other control bytes mean a binary file
    if (b < 0x20 && b !== 9 && b !== 10 && b !== 11 && b !== 12 && b !== 13 && b !== 27) return false
  }
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    return true
  } catch {
    return false
  }
}

/**
 * May this file go into a report? Only by its content: a picture must really be a PNG or JPEG, and a
 * text file must really be text. Everything else (programs, archives, PDFs, Office files) is refused.
 */
export function checkAttachment(name: string, bytes: Uint8Array): AttachmentCheck {
  const ext = extOf(name)
  const base = safeFileName(name)
  if (IMAGE_EXTENSIONS.includes(ext)) {
    if (bytes.length > MAX_IMAGE_BYTES) return { ok: false, reason: 'picture larger than 10 MB' }
    if (isPng(bytes)) return { ok: true, kind: 'image', format: 'png', uploadName: withExt(base, 'png') }
    if (isJpeg(bytes)) return { ok: true, kind: 'image', format: 'jpeg', uploadName: withExt(base, 'jpg') }
    return { ok: false, reason: 'not a real PNG or JPEG picture' }
  }
  if (TEXT_EXTENSIONS.includes(ext)) {
    if (bytes.length > MAX_TEXT_BYTES) return { ok: false, reason: 'text file larger than 5 MB' }
    if (!bytes.length) return { ok: false, reason: 'the file is empty' }
    if (!isPlainText(bytes)) return { ok: false, reason: 'not a plain text file' }
    return { ok: true, kind: 'text', uploadName: ext === 'txt' ? base : `${base}.txt` }
  }
  return {
    ok: false,
    reason: 'only pictures (PNG, JPG) and text files (G-code, Gerber, drill, .txt, .log) can be added'
  }
}

function withExt(name: string, ext: string): string {
  return name.replace(/\.[^.]*$/, '') + '.' + ext
}

/** Names unique within one report (photo.png, photo-2.png…). */
export function uniqueName(name: string, used: Set<string>): string {
  let out = name
  for (let i = 2; used.has(out.toLowerCase()); i++) out = name.replace(/(\.[^.]*)?$/, (e) => `-${i}${e}`)
  used.add(out.toLowerCase())
  return out
}

/** Removes the user's home folder (and with it their account name) from any text. */
export function scrubPaths(text: string): string {
  return (
    text
      // account names may contain spaces: everything up to the next folder separator goes
      .replace(/[A-Za-z]:[\\/]+(?:Users|Documents and Settings)[\\/]+[^\\/"'<>|:\r\n]+/gi, '<home>')
      .replace(/\/(?:Users|home)\/[^/"'<>\r\n]+/g, '<home>')
  )
}

/** One line per thing that helps reading the report, as `- **label:** value`. */
export interface Summary {
  [label: string]: string
}

export interface IssueInput {
  answers: ReportAnswers
  /** Short facts shown at the top (version, computer, machine…). */
  summary: Summary
  /** Everything else the app knows (settings, steps, warnings); goes into a folded section. */
  details: unknown
  /** Upload names of the files the user will drag into the issue. */
  files: string[]
}

const section = (title: string, text: string): string =>
  text.trim() ? `### ${title}\n${text.trim()}\n\n` : ''

/**
 * The issue text. The settings JSON is left out (and `detailsInBody` is false) when the text would
 * become too long for GitHub; the app then saves it as a file to attach.
 */
export function buildIssueBody(input: IssueInput, withDetails = true): string {
  const a = input.answers
  const part = PROCESS_PARTS.find((p) => p.id === a.part)?.label ?? a.part
  let body = ''
  body += section('Where in the work', part)
  body += section('What happened', a.what)
  body += section('What I expected', a.expected)
  body += section('How to make it happen again', a.steps)
  const facts: Summary = { ...input.summary }
  if (a.realMachine.trim()) facts['My machine'] = a.realMachine.trim()
  if (a.controlProgram) facts['Control program'] = a.controlProgram
  if (a.firmware.trim()) facts['Controller / firmware'] = a.firmware.trim()
  body += section(
    'Setup',
    Object.entries(facts)
      .map(([k, v]) => `- **${k}:** ${v}`)
      .join('\n')
  )
  if (input.files.length)
    body += section(
      'Files',
      input.files.map((f) => `- ${f}`).join('\n') + '\n\n_Drag the files from the report folder here._'
    )
  if (withDetails) {
    body +=
      '<details><summary>Settings and configuration (collected by PCB TraceMill)</summary>\n\n```json\n' +
      JSON.stringify(input.details, null, 1) +
      '\n```\n</details>\n\n'
  }
  body += '_Sent with Help → Report a Problem in PCB TraceMill._\n'
  return scrubPaths(body)
}

/** The issue text, with the settings inside when it fits GitHub's limit. */
export function issueText(input: IssueInput): { body: string; detailsInBody: boolean } {
  const full = buildIssueBody(input, true)
  if (full.length <= MAX_BODY_LENGTH) return { body: full, detailsInBody: true }
  return { body: buildIssueBody(input, false), detailsInBody: false }
}

/** The settings as a text file, for reports too long to hold them. */
export function detailsFile(details: unknown): string {
  return scrubPaths(JSON.stringify(details, null, 2)) + '\n'
}

/**
 * The link that opens a new issue. A long report does not fit a link (Windows cuts long ones), so then
 * the text box asks the user to paste: the app has put the report on the clipboard.
 */
export function issueUrl(title: string, body: string, pasteKey: string): { url: string; prefilled: boolean } {
  const t = (title.trim() || 'Problem report').slice(0, 200)
  const full = `${ISSUES_NEW_URL}?labels=bug&title=${encodeURIComponent(t)}&body=${encodeURIComponent(body)}`
  if (full.length <= MAX_URL_LENGTH) return { url: full, prefilled: true }
  const note = `Click here, press ${pasteKey}+A and then ${pasteKey}+V: PCB TraceMill has copied your report.`
  return {
    url: `${ISSUES_NEW_URL}?labels=bug&title=${encodeURIComponent(t)}&body=${encodeURIComponent(note)}`,
    prefilled: false
  }
}

/** Missing answers, in the order of the form (empty when the report can be sent). */
export function missingAnswers(a: ReportAnswers): string[] {
  const out: string[] = []
  if (a.title.trim().length < 5) out.push('a short title')
  if (a.what.trim().length < 15) out.push('what happened (a sentence or two)')
  return out
}
