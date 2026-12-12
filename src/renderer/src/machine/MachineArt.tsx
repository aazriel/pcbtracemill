/** Small line drawings of machine kinds and coloured control-program badges, so people recognise their machine. */
import type { MachineProfile, PostProcessorId } from '@core/model/types'
import { machineKind, type MachineKind } from '@core/machines'
import { cn } from '@renderer/lib/utils'

export type MachineShape = MachineKind
const machineShape = machineKind

const SHAPE_LABEL: Record<MachineShape, string> = {
  router: 'Gantry router',
  desktop: 'Desktop router (3018 class)',
  enclosed: 'Enclosed desktop PCB mill',
  atc: 'Desktop mill with tool changer'
}

// Colours of the drawings (fixed, so the pictures look the same in every state)
const C = {
  alu: '#a9b6c8',
  aluDark: '#6b7a90',
  black: '#1e2633',
  blackEdge: '#56657a',
  mdf: '#c08a55',
  mdfDark: '#8a5f36',
  copper: '#e08a4a',
  copperEdge: '#f6b98a',
  spindle: '#e5ebf2',
  motor: '#0f141c',
  bit: '#facc15',
  glass: '#0b1220',
  body: '#d4dce6',
  bodyDark: '#3a4556',
  led: '#22c55e'
}

function Bit({ x, y, h }: { x: number; y: number; h: number }): React.JSX.Element {
  return <path d={`M${x} ${y}v${h}`} stroke={C.bit} strokeWidth="1.6" strokeLinecap="round" />
}

function Shape({ shape }: { shape: MachineShape }): React.JSX.Element {
  switch (shape) {
    case 'router':
      // big gantry router: long wooden bed, aluminium side plates and beam, router motor on the carriage
      return (
        <>
          <rect x="4" y="50" width="88" height="9" rx="1.5" fill={C.mdf} />
          <rect x="4" y="56" width="88" height="3" rx="1" fill={C.mdfDark} />
          <rect x="7" y="59" width="5" height="5" fill={C.aluDark} />
          <rect x="84" y="59" width="5" height="5" fill={C.aluDark} />
          <rect
            x="30"
            y="46"
            width="36"
            height="4"
            rx="0.5"
            fill={C.copper}
            stroke={C.copperEdge}
            strokeWidth="0.6"
          />
          <rect x="9" y="18" width="7" height="32" rx="1" fill={C.alu} />
          <rect x="80" y="18" width="7" height="32" rx="1" fill={C.alu} />
          <rect x="6" y="12" width="84" height="9" rx="1.5" fill={C.alu} />
          <path d="M9 16.5h78" stroke={C.aluDark} strokeWidth="1" />
          <rect x="39" y="8" width="18" height="22" rx="1.5" fill={C.aluDark} />
          <rect x="42" y="20" width="12" height="18" rx="2.5" fill={C.spindle} />
          <rect x="42" y="20" width="12" height="4" rx="1.5" fill={C.motor} />
          <rect x="46" y="38" width="4" height="3" fill={C.aluDark} />
          <Bit x={48} y={41} h={4.5} />
        </>
      )
    case 'desktop':
      // small 3018-class kit: black extrusion frame, T-slot bed, stepper on top, small DC spindle
      return (
        <>
          <rect
            x="16"
            y="56"
            width="64"
            height="6"
            rx="1"
            fill={C.black}
            stroke={C.blackEdge}
            strokeWidth="0.8"
          />
          <rect x="22" y="49" width="52" height="7" fill={C.alu} />
          <path d="M28 49v7M36 49v7M44 49v7M52 49v7M60 49v7M68 49v7" stroke={C.aluDark} strokeWidth="0.8" />
          <rect
            x="33"
            y="45"
            width="30"
            height="4"
            rx="0.5"
            fill={C.copper}
            stroke={C.copperEdge}
            strokeWidth="0.6"
          />
          <rect x="18" y="16" width="7" height="40" fill={C.black} stroke={C.blackEdge} strokeWidth="0.8" />
          <rect x="71" y="16" width="7" height="40" fill={C.black} stroke={C.blackEdge} strokeWidth="0.8" />
          <rect x="18" y="16" width="60" height="8" fill={C.black} stroke={C.blackEdge} strokeWidth="0.8" />
          <rect
            x="39"
            y="11"
            width="18"
            height="21"
            rx="1"
            fill="#334155"
            stroke={C.blackEdge}
            strokeWidth="0.8"
          />
          <rect
            x="41"
            y="2"
            width="14"
            height="10"
            rx="1"
            fill={C.motor}
            stroke={C.blackEdge}
            strokeWidth="0.8"
          />
          <rect x="43" y="27" width="10" height="12" rx="2" fill={C.spindle} />
          <rect x="46.5" y="39" width="3" height="2" fill={C.aluDark} />
          <Bit x={48} y={41} h={4} />
        </>
      )
    case 'enclosed':
      // closed desktop PCB mill: light housing, dark window with spindle and board inside, green light
      return (
        <>
          <rect x="14" y="5" width="68" height="58" rx="8" fill={C.body} />
          <rect x="14" y="5" width="68" height="8" rx="4" fill="#eef2f7" />
          <rect
            x="21"
            y="15"
            width="54"
            height="36"
            rx="3"
            fill={C.glass}
            stroke={C.aluDark}
            strokeWidth="1"
          />
          <rect x="30" y="15" width="36" height="5" fill="#334155" />
          <rect x="44" y="19" width="8" height="14" rx="1.5" fill={C.alu} />
          <Bit x={48} y={33} h={4} />
          <rect x="27" y="42" width="42" height="5" rx="1" fill="#475569" />
          <rect
            x="33"
            y="39"
            width="30"
            height="3"
            rx="0.5"
            fill={C.copper}
            stroke={C.copperEdge}
            strokeWidth="0.6"
          />
          <circle cx="73" cy="57" r="2.2" fill={C.led} />
          <rect x="22" y="55" width="14" height="3" rx="1.5" fill="#9aa7b8" />
          <rect x="18" y="63" width="8" height="3" rx="1" fill={C.aluDark} />
          <rect x="70" y="63" width="8" height="3" rx="1" fill={C.aluDark} />
        </>
      )
    case 'atc':
      // closed desktop mill with automatic tool changer: dark housing, rack of bits beside the spindle
      return (
        <>
          <rect
            x="10"
            y="4"
            width="76"
            height="60"
            rx="8"
            fill={C.bodyDark}
            stroke="#64748b"
            strokeWidth="1"
          />
          <rect x="17" y="12" width="62" height="40" rx="3" fill={C.glass} stroke="#64748b" strokeWidth="1" />
          <rect x="17" y="12" width="62" height="5" fill="#334155" />
          <rect x="54" y="16" width="9" height="15" rx="1.5" fill={C.alu} />
          <Bit x={58.5} y={31} h={4} />
          <rect x="22" y="40" width="22" height="3" rx="1" fill="#64748b" />
          <path
            d="M25.5 33v7M30.5 33v7M35.5 33v7M40.5 33v7"
            stroke={C.bit}
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <path d="M24 33h3M29 33h3M34 33h3M39 33h3" stroke={C.alu} strokeWidth="2.4" />
          <rect x="47" y="44" width="28" height="4" rx="1" fill="#475569" />
          <rect
            x="50"
            y="41"
            width="22"
            height="3"
            rx="0.5"
            fill={C.copper}
            stroke={C.copperEdge}
            strokeWidth="0.6"
          />
          <circle cx="76" cy="58" r="2.2" fill={C.led} />
          <rect x="18" y="56" width="16" height="3" rx="1.5" fill="#94a3b8" />
          <rect x="15" y="63" width="9" height="3" rx="1" fill={C.aluDark} />
          <rect x="72" y="63" width="9" height="3" rx="1" fill={C.aluDark} />
        </>
      )
  }
}

