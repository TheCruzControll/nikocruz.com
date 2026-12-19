import { describe, it, beforeEach, afterEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import * as guys from '../src/guys/client.mjs'
import { starter, newDraft, residents, choices, schema } from '../src/guys/kit.mjs'

const { hill } = guys
const HOUR = 3600000
const UUID_RE = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/

// ---- fakes ----

class MemoryStorage {
  #items = new Map()
  getItem(key) {
    return this.#items.has(key) ? this.#items.get(key) : null
  }
  setItem(key, value) {
    this.#items.set(key, String(value))
  }
  removeItem(key) {
    this.#items.delete(key)
  }
  dump() {
    return [...this.#items.values()].join('\n')
  }
}

class BlockedStorage {
  getItem() {
    throw new DOMException('blocked', 'SecurityError')
  }
  setItem() {
    throw new DOMException('blocked', 'SecurityError')
  }
  removeItem() {
    throw new DOMException('blocked', 'SecurityError')
  }
}

const json = (status, data, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  })
const view = (guests = [], extra = {}) => ({
  guests,
  cap: 3,
  ttl: 86400000,
  now: Date.now(),
  paused: false,
  next: null,
  ...extra,
})
const guest = (extra = {}) => ({
  id: crypto.randomUUID(),
  mine: false,
  recipe: starter(1),
  expires: Date.now() + 24 * HOUR,
  ...extra,
})
const patch = () => Object.fromEntries(choices.map((k) => [k, schema.properties[k].enum[0]]))
const settle = () => new Promise((resolve) => setImmediate(resolve))
const deferred = () => {
  let resolve
  let reject
  const promise = new Promise((a, b) => {
    resolve = a
    reject = b
  })
  return { promise, resolve, reject }
}

const originals = new Map()
function swap(name, value) {
  if (!originals.has(name))
    originals.set(name, Object.getOwnPropertyDescriptor(globalThis, name) ?? null)
  Object.defineProperty(globalThis, name, { value, configurable: true, writable: true })
}

// Records each request. The route returns a Response, or throws to simulate a dropped connection.
function fakeFetch(route) {
  const calls = []
  swap('fetch', async (url, init = {}) => {
    const call = {
      url,
      method: init.method ?? 'GET',
      body: init.body === undefined ? undefined : JSON.parse(init.body),
      headers: init.headers,
      signal: init.signal,
    }
    calls.push(call)
    return route(call, calls.length)
  })
  return calls
}

function countChanges() {
  let count = 0
  const listener = () => {
    count += 1
  }
  guys.events.addEventListener('change', listener)
  return {
    get count() {
      return count
    },
    stop() {
      guys.events.removeEventListener('change', listener)
    },
  }
}

let local
let session

beforeEach(() => {
  local = new MemoryStorage()
  session = new MemoryStorage()
  swap('localStorage', local)
  swap('sessionStorage', session)
  Object.assign(hill, {
    guests: [],
    cap: 3,
    ttl: 86400000,
    paused: false,
    next: null,
    providers: [],
    online: false,
    ready: false,
    now: 0,
  })
})

afterEach(() => {
  for (const [name, descriptor] of originals) {
    if (descriptor) Object.defineProperty(globalThis, name, descriptor)
    else delete globalThis[name]
  }
  originals.clear()
  mock.timers.reset()
})

describe('module', () => {
  it('import makes no requests and starts with an empty hill', async () => {
    const calls = fakeFetch(() => {
      throw new Error('no request expected on import')
    })
    const fresh = await import('../src/guys/client.mjs?fresh=1')
    assert.equal(calls.length, 0)
    assert.deepEqual(fresh.hill, {
      guests: [],
      cap: 3,
      ttl: 86400000,
      paused: false,
      next: null,
      providers: [],
      online: false,
      ready: false,
      now: 0,
    })
  })
})

describe('refresh()', () => {
  it('coalesces concurrent calls into one GET and updates the hill', async () => {
    const shared = guest()
    const calls = fakeFetch(async () => json(200, { ...view([shared]), providers: ['openai', 'bogus'] }))
    const changes = countChanges()
    const a = guys.refresh()
    const b = guys.refresh()
    assert.equal(a, b)
    assert.equal(await a, hill)
    assert.equal(calls.length, 1)
    assert.equal(calls[0].url, '/api/hill')
    assert.equal(hill.guests[0].id, shared.id)
    assert.equal(hill.online, true)
    assert.equal(hill.ready, true)
    assert.deepEqual(hill.providers, ['openai'])
    assert.equal(changes.count, 1)
    changes.stop()
  })

  it('resolves the hill when offline', async () => {
    fakeFetch(() => {
      throw new TypeError('fetch failed')
    })
    const result = await guys.refresh()
    assert.equal(result, hill)
    assert.equal(hill.online, false)
    assert.equal(hill.ready, true)
  })

  it('unlocks the manual editor after a stalled connection and permits retry', async () => {
    mock.timers.enable({ apis: ['setTimeout'] })
    fakeFetch((call, n) =>
      n === 1
        ? new Promise((_, reject) => {
            call.signal.addEventListener('abort', () => reject(call.signal.reason))
          })
        : json(200, view([])),
    )
    const pending = guys.refresh()
    mock.timers.tick(5001)
    await pending
    assert.equal(hill.ready, true)
    assert.equal(hill.online, false)
    await guys.refresh()
    assert.equal(hill.online, true)
  })

  it('discards a slow GET that a newer write already superseded', async () => {
    const gate = deferred()
    const mine = guest({ mine: true })
    fakeFetch((call) => (call.method === 'GET' ? gate.promise : json(200, view([mine]))))
    const refreshing = guys.refresh()
    const published = await guys.publish(starter(0))
    gate.resolve(json(200, view([])))
    await refreshing
    assert.equal(hill.guests.length, 1)
    assert.equal(guys.owner().id, published.id)
  })
})

describe('owner() and guestList()', () => {
  it('owner() returns the public guest marked mine, or null', () => {
    assert.equal(guys.owner(), null)
    const mine = guest({ mine: true })
    Object.assign(hill, { guests: [guest(), mine] })
    assert.equal(guys.owner().id, mine.id)
  })

  it('guestList() shows a private tryout in the owner place without a request', () => {
    const calls = fakeFetch(() => {
      throw new Error('no network expected')
    })
    const other = guest()
    Object.assign(hill, { guests: [other, guest({ mine: true })] })
    guys.tryPrivate(starter(2))
    const list = guys.guestList()
    assert.deepEqual(
      list.map((g) => g.id),
      [other.id, 'private'],
    )
    assert.deepEqual(list[1], {
      id: 'private',
      mine: true,
      private: true,
      recipe: starter(2),
      expires: null,
    })
    assert.equal(calls.length, 0)
  })

  it('never creates a fourth slot if the last place fills during a tryout', () => {
    const guests = [guest(), guest()]
    Object.assign(hill, { guests })
    guys.tryPrivate(starter(2))
    guests.push(guest())
    assert.deepEqual(
      guys.guestList().map((g) => g.id),
      guests.map((g) => g.id),
    )
    guests.pop()
    assert.equal(guys.guestList().at(-1).id, 'private')
  })

  it('guestList() adds a private tryout at the end when there is no shared guest', () => {
    const other = guest()
    Object.assign(hill, { guests: [other] })
    guys.tryPrivate(starter(3))
    assert.deepEqual(
      guys.guestList().map((g) => g.id),
      [other.id, 'private'],
    )
  })
})

describe('drafts', () => {
  it('a fresh or invalid draft opens the new human base without overwriting storage', () => {
    assert.deepEqual(guys.draft(), newDraft())
    assert.equal(guys.draft().version, 3)
    assert.equal(guys.draft().head, 'Human')
    assert.equal(guys.draft().eyeset, 'Round')
    assert.equal(guys.draft().nose, 'Flat D')
    const broken = JSON.stringify({ head: 'Nope' })
    local.setItem('little-guy-draft', broken)
    assert.deepEqual(guys.draft(), newDraft())
    assert.equal(local.getItem('little-guy-draft'), broken)
  })

  it('round trips exact slider values and parts for old and new bodies', () => {
    for (const base of [starter(4), starter(5), ...Object.values(residents)]) {
      const look = { ...base, sociability: 63, cheeks: 103, tilt: -3, bravery: 57 }
      assert.equal(guys.saveDraft(look), true)
      assert.deepEqual(guys.draft(), look)
      guys.tryPrivate(look)
      assert.deepEqual(guys.guestList().find(g => g.private).recipe, look)
      assert.throws(() => guys.saveDraft({ ...look, extra: 'invalid' }), { code: 'invalid' })
      assert.deepEqual(guys.draft(), look)
      guys.tryPrivate(null)
    }
  })

  it('saveDraft() validates before storing and draft() reads the saved look back', () => {
    assert.throws(() => guys.saveDraft({ ...starter(0), head: 'Nope' }), { code: 'invalid' })
    assert.equal(guys.saveDraft(starter(3)), true)
    assert.deepEqual(guys.draft(), starter(3))
  })
})

describe('tryPrivate()', () => {
  it('keeps the tryout in sessionStorage, emits change and makes no request', () => {
    const calls = fakeFetch(() => {
      throw new Error('no network expected')
    })
    const changes = countChanges()
    guys.tryPrivate(starter(4))
    assert.equal(changes.count, 1)
    assert.deepEqual(guys.guestList(), [
      { id: 'private', mine: true, private: true, recipe: starter(4), expires: null },
    ])
    guys.tryPrivate(null)
    assert.deepEqual(guys.guestList(), [])
    assert.equal(changes.count, 2)
    assert.equal(calls.length, 0)
    changes.stop()
  })

  it('refuses a new tryout only when the hill is full and you have no spot', () => {
    Object.assign(hill, { guests: [guest(), guest(), guest()] })
    assert.throws(() => guys.tryPrivate(starter(0)), { code: 'full' })
    Object.assign(hill, { guests: [guest({ mine: true }), guest(), guest()] })
    assert.doesNotThrow(() => guys.tryPrivate(starter(0)))
  })

  it('rejects invalid recipes', () => {
    assert.throws(() => guys.tryPrivate({ ...starter(0), quirk: 'Nope' }), { code: 'invalid' })
  })
})

describe('publish()', () => {
  it('POSTs with a persisted nonce, clears the tryout and resolves the shared guest', async () => {
    guys.tryPrivate(starter(0))
    const shared = guest({ mine: true, recipe: starter(0) })
    const calls = fakeFetch(() => json(200, view([shared])))
    const result = await guys.publish(starter(0))
    assert.equal(calls[0].method, 'POST')
    assert.match(calls[0].body.nonce, UUID_RE)
    assert.deepEqual(calls[0].body.recipe, starter(0))
    assert.equal(result.id, shared.id)
    assert.equal(result.mine, true)
    assert.equal(hill.guests[0].id, shared.id)
    assert.equal(session.getItem('little-guy-private'), null)
    assert.equal(local.getItem('little-guy-release'), null)
    assert.deepEqual(
      guys.guestList().map((g) => g.id),
      [shared.id],
    )
  })

  it('a lost response keeps the same nonce, so the retry cannot duplicate the guest', async () => {
    const shared = guest({ mine: true })
    let attempt = 0
    const calls = fakeFetch(() => {
      attempt += 1
      if (attempt === 1) throw new TypeError('network dropped')
      return json(200, view([shared]))
    })
    guys.saveDraft(starter(6))
    await assert.rejects(guys.publish(starter(0)), { code: 'offline' })
    assert.deepEqual(guys.draft(), starter(6))
    const result = await guys.publish(starter(0))
    assert.equal(calls[0].body.nonce, calls[1].body.nonce)
    assert.equal(result.id, shared.id)
  })

  it('a different recipe after a lost response gets a fresh nonce', async () => {
    let attempt = 0
    const calls = fakeFetch(() => {
      attempt += 1
      if (attempt === 1) throw new TypeError('network dropped')
      return json(200, view([guest({ mine: true, recipe: starter(5) })]))
    })
    await assert.rejects(guys.publish(starter(0)), { code: 'offline' })
    await guys.publish(starter(5))
    assert.notEqual(calls[0].body.nonce, calls[1].body.nonce)
  })

  it('an owner publishes with PATCH to their own guest', async () => {
    const mine = guest({ mine: true })
    Object.assign(hill, { guests: [mine] })
    const calls = fakeFetch(() => json(200, view([{ ...mine, recipe: starter(5) }])))
    const result = await guys.publish(starter(5))
    assert.equal(calls[0].method, 'PATCH')
    assert.deepEqual(calls[0].body, { id: mine.id, recipe: starter(5) })
    assert.deepEqual(result.recipe, starter(5))
  })

  it('a 409 exists from a second tab turns into an update of the guest the server has', async () => {
    const mine = guest({ mine: true })
    const calls = fakeFetch((call) =>
      call.method === 'POST' ? json(409, { error: 'exists', ...view([mine]) }) : json(200, view([mine])),
    )
    const result = await guys.publish(starter(0))
    assert.deepEqual(
      calls.map((c) => c.method),
      ['POST', 'PATCH'],
    )
    assert.equal(result.id, mine.id)
  })

  it('a 200 without this visitor guest is not reported as success', async () => {
    fakeFetch(() => json(200, view([])))
    await assert.rejects(guys.publish(starter(0)), { code: 'unconfirmed' })
  })

  it('a PATCH to a guest that has left refreshes the hill and reports not_found', async () => {
    const mine = guest({ mine: true })
    Object.assign(hill, { guests: [mine] })
    const calls = fakeFetch((call) =>
      call.method === 'PATCH' ? json(404, { error: 'not_found' }) : json(200, view([])),
    )
    await assert.rejects(guys.publish(starter(0)), { code: 'not_found' })
    assert.equal(guys.owner(), null)
    assert.equal(calls.at(-1).method, 'GET')
  })

  const failures = [
    [
      'full',
      409,
      { error: 'full', ...view([guest(), guest(), guest()], { next: Date.now() + HOUR }) },
      {},
    ],
    ['expired', 410, { error: 'expired' }, {}],
    ['limited', 429, { error: 'limit' }, { 'Retry-After': '42' }],
    ['paused', 503, { error: 'paused' }, {}],
    ['unavailable', 503, { error: 'unavailable' }, {}],
    ['invalid', 400, { error: 'invalid' }, {}],
    ['denied', 403, { error: 'denied' }, {}],
    ['offline', 502, null, {}],
  ]
  for (const [code, status, body, headers] of failures) {
    it(`reports ${code} with a message and keeps the draft`, async () => {
      guys.saveDraft(starter(6))
      fakeFetch(() =>
        body === null
          ? new Response('<html>bad gateway</html>', { status })
          : json(status, body, headers),
      )
      await assert.rejects(
        guys.publish(starter(0)),
        (error) => error.code === code && /draft/i.test(error.message),
      )
      assert.deepEqual(guys.draft(), starter(6))
    })
  }

  it('a full hill reports when the next spot opens and updates the hill', async () => {
    const full = view([guest(), guest(), guest()], { next: Date.now() + HOUR })
    fakeFetch(() => json(409, { error: 'full', ...full }))
    await assert.rejects(
      guys.publish(starter(0)),
      (error) => error.code === 'full' && /next spot opens in 1 hour/.test(error.message),
    )
    assert.equal(hill.guests.length, 3)
  })

  it('a rate limit exposes Retry-After in seconds', async () => {
    fakeFetch(() => json(429, { error: 'limit' }, { 'Retry-After': '42' }))
    await assert.rejects(
      guys.publish(starter(0)),
      (error) => error.code === 'limited' && error.retryAfter === 42 && /42 seconds/.test(error.message),
    )
  })
})

describe('removeMine()', () => {
  it('DELETEs the public guest and clears a private tryout', async () => {
    const mine = guest({ mine: true })
    Object.assign(hill, { guests: [mine] })
    guys.tryPrivate(starter(2))
    const calls = fakeFetch(() => json(200, view([])))
    assert.deepEqual(await guys.removeMine(), { removed: 'both' })
    assert.equal(calls[0].method, 'DELETE')
    assert.deepEqual(calls[0].body, { id: mine.id })
    assert.equal(hill.guests.length, 0)
    assert.deepEqual(guys.guestList(), [])
  })

  it('with nothing to remove it resolves without a request', async () => {
    const calls = fakeFetch(() => json(200, view([])))
    assert.deepEqual(await guys.removeMine(), { removed: 'none' })
    assert.equal(calls.length, 0)
  })

  it('treats a 404 as already gone and resyncs the hill', async () => {
    Object.assign(hill, { guests: [guest({ mine: true })] })
    const calls = fakeFetch((call) =>
      call.method === 'DELETE' ? json(404, { error: 'not_found' }) : json(200, view([])),
    )
    assert.deepEqual(await guys.removeMine(), { removed: 'shared' })
    assert.deepEqual(
      calls.map((c) => c.method),
      ['DELETE', 'GET'],
    )
    assert.equal(hill.guests.length, 0)
  })
})

describe('describe()', () => {
  const ask = (prompt = 'a DJ', model = 'gpt-6-luna', signal) =>
    guys.describe({ model, effort: 'low', prompt }, signal)
  it('POSTs the trimmed prompt and resolves the validated patch', async () => {
    const calls = fakeFetch(() => json(200, { patch: patch(), substitute: 'none' }))
    const result = await ask('  a sleepy DJ in denim  ', 'claude-haiku-5-5')
    assert.equal(calls[0].url, '/api/describe')
    assert.deepEqual(calls[0].body, {
      model: 'claude-haiku-5-5',
      effort: 'low',
      prompt: 'a sleepy DJ in denim',
    })
    assert.deepEqual(result, { patch: patch(), substitute: 'none' })
  })

  it('rejects bad providers and prompts before any request', async () => {
    const calls = fakeFetch(() => json(200, {}))
    for (const [provider, prompt] of [
      ['bogus', 'x'],
      ['gpt-6-luna', '   '],
      ['gpt-6-luna', 'x'.repeat(221)],
      ['gpt-6-luna', 42],
    ]) {
      await assert.rejects(ask(prompt, provider), { code: 'invalid' })
    }
    assert.equal(calls.length, 0)
  })

  it('rejects a suggestion that does not match the catalog', async () => {
    fakeFetch(() => json(200, { patch: { ...patch(), head: 'Nope' }, substitute: 'none' }))
    await assert.rejects(ask(), { code: 'invalid' })
  })

  it('runs one generation at a time', async () => {
    const gate = deferred()
    fakeFetch(() => gate.promise)
    const first = ask()
    await assert.rejects(ask('a runner', 'claude-haiku-5-5'), { code: 'busy' })
    gate.resolve(json(200, { patch: patch(), substitute: 'none' }))
    assert.deepEqual(await first, { patch: patch(), substitute: 'none' })
  })

  it('aborting cancels the request', async () => {
    const controller = new AbortController()
    fakeFetch(
      (call) =>
        new Promise((_, reject) => {
          call.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
        }),
    )
    const pending = ask('a DJ', 'gpt-6-luna', controller.signal)
    controller.abort()
    await assert.rejects(pending, { code: 'cancelled' })
  })

  const failures = [
    [429, { error: 'limit' }, { 'Retry-After': '9' }, 'limited'],
    [409, { error: 'full' }, {}, 'full'],
    [503, { error: 'paused' }, {}, 'paused'],
    [503, { error: 'unavailable' }, {}, 'unavailable'],
  ]
  for (const [status, body, headers, code] of failures) {
    it(`maps ${status} ${body.error} to ${code}`, async () => {
      fakeFetch(() => json(status, body, headers))
      await assert.rejects(ask(), (error) => error.code === code && typeof error.message === 'string')
    })
  }

  it('never persists the prompt', async () => {
    fakeFetch(() => json(200, { patch: patch(), substitute: 'none' }))
    await ask('secret sleepy prompt text')
    assert.equal(local.dump(), '')
    assert.equal(session.dump(), '')
  })
})

describe('remaining()', () => {
  it('reads as a short countdown', async (t) => {
    // Synchronize the server and client clocks for the exact rollover checks.
    // Earlier fetch tests may leave a few milliseconds of simulated skew.
    const clock = Date.now()
    t.mock.method(Date, 'now', () => clock)
    fakeFetch(() => json(200, view()))
    await guys.refresh()
    const at = (ms) => Date.now() + ms
    assert.equal(guys.remaining(null), 'Private to this visit')
    assert.equal(guys.remaining(at(-1000)), 'Leaving the hill now')
    assert.equal(guys.remaining(at(60000)), '1 minute left')
    assert.equal(guys.remaining(at(30 * 60000)), '30 minutes left')
    assert.equal(guys.remaining(at(5 * HOUR)), '5 hours left')
    assert.equal(guys.remaining(at(24 * HOUR)), '24 hours left')
    assert.equal(guys.remaining(at(48 * HOUR)), '2 days left')
  })
})

describe('start()', () => {
  let doc
  beforeEach(() => {
    doc = Object.assign(new EventTarget(), { visibilityState: 'visible' })
    swap('document', doc)
  })

  it('refreshes now, every minute while visible, and pauses while hidden', async () => {
    mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: 1_000_000_000_000 })
    const calls = fakeFetch(() => json(200, view([])))
    const stop = guys.start()
    assert.equal(guys.start(), stop)
    assert.equal(calls.length, 1)
    await settle()
    mock.timers.tick(60000)
    await settle()
    assert.equal(calls.length, 2)
    doc.visibilityState = 'hidden'
    doc.dispatchEvent(new Event('visibilitychange'))
    mock.timers.tick(180000)
    await settle()
    assert.equal(calls.length, 2)
    doc.visibilityState = 'visible'
    doc.dispatchEvent(new Event('visibilitychange'))
    await settle()
    assert.equal(calls.length, 3)
    stop()
  })

  it('sweeps a guest at its expiry, frees the spot and refreshes', async () => {
    mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: 1_000_000_000_000 })
    const soon = { id: crypto.randomUUID(), mine: true, recipe: starter(0), expires: Date.now() + 30000 }
    let first = true
    const calls = fakeFetch(() => {
      const data = first ? view([soon]) : view([])
      first = false
      return json(200, data)
    })
    const stop = guys.start()
    await settle()
    assert.equal(hill.guests.length, 1)
    mock.timers.tick(30000)
    await settle()
    assert.equal(hill.guests.length, 0)
    assert.equal(hill.next, null)
    assert.equal(calls.length, 2)
    stop()
  })

  it('stop() clears timers and listeners', async () => {
    mock.timers.enable({ apis: ['setInterval', 'setTimeout', 'Date'], now: 1_000_000_000_000 })
    const calls = fakeFetch(() => json(200, view([])))
    const stop = guys.start()
    await settle()
    stop()
    mock.timers.tick(120000)
    doc.dispatchEvent(new Event('visibilitychange'))
    await settle()
    assert.equal(calls.length, 1)
  })
})

