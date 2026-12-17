#!/usr/bin/env node
// Pacing check for the hill portfolio, run locally against a built site.
// Per scenario it measures: rAF intervals (p50/p95/max, count over 25 ms), WebGL
// submission cadence and draw calls/triangles per canvas, and (Chrome) a
// presentation/dropped-frame trace. It also counts DOM nodes, JS listeners and heap
// across modal cycles, and can run an optional constrained cold-load sample.
//
// Serve the production build on BASE first, for example:
//   npx vite preview --host 127.0.0.1 --port 8787 --strictPort
//
// Usage:
//   node tests/pace.mjs             full session, Chrome, 1440x900 (about 3 minutes)
//   node tests/pace.mjs --quick     short session to check the harness (about 45 s)
//   node tests/pace.mjs --phone     390x844 @2x mobile emulation
//   node tests/pace.mjs --webkit    also run headless WebKit (npx playwright install webkit)
//   node tests/pace.mjs --load      add the constrained cold-load sample (Chrome only)
//   node tests/pace.mjs --load-only only the cold-load sample
//   node tests/pace.mjs --no-trace  skip the Chrome trace (less overhead)
//   node tests/pace.mjs --runs=3    repeat the session with fresh contexts, print medians
// Env equivalents: QUICK=1 PHONE=1 WEBKIT=1 LOAD=1 ONLY_LOAD=1 TRACE=0 RUNS=3
//                  BASE=http://127.0.0.1:8787 OUT=<folder>
// Reports: planning/launch/qa/pace-<engine>-<desktop|phone>-<full|quick>-<stamp>.json
//
// Safety: BASE must be loopback (127.0.0.1, localhost or [::1]). Only same-origin GET and
// HEAD requests are allowed. Everything else (POST, cross-origin, WebSocket) is aborted,
// so the run never writes to a public service and never calls an AI endpoint.

import { chromium, webkit } from 'playwright-core'
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { arch, cpus, platform, release } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const execFileP = promisify(execFile)
import { residents } from '../src/guys/kit.mjs'
const ROOT = fileURLToPath(new URL('../', import.meta.url))
const REPORT_DIR = process.env.OUT ? resolve(process.env.OUT) : join(ROOT, 'planning/launch/qa')
const DEFAULT_BASE = 'http://127.0.0.1:8787'
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]'])
const TRACE_CAP = 400_000
const TRACE_CATEGORIES =
  'blink.user_timing,disabled-by-default-devtools.timeline.frame,devtools.timeline'
const TRACE_METHOD =
  'Chrome DevTools AnimationFrame::Presentation and DroppedFrame events, streamed into a capped buffer. Partial updates are counted as dropped. Headless, not a physical display.'
const LEAK = { domNodes: 2, listeners: 2, heapMB: 5 }
const GRASS = { x: 0.5, y: 0.82 } // fraction of the hero canvas, lower hill grass
const SEL = {
  hero: '#art.live canvas',
  heroFrame: '#art',
  role: 'button.occupation',
  wind: '#wind',
  guy: '[data-guy=Fashion]',
  dismiss: '.dismiss',

  meadowReady: '#contact .clearing.live',
  meadow: '#contact .clearing canvas#border',
  studioLink: "[data-experiment='studio']",
  studioCanvas: '.studio canvas[data-ready]',
}
const KNOWN = new Set([
  '--quick',
  '--phone',
  '--hill-only',
  '--webkit',
  '--load',
  '--load-only',
  '--no-trace',
  '--help',
  '-h',
])
const USAGE = `Usage: node tests/pace.mjs [options]

Options (each also works as env=1, see below):
  --quick         short session (about 45 s): 6 s hold, short sweeps, fewer cycles
  --phone         390x844 @2x with mobile emulation (desktop GPU, mouse input)
  --hill-only     measure the residents at rest, playing and during pickup
  --webkit        also run headless WebKit (install once: npx playwright install webkit)
  --load          add the constrained cold-load sample (Chrome only)
  --load-only     run only the cold-load sample
  --no-trace      skip the Chrome presentation/dropped-frame trace
  --runs=N        repeat the session N times (1-10) with fresh contexts; medians printed

Env: QUICK PHONE WEBKIT LOAD ONLY_LOAD (=1), TRACE (=0), RUNS (=N),
     BASE (default ${DEFAULT_BASE}, loopback only), OUT (report folder).

Before running, serve the production build on BASE, for example:
  npx vite preview --host 127.0.0.1 --port 8787 --strictPort

Exit codes: 0 clean, 1 a scenario, check or page error failed (or the server did not
answer), 2 bad options or a non-loopback BASE.
`

class Missing extends Error {}
class ConfigError extends Error {}

const sleep = (ms) => new Promise((resolveSleep) => setTimeout(resolveSleep, ms))
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n))
const round = (x, digits = 2) => (x == null || Number.isNaN(x) ? null : +x.toFixed(digits))
const clip = (text, n = 200) => String(text).split('\n')[0].slice(0, n)
const median = (xs) => {
  const v = xs.filter((x) => typeof x === 'number').sort((a, b) => a - b)
  return v.length ? v[Math.floor(v.length / 2)] : null
}

// ---- argv and env ----------------------------------------------------------------

const argv = process.argv.slice(2)
if (argv.includes('--help') || argv.includes('-h')) {
  console.log(USAGE)
  process.exit(0)
}
const unknown = argv.filter((a) => !KNOWN.has(a) && !a.startsWith('--runs='))
if (unknown.length) {
  console.error(`pace: unknown option ${unknown.join(' ')}. Run node tests/pace.mjs --help.`)
  process.exit(2)
}
const on = (flag, env) => argv.includes(flag) || process.env[env] === '1'
const QUICK = on('--quick', 'QUICK')
const PHONE = on('--phone', 'PHONE')
const HILL_ONLY = argv.includes('--hill-only')
const WEBKIT = on('--webkit', 'WEBKIT')
const LOAD_ONLY = on('--load-only', 'ONLY_LOAD')
const LOAD = LOAD_ONLY || on('--load', 'LOAD')
const TRACE = !argv.includes('--no-trace') && process.env.TRACE !== '0'
const RUNS = clamp(
  Number(argv.find((a) => a.startsWith('--runs='))?.slice(7) ?? process.env.RUNS ?? 1) || 1,
  1,
  10,
)

