import { chaseSpeed, hallway, patrolPosition, stairRoute, stairY } from './stairs.js'
import { entrances, portals, doors, lobbyLeaves, obstructed, riding, streetWall } from './world.js'
import { homes, ensureFlat } from './apartments.js'
import { nearEdge } from './player.js'
import { interior, playerState as p } from './state.js'
import { room } from './coop.js'
import { zone } from './sync.js'
import { game as g } from './campaign.js'

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
const flat = (n) => n === 145 || n === 152
const lift = () => ({ x: 4.42, y: 0, z: entrances[2] - 0.93 })
const entry = () => ({ x: streetWall, y: 0, z: portals[2] })
const lobby = () => ({ x: 4.42, y: 0, z: portals[2] })
const hall = (n) => ({ ...hallway(n === 152 ? 6 : 5), z: entrances[2] - 6.38 })
const inside = { x: 4.57, y: 0, z: 11.45 }

export function grannyPosition() {
  if (g.chase) return g.chase
  if (g.away) return { zone: 'street', x: 16, y: 0, z: -13, angle: 3 }
  if (g.decoy) return { zone: 2, x: 4.35, y: 12, z: entrances[2] + 0.7, angle: -1.57 }
  if (g.stars === 4) return { zone: 2, ...lift(), angle: -1.57 }
  if (g.patrol) {
    const pos = patrolPosition(g.patrol)
    return { zone: 2, ...pos, z: pos.z + entrances[2] }
  }
  if (g.event?.type === 'hold') return { zone: 2, ...hall(152), x: -0.6, angle: -1.57 }
  const granny = homes.get(145)?.granny
  if (!granny) return null
  return { zone: 145, x: granny.position.x, y: 0, z: granny.position.z, angle: granny.rotation.y }
}

function stairClear(x, y, z) {
  const q = z - entrances[2]
  if (x <= 1.31) return Math.abs((y % 3) - 1.5) < 0.42 && Math.abs(q) < 7.2
  if (y < 0.35 && x > 4 && q < -1.29) {
    if (x > 6 && Math.abs(z - portals[2]) > 1.55) return false
    return (x < 7 || lobbyLeaves[2].userData.open) && (x < 10.35 || doors[2].userData.open)
  }
  if (x >= 3.71) return Math.abs(y - Math.round(y / 3) * 3) < 0.42 && x < 6.32
  if (Math.abs(q) < 0.25 || Math.abs(q) > 1.55) return false
  const floor = Math.round((y - stairY(0, x, q)) / 3)
  return Math.abs(y - stairY(floor, x, q)) < 0.42
}

function clearAt(n, x, y, z, walking) {
  if (n === 2) return stairClear(x, y, z)
  if (n === 'street')
    return !(x < streetWall && x > -10.56 && z > -45.3 && z < 27.3) && !obstructed(x, z, walking ? 0.18 : 0)
  const home = homes.get(n)
  const pad = walking ? 0.17 : 0
  if (
    (walking ? home.solid : home.walls).some(
      ([a, b, c, d]) => x > a - pad && x < b + pad && z > c - pad && z < d + pad,
    )
  )
    return false
  return !home.leaves.some((d) => nearEdge(x, z, d.ax, d.az, d.bx, d.bz, pad + 0.045))
}

function clearLine(a, b, walking = false) {
  const steps = Math.ceil(distance(a, b) / 0.07)
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    if (!clearAt(a.zone, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t, walking))
      return false
  }
  return true
}

function sees(a, b) {
  if (!a || a.zone !== b.zone || b.hidden || b.ride) return false
  const d = distance(a, b)
  if (d > (a.zone === 'street' ? 24 : 13) || Math.abs(a.y - b.y) > 2) return false
  const facing = (b.x - a.x) * Math.sin(a.angle) + (b.z - a.z) * Math.cos(a.angle)
  return (d < 0.8 || facing > d * 0.42) && clearLine(a, b)
}

// Search the walkable floor only when furniture blocks the direct approach.
// Cache the route between updates, never include the scene in a snapshot.
function detour(a, b) {
  const queue = [{ ...a, parent: null }],
    seen = new Set()
  let best = queue[0]
  for (let i = 0; i < queue.length && i < 2500; i++) {
    const cur = queue[i]
    if (distance(cur, b) < distance(best, b)) best = cur
    if (distance(best, b) < 0.28) break
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const x = cur.x + dx * 0.24,
        z = cur.z + dz * 0.24
      const key = Math.round(x / 0.24) * 10000 + Math.round(z / 0.24)
      if (seen.has(key)) continue
      seen.add(key)
      if (clearAt(a.zone, x, 0, z, true)) queue.push({ x, y: 0, z, parent: cur })
    }
  }
  const route = []
  while (best.parent) {
    route.unshift({ x: best.x, y: 0, z: best.z })
    best = best.parent
  }
  return route
}

