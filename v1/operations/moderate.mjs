import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { homedir } from 'node:os'

const base = 'https://nikocruz.com/api/'
const [action = 'list', id] = process.argv.slice(2)
if (!['list', 'remove'].includes(action) || (action === 'remove' && !id)) {
  throw Error('Use node operations/moderate.mjs list or node operations/moderate.mjs remove <guest-id>')
}
const response = await fetch(base + 'hill', { redirect: 'error' })
if (!response.ok) throw Error('Cannot read the guest list.')
const { guests } = await response.json()
if (action === 'list') {
  console.table(
    guests.map(({ id, recipe, expires }) => ({
      id,
      name: recipe.name,
      head: recipe.head,
      outfit: recipe.outfit,
      leaves: new Date(expires).toISOString(),
    })),
  )
} else {
  const match = guests.find((g) => g.id === id)
  if (!match) throw Error('No active guest with that ID.')
  const path =
    process.env.NIKO_MODERATOR_FILE ||
    resolve(homedir(), 'Library/Application Support/nikocruz-hillside/moderator')
  const secret = (await readFile(path, 'utf8')).trim()
  if (!secret) throw Error('Missing moderator credential.')
  const result = await fetch(base + 'moderate', {
    method: 'POST',
    redirect: 'error',
    headers: { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' },
    body: JSON.stringify({ id }),
  })
  if (!result.ok || !(await result.json()).removed) throw Error('Removal could not be confirmed.')
  console.log('Removed ' + match.recipe.name + ' (' + id + ').')
}
