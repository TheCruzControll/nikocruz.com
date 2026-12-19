const buttons = [
  '[data-hint]',
  '#wind',
  '#ask-niko',
  '#owner-edit',
  '.ask-clear',
  '.ask-close',
  '#visitor-chat form button',
  '.showcase__close',
  '.showcase-lightbox__close',
].join(',')

const label = document.createElement('span')
label.className = 'control-hint'
label.setAttribute('aria-hidden', 'true')
const pointer = matchMedia('(hover: hover) and (pointer: fine)')
let target: HTMLElement | null = null
let timer = 0
let lastShown = -Infinity

function hide() {
  clearTimeout(timer)
  target = null
  if (label.isConnected) {
    lastShown = performance.now()
    label.remove()
  }
}

function reveal(button: HTMLElement) {
  const text = button.getAttribute('aria-label')
  if (!text || !button.isConnected || button.innerText.trim()) return
  const box = button.getBoundingClientRect()
  if (!box.width) return
  label.textContent = text
  const layer = button.closest('dialog') ?? document.body
  layer.append(label)
  const above = box.top > label.offsetHeight + 14 && !button.closest('.tools, .main-head, .ask-head')
  label.toggleAttribute('data-above', above)
  label.style.top = (above ? box.top - label.offsetHeight - 6 : box.bottom + 6) + 'px'
  const x = box.left + (box.width - label.offsetWidth) / 2
  label.style.left = Math.max(8, Math.min(x, innerWidth - label.offsetWidth - 8)) + 'px'
}

function hover(event: PointerEvent | FocusEvent) {
  if (!(event.target instanceof Element)) return
  const button = event.target.closest<HTMLElement>(buttons)
  if (target === button) return
  const keyboard = event.type === 'focusin'
  if (!keyboard && (!pointer.matches || (event as PointerEvent).pointerType === 'touch')) return
  hide()
  if (!button || (keyboard && !button.matches(':focus-visible'))) return
  target = button
  if (keyboard || performance.now() - lastShown < 280) reveal(button)
  else timer = window.setTimeout(() => reveal(button), 380)
}

document.addEventListener('pointerover', hover)
document.addEventListener('focusin', hover)
document.addEventListener('pointerout', event => {
  if (target && (!(event.relatedTarget instanceof Node) || !target.contains(event.relatedTarget))) hide()
})
document.addEventListener('focusout', hide)
document.addEventListener('pointerdown', hide, true)
document.addEventListener('keydown', hide, true)
document.addEventListener('scroll', hide, true)
document.addEventListener('showcase', hide)
window.addEventListener('resize', hide)
window.addEventListener('blur', hide)
