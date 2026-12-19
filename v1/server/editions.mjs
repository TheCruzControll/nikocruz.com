import { empty, pictures, validEdition, photoID } from '../src/owner/schema.mjs'
import { Passkeys, localSetup } from './passkeys.mjs'
import { defaults } from '../src/guys/kit.mjs'
import { featured, original } from '../src/guys/roster.mjs'

// The previous home page was published with an explicit two-hill arrangement.
// Recognize only that saved layout. An owner's custom cast, placements and
// history must remain usable, including other scenes with a DJ or a V2 look.
const previousCast = JSON.stringify(original.filter(({ role }) => role !== 'Runner'))
const previousLayout = JSON.stringify({
  Fashion: { desktop: { x: 19.3, depth: 18.4, size: 128 }, look: { ...defaults, energy: 78 } },
  'Boh Boh': { desktop: { x: 95.6, depth: 36.4 } },
  Tech: { desktop: { x: 69.7, depth: 35.9, size: 83 } },
  DJ: { desktop: { size: 100, x: 87.3, depth: 68.9 } },
  'Muay Thai': { desktop: { x: 81.2, depth: 36.6 } },
})
export function withCurrentCast(doc) {
  if (JSON.stringify(doc.cast) !== previousCast || JSON.stringify(doc.residents) !== previousLayout)
    return doc
  return { ...doc, cast: structuredClone(featured), residents: {} }
}
const ok = (data) => ({ status: 200, data })
const fail = (error = 'invalid', status = 400) => ({ status, data: { error } })
export class Editions {
  constructor(ctx, env) {
    this.ctx = ctx
    this.env = env
    const sql = (this.sql = ctx.storage.sql)
    this.access = new Passkeys(sql, env)
    sql.exec(`CREATE TABLE IF NOT EXISTS workspace(id INTEGER PRIMARY KEY, generation INTEGER, draft TEXT, live INTEGER);
    CREATE TABLE IF NOT EXISTS snapshots(id INTEGER PRIMARY KEY AUTOINCREMENT, label TEXT, kind TEXT, created INTEGER, doc TEXT);
    CREATE TABLE IF NOT EXISTS pictures(id TEXT PRIMARY KEY, image BLOB, created INTEGER);`)
    sql.exec('INSERT OR IGNORE INTO workspace VALUES(1,0,?,0)', JSON.stringify(empty()))
  }
  published() {
    const doc = JSON.parse(
      this.sql
        .exec('SELECT doc FROM snapshots JOIN workspace ON live=snapshots.id WHERE workspace.id=1')
        .toArray()[0]?.doc || 'null',
    )
    if (!doc) return null
    for (const [key, cards] of Object.entries(doc.lists))
      doc.lists[key] = cards.filter((c) => !c.hidden)
    for (const actor of Object.values(doc.residents)) {
      for (const id of Object.keys(actor.motions || {}))
        if (!actor.sequence?.includes(id)) delete actor.motions[id]
    }
    return withCurrentCast(doc)
  }
  state(session) {
    const row = this.sql.exec('SELECT * FROM workspace').one()
    return ok({
      generation: row.generation,
      draft: withCurrentCast(JSON.parse(row.draft)),
      live: row.live,
      history: this.sql
        .exec('SELECT id,label,kind,created FROM snapshots ORDER BY id DESC')
        .toArray(),
      keys: this.access.keys(session),
    })
  }
  async authorize(origin, token) {
    return !!(await this.access.session(origin, token))
  }
  async edit(action, data, origin, token, network) {
    if (['register', 'login', 'finish', 'logout', 'revoke'].includes(action))
      return this.access.auth(action, data, origin, token, network)
    if (
      action === 'image' &&
      photoID(data.id) &&
      pictures(this.published() || empty()).includes(data.id)
    )
      return this.image(data.id)
    const session = await this.access.session(origin, token)
    if (action === 'session')
      return ok({ remainingMs: session ? Math.max(0, session.until - Date.now()) : 0 })
    if (!session)
      return {
        status: 401,
        data: {
          error: 'login',
          local:
            localSetup(this.env, origin) &&
            !this.sql.exec('SELECT 1 FROM credentials LIMIT 1').toArray().length,
        },
      }
    return this.ctx.storage.transactionSync(() => {
      const sql = this.sql
      if (action === 'image') return this.image(data.id)
      if (action === 'upload') {
        const bytes = new Uint8Array(data)
        const tag = (i) => String.fromCharCode(...bytes.slice(i, i + 4))
        if (
          bytes.length > 600000 ||
          bytes.length < 30 ||
          tag(0) !== 'RIFF' ||
          tag(8) !== 'WEBP' ||
          !['VP8 ', 'VP8L', 'VP8X'].includes(tag(12))
        )
          return fail()
        const id = crypto.randomUUID()
        sql.exec('INSERT INTO pictures VALUES(?,?,?)', id, bytes, Date.now())
        return ok({ id })
      }
      if (action === 'state') return this.state(session)
      if (action === 'read') {
        const row = sql.exec('SELECT doc FROM snapshots WHERE id=?', Number(data.id)).toArray()[0]
        return row ? ok(JSON.parse(row.doc)) : fail('missing', 404)
      }
      const current = sql.exec('SELECT * FROM workspace').one()
      if (current.generation !== data.generation) return fail('conflict', 409)
      if (action === 'save') {
        const draft = data.draft
        if (!validEdition(draft) || !this.picturesExist(draft)) return fail()
        const generation = sql
          .exec(
            'UPDATE workspace SET draft=?, generation=generation+1 WHERE id=1 RETURNING generation',
            JSON.stringify(draft),
          )
          .one().generation
        return ok({ generation })
      }
      if (action === 'forget' && Number.isInteger(data.id)) {
        sql.exec("DELETE FROM snapshots WHERE id=? AND kind='preset'", data.id)
      } else if (action === 'publish' || action === 'preset') {
        const doc = JSON.parse(current.draft)
        if (
          !validEdition(doc) ||
          !this.picturesExist(doc) ||
          typeof data.label !== 'string' ||
          data.label.length > 72
        )
          return fail()
        if (
          action === 'preset' &&
          (!data.label.trim() ||
            sql.exec("SELECT count(*) n FROM snapshots WHERE kind='preset'").one().n >= 40)
        )
          return fail('preset')
        if (action === 'publish' && !current.live)
          sql.exec(
            "INSERT INTO snapshots(label,kind,created,doc) VALUES('Original site','publish',?,?)",
            Date.now(),
            JSON.stringify(empty()),
          )
        const row = sql
          .exec(
            'INSERT INTO snapshots(label,kind,created,doc) VALUES(?,?,?,?) RETURNING id',
            data.label.trim() || 'Published changes',
            action,
            Date.now(),
            current.draft,
          )
          .one()
        if (action === 'publish') {
          sql.exec('UPDATE workspace SET live=? WHERE id=1', row.id)
          sql.exec(
            "DELETE FROM snapshots WHERE kind='publish' AND id NOT IN (SELECT id FROM snapshots WHERE kind='publish' ORDER BY id DESC LIMIT 50)",
          )
        }
      } else return fail()
      sql.exec('UPDATE workspace SET generation=generation+1 WHERE id=1')
      // Keep drafts, presets and retained releases intact. Leave new uploads a grace period.
      const used = new Set(pictures(JSON.parse(current.draft)))
      for (const row of sql.exec('SELECT doc FROM snapshots'))
        for (const id of pictures(JSON.parse(row.doc))) used.add(id)
      for (const row of sql
        .exec('SELECT id FROM pictures WHERE created<?', Date.now() - 7 * 86400000)
        .toArray())
        if (!used.has(row.id)) sql.exec('DELETE FROM pictures WHERE id=?', row.id)
      return this.state(session)
    })
  }
  picturesExist(doc) {
    return pictures(doc).every(
      (id) => this.sql.exec('SELECT 1 FROM pictures WHERE id=?', id).toArray().length,
    )
  }
  image(id) {
    const row = this.sql.exec('SELECT image FROM pictures WHERE id=?', id).toArray()[0]
    return row ? { status: 200, image: row.image } : fail('missing', 404)
  }
}
