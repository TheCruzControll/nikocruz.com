// The editor uses the unmodified page as its canvas, applying drafts only inside the
// authenticated parent. Published documents never include session or operational data.
export async function page(request, env, load) {
  const url = new URL(request.url)
  // Validate the combined edition rather than answering 304 for a stale shell.
  const headers = new Headers(request.headers)
  for (const name of ['If-None-Match', 'If-Modified-Since']) headers.delete(name)
  const response = await env.ASSETS.fetch(new Request(request, { headers }))
  if (!response.ok || !response.headers.get('Content-Type')?.includes('text/html')) return response
  if (['/edit', '/edit/', '/edit.html'].includes(url.pathname)) {
    const result = new Response(response.body, response)
    result.headers.set('Cache-Control', 'private, no-store')
    result.headers.set('X-Frame-Options', 'DENY')
    result.headers.set('Referrer-Policy', 'no-referrer')
    result.headers.set('X-Robots-Tag', 'noindex')
    return result
  }
  if (url.pathname === '/letters') return response
  let data
  try {
    data = await load()
  } catch {
    return response
  }
  if (!data?.version) return response
  const result = new Response(response.body, response)
  for (const k of ['Content-Length', 'ETag', 'Last-Modified']) result.headers.delete(k)
  result.headers.set('Cache-Control', 'no-store')
  const encoded = JSON.stringify(data).replaceAll('<', '\\u003c')
  return new HTMLRewriter()
    .on('head', {
      element(el) {
        el.append('<script type="application/json" id="edition">' + encoded + '</script>', {
          html: true,
        })
      },
    })
    .transform(result)
}
