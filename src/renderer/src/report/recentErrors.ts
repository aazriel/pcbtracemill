/**
 * The last warnings and errors the app showed or hit, for problem reports (D-047). Only messages are
 * kept, in memory; they leave the computer only when the user sends a report.
 */
const MAX = 25
const entries: { at: string; level: string; message: string }[] = []

export function recordError(level: 'warning' | 'error', message: string): void {
  const text = String(message).slice(0, 600)
  const last = entries[entries.length - 1]
  if (last && last.message === text) return
  entries.push({ at: new Date().toISOString().slice(11, 19), level, message: text })
  if (entries.length > MAX) entries.shift()
}

export function recentErrors(): { at: string; level: string; message: string }[] {
  return entries.slice()
}

let installed = false
/** Records errors nobody caught (they otherwise only reach the developer console). */
export function installErrorRecorder(): void {
  if (installed) return
  installed = true
  window.addEventListener('error', (e) => recordError('error', e.message || String(e.error)))
  window.addEventListener('unhandledrejection', (e) => {
    const r = e.reason as unknown
    recordError('error', r instanceof Error ? `${r.name}: ${r.message}` : String(r))
  })
}