function route(a, b) {
  if (a.zone !== 2) return clearLine(a, b, true) ? [b] : detour(a, b)
  const local = (q) => ({ ...q, z: q.z - entrances[2] })
  const inLobby = (q) => q.y < 0.25 && q.z < entrances[2] - 1.29
  const start = inLobby(a),
    end = inLobby(b)
  if (start && end) return clearLine(a, b, true) ? [b] : [lobby(), b]
  const points = stairRoute(local(start ? lift() : a), local(end ? lift() : b)).map((q) => ({
    ...q,
    z: q.z + entrances[2],
  }))
  if (start) {
    points.unshift(lift())
    if (a.x > 4.65) points.unshift(lobby())
  }
  if (end) points.push(lobby(), b)
  return points
}

let path = [],
  replan = 0
export function pursue(dt, announce, caught) {
  const players = [
    {
      id: room.me || 'solo',
      zone: zone(),
      x: p.x,
      y: p.y,
      z: p.z,
      hidden: !!interior.resting?.closet,
      ride: riding(),
    },
  ]
  if (room.live) for (const [id, q] of room.poses) if (id !== room.me) players.push({ ...q, id })
  if (players.some((q) => q.zone === 145)) ensureFlat(145)
  const a = grannyPosition()
  if (!a || g.elapsed < (g.cool.sight || 0)) return
  const target = players.find((q) => q.id === g.chase?.id && sees(a, q)) || players.find((q) => sees(a, q))
  if (!target && !g.chase) return
  if (!g.chase) {
    g.chase = { ...a, shout: 0 }
    g.fast = false
    replan = 0
  }
  const c = g.chase
  if (target) {
    if (c.id !== target.id) replan = 0
    c.id = target.id
    c.last = { x: target.x, y: target.y, z: target.z }
    c.lost = 0
    c.cross = null
    if (g.elapsed >= c.shout) {
      c.shout = g.elapsed + 3
      announce('Бабушка: «А ну стой! Я тебя видела!»')
    }
    if (distance(c, target) < 0.69 && clearLine(c, target, true)) {
      g.chase = null
      g.cool.sight = g.elapsed + 8
      caught()
      return
    }
  } else {
    c.lost += dt
    if (flat(c.zone)) {
      // Reopen an unlocked door closed across the last visible route.
      for (const door of homes.get(c.zone).leaves) {
        if (door.slide || door.latched || door.goal || door.p > 0.1) continue
        if (!nearEdge(c.x, c.z, door.ax, door.az, door.bx, door.bz, 1.3)) continue
        const side = (q) => (door.bx - door.ax) * (q.z - door.az) - (door.bz - door.az) * (q.x - door.ax)
        if (side(c) * side(c.last) < 0) door.goal = 1
      }
    }
    const q = players.find((q) => q.id === c.id)
    // Follow a witnessed exit to the doorway, never track through a wall.
    if (!c.cross && q && c.lost < 1.6 && q.zone !== c.zone) {
      const other = c.zone === 2 ? q.zone : c.zone
      if ((q.zone === 2 || c.zone === 2) && (flat(other) || other === 'street')) {
        const threshold = flat(c.zone) ? inside : flat(other) ? hall(other) : entry()
        if (distance(c.last, threshold) < 2.8) {
          c.last = threshold
          c.cross = q.zone
          replan = 0
        }
      }
    }
    if (c.lost > 9 || (!c.cross && c.lost > 2 && distance(c, c.last) < 0.45)) {
      g.chase = null
      g.cool.sight = g.elapsed + 3
      return
    }
  }
  if (c.cross && distance(c, c.last) < 0.5) {
    const other = c.zone === 2 ? c.cross : c.zone
    c.moving = false
    if (other === 152 && (interior.locked152 || g.wall)) return
    if (other === 'street' && (!doors[2].userData.open || !lobbyLeaves[2].userData.open)) return
    const entering = c.zone === 2
    const pos = flat(other) ? (entering ? inside : hall(other)) : entry()
    Object.assign(c, pos, {
      zone: c.cross,
      angle: flat(other) ? (entering ? Math.PI : 0) : entering ? Math.PI / 2 : -Math.PI / 2,
      last: pos,
      cross: null,
      lost: 0,
    })
    replan = 0
    return
  }
  if (g.elapsed >= replan) {
    path = route(c, c.last)
    replan = g.elapsed + 0.24
  }
  let remaining = dt * chaseSpeed
  while (path.length && remaining > 0) {
    const next = path[0],
      d = distance(c, next)
    if (d < 0.015) {
      path.shift()
      continue
    }
    const t = Math.min(1, remaining / d)
    const x = c.x + (next.x - c.x) * t,
      z = c.z + (next.z - c.z) * t
    if (!clearAt(c.zone, x, c.y + (next.y - c.y) * t, z, true)) break
    c.angle = Math.atan2(next.x - c.x, next.z - c.z)
    c.x = x
    c.z = z
    c.y += (next.y - c.y) * t
    remaining -= d
    if (t === 1) path.shift()
  }
  c.moving = remaining < dt * chaseSpeed
}
