import { describe, expect, it } from 'vitest'
import {
  buildUsagePing,
  CHECK_IN_EVERY_DAYS,
  shouldCheckIn,
  validateFeedback,
  validateUsage,
  type FeedbackPost
} from '../../../src/core/feedback'
import { createCustomMachine, MACHINE_PRESETS } from '../../../src/core/machines'
import { handle, type Env, type KVNamespace } from '../../../services/feedback/src/worker'

const INSTALL = '3f2b8c1e-9a4d-4b6e-8f1a-2c3d4e5f6a7b'
const nomad = MACHINE_PRESETS.find((m) => m.id === 'cat-carbide-nomad-3')!
const pngB64 = btoa(String.fromCharCode(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13))

const ping = (machine = nomad) =>
  buildUsagePing({ install: INSTALL, app: '0.1.4', platform: 'win32', machine, eda: 'kicad', units: 'mm' })

const post = (extra: Partial<FeedbackPost> = {}): FeedbackPost => ({
  v: 1,
  kind: 'problem',
  app: '0.1.4',
  os: 'windows',
  title: 'Drill too shallow',
  body: '### What happened\nThe 3 mm holes are too small at the bottom.',
  contact: '',
  attachments: [
    { name: 'shot.png', kind: 'image', data: pngB64 },
    { name: 'drill.nc.txt', kind: 'text', data: 'G0 X0\n' }
  ],
  ...extra
})

describe('usage data (D-048)', () => {
  it('names built-in machines, but never a custom machine', () => {
    expect(ping().machine).toEqual({
      preset: 'cat-carbide-nomad-3',
      post: 'grbl',
      kind: 'enclosed',
      area: [200, 200, 80]
    })
    const mine = { ...createCustomMachine(nomad), name: 'Bob’s garage mill' }
    const p = ping(mine)
    expect(p.machine!.preset).toBe('custom')
    expect(JSON.stringify(p)).not.toContain('garage')
    expect(p.os).toBe('windows')
  })

  it('the receiver keeps only known fields with known values', () => {
    expect(validateUsage({ ...ping(), name: 'someone', path: 'C:/x' })).toEqual(ping())
    expect(validateUsage({ ...ping(), install: 'not-a-uuid' })).toBeNull()
    expect(validateUsage({ ...ping(), machine: { ...ping().machine, preset: 'My mill' } })).toBeNull()
    expect(validateUsage({ ...ping(), app: '<script>' })).toBeNull()
  })
})

describe('private reports', () => {
  it('accepts pictures and text, checked by content', () => {
    const v = validateFeedback(post())
    expect(v.ok).toBe(true)
  })

  it('refuses programs, disguised files and oversize reports', () => {
    const exe = btoa('MZ\x90\x00binary')
    expect(validateFeedback(post({ attachments: [{ name: 'x.png', kind: 'image', data: exe }] })).ok).toBe(
      false
    )
    expect(validateFeedback(post({ attachments: [{ name: 'x.exe', kind: 'text', data: 'MZ' }] })).ok).toBe(
      false
    )
    expect(validateFeedback(post({ attachments: [{ name: 'x.png', kind: 'text', data: 'hello' }] })).ok).toBe(
      false
    )
    const big = 'a'.repeat(4 * 1024 * 1024)
    const many = Array.from({ length: 5 }, (_, i) => ({
      name: `f${i}.txt`,
      kind: 'text' as const,
      data: big
    }))
    expect(validateFeedback(post({ attachments: many }))).toMatchObject({ ok: false })
    expect(validateFeedback(post({ body: '  ' })).ok).toBe(false)
  })
})

describe('check-in timing', () => {
  const day = 24 * 3600 * 1000
  it('asks after the second export, then once a month, never when switched off', () => {
    const base = { exports: 2, lastAsked: 0, snoozedUntil: 0, off: false }
    expect(shouldCheckIn({ ...base, exports: 1 }, 1e12)).toBe(false)
    expect(shouldCheckIn(base, 1e12)).toBe(true)
    expect(shouldCheckIn({ ...base, lastAsked: 1e12 }, 1e12 + 5 * day)).toBe(false)
    expect(shouldCheckIn({ ...base, lastAsked: 1e12 }, 1e12 + CHECK_IN_EVERY_DAYS * day)).toBe(true)
    expect(shouldCheckIn({ ...base, snoozedUntil: 1e12 + day }, 1e12)).toBe(false)
    expect(shouldCheckIn({ ...base, off: true }, 1e12)).toBe(false)
  })
})

