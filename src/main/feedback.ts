/**
 * Sends anonymous usage data and private reports to the receiver (D-048). Checked here again with
 * the same rules the receiver uses, so nothing else can leave through this door.
 */
import { app, ipcMain, net } from 'electron'
import { validateFeedback, validateUsage } from '@core/feedback'
import { FEEDBACK_URL } from '../shared/feedback'

type Result = { ok: boolean; id?: string; error?: string }

export function registerFeedbackIpc(): void {
  ipcMain.handle('feedback:send', async (_e, kind: unknown, payload: unknown): Promise<Result> => {
    if (!FEEDBACK_URL) return { ok: false, error: 'Sending is not available in this version.' }
    let body: unknown
    if (kind === 'usage') body = validateUsage(payload)
    else if (kind === 'feedback') {
      const v = validateFeedback(payload)
      if (!v.ok) return { ok: false, error: v.reason }
      body = v.post
    }
    if (!body) return { ok: false, error: 'nothing to send' }
    if (!net.isOnline()) return { ok: false, error: 'This computer is offline.' }
    try {
      const res = await net.fetch(`${FEEDBACK_URL}/v1/${kind}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'user-agent': `PCB-TraceMill/${app.getVersion()}` },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(kind === 'usage' ? 8000 : 90000)
      })
      const answer = (await res.json().catch(() => ({}))) as { id?: string; error?: string }
      return res.ok
        ? { ok: true, id: answer.id }
        : { ok: false, error: answer.error ?? `error ${res.status}` }
    } catch {
      return { ok: false, error: 'Could not reach the server. Check the internet connection and try again.' }
    }
  })
}
