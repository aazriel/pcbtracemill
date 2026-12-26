/**
 * Catalogue of popular hobby machines (D-046). Each entry is one of the tested base presets with the
 * machine's own name and nominal work area, so people can find their machine by name. The settings stay
 * those of the base preset (conservative feeds); the work area is the maker's nominal size.
 */
import type { MachineProfile } from '../model/types'

/** Kind of machine, used for the picture in the UI. */
export type MachineKind = 'router' | 'desktop' | 'enclosed' | 'atc'

interface CatalogEntry {
  id: string
  name: string
  /** Preset the settings come from. */
  base: string
  kind: MachineKind
  workArea: { x: number; y: number; z: number }
  /** Extra search words (maker, nicknames, control software). */
  aliases: string
  about: string
  override?: Partial<MachineProfile>
}

const CHECK = 'Work area is the maker’s nominal size, settings are safe starting values: check both.'

const ENTRIES: CatalogEntry[] = [
  // ── small GRBL desktop kits
  {
    id: 'cat-genmitsu-3018-pro',
    name: 'SainSmart Genmitsu 3018-PRO',
    base: 'preset-genmitsu-3018-prover',
    kind: 'desktop',
    workArea: { x: 300, y: 180, z: 45 },
    aliases: 'sainsmart genmitsu 3018 pro grbl candle',
    about:
      'Popular 3018 desktop kit with GRBL and a 775 spindle (about 9,000 RPM). Use Candle or UGS to send the file.',
    override: { spindleMax: 9000 }
  },
  {
    id: 'cat-genmitsu-3018-prover-v2',
    name: 'SainSmart Genmitsu 3018-PROVer V2',
    base: 'preset-genmitsu-3018-prover',
    kind: 'desktop',
    workArea: { x: 290, y: 180, z: 40 },
    aliases: 'sainsmart genmitsu 3018 prover v2 grbl candle ugs',
    about: 'Second version of the 3018-PROVer, GRBL with probe input. Use Candle or UGS.'
  },
  {
    id: 'cat-genmitsu-3020-pro-max',
    name: 'SainSmart Genmitsu 3020-PRO MAX',
    base: 'preset-genmitsu-3018-prover',
    kind: 'desktop',
    workArea: { x: 300, y: 200, z: 72 },
    aliases: 'sainsmart genmitsu 3020 pro max grbl',
    about:
      'Sturdier desktop machine with GRBL and a 300 W, 12,000 RPM spindle. The V2 is a little larger (300 × 205 × 78 mm). Use Candle, UGS or gSender.',
    override: { spindleMax: 12000 }
  },
  {
    id: 'cat-vevor-3018',
    name: '3018 kit (VEVOR, MySweety, Anself and similar)',
    base: 'preset-grbl-3018',
    kind: 'desktop',
    workArea: { x: 300, y: 180, z: 45 },
    aliases: 'vevor mysweety anself cnc3018 3018 woodpecker grbl candle china kit 1610 2418',
    about: 'The many unbranded 3018 kits with a Woodpecker GRBL board and a 775 spindle. Use Candle.'
  },
  {
    id: 'cat-carbide-nomad-3',
    name: 'Carbide 3D Nomad 3',
    base: 'preset-grbl-3018',
    kind: 'enclosed',
    workArea: { x: 203, y: 203, z: 76 },
    aliases: 'carbide3d nomad 3 carbide motion grbl enclosed',
    about: 'Enclosed desktop mill. Carbide Motion runs GRBL-style G-code.',
    override: { spindleMin: 9000, spindleMax: 24000 }
  },
  // ── larger GRBL routers
  {
    id: 'cat-genmitsu-proverxl-4030',
    name: 'SainSmart Genmitsu PROVerXL 4030',
    base: 'preset-genmitsu-3018-prover',
    kind: 'router',
    workArea: { x: 400, y: 300, z: 110 },
    aliases: 'sainsmart genmitsu proverxl 4030 grbl ugs gsender',
    about: 'Mid-size GRBL router. Use UGS, Candle or gSender.'
  },
  {
    id: 'cat-genmitsu-4040-pro',
    name: 'SainSmart Genmitsu 4040-PRO',
    base: 'preset-genmitsu-3018-prover',
    kind: 'router',
    workArea: { x: 400, y: 400, z: 78 },
    aliases: 'sainsmart genmitsu 4040 pro grbl',
    about: 'Mid-size GRBL router with a 775 spindle (about 9,000 RPM). Use UGS, Candle or gSender.',
    override: { spindleMax: 9000 }
  },
  {
    id: 'cat-foxalien-masuter-pro',
    name: 'FoxAlien Masuter Pro',
    base: 'preset-genmitsu-3018-prover',
    kind: 'router',
    workArea: { x: 400, y: 400, z: 60 },
    aliases: 'foxalien masuter pro 4040 grbl candle',
    about: 'GRBL desktop router with a 400 × 400 mm bed. Use Candle or UGS.'
  },
  {
    id: 'cat-twotrees-ttc450',
    name: 'Two Trees TTC450',
    base: 'preset-genmitsu-3018-prover',
    kind: 'router',
    workArea: { x: 460, y: 460, z: 80 },
    aliases: 'two trees twotrees ttc450 grbl',
    about:
      'GRBL router with a 460 × 460 mm bed and an 8,000 RPM 775 spindle. Use Candle, UGS or LaserGRBL-style senders.',
    override: { spindleMax: 8000 }
  },
  {
    id: 'cat-sienci-longmill-12x30',
    name: 'Sienci LongMill MK2 (12×30)',
    base: 'preset-sienci-longmill-mk2',
    kind: 'router',
    workArea: { x: 820, y: 368, z: 120 },
    aliases: 'sienci longmill mk2 12x30 gsender grbl',
    about: 'The short LongMill. gSender runs the GRBL file; router speed is set on its dial.'
  },
  {
    id: 'cat-sienci-longmill-48x30',
    name: 'Sienci LongMill MK2 (48×30)',
    base: 'preset-sienci-longmill-mk2',
    kind: 'router',
    workArea: { x: 1280, y: 868, z: 120 },
    aliases: 'sienci longmill mk2 48x30 gsender grbl',
    about: 'The long LongMill. gSender runs the GRBL file; router speed is set on its dial.'
  },
  {
    id: 'cat-shapeoko-4-xl',
    name: 'Shapeoko 4 XL',
    base: 'preset-shapeoko-4',
    kind: 'router',
    workArea: { x: 838, y: 444, z: 100 },
    aliases: 'carbide3d shapeoko 4 xl carbide motion grbl',
    about: 'Carbide Motion and other GRBL senders run the file. Router speed is set on its dial.'
  },
  {
    id: 'cat-shapeoko-4-xxl',
    name: 'Shapeoko 4 XXL',
    base: 'preset-shapeoko-4',
    kind: 'router',
    workArea: { x: 838, y: 838, z: 100 },
    aliases: 'carbide3d shapeoko 4 xxl carbide motion grbl',
    about: 'Carbide Motion and other GRBL senders run the file. Router speed is set on its dial.'
  },
  {
    id: 'cat-xcarve',
    name: 'Inventables X-Carve (2021 and later)',
    base: 'preset-shapeoko-4',
    kind: 'router',
    workArea: { x: 750, y: 750, z: 114 },
    aliases: 'inventables x-carve xcarve 1000mm easel grbl ugs',
    about:
      'GRBL-based router. Send the file with UGS (or Easel’s G-code import). The older 1000 mm X-Carve (before 2021) cuts 800 × 800 × 65 mm.'
  },
  {
    id: 'cat-openbuilds-lead-1010',
    name: 'OpenBuilds LEAD 1010',
    base: 'preset-shapeoko-4',
    kind: 'router',
    workArea: { x: 730, y: 810, z: 100 },
    aliases: 'openbuilds lead 1010 openbuilds control blackbox grbl',
    about: 'GRBL / grblHAL router (BlackBox controller). Send the file with OpenBuilds CONTROL.'
  },
  // ── Mach3 routers
  {
    id: 'cat-china-3040',
    name: 'CNC 3040 router (Mach3)',
    base: 'preset-mach3-router',
    kind: 'router',
    workArea: { x: 400, y: 300, z: 75 },
    aliases: '3040 t3040 china chinese usb mach3 parallel port 3040z',
    about: 'The common 3040 router with a parallel-port or USB Mach3 controller.'
  },
  {
    id: 'cat-china-6040',
    name: 'CNC 6040 router (Mach3)',
    base: 'preset-mach3-router',
    kind: 'router',
    workArea: { x: 600, y: 400, z: 80 },
    aliases: '6040 china chinese usb mach3 parallel port vfd',
    about: 'The common 6040 router with a VFD spindle and a Mach3 controller.'
  },
  {
    id: 'cat-china-6090',
    name: 'CNC 6090 router (Mach3)',
    base: 'preset-mach3-router',
    kind: 'router',
    workArea: { x: 900, y: 600, z: 100 },
    aliases: '6090 china chinese mach3 vfd',
    about: 'Larger Mach3 router with a VFD spindle.'
  }
]

