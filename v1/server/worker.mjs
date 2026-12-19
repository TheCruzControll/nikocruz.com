import { Editions } from './editions.mjs'
import { cookieName } from './passkeys.mjs'
import { page } from './pages.mjs'
import { DurableObject } from 'cloudflare:workers'
import { networkKey } from './identity.mjs'
import { valid, modelFor } from '../src/guys/kit.mjs'
import { localTurn, validContext } from '../src/guys/draft-tools.mjs'
import { question, referenceNotes, directions, replySchema, checkedAnswer } from './answers.mjs'
import { generate, available, automaticModel, structured } from './generate.mjs'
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
  get book() {
    return (this._book ??= new Editions(this.ctx, this.env))
  }
  async edit(...args) {
    return this.book.edit(...args)
  }
  async authorized(origin, token) {
    return this.book.authorize(origin, token)
  }
  async published() {
    return this.book.published()
  }
  get rules() {
    const row = this.sql.exec("SELECT value FROM config WHERE key='operations'").toArray()[0]
    return row
      ? JSON.parse(row.value)
      : { revision: 0, cap: this.cap, ttl: this.ttl / 1000, paused: false, ai: true, budget: 100 }
  }
  async operations(action, data) {
    return this.ctx.storage.transactionSync(() => {
      const now = Date.now(),
        settings = this.rules
      if (action === 'remove') {
        if (!uuid(data.id)) return fail('invalid')
        this.sql.exec('DELETE FROM guests WHERE id=?', data.id)
      } else if (action === 'settings') {
        if (data.revision !== settings.revision) return fail('conflict', 409)
        const { cap, ttl, paused, ai, budget } = data
        if (
          !Number.isInteger(cap) ||
          cap < 1 ||
          cap > 3 ||
          !Number.isInteger(ttl) ||
          ttl < 60 ||
          ttl > 259200 ||
          typeof paused !== 'boolean' ||
          typeof ai !== 'boolean' ||
          !Number.isInteger(budget) ||
          budget < 0 ||
          budget > 100
        )
          return fail('invalid')
        this.sql.exec(
          "INSERT OR REPLACE INTO config VALUES('operations',?)",
          JSON.stringify({ revision: settings.revision + 1, cap, ttl, paused, ai, budget }),
        )
      }
      const used = this.sql
        .exec("SELECT count(*) n FROM attempts WHERE kind='ai' AND at>?", now - day * 30)
        .one().n
      return ok({
        settings: this.rules,
        guests: this.view('', now).guests,
        used,
        providers: available(this.env, this.env.ORIGIN),
        locked: this.env.WRITES_PAUSED === 'true',
      })
    })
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
    const rules = this.rules
    return {
      guests,
      cap: rules.cap,
      ttl: rules.ttl * 1000,
      now,
      paused: rules.paused || this.env.WRITES_PAUSED === 'true',
      ai: rules.ai && !rules.paused && rules.budget > 0,
      next: guests.length >= rules.cap ? Math.min(...guests.map((g) => g.expires)) : null,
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
      const rules = this.rules
      if (rules.paused || this.env.WRITES_PAUSED === 'true') return fail('paused', 503)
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
        if (!rules.ai || !rules.budget) return fail('unavailable', 503)
        if (view.next && !own && !data?.chat) return full(view)
        // Each attempt, including timeouts, reserves a full cent from a rolling $1 allowance.
        return (
          this.throttle('ai', who, net, now, [
            // Let a visitor ask a follow-up while keeping the same daily and monthly caps.
            ...(data?.chat ? [] : [['person', who, 30000, 1], ['network', net, 30000, 1]]),
            ['network', net, day, 3],
            ['', null, minute, 4],
            ['', null, day, 15],
            ['', null, 30 * day, rules.budget],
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
          now + rules.ttl * 1000,
          now,
        )
        this.sql.exec(
          'INSERT INTO receipts VALUES(?,?,?,?)',
          data.nonce,
          who,
          id,
          now + rules.ttl * 1000 + day,
        )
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

async function read(request, limit = maxBytes, binary = false) {
  if (
    !request.body ||
    (!binary && !/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type') || '')) ||
    Number(request.headers.get('Content-Length')) > limit
  )
    return
  const reader = request.body.getReader()
  const bytes = new Uint8Array(limit)
  let offset = 0
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    if (value.length + offset > limit) {
      await reader.cancel()
      return
    }
    bytes.set(value, offset)
    offset += value.length
  }
  if (binary) return bytes.slice(0, offset)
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
  const book = () => env.HILL.getByName('portfolio-owner-v1')
  if (!path.startsWith('/api/')) return page(request, env, () => book().published())
  const ownerPath = path.startsWith('/api/owner/')
  const picture = path.startsWith('/api/pictures/')
  const published = path === '/api/edition'
  const admin = path === '/api/moderate'
  const chat = path === '/api/ask'
  const ai = chat || path === '/api/describe'
  if (!ownerPath && !published && !picture && !admin && !ai && path !== '/api/hill')
    return answer(fail('missing', 404))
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
  if (published)
    return method === 'GET' ? answer(ok(await book().published())) : answer(fail('method', 405))
  if (ownerPath || picture) {
    if (!local && url.origin !== (env.OWNER_ORIGIN || env.ORIGIN))
      return answer(fail('denied', 403))
    const action = picture ? 'image' : path.slice('/api/owner/'.length)
    const readOnly = ['session', 'state', 'image', 'operations'].includes(action)
    if (method !== (readOnly ? 'GET' : 'POST')) return answer(fail('method', 405))
    const site = request.headers.get('sec-fetch-site')
    if (
      (site && site !== 'same-origin' && site !== 'none') ||
      (!readOnly && request.headers.get('origin') !== url.origin)
    )
      return answer(fail('denied', 403))
    const token =
      request.headers
        .get('cookie')
        ?.split(/; */)
        .find((p) => p.startsWith(cookieName(url.origin) + '='))
        ?.split('=')[1] || ''
    // Public pages check only session lifetime. Anonymous visitors need no storage read.
    if (action === 'session' && token.length !== 72) return answer(ok({ remainingMs: 0 }))
    const data = picture
      ? { id: path.slice('/api/pictures/'.length) }
      : readOnly
        ? {}
        : action === 'upload'
          ? await read(request, 600000, true)
          : await read(request, action === 'save' ? 150000 : 20000)
    if (!data || typeof data !== 'object') return answer(fail('invalid'))
    const desk = book()
    if (['operations', 'settings', 'remove'].includes(action)) {
      if (!(await desk.authorized(url.origin, token))) return answer(fail('denied', 403))
      return answer(await env.HILL.getByName('the-hill-v1').operations(action, data))
    }
    const result = await desk.edit(action, data, url.origin, token, addr)
    if (result.image)
      return new Response(result.image, {
        headers: {
          'Content-Type': 'image/webp',
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'private, no-store',
          'Cross-Origin-Resource-Policy': 'same-origin',
          'Content-Security-Policy': "default-src 'none'; sandbox",
        },
      })
    const reply = answer(result)
    if (result.cookie) reply.headers.set('Set-Cookie', result.cookie)
    return reply
  }
  const cookie = request.headers.get('Cookie')?.match(/(?:^|; *)__Host-niko=([^;]+)/)?.[1]
  const fresh = !uuid(cookie)
  const identity = fresh ? crypto.randomUUID() : cookie
  const room = env.HILL.getByName('the-hill-v1')
  const visit = (action, data) => room.visit(identity, addr, action, data)
  if (method === 'GET') {
    const reply = await visit('GET')
    reply.data.providers = reply.data.ai ? available(env, url.origin) : []
    delete reply.data.ai
    return answer(reply, fresh ? identity : null)
  }
  if (admin) {
    if (
      !env.MODERATION_KEY ||
      request.headers.get('Authorization') !== 'Bearer ' + env.MODERATION_KEY
    )
      return answer(fail('denied', 403))
    return answer(await visit('moderate', await read(request)))
  }
  if (
    fresh ||
    request.headers.get('Origin') !== url.origin ||
    request.headers.get('Sec-Fetch-Site') === 'cross-site'
  )
    return answer(fail('denied', 403))
  const data = await read(request, ai ? 4096 : maxBytes)
  if (chat) {
    const turn = question(data)
    if (!turn) return answer(await visit('bad'))
    const enabled = available(env, url.origin)
    const model = automaticModel(enabled)
    if (!model) return answer(fail('unavailable', 503))
    const reservation = await visit('ai', { chat: true })
    if (reservation.status !== 200) return answer(reservation)
    const notes = referenceNotes(turn, await book().published())
    const input = JSON.stringify({ question: turn.prompt, previous: turn.previous, notes })
    const result = await structured(env, model, 'low', input, send, directions, replySchema(notes), 'portfolio_answer', 1024)
    const reply = checkedAnswer(result, notes)
    return answer(reply ? ok(reply) : fail('unavailable', 503))
  }
  if (ai) {
    const enabled = available(env, url.origin)
    const automatic = data?.context && !Object.hasOwn(data, 'model') && !Object.hasOwn(data, 'effort')
    const effort = automatic ? 'low' : data?.effort
    const model = automatic ? automaticModel(enabled) : modelFor(data?.model, effort)
    if (
      (!automatic && !model) ||
      (Object.hasOwn(data, 'context')
        ? Object.keys(data).length !== (automatic ? 2 : 4) || !validContext(data.context)
        : Object.keys(data).length !== 3) ||
      typeof data.prompt !== 'string' ||
      !data.prompt.trim() ||
      data.prompt.length > 220
    )
      return answer(await visit('bad'))
    if(data.context){
      const local=localTurn(data.prompt,data.context)
      if(local.notice||local.history)return answer(await visit('bad'))
    }
    if (!model || !enabled.includes(model.provider))
      return answer(fail('unavailable', 503))
    const reservation = await visit('ai')
    if (reservation.status !== 200) return answer(reservation)
    const result = await generate(env, model, effort, data.prompt.trim(), send, data.context)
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