// Quick mode shortens everything, including the hold. Only the full run meets the
// >= 61 s stationary-pointer requirement.
const T = QUICK
  ? {
      idle: 1500,
      hold: 6000,
      brush: 3000,
      roleClicks: 12,
      guyCycles: 1,
      studio: 2500,
      modalCycles: 4,
      settle: 300,
      offscreen: 1200,
      meadowBrush: 3000,
      windMs: 1000,
    }
  : {
      idle: 3000,
      hold: 61000,
      brush: 10000,
      roleClicks: 40,
      guyCycles: 3,
      studio: 8000,
      modalCycles: 20,
      settle: 300,
      offscreen: 1500,
      meadowBrush: 8000,
      windMs: 1500,
    }

const LIMITATIONS = [
  'Headless Chrome/WebKit on this machine: not a physical display, phone, or vsync-locked result.',
  'Phone mode is device emulation (viewport, DPR, touch flags) with mouse input, on a desktop GPU and CPU.',
  'rAF gaps count only frames the page requests. A page with nothing to animate shows large gaps by design.',
  'Draw calls come from WebGL draw arguments; triangles are estimated from counts. Shader and GPU cost are not measured.',
  'The trace adds overhead. Compare against --no-trace before trusting absolute numbers.',
  'The hill uses a local fixture. Scattering seeds is local. All writes and cross-origin requests are aborted.',
  'The grass point, brush paths and click points are fixed fractions of each canvas, not checked against the hill geometry.',
  'Leak checks use forced GC plus CDP counters over a few dozen cycles. That is a signal, not proof. Chrome only.',
  'WebKit has no CDP, so there are no trace, heap, listener or network numbers.',
  'Cold-load sample: Chrome network emulation (4 Mbit/s, 80 ms latency), 4x CPU, cache off. Bytes are the wire bytes Chrome reports. "First resident" is the first [data-guy] node inserted, a proxy for readiness.',
]

// ---- in-page instrumentation (serialized into the page; must be self-contained) --

function instrument() {
  const BINS = 8001 // 0.25 ms steps up to 2 s, last bin is overflow
  const hist = () => ({ bins: new Uint32Array(BINS), n: 0, over: 0, max: 0 })
  const add = (h, ms) => {
    h.n++
    if (ms > 25) h.over++
    if (ms > h.max) h.max = ms
    h.bins[Math.min(BINS - 1, Math.round(ms * 4))]++
  }
  const quantile = (bins, n, p, value) => {
    if (!n) return null
    const want = Math.ceil(n * p)
    let seen = 0
    for (let i = 0; i < bins.length; i++) {
      seen += bins[i]
      if (seen >= want) return value(i)
    }
    return null
  }
  const r2 = (x) => Math.round(x * 100) / 100
  const summary = (h) => ({
    n: h.n,
    p50: quantile(h.bins, h.n, 0.5, (i) => i / 4),
    p95: quantile(h.bins, h.n, 0.95, (i) => i / 4),
    max: r2(h.max),
    over25: h.over,
  })
  const labelCache = new WeakMap()
  const labelOf = (canvas) => {
    let label = labelCache.get(canvas)
    if (label === undefined) {
      label =
        typeof canvas.closest !== 'function'
          ? 'offscreen'
          : canvas.closest('#art')
            ? 'art'
            : canvas.closest('.studio')
              ? 'studio'
              : canvas.id || 'canvas'
      labelCache.set(canvas, label)
    }
    return label
  }
  const newLabel = () => ({
    submits: 0,
    hist: hist(),
    draws: new Uint32Array(513),
    drawsTotal: 0,
    drawsMax: 0,
    tris: 0,
    trisMax: 0,
    last: null,
  })
  const P = (window.__pace = { S: null, frame: null })

  const record = (S, time, cpu, frame) => {
    S.callbacks++
    S.cpuSum += cpu
    if (cpu > S.cpuMax) S.cpuMax = cpu
    if (S.last === null || time > S.last) {
      if (S.last !== null) add(S.raf, time - S.last)
      S.last = time
      S.frames++
    }
    for (const [label, f] of frame) {
      const L = (S.labels[label] ??= newLabel())
      L.submits++
      L.drawsTotal += f.calls
      L.draws[Math.min(512, f.calls)]++
      if (f.calls > L.drawsMax) L.drawsMax = f.calls
      L.tris += f.tris
      if (f.tris > L.trisMax) L.trisMax = f.tris
      if (L.last === null || time > L.last) {
        if (L.last !== null) add(L.hist, time - L.last)
        L.last = time
      }
    }
  }

  // Draw counting, same approach as lab/measure.mjs: per rAF callback, per canvas.
  const TRIANGLES = 4
  const STRIP = 5
  const FAN = 6
  for (const proto of [
    window.WebGL2RenderingContext?.prototype,
    window.WebGLRenderingContext?.prototype,
  ]) {
    if (!proto) continue
    for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
      const original = proto[name]
      if (typeof original !== 'function') continue
      const indexed = name.startsWith('drawElements')
      const instanced = name.endsWith('Instanced')
      proto[name] = function (...args) {
        if (P.S) {
          const label = labelOf(this.canvas)
          const count = args[indexed ? 1 : 2] || 0
          const instances = instanced ? args[args.length - 1] || 1 : 1
          const mode = args[0]
          const perInstance =
            mode === TRIANGLES ? count / 3 : mode === STRIP || mode === FAN ? Math.max(0, count - 2) : 0
          const tris = perInstance * instances
          if (P.frame) {
            let f = P.frame.get(label)
            if (!f) P.frame.set(label, (f = { calls: 0, tris: 0 }))
            f.calls++
            f.tris += tris
          } else {
            P.S.outside[label] = (P.S.outside[label] ?? 0) + 1
          }
        }
        return original.apply(this, args)
      }
    }
  }

  const raf = window.requestAnimationFrame.bind(window)
  window.requestAnimationFrame = (callback) =>
    raf((time) => {
      const frame = (P.frame = new Map())
      const t0 = performance.now()
      try {
        callback(time)
      } finally {
        P.frame = null
        if (P.S) record(P.S, time, performance.now() - t0, frame)
      }
    })

  P.begin = (name) => {
    P.S = {
      name,
      t0: performance.now(),
      callbacks: 0,
      frames: 0,
      last: null,
      raf: hist(),
      cpuSum: 0,
      cpuMax: 0,
      labels: {},
      outside: {},
    }
  }
  P.end = () => {
    const S = P.S
    P.S = null
    if (!S) return null
    const seconds = (performance.now() - S.t0) / 1000
    const labels = {}
    for (const [key, L] of Object.entries(S.labels)) {
      labels[key] = {
        submits: L.submits,
        submitHz: r2(L.submits / seconds),
        interval: summary(L.hist),
        draws: {
          p50: quantile(L.draws, L.submits, 0.5, (i) => i),
          mean: r2(L.drawsTotal / L.submits),
          max: L.drawsMax,
        },
        trianglesMean: Math.round(L.tris / L.submits),
        trianglesMax: Math.round(L.trisMax),
      }
    }
    return {
      seconds: r2(seconds),
      frames: S.frames,
      rafHz: r2(S.frames / seconds),
      rafInterval: summary(S.raf),
      cpuMeanMs: S.callbacks ? r2(S.cpuSum / S.callbacks) : null,
      cpuMaxMs: r2(S.cpuMax),
      labels,
      outsideFrameDraws: S.outside,
    }
  }
}

