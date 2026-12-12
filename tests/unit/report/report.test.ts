import { describe, expect, it } from 'vitest'
import {
  buildIssueBody,
  checkAttachment,
  issueText,
  issueUrl,
  ISSUES_NEW_URL,
  MAX_URL_LENGTH,
  missingAnswers,
  safeFileName,
  scrubPaths,
  uniqueName,
  type ReportAnswers
} from '../../../src/core/report'

const enc = (s: string): Uint8Array => new TextEncoder().encode(s)
/** A Windows path: forward slashes become backslashes. */
const win = (s: string): string => s.replaceAll('/', String.fromCharCode(92))
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13])
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16])

const answers: ReportAnswers = {
  title: 'Drill does not go down',
  part: 'machining',
  what: 'The spindle moves between the holes but never plunges.',
  expected: 'Every hole drilled',
  steps: '',
  controlProgram: 'Candle (GRBL)',
  firmware: 'GRBL 0.9j',
  realMachine: ''
}

describe('report attachments (D-047)', () => {
  it('accepts real pictures and plain text, and uploads text as .txt', () => {
    expect(checkAttachment('shot.png', PNG)).toMatchObject({ ok: true, kind: 'image', format: 'png' })
    expect(checkAttachment('photo.JPEG', JPEG)).toMatchObject({ ok: true, uploadName: 'photo.jpg' })
    expect(checkAttachment('board-drill.nc', enc('G0 X0 Y0\nG1 Z-1 F100\n'))).toEqual({
      ok: true,
      kind: 'text',
      uploadName: 'board-drill.nc.txt'
    })
    expect(checkAttachment('probe.txt', enc('1.0 2.0 -0.05\r\n'))).toMatchObject({ uploadName: 'probe.txt' })
  })

  it('refuses programs, archives, documents and disguised files', () => {
    for (const name of ['setup.exe', 'files.zip', 'manual.pdf', 'notes.docx', 'x.svg', 'run.bat', 'a.html'])
      expect(checkAttachment(name, enc('hello')).ok).toBe(false)
    // a program renamed to .png or .nc is caught by its content
    const exe = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00])
    expect(checkAttachment('cat.png', exe).ok).toBe(false)
    expect(checkAttachment('job.nc', exe).ok).toBe(false)
    expect(checkAttachment('bad.txt', new Uint8Array([0xc3, 0x28])).ok).toBe(false)
    expect(checkAttachment('empty.nc', new Uint8Array()).ok).toBe(false)
  })

  it('makes names safe and unique', () => {
    expect(safeFileName(win('C:/Users/Some One/Desktop/my board (2).gbr'))).toBe('my_board_2_.gbr')
    expect(safeFileName('../../.hidden')).toBe('hidden')
    const used = new Set<string>()
    expect(['a.png', 'A.png', 'a.png'].map((n) => uniqueName(n, used))).toEqual([
      'a.png',
      'A-2.png',
      'a-3.png'
    ])
  })
})

describe('report text', () => {
  it('removes home folders, also with spaces in the account name', () => {
    expect(scrubPaths(win('open C:/Users/Some One/Documents/x.tmill failed'))).toBe(
      win('open <home>/Documents/x.tmill failed')
    )
    expect(scrubPaths('at /home/someone/boards and /Users/Some One/x')).toBe('at <home>/boards and <home>/x')
  })

  it('holds the answers, the setup and the settings', () => {
    const body = buildIssueBody({
      answers,
      summary: { 'PCB TraceMill': '0.1.4', 'Machine in the app': 'Genmitsu 3018-PRO (GRBL files)' },
      details: { machine: { postProcessor: 'grbl' } },
      files: ['tracemill-export.png']
    })
    expect(body).toContain('### Where in the work\nRunning the files on my machine')
    expect(body).toContain('- **Control program:** Candle (GRBL)')
    expect(body).toContain('- **Controller / firmware:** GRBL 0.9j')
    expect(body).toContain('- tracemill-export.png')
    expect(body).toContain('"postProcessor": "grbl"')
    expect(body).not.toContain('### What I expected\n\n')
  })

  it('moves the settings out when the text is too long for GitHub', () => {
    const details = { big: 'x'.repeat(70000) }
    const t = issueText({ answers, summary: {}, details, files: [] })
    expect(t.detailsInBody).toBe(false)
    expect(t.body).not.toContain('xxxx')
  })

  it('opens a filled-in issue, or asks to paste a long one', () => {
    const short = issueUrl('Title', 'short text', 'Ctrl')
    expect(short.prefilled).toBe(true)
    expect(short.url.startsWith(ISSUES_NEW_URL + '?')).toBe(true)
    expect(short.url).toContain('body=short%20text')
    const long = issueUrl('Title', 'y'.repeat(5000), 'Ctrl')
    expect(long.prefilled).toBe(false)
    expect(long.url.length).toBeLessThanOrEqual(MAX_URL_LENGTH)
    expect(decodeURIComponent(long.url)).toContain('Ctrl+V')
  })

  it('asks for a title and a description', () => {
    expect(missingAnswers(answers)).toEqual([])
    expect(missingAnswers({ ...answers, title: '', what: 'short' })).toHaveLength(2)
  })
})
