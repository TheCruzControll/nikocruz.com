import { page } from './pages.mjs'
export default {
  async fetch(request, env) {
    if (!new URL(request.url).pathname.startsWith('/api/'))
      return page(request, env, async () => {
        const req = new Request(new URL('/api/edition', request.url), {
          headers: { 'X-Hill-Network': 'site' },
        })
        return (await env.SERVICE.fetch(req)).json()
      })
    const ip = request.headers.get('CF-Connecting-IP')
    if (!ip) return Response.json({ error: 'unavailable' }, { status: 503 })
    const forwarded = new Request(request)
    forwarded.headers.set('X-Hill-Network', ip)
    return env.SERVICE.fetch(forwarded)
  },
}