// Load-sample clock: runs before page scripts. Timestamps are performance.now() values.
function loadClock() {
  const clock = (window.__load = {})
  const mark = (key) => {
    if (clock[key] === undefined) clock[key] = performance.now()
  }
  new MutationObserver(() => {
    if (document.querySelector('#art.live')) mark('heroLive')
    if (document.querySelector('[data-guy]')) mark('firstResident')
  }).observe(document, { subtree: true, childList: true, attributes: true })
  const supported = PerformanceObserver.supportedEntryTypes ?? []
  if (supported.includes('layout-shift')) {
    clock.cls = 0
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) if (!e.hadRecentInput) clock.cls += e.value
    }).observe({ type: 'layout-shift', buffered: true })
  }
  if (supported.includes('largest-contentful-paint')) {
    new PerformanceObserver((list) => {
      clock.lcp = list.getEntries().at(-1).startTime
    }).observe({ type: 'largest-contentful-paint', buffered: true })
  }
}

// ---- Node side: browser setup, guards and helpers --------------------------------

function loopbackOrigin(raw) {
  let url
  try {
    url = new URL(raw)
  } catch {
    throw new ConfigError(`BASE is not a URL: ${raw}`)
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new ConfigError(`BASE must be http or https: ${raw}`)
  }
  if (url.username || url.password) throw new ConfigError('BASE must not contain credentials.')
  if (!LOOPBACK.has(url.hostname)) {
    throw new ConfigError(
      `Refusing BASE host "${url.hostname}". Measurements are loopback-only (127.0.0.1, localhost, [::1]).`,
    )
  }
  return url.origin
}

async function preflight(origin) {
  const res = await fetch(new URL('/', origin), {
    redirect: 'manual',
    signal: AbortSignal.timeout(5000),
  }).catch((err) => {
    throw new Error(
      `nothing answered at ${origin} (${clip(err.cause?.code ?? err.message)}). Serve the production build there first.`,
    )
  })
  const body = Buffer.from(await res.arrayBuffer())
  if (res.status >= 400) throw new Error(`${origin}/ answered HTTP ${res.status}`)
  return {
    status: res.status,
    bytes: body.length,
    sha256: createHash('sha256').update(body).digest('hex').slice(0, 16),
  }
}

async function environment() {
  const git = (...args) =>
    execFileP('git', ['-C', ROOT, ...args], { timeout: 5000 }).then(
      (r) => r.stdout.trim(),
      () => null,
    )
  // --no-optional-locks keeps status read-only (no index refresh).
  const [commit, status] = await Promise.all([
    git('rev-parse', '--short', 'HEAD'),
    git('--no-optional-locks', 'status', '--porcelain'),
  ])
  const pkg = await readFile(
    new URL('../node_modules/playwright-core/package.json', import.meta.url),
    'utf8',
  )
    .then((text) => JSON.parse(text).version)
    .catch(() => null)
  return {
    node: process.version,
    platform: `${platform()} ${release()} ${arch()}`,
    cpu: cpus()[0]?.model ?? null,
    cpuCount: cpus().length,
    playwrightCore: pkg,
    commit,
    dirtyFiles: status == null ? null : status ? status.split('\n').length : 0,
  }
}

function contextOptions() {
  return {
    viewport: PHONE ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    deviceScaleFactor: PHONE ? 2 : 1,
    isMobile: PHONE,
    hasTouch: PHONE,
    colorScheme: 'light',
    reducedMotion: 'no-preference',
    locale: 'en-US',
    serviceWorkers: 'block',
    acceptDownloads: false,
  }
}

async function launch(engine) {
  if (engine === 'webkit') return webkit.launch({ headless: true })
  try {
    return await chromium.launch({
      channel: 'chrome',
      args: ['--enable-gpu', '--enable-unsafe-swiftshader'],
    })
  } catch (err) {
    throw new Error(`could not start Google Chrome (channel "chrome"): ${clip(err.message)}`)
  }
}

async function guardContext(context, origin, guard) {
  await context.route('**/*', (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (url.protocol === 'blob:' || url.protocol === 'data:') return route.continue()
    if (url.origin === origin && ['GET', 'HEAD'].includes(request.method())) return route.continue()
    guard.blocked++
    if (guard.sample.length < 8) guard.sample.push(`${request.method()} ${url.host}${url.pathname}`)
    return route.abort('blockedbyclient')
  })
  if (typeof context.routeWebSocket === 'function') {
    await context.routeWebSocket(/.*/, (socket) => {
      guard.blocked++
      socket.close()
    })
  }
}

async function readGpu(page) {
  const info = await page.evaluate(() => {
    const canvas = document.querySelector('#art canvas')
    const gl = canvas?.getContext('webgl2') ?? canvas?.getContext('webgl')
    if (!gl) return null
    const dbg = gl.getExtension('WEBGL_debug_renderer_info')
    return {
      renderer: String(gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER)),
      version: String(gl.getParameter(gl.VERSION)),
    }
  })
  return info && { ...info, software: /swiftshader|software|llvmpipe/i.test(info.renderer) }
}

async function need(page, selector, timeout = 15000) {
  const locator = page.locator(selector).first()
  try {
    await locator.waitFor({ state: 'visible', timeout })
  } catch {
    throw new Missing(`no visible ${selector} within ${timeout / 1000}s`)
  }
  return locator
}

