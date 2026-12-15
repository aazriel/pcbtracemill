/**
 * Help → Report a Problem (D-047). Guides the user through a useful report, adds the settings the app
 * knows, lets them add pictures and text files (checked, see @core/report), saves everything in a
 * report folder and opens a new GitHub issue. The app itself sends nothing.
 */
import { useEffect, useMemo, useState } from 'react'
import {
  Bug,
  Camera,
  Check,
  FileText,
  FolderOpen,
  ImageIcon,
  Loader2,
  Paperclip,
  Send,
  X
} from 'lucide-react'
import { Dialog } from '@renderer/components/ui/dialog'
import { Button } from '@renderer/components/ui/button'
import { SelectField, Switch, TextField } from '@renderer/components/ui/fields'
import { useUi } from '@renderer/store/ui'
import { toProject, useProject } from '@renderer/store/project'
import { serializeProject } from '@core/project'
import { APP_VERSION } from '@shared/version'
import {
  CONTROL_PROGRAMS,
  MAX_ATTACHMENTS,
  PART_HINTS,
  PROCESS_PARTS,
  buildIssueBody,
  detailsFile,
  issueText,
  issueUrl,
  missingAnswers,
  safeFileName,
  scrubPaths,
  uniqueName,
  type ProcessPart,
  type ReportAnswers
} from '@core/report'
import type { ReportAttachment, ReportSystemInfo } from '@shared/ipc-types'
import { collectReport, currentGcodeFiles } from './collect'
import { osName } from '@core/feedback'
import { feedbackAvailable } from '@renderer/feedback/feedback'

type Added = ReportAttachment & { key: number }
let nextKey = 0

const EMPTY: Omit<ReportAnswers, 'part'> = {
  title: '',
  what: '',
  expected: '',
  steps: '',
  controlProgram: CONTROL_PROGRAMS[0],
  firmware: '',
  realMachine: ''
}

type Method = 'github' | 'private' | 'save'

interface Sent {
  method: Method
  folder: string
  prefilled: boolean
  files: number
}

