// Subscribe once. Keep a snapshot for the render loops so a frame cannot
// observe a different preference from the controls during a change.
const query = matchMedia('(prefers-reduced-motion: reduce)')
export let reduceMotion = query.matches
query.addEventListener('change', (event) => {
  reduceMotion = event.matches
})

export function onMotionChange(callback: () => void) {
  query.addEventListener('change', callback)
}

const preference = 'niko-motion-paused'
function userPaused() {
  try {
    return sessionStorage.getItem(preference) === 'yes'
  } catch {
    return false
  }
}
export let paused = reduceMotion || userPaused()
const root = document.documentElement
root.toggleAttribute('data-paused', paused)
document.addEventListener('pointerdown', () => root.removeAttribute('data-keyboard'), true)
document.addEventListener('keydown', (event) => {
  if (!event.metaKey && !event.ctrlKey && !event.altKey) root.setAttribute('data-keyboard', '')
}, true)
const button = document.querySelector<HTMLButtonElement>('#wind')
export function showMotionControl() {
  if (!button) return
  button.removeAttribute('title')
  button.hidden = reduceMotion || !document.querySelector('#art[role="button"],.clearing.live')
  button.setAttribute('aria-pressed', String(paused))
  button.setAttribute('aria-label', paused ? 'Resume motion' : 'Pause motion')
}
const listeners: (() => void)[] = []
function setPause(value: boolean) {
  paused = value
  root.toggleAttribute('data-paused', value)
  showMotionControl()
  for (const update of listeners) update()
}
if (button)
  button.onclick = () => {
    try {
      sessionStorage.setItem(preference, paused ? 'no' : 'yes')
    } catch {}
    setPause(!paused)
  }
function syncMotion() {
  const value = reduceMotion || userPaused()
  if (value !== paused) setPause(value)
  else showMotionControl()
}
onMotionChange(syncMotion)
window.addEventListener('pageshow', syncMotion)
window.addEventListener('pageswap', ({ viewTransition }) => {
  if (!viewTransition) return
  // The outgoing snapshot's ready promise rejects when the document is hidden or skipped.
  viewTransition.ready.catch(() => {})
  if (paused || root.matches('[data-keyboard], [data-chat]') || document.querySelector('dialog[open]'))
    viewTransition.skipTransition()
})
window.addEventListener('storage', (e) => {
  if (e.key === preference) syncMotion()
})
export function onPause(callback: () => void) {
  listeners.push(callback)
  return () => {
    const index = listeners.indexOf(callback)
    if (index >= 0) listeners.splice(index, 1)
  }
}

export let covered = false
document.addEventListener('showcase', (event) => {
  covered = (event as CustomEvent<boolean>).detail
  for (const update of listeners) update()
})
