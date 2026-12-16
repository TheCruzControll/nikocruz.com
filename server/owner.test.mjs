import { env } from 'cloudflare:workers'
import { runInDurableObject } from 'cloudflare:test'
import { test, expect, vi } from 'vitest'
import { handle } from './worker.mjs'
import { empty, validEdition } from '../src/owner/schema.mjs'
import { Passkeys } from './passkeys.mjs'

const origin = 'https://example.test'
const token = crypto.randomUUID() + crypto.randomUUID()
function setup() {
  const hill = env.HILL.getByName(crypto.randomUUID())
  const studio = env.HILL.getByName(crypto.randomUUID())
  const secret = 'provider-fixture'
  const config = {
    ORIGIN: origin,
    HILL: { getByName: (n) => (n === 'portfolio-owner-v1' ? studio : hill) },
    AI_ENABLED: 'true',
    OPENAI_API_KEY: secret,
  }
  const send = vi.fn(async () =>
    Response.json({
      status: 'completed',
      output: [
        {
          type: 'message',
          content: [
            {
              type: 'output_text',
              text: JSON.stringify({ topic: 'work', target: 'none', changes: [] }),
            },
          ],
        },
      ],
    }),
  )
  const req = (action, body, headers = {}) =>
    handle(
      new Request(
        origin + '/api/' + (action.startsWith('/') ? action.slice(1) : 'owner/' + action),
        {
          method: body === undefined ? 'GET' : 'POST',
          headers: {
            Origin: origin,
            'Content-Type': 'application/json',
            'CF-Connecting-IP': '192.0.2.33',
            Cookie:
              '__Host-studio-owner=' + token + '; __Host-niko=bbb33d3b-e354-47ac-a0b8-bd553ae43f12',
            ...headers,
          },
          body: JSON.stringify(body),
        },
      ),
      config,
      send,
    )
  const auth = async () =>
    runInDurableObject(studio, async (instance, state) => {
      const digest = Array.from(
        new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))),
        (b) => b.toString(16).padStart(2, '0'),
      ).join('')
      instance.book.published()
      state.storage.sql.exec(
        'INSERT INTO logins VALUES(?,?,?,?)',
        digest,
        'test-key',
        origin,
        Date.now() + 50000,
      )
    })
  return { req, studio, auth, send }
}
test('anonymous and guest cookies have no owner permissions, even with a forged email', async () => {
  const { req } = setup()
  for (const key of [
    'state',
    'operations',
    'publish',
    'preset',
    'read',
    'forget',
    'settings',
    'save',
    'remove',
    'register',
    'finish',
    'revoke',
  ]) {
    const response = await req(
      key,
      ['state', 'operations'].includes(key)
        ? undefined
        : { email: 'owner@example.test', generation: 0 },
    )
    expect([401, 403]).toContain(response.status)
    expect(response.headers.get('Cache-Control')).toContain('no-store')
  }
  expect(await (await req('/edition')).json()).toBe(null)
})
test('the public edit control receives only the lifetime of a verified owner session', async () => {
  const { req, auth, studio } = setup()
  const status = async (headers) => {
    const response = await req('session', undefined, headers)
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toContain('private, no-store')
    return response.json()
  }
  expect(await status()).toEqual({ remainingMs: 0 })
  await auth()
  expect(await status({ Cookie: '' })).toEqual({ remainingMs: 0 })
  const live = await status()
  expect(Object.keys(live)).toEqual(['remainingMs'])
  expect(live.remainingMs).toBeGreaterThan(0)
  expect(live.remainingMs).toBeLessThanOrEqual(50000)
  expect((await req('session', undefined, { 'Sec-Fetch-Site': 'cross-site' })).status).toBe(403)
  await req('logout', {})
  expect(await status()).toEqual({ remainingMs: 0 })
  await auth()
  await runInDurableObject(studio, (_, state) =>
    state.storage.sql.exec('UPDATE logins SET until=0').toArray(),
  )
  expect(await status()).toEqual({ remainingMs: 0 })
})
test('registration grants are scoped, assertions are one-use and expire', async () => {
  const { studio } = setup()
  await runInDurableObject(studio, async (instance, state) => {
    const sql = state.storage.sql
    const keys = new Passkeys(sql, { ORIGIN: origin, OWNER_EMAIL: 'test@example.test' })
    const call = (action, data = {}) => keys.auth(action, data, origin, '', 'local-fixture')
    expect((await call('register')).status).toBe(403)
    const login = await call('login')
    expect(login.data.options.userVerification).toBe('required')
    const id = login.data.id
    expect((await call('finish', { id, response: { id: 'none' } })).status).toBe(403)
    expect(sql.exec('SELECT * FROM challenges WHERE id=?', id).toArray()).toEqual([])
    const expired = (await call('login')).data.id
    sql.exec('UPDATE challenges SET until=0')
    expect((await call('finish', { id: expired, response: { id: 'none' } })).status).toBe(403)
    expect(sql.exec('SELECT * FROM logins').toArray()).toEqual([])
  })
})
test('wrong origin and expired or revoked sessions cannot write', async () => {
  const { req, auth, studio } = setup()
  await auth()
  expect((await req('state')).status).toBe(200)
  for (const headers of [
    { Origin: 'https://elsewhere.test' },
    { 'Sec-Fetch-Site': 'cross-site' },
    { Origin: '' },
  ]) {
    expect((await req('publish', { generation: 0, label: '' }, headers)).status).toBe(403)
  }
  expect((await req('logout', {})).headers.get('set-cookie')).toContain('Max-Age=0')
  expect((await req('state')).status).toBe(401)
  await auth()
  await runInDurableObject(studio, (_, state) => {
    state.storage.sql.exec('UPDATE logins SET until=0')
  })
  expect((await req('save', { draft: empty(), generation: 0 })).status).toBe(401)
})
test('competing writes, failed saves and stale publish leave the previous release intact', async () => {
  const { req, auth } = setup()
  await auth()
  const draft = empty()
  draft.text.name = 'A'
  const saves = await Promise.all([
    req('save', { generation: 0, draft }),
    req('save', { generation: 0, draft }),
  ])
  expect(saves.map((r) => r.status).sort()).toEqual([200, 409])
  expect(await (await req('/edition')).json()).toBe(null)
  expect((await req('publish', { generation: 1, label: 'First' })).status).toBe(200)
  draft.text.name = 'Secret'
  await req('save', { generation: 2, draft })
  expect((await req('publish', { generation: 2, label: 'Old browser' })).status).toBe(409)
  draft.text['about.link1.url'] = 'javascript:alert(1)'
  expect((await req('save', { generation: 3, draft })).status).toBe(400)
  expect((await (await req('/edition')).json()).text.name).toBe('A')
})
test('only validated poses, assets and named members can be published', () => {
  const doc = empty()
  expect(validEdition(doc)).toBe(true)
  expect(validEdition({ ...doc, landscape: { wind: 300 } })).toBe(false)
  expect(validEdition({ ...doc, cast: [{ name: 'Other', id: 'a', role: 'Foo' }] })).toBe(false)
  expect(validEdition({ ...doc, residents: { DJ: { sequence: ['none'] } } })).toBe(false)
  expect(
    validEdition({ ...doc, lists: { projects: [{ id: 'studio', link: '//example.org' }] } }),
  ).toBe(false)
  expect(validEdition({ ...doc, landscape: { sky: 'red;display:none' } })).toBe(false)
})
test('free chat is restricted to the intent schema and honors the same spending cap', async () => {
  const { req, auth, send } = setup()
  await auth()
  const settings = { cap: 2, ttl: 7200, paused: false, ai: true, budget: 1, revision: 0 }
  await req('settings', settings)
  const post = () => req('/ask', { prompt: 'Which companies?' })
  const reply = await post()
  expect(await reply.json()).toEqual({ topic: 'work', target: 'none', changes: [] })
  expect(send).toHaveBeenCalledOnce()
  expect((await post()).status).toBe(429)
  expect((await (await req('operations')).json()).used).toBe(1)
  await req('settings', { ...settings, revision: 1, ai: false })
  expect((await post()).status).toBe(503)
  expect(send).toHaveBeenCalledOnce()
  expect((await (await req('/hill')).json()).providers).toEqual([])
})
test('visitor questions cannot send extra state, write a page or return executable suggestions', async () => {
  const { req, send } = setup()
  expect((await req('/ask', { prompt: 'test', draft: empty() })).status).toBe(400)
  expect(send).not.toHaveBeenCalled()
  send.mockResolvedValueOnce(
    Response.json({
      status: 'completed',
      output: [
        {
          type: 'message',
          content: [
            {
              type: 'output_text',
              text: JSON.stringify({ topic: 'work', target: 'none', changes: ['publish'] }),
            },
          ],
        },
      ],
    }),
  )
  expect((await req('/ask', { prompt: 'Test' })).status).toBe(503)
  expect(await (await req('/edition')).json()).toBe(null)
})
