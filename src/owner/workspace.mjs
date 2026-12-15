import { request } from './api.mjs'
import { validEdition } from './schema.mjs'

const copy = structuredClone
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const pendingKey = 'portfolio.pending.v1'
export function workspace(initial, update, status, resolveConflict) {
  let { draft, generation } = initial,
    base = copy(draft),
    timer,
    inflight,
    paused = false
  const past = [],
    future = []
  let last = '',
    lastTime = 0
  const note = (txt) => status(txt, { undo: past.length, redo: future.length })
  function remember() {
    try {
      if (same(base, draft)) sessionStorage.removeItem(pendingKey)
      else sessionStorage.setItem(pendingKey, JSON.stringify({ draft, generation }))
    } catch {}
  }
  function schedule(render = true) {
    update(draft, render)
    remember()
    note(paused ? 'Review changes' : 'Saving…')
    clearTimeout(timer)
    timer = setTimeout(() => flush().catch(() => {}), 500)
  }
  function change(fn, group = '', render = false) {
    const before = copy(draft)
    fn(draft)
    if (same(before, draft)) return
    if (!group || group !== last || Date.now() - lastTime > 1000) past.push(before)
    if (past.length > 80) past.shift()
    last = group
    lastTime = Date.now()
    future.length = 0
    schedule(render)
  }
  function restore(doc) {
    last = ''
    past.push(draft)
    future.length = 0
    draft = copy(doc)
    schedule()
  }
  function step(back) {
    const [from, to] = back ? [past, future] : [future, past]
    if (!from.length) return
    last = ''
    to.push(draft)
    draft = from.pop()
    schedule()
  }
  async function flush() {
    clearTimeout(timer)
    if (paused) throw Error('conflict')
    if (inflight) {
      await inflight
      return flush()
    }
    if (same(base, draft)) {
      note('Saved')
      return
    }
    if (!validEdition(draft)) {
      note('Check fields')
      throw Error('invalid')
    }
    const sent = copy(draft)
    if (new TextEncoder().encode(JSON.stringify(sent)).length > 148000) {
      note('Draft too large')
      throw Error('size')
    }
    inflight = request('save', { draft: sent, generation })
      .then((data) => {
        generation = data.generation
        base = sent
        remember()
        note(same(base, draft) ? 'Saved' : 'Saving…')
      })
      .catch((e) => {
        if (e.status === 409) {
          paused = true
          note('Review changes')
          resolveConflict()
        } else if (e.status === 401) note('Sign in again')
        else note(e.status === 400 ? 'Check fields' : 'Retry save')
        throw e
      })
      .finally(() => {
        inflight = null
      })
    await inflight
    if (!same(base, draft)) return flush()
  }
  function resolve(remote, keep) {
    paused = false
    generation = remote.generation
    base = copy(remote.draft)
    if (keep) {
      past.push(copy(base))
      schedule()
    } else restore(base)
  }
  function resume() {
    let record
    try {
      record = JSON.parse(sessionStorage.getItem(pendingKey))
    } catch {}
    if (record?.draft && !same(record.draft, draft) && validEdition(record.draft)) {
      if (generation !== record.generation) paused = true
      restore(record.draft)
      if (paused) resolveConflict()
    } else {
      remember()
      note('Saved')
    }
  }
  window.addEventListener('online', () => flush().catch(() => {}))
  window.addEventListener('pagehide', () => flush().catch(() => {}))
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flush().catch(() => {})
  })
  window.addEventListener('beforeunload', (e) => {
    if (!same(base, draft)) {
      e.preventDefault()
      e.returnValue = true
    }
  })
  return {
    change,
    restore,
    step,
    flush,
    resume,
    resolve,
    get doc() {
      return draft
    },
    get conflicting() {
      return paused
    },
    async commit(action, body) {
      await flush()
      const result = await request(action, { ...body, generation })
      generation = result.generation
      remember()
      return result
    },
  }
}
