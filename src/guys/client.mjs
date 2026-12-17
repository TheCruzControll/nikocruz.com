// Little Guy Studio client: the shared hill, private tryouts, drafts, releases and AI describe.
// Plain ES module. Importing only creates state. Listeners and timers start only in start().
// Write and model failures throw Error objects with .code and a human-facing .message.
// Every failure keeps the visitor's draft.

import { applyTurn, validContext } from './draft-tools.mjs'
import { valid, canonical, newDraft, validPatch, providers, modelFor, substitutes } from './kit.mjs'

export const hill = {
  guests: [],
  cap: 3,
  ttl: 86400000,
  paused: false,
  next: null,
  providers: [],
  online: false,
  ready: false,
  now: 0,
}
export const events = new EventTarget()

const DRAFT = 'little-guy-draft'
const TRYOUT = 'little-guy-private'
const RELEASE = 'little-guy-release'
const MINUTE = 60000
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/
const INVALID_LOOK =
  'This little guy has a part the studio does not support. Pick another part; your draft is saved.'
const CANCELLED = 'Cancelled. Your draft is unchanged.'

// The editor canvas shares an origin with the public site. Keep Studio trials
// in its own memory, even when the owner already has a public guest.
const preview = globalThis.window?.frameElement?.id === 'artboard'
const memory = new Map()
let seq = 0
let applied = 0
let inflight = null
let describing = false
let skew = 0
let running = null

// ---- storage: browser storage when available, page memory otherwise ----

function store(name) {
  if (preview) return null
  try {
    const s = globalThis[name]
    return s && typeof s.getItem === 'function' ? s : null
  } catch {
    return null
  }
}

function read(name, key) {
  const slot = name + ':' + key
  if (memory.has(slot)) return memory.get(slot)
  try {
    return store(name)?.getItem(key) ?? null
  } catch {
    return null
  }
}

// A null value removes the key. Returns false when only this page keeps the value.
function write(name, key, value) {
  const slot = name + ':' + key
  try {
    const s = store(name)
    if (!s) throw new Error('storage unavailable')
    if (value === null) s.removeItem(key)
    else s.setItem(key, value)
    memory.delete(slot)
    return true
  } catch {
    memory.set(slot, value)
    return false
  }
}

function parse(text) {
  try {
    return typeof text === 'string' ? JSON.parse(text) : null
  } catch {
    return null
  }
}

// ---- small helpers ----

const now = () => Date.now() + skew

const copy = (g) => ({ id: g.id, mine: g.mine, recipe: canonical(g.recipe), expires: g.expires })
const emit = () => events.dispatchEvent(new Event('change'))
const claim = () => ++seq
const commit = (n) => {
  if (n < applied) return false
  applied = n
  return true
}
const isGuest = (g) =>
  !!g &&
  typeof g.id === 'string' &&
  typeof g.mine === 'boolean' &&
  Number.isFinite(g.expires) &&
  valid(g.recipe)
const fail = (code, message, extra) => Object.assign(new Error(message), { code }, extra)
const wait = (seconds) =>
  !seconds
    ? 'a little while'
    : seconds < 90
      ? `${seconds} seconds`
      : `${Math.ceil(seconds / 60)} minutes`

function duration(ms) {
  const minutes = Math.max(1, Math.ceil(ms / MINUTE))
  if (minutes < 60) return minutes === 1 ? '1 minute' : `${minutes} minutes`
  const hours = Math.floor(minutes / 60)
  if (hours < 48) return hours === 1 ? '1 hour' : `${hours} hours`
  const days = Math.floor(hours / 24)
  return days === 1 ? '1 day' : `${days} days`
}

export function remaining(expires) {
  if (expires == null) return 'Private to this visit'
  const ms = expires - now()
  if (ms <= 0) return 'Leaving the hill now'
  return `${duration(ms)} left`
}

function fullMessage() {
  return hill.next
    ? `The hill is full. The next spot opens in ${duration(hill.next - now())}. Your draft is saved.`
    : 'The hill is full. Your draft is saved, so try again when a spot opens.'
}

// ---- reading and applying server state ----

function readView(data) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.guests)) return null
  return {
    guests: data.guests.filter(isGuest).map(copy),
    cap: Number.isInteger(data.cap) ? data.cap : hill.cap,
    ttl: Number.isFinite(data.ttl) ? data.ttl : hill.ttl,
    paused: data.paused === true,
    next: Number.isFinite(data.next) ? data.next : null,
    now: Number.isFinite(data.now) ? data.now : Date.now(),
    providers: Array.isArray(data.providers)
      ? data.providers.filter((p) => providers.includes(p))
      : undefined,
  }
}

