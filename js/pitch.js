// Coordinates relative to the centre spot, in metres.
export const goal = { line: 18.28, halfWidth: 2.88, height: 2.34 }
const radius = 0.113
export function newBall() {
  return { x: 0, y: radius, z: 0, vx: 0, vy: 0, vz: 0, spinX: 0, spinZ: 0, cooldown: 0, net: 0 }
}

export function kickBall(b, x, z, yaw, manual) {
  const d = Math.hypot(b.x - x, b.z - z)
  if (b.net || b.cooldown || b.y > 0.8 || d > (manual ? 1.65 : 0.52)) return false
  const speed = manual ? 15 : 6
  b.vx = manual ? -Math.sin(yaw) * speed : ((b.x - x) / (d || 1)) * speed
  b.vz = manual ? -Math.cos(yaw) * speed : ((b.z - z) / (d || 1)) * speed
  b.vy = manual ? 4.1 : 0.95
  b.cooldown = 0.23
  return true
}

export function rollBall(b, dt) {
  if (b.net) {
    b.net -= dt
    if (b.net <= 0) Object.assign(b, newBall())
    return false
  }
  b.cooldown = Math.max(0, b.cooldown - dt)
  // Substep so that even a hard shot cannot skip the goal frame.
  while (dt > 0) {
    const t = Math.min(dt, 1 / 180)
    dt -= t
    const before = Math.abs(b.x)
    b.x += t * b.vx
    b.z += t * b.vz
    b.spinX += (t * b.vz) / radius
    b.spinZ -= (t * b.vx) / radius
    b.vy -= t * 9.81
    b.y += t * b.vy
    if (b.y <= radius) {
      b.y = radius
      b.vy = b.vy < -0.6 ? -b.vy * 0.57 : 0
      if (!b.vy) {
        const friction = Math.max(0, 1 - (2.1 * t) / (Math.hypot(b.vx, b.vz) || 1))
        b.vx *= friction
        b.vz *= friction
      }
    }
    const x = Math.abs(b.x),
      z = Math.abs(b.z)
    const clearance = 0.06 + radius
    if (before < goal.line && x >= goal.line) {
      if (z < goal.halfWidth - clearance && b.y < goal.height - clearance) {
        b.net = 1.2
        b.x += Math.sign(b.x) * (1 - b.y / goal.height)
        return true
      }
      if (z < goal.halfWidth + clearance && b.y < goal.height + clearance) {
        b.x = Math.sign(b.x) * (goal.line - clearance)
        b.vx *= -0.62
      }
    }
    if (x > 29 || z > 13) {
      Object.assign(b, newBall())
      break
    }
  }
  return false
}
