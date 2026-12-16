import editLink from '../../site/generated/edit-link.html?raw'

// No credentials or draft data are exposed to the public page. Session events
// only trigger revalidation, including when returning via the back button.
export function watchOwner(tools) {
  const template = document.createElement('template')
  template.innerHTML = editLink
  const link = template.content.firstElementChild
  const path = location.pathname.startsWith('/playground/') ? '/playground' : location.pathname
  if (path !== '/') link.setAttribute('href', '/edit?' + new URLSearchParams({ page: path }))

  let revision = 0,
    timer
  function hide() {
    revision++
    clearTimeout(timer)
    link.remove()
  }
  async function refresh() {
    const id = ++revision
    const started = performance.now()
    try {
      const r = await fetch('/api/owner/session', { cache: 'no-store' })
      const remaining = r.ok ? (await r.json()).remainingMs : 0
      if (id !== revision) return
      const ttl = remaining - (performance.now() - started)
      if (!Number.isFinite(ttl) || ttl <= 0) return hide()
      if (!link.isConnected) tools.prepend(link)
      clearTimeout(timer)
      timer = setTimeout(hide, ttl)
    } catch {
      if (id === revision) hide()
    }
  }
  if ('BroadcastChannel' in window) {
    const channel = new BroadcastChannel('owner-session')
    channel.onmessage = refresh
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refresh()
  })
  window.addEventListener('pagehide', hide)
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) refresh()
  })
  refresh()
}
