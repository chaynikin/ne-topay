import { WB } from './delivery.js'
import { grannyPosition } from './pursuit.js'
import { grannyPace, patrolSeconds, flight, hallway, resident, treadY, walk } from './stairs.js'
import { character, football } from './characters.js'
import { order } from './ui.js'
import { room as network, occupied } from './coop.js'
import { zone } from './sync.js'
import { T } from './vendor/three.js'
import { game as g, team, displayTeam, level, night, outage } from './campaign.js'
import { playerState as p, interior as h, session } from './state.js'
import { scene, warnPlayer, tone, cam, r, comp, tier, clock, skyDome } from './main.js'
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
// The thermal overlay shares the same articulated geometry without nameplates.
function silhouette(id, material) {
  const model = character(id)
  model.traverse((m) => {
    if (!m.isMesh) return
    m.material = material
    m.renderOrder = 42
  })
  return model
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
  c.font = 'bold 36px Tsap-Tsarap, sans-serif'
  ;['В кв. 152 устроили', 'притон!', 'Вызываю', 'участкового!'].forEach((line, i) =>
    c.fillText(line, 256, 93 + i * 69),
  )
  const notice = new T.Mesh(
    new T.PlaneGeometry(0.85, 0.64),
    new T.MeshBasicMaterial({ map: new T.CanvasTexture(poster), side: 2 }),
  )
  const thermal = new T.MeshBasicMaterial({
    color: 0xff8438,
    transparent: true,
    opacity: 0.36,
    depthTest: false,
    depthWrite: false,
  })
  const aura = silhouette('rose', thermal)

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
    standing: team.map((_, i) => character(i)),
    seated: team.map((_, i) => character(i, true)),
    aura,
    thermal,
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
    ball: football(),
    pitch: football(),
    crowd: [character('rose', true), character('lilac', true)],
    visitors: new Map(),
    dust: [0, 1].map(() => particles(85, 1, 0.014, 0xd7bf9c)),
    fire: particles(250, 4, 0.087, 0xffb548),
    trash: box(0x285450, 0.62, 0.48, 0.54),
    loot: box(0xc58932, 0.27, 0.15, 0.19),
    markers: [cat, silhouette('inspector', thermal), box(0xfabb00, 0.28, 0.2, 0.2)].map((m) => {
      const a = m.clone()
      if (a.isMesh) a.material = thermal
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
  c.font = 'bold 34px Tsap-Tsarap, sans-serif'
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
  gear.position.set(0.032, -0.337, 0.016)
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
  actor.add(tag)
  actor.getObjectByName('fore-1').add(gear)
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
    const motion = (a.userData.motion ??= { speed: 0, crouch: 0 })
    motion.speed += ((v.moving ? (v.run ? 1.4 : 1) : 0) - motion.speed) * alpha
    motion.crouch += (Number(!!v.crouch) - motion.crouch) * alpha
    a.pose(clock + player.role, motion.speed, motion.crouch, v.jump)
    kit.tag.visible = kit.gear.visible = true
    kit.tag.position.y = v.crouch ? 1.63 : 2.03
    kit.gear.rotation.x = -v.pitch - kit.gear.parent.rotation.x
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
      a.userData.equipment.tag.position.y = 2.03
      a.rotation.z = 0
    }
    if (i === g.id || g.hidden || (network.live && !network.bots)) continue
    if (g.escort === i && !room) {
      a.pose(clock, p.speed ? 1 : 0)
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
    mesh.pose(clock + i)
    put(room.scene, mesh, x, 0.004 * Math.sin(clock * 2 + i), z, turn + 0.064 * Math.sin(0.8 * clock + i))
  }
}
export function mirrorPlayer(show) {
  if (!actors || !g.active) return
  const actor = actors.standing[g.id]
  if (show) {
    actor.pose(clock, p.speed ? (p.sprinting ? 1.4 : 1) : 0, p.crouching, !!g.jump)
    put(h.flatWorld?.scene || scene, actor, p.x, p.y, p.z, cam.rotation.y + Math.PI)
  } else actor.visible = false
}
function granny(dt, room) {
  const out = g.chase || g.away || g.patrol || g.decoy || g.stars === 4 || g.event?.type === 'hold'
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
  const position = grannyPosition()
  const { x, y, z, angle } = position || { x: 0, y: 13.5, z: entrances[2] - 6.38, angle: 0 }
  if (g.chase && position.zone === zone() && lastWarning !== g.chase.shout) {
    lastWarning = g.chase.shout
    warnPlayer()
  }
  if (out && position.zone === zone()) {
    put(room?.scene || scene, patrol.base, x, position.zone === 2 ? treadY(y) : y, z, angle)
    const moving = g.chase ? g.chase.moving : g.patrol > 0 && g.patrol <= patrolSeconds
    patrol.pose(dt, clock, moving ? 1 : 0, 1, 0)
    const step = Math.floor(clock * grannyPace * (g.chase ? 3.8 : 2.2))
    if (moving && lastStep !== step) {
      lastStep = step
      tone('danger', 109, 0.2, 0.19 / (1 + Math.hypot(x - p.x, y - p.y, z - p.z) * 0.25), 'triangle', 38)
    }
  }
  if (g.id === 3 && !g.away) {
    actors.thermal.opacity = p.thermalUntil > clock ? 0.67 + 0.16 * Math.sin(clock * 8) : 0.36
    if (room?.num === 152)
      put(
        room.scene,
        actors.aura,
        out ? 4.57 : g.seconds < 90 ? 2.6 : 14,
        -3,
        out ? 12 : g.seconds < 90 ? 3 : 6.7,
      )
    else if (!room && (p.thermalUntil > clock || level() >= 3 || Math.abs(y - p.y) < 4))
      put(scene, actors.aura, x, y, z, angle)
  }
}
let lastShake = 0,
  lastStep = -1,
  lastWarning = 0
export function drawActors(dt) {
  if (!g.active) return
  if (!actors) {
    actors = init()
    actors.all = Object.values(actors)
      .flat()
      .filter((m) => m.isObject3D)
  }
  const rattle = g.event?.type === 'hold' || (g.patrol > 0 && g.patrol < 1.1)
  for (const handle of entranceHandles) handle.rotation.z = rattle ? 0.37 * Math.abs(Math.sin(clock * 9)) : 0
  for (const m of actors.all) m.visible = false
  for (const m of actors.visitors.values()) m.visible = false
  const room = h.flatWorld
  actors.standing[1].heldBall.visible = actors.seated[1].heldBall.visible = !g.ballTime && !g.juggle
  drawSquad(room)
  drawFriends(dt, room)
  granny(dt, room)
  if (g.shake > lastShake) {
    for (const delay of [0, 320, 640, 960])
      setTimeout(() => {
        if (session.paused && !network.live) return
        for (const [freq, decay, volume] of [
          [178, 0.55, 0.17],
          [564, 0.78, 0.14],
          [1437, 0.48, 0.1],
          [3021, 0.17, 0.06],
        ])
          tone('danger', freq, decay, volume)
        setTimeout(() => tone('danger', 564, 0.48, 0.05), 84)
      }, delay)
  }
  lastShake = g.shake
  if (room) {
    apartmentWeather(room)
    room.fill.intensity = outage() ? 0.045 : night() ? 0.38 : room.num === 145 ? 0.61 : 1.04
    if (room.num === 152) {
      if (g.mess > 15) put(room.scene, actors.mess, 9.3, 0, 4.5)
      if (g.mess > 70) put(room.scene, actors.vermin, 3.5 + 0.25 * Math.sin(clock * 3), 0, 3)
      if (g.shake)
        [2.95, 14.43].forEach((x, i) => {
          const dust = put(room.scene, actors.dust[i], x, 0.64 + 0.06 * Math.sin(clock * 51), 0.37)
          dust.scale.set(i ? 3.8 : 2.2, 0.64, 0.31)
        })
      if (g.trash) put(room.scene, actors.bags, 5.23, 0, 11.97)
      if (g.wall) put(room.scene, actors.wall, 4.57, 0, 11.98)
      if (g.fire) {
        const a = put(room.scene, actors.fire, 9, 4, -7, clock)
        a.scale.setScalar(1 + (g.fire % 2))
      }
    }
  }
  if (p.out && g.pitch) {
    const b = g.pitch
    put(scene, actors.pitch, stadiumPoint[0] + b.x, b.y, stadiumPoint[1] + b.z)
    actors.pitch.rotation.set(b.spinX, 0, b.spinZ)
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
  const visitor = (id, x, y, z, angle, speed = 0) => {
    if (!actors.visitors.has(id)) actors.visitors.set(id, character(id))
    const m = actors.visitors.get(id)
    m.pose(clock, speed)
    return put(scene, m, x, y, z, angle)
  }
  let inspector
  if (!room && p.entrance === 2 && !p.out) {
    const visit = (id, pos, moving) =>
      visitor(id, pos.x, treadY(pos.y), origin + pos.z, pos.angle, moving ? 1 : 0)
    for (const [id, floor] of [
      ['lyuba', 3],
      ['drill', 7],
    ]) {
      const stopped = id === 'drill' && g.event?.type === 'neighbor'
      const pos = stopped ? g.event.spot : resident(floor, g.elapsed)
      if (pos && Math.abs(pos.y - p.y) < 5) {
        const actor = visit(id, pos, !stopped && pos.moving)
        if (stopped) inspector = actor
      }
    }
    const approach = [...flight(5).slice(4), hallway(6)]
    if (['police', 'inspector'].includes(g.event?.type)) {
      const duration = g.event.type === 'police' ? 60 : 15
      const t = (duration - g.event.left) / 5
      inspector = visit(g.event.type, walk(approach, t), t < 1)
    }
    if (order && order.shop !== WB && !order.rope && order.time <= 6) {
      // Leave space beside the door for an overlapping inspection.
      const spot = walk(approach, 1 - order.time / 6)
      if (inspector && spot.z < -5.3) spot.x += 0.53 * Math.min(1, -5.3 - spot.z)
      visit(order.shop === 0 ? 'pizza' : 'grocery', spot, order.time)
    }
  }
  if (!room && p.out && order?.rope && order.time <= 3)
    visitor(order.shop === 0 ? 'pizza' : 'grocery', 14.8, 0, origin, -1.57)
  if (!room && p.out && !night()) {
    visitor('misha', 15.18, 0, -10.6, -1.5 + 0.34 * Math.sin(clock * 2))
    for (const [i, id] of ['walker', 'commuter'].entries()) {
      const t = (clock * 1.22 + 39 * i) % 80
      visitor(id, 13.1 + i, 0, 6 - Math.abs(t - 40), t < 40 ? 0 : Math.PI, 1)
    }
  }
  put(scene, actors.trash, 16.65, 0.48, -10.5)
  if (g.stash) put(scene, actors.loot, stadiumPoint[0], 0.15, stadiumPoint[1] + 14)
  if (g.id === 3 && (level() >= 3 || p.thermalUntil > clock) && !room)
    for (const [i, m] of [actors.cat, inspector, actors.loot].entries())
      if (m?.visible) put(scene, actors.markers[i], ...m.position.toArray(), m.rotation.y)
  if (g.day >= 50 && !night())
    actors.crowd.forEach((a, i) => {
      a.pose(clock + i * 2)
      put(scene, a, 16.4, 0, -13.5 + i * 0.8, -1.57 + (i ? -0.23 : 0.23))
    })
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
  ctx.font = 'bold 14px Tsap-Tsarap, sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('● Глазок', 315, 536)
}

// Render through the game's existing WebGL context. Only the two preview
// sizes are retained, so reopening setup never allocates another renderer.
const previews = new Map()
export function drawPortraits(cards, full = false) {
  let portraits = previews.get(full)
  if (!portraits) {
    const w = 300,
      h = 340
    const stage = new T.Scene()
    const eye = new T.PerspectiveCamera(26, w / h, 0.05, 5)
    eye.position.set(0, 1.57, full ? 4.35 : 1.62)
    eye.lookAt(0, full ? 0.94 : 1.45, 0)
    const key = new T.DirectionalLight(0xffe6ce, 2.25)
    key.position.set(2, 4, 3)
    const rim = new T.DirectionalLight(0xbcdcff, 3.4)
    rim.position.set(-2, 2, -2)
    stage.add(key, rim, new T.HemisphereLight(0xfff5e8, 0x97878b, 1.7))
    const rt = new comp.renderTarget1.constructor(w, h, { colorSpace: T.SRGBColorSpace })
    const prev = r.getRenderTarget(),
      alpha = r.getClearAlpha()
    const data = new Uint8Array(w * h * 4)
    try {
      r.setRenderTarget(rt)
      r.setClearAlpha(0)
      portraits = displayTeam.map(([i]) => {
        const actor = character(i)
        actor.rotation.y = full ? -0.52 : -0.22
        if (i === 0) actor.getObjectByName('fore1').rotation.x = -1.42
        stage.add(actor)
        r.render(stage, eye)
        r.readRenderTargetPixels(rt, 0, 0, w, h, data)
        stage.remove(actor)
        const pixels = new ImageData(w, h)
        for (let y = 0; y < h; y++)
          pixels.data.set(data.subarray(y * w * 4, (y + 1) * w * 4), (h - y - 1) * w * 4)
        return pixels
      })
    } finally {
      r.setRenderTarget(prev)
      r.setClearAlpha(alpha)
      rt.dispose()
    }
    previews.set(full, portraits)
  }
  cards.forEach((canvas, i) => canvas.getContext('2d').putImageData(portraits[i], 0, 0))
}
