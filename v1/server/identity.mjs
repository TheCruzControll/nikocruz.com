export async function networkKey(address, secret) {
  // Use one network for the rotating addresses within a visitor's IPv6 /64.
  let prefix = address
  if (address.includes(':')) {
    const canonical = new URL('https://[' + address + ']/').hostname.slice(1, -1)
    const [lhs, rhs = ''] = canonical.split('::')
    const left = lhs ? lhs.split(':') : [],
      right = rhs ? rhs.split(':') : []
    const groups = [...left, ...Array(8 - left.length - right.length).fill('0'), ...right]
    prefix = groups.slice(0, 4).join(':')
  }
  const encoder = new TextEncoder()
  const k = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const bytes = await crypto.subtle.sign('HMAC', k, encoder.encode(prefix))
  return Array.from(new Uint8Array(bytes).slice(0, 16), (v) => v.toString(16).padStart(2, '0')).join('')
}
