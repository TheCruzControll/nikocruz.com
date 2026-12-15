export const reaction = (heights, cat) =>
  cat ? 'paws' : heights >= 1.12 ? 'sit' : heights >= 0.38 ? 'stumble' : 'soft'
export function spring(state, target, dt) {
  // Split long display frames so repeated reversals keep the same momentum.
  const steps = Math.max(1, Math.ceil(dt * 120)),
    h = dt / steps
  for (let i = 0; i < steps; i++) {
    state.spin += (100 * (target - state.tilt) - 10 * state.spin) * h
    state.tilt += state.spin * h
  }
}
export function toss(from, to, time, rise) {
  const gravity = (8 * rise) / (time * time)
  return { vx: (to.x - from.x) / time, vy: (to.y - from.y) / time + gravity * time * 0.5, gravity }
}
export function integrate(point, motion, dt) {
  point.x += motion.vx * dt
  point.y += motion.vy * dt - 0.5 * motion.gravity * dt * dt
  motion.vy -= motion.gravity * dt
}
