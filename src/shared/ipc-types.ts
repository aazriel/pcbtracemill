/** Typed IPC contract between main and renderer (exposed via preload as window.tracemill). */
export interface OpenedFile {
  name: string
  /** Text content for text files; base64 for binary (zip). */
  data: string
  encoding: 'utf8' | 'base64'
}

export interface SaveFileRequest {
  defaultName: string
  content: string
  filters: { name: string; extensions: string[] }[]
  /** Write straight to this file, without a dialog (Save of a project that has a file). */
  path?: string
}

/** One folder as the in-app folder browser shows it. */
export interface FolderListing {
  path: string
  /** Null at the root of a drive. */
  parent: string | null
  folders: string[]
  files: string[]
}

export interface FolderPlace {
  label: string
  path: string
  kind: 'place' | 'drive'
}

export interface TraceMillApi {
  openFiles(opts: {
    directory?: boolean
    filters?: { name: string; extensions: string[] }[]
    /** Folder import: only read files with these extensions (lower case, no dot). */
    extensions?: string[]
  }): Promise<OpenedFile[]>
  readPaths(paths: string[]): Promise<OpenedFile[]>
  /** Lists a folder (null = the last folder imported from, else Documents). */
  listFolder(path: string | null): Promise<FolderListing>
  /** Shortcuts (Desktop, Documents...) and drives for the folder browser. */
  folderPlaces(): Promise<FolderPlace[]>
  /** Reads a folder recursively, only files with these extensions; remembers it for next time. */
  readFolder(path: string, extensions?: string[]): Promise<OpenedFile[]>
  /** Stores the current work for "restore last session" (null clears it). */
  sessionSave(text: string | null): void
  /** The stored last session, or null. */
  sessionLoad(): Promise<string | null>
  /** True when started for automated tests: no restore question, no first-run tour. */
  noStartupPrompts: boolean
  saveFile(req: SaveFileRequest): Promise<string | null>
  /** Save several files into a user-chosen directory. Returns directory or null. */
  saveFilesToDir(files: { name: string; content: string }[]): Promise<string | null>
  openProject(): Promise<{ path: string; content: string } | null>
  /** The folder new projects are saved in (the one chosen last, else Documents). */
  projectFolder(): Promise<string>
  /** Asks for a folder to save projects in (null = cancelled). */
  pickProjectFolder(start?: string): Promise<string | null>
  /** Names (without .tmill) of the project files in a folder. */
  projectFiles(dir: string): Promise<string[]>
  settingsGet<T>(key: string, fallback: T): Promise<T>
  settingsSet(key: string, value: unknown): Promise<void>
  onMenu(cb: (command: MenuCommand) => void): () => void
  /** Tells the main process what the menu bar should show (e.g. the current design program). */
  setMenuState(state: MenuState): void
  /** Asks GitHub for the latest release (quietly "offline" without internet). */
  checkForUpdates(): Promise<UpdateCheck>
  /** Report a problem (D-047): computer facts for the report. */
  reportSystemInfo(): Promise<ReportSystemInfo>
  /** Asks for pictures / text files and checks them (refused ones come back with a reason). */
  reportPickFiles(): Promise<ReportAttachment[]>
  /** Checks dropped files. */
  reportReadFiles(paths: string[]): Promise<ReportAttachment[]>
  /** A PNG (base64) of the app window, or null. */
  reportCapture(): Promise<string | null>
  /** Saves the report files into a new folder under Documents; returns the folder. */
  reportSave(req: ReportSaveRequest): Promise<string>
  reportCopy(text: string): Promise<void>
  /** Sends usage data or a private report to the receiver (D-048). */
  feedbackSend(
    kind: 'usage' | 'feedback',
    payload: unknown
  ): Promise<{ ok: boolean; id?: string; error?: string }>
  /** Opens the GitHub issue page and/or the report folder. */
  reportOpen(req: { url?: string; folder?: string }): Promise<void>
  platform: string
}

export interface ReportSystemInfo {
  os: string
  electron: string
  chrome: string
}

/** A file the user added to a report: checked and ready (data) or refused (reason). */
export type ReportAttachment =
  | { name: string; ok: true; kind: 'image' | 'text'; uploadName: string; data: string }
  | { name: string; ok: false; reason: string }

export interface ReportSaveRequest {
  files: { name: string; data: string; encoding: 'utf8' | 'base64' }[]
}

/** Result of the update check. */
export type UpdateCheck =
  | { status: 'new'; current: string; latest: string; url: string }
  | { status: 'current'; current: string; latest: string }
  | { status: 'offline'; current: string }

export interface MenuState {
  /** Current design program id, or null while none was chosen. */
  eda: string | null
  /** Display units of the project. */
  units: 'mm' | 'inch'
  /** Settings -> Advanced: allow skipping parts of a step. */
  advancedSkip: boolean
  /** Settings -> Send anonymous usage data (D-048). */
  usageData?: boolean
}

export type MenuCommand =
  | `set-eda:${string}`
  | 'set-units:mm'
  | 'set-units:inch'
  | 'toggle-advanced-skip'
  | 'help'
  | 'tour'
  | 'shortcuts'
  | 'about'
  | 'check-updates'
  | 'report-problem'
  | 'toggle-usage-data'
  | 'new-project'
  | 'open-project'
  | 'save-project'
  | 'save-project-as'
  | 'import-files'
  | 'import-folder'
  | 'tool-library'
  | 'export-tools'
  | 'import-tools'
  | 'undo'
  | 'redo'