function apply(view) {
  hill.guests = preview ? view.guests.map((g) => ({ ...g, mine: false })) : view.guests
  hill.cap = view.cap
  hill.ttl = view.ttl
  hill.paused = preview || view.paused
  hill.next = view.next
  hill.now = view.now
  hill.online = true
  if (view.providers && !preview) hill.providers = view.providers
  skew = view.now - Date.now()
}

// Only the newest request to start may write, so a slow older response cannot overwrite newer state.
function settle(n, view) {
  if (commit(n)) apply(view)
}

async function fetchHill(n) {
  const reply = await call('GET', '/api/hill')
  const view = reply.status === 200 ? readView(reply.data) : null
  if (view) settle(n, view)
  else if (commit(n)) hill.online = false
  hill.ready = true
  emit()
  return hill
}

// Concurrent calls share one request.
export function refresh() {
  if (inflight) return inflight
  const n = claim()
  const pending = fetchHill(n).finally(() => {
    if (inflight === pending) inflight = null
  })
  inflight = pending
  return pending
}

// ---- reads for the page ----

export function owner() {
  const mine = hill.guests.find((g) => g.mine)
  return mine ? copy(mine) : null
}

const privateGuest = (recipe) => ({
  id: 'private',
  mine: true,
  private: true,
  recipe,
  expires: null,
})

export function guestList() {
  const tryout = readTryout()
  const list = []
  let placed = false
  for (const g of hill.guests) {
    if (g.mine && tryout) {
      if (!placed) list.push(privateGuest(tryout))
      placed = true
    } else {
      list.push(copy(g))
    }
  }
  // Another browser can fill the last place after this local tryout began.
  // Keep the tryout in session storage until its place opens again.
  if (tryout && !placed && list.length < hill.cap) list.push(privateGuest(tryout))
  return list
}

// ---- drafts and private tryouts ----

export function hasSavedDraft() {
  return valid(parse(read('localStorage', DRAFT)))
}
export function draft() {
  const saved = parse(read('localStorage', DRAFT))
  return canonical(valid(saved) ? saved : newDraft())
}

// Returns true when stored in browser storage, false when only this page keeps it.
export function saveDraft(recipe) {
  if (!valid(recipe)) throw fail('invalid', INVALID_LOOK)
  return write('localStorage', DRAFT, JSON.stringify(canonical(recipe)))
}

function readTryout() {
  const saved = parse(read('sessionStorage', TRYOUT))
  return valid(saved) ? canonical(saved) : null
}

// A private tryout makes no network request. A new one is refused only when the hill is full and you have no spot.
export function tryPrivate(recipe) {
  if (recipe === null) {
    write('sessionStorage', TRYOUT, null)
  } else {
    if (!valid(recipe)) throw fail('invalid', INVALID_LOOK)
    if (!hill.guests.some((g) => g.mine) && hill.guests.length >= hill.cap)
      throw fail('full', fullMessage())
    write('sessionStorage', TRYOUT, JSON.stringify(canonical(recipe)))
  }
  emit()
}

// ---- requests ----

async function call(method, path, body, signal) {
  if (preview && method !== 'GET') return { status: 503, data: { error: 'paused' } }
  const request = new AbortController()
  const cancel = () => request.abort()
  signal?.addEventListener('abort', cancel, { once: true })
  const timeout = setTimeout(
    cancel,
    path === '/api/describe' ? 20000 : method === 'GET' ? 5000 : 10000,
  )
  const init = {
    method,
    cache: 'no-store',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
    signal: request.signal,
  }
  if (body !== undefined) {
    init.headers['Content-Type'] = 'application/json'
    init.body = JSON.stringify(body)
  }
  try {
    const response = await fetch(path, init)
    const data = await response.json().catch(() => null)
    if (request.signal.aborted) throw request.signal.reason
    const seconds = Number(response.headers?.get?.('Retry-After'))
    return {
      transport: false,
      aborted: false,
      status: response.status,
      data,
      retryAfter: seconds > 0 ? Math.ceil(seconds) : null,
    }
  } catch {
    return {
      transport: true,
      aborted: signal?.aborted === true,
      status: 0,
      data: null,
      retryAfter: null,
    }
  } finally {
    clearTimeout(timeout)
    signal?.removeEventListener('abort', cancel)
  }
}

