import { roster, jointLimits } from '../guys/roster.mjs'
import { roles, valid } from '../guys/kit.mjs'
import { bladeHeight } from '../guys/positions.mjs'

export const empty = () => ({
  version: 1,
  residents: {},
  landscape: {},
  text: {},
  lists: {},
  hidden: [],
  flowers: [],
})
export const settings = {
  density: [15, 100, 100],
  height: [30, 170, bladeHeight],
  wind: [0, 220, 100],
  flowers: [0, 100, 100],
  sun: [20, 180, 100],
  shade: [0, 150, 100],
  birds: [0, 3, 3],
  butterflies: [0, 3, 3],
  haze: [0, 65, 0],
  typeSize: [75, 125, 100],
}
export const poses = { x: [3, 97], depth: [0, 90], size: [55, 165], turn: [-95, 95] }
export const sections = ['introduction', 'picks', 'contact']
export const moves = {
  original: 'Signature',
  wave: 'Wave',
  groove: 'Dance',
  agree: 'Nod',
  idle: 'Breathe',
  rest: 'Rest',
  walk: 'Walk in place',
  run: 'Jog in place',
  roundhouse: 'Roundhouse',
  groom: 'Groom',
  stretch: 'Stretch',
}
export const choicesFor = (name) =>
  ['Boh Boh', 'Yuzu', 'Mitzi'].includes(name)
    ? ['original', 'groom', 'stretch', 'rest']
    : [
        'original',
        'idle',
        'agree',
        'wave',
        'groove',
        'rest',
        ...(name === 'Tech' ? [] : ['walk', 'run', 'roundhouse']),
      ]
export const builtIns = { projects: ['studio', 'home', 'coach'], playground: ['studio', 'letters'] }
export function linkOK(s) {
  if (typeof s !== 'string' || !s.length || s.length > 450 || /[\s\\\u0000-\u001f]/.test(s))
    return false
  try {
    const u = new URL(s, 'https://nikocruz.com')
    return (
      (s.startsWith('/') && !s.startsWith('//') && !/^\/(edit|api)(\/|$)/.test(u.pathname)) ||
      (s.startsWith('https://') && !u.username && !u.password)
    )
  } catch {
    return false
  }
}
export const photoID = (s) =>
  typeof s === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(s)
const object = (o) =>
  o && typeof o === 'object' && !Array.isArray(o) && Object.getPrototypeOf(o) === Object.prototype
const check = (o, fn) =>
  !!object(o) &&
  Object.entries(o).every(
    ([k, v]) => !['__proto__', 'constructor', 'prototype'].includes(k) && fn(k, v),
  )