export function ReportDialog(): React.JSX.Element {
  const open = useUi((s) => s.reportOpen)
  const stage = useUi((s) => s.stage)
  const setUi = useUi((s) => s.set)
  const machine = useProject((s) => s.machine)
  const gcodeCount = useUi((s) => s.cam?.files.length ?? 0)
  const hasLayers = useProject((s) => s.layers.length > 0)
  const [answers, setAnswers] = useState<ReportAnswers>({ ...EMPTY, part: stage })
  const [added, setAdded] = useState<Added[]>([])
  const [withGcode, setWithGcode] = useState(true)
  const [withProject, setWithProject] = useState(false)
  const [sys, setSys] = useState<ReportSystemInfo | null>(null)
  const [capturing, setCapturing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState<Sent | null>(null)
  const [tried, setTried] = useState(false)
  const [method, setMethod] = useState<Method>('github')
  const [contact, setContact] = useState('')
  const prefill = useUi((s) => s.reportPrefill)
  const api = window.tracemill
  const mod = api?.platform === 'darwin' ? 'Cmd' : 'Ctrl'

  useEffect(() => {
    if (!open) return
    void api?.reportSystemInfo().then(setSys)
    // start at the part of the work the user is in, unless they already chose one
    setAnswers((a) => (a.what || a.title ? a : { ...a, part: stage }))
    // opened from an error message: start the description with it
    if (prefill) {
      setAnswers((a) =>
        a.what
          ? a
          : {
              ...a,
              what: `PCB TraceMill said: "${prefill}"

`
            }
      )
      setUi({ reportPrefill: null })
    }
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  const set = (patch: Partial<ReportAnswers>): void => setAnswers((a) => ({ ...a, ...patch }))
  const good = added.filter((a): a is Added & { ok: true } => a.ok)
  const missing = missingAnswers(answers)

  const add = (files: ReportAttachment[]): void =>
    setAdded((cur) => {
      const room = MAX_ATTACHMENTS - cur.filter((c) => c.ok).length
      let okLeft = room
      const next = files.map((f): Added => {
        if (f.ok && okLeft-- <= 0)
          return { name: f.name, ok: false, reason: `at most ${MAX_ATTACHMENTS} files`, key: nextKey++ }
        return { ...f, key: nextKey++ }
      })
      return [...cur, ...next]
    })

  const capture = async (): Promise<void> => {
    if (!api) return
    setCapturing(true)
    // let the report window disappear before the picture is taken
    await new Promise((r) => setTimeout(r, 350))
    try {
      const png = await api.reportCapture()
      if (png)
        add([
          {
            name: 'PCB TraceMill window',
            ok: true,
            kind: 'image',
            uploadName: `tracemill-${stage}.png`,
            data: png
          }
        ])
    } finally {
      setCapturing(false)
    }
  }

  const { summary, details } = useMemo(
    () => (open ? collectReport(sys) : { summary: {}, details: {} }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [open, sys, stage]
  )

  /** Everything that goes into the report folder, with unique names. */
  const buildFiles = (): { name: string; data: string; encoding: 'utf8' | 'base64' }[] => {
    const used = new Set<string>(['report.md', 'tracemill-settings.txt'])
    const out: { name: string; data: string; encoding: 'utf8' | 'base64' }[] = []
    for (const a of good)
      out.push({
        name: uniqueName(a.uploadName, used),
        data: a.data,
        encoding: a.kind === 'image' ? 'base64' : 'utf8'
      })
    if (withGcode)
      for (const f of currentGcodeFiles())
        out.push({ name: uniqueName(`${safeFileName(f.name)}.txt`, used), data: f.text, encoding: 'utf8' })
    if (withProject) {
      const p = useProject.getState()
      if (p.machine && p.material)
        out.push({
          name: uniqueName(`${safeFileName(p.name)}.tmill.txt`, used),
          data: scrubPaths(serializeProject(toProject(p), APP_VERSION)),
          encoding: 'utf8'
        })
    }
    return out
  }

  /** Straight to the developer, no account: text, settings and files in one message (D-048). */
  const sendPrivately = async (): Promise<void> => {
    const files = buildFiles()
    const input = { answers, summary, details, files: files.map((f) => f.name) }
    const first = issueText(input)
    let body = first.body
    if (!first.detailsInBody) {
      files.push({ name: 'tracemill-settings.txt', data: detailsFile(details), encoding: 'utf8' })
      body = buildIssueBody({ ...input, files: files.map((f) => f.name) }, false)
    }
    const r = await api!.feedbackSend('feedback', {
      v: 1,
      kind: 'problem',
      app: APP_VERSION,
      os: osName(api!.platform),
      title: answers.title.trim(),
      body,
      contact: contact.trim(),
      attachments: files.map((f) => ({
        name: f.name,
        kind: f.encoding === 'base64' ? 'image' : 'text',
        data: f.data
      }))
    })
    if (!r.ok) throw new Error(`Not sent: ${r.error ?? 'unknown error'}. You can send it on GitHub instead.`)
    setSent({ method: 'private', folder: '', prefilled: false, files: files.length })
  }

  const send = async (): Promise<void> => {
    setTried(true)
    if (!api || missing.length) return
    setBusy(true)
    setError(null)
    const github = method === 'github'
    try {
      if (method === 'private') return await sendPrivately()
      const files = buildFiles()
      const input = { answers, summary, details, files: files.map((f) => f.name) }
      const first = issueText(input)
      let body = first.body
      if (!first.detailsInBody) {
        // too long for GitHub: the settings go into a file of their own
        files.push({ name: 'tracemill-settings.txt', data: detailsFile(details), encoding: 'utf8' })
        body = buildIssueBody({ ...input, files: files.map((f) => f.name) }, false)
      }
      const folder = await api.reportSave({
        files: [...files, { name: 'report.md', data: `# ${answers.title}\n\n${body}`, encoding: 'utf8' }]
      })
      await api.reportCopy(body)
      const link = issueUrl(answers.title, body, mod)
      await api.reportOpen({
        url: github ? link.url : undefined,
        folder: files.length || !github ? folder : undefined
      })
      setSent({ method, folder, prefilled: link.prefilled, files: files.length })
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const close = (): void => {
    setUi({ reportOpen: false })
    if (sent) {
      setSent(null)
      setAnswers({ ...EMPTY, part: stage })
      setAdded([])
      setWithProject(false)
      setTried(false)
      setContact('')
    }
  }

  const preview = useMemo(() => {
    if (!open || sent) return ''
    const names = [
      ...good.map((a) => a.uploadName),
      ...(withGcode ? currentGcodeFiles().map((f) => `${safeFileName(f.name)}.txt`) : []),
      ...(withProject ? [`${safeFileName(useProject.getState().name)}.tmill.txt`] : [])
    ]
    return issueText({ answers, summary, details, files: names }).body
  }, [open, sent, answers, summary, details, good, withGcode, withProject])

  return (
    <Dialog
      open={open && !capturing}
      onOpenChange={(o) => (o ? undefined : close())}
      title={
        <span className="flex items-center gap-2">
          <Bug className="size-5 text-amber-300" /> Report a problem
        </span>
      }
      description={
        sent
          ? undefined
          : 'Tell us what went wrong. PCB TraceMill adds your machine, material, tools and steps, so we see what you saw.'
      }
      className="w-[min(94vw,860px)]"
      footer={
        sent ? (
          <Button onClick={close} data-testid="report-close">
            Close
          </Button>
        ) : (
          <>
            {tried && missing.length > 0 && (
              <span className="mr-auto text-xs text-amber-300" data-testid="report-missing">
                Please add {missing.join(' and ')}.
              </span>
            )}
            {error && <span className="mr-auto text-xs text-rose-400">{error}</span>}
            <Button onClick={() => void send()} disabled={busy || !api} data-testid="report-send">
              {busy ? <Loader2 className="animate-spin" /> : method === 'save' ? <FolderOpen /> : <Send />}
              {method === 'github'
                ? 'Open GitHub to send it'
                : method === 'private'
                  ? busy
                    ? 'Sending…'
                    : 'Send privately'
                  : 'Save the report'}
            </Button>
          </>
        )
      }
    >
      {sent ? (
        <SentSteps sent={sent} mod={mod} />
      ) : (
        <div className="flex flex-col gap-4 text-sm" data-testid="report-dialog">
          <TextField
            label="Short title"
            value={answers.title}
            onChange={(v) => set({ title: v })}
            placeholder="e.g. Drill does not go down on my 3018 with Candle"
            error={tried && answers.title.trim().length < 5 ? 'a few words, please' : null}
          />
          <div className="grid grid-cols-[1fr_1.3fr] gap-3">
            <SelectField<ProcessPart>
              label="Where in the work did it happen?"
              value={answers.part}
              onChange={(v) => set({ part: v })}
              options={PROCESS_PARTS.map((p) => ({ value: p.id, label: p.label }))}
            />
            <div
              className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs text-sky-100"
              data-testid="report-hint"
            >
              <span className="font-semibold">What helps here: </span>
              {PART_HINTS[answers.part]}
            </div>
          </div>
          <TextField
            label="What happened?"
            multiline
            value={answers.what}
            onChange={(v) => set({ what: v })}
            placeholder="What did you do, and what happened? Copy error messages exactly."
            error={tried && answers.what.trim().length < 15 ? 'a sentence or two, please' : null}
          />
          <div className="grid grid-cols-2 gap-3">
            <TextField
              label="What did you expect?"
              multiline
              value={answers.expected}
              onChange={(v) => set({ expected: v })}
              placeholder="e.g. the drill should go down into every hole"
            />
            <TextField
              label="How can we make it happen again? (optional)"
              multiline
              value={answers.steps}
              onChange={(v) => set({ steps: v })}
              placeholder={'1. Import the KiCad files\n2. Press Recipe\n3. …'}
            />
          </div>

          <div className="rounded-lg border border-slate-700 bg-slate-800/40 p-3">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
              Your machine
            </div>
            <div className="mb-2 text-xs text-slate-300">
              In PCB TraceMill:{' '}
              <span className="font-semibold text-slate-100">{machine?.name ?? 'no machine chosen yet'}</span>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <TextField
                label="Its real name, if different"
                value={answers.realMachine}
                onChange={(v) => set({ realMachine: v })}
                placeholder="e.g. Genmitsu 3018-PROVer"
              />
              <SelectField
                label="Program that runs the files"
                value={answers.controlProgram}
                onChange={(v) => set({ controlProgram: v })}
                options={CONTROL_PROGRAMS.map((c) => ({ value: c, label: c }))}
              />
              <TextField
                label="Controller / firmware (if known)"
                value={answers.firmware}
                onChange={(v) => set({ firmware: v })}
                placeholder="e.g. GRBL 1.1h, GRBL 0.9j"
              />
            </div>
          </div>

          <Attachments
            added={added}
            onAdd={add}
            onRemove={(key) => setAdded((cur) => cur.filter((a) => a.key !== key))}
            onCapture={() => void capture()}
          />

          <div className="flex flex-col gap-2 rounded-lg border border-slate-700 bg-slate-800/40 p-3">
            <Switch
              label={
                gcodeCount
                  ? `Add the G-code files PCB TraceMill makes now (${gcodeCount})`
                  : 'Add the G-code files (none generated yet)'
              }
              checked={withGcode && gcodeCount > 0}
              disabled={!gcodeCount}
              onChange={setWithGcode}
            />
            <Switch
              label="Add my project (board files, machine, tools, steps) – the fastest way for us to see the problem"
              checked={withProject && hasLayers}
              disabled={!hasLayers || !machine}
              onChange={setWithProject}
            />
            {withProject && hasLayers && (
              <p className="text-[11px] text-amber-300">
                Your board design will be visible to everyone on GitHub. Leave this off if it is private.
              </p>
            )}
          </div>

          <details className="rounded-lg border border-slate-700 bg-slate-800/40 px-3 py-2">
            <summary className="cursor-pointer text-xs font-semibold text-slate-300">
              See exactly what will be sent
            </summary>
            <pre
              className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap text-[11px] text-slate-300"
              data-testid="report-preview"
            >
              {preview}
            </pre>
          </details>
          <SendMethod method={method} onMethod={setMethod} contact={contact} onContact={setContact} />
        </div>
      )}
    </Dialog>
  )
}

function Attachments({
  added,
  onAdd,
  onRemove,
  onCapture
}: {
  added: Added[]
  onAdd: (f: ReportAttachment[]) => void
  onRemove: (key: number) => void
  onCapture: () => void
}): React.JSX.Element {
  const api = window.tracemill
  const [over, setOver] = useState(false)
  return (
    <div
      className={`rounded-lg border border-dashed p-3 ${over ? 'border-sky-400 bg-sky-500/10' : 'border-slate-600 bg-slate-800/40'}`}
      onDragOver={(e) => {
        e.preventDefault()
        e.stopPropagation()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        e.stopPropagation()
        setOver(false)
        if (!api) return
        const paths = Array.from(e.dataTransfer.files).map((f) => api.pathForFile(f))
        void api.reportReadFiles(paths).then(onAdd)
      }}
      data-testid="report-files"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Paperclip className="size-4 text-slate-400" />
        <span className="text-xs font-semibold text-slate-200">Pictures and files</span>
        <span className="text-xs text-slate-400">– drop them here, or</span>
        <Button size="sm" variant="secondary" onClick={() => void api?.reportPickFiles().then(onAdd)}>
          Add files…
        </Button>
        <Button size="sm" variant="secondary" onClick={onCapture} data-testid="report-capture">
          <Camera /> Add a picture of PCB TraceMill
        </Button>
      </div>
      <p className="mt-1.5 text-[11px] text-slate-400">
        Screenshots and photos (PNG, JPG), G-code, Gerber and drill files, probe logs (.txt). Programs, ZIP,
        PDF and Office files cannot be added, so anyone can safely look at the report in the browser.
      </p>
      {added.length > 0 && (
        <ul className="mt-2 flex flex-col gap-1" data-testid="report-file-list">
          {added.map((a) => (
            <li
              key={a.key}
              className={`flex items-center gap-2 rounded px-2 py-1 text-xs ${a.ok ? 'bg-slate-900/60' : 'bg-rose-500/10 text-rose-300'}`}
            >
              {a.ok ? (
                a.kind === 'image' ? (
                  <img
                    src={`data:image/${a.uploadName.endsWith('.jpg') ? 'jpeg' : 'png'};base64,${a.data}`}
                    alt=""
                    className="h-8 w-12 rounded object-cover"
                  />
                ) : (
                  <FileText className="size-4 text-slate-400" />
                )
              ) : (
                <ImageIcon className="size-4 opacity-0" />
              )}
              <span className="min-w-0 flex-1 truncate">
                {a.name}
                {!a.ok && <span> – not added: {a.reason}</span>}
              </span>
              <button
                className="rounded p-0.5 text-slate-400 hover:bg-slate-700 hover:text-slate-100"
                aria-label={`Remove ${a.name}`}
                onClick={() => onRemove(a.key)}
              >
                <X className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function SentSteps({ sent, mod }: { sent: Sent; mod: string }): React.JSX.Element {
  const step = (n: number, text: React.ReactNode): React.JSX.Element => (
    <li className="flex gap-3">
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-sky-600 text-xs font-bold">
        {n}
      </span>
      <span className="pt-0.5">{text}</span>
    </li>
  )
  return (
    <div className="flex flex-col gap-4 text-sm" data-testid="report-sent">
      <p className="flex items-center gap-2 font-semibold text-emerald-300">
        <Check className="size-5" />{' '}
        {sent.method === 'private'
          ? 'Sent. Thank you!'
          : `Your report is ready${sent.method === 'github' ? ' – almost sent' : ''}.`}
      </p>
      {sent.method === 'private' ? (
        <p>
          Your report{sent.files ? ` and ${sent.files} file${sent.files === 1 ? '' : 's'}` : ''} reached the
          developer. If you left an e-mail address, you may get an answer there.
        </p>
      ) : sent.method === 'github' ? (
        <ol className="flex flex-col gap-3">
          {step(
            1,
            sent.prefilled
              ? 'GitHub opened in your browser with your report filled in. Sign in if it asks.'
              : `GitHub opened in your browser. Click into the big text box, press ${mod}+A and then ${mod}+V: your report is on the clipboard.`
          )}
          {sent.files > 0 &&
            step(
              2,
              `A folder opened with ${sent.files} file${sent.files === 1 ? '' : 's'}. Drag them into the text box on GitHub (not report.md, that text is already there).`
            )}
          {step(sent.files > 0 ? 3 : 2, 'Press "Create" (or "Submit new issue"). Thank you!')}
        </ol>
      ) : (
        <p>The report and its files are in this folder (it opened for you). Send it whenever you like.</p>
      )}
      {sent.folder && (
        <code className="rounded bg-slate-800 px-2 py-1 text-xs text-slate-300">{sent.folder}</code>
      )}
    </div>
  )
}

/** How the report gets to the developer: GitHub (the default), privately, or only saved. */
function SendMethod({
  method,
  onMethod,
  contact,
  onContact
}: {
  method: Method
  onMethod: (m: Method) => void
  contact: string
  onContact: (v: string) => void
}): React.JSX.Element {
  const options: { id: Method; title: string; text: string }[] = [
    {
      id: 'github',
      title: 'On GitHub (recommended)',
      text: 'Public, so others with the same problem find it and you can follow the answer. Needs a free GitHub account.'
    },
    ...(feedbackAvailable()
      ? [
          {
            id: 'private' as const,
            title: 'Privately to the developer',
            text: 'No account needed. Only the developer sees it. Add an e-mail address below if you want an answer.'
          }
        ]
      : []),
    {
      id: 'save',
      title: 'Only save it',
      text: 'Keeps the report and its files in Documents › PCB TraceMill reports, to send later or by other means.'
    }
  ]
  return (
    <div className="flex flex-col gap-2" data-testid="report-method">
      <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">
        How do you want to send it?
      </div>
      <div className={`grid gap-2 ${options.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            onClick={() => onMethod(o.id)}
            data-testid={`report-method-${o.id}`}
            aria-pressed={method === o.id}
            className={`rounded-lg border p-2.5 text-left transition-colors ${
              method === o.id
                ? 'border-sky-500 bg-sky-500/15'
                : 'border-slate-700 bg-slate-800/40 hover:border-slate-500'
            }`}
          >
            <div className="text-xs font-semibold text-slate-100">{o.title}</div>
            <div className="mt-1 text-[11px] leading-snug text-slate-400">{o.text}</div>
          </button>
        ))}
      </div>
      {method === 'private' && (
        <TextField
          label="Your e-mail, only if you want an answer (optional)"
          value={contact}
          onChange={onContact}
          placeholder="Leave empty to stay anonymous"
        />
      )}
      <p className="text-[11px] leading-relaxed text-slate-400">
        Nothing leaves your computer before you press the button below. The report holds no names or folder
        paths.
      </p>
    </div>
  )
}