// No answer, or a gateway error without the server's error code: the change may or may not have happened.
const isTransport = (reply) => reply.transport || (reply.status >= 500 && !reply.data?.error)

function writeError(reply) {
  const error = reply.data?.error
  if (isTransport(reply)) {
    return fail(
      'offline',
      'We could not confirm this with the hill, so nothing is marked as shared. Your draft is saved, and a retry will not create a duplicate.',
    )
  }
  if (reply.status === 429) {
    return fail(
      'limited',
      `Too many attempts from this connection. Try again in ${wait(reply.retryAfter)}. Your draft is saved.`,
      { retryAfter: reply.retryAfter },
    )
  }
  if (reply.status === 503 && error === 'paused') {
    return fail('paused', 'Changes are paused while the hill is looked after. Your draft is saved.')
  }
  if (reply.status === 409 && error === 'full') return fail('full', fullMessage())
  if (reply.status === 409 && error === 'exists') {
    return fail(
      'exists',
      'You already have a little guy on the hill. Your draft is saved, so you can update that one instead.',
    )
  }
  if (reply.status === 410) {
    return fail(
      'expired',
      'This release attempt expired before it was confirmed. Your draft is saved, so you can share it again.',
    )
  }
  if (reply.status === 404) {
    return fail(
      'not_found',
      'That little guy has already left the hill. Your draft is saved, so you can share it again.',
    )
  }
  if (reply.status === 400) return fail('invalid', INVALID_LOOK)
  if (reply.status === 403)
    return fail(
      'denied',
      'This visit could not be confirmed. Reload the page and try again. Your draft is saved.',
    )
  return fail(
    'unavailable',
    'Sharing is unavailable right now. Your draft is saved, so try again soon.',
  )
}

// One nonce per recipe, kept until the server answers. A retry after a lost response reuses it.
function pendingRelease(look) {
  const saved = parse(read('localStorage', RELEASE))
  if (saved && UUID.test(saved.nonce) && saved.look === look) return saved.nonce
  const nonce = crypto.randomUUID()
  write('localStorage', RELEASE, JSON.stringify({ nonce, look }))
  return nonce
}

export async function publish(recipe) {
  if (!valid(recipe)) throw fail('invalid', INVALID_LOOK)
  const look = canonical(recipe)
  const mine = hill.guests.find((g) => g.mine)
  const n = claim()
  const reply = mine
    ? await call('PATCH', '/api/hill', { id: mine.id, recipe: look })
    : await call('POST', '/api/hill', { nonce: pendingRelease(JSON.stringify(look)), recipe: look })
  if (!mine && !isTransport(reply)) write('localStorage', RELEASE, null)
  const view = readView(reply.data)
  if (reply.status === 200 && view) {
    settle(n, view)
    const shared = view.guests.find((g) => g.mine)
    if (!shared)
      throw fail(
        'unconfirmed',
        'The hill did not confirm your little guy, so nothing is marked as shared. Your draft is saved.',
      )
    write('sessionStorage', TRYOUT, null)
    emit()
    return copy(shared)
  }
  if (!mine && reply.status === 409 && reply.data?.error === 'exists' && view) {
    settle(n, view)
    emit()
    if (owner()) return publish(recipe)
  }
  if (view && reply.status === 409) {
    settle(n, view)
    emit()
  }
  if (mine && reply.status === 404) await refresh()
  throw writeError(reply)
}

export async function removeMine() {
  const mine = hill.guests.find((g) => g.mine)
  const tryout = readTryout()
  if (!mine && !tryout) return { removed: 'none' }
  if (mine) {
    const n = claim()
    const reply = await call('DELETE', '/api/hill', { id: mine.id })
    const view = readView(reply.data)
    if (reply.status === 200 && view) settle(n, view)
    else if (reply.status === 200 || reply.status === 404) await refresh()
    else throw writeError(reply)
  }
  if (tryout) tryPrivate(null)
  emit()
  return { removed: mine && tryout ? 'both' : mine ? 'shared' : 'private' }
}

export function localTime(at, current = new Date()) {
  const date = new Date(at)
  const tomorrow = new Date(current)
  tomorrow.setDate(current.getDate() + 1)
  const day =
    date.toDateString() === current.toDateString()
      ? ''
      : date.toDateString() === tomorrow.toDateString()
        ? 'tomorrow '
        : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' '
  return (
    day +
    'at ' +
    date.toLocaleTimeString(undefined, {
      hour: 'numeric',
      minute: '2-digit',
      ...(at - current < 120000 ? { second: '2-digit' } : {}),
    })
  )
}

