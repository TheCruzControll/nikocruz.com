export default {
  async fetch(request, env) {
    if (!new URL(request.url).pathname.startsWith('/api/')) return env.ASSETS.fetch(request)
    const ip = request.headers.get('CF-Connecting-IP')
    if (!ip) return Response.json({ error: 'unavailable' }, { status: 503 })
    const forwarded = new Request(request)
    forwarded.headers.set('X-Hill-Network', ip)
    return env.SERVICE.fetch(forwarded)
  },
}
