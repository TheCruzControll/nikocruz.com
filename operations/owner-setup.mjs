// Run locally on the owner's Mac. The invite stays out of commands, the public
// build, source control and deployment logs. Only its digest is sent to the Worker.
import { createHash, randomBytes } from 'node:crypto'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { chmod, mkdir, writeFile } from 'node:fs/promises'
const origin = process.argv[2]
const environment = origin === 'https://nikocruz.com' ? 'production' : 'staging'
if (
  !['https://nikocruz.com', 'https://nikocruz-site-staging.francisnikocruz.workers.dev'].includes(
    origin,
  )
)
  throw Error('Unknown owner origin.')
const token = process.env.CLOUDFLARE_API_TOKEN
const email = process.env.OWNER_EMAIL?.toLowerCase()
if (!email || !token) throw Error('Set OWNER_EMAIL and use the existing Cloudflare user grant.')
const res = await fetch('https://api.cloudflare.com/client/v4/user', {
  headers: { Authorization: 'Bearer ' + token },
  redirect: 'error',
})
if (!res.ok || (await res.json()).result?.email?.toLowerCase() !== email)
  throw Error('This Cloudflare user does not match the intended owner.')
const folder = join(homedir(), 'Library/Application Support/nikocruz-hillside', environment)
await mkdir(folder, { recursive: true, mode: 0o700 })
await chmod(folder, 0o700)
const invite = randomBytes(32).toString('base64url')
const digest = createHash('sha256').update(invite).digest('hex')
const expires = Date.now() + (environment === 'staging' ? 2 : 72) * 3600000
const secrets = {
  OWNER_EMAIL: email,
  OWNER_INVITE: JSON.stringify({ email, digest, expires }),
  OWNER_ORIGIN: origin,
}
const secretFile = join(folder, 'worker.json')
const opener = join(folder, 'Set up Owner Mode.html')
await writeFile(secretFile, JSON.stringify(secrets), { mode: 0o600 })
await writeFile(
  opener,
  `<!doctype html><meta charset="utf-8"><meta name="referrer" content="no-referrer">
<title>Set up Owner Mode</title>
<style>body{display:grid;place-items:center;min-height:90vh;font:16px/1.55 system-ui;background:#f8f8f4;color:#19281b;text-align:center}main{max-width:32em;padding:30px}a{display:inline-block;background:#183423;border-radius:50px;padding:12px 24px;color:white;text-decoration:none}p{margin:24px auto}</style>
<main><h1>Set up Owner Mode</h1><p>This one-time link is for you. Keep this file private and open it in the browser where you want to create your passkey.</p>
<a rel="noreferrer noopener" href="${origin}/edit#setup=${invite}">Set up my passkey →</a>
<p>Expires ${new Date(expires).toLocaleString('en-US', { timeZone: 'America/Los_Angeles' })} Pacific time. Next time, sign in at ${origin}/edit.</p></main>`,
  { mode: 0o600 },
)
console.log(
  'Prepared ' + environment + ' owner setup, valid until ' + new Date(expires).toISOString(),
)