// Keep this last: the page memory fallback it fills is not cleared between tests.
it('upgrades old drafts and owned guests without allowing mixed-version recipes', async () => {
  const { skin, style, mouth, bottoms, ...v1 } = starter(5)
  v1.version = 1
  localStorage.setItem('little-guy-draft', JSON.stringify(v1))
  assert.deepEqual(guys.draft(), starter(5))
  fakeFetch(() => json(200, view([guest({ mine: true, recipe: v1 })])))
  await guys.refresh()
  assert.deepEqual(guys.owner().recipe, starter(5))
  assert.throws(() => guys.saveDraft({ ...v1, style }), { code: 'invalid' })
})
it('shows long waits as local times across a midnight boundary', async () => {
  assert.match(
    guys.localTime(+new Date(2026, 11, 16, 2, 22), new Date(2026, 11, 15, 10, 1)),
    /tomorrow at .*2:22/,
  )
  fakeFetch(() => json(429, { error: 'limit' }, { 'Retry-After': '61380' }))
  await assert.rejects(
    guys.describe({ model: 'gpt-6-luna', effort: 'low', prompt: 'a DJ' }),
    (e) => e.retryAfter === 61380 && e.message.includes('at ') && !e.message.includes('1023'),
  )
})

describe('without browser storage', () => {
  it('drafts and tryouts still work on this page and saveDraft reports it was not persisted', () => {
    swap('localStorage', new BlockedStorage())
    swap('sessionStorage', new BlockedStorage())
    assert.equal(guys.saveDraft(starter(7)), false)
    assert.deepEqual(guys.draft(), starter(7))
    guys.tryPrivate(starter(8))
    assert.deepEqual(guys.guestList()[0].recipe, starter(8))
    guys.tryPrivate(null)
    assert.deepEqual(guys.guestList(), [])
  })
})
