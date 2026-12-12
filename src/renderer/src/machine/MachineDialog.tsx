import { useMemo, useState } from 'react'
import { Check, Search, X } from 'lucide-react'
import type { MachineProfile, PostProcessorId } from '@core/model/types'
import { MACHINE_PRESETS, createCustomMachine, machineMatches, validateMachine } from '@core/machines'
import { Button } from '@renderer/components/ui/button'
import { Dialog } from '@renderer/components/ui/dialog'
import { AddMachineCard, MachineCard } from './MachineCard'
import { MachineDetail } from './MachineDetail'
import { useCustomMachines } from './customMachines'
import { cn } from '@renderer/lib/utils'
import { ControllerIcon } from './MachineArt'

/** "Which control program do you use?" filter: the quickest way to the right G-code dialect. */
const CONTROLLER_FILTERS: { id: PostProcessorId | 'all'; label: string; hint?: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'mach3', label: 'Mach3 / Mach4' },
  { id: 'grbl', label: 'GRBL', hint: 'Candle, UGS, bCNC, CNCjs, OpenBuilds' },
  { id: 'linuxcnc', label: 'LinuxCNC' },
  { id: 'generic', label: 'Other' }
]

/**
 * Machine chooser: a single list of built-in presets and the user's own machines on the left, the full
 * profile of the selected one on the right. Rendered only while open (so state resets on every open).
 */
