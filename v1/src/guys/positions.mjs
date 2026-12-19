export const bladeHeight = 100
// The orthographic hill camera is at z=4. Leave space on both sides of
// the carried figure for its limbs, props and tail to occlude each other.
export const carryDepth = 2
export function guestSize(tall, rig) {
  if (!rig.modern) return tall ? 26 : 48
  const role = rig.head === 'Human' ? 'Fashion' : rig.head === 'Cat' ? 'Mitzi' : 'Tech'
  return (tall ? portrait : desktop)[role][2]
}

// Keep a shared scale for guests, residents and the props they touch.
// The hill camera is orthographic. Enlarging the root keeps each rig's
// proportions, sole anchors and Studio measurements intact.
export function hillUnit({ tall, width, height, scale }, size, modern = true) {
  const fit = tall ? Math.min(width / 390, height / 810) : Math.min(width / 1440, height / 900)
  const responsive = Math.max(tall ? 0.76 : 0.418, Math.min(fit, tall ? 1.55 : 1.48))
  const boost = modern ? (tall ? 1.13 : 1.19) : 1
  return (size / scale) * responsive * boost
}

// Give the animals a lower eye line without moving the feet, changing
// their rigs, or resizing the shared props when an outfit changes.
export function residentUnit(layout, size, rig){
  const scale=rig.head==='Human'?1.065:rig.head==='Cat'?.915:rig.head==='Squirrel'?.875:1
  return hillUnit(layout,size,!!rig.modern)*(rig.modern?scale:1)
}

// Keep the bench, ball and plants on the meadow's original grid.
export const meadowUnit = layout => hillUnit(layout, layout.tall ? 34 : 59)
export const ballRadius = .186

export function wildflower({ length, radius, phase }, unit) {
  return {
    length: Math.min(length * .61, unit * (.89 + .106 * Math.sin(phase))),
    radius: Math.min(radius * .595, .161 * unit),
  }
}

// The two outfits use the same underlying human at either breakpoint.
const desktopNiko = 63, portraitNiko = 37
export const desktop = {
  Fashion: [0.158, 0.177, desktopNiko, 0.12],
  'Boh Boh': [0.464, 0.423, 56, .263],
  Mitzi: [0.659, .212, 58, .16],
  Yuzu: [0.913, 0.275, 59, -0.257],
  'Muay Thai': [0.766, 0.394, desktopNiko, -0.51],
  Runner: [0.583, 0.074, 49, 0.18],
  DJ: [0.444, 0.162, 46, 0.026],
  Tech: [0.665, 0.704, 66, -.21],
  Guest: [0.539, 0.54, 61, 0.063],
}
// Keep the cast on the same relative scale when the hill stacks on phones.
// Yuzu stays on the bench's 34-unit grid.
const phoneSize = name => Math.round(desktop[name][2] * portraitNiko / desktopNiko)
export const portrait = {
  Fashion: [0.211, 0.103, portraitNiko, 0.13],
  'Boh Boh': [0.538, 0.434, phoneSize('Boh Boh'), -0.036],
  Mitzi: [0.465, .105, phoneSize('Mitzi'), .16],
  Yuzu: [0.875, 0.329, 34, -0.22],
  'Muay Thai': [0.275, 0.625, portraitNiko, 0.34],
  Runner: [0.665, 0.136, 27, 0.154],
  DJ: [0.77, 0.548, 31, 0.076],
  Tech: [0.675, 0.746, phoneSize('Tech'), -0.034],
  Guest: [0.281, 0.747, 34, 0.048],
}
