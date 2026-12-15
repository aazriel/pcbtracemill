import { create } from 'zustand'
import type { CamResult } from '@core/pipeline/cam'
import type { ClearanceInfo, ImportedLayer, ParsedLayer } from '@core/model/types'
import type { DroppedFile } from '@renderer/layers/ImportDropZone'
import { recordError } from '@renderer/report/recentErrors'

export type Stage = 'board' | 'manufacture' | 'simulation' | 'export'

export type BrowseKind = 'files' | 'folder' | 'zip'
export type BoardSide = 'top' | 'bottom' | 'both'

/** An import that contains files already in the project: waiting for Replace / Keep both / Skip. */
export interface PendingDuplicates {
  layers: ImportedLayer[]
  parsed: Record<string, ParsedLayer>
  skipped: { name: string; reason: string }[]
  /** File names that are already loaded. */
  names: string[]
}

export interface Toast {
  id: number
  level: 'info' | 'success' | 'warning' | 'error'
  message: string
}

export interface UiState {
  stage: Stage
  /** Which board side the Manufacture view shows. */
  viewSide: 'top' | 'bottom'
  /** Manufacture: hover over copper highlights the net (off by default, the toolpaths matter there). */
  manufactureHighlight: boolean
  /** Which side the Board stage shows (both = everything, seen from the top). */
  boardSide: BoardSide
  /** Latest CAM result (validations, toolpaths, G-code). */
  cam: CamResult | null
  /** Bumped every time `cam` changes. */
  camVersion: number
  generating: boolean
  /** The step whose toolpath is being generated right now (null otherwise). */
  generatingStepId: string | null
  /** Set when inputs changed after the last generation. */
  camStale: boolean
  camError: string | null
  /** Files waiting for the user to pick the EDA tool. */
  pendingImport: DroppedFile[] | null
  /** The import wizard is open: at which step, and which import type to highlight. */
  importWizard: { step: 1 | 2; kind: BrowseKind | null } | null
  pendingDuplicates: PendingDuplicates | null
  helpOpen: boolean
  helpTopic: string | null
  /** Help → Report a Problem window. */
  reportOpen: boolean
  /** An error message the report starts with (opened from an error toast). */
  reportPrefill: string | null
  importing: boolean
  skippedFiles: { name: string; reason: string }[]
  toasts: Toast[]
  /** The last G-code save that worked, shown next to the save buttons ("Saved 3 files to …"). */
  lastSaved: { text: string; at: number } | null
  /** App preference (Settings -> Advanced): steps can skip parts of the board. */
  advancedSkip: boolean
  /** Step currently highlighted in Manufacture (e.g. to show its toolpath). */
  selectedStepId: string | null
  /** Step whose problem places are listed on the Manufacture board (panel open). */
  problemStepId: string | null
  /** Problem place the Manufacture view is zoomed to. */
  problemFocus: string | null
  /** "New project" asked while there are unsaved changes. */
  confirmNew: boolean
  /** Measured copper spacing per copper layer id, filled in the background after import (D-031). */
  clearance: Record<string, ClearanceInfo | null>
  set(patch: Partial<UiState>): void
  toast(level: Toast['level'], message: string, ms?: number): void
  /** A save worked: a toast that stays longer, and the note next to the save buttons. */
  saved(message: string): void
  /** Mouse over a toast: it stays until the mouse leaves (then 3 s more). */
  holdToast(id: number, hold: boolean): void
  dismissToast(id: number): void
}

let toastId = 0
const toastTimers = new Map<number, ReturnType<typeof setTimeout>>()

/** 3 s (errors 6 s); the mouse over a toast keeps it open. */
export const TOAST_MS = 3000
/** Saves are confirmed for longer: the native dialog has just closed and the eye is elsewhere. */
export const SAVED_TOAST_MS = 7000
export function toastDuration(level: Toast['level']): number {
  return level === 'error' ? 2 * TOAST_MS : TOAST_MS
}

function startToastTimer(id: number, ms: number, set: (fn: (s: UiState) => Partial<UiState>) => void): void {
  clearTimeout(toastTimers.get(id))
  toastTimers.set(
    id,
    setTimeout(() => {
      toastTimers.delete(id)
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }))
    }, ms)
  )
}

export const useUi = create<UiState>()((set) => ({
  stage: 'board',
  viewSide: 'top',
  manufactureHighlight: false,
  boardSide: 'top',
  cam: null,
  camVersion: 0,
  generating: false,
  generatingStepId: null,
  advancedSkip: false,
  camStale: true,
  camError: null,
  pendingImport: null,
  importWizard: null,
  pendingDuplicates: null,
  helpOpen: false,
  helpTopic: null,
  reportOpen: false,
  reportPrefill: null,
  importing: false,
  skippedFiles: [],
  toasts: [],
  lastSaved: null,
  selectedStepId: null,
  problemStepId: null,
  problemFocus: null,
  confirmNew: false,
  clearance: {},
  set: (patch) => set(patch),
  toast: (level, message, ms) => {
    if (level === 'warning' || level === 'error') recordError(level, message)
    const id = ++toastId
    set((s) => ({ toasts: [...s.toasts.slice(-2), { id, level, message }] }))
    startToastTimer(id, ms ?? toastDuration(level), set)
  },
  saved: (message) => {
    const id = ++toastId
    set((s) => ({
      toasts: [...s.toasts.slice(-2), { id, level: 'success', message: `✓ ${message}` }],
      lastSaved: { text: message, at: Date.now() }
    }))
    startToastTimer(id, SAVED_TOAST_MS, set)
  },
  holdToast: (id, hold) => {
    if (hold) {
      clearTimeout(toastTimers.get(id))
      toastTimers.delete(id)
    } else startToastTimer(id, TOAST_MS, set)
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }))
}))