async function boxOf(page, selector) {
  const box = await (await need(page, selector)).boundingBox()
  if (!box) throw new Missing(`${selector} has no box`)
  return box
}

// Real pointer moves along one left-right-left sweep, at about a 125 Hz mouse cadence.
async function sweep(page, box, { ms, yFrac, centerX = 0.5, xSpan = 0.414 }) {
  const t0 = performance.now()
  let moves = 0
  for (;;) {
    const u = (performance.now() - t0) / ms
    if (u >= 1) break
    await page.mouse.move(
      box.x + box.width * (centerX - xSpan * Math.cos(u * 2 * Math.PI)),
      box.y + box.height * yFrac,
    )
    moves++
    await sleep(8)
  }
  return moves
}

async function openStudio(page) {
  await (await need(page, SEL.studioLink)).click()
  await need(page, SEL.studioCanvas)
}

async function closeStudio(page) {
  const close = page.locator('dialog[open]').getByRole('button', { name: /close/i }).first()
  if ((await close.count()) === 0) throw new Missing('no Close button in the open studio dialog')
  await close.click({ timeout: 10000 })
  await page.locator(SEL.studioCanvas).first().waitFor({ state: 'hidden', timeout: 10000 })
}

// Run one named scenario: mark the trace, start page-side stats, run fn, stop stats.
async function record(ctx, name, fn) {
  const { page, out } = ctx
  const entry = { name, status: 'ok', message: null, result: null, stats: null }
  await page.evaluate((n) => {
    performance.mark('stage-' + n)
    window.__pace.begin(n)
  }, name)
  try {
    entry.result = (await fn()) ?? null
  } catch (err) {
    entry.status = err instanceof Missing ? 'missing' : 'error'
    entry.message = clip(err.message)
  }
  entry.stats = await page.evaluate(() => window.__pace.end()).catch(() => null)
  out.scenarios.push(entry)
  return entry
}

async function snapshot(ctx, at) {
  const { page, cdp } = ctx
  const row = {
    at,
    domNodes: await page.evaluate(() => document.getElementsByTagName('*').length),
  }
  if (cdp) {
    await cdp.send('HeapProfiler.collectGarbage').catch(() => {})
    const { metrics } = await cdp.send('Performance.getMetrics')
    const m = Object.fromEntries(metrics.map((x) => [x.name, x.value]))
    row.jsListeners = m.JSEventListeners ?? null
    row.jsHeapMB = m.JSHeapUsedSize ? round(m.JSHeapUsedSize / 2 ** 20) : null
    row.cdpNodes = m.Nodes ?? null
  }
  return row
}

function leakVerdict(rows) {
  const base = rows.find((r) => r.at === 'modal-baseline')
  const last = rows.filter((r) => /^modal-\d+$/.test(r.at)).at(-1)
  if (!base || !last) return { verdict: 'not measured' }
  const delta = {
    domNodes: last.domNodes - base.domNodes,
    jsListeners:
      last.jsListeners == null || base.jsListeners == null ? null : last.jsListeners - base.jsListeners,
    jsHeapMB:
      last.jsHeapMB == null || base.jsHeapMB == null ? null : round(last.jsHeapMB - base.jsHeapMB),
  }
  const stable =
    Math.abs(delta.domNodes) <= LEAK.domNodes &&
    Math.abs(delta.jsListeners ?? 0) <= LEAK.listeners &&
    (delta.jsHeapMB ?? 0) <= LEAK.heapMB
  return { verdict: stable ? 'stable' : 'check', cycles: Number(last.at.slice(6)), delta }
}

// ---- Chrome presentation / dropped-frame trace (bounded buffer) ------------------

function createTrace(cdp) {
  const ts = new Float64Array(TRACE_CAP)
  const kind = new Uint8Array(TRACE_CAP) // 1 presentation, 2 dropped, 3 dropped partial
  const marks = []
  let n = 0
  let truncated = false
  let dataLoss = false

  cdp.on('Tracing.dataCollected', ({ value }) => {
    for (const e of value) {
      if (e.name.startsWith('stage-')) {
        marks.push({ name: e.name.slice(6), ts: e.ts })
        continue
      }
      const k =
        e.name === 'AnimationFrame::Presentation'
          ? 1
          : e.name === 'DroppedFrame'
            ? e.args?.hasPartialUpdate
              ? 3
              : 2
            : 0
      if (!k) continue
      if (n === TRACE_CAP) {
        truncated = true
        continue
      }
      ts[n] = e.ts
      kind[n] = k
      n++
    }
  })

  function summarize() {
    const presentations = []
    const dropped = []
    for (let i = 0; i < n; i++) {
      if (kind[i] === 1) presentations.push(ts[i])
      else dropped.push({ t: ts[i], partial: kind[i] === 3 })
    }
    presentations.sort((a, b) => a - b)
    const pct = (sorted, p) =>
      sorted.length
        ? round(sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] ?? 0)
        : null
    const phases = []
    for (let i = 0; i + 1 < marks.length; i++) {
      const from = marks[i].ts
      const to = marks[i + 1].ts
      const times = presentations.filter((t) => t >= from && t < to)
      const gaps = []
      for (let j = 1; j < times.length; j++) gaps.push((times[j] - times[j - 1]) / 1000)
      gaps.sort((a, b) => a - b)
      const drops = dropped.filter((d) => d.t >= from && d.t < to)
      phases.push({
        phase: marks[i].name,
        durationMs: round((to - from) / 1000),
        presentations: times.length,
        fps: times.length > 1 ? round((1e6 * (times.length - 1)) / (times.at(-1) - times[0])) : null,
        p50Ms: pct(gaps, 0.5),
        p95Ms: pct(gaps, 0.95),
        maxMs: gaps.length ? round(gaps.at(-1)) : null,
        over25: gaps.filter((g) => g > 25).length,
        dropped: drops.length,
        partial: drops.filter((d) => d.partial).length,
      })
    }
    return { available: presentations.length > 0, method: TRACE_METHOD, truncated, dataLoss, phases }
  }

  return {
    start: () =>
      cdp.send('Tracing.start', {
        categories: TRACE_CATEGORIES,
        transferMode: 'ReportEvents',
      }),
    async stop() {
      const done = new Promise((resolveDone) => cdp.once('Tracing.tracingComplete', resolveDone))
      await cdp.send('Tracing.end')
      const info = await Promise.race([done, sleep(15000).then(() => null)])
      dataLoss = Boolean(info?.dataLossOccurred)
      return summarize()
    },
  }
}

