import { describe, expect, it } from 'vitest'
import {
  MACHINE_FIELD_HELP,
  MACHINE_PRESETS,
  createCustomMachine,
  machineKind,
  machineMatches,
  validateMachine
} from '@core/machines'

describe('machine presets', () => {
  it('are valid, built-in and uniquely identified', () => {
    expect(MACHINE_PRESETS.length).toBeGreaterThanOrEqual(9)
    expect(new Set(MACHINE_PRESETS.map((m) => m.id)).size).toBe(MACHINE_PRESETS.length)
    for (const m of MACHINE_PRESETS) {
      expect(validateMachine(m), m.id).toEqual([])
      expect(m.builtIn).toBe(true)
    }
  })
  it('uses the right dialect per controller', () => {
    for (const m of MACHINE_PRESETS) {
      if (m.postProcessor === 'grbl') {
        expect(m.supportsCannedCycles).toBe(false)
        expect(m.probeCommand).toBe('G38.2')
        expect(['nc', 'gcode']).toContain(m.fileExtension)
      }
      if (m.postProcessor === 'mach3') {
        expect(m.probeCommand).toBe('G31')
        expect(m.fileExtension).toBe('tap')
      }
      if (m.postProcessor === 'linuxcnc') expect(m.fileExtension).toBe('ngc')
    }
  })
  it('createCustomMachine copies without sharing nested objects', () => {
    const base = MACHINE_PRESETS[0]
    const c = createCustomMachine(base)
    expect(c.builtIn).toBe(false)
    expect(c.id).not.toBe(base.id)
    c.workArea.x = 1
    expect(base.workArea.x).not.toBe(1)
    expect(createCustomMachine().postProcessor).toBe('generic')
  })
  it('validateMachine reports errors', () => {
    const c = createCustomMachine()
    c.safeZ = 0
    c.spindleMin = 20000
    c.spindleMax = 1000
    c.fileExtension = '.nc'
    const errs = validateMachine(c)
    expect(errs.length).toBeGreaterThanOrEqual(3)
  })
  it('has help for every field', () => {
    for (const k of Object.keys(MACHINE_PRESETS[0]))
      expect(MACHINE_FIELD_HELP[k as keyof typeof MACHINE_FIELD_HELP]).toBeDefined()
  })
})

describe('machine catalogue and search', () => {
  const find = (q: string): string[] => MACHINE_PRESETS.filter((m) => machineMatches(m, q)).map((m) => m.id)
  it('lists named machines on top of the base presets', () => {
    expect(MACHINE_PRESETS.length).toBeGreaterThanOrEqual(25)
    const nomad = MACHINE_PRESETS.find((m) => m.id === 'cat-carbide-nomad-3')!
    expect(nomad.postProcessor).toBe('grbl')
    expect(nomad.workArea).toEqual({ x: 203, y: 203, z: 76 })
    expect(machineKind(nomad)).toBe('enclosed')
    expect([nomad.spindleMin, nomad.spindleMax]).toEqual([9000, 24000])
  })
  it('uses the makers’ published sizes (checked 2026-12)', () => {
    const area = (id: string): number[] => {
      const w = MACHINE_PRESETS.find((m) => m.id === id)!.workArea
      return [w.x, w.y, w.z]
    }
    expect(area('cat-genmitsu-3018-prover-v2')).toEqual([290, 180, 40])
    expect(area('preset-sienci-longmill-mk2')).toEqual([820, 868, 120])
    expect(area('cat-openbuilds-lead-1010')).toEqual([730, 810, 100])
    expect(area('cat-foxalien-masuter-pro')).toEqual([400, 400, 60])
  })
  it('finds machines by name, maker, nickname and control program', () => {
    expect(find('shapeoko')).toEqual(expect.arrayContaining(['preset-shapeoko-4', 'cat-shapeoko-4-xl']))
    expect(find('3018pro')).toContain('cat-genmitsu-3018-pro')
    expect(find('VEVOR')).toEqual(['cat-vevor-3018'])
    expect(find('6040')).toContain('cat-china-6040')
    const candle = find('candle')
    expect(candle.length).toBeGreaterThan(5)
    for (const id of candle) expect(MACHINE_PRESETS.find((m) => m.id === id)!.postProcessor).toBe('grbl')
    expect(find('')).toHaveLength(MACHINE_PRESETS.length)
    expect(find('no such machine xyz')).toEqual([])
  })
  it("guesses the kind of the user's own machines", () => {
    const small = { ...createCustomMachine(), workArea: { x: 200, y: 150, z: 40 } }
    expect(machineKind(small)).toBe('desktop')
    expect(machineKind({ ...small, workArea: { x: 800, y: 800, z: 90 } })).toBe('router')
    expect(machineKind({ ...small, supportsToolChange: true })).toBe('atc')
  })
})
