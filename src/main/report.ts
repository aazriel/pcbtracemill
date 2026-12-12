/**
 * "Report a problem" (D-047): reads and checks the files the user adds, takes a picture of the app
 * window, saves the report folder and opens the GitHub issue page. Nothing is sent by the app itself.
 */
import { app, BrowserWindow, clipboard, dialog, ipcMain, nativeImage, shell } from 'electron'
import { promises as fs } from 'node:fs'
import { basename, join } from 'node:path'
import { release, arch } from 'node:os'
import {
  checkAttachment,
  IMAGE_EXTENSIONS,
  ISSUES_NEW_URL,
  MAX_IMAGE_SIDE,
  TEXT_EXTENSIONS
} from '@core/report'
import type { ReportAttachment, ReportSaveRequest, ReportSystemInfo } from '../shared/ipc-types'

/** A checked picture, re-encoded so it holds nothing but pixels (no EXIF, no hidden data). */
function cleanImage(bytes: Buffer, format: 'png' | 'jpeg'): Buffer | null {
  let img = nativeImage.createFromBuffer(bytes)
  if (img.isEmpty()) return null
  const { width, height } = img.getSize()
  const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(width, height))
  if (scale < 1) img = img.resize({ width: Math.round(width * scale), quality: 'best' })
  return format === 'png' ? img.toPNG() : img.toJPEG(88)
}

async function readAttachment(path: string): Promise<ReportAttachment> {
  const name = basename(path)
  try {
    const st = await fs.stat(path)
    if (!st.isFile()) return { name, ok: false, reason: 'a folder cannot be added' }
    // larger than any allowed attachment: refuse before reading it all
    if (st.size > 10 * 1024 * 1024) return { name, ok: false, reason: 'larger than 10 MB' }
    const bytes = await fs.readFile(path)
    const check = checkAttachment(name, new Uint8Array(bytes))
    if (!check.ok) return { name, ok: false, reason: check.reason }
    if (check.kind === 'text')
      return { name, ok: true, kind: 'text', uploadName: check.uploadName, data: bytes.toString('utf8') }
    const clean = cleanImage(bytes, check.format)
    if (!clean) return { name, ok: false, reason: 'the picture could not be read' }
    return { name, ok: true, kind: 'image', uploadName: check.uploadName, data: clean.toString('base64') }
  } catch {
    return { name, ok: false, reason: 'the file could not be read' }
  }
}

/** Report folders go to Documents/PCB TraceMill reports/report-2026-12-12-1805. */
function reportFolder(): string {
  const d = new Date()
  const p = (n: number): string => String(n).padStart(2, '0')
  const stamp = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`
  return join(app.getPath('documents'), 'PCB TraceMill reports', `report-${stamp}`)
}

export function registerReportIpc(): void {
  ipcMain.handle('report:systemInfo', (): ReportSystemInfo => {
    const os = { win32: 'Windows', darwin: 'macOS', linux: 'Linux' }[process.platform as string]
    return {
      os: `${os ?? process.platform} ${release()} (${arch()})`,
      electron: process.versions.electron,
      chrome: process.versions.chrome
    }
  })
  ipcMain.handle('report:pickFiles', async (e) => {
    const win = BrowserWindow.fromWebContents(e.sender)
    const res = await dialog.showOpenDialog(win!, {
      title: 'Add pictures or text files to the report',
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: 'Pictures and text files', extensions: [...IMAGE_EXTENSIONS, ...TEXT_EXTENSIONS] },
        { name: 'Pictures', extensions: IMAGE_EXTENSIONS },
        { name: 'G-code, board and text files', extensions: TEXT_EXTENSIONS }
      ]
    })
    if (res.canceled) return []
    return Promise.all(res.filePaths.map(readAttachment))
  })
  ipcMain.handle('report:readFiles', (_e, paths: string[]) =>
    Promise.all(paths.filter((p) => typeof p === 'string' && p).map(readAttachment))
  )
  // a picture of the app window (the report window hides itself first)
  ipcMain.handle('report:capture', async (e) => {
    const img = await e.sender.capturePage()
    return img.isEmpty() ? null : img.toPNG().toString('base64')
  })
  ipcMain.handle('report:save', async (_e, req: ReportSaveRequest) => {
    const dir = reportFolder()
    await fs.mkdir(dir, { recursive: true })
    for (const f of req.files) {
      const name = basename(f.name)
      if (!name || name.startsWith('.')) continue
      await fs.writeFile(join(dir, name), f.encoding === 'base64' ? Buffer.from(f.data, 'base64') : f.data)
    }
    return dir
  })
  ipcMain.handle('report:copy', (_e, text: string) => clipboard.writeText(String(text)))
  // only our own issue page, and only folders the app made for a report
  ipcMain.handle('report:open', async (_e, req: { url?: string; folder?: string }) => {
    if (req.folder && basename(join(req.folder, '..')) === 'PCB TraceMill reports')
      await shell.openPath(req.folder)
    if (req.url && req.url.startsWith(ISSUES_NEW_URL + '?')) await shell.openExternal(req.url)
  })
}
