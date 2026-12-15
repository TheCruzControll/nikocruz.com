import { DurableObject } from 'cloudflare:workers'
import { networkKey } from './identity.mjs'
import { valid, modelFor } from '../src/guys/kit.mjs'
import { generate, available } from './generate.mjs'
const day = 86400000,
  minute = 60000
const uuid = (x) =>
  typeof x === 'string' &&
  /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(x)
const fail = (error, status = 400, seconds) => ({ status, data: { error }, seconds })
const ok = (data) => ({ status: 200, data })
const full = (state) => ({ status: 409, data: { error: 'full', ...state } })
const maxBytes = 2304
export class Hillside extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    this.sql = ctx.storage.sql
    this.sql
      .exec(`CREATE TABLE IF NOT EXISTS guests(id TEXT PRIMARY KEY, owner TEXT UNIQUE, design TEXT, expires INTEGER, created INTEGER);
   CREATE TABLE IF NOT EXISTS receipts(nonce TEXT PRIMARY KEY, owner TEXT, id TEXT, expires INTEGER);
   CREATE TABLE IF NOT EXISTS attempts(at INTEGER, person TEXT, network TEXT, kind TEXT);
   CREATE INDEX IF NOT EXISTS age ON attempts(at);
   CREATE TABLE IF NOT EXISTS config(key TEXT PRIMARY KEY,value TEXT);`)
    this.sql.exec('INSERT OR IGNORE INTO config VALUES(?,?)', 'salt', crypto.randomUUID())
    this.salt = this.sql.exec("SELECT value FROM config WHERE key='salt'").one().value
    this.cap = Math.min(3, Math.max(1, Math.floor(Number(env.CAP) || 3)))
    this.ttl = Math.min(day * 3, Math.max(60_000, (Number(env.TTL_SECONDS) || 86400) * 1000))
  }
  clean(now) {
    this.sql.exec('DELETE FROM guests WHERE expires<=?', now)
    this.sql.exec('DELETE FROM receipts WHERE expires<=?', now)
    this.sql.exec(
      "DELETE FROM attempts WHERE at<=? OR (kind!='ai' AND at<=?)",
      now - day * 30,
      now - day,
    )
  }
  async alarm() {
    this.clean(Date.now())
    await this.schedule()
  }
  async schedule() {
    const next = this.sql
      .exec(
        "SELECT min(t) t FROM (SELECT expires t FROM guests UNION ALL SELECT expires FROM receipts UNION ALL SELECT at+CASE WHEN kind='ai' THEN ? ELSE ? END FROM attempts)",
        day * 30,
        day,
      )
      .one().t
    if (next) await this.ctx.storage.setAlarm(Math.max(next, Date.now() + 1000))
  }
  view(who, now) {
    const guests = this.sql
      .exec('SELECT * FROM guests WHERE expires>? ORDER BY created ASC', now)
      .toArray()
      .map(({ id, owner, design, expires }) => ({
        id,
        mine: owner === who,
        recipe: JSON.parse(design),
        expires,
      }))
    return {
      guests,
      cap: this.cap,
      ttl: this.ttl,
      now,
      paused: this.env.WRITES_PAUSED === 'true',
      next: guests.length >= this.cap ? Math.min(...guests.map((g) => g.expires)) : null,
    }
  }
  throttle(kind, who, net, now, limits) {
    let wait = 0
    for (const [field, key, span, count] of limits) {
      const row = this.sql
        .exec(
          'SELECT count(*) n, min(at) start FROM attempts WHERE at>? AND kind=?' +
            (field ? ' AND ' + field + '=?' : ''),
          now - span,
          kind,
          ...(field ? [key] : []),
        )
        .one()
      if (row.n >= count) wait = Math.max(wait, row.start + span - now)
    }
    if (wait) return fail('limit', 429, Math.ceil(wait / 1000))
    this.sql.exec('INSERT INTO attempts VALUES(?,?,?,?)', now, who, net, kind)
  }
  async visit(identity, address, action, data) {
    const [who, net] = await Promise.all([
      networkKey(identity, this.salt),
      networkKey(address, this.salt),
    ])
    const now = Date.now()
    if (action === 'GET') return ok(this.view(who, now))
    const result = this.ctx.storage.transactionSync(() => {
      this.clean(now)
      if (action === 'moderate') {
        if (!uuid(data?.id)) return fail('invalid')
        this.sql.exec('DELETE FROM guests WHERE id=?', data.id)
        return ok({ removed: true })
      }
      if (this.env.WRITES_PAUSED === 'true') return fail('paused', 503)
      const limited = this.throttle('write', who, net, now, [
        ['person', who, minute, 12],
        ['network', net, minute, 32],
        ['', null, minute, 100],
      ])
      if (limited) return limited
      if (action === 'bad') return fail('invalid')
      const view = this.view(who, now)
      const own = view.guests.find((g) => g.mine)
      if (action === 'ai') {
        if (view.next && !own) return full(view)
        // Each attempt, including timeouts, reserves a full cent from a rolling $1 allowance.
        return (
          this.throttle('ai', who, net, now, [
            ['person', who, 30000, 1],
            ['network', net, 30000, 1],
            ['network', net, day, 3],
            ['', null, minute, 4],
            ['', null, day, 15],
            ['', null, 30 * day, 100],
          ]) || ok({})
        )
      }
      if (!data || typeof data !== 'object' || Array.isArray(data)) return fail('invalid')
      if (action === 'POST') {
        if (!uuid(data.nonce) || !valid(data.recipe) || Object.keys(data).length !== 2)
          return fail('invalid')
        const receipt = this.sql
          .exec('SELECT id,owner FROM receipts WHERE nonce=?', data.nonce)
          .toArray()[0]
        if (receipt)
          return receipt.owner === who && own?.id === receipt.id ? ok(view) : fail('expired', 410)
        if (own) return { status: 409, data: { error: 'exists', ...view } }
        if (view.next) return full(view)
        const blocked = this.throttle('new', who, net, now, [
          ['person', who, day, 4],
          ['network', net, day, 8],
          ['', null, day, 36],
        ])
        if (blocked) return blocked
        const id = crypto.randomUUID()
        this.sql.exec(
          'INSERT INTO guests VALUES(?,?,?,?,?)',
          id,
          who,
          JSON.stringify(data.recipe),
          now + this.ttl,
          now,
        )
        this.sql.exec('INSERT INTO receipts VALUES(?,?,?,?)', data.nonce, who, id, now + this.ttl + day)
      } else {
        if (!uuid(data.id) || data.id !== own?.id) return fail('not_found', 404)
        if (action === 'PATCH' && valid(data.recipe) && Object.keys(data).length === 2)
          this.sql.exec(
            'UPDATE guests SET design=? WHERE id=? AND owner=?',
            JSON.stringify(data.recipe),
            data.id,
            who,
          )
        else if (action === 'DELETE' && Object.keys(data).length === 1)
          this.sql.exec('DELETE FROM guests WHERE id=? AND owner=?', data.id, who)
        else return fail('invalid')
      }
      return ok(this.view(who, now))
    })
    if (!result.seconds) await this.schedule()
    return result
  }
}