const string = (s, n) => typeof s === 'string' && s.length <= n && !s.includes('\0')
const range = ([a, b], v) => Number.isFinite(v) && v >= a && v <= b
const bounded = (dict, k, v) => Object.hasOwn(dict, k) && range(dict[k], v)
const list = (v, n, fn) => Array.isArray(v) && v.length <= n && v.every(fn)
const color = (s) => typeof s === 'string' && /^#[0-9a-f]{6}$/i.test(s)
export function validList(key, rows) {
  return (
    Object.hasOwn(builtIns, key) &&
    list(
      rows,
      24,
      (c) =>
        object(c) &&
        (builtIns[key].includes(c.id) || (photoID(c.id) && c.title?.trim?.() && linkOK(c.link))) &&
        check(
          c,
          (k, v) =>
            k === 'id' ||
            (k === 'hidden' && typeof v === 'boolean') ||
            (k === 'link' && linkOK(v)) ||
            (k === 'title' && string(v, 120) && v.trim()) ||
            (k === 'description' && string(v, 650)) ||
            (k === 'alt' && string(v, 180)) ||
            (k === 'image' && (photoID(v) || ['studio', 'home', 'letters', 'coach'].includes(v))),
        ),
    ) &&
    new Set(rows.map((r) => r.id)).size === rows.length
  )
}
export function validTrack(track) {
  return (
    object(track) &&
    Object.keys(track).length === 2 &&
    range([0.1, 30], track.seconds) &&
    list(track.samples, 21 * 721, (n) => Number.isInteger(n) && Math.abs(n) <= 10000) &&
    track.samples.length % 21 === 0 &&
    track.samples.length >= 42
  )
}
function motion(name, m) {
  return (
    object(m) &&
    check(m, (k) => ['name', 'seconds', 'base', 'frames', 'track'].includes(k)) &&
    string(m.name, 36) &&
    m.name.trim() &&
    range([0.5, 30], m.seconds) &&
    (m.base === 'still' || choicesFor(name).includes(m.base)) &&
    (!Object.hasOwn(m, 'track') || validTrack(m.track)) &&
    list(
      m.frames,
      32,
      (f) =>
        object(f) &&
        range([0, 100], f.at) &&
        check(
          f,
          (k, v) =>
            k === 'at' ||
            (Object.hasOwn(jointLimits, k) && range([-jointLimits[k], jointLimits[k]], v)),
        ),
    ) &&
    m.frames[0]?.at === 0 &&
    m.frames.at(-1)?.at === 100 &&
    m.frames.every((f, i) => !i || f.at > m.frames[i - 1].at)
  )
}
function resident(name, r) {
  return (
    roles.includes(name) &&
    check(r, (k, v) => {
      switch (k) {
        case 'desktop':
        case 'phone':
          return check(v, (prop, n) => bounded(poses, prop, n))
        case 'look':
          return valid(v) && v.version >= 2
        case 'dialogue':
          return list(v, 8, (s) => string(s, 130) && s.trim()) && v.length > 0
        case 'speed':
          return range([25, 200], v)
        case 'pause':
          return range([0, 30], v)
        case 'react':
          return typeof v === 'boolean'
        case 'motions':
          return check(v, (id, m) => photoID(id) && motion(name, m)) && Object.keys(v).length <= 12
        case 'sequence':
          return (
            list(
              v,
              6,
              (s) =>
                choicesFor(name).includes(s) || (photoID(s) && Object.hasOwn(r.motions || {}, s)),
            ) && v.length > 0
          )
        default:
          return false
      }
    })
  )
}
export function validEdition(d) {
  return (
    object(d) &&
    Object.keys(d).length === (d.cast ? 8 : 7) &&
    d.version === 1 &&
    (!Object.hasOwn(d, 'cast') ||
      (list(
        d.cast,
        12,
        (c) =>
          object(c) &&
          Object.keys(c).length === 3 &&
          roles.includes(c.role) &&
          (c.id === c.role || photoID(c.id)) &&
          string(c.name, 32) &&
          c.name.trim(),
      ) &&
        new Set(d.cast.map((c) => c.id)).size === d.cast.length)) &&
    check(d.residents, (id, r) => resident(roster(d).find((c) => c.id === id)?.role, r)) &&
    check(
      d.landscape,
      (k, v) =>
        bounded(settings, k, v) ||
        (['grass', 'sky', 'paper', 'ink'].includes(k) && color(v)) ||
        (k === 'font' && ['Original', 'Serif', 'Sans'].includes(v)),
    ) &&
    check(
      d.text,
      (k, v) =>
        /^[a-z][\w.-]{0,75}$/.test(k) &&
        string(v, 3500) &&
        (k.endsWith('.url')
          ? linkOK(v)
          : k === 'email'
            ? /^[^\s@?&:]+@[^\s@?&:]+\.[a-z]+$/i.test(v)
            : true),
    ) &&
    check(d.lists, validList) &&
    list(d.hidden, 8, (s) =>
      [...sections, 'projects', 'playground', 'about', 'contact-page'].includes(s),
    ) &&
    list(
      d.flowers,
      32,
      (f) =>
        object(f) &&
        Object.keys(f).length === 4 &&
        range([0.03, 0.97], f.x) &&
        range([0, 0.9], f.depth) &&
        Number.isInteger(f.kind) &&
        range([0, 6], f.kind) &&
        range([0.5, 2], f.size),
    )
  )
}
export function pictures(doc) {
  return Object.values(doc.lists)
    .flat()
    .map((c) => c.image)
    .filter(photoID)
}
