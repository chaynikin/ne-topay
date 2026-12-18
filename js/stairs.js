// Floor doors are on the half-level above the corresponding lift stop.
// Z is relative to the entrance centre, positive on the ascending flight.
export const floorY = (floor) => 3 * floor - 1.5
export function stairY(floor, x, z) {
  return floorY(floor) + Math.sign(z) * Math.max(0, Math.min(1.5, (x - 1.31) * 0.625))
}

export const hallway = (floor, z = -6.38) => ({ x: 0, y: floorY(floor), z })
export function flight(floor) {
  const y = floorY(floor)
  return [
    hallway(floor, 0.93),
    { x: 1.31, y, z: 0.93 },
    { x: 3.71, y: y + 1.5, z: 0.93 },
    { x: 4.42, y: y + 1.5, z: 0.93 },
    { x: 4.42, y: y + 1.5, z: -0.93 },
    { x: 3.71, y: y + 1.5, z: -0.93 },
    { x: 1.31, y: y + 3, z: -0.93 },
    hallway(floor + 1, -0.93),
  ]
}
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
export function walk(path, fraction) {
  let left = Math.max(0, fraction) * path.slice(1).reduce((sum, b, i) => sum + dist(path[i], b), 0)
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i],
      length = dist(a, b)
    if (left <= length || i === path.length - 1) {
      const t = Math.min(1, left / (length || 1))
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        z: a.z + (b.z - a.z) * t,
        angle: Math.atan2(b.x - a.x, b.z - a.z),
      }
    }
    left -= length
  }
}
// Only travel time scales. Trap delays and the door encounter keep their original timers.
export const grannyPace = 2 / 3
export const patrolSeconds = 15 / grannyPace
export const chaseSpeed = 3.35 * grannyPace
export const phoneWalkRate = 0.412 * grannyPace
const visit = [hallway(5), ...flight(5), hallway(6)]
export const patrolPosition = (remaining) => walk(visit, 1 - remaining / patrolSeconds)
export function resident(floor, time) {
  const path = [hallway(floor, -5.85), ...flight(floor).slice(0, 4)]
  const t = (time + floor * 3) % 28
  const returning = t > 14
  const pos = walk(path, (returning ? 28 - t : t) / 11)
  if (returning) pos.angle += Math.PI
  return { ...pos, moving: t < 11 || t > 17 }
}

// Project a pursuer onto the same continuous route as the residents.
const spine = [...flight(0).slice(4), ...Array.from({ length: 8 }, (_, i) => flight(i + 1)).flat()]
function nearest(point) {
  let best = Infinity,
    at = 0
  for (let i = 1; i < spine.length; i++) {
    const a = spine[i - 1],
      b = spine[i]
    if (Math.abs(a.y - point.y) > 3) continue
    const t = Math.max(
      0,
      Math.min(
        1,
        ((point.x - a.x) * (b.x - a.x) + (point.y - a.y) * (b.y - a.y) + (point.z - a.z) * (b.z - a.z)) /
          dist(a, b) ** 2,
      ),
    )
    const d = dist(point, walk([a, b], t))
    if (d < best) {
      best = d
      at = i - 1 + t
    }
  }
  return at
}
export function stairRoute(from, to) {
  const a = nearest(from),
    b = nearest(to)
  const route = spine.slice(Math.floor(Math.min(a, b)) + 1, Math.ceil(Math.max(a, b)))
  if (a > b) route.reverse()
  if (a !== b && Math.abs(from.z) > 1.3) route.unshift(spine[Math.round(a)])
  if (a !== b && Math.abs(to.z) > 1.3) route.push(spine[Math.round(b)])
  return [...route, to]
}

// Nine treads rise 1.5 m. Ease the feet over each nosing while the
// navigation and camera continue to follow the continuous slope.
export function treadY(y) {
  const step = Math.floor(y * 6)
  const t = Math.min(1, (y * 6 - step) / 0.48)
  return (step + t * t * (3 - 2 * t)) / 6
}