async function read(request) {
  if (
    !request.body ||
    !/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type') || '') ||
    Number(request.headers.get('Content-Length')) > maxBytes
  )
    return
  const reader = request.body.getReader()
  const bytes = new Uint8Array(maxBytes)
  let offset = 0
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    if (value.length + offset > maxBytes) {
      await reader.cancel()
      return
    }
    bytes.set(value, offset)
    offset += value.length
  }
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, offset)))
  } catch {
    return
  }
}
function answer({ status, data, seconds }, cookie) {
  const headers = {
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    'Cross-Origin-Resource-Policy': 'same-origin',
  }
  if (seconds) headers['Retry-After'] = String(seconds)
  if (cookie)
    headers['Set-Cookie'] =
      '__Host-niko=' + cookie + '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=604800'
  return Response.json(data, { status, headers })
}
export async function handle(request, env, send = fetch) {
  const url = new URL(request.url)
  const path = url.pathname,
    method = request.method
  if (!path.startsWith('/api/')) return env.ASSETS.fetch(request)
  const admin = path === '/api/moderate'
  const ai = path === '/api/describe'
  if (!admin && !ai && path !== '/api/hill') return answer(fail('missing', 404))
  if (ai || admin ? method !== 'POST' : !['GET', 'POST', 'PATCH', 'DELETE'].includes(method))
    return answer(fail('method', 405))
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  if (
    !local &&
    url.origin !== env.ORIGIN &&
    !(env.ORIGIN === 'staging' && url.hostname.endsWith('.workers.dev'))
  )
    return answer(fail('origin', 403))
  const addr =
    env.SERVICE_ONLY === 'true'
      ? request.headers.get('X-Hill-Network')
      : request.headers.get('CF-Connecting-IP') || (local ? '127.0.0.1' : null)
  if (!addr) return answer(fail('unavailable', 503))
  const cookie = request.headers.get('Cookie')?.match(/(?:^|; *)__Host-niko=([^;]+)/)?.[1]
  const fresh = !uuid(cookie)
  const identity = fresh ? crypto.randomUUID() : cookie
  const room = env.HILL.getByName('the-hill-v1')
  const visit = (action, data) => room.visit(identity, addr, action, data)
  if (method === 'GET') {
    const reply = await visit('GET')
    reply.data.providers = available(env, url.origin)
    return answer(reply, fresh ? identity : null)
  }
  if (admin) {
    if (!env.MODERATION_KEY || request.headers.get('Authorization') !== 'Bearer ' + env.MODERATION_KEY)
      return answer(fail('denied', 403))
    return answer(await visit('moderate', await read(request)))
  }
  if (
    fresh ||
    request.headers.get('Origin') !== url.origin ||
    request.headers.get('Sec-Fetch-Site') === 'cross-site'
  )
    return answer(fail('denied', 403))
  const data = await read(request)
  if (ai) {
    const model = modelFor(data?.model, data?.effort)
    if (
      !model ||
      Object.keys(data).length !== 3 ||
      typeof data.prompt !== 'string' ||
      !data.prompt.trim() ||
      data.prompt.length > 220
    )
      return answer(await visit('bad'))
    if (!available(env, url.origin).includes(model.provider)) return answer(fail('unavailable', 503))
    const reservation = await visit('ai')
    if (reservation.status !== 200) return answer(reservation)
    const result = await generate(env, model, data.effort, data.prompt.trim(), send)
    return answer(result ? ok(result) : fail('unavailable', 503))
  }
  return answer(await visit(method, data))
}
export default {
  async fetch(request, env) {
    try {
      return await handle(request, env)
    } catch {
      return answer(fail('unavailable', 503))
    }
  },
}