// ---- scenarios ------------------------------------------------------------------

async function runScenarios(ctx) {
  const { page, out } = ctx
  const rec = (name, fn) => record(ctx, name, fn)

  out.leaks.push(await snapshot(ctx, 'home'))

  // Measure a full quiet minute before bringing the pointer onto the hill.
  await rec('home-idle', () => sleep(HILL_ONLY && !QUICK ? T.hold : T.idle))

  await rec('grass-stationary', async () => {
    const hero = await boxOf(page, SEL.hero)
    await page.mouse.move(hero.x + hero.width * GRASS.x, hero.y + hero.height * GRASS.y)
    await sleep(T.hold)
    return { holdMs: T.hold }
  })

  await rec('meadow-play', async () => {
    const start = Date.now()
    const sequence = ['ball','music','bench','ball','music','ball']
    let taps = 0
    while (Date.now()-start < T.hold) {
      const prop=sequence[taps++ % sequence.length]
      await page.locator('[data-prop='+prop+']').press('Enter')
      const hero = await boxOf(page, SEL.hero)
      await sweep(page, hero, {ms:2250, yFrac:ctx.narrow?.94:.87})
    }
    return { taps }
  })
  await rec('pickup-and-drop', async () => {
    const count = QUICK ? 2 : 5
    for (let i = 0; i < count; i++) {
      const b = await boxOf(page, SEL.guy)
      await page.mouse.move(b.x + b.width * 0.47, b.y + b.height * 0.32)
      await page.mouse.down()
      await sleep(245)
      const x = Math.min(page.viewportSize().width * 0.4, b.x + b.width * (i % 2 ? -0.3 : 1.45))
      await page.mouse.move(x, b.y - b.height * 1.48, { steps: 22 })
      await sleep(290)
      await page.mouse.up()
      await sleep(2580)
    }
    return { drops: count }
  })

  if (HILL_ONLY) {
    await page.evaluate(() => performance.mark('stage-end'))
    out.checks = computeChecks(out)
    return
  }

  await rec('grass-brush', async () => {
    const hero = await boxOf(page, SEL.hero)
    return { moves: await sweep(page, hero, { ms: T.brush, yFrac: ctx.narrow ? 0.94 : 0.87 }) }
  })

  await rec('role-activations', async () => {
    await need(page, SEL.role)
    await page.waitForFunction(
      (s) => {
        const b = document.querySelector(s)
        return !!b && !b.disabled
      },
      SEL.role,
      { timeout: 20000 },
    )
    const box = await boxOf(page, SEL.role)
    const x = box.x + box.width * 0.45
    const y = box.y + box.height * 0.5
    for (let i = 0; i < T.roleClicks; i++) {
      await page.mouse.click(x, y)
      await sleep(145)
    }
    return { clicks: T.roleClicks }
  })

  await rec('role-heavy', async () => {
    await sleep(T.idle)
    return {
      dataFlowers: await page.evaluate(
        () => document.querySelector('[data-flowers]')?.dataset.flowers ?? null,
      ),
    }
  })

  await rec('guy-fashion', async () => {
    for (let i = 0; i < T.guyCycles; i++) {
      await (await need(page, SEL.guy)).click()
      const dismiss = await need(page, SEL.dismiss)
      await sleep(1200)
      await dismiss.click()
      await sleep(400)
    }
    return { cycles: T.guyCycles }
  })

  await rec('studio-enter', async () => {
    // Web Animations run on the compositor, and Studio only redraws when
    // dirty. Sample frame opportunities independently during this transition.
    await page.evaluate(() => {
      const timing = (window.__entry = { previous: null, gaps: [], start: performance.now() })
      const tick = (t) => {
        if (timing.previous !== null) timing.gaps.push(t - timing.previous)
        timing.previous = t
        timing.frame = requestAnimationFrame(tick)
      }
      timing.frame = requestAnimationFrame(tick)
    })
    try {
      await openStudio(page)
      await page.waitForSelector('.studio canvas[data-ready]')
      const readyMs = await page.evaluate(() => performance.now() - window.__entry.start)
      await sleep(T.settle)
      const gaps = await page.evaluate(() => window.__entry.gaps)
      return {
        readyMs: round(readyMs),
        maxGapMs: round(Math.max(0, ...gaps)),
        over25: gaps.filter((t) => t > 25).length,
      }
    } finally {
      await page.evaluate(() => {
        cancelAnimationFrame(window.__entry.frame)
        delete window.__entry
      })
    }
  })
  await rec('studio-drag', async () => {
    const canvas = await boxOf(page, SEL.studioCanvas)
    await page.mouse.move(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2)
    await page.mouse.down()
    const moves = await sweep(page, canvas, { ms: T.studio, yFrac: 0.5, xSpan: 0.36 })
    await page.mouse.up()
    return { moves }
  })

  // The turntable deliberately goes idle between edits. Observe browser
  // frame opportunities separately from how often the model needs repainting.
  const picker = (name, task) =>
    rec(name, async () => {
      await page.evaluate(() => {
        const probe = (window.__picker = { gaps: [] })
        function tick(t) {
          if (probe.previous) probe.gaps.push(t - probe.previous)
          probe.previous = t
          probe.frame = requestAnimationFrame(tick)
        }
        probe.frame = requestAnimationFrame(tick)
      })
      let result
      let gaps
      try {
        result = await task()
      } finally {
        gaps = await page.evaluate(() => {
          cancelAnimationFrame(window.__picker.frame)
          const samples = window.__picker.gaps
          delete window.__picker
          return samples
        })
      }
      return {
        ...result,
        observedFrames: gaps.length,
        maxGapMs: round(Math.max(0, ...gaps)),
        over25: gaps.filter((t) => t > 25).length,
      }
    })
  await picker('studio-tabs', async () => {
    await page.locator('[data-create=manual]').click()
    const tabs = [
      'body',
      'hair',
      'head',
      'eyes',
      'mouth',
      'tops',
      'bottoms',
      'shoes',
      'accessories',
      'pose',
    ]
    for (const key of tabs) {
      await page.locator('[data-tab="' + key + '"]').click()
      await sleep(155)
    }
    return { tabs: tabs.length }
  })
  await picker('studio-parts', async () => {
    let changes = 0
    for (const [tab, part] of [
      ['body', 'head'],
      ['tops', 'outfit'],
      ['hair', 'style'],
      ['bottoms', 'bottoms'],
      ['shoes', 'shoes'],
    ]) {
      await page.locator('[data-tab="' + tab + '"]').click()
      const items = page.locator('.tiles button[data-part="' + part + '"]')
      const count = await items.count()
      for (let j = 0; j < count; j++) {
        await items.nth(j).click()
        changes++
        await sleep(83)
      }
    }
    return { changes }
  })
  await rec('studio-exit', () => closeStudio(page))

  await rec('studio-closed', async () => {
    await sleep(T.offscreen)
    return { dialogsOpen: await page.evaluate(() => document.querySelectorAll('dialog[open]').length) }
  })

  await rec('modal-cycles', async () => {
    const historyStart = await page.evaluate(() => history.length)
    const cycles = []
    for (let i = 0; i <= T.modalCycles; i++) {
      const t0 = performance.now()
      // Keep locator handles out of Chrome’s console roots during heap sampling.
      await page.evaluate((s) => document.querySelector(s).click(), SEL.studioLink)
      await page.waitForFunction(() => !!document.querySelector('.studio canvas[data-ready]'))
      const openMs = performance.now() - t0
      await sleep(T.settle)
      const t1 = performance.now()
      await page.keyboard.press('Escape')
      await page.waitForFunction(() => !document.querySelector('.studio'))
      const closeMs = performance.now() - t1
      // Let browser teardown events (including WebGL context loss) run before GC.
      await page.evaluate(
        () =>
          new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
      )
      if (i === 0) {
        // The first cycle is a warm-up. Its snapshot is the leak baseline.
        out.leaks.push(await snapshot(ctx, 'modal-baseline'))
        continue
      }
      const route = await page.evaluate(() => location.hash || location.pathname)
      cycles.push({ n: i, openMs: round(openMs, 1), closeMs: round(closeMs, 1), route })
      out.leaks.push(await snapshot(ctx, `modal-${i}`))
    }
    return {
      cycles,
      historyEntriesAdded: (await page.evaluate(() => history.length)) - historyStart,
      routes: [...new Set(cycles.map((c) => c.route))],
    }
  })

  await rec('contact-enter', async () => {
    await page.evaluate(() => document.querySelector('#contact').scrollIntoView({ behavior: 'instant' }))
    await page.waitForSelector(SEL.meadowReady, { timeout: 30000 })
    await sleep(1000)
  })

  await rec('contact-art-offscreen', async () => {
    const heroOffscreen = await page.evaluate((s) => {
      const r = document.querySelector(s)?.getBoundingClientRect()
      return r ? r.bottom <= 0 || r.top >= innerHeight : null
    }, SEL.heroFrame)
    await sleep(T.offscreen)
    return { heroOffscreen }
  })

  await rec('contact-idle', () => sleep(T.idle))

  await rec('contact-brush', async () => {
    const meadow = await boxOf(page, SEL.meadow)
    await page.mouse.move(meadow.x + meadow.width * 0.08, meadow.y + meadow.height * 0.81)
    await page.mouse.down()
    const moves = await sweep(page, meadow, { ms: T.meadowBrush, yFrac: 0.8, xSpan: 0.42 })
    await page.mouse.up()
    return { moves }
  })

  await rec('wind-paused', async () => {
    const wind = await need(page, SEL.wind)
    const before = await wind.getAttribute('aria-pressed')
    await wind.click()
    await sleep(T.windMs)
    return { before, after: await wind.getAttribute('aria-pressed') }
  })

  out.leaks.push(await snapshot(ctx, 'contact'))
  await page.evaluate(() => performance.mark('stage-end'))
  out.checks = computeChecks(out)
}

