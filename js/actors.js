import { room as network, occupied } from './coop.js'
import { zone } from './sync.js'
import { T } from './vendor/three.js'
import { game as g, team, level, night, outage } from './campaign.js'
import { playerState as p, interior as h, session } from './state.js'
import { scene, cam, r, comp, tier, clock, skyDome } from './main.js'
import { entranceHandles, floors, entrances, riding, stadiumPoint } from './world.js'
import { homes } from './apartments.js'

// Each static pose is a single vertex-coloured draw call.
function sculpture(build) {
  const parts = []
  function part(color, x, y, z, w, d, l, tilt = 0, square = false) {
    const m = new T.Mesh(square ? new T.BoxGeometry(2, 2, 2) : new T.SphereGeometry(1, 12, 9))
    m.position.set(x, y, z)
    m.scale.set(w, d, l)
    m.rotation.x = tilt
    m.updateMatrix()
    const geo = m.geometry.applyMatrix4(m.matrix),
      rgb = new T.Color(color),
      colors = []
    for (let i = 0; i < geo.attributes.position.count; i++) colors.push(rgb.r, rgb.g, rgb.b)
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    parts.push(geo)
  }
  build(part)
  return new T.Mesh(
    T.mergeGeometries(parts),
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.81 }),
  )
}
function person(i, sit = false) {
  const coat = team[i]?.[4] ?? 0x674a68,
    skin = 0xe1ab83,
    hair = [0x412b21, 0x68452b, 0x231c19, 0xa3673f, 0x362822, 0x191313, 0x968785][i]
  return sculpture((o) => {
    const y = sit ? 0.56 : 0.92
    o(coat, 0, y + 0.26, 0, 0.221, 0.385, 0.163)
    o(coat, 0, y + 0.49, -0.082, 0.223, 0.12, 0.135)
    o(skin, 0, y + 0.602, 0, 0.079, 0.1, 0.074)
    o(skin, 0, y + 0.766, 0.02, 0.131, 0.167, 0.139)
    o(hair, 0, y + 0.852, -0.004, 0.138, 0.107, 0.15)
    o(hair, 0, y + 0.768, -0.06, 0.135, 0.137, 0.09)
    o(skin, 0, y + 0.751, 0.157, 0.026, 0.028, 0.025)
    o(0x843e30, 0, y + 0.7, 0.145, 0.037, 0.006, 0.007)
    if (i === 6) {
      o(coat, 0, y - 0.045, 0, 0.28, 0.336, 0.208)
      o(hair, 0, y + 0.85, -0.15, 0.086, 0.09, 0.09)
    }
    for (const sign of [-1, 1]) {
      o(0x352922, sign * 0.048, y + 0.787, 0.151, 0.013, 0.011, 0.009)
      o(skin, sign * 0.128, y + 0.751, 0.016, 0.023, 0.04, 0.022)
      o(coat, sign * 0.214, y + 0.349, 0.025, 0.076, 0.212, 0.082, -0.12)
      o(coat, sign * 0.222, y + 0.114, sit ? 0.205 : 0.086, 0.064, 0.195, 0.066, sit ? -1.12 : -0.21)
      o(skin, sign * 0.211, y + (sit ? 0.056 : -0.063), sit ? 0.36 : 0.128, 0.05, 0.08, 0.052)
      o(0x263342, sign * 0.108, y - (sit ? 0.04 : 0.18), sit ? 0.16 : 0, 0.108, 0.29, 0.107, sit ? 1.55 : 0)
      o(0x212938, sign * 0.118, 0.3, sit ? 0.366 : 0, 0.08, 0.276, 0.087)
      o(0x171b20, sign * 0.118, 0.075, sit ? 0.432 : 0.06, 0.094, 0.073, 0.158)
      o(0xc0b9a4, sign * 0.118, 0.027, sit ? 0.432 : 0.06, 0.093, 0.025, 0.157)
    }
  })
}
let actors, patrol, weatherFx, feed
function put(root, m, x, y, z, a = 0) {
  if (m.parent !== root) root.add(m)
  m.position.set(x, y, z)
  m.rotation.y = a
  m.visible = true
  return m
}
function particles(count, range, size, color) {
  const points = []
  for (let i = 0; i < count; i++) for (let j = 0; j < 3; j++) points.push((Math.random() - 0.5) * range)
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  return new T.Points(
    geo,
    new T.PointsMaterial({ size, color, transparent: true, opacity: 0.75, depthWrite: false }),
  )
}
function init() {
  const box = (c, w, y, d) => sculpture((o) => o(c, 0, 0, 0, w, y, d, 0, true))
  const cat = sculpture((o) => {
    o(0xc57e42, 0, 0.17, 0, 0.12, 0.14, 0.213)
    o(0xe5a566, 0, 0.322, 0.13, 0.119, 0.114, 0.106)
    for (const s of [-1, 1]) {
      o(0xc57e42, 0.066 * s, 0.414, 0.123, 0.038, 0.063, 0.038)
      o(0x233926, 0.046 * s, 0.336, 0.225, 0.013, 0.014, 0.012)
      o(0xffe5c9, 0.065 * s, 0.06, 0.129, 0.033, 0.059, 0.049)
    }
    o(0xc57e42, 0, 0.24, -0.202, 0.03, 0.185, 0.035, -0.45)
  })
  const poster = document.createElement('canvas')
  poster.width = 512
  poster.height = 384
  const c = poster.getContext('2d')
  c.fillStyle = '#f7efd0'
  c.fillRect(0, 0, 512, 384)
  c.fillStyle = '#902825'
  c.textAlign = 'center'
  c.font = 'bold 36px Arial'
  ;['В кв. 152 устроили', 'притон!', 'Вызываю', 'участкового!'].forEach((line, i) =>
    c.fillText(line, 256, 93 + i * 69),
  )
  const notice = new T.Mesh(
    new T.PlaneGeometry(0.85, 0.64),
    new T.MeshBasicMaterial({ map: new T.CanvasTexture(poster), side: 2 }),
  )
  const aura = person(6)
  aura.material = new T.MeshBasicMaterial({
    color: 0xff8438,
    transparent: true,
    opacity: 0.36,
    depthTest: false,
    depthWrite: false,
  })
  aura.renderOrder = 42
  const mess = sculpture((o) => {
    for (let j = 0; j < 8; j++) {
      const x = Math.sin(j * 5) * 0.55,
        z = Math.cos(j * 3) * 0.45
      if (j % 2) o(0x963527, x, 0.096, z, 0.05, 0.1, 0.05)
      else o(0xb88b5a, x, 0.038, z, 0.185, 0.035, 0.185, 0, true)
    }
  })
  const vermin = sculpture((o) => {
    for (let j = 0; j < 17; j++)
      o(0x401e13, Math.sin(j * 2) * 0.7, 0.013, Math.cos(j * 5) * 0.42, 0.019, 0.012, 0.041)
  })
  const wall = sculpture((o) => {
    for (let j = 0; j < 4; j++)
      o(j % 2 ? 0xe4cdaa : 0xa88462, 0, 0.146 + j * 0.255, 0, 0.63, 0.19, 0.272, j * 0.14)
  })
  return {
    standing: team.map((_, i) => person(i)),
    seated: team.map((_, i) => person(i, true)),
    aura,
    cat,
    notice,
    mess,
    vermin,
    wall,
    pad: box(0x1e2530, 0.159, 0.041, 0.076),
    snack: box(0xd09446, 0.09, 0.037, 0.086),
    wire: sculpture((o) => {
      o(0x635342, 0, 0.055, 0, 0.52, 0.004, 0.004, 0, true)
      for (let i = 0; i < 3; i++) o(0xbababa, i * 0.15, 0.084, 0, 0.05, 0.086, 0.05)
    }),
    bags: sculpture((o) => {
      for (let i = 0; i < 2; i++) {
        o(0x233e39, i * 0.34, 0.242, 0, 0.22, 0.265, 0.22)
        o(0x33413c, i * 0.34, 0.507, 0, 0.064, 0.045, 0.068)
      }
    }),
    ball: sculpture((o) => o(0xfdedd3, 0, 0, 0, 0.12, 0.12, 0.12)),
    crowd: [person(6, true), person(6, true)],
    inspector: person(3),
    dust: particles(140, 1.7, 0.019, 0xd7bf9c),
    fire: particles(250, 4, 0.087, 0xffb548),
    trash: box(0x285450, 0.62, 0.48, 0.54),
    loot: box(0xc58932, 0.27, 0.15, 0.19),
    markers: [cat, person(3), box(0xfabb00, 0.28, 0.2, 0.2)].map((m) => {
      const a = m.clone()
      a.material = aura.material
      a.renderOrder = 41
      return a
    }),
  }
}
// Attach nameplate and equipment once to the same actor seen in the elevator mirrors.
function outfit(actor, name) {
  const canvas = document.createElement('canvas')
  canvas.width = 384
  canvas.height = 72
  const c = canvas.getContext('2d')
  c.fillStyle = '#111823de'
  c.beginPath()
  c.roundRect(0, 0, 384, 72, 26)
  c.fill()
  c.font = 'bold 34px Arial'
  c.fillStyle = '#fff1d3'
  c.textAlign = 'center'
  c.fillText(name, 192, 48, 350)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const tag = new T.Sprite(
    new T.SpriteMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }),
  )
  tag.position.y = 2.03
  tag.scale.set(1.02, 0.19, 1)
  const gear = new T.Group()
  gear.position.set(-0.211, 0.87, 0.18)
  const phone = new T.Mesh(
    new T.BoxGeometry(0.092, 0.183, 0.022),
    new T.MeshStandardMaterial({ color: 0x22222c }),
  )
  phone.rotation.x = -0.4
  phone.position.y = 0.052
  const glass = new T.Mesh(new T.PlaneGeometry(0.08, 0.161), new T.MeshBasicMaterial({ color: 0x7bb3eb }))
  glass.rotation.y = Math.PI
  glass.position.z = -0.012
  phone.add(glass)
  const torch = new T.Mesh(
    new T.CylinderGeometry(0.039, 0.024, 0.215, 12),
    new T.MeshStandardMaterial({ color: 0x292832 }),
  )
  torch.rotation.x = Math.PI / 2
  const beam = new T.Mesh(
    new T.CylinderGeometry(0.03, 0.75, 3.4, 20, 1, true),
    new T.MeshBasicMaterial({
      color: 0xffefbf,
      transparent: true,
      opacity: 0.1,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  )
  beam.rotation.z = Math.PI
  beam.position.y = 1.81
  const lens = new T.Mesh(new T.SphereGeometry(0.036, 10, 6), new T.MeshBasicMaterial({ color: 0xfff5cb }))
  lens.position.y = 0.107
  torch.add(beam, lens)
  gear.add(phone, torch)
  actor.add(tag, gear)
  return { tag, gear, phone, torch, beam, lens }
}
function drawFriends(dt, flat) {
  if (!network.live) return
  const here = zone()
  for (const player of network.players) {
    if (player.id === network.me) continue
    const v = network.poses.get(player.id)
    const a = actors.standing[player.role]
    if (!v || v.zone !== here || Math.hypot(v.x - p.x, v.y - p.y, v.z - p.z) < 0.36) continue
    const kit = (a.userData.equipment ??= outfit(a, player.name))
    const alpha = 1 - Math.exp(-17 * dt)
    const step = v.moving ? Math.sin(clock * (v.run ? 16 : 10)) : 0
    const root = flat?.scene || scene
    if (a.parent !== root || a.position.distanceToSquared(v) > 9) put(root, a, v.x, v.y, v.z, v.yaw + Math.PI)
    a.visible = true
    a.position.lerp(v, alpha)
    a.position.y += step * 0.025 * alpha
    const turn = v.yaw + Math.PI - a.rotation.y
    a.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * alpha
    a.rotation.z = step * (v.run ? 0.055 : 0.025)
    a.scale.y += ((v.crouch ? 0.68 : 1) - a.scale.y) * alpha
    kit.gear.rotation.x = -v.pitch
    kit.phone.visible = v.item === 'phone'
    kit.torch.visible = v.item === 'flashlight'
    kit.beam.visible = kit.lens.visible = !!v.beam
  }
}
function drawSquad(room) {
  const { standing, seated } = actors
  for (let i = 0; i < 6; i++) {
    const a = standing[i],
      b = seated[i]
    a.visible = b.visible = false
    if (network.live && occupied(i)) continue
    if (a.userData.equipment) {
      a.userData.equipment.tag.visible = a.userData.equipment.gear.visible = false
      a.scale.y = 1
      a.rotation.z = 0
    }
    if (i === g.id || g.hidden || (network.live && !network.bots)) continue
    if (g.escort === i && !room) {
      const inCab = riding()
      const yaw = cam.rotation.y
      put(
        scene,
        a,
        p.x + (inCab ? -0.26 : Math.sin(yaw)),
        p.y,
        p.z + (inCab ? -0.42 : Math.cos(yaw)),
        yaw + Math.PI,
      )
      continue
    }
    if (room?.num !== 152) continue
    const seat = i % 3,
      side = i < 3
    let x,
      z,
      turn,
      mesh = a
    if (side && !room.studio.bed.t) {
      mesh = b
      x = 7.08
      z = 3.41 + seat * 0.97
      turn = 1.57
    } else {
      const spots = [
        [9.8, 2.1, -1.5],
        [8.9, 7.54, 3.1],
        [13.83, 5.9, 1.3],
        [3.13, 4.52, 3],
        [9.5, 5.1, 1.65],
        [14.36, 3.4, 1.5],
      ]
      ;[x, z, turn] = spots[i]
    }
    if (i === 4 && g.botGame) {
      x = 9.9
      z = 4.8
      turn = 1.7
    }
    if (g.members[i].eating > g.elapsed) {
      x = 3.92
      z = 2
      turn = -1.57
      mesh = a
    }
    if (Math.hypot(cam.position.x - x, cam.position.z - z) < 0.72) continue
    if (i === 4 && g.botGame) put(room.scene, actors.pad, x + 0.28, 1.02, z, turn)
    if (g.members[i].eating > g.elapsed)
      put(room.scene, actors.snack, x - 0.29, 1.31 + Math.sin(clock * 3) * 0.21, z)
    put(room.scene, mesh, x, 0.004 * Math.sin(clock * 2 + i), z, turn + 0.064 * Math.sin(0.8 * clock + i))
  }
}
export function mirrorPlayer(show) {
  if (!actors || !g.active || h.flatWorld) return
  const actor = actors.standing[g.id]
  if (show) put(scene, actor, p.x, p.y, p.z, cam.rotation.y + Math.PI)
  else actor.visible = false
}
function granny(dt, room) {
  const out = g.away || g.patrol || g.decoy || g.stars === 4 || g.event?.type === 'hold'
  if (patrol) patrol.base.visible = false
  const base = homes.get(152)
  if (!base) return
  if (out && !patrol) {
    patrol = base.makePatrol()
    const cane = new T.Mesh(
      new T.CylinderGeometry(0.019, 0.021, 1.02),
      new T.MeshStandardMaterial({ color: 0x774123 }),
    )
    cane.position.set(0.34, 0.51, 0.18)
    patrol.base.add(cane)
    const lamp = new T.Mesh(new T.SphereGeometry(0.048, 10, 6), new T.MeshBasicMaterial({ color: 0xffeda2 }))
    lamp.position.set(-0.3, 0.95, 0.25)
    patrol.base.add(lamp)
  }
  let x = -0.49,
    y = 16.5,
    z = entrances[2] - 6.38,
    angle = -1.57
  if (g.away) {
    x = 16
    y = 0
    z = -13
    angle = 3
  } else if (g.decoy) {
    x = 4.35
    y = 12
    z = entrances[2] + 0.7
  } else if (g.stars === 4) {
    x = 4.38
    y = 0
    z = entrances[2] - 0.7
  } else if (g.patrol > 0) {
    const path = [
      [0, 13.5, -6.38],
      [0, 13.5, -0.85],
      [3.85, 15, -0.85],
      [3.85, 15, 0.85],
      [0, 16.5, 0.85],
      [0, 16.5, -6.38],
    ]
    const step = Math.max(0, 5 - g.patrol / 3),
      idx = Math.floor(step),
      a = path[idx],
      b = path[idx + 1]
    const pos = a.map((v, i) => v + (b[i] - v) * (step - idx))
    x = pos[0]
    y = pos[1]
    z = entrances[2] + pos[2]
    angle = Math.atan2(b[0] - a[0], b[2] - a[2])
  }
  if (out && (g.away || p.entrance === 2)) {
    if (g.event?.type === 'hold') x = -0.62 + 0.06 * Math.sin(clock * 7)
    put(scene, patrol.base, x, y, z, angle)
    patrol.pose(dt, clock, g.patrol ? 1 : 0, 1, 0)
  }
  if (g.id === 3 && !g.away) {
    if (room?.num === 152)
      put(
        room.scene,
        actors.aura,
        out ? 4.57 : g.seconds < 90 ? 2.6 : 14,
        -3,
        out ? 12 : g.seconds < 90 ? 3 : 6.7,
      )
    else if (!room && (level() >= 3 || Math.abs(y - p.y) < 4)) put(scene, actors.aura, x, y, z, angle)
  }
}
export function drawActors(dt) {
  if (!g.active) return
  if (!actors) {
    actors = init()
    actors.all = Object.values(actors).flat()
  }
  const rattle = g.event?.type === 'hold' || (g.patrol > 0 && g.patrol < 1.1)
  for (const handle of entranceHandles) handle.rotation.z = rattle ? 0.37 * Math.abs(Math.sin(clock * 9)) : 0
  for (const m of actors.all) m.visible = false
  const room = h.flatWorld
  drawSquad(room)
  drawFriends(dt, room)
  granny(dt, room)
  if (room) {
    apartmentWeather(room)
    room.fill.intensity = outage() ? 0.045 : night() ? 0.38 : room.num === 145 ? 0.61 : 1.04
    if (room.num === 152) {
      if (g.mess > 15) put(room.scene, actors.mess, 9.3, 0, 4.5)
      if (g.mess > 70) put(room.scene, actors.vermin, 3.5 + 0.25 * Math.sin(clock * 3), 0, 3)
      if (g.shake) put(room.scene, actors.dust, p.x, 1 + g.shake * 1.6, p.z - 1)
      if (g.trash) put(room.scene, actors.bags, 5.23, 0, 11.97)
      if (g.wall) put(room.scene, actors.wall, 4.57, 0, 11.98)
      if (g.fire) {
        const a = put(room.scene, actors.fire, 9, 4, -7, clock)
        a.scale.setScalar(1 + (g.fire % 2))
      }
    }
  }
  if (g.ballTime)
    put(
      room?.scene || scene,
      actors.ball,
      p.x - Math.sin(cam.rotation.y) * (3 - g.ballTime) * 1.8,
      p.y + 0.14 + Math.abs(Math.sin(g.ballTime * 6)) * 0.65,
      p.z - Math.cos(cam.rotation.y) * (3 - g.ballTime) * 1.8,
    )
  const origin = entrances[2]
  if (g.juggle && room?.num === 152 && !g.hidden && !g.ballTime)
    put(room.scene, actors.ball, 7.74, 0.13 + Math.abs(Math.sin(clock * 6)) * 0.53, 4.35)
  if (g.stars === 4) put(scene, actors.notice, 1.27, 1.55, origin - 4.6, -Math.PI / 2)
  if (g.wire) put(scene, actors.wire, 0.42, 13.5, origin - 0.9)
  if (g.day >= 20) put(scene, actors.cat, 0.92, 16.5, origin - 6.58, -1.5)
  if (g.event && ['police', 'inspector', 'neighbor'].includes(g.event.type))
    put(
      scene,
      actors.inspector,
      g.event.type === 'neighbor' ? 3.8 : 0.1,
      g.event.type === 'neighbor' ? p.y : 16.5,
      g.event.type === 'neighbor' ? p.z : origin - 6.38,
      -1.57,
    )
  put(scene, actors.trash, 16.65, 0.48, -10.5)
  if (g.stash) put(scene, actors.loot, stadiumPoint[0], 0.15, stadiumPoint[1] + 14)
  if (g.id === 3 && level() >= 3 && !room)
    for (const [i, m] of [actors.cat, actors.inspector, actors.loot].entries())
      if (m.visible) put(scene, actors.markers[i], ...m.position.toArray(), m.rotation.y)
  if (g.day >= 50 && !night()) actors.crowd.forEach((a, i) => put(scene, a, 16.4, 0, -13.5 + i * 0.8, -1.57))
}
function apartmentWeather(room) {
  if (!room.precip) {
    room.precip = particles(1700, 18, 0.03, 0xc3d4e6)
    room.scene.add(room.precip)
  }
  const rain = room.precip
  rain.position.set(8.8, 1, -12)
  rain.visible = p.z < 8.7 && g.weather !== 'Туман'
  if (rain.visible) fall(rain, 18, g.day >= 70)
}
export function weather() {
  if (!weatherFx) {
    const rain = particles(1500, 23, 0.025, 0xb9cede)
    const points = []
    for (let floor = 0; floor < 8; floor++)
      for (let row = 0; row < 8; row++)
        for (let i = 0; i <= 12; i++)
          points.push(0, 3 * floor - 0.23 * Math.sin((i * Math.PI) / 12), row * 4 + i * 0.15)
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    const lights = new T.Points(
      geometry,
      new T.PointsMaterial({ color: 0xffbe63, size: 0.085, blending: T.AdditiveBlending, transparent: true }),
    )
    weatherFx = { rain, lights }
  }
  const { rain, lights } = weatherFx,
    snow = g.day >= 70
  rain.visible = lights.visible = false
  const day = session.started && !night()
  skyDome.material.color.setScalar(day ? 13 : 1)
  if (!p.out && session.started) return
  if (g.weather === 'Туман') {
    if (tier) scene.fog.density = 0.063
    else scene.fog.far = 26
  }
  if (g.day >= 90) {
    put(scene, lights, 11.2, 3, -32)
    lights.material.opacity = 0.81 + 0.18 * Math.sin(clock * 4)
  }
  if (g.weather === 'Туман') return
  put(scene, rain, cam.position.x, cam.position.y, cam.position.z)
  fall(rain, 23, snow)
}
function fall(rain, range, snow) {
  rain.material.size = snow ? 0.047 : 0.019
  const pos = rain.geometry.attributes.position
  if (!rain.userData.seed) rain.userData.seed = pos.array.slice()
  for (let i = 1; i < pos.array.length; i += 3)
    pos.array[i] = range / 2 - ((rain.userData.seed[i] + range / 2 + clock * (snow ? 1.4 : 10)) % range)
  pos.needsUpdate = true
}
export function cameraWidget(ctx) {
  if (!feed) {
    const rt = new comp.renderTarget1.constructor(128, 80, { colorSpace: T.SRGBColorSpace })
    const camera = new T.PerspectiveCamera(88, 1.6, 0.04, 12)
    const canvas = document.createElement('canvas')
    canvas.width = 128
    canvas.height = 80
    feed = { rt, camera, canvas, data: new Uint8Array(128 * 80 * 4) }
  }
  const { rt, camera, canvas, data } = feed,
    prev = r.getRenderTarget(),
    floor = floors[5],
    old = floor.visible,
    z = floor.position.z
  camera.position.set(-0.95, 18, entrances[2] - 6.38)
  camera.rotation.y = -Math.PI / 2
  try {
    floor.visible = true
    floor.position.z = entrances[2]
    r.setRenderTarget(rt)
    r.render(scene, camera)
    r.readRenderTargetPixels(rt, 0, 0, 128, 80, data)
  } finally {
    r.setRenderTarget(prev)
    floor.visible = old
    floor.position.z = z
  }
  canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(data.buffer), 128, 80), 0, 0)
  ctx.save()
  ctx.translate(260, 617)
  ctx.scale(1, -1)
  ctx.drawImage(canvas, 0, 0, 112, 74)
  ctx.restore()
  ctx.fillStyle = '#ffb277'
  ctx.font = 'bold 14px Arial'
  ctx.textAlign = 'center'
  ctx.fillText('● Глазок', 315, 536)
}