function describeError(reply) {
  const error = reply.data?.error
  if (reply.status === 429) {
    return fail(
      'limited',
      reply.retryAfter
        ? `You can generate again ${localTime(Date.now() + reply.retryAfter * 1000)}. Your draft is safe.`
        : 'You’ve reached the generation limit. Your draft is safe.',
      { retryAfter: reply.retryAfter },
    )
  }
  if (reply.status === 409) return fail('full', 'The hill is full. You can still build by hand.')
  if (reply.status === 503 && error === 'paused')
    return fail('paused', 'Generation is paused. You can still build by hand.')
  if (reply.status === 403)
    return fail('denied', 'This visit could not be confirmed. Reload the page and try again.')
  if (reply.status === 400)
    return fail('invalid', 'That description could not be used. Shorten it and try again.')
  return fail('unavailable', 'Your character is unchanged. Retry or describe one change at a time.')
}

// Resolves a validated partial recipe. The caller decides how to apply it and must drop stale results.
export async function describe({ model, effort, prompt, context }, signal) {
  if(context!==undefined&&!validContext(context))throw fail('invalid',INVALID_LOOK)
  // New Studio turns let the Worker choose. Keep validating the legacy explicit pair.
  const automatic = context && model === undefined && effort === undefined
  if (!automatic && !modelFor(model, effort)) throw fail('invalid', 'AI is unavailable.')
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 220) {
    throw fail('invalid', 'Describe your little guy in 1 to 220 characters.')
  }
  if (signal?.aborted) throw fail('cancelled', CANCELLED)
  if (describing)
    throw fail('busy', 'Already describing a little guy. Wait for it to finish or cancel it first.')
  describing = true
  try {
    const reply = await call(
      'POST',
      '/api/describe',
      { model, effort, prompt: prompt.trim(), context },
      signal,
    )
    if (reply.aborted) throw fail('cancelled', CANCELLED)
    if (isTransport(reply))
      throw fail('offline', 'The connection timed out or went offline. Your draft is safe.')
    if (reply.status === 200) {
      if(context){
        const {revision,operations}=reply.data||{}
        if(revision!==context.revision||Object.keys(reply.data).length!==2)
          throw fail('invalid','That suggestion belongs to an older draft.')
        return applyTurn(context,prompt,{operations},revision)
      }
      const { patch, substitute } = reply.data ?? {}
      if (validPatch(patch) && substitutes.includes(substitute)) return { patch, substitute }
      throw fail(
        'invalid',
        'The suggestion did not fit the catalog. Try other words or pick parts by hand.',
      )
    }
    throw describeError(reply)
  } finally {
    describing = false
  }
}

// ---- expiry and timers, started only by start() ----

function sweep() {
  const at = now()
  const live = hill.guests.filter((g) => g.expires > at)
  if (live.length === hill.guests.length) return false
  hill.guests = live
  hill.next = live.length >= hill.cap ? Math.min(...live.map((g) => g.expires)) : null
  return true
}

// Refreshes now, when the tab becomes visible, every minute while visible, and at each expiry.
// Returns a stop function. Calling start() again returns the running stop function.
export function start() {
  if (running) return running
  const doc = typeof document === 'undefined' ? null : document
  let interval = null
  let expiry = null

  const stopInterval = () => {
    clearInterval(interval)
    interval = null
  }
  const startInterval = () => {
    if (interval === null) interval = setInterval(() => refresh(), MINUTE)
  }
  const scheduleExpiry = () => {
    clearTimeout(expiry)
    const times = hill.guests.map((g) => g.expires)
    expiry = times.length
      ? setTimeout(onExpiry, Math.min(Math.max(0, Math.min(...times) - now()), 2147483647))
      : null
  }
  function onExpiry() {
    expiry = null
    if (sweep()) emit()
    refresh()
  }
  const onChange = () => scheduleExpiry()
  const onVisibility = () => {
    if (doc.visibilityState === 'hidden') {
      stopInterval()
    } else {
      refresh()
      startInterval()
    }
  }
  const stop = () => {
    stopInterval()
    clearTimeout(expiry)
    expiry = null
    events.removeEventListener('change', onChange)
    doc?.removeEventListener('visibilitychange', onVisibility)
    running = null
  }

  events.addEventListener('change', onChange)
  doc?.addEventListener('visibilitychange', onVisibility)
  running = stop
  if (!doc || doc.visibilityState !== 'hidden') startInterval()
  refresh()
  scheduleExpiry()
  return stop
}