/** Search words and kinds of the base presets. */
const BASE_INFO: Record<string, { kind: MachineKind; aliases: string }> = {
  'preset-mach3-router': { kind: 'router', aliases: 'mach3 mach4 router parallel port usb' },
  'preset-grbl-3018': { kind: 'desktop', aliases: '3018 grbl candle ugs bcnc cncjs desktop kit' },
  'preset-genmitsu-3018-prover': {
    kind: 'desktop',
    aliases: 'sainsmart genmitsu 3018 prover grbl candle ugs'
  },
  'preset-sienci-longmill-mk2': { kind: 'router', aliases: 'sienci longmill mk2 30x30 gsender grbl' },
  'preset-shapeoko-4': { kind: 'router', aliases: 'carbide3d shapeoko 4 carbide motion grbl' },
  'preset-desktop-pcb-mill': { kind: 'enclosed', aliases: 'bantam tools othermill other machine pcb mill' },
  'preset-linuxcnc-router': { kind: 'router', aliases: 'linuxcnc axis probe basic mesa router' },
  'preset-desktop-atc': { kind: 'atc', aliases: 'makera carvera tool changer atc' },
  'preset-generic': { kind: 'router', aliases: 'generic other plain gcode' }
}

export function buildCatalog(base: MachineProfile[]): MachineProfile[] {
  return ENTRIES.flatMap((e) => {
    const src = base.find((m) => m.id === e.base)
    if (!src) return []
    return [
      {
        ...src,
        ...e.override,
        id: e.id,
        name: e.name,
        description: `${e.about} ${CHECK}`,
        workArea: { ...e.workArea },
        builtIn: true
      }
    ]
  })
}