function computeChecks(out) {
  const find = (name) => out.scenarios.find((s) => s.name === name)
  const submits = (s, label) => s?.stats?.labels?.[label]?.submits ?? 0
  const outside = (s, label) => s?.stats?.outsideFrameDraws?.[label] ?? 0
  const home = find('home-idle')
  const drag = find('studio-drag')
  const closed = find('studio-closed')
  const off = find('contact-art-offscreen')
  let heroSuspended = 'not measured'
  if (off?.result?.heroOffscreen === true && off.stats) {
    heroSuspended = submits(off, 'art') === 0 && outside(off, 'art') === 0
  } else if (off?.result?.heroOffscreen === false) {
    heroSuspended = 'n/a: hero still on screen at contact'
  }
  return {
    heroAnimatesAtHome: home?.stats ? submits(home, 'art') > 0 : 'not measured',
    studioRendersWhileOpen: drag?.stats ? submits(drag, 'studio') > 0 : 'not measured',
    studioSuspendedWhenClosed: closed?.stats
      ? submits(closed, 'studio') === 0 && outside(closed, 'studio') === 0
      : 'not measured',
    heroSuspendedWhenOffscreen: heroSuspended,
  }
}

// ---- one session (one browser context) ------------------------------------------

async function session(browser, engine, origin, index) {
  const guard = { blocked: 0, sample: [], main: null }
  const context = await browser.newContext(contextOptions())
  const out = {
    run: index + 1,
    engine,
    gpu: null,
    scenarios: [],
    leaks: [],
    leakVerdict: null,
    checks: {},
    trace: null,
    errors: [],
    consoleErrors: 0,
    blocked: null,
    fatal: null,
  }
  let trace = null
  let tracing = false
  try {
    await guardContext(context, origin, guard)
    await context.addInitScript(instrument)
    if (process.env.FULL !== '0') {
      out.fixture = 'Three simulated visitors'
      await context.route(origin + '/api/hill', (req) => {
        const now = Date.now()
        const guests = ['Yuzu','Boh Boh','Muay Thai'].map((name, i) => ({
          id: 'guest-' + i,
          mine: false,
          recipe: { ...residents[name], name:['Pip','Miso','Nori'][i] },
          expires: now + 7_200_000,
        }))
        return req.request().method() === 'GET'
          ? req.fulfill({
              json: { guests, cap: 3, ttl: 86400000, now, next: guests[0].expires, providers: [] },
            })
          : req.abort()
      })
    }
    context.on('page', (p) => {
      if (guard.main && p !== guard.main) p.close().catch(() => {})
    })
    const page = await context.newPage()
    guard.main = page
    page.on('pageerror', (e) => {
      if (out.errors.length < 20) out.errors.push(clip(e.message))
    })
    page.on('console', (m) => {
      if (m.type() === 'error') out.consoleErrors++
    })
    page.on('crash', () => out.errors.push('page crashed'))

    const cdp = engine === 'chromium' ? await context.newCDPSession(page) : null
    if (cdp) await cdp.send('Performance.enable')
    await page.goto(new URL('/', origin).href, { waitUntil: 'load', timeout: 60000 })
    await page.waitForSelector(SEL.hero, { timeout: 60000 })
    // The hill is interactive while the resident code is still in flight.
    // Exclude that lighter scene from full-cast frame measurements.
    if (out.fixture) {
      await page.waitForFunction(() => document.querySelectorAll('[data-guy="Guest"]').length === 3, null, { timeout: 60000 })
    }
    out.residentCount = await page.locator('[data-guy]').count()
    await page.evaluate(() => document.fonts.ready)
    await sleep(1500)
    out.gpu = await readGpu(page)
    if (cdp && TRACE) {
      trace = createTrace(cdp)
      await trace.start()
      tracing = true
    }
    const narrow = (page.viewportSize()?.width ?? 1440) < 700
    await runScenarios({ page, out, narrow, cdp })
  } catch (err) {
    out.fatal = clip(err.message)
  } finally {
    if (tracing) out.trace = await trace.stop().catch(() => null)
    out.leakVerdict = leakVerdict(out.leaks)
    out.blocked = { count: guard.blocked, sample: guard.sample }
    await context.close().catch(() => {})
  }
  return out
}