export function MachineDialog({
  current,
  onUse,
  onClose
}: {
  current: MachineProfile | null
  onUse: (m: MachineProfile) => void
  onClose: () => void
}): React.JSX.Element {
  const { machines: saved, setMachines } = useCustomMachines()
  const [selectedId, setSelectedId] = useState<string>(current?.id ?? MACHINE_PRESETS[0].id)
  // A custom machine that came with an opened project but is not in this computer's list yet.
  const [projectOnly, setProjectOnly] = useState<MachineProfile | null>(
    current && !current.builtIn ? current : null
  )

  const custom = useMemo(() => {
    const extra = projectOnly && !saved.some((m) => m.id === projectOnly.id) ? [projectOnly] : []
    return [...extra, ...saved]
  }, [saved, projectOnly])

  const all = useMemo(() => [...MACHINE_PRESETS, ...custom], [custom])
  const [ctl, setCtl] = useState<PostProcessorId | 'all'>('all')
  const [query, setQuery] = useState('')
  const shown = (m: MachineProfile): boolean =>
    (ctl === 'all' || m.postProcessor === ctl) && machineMatches(m, query)
  const presetsShown = MACHINE_PRESETS.filter(shown)
  const customShown = custom.filter(shown)
  const selected = all.find((m) => m.id === selectedId) ?? all[0]
  const errors = useMemo(() => validateMachine(selected), [selected])

  const upsert = (m: MachineProfile): void => {
    const i = saved.findIndex((x) => x.id === m.id)
    if (projectOnly?.id === m.id) setProjectOnly(m)
    setMachines(i >= 0 ? saved.map((x) => (x.id === m.id ? m : x)) : [m, ...saved])
  }
  const add = (base?: MachineProfile): void => {
    const m = createCustomMachine(base)
    setMachines([...saved, m])
    setSelectedId(m.id)
  }
  const remove = (id: string): void => {
    const m = custom.find((x) => x.id === id)
    if (!m || !confirm(`Delete the machine "${m.name}"? This cannot be undone.`)) return
    setMachines(saved.filter((x) => x.id !== id))
    if (projectOnly?.id === id) setProjectOnly(null)
    setSelectedId(current && current.id !== id ? current.id : MACHINE_PRESETS[0].id)
  }

  const isInUse = (m: MachineProfile): boolean => !!current && current.id === m.id
  const pendingChanges =
    !!current && current.id === selected.id && JSON.stringify(current) !== JSON.stringify(selected)

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Choose your machine"
      description="Pick the CNC machine you will mill on. Its settings decide what kind of G-code file is written and which safety limits are checked."
      className="w-[min(96vw,1060px)]"
      bodyClassName="overflow-hidden"
      footer={
        <>
          <div className="mr-auto text-xs text-slate-400">
            {errors.length ? (
              <span className="text-rose-400">Fix the highlighted settings to use this machine.</span>
            ) : pendingChanges ? (
              <span className="text-amber-300">
                You changed the machine in use — click “Use this machine” to apply.
              </span>
            ) : (
              <>
                Selected: <span className="text-slate-200">{selected.name}</span>
              </>
            )}
          </div>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="success"
            disabled={errors.length > 0}
            data-testid="machine-use"
            onClick={() => {
              onUse(selected)
              onClose()
            }}
          >
            <Check /> Use this machine
          </Button>
        </>
      }
    >
      <div
        data-testid="machine-dialog"
        className="grid h-[min(66vh,700px)] grid-cols-[minmax(0,1fr)_minmax(0,480px)] gap-4"
      >
        <div className="min-h-0 overflow-y-auto pr-1">
          <label className="relative mb-3 block">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={query}
              autoFocus
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search your machine: 3018, Shapeoko, LongMill, 6040…"
              aria-label="Search machines by name"
              data-testid="machine-search"
              className="h-9 w-full rounded-md border border-slate-700 bg-slate-950 pl-8 pr-8 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-100"
              >
                <X className="size-4" />
              </button>
            )}
          </label>
          <div className="mb-3 flex flex-col gap-1.5" data-testid="machine-filter">
            <span className="text-xs font-medium text-slate-300">Which program controls your machine?</span>
            <div className="flex flex-wrap gap-1.5">
              {CONTROLLER_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={ctl === f.id}
                  title={f.hint}
                  data-testid={`machine-filter-${f.id}`}
                  onClick={() => setCtl(f.id)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border py-0.5 pl-1 pr-2.5 text-xs transition-colors',
                    ctl === f.id
                      ? 'border-sky-400 bg-sky-500/20 text-sky-100'
                      : 'border-slate-700 text-slate-300 hover:border-slate-500 hover:text-slate-100'
                  )}
                >
                  {f.id === 'all' ? (
                    <span className="pl-1.5" />
                  ) : (
                    <ControllerIcon post={f.id} className="size-[18px]" />
                  )}
                  {f.label}
                </button>
              ))}
            </div>
            {ctl === 'grbl' && (
              <span className="text-[11px] text-slate-500">
                GRBL machines are run from Candle, UGS, bCNC, CNCjs or OpenBuilds Control.
              </span>
            )}
          </div>
          <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Built-in machines ({presetsShown.length})
          </h3>
          {presetsShown.length === 0 && (
            <p
              className="mb-2 rounded-lg border border-slate-800 p-3 text-xs text-slate-400"
              data-testid="machine-none"
            >
              No built-in machine matches. Pick the closest machine of the same kind and control program and
              use
              <span className="text-slate-200"> Duplicate &amp; customise</span>, or add your own below.
            </p>
          )}
          <div className="flex flex-col gap-2">
            {presetsShown.map((m) => (
              <MachineCard
                key={m.id}
                machine={m}
                selected={m.id === selected.id}
                inUse={isInUse(m)}
                onSelect={() => setSelectedId(m.id)}
              />
            ))}
          </div>
          <h3 className="mb-2 mt-4 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Your machines
          </h3>
          <div className="flex flex-col gap-2">
            {customShown.map((m) => (
              <MachineCard
                key={m.id}
                machine={m}
                selected={m.id === selected.id}
                inUse={isInUse(m)}
                tag={
                  projectOnly?.id === m.id && !saved.some((x) => x.id === m.id) ? 'From project' : undefined
                }
                onSelect={() => setSelectedId(m.id)}
              />
            ))}
            <AddMachineCard onClick={() => add()} />
          </div>
        </div>
        <div className="min-h-0 overflow-y-auto rounded-lg border border-slate-800 bg-slate-950/40">
          <MachineDetail
            key={selected.id}
            machine={selected}
            errors={errors}
            inUse={isInUse(selected)}
            onChange={upsert}
            onDuplicate={() => add(selected)}
            onDelete={() => remove(selected.id)}
          />
        </div>
      </div>
    </Dialog>
  )
}
