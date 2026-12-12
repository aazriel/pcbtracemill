/**
 * What a problem report knows about the work (D-047): the machine, material, tools, steps, layers and
 * the latest generation's warnings. Board files are NOT included here (only with "my project").
 */
import { APP_VERSION } from '@shared/version'
import type { ReportSystemInfo } from '@shared/ipc-types'
import type { Summary } from '@core/report'
import { useProject } from '@renderer/store/project'
import { useUi } from '@renderer/store/ui'
import { recentErrors } from './recentErrors'

const POST_NAMES = { mach3: 'Mach3 / Mach4', grbl: 'GRBL', linuxcnc: 'LinuxCNC', generic: 'Generic' } as const

export function collectReport(sys: ReportSystemInfo | null): { summary: Summary; details: unknown } {
  const p = useProject.getState()
  const ui = useUi.getState()
  const cam = ui.cam
  const toolName = (id: string | null): string =>
    (id && p.tools.find((t) => t.id === id)?.name) || (id ? 'unknown tool' : 'no tool')
  const usedTools = new Set(p.steps.map((s) => s.toolId).filter(Boolean))

  const summary: Summary = {
    'PCB TraceMill': APP_VERSION,
    Computer: sys?.os ?? (window.tracemill?.platform || 'browser'),
    'Machine in the app': p.machine
      ? `${p.machine.name} (${POST_NAMES[p.machine.postProcessor] ?? p.machine.postProcessor} files)`
      : 'none chosen',
    'Design program': p.settings.edaTool ?? 'not chosen',
    'Screen at the time': ui.stage,
    Units: p.settings.units ?? 'mm'
  }
  if (p.material) summary.Material = `${p.material.width} × ${p.material.height} × ${p.material.thickness} mm`
  if (p.steps.length)
    summary.Steps = p.steps
      .map((s) => `${s.name}${s.enabled ? '' : ' (off)'} – ${s.side}, ${toolName(s.toolId)}`)
      .join('; ')

  const problems: Record<string, number> = {}
  for (const tp of cam?.toolpaths ?? [])
    if (tp.problems?.length) problems[tp.stepName] = (problems[tp.stepName] ?? 0) + tp.problems.length

  const details = {
    app: { version: APP_VERSION, electron: sys?.electron, chrome: sys?.chrome },
    stage: ui.stage,
    settings: p.settings,
    machine: p.machine,
    material: p.material,
    layers: p.layers.map((l) => ({
      file: l.fileName,
      type: l.type,
      side: l.side,
      plating: l.plating,
      autoDetected: l.autoDetected,
      confidence: Math.round(l.confidence * 100) / 100,
      visible: l.visible,
      stats: l.stats
    })),
    steps: p.steps.map((s) => ({ ...s, tool: toolName(s.toolId) })),
    tools: p.tools.filter((t) => usedTools.has(t.id)),
    heightMap: p.heightMap ? { config: p.heightMap.config, source: p.heightMap.source } : null,
    generation: cam
      ? {
          stale: ui.camStale,
          error: ui.camError,
          seconds: Math.round(cam.elapsed * 10) / 10,
          notes: cam.notes,
          warnings: cam.validations
            .filter((v) => v.level !== 'ok')
            .map((v) => ({
              step: p.steps.find((s) => s.id === v.stepId)?.name ?? v.stepId,
              issues: v.issues.filter((i) => i.level !== 'ok').map((i) => `${i.level}: ${i.message}`)
            })),
          problemPlaces: problems,
          files: cam.files.map((f) => ({
            name: f.name,
            kB: Math.round(f.sizeBytes / 102.4) / 10,
            minutes: Math.round(f.estimatedSeconds / 6) / 10
          }))
        }
      : { stale: ui.camStale, error: ui.camError, note: 'nothing generated yet' },
    recentMessages: recentErrors()
  }
  return { summary, details }
}

/** The G-code files of the latest generation, for "include the G-code files". */
export function currentGcodeFiles(): { name: string; text: string }[] {
  return (useUi.getState().cam?.files ?? []).map((f) => ({ name: f.name, text: f.text }))
}
