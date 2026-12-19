import {
  make,
  button,
  range,
  group,
  select,
  textField,
  toggle,
  notify,
  ask,
  showError,
} from './ui.mjs'
import { tabs, picker } from './inspect.mjs'
import { builtIns, linkOK, settings } from './schema.mjs'
import { answers } from '../visit/replies.mjs'
import { projects } from './cards.mjs'
import { request, signIn, upload } from './api.mjs'
const format = (time) =>
  new Date(time).toLocaleString([], {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  })
export function pages(panel, s, book, render) {
  const api = s.api
  if (!api) return
  const collection = api.collection
  make('h2', panel, 'Page')
  const cards = !!api.document.querySelector('.items,.pairing')
  if (!cards && s.content === 'Cards') s.content = 'Copy'
  tabs(panel, ['Copy', ...(cards ? ['Cards'] : []), 'Type', 'Show', 'Chat'], s.content, (v) => {
    s.content = v
    render()
  })
  if (s.content === 'Copy') {
    for (const { id, label, base, kind } of api.fields) {
      const check =
        kind === 'url'
          ? linkOK
          : kind === 'email'
            ? (v) => /^[^\s@?&:]+@[^\s@?&:]+\.[a-z]+$/i.test(v)
            : undefined
      const field = textField(
        panel,
        label,
        book.doc.text[id] ?? base,
        (v) => book.change((d) => (d.text[id] = v), id),
        kind,
        kind === 'area' ? 3500 : kind === 'url' ? 450 : 120,
        check,
        () => book.change((d) => delete d.text[id], '', true),
      )
      field.dataset.field = id
    }
  } else if (s.content === 'Chat') {
    make('p', panel, 'These replies apply across the site. Publish to make them live.')
    const list = Object.keys(answers)
    const options = Object.fromEntries(list.map((id) => [id, answers[id].question]))
    const id = s.topic || 'bio'
    select(panel, 'Question', options, id, (v) => {
      s.topic = v
      render()
    })
    const key = 'chat.' + id
    const { answer, label, href } = answers[id]
    textField(
      panel,
      'Answer',
      book.doc.text[key] ?? answer,
      (v) => book.change((d) => (d.text[key] = v), key),
      'area',
      360,
      undefined,
      () => book.change((d) => delete d.text[key], '', true),
    )
    if (label) {
      const a = make('a', panel, label)
      a.href = href
      a.target = '_blank'
      a.rel = 'noopener noreferrer'
    }
    if (id === 'contact') make('p', panel, '{email} uses your public email address.')
  } else if (s.content === 'Type') {
    const env = book.doc.landscape
    const section = group(panel, 'Site appearance')
    const edit = (k, v) => book.change((d) => (d.landscape[k] = v), k)
    const clear = (k) => book.change((d) => delete d.landscape[k], '', true)
    select(
      section,
      'Headings',
      { Original: 'Original', Serif: 'Serif', Sans: 'Sans serif' },
      env.font || 'Original',
      (v) => edit('font', v),
    )
    range(
      section,
      'Scale',
      settings.typeSize,
      env.typeSize ?? 100,
      (v) => edit('typeSize', v),
      () => clear('typeSize'),
      '%',
    )
    picker(
      section,
      'Paper',
      env.paper || '#f8f8f4',
      (v) => edit('paper', v),
      () => clear('paper'),
    )
    picker(
      section,
      'Ink',
      env.ink || '#161714',
      (v) => edit('ink', v),
      () => clear('ink'),
    )
  } else if (s.content === 'Show') {
    for (const [heading, items] of [
      ['Homepage', { introduction: 'About', picks: 'Selected projects', contact: 'Contact' }],
      [
        'Navigation',
        {
          about: 'About',
          projects: 'Projects',
          playground: 'Playground',
          'contact-page': 'Contact',
        },
      ],
    ]) {
      const sec = group(panel, heading)
      for (const [id, label] of Object.entries(items))
        toggle(sec, label, !book.doc.hidden.includes(id), (value) =>
          book.change((d) => {
            d.hidden = d.hidden.filter((k) => k !== id)
            if (!value) d.hidden.push(id)
          }),
        )
    }
  } else {
    const initial = builtIns[collection].map((id) => ({ id }))
    const rows = book.doc.lists[collection] || initial
    const edit = (fn, key = '', redraw = false) =>
      book.change((d) => fn((d.lists[collection] ??= structuredClone(initial))), key, redraw)
    const name = (row) => row.title || projects[row.id]?.name || 'New entry'
    const list = group(panel, collection === 'projects' ? 'Projects' : 'Playground')
    rows.forEach((row, i) => {
      const line = make('div', list, null, 'row')
      const pick = button(
        line,
        name(row),
        () => {
          s.card = row.id
          render()
        },
        'choice',
      )
      pick.setAttribute('aria-pressed', String(row.id === s.card))
      for (const delta of [-1, 1]) {
        const control = button(line, delta < 0 ? '↑' : '↓', () =>
          edit((items) => items.splice(i + delta, 0, ...items.splice(i, 1)), '', true),
        )
        control.disabled = i + delta < 0 || i + delta >= rows.length
        control.setAttribute('aria-label', 'Move ' + name(row) + (delta < 0 ? ' up' : ' down'))
      }
    })
    if (rows.length < 24)
      button(
        list,
        '+ Add entry',
        () => {
          const id = crypto.randomUUID()
          s.card = id
          edit(
            (items) =>
              items.push({ id, title: 'New entry', description: '', link: '/', image: 'home' }),
            '',
            true,
          )
        },
        'link',
      )
    const index = Math.max(
        0,
        rows.findIndex((row) => row.id === s.card),
      ),
      card = rows[index]
    if (card) {
      const base = projects[card.id] || {}
      const area = group(panel, 'Entry')
      const update = (k, v, rerender = false) =>
        edit(
          (items) => {
            const target = items.find((i) => i.id === card.id)
            if (target) target[k] = v
          },
          card.id + k,
          rerender,
        )
      textField(area, 'Title', name(card), (v) => update('title', v), 'text', 120)
      textField(
        area,
        'Description',
        card.description ?? base.hint,
        (v) => update('description', v),
        'area',
        650,
        () => true,
      )
      textField(
        area,
        'Destination',
        card.link ??
          (collection === 'projects' ? '/projects/' + base.case : '/playground/' + base.link),
        (v) => update('link', v),
        'url',
        450,
        linkOK,
      )
      const file = make('label', area, 'Cover image', 'field')
      const input = make('input', file)
      input.type = 'file'
      input.accept = 'image/png,image/jpeg,image/webp'
      input.onchange = async () => {
        input.disabled = true
        try {
          update('image', await upload(input.files[0]), true)
          notify('Image added to draft.')
        } catch (e) {
          showError(e)
        } finally {
          input.disabled = false
        }
      }
      textField(
        area,
        'Image description',
        card.alt ?? base.alt ?? '',
        (v) => update('alt', v),
        'text',
        180,
        () => true,
      )
      toggle(area, 'Show entry', !card.hidden, (v) => update('hidden', !v))
      button(area, 'Remove entry', () => edit((items) => items.splice(index, 1), '', true), 'link')
    }
    button(
      panel,
      'Reset collection',
      () => book.change((d) => delete d.lists[collection], '', true),
      'quiet',
    )
  }
}
export function versions(panel, s, book, render, commit) {
  make('h2', panel, 'History')
  button(
    panel,
    'Save a preset',
    async () => {
      const title = await ask(
        'Save a preset',
        'Keep this draft as a private starting point.',
        'Save preset',
        '',
      )
      if (typeof title === 'string') await commit('preset', { label: title })
    },
    'quiet',
  )
  for (const kind of ['preset', 'publish']) {
    const g = group(panel, kind === 'preset' ? 'Presets' : 'Published')
    const list = s.remote.history.filter((item) => item.kind === kind)
    if (!list.length)
      make('p', g, kind === 'preset' ? 'No presets yet.' : 'The original site is live.', 'muted')
    for (const item of list) {
      const row = make('div', g, null, 'version')
      make('strong', row, item.label)
      make('p', row, format(item.created) + (item.id === s.remote.live ? '  ·  Live' : ''), 'muted')
      button(
        row,
        'Restore to draft',
        async () => {
          if (
            await ask(
              'Restore this version?',
              'Your current draft will change. You can undo this before publishing.',
              'Restore',
            )
          ) {
            book.restore(await request('read', { id: item.id }))
            notify('Restored to draft. Publish when ready.')
          }
        },
        'link',
      )
      if (kind === 'preset')
        button(
          row,
          'Delete',
          async () => {
            if (await ask('Delete this preset?', item.label, 'Delete'))
              await commit('forget', { id: item.id })
          },
          'link',
        )
    }
  }
}
export async function operations(panel, s, book, render) {
  make('h2', panel, 'Settings')
  const user = group(panel, 'Passkeys')
  for (const key of s.remote.keys) {
    const row = make('div', user, null, 'row')
    make('span', row, format(key.created) + (key.current ? ' · This key' : ''))
    if (!key.current)
      button(
        row,
        'Revoke',
        async () => {
          if (
            await ask(
              'Remove this passkey?',
              'This signs out any session using this key.',
              'Remove',
            )
          ) {
            s.remote.keys = (await request('revoke', { id: key.id })).keys
            render()
          }
        },
        'link',
      )
  }
  button(
    user,
    'Add passkey',
    async () => {
      await signIn(true)
      s.remote.keys = (await request('state')).keys
      render()
    },
    'link',
  )
  button(
    user,
    'Sign out',
    async () => {
      await book.flush()
      await request('logout', {})
      location.replace('/edit')
    },
    'link',
  )
  const area = make('div', panel)
  const ops = await request('operations')
  if (!area.isConnected) return
  const settings = ops.settings
  const g = group(area, 'Live guest controls')
  make('p', g, 'These settings apply immediately when saved.', 'muted')
  toggle(g, 'Accept guest changes', !settings.paused, (v) => (settings.paused = !v))
  range(g, 'Spaces', [1, 3], settings.cap, (v) => (settings.cap = v))
  range(
    g,
    'New visits',
    [1, 72],
    Math.max(1, Math.round(settings.ttl / 3600)),
    (v) => (settings.ttl = v * 3600),
    null,
    'h',
  )
  const spend = group(area, 'Hosted AI')
  toggle(spend, 'Enable AI', settings.ai, (v) => (settings.ai = v))
  range(spend, '30-day limit', [0, 100], settings.budget, (v) => (settings.budget = v), null, '¢')
  make(
    'p',
    spend,
    ops.used + '¢ reserved in the last 30 days. Each hosted request reserves 1¢.',
    'muted',
  )
  if (!ops.providers.length || ops.locked)
    make('p', spend, 'Hosted AI is unavailable in this environment.', 'muted')
  button(
    spend,
    'Save live settings',
    async () => {
      await request('settings', settings)
      render()
      notify('Settings saved.')
    },
    'quiet',
  )
  const guests = group(area, 'Current guests')
  if (!ops.guests.length) make('p', guests, 'No guests on the hill.', 'muted')
  for (const guest of ops.guests) {
    const row = make('div', guests, null, 'row')
    make('span', row, guest.recipe.name + ' · ' + format(guest.expires))
    button(
      row,
      'Remove',
      async () => {
        if (
          await ask(
            'Remove this guest?',
            guest.recipe.name + ' will leave the public hill now.',
            'Remove',
          )
        ) {
          await request('remove', { id: guest.id })
          render()
        }
      },
      'link',
    )
  }
}
