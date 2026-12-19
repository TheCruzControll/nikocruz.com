import './letters-page.css'
import { heroControls } from './hero-controls'
import model from './assets/letters.bin?url'
const select = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!
const host = select('#art')
const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData

if (!saveData && 'WebGL2RenderingContext' in window) {
  const controls = heroControls(host)
  // The renderer loads only after the poster can take input. A failed load
  // leaves the poster in place and disables the controls.
  Promise.all([import('./opening'), fetch(model)])
    .then(([{ mount }, mesh]) => mount(host, controls, mesh))
    .catch(() => {
      host.classList.remove('live')
      controls.enable(false)
    })
}

window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && window.parent !== window) {
    event.preventDefault()
    window.parent.postMessage({ type: 'showcase:escape' }, location.origin)
  }
})
