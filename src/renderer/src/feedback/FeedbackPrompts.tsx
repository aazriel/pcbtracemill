/**
 * The two feedback questions (D-048): may PCB TraceMill send anonymous usage data (asked once), and
 * "does everything work?" (now and then, after saving G-code).
 */
import { useEffect, useState } from 'react'
import { BarChart3, Check, Loader2, MessageCircleQuestion, ThumbsDown, ThumbsUp, X } from 'lucide-react'
import { Dialog } from '@renderer/components/ui/dialog'
import { Button } from '@renderer/components/ui/button'
import { useUi } from '@renderer/store/ui'
import { APP_VERSION } from '@shared/version'
import { osName, type UsagePing } from '@core/feedback'
import { checkInLater, currentUsage, setConsent, useFeedback } from './feedback'

export function ConsentDialog(): React.JSX.Element {
  const open = useFeedback((s) => s.consentOpen)
  const [example, setExample] = useState<UsagePing | null>(null)
  const [show, setShow] = useState(false)
  useEffect(() => {
    if (open) void currentUsage().then(setExample)
  }, [open])
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => (o ? undefined : void setConsent(false))}
      title={
        <span className="flex items-center gap-2">
          <BarChart3 className="size-5 text-sky-300" /> Help make PCB TraceMill better?
        </span>
      }
      className="w-[min(92vw,560px)]"
      footer={
        <>
          <Button variant="secondary" onClick={() => void setConsent(false)} data-testid="consent-no">
            No, thanks
          </Button>
          <Button onClick={() => void setConsent(true)} data-testid="consent-yes">
            <Check /> Yes, send anonymous data
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 text-sm text-slate-300" data-testid="consent-dialog">
        <p>
          May PCB TraceMill send a few anonymous facts, at most once a day? They show which machines and
          control programs people use, so the right ones get tested and improved first.
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            The app version, Windows / macOS / Linux, the kind of machine (a built-in name such as
            &ldquo;Genmitsu 3018-PRO&rdquo;, or just &ldquo;custom&rdquo;), its control program and work area,
            the design program and mm / inch.
          </li>
          <li>A random number made on this computer, so one computer is counted once.</li>
          <li className="text-emerald-300">
            Never: your name, files, boards, G-code, folder names or the names you gave your machines.
          </li>
        </ul>
        <button
          className="self-start text-xs text-sky-400 hover:underline"
          onClick={() => setShow((v) => !v)}
        >
          {show ? 'Hide' : 'Show'} exactly what would be sent
        </button>
        {show && example && (
          <pre className="max-h-48 overflow-auto rounded bg-slate-950 p-2 text-[11px] text-slate-300">
            {JSON.stringify(example, null, 2)}
          </pre>
        )}
        <p className="text-xs text-slate-400">
          You can change this any time in Settings → Send anonymous usage data.
        </p>
      </div>
    </Dialog>
  )
}

/** A small card, not a window: "does everything work?" */
export function CheckInCard(): React.JSX.Element | null {
  const open = useFeedback((s) => s.checkInOpen)
  const setUi = useUi((s) => s.set)
  const [mode, setMode] = useState<'ask' | 'good' | 'sending' | 'thanks'>('ask')
  const [comment, setComment] = useState('')
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (open) {
      setMode('ask')
      setComment('')
      setError(null)
    }
  }, [open])
  if (!open) return null

  const sendGood = async (): Promise<void> => {
    const api = window.tracemill
    if (!api) return
    setMode('sending')
    const r = await api.feedbackSend('feedback', {
      v: 1,
      kind: 'ok',
      app: APP_VERSION,
      os: osName(api.platform),
      title: 'Everything works',
      body: comment.trim(),
      contact: '',
      attachments: []
    })
    if (r.ok) {
      setMode('thanks')
      setTimeout(() => useFeedback.setState({ checkInOpen: false }), 2500)
    } else {
      setError(r.error ?? 'Could not send.')
      setMode('good')
    }
  }

  return (
    <div
      className="fixed bottom-4 left-4 z-[150] w-80 rounded-xl border border-sky-700/60 bg-slate-900 p-4 text-sm shadow-2xl"
      role="dialog"
      aria-label="Does everything work?"
      data-testid="check-in"
    >
      <button
        className="absolute right-2 top-2 rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
        aria-label="Ask me later"
        onClick={() => void checkInLater()}
      >
        <X className="size-4" />
      </button>
      {mode === 'thanks' ? (
        <p className="flex items-center gap-2 text-emerald-300">
          <Check className="size-4" /> Thank you, that helps!
        </p>
      ) : mode === 'ask' ? (
        <>
          <p className="mb-3 flex items-center gap-2 pr-5 font-semibold text-slate-100">
            <MessageCircleQuestion className="size-5 text-sky-300" /> Is PCB TraceMill working well for you?
          </p>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="success"
              className="flex-1"
              onClick={() => setMode('good')}
              data-testid="check-in-good"
            >
              <ThumbsUp /> Yes
            </Button>
            <Button
              size="sm"
              variant="secondary"
              className="flex-1"
              data-testid="check-in-bad"
              onClick={() => {
                useFeedback.setState({ checkInOpen: false })
                setUi({ reportOpen: true })
              }}
            >
              <ThumbsDown /> Something is wrong
            </Button>
          </div>
          <div className="mt-3 flex justify-between text-xs">
            <button className="text-slate-400 hover:text-slate-200" onClick={() => void checkInLater()}>
              Ask me later
            </button>
            <button className="text-slate-500 hover:text-slate-300" onClick={() => void checkInLater(true)}>
              Don&rsquo;t ask again
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="mb-2 pr-5 font-semibold text-slate-100">
            Great! Anything you would like to add? (optional)
          </p>
          <textarea
            className="h-20 w-full rounded-md border border-slate-700 bg-slate-950 p-2 text-xs text-slate-100 outline-none focus:border-sky-500"
            placeholder="What you milled, what you liked, what is missing…"
            value={comment}
            maxLength={2000}
            onChange={(e) => setComment(e.target.value)}
          />
          {error && <p className="mt-1 text-xs text-rose-400">{error}</p>}
          <div className="mt-2 flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => void checkInLater()}>
              Close
            </Button>
            <Button size="sm" onClick={() => void sendGood()} disabled={mode === 'sending'}>
              {mode === 'sending' && <Loader2 className="animate-spin" />} Send anonymously
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