// ───────────────────────────── the worker with in-memory storage

function fakeEnv(): Env & { rows: unknown[][]; kv: Map<string, unknown> } {
  const rows: unknown[][] = []
  const kv = new Map<string, unknown>()
  const REPORTS: KVNamespace = {
    get: (async (k: string, type: string) => {
      const v = kv.get(k)
      if (v === undefined) return null
      if (type === 'arrayBuffer')
        return typeof v === 'string' ? new TextEncoder().encode(v).buffer : (v as Uint8Array).buffer
      return v as string
    }) as KVNamespace['get'],
    put: async (k, v) => void kv.set(k, v),
    delete: async (k) => void kv.delete(k),
    list: async ({ prefix }) => ({
      keys: [...kv.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })),
      list_complete: true
    })
  }
  const prepared = {
    bind: (...v: unknown[]) => {
      rows.push(v)
      return prepared
    },
    run: async () => ({}),
    all: async () => ({ results: [] })
  }
  return { DB: { prepare: () => prepared }, REPORTS, ADMIN_TOKEN: 'secret-token-123', rows, kv }
}

const req = (
  path: string,
  body?: unknown,
  headers: Record<string, string> = {},
  method = body ? 'POST' : 'GET'
) =>
  new Request(`https://example.test${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  })

describe('feedback worker', () => {
  it('stores one usage row per install and day, without the address', async () => {
    const env = fakeEnv()
    const r = await handle(
      req('/v1/usage', ping(), { 'cf-connecting-ip': '203.0.113.9' }),
      env,
      new Date('2026-12-15T10:00:00Z')
    )
    expect(r.status).toBe(204)
    expect(env.rows[0]).toEqual([
      '2026-12-15',
      INSTALL,
      '0.1.4',
      'windows',
      'cat-carbide-nomad-3',
      'grbl',
      'enclosed',
      200,
      200,
      80,
      'kicad',
      'mm'
    ])
    expect(JSON.stringify(env.rows)).not.toContain('203.0.113.9')
    expect((await handle(req('/v1/usage', { v: 1 }), env)).status).toBe(400)
  })

  it('stores a report with its files and serves it only to the maintainer', async () => {
    const env = fakeEnv()
    const r = await handle(req('/v1/feedback', post()), env, new Date('2026-12-15T10:00:00Z'))
    expect(r.status).toBe(201)
    const { id } = (await r.json()) as { id: string }
    expect(env.kv.has(`report:${id}`)).toBe(true)
    expect(env.kv.get(`file:${id}:shot.png`)).toBeInstanceOf(Uint8Array)
    expect((await handle(req('/v1/admin/reports'), env)).status).toBe(401)
    expect(
      (await handle(req('/v1/admin/reports', undefined, { authorization: 'Bearer wrong-token-12' }), env))
        .status
    ).toBe(401)
    const auth = { authorization: 'Bearer secret-token-123' }
    const list = (await (await handle(req('/v1/admin/reports', undefined, auth), env)).json()) as {
      reports: { id: string; files: number }[]
    }
    expect(list.reports).toEqual([expect.objectContaining({ id, files: 2 })])
    const file = await handle(req(`/v1/admin/files/${id}/shot.png`, undefined, auth), env)
    expect(file.headers.get('content-disposition')).toBe('attachment')
    expect(file.headers.get('content-type')).toBe('image/png')
    expect((await handle(req(`/v1/admin/reports/${id}`, undefined, auth, 'DELETE'), env)).status).toBe(200)
    expect(env.kv.size).toBe(0)
  })

  it('refuses a disguised file and unknown routes', async () => {
    const env = fakeEnv()
    const bad = post({ attachments: [{ name: 'x.png', kind: 'image', data: btoa('MZ\x90\x00') }] })
    expect((await handle(req('/v1/feedback', bad), env)).status).toBe(400)
    expect(env.kv.size).toBe(0)
    expect((await handle(req('/v1/other', {}), env)).status).toBe(404)
  })
})
