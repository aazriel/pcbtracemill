/**
 * PCB TraceMill feedback receiver (D-048), a Cloudflare Worker.
 *
 *   POST /v1/usage      anonymous usage ping (only sent after the user agreed), one row per install per day
 *   POST /v1/feedback   a private report or an "everything works" answer, with checked attachments
 *   /v1/admin/...       read and delete, for the maintainer only (Bearer ADMIN_TOKEN)
 *
 * IP addresses are used only for rate limiting and are never stored. Usage rows are deleted after
 * 400 days (daily cron), reports after 365 days (KV expiry) or when the maintainer deletes them.
 */
import { validateFeedback, validateUsage } from '../../../src/core/feedback'

// ───────────────────────────── the few Cloudflare types used (no extra dependency)
interface D1Result<T> {
  results: T[]
}
interface D1Prepared {
  bind(...values: unknown[]): D1Prepared
  run(): Promise<unknown>
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>
}
export interface D1Database {
  prepare(sql: string): D1Prepared
}
export interface KVNamespace {
  get(key: string, type: 'text'): Promise<string | null>
  get(key: string, type: 'arrayBuffer'): Promise<ArrayBuffer | null>
  put(
    key: string,
    value: string | ArrayBuffer | Uint8Array,
    opts?: { expirationTtl?: number; metadata?: unknown }
  ): Promise<void>
  delete(key: string): Promise<void>
  list(opts: { prefix: string; limit?: number; cursor?: string }): Promise<{
    keys: { name: string }[]
    list_complete: boolean
    cursor?: string
  }>
}
export interface RateLimit {
  limit(opts: { key: string }): Promise<{ success: boolean }>
}
export interface Env {
  DB: D1Database
  REPORTS: KVNamespace
  LIMIT?: RateLimit
  ADMIN_TOKEN?: string
}

const REPORT_TTL = 365 * 24 * 3600
const USAGE_KEEP_DAYS = 400
/** base64 makes pictures a third larger; 15 MB of files fit. */
const MAX_REQUEST_BYTES = 22 * 1024 * 1024

const json = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
  })

/** Same length compare, so the token cannot be guessed from timing. */
function sameText(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false
  let d = 0
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return d === 0
}