// ---- constrained cold-load sample (Chrome only) ----------------------------------

async function loadSample(origin) {
  const browser = await launch('chromium')
  const guard = { blocked: 0, sample: [], main: null }
  const context = await browser.newContext(contextOptions())
  try {
    await guardContext(context, origin, guard)
    await context.addInitScript(instrument)
    await context.addInitScript(loadClock)
    const page = await context.newPage()
    guard.main = page
    const cdp = await context.newCDPSession(page)
    const network = { requests: 0, transferredBytes: 0, byType: {} }
    const types = new Map()
    cdp.on('Network.requestWillBeSent', (e) => {
      network.requests++
      types.set(e.requestId, e.type ?? 'Other')
    })
    cdp.on('Network.loadingFinished', (e) => {
      const type = types.get(e.requestId) ?? 'Other'
      network.transferredBytes += e.encodedDataLength
      network.byType[type] = (network.byType[type] ?? 0) + e.encodedDataLength
    })
    await cdp.send('Network.enable')
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 80,
      downloadThroughput: 500_000, // 4 Mbit/s
      uploadThroughput: 500_000,
    })
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })

    await page.goto(new URL('/', origin).href, { waitUntil: 'load', timeout: 180000 })
    await page.waitForSelector(SEL.hero, { timeout: 180000 })
    await page.waitForSelector('[data-guy]', { state: 'attached', timeout: 180000 })
    await page.waitForLoadState('networkidle', { timeout: 30000 }).catch(() => {})
    const timing = await page.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0]
      const paint = Object.fromEntries(
        performance.getEntriesByType('paint').map((p) => [p.name, p.startTime]),
      )
      const clock = window.__load ?? {}
      return {
        domContentLoadedMs: nav ? nav.domContentLoadedEventEnd : null,
        loadMs: nav ? nav.loadEventEnd : null,
        firstPaintMs: paint['first-paint'] ?? null,
        firstContentfulPaintMs: paint['first-contentful-paint'] ?? null,
        largestContentfulPaintMs: clock.lcp ?? null,
        layoutShiftTotal: clock.cls ?? null,
        heroLiveMs: clock.heroLive ?? null,
        firstResidentMs: clock.firstResident ?? null,
      }
    })
    await page.evaluate(() => window.__pace.begin('load-idle'))
    await sleep(4000)
    const idle = await page.evaluate(() => window.__pace.end())
    return {
      profile: {
        viewport: PHONE ? '390x844@2' : '1440x900@1',
        latencyMs: 80,
        downloadKbps: 4000,
        cpuRate: 4,
        cache: 'disabled',
      },
      ...Object.fromEntries(
        Object.entries(timing).map(([k, v]) => [k, typeof v === 'number' ? round(v, 3) : v]),
      ),
      transferredBytes: network.transferredBytes,
      transferredKB: round(network.transferredBytes / 1024, 1),
      requests: network.requests,
      bytesByTypeKB: Object.fromEntries(
        Object.entries(network.byType).map(([k, v]) => [k, round(v / 1024, 1)]),
      ),
      blocked: { count: guard.blocked, sample: guard.sample },
      idleAfterLoad: idle,
    }
  } finally {
    await context.close().catch(() => {})
    await browser.close().catch(() => {})
  }
}

// ---- output ---------------------------------------------------------------------

const COLS = [20, 8, 7, 7, 7, 6, 9, 10, 7, 9, 14]
const row = (values) =>
  values
    .map((v, i) => (v == null ? '-' : String(v)).slice(0, COLS[i]).padEnd(COLS[i]))
    .join(' ')
    .trimEnd()
const signed = (v) => (v == null ? 'n/a' : `${v > 0 ? '+' : ''}${v}`)

