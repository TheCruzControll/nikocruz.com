import { make, button, select, range, group, ask, notify, textField } from './ui.mjs'
import { poseAt, jointLimits } from '../guys/roster.mjs'
import { moves, choicesFor, validTrack } from './schema.mjs'
const names = {
  nod: 'Nod',
  look: 'Look',
  lean: 'Lean',
  turn: 'Twist',
  rightArm: 'Right arm',
  leftArm: 'Left arm',
  rightLeg: 'Right leg',
  leftLeg: 'Left leg',
  lift: 'Lift',
}
const frames = () => [{ at: 0 }, { at: 50 }, { at: 100 }]
export function author(panel, s, role, spec, edit, render) {
  const choices = Object.fromEntries(choicesFor(role).map((k) => [k, moves[k]]))
  const id = s.motion
  const clip = spec.motions?.[id]
  function preview(at) {
    s.at = at
    if (s.api) s.api.view.audition = { name: s.actor, move: id, phase: at / 100 }
  }
  function add(name, track, base = 'still') {
    if (Object.keys(spec.motions || {}).length >= 12)
      return notify('Remove a motion first. Each resident has room for 12.')
    const key = crypto.randomUUID()
    s.motion = key
    s.at = 50
    edit(
      (o) => {
        const custom = { name, base, seconds: Math.max(0.5, track?.seconds || 3), frames: frames() }
        if (track) custom.track = track
        ;(o.motions ??= {})[key] = custom
        o.sequence = [key]
      },
      '',
      true,
    )
  }
  if (!clip) {
    const g = group(panel, 'My animations')
    for (const [key, m] of Object.entries(spec.motions || {})) {
      button(
        g,
        'Edit · ' + m.name,
        () => {
          s.motion = key
          s.at = 50
          render()
        },
        'quiet',
      )
    }
    button(
      g,
      '+ Create animation',
      async () => {
        const name = await ask(
          'Create animation',
          'Start from a pose or layer keyframes over a performance. This replaces the current sequence. Undo restores it.',
          'Create',
          'New motion',
        )
        if (typeof name === 'string') add(name.slice(0, 36), null, 'still')
      },
      'quiet',
    )
    const file = make('label', g, 'Import a motion', 'field')
    const input = make('input', file)
    input.type = 'file'
    input.accept = '.json,.fbx'
    make('p', g, 'Mixamo FBX or a baked motion JSON. Up to 30 seconds.', 'muted')
    input.onchange = async () => {
      try {
        const f = input.files[0]
        if (!f || f.size > 18000000) throw Error()
        input.disabled = true
        let track
        if (/\.fbx$/i.test(f.name))
          track = await (await import('./import-motion.mjs')).loadTrack(await f.arrayBuffer())
        else {
          const library = JSON.parse(await f.text())
          track = library.samples ? library : Object.values(library)[0]
        }
        if (!validTrack(track)) throw Error()
        const name = await ask(
          'Import animation?',
          'Only joint motion will be saved. This replaces the current sequence.',
          'Import',
          f.name.replace(/\.(json|fbx)$/i, '').slice(0, 36),
        )
        if (typeof name === 'string') add(name.slice(0, 36), track)
      } catch {
        notify('Choose a Mixamo FBX without skin or a valid motion JSON up to 30 seconds.')
      } finally {
        input.disabled = false
        input.value = ''
      }
    }
    return
  }
  const g = group(panel, 'Animation studio')
  const adjust = (fn, key = '', rerender = false) => edit((o) => fn(o.motions[id]), key, rerender)
  button(
    g,
    '← Back to sequence',
    () => {
      s.motion = null
      render()
    },
    'link',
  )
  textField(g, 'Animation name', clip.name, (v) => adjust((m) => (m.name = v), 'title'), 'text', 36)
  if (!clip.track)
    select(g, 'Base performance', { still: 'Still', ...choices }, clip.base, (v) =>
      adjust((m) => (m.base = v), '', true),
    )
  range(
    g,
    'Loop length',
    [0.5, 30],
    Math.round(clip.seconds * 10) / 10,
    (v) => adjust((m) => (m.seconds = v), 'duration'),
    null,
    's',
    0.1,
  )
  preview(s.at ?? 50)
  const bar = make('div', g, null, 'row')
  button(
    bar,
    'Play loop',
    () => {
      const started = performance.now(),
        initial = s.at / 100
      s.api.view.audition = {
        name: s.actor,
        move: id,
        get phase() {
          return (
            (initial +
              ((performance.now() - started) * (spec.speed ?? 100)) / 100000 / clip.seconds) %
            1
          )
        },
      }
    },
    'quiet',
  )
  button(
    bar,
    'Pause',
    () => {
      if (s.api.view.audition) s.at = Math.round(s.api.view.audition.phase * 100)
      render(true)
    },
    'quiet',
  )
  const at = s.at
  const index = clip.frames.findIndex((f) => f.at === at)
  const buttons = make('div', g, null, 'frames')
  for (const f of clip.frames) {
    const b = button(buttons, f.at + '%', () => {
      s.at = f.at
      render(true)
    })
    b.setAttribute('aria-pressed', String(at === f.at))
  }
  const cursor = range(g, 'Timeline', [0, 100], at, preview, null, '%')
  cursor.onchange = () => render(true)
  if (index < 0) {
    if (clip.frames.length < 32)
      button(
        g,
        '+ Set keyframe here',
        () =>
          adjust(
            (m) => {
              m.frames.push({ at, ...poseAt(m.frames, at) })
              m.frames.sort((a, b) => a.at - b.at)
            },
            '',
            true,
          ),
        'quiet',
      )
  } else {
    for (const [joint, amount] of Object.entries(jointLimits)) {
      const value = clip.frames[index][joint] ?? 0
      range(
        g,
        names[joint],
        [-amount, amount],
        Math.round(value),
        (v) => {
          preview(at)
          adjust((m) => (m.frames[index][joint] = v), 'joint' + joint + at)
        },
        () => adjust((m) => delete m.frames[index][joint], '', true),
        joint === 'lift' ? '%' : '°',
      )
    }
    if (at > 0 && at < 100)
      button(g, 'Remove keyframe', () => adjust((m) => m.frames.splice(index, 1), '', true), 'link')
  }
  button(
    g,
    'Delete animation',
    async () => {
      if (
        await ask(
          'Delete animation?',
          clip.name + ' will be removed from this resident’s sequence.',
          'Delete',
        )
      ) {
        s.motion = null
        edit(
          (o) => {
            delete o.motions[id]
            o.sequence = (o.sequence || []).filter((k) => k !== id)
            if (!o.sequence.length) delete o.sequence
          },
          '',
          true,
        )
      }
    },
    'quiet',
  )
}