async function readJson(req: Request): Promise<unknown> {
  const len = Number(req.headers.get('content-length') ?? '0')
  if (len > MAX_REQUEST_BYTES) throw new Error('too large')
  const text = await req.text()
  if (text.length > MAX_REQUEST_BYTES) throw new Error('too large')
  return JSON.parse(text)
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

function newId(now: Date): string {
  const rnd = crypto.getRandomValues(new Uint8Array(4))
  const hex = Array.from(rnd, (b) => b.toString(16).padStart(2, '0')).join('')
  return `${now.toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-')}-${hex}`
}

export async function handle(req: Request, env: Env, now = new Date()): Promise<Response> {
  const url = new URL(req.url)
  const path = url.pathname.replace(/\/+$/, '') || '/'

  if (path.startsWith('/v1/admin')) return admin(req, env, path, url)

  if (req.method === 'GET' && path === '/') return new Response('PCB TraceMill feedback receiver\n')

  if (req.method !== 'POST' || (path !== '/v1/usage' && path !== '/v1/feedback'))
    return json({ error: 'not found' }, 404)

  const ip = req.headers.get('cf-connecting-ip') ?? 'unknown'
  if (env.LIMIT && !(await env.LIMIT.limit({ key: `${path}:${ip}` })).success)
    return json({ error: 'too many requests, try again in a minute' }, 429)

  let body: unknown
  try {
    body = await readJson(req)
  } catch {
    return json({ error: 'bad or too large request' }, 400)
  }

  if (path === '/v1/usage') {
    const p = validateUsage(body)
    if (!p) return json({ error: 'bad usage data' }, 400)
    const m = p.machine
    await env.DB.prepare(
      `INSERT OR REPLACE INTO usage (day, install, app, os, preset, post, kind, ax, ay, az, eda, units)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        now.toISOString().slice(0, 10),
        p.install,
        p.app,
        p.os,
        m?.preset ?? null,
        m?.post ?? null,
        m?.kind ?? null,
        m?.area[0] ?? null,
        m?.area[1] ?? null,
        m?.area[2] ?? null,
        p.eda,
        p.units
      )
      .run()
    return new Response(null, { status: 204 })
  }

  const v = validateFeedback(body)
  if (!v.ok) return json({ error: v.reason }, 400)
  const f = v.post
  const id = newId(now)
  for (const a of f.attachments) {
    const value = a.kind === 'image' ? base64ToBytes(a.data) : a.data
    await env.REPORTS.put(`file:${id}:${a.name}`, value, { expirationTtl: REPORT_TTL })
  }
  const record = {
    id,
    at: now.toISOString(),
    kind: f.kind,
    app: f.app,
    os: f.os,
    title: f.title,
    body: f.body,
    contact: f.contact,
    files: f.attachments.map((a) => ({ name: a.name, kind: a.kind }))
  }
  await env.REPORTS.put(`report:${id}`, JSON.stringify(record), {
    expirationTtl: REPORT_TTL,
    metadata: { kind: f.kind, title: f.title.slice(0, 100) }
  })
  return json({ id }, 201)
}

async function admin(req: Request, env: Env, path: string, url: URL): Promise<Response> {
  const auth = req.headers.get('authorization') ?? ''
  if (!sameText(auth, `Bearer ${env.ADMIN_TOKEN ?? ''}`) || !env.ADMIN_TOKEN)
    return json({ error: 'not allowed' }, 401)

  if (req.method === 'GET' && path === '/v1/admin/usage') {
    const days = Math.min(400, Math.max(1, Number(url.searchParams.get('days') ?? '30') || 30))
    const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10)
    // per install its latest day in the window, then counted by each field
    const latest = `SELECT * FROM usage u WHERE day >= ?1 AND day = (SELECT MAX(day) FROM usage WHERE install = u.install AND day >= ?1)`
    const by = async (col: string): Promise<unknown[]> =>
      (
        await env.DB.prepare(
          `SELECT ${col} AS value, COUNT(*) AS installs FROM (${latest}) GROUP BY ${col} ORDER BY installs DESC`
        )
          .bind(since)
          .all()
      ).results
    const total = (
      await env.DB.prepare(`SELECT COUNT(DISTINCT install) AS installs FROM usage WHERE day >= ?1`)
        .bind(since)
        .all()
    ).results[0]
    return json({
      since,
      total,
      machines: await by('preset'),
      controllers: await by('post'),
      kinds: await by('kind'),
      os: await by('os'),
      versions: await by('app'),
      design: await by('eda'),
      areas: (
        await env.DB.prepare(
          `SELECT ax, ay, az, COUNT(*) AS installs FROM (${latest}) WHERE preset = 'custom' GROUP BY ax, ay, az ORDER BY installs DESC LIMIT 50`
        )
          .bind(since)
          .all()
      ).results
    })
  }

  if (req.method === 'GET' && path === '/v1/admin/reports') {
    const keys = await env.REPORTS.list({
      prefix: 'report:',
      limit: 200,
      cursor: url.searchParams.get('cursor') ?? undefined
    })
    const reports = []
    for (const k of keys.keys) {
      const r = await env.REPORTS.get(k.name, 'text')
      if (!r) continue
      const { id, at, kind, app, os, title, files, contact } = JSON.parse(r)
      reports.push({ id, at, kind, app, os, title, files: files.length, answerWanted: !!contact })
    }
    return json({ reports, cursor: keys.list_complete ? null : keys.cursor })
  }

  const one = /^\/v1\/admin\/reports\/([0-9A-Za-z-]+)$/.exec(path)
  if (one && req.method === 'GET') {
    const r = await env.REPORTS.get(`report:${one[1]}`, 'text')
    return r ? json(JSON.parse(r)) : json({ error: 'not found' }, 404)
  }
  if (one && req.method === 'DELETE') {
    const r = await env.REPORTS.get(`report:${one[1]}`, 'text')
    if (!r) return json({ error: 'not found' }, 404)
    for (const f of JSON.parse(r).files as { name: string }[])
      await env.REPORTS.delete(`file:${one[1]}:${f.name}`)
    await env.REPORTS.delete(`report:${one[1]}`)
    return json({ deleted: one[1] })
  }

  const file = /^\/v1\/admin\/files\/([0-9A-Za-z-]+)\/([A-Za-z0-9._-]+)$/.exec(path)
  if (file && req.method === 'GET') {
    const data = await env.REPORTS.get(`file:${file[1]}:${file[2]}`, 'arrayBuffer')
    if (!data) return json({ error: 'not found' }, 404)
    const type = file[2].endsWith('.png')
      ? 'image/png'
      : file[2].endsWith('.jpg')
        ? 'image/jpeg'
        : 'text/plain; charset=utf-8'
    // always a download, never shown as a page, so nothing in a file can run in a browser
    return new Response(data, {
      headers: {
        'content-type': type,
        'content-disposition': 'attachment',
        'x-content-type-options': 'nosniff'
      }
    })
  }

  return json({ error: 'not found' }, 404)
}

export default {
  fetch: (req: Request, env: Env): Promise<Response> =>
    handle(req, env).catch(() => json({ error: 'something went wrong' }, 500)),
  // daily: forget usage rows older than USAGE_KEEP_DAYS
  scheduled: async (_e: unknown, env: Env): Promise<void> => {
    const cut = new Date(Date.now() - USAGE_KEEP_DAYS * 86400000).toISOString().slice(0, 10)
    await env.DB.prepare('DELETE FROM usage WHERE day < ?').bind(cut).run()
  }
}
