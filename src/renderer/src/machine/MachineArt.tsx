/** Small line drawings of machine kinds and coloured control-program badges, so people recognise their machine. */
import type { MachineProfile, PostProcessorId } from '@core/model/types'
import { cn } from '@renderer/lib/utils'

export type MachineShape = 'router' | 'desktop' | 'enclosed' | 'atc'

const PRESET_SHAPE: Record<string, MachineShape> = {
  'preset-mach3-router': 'router',
  'preset-grbl-3018': 'desktop',
  'preset-genmitsu-3018-prover': 'desktop',
  'preset-sienci-longmill-mk2': 'router',
  'preset-shapeoko-4': 'router',
  'preset-desktop-pcb-mill': 'enclosed',
  'preset-linuxcnc-router': 'router',
  'preset-desktop-atc': 'atc',
  'preset-generic': 'router'
}

/** Built-in machines have a fixed drawing; the user's own machines are guessed from size and tool changer. */
export function machineShape(m: MachineProfile): MachineShape {
  const preset = PRESET_SHAPE[m.id]
  if (preset) return preset
  if (m.supportsToolChange) return 'atc'
  return m.workArea.x <= 320 && m.workArea.y <= 220 ? 'desktop' : 'router'
}

const SHAPE_LABEL: Record<MachineShape, string> = {
  router: 'Gantry router',
  desktop: 'Desktop router (3018 class)',
  enclosed: 'Enclosed desktop PCB mill',
  atc: 'Desktop mill with tool changer'
}

function Shape({ shape }: { shape: MachineShape }): React.JSX.Element {
  switch (shape) {
    case 'router':
      // long bed, two side plates, a wide gantry beam and the spindle on its carriage
      return (
        <>
          <rect x="2" y="23" width="36" height="4" rx="1" />
          <rect x="11" y="21" width="18" height="2" className="fill-current opacity-40" stroke="none" />
          <rect x="5" y="8" width="3" height="15" />
          <rect x="32" y="8" width="3" height="15" />
          <rect x="4" y="5" width="32" height="4" rx="0.5" />
          <rect x="17" y="3.5" width="6" height="8" rx="0.5" />
          <rect x="18.5" y="11.5" width="3" height="6" />
          <path d="M20 17.5v3" />
        </>
      )
    case 'desktop':
      // small open frame, motor sticking up above the beam
      return (
        <>
          <rect x="9" y="25" width="22" height="3" rx="0.5" />
          <rect x="12" y="22" width="16" height="2" className="fill-current opacity-40" stroke="none" />
          <path d="M11 25V10M29 25V10" strokeWidth="2.2" />
          <rect x="10" y="10" width="20" height="3" />
          <rect x="17" y="2.5" width="6" height="5" rx="1" />
          <rect x="18" y="7.5" width="4" height="10" />
          <path d="M20 17.5v3.5" />
        </>
      )
    case 'enclosed':
      // closed box with a window, spindle and board inside
      return (
        <>
          <rect x="6" y="3" width="28" height="25" rx="3" />
          <rect x="10" y="7" width="20" height="15" rx="1" />
          <rect x="18" y="7" width="4" height="7" />
          <path d="M20 14v3.5" />
          <rect x="13" y="19" width="14" height="1.6" className="fill-current opacity-40" stroke="none" />
          <circle cx="29" cy="25" r="1" className="fill-current" stroke="none" />
          <path d="M9 28v1.5M31 28v1.5" />
        </>
      )
    case 'atc':
      // closed box with a rack of bits next to the spindle
      return (
        <>
          <rect x="5" y="3" width="30" height="25" rx="3" />
          <rect x="9" y="7" width="22" height="15" rx="1" />
          <rect x="22" y="7" width="4" height="7" />
          <path d="M24 14v3.5" />
          <path d="M12 15v4M14.5 15v4M17 15v4" strokeWidth="1.4" />
          <path d="M11 19h7" />
          <rect x="20" y="19" width="9" height="1.6" className="fill-current opacity-40" stroke="none" />
          <circle cx="30" cy="25" r="1" className="fill-current" stroke="none" />
          <path d="M8 28v1.5M32 28v1.5" />
        </>
      )
  }
}

/** Line drawing of the machine's kind (gantry router, 3018 desktop, enclosed mill, tool changer). */
export function MachineArt({
  machine,
  className
}: {
  machine: MachineProfile
  className?: string
}): React.JSX.Element {
  const shape = machineShape(machine)
  return (
    <svg
      viewBox="0 0 40 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      role="img"
      aria-label={SHAPE_LABEL[shape]}
      data-shape={shape}
    >
      <title>{SHAPE_LABEL[shape]}</title>
      <Shape shape={shape} />
    </svg>
  )
}

/** Distinct colour per control program, so "Mach3 file on a GRBL machine" stands out. */
const CONTROLLER_STYLE: Record<PostProcessorId, { label: string; cls: string }> = {
  mach3: { label: 'Mach3 / Mach4', cls: 'border-sky-400/50 bg-sky-400/15 text-sky-200' },
  grbl: { label: 'GRBL', cls: 'border-green-400/50 bg-green-400/15 text-green-200' },
  linuxcnc: { label: 'LinuxCNC', cls: 'border-orange-400/50 bg-orange-400/15 text-orange-200' },
  generic: { label: 'Generic G-code', cls: 'border-slate-400/50 bg-slate-400/15 text-slate-200' }
}

export function ControllerBadge({
  post,
  className
}: {
  post: PostProcessorId
  className?: string
}): React.JSX.Element {
  const s = CONTROLLER_STYLE[post] ?? CONTROLLER_STYLE.generic
  return (
    <span
      data-testid="controller-badge"
      className={cn(
        'inline-flex shrink-0 items-center rounded border px-1.5 text-[10px] font-semibold leading-4',
        s.cls,
        className
      )}
    >
      {s.label}
    </span>
  )
}
