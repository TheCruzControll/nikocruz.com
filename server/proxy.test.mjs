import { test, expect, vi } from 'vitest'
import proxy from './proxy.mjs'
const origin = 'https://example.test'
const request = (path, headers) => new Request(origin + path, { headers })
function bindings() {
  return {
    ASSETS: { fetch: vi.fn(() => new Response('static')) },
    SERVICE: {
      fetch: vi.fn((req) =>
        Response.json({ network: req.headers.get('X-Hill-Network'), origin: req.headers.get('Origin') }),
      ),
    },
  }
}
test('the public entry point replaces visitor-supplied network identity and passes the page origin through', async () => {
  const env = bindings()
  const requestHeaders = {
    'CF-Connecting-IP': '192.0.2.4',
    'X-Hill-Network': '203.0.113.111',
    Origin: origin,
  }
  const response = await proxy.fetch(request('/api/hill', requestHeaders), env)
  expect(await response.json()).toEqual({ network: '192.0.2.4', origin })
  expect(env.SERVICE.fetch).toHaveBeenCalledOnce()
  expect(env.ASSETS.fetch).not.toHaveBeenCalled()
})
test('without a trusted address no request can reach the guest service', async () => {
  const env = bindings()
  const response = await proxy.fetch(request('/api/describe', { 'X-Hill-Network': '203.0.113.111' }), env)
  expect(response.status).toBe(503)
  expect(env.SERVICE.fetch).not.toHaveBeenCalled()
})
test('ordinary pages are independent of the guest service', async () => {
  const env = bindings()
  expect(await (await proxy.fetch(request('/about'), env)).text()).toBe('static')
  expect(env.SERVICE.fetch).not.toHaveBeenCalled()
})
