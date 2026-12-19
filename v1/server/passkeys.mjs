import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from '@simplewebauthn/server'

const encoder = new TextEncoder()
const ttl = 12 * 3600
const random = () => crypto.randomUUID() + crypto.randomUUID()
const hash = async (s) =>
  Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(s))), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')
const deny = { status: 403, data: { error: 'denied' } }
const success = (data) => ({ status: 200, data })
export function localSetup(env, origin) {
  const hostname = new URL(origin).hostname
  return (
    env.LOCAL_OWNER === 'true' &&
    env.SERVICE_ONLY !== 'true' &&
    ['localhost', '127.0.0.1'].includes(hostname)
  )
}
export function cookieName(origin) {
  return (origin.startsWith('https:') ? '__Host-' : '') + 'studio-owner'
}
const cookie = (origin, value) =>
  cookieName(origin) +
  '=' +
  value +
  '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' +
  (value ? ttl : 0) +
  (origin.startsWith('https:') ? '; Secure' : '')

export class Passkeys {
  constructor(sql, env) {
    this.sql = sql
    this.env = env
    sql.exec(`CREATE TABLE IF NOT EXISTS credentials(id TEXT PRIMARY KEY, pk BLOB, counter INTEGER, created INTEGER);
    CREATE TABLE IF NOT EXISTS logins(digest TEXT PRIMARY KEY, credential TEXT, origin TEXT, until INTEGER);
    CREATE TABLE IF NOT EXISTS challenges(id TEXT PRIMARY KEY, kind TEXT, origin TEXT, challenge TEXT, grantId TEXT, until INTEGER);
    CREATE TABLE IF NOT EXISTS redeemed(grantId TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS auth_limits(net TEXT PRIMARY KEY, start INTEGER, n INTEGER)`)
  }
  async session(origin, token) {
    if (!token || token.length !== 72) return null
    const digest = await hash(token)
    return this.sql
      .exec(
        'SELECT digest,credential,until FROM logins WHERE digest=? AND origin=? AND until>?',
        digest,
        origin,
        Date.now(),
      )
      .toArray()[0]
  }
  keys(session) {
    return this.sql
      .exec('SELECT id,created FROM credentials ORDER BY created')
      .toArray()
      .map(({ id, created }) => ({ id, created, current: id === session.credential }))
  }
  async auth(action, data, origin, token, network) {
    const sql = this.sql,
      now = Date.now(),
      rpID = new URL(origin).hostname
    const local = localSetup(this.env, origin)
    const session = await this.session(origin, token)
    if (action === 'logout') {
      if (session) sql.exec('DELETE FROM logins WHERE digest=?', session.digest)
      return { ...success({}), cookie: cookie(origin, '') }
    }
    if (action === 'revoke') {
      if (!session || typeof data.id !== 'string' || session.credential === data.id) return deny
      sql.exec('DELETE FROM credentials WHERE id=?', data.id)
      sql.exec('DELETE FROM logins WHERE credential=?', data.id)
      return success({ keys: this.keys(session) })
    }
    if (!['register', 'login', 'finish'].includes(action)) return deny
    const net = await hash(network)
    sql.exec('DELETE FROM auth_limits WHERE start<?', now - 60000)
    if (sql.exec('SELECT count(*) n FROM auth_limits').one().n > 500) return deny
    if (
      sql
        .exec(
          'INSERT INTO auth_limits VALUES(?,?,1) ON CONFLICT(net) DO UPDATE SET n=n+1 RETURNING n',
          net,
          now,
        )
        .one().n > 30
    )
      return { status: 429, data: { error: 'slow' } }
    sql.exec('DELETE FROM logins WHERE until<=?', now)
    sql.exec('DELETE FROM challenges WHERE until<=?', now)
    const owner = this.env.OWNER_EMAIL
    if (
      !local &&
      (!owner ||
        origin !== (this.env.OWNER_ORIGIN || this.env.ORIGIN) ||
        !origin.startsWith('https://'))
    )
      return deny
    const email = local ? 'owner@localhost' : owner
    if (action !== 'finish') {
      let grantId = ''
      const ids = sql.exec('SELECT id FROM credentials').toArray()
      if (action === 'register') {
        if (ids.length >= 10) return deny
        if (session) grantId = 'session:' + session.digest
        else if (local && !ids.length) grantId = 'local'
        else {
          const ticket = JSON.parse(this.env.OWNER_INVITE || '{}')
          if (
            typeof data.invite !== 'string' ||
            data.invite.length < 40 ||
            ticket.email !== owner ||
            !(ticket.expires > now) ||
            ticket.digest !== (await hash(data.invite))
          )
            return deny
          grantId = ticket.digest
          if (sql.exec('SELECT 1 FROM redeemed WHERE grantId=?', grantId).toArray().length)
            return deny
        }
      }
      const options =
        action === 'register'
          ? await generateRegistrationOptions({
              rpName: 'Niko Cruz · Studio',
              rpID,
              userID: encoder.encode('portfolio-owner'),
              userName: email,
              attestationType: 'none',
              authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
              excludeCredentials: ids,
              timeout: 90000,
            })
          : await generateAuthenticationOptions({
              rpID,
              userVerification: 'required',
              timeout: 90000,
            })
      const id = crypto.randomUUID()
      sql.exec(
        'INSERT INTO challenges VALUES(?,?,?,?,?,?)',
        id,
        action,
        origin,
        options.challenge,
        grantId,
        Date.now() + 120000,
      )
      return success({ id, options })
    }
    if (typeof data.id !== 'string' || typeof data.response?.id !== 'string') return deny
    const attempt = sql
      .exec(
        'DELETE FROM challenges WHERE id=? AND origin=? AND until>? RETURNING *',
        data.id,
        origin,
        now,
      )
      .toArray()[0]
    if (!attempt) return deny
    const params = {
      response: data.response,
      expectedChallenge: attempt.challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: true,
    }
    const value = random(),
      digest = await hash(value)
    let key
    try {
      if (attempt.kind === 'register') {
        const { verified, registrationInfo } = await verifyRegistrationResponse(params)
        if (!verified) return deny
        key = registrationInfo.credential
        const grant = attempt.grantId
        if (grant.startsWith('session:')) {
          if (
            !session ||
            grant !== 'session:' + session.digest ||
            !sql
              .exec('SELECT 1 FROM logins WHERE digest=? AND until>?', session.digest, Date.now())
              .toArray().length
          )
            return deny
        } else {
          if (grant !== 'local') {
            const ticket = JSON.parse(this.env.OWNER_INVITE || '{}')
            if (ticket.digest !== grant || ticket.email !== email || ticket.expires <= Date.now())
              return deny
          } else if (!local) return deny
          if (!sql.exec('INSERT OR IGNORE INTO redeemed VALUES(?)', grant).rowsWritten) return deny
        }
        sql.exec('INSERT INTO credentials VALUES(?,?,?,?)', key.id, key.publicKey, key.counter, now)
      } else {
        const row = sql.exec('SELECT * FROM credentials WHERE id=?', data.response.id).toArray()[0]
        if (!row) return deny
        key = { id: row.id, publicKey: new Uint8Array(row.pk), counter: row.counter }
        const { verified, authenticationInfo } = await verifyAuthenticationResponse({
          ...params,
          credential: key,
        })
        if (
          !verified ||
          !sql.exec(
            'UPDATE credentials SET counter=? WHERE id=? AND counter=?',
            authenticationInfo.newCounter,
            key.id,
            key.counter,
          ).rowsWritten
        )
          return deny
      }
    } catch {
      return deny
    }
    if (session) sql.exec('DELETE FROM logins WHERE digest=?', session.digest)
    sql.exec('INSERT INTO logins VALUES(?,?,?,?)', digest, key.id, origin, now + ttl * 1000)
    return { ...success({ ok: true }), cookie: cookie(origin, value) }
  }
}
