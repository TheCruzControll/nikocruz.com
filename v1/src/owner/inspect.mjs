import { roster } from '../guys/roster.mjs'
import { author } from './animation.mjs'
import { ask, make, button, range, group, select, textField, toggle, reset, notify } from './ui.mjs'
import {
  names,
  starter,
  villageLook,
  residentLook,
  partsFor,
  fits,
  changeSpecies,
  disposition,
  strands,
  fabrics,
  complexions,
  coats,
  irises,
  ranges,
  traits,
  skinTones,
  hairPalette,
  colors,
  catalog,
} from '../guys/kit.mjs'
import { desktop, portrait } from '../guys/positions.mjs'
import { lines } from '../guys/talk.mjs'
import { drawCatalog, faceIcon } from '../guys/catalog-art.mjs'
import { choicesFor, moves, poses, settings } from './schema.mjs'

const label = (k) => k[0].toUpperCase() + k.slice(1)
const map = (values) => Object.fromEntries(values.map((v) => [v, v]))
const portraits = new Map()
function portraitFor(role) {
  if (names.includes(role)) return '/cast/' + role.replaceAll(' ', '') + '.webp'
  if (!portraits.has(role)) portraits.set(role, faceIcon(residentLook(role)))
  return portraits.get(role)
}
export function tabs(parent, options, current, pick, cls = 'tabs') {
  const row = make('div', parent, null, cls)
  for (const option of options) {
    const b = button(row, option, () => pick(option))
    b.setAttribute('aria-pressed', String(option === current))
  }
  return row
}
export function cast(panel, s, book, render) {
  const members = roster(book.doc)
  const person = members.find((m) => m.id === s.actor) || members[0]
  const lineup = make('div', panel, null, 'lineup')
  for (const { id, name: txt, role } of members) {
    const btn = button(lineup, '', () => {
      s.actor = id
      s.motion = null
      s.adding = false
      render()
    })
    btn.setAttribute('aria-pressed', String(id === person?.id))
    btn.title = txt
    const img = make('img', btn)
    img.src = portraitFor(role)
    img.alt = txt
  }
  if (members.length < 12)
    button(
      lineup,
      '+',
      () => {
        s.adding = !s.adding
        render()
      },
      'plus',
    ).setAttribute('aria-label', 'Add resident')
  if (s.adding || !person) {
    make('h2', panel, 'Add a resident')
    let role = person?.role || 'Fashion'
    select(
      panel,
      'Starting figure',
      Object.fromEntries(catalog.map(([id, label]) => [id, label])),
      role,
      (v) => (role = v),
    )
    const input = textField(panel, 'Name', '', () => {}, 'text', 32)
    button(
      panel,
      'Add to cast',
      () => {
        const name = input.value.trim()
        if (!name) {
          input.focus()
          return
        }
        const id = members.some((m) => m.id === role) ? crypto.randomUUID() : role
        s.actor = id
        s.adding = false
        s.motion = null
        s.part = 'Place'
        book.change(
          (d) => {
            ;(d.cast ??= structuredClone(roster(d))).push({ id, role, name })
            d.residents[id] = {
              desktop: { x: 50, depth: 47 },
              phone: { x: 47, depth: 45 },
              dialogue: ['Hi, I’m ' + name + '!'],
            }
          },
          '',
          true,
        )
      },
      'quiet',
    )
    if (person)
      button(
        panel,
        'Cancel',
        () => {
          s.adding = false
          render()
        },
        'link',
      )
    return
  }
  const { id: name, role } = person
  s.actor = name
  const { device } = s
  const spec = book.doc.residents[name] || {}
  const original = residentLook(role)
  const recipe = spec.look || original
  const modern = recipe.version === 3
  const parts = partsFor(recipe)
  // Keep explicitly saved classic looks on their original catalog.
  const baseline = modern || original.version === 2 ? original : starter(Math.max(0, names.indexOf(role)))
  const edit = (fn, key = '', rebuild = false) =>
    book.change((d) => fn((d.residents[name] ??= {})), key && name + key, rebuild)
  const look = (k, value, redraw = false) =>
    edit(
      (obj) => {
        const current = obj.look || original
        if (modern && k === 'head') {
          obj.look = changeSpecies(current, value)
          const adjusted = Object.keys(obj.look).filter(key => key !== 'head' && current[key] !== obj.look[key])
          if (adjusted.length) notify('Adjusted ' + adjusted.join(', ') + ' to fit. Undo restores the previous look.')
        } else if (modern && k === 'personality') {
          obj.look = { ...current, ...disposition(value) }
        } else obj.look = { ...current, [k]: value }
        if (JSON.stringify(obj.look) === JSON.stringify(original)) delete obj.look
      },
      redraw ? '' : k,
      redraw,
    )
  const heading = make('div', panel, null, 'heading')
  make('h2', heading, person.name)
  button(
    heading,
    'Rename',
    async () => {
      const next = await ask(
        'Rename resident',
        'This changes the name in the cast and the accessible label.',
        'Rename',
        person.name,
      )
      if (typeof next === 'string')
        book.change(
          (d) => {
            ;(d.cast ??= structuredClone(roster(d))).find((c) => c.id === name).name = next.slice(
              0,
              32,
            )
          },
          '',
          true,
        )
    },
    'link',
  )
  if (Object.keys(spec).length)
    button(
      heading,
      'Reset',
      async () => {
        if (
          await ask(
            'Reset ' + person.name + '?',
            'This restores the original style, placement, dialogue and motion for this figure.',
            'Reset',
          )
        )
          book.change((d) => delete d.residents[name], '', true)
      },
      'link',
    )
  tabs(panel, ['Place', 'Style', 'Motion', 'Talk'], s.part, (value) => {
    s.part = value
    render()
  })
  if (s.part === 'Place') {
    const section = group(panel, device === 'phone' ? 'Phone position' : 'Desktop position')
    const [x, depth, , turn] = (device === 'phone' ? portrait : desktop)[role]
    const initial = {
      x: Math.round(x * 1000) / 10,
      depth: Math.round(depth * 1000) / 10,
      size: 100,
      turn: Math.round((turn * 180) / Math.PI),
    }
    for (const [k, title] of Object.entries({
      x: 'Across',
      depth: 'Downhill',
      size: 'Size',
      turn: 'Turn',
    })) {
      const slider = range(
        section,
        title,
        poses[k],
        spec[device]?.[k] ?? initial[k],
        (v) => edit((a) => ((a[device] ??= {})[k] = v), device + k),
        () =>
          edit(
            (a) => {
              if (a[device]) delete a[device][k]
            },
            '',
            true,
          ),
        k === 'turn' ? '°' : '%',
        k === 'depth' || k === 'x' ? 0.1 : 1,
      )
      slider.dataset.axis = k
    }
    const behaviour = group(panel, 'Personality')
    toggle(behaviour, 'Respond to the hill', spec.react !== false, (v) =>
      edit((a) => (a.react = v)),
    )
    if (modern) {
      for (const k of ['personality', 'subtype', 'hobby'])
        select(behaviour, label(k), map(parts[k]), recipe[k], (v) => look(k, v, k === 'personality'))
    }
    for (const k of traits)
      range(
        behaviour,
        label(k),
        ranges[k],
        recipe[k],
        (v) => look(k, v),
        () => look(k, baseline[k], true),
      )
    select(behaviour, 'Quirk', map(parts.quirk), recipe.quirk, (v) => look('quirk', v))
    button(
      panel,
      'Remove resident',
      async () => {
        if (
          await ask(
            'Remove ' + person.name + '?',
            'The resident and their animations will leave this draft. Undo restores them.',
            'Remove',
          )
        ) {
          book.change(
            (d) => {
              d.cast = roster(d).filter((m) => m.id !== name)
              delete d.residents[name]
            },
            '',
            true,
          )
        }
      },
      'quiet',
    )
  } else if (s.part === 'Style') {
    if (role === 'Fashion')
      button(panel, 'Use classic Niko', () => edit((a) => {
        a.look = { ...villageLook }
      }, '', true), 'quiet')
    const sets = {
      Tops: ['outfit', 'color'],
      Bottoms: ['bottoms'],
      Shoes: ['shoes'],
      Head: modern && recipe.head !== 'Human'
        ? ['head', 'fur', 'markings', 'ears', 'tail', 'headSize', 'cheeks']
        : ['head', 'skin', 'headSize', 'cheeks'],
      Hair: ['style', 'hair'],
      Face: modern
        ? ['eyeset', 'iris', 'brow', 'nose', 'expression', 'mouth', 'eyes', 'glance']
        : ['expression', 'mouth', 'eyes', 'glance'],
      Body: ['body', 'stature'],
      Accessories: ['hat', 'fit', 'prop', 'detail'],
      Pose: ['pose', 'tilt'],
    }
    select(panel, 'Wardrobe', map(Object.keys(sets)), s.wardrobe, (v) => {
      s.wardrobe = v
      render()
    })
    for (const k of sets[s.wardrobe]) {
      const section = group(
        panel,
        {
          style: 'Haircut',
          color: 'Fabric',
          prop: 'Carry',
          hat: 'Headwear',
          detail: 'Details',
          hair: 'Hair color',
          eyeset: 'Eye shape',
          iris: 'Eye color',
        }[k] || label(k),
      )
      if (ranges[k]) {
        range(
          section,
          label(k),
          ranges[k],
          recipe[k],
          (v) => look(k, v),
          () => look(k, baseline[k], true),
        )
        continue
      }
      const palette = modern
        ? { hair: strands, color: fabrics, skin: complexions, fur: coats, iris: irises }[k]
        : { hair: hairPalette, color: colors, skin: skinTones }[k]
      const grid = make('div', section, null, palette ? 'swatches' : 'tiles')
      for (const value of parts[k]) {
        if (modern && !fits(recipe.head, k, value)) continue
        const tile = button(grid, '', () => look(k, value, true))
        tile.dataset.part = k
        tile.dataset.pick = value
        tile.setAttribute('aria-pressed', String(recipe[k] === value))
        tile.setAttribute('aria-label', value)
        tile.title = value
        if (palette)
          tile.style.background =
            palette[value] || 'conic-gradient(#d15234,#ebce83,#88b281,#6489bc,#d15234)'
        else {
          make('canvas', tile).setAttribute('aria-hidden', 'true')
          make('span', tile, !modern && k === 'outfit' ? catalog[names.indexOf(value)]?.[2] ?? value : value)
        }
      }
      drawCatalog(grid.querySelectorAll('canvas'), recipe)
    }
    button(
      panel,
      'Original outfit and features',
      () => edit((a) => delete a.look, '', true),
      'quiet',
    )
  } else if (s.part === 'Motion') {
    if (spec.motions?.[s.motion]) return author(panel, s, role, spec, edit, render)
    const section = group(panel, 'Sequence')
    const order = spec.sequence || ['original']
    const options = Object.fromEntries(choicesFor(role).map((m) => [m, moves[m]]))
    for (const [id, m] of Object.entries(spec.motions || {})) options[id] = m.name
    order.forEach((move, i) => {
      const row = make('div', section, null, 'row')
      select(row, 'Take ' + (i + 1), options, move, (v) =>
        edit((a) => ((a.sequence ??= ['original'])[i] = v), '', true),
      )
      if (order.length > 1)
        button(
          row,
          '−',
          () => edit((a) => a.sequence.splice(i, 1), '', true),
          'remove',
        ).setAttribute('aria-label', 'Remove take ' + (i + 1))
    })
    if (order.length < 6)
      button(
        section,
        '+ Add take',
        () => edit((a) => (a.sequence ??= ['original']).push(choicesFor(role)[1]), '', true),
        'link',
      )
    const timing = group(panel, 'Playback')
    range(
      timing,
      'Speed',
      [25, 200],
      spec.speed ?? 100,
      (v) => edit((a) => (a.speed = v), 'speed'),
      () => edit((a) => delete a.speed, '', true),
      '%',
    )
    range(
      timing,
      'Rest between takes',
      [0, 30],
      spec.pause ?? 0,
      (v) => edit((a) => (a.pause = v), 'pause'),
      () => edit((a) => delete a.pause, '', true),
      's',
    )
    const playback = group(panel, 'Audition')
    let take = order[0]
    select(playback, 'Motion', options, take, (v) => {
      take = v
      s.api.view.audition = { name, move: take, phase: 0 }
      scrub.value = 0
    })
    const scrub = range(
      playback,
      'Frame',
      [0, 100],
      0,
      (v) => (s.api.view.audition = { name, move: take, phase: v / 100 }),
      null,
      '%',
    )
    button(playback, 'Play sequence', () => (s.api.view.audition = null), 'quiet')
    author(panel, s, role, spec, edit, render)
    if (name === 'Runner')
      make('p', panel, 'Preview to see the signature run travel across the ridge.', 'muted')
  } else {
    const items = spec.dialogue || lines[role].map((line) => line.join(' '))
    const g = group(panel, 'Speech bubbles')
    items.forEach((str, i) => {
      textField(
        g,
        'Line ' + (i + 1),
        str,
        (val) => edit((a) => ((a.dialogue ??= [...items])[i] = val), 'speech' + i),
        'area',
        130,
      )
      if (items.length > 1)
        button(
          g,
          'Remove line',
          () => edit((a) => (a.dialogue ??= [...items]).splice(i, 1), '', true),
          'link',
        )
    })
    if (items.length < 8)
      button(
        g,
        '+ Add line',
        () => edit((a) => (a.dialogue ??= [...items]).push('Hello!'), '', true),
        'quiet',
      )
    button(g, 'Original dialogue', () => edit((a) => delete a.dialogue, '', true), 'link')
  }
}
export function hill(panel, s, book, render) {
  const env = book.doc.landscape
  const adjust = (k, v) => book.change((d) => (d.landscape[k] = v), k)
  const clear = (k) => book.change((d) => delete d.landscape[k], '', true)
  make('h2', panel, 'Hillside')
  tabs(panel, ['Light', 'Meadow', 'Flowers'], s.land, (v) => {
    s.land = v
    render()
  })
  const g = group(panel)
  const knob = (k, title, unit = '%') =>
    range(
      g,
      title,
      settings[k],
      env[k] ?? settings[k][2],
      (v) => adjust(k, v),
      () => clear(k),
      unit,
    )
  if (s.land === 'Light') {
    picker(
      g,
      'Sky',
      env.sky || '#e7f1ed',
      (v) => adjust('sky', v),
      () => clear('sky'),
    )
    knob('sun', 'Sunlight')
    knob('shade', 'Shadows')
    knob('haze', 'Haze')
    make('h3', g, 'Wildlife')
    knob('birds', 'Swallows', '')
    knob('butterflies', 'Butterflies', '')
  } else if (s.land === 'Meadow') {
    picker(
      g,
      'Grass',
      env.grass || '#789847',
      (v) => adjust('grass', v),
      () => clear('grass'),
    )
    knob('height', 'Blade height')
    knob('density', 'Grass density')
    knob('wind', 'Wind')
    knob('flowers', 'Wildflowers')
  } else {
    make('p', g, 'Tap the hill to plant a flower.', 'muted')
    select(
      g,
      'Flower',
      map(['Red', 'Gold', 'Coral', 'Peach', 'Orange', 'Cream', 'Yellow']),
      s.flowerKind,
      (v) => (s.flowerKind = v),
    )
    book.doc.flowers.forEach((f, i) => {
      const block = group(g, 'Flower ' + (i + 1))
      const set = (key, v) => book.change((d) => (d.flowers[i][key] = v), 'flower' + i + key)
      range(block, 'Across', [3, 97], Math.round(f.x * 100), (v) => set('x', v / 100))
      range(block, 'Downhill', [0, 90], Math.round(f.depth * 100), (v) => set('depth', v / 100))
      range(block, 'Size', [50, 200], Math.round(f.size * 100), (v) => set('size', v / 100))
      button(
        block,
        'Remove flower',
        () => book.change((d) => d.flowers.splice(i, 1), '', true),
        'link',
      )
    })
  }
  button(
    panel,
    'Reset landscape',
    () =>
      book.change(
        (d) => {
          for (const k of [
            'sky',
            'sun',
            'shade',
            'haze',
            'birds',
            'butterflies',
            'height',
            'density',
            'grass',
            'wind',
            'flowers',
          ])
            delete d.landscape[k]
          d.flowers = []
        },
        '',
        true,
      ),
    'quiet',
  )
}
export function picker(parent, label, value, fn, clear) {
  const line = make('div', parent, null, 'color')
  make('span', line, label)
  const swatch = make('input', line)
  swatch.type = 'color'
  swatch.setAttribute('aria-label', label)
  swatch.value = value
  swatch.oninput = () => fn(swatch.value)
  reset(line, label, clear)
}