const KIND: Record<string, MachineKind> = Object.fromEntries([
  ...Object.entries(BASE_INFO).map(([id, v]) => [id, v.kind]),
  ...ENTRIES.map((e) => [e.id, e.kind])
])
const ALIASES: Record<string, string> = Object.fromEntries([
  ...Object.entries(BASE_INFO).map(([id, v]) => [id, v.aliases]),
  ...ENTRIES.map((e) => [e.id, e.aliases])
])

/** Kind of a machine: fixed for built-in ones, guessed from size and tool changer for the user's own. */
export function machineKind(m: MachineProfile): MachineKind {
  const k = KIND[m.id]
  if (k) return k
  if (m.supportsToolChange) return 'atc'
  return m.workArea.x <= 320 && m.workArea.y <= 220 ? 'desktop' : 'router'
}

const CONTROLLER_WORDS: Record<string, string> = {
  mach3: 'mach3 mach4',
  grbl: 'grbl candle ugs bcnc cncjs gsender openbuilds',
  linuxcnc: 'linuxcnc',
  generic: 'generic other'
}

const norm = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ')

/** True when every word of the query appears in the machine's name, description, maker or controller. */
export function machineMatches(m: MachineProfile, query: string): boolean {
  const words = norm(query).split(' ').filter(Boolean)
  if (!words.length) return true
  const hay = norm(
    `${m.name} ${m.description} ${ALIASES[m.id] ?? ''} ${CONTROLLER_WORDS[m.postProcessor] ?? ''}`
  )
  // also match "3018pro" against "3018 pro"
  const joined = hay.replace(/ /g, '')
  return words.every((w) => hay.includes(w) || joined.includes(w))
}
