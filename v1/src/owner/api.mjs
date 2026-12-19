import { startAuthentication, startRegistration } from '@simplewebauthn/browser'

export async function request(action, body) {
  const reply = await fetch(
    '/api/owner/' + action,
    body === undefined
      ? { cache: 'no-store' }
      : {
          method: 'POST',
          headers: { 'Content-Type': action === 'upload' ? 'image/webp' : 'application/json' },
          body: action === 'upload' ? body : JSON.stringify(body),
          keepalive: action === 'save' && JSON.stringify(body).length < 14000,
        },
  )
  const data = await reply.json()
  if (!reply.ok) throw Object.assign(new Error(data.error), data, { status: reply.status })
  if ((action === 'finish' || action === 'logout') && 'BroadcastChannel' in window) {
    const channel = new BroadcastChannel('owner-session')
    channel.postMessage('refresh')
    channel.close()
  }
  return data
}
export async function signIn(enroll, invite) {
  const { id, options } = await request(enroll ? 'register' : 'login', invite ? { invite } : {})
  const response = await (enroll ? startRegistration : startAuthentication)({
    optionsJSON: options,
  })
  await request('finish', { id, response })
}
export async function upload(file) {
  if (
    !file ||
    file.size > 16000000 ||
    !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)
  )
    throw Error('image')
  const image = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  const scale = Math.min(1, 1600 / Math.max(image.width, image.height))
  canvas.width = Math.round(image.width * scale)
  canvas.height = Math.round(image.height * scale)
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  for (const q of [0.87, 0.72, 0.55]) {
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/webp', q))
    if (blob?.type === 'image/webp' && blob.size <= 600000)
      return (await request('upload', blob)).id
  }
  throw Error('image')
}