function printRun(run) {
  const gpu = run.gpu
    ? `${run.gpu.renderer}${run.gpu.software ? '  <- SOFTWARE renderer, not GPU timing' : ''}`
    : 'renderer unknown'
  console.log(`\n${run.engine} run ${run.run} · ${gpu}`)
  if (run.fatal) console.log(`  FATAL: ${run.fatal}`)
  console.log(
    row([
      'scenario',
      'status',
      'rAF p50',
      'p95',
      'max',
      '>25ms',
      'canvas',
      'submit/s',
      'draws',
      'tris avg',
      'trace drop/p95',
    ]),
  )
  for (const s of run.scenarios) {
    const st = s.stats
    const [key, L] =
      Object.entries(st?.labels ?? {}).sort((a, b) => b[1].submits - a[1].submits)[0] ?? []
    const phase = run.trace?.phases.find((p) => p.phase === s.name)
    console.log(
      row([
        s.name,
        s.status,
        st?.rafInterval.p50,
        st?.rafInterval.p95,
        st?.rafInterval.max,
        st?.rafInterval.over25,
        key,
        L?.submitHz,
        L?.draws.p50,
        L?.trianglesMean,
        phase ? `${phase.dropped}/${phase.p95Ms}` : null,
      ]),
    )
    if (s.message) console.log(`    ${s.message}`)
  }
  for (const [k, v] of Object.entries(run.checks)) {
    console.log(`  ${k}: ${v === true ? 'PASS' : v === false ? 'FAIL' : v}`)
  }
  const lv = run.leakVerdict
  if (lv) {
    const d = lv.delta
    console.log(
      `  leaks: ${lv.verdict}${d ? ` (nodes ${signed(d.domNodes)}, listeners ${signed(d.jsListeners)}, heap ${signed(d.jsHeapMB)} MB over ${lv.cycles} cycles)` : ''}`,
    )
  }
  console.log(
    `  blocked requests: ${run.blocked.count}${run.blocked.sample.length ? ` (e.g. ${run.blocked.sample.join('; ')})` : ''}`,
  )
  console.log(`  page errors: ${run.errors.length}, console errors: ${run.consoleErrors}`)
  if (run.trace) {
    console.log(
      `  trace: ${run.trace.available ? 'presentation events captured' : 'NO presentation events'}${run.trace.dataLoss ? ', DATA LOSS' : ''}${run.trace.truncated ? ', TRUNCATED' : ''}`,
    )
  } else {
    console.log('  trace: not available (WebKit, --no-trace, or trace failed)')
  }
}

function printLoad(load) {
  console.log(
    `\ncold-load sample · chromium · ${load.profile.viewport} · cache off · 4 Mbit/s · 80 ms · CPU 4x`,
  )
  console.log(
    `  first paint ${load.firstPaintMs ?? '-'} ms · FCP ${load.firstContentfulPaintMs ?? '-'} ms · LCP ${load.largestContentfulPaintMs ?? '-'} ms · layout shift ${load.layoutShiftTotal ?? '-'}`,
  )
  console.log(
    `  hero live ${load.heroLiveMs ?? '-'} ms · first resident ${load.firstResidentMs ?? '-'} ms · load event ${load.loadMs ?? '-'} ms`,
  )
  console.log(`  transferred ${load.transferredKB} KB in ${load.requests} requests`)
  const idle = load.idleAfterLoad?.rafInterval
  if (idle) {
    console.log(
      `  rAF after load (4 s): p50 ${idle.p50} · p95 ${idle.p95} · max ${idle.max} · over 25 ms ${idle.over25}`,
    )
  }
}

function summarizeAcross(runs) {
  const names = runs[0]?.scenarios.map((s) => s.name) ?? []
  return names.map((name) => {
    const stats = runs.map((r) => r.scenarios.find((s) => s.name === name)?.stats).filter(Boolean)
    return {
      scenario: name,
      runs: stats.length,
      rafP95Median: median(stats.map((s) => s.rafInterval.p95)),
      rafMaxWorst: stats.length ? Math.max(...stats.map((s) => s.rafInterval.max)) : null,
      rafOver25Median: median(stats.map((s) => s.rafInterval.over25)),
    }
  })
}

// ---- main -----------------------------------------------------------------------

async function main() {
  const origin = loopbackOrigin(process.env.BASE || DEFAULT_BASE)
  const server = await preflight(origin)
  const environmentInfo = await environment()
  const engines = LOAD_ONLY ? [] : WEBKIT ? ['chromium', 'webkit'] : ['chromium']
  const runs = []
  for (const engine of engines) {
    const browser = await launch(engine)
    try {
      for (let i = 0; i < RUNS; i++) runs.push(await session(browser, engine, origin, i))
    } finally {
      await browser.close().catch(() => {})
    }
  }
  const load = LOAD ? await loadSample(origin) : null

  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const report = {
    tool: 'tests/pace.mjs',
    generatedAt: new Date().toISOString(),
    base: origin,
    server,
    mode: {
      quick: QUICK,
      phone: PHONE,
      webkit: WEBKIT,
      load: LOAD,
      trace: TRACE,
      runs: RUNS,
      viewport: PHONE ? '390x844@2' : '1440x900@1',
    },
    durations: T,
    environment: environmentInfo,
    limitations: LIMITATIONS,
    runs,
    across: RUNS > 1 ? summarizeAcross(runs) : null,
    load,
  }
  const name = `pace-${engines.length ? engines.join('+') : 'load'}-${PHONE ? 'phone' : 'desktop'}-${QUICK ? 'quick' : 'full'}-${stamp}.json`
  const file = join(REPORT_DIR, name)
  await mkdir(REPORT_DIR, { recursive: true })
  await writeFile(file, JSON.stringify(report, null, 2) + '\n')

  console.log(
    `pace · ${origin} · ${PHONE ? 'phone 390x844@2' : 'desktop 1440x900@1'} · ${QUICK ? 'quick' : 'full'} · server ${server.status} sha ${server.sha256}`,
  )
  for (const run of runs) printRun(run)
  if (report.across) {
    console.log(`\nacross ${RUNS} runs (median of per-run values)`)
    for (const a of report.across) {
      console.log(
        `  ${a.scenario.padEnd(20)} rAF p95 ${a.rafP95Median ?? '-'} ms · worst max ${a.rafMaxWorst ?? '-'} ms · >25 ms ${a.rafOver25Median ?? '-'}`,
      )
    }
  }
  if (load) printLoad(load)

  const failures = []
  for (const r of runs) {
    for (const s of r.scenarios)
      if (s.status !== 'ok') failures.push(`${r.engine} run ${r.run} ${s.name}: ${s.status}`)
    if (r.fatal) failures.push(`${r.engine} run ${r.run}: ${r.fatal}`)
    for (const e of r.errors) failures.push(`${r.engine} run ${r.run} page error: ${e}`)
    for (const [k, v] of Object.entries(r.checks))
      if (v === false) failures.push(`${r.engine} run ${r.run} check ${k}`)
  }

  console.log('\nLimitations:')
  for (const line of LIMITATIONS) console.log(`  - ${line}`)
  console.log(`\nReport: ${file}`)
  if (failures.length) {
    console.log(`Failures (${failures.length}):`)
    for (const f of failures.slice(0, 20)) console.log(`  - ${f}`)
    process.exitCode = 1
  }
}

main().catch((err) => {
  console.error(`pace: ${err.message}`)
  process.exitCode = err instanceof ConfigError ? 2 : 1
})
