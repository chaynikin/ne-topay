import { T } from './vendor/three.js'
import { at, box, bar, rounded, disc, obj, group, mould } from './world.js'
import { drawing, playerState } from './state.js'
import { nearEdge } from './player.js'
import { sound } from './main.js'
import { say } from './ui.js'

const { PI } = Math
const black = 0x2a2925
const glass = new T.MeshBasicMaterial({
  color: 0xb8daee,
  transparent: true,
  opacity: 0.047,
  depthWrite: false,
  side: 2,
})
glass.forceSinglePass = true
glass.onBeforeCompile = (shader) => {
  shader.vertexShader =
    'varying float edgeGlow;\n' +
    shader.vertexShader.replace(
      '#include <project_vertex>',
      `
 #include <project_vertex>
 edgeGlow=pow(1.-abs(dot(normalize(normalMatrix*normal),normalize(mvPosition.xyz))),3.);
 `,
    )
  shader.fragmentShader =
    'varying float edgeGlow;\n' +
    shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
 diffuseColor.a+=edgeGlow*.18;
 #include <opaque_fragment>
 `,
    )
}

export function glazing(home, { rect, furnish, prop, movable, finish, metal, cream }) {
  const windows = (home.windows = [])
  function radiator(x, width) {
    const count = Math.floor((home.num === 152 ? width - 0.42 : Math.min(width - 0.19, 1.66)) / 0.104)
    const span = count * 0.104
    furnish(x, 0.2, span + 0.11, 0.24)
    for (let j = 0; j < count; j++) {
      const u = x + (j - (count - 1) / 2) * 0.104
      rounded(u, 0.41, 0.204, 0.082, 0.566, 0.144, cream)
      for (const y of [0.186, 0.636]) bar(u, y, 0.142, u, y, 0.288, 0.046, cream)
    }
    for (const y of [0.186, 0.636]) {
      bar(x - width / 2 - 0.052, y, 0.196, x + span / 2 + 0.033, y, 0.196, 0.03, cream)
      bar(x - span / 2 - 0.067, y, 0.196, x - span / 2 + 0.007, y, 0.196, 0.044, metal)
    }
    const pipeX = x - width / 2 - 0.052
    prop('modular_pipes', [pipeX, 0, 0.196], [0.048, 2.84, 0.048], 0, () =>
      bar(pipeX, 0, 0.196, pipeX, 2.84, 0.196, 0.024, cream),
    )
  }
  return function bank(room, x, z, width, wall, count = 2) {
    const balcony = room === 'balcony',
      kitchen = room === 'kitchen'
    const bottom = balcony ? 1.27 : 0.89,
      top = room === 'living' ? 2.21 : 2.55
    const h = top - bottom
    rect(x, z, width, 0.18)
    home.walls.push(home.solid[home.solid.length - 1])
    box(x, 0.397, z, width, 0.794, 0.17, wall)
    box(x, (top + 2.89) / 2, z, width, 2.79 - top, 0.17, wall)
    rounded(x, 0.813, z + 0.108, width + 0.085, 0.05, 0.403, cream)
    box(x, 0.788, z - 0.194, width + 0.03, 0.023, 0.264, metal).rotation.x = -0.135
    box(x, 0.756, z - 0.323, width + 0.03, 0.048, 0.018, metal)
    if (balcony) obj(new T.PlaneGeometry(width, bottom - 0.84), glass, x, (bottom + 0.84) / 2, z)
    if (kitchen || room === 'bedroom') radiator(x, width)
    for (const y of [bottom - 0.025, top + 0.025]) box(x, y, z, width, 0.05, 0.142, finish)
    const pitch = (width - 0.06) / count
    for (let j = 0; j <= count; j++)
      box(x + (j - count / 2) * pitch, (top + 0.84) / 2, z, 0.06, top - 0.84, 0.117, finish)
    for (let j = 0; j < count; j++) {
      const side = j % 2 === 0 ? 1 : -1,
        w = pitch - 0.059
      const hinge = x + (j + 0.5 - count / 2) * pitch - (side * w) / 2
      at(hinge, bottom, z + 0.061, 0, () => {
        const pivot = drawing.root,
          c = (side * w) / 2
        mould(c, h / 2, 0, w, h, 0.051, 0.056, finish)
        mould(c, h / 2, 0.006, w - 0.092, h - 0.092, 0.012, 0.023, black)
        obj(new T.PlaneGeometry(w - 0.109, h - 0.109), glass, c, h / 2, 0)
        for (const y of [0.076, h - 0.174]) bar(0, y, 0.033, 0, y + 0.098, 0.033, 0.016, finish)
        const u = side * (w - 0.027)
        rounded(u, h * 0.51, 0.047, 0.044, 0.135, 0.022, finish)
        disc(u, h * 0.51, 0.077, 0.017, 0.05, black)
        const handle = group(u, h * 0.51, 0.102)
        drawing.root = handle
        rounded(0, -0.055, 0, 0.023, 0.144, 0.027, black)
        movable(handle)
        drawing.root = pivot
        movable(pivot)
        const sash = { room, side, w, h, balcony, pivot, handle, inverse: new T.Matrix4(), t: 0, goal: 0 }
        position(sash)
        windows.push(sash)
      })
    }
  }
}

function position(s) {
  const a = T.MathUtils.smoothstep(s.t, 0.25, 1)
  s.handle.rotation.z = ((-s.side * PI) / 2) * T.MathUtils.smoothstep(s.t, 0, 0.25)
  if (s.balcony) s.pivot.rotation.x = 0.175 * a
  else s.pivot.rotation.y = -s.side * a * (s.room === 'bedroom' ? Math.min(0.49, 0.39 / s.w) : 0.83)
  s.pivot.updateWorldMatrix(true, false)
  s.inverse.copy(s.pivot.matrixWorld).invert()
  const { x, z } = s.pivot.position
  s.ax = x
  s.az = z
  s.bx = x + s.side * s.w * Math.cos(s.pivot.rotation.y)
  s.bz = z - s.side * s.w * Math.sin(s.pivot.rotation.y)
}

// The balcony tilts from the lower rail. Reserve its head clearance too.
export function obstructs(s, x, z) {
  if (s.balcony) return nearEdge(x, z, s.ax, s.az, s.bx, s.bz, 0.218 + s.h * Math.sin(s.pivot.rotation.x))
  return nearEdge(x, z, s.ax, s.az, s.bx, s.bz, 0.264)
}

const local = new T.Vector3(),
  direction = new T.Vector3()
export function aimWindows(home, p, v, rayBox, choose) {
  for (const s of home.windows) {
    if (Math.abs(p.z - s.az) > 3.2 || Math.abs(p.x - s.ax) > 3.5) continue
    local.copy(p).applyMatrix4(s.inverse)
    direction.copy(v).transformDirection(s.inverse)
    const distance = rayBox(local, direction, (s.side * s.w) / 2, s.h / 2, 0.036, s.w, s.h, 0.146)
    choose(distance, s.goal ? 'Закрыть створку' : s.balcony ? 'Откинуть створку' : 'Открыть створку', () => {
      const drape = home.curtains.find((c) => c.room === s.room)
      if (drape?.t || drape?.goal) return say('Сначала раздвиньте шторы')
      s.goal = 1 - s.goal
      sound(1290, 0.053, 0.055, 'square', 329)
      sound(286, 0.17, 0.08, 'triangle', 123)
    })
  }
}

export function moveWindows(home, dt) {
  let vent = 0
  for (const s of home.windows) {
    if (s.t !== s.goal) {
      const prev = s.t
      s.t = T.MathUtils.clamp(prev + (s.goal ? 1 : -1) * dt * 1.29, 0, 1)
      position(s)
      if (obstructs(s, playerState.x, playerState.z)) {
        s.t = prev
        s.goal = 1 - s.goal
        position(s)
        say('Отойдите от окна', 1100)
      } else if (s.t === s.goal) sound(387, 0.079, 0.065, 'triangle', 72)
    }
    const d = Math.hypot(s.ax - playerState.x, s.az - playerState.z)
    vent += Math.max(0, s.t - 0.25) / (1 + 0.18 * d * d)
  }
  home.vent = Math.min(1, vent)
}
