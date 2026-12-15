const symbols = {
  undo: 'M9 4 3 10l6 6M4 10h10a6 6 0 0 1 0 12h-3',
  redo: 'M15 4l6 6-6 6m5-6H10a6 6 0 0 0 0 12h3',
  desktop: 'M3 4h18v13H3zM12 17v4m-4 0h8',
  phone: 'M6 2h12v20H6zM11 19h2',
  Cast: 'M16 21H3v-2a6.5 6.5 0 0 1 13 0zM13 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0M17 4a3.5 3.5 0 0 1 0 6.5M18 14q4 1 3 7',
  Hill: 'M2 19q6-8 13 0h7q-5-12-12-5M10 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  Pages: 'M6 2h9l4 4v16H6zM14 2v5h5M9 12h7M9 16h5',
  History: 'M3 4v6h6M3 10a9.2 9.2 0 1 1 1.3 7M12 7v6l4 2',
  Settings: 'M4 6h4m4 0h8M8 4h4v4H8zM4 17h8m4 0h4m-8-2h4v4h-4z',
  reset: 'M3 4v6h6M3.5 10a8.5 8.5 0 1 1 1 7',
}
export const icon = (k) =>
  '<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  symbols[k] +
  '"/></svg>'
export const $ = (s) => document.querySelector(s)
export function make(tag, parent, txt, cls) {
  const el = document.createElement(tag)
  if (txt != null) el.textContent = txt
  if (cls) el.className = cls
  parent?.append(el)
  return el
}
export function button(parent, text, fn, cls) {
  const b = make('button', parent, text, cls)
  b.type = 'button'
  b.onclick = () => Promise.resolve().then(fn).catch(showError)
  return b
}
let timer
export function notify(message) {
  const el = $('#notice')
  clearTimeout(timer)
  el.textContent = message
  el.hidden = false
  timer = setTimeout(() => (el.hidden = true), 4500)
}
export function showError(e) {
  notify(
    {
      size: 'Draft too large. Remove an unused motion or shorten an imported clip.',
      login: 'Sign in again to keep editing.',
      invalid: 'Check the highlighted fields before saving.',
      preset: 'Use a short name. You can keep up to 40 presets.',
      conflict: 'Changes are waiting in another tab. Review the latest draft.',
      image: 'Choose a smaller JPEG, PNG or WebP image.',
      slow: 'Please wait a minute before trying again.',
      denied: 'Your sign-in has expired. Sign in again.',
    }[e.message] || 'Couldn’t connect. Try again when you’re online.',
  )
}
export function ask(title, message, action, label, decline = 'Cancel') {
  const box = $('dialog')
  if (box.open) return Promise.resolve(null)
  box.querySelector('h2').textContent = title
  box.querySelector('p').textContent = message
  const input = box.querySelector('input')
  input.parentElement.hidden = label === undefined
  input.value = label || ''
  input.required = label !== undefined
  box.querySelector('[value=yes]').textContent = action
  box.querySelector('[value=cancel]').textContent = decline
  box.returnValue = ''
  box.showModal()
  if (label !== undefined) input.select()
  return new Promise(
    (resolve) =>
      (box.onclose = () => resolve(box.returnValue === 'yes' ? input.value.trim() || true : null)),
  )
}
export function group(parent, title) {
  const g = make('section', parent, null, 'block')
  if (title) make('h3', g, title)
  return g
}
export function toggle(parent, label, value, callback) {
  const line = make('label', parent, label, 'toggle')
  const field = make('input', line)
  field.type = 'checkbox'
  field.checked = value
  field.onchange = () => callback(field.checked)
}
export function select(parent, label, choices, value, callback) {
  const row = make('label', parent, label, 'field')
  const input = make('select', row)
  input.setAttribute('aria-label', label)
  for (const [k, name] of Object.entries(choices)) input.add(new Option(name, k))
  input.value = value
  input.onchange = () => callback(input.value)
  return input
}
export function reset(parent, key, callback) {
  const b = button(parent, '', callback, 'reset')
  b.innerHTML = icon('reset')
  b.setAttribute('aria-label', 'Reset ' + key)
  b.title = 'Reset ' + key
  return b
}
export function range(parent, label, [min, max], value, fn, clear, unit = '', step = 1) {
  const row = make('div', parent, null, 'range')
  const line = make('label', row, label)
  const input = make('input', line)
  input.setAttribute('aria-label', label)
  Object.assign(input, { type: 'range', min, max, step, value })
  const output = make('span', row)
  const sync = () => {
    output.textContent = String(+input.value) + unit
    input.style.setProperty('--level', ((+input.value - min) / (max - min)) * 100 + '%')
  }
  input.oninput = () => {
    sync()
    fn(+input.value)
  }
  if (clear) reset(row, label, clear)
  sync()
  return input
}
export function textField(
  parent,
  label,
  value,
  fn,
  kind = 'text',
  limit = 250,
  check = (v) => !!v.trim(),
  clear,
) {
  const row = make('div', parent, null, 'field')
  const line = make('label', row, label)
  const input = make(kind === 'area' ? 'textarea' : 'input', line)
  if (kind !== 'area') input.type = kind === 'email' ? 'email' : 'text'
  input.value = value
  input.setAttribute('aria-label', label)
  input.maxLength = limit
  const error = make('small', row, '', 'error')
  error.id = 'error' + document.querySelectorAll('.field').length
  input.setAttribute('aria-describedby', error.id)
  input.oninput = () => {
    const ok = check(input.value)
    error.textContent = ok
      ? ''
      : kind === 'url'
        ? 'Use an https link or a path starting with /.'
        : kind === 'email'
          ? 'Enter a valid email address.'
          : 'Enter a value.'
    input.setAttribute('aria-invalid', String(!ok))
    if (ok) fn(input.value)
  }
  if (clear) reset(row, label, clear)
  return input
}
