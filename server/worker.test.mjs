import { env } from 'cloudflare:workers'
import { runInDurableObject, runDurableObjectAlarm } from 'cloudflare:test'
import { test, expect, vi } from 'vitest'
import { handle } from './worker.mjs'
import { defaults, schema, choices, models, efforts } from '../src/guys/kit.mjs'
const id = () => crypto.randomUUID()
const origin = 'https://example.test'
const save = () => ({ recipe: defaults, nonce: id() })
const patch = Object.fromEntries(choices.map((k) => [k, schema.properties[k].enum[0]]))
function setup() {
  const room = env.HILL.getByName(id())
  const config = {
    ORIGIN: origin,
    HILL: { getByName: () => room },
    AI_ENABLED: 'true',
    OPENAI_API_KEY: 'test',
    ANTHROPIC_API_KEY: 'test',
    MODERATION_KEY: 'test-only',
  }
  const send = vi.fn(async (url, init) => {
    const request = new Request(url, init)
    if (request.redirect !== 'manual') throw Error('Provider requests cannot follow redirects')
    const text = JSON.stringify({ ...patch, substitute: 'none' })
    return Response.json(
      url.includes('openai')
        ? {
            status: 'completed',
            output: [{ type: 'message', content: [{ type: 'output_text', text }] }],
          }
        : {
            stop_reason: 'end_turn',
            content: [
              { type: 'thinking', thinking: 'private' },
              { type: 'text', text },
            ],
          },
    )
  })
  const run = (who, method = 'GET', body, route = 'hill', ip = '192.0.2.7', headers = {}) =>
    handle(
      new Request(origin + '/api/' + route, {
        method,
        headers: {
          'CF-Connecting-IP': ip,
          'Content-Type': 'application/json',
          Cookie: '__Host-niko=' + who,
          Origin: origin,
          ...headers,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
      config,
      send,
    )
  const ai = (who = id(), provider = 'openai', ip) =>
    run(
      who,
      'POST',
      {
        model: models.find((m) => m.provider === provider).id,
        effort: 'low',
        prompt: 'a tabby looking up',
      },
      'describe',
      ip,
    )
  return { run, room, config, send, ai }
}
test('opaque browser identity, safe response and cross-session owner checks', async () => {
  const { run } = setup(),
    a = id(),
    b = id()
  const first = await run('')
  expect(first.headers.get('set-cookie')).toContain('HttpOnly; Secure; SameSite=Lax')
  const post = save(),
    mine = await (await run(a, 'POST', post)).json(),
    g = mine.guests[0]
  expect(g.mine).toBe(true)
  const other = await (await run(b)).json()
  expect(other.guests[0]).toEqual({ ...g, mine: false })
  expect(JSON.stringify(other)).not.toContain(a)
  expect((await run(b, 'DELETE', { id: g.id })).status).toBe(404)
  expect((await run(b, 'PATCH', { id: g.id, recipe: defaults })).status).toBe(404)
  const edit = await (await run(a, 'PATCH', { id: g.id, recipe: { ...defaults, name: 'Kit' } })).json()
  expect(edit.guests[0].expires).toBe(g.expires)
  expect((await (await run(a, 'POST', post)).json()).guests[0].recipe.name).toBe('Kit')
  expect((await run(a, 'POST', save())).status).toBe(409)
  expect((await run(a, 'DELETE', { id: g.id })).status).toBe(200)
  expect((await run(a, 'POST', post)).status).toBe(410)
})
test('last place is atomic, duplicate retries share a receipt, full allows owner updates', async () => {
  const { run, ai, send } = setup(),
    owner = id(),
    post = save()
  const same = await Promise.all(
    Array.from({ length: 4 }, () => run(owner, 'POST', post).then((r) => r.json())),
  )
  expect(new Set(same.map((r) => r.guests[0].id)).size).toBe(1)
  await run(id(), 'POST', save())
  const race = await Promise.all(Array.from({ length: 8 }, () => run(id(), 'POST', save())))
  expect(race.filter((r) => r.status === 200)).toHaveLength(1)
  expect(race.filter((r) => r.status === 409)).toHaveLength(7)
  expect((await ai()).status).toBe(409)
  expect(send).not.toHaveBeenCalled()
  const guest = same[0].guests[0].id
  expect((await run(owner, 'PATCH', { id: guest, recipe: defaults })).status).toBe(200)
  await run(owner, 'DELETE', { id: guest })
  expect((await run(id(), 'POST', save())).status).toBe(200)
})
test('alarm and read expire the guest without refreshing their TTL', async () => {
  const { run, room } = setup()
  await run(id(), 'POST', save())
  await runInDurableObject(room, (_, s) => s.storage.sql.exec('UPDATE guests SET expires=1').toArray())
  expect((await (await run(id())).json()).guests).toEqual([])
  expect(await runDurableObjectAlarm(room)).toBe(true)
  expect(
    await runInDurableObject(
      room,
      (_, s) => s.storage.sql.exec('SELECT count(*) n FROM guests').one().n,
    ),
  ).toBe(0)
})
test('only a configured operator can remove a guest', async () => {
  const { run } = setup()
  const g = (await (await run(id(), 'POST', save())).json()).guests[0]
  expect((await run(id(), 'POST', { id: g.id }, 'moderate')).status).toBe(403)
  expect(
    (await run(id(), 'POST', { id: g.id }, 'moderate', undefined, { Authorization: 'Bearer test-only' }))
      .status,
  ).toBe(200)
  expect((await (await run(id())).json()).guests).toHaveLength(0)
})
test('payload and origin bounds, malformed and failed attempts count', async () => {
  const { run } = setup(),
    a = id()
  expect(
    (await run(a, 'POST', save(), 'hill', undefined, { Origin: 'https://other.test' })).status,
  ).toBe(403)
  for (const bad of [
    { name: '<script>' },
    { energy: 101 },
    { outfit: 'Other' },
    { text: 'hi' },
    { hair: [] },
    { tilt: 1.9 },
    { version: 3 },
    { prop: 'A'.repeat(3200) },
  ])
    expect((await run(a, 'POST', { ...save(), recipe: { ...defaults, ...bad } })).status).toBe(400)
  for (let i = 0; i < 4; i++) await run(a, 'POST', {})
  expect((await run(a, 'POST', save())).status).toBe(429)
})
test('fresh identities cannot exceed the network or aggregate write caps', async () => {
  const { run } = setup()
  for (let i = 0; i < 32; i++) await run(id(), 'POST', {})
  expect((await run(id(), 'POST', save())).status).toBe(429)
  for (let i = 0; i < 68; i++) await run(id(), 'POST', {}, 'hill', '192.0.2.' + (40 + i))
  expect((await run(id(), 'POST', save(), 'hill', '192.0.2.200')).status).toBe(429)
})
test.each(['anthropic', 'openai'])('bounded %s recipe without publication', async (provider) => {
  const { ai, send, run } = setup()
  const result = await ai(id(), provider)
  expect(await result.json()).toEqual({ patch, substitute: 'none' })
  expect(send).toHaveBeenCalledTimes(1)
  expect((await (await run(id())).json()).guests).toHaveLength(0)
})
test('shared provider limit includes IPv6 rotation and disabled configuration', async () => {
  const { ai, send, config } = setup()
  const codes = await Promise.all([
    ai(id(), 'openai', '2001:db8::1'),
    ai(id(), 'anthropic', '2001:db8::2'),
  ])
  expect(codes.map((r) => r.status).sort()).toEqual([200, 429])
  config.AI_ENABLED = 'false'
  expect((await ai()).status).toBe(503)
  expect(send).toHaveBeenCalledTimes(1)
})
test('provider error, malformed response, failure cooldown and no fallback spending', async () => {
  const { ai, send } = setup()
  send.mockResolvedValueOnce(new Response('', { status: 404 }))
  expect((await ai()).status).toBe(503)
  expect((await ai()).status).toBe(429)
  send.mockResolvedValueOnce(
    Response.json({ stop_reason: 'end_turn', content: [{ type: 'text', text: '{"name":"private"}' }] }),
  )
  expect((await ai(id(), 'anthropic', '192.0.2.21')).status).toBe(503)
  expect(send).toHaveBeenCalledTimes(2)
})
test('site-wide AI ceiling is applied before a call is made', async () => {
  const { room, ai, send } = setup()
  await runInDurableObject(room, (_, s) => {
    for (let i = 0; i < 100; i++)
      s.storage.sql.exec(
        'INSERT INTO attempts VALUES(?,?,?,?)',
        Date.now() - 172800000,
        'other',
        'network',
        'ai',
      )
  })
  expect((await ai()).status).toBe(429)
  expect(send).not.toHaveBeenCalled()
})
test('service-only mode needs the proxy and serves no credentials', async () => {
  const { config, run } = setup()
  config.SERVICE_ONLY = 'true'
  expect((await run(id())).status).toBe(503)
  const response = await run(id(), 'GET', undefined, 'hill', undefined, {
    'X-Hill-Network': '192.0.2.4',
  })
  expect(response.status).toBe(200)
  expect((await response.json()).providers).toEqual(['openai', 'anthropic'])
  expect(response.headers.get('cache-control')).toContain('no-store')
})
test('an operator pause preserves reads and disables both providers before spending', async () => {
  const { config, run, ai, send, room } = setup()
  config.WRITES_PAUSED = 'true'
  const read = await (await run(id())).json()
  expect(read.providers).toEqual([])
  expect((await ai()).status).toBe(503)
  expect(send).not.toHaveBeenCalled()
  await runInDurableObject(room, (instance) => {
    instance.env = { ...instance.env, WRITES_PAUSED: 'true' }
  })
  expect((await run(id(), 'POST', save())).status).toBe(503)
})
test('redirect responses fail closed without sending the credential to another endpoint', async () => {
  const { ai, send } = setup()
  send.mockResolvedValueOnce(Response.redirect('https://example.invalid/', 307))
  expect((await ai()).status).toBe(503)
  expect(send).toHaveBeenCalledOnce()
  expect(send.mock.calls[0][1].redirect).toBe('manual')
})

for (const model of models) {
  test.each(efforts)(
    model.label + ' sends %s effort with a bounded schema and no tools',
    async (effort) => {
      const { run, send } = setup()
      const prompt = 'a girl with a skirt and boots'
      const result = await run(id(), 'POST', { model: model.id, effort, prompt }, 'describe')
      expect(result.status).toBe(200)
      expect(send).toHaveBeenCalledOnce()
      const [url, init] = send.mock.calls[0]
      const gpt = model.provider === 'openai'
      expect(url).toBe(
        gpt ? 'https://api.openai.com/v1/responses' : 'https://api.anthropic.com/v1/messages',
      )
      const b = JSON.parse(init.body)
      expect(b.model).toBe(model.id)
      expect(b.tools).toBeUndefined()
      expect((gpt ? b.reasoning : b.output_config).effort).toBe(effort)
      expect(gpt ? b.input : b.messages[0].content).toBe(prompt)
      const schema = (gpt ? b.text : b.output_config).format.schema
      expect(schema.properties.bottoms.enum).toContain('Skirt')
      expect(schema.properties.shoes.enum).toContain('Boots')
      expect(schema.additionalProperties).toBe(false)
      const max = gpt ? b.max_output_tokens : b.max_tokens
      expect(max).toBe(4096)
      expect(((12288 + 16000) * 0.125 + max * 0.5) / 1e6).toBeLessThan(0.01)
      expect(JSON.stringify(await result.json())).not.toContain('private')
    },
  )
}
test('rejects unknown, incomplete and extra options before reserving any AI budget', async () => {
  const { run, room, send, ai } = setup()
  const ok = { model: 'gpt-6-luna', effort: 'low', prompt: 'a DJ' }
  for (const bad of [
    { model: 'gpt-6' },
    { effort: 'max' },
    { model: null },
    { effort: undefined },
    { effort: ['low'] },
    { model: undefined },
    { provider: 'anthropic' },
    { max_tokens: 1e6 },
    { prompt: ' ' },
  ]) {
    expect((await run(id(), 'POST', { ...ok, ...bad }, 'describe')).status).toBe(400)
  }
  expect(send).not.toHaveBeenCalled()
  expect(
    await runInDurableObject(
      room,
      (_, s) => s.storage.sql.exec("SELECT count(*) n FROM attempts WHERE kind='ai'").one().n,
    ),
  ).toBe(0)
  expect((await ai()).status).toBe(200)
})
test('changing model and effort cannot reset the daily allowance', async () => {
  const { run, room, send } = setup()
  await runInDurableObject(room, (_, s) => {
    for (let i = 0; i < 3; i++)
      s.storage.sql.exec(
        'INSERT INTO attempts VALUES(?,?,?,?)',
        Date.now() - 3600000,
        'other',
        'other',
        'ai',
      )
  })
  const call = (i) =>
    run(
      id(),
      'POST',
      { model: models[i % 2].id, effort: efforts[i % 3], prompt: 'skirt and boots' },
      'describe',
    )
  for (let i = 0; i < 3; i++) {
    expect((await call(i)).status).toBe(200)
    await runInDurableObject(room, (_, s) =>
      s.storage.sql.exec("UPDATE attempts SET at=at-60000 WHERE kind='ai'").toArray(),
    )
  }
  const limited = await call(3)
  expect(limited.status).toBe(429)
  expect(Number(limited.headers.get('retry-after'))).toBeGreaterThan(80000)
  expect(send).toHaveBeenCalledTimes(3)
})