/** Coloured drawing of the machine's kind (gantry router, 3018 desktop, enclosed mill, tool changer). */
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
      viewBox="0 0 96 68"
      fill="none"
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

/** Our own small icon per control program (not the programs' logos), same colours as the badges. */
const CONTROLLER_ICON: Record<PostProcessorId, { fill: string; text: string; size: number }> = {
  mach3: { fill: '#2563eb', text: 'M3', size: 8.5 },
  grbl: { fill: '#16a34a', text: 'grbl', size: 6.6 },
  linuxcnc: { fill: '#ea580c', text: 'LC', size: 8.5 },
  generic: { fill: '#64748b', text: 'NC', size: 8.5 }
}

export function ControllerIcon({
  post,
  className
}: {
  post: PostProcessorId
  className?: string
}): React.JSX.Element {
  const c = CONTROLLER_ICON[post] ?? CONTROLLER_ICON.generic
  return (
    <svg viewBox="0 0 20 20" className={cn('size-4 shrink-0', className)} aria-hidden="true">
      <rect width="20" height="20" rx="4.5" fill={c.fill} />
      <text
        x="10"
        y="10.2"
        textAnchor="middle"
        dominantBaseline="middle"
        fontSize={c.size}
        fontWeight="800"
        fontFamily="system-ui, sans-serif"
        fill="#fff"
      >
        {c.text}
      </text>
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
        'inline-flex shrink-0 items-center rounded border py-px pl-1.5 pr-1.5 text-[10px] font-semibold leading-4',
        s.cls,
        className
      )}
    >
      <ControllerIcon post={post} className="-ml-1 mr-1 size-3.5" />
      {s.label}
    </span>
  )
}
