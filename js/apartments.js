import { modelSlot, surfaceSlot } from './assets.js'
import { phoneWalkRate } from './stairs.js'
import { WB } from './delivery.js'
import { room as network } from './coop.js'
import { game, outage, addNoise } from './campaign.js'
import { hoist } from './gameplay.js'
import { mirrorPlayer } from './actors.js'
import { buildGranny } from './granny.js'
import { streetView } from './street.js'
import { glazing, aimWindows, moveWindows, obstructs } from './windows.js'
import { doorRange, $, PI, V, clamp, buses, prefs, keyName } from './config.js'
import {
  scene,
  cam,
  r,
  controls,
  comp,
  mobile,
  high,
  tier,
  audio,
  hum,
  wind,
  resize,
  buzz,
  uiTone,
  sound,
  beam,
  sparkles,
  tone,
  clock,
} from './main.js'
import { session, playerState, drawing, audioNodes, interior } from './state.js'
import {
  canvas,
  flat,
  lamp,
  green,
  group,
  at,
  obj,
  box,
  oval,
  bar,
  label,
  point,
  spot,
  halo,
  dynamic,
  bells,
  door as entranceDoor,
  keyCylinders,
  mould,
  rim,
  disc,
  brass,
  reflectionCam,
  rounded,
  entrances,
} from './world.js'
import { aimingAtCylinder, arms, height, clear, nearEdge } from './player.js'
import { say, order, speakerOn, speakerPlaced, bag, messages, take, showSheet } from './ui.js'
import { T } from './vendor/three.js'

export const homes = new Map()

let keyTurn = null
function turnKey(cylinder) {
  if (keyTurn || interior.crossing) return
  if (!bag.includes('key152')) return say('Нужен ключ Дани')
  keyTurn = { cylinder, t: 0 }
  cylinder.key.visible = true
  sound(1150, 0.092, 0.084, 'triangle', 387)
}

function advanceLocks(dt) {
  if (keyTurn) {
    const { cylinder } = keyTurn
    const t = (keyTurn.t = Math.min(1, keyTurn.t + dt / 0.61))
    const start = interior.locked152 ? 1 : 0
    const angle = start + (1 - 2 * start) * T.MathUtils.smoothstep(t, 0.17, 0.82)
    cylinder.key.position.z = 0.055 * (1 - Math.sin(PI * t))
    for (const c of keyCylinders) c.rotor.rotation.z = (angle * PI) / 2
    if (t === 1) {
      interior.locked152 = !interior.locked152
      cylinder.key.visible = false
      keyTurn = null
      sound(296, 0.16, 0.12, 'square', 71)
      say(interior.locked152 ? 'Закрыто на ключ' : 'Замок открыт', 950)
    }
  }
  for (const d of interior.flatWorld?.leaves || []) {
    if (!d.latch) continue
    const goal = d.latched ? PI / 2 : 0
    const diff = goal - d.latch.rotation.z
    d.latch.rotation.z += clamp(diff, -dt * 6, dt * 6)
  }
}

function lockedPrompt() {
  const text = bag.includes('key152') ? 'Заперто · Наведите на замок' : 'Нужен ключ Дани'
  return [text, () => say(text)]
}

// Measure in the floor plane. Looking up, down or crouching must not move
// the target. Only the entrance-three landing and the inside hall own a portal.
function threshold() {
  if (interior.resting || playerState.out || playerState.shop) return null
  const inside = !!interior.flatWorld
  if (
    inside
      ? playerState.x < 3.33 || playerState.z < 9.6
      : playerState.entrance !== 2 ||
        playerState.x > 1.08 ||
        !(playerState.floor === 5 || playerState.floor === 6)
  )
    return null
  const num = inside ? interior.flatWorld.num : playerState.floor === 6 ? 152 : 145
  const door = inside ? null : bells.find((b) => b.n === num)
  const dx = (inside ? 4.57 : door.x) - playerState.x,
    dz = (inside ? 12.4 : entrances[playerState.entrance] + door.z) - playerState.z
  const distance = Math.hypot(dx, dz),
    yaw = cam.rotation.y
  const facing = -Math.sin(yaw) * dx - Math.cos(yaw) * dz
  if (distance > doorRange + 1e-6) return null
  if (num === 152) {
    const lock = keyCylinders.find((c) => c.indoor === inside && aimingAtCylinder(c.rotor))
    if (keyTurn && (lock || facing >= 0.48 * distance)) return ['Поворот ключа', () => {}]
    if (lock) {
      if (!bag.includes('key152')) return lockedPrompt()
      return [interior.locked152 ? 'Открыть ключом' : 'Закрыть на ключ', () => turnKey(lock)]
    }
  }
  if (facing < 0.48 * distance) return null
  if (num === 152 && interior.locked152) return lockedPrompt()
  if (
    inside &&
    num === 152 &&
    order?.time === 0 &&
    order.shop !== WB &&
    !order.rope &&
    cam.rotation.x < -0.59
  )
    return ['Забрать заказ', () => showSheet('collect')]
  return inside
    ? ['Выйти на площадку · ' + (num === 152 ? 6 : 5) + ' этаж', () => transition(0)]
    : ['Войти в кв. ' + num, () => transition(num)]
}

function promptThreshold() {
  const portal = threshold()
  if (!portal) return false
  session.action = portal[1]
  $('aim').classList.add('focus')
  $('hint').style.top = '59%'
  $('hint').textContent = (mobile ? '' : '[' + keyName(prefs.interact) + '] ') + portal[0]
  if (interior.flatWorld?.studio) interior.flatWorld.studio.distance = 0.86
  return true
}

// Procedural textiles, joinery and finishes. World-scaled UVs keep the pattern
// consistent on both long walls and short returns, independently of tier.
// Diffuse and height use the same canvas at the active preset.
const reliefSources = new WeakMap()

function textured(m) {
  const t = m.map,
    b = t.clone()
  b.colorSpace = T.NoColorSpace
  m.bumpMap = b
  m.bumpScale = 0.007
  const pair = { full: t.image, views: [t, b] }
  reliefSources.set(t, pair)
  reliefSources.set(b, pair)
  return m
}

function fitTexture(tex, level) {
  const pair = reliefSources.get(tex)
  tex.anisotropy = [1, 2, 4, 4][level]
  if (!pair) return
  if (level < 2 && !pair.half) {
    pair.half = document.createElement('canvas')
    pair.half.width = pair.half.height = 512
    pair.half.getContext('2d').drawImage(pair.full, 0, 0, 512, 512)
  }
  if (!level && !pair.small) {
    pair.small = document.createElement('canvas')
    pair.small.width = pair.small.height = 256
    pair.small.getContext('2d').drawImage(pair.half, 0, 0, 256, 256)
  }
  const next = level === 0 ? pair.small : level === 1 ? pair.half : pair.full
  if (tex.image !== next) {
    for (const view of pair.views) {
      view.dispose()
      view.image = next
      view.needsUpdate = true
    }
  }
}

function finishes(old) {
  let s = old ? 145 : 152
  const rnd = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296
  function paint(bg, draw, grain = 12, n = 1024) {
    const t = canvas(n, n, (c) => {
      c.scale(n / 512, n / 512)
      c.fillStyle = bg
      c.fillRect(0, 0, 512, 512)
      draw?.(c)
      const pixels = c.getImageData(0, 0, n, n),
        a = pixels.data
      for (let i = 0; i < a.length; i += 4) {
        let noise = (rnd() - 0.5) * grain
        for (let j = 0; j < 3; j++) a[i + j] += noise
      }
      c.putImageData(pixels, 0, 0)
    })
    t.wrapS = t.wrapT = T.RepeatWrapping
    const m = new T.MeshStandardMaterial({ map: t, roughness: 0.83 })
    if (n === 1024) textured(m)
    return m
  }
  function pattern(m, scale) {
    m.map.repeat.set(1 / scale, 1 / scale)
    m.bumpMap?.repeat.copy(m.map.repeat)
    m.userData.metres = true
    return m
  }
  function grain(c, X, Y, w, h, dark = false) {
    c.fillStyle = rnd() > 0.5 ? 'rgba(255,215,154,' + rnd() * 0.18 + ')' : 'rgba(36,9,0,' + rnd() * 0.24 + ')'
    c.fillRect(X, Y, w, h)
    for (let j = 0; j < 95; j++) {
      c.fillStyle = rnd() < 0.5 ? '#38190123' : '#ffdba21a'
      c.fillRect(X + rnd() * w * 0.6, Y + rnd() * h, rnd() * w * 0.4, rnd() * 1.7)
    }
    for (let i = 0; i < 12; i++) {
      let y = Y + (h * (i + 0.4)) / 12
      c.strokeStyle = i % 2 ? '#380f0022' : '#ffdbb523'
      c.lineWidth = 0.25 + rnd() * 0.61
      c.beginPath()
      c.moveTo(X, y)
      c.bezierCurveTo(X + w * 0.27, y + Math.sin(i * 0.7) * 5, X + w * 0.6, y - 3, X + w, y)
      c.stroke()
    }
    if (!dark) {
      c.strokeStyle = '#32160489'
      c.lineWidth = 1.4
      c.strokeRect(X, Y, w, h)
    }
  }
  const oak = paint(
    old ? '#713f24' : '#946441',
    (c) => {
      for (let j = 0; j < 16; j++) grain(c, 0, j * 32, 512, 32, true)
    },
    18,
  )
  const boards = pattern(
    paint(
      old ? '#885637' : '#a97b5a',
      (c) => {
        if (old) {
          c.translate(256, 256)
          c.rotate(PI / 4)
          c.scale(1 / Math.SQRT2, 1 / Math.SQRT2)
          for (let i = -21; i < 19; i++)
            for (let j = -6; j <= 6; j++) {
              let X = i * 32,
                Y = (i + 8 * j) * 32
              grain(c, X, Y, 128, 32)
              c.save()
              c.translate(X + 160, Y)
              c.rotate(PI / 2)
              grain(c, 0, 0, 128, 32)
              c.restore()
            }
        } else
          for (let j = 0; j < 16; j++)
            for (let k = -1; k < 2; k++) grain(c, (j % 3) * 84 + k * 256, j * 32, 256, 32)
      },
      17,
    ),
    old ? 2.45 : 3.2,
  )
  function grid(bg, alt, diagonal, scale) {
    return pattern(
      paint(
        bg,
        (c) => {
          c.translate(256, 256)
          if (diagonal) {
            c.rotate(PI / 4)
            c.scale(Math.SQRT2, Math.SQRT2)
          }
          for (let j = -5; j < 5; j++)
            for (let i = -5; i < 5; i++) {
              c.fillStyle = (j + i) % 2 ? alt : bg
              c.fillRect(i * 64, j * 64, 64, 64)
              c.strokeStyle = '#3f322879'
              c.lineWidth = 1.4
              c.strokeRect(i * 64, j * 64, 64, 64)
              c.fillStyle = '#fffee84d'
              c.fillRect(i * 64 + 1, j * 64 + 1, 62, 1.5)
            }
        },
        13,
      ),
      scale,
    )
  }
  function flower(c, X, Y, r, col) {
    c.save()
    c.translate(X, Y)
    for (let i = 0; i < 8; i++) {
      c.rotate(PI / 4)
      c.fillStyle = col
      c.beginPath()
      c.ellipse(0, -r * 0.65, r * 0.23, r * 0.53, 0, 0, 7)
      c.fill()
    }
    c.fillStyle = '#e6ac58'
    c.beginPath()
    c.arc(0, 0, r * 0.31, 0, 7)
    c.fill()
    c.restore()
  }
  function roses(base, quilt = false) {
    return paint(
      base,
      (c) => {
        c.strokeStyle = '#81573963'
        c.lineWidth = 2
        for (let i = -4; i < 5; i++)
          for (let sign of [-1, 1]) {
            c.beginPath()
            c.moveTo(i * 128, 0)
            c.lineTo(i * 128 + sign * 512, 512)
            c.stroke()
          }
        for (let j = 0; j <= 8; j++)
          for (let i = 0; i <= 4; i++) {
            let X = i * 128 + (j % 2) * 64,
              Y = j * 64
            c.save()
            c.translate(X, Y)
            c.rotate(((i + j) % 3) * 0.61)
            for (let d of [-1, 1]) {
              c.fillStyle = '#636c3acf'
              for (let a of [-1, 1]) {
                c.beginPath()
                c.ellipse(d * 15, 12 * a, 5, 14, -d * a * 0.8, 0, 7)
                c.fill()
              }
            }
            flower(c, 0, 0, quilt ? 21 : 15, '#af5147')
            flower(c, 0, 0, 8, '#803735')
            flower(c, 17, -15, 6, '#d58f6e')
            c.restore()
          }
      },
      20,
    )
  }
  const paper = old
    ? pattern(roses('#e4bf98'), 1.8)
    : pattern(
        paint(
          '#ebe8e3',
          (c) => {
            c.strokeStyle = '#76777975'
            c.lineWidth = 2
            for (let j = 0; j < 4; j++)
              for (let i = 0; i < 4; i++) {
                c.save()
                c.translate(i * 128 + 64, j * 128 + 64)
                c.rotate((rnd() - 0.5) * 0.55)
                c.strokeRect(-58, -54, 116, 108)
                c.beginPath()
                c.moveTo(-44, -15)
                c.lineTo(-26, -6)
                c.lineTo(-13, -42)
                c.lineTo(-5, -28)
                c.lineTo(32, -40)
                c.lineTo(23, -22)
                c.lineTo(48, -6)
                c.lineTo(29, 6)
                c.lineTo(41, 32)
                c.lineTo(4, 23)
                c.lineTo(-32, 40)
                c.lineTo(-26, 12)
                c.closePath()
                c.stroke()
                c.font = 'italic 900 23px Tsap-Tsarap, sans-serif'
                c.fillStyle = '#333846a0'
                c.textAlign = 'center'
                c.fillText(['БУМ!', 'БАЦ!', '?!', 'УХ!'][(i + j) % 4], 0, 6)
                c.restore()
              }
          },
          9,
        ),
        2.15,
      )
  const brocade = roses('#9e5531')
  const rug = paint(
    '#772d22',
    (c) => {
      const colors = ['#d29d54', '#e5bd85', '#382527', '#89663f', '#3a4541']
      function diamond(X, Y, R, C) {
        c.save()
        c.translate(X, Y)
        c.rotate(PI / 4)
        c.fillStyle = C
        c.fillRect(-R, -R, R * 2, R * 2)
        c.restore()
      }
      for (let j = 0; j <= 32; j++)
        for (let i = 0; i <= 32; i++) flower(c, 16 * i, 16 * j, 4, colors[(i + j) % 5])
      for (let i = 8; i >= 1; i--) {
        diamond(256, 256, i * 15, colors[i % 5])
        for (let k = 0; k < 4; k++) {
          c.translate(512, 0)
          c.rotate(PI / 2)
          diamond(0, 0, i * 17, colors[i % 5])
          for (let j = 0; j < i; j++) flower(c, 256 + 20 * j, 256 - 20 * (i - j), 7, colors[(i + 2) % 5])
        }
      }
      for (let i of [3, 10, 19, 41, 52, 59]) {
        c.lineWidth = i === 41 ? 30 : 4
        c.strokeStyle = i === 41 ? '#41242a' : colors[i % 5]
        c.strokeRect(i, i, 512 - i * 2, 512 - i * 2)
      }
      for (let j = 0; j < 4; j++) {
        c.translate(512, 0)
        c.rotate(PI / 2)
        for (let i = 0; i < 22; i++) flower(c, 36 + i * 21, 36, 11, colors[i % 2])
      }
    },
    38,
  )
  const lace = paint(
    '#fff2d6',
    (c) => {
      c.clearRect(0, 0, 512, 512)
      c.strokeStyle = '#fff4dc'
      c.lineWidth = 2
      for (let i = -64; i <= 64; i++)
        for (let a of [-1, 1]) {
          c.beginPath()
          c.moveTo(i * 9, 0)
          c.lineTo(i * 9 + a * 512, 512)
          c.stroke()
        }
      for (let i = 0; i < 8; i++)
        for (let j = 0; j < 8; j++) flower(c, i * 64 + 32, j * 64 + 32, 23, '#ffe9c9')
    },
    6,
  )
  lace.alphaTest = 0.38
  return {
    brocade,
    oak,
    boards,
    paper,
    rug,
    lace,
    rnd,
    paint,
    quilt: roses('#e7c595', true),
    kitchen: old ? pattern(roses('#edbe75'), 1.46) : pattern(paint('#d66033', null, 13), 1.75),
    check: grid('#eddfca', '#beaa95', true, 2.4),
    wet: grid(old ? '#859e90' : '#d7cabe', old ? '#90afa4' : '#e0d5c9', false, 1.96),
    china: grid('#fff2da', '#f7e7d2', false, 1.44),
    stone: paint('#efdecb', null, 52),
  }
}

// Bake static meshes into a few indexed draws per surface. Shared geometry
// remains untouched. Moving leaves, pickups and lights stay separate.
function bakeRoom(g) {
  g.updateWorldMatrix(true, true)
  const inverse = g.matrixWorld.clone().invert()
  const bins = new Map(),
    plain = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 })
  const remove = []
  g.traverse((o) => {
    if (!o.isMesh || o.userData.move || (o.material.transparent && !o.material.userData.batch)) return
    const m = o.material,
      mat = m.isMeshStandardMaterial && !m.map && !m.userData.finish && m.metalness === 0 ? plain : m
    if (!bins.has(mat)) bins.set(mat, [])
    const a = o.geometry.clone()
    // Extruded shapes (including the soundbar) have triangle soup. Keep every
    // material batch indexed without welding hard edges or changing shared meshes.
    if (!a.index) a.setIndex(Array.from({ length: a.attributes.position.count }, (_, i) => i))
    if (m.userData.metres && !m.bumpMap) {
      const u = a.attributes.uv,
        { x: w, y: h, z: d } = o.scale
      for (let i = 0; i < 24; i++)
        u.setXY(i, u.getX(i) * (i < 8 ? d : w), u.getY(i) * (i >= 8 && i < 16 ? d : h))
    }
    if (mat === plain) {
      const colors = new Float32Array(a.attributes.position.count * 3)
      for (let i = 0; i < colors.length; i += 3) m.color.toArray(colors, i)
      a.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    }
    a.applyMatrix4(new T.Matrix4().multiplyMatrices(inverse, o.matrixWorld))
    bins.get(mat).push(a)
    remove.push(o)
  })
  remove.forEach((o) => o.removeFromParent())
  for (let [m, meshes] of bins) {
    const mesh = new T.Mesh(T.mergeGeometries(meshes), m)
    mesh.receiveShadow = mesh.castShadow = true
    g.add(mesh)
  }
}

function movable(g) {
  bakeRoom(g)
  dynamic(g)
}

export function ensureFlat(num) {
  if (!homes.has(num)) homes.set(num, makeFlat(num))
  return homes.get(num)
}

function makeFlat(num) {
  const old = num === 145,
    roomScene = new T.Scene(),
    save = drawing.root
  drawing.root = roomScene
  roomScene.background = new T.Color(0x151825)
  roomScene.fog = new T.FogExp2(old ? 0x271916 : 0x493733, old ? 0.028 : 0.014)
  const home = { num, scene: roomScene, solid: [], targets: [], leaves: [], walls: [] }
  const upgrades = []
  function prop(id, position, size, angle, draw) {
    // Bake only this item's visuals. Its gameplay targets and contacts
    // are still registered by the original builder at every quality.
    at(0, 0, 0, 0, () => {
      const fallback = drawing.root
      draw()
      movable(fallback)
      upgrades.push(modelSlot(fallback, id, position, size, angle))
    })
  }
  const F = finishes(old),
    { oak, boards, paper, rug, quilt, lace, rnd } = F
  // Separate furniture batches so fully occluded rooms cost no draw calls.
  const zones = (home.zones = {})
  function zone(id) {
    drawing.root = roomScene
    if (id) drawing.root = zones[id] = group()
  }
  const cream = old ? 0xeed6aa : 0xf9f4e9,
    trim = old ? 0x713e24 : 0xf2eee6,
    walnut = 0x552c1d,
    ink = 0x242329,
    gold = 0xc6924a
  const hall = old ? paper : F.paint('#d9afa6', null, 12),
    kitchen = F.kitchen,
    wallpaper = old ? paper : F.paint('#e6dbcf', null, 14)
  if (!old) kitchen.roughness = 0.91
  const contacts = [],
    detailGroups = [],
    layers = new Map()
  function detail(level, draw) {
    const parent = drawing.root
    if (!layers.has(parent)) layers.set(parent, [])
    const list = layers.get(parent)
    if (!list[level]) {
      list[level] = group()
      list[level].userData.detailTier = level
      detailGroups.push([list[level], level])
    }
    drawing.root = list[level]
    draw()
    drawing.root = parent
  }
  const metal = new T.MeshStandardMaterial({ color: 0xb6bdc0, metalness: 0.53, roughness: 0.39 })
  const porcelain = new T.MeshStandardMaterial({ color: old ? 0xeee0be : 0xfaf7ec, roughness: 0.31 })
  porcelain.userData.finish = true
  const textile = F.paint(
    '#e3dfda',
    (c) => {
      for (let i = 0; i < 512; i += 2) {
        c.fillStyle = '#47332034'
        c.fillRect(i, 0, 0.54, 512)
        c.fillRect(0, i, 512, 0.73)
        c.fillStyle = '#ffffff83'
        c.fillRect(i + 1, 0, 0.53, 512)
      }
    },
    29,
  )
  textile.bumpScale = 0.013
  textile.roughness = 0.94
  const fabrics = new Map()
  function weave(color) {
    if (!fabrics.has(color)) {
      const m = textile.clone()
      m.color.set(color)
      fabrics.set(color, m)
    }
    return fabrics.get(color)
  }
  if (!old) {
    upgrades.push(surfaceSlot(wallpaper, 'grey_plaster'), surfaceSlot(boards, 'oak_wood_planks'))
  }
  upgrades.push(surfaceSlot(F.china, 'interior_tiles'))
  const linen = weave(0xfff4df)
  F.check.roughness = 0.46
  F.wet.roughness = 0.42
  F.china.roughness = 0.38
  boards.roughness = 0.54
  oak.roughness = 0.48
  // Parametric grids share the indexed position, normal and UV layout of the static batches.
  function surfaceGrid(nx, ny, fn) {
    const g = new T.PlaneGeometry(1, 1, nx, ny),
      p = g.attributes.position
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) p.setXYZ(j * (nx + 1) + i, ...fn(i / nx, j / ny, j))
    g.computeVertexNormals()
    return g
  }
  const power = (v, n) => Math.sign(v) * Math.pow(Math.abs(v), n)
  // A profile is traced up the outside then down the inside of a vessel.
  function vessel(X, Y, Z, profile, m, n = 0.99) {
    const g = surfaceGrid(profile[0][0] > 0.3 ? 48 : 20, profile.length - 1, (u, v, j) => {
      const [w, y, d = w] = profile[j],
        a = u * 2 * PI
      return [w * power(Math.cos(a), n), y, d * power(Math.sin(a), n)]
    })
    return obj(g, m, X, Y, Z)
  }
  function pad(X, Y, Z, w, h, d, m, upright = false) {
    const g = new T.BoxGeometry(1, 1, 1, 10, 8, 10),
      p = g.attributes.position
    const size = new V(w, h, d),
      r = Math.min(0.119, w * 0.38, h * 0.42, d * 0.39)
    const b = size.clone().multiplyScalar(0.5).addScalar(-r),
      lo = b.clone().negate()
    for (let i = 0; i < p.count; i++) {
      const v = new V().fromBufferAttribute(p, i),
        q = v.clone().multiply(size)
      const c = q.clone().clamp(lo, b),
        t = v.z * 2
      q.sub(c).normalize().multiplyScalar(r).add(c)
      const a = (upright ? v.y : v.x) * 2
      // Shallow gathers pressed into the cloth around the piping.
      const crease = 0.009 * Math.cos(34 * t + 4 * a) * Math.pow(Math.abs(a), 6) * (1 - t * t)
      const crown = crease + 0.034 * (1 - a * a) * (1 - t * t) + 0.006 * Math.sin(t * 26 + a * 4) * a ** 8
      if (upright) q.x += v.x * 2 * crown
      else q.y += v.y * 2 * crown
      p.setXYZ(i, q.x, q.y, q.z)
    }
    g.computeVertexNormals()
    const o = group(X, Y, Z),
      prev = drawing.root
    drawing.root = o
    obj(g, m, 0, 0, 0)
    const edge = upright ? h : w
    const seam = surfaceGrid(48, 5, (u, v) => {
      const a = u * 2 * PI,
        b = v * 2 * PI,
        r = 0.006 * Math.cos(b)
      const s = power(Math.cos(a), 0.27) * (edge * 0.501 + r),
        z = power(Math.sin(a), 0.27) * (d * 0.501 + r),
        h = 0.006 * Math.sin(b)
      return upright ? [-h, s, z] : [s, h, z]
    })
    obj(seam, old ? 0xb58758 : 0xafa18b, 0, 0, 0)
    drawing.root = prev
    return o
  }
  function fold(X, Y, Z, w, col) {
    const m = weave(col)
    for (let i = 0; i < 2; i++) pad(X, Y + 0.044 + i * 0.076, Z + i * 0.024, w - i * 0.021, 0.079, 0.553, m)
    for (let i = 0; i < 3; i++)
      bar(
        X - w * 0.468,
        Y + 0.182,
        Z + 0.107 + i * 0.031,
        X + w * 0.468,
        Y + 0.179,
        Z + 0.107 + i * 0.031,
        0.007,
        linen,
      )
  }
  function bend(path, r, m) {
    let prev
    for (const p of path) {
      if (prev) bar(...prev, ...p, r, m)
      prev = p
    }
  }
  function arc(X, Y, Z, rx, ry, a, b, r, m, plane = 'xy') {
    if (plane === 'yz') {
      const g = surfaceGrid(30, 10, (u, v) => {
        const q = a + (b - a) * u,
          k = v * 2 * PI
        return [r * Math.sin(k), (ry + r * Math.cos(k)) * Math.sin(q), (rx + r * Math.cos(k)) * Math.cos(q)]
      })
      return obj(g, m, X, Y, Z)
    }
    const path = []
    for (let j = 0; j <= 20; j++) {
      const q = a + ((b - a) * j) / 20,
        x = rx * Math.cos(q),
        y = ry * Math.sin(q)
      path.push(plane === 'yz' ? [X, Y + y, Z + x] : [X + x, Y + y, Z])
    }
    bend(path, r, m)
  }
  function bath(Z) {
    vessel(
      1.47,
      0,
      Z,
      [
        [1.244, 0.014, 0.384],
        [1.278, 0.067, 0.413],
        [1.281, 0.584, 0.413],
        [1.29, 0.639, 0.421],
        [1.274, 0.671, 0.413],
        [1.168, 0.671, 0.344],
        [1.132, 0.633, 0.322],
        [1.054, 0.211, 0.268],
        [0.995, 0.159, 0.245],
        [0.928, 0.142, 0.222],
        [0.001, 0.14, 0.001],
      ],
      porcelain,
      0.24,
    )
    bar(0.677, 0.14, Z, 0.677, 0.148, Z, 0.053, metal)
    bar(0.277, 0.714, Z - 0.163, 0.277, 0.714, Z + 0.163, 0.032, metal)
    for (let t of [-1, 1]) bar(0.277, 0.714, Z + t * 0.147, 0.277, 0.781, Z + t * 0.147, 0.045, metal)
    for (let j = 0; j < 16; j++)
      oval(
        0.68 + 0.085 * Math.cos((j * PI) / 8),
        2.158,
        Z + 0.085 * Math.sin((j * PI) / 8),
        0.006,
        0.006,
        0.006,
        ink,
      )
  }
  function mug(X, Y, Z, color) {
    vessel(
      X,
      Y,
      Z,
      [
        [0.038, 0],
        [0.059, 0.008],
        [0.067, 0.138],
        [0.058, 0.14],
        [0.052, 0.029],
        [0.001, 0.029],
      ],
      color,
    )
    arc(X + 0.058, Y + 0.073, Z, 0.048, 0.043, -1.72, 1.72, 0.009, color)
    bar(X, Y + 0.102, Z, X, Y + 0.105, Z, 0.056, 0x4f2813)
  }
  function jar(X, Y, Z, i) {
    const tint = [0x9a603d, 0x66804a, 0xd7a750, 0x783d35, 0x508880][i % 5]
    vessel(
      X,
      Y,
      Z,
      [
        [0.054, 0],
        [0.066, 0.013],
        [0.066, 0.157],
        [0.047, 0.184],
        [0.047, 0.196],
      ],
      tint,
    )
    bar(X, Y + 0.192, Z, X, Y + 0.21, Z, 0.054, brass)
    bar(X, Y + 0.051, Z, X, Y + 0.119, Z, 0.067, linen)
    bar(X, Y + 0.087, Z, X, Y + 0.099, Z, 0.068, tint)
  }

  const roomH = 2.84
  const rect = (X, Z, w, d) => home.solid.push([X - w / 2, X + w / 2, Z - d / 2, Z + d / 2])
  const target = (X, Y, Z, w, h, d, title, fn, enabled = () => true) =>
    home.targets.push({ X, Y, Z, w, h, d, title, fn, enabled })
  function cover(X, Z, w, d, m, level = 0.009) {
    box(X, level, Z, w, 0.014, d, m)
    if (m === rug)
      for (let a of [-1, 1]) {
        const width = Math.min(w, d)
        for (let s = -width * 0.494; s < width * 0.49; s += 0.028) {
          const v = a * (Math.max(w, d) * 0.5 - 0.003),
            u = v + a * (0.056 + 0.021 * rnd())
          if (w < d) bar(X + s, 0.014, Z + v, X + s + 0.011, 0.008, Z + u, 0.008, linen)
          else bar(X + v, 0.014, Z + s, X + u, 0.008, Z + s + 0.011, 0.008, linen)
        }
      }
  }
  function furnish(X, Z, w, d) {
    rect(X, Z, w, d)
    contacts.push([X, Z, w, d])
  }
  // Local +Z faces the user. The same pivot drives geometry, hit testing
  // and movement clearance, including partly opened panels.
  const studio = (home.studio = old
    ? null
    : { panels: [], lights: [], streams: [], wash: 0, spin: 0, fan: false, rpm: 0 })
  function front(name, X, Y, Z, w, h, angle, mode, draw, after) {
    at(X, Y, Z, angle, () => {
      const hinge = mode === 'right' ? 1 : mode === 'left' ? -1 : 0
      const drop = mode === 'drop'
      const pivot = group((hinge * w) / 2, drop ? -h / 2 : 0, 0)
      const host = drawing.root
      drawing.root = pivot
      const center = group((-hinge * w) / 2, drop ? h / 2 : 0, 0)
      drawing.root = center
      draw(w, h, hinge)
      drawing.root = host
      movable(pivot)
      const d = {
        name,
        pivot,
        w,
        h,
        hinge,
        mode,
        drop,
        after,
        t: 0,
        goal: 0,
        inverse: new T.Matrix4(),
        a: new V(),
        b: new V(),
      }
      studio.panels.push(d)
      fitPanel(d)
    })
  }
  function shell(X, Y, Z, w, h, d, a, m = cream) {
    at(X, Y, Z, a, () => {
      box(0, 0, -d / 2 + 0.018, w, h, 0.036, m)
      for (let s of [-1, 1]) {
        box(s * (w / 2 - 0.019), 0, 0, 0.038, h, d, m)
        box(0, s * (h / 2 - 0.019), 0, w, 0.038, d, m)
      }
    })
  }
  function paneled(w, h, s) {
    rounded(0, 0, 0, w, h, 0.036, cream)
    if (h > 0.48) {
      mould(0, 0, 0.022, w - 0.11, h - 0.125, 0.013, 0.012, 0xcac1b2)
      rounded(0, 0, 0.019, w - 0.13, h - 0.145, 0.005, 0xe7e2d9)
    }
    for (const end of [-1, 1]) {
      const x = s ? -s * (w / 2 - 0.063) : end * w * 0.16
      const y = s ? end * 0.074 : 0
      bar(x, y, 0.017, x, y, 0.046, 0.012, metal)
    }
    if (h > 0.48) mould(0, 0, 0.019, w - 0.068, h - 0.083, 0.019, 0.008, cream)
    if (s) bar(-s * (w / 2 - 0.063), -0.074, 0.046, -s * (w / 2 - 0.063), 0.074, 0.046, 0.014, metal)
    else bar(-w * 0.16, 0, 0.041, w * 0.16, 0, 0.041, 0.013, metal)
  }
  function tapFlow(X, H, Z, bottom, tx, ty, tz) {
    const flow = group(X, H, Z),
      length = H - bottom
    const keep = drawing.root
    drawing.root = flow
    const aqua = new T.MeshStandardMaterial({
      color: 0x99dbff,
      transparent: true,
      opacity: 0.65,
      roughness: 0.16,
    })
    bar(0, 0, 0, 0, -length, 0, 0.014, aqua)
    const spray = []
    for (let j = 0; j < 7; j++)
      spray.push(oval(0.038 * Math.cos(j), -length, 0.036 * Math.sin(j), 0.007, 0.012, 0.007, aqua))
    dynamic(flow)
    flow.visible = false
    drawing.root = keep
    const jet = { flow, length, spray, on: false, k: 0 }
    studio.streams.push(jet)
    target(
      tx,
      ty,
      tz,
      0.352,
      0.5,
      0.426,
      () => (jet.on ? 'Закрыть кран' : 'Открыть кран'),
      () => {
        jet.on = !jet.on
        sound(415, 0.124, 0.065, 'triangle', 125)
      },
    )
  }
  function switchAt(X, Z, a, light, bulb, name) {
    at(X, 1.324, Z, a, () => {
      rounded(0, 0, 0, 0.164, 0.214, 0.028, cream)
      const rocker = rounded(0, 0, 0.021, 0.105, 0.149, 0.037, 0xdad6cb)
      dynamic(rocker)
      const indicator = oval(0, 0.102, 0.023, 0.014, 0.007, 0.008, green)
      dynamic(indicator)
      const sw = {
        light,
        bulb,
        rocker,
        indicator,
        on: true,
        k: 1,
        power: light.intensity,
        color: bulb.material.color.clone(),
      }
      studio.lights.push(sw)
      target(
        X,
        1.324,
        Z,
        0.318,
        0.334,
        0.318,
        () => name + ' · ' + (sw.on ? 'Выключить свет' : 'Включить свет'),
        () => {
          sw.on = !sw.on
          sound(792, 0.06, 0.085, 'square', 170)
        },
      )
    })
  }
  function plank(X, Z, w, d, m) {
    box(X, -0.055, Z, w, 0.11, d, m)
    box(X, roomH + 0.045, Z, w, 0.09, d, old ? 0xd4c1a8 : 0xfff9ef)
  }
  plank(2.95, 3.15, 5.9, 6.3, old ? boards : F.check)
  plank(1.625, 9.35, 3.25, 6.1, F.wet)
  plank(4.575, 9.35, 2.65, 6.1, old ? boards : F.check)
  plank(8.875, 10.55, 5.95, 3.7, old ? boards : F.check)
  plank(8.875, 4.35, 5.95, 8.7, boards)
  plank(14.775, 6.2, 5.85, 12.4, boards)
  plank(8.885, -1.225, 4.33, 2.45, boards)
  // Each partition has its own paint on both faces.
  function partition(X, Z, w, d, m, n = m, along = w > d) {
    const sign = along ? 1 : 0
    rect(X, Z, w, d)
    home.walls.push(home.solid[home.solid.length - 1])
    for (let side of [-1, 1]) {
      const face = (depth, h, y, ext, mat) =>
        box(
          X + side * (1 - sign) * depth,
          y,
          Z + side * sign * depth,
          along ? w : ext,
          h,
          along ? ext : d,
          mat,
        )
      face(0.04, roomH, roomH / 2, 0.08, side < 0 ? m : n)
      face(0.092, 0.115, 0.0575, 0.026, trim)
      face(0.09, 0.058, 2.811, 0.028, cream)
      face(0.101, 0.022, 0.12, 0.02, trim)
      face(0.095, 0.023, 2.77, 0.035, cream)
    }
  }
  const across = (a, b, Z, m, n) => partition((a + b) / 2, Z, b - a, 0.16, m, n)
  const down = (X, a, b, m, n) => partition(X, (a + b) / 2, 0.16, b - a, m, n)
  across(0, 3.25, 12.4, F.wet)
  across(3.25, 3.86, 12.4, hall)
  across(5.28, 11.85, 12.4, hall)
  across(11.85, 17.7, 12.4, wallpaper)
  down(0, 0, 6.3, kitchen)
  down(0, 6.3, 12.4, F.wet)
  down(17.7, 0, 12.4, paper)
  across(0, 3.25, 6.3, kitchen, F.wet)
  across(3.25, old ? 3.46 : 4.1, 6.3, kitchen, hall)
  across(old ? 4.88 : 5.56, old ? 5.9 : 5.82, 6.3, kitchen, hall)
  across(0, 3.25, 9.6, F.wet)
  down(3.25, 6.3, 7.03, F.wet, hall)
  down(3.25, 8.41, 10.03, F.wet, hall)
  down(3.25, 11.35, 12.4, F.wet, hall)
  // The sofa's finished length includes the piping on its two end cushions.
  const seatZ = 4.35
  const sofaLength = 3.676
  const doorWidth = sofaLength
  const leafWidth = doorWidth / 2
  const startZ = seatZ - leafWidth
  const endZ = seatZ + leafWidth
  // Each 16 cm partition has a 6 cm cavity for the 43 mm leaf and flush pulls.
  function pocket(a, b, m) {
    const Z = (a + b) / 2
    rect(5.9, Z, 0.16, b - a)
    home.walls.push(home.solid[home.solid.length - 1])
    for (const side of [-1, 1]) {
      box(5.9 + side * 0.055, 1.42, Z, 0.05, 2.84, b - a, side < 0 ? m : wallpaper)
      box(5.9 + side * 0.092, 0.0575, Z, 0.026, 0.115, b - a, trim)
      box(5.9 + side * 0.09, 2.811, Z, 0.028, 0.058, b - a, cream)
      box(5.9 + side * 0.101, 0.12, Z, 0.02, 0.022, b - a, trim)
    }
  }
  if (old) {
    down(5.9, 0, 2.35, kitchen, wallpaper)
    down(5.9, 3.65, 6.3, kitchen, wallpaper)
    down(5.9, 6.3, 8.7, hall, wallpaper)
  } else {
    const pocketDepth = leafWidth + 0.01
    down(5.9, 0, startZ - pocketDepth, kitchen, wallpaper)
    pocket(startZ - pocketDepth, startZ, kitchen)
    pocket(endZ, 6.3, kitchen)
    pocket(6.3, endZ + pocketDepth, hall)
    down(5.9, endZ + pocketDepth, 8.7, hall, wallpaper)
  }
  across(5.9, 7.64, 8.7, wallpaper, hall)
  across(9.14, 11.85, 8.7, wallpaper, hall)
  down(11.85, 0, 8.7, wallpaper, paper)
  down(11.85, 8.7, 9.29, hall, wallpaper)
  down(11.85, 10.77, 12.4, hall, wallpaper)
  down(6.72, -2.45, 0, trim)
  down(11.05, -2.45, 0, trim)
  const balconyX = old ? 9.295 : 8.475
  const bank = glazing(home, { rect, furnish, prop, movable, finish: old ? oak : cream, metal, cream })
  const livingLeft = old ? 6.97 : 7.73,
    livingRight = old ? 10.04 : 10.98
  across(5.9, livingLeft, 0, wallpaper)
  across(livingRight, 11.85, 0, wallpaper)
  bank('living', old ? 7.76 : 10.1, 0, old ? 1.58 : 1.76, wallpaper)
  if (old) {
    // Two independent double casements, with a load-bearing pier between them.
    across(0, 1.78, 0, kitchen)
    across(3.1, 3.46, 0, kitchen)
    across(4.78, 5.9, 0, kitchen)
    for (const x of [2.44, 4.12]) bank('kitchen', x, 0, 1.32, kitchen)
    across(11.85, 12.915, 0, wallpaper)
    across(16.045, 17.7, 0, wallpaper)
    bank('bedroom', 14.48, 0, 3.13, wallpaper, 4)
  } else {
    across(0, 1.63, 0, kitchen)
    across(4.27, 5.9, 0, kitchen)
    bank('kitchen', 2.95, 0, 2.64, kitchen)
    across(11.85, 12.31, 0, wallpaper)
    across(16.55, 17.7, 0, wallpaper)
    bank('bedroom', 14.43, 0, 4.24, wallpaper, 3)
  }
  bank('balcony', 8.885, -2.45, 4.33, old ? oak : cream, 4)
  function curtains(X, Z, w, h, m, n = 24, top = 2.68) {
    const cloth = m === 0x8c8584 ? weave(0xaba094) : m === 0x8c8852 ? weave(0x878157) : m
    const folds = surfaceGrid(n * 4, 9, (u, v) => {
      const t = PI * n * u + 0.25 * v
      return [
        (u - 0.5) * w * (1 + 0.013 * v),
        -h * v + 0.014 * Math.sin(t) * v,
        0.036 * Math.cos(t) * (1 + 0.327 * v) + 0.01 * Math.sin(1.5 * t),
      ]
    })
    obj(folds, cloth, X, top, Z)
    for (let j = 0; j < n; j += 2)
      rim(X + w * ((j + 0.5) / n - 0.5), top + 0.008, Z, 0.034, 0.005, old ? brass : metal).rotation.y =
        PI / 2
  }
  {
    home.curtains = []
    if (studio) studio.curtains = home.curtains
    function drapes(X, Z, width, drop, gather, color) {
      const pair = {
        room: X < 6 ? 'kitchen' : X < 12 ? 'living' : 'bedroom',
        X,
        Z,
        width,
        drop,
        gather,
        t: 0,
        goal: 0,
        parts: [],
      }
      home.curtains.push(pair)
      const top = 2.681,
        finish = (old ? color : weave(color)).clone()
      finish.side = 2
      bar(X - width / 2 - 0.043, top, Z, X + width / 2 + 0.043, top, Z, 0.019, metal)
      for (let side of [-1, 1]) {
        const edge = X + (side * width) / 2
        oval(edge + side * 0.045, top, Z, 0.05, 0.05, 0.05, brass)
        bar(edge, top, 0.08, edge, top, Z, 0.016, metal)
        const mesh = obj(new T.PlaneGeometry(1, 1, 72, 10), finish, 0, 0, 0)
        dynamic(mesh)
        // Space rigid rings independently of the changing width of the cloth.
        const ring = new T.TorusGeometry(0.031, 0.006, 5, 16)
        ring.rotateY(PI / 2)
        const rings = new T.InstancedMesh(ring, metal, 10)
        rings.position.set(0, top, Z)
        drawing.root.add(rings)
        dynamic(rings)
        target(
          edge,
          top - drop / 2,
          Z,
          gather,
          drop,
          0.12,
          () => (pair.goal ? 'Раздвинуть шторы' : 'Задвинуть шторы'),
          () => toggleDrape(pair),
        )
        pair.parts.push({ edge, side, mesh, rings, hit: home.targets[home.targets.length - 1] })
      }
      drawDrape(pair)
    }
    if (old) {
      drapes(8.606, 0.32, 4.452, 2.565, 0.492, quilt)
      drapes(14.48, 0.421, 4.178, 1.794, 0.436, F.brocade)
      drapes(3.28, 0.365, 3.9, 1.713, 0.36, lace)
    } else {
      drapes(9.343, 0.301, 4.31, 2.568, 0.428, 0x968378)
      drapes(14.43, 0.421, 5.03, 1.824, 0.36, 0x848153)
      drapes(2.95, 0.346, 3.44, 1.72, 0.34, 0x9caea6)
    }
  }
  const white = new T.MeshStandardMaterial({ color: 0xf4f5f7, roughness: 0.52 })
  white.userData.finish = true
  const silver = new T.MeshStandardMaterial({ color: 0xd9dfe5, metalness: 0.59, roughness: 0.26 })
  // Local X follows the threshold. Positive Z faces the hallway for horizontal doors.
  function opening(name, X, Z, w, vertical, angle, isOpen = false, reverse = false) {
    const a = vertical ? -PI / 2 : reverse ? PI : 0
    at(X, 0, Z, a, () => {
      const paint = old ? (X === 5.9 ? oak : 0xe2bf8d) : Z === 0 ? cream : white
      const hardware = old || Z === 0 ? brass : silver
      const lintel = Z === 0 ? wallpaper : X === 5.9 || reverse ? kitchen : hall
      box(0, 2.55, 0, w, 0.58, 0.16, lintel)
      if (!reverse)
        box(
          0,
          2.545,
          vertical && X === 3.25 ? 0.082 : -0.082,
          w,
          0.576,
          0.01,
          name === 'Кухня' ? kitchen : X === 3.25 ? F.wet : wallpaper,
        )
      for (let side of [-1, 1]) {
        box((side * w) / 2, 1.14, 0, 0.094, 2.28, 0.21, paint)
        for (let t of [-1, 1]) box((side * w) / 2, 1.14, t * 0.106, 0.127, 2.28, 0.029, paint)
      }
      box(0, 2.263, 0, w + 0.12, 0.117, 0.239, paint)
      box(0, 0.009, 0, w, 0.018, 0.167, metal)
      const width = w - 0.09
      at(-width / 2, 0, 0, 0, () => {
        const pivot = drawing.root
        for (let y of [0.248, 1.088, 1.964]) {
          bar(0, y, 0, 0, y + 0.151, 0, 0.026, hardware)
          for (let j of [0, 0.074, 0.141]) bar(0, y + j, 0, 0, y + j + 0.011, 0, 0.028, old ? walnut : metal)
        }
        const glazed = Z === 0
        if (glazed) {
          for (const s of [-1, 1]) {
            box(width / 2 + s * (width / 2 - 0.078), 1.116, 0, 0.156, 2.21, 0.071, paint)
            box(width / 2, 1.116 + s * 1.012, 0, width - 0.312, 0.186, 0.071, paint)
          }
          box(
            width / 2,
            1.116,
            0,
            width - 0.312,
            1.839,
            0.016,
            new T.MeshStandardMaterial({
              color: 0xa7d9ef,
              opacity: 0.19,
              transparent: true,
              roughness: 0.32,
              depthWrite: false,
            }),
          )
        } else box(width / 2, 1.116, 0, width, 2.21, 0.064, paint)
        for (let side of [-1, 1])
          at(width / 2, 0, 0, side > 0 ? 0 : PI, () => {
            if (!glazed)
              for (let j of [1, -1]) {
                let Y = j > 0 ? 1.57 : 0.562,
                  H = j > 0 ? 1.007 : 0.78
                mould(0, Y, 0.03, width - 0.24, H, 0.047, 0.024, paint)
                box(0, Y, old ? 0.035 : 0.032, width - 0.35, H - 0.11, old ? 0.022 : 0.006, paint)
              }
            disc(side * (width * 0.5 - 0.13), 1.04, 0.061, 0.053, 0.065, hardware)
            bar(
              side * (width * 0.5 - 0.13),
              1.04,
              0.102,
              side * (width * 0.5 - 0.32),
              1.04,
              0.102,
              0.02,
              hardware,
            )
          })
        const privacy = !old && (name === 'Ванная' || name === 'Туалет')
        let latch
        if (privacy) {
          const x = width - 0.13
          disc(x, 0.84, 0.056, 0.055, 0.044, silver)
          at(x, 0.84, 0.093, 0, () => {
            latch = drawing.root
            rounded(0, 0, 0, 0.033, 0.091, 0.042, silver)
            box(0, 0.022, 0.022, 0.007, 0.024, 0.004, ink)
            movable(latch)
          })
        }
        const leaf = {
          pivot,
          name,
          X,
          Z,
          width,
          vertical,
          angle,
          reverse,
          p: isOpen ? 1 : 0,
          goal: isOpen ? 1 : 0,
        }
        if (latch) Object.assign(leaf, { latch, latched: false })
        home.leaves.push(leaf)
        pose(leaf)
        movable(pivot)
      })
    })
  }
  // Fill the existing 1.42 m opening around the original 1.18 m landing assembly.
  for (const side of [-1, 1]) box(4.57 + side * 0.65, 1.09, 12.4, 0.12, 2.18, 0.16, hall)
  box(4.57, 2.51, 12.4, 1.42, 0.66, 0.16, hall)
  entranceDoor(num, 4.57, 12.4, PI, true)
  if (!old && interior.locked152) for (const c of keyCylinders) c.rotor.rotation.z = PI / 2
  rect(4.57, 12.4, 1.42, 0.14)
  if (old) opening('Кухня', 4.17, 6.3, 1.42, false, 1.91, true)
  else opening('Кухня', 4.83, 6.3, 1.46, false, -PI / 2, true, true)
  opening('Гостиная', 8.39, 8.7, 1.5, false, PI / 2, true)
  opening(old ? 'Кладовая' : 'Детская', 11.85, 10.03, 1.48, true, PI / 2, true)
  opening('Ванная', 3.25, 7.72, 1.38, true, PI / 2)
  opening('Туалет', 3.25, 10.69, 1.32, true, PI / 2)
  if (old) opening('Кухня', 5.9, 3, 1.3, true, PI / 2)
  else {
    const frame = white
    const edgeStrip = 0.045
    const barSize = 0.032
    const paneSize = (leafWidth - 2 * edgeStrip - barSize) / 2
    const pitch = paneSize + barSize
    const rt = comp.renderTarget1.clone()
    const frosted = new T.MeshStandardMaterial({
      color: 0xd5e7ea,
      transparent: true,
      opacity: 0.55,
      roughness: 0.65,
      side: 2,
    })
    frosted.forceSinglePass = true
    frosted.userData.batch = true
    frosted.userData.finish = true // Keep the glass shader when batching the leaf.
    // Composite the lit surface over a blurred view. Ordinary alpha blending
    // would mix the sharp background back into the frosted silhouettes.
    frosted.onBeforeCompile = (shader) => {
      shader.uniforms.through = { value: rt.texture }
      shader.vertexShader =
        'varying vec4 projected; varying vec2 grainUV;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          `
     #include <project_vertex>
     projected=gl_Position;grainUV=uv;
   `,
        )
      shader.fragmentShader =
        'uniform sampler2D through; varying vec4 projected; varying vec2 grainUV;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
     vec2 screenUV=.5+.5*projected.xy/projected.w;
     float grain=fract(sin(dot(floor(grainUV*940.),vec2(12.9898,78.233)))*43758.5453)-.5;
     vec2 stepUV=vec2(1.65)/vec2(textureSize(through,0));
     vec3 transmitted=vec3(0.);
     for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
       vec2 off=vec2(float(i),float(j));
       transmitted+=texture2D(through,screenUV+(off+grain*.48)*stepUV).rgb*
         ((i==0?2.:1.)*(j==0?2.:1.)/16.);
     }
     gl_FragColor=vec4(mix(transmitted,outgoingLight,opacity)*(1.+grain*.093),1.);
   `,
        )
    }
    const X = 5.9
    box(X, 2.775, seatZ, 0.16, 0.13, doorWidth, frame)
    box(X, 2.701, seatZ, 0.048, 0.034, doorWidth, metal)
    box(X, 0.008, seatZ, 0.132, 0.016, doorWidth, metal)
    box(X, 0.018, seatZ, 0.012, 0.014, doorWidth, ink)

    function makeLeaf(name, sign) {
      const pivot = group(X, 0, seatZ + (sign * leafWidth) / 2, -PI / 2)
      pivot.name = name
      const parent = drawing.root
      drawing.root = pivot
      const height = 2.65
      const rail = (height - 3 * paneSize - 2 * barSize) / 2
      const inside = leafWidth - 2 * edgeStrip
      for (const side of [-1, 1]) {
        box((side * (leafWidth - edgeStrip)) / 2, 1.36, 0, edgeStrip, height, 0.034, frame)
        box(0, 1.36 + (side * (height - rail)) / 2, 0, inside, rail, 0.034, frame)
        box(0, 1.36 + (side * pitch) / 2, 0, inside, barSize, 0.032, frame)
        // The entire recessed pull stays visible on the meeting stile when parked.
        const pull = (-sign * (leafWidth - edgeStrip)) / 2
        box(pull, 1.158, side * 0.018, 0.031, 0.377, 0.004, metal)
        box(pull, 1.158, side * 0.0205, 0.019, 0.331, 0.002, ink)
        for (const row of [-1, 0, 1]) {
          obj(new T.PlaneGeometry(paneSize, paneSize), frosted, (side * pitch) / 2, 1.36 + row * pitch, 0)
        }
      }
      box(0, 1.36, 0, barSize, height - 2 * rail, 0.032, frame)
      drawing.root = parent
      movable(pivot)
      const leaf = {
        name: 'Стеклянная перегородка',
        pivot,
        sign,
        X,
        Z: seatZ,
        width: leafWidth,
        travel: leafWidth - edgeStrip,
        slide: true,
        p: 0,
        goal: 0,
      }
      pose(leaf)
      return leaf
    }
    const leftLeaf = makeLeaf('leftLeaf', -1)
    const rightLeaf = makeLeaf('rightLeaf', 1)
    const panels = [leftLeaf, rightLeaf]
    home.glass = { rt, panels, last: -1, frosted }
    home.leaves.push(...panels)
  }
  opening('Балкон', balconyX, 0, 1.49, false, PI / 2, old, true)
  function feet(X, Z, w, d, h, m = oak) {
    for (let a of [-1, 1])
      for (let b of [-1, 1]) box(X + a * (w / 2 - 0.068), h / 2, Z + b * (d / 2 - 0.068), 0.078, h, 0.078, m)
  }
  function cabinet(X, Z, w, h, d, m = oak, rot = 0, count = 2, handles = true) {
    const sideways = Math.abs(Math.sin(rot)) > 0.5
    furnish(X, Z, sideways ? d : w, sideways ? w : d)
    at(X, 0, Z, rot, () => {
      feet(0, 0, w, d, 0.15)
      box(0, h / 2 + 0.05, 0, w, h - 0.1, d, m)
      rounded(0, h - 0.018, 0, w + 0.047, 0.054, d + 0.047, m)
      for (let i = 0; i < count; i++) {
        let u = w * ((i + 0.5) / count - 0.5)
        rounded(u, h / 2 + 0.042, d * 0.5, w / count - 0.023, h - 0.18, 0.04, m)
        if (old && handles)
          mould(u, h / 2 + 0.04, d * 0.5 + 0.019, w / count - 0.107, h - 0.3, 0.026, 0.015, walnut)
        if (handles)
          bar(
            u + 0.07,
            h * 0.68,
            d / 2 + 0.06,
            u + 0.07,
            h * 0.68 + 0.138,
            d / 2 + 0.06,
            0.017,
            old ? gold : metal,
          )
      }
    })
  }
  function books(X, Y, Z, w) {
    detail(1, () => {
      for (let j = 0; j < w - 0.08; j += 0.072)
        box(
          X + j,
          Y + 0.134,
          Z,
          0.062,
          0.243 + rnd() * 0.105,
          0.195,
          [0x6a2c25, 0x293f4c, 0x847146, 0xc09869, 0x44493e][((j * 115) % 5) | 0],
        )
    })
  }
  function shelves(X, Z, w, h, d, rot, m, storage = false) {
    furnish(X, Z, d, w)
    at(X, 0, Z, rot, () => {
      box(0, h / 2, -d / 2, w, h, 0.05, m)
      for (let a of [-1, 1]) box(a * (w / 2 - 0.026), h / 2, 0, 0.052, h, d, m)
      const levels = Math.round(h / 0.415),
        step = h / levels
      for (let j = 0; j <= levels; j++) {
        box(0, j * step + 0.019, 0, w, 0.038, d, m)
        if (j === levels && !storage) break
        if (storage) {
          for (let i = 0; i < 3; i++) {
            const u = w * ((i + 0.5) / 3 - 0.5),
              size = w / 3 - 0.055
            if (X < 8 && (i + j) % 3 === 1 && j < levels) {
              for (let k = -1; k <= 1; k++) jar(u + 0.163 * k, j * step + 0.038, 0.104, i + j + k + 1)
              continue
            }
            if ((i + j) % 3 === 1 && j < levels) {
              books(u - size / 2, j * step + 0.038, 0, size * 0.8)
              continue
            }
            let color = [0x6399a3, 0xcebb9b, 0xeeeeea, 0x677380][(j + i * 2) % 4]
            if (X > 8 && j === levels) {
              detail(i === 1 ? 1 : 2, () => {
                rounded(u, j * step + 0.161, 0, size, 0.241, d - 0.08, color)
                box(u, j * step + 0.277, 0, size + 0.018, 0.044, d - 0.062, linen)
                box(u, j * step + 0.171, d / 2 - 0.037, 0.211, 0.079, 0.011, cream)
                for (let k = 0; k < 9; k++)
                  box(
                    u - 0.084 + k * 0.018,
                    j * step + 0.168,
                    d / 2 - 0.031,
                    0.003 + (k % 3) * 0.002,
                    0.048,
                    0.004,
                    ink,
                  )
              })
              continue
            }
            rounded(u, j * step + 0.17, 0, size, 0.27, d - 0.08, color)
            box(u, j * step + 0.3, 0, size + 0.02, 0.034, d - 0.058, cream)
            box(u, j * step + 0.2, d / 2 - 0.036, 0.104, 0.026, 0.01, ink)
          }
        } else if (j % 2 || !old) books(-w / 2 + 0.093, j * step + 0.034, 0.04, w * (j % 2 ? 0.86 : 0.56))
        else plant(0, j * step + 0.038, 0, 0.61)
      }
    })
  }
  function plant(X, Y, Z, s = 1, flowers = false, trail = false) {
    at(X, Y, Z, 0, () => {
      drawing.root.scale.setScalar(s)
      const pot = obj(new T.CylinderGeometry(0.144, 0.102, 0.226, 16), 0x9b472c, 0, 0.113, 0)
      bar(0, 0.204, 0, 0, 0.239, 0, 0.158, 0xbe6944)
      bar(0, 0.236, 0, 0, 0.242, 0, 0.133, walnut)
      for (let j = 0; j < 20; j++) {
        const a = j * 2.4,
          r = 0.08 + rnd() * 0.18,
          y = 0.28 + rnd() * 0.32
        let u = Math.cos(a) * r,
          v = Math.sin(a) * r
        bar(0, 0.236, 0, u, y, v, 0.006, 0x3e5b29)
        oval(u, y, v, 0.061, 0.118, 0.033, j % 3 ? 0x447032 : 0x72933b).rotation.set(a, 0.2, a * 0.8)
        if (flowers && j % 3 === 0)
          for (let k = 0; k < 6; k++)
            oval(u + 0.035 * Math.cos(k), y + 0.08 + 0.035 * Math.sin(k), v, 0.03, 0.032, 0.03, 0xe63920)
      }
      if (trail)
        for (let i = 0; i < 3; i++)
          for (let j = 0; j < 13; j++)
            oval(
              0.12 * (i - 1) + Math.sin(j) * 0.04,
              0.36 - j * 0.071,
              0.23 + 0.08 * i,
              0.068,
              0.07,
              0.031,
              0x4d762e,
            ).rotation.z = j
    })
  }
  function vase(X, Y, Z, m = cream) {
    oval(X, Y + 0.17, Z, 0.132, 0.18, 0.132, m)
    bar(X, Y + 0.21, Z, X, Y + 0.396, Z, 0.061, m)
    for (let h of [0.391, 0.156]) bar(X, Y + h, Z, X, Y + h + 0.016, Z, h > 0.3 ? 0.079 : 0.135, gold)
  }
  function radiatorLamp(X, Y, Z, scale = 1) {
    at(X, Y, Z, 0, () => {
      drawing.root.scale.setScalar(scale)
      bar(0, 0, 0, 0, 0.061, 0, 0.238, walnut)
      bar(0, 0, 0, 0, 1.58, 0, 0.026, brass)
      oval(0, 1.25, 0, 0.092, 0.17, 0.092, brass)
      const shade = weave(0xe7a761).clone()
      shade.emissive.set(0xff922b)
      shade.emissiveIntensity = 1.35
      shade.emissiveMap = textile.map
      obj(new T.CylinderGeometry(0.19, 0.41, 0.437, 48), shade, 0, 1.565, 0)
      for (let y of [1.341, 1.781]) rim(0, y, 0, y < 1.5 ? 0.413 : 0.192, 0.014, brass).rotation.x = PI / 2
      for (let j = 0; j < 36; j++) {
        let a = Math.sin((j * PI) / 18),
          b = Math.cos((j * PI) / 18)
        bar(a * 0.414, 1.35, b * 0.414, a * 0.19, 1.78, b * 0.19, 0.007, 0xd99042)
        bar(a * 0.407, 1.35, b * 0.407, a * 0.411, 1.225, b * 0.411, 0.01, gold)
      }
      halo(0, 1.48, 0, 1.94, 0xffa848)
    })
    const warm = point(X, Y + 1.317 * scale, Z, 0xffae55, scale * 4.25, 4.7)
    // Cache the lamp shadows. The shade and desk stay in fixed positions.
    warm.userData.lamp = true
    warm.shadow.autoUpdate = false
    warm.shadow.bias = -0.001
    warm.shadow.normalBias = 0.018
    warm.shadow.camera.near = 0.09
    warm.shadow.camera.far = 4.7
    warm.shadow.camera.updateProjectionMatrix()
    spot(X, 0.022, Z, 2.6, 2.6, 0xff8725, 0.2)
  }
  function tap(X, Y, Z) {
    bar(X, Y, Z, X, Y + 0.234, Z, 0.024, metal)
    arc(X + 0.0965, Y + 0.234, Z, 0.0965, 0.108, 0, PI, 0.024, metal)
    bar(X + 0.193, Y + 0.234, Z, X + 0.193, Y + 0.208, Z, 0.029, metal)
    for (const side of [-1, 1]) {
      const z = Z + side * 0.117
      bar(X, Y, z, X, Y + 0.09, z, 0.032, metal)
      bar(X - 0.047, Y + 0.091, z, X + 0.047, Y + 0.091, z, 0.013, metal)
      bar(X, Y + 0.091, z, X, Y + 0.107, z, 0.015, side < 0 ? 0xc14a36 : 0x436d91)
    }
  }
  function sink(X, Z) {
    furnish(X, Z, 0.61, 0.77)
    bar(X, 0, Z, X, 0.75, Z, 0.13, cream)
    vessel(
      X,
      0,
      Z,
      [
        [0.129, 0.653, 0.128],
        [0.246, 0.733, 0.326],
        [0.314, 0.854, 0.395],
        [0.311, 0.895, 0.394],
        [0.262, 0.899, 0.329],
        [0.241, 0.852, 0.307],
        [0.179, 0.783, 0.212],
        [0.001, 0.763, 0.001],
      ],
      porcelain,
      0.72,
    )
    bar(X, 0.762, Z, X, 0.776, Z, 0.042, metal)
    for (let i = -1; i <= 1; i++) bar(X + i * 0.017, 0.776, Z, X + i * 0.017, 0.78, Z, 0.005, ink)
    tap(X - 0.232, 0.9, Z)
  }
  zone('hall')
  // Entry, laundry and mirrored wardrobe.
  const washX = 5.96
  if (old) {
    furnish(5.897, 11.878, 0.816, 0.792)
    rounded(5.897, 0.424, 11.878, 0.798, 0.797, 0.767, 0x9aaca6)
    rounded(5.897, 0.83, 11.878, 0.812, 0.087, 0.783, cream)
    rounded(5.897, 0.89, 11.878, 0.266, 0.062, 0.076, metal)
    label('Малютка', 5.897, 0.625, 11.484, 0.493, 0.112, '#344858', '#e0d8ad').rotation.y = PI
    mirroredCloset(10.53, 11.538, 1.906, 2.315, 0.72)
    box(7.963, 1.781, 12.154, 2.403, 0.18, 0.083, oak)
    for (let i = 0; i < 3; i++) {
      let X = 7.17 + i * 0.79
      disc(X, 1.81, 12.031, 0.052, 0.228, brass)
      rounded(X, 1.183, 11.947, 0.631, 1.162, 0.192, [0x57423d, 0x586252, 0x483f52][i])
      for (let k = -4; k <= 4; k++) {
        let h = 1.3 - 0.062 * Math.abs(k)
        rounded(
          X + k * 0.068,
          1.785 - h / 2,
          11.792 + Math.cos(k * 3) * 0.022,
          0.077,
          h,
          0.064,
          i % 2 ? quilt : lace,
        )
        bar(X + k * 0.068, 1.785 - h, 11.789, X + k * 0.068, 1.688 - h, 11.789, 0.008, cream)
      }
    }
    furnish(7.963, 12.008, 2.403, 0.549)
    cover(4.63, 9.25, 1.67, 4.91, rug)
    cover(8.76, 10.06, 6.51, 1.56, rug)
    cabinet(6.747, 9.128, 1.059, 0.803, 0.565, oak, 0, 2)
    at(6.747, 0.86, 9.147, 0, () => {
      rounded(0, 0.034, 0, 0.493, 0.157, 0.369, 0x363030)
      at(0, 0.111, 0.07, -0, () => {
        drawing.root.rotation.x = -1.236
        disc(0, 0, 0, 0.136, 0.047, brass)
        disc(0, 0, 0.025, 0.056, 0.017, cream)
        for (let i = 0; i < 10; i++)
          disc(0.1 * Math.cos(i * 0.628), 0.1 * Math.sin(i * 0.628), 0.032, 0.02, 0.017, ink)
      })
      bar(-0.24, 0.22, -0.113, 0.24, 0.22, -0.113, 0.035, ink)
      for (let a of [-1, 1]) oval(a * 0.218, 0.185, -0.113, 0.087, 0.069, 0.093, ink)
      for (let j = 0; j < 27; j++)
        rim(-0.275 + j * 0.004, 0.146 - 0.126 * Math.sin(j * 0.108), 0.034 + j * 0.006, 0.022, 0.006, ink)
    })
    home.ringer = point(6.77, 1.26, 9.31, 0xffb452, 0, 1.68)
  } else {
    furnish(washX, 11.86, 0.94, 0.87)
    rounded(washX, 0.525, 11.86, 0.93, 1.05, 0.86, cream)
    disc(washX, 0.462, 11.422, 0.276, 0.021, ink)
    disc(washX, 0.462, 11.405, 0.213, 0.013, metal)
    for (let i = 0; i < 3; i++) {
      const q = (i * 2 * PI) / 3
      rounded(
        washX + Math.cos(q) * 0.129,
        0.462 + Math.sin(q) * 0.129,
        11.387,
        0.14,
        0.039,
        0.029,
        ink,
      ).rotation.z = q
    }
    for (let j = 0; j < 36; j++) {
      const a = (j * PI) / 18
      disc(washX + 0.181 * Math.cos(a), 0.462 + 0.181 * Math.sin(a), 11.391, 0.008, 0.016, ink)
    }
    for (let i = -5; i <= 5; i++)
      disc(
        washX + 0.106 + 0.085 * Math.sin(i * 0.493),
        0.913 + 0.085 * Math.cos(i * 0.493),
        11.416,
        0.008,
        0.013,
        ink,
      )
    for (let i = 0; i < 4; i++)
      disc(washX - 0.258 + i * 0.056, 0.917, 11.401, 0.009, 0.014, i ? green : metal)
    rim(washX, 0.462, 11.395, 0.249, 0.014, metal)
    front('Стиральная машина', washX, 0.462, 11.352, 0.641, 0.641, PI, 'left', () => {
      rim(0, 0, 0, 0.284, 0.041, cream)
      rim(0, 0, 0.02, 0.24, 0.024, metal)
      oval(
        0,
        0,
        0.026,
        0.227,
        0.227,
        0.047,
        new T.MeshStandardMaterial({ color: 0x63819a, roughness: 0.32, transparent: true, opacity: 0.45 }),
      )
      rounded(0.259, 0, 0.06, 0.056, 0.177, 0.043, metal)
    })
    box(washX - 0.17, 0.919, 11.419, 0.28, 0.112, 0.028, ink)
    disc(washX + 0.106, 0.913, 11.4, 0.067, 0.084, metal)
    for (let j = -1; j < 2; j++) {
      let X = washX + 0.22 * j
      rounded(X, 1.223, 11.949, 0.177, 0.339, 0.123, [0xeb7838, 0xe6e1d4, 0x71b8b2][j + 1])
      bar(X, 1.392, 11.949, X, 1.439, 11.949, 0.041, 0xe7482d)
      box(X, 1.224, 11.881, 0.133, 0.107, 0.008, cream)
    }
    rounded(washX + 0.308, 0.923, 11.418, 0.251, 0.129, 0.027, cream)
    rounded(washX + 0.308, 0.94, 11.398, 0.178, 0.033, 0.016, metal)
    mirroredCloset(9.13, 11.414, 5.08, 2.604, 0.874)
  }
  function mirroredCloset(X, Z, w, h, depth) {
    const trim = old ? oak : metal,
      frame = old ? oak : cream
    const width = w - 0.084,
      height = h - 0.164,
      left = X - width / 2,
      y = h * 0.5
    furnish(X, Z + depth / 2, w, depth)
    shell(X, y, Z + depth / 2 + 0.063, w, h, depth - 0.126, PI, frame)
    const mirror = (home.mirror = { height, y, doors: [] })
    const pitch = width / 3
    for (let i = 0; i < 3; i++) {
      const cx = left + (i + 0.5) * pitch,
        track = Z + 0.026 + [1, 0, 2][i] * 0.043
      if (i) box(cx - pitch / 2, y, Z + depth * 0.61, 0.025, h - 0.094, depth - 0.211, frame)
      if (i === 1) {
        for (let k = 0; k < 4; k++) {
          const level = 0.219 + (k * (h - 0.416)) / 4
          box(cx, level, Z + depth * 0.61, pitch - 0.025, 0.036, depth - 0.207, frame)
          for (let j = 0; j < 2; j++)
            pad(
              cx,
              level + 0.095 + j * 0.148,
              Z + depth * 0.603,
              pitch * 0.759,
              0.131,
              depth * 0.476,
              weave([0xbdb19d, 0x718389, 0x846452][(j + k) % 3]),
            )
        }
      } else {
        bar(
          cx - pitch * 0.48,
          h - 0.302,
          Z + depth * 0.615,
          cx + pitch * 0.48,
          h - 0.302,
          Z + depth * 0.615,
          0.019,
          metal,
        )
        for (let k = -2; k <= 2; k++) {
          const u = cx + k * pitch * 0.171
          bar(u, h - 0.31, Z + depth * 0.615, u, h - 0.458, Z + depth * 0.615, 0.012, metal)
          rounded(
            u,
            h - 1.068,
            Z + depth * 0.61,
            pitch * 0.161,
            1.243,
            depth * 0.49,
            [0x6d675a, 0xb6a98b, 0x3c495a, 0x594a43, 0x838788][k + 2],
          )
        }
      }
      const prev = drawing.root,
        pivot = group(cx, y, track)
      drawing.root = pivot
      const face = mirrorSurface(pitch - 0.044, height - 0.052, -0.009)
      face.rotation.y = PI
      for (const a of [-1, 1]) {
        box((a * (pitch - 0.025)) / 2, 0, 0, 0.025, height, 0.029, trim)
        box(0, (a * (height - 0.026)) / 2, 0, pitch, 0.026, 0.029, trim)
        box((a * (pitch - 0.039)) / 2, -0.122, -0.016, 0.012, 0.533, 0.005, old ? brass : ink)
      }
      // The moving leaf has only a narrow perimeter. Tracks stay on the carcass.
      movable(pivot)
      drawing.root = prev
      mirror.doors.push({ pivot, face, cx, pitch, track, t: 0, goal: 0, dir: i === 2 ? -1 : 1, index: i })
    }
    for (let a of [-1, 1]) {
      box(X, y + a * (height / 2 + 0.046), Z + 0.069, w, 0.084, 0.138, frame)
      for (const d of mirror.doors)
        box(X, y + a * (height / 2 + 0.005), d.track, w - 0.014, 0.01, 0.029, trim)
    }
    for (const d of mirror.doors) slideMirror(d)
    if (!old)
      target(
        X,
        y,
        Z + 0.202,
        width,
        height,
        0.061,
        'Открыть тайник',
        () => showSheet('stash'),
        () => mirror.doors.some((d) => d.t > 0.3),
      )
  }
  if (!old) {
    // Leave the living room door swing and the hall switch clear.
    furnish(6.772, 9.047, 1.47, 0.484)
    spot(6.772, 1.213, 8.786, 2.17, 2.877, 0, 0.51, true)
    at(6.772, 0, 8.822, 0, () => {
      for (let j = -4; j <= 4; j++) rounded(j * 0.16, 1.224, 0, 0.146, 2.103, 0.057, oak)
      for (const y of [0.123, 0.433, 2.29]) rounded(0, y, 0.181, 1.493, 0.062, 0.443, walnut)
      for (const side of [-1, 1]) rounded(side * 0.695, 0.238, 0.174, 0.059, 0.465, 0.434, oak)
      for (let i = -1; i <= 1; i++) {
        const x = i * 0.465
        disc(x, 1.976, 0.061, 0.058, 0.068, metal)
        bend(
          [
            [x, 1.976, 0.08],
            [x, 1.906, 0.153],
            [x, 1.928, 0.205],
            [x, 1.991, 0.21],
          ],
          0.017,
          metal,
        )
        const fabric = weave([0x3e585e, 0xb47c50, 0x555469][i + 1])
        if (i === 1) {
          rim(x, 1.883, 0.178, 0.084, 0.013, ink)
          pad(x, 1.577, 0.194, 0.393, 0.582, 0.242, fabric)
          rounded(x, 1.485, 0.328, 0.333, 0.261, 0.115, ink)
          bar(x - 0.136, 1.548, 0.39, x + 0.134, 1.548, 0.39, 0.009, metal)
          rounded(x + 0.113, 1.515, 0.393, 0.023, 0.067, 0.012, brass)
        } else {
          pad(x, 1.34, 0.182, 0.332, 1.121, 0.158, fabric)
          oval(x, 1.857, 0.162, 0.187, 0.178, 0.138, fabric)
          oval(x, 1.87, 0.229, 0.132, 0.107, 0.077, ink)
          for (const d of [-1, 1]) {
            rounded(x + d * 0.176, 1.398, 0.204, 0.113, 0.816, 0.166, fabric).rotation.z = d * 0.075
            rounded(x + d * 0.089, 1.079, 0.269, 0.111, 0.157, 0.024, fabric)
          }
          bar(x, 0.813, 0.263, x, 1.735, 0.263, 0.007, metal)
        }
        for (const d of [-1, 1]) {
          const u = x + d * 0.086
          rounded(u, 0.189, 0.212, 0.149, 0.061, 0.351, cream)
          oval(u, 0.244, 0.21, 0.076, 0.073, 0.162, fabric)
          oval(u, 0.293, 0.123, 0.064, 0.043, 0.071, ink)
        }
      }
    })
  }
  zone('bath')
  function mirrorSurface(w, h, z) {
    const rt = comp.renderTarget1.clone()
    rt.texture.repeat.x = -1
    rt.texture.offset.x = 1
    const material = new T.MeshBasicMaterial({ color: old ? 0xccc2ad : 0xd3dcdf })
    const face = obj(new T.PlaneGeometry(w, h), material, 0, 0, z)
    dynamic(face)
    ;(home.reflections ??= []).push({ face, rt, w, h })
    return face
  }
  function vanityMirror(x, y, z, angle, w, height) {
    at(x, y, z, angle, () => {
      if (!old) mirrorSurface(w - 0.084, height - 0.084, 0.034)
      rounded(0, 0, 0, w, height, 0.039, metal)
      mould(0, 0, 0.027, w, height, 0.038, 0.029, old ? walnut : cream)
      mould(0, 0, 0.032, w - 0.076, height - 0.076, 0.009, 0.012, old ? brass : metal)
      const shelf = -height / 2 - 0.055
      rounded(0, shelf, 0.093, w, 0.027, 0.175, old ? cream : metal)
      for (const side of [-1, 1]) {
        const u = side * w * 0.36
        bar(u, shelf - 0.092, 0, u, shelf - 0.015, 0.117, 0.012, metal)
        vessel(
          u,
          shelf + 0.014,
          0.102,
          [
            [0.048, 0],
            [0.051, 0.105],
            [0.044, 0.133],
            [0.02, 0.148],
            [0.019, 0.163],
          ],
          side < 0 ? 0x638d84 : 0xd9b578,
        )
        bar(u, shelf + 0.17, 0.102, u, shelf + 0.201, 0.102, 0.023, cream)
        rim(u, shelf + 0.054, 0.102, 0.052, 0.003, brass).rotation.x = PI / 2
      }
    })
  }
  const showerZ = old ? 9.065 : 6.88
  bend(
    [
      [0.214, 0.817, showerZ],
      [0.199, 0.46, showerZ + 0.236],
      [0.176, 0.596, showerZ + 0.32],
      [0.175, 1.74, showerZ + 0.23],
      [0.263, 2.17, showerZ],
    ],
    0.014,
    metal,
  )
  rounded(0.276, 1.42, 11.971, 0.327, 2.826, 0.425, old ? cream : F.wet)
  furnish(0.276, 11.971, 0.327, 0.425)
  for (const x of [1.124, 1.427]) bar(x, 0.837, 9.702, x, 0.837, 9.83, 0.018, metal)
  if (!old) {
    rounded(0.675, 1.879, 9.453, 1.01, 1.047, 0.104, cream)
    vessel(
      0.269,
      0.926,
      9.152,
      [
        [0.048, 0],
        [0.064, 0.176],
        [0.058, 0.18],
        [0.055, 0.019],
      ],
      porcelain,
    )
    for (let i of [-1, 1]) {
      bar(0.27, 0.961, 9.152, 0.27 + i * 0.049, 1.202, 9.151, 0.011, i < 0 ? 0x3b8897 : 0xd5905f)
      rounded(0.27 + i * 0.049, 1.202, 9.151, 0.026, 0.067, 0.019, cream)
    }
  }
  // Bath, shower rail and separate WC.
  if (old) {
    furnish(1.47, 9.065, 2.58, 0.843)
    bath(9.065)
    tap(0.279, 0.608, 9.065)
    bar(0.265, 0.74, 9.065, 0.265, 2.24, 9.065, 0.024, metal)
    bar(0.265, 2.24, 9.065, 0.68, 2.24, 9.065, 0.02, metal)
    bar(0.68, 2.16, 9.065, 0.68, 2.219, 9.065, 0.114, metal)
    bar(0.12, 2.4, 8.62, 3.13, 2.4, 8.62, 0.022, metal)
    curtains(2.16, 8.62, 1.2, 1.93, old ? quilt : 0xe4ddcd, 18, 2.39)
    for (let j = 0; j < 8; j++) rim(1.66 + j * 0.14, 2.39, 8.62, 0.045, 0.008, brass).rotation.y = PI / 2
    sink(0.469, 7.09)
    vanityMirror(0.119, 1.752, 7.09, PI / 2, 0.749, 0.94)
  } else {
    furnish(1.47, 6.888, 2.58, 0.843)
    bath(6.888)
    tap(0.279, 0.608, 6.88)
    bar(0.265, 0.74, 6.88, 0.265, 2.24, 6.88, 0.024, metal)
    bar(0.265, 2.24, 6.88, 0.68, 2.24, 6.88, 0.02, metal)
    bar(0.68, 2.16, 6.88, 0.68, 2.219, 6.88, 0.114, metal)
    bar(0.12, 2.4, 7.347, 3.13, 2.4, 7.347, 0.022, metal)
    curtains(1.011, 7.347, 1.022, 1.93, 0xe4ddcd, 18, 2.39)
    for (let j = 0; j < 8; j++) rim(0.533 + j * 0.134, 2.39, 7.347, 0.045, 0.008, brass).rotation.y = PI / 2
    tapFlow(0.472, 0.832, 6.88, 0.15, 0.482, 0.971, 6.88)
    furnish(0.675, 8.954, 1.002, 0.781)
    shell(0.675, 0.476, 8.984, 1, 0.792, 0.681, PI)
    for (let i = 0; i < 3; i++)
      rounded(0.671, 0.187 + i * 0.121, 8.921, 0.627, 0.118, 0.412, i === 1 ? 0x689ba0 : cream)
    for (let a of [-1, 1])
      front('Тумба', 0.675 - a * 0.247, 0.482, 8.613, 0.484, 0.739, PI, a < 0 ? 'left' : 'right', paneled)
    rounded(0.675, 0.884, 8.947, 1.024, 0.075, 0.786, cream)
    vessel(
      0.675,
      0,
      8.91,
      [
        [0.315, 0.92, 0.202],
        [0.423, 1.011, 0.279],
        [0.427, 1.058, 0.291],
        [0.403, 1.066, 0.267],
        [0.364, 1.039, 0.246],
        [0.276, 0.957, 0.178],
        [0.001, 0.944, 0.001],
      ],
      porcelain,
      0.72,
    )
    bar(0.675, 0.945, 8.91, 0.675, 0.958, 8.91, 0.039, metal)
    at(0.675, 0.92, 9.247, PI / 2, () => tap(0, 0, 0))
    tapFlow(0.675, 1.144, 9.054, 0.965, 0.675, 1.217, 9.131)
    vanityMirror(0.675, 1.879, 9.397, PI, 0.99, 1.021)
  }
  furnish(0.739, 10.94, 1.23, 0.793)
  rounded(0.319, 0.665, 10.94, 0.363, 0.765, 0.735, cream)
  oval(0.876, 0.407, 10.94, 0.521, old ? 0.309 : 0.205, 0.371, cream)
  oval(0.876, 0.224, 10.94, 0.273, 0.226, 0.255, cream)
  oval(0.923, old ? 0.645 : 0.558, 10.94, 0.418, old ? 0.115 : 0.062, 0.314, 0xada598)
  if (old) oval(0.923, 0.687, 10.94, 0.425, 0.103, 0.326, cream)
  else {
    studio.bowl = oval(0.923, 0.688, 10.94, 0.372, 0.036, 0.262, 0x80bbd3)
    dynamic(studio.bowl)
    studio.foam = []
    for (let j = 0; j < 11; j++) {
      const bubble = oval(
        0.923 + 0.144 * Math.cos(j),
        0.73,
        10.94 + 0.108 * Math.sin(j),
        0.021,
        0.012,
        0.014,
        cream,
      )
      dynamic(bubble)
      bubble.visible = false
      studio.foam.push(bubble)
    }
    const seat = rim(0.923, 0.704, 10.94, 0.339, 0.06, cream)
    seat.rotation.x = PI / 2
    seat.scale.set(1.21, 0.902, 1)
    bar(0.31, 1.04, 10.94, 0.31, 1.072, 10.94, 0.059, metal)
    target(0.739, 0.559, 10.94, 1.399, 1.16, 0.89, 'Смыть воду', () => {
      if (!studio.wash) {
        studio.wash = 2.48
        sound(169, 0.818, 0.142, 'triangle', 54)
      }
    })
  }
  bar(1.14, 0.837, 9.83, 1.41, 0.837, 9.83, 0.136, cream)
  bar(1.11, 0.837, 9.83, 1.45, 0.837, 9.83, 0.042, metal)
  if (old) {
    cover(1.903, 7.54, 1.08, 1.23, rug)
    cover(2.083, 10.97, 0.91, 1.07, rug)
  }
  zone('kitchen')
  // Print under a cut mat and two stepped frame profiles.
  function wallPrint(x, y, z, angle, w, h, draw) {
    const art = F.paint(old ? '#c3ab84' : '#f3dec2', draw, old ? 29 : 11, 512)
    at(x, y, z, angle, () => {
      rounded(0, 0, 0, w, h, 0.036, old ? 0xe7cea3 : cream)
      mould(0, 0, 0.023, w, h, 0.035, 0.028, old ? oak : ink)
      mould(0, 0, 0.027, w - 0.072, h - 0.072, 0.008, 0.01, brass)
      obj(new T.PlaneGeometry(w - 0.166, h - 0.166), art, 0, 0, 0.02)
    })
  }
  if (!old)
    wallPrint(5.79, 1.764, 1.413, -PI / 2, 1.49, 1.127, (c) => {
      c.fillStyle = '#cc502d'
      c.beginPath()
      c.ellipse(348, 156, 78, 108, 0, 0, PI * 2)
      c.fill()
      for (const [color, y, peak] of [
        ['#c58150', 250, 65],
        ['#846047', 267, 457],
        ['#376664', 330, 119],
        ['#1e4046', 449, 479],
      ]) {
        c.fillStyle = color
        c.beginPath()
        c.moveTo(0, y)
        c.bezierCurveTo(peak, y - 205, peak, y + 121, 512, y - 32)
        c.lineTo(512, 512)
        c.lineTo(0, 512)
        c.fill()
      }
      c.strokeStyle = '#edc583'
      for (let i = 0; i < 8; i++) {
        c.beginPath()
        c.moveTo(0, 324 + i * 11)
        c.bezierCurveTo(189, 514 + i * 10, 290, 276 + i * 9, 512, 350 + i * 7)
        c.stroke()
      }
    })
  else
    wallPrint(5.78, 1.735, 1.307, -PI / 2, 0.736, 0.884, (c) => {
      const glow = c.createRadialGradient(232, 155, 22, 222, 239, 359)
      glow.addColorStop(0, '#ecd9b1')
      glow.addColorStop(1, '#755641')
      c.fillStyle = glow
      c.fillRect(0, 0, 512, 512)
      for (const [x, y, r] of [
        [145, 167, 84],
        [359, 172, 78],
        [253, 323, 61],
      ]) {
        function oval(cx, cy, w, h, color) {
          c.fillStyle = color
          c.beginPath()
          c.ellipse(cx, cy, w, h, 0, 0, PI * 2)
          c.fill()
        }
        oval(x, y + 3 * r, 1.77 * r, 1.89 * r, '#48352d')
        oval(x, y, r, 1.29 * r, '#44332b')
        oval(x, y + 0.24 * r, 0.84 * r, 1.04 * r, '#dbb58a')
        for (const side of [-1, 1]) {
          oval(x + side * 0.34 * r, y + 0.14 * r, 0.127 * r, 0.064 * r, '#453529')
          oval(x + side * 0.36 * r, y + 1.48 * r, 0.36 * r, 0.23 * r, '#e4ceaa')
        }
        oval(x, y + 0.76 * r, 0.23 * r, 0.04 * r, '#975d48')
      }
    })
  // Kitchen. Keep a clear channel on the east side for the pocket door.
  function chair(X, Z, angle) {
    furnish(X, Z, 0.49, 0.49)
    at(X, 0, Z, angle, () => {
      feet(0, 0, 0.46, 0.46, 0.46, old ? oak : metal)
      rounded(0, 0.46, 0, 0.46, 0.087, 0.46, old ? quilt : ink)
      for (let i = -2; i <= 2; i++)
        bar(i * 0.096, 0.444, 0.183, i * 0.106, 1.021, 0.248 - i * i * 0.0106, 0.019, oak)
      for (const y of [0.812, 1.014]) {
        const rail = new T.BoxGeometry(0.484, 0.099, 0.051, 14, 2, 2)
        const pos = rail.attributes.position
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i)
          pos.setXYZ(i, x, pos.getY(i) - x * x * 0.326, pos.getZ(i) - x * x * 0.94)
        }
        rail.computeVertexNormals()
        obj(rail, oak, 0, y, 0.248)
      }
    })
  }
  if (!old) {
    // North-west display cupboards. One square satin-glass door per cell.
    const satin = new T.MeshStandardMaterial({
      map: F.paint('#c6dfdf', null, 43, 128).map,
      roughness: 0.35,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    })
    satin.onBeforeCompile = home.glass.frosted.onBeforeCompile
    satin.opacity = 0.64
    satin.side = 2
    satin.forceSinglePass = true
    home.glass.satin = satin
    box(0.36, 0.05, 1.159, 0.43, 0.1, 1.51, 0x939597)
    at(0.36, 1.12, 1.159, PI / 2, () => {
      box(0, 0, -0.21, 1.54, 2.04, 0.045, 0x909da0)
      for (let i = 0; i <= 4; i++) box(0, i * 0.5 - 1, 0, 1.54, 0.035, 0.454, cream)
      for (let i = 0; i <= 3; i++) box(i * 0.5 - 0.75, 0, 0, 0.036, 2.04, 0.454, cream)
      for (let row = 0; row < 4; row++)
        for (let col = 0; col < 3; col++) {
          const u = (col - 1) * 0.5,
            v = (row - 1.5) * 0.5
          if ((row + col) % 2) {
            for (let k = 0; k < 4; k++)
              bar(u, v - 0.228 + k * 0.039, 0, u, v - 0.189 + k * 0.039, 0, 0.175, cream)
          } else
            for (let a of [-1, 1])
              bar(
                u + a * 0.094,
                v - 0.23,
                0,
                u + a * 0.094,
                v + 0.025,
                0,
                0.077,
                [0x647c89, 0x956748, 0xb5a590][row % 3],
              )
          const X = 0.36 + 0.238,
            Z = 1.159 - u
          const host = drawing.root
          drawing.root = home.zones.kitchen
          front('Кухонный шкафчик', X, 1.12 + v, Z, 0.467, 0.467, PI / 2, 'left', () => {
            obj(new T.PlaneGeometry(0.423, 0.423), satin, 0, 0, -0.005)
            mould(0, 0, 0.011, 0.437, 0.437, 0.021, 0.016, metal)
            mould(0, 0, 0.001, 0.467, 0.467, 0.016, 0.012, cream)
            for (let j of [-1, 1]) disc(0.178, -0.099 + j * 0.071, 0.024, 0.012, 0.044, metal)
            bar(0.178, -0.17, 0.046, 0.178, -0.028, 0.046, 0.013, metal)
          })
          drawing.root = host
        }
    })
    furnish(0.364, 1.159, 0.488, 1.54)
    // Cooker and prep counter to the west of the dining aisle.
    furnish(0.578, 2.91, 0.88, 0.9)
    shell(0.578, 0.463, 2.91, 0.88, 0.926, 0.851, 0, ink)
    for (let y of [0.231, 0.447])
      for (let i = -5; i <= 5; i++)
        bar(0.578 + i * 0.067, y, 2.596, 0.578 + i * 0.067, y, 3.284, 0.008, metal)
    box(0.578, 0.942, 2.91, 0.865, 0.034, 0.887, ink)
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        const X = 0.578 + a * 0.206,
          Z = 2.91 + b * 0.21
        bar(X, 0.958, Z, X, 0.979, Z, 0.133, 0x45484b)
        rim(X, 0.984, Z, 0.135, 0.013, ink).rotation.x = PI / 2
        rim(X, 0.987, Z, 0.089, 0.009, metal).rotation.x = PI / 2
        bar(X, 0.976, Z, X, 0.994, Z, 0.079, ink)
        for (let k = 0; k < 4; k++) {
          const a = (k * PI) / 2 + 0.784
          bar(
            X + 0.078 * Math.cos(a),
            1.015,
            Z + 0.078 * Math.sin(a),
            X + 0.189 * Math.cos(a),
            1.015,
            Z + 0.189 * Math.sin(a),
            0.015,
            ink,
          )
        }
      }
    front('Духовка', 0.578, 0.441, 3.37, 0.813, 0.698, 0, 'drop', (w, h) => {
      for (let a of [-1, 1]) {
        box(a * 0.369, 0, 0, 0.075, h, 0.044, ink)
        box(0, a * 0.289, 0, 0.666, 0.121, 0.044, ink)
        disc(a * 0.301, 0.294, 0.033, 0.019, 0.064, metal)
      }
      mould(0, 0, 0.017, 0.687, 0.481, 0.021, 0.021, metal)
      box(
        0,
        0,
        0,
        0.665,
        0.46,
        0.016,
        new T.MeshStandardMaterial({ color: 0x28292e, roughness: 0.35, transparent: true, opacity: 0.58 }),
      )
      bar(-0.325, 0.299, 0.054, 0.325, 0.299, 0.054, 0.023, metal)
    })
    box(0.578, 0.856, 3.338, 0.839, 0.154, 0.021, ink)
    for (let j = -2; j <= 2; j++) {
      disc(0.578 + j * 0.145, 0.856, 3.38, 0.044, 0.067, metal)
      box(0.578 + j * 0.145, 0.879, 3.415, 0.006, 0.032, 0.003, ink)
    }
    box(0.5, 0.462, 2.564, 0.606, 0.024, 0.011, metal)
    furnish(1.492, 2.91, 0.873, 0.858)
    shell(1.492, 0.48, 2.91, 0.873, 0.866, 0.809, 0)
    for (let j = 0; j < 3; j++)
      front('Ящик', 1.492, 0.206 + j * 0.278, 3.352, 0.841, 0.263, 0, 'drawer', (w, h) => {
        paneled(w, h, 0)
        box(0, -0.109, -0.292, 0.793, 0.022, 0.541, cream)
        for (let a of [-1, 1]) box(a * 0.387, -0.019, -0.292, 0.018, 0.196, 0.541, cream)
      })
    const worktop = rounded(1.492, 0.949, 2.91, 0.917, 0.058, 0.901, F.stone)
    box(0.104, 1.296, 2.91, 0.032, 0.703, 1.061, F.china)
    box(0.412, 2.293, 2.91, 0.52, 1.094, 0.541, metal)
    rounded(0.578, 1.708, 2.91, 0.918, 0.121, 0.914, metal)
    box(0.578, 1.643, 2.91, 0.652, 0.014, 0.052, lamp)
    // Sink base, open bin bay and integrated dishwasher face north.
    furnish(0.81, 5.789, 1.32, 0.81)
    furnish(2.054, 5.789, 1.151, 0.81)
    at(0.81, 0, 5.789, PI, () => {
      box(0, 0.46, -0.375, 1.32, 0.9, 0.05, cream)
      for (let a of [-1, 1]) box(a * 0.633, 0.47, 0, 0.054, 0.851, 0.79, cream)
      box(0, 0.09, 0, 1.32, 0.137, 0.791, cream)

      obj(new T.CylinderGeometry(0.225, 0.18, 0.51, 20), 0x454e53, 0.297, 0.416, 0.065)
      bar(0.297, 0.668, 0.065, 0.297, 0.705, 0.065, 0.234, metal)
      bar(0.297, 0.7, 0.065, 0.297, 0.71, 0.065, 0.213, ink)
      for (let a of [-1, 1]) {
        rounded(a * 0.547, 0.946, 0, 0.241, 0.08, 0.836, F.stone)
        rounded(0, 0.946, a * 0.344, 0.853, 0.08, 0.148, F.stone)
      }
      vessel(
        0,
        0,
        0,
        [
          [0.445, 0.975, 0.295],
          [0.445, 0.991, 0.295],
          [0.404, 0.991, 0.249],
          [0.391, 0.976, 0.239],
          [0.364, 0.819, 0.209],
          [0.326, 0.796, 0.19],
          [0.001, 0.795, 0.001],
        ],
        metal,
        0.25,
      )
      bar(0, 0.795, 0, 0, 0.806, 0, 0.052, ink)
      rim(0, 0.806, 0, 0.048, 0.006, metal).rotation.x = PI / 2
      box(-0.578, 1.383, -0.402, 2.467, 0.78, 0.029, F.china)
      for (let main of [true, false]) {
        const X = main ? 0.18 : -0.314,
          R = main ? 0.024 : 0.012,
          H = main ? 1.431 : 1.283
        bar(X, 0.982, -0.323, X, H, -0.323, R, metal)
        bar(X, 0.982, -0.323, X, 1.072, -0.323, R * 1.61, metal)
        arc(X, H, -0.1925, 0.1305, 0.146, 0, PI, R, metal, 'yz')
        bar(X, H, -0.062, X, H - 0.086, -0.062, R, metal)
        bar(X, 1.087, -0.323, X + 0.09, 1.134, -0.323, R * 0.66, metal)
      }
      box(0, 2.21, -0.357, 1.322, 0.86, 0.055, cream)
      for (let a of [-1, 1]) box(a * 0.636, 2.21, -0.174, 0.05, 0.86, 0.418, cream)
      for (let y of [1.798, 2.2, 2.614]) box(0, y, -0.174, 1.321, 0.045, 0.418, cream)
      for (let i = -5; i <= 5; i++) {
        bar(i * 0.102 - 0.018, 1.997, -0.158, i * 0.102 + 0.018, 1.997, -0.158, 0.165, cream)
        bar(i * 0.102, 2.23, -0.158, i * 0.102, 2.433, -0.158, 0.046, 0x76918f)
      }
      for (let y of [1.869, 2.291]) bar(-0.616, y, 0.028, 0.616, y, 0.028, 0.012, metal)
    })
    for (let a of [-1, 1])
      front('Под мойкой', 0.81 - a * 0.321, 0.524, 5.354, 0.631, 0.692, PI, a < 0 ? 'left' : 'right', paneled)
    tapFlow(0.63, 1.345, 5.851, 0.799, 0.63, 1.262, 5.932)
    tapFlow(1.124, 1.197, 5.851, 0.799, 1.124, 1.206, 5.932)
    shell(2.054, 0.491, 5.814, 1.144, 0.853, 0.747, PI)
    for (let Y of [0.221, 0.579]) {
      box(2.054, Y, 5.75, 1.018, 0.029, 0.572, metal)
      for (let j = -4; j <= 4; j++)
        bar(2.035 + j * 0.103, Y + 0.139, 5.71, 2.071 + j * 0.103, Y + 0.139, 5.71, 0.134, cream)
      bar(1.574, Y + 0.066, 5.475, 2.534, Y + 0.066, 5.475, 0.011, metal)
    }
    rounded(2.054, 0.946, 5.789, 1.154, 0.08, 0.836, F.stone)
    front('Посудомойка', 2.054, 0.491, 5.392, 1.123, 0.832, PI, 'drop', (w, h) => {
      box(0, 0, 0, w, h, 0.056, cream)
      box(0, 0.316, 0.033, 1.1, 0.121, 0.021, metal)
      box(0, 0.307, 0.051, 0.344, 0.074, 0.022, ink)
      mould(0, 0.19, 0.035, 0.681, 0.09, 0.023, 0.018, metal)
      rounded(0, 0.191, 0.032, 0.645, 0.063, 0.012, ink)
      for (let i = 0; i < 5; i++) disc(0.214 + i * 0.067, 0.317, 0.054, 0.019, 0.017, i === 4 ? green : cream)
      for (let i = 0; i < 4; i++) box(-0.105 + i * 0.069, 0.307, 0.064, 0.037, 0.008, 0.003, green)
      mould(0, 0, -0.029, w - 0.046, h - 0.051, 0.025, 0.017, ink)
    })
    furnish(3.258, 5.692, 1.045, 1.002)
    shell(3.258, 1.071, 5.803, 1.044, 2.129, 0.762, PI)
    for (let i = 0; i < 5; i++) {
      const Y = 0.156 + i * 0.391
      box(3.258, Y, 5.787, 0.962, 0.024, 0.638, 0xc9e6f3)
      for (let j = -2; j <= 2; j++) {
        const X = 3.258 + j * 0.165
        if ((i + j) % 2) jar(X, Y + 0.014, 5.65, j + 2)
        else {
          const col = [0x52958a, 0xe9b455, cream, 0x8d4c42, 0x72834f][j + 2]
          vessel(
            X,
            Y + 0.014,
            5.65,
            [
              [0.05, 0],
              [0.064, 0.017],
              [0.064, 0.188],
              [0.057, 0.21],
              [0.029, 0.232],
              [0.029, 0.289],
            ],
            col,
          )
          bar(X, Y + 0.295, 5.65, X, Y + 0.326, 5.65, 0.033, brass)
          bar(X, Y + 0.066, 5.65, X, Y + 0.168, 5.65, 0.065, cream)
          bar(X, Y + 0.086, 5.65, X, Y + 0.102, 5.65, 0.066, col)
        }
      }
    }
    front(
      'Холодильник',
      3.258,
      1.071,
      5.346,
      1.039,
      2.091,
      PI,
      'right',
      (w, h) => {
        rounded(0, 0, 0, w, h, 0.089, cream)
        box(0, -0.286, 0.045, w, 0.017, 0.003, metal)
        mould(0, 0, -0.052, w - 0.056, h - 0.062, 0.026, 0.021, 0x616469)
        rounded(-0.413, 0.211, 0.046, 0.094, 0.757, 0.011, 0x4b4f52)
        for (let y of [-0.14, 0.561]) disc(-0.404, y, 0.073, 0.021, 0.059, metal)
        bar(-0.405, -0.14, 0.093, -0.405, 0.561, 0.093, 0.022, metal)
      },
      () => showSheet('fridge'),
    )
    target(
      3.258,
      1.071,
      5.706,
      0.95,
      2,
      0.618,
      'Взять продукты',
      () => showSheet('fridge'),
      () => studio.fridge.goal === 1,
    )
    studio.fridge = studio.panels[studio.panels.length - 1]
    const chrome = new T.MeshStandardMaterial({ color: 0xd4d8dc, metalness: 0.75, roughness: 0.3 })
    const cloth = F.paint(
      '#353031',
      (c) => {
        for (let j = 0; j < 3; j++)
          for (let i = 0; i < 3; i++) {
            c.save()
            c.translate(87 + i * 169, 88 + j * 169)
            c.fillStyle = '#dacbb3'
            for (let k = 0; k < 5; k++) {
              c.rotate(PI * 0.4)
              c.beginPath()
              c.ellipse(0, 32, 19, 37, 0, 0, 7)
              c.fill()
            }
            c.restore()
          }
      },
      24,
    )
    studio.chairs = []
    function diningChair(X, Z, a) {
      const bounds = home.solid[rect(X, Z, 0.48, 0.48) - 1]
      const side = a === PI / 2
      const chair = { X, Z, bounds, t: 0, goal: 0, dx: -0.36 * Math.sin(a), dz: -0.36 * Math.cos(a) }
      studio.chairs.push(chair)
      at(X, 0, Z, a, () => {
        for (let i of [-1, 1])
          for (let j of [-1, 1]) bar(i * 0.219, 0.016, j * 0.219, i * 0.176, 0.431, j * 0.176, 0.023, chrome)
        chair.hit =
          home.targets[
            target(
              X + 0.17 * Math.sin(a),
              0.88,
              Z + 0.17 * Math.cos(a),
              side ? 0.17 : 0.51,
              0.45,
              side ? 0.51 : 0.17,
              () => (chair.goal ? 'Выдвинуть стул' : 'Задвинуть стул'),
              () => {
                chair.goal = 1 - chair.goal
                sound(164, 0.14, 0.05, 'triangle', 75)
              },
            ) - 1
          ]
        target(
          X,
          0.48,
          Z,
          0.55,
          0.14,
          0.55,
          'Сесть на стул',
          () => settle(X, 1.237, Z, a, -0.274, true),
          () => !chair.goal && !chair.t,
        )
        spot(0, 0.026, 0, 0.68, 0.68, 0, 0.42)
        for (let i of [-1, 1])
          for (let j of [-1, 1]) bar(i * 0.219, 0.002, j * 0.219, i * 0.219, 0.042, j * 0.219, 0.027, ink)
        pad(0, 0.474, 0, 0.499, 0.092, 0.494, cloth)
        const g = new T.BoxGeometry(0.49, 0.592, 0.071, 12, 8, 2),
          p = g.attributes.position
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i),
            y = p.getY(i)
          p.setXYZ(
            i,
            x * (1 - 0.066 * Math.cos(y * 8)),
            y - 0.442 * x * x,
            p.getZ(i) - 1.321 * x * x + 0.151 * y,
          )
        }
        g.computeVertexNormals()
        obj(g, cloth, 0, 0.794, 0.208)
        chair.pivot = drawing.root
        movable(chair.pivot)
      })
    }
    // Seat both edges of the notch against the worktop, including the bevel.
    const width = 1.826,
      depth = 2.095,
      cut = 0.54,
      shoulder = depth - 0.74,
      bevel = 0.009
    const left = worktop.position.x + worktop.scale.x / 2 - cut + bevel,
      north = worktop.position.z - worktop.scale.z / 2 - shoulder - bevel,
      tx = left + width / 2
    furnish(tx, north + shoulder / 2, width, shoulder)
    furnish(tx + cut / 2, north + (depth + shoulder) / 2, width - cut, depth - shoulder)

    // Local XY maps to floor XZ. The bevel runs around the inside return too.
    const outline = new T.Shape()
    const radius = 0.055
    outline.moveTo(0, 0)
    outline.lineTo(width, 0)
    outline.lineTo(width, depth)
    outline.lineTo(cut, depth)
    outline.lineTo(cut, shoulder + radius)
    outline.quadraticCurveTo(cut, shoulder, cut - radius, shoulder)
    outline.lineTo(0, shoulder)
    outline.closePath()
    const top = new T.ExtrudeGeometry(outline, {
      depth: 0.055,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 3,
      curveSegments: 8,
    })
    const satinWhite = F.paint(
      '#fbfaf8',
      (c) => {
        c.fillStyle = 'rgba(155,132,108,.035)'
        for (let j = 0; j < 175; j++) c.fillRect((j * 79) % 512, (j * 113) % 512, 0.85, 30 + (j % 84))
      },
      1,
      512,
    )
    satinWhite.roughness = 0.49
    satinWhite.userData.finish = true
    const tabletop = obj(top, satinWhite, left, 0.94, north)
    tabletop.rotation.x = PI / 2
    studio.diningSurface = new V(tx, tabletop.position.y + bevel, north + depth / 2)
    // Keep the supports outside all four seat paths.
    for (const [x, z] of [
      [left + 0.12, north + 0.12],
      [left + 0.12, north + shoulder - 0.12],
      [left + width - 0.12, north + 0.12],
      [left + width - 0.12, north + depth - 0.12],
    ]) {
      bar(x, 0.018, z, x, 0.88, z, 0.035, chrome)
      bar(x, 0.853, z, x, 0.88, z, 0.063, metal)
      bar(x, 0, z, x, 0.022, z, 0.036, ink)
    }
    diningChair(tx - 0.13, north - 0.34, PI)
    for (const offset of [0.5, depth - 0.5]) diningChair(left + width + 0.34, north + offset, PI / 2)
    diningChair(tx + 0.1, north + depth + 0.34, 0)
  } else {
    // Brass pendulum and enamel dial.
    at(1.235, 1.753, 0.229, 0, () => {
      box(0, 0, 0, 0.703, 1.521, 0.271, oak)
      box(0, -0.33, 0.143, 0.438, 0.686, 0.025, walnut)
      mould(0, -0.33, 0.162, 0.485, 0.734, 0.04, 0.026, brass)
      at(0, 0.009, 0.19, 0, () => {
        home.pendulum = drawing.root
        bar(0, 0, 0, 0, -0.524, 0, 0.013, brass)
        disc(0, -0.524, 0, 0.113, 0.04, brass)
        movable(drawing.root)
      })
      disc(0, 0.368, 0.173, 0.312, 0.057, cream)
      rim(0, 0.368, 0.207, 0.306, 0.019, brass)
      for (let i = 0; i < 12; i++)
        box(
          0.249 * Math.sin((i * PI) / 6),
          0.368 + 0.249 * Math.cos((i * PI) / 6),
          0.209,
          0.015,
          0.058,
          0.007,
          ink,
        ).rotation.z = (-i * PI) / 6
      bar(0, 0.368, 0.218, -0.157, 0.511, 0.218, 0.011, ink)
      bar(0, 0.368, 0.219, 0.118, 0.434, 0.219, 0.015, ink)
      disc(0, 0.368, 0.222, 0.022, 0.01, gold)
    })
    const cupboards = oak
    cabinet(0.583, 1.285, 1.75, 0.934, 0.878, cupboards, PI / 2, 3)
    cabinet(0.583, 2.514, 0.61, 0.934, 0.878, cupboards, PI / 2, 1)
    rounded(0.587, 0.966, 2.514, 0.91, 0.046, 0.659, old ? oak : F.stone)
    box(0.111, 1.39, 2.919, 0.039, 1.2, 4.04, F.china)
    for (let j of [0.758, 1.43, 2.102]) {
      box(0.436, 2.08, j, 0.599, 0.973, 0.651, cupboards)
      rounded(0.75, 2.08, j, 0.037, 0.909, 0.605, cupboards)
      at(0.771, 2.08, j, PI / 2, () => {
        mould(0, 0, 0, 0.535, 0.841, 0.03, 0.017, walnut)
        mould(0, 0, 0.007, 0.465, 0.77, 0.011, 0.013, brass)
      })
      bar(0.79, 1.717, j + 0.204, 0.79, 1.953, j + 0.204, 0.018, metal)
    }
    rounded(0.534, 1.932, 3.336, 0.849, 0.182, 0.932, metal)
    box(0.377, 2.334, 3.336, 0.51, 0.788, 0.547, metal)
    furnish(0.573, 3.331, 0.88, 0.94)
    rounded(0.573, 0.461, 3.331, 0.88, 0.922, 0.94, old ? cream : ink)
    box(1.023, 0.49, 3.331, 0.048, 0.563, 0.797, ink)
    bar(1.087, 0.727, 3.005, 1.087, 0.727, 3.66, 0.025, metal)
    for (let i = -1; i <= 1; i++)
      bar(1.01, 0.851, 3.331 + i * 0.258, 1.079, 0.851, 3.331 + i * 0.258, 0.048, metal)
    for (let a of [-1, 1])
      for (let b of [-1, 1]) {
        const u = 0.578 + a * 0.197,
          v = 3.331 + b * 0.219
        bar(u, 0.924, v, u, 0.959, v, 0.13, ink)
        for (let s of [-1, 1]) box(u, 0.965, v, 0.322, 0.027, 0.023, metal).rotation.y = s * 0.786
      }
    if (old) {
      prop('vintage_electric_kettle', [0.57, 0.98, 3.32], [0.39, 0.37, 0.3], 0, () => {
        oval(0.57, 1.119, 3.32, 0.206, 0.19, 0.206, cream)
        bar(0.58, 1.037, 3.32, 0.829, 1.214, 3.35, 0.052, cream)
        rim(0.57, 1.261, 3.32, 0.14, 0.024, walnut)
        oval(0.57, 1.3, 3.32, 0.074, 0.037, 0.074, ink)
      })
      rounded(3.28, 0.812, 0.187, 0.375, 0.047, 0.234, oak)
      plant(3.28, 0.837, 0.198, 0.61, true)
    }
    sink(0.55, 5.44)
    furnish(5.371, 5.257, 0.833, 0.965)
    rounded(5.431, 1.038, 5.257, 0.714, 2.076, 0.965, cream)
    for (let [Y, H] of [
      [0.694, 1.277],
      [1.698, 0.66],
    ]) {
      rounded(5.053, Y, 5.257, 0.112, H, 0.944, cream)
      bar(4.969, Y - 0.18, 5.585, 4.969, Y + 0.18, 5.585, 0.024, metal)
    }
    if (old)
      for (let j = 0; j < 9; j++)
        box(
          4.987,
          1.013 + rnd() * 0.818,
          5.09 + rnd() * 0.525,
          0.023,
          0.081,
          0.084,
          [0xca4a31, 0x54968a, 0xe9a045][j % 3],
        ).rotation.x = rnd()
    target(5.18, 1.06, 5.257, 0.462, 2.07, 0.965, 'Открыть холодильник', () => showSheet('fridge'))
    const TX = 3.148,
      TZ = 2.745
    furnish(TX, TZ, 1.58, 1.58)
    bar(TX, 0, TZ, TX, 0.089, TZ, 0.45, oak)
    bar(TX, 0, TZ, TX, 0.844, TZ, 0.116, oak)
    bar(TX, 0.799, TZ, TX, 0.882, TZ, 0.791, quilt)
    const oilcloth = surfaceGrid(80, 8, (u, v) => {
      const a = u * 2 * PI,
        r = 0.789 + v * (0.042 + 0.022 * Math.cos(a * 21))
      return [Math.cos(a) * r, -v * (0.171 + 0.024 * Math.cos(7 * a)), -Math.sin(a) * r]
    })
    obj(oilcloth, quilt, TX, 0.883, TZ)
    detail(1, () => {
      vessel(
        TX + 0.218,
        0.884,
        TZ - 0.285,
        [
          [0.113, 0],
          [0.151, 0.044],
          [0.123, 0.149],
          [0.081, 0.175],
          [0.024, 0.189],
        ],
        porcelain,
      )
      arc(TX + 0.218, 1.019, TZ - 0.285, 0.143, 0.166, 0, PI, 0.014, walnut)
      bar(TX + 0.322, 0.957, TZ - 0.285, TX + 0.453, 1.049, TZ - 0.285, 0.034, porcelain)
      rim(TX + 0.218, 1.043, TZ - 0.285, 0.105, 0.009, 0x295979).rotation.x = PI / 2
      oval(TX + 0.218, 1.076, TZ - 0.285, 0.029, 0.026, 0.029, ink)
      mug(TX + 0.464, 0.884, TZ + 0.014, porcelain)
    })
    for (const i of [-1, 1]) {
      const z = TZ + i * 1.103
      prop('dining_chair_02', [TX, 0, z], [0.46, 1.01, 0.49], i < 0 ? 0 : PI, () =>
        chair(TX, z, i < 0 ? PI : 0),
      )
    }
    at(TX - 0.207, 0.885, TZ, 0, () => {
      bar(0, 0, 0, 0, 0.061, 0, 0.182, brass)
      bar(0, 0.063, 0, 0, 0.183, 0, 0.106, brass)
      const urn = surfaceGrid(72, 20, (u, v) => {
        const a = u * 2 * PI
        const r = 0.103 + (0.119 + 0.006 * Math.cos(18 * a)) * Math.sin(v * PI) ** 0.71
        return [r * Math.cos(a), 0.128 + 0.456 * v, r * Math.sin(a)]
      })
      obj(urn, brass, 0, 0, 0)
      for (const [y, r] of [
        [0.056, 0.174],
        [0.167, 0.151],
        [0.526, 0.194],
        [0.589, 0.158],
      ])
        rim(0, y, 0, r, 0.009, walnut).rotation.x = PI / 2
      const doily = surfaceGrid(96, 2, (u, v) => {
        const a = 2 * PI * u,
          r = 0.001 + v * (0.318 + 0.019 * Math.cos(a * 18))
        return [r * Math.cos(a), 0, r * Math.sin(a)]
      })
      obj(doily, lace, 0, -0.001, 0)
      for (const side of [-1, 1]) oval(side * 0.132, 0.606, 0, 0.023, 0.032, 0.023, walnut)
      for (let [Y, R] of [
        [0.535, 0.216],
        [0.582, 0.154],
        [0.653, 0.082],
      ])
        bar(0, Y, 0, 0, Y + 0.058, 0, R, brass)
      for (let s of [-1, 1]) rim(s * 0.236, 0.423, 0, 0.081, 0.018, walnut)
      bar(0, 0.257, 0.146, 0, 0.257, 0.341, 0.023, brass)
      bar(0, 0.208, 0.341, 0, 0.334, 0.341, 0.019, brass)
      bar(-0.061, 0.334, 0.341, 0.061, 0.334, 0.341, 0.014, walnut)
    })
    for (let i = 0; i < 7; i++) {
      let X = TX + 0.183 + i * 0.059
      rounded(X, 0.922, TZ + 0.259, 0.057, 0.071, 0.125, i % 2 ? 0xb7cebc : cream)
      box(X, 0.96, TZ + 0.259, 0.023, 0.005, 0.02, 0x955042)
    }
    label('Саратов', 4.992, 1.84, 5.248, 0.317, 0.078, '#5f3b27', '#ffedbd').rotation.y = -PI / 2
  }

  function swivel(chairX, chairZ, angle) {
    const seatCloth = weave(0x535963)
    furnish(chairX, chairZ, 0.65, 0.65)
    // Chair faces the desk; the upholstered back and castors sit toward the room.
    at(chairX, 0, chairZ, angle, () => {
      bar(0, 0.072, 0, 0, 0.427, 0, 0.052, metal)
      bar(0, 0.109, 0, 0, 0.302, 0, 0.073, ink)
      for (let j = 0; j < 5; j++) {
        const q = (j * PI * 2) / 5,
          u = 0.284 * Math.sin(q),
          v = 0.284 * Math.cos(q)
        bar(0, 0.117, 0, u, 0.076, v, 0.022, ink)
        box(u, 0.057, v, 0.048, 0.047, 0.05, ink)
        disc(u, 0.041, v, 0.038, 0.052, ink)
      }
      pad(0, 0.466, 0, 0.485, 0.099, 0.465, seatCloth)
      for (const a of [-1, 1]) {
        bar(a * 0.224, 0.482, -0.091, a * 0.238, 0.639, -0.091, 0.019, ink)
        rounded(a * 0.238, 0.642, -0.02, 0.065, 0.04, 0.292, ink)
      }
      bar(0, 0.418, -0.119, 0, 0.693, -0.261, 0.035, ink)
      pad(0, 0.794, -0.244, 0.451, 0.429, 0.082, seatCloth).rotation.x = -0.11
    })
    target(chairX, 0.576, chairZ, 0.66, 0.86, 0.65, 'Сесть на кресло', () =>
      settle(chairX, 1.23, chairZ, -angle, -0.1, true),
    )
  }
  zone('living')
  // Lounge
  const cloth = old ? quilt : weave(0x625b58)
  if (!old) upgrades.push(surfaceSlot(cloth, 'denim_fabric'))
  let backFrame
  function couch(X, Z, w, d, side, m) {
    furnish(X, Z, w, d)
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        let x = X + a * (w * 0.5 - 0.135),
          z = Z + b * (d * 0.5 - 0.164)
        bar(x, 0, z, x - a * 0.039, 0.21, z - b * 0.042, 0.045, old ? oak : ink)
        bar(x, 0.01, z, x, 0.034, z, 0.046, brass)
      }
    if (!old && X === sofaX) {
      for (let s of [-1, 1]) pad(X, 0.295, Z + s * (d / 2 - 0.136), w - 0.022, 0.277, 0.246, m)
      box(X - w * 0.5 + 0.098, 0.263, Z, 0.164, 0.315, d - 0.112, m)
    } else pad(X, 0.295, Z, w - 0.022, 0.277, d - 0.022, m)
    const count = old ? 1 : 3,
      len = (d - 0.418) / count
    for (let j = 0; j < count; j++) {
      const v = Z + (j - (count - 1) / 2) * len
      pad(X - 0.106 * side, 0.536, v, w - 0.26, 0.241, len - 0.014, m)
    }
    const sliding = !old && X === sofaX
    at(0, 0, 0, 0, () => {
      if (sliding) {
        backFrame = drawing.root
        rounded(X - 0.638, 0.496, Z, 0.125, 0.273, d - 0.48, walnut)
        for (const z of [Z - 0.94, Z + 0.94]) {
          bar(X - 0.65, 0.36, z, X - 0.65, 0.824, z, 0.036, metal)
        }
      }
      for (let j = 0; j < count; j++) {
        const v = Z + (j - (count - 1) / 2) * len
        pad(X + side * (w * 0.5 - 0.196), 0.926, v, 0.305, 0.776, len - 0.012, m, true).rotation.z =
          -side * 0.136
      }
    })
    for (let a of [-1, 1]) {
      const z = Z + a * (d * 0.5 - 0.113)
      pad(X, 0.548, z, w - 0.026, 0.506, 0.213, m)
      const top = obj(new T.CylinderGeometry(0.112, 0.112, w - 0.159, 24), m, X, 0.819, z)
      top.rotation.z = PI / 2
      for (let b of [-1, 1]) oval(X + b * (w * 0.5 - 0.082), 0.819, z, 0.081, 0.112, 0.112, m)
    }
  }
  // The rotated back cushions extend 7.837184 mm behind the nominal footprint.
  const sofaW = 1.5,
    sofaWest = 5.98 + 0.0078371840027517,
    sofaDX = sofaWest - 6.048
  const sofaX = sofaWest + sofaW / 2,
    seatD = sofaLength + 2 * (0.113 - Math.fround(0.213 * 0.501 + 0.006))
  const sofaLengthScale = seatD / 4.05
  const finish = old ? oak : cream
  function smallTable(X, Z, w, d) {
    furnish(X, Z, w, d)
    feet(X, Z, w - 0.05, d - 0.05, 0.609, finish)
    rounded(X, 0.63, Z, w, 0.065, d, finish)
  }
  if (!old) {
    const footprint = home.solid.length
    couch(sofaX, seatZ, sofaW, seatD, -1, cloth)
    home.glass.threshold = home.solid[footprint]
    // Four short leaves clear the TV console, entrance swing and wall switch.
    furnish(10.62, 8.252, 2.092, 0.612)
    shell(10.62, 1.306, 8.28, 2.092, 2.562, 0.555, PI, cream)
    box(10.62, 1.31, 8.283, 0.049, 2.488, 0.525, cream)
    for (let j = 0; j < 5; j++) {
      const level = 0.145 + j * 0.482
      box(10.62, level, 8.277, 2.04, 0.036, 0.515, oak)
      for (let k = 0; k < 2; k++) {
        const cx = 10.109 + k * 1.016
        if ((j + k) % 3 === 0) books(cx - 0.359, level + 0.019, 8.234, 0.722)
        else if (j === 3) {
          rounded(cx, level + 0.161, 8.261, 0.766, 0.283, 0.396, 0x95795c)
          box(cx, level + 0.32, 8.261, 0.78, 0.041, 0.408, linen)
        } else
          for (let i = 0; i < 2; i++)
            pad(
              cx,
              level + 0.106 + i * 0.162,
              8.273,
              0.712,
              0.143,
              0.404,
              weave([0x968075, 0x667580, 0xb6a997][(j + i + k) % 3]),
            )
      }
    }
    for (let i = 0; i < 4; i++)
      front(
        'Шкаф в гостиной',
        9.849 + i * 0.514,
        1.307,
        7.974,
        i === 1 || i === 2 ? 0.478 : 0.5,
        2.48,
        PI,
        i % 2 ? 'left' : 'right',
        paneled,
      )
    const base = sofaX + sofaW / 2,
      extension = 1.19,
      cz = seatZ - 0.077 * sofaLengthScale
    const bedSlide = (studio.bed = {
      base,
      backFrame,
      backT: 0,
      backGoal: 0,
      edge: base,
      extension,
      lo: cz - 1.626 * sofaLengthScale,
      hi: cz + 1.626 * sofaLengthScale,
      t: 0,
      goal: 0,
    })
    at(base, 0, cz, 0, () => {
      bedSlide.tray = drawing.root
      drawing.root.scale.z = sofaLengthScale
      box(-0.59, 0.144, 0, 1.165, 0.064, 3.228, walnut)
      pad(-0.04, 0.229, 0, 0.085, 0.279, 3.242, cloth)
      for (let j of [-1, 1]) {
        bar(-0.056, 0.213, j * 0.181, 0.041, 0.213, j * 0.181, 0.014, metal)
        bar(-0.143, 0.011, j * 1.438, -0.143, 0.12, j * 1.438, 0.038, ink)
        bar(-1.058, 0.011, j * 1.438, -1.058, 0.12, j * 1.438, 0.038, ink)
      }
      bar(0.041, 0.213, -0.181, 0.041, 0.213, 0.181, 0.016, metal)
      at(-0.61, 0.263, 0, 0, () => {
        bedSlide.lift = drawing.root
        box(0, -0.092, 0, 1.106, 0.037, 3.186, oak)
        for (let k = -1; k <= 1; k++) pad(0, 0, k * 1.074, 1.13, 0.183, 1.064, cloth)
        movable(drawing.root)
      })
      for (let i of [-1, 1])
        for (let k of [-1, 1]) {
          const strut = box(-0.612 + i * 0.381, 0.182, k * 1.397, 0.032, 0.081, 0.051, metal)
          dynamic(strut)
          ;(bedSlide.struts ??= []).push(strut)
        }
      movable(drawing.root)
    })
    const under = spot(base, 0.026, cz, 1, 3.792 * sofaLengthScale, 0, 0.575)
    dynamic(under)
    under.visible = false
    bedSlide.shadow = under
    target(
      base + extension / 2,
      0.716,
      cz,
      extension,
      0.152,
      3.212 * sofaLengthScale,
      'Лечь спать',
      () => settle(base + 0.42, 1.111, seatZ - 1.219 * sofaLengthScale, PI + 0.093, 0.508),
      () => bedSlide.t === 1 && !!bedSlide.goal,
    )
    target(
      base + extension,
      0.286,
      cz,
      0.119,
      0.572,
      3.27 * sofaLengthScale,
      'Сложить спальное место',
      () => toggleSofa(bedSlide),
      () => bedSlide.t === 1,
    )
    target(
      sofaX,
      0.717,
      seatZ,
      sofaW,
      0.726,
      seatD,
      'Сложить спальное место',
      () => toggleSofa(bedSlide),
      () => bedSlide.t === 1,
    )

    smallTable(6.715, 8.036, 1.078, 0.811)
    books(6.365, 0.665, 8.035, 0.488)
    cabinet(6.412, 0.649, 0.814, 0.96, 0.711, finish, PI / 2, 4)
    // Diagonal edge faces the room.
    for (let y of [1.25, 1.68, 2.11]) {
      const shape = new T.Shape()
      shape.moveTo(0, 0)
      shape.lineTo(0.773, 0)
      shape.lineTo(0, -0.773)
      shape.closePath()
      const shelf = obj(
        new T.ExtrudeGeometry(shape, { depth: 0.041, bevelEnabled: false }),
        oak,
        6.025,
        y,
        0.228,
      )
      shelf.rotation.x = -PI / 2
      dynamic(shelf)
    }
    plant(6.27, 2.154, 0.505, 0.77)
    const parent = drawing.root
    drawing.root = backFrame
    for (let j of [-1, 1])
      pad(
        6.584 + sofaDX,
        0.954,
        seatZ + j * 1.301 * sofaLengthScale,
        0.26,
        0.568,
        0.564,
        weave(j > 0 ? 0xab6c47 : 0xe9dbc0),
        true,
      ).rotation.set(0.21, 0, 0.32)
    drawing.root = parent
    movable(backFrame)
    at(6.967 + sofaDX, 0.902, seatZ + 0.657 * sofaLengthScale, 0, () => {
      home.ball = drawing.root
      oval(0, 0, 0, 0.224, 0.224, 0.224, cream)
      for (let j = 0; j < 13; j++) {
        const dy = j / 6 - 1,
          q = Math.sqrt(1 - dy * dy),
          a = j * 2.39
        const v = new V(Math.cos(a) * q, dy, Math.sin(a) * q)
        const patch = obj(
          new T.CylinderGeometry(0.076, 0.076, 0.013, 5),
          ink,
          v.x * 0.218,
          v.y * 0.218,
          v.z * 0.218,
        )
        patch.quaternion.setFromUnitVectors(new V(0, 1, 0), v)
      }
      movable(drawing.root)
    })
    target(
      6.967 + sofaDX,
      0.902,
      seatZ + 0.657 * sofaLengthScale,
      0.52,
      0.52,
      0.52,
      'Взять мяч Кирилла',
      () => {
        if (take('ball')) {
          home.ball.visible = false
          say('Мяч Кирилла в рюкзаке')
        } else say('Рюкзак полон')
      },
      () => home.ball.visible,
    )
    target(
      sofaX,
      0.444,
      seatZ,
      sofaW,
      0.885,
      seatD,
      () => (bedSlide.backGoal ? 'Разложить спальное место' : 'Выдвинуть заднюю часть дивана'),
      () => toggleSofa(bedSlide),
      () => !bedSlide.t && !bedSlide.goal && bedSlide.backT === bedSlide.backGoal,
    )
    target(
      sofaWest + 0.224,
      1.091,
      seatZ,
      0.41,
      0.437,
      seatD - 0.44,
      () => (bedSlide.backGoal ? 'Задвинуть заднюю часть дивана' : 'Выдвинуть заднюю часть дивана'),
      () => toggleSofa(bedSlide, true),
      () => !bedSlide.t && !bedSlide.goal && bedSlide.backT === bedSlide.backGoal,
    )
    bedSlide.rearHit = home.targets[home.targets.length - 1]
    bedSlide.rearX = bedSlide.rearHit.X
    target(
      6.594 + sofaDX,
      1.048,
      seatZ - 1.301 * sofaLengthScale,
      0.49,
      0.553,
      0.674,
      'Прилечь на диван',
      () => settle(7.027 + sofaDX, 1.115, seatZ - 1.151 * sofaLengthScale, PI + 0.29, 0.385),
      () => !bedSlide.t,
    )
    target(
      sofaX,
      0.562,
      seatZ,
      sofaW + 0.041,
      0.248,
      0.735,
      () => (home.searched ? 'Проверить подушки' : 'Обыскать диван'),
      () => {
        if (home.searched) return say('Под подушками пусто')
        home.searched = true
        interior.balance += 65
        sound(990, 0.27, 0.12, 'sine', 1480)
        say('Монеты под подушкой · +65 ₽')
      },
      () => !bedSlide.t,
    )
  }
  const screen = flat(0x141820),
    crtTexture = old ? F.paint('#aab2c2', null, 195, 128).map : null
  home.screen = screen
  if (old) {
    const patch = F.paint(
      '#c9af83',
      (c) => {
        for (let i = 0; i < 6; i++)
          for (let j = 0; j < 8; j++) {
            const X = i * 86,
              Y = j * 64
            c.fillStyle = ['#ad6556', '#e2c698', '#456466', '#947444', '#80626d'][(j * 7 + i * 3) % 5]
            c.fillRect(X, Y, 86, 64)
            c.fillStyle = '#fff3ca88'
            c.beginPath()
            c.moveTo(X, Y)
            c.lineTo(X + 86, Y)
            c.lineTo(X + 43, Y + 32)
            c.fill()
            c.setLineDash([3, 3])
            c.strokeStyle = '#fff3cb'
            c.strokeRect(X + 3, Y + 3, 80, 58)
          }
      },
      28,
    )
    furnish(6.98, 5.69, 1.686, 3.54)
    feet(6.98, 5.69, 1.623, 3.463, 0.438)
    box(6.98, 0.402, 5.69, 1.661, 0.214, 3.491, oak)
    rounded(6.98, 0.609, 5.69, 1.645, 0.242, 3.365, cream)
    pad(6.98, 0.742, 5.984, 1.667, 0.212, 2.761, patch)
    fold(6.98, 0.854, 6.835, 1.615, 0x8c5142)
    for (const a of [-1, 1]) {
      let Z = 5.69 + a * 1.713,
        H = a < 0 ? 1.331 : 0.928
      for (let s of [-1, 1]) {
        bar(6.98 + s * 0.785, 0, Z, 6.98 + s * 0.785, H, Z, 0.049, walnut)
        oval(6.98 + s * 0.785, H, Z, 0.079, 0.079, 0.079, brass)
      }
      for (let i = -4; i <= 4; i++)
        bar(6.98 + i * 0.144, 0.48, Z, 6.98 + i * 0.144, H - 0.081, Z, 0.015, brass)
      box(6.98, H - 0.098, Z, 1.58, 0.12, 0.075, oak)
    }
    for (let i = 0; i < 2; i++) {
      pad(6.991, 0.84 + i * 0.193, 4.451, 1.264 - i * 0.192, 0.23, 0.675, linen)
      box(6.991, 0.838 + i * 0.193, 4.792, 1.281 - i * 0.194, 0.183, 0.02, lace)
    }
    rest(6.98, 5.69, 1.686, 3.54, 0.521, 'Кровать')

    box(6.002, 1.69, 5.69, 0.032, 1.839, 3.682, rug)
    for (let i = 0; i < 60; i++)
      bar(6.027, 0.79, 3.89 + i * 0.061, 6.03, 0.702, 3.89 + i * 0.061, 0.007, linen)
    cover(8.753, 6.187, 1.528, 3.28, rug)
    radiatorLamp(6.593, 0, 7.994)
    furnish(6.593, 7.994, 0.841, 0.84)
    // Shallow shadows behind textiles and the bedposts.
    spot(6.094, 1.58, 5.69, 4.35, 2.526, 0, 0.53, true).rotation.y = PI / 2
    // Turned pedestal and scalloped lace beside the headboard.
    furnish(8.47, 4.05, 0.974, 0.974)
    at(8.47, 0, 4.05, 0, () => {
      vessel(
        0,
        0,
        0,
        [
          [0.317, 0],
          [0.308, 0.061],
          [0.153, 0.089],
          [0.093, 0.204],
          [0.069, 0.415],
          [0.142, 0.501],
          [0.078, 0.591],
          [0.181, 0.689],
        ],
        oak,
      )
      bar(0, 0.676, 0, 0, 0.733, 0, 0.486, oak)
      rim(0, 0.711, 0, 0.482, 0.009, brass).rotation.x = PI / 2
      const cloth = surfaceGrid(100, 5, (u, v) => {
        const a = u * 2 * PI,
          r = 0.001 + v * (0.413 + 0.019 * Math.cos(a * 20))
        return [r * Math.cos(a), 0.736, r * Math.sin(a)]
      })
      obj(cloth, lace, 0, 0, 0)
      rounded(0, 0.759, 0.078, 0.35, 0.042, 0.148, cream)
      for (let j = 0; j < 7; j++) {
        rounded((j - 3) * 0.048, 0.788, 0.078, 0.045, 0.02, 0.141, j < 5 ? 0x7daba4 : 0xd49778)
        box((j - 3) * 0.048, 0.8, 0.078, 0.022, 0.004, 0.007, cream)
      }
      mug(0.187, 0.737, -0.124, porcelain)
    })
    target(8.47, 0.78, 4.128, 0.4, 0.12, 0.19, 'Осмотреть таблетницу', () =>
      say('Семь отделений. Сегодняшнее уже пустое.'),
    )
    cabinet(11.19, 2.893, 1.477, 0.789, 0.966, oak, -PI / 2, 2)
    at(11.19, 0, 2.893, -PI / 2, () => {
      box(0, 0.811, 0, 1.5, 0.021, 1.03, lace)
      box(0, 0.735, 0.52, 1.5, 0.181, 0.013, lace)
      rounded(0, 1.224, 0, 1.098, 0.787, 0.739, 0x382a22)
      screen.map = crtTexture
      mould(-0.09, 1.235, 0.369, 0.837, 0.667, 0.049, 0.026, ink)
      const dome = surfaceGrid(24, 18, (u, v) => {
        const x = u * 2 - 1,
          y = 1 - v * 2
        return [
          0.384 * x * (1 - 0.045 * y ** 8),
          0.303 * y * (1 - 0.045 * x ** 8),
          0.07 * (1 - x * x) * (1 - y * y),
        ]
      })
      obj(dome, screen, -0.09, 1.235, 0.396)
      for (let j = 0; j < 7; j++) box(0.416, 1.473 + j * 0.014, 0.371, 0.182, 0.006, 0.01, ink)
      oval(0, 1.608, 0, 0.132, 0.044, 0.119, ink)
      for (let a of [-1, 1]) {
        disc(0.409, 1.19 + a * 0.139, 0.39, 0.064, 0.043, metal)
        bar(0, 1.58, 0, a * 0.35, 2.014, 0, 0.009, metal)
      }
    })
    home.staticLight = point(10.477, 1.31, 2.893, 0xa0cfff, 3.7, 4.3)
    target(
      11.12,
      1.235,
      2.893,
      0.846,
      0.91,
      1.161,
      () => (interior.crtOn ? 'Выключить телевизор' : 'Включить телевизор'),
      () => {
        interior.crtOn = !interior.crtOn
        sound(177)
      },
    )
  } else {
    spot(11.764, 1.612, 5.192, 3.866, 2.758, 0, 0.49, true).rotation.y = -PI / 2
    // The balcony end is an open desk; retain three cabinet bays at the other end.
    const deskX = 11.306,
      deskZ = 4.91,
      deskL = 4.821,
      bay = deskL / 5,
      deskTop = 0.767
    const tvY = 1.835,
      tvZ = 5.162
    cabinet(deskX, deskZ + bay, 3 * bay, 0.718, 0.789, cream, -PI / 2, 3)
    rounded(deskX, deskTop - 0.024, deskZ, 0.835, 0.048, deskL + 0.047, cream)
    box(deskX, 0.363, deskZ - deskL / 2 + 0.034, 0.789, 0.724, 0.057, cream)
    furnish(deskX, deskZ - deskL / 2 + 0.034, 0.789, 0.057)
    box(11.67, 0.63, deskZ - 1.5 * bay, 0.076, 0.186, 1.83, cream)
    const chairX = 10.66,
      chairZ = deskZ - 1.5 * bay
    swivel(chairX, chairZ, PI / 2)
    at(11.303, 0.768, 3.271, -PI / 2, () => {
      rounded(0, 0.018, 0, 0.714, 0.032, 0.462, metal)
      rounded(0, 0.035, 0.139, 0.198, 0.004, 0.117, 0x889198)
      for (let row = 0; row < 5; row++)
        for (let col = 0; col < 13; col++)
          rounded((col - 6) * 0.048, 0.037, row * 0.047 - 0.183, 0.043, 0.005, 0.038, ink)
      at(0, 0.031, -0.216, 0, () => {
        drawing.root.rotation.x = -0.19
        rounded(0, 0.22, 0, 0.716, 0.439, 0.021, ink)
        const display = F.paint(
          '#22304a',
          (ctx) => {
            ctx.fillStyle = '#38777d'
            ctx.fillRect(0, 0, 512, 44)
            for (let j = 0; j < 17; j++) {
              ctx.fillStyle = j % 4 ? '#bddfd2' : '#e6b96c'
              ctx.fillRect(21 + (j % 4) * 19, 69 + j * 25, 126 + ((j * 91) % 286), 7)
            }
          },
          2,
          256,
        )
        obj(new T.PlaneGeometry(0.666, 0.383), display, 0, 0.227, 0.012)
      })
      bar(-0.532, 0, -0.128, -0.532, 0.05, -0.128, 0.113, ink)
      bar(-0.532, 0.045, -0.128, -0.563, 0.528, -0.141, 0.017, metal)
      bar(-0.563, 0.528, -0.141, -0.414, 0.616, 0.086, 0.016, metal)
      obj(new T.CylinderGeometry(0.062, 0.131, 0.148, 16), ink, -0.414, 0.547, 0.086)
      oval(-0.414, 0.469, 0.086, 0.088, 0.035, 0.088, flat(0xffde96, 2))
      point(-0.414, 0.414, 0.086, 0xffd69a, 0.52, 1.73)
    })
    for (let i = 0; i < 3; i++) {
      const z = deskZ + i * bay
      box(10.884, 0.4, z, 0.006, 0.009, 0.927, 0x706356)
      bar(10.853, 0.318, z - 0.114, 10.853, 0.318, z + 0.114, 0.014, metal)
    }
    // Wall mount: a clear gap separates the console and the raised screen.
    for (const z of [tvZ - 0.57, tvZ + 0.57]) box(11.707, tvY, z, 0.128, 0.45, 0.047, ink)
    rounded(11.589, tvY, tvZ, 0.125, 1.56, 2.741, ink)
    bend(
      [
        [11.338, 0.823, 5.967],
        [11.677, 0.785, 5.961],
        [11.692, 0.867, 5.294],
        [11.621, 1.204, 5.214],
      ],
      0.011,
      ink,
    )
    box(11.522, tvY, tvZ, 0.022, 1.47, 2.645, screen)
    // Extruded six-sided section, with a perforated room-facing grille.
    const sbX = 11.501,
      sbY = 0.906,
      sbL = 2.513,
      profile = new T.Shape()
    for (const [i, [u, v]] of [
      [0.128, -0.073],
      [0.128, 0.073],
      [-0.078, 0.073],
      [-0.139, 0.045],
      [-0.139, -0.045],
      [-0.078, -0.073],
    ].entries()) {
      if (i) profile.lineTo(u, v)
      else profile.moveTo(u, v)
    }
    profile.closePath()
    const soundBody = new T.ExtrudeGeometry(profile, { depth: sbL, bevelEnabled: false })
    home.audioSet = [obj(soundBody, 0x232629, sbX, sbY, tvZ - sbL / 2)]
    const grilleMap = canvas(512, 512, (c) => {
      c.fillStyle = '#45484e'
      c.fillRect(0, 0, 512, 512)
      c.fillStyle = '#15171b'
      for (let r = 0; r < 6; r++)
        for (let i = 0; i < 128; i++) {
          c.beginPath()
          c.ellipse(2 + i * 4 + (r % 2) * 2, 43 + r * 85, 1.35, 25, 0, 0, 2 * PI)
          c.fill()
        }
    })
    const grille = new T.MeshStandardMaterial({ map: grilleMap, roughness: 0.88 })
    home.audioSet.push(box(sbX - 0.14, sbY, tvZ, 0.003, 0.085, sbL - 0.059, grille))
    home.soundbarLED = flat(0x36434b)
    home.audioSet.push(rounded(sbX - 0.143, sbY + 0.011, tvZ + 1.182, 0.003, 0.012, 0.012, home.soundbarLED))
    home.audioSet.forEach((piece) => (piece.userData.move = true))
    home.tvImage = F.paint('#162849', (c) => {
      for (let i = 0; i < 18; i++) {
        c.fillStyle = 'hsl(' + (180 + i * 5) + ',60%,' + (18 + i * 2) + '%)'
        c.beginPath()
        c.arc(265, 691, 583 - i * 22, 0, 7)
        c.fill()
      }
      c.fillStyle = '#fff'
      c.font = 'bold 34px Tsap-Tsarap, sans-serif'
      c.fillText('ИГРОВОЙ РЕЖИМ', 98, 260)
    }).map
    rounded(11.12, 0.85, 5.96, 0.406, 0.167, 0.632, ink)
    home.led = flat(0x152940)
    box(10.914, 0.886, 5.96, 0.012, 0.014, 0.57, home.led)
    rounded(11.08, 0.996, 5.927, 0.128, 0.067, 0.231, ink)
    for (let a of [-1, 1]) {
      oval(11.061, 1.01, 5.927 + a * 0.111, 0.102, 0.056, 0.073, cream).rotation.y = a * 0.37
      bar(11.059, 1.042, 5.927 + a * 0.068, 11.059, 1.077, 5.927 + a * 0.068, 0.024, ink)
      for (let i = 0; i < 4; i++)
        oval(
          11.097 + 0.022 * Math.cos((i * PI) / 2),
          1.063,
          5.927 + a * 0.119 + 0.024 * Math.sin((i * PI) / 2),
          0.008,
          0.008,
          0.008,
          a > 0 ? ink : [0x339991, 0xc05346, 0x48628c, gold][i],
        )
    }
    at(11.147, 0.92, 6.89, 0, () => {
      home.speaker = drawing.root
      const mesh = F.paint(
        '#363945',
        (c) => {
          c.fillStyle = '#11141b'
          for (let j = 0; j < 48; j++)
            for (let i = 0; i < 64; i++) {
              c.beginPath()
              c.arc(4 + i * 8 + (j % 2) * 4, 5 + j * 10.66, 3, 0, 7)
              c.fill()
            }
        },
        7,
        512,
      )
      obj(new T.CylinderGeometry(0.151, 0.151, 0.591, 32), mesh, 0, 0, 0).rotation.x = PI / 2
      for (let a of [-1, 1]) {
        disc(0, 0, a * 0.302, 0.156, 0.046, ink)
        rim(0, 0, a * 0.326, 0.117, 0.009, 0x56898e)
        disc(0, 0, a * 0.327, 0.105, 0.008, metal)
      }
      rounded(-0.152, 0, 0, 0.012, 0.079, 0.177, 0xb05130)
      for (let k = -1; k <= 1; k++) oval(0, 0.151, k * 0.066, 0.021, 0.008, 0.021, ink)
      movable(drawing.root)
    })
    target(
      11.53,
      tvY,
      tvZ,
      0.22,
      1.565,
      2.77,
      () => (interior.tvOn ? 'Выключить телевизор' : 'Включить телевизор'),
      () => {
        if (outage() || game.broken) return say('Нет питания')
        interior.tvOn = !interior.tvOn
        if (!interior.tvOn) interior.consoleOn = false
        sound(550)
      },
    )
    target(
      11.114,
      0.889,
      5.96,
      0.526,
      0.316,
      0.829,
      () => (interior.consoleOn ? 'Выключить приставку' : 'Включить приставку'),
      () => {
        if (outage() || game.broken) return say('Нет питания')
        interior.consoleOn = !interior.consoleOn
        interior.tvOn = interior.consoleOn
        sound(440, 0.37, 0.11, 'sine', 880)
      },
    )
    target(
      11.147,
      0.948,
      6.89,
      0.596,
      0.471,
      0.831,
      () => (speakerOn ? 'Выключить колонку' : 'Включить колонку'),
      () => showSheet('sound'),
      () => speakerPlaced,
    )
    // Wire fan cage and four blades
    furnish(10.918, 1.387, 0.72, 0.72)
    bar(10.918, 0, 1.387, 10.918, 0.071, 1.387, 0.385, ink)
    bar(10.918, 0, 1.387, 10.918, 1.486, 1.387, 0.029, metal)
    at(10.918, 1.486, 1.387, -0.6, () => {
      for (let j = 1; j <= 6; j++) rim(0, 0, 0.091, j * 0.063, 0.007, cream)
      rim(0, 0, -0.081, 0.38, 0.012, cream)
      for (let i = 0; i < 12; i++) {
        const a = (i * PI) / 6,
          x = 0.379 * Math.cos(a),
          y = 0.379 * Math.sin(a)
        bar(x, y, 0.09, x, y, -0.081, 0.006, cream)
        bar(x, y, -0.081, 0, 0, -0.128, 0.005, cream)
      }
      const fixed = drawing.root
      studio.blades = group()
      for (let i = 0; i < 12; i++) {
        let a = (i * PI) / 6
        bar(0, 0, 0.093, 0.379 * Math.cos(a), 0.379 * Math.sin(a), 0.091, 0.007, cream)
        drawing.root = studio.blades
        if (i % 3 === 0)
          oval(0.18 * Math.cos(a), 0.18 * Math.sin(a), 0, 0.181, 0.076, 0.037, 0x9ca6a7).rotation.z = a + 0.2
        drawing.root = fixed
      }
      movable(studio.blades)
      target(
        10.918,
        1.19,
        1.387,
        0.838,
        1.433,
        0.675,
        () => (studio.fan ? 'Выключить вентилятор' : 'Включить вентилятор'),
        () => {
          studio.fan = !studio.fan
          sound(149, 0.816, 0.073, 'triangle', studio.fan ? 371 : 51)
        },
      )
      disc(0, 0, 0.013, 0.081, 0.244, cream)
    })
  }
  zone('balcony')
  if (!old) {
    shelves(7.173, -1.207, 1.771, 2.189, 0.603, PI / 2, oak, true)
    for (const a of [-1, 1])
      for (const b of [-1, 1])
        bar(
          7.173 + a * 0.293,
          0,
          -1.207 + b * 0.877,
          7.173 + a * 0.293,
          2.237,
          -1.207 + b * 0.877,
          0.025,
          metal,
        )
  }
  // Balcony shelves, rope and delivery parcel.
  if (old) {
    furnish(7.387, -1.19, 0.972, 1.937)
    for (let i = 0; i < 2; i++) {
      const Z = -0.717 - i * 0.952
      for (let s of [-1, 1]) {
        for (let a of [-1, 1]) box(7.387 + s * 0.421, 0.336, Z + a * 0.401, 0.074, 0.666, 0.074, oak)
        for (let k = 0; k < 4; k++) {
          box(7.387 + s * 0.462, 0.094 + k * 0.157, Z, 0.041, 0.127, 0.877, 0xab7950)
          box(7.387, 0.094 + k * 0.157, Z + s * 0.445, 0.887, 0.127, 0.038, 0x96653d)
        }
      }
      box(7.387, 0.482, Z, 0.869, 0.031, 0.834, oak)
      for (let a of [-1, 1])
        for (let b of [-1, 1]) {
          const X = 7.387 + a * 0.189,
            V = Z + b * 0.197
          bar(
            X,
            0.503,
            V,
            X,
            0.893,
            V,
            0.142,
            new T.MeshStandardMaterial({
              color: 0x9aba8e,
              transparent: true,
              opacity: 0.35,
              roughness: 0.35,
            }),
          )
          bar(X, 0.873, V, X, 0.917, V, 0.143, brass)
          for (let j = 0; j < 5; j++)
            oval(
              X + 0.067 * Math.cos(j * 1.257),
              0.687,
              V + 0.067 * Math.sin(j * 1.257),
              0.046,
              0.157,
              0.046,
              i ? 0x657637 : 0x914029,
            )
        }
    }
    for (let i = 0; i < 2; i++) {
      let Z = -0.561 - i * 0.592
      bar(7.332, 2.832, Z, 7.332, 1.607, Z, 0.018, 0xb49251)
      for (let k = 0; k < 11; k++) {
        let X = 7.332 + (k % 2 ? -0.064 : 0.064),
          Y = 2.436 - k * 0.083
        oval(X, Y, Z, 0.088, 0.101, 0.095, k % 3 ? 0xd59343 : 0x996136)
        bar(X, Y + 0.064, Z, 7.332, Y + 0.155, Z, 0.021, 0xd5b477)
      }
    }
    const preservingGlass = new T.MeshStandardMaterial({
      color: 0x638d76,
      opacity: 0.32,
      transparent: true,
      roughness: 0.22,
      depthWrite: false,
    })
    preservingGlass.userData.batch = true
    for (let j = 0; j < 7; j++) {
      let X = 7.584 + j * 0.315
      vessel(
        X,
        0.84,
        -2.262,
        [
          [0.096, 0],
          [0.116, 0.016],
          [0.115, 0.226],
          [0.094, 0.254],
          [0.094, 0.277],
        ],
        preservingGlass,
      )
      rim(X, 0.858, -2.262, 0.109, 0.006, 0x899f83).rotation.x = PI / 2
      bar(X, 1.117, -2.262, X, 1.144, -2.262, 0.102, brass)
      for (let i = 0; i < 4; i++)
        oval(
          X + 0.057 * Math.cos(i * 3),
          0.912 + i * 0.037,
          -2.26 + 0.041 * Math.sin(i * 3),
          0.044,
          0.064,
          0.041,
          j % 2 ? 0xa94422 : 0x48642c,
        )
    }
    plant(10.562, 0.847, -2.15, 1.399, false, true)
    plant(7.156, 0.846, -2.163, 0.95, false, true)
  } else {
    prop('potted_plant_01', [10.612, 0.028, -0.584], [0.49, 1.1, 0.52], 0, () =>
      plant(10.612, 0.028, -0.584, 1.147),
    )
    furnish(10.612, -0.584, 0.456, 0.459)
    bar(9.884, 0.824, -2.277, 9.884, 2.493, -2.277, 0.026, 0xc19661)
    bar(6.91, 0.962, -2.266, 10.904, 0.962, -2.266, 0.035, metal)
    for (let j = 0; j < 4; j++)
      rim(9.837 + j * 0.033, 0.962, -2.266, 0.055, 0.015, 0x996633).rotation.y = PI / 2
    bend(
      [
        [9.845, 1.114, -2.048],
        [9.867, 0.979, -2.198],
        [9.851, 0.893, -2.274],
        [9.927, 1.019, -2.258],
      ],
      0.019,
      0xc49b64,
    )
    for (let i = 0; i < 8; i++) rim(9.884, 1.31, -2.15 + i * 0.026, 0.224 + i * 0.006, 0.019, 0xc49b64)
    bar(9.696, 1.281, -2.1, 10.085, 1.269, -2.1, 0.033, walnut)
  }
  function readyParcel(rope) {
    return !old && order?.time === 0 && order.shop !== WB && order.rope === rope
  }
  const ropeAction = () => (readyParcel(true) ? hoist() : transition(old ? 152 : 145, true))
  if (old) {
    bar(9.884, 0.824, -2.067, 9.884, 2.593, -2.067, 0.03, 0xc19661)
    for (let j = 0; j < 4; j++) oval(9.884, 1.03 + j * 0.362, -2.067, 0.051, 0.056, 0.051, gold)
  }
  target(
    9.884,
    1.58,
    -2.111,
    0.722,
    2.185,
    0.49,
    () =>
      readyParcel(true) ? 'Поднять заказ по верёвке' : old ? 'Подняться по верёвке' : 'Спуститься по верёвке',
    ropeAction,
  )
  if (!old)
    at(0, 0, 0, 0, () => {
      home.packet = drawing.root
      prop('cardboard_box_01', [0, 0, 0], [0.432, 0.44, 0.646], PI / 2, () => {
        box(0, 0.221, 0, 0.646, 0.44, 0.432, 0xc59561)
        box(0, 0.225, 0, 0.098, 0.455, 0.442, 0x9e5932)
        label('5', 0, 0.23, 0.223, 0.201, 0.204, '#ffecda', '#bc3128')
      })
      movable(drawing.root)
    })
  zone('bedroom')
  if (home.packet) roomScene.add(home.packet)
  // Bedroom and hanging bulbs
  function bed(X, Z, w, d, Y, m) {
    pad(X, Y, Z, w, 0.242, d, linen)
    pad(X, Y + 0.133, Z + 0.185, w - 0.021, 0.186, d - 0.341, weave(m))
    for (let i of [-1, 1])
      pad(X + i * w * 0.222, Y + 0.266, Z - d * 0.34, w * 0.441, 0.23, 0.55, linen).rotation.y = i * 0.128
    for (let j = -4; j <= 4; j++)
      bar(X + j * 0.174, Y - 0.121, Z - d * 0.502, X + j * 0.174, Y + 0.41, Z - d * 0.502, 0.024, cream)
    bar(X - w * 0.5, Y + 0.41, Z - d * 0.502, X + w * 0.5, Y + 0.41, Z - d * 0.502, 0.039, cream)
    fold(X, Y + 0.225, Z + d * 0.353, w * 0.94, 0x366484)
  }
  function rest(X, Z, w, d, Y, name) {
    target(X, Y, Z, w, Y * 2, d, name + ' · Прилечь', () => {
      if (!old) return settle(16.289, 1.173, 6.972, PI - 0.329, 0.46)
      if (old) {
        tone('danger', 194, 0.61, 0.12, 'triangle', 63)
        setTimeout(() => tone('danger', 95, 0.31, 0.07, 'sawtooth', 158), 180)
      }
      interior.resting = { x: playerState.x, z: playerState.z, pitch: cam.rotation.x, yaw: cam.rotation.y }
      playerState.x = X
      playerState.z = Z - d * 0.24
      playerState.eye = Y * 2 + 0.392
      cam.rotation.set(-0.19, PI, 0)
      clear()
    })
  }
  if (old) {
    cover(14.68, 7.8, 2.785, 7.726, rug)
    const crystal = new T.MeshStandardMaterial({
      color: 0xcdebf3,
      transparent: true,
      opacity: 0.47,
      roughness: 0.32,
      depthWrite: false,
    })
    crystal.userData.batch = true
    const lacquer = oak.clone()
    lacquer.color.set(0xcca58c)
    lacquer.roughness = 0.35

    cabinet(17.092, 5.51, 3.52, 0.732, 0.799, lacquer, -PI / 2, 5)
    at(17.092, 0, 5.51, -PI / 2, () => {
      drawing.root.scale.x = 0.628
      box(0, 1.56, -0.366, 5.49, 1.719, 0.07, walnut)
      for (let j = 0; j <= 5; j++) box(j * 1.09 - 2.725, 1.57, 0, 0.068, 1.712, 0.717, lacquer)
      for (let j = 0; j <= 4; j++) box(0, 0.747 + j * 0.427, 0, 5.61, 0.045, 0.749, lacquer)
      for (let j = 0; j < 5; j++) {
        const X = (j - 2) * 1.09
        if (j > 0 && j < 4) {
          const pane = new T.MeshStandardMaterial({
            color: 0xa3c2c0,
            roughness: 0.35,
            transparent: true,
            opacity: 0.155,
            depthWrite: false,
          })
          box(X, 1.588, 0.359, 1.018, 1.656, 0.012, pane)
          mould(X, 1.588, 0.374, 1.049, 1.694, 0.042, 0.028, lacquer)
          disc(X + 0.423, 1.401, 0.412, 0.035, 0.068, brass)
          for (const y of [0.963, 2.119]) bar(X - 0.506, y, 0.397, X - 0.506, y + 0.127, 0.397, 0.017, brass)
        }
        if (j === 0 || j === 4) {
          box(X, 1.588, 0.359, 1.04, 1.665, 0.042, lacquer)
          mould(X, 1.587, 0.385, 0.948, 1.553, 0.047, 0.03, walnut)
          bar(X + 0.354, 1.33, 0.429, X + 0.354, 1.56, 0.429, 0.016, brass)
        } else
          for (let i = 0; i < 4; i++) {
            let Y = 0.771 + i * 0.427
            if (i === 1) {
              for (let k of [-1, 1]) {
                const u = X + 0.233 * k
                obj(new T.CylinderGeometry(0.048, 0.105, 0.18, 12), cream, u, Y + 0.09, 0.18)
                oval(u, Y + 0.196, 0.18, 0.066, 0.083, 0.061, cream)
                oval(u, Y + 0.294, 0.18, 0.053, 0.062, 0.056, cream)
                for (let a of [-1, 1])
                  oval(u + a * 0.08, Y + 0.216, 0.18, 0.026, 0.079, 0.034, cream).rotation.z = a * 0.81
                bar(u, Y + 0.245, 0.18, u, Y + 0.257, 0.18, 0.058, brass)
              }
              continue
            }
            if (i === 2 && j !== 2) {
              books(X - 0.425, Y, 0.141, 0.87)
              continue
            }
            for (let k = -2; k < 3; k++) {
              let u = X + k * 0.179
              bar(u, Y, 0.123, u, Y + 0.021, 0.123, 0.074, metal)
              bar(u, Y, 0.123, u, Y + 0.173, 0.123, 0.014, metal)
              const bowl = surfaceGrid(20, 5, (u, v) => {
                const a = 2 * PI * u,
                  r = 0.026 + 0.052 * v ** 0.63 + 0.006 * Math.cos(10 * a) * Math.sin(PI * v)
                return [Math.cos(a) * r, 0.135 + 0.159 * v, Math.sin(a) * r]
              })
              obj(bowl, crystal, u, Y, 0.123)
              rim(u, Y + 0.246, 0.123, 0.07, 0.002, brass).rotation.x = PI / 2
              rim(u, Y + 0.293, 0.123, 0.074, 0.009, cream).rotation.x = PI / 2
            }
          }
      }
    })

    spot(17.612, 1.245, 5.51, 4.697, 3.015, 0, 0.58, true).rotation.y = -PI / 2
    at(16.654, 1.21, 4.066, -PI / 2, () => {
      disc(0, 0, 0, 0.067, 0.039, brass)
      disc(0, 0.012, 0.022, 0.017, 0.007, ink)
      box(0, -0.013, 0.026, 0.016, 0.037, 0.006, ink)
    })
    detail(2, () => {
      for (let i = 0; i < 3; i++) {
        const z = 4.36 + i * 0.53
        vase(17.06, 2.447, z, i === 0 ? porcelain : 0x507877)
      }
    })
    prop('vintage_cabinet_01', [16.901, 0, 2.135], [2.521, 2.193, 1.095], -PI / 2, () =>
      cabinet(16.901, 2.135, 2.521, 2.193, 1.095, oak, -PI / 2, 3),
    )
    rounded(16.911, 2.358, 2.228, 0.797, 0.287, 1.483, walnut)
    cabinet(12.524, 4.839, 2.078, 0.902, 0.871, oak, PI / 2, 3)
    box(12.524, 0.927, 4.839, 0.946, 0.021, 2.136, lace)
    box(13.003, 0.839, 4.839, 0.013, 0.181, 2.136, lace)
    radiatorLamp(12.586, 0.94, 4.112, 0.614)
    prop('antique_ceramic_vase_01', [12.56, 0.94, 5.51], [0.25, 0.43, 0.25], 0, () =>
      vase(12.56, 0.94, 5.51, 0x366764),
    )
    // Cast-iron treadle, flywheel, needle and spool.
    furnish(12.603, 1.912, 0.947, 1.921)
    at(12.603, 0, 1.912, PI / 2, () => {
      feet(0, 0, 1.749, 0.802, 0.823, ink)
      for (let s of [-1, 1])
        for (let a of [-1, 1]) bar(0.808 * s, 0.133, 0.328 * a, 0.808 * s, 0.746, -0.328 * a, 0.021, ink)
      box(0, 0.821, 0, 1.914, 0.087, 0.936, oak)
      box(0, 0.114, 0, 0.645, 0.052, 0.37, ink).rotation.x = 0.24
      box(0, 0.89, 0, 1.166, 0.057, 0.417, ink)
      rounded(0.358, 1.178, 0, 0.224, 0.575, 0.245, ink)
      arc(0.142, 1.13, 0, 0.186, 0.179, 0.03, PI / 2, 0.061, ink)
      rim(0.355, 1.154, 0.127, 0.063, 0.006, brass)
      for (let j = 0; j < 9; j++)
        oval(0.288 - j * 0.067, 1.456, 0.096, 0.024, 0.009, 0.007, brass).rotation.z = j % 2 ? 0.45 : -0.45
      rounded(0.012, 1.401, 0, 0.887, 0.167, 0.191, ink)
      rounded(-0.386, 1.313, 0, 0.143, 0.282, 0.144, ink)
      bar(-0.386, 0.927, 0, -0.386, 1.25, 0, 0.009, metal)
      rim(0.514, 1.342, 0, 0.183, 0.022, ink).rotation.y = PI / 2
      for (let i = 0; i < 8; i++)
        bar(
          0.514,
          1.342,
          0,
          0.514,
          1.342 + 0.18 * Math.sin(i * 0.785),
          0.18 * Math.cos(i * 0.785),
          0.008,
          brass,
        )
      bar(0.241, 1.479, 0, 0.241, 1.606, 0, 0.061, 0xb5392c)
      label('SINGER', 0.032, 1.403, 0.098, 0.425, 0.089, '#ffd58a')
    })
    const news = F.paint(
      '#e0c89e',
      (c) => {
        c.fillStyle = '#3d3931'
        c.font = 'bold 88px Tsap-Tsarap, sans-serif'
        c.fillText('Правда', 26, 82)
        for (let i = 0; i < 4; i++)
          for (let j = 0; j < 51; j++) c.fillRect(16 + i * 122, 103 + j * 8, 86 + 24 * rnd(), 4)
      },
      20,
    )
    furnish(12.628, 7.414, 1.116, 2.027)
    for (let j = 0; j < 2; j++) {
      box(12.633, 0.298, 6.981 + j * 0.952, 0.975, 0.588, 0.873, 0xaa7c4d)
      box(12.633, 0.301, 6.981 + j * 0.952, 0.981, 0.597, 0.135, 0xc9a875)
      for (let i = 0; i < 8 + j * 6; i++)
        box(12.63, 0.614 + i * 0.021, 6.984 + j * 0.954, 0.742, 0.019, 0.641, news).rotation.y =
          (rnd() - 0.5) * 0.23
    }
    for (let i = 0; i < 4; i++) {
      const Z = 6.523 + i * 0.433
      bar(12.127, 2.471, Z, 12.338, 2.375, Z, 0.012, gold)
      for (let j = -4; j <= 4; j++) {
        bar(12.338, 2.375, Z, 12.38, 1.931, Z + j * 0.035, 0.008, 0x786d34)
        oval(
          12.393,
          1.947 + rnd() * 0.116,
          Z + j * 0.031,
          0.029,
          0.128,
          0.03,
          j % 2 ? 0x74713b : 0x686437,
        ).rotation.x = -j * 0.1
      }
    }
    for (let j = 0; j < 3; j++) {
      let Z = 8.29 + j * 1.544
      box(17.576, 1.824, Z, 0.084, 1.061, 1.315, walnut)
      box(17.523, 1.824, Z, 0.035, 0.94, 1.199, gold)
      const print = F.paint(
        '#dab879',
        (c) => {
          c.fillStyle = '#fff1bf'
          c.beginPath()
          c.arc(292, 142, 71, 0, 7)
          c.fill()
          for (let i = 0; i < 72; i++) {
            c.fillStyle = i < 32 ? '#6a7046' : '#3e4c36'
            const x = rnd() * 512,
              y = 137 + rnd() * 173 + i
            c.beginPath()
            c.moveTo(x - 81, 531)
            c.lineTo(x, y)
            c.lineTo(x + 81, 531)
            c.fill()
          }
        },
        24,
        128,
      )
      box(17.5, 1.824, Z, 0.016, 0.828, 1.091, print)
    }
    // Pipe wrench pivots with the right hand at the bedroom radiator.
    at(0, 0, 0, 0, () => {
      home.wrench = drawing.root
      bar(0, 0, -0.07, 0, -0.16, 0.39, 0.021, metal)
      box(0, -0.16, 0.39, 0.13, 0.052, 0.07, metal)
      for (const s of [-1, 1]) box(s * 0.05, -0.18, 0.425, 0.027, 0.055, 0.065, metal)
      movable(drawing.root)
    })
  } else {
    // Full-height bunk frame with safety rail and ladder.
    furnish(12.985, 2.197, 1.742, 3.267)
    for (let Y of [0.437, 1.856]) {
      box(12.985, Y - 0.147, 2.197, 1.823, 0.115, 3.24, cream)
      bed(12.985, 2.197, 1.744, 3.163, Y, 0x318bb7)
      target(
        12.985,
        Y,
        2.197,
        1.847,
        Y > 1 ? 0.45 : 0.942,
        3.258,
        Y > 1 ? 'Верхняя койка · Залезть' : 'Нижняя койка · Прилечь',
        () => {
          settle(12.985, Y + 0.612, 1.516, PI, 0.176, false, true)
        },
      )
    }
    for (let a of [-1, 1])
      for (let b of [-1, 1])
        bar(
          12.985 + a * 0.884,
          0,
          2.197 + b * 1.591,
          12.985 + a * 0.884,
          2.363,
          2.197 + b * 1.591,
          0.041,
          cream,
        )
    for (let j of [2.127, 2.322]) bar(13.869, j, 0.601, 13.869, j, 3.067, 0.026, cream)
    for (let Z of [3.067, 3.78]) bar(13.9, 0.05, Z, 13.9, 2.341, Z, 0.039, metal)
    for (let j = 1; j <= 6; j++) bar(13.9, j * 0.302, 3.067, 13.9, j * 0.302, 3.78, 0.028, metal)
    // A fitted wardrobe shares the rear wall and front plane of the hall closet.
    furnish(14.775, 11.875, 5.57, 0.818)
    shell(14.775, 1.356, 11.911, 5.57, 2.64, 0.743, PI)
    for (let i = 0; i < 8; i++) {
      const u = 14.775 + (i - 3.5) * 0.69625
      if (i) box(u - 0.348, 1.347, 11.918, 0.026, 2.56, 0.704, cream)
      for (let j = 0; j < 4; j++) {
        const Y = 0.24 + j * 0.601
        box(u, Y, 11.898, 0.669, 0.035, 0.671, cream)
        for (let k = 0; k < 3; k++)
          rounded(
            u,
            Y + 0.089 + k * 0.142,
            11.832,
            0.558,
            0.139,
            0.474,
            [0x71939e, 0xbaa382, 0x454b5e, 0xbdb4aa][(i + j + k) % 4],
          )
      }
      front('Белый шкаф', u, 1.357, 11.49, 0.678, 2.554, PI, i % 2 ? 'left' : 'right', paneled)
    }

    shelves(17.087, 1.606, 2.157, 2.035, 0.83, -PI / 2, finish, !old)
    furnish(17.087, 3.999, 0.83, 2.318)
    shell(17.087, 0.688, 3.999, 2.318, 1.238, 0.759, -PI / 2)
    for (let i = 0; i < 4; i++)
      for (let a of [-1, 1]) {
        const Y = 0.274 + i * 0.294,
          Z = 3.999 + a * 0.576
        front('Ящик', 16.637, Y, Z, 1.126, 0.268, -PI / 2, 'drawer', (w, h) => {
          paneled(w, h, 0)
          box(0, -0.107, -0.28, 1.054, 0.028, 0.533, cream)
          for (let a of [-1, 1]) box(a * 0.519, -0.01, -0.28, 0.022, 0.201, 0.533, cream)
        })
      }
    prop('Sofa_01', [16.477, 0, 7.991], [3.793, 1.39, 2.047], -PI / 2, () => {
      couch(16.477, 7.991, 2.047, 3.793, 1, weave(0xb8a799))
      for (let i = 0; i < 3; i++)
        pad(
          16.907,
          0.956,
          9.165 - i * 0.786,
          0.295,
          0.674,
          0.673,
          i === 2 ? paper : weave(i ? 0xc18b49 : 0x397f83),
          true,
        ).rotation.set(-0.25, 0, -0.34)
      fold(16.204, 0.698, 9.179, 1.231, 0x637e88)
    })
    rest(16.477, 7.991, 2.074, 3.793, 0.549, 'Диван-кровать')
    spot(11.942, 1.378, 6.239, 5.283, 2.42, 0, 0.35, true).rotation.y = PI / 2
    // A single straight worktop along the partition leaves the door return clear.
    furnish(12.54, 6.545, 1.047, 4.18)
    feet(12.54, 6.545, 1.047, 4.18, 0.824, finish)
    rounded(12.54, 0.849, 6.545, 1.047, 0.068, 4.18, finish)
    swivel(13.458, 6.212, -PI / 2)
    for (const Y of [1.571, 2.012, 2.453]) {
      box(12.204, Y, 6.026, 0.46, 0.05, 3.14, finish)
      for (let a of [-1, 1]) box(12.122, Y - 0.114, 6.026 + a * 1.278, 0.257, 0.204, 0.044, finish)
      if (Y < 2.4) at(12.228, Y + 0.025, 5.021, -PI / 2, () => books(0, 0, 0, 1.334))
    }
    box(12.58, 0.891, 6.364, 0.49, 0.014, 0.686, cream)
    plant(12.502, 0.888, 4.835, 0.86)
    prop('desk_lamp_arm_01', [12.61, 0.891, 7.13], [0.19, 0.65, 0.46], PI / 2, () => {
      bar(12.61, 0.891, 7.13, 12.61, 0.942, 7.13, 0.174, ink)
      bar(12.61, 0.932, 7.13, 12.536, 1.34, 7.13, 0.019, metal)
      bar(12.536, 1.34, 7.13, 12.791, 1.52, 6.995, 0.019, metal)
      obj(new T.CylinderGeometry(0.061, 0.157, 0.158, 16), 0x3b7977, 12.791, 1.442, 6.995)
    })
    const bulb = oval(12.791, 1.353, 6.995, 0.078, 0.039, 0.078, flat(0xffeba1, 2))
    dynamic(bulb)
    const deskLight = point(12.791, 1.267, 6.995, 0xffca76, 1.211, 1.91)
    target(
      12.684,
      1.264,
      7.068,
      0.654,
      0.785,
      0.531,
      () => (studio.lamp ? 'Выключить лампу' : 'Включить лампу'),
      () => {
        studio.lamp = !studio.lamp
        sound(762, 0.091, 0.054, 'square', 232)
      },
    )
    studio.lamp = true
    studio.deskLight = deskLight
    studio.deskBulb = bulb
    const earth = F.paint(
      '#4186a8',
      (c) => {
        c.lineJoin = 'round'
        c.lineWidth = 2
        c.strokeStyle = '#ede5b8'
        const regions = [
          [
            [-168, 65],
            [-152, 71],
            [-127, 69],
            [-100, 74],
            [-80, 69],
            [-94, 57],
            [-78, 62],
            [-55, 51],
            [-77, 41],
            [-81, 25],
            [-93, 28],
            [-88, 17],
            [-78, 8],
            [-87, 11],
            [-105, 22],
            [-124, 43],
            [-134, 58],
            [-162, 55],
          ],
          [
            [-80, 9],
            [-68, 12],
            [-49, 1],
            [-35, -6],
            [-47, -23],
            [-57, -36],
            [-68, -55],
            [-75, -46],
            [-70, -23],
            [-81, -5],
          ],
          [
            [-17, 15],
            [-12, 29],
            [1, 37],
            [33, 31],
            [43, 12],
            [51, 11],
            [40, -4],
            [35, -25],
            [20, -35],
            [14, -27],
            [9, -4],
            [9, 5],
            [-9, 6],
          ],
          [
            [-9, 37],
            [-4, 47],
            [10, 55],
            [5, 62],
            [29, 71],
            [43, 66],
            [89, 76],
            [134, 71],
            [177, 65],
            [158, 52],
            [143, 59],
            [133, 43],
            [123, 38],
            [119, 24],
            [105, 12],
            [101, 3],
            [97, 16],
            [87, 22],
            [77, 7],
            [68, 23],
            [45, 27],
            [53, 16],
            [43, 13],
            [34, 32],
            [17, 45],
            [13, 39],
            [8, 44],
          ],
          [
            [113, -22],
            [130, -12],
            [139, -17],
            [145, -11],
            [154, -28],
            [146, -39],
            [130, -32],
            [115, -35],
          ],
          [
            [-74, 78],
            [-52, 84],
            [-17, 80],
            [-24, 69],
            [-44, 60],
            [-53, 69],
          ],
        ]
        for (let [i, poly] of regions.entries()) {
          c.fillStyle = ['#b9b070', '#90a662', '#ddb772', '#a9b57d', '#d19a65', '#e1e9dd'][i]
          c.beginPath()
          for (let [a, b] of poly) c.lineTo(((a + 180) * 512) / 360, ((90 - b) * 512) / 180)
          c.closePath()
          c.fill()
          c.stroke()
        }
        c.strokeStyle = '#eef9ff70'
        c.lineWidth = 0.62
        for (let i = 0; i < 24; i++) c.strokeRect((i * 512) / 24, 0, 512 / 24, 512)
        for (let i = 0; i < 12; i++) c.strokeRect(0, (i * 512) / 12, 512, 512 / 12)
      },
      23,
      512,
    )
    at(0, -0.095, 0, 0, () => {
      bar(12.584, 0.982, 8.104, 12.584, 1.276, 8.104, 0.042, ink)
      bar(12.584, 0.98, 8.104, 12.584, 1.024, 8.104, 0.218, ink)
      at(12.584, 1.492, 8.104, 0, () => {
        drawing.root.rotation.z = 0.41
        studio.earth = obj(new T.SphereGeometry(0.362, 40, 26), earth, 0, 0, 0)
        dynamic(studio.earth)
        bar(0, -0.412, 0, 0, 0.412, 0, 0.014, brass)
        arc(0, 0, 0, 0.407, 0.407, -PI / 2, PI / 2, 0.016, brass)
        for (let j = -8; j <= 8; j++) {
          const a = (j * PI) / 18
          bar(
            0.386 * Math.cos(a),
            0.386 * Math.sin(a),
            0,
            0.417 * Math.cos(a),
            0.417 * Math.sin(a),
            0,
            0.004,
            walnut,
          )
        }
      })
      target(12.584, 1.397, 8.104, 0.801, 0.811, 0.794, 'Крутить глобус', () => {
        studio.spin = 9
        sound(523, 0.227, 0.066, 'triangle', 170)
      })
      rim(12.584, 1.492, 8.104, 0.38, 0.007, brass).rotation.x = PI / 2
      bar(12.214, 1.692, 6.818, 12.214, 1.756, 6.818, 0.146, walnut)
      bar(12.214, 1.755, 6.818, 12.214, 1.987, 6.818, 0.043, brass)
      obj(new T.CylinderGeometry(0.149, 0.061, 0.215, 18), brass, 12.214, 2.037, 6.818)
      for (let a of [-1, 1]) rim(12.214 + a * 0.14, 2.063, 6.818, 0.074, 0.014, gold)
    })
  }
  if (!old) {
    let p = 2.57
    for (let i = 1; i <= 16; i++) {
      let h = 2.57 - 0.29 * Math.abs(Math.sin((i * PI) / 8)),
        Z = 5.23 + i * 0.365
      bar(17.347, p, Z - 0.365, 17.347, h, Z, 0.009, ink)
      if (i % 2 === 1) {
        bar(17.347, h, Z, 17.347, h - 0.173, Z, 0.014, ink)
        oval(17.347, h - 0.217, Z, 0.054, 0.084, 0.054, lamp)
        halo(17.347, h - 0.217, Z, 0.551, 0xffc583)
      }
      p = h
    }
    point(17.135, 1.958, 8.369, 0xffc490, 3.109, 4.944)
  }
  zone()
  // Small objects stay grouped by room. They don't alter walkable footprints or aim targets.
  function outlet(X, Y, Z, A) {
    at(X, Y, Z, A, () => {
      rounded(0, 0, 0, 0.246, 0.136, 0.036, old ? 0xdec89e : cream)
      for (let t of [-1, 1]) {
        disc(t * 0.054, 0, 0.021, 0.045, 0.012, old ? 0xab9270 : 0xd3cebf)
        for (let j of [-1, 1]) disc(t * 0.054 + j * 0.019, 0, 0.029, 0.007, 0.006, ink)
      }
    })
  }
  function setting(X, Y, Z, A) {
    at(X, Y, Z, A, () => {
      vessel(
        0,
        0,
        0,
        [
          [0.079, 0.002],
          [0.153, 0.024],
          [0.155, 0.031],
          [0.136, 0.029],
          [0.099, 0.011],
          [0.001, 0.011],
        ],
        porcelain,
      )
      rim(0, 0.031, 0, 0.144, 0.003, old ? brass : 0x458278).rotation.x = PI / 2
      // The plate foot starts 2 mm above the origin, the utensil handles at 4 mm.
      const lift = old ? 0.013 : 0.011
      for (let a of [-1, 1]) {
        bar(0.208 * a, lift - 0.002, 0.104, 0.208 * a, lift - 0.001, -0.065, 0.007, metal)
        if (a > 0) oval(0.208, lift, -0.091, 0.024, 0.007, 0.043, metal)
        else
          for (let i = -1; i <= 1; i++)
            bar(-0.208, lift, -0.057, -0.208 + i * 0.012, lift, -0.123, 0.003, metal)
      }
    })
  }
  drawing.root = zones.hall
  // Washer tops have different clearances behind the lid and the detergent bottles.
  const laundryX = old ? 5.897 : washX,
    laundryY = old ? 0.874 : 1.051
  at(laundryX, laundryY, 11.65, 0, () => {
    prop('wicker_basket_01', [0, 0, 0], [0.433, 0.132, 0.334], 0, () => {
      rounded(0, 0.063, 0, 0.408, 0.126, 0.305, 0xaa784d)
      for (let j = 0; j < 6; j++)
        rounded(0, 0.016 + j * 0.022, 0, 0.419, 0.01, 0.319, j % 2 ? 0xc99c62 : 0xd9ac77)
      for (let i = -5; i <= 5; i++) box(i * 0.035, 0.066, -0.16, 0.009, 0.128, 0.01, walnut)
    })
    detail(1, () => {
      for (let j = 0; j < 3; j++) {
        const y = 0.126 + j * 0.059
        pad(0, y, 0, 0.339 - j * 0.019, 0.062, 0.249, j === 1 ? cream : old ? 0xa58661 : 0x567c92)
        for (const x of [-0.114, 0.114]) box(x, y, -0.126, 0.012, 0.046, 0.006, j === 1 ? walnut : cream)
      }
    })
  })
  detail(1, () => {
    // Scuffed leather shoes under the coat hooks, laces on the sneakers in №152.
    if (old) {
      for (const x of [7.17, 7.96])
        for (const s of [-1, 1])
          at(x + s * 0.092, 0.009, 11.982, PI + 0.115 * s, () => {
            rounded(0, 0.024, 0, 0.147, 0.044, 0.34, ink)
            oval(0, 0.073, 0.043, 0.074, 0.058, 0.143, walnut)
            rounded(0, 0.11, -0.077, 0.141, 0.161, 0.164, walnut)
            oval(0, 0.19, -0.077, 0.053, 0.012, 0.064, ink)
            for (let i = 0; i < 3; i++)
              bar(-0.046, 0.151 - i * 0.012, i * 0.023, 0.046, 0.151 - i * 0.012, i * 0.023, 0.005, 0xb4885c)
          })
    } else
      for (let j = -1; j <= 1; j++)
        for (const d of [-1, 1]) {
          const x = 6.772 + j * 0.465 + d * 0.086
          for (let k = 0; k < 4; k++)
            bar(
              x - 0.039,
              0.314 - 0.005 * k,
              9.033 + k * 0.022,
              x + 0.039,
              0.314 - 0.005 * k,
              9.048 + k * 0.022,
              0.004,
              cream,
            )
        }
  })
  drawing.root = zones.kitchen
  const potX = old ? 0.616 : 0.784,
    potY = old ? 0.99 : 1.03,
    potZ = old ? 2.505 : 3.12
  at(potX, potY, potZ, 0, () => {
    prop('pot_enamel_01', [0, 0, 0], [0.35, 0.235, 0.24], 0, () => {
      bar(0, 0, 0, 0, 0.176, 0, 0.12, old ? 0x609389 : 0xb43b32)
      bar(0, 0.174, 0, 0, 0.19, 0, 0.124, ink)
      oval(0, 0.19, 0, 0.117, 0.026, 0.117, cream)
      bar(0, 0.211, 0, 0, 0.234, 0, 0.031, ink)
      for (const s of [-1, 1]) rim(s * 0.132, 0.135, 0, 0.037, 0.009, ink)
    })
  })
  detail(1, () => {
    if (!old) {
      // Two bread slots, a sprung lever and a coiled power lead on the prep counter.
      at(1.37, 0.978, 2.77, 0.16, () => {
        rounded(0, 0.109, 0, 0.348, 0.206, 0.196, metal)
        rounded(0, 0.019, 0, 0.36, 0.038, 0.203, ink)
        for (const s of [-1, 1]) {
          rounded(0, 0.214, 0.043 * s, 0.296, 0.009, 0.035, ink)
          rounded(0.041 * s, 0.225, 0.043 * s, 0.151, 0.041, 0.022, 0xc48949)
        }
        box(0.176, 0.122, 0, 0.012, 0.1, 0.015, ink)
        rounded(0.192, 0.153, 0, 0.051, 0.021, 0.044, ink)
        disc(0.127, 0.072, 0.101, 0.027, 0.02, ink)
        bend(
          [
            [0.12, 0.019, 0.1],
            [0.181, 0.006, 0.173],
            [0.093, 0.006, 0.204],
            [-0.098, 0.006, 0.168],
            [-0.183, 0.006, 0.226],
          ],
          0.006,
          ink,
        )
        box(-0.195, 0.017, 0.229, 0.056, 0.031, 0.04, ink)
      })
      for (let j = 0; j < 3; j++) jar(1.753, 0.98, 2.62 + j * 0.168, j)
    } else {
      // Tea tin and preserving jars on the oak counter.
      for (let j = 0; j < 3; j++) {
        const z = 0.796 + j * 0.269
        bar(0.78, 0.939, z, 0.78, 1.116, z, 0.097, [0x8e3724, 0x5d7452, 0xa98350][j])
        bar(0.78, 1.111, z, 0.78, 1.132, z, 0.101, brass)
        box(0.878, 1.034, z, 0.005, 0.073, 0.095, cream)
      }
    }
  })
  drawing.root = zones.kitchen
  detail(1, () => {
    if (!old) {
      const { x, y, z } = studio.diningSurface
      mug(x - 0.135, y, z - 0.7, 0x396562)
      setting(x - 0.425, y - 0.002, z - 0.59, -PI / 2)
      outlet(2.236, 1.296, 6.163, PI)
      // Rail under the range hood, away from the opening oven door.
      bar(0.167, 1.503, 2.548, 0.167, 1.503, 3.282, 0.013, metal)
      for (let j = 0; j < 4; j++) {
        const z = 2.613 + j * 0.191
        rim(0.17, 1.491, z, 0.027, 0.006, metal).rotation.y = PI / 2
        bar(0.179, 1.475, z, 0.191, 1.229, z, 0.012, j % 2 ? oak : ink)
        oval(0.194, 1.197, z, 0.024, 0.062, 0.047, j % 2 ? oak : metal)
      }
    } else {
      outlet(0.137, 1.325, 2.282, PI / 2)
      setting(3.143, 0.885, 3.276, 0)
    }
  })
  detail(2, () => {
    if (!old) {
      const { x, y, z } = studio.diningSurface
      setting(x - 0.015, y - 0.002, z + 0.66, 0)
      mug(x + 0.315, y, z + 0.61, 0xb66643)
      const bowlX = x + 0.125,
        bowlZ = z - 0.12
      prop('wooden_bowl_01', [bowlX, y, bowlZ], [0.353, 0.117, 0.353], 0, () =>
        vessel(
          bowlX,
          y,
          bowlZ,
          [
            [0.088, 0],
            [0.168, 0.116],
            [0.152, 0.123],
            [0.076, 0.015],
            [0.001, 0.014],
          ],
          porcelain,
        ),
      )
      for (let j = 0; j < 4; j++)
        oval(
          bowlX + 0.073 * Math.cos(j * 2),
          y + 0.116 + 0.013 * j,
          bowlZ + 0.067 * Math.sin(j * 2),
          0.071,
          0.069,
          0.073,
          [0xaf4025, 0x94a240, 0xd49638, 0x9f3523][j],
        )
      for (let j = 0; j < 3; j++) jar(1.572 + j * 0.173, 0.99, 6.039, j)
    } else {
      for (let j = 0; j < 4; j++) jar(0.354, 0.941, 0.773 + j * 0.316, j)
      mug(2.949, 0.883, 2.286, 0x446763)
    }
  })
  drawing.root = zones.bath
  detail(1, () => {
    const Z = old ? 7.911 : 7.969
    bar(0.187, 1.531, Z - 0.266, 0.187, 1.531, Z + 0.266, 0.019, metal)
    for (let i of [-1, 1]) bar(0.098, 1.531, Z + i * 0.266, 0.187, 1.531, Z + i * 0.266, 0.019, metal)
    const towel = weave(old ? 0xa88b65 : 0x578289)
    pad(0.184, 1.222, Z, 0.069, 0.646, 0.395, towel)
    for (let y of [0.958, 0.979]) bar(0.222, y, Z - 0.189, 0.222, y, Z + 0.189, 0.006, linen)
    const X = old ? 0.279 : 1.084,
      z = old ? 7.22 : 9.181,
      y = old ? 0.889 : 0.919
    rounded(X, y + 0.101, z, 0.113, 0.199, 0.089, 0x68a5a0)
    bar(X, y + 0.198, z, X, y + 0.249, z, 0.014, metal)
    bar(X, y + 0.249, z, X + 0.069, y + 0.249, z, 0.011, metal)
    rounded(X, y + 0.106, z - 0.046, 0.081, 0.086, 0.005, cream)
  })
  detail(2, () => {
    const Z = old ? 9.068 : 6.89
    for (let j = 0; j < 3; j++) {
      const z = Z - 0.194 + j * 0.202
      rounded(2.645, 0.77, z, 0.087, 0.211, 0.108, [0x5b8386, 0xd3a768, 0xd1d8b7][j])
      bar(2.645, 0.869, z, 2.645, 0.899, z, 0.031, ink)
    }
  })
  drawing.root = zones.living
  detail(1, () => {
    if (!old) {
      // Wired gamepads and a compact charging hub on the low table.
      at(6.578, 0.665, 8.034, 0, () => {
        rounded(0, 0.021, -0.284, 0.229, 0.042, 0.08, ink)
        for (const s of [-1, 1]) {
          const x = s * 0.175
          bend(
            [
              [s * 0.061, 0.018, -0.255],
              [s * 0.105, 0.007, -0.186],
              [x + 0.038, 0.007, -0.161],
              [x - 0.025, 0.007, -0.054],
              [x, 0.028, 0.024],
            ],
            0.005,
            ink,
          )
          at(x, 0, 0.092, s * 0.21, () => {
            const shell = s > 0 ? cream : 0x323346
            rounded(0, 0.033, 0, 0.218, 0.048, 0.118, shell)
            for (const a of [-1, 1]) {
              oval(0.093 * a, 0.034, 0.044, 0.043, 0.035, 0.092, shell).rotation.y = a * 0.27
              bar(a * 0.047, 0.057, 0.032, a * 0.047, 0.078, 0.032, 0.019, ink)
              bar(a * 0.047, 0.078, 0.032, a * 0.047, 0.083, 0.032, 0.023, 0x54565e)
            }
            box(-0.075, 0.061, -0.019, 0.05, 0.01, 0.015, 0x101117)
            box(-0.075, 0.061, -0.019, 0.015, 0.01, 0.05, 0x101117)
            for (let k = 0; k < 4; k++) {
              const u = 0.076 + 0.022 * Math.cos((k * PI) / 2),
                v = -0.018 + 0.022 * Math.sin((k * PI) / 2)
              bar(u, 0.055, v, u, 0.068, v, 0.009, [0xd54932, 0x428e73, 0x397dce, gold][k])
            }
          })
        }
      })
      plant(6.387, 0.665, 7.785, 0.51)
    }
  })
  drawing.root = zones.living
  detail(1, () => {
    outlet(11.733, 0.379, old ? 7.652 : 7.852, -PI / 2)
    if (!old) {
      mug(6.937, 0.664, 8.169, porcelain)
      for (let j = 0; j < 4; j++) {
        rounded(
          6.412,
          1.014 + j * 0.062,
          0.669,
          0.443,
          0.056,
          0.33,
          [0x48564d, 0xce9867, 0x854534, 0x30495d][j],
        ).rotation.y = j * 0.113
        box(6.416, 1.014 + j * 0.062, 0.669, 0.445, 0.036, 0.32, cream).rotation.y = j * 0.113
      }
      rounded(11.16, 0.663, 4.759, 0.129, 0.048, 0.369, ink)
      for (let i = 0; i < 5; i++)
        for (let j = -1; j <= 1; j++)
          oval(11.16 + j * 0.034, 0.689, 4.771 + i * 0.031, 0.011, 0.005, 0.011, i ? metal : cream)
    }
  })
  detail(2, () => {
    if (old) {
      vase(10.98, 0.827, 2.273, 0x597876)
    } else {
      for (let i = 0; i < 6; i++)
        bar(
          6.317,
          1.315,
          0.552,
          6.299 + i * 0.042,
          1.56 + 0.031 * Math.sin(i),
          0.541,
          0.009,
          i % 2 ? ink : gold,
        )
      bar(6.406, 1.269, 0.543, 6.406, 1.384, 0.543, 0.076, metal)
    }
  })
  drawing.root = zones.bedroom
  detail(1, () => {
    outlet(17.559, 1.152, old ? 3.56 : 4.599, -PI / 2)
    if (!old) {
      bar(12.589, 0.885, 5.511, 12.589, 1.036, 5.511, 0.083, 0x3a7079)
      for (let j = -3; j <= 3; j++)
        bar(
          12.587,
          0.93,
          5.511,
          12.587 + j * 0.029,
          1.151 + 0.021 * Math.cos(j),
          5.521 + j * 0.011,
          0.008,
          [0x6d8743, 0x395f87, 0xc3452b, gold][Math.abs(j)],
        )
    } else mug(12.686, 0.868, 1.23, porcelain)
  })
  detail(2, () => {
    if (!old) {
      for (let i = 0; i < 4; i++) {
        const x = 12.621 + 0.016 * i
        rounded(
          x,
          0.904 + i * 0.035,
          7.525,
          0.382,
          0.033,
          0.242,
          [0x5c3531, 0x876e47, 0x355869, 0xd0a84e][i],
        ).rotation.y = 0.111 * i
        box(x, 0.902 + i * 0.035, 7.525, 0.381, 0.021, 0.245, linen).rotation.y = 0.111 * i
      }
    } else {
      for (let j = 0; j < 3; j++) {
        bar(
          12.333,
          0.865,
          2.448 + j * 0.119,
          12.333,
          1.009,
          2.448 + j * 0.119,
          0.049,
          [0xb45241, 0x488780, 0xccaf7c][j],
        )
        bar(12.333, 1.009, 2.448 + j * 0.119, 12.333, 1.026, 2.448 + j * 0.119, 0.056, oak)
      }
    }
  })
  drawing.root = zones.bedroom
  detail(1, () => {
    if (old) {
      // A brass alarm clock and spectacles between the bedside lamp and the vase.
      at(12.41, 0.94, 4.694, PI / 2, () => {
        disc(0, 0.143, 0, 0.115, 0.078, brass)
        disc(0, 0.143, 0.043, 0.102, 0.008, cream)
        for (const s of [-1, 1]) {
          bar(0.061 * s, 0.078, 0, 0.081 * s, 0, 0, 0.013, brass)
          oval(0.084 * s, 0.244, 0, 0.056, 0.032, 0.041, brass).rotation.z = -s * 0.51
        }
        for (let i = 0; i < 12; i++) {
          const a = (i * PI) / 6
          box(0.089 * Math.sin(a), 0.143 + 0.089 * Math.cos(a), 0.05, 0.006, 0.016, 0.005, ink).rotation.z =
            -a
        }
        bar(0, 0.143, 0.055, 0.06, 0.19, 0.055, 0.005, ink)
        bar(0, 0.143, 0.055, -0.05, 0.146, 0.055, 0.007, ink)
        for (const s of [-1, 1]) {
          rim(0.043 * s, 0.011, 0.227, 0.037, 0.003, brass).rotation.x = PI / 2
          bar(0.08 * s, 0.009, 0.24, 0.082 * s, 0.009, 0.116, 0.003, walnut)
        }
        bar(-0.01, 0.01, 0.228, 0.01, 0.01, 0.228, 0.003, brass)
      })
      plant(12.724, 0.94, 5.052, 0.61, true)
    } else {
      at(11.957, 2.134, 8.034, PI / 2, () => {
        disc(0, 0, 0, 0.185, 0.054, ink)
        disc(0, 0, 0.03, 0.165, 0.009, cream)
        for (let i = 0; i < 12; i++) {
          const a = (i * PI) / 6
          box(0.141 * Math.sin(a), 0.141 * Math.cos(a), 0.039, 0.009, 0.023, 0.006, ink).rotation.z = -a
        }
        bar(0, 0, 0.044, -0.086, 0.034, 0.044, 0.008, ink)
        bar(0, 0, 0.045, 0.042, 0.114, 0.045, 0.005, ink)
      })
    }
    const x = old ? 12.748 : 12.46,
      y = old ? 0.94 : 0.883,
      z = old ? 4.575 : 5.98
    for (let i = 0; i < 3; i++)
      at(x, y + i * 0.041, z, 0.137 * i, () => {
        rounded(0, 0.02, 0, 0.251, 0.04, 0.18, [0x7d4634, 0x274663, 0x496049][i])
        box(0.005, 0.02, 0, 0.247, 0.028, 0.176, cream)
        box(-0.091, 0.02, 0.09, 0.019, 0.034, 0.004, gold)
      })
  })
  zone()

  // Project soft occlusion once onto a common floor atlas, including returns and room corners.
  const floorShade = canvas(1536, 1280, (c, W, H) => {
    const scale = W / 18
    c.scale(scale, scale)
    c.translate(0, 2.5)
    function shade(X, Z, w, d, blur, alpha) {
      c.save()
      c.filter = 'blur(' + blur + 'px)'
      c.fillStyle = 'rgba(20,11,6,' + alpha + ')'
      c.fillRect(X - w / 2, Z - d / 2, w, d)
      c.restore()
    }
    for (const [x, z, w, d] of contacts) {
      shade(x, z, w, d, 13, 0.46)
      shade(x, z, w * 0.94, d * 0.94, 4, 0.51)
    }
    for (const [a, b, c, d] of home.walls)
      shade((a + b) / 2, (c + d) / 2, b - a + 0.14, d - c + 0.14, 9, 0.46)
  })
  const shadePlane = obj(
    new T.PlaneGeometry(18, 15),
    new T.MeshBasicMaterial({ map: floorShade, transparent: true, depthWrite: false }),
    9,
    0.023,
    5,
  )
  shadePlane.rotation.x = -PI / 2
  shadePlane.renderOrder = -3
  // Soft pools of cool light below the window mullions. Keep the exterior night sky.
  const moon = canvas(256, 256, (c) => {
    c.filter = 'blur(8px)'
    c.fillStyle = '#aacaff'
    c.transform(0.77, 0, 0.182, 1, 4, 0)
    for (let i = 0; i < 4; i++) c.fillRect(i * 64 + 6, 5, 49, 238)
    c.filter = 'none'
    c.globalCompositeOperation = 'destination-in'
    const fade = c.createLinearGradient(0, 0, 0, 256)
    fade.addColorStop(0, '#fff')
    fade.addColorStop(1, '#fff0')
    c.fillStyle = fade
    c.fillRect(-80, 0, 460, 256)
  })
  const spill = new T.MeshBasicMaterial({
    map: moon,
    transparent: true,
    opacity: old ? 0.116 : 0.157,
    depthWrite: false,
    blending: T.AdditiveBlending,
  })
  for (const [x, z, w] of [
    [old ? 3.28 : 2.95, 0, 3.55],
    [14.47, 0, 3.91],
    [8.89, -2.45, 4.22],
    [8.83, 0, 2.79],
  ]) {
    const pane = obj(new T.PlaneGeometry(w, 4.4), spill, x, 0.025, z + 2.32)
    pane.rotation.x = -PI / 2
    if (z === 0) {
      const light = point(x, 1.753, 0.672, 0xa1caff, old ? 0.94 : 1.264, 4.85)
      const pair = home.curtains[x > 12 ? 1 : x > 6 ? 0 : 2]
      pair.power = light.intensity
      pair.alpha = spill.opacity
      pair.light = light
      pair.spill = pane.material = spill.clone()
      pane.position.x = pair.X
    }
  }
  if (old) {
    box(0.635, 1.58, 1.43, 0.032, 0.028, 1.88, flat(0xffd495, 2.73))
    point(0.717, 1.442, 1.43, 0xffcd82, 1.21, 2.41)
  } else {
    box(0.815, 1.769, 5.734, 1.207, 0.017, 0.038, flat(0xffedc3, 3))
    point(0.816, 1.666, 5.637, 0xffd79b, 1.381, 2.59)
  }

  const hoodZ = old ? 3.336 : 2.91,
    hoodY = old ? 1.831 : 1.638
  rounded(0.712, hoodY, hoodZ, 0.064, 0.017, 0.577, flat(0xffdb9e, 2.1))
  point(0.714, hoodY - 0.09, hoodZ, 0xffcf88, old ? 0.68 : 0.88, 2.172)
  // Warm practical lights and a cool fill from the enclosed balcony.
  home.fill = new T.HemisphereLight(old ? 0xffe6c6 : 0xfff4e2, 0xb7a2a3, old ? 0.61 : 1.04)
  roomScene.add(home.fill)
  const switches = [
    [5.765, 7.432, -PI / 2, 'Коридор'],
    [10.332, 8.832, 0, 'Прихожая'],
    [4.047, 6.158, PI, 'Кухня'],
    [9.41, 8.563, PI, 'Гостиная'],
    [11.989, 8.942, PI / 2, old ? 'Кладовая' : 'Детская'],
    [3.109, 8.69, -PI / 2, 'Ванная'],
    [3.11, 9.837, -PI / 2, 'Туалет'],
  ]
  let switchIndex = 0
  for (let [X, Z, power] of [
    [4.64, 9.538, 9],
    [9.006, 10.117, 7],
    [2.953, 3.257, 13],
    [8.839, 4.104, 16],
    [14.699, 5.443, 17],
    [1.545, 7.99, 5],
    [1.545, 10.851, 4],
  ]) {
    const shade = old ? 0xffc383 : 0xffe4c2
    for (let j of [-1, 1]) rim(X, 2.761 + j * 0.017, Z, 0.312, 0.012, old ? brass : metal).rotation.x = PI / 2
    bar(X, 2.77, Z, X, 2.832, Z, 0.304, old ? gold : cream)
    const bulb = oval(X, 2.767, Z, 0.286, 0.106, 0.286, flat(shade, old ? 1.12 : 2.86))
    const light = point(X, 2.48, Z, shade, power * (old ? 0.39 : 1), 7.51)
    if (!old) {
      const [u, v, a, name] = switches[switchIndex++]
      dynamic(bulb)
      switchAt(u, v, a, light, bulb, name)
    }
  }
  point(8.816, 1.98, -1.269, 0x9abff3, old ? 2.36 : 4.54, 5.691)
  if (!old)
    home.makePatrol = () => {
      const save = drawing.root
      drawing.root = new T.Group()
      try {
        return buildGranny({ paint: F.paint, surfaceGrid, movable })
      } finally {
        drawing.root = save
      }
    }
  if (old) {
    const character = buildGranny({ paint: F.paint, surfaceGrid, movable })
    home.granny = character.base
    home.poseGranny = character.pose
    home.granny.rotation.y = PI / 2
    character.hand.add(home.wrench)
    roomScene.add(home.granny)
    home.walk = interior.distraction ? Math.min(3, (35 - interior.distraction) * phoneWalkRate) : 0
  }
  // Lights are always rooted in the active scene, even when furniture is culled.
  home.lights = []
  roomScene.traverse((o) => {
    if (o.isPointLight) home.lights.push(o)
  })
  for (const l of home.lights) roomScene.attach(l)
  for (const [g] of detailGroups) movable(g)
  for (const g of Object.values(zones)) {
    bakeRoom(g)
    dynamic(g)
  }
  bakeRoom(roomScene)
  home.materials = new Set()
  roomScene.traverse((o) => {
    if (o.material?.map?.isCanvasTexture) home.materials.add(o.material)
  })
  // One shared texture and one draw for the slow dust in all four shafts.
  const particles = new T.BufferGeometry()
  const specks = []
  for (let i = 0; i < 248; i++) {
    const [x, z] = [
      [old ? 3.28 : 2.95, 0],
      [8.95, 0],
      [old ? 14.48 : 14.43, 0],
      [8.88, -2.45],
    ][i % 4]
    specks.push(x + (rnd() - 0.5) * 2.65, 0.548 + 1.93 * rnd(), z + 0.466 + rnd() * 1.651)
  }
  particles.setAttribute('position', new T.Float32BufferAttribute(specks, 3))
  home.dust = new T.Points(
    particles,
    new T.PointsMaterial({
      color: 0xffe6be,
      size: 0.013,
      transparent: true,
      opacity: 0.264,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  )
  roomScene.add(home.dust)
  home.street = streetView(roomScene, num)
  home.quality = () => {
    home.street.quality(tier)
    for (const apply of upgrades) apply(tier)
    home.dust.visible = tier > 0
    particles.setDrawRange(0, [0, 76, 156, 248][tier])
    for (const m of home.materials) {
      fitTexture(m.map, tier)
      if (m.bumpMap) fitTexture(m.bumpMap, tier)
    }
    for (const [g, level] of detailGroups) g.visible = tier >= level
    for (const light of home.lights)
      if (light.userData.lamp) {
        light.castShadow = prefs.shadows
        light.shadow.mapSize.set(256, 256)
        light.shadow.needsUpdate = prefs.shadows
      }
    if (home.glass) home.glass.last = -1
    for (const { face, rt, w, h } of home.reflections) {
      const res = tier === 3 ? 512 : 320
      if (tier >= 2) rt.setSize(Math.round((res * w) / h), res)
      else rt.dispose()
      face.material.map = tier >= 2 ? rt.texture : null
      face.material.needsUpdate = true
    }
  }
  home.quality()
  drawing.root = save
  return home
}

function slideMirror(d) {
  const t = d.t * d.t * (3 - 2 * d.t)
  const x = d.cx + d.dir * (d.pitch - Math.min(0.179, d.pitch * 0.19)) * t
  d.pivot.position.x = x
}

function advanceFurnishings(h, dt) {
  moveWindows(h, dt)
  const m = h.mirror
  for (const d of m.doors) {
    if (d.t === d.goal) continue
    d.t = clamp(d.t + Math.sign(d.goal - d.t) * dt * 1.29, 0, 1)
    slideMirror(d)
    if (d.t === d.goal) sound(117, 0.103, 0.071, 'triangle', 60)
  }
  if (h.studio) moveBed(h.studio.bed, dt)
  for (const pair of h.curtains) moveCurtain(pair, dt)
}

function bedBlocks(bed, X, Z, edge) {
  return Math.hypot(X - clamp(X, bed.base, edge), Z - clamp(Z, bed.lo, bed.hi)) < 0.257
}

function toggleSofa(b, rear = false) {
  if (b.t !== b.goal || b.backT !== b.backGoal) return
  if (!b.backGoal || (rear && !b.t)) {
    b.backGoal = 1 - b.backGoal
    sound(143, 0.49, 0.078, 'triangle', b.backGoal ? 84 : 202)
    return
  }
  if (!b.goal && bedBlocks(b, playerState.x, playerState.z, b.base + b.extension))
    return say('Отойдите на шаг от дивана', 1500)
  b.goal = 1 - b.goal
  sound(122, 0.62, 0.087, 'triangle', b.goal ? 77 : 171)
}

function moveBed(b, dt) {
  if (b.backT !== b.backGoal) {
    b.backT = clamp(b.backT + (b.backGoal ? 1 : -1) * dt * 1.35, 0, 1)
    const u = T.MathUtils.smoothstep(b.backT, 0, 1)
    b.backFrame.position.set(0.285 * u, 0.045 * Math.sin(PI * u) + 0.026 * u, 0)
    b.rearHit.X = b.rearX + b.backFrame.position.x
    if (b.backT === b.backGoal) sound(91, 0.102, 0.069, 'triangle', 48)
    return
  }
  if (b.t === b.goal) return
  const t = clamp(b.t + (b.goal ? dt : -dt) * 0.85, 0, 1)
  const edge = b.base + b.extension * T.MathUtils.smoothstep(t, 0, 0.68)
  if (b.goal && bedBlocks(b, playerState.x, playerState.z, edge)) {
    b.goal = 0
    say('Проход занят', 1100)
    return
  }
  b.t = t
  b.tray.position.x = b.edge = edge
  const lift = T.MathUtils.smoothstep(t, 0.68, 1)
  b.lift.position.y = 0.263 + 0.296 * lift
  for (const o of b.struts) {
    o.scale.y = 0.081 + 0.296 * lift
    o.position.y = 0.182 + 0.148 * lift
  }
  b.shadow.visible = t > 0
  b.shadow.position.x = (b.base + edge) / 2
  b.shadow.scale.x = (edge - b.base) * 1.52
  if (t === b.goal) sound(79, 0.145, 0.09, 'triangle', 43)
}

function drawDrape(c) {
  const t = c.t * c.t * (3 - 2 * c.t),
    w = c.gather + (c.width * 0.5 - c.gather) * t
  for (const { edge, side, mesh, rings, hit } of c.parts) {
    const g = mesh.geometry,
      p = g.attributes.position,
      uv = g.attributes.uv
    hit.w = w
    hit.X = edge - (side * w) / 2
    for (let i = 0; i < p.count; i++) {
      const u = uv.getX(i),
        v = 1 - uv.getY(i)
      const phase = 18 * PI * u + 0.184 * v * Math.sin(PI * u)
      p.setXYZ(
        i,
        hit.X + (u - 0.5) * w,
        2.654 - v * c.drop + 0.009 * v * Math.cos(phase),
        c.Z + (0.042 - 0.014 * t) * Math.cos(phase) + 0.005 * v * Math.sin(phase * 2),
      )
    }
    p.needsUpdate = true
    g.computeVertexNormals()
    g.computeBoundingSphere()
    const transform = new T.Matrix4()
    for (let i = 0; i < rings.count; i++)
      rings.setMatrixAt(i, transform.makeTranslation(w * (i / (rings.count - 1) - 0.5), 0, 0))
    rings.position.x = hit.X
    rings.instanceMatrix.needsUpdate = true
    rings.computeBoundingSphere()
  }
  if (c.light) {
    c.light.intensity = c.power * (1 - 0.905 * t)
    c.spill.opacity = c.alpha * (1 - 0.966 * t)
  }
}

function toggleDrape(c) {
  if (!c.goal) {
    c.waitWindows = interior.flatWorld.windows.filter((s) => s.room === c.room && (s.goal || s.t))
    for (const s of c.waitWindows) s.goal = 0
  }
  c.openAfter = null
  if (!c.goal && c === interior.flatWorld.curtains[0]) {
    const door = interior.flatWorld.leaves.find((o) => o.name === 'Балкон')
    if (door.p || door.goal) {
      c.waitForDoor = door
      if (door.goal) toggleLeaf(door)
    }
  }
  c.goal = 1 - c.goal
  sound(349, 0.396, 0.028, 'triangle', 91)
  if (audio) {
    const source = audio.createBufferSource(),
      gain = audio.createGain(),
      filter = audio.createBiquadFilter()
    if (!interior.rustle) {
      const samples = audio.createBuffer(1, audio.sampleRate, audio.sampleRate)
      const data = samples.getChannelData(0)
      for (let i = 0; i < data.length; i++)
        data[i] = (Math.random() * 2 - 1) * (0.73 + 0.23 * Math.sin((i * 51) / audio.sampleRate))
      interior.rustle = samples
    }
    source.buffer = interior.rustle
    filter.type = 'bandpass'
    filter.frequency.value = 1867
    gain.gain.setValueAtTime(0.001, audio.currentTime)
    gain.gain.linearRampToValueAtTime(0.074, audio.currentTime + 0.17)
    gain.gain.linearRampToValueAtTime(0.001, audio.currentTime + 1)
    source.connect(filter).connect(gain).connect(buses.doors)
    source.start()
  }
}

function moveCurtain(c, dt) {
  if (c.waitWindows && c.goal) {
    if (c.waitWindows.some((s) => s.goal)) c.goal = 0
    if (c.waitWindows.some((s) => s.t)) return
    c.waitWindows = null
  }
  if (c.waitForDoor) {
    if (c.waitForDoor.goal) c.goal = 0
    if (c.goal && c.waitForDoor.p) return
    c.waitForDoor = null
  }
  if (c.t === c.goal) return
  const next = clamp(c.t + (c.goal ? dt : -dt) * 0.933, 0, 1)
  if (
    c.goal &&
    Math.abs(playerState.x - c.X) < c.width / 2 + 0.241 &&
    Math.abs(playerState.z - c.Z) < 0.283
  ) {
    c.goal = 0
    say('Отойдите от штор', 1100)
    return
  }
  c.t = next
  drawDrape(c)
  if (!c.t && c.openAfter) {
    c.openAfter.goal = 1
    c.openAfter = null
  }
}

function fitPanel(d) {
  const t = d.t * d.t * (3 - 2 * d.t)
  const p = d.pivot
  if (d.hinge) p.rotation.y = d.hinge * t * 1.49
  if (d.drop) p.rotation.x = 1.51 * t
  if (d.mode === 'drawer') p.position.z = 0.372 * t
  p.updateWorldMatrix(true, false)
  const matrix = p.matrixWorld
  d.inverse.copy(matrix).invert()
  d.a.set((-d.w * (1 + d.hinge)) / 2, 0, 0).applyMatrix4(matrix)
  d.b.set((d.w * (1 - d.hinge)) / 2, d.drop ? d.h : 0, 0).applyMatrix4(matrix)
}

function blocksPanel(d, X, Z) {
  if (d.a.y > 1.88) return false
  if (d.drop)
    return (
      Math.hypot(
        X - clamp(X, Math.min(d.a.x, d.b.x), Math.max(d.a.x, d.b.x)),
        Z - clamp(Z, Math.min(d.a.z, d.b.z), Math.max(d.a.z, d.b.z)),
      ) < 0.269
    )
  return nearEdge(X, Z, d.a.x, d.a.z, d.b.x, d.b.z, 0.27)
}

function operate(d) {
  const next = 1 - d.goal,
    was = d.t
  for (let k = 1; k <= 16; k++) {
    d.t = was + ((next - was) * k) / 16
    fitPanel(d)
    if (blocksPanel(d, playerState.x, playerState.z)) {
      d.t = was
      fitPanel(d)
      return say('Отойдите на шаг', 1200)
    }
  }
  d.t = was
  fitPanel(d)
  d.goal = next
  sound(281, 0.088, 0.11, 'triangle', 89)
  sound(d.drop ? 107 : 176, 0.44, 0.037, 'triangle', next ? 313 : 77)
}

let waterNoise

function waterVolume(level) {
  if (!audio) return
  if (!waterNoise && level > 0) {
    const b = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate),
      v = b.getChannelData(0)
    for (let i = 0; i < v.length; i++) v[i] = (Math.random() * 2 - 1) * (0.79 + 0.16 * Math.sin(i * 0.002))
    const filter = audio.createBiquadFilter(),
      src = audio.createBufferSource()
    filter.type = 'bandpass'
    filter.frequency.value = 1550
    filter.Q.value = 0.48
    waterNoise = audio.createGain()
    waterNoise.gain.value = 0
    src.buffer = b
    src.loop = true
    src.connect(filter).connect(waterNoise).connect(buses.doors)
    src.start()
  }
  if (waterNoise) waterNoise.gain.setTargetAtTime(level, audio.currentTime, 0.055)
}

function studioFrame(s, dt) {
  let volume = 0
  for (const d of s.panels) {
    if (d.t === d.goal) continue
    const prev = d.t
    d.t = clamp(prev + Math.sign(d.goal - prev) * dt * 1.81, 0, 1)
    fitPanel(d)
    if (blocksPanel(d, playerState.x, playerState.z)) {
      d.t = prev
      fitPanel(d)
      d.goal = 1 - d.goal
    } else if (d.t === d.goal) {
      sound(d.goal ? 126 : 87, 0.146, 0.09, 'triangle', 44)
      if (d.goal && d.after && !session.paused && !interior.crossing) d.after()
    }
  }
  for (const jet of s.streams) {
    jet.k = clamp(jet.k + dt * (jet.on ? 5 : -7), 0, 1)
    jet.flow.visible = jet.k > 0
    if (!jet.flow.visible) continue
    jet.flow.scale.y = jet.k
    jet.spray.forEach((o, i) => {
      const t = (i * 0.37 + clock * 4) % 1
      o.position.set(0.072 * t * Math.cos(i), -jet.length + 0.044 * Math.sin(t * PI), 0.062 * t * Math.sin(i))
    })
    volume +=
      (jet.k * 0.18) /
      (1 + 0.24 * Math.hypot(playerState.x - jet.flow.position.x, playerState.z - jet.flow.position.z))
  }
  for (const a of s.lights) {
    a.k = T.MathUtils.damp(a.k, +(a.on && !outage()), 16, dt)
    a.light.intensity = a.power * a.k
    a.bulb.material.color.copy(a.color).multiplyScalar(0.055 + 0.945 * a.k)
    a.rocker.rotation.x = 0.22 - 0.44 * a.k
    a.indicator.visible = a.on && !outage()
  }
  s.spin *= Math.exp(-dt * 1.13)
  s.earth.rotation.y += s.spin * dt
  s.rpm = T.MathUtils.damp(s.rpm, s.fan ? 15 : 0, 2.7, dt)
  s.blades.rotation.z += s.rpm * dt
  s.wash = Math.max(0, s.wash - dt)
  const wave = Math.sin((PI * s.wash) / 2.48)
  s.bowl.position.y = 0.688 - wave * 0.034
  s.bowl.rotation.y = 0.23 * wave * Math.sin(clock * 16)
  for (let i = 0; i < s.foam.length; i++) {
    const dot = s.foam[i]
    dot.visible = wave > 0.018
    if (!dot.visible) continue
    const r = 0.028 + 0.226 * ((s.wash * 0.79 + i * 0.37) % 1),
      a = s.wash * 8 + i * 2.4
    dot.position.set(
      0.923 + r * Math.cos(a),
      s.bowl.position.y + 0.035 - r * r * 0.146,
      10.94 + r * 0.68 * Math.sin(a),
    )
    dot.scale.setScalar((0.012 + 0.004 * (i % 3)) * wave)
  }
  volume += wave * 0.48
  waterVolume(session.paused ? 0 : volume)
}

function settle(X, Y, Z, yaw, pitch, seat = false, bunk = false) {
  interior.resting = {
    x: playerState.x,
    z: playerState.z,
    pitch: cam.rotation.x,
    yaw: cam.rotation.y,
    from: cam.position.clone(),
    to: new V(X, Y, Z),
    seat,
    bunk,
    t: 0,
    goal: 1,
    look: yaw,
    tilt: pitch,
  }
  clear()
  tone('steps', 123, 0.45, 0.068, 'triangle', 49)
}

function restFrame(dt) {
  const a = interior.resting
  if (!a?.to) return
  a.t = clamp(a.t + dt * (a.goal ? 1.38 : -1.56), 0, 1)
  const t = a.t * a.t * (3 - 2 * a.t)
  if (a.bunk) {
    // Clear the safety rail or duck below the top bunk before moving in.
    const step = T.MathUtils.smoothstep(a.t, 0.36, 1)
    cam.position.lerpVectors(a.from, a.to, step)
    const height = a.to.y > 2 ? 2.56 : 1.16
    cam.position.y = T.MathUtils.lerp(
      T.MathUtils.lerp(a.from.y, height, T.MathUtils.smoothstep(a.t, 0, 0.36)),
      a.to.y,
      step,
    )
  } else {
    cam.position.lerpVectors(a.from, a.to, t)
    cam.position.y += Math.sin(t * PI) * 0.088
  }
  if (a.t !== 1 || !a.arrived) {
    const diff = Math.atan2(Math.sin(a.look - a.yaw), Math.cos(a.look - a.yaw))
    cam.rotation.set(a.pitch + (a.tilt - a.pitch) * t, a.yaw + diff * t, 0)
    a.arrived = a.t === 1
  }
  if (!a.goal && !a.t) {
    interior.resting = null
    clear()
  }
}

function leaveFlat() {
  drawing.framesInWindow = drawing.windowTime = drawing.fastWindows = 0
  if (drawing.roomScale !== 1) {
    drawing.roomScale = 1
    resize()
  }
  waterVolume(0)
  const floor = interior.flatWorld.num === 152 ? 6 : 5
  interior.flatWorld = null
  beam.intensity = 34
  scene.add(cam)
  comp.passes[0].scene = scene
  playerState.entrance = 2
  playerState.floor = playerState.landing = floor
  playerState.y = height()
  playerState.x = -0.225
  playerState.z = entrances[2] - 6.38
  cam.rotation.set(-0.065, -PI / 2, 0)
  $('aim').classList.remove('focus')
  $('hud').classList.remove('hiding')
  interior.resting = null
  session.action = null
}

function transition(num, rope = false) {
  if (interior.crossing || keyTurn) return
  if (!rope && interior.locked152 && (num === 152 || (num === 0 && interior.flatWorld?.num === 152)))
    return say(lockedPrompt()[0])
  interior.crossing = true
  clear()
  session.padId = session.lookId = null
  controls.enabled = false
  $('doorFade').classList.add('dark')
  $('hint').textContent = ''
  session.action = null
  sound(rope ? 265 : 580, 0.132, 0.16, 'triangle', 75)
  if (!rope) setTimeout(() => sound(1030, 0.067, 0.096, 'triangle', 202), 78)
  sound(rope ? 139 : 93, 0.48, 0.057, 'sawtooth', rope ? 62 : 223)
  setTimeout(() => {
    const previousRoot = drawing.root
    try {
      waterVolume(0)
      if (!num) leaveFlat()
      else {
        interior.flatWorld = ensureFlat(num)
        interior.flatWorld.scene.add(cam)
        comp.passes[0].scene = interior.flatWorld.scene
        playerState.x = rope ? 9.741 : 4.57
        playerState.z = rope ? -1.269 : 11.241
        if (network.live && !rope && num === 152 && !playerState.spawnedOnline) {
          playerState.spawnedOnline = true
          const seat = network.players.findIndex((user) => user.id === network.me)
          const x = 4.57 + (seat % 3 === 1 ? -0.71 : seat % 3 === 2 ? 0.71 : 0),
            z = 11.241 - Math.floor(seat / 3) * 0.92
          if (flatClear(x, z)) {
            playerState.x = x
            playerState.z = z
          }
        }
        playerState.y = 0
        playerState.floor = playerState.landing = num === 152 ? 6 : 5
        cam.rotation.set(-0.106, rope ? PI : -0.234, 0)
        say(num === 152 ? 'Квартира № 152 · Наша база' : 'Квартира № 145 · У бабушки')
      }
      cam.position.set(playerState.x, playerState.y + playerState.eye, playerState.z)
      playerState.prevPitch = cam.rotation.x
      playerState.prevYaw = cam.rotation.y
      sound(rope ? 214 : 128, 0.25, 0.173, 'triangle', 41)
    } catch (err) {
      console.error('Apartment transition failed', err)
      say('Не удалось открыть дверь. Попробуйте ещё раз.')
    } finally {
      drawing.root = previousRoot
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          $('doorFade').classList.remove('dark')
          setTimeout(() => {
            interior.crossing = false
            controls.enabled = !session.paused
          }, 300)
        }),
      )
    }
  }, 300)
}

function pose(d) {
  const t = d.p * d.p * (3 - 2 * d.p)
  if (d.slide) {
    const edge = d.Z + d.sign * t * d.travel
    const jamb = d.Z + d.sign * d.width
    d.pivot.position.z = edge + (d.sign * d.width) / 2
    // Only the exposed section can be touched or block the player.
    d.ax = d.bx = d.X
    d.az = Math.min(edge, jamb)
    d.bz = Math.max(edge, jamb)
    return
  }
  d.pivot.rotation.y = t * d.angle
  const offset = d.pivot.position.x
  d.ax = d.X + (d.vertical ? 0 : d.reverse ? -offset : offset)
  d.az = d.Z + (d.vertical ? offset : 0)
  const a = d.pivot.rotation.y - (d.vertical ? PI / 2 : d.reverse ? PI : 0)
  d.bx = d.ax + d.width * Math.cos(a)
  d.bz = d.az - d.width * Math.sin(a)
}

// The floor-plane collider follows the visible part of each leaf.
function hitsSlidingLeaf(d, X, Z) {
  const dx = Math.max(0, Math.abs(X - d.X) - 0.0215),
    dz = Z - clamp(Z, d.az, d.bz)
  return dx * dx + dz * dz < 0.233 ** 2
}

// The sofa is flush against this opening. Only the exposed corridor over
// its cushions is traversable. The rest of the footprint stays solid.
function inOpening(glass, Z) {
  const [left, right] = glass.panels
  return Z >= left.bz + 0.233 && Z <= right.az - 0.233
}

export function doorwayHeight(glass, X, Z) {
  if (!glass || !inOpening(glass, Z)) return 0
  const [back, front] = glass.threshold
  const rise = T.MathUtils.smoothstep(X, back - 0.35, back + 0.17)
  const seat = 1 - T.MathUtils.smoothstep(X, front - 0.21, front + 0.233)
  return rise * seat * (0.62 + 0.29 * (1 - T.MathUtils.smoothstep(X, back + 0.18, back + 0.74)))
}

function flatClear(X, Z) {
  const { glass, solid } = interior.flatWorld
  for (const bounds of solid) {
    if (bounds === glass?.threshold && inOpening(glass, Z)) continue
    const [a, b, c, d] = bounds
    if ((X - clamp(X, a, b)) ** 2 + (Z - clamp(Z, c, d)) ** 2 < 0.233 ** 2) return false
  }
  const bed = interior.flatWorld.studio?.bed
  if (bed && bed.edge > bed.base && bedBlocks(bed, X, Z, bed.edge)) return false
  for (const c of interior.flatWorld.curtains) {
    if (Math.abs(Z - c.Z) < 0.281 && c.parts.some((o) => Math.abs(X - o.hit.X) < o.hit.w / 2 + 0.237))
      return false
  }
  if (interior.flatWorld.windows.some((s) => s.t && obstructs(s, X, Z))) return false
  if (interior.flatWorld.studio?.panels.some((d) => blocksPanel(d, X, Z))) return false
  return !interior.flatWorld.leaves.some((d) =>
    d.slide ? hitsSlidingLeaf(d, X, Z) : nearEdge(X, Z, d.ax, d.az, d.bx, d.bz, 0.284),
  )
}

function toggleLeaf(d) {
  if (d.latched || d.latch?.rotation.z) return say('Заперто изнутри')
  if (
    (interior.distraction || interior.flatWorld.walk > 0) &&
    interior.flatWorld.num === 145 &&
    d.name === 'Кладовая'
  )
    return say('Бабушка идёт к телефону')
  if (d.name === 'Балкон' && !d.goal) {
    const pair = interior.flatWorld.curtains[0]
    if (pair.goal || pair.t) {
      pair.goal = 0
      pair.waitForDoor = null
      if (pair.t) {
        pair.openAfter = d
        return
      }
    }
  }
  if (d.slide) {
    const goal = 1 - d.goal
    for (const panel of interior.flatWorld.glass.panels) panel.goal = goal
    sound(175, 0.6, 0.062, 'triangle', goal ? 70 : 260)
    return
  }
  d.goal = 1 - d.goal
  sound(204, 0.42, 0.022, 'triangle', d.goal ? 384 : 122)
  sound(131, 0.31, 0.06, 'triangle', d.goal ? 269 : 64)
}

function rayBox(origin, dir, X, Y, Z, w, h, d) {
  let lo = 0,
    hi = 2.36
  function slab(v, s, t) {
    if (Math.abs(s) < 0.00001) return Math.abs(v) <= t
    const a = (-t - v) / s,
      b = (t - v) / s
    lo = Math.max(lo, Math.min(a, b))
    hi = Math.min(hi, Math.max(a, b))
    return hi >= lo
  }
  return slab(origin.x - X, dir.x, w / 2) &&
    slab(origin.y - Y, dir.y, h / 2) &&
    slab(origin.z - Z, dir.z, d / 2)
    ? lo
    : Infinity
}

function aimFlat() {
  const p = cam.position,
    v = cam.getWorldDirection(new V())
  let best = 2.36,
    title = ''
  session.action = null
  function choose(t, text, fn) {
    if (t >= best) return
    best = t
    session.action = fn
    title = typeof text === 'function' ? text() : text
  }
  for (const [a, b, c, d] of interior.flatWorld.walls) {
    best = Math.min(best, rayBox(p, v, (a + b) / 2, 1.42, (c + d) / 2, b - a, 2.84, d - c))
  }
  aimWindows(interior.flatWorld, p, v, rayBox, choose)
  for (const d of interior.flatWorld.leaves) {
    if (d.slide) {
      choose(
        rayBox(p, v, d.X, 1.36, (d.az + d.bz) / 2, 0.06, 2.72, Math.max(0.18, d.bz - d.az)),
        d.name + ' · ' + (d.goal ? 'Закрыть' : 'Открыть'),
        () => toggleLeaf(d),
      )
      continue
    }
    const ca = (d.bx - d.ax) / d.width,
      sa = (d.bz - d.az) / d.width
    const transform = (u, w, h) => new V(ca * u + sa * w, h, -sa * u + ca * w)
    let t = rayBox(
      transform(p.x - d.ax, p.z - d.az, p.y),
      transform(v.x, v.z, v.y),
      d.width / 2,
      1.12,
      0,
      d.width + 0.058,
      2.25,
      0.13,
    )

    if (d.latch && !d.p && !d.goal && p.x < d.X && Math.abs(p.z - d.Z) < 1.86) {
      const lockHit = rayBox(p, v, d.X - 0.095, 0.84, d.bz - 0.13, 0.12, 0.19, 0.19)
      choose(lockHit, d.latched ? 'Открыть замок' : 'Закрыть изнутри', () => {
        if (d.p || d.goal || playerState.x >= d.X) return
        d.latched = !d.latched
        sound(831, 0.093, 0.092, 'triangle', 158)
      })
    }
    choose(t, d.latched ? 'Заперто изнутри' : d.name + ' · ' + (d.goal ? 'Закрыть' : 'Открыть'), () =>
      toggleLeaf(d),
    )
  }
  const mirror = interior.flatWorld.mirror
  for (const d of mirror.doors) {
    const hit = rayBox(p, v, d.pivot.position.x, mirror.y, d.track, d.pitch, mirror.height, 0.032)
    choose(
      hit,
      'Шкаф-купе · ' + ['Левая', 'Средняя', 'Правая'][d.index] + ' · ' + (d.goal ? 'Закрыть' : 'Открыть'),
      () => {
        if (d.index === 1 && d.t === 0) d.dir = mirror.doors[2].goal ? -1 : 1
        d.goal = 1 - d.goal
        sound(176, 0.47, 0.051, 'triangle', 77)
      },
    )
  }
  for (const g of interior.flatWorld.targets)
    if (g.enabled()) choose(rayBox(p, v, g.X, g.Y, g.Z, g.w, g.h, g.d), g.title, g.fn)
  const studio = interior.flatWorld.studio
  if (studio) {
    const origin = new V(),
      dir = new V()
    for (const d of studio.panels) {
      if (Math.abs(p.x - d.a.x) > best + d.w + d.h || Math.abs(p.z - d.a.z) > best + d.w + d.h) continue
      origin.copy(p).applyMatrix4(d.inverse)
      dir.copy(v).transformDirection(d.inverse)
      const t = rayBox(origin, dir, (-d.hinge * d.w) / 2, d.drop ? d.h / 2 : 0, 0, d.w, d.h, 0.094)
      choose(t, d.name + ' · ' + (d.goal ? 'Закрыть' : 'Открыть'), () => operate(d))
    }
    studio.distance = best
  }
  // Keep a directly targeted washer or closet accessible beside the exit.
  if (!session.action && promptThreshold()) return true
  if (interior.resting?.to) {
    session.action = interior.resting.goal
      ? () => {
          const a = interior.resting
          a.goal = 0
          a.look = cam.rotation.y
          a.tilt = cam.rotation.x
          tone('steps', 151, 0.22, 0.044, 'triangle', 68)
        }
      : null
    title = session.action ? 'Встать' : ''
  } else if (interior.resting) {
    title = interior.resting.closet ? 'Выйти из шкафа' : 'Встать'
    session.action = () => {
      $('hud').classList.remove('hiding')
      playerState.x = interior.resting.x
      playerState.z = interior.resting.z
      cam.rotation.set(interior.resting.pitch, interior.resting.yaw, 0)
      interior.resting = null
      playerState.eye = 1.58
    }
  }
  $('aim').classList.toggle('focus', !!session.action)
  $('hint').style.top = '59%'
  $('hint').textContent = title ? (mobile ? '' : '[' + keyName(prefs.interact) + '] ') + title : ''
}

const grannyPath = [
  [14.005, 6.687],
  [14.064, 10.12],
  [11.047, 10.12],
  [6.77, 9.925],
]

function updateGranny(h, dt) {
  const distance = interior.distraction > 0 ? 1 : -1
  const door = h.leaves[2]
  if (interior.distraction || h.walk > 0.01) door.goal = 1
  h.walk = clamp(h.walk + distance * dt * phoneWalkRate, 0, 3)
  const i = Math.min(2, Math.floor(h.walk)),
    t = h.walk - i,
    [a, b] = grannyPath[i],
    [c, d] = grannyPath[i + 1]
  const g = h.granny,
    travel = h.walk > 0 && h.walk < 3
  g.position.set(a + (c - a) * t, 0, b + (d - b) * t)
  const heading = travel ? Math.atan2((c - a) * distance, (d - b) * distance) : h.walk ? PI : PI / 2
  const turn = heading - g.rotation.y
  g.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * 11))
  if (game.shake && !game.chase) {
    g.position.set(14.48, 0, 1.08)
    g.rotation.y = PI
  } else if (game.active && game.seconds < 90 && !travel && !interior.distraction && !game.shake) {
    g.position.set(2.43, 0, 2.64)
    g.rotation.y = -Math.PI / 2
  }
  g.visible = Math.hypot(g.position.x - playerState.x, g.position.z - playerState.z) > 0.385
  if (game.chase || game.decoy || game.away || game.patrol || game.stars === 4 || game.event?.type === 'hold')
    g.visible = false
  h.ringer.intensity = interior.distraction && travel && Math.sin(clock * 14) > 0 ? 2.5 : 0
  h.wrench.visible = !!game.shake && !game.chase
  const strike = h.wrench.visible ? Math.cos(((1.1 - game.shake) * PI) / 0.32) ** 2 : 0
  h.poseGranny(dt, clock, h.wrench.visible ? 0 : h.walk, distance, strike, h.wrench.visible)
  if (interior.flatWorld === h) {
    h.pendulum.rotation.z = 0.27 * Math.sin(clock * PI)
    const beat = Math.floor(clock)
    if (h.lastBeat !== beat) {
      const dist = Math.hypot(playerState.x - 1.235, playerState.z - 0.229)
      if (dist < 6.5) tone('ambient', beat % 2 ? 1340 : 973, 0.054, 0.048 * (1 - dist / 6.5), 'triangle', 460)
      h.lastBeat = beat
    }
  }
}

let tune = 0

function slideChairs(dt) {
  const chairs = interior.flatWorld?.studio?.chairs
  if (!chairs) return
  for (const c of chairs) {
    if (c.t === c.goal) continue
    const t = c.goal ? Math.min(1, c.t + dt * 2.7) : Math.max(0, c.t - dt * 2.7)
    const f = T.MathUtils.smoothstep(t, 0, 1)
    const x = c.X + c.dx * f,
      z = c.Z + c.dz * f
    if (
      Math.hypot(
        Math.max(0, Math.abs(playerState.x - x) - 0.24),
        Math.max(0, Math.abs(playerState.z - z) - 0.24),
      ) < 0.235
    ) {
      c.goal = 1
      continue
    }
    c.t = t
    c.hit.X += x - c.pivot.position.x
    c.hit.Z += z - c.pivot.position.z
    c.pivot.position.set(x, 0, z)
    c.bounds[0] = x - 0.24
    c.bounds[1] = x + 0.24
    c.bounds[2] = z - 0.24
    c.bounds[3] = z + 0.24
  }
}
function tickHome(dt, elapsed) {
  slideChairs(dt)
  advanceLocks(dt)
  const step = Math.min(elapsed, 0.5)
  if ((!network.live || network.host) && order?.time && order.shop !== WB) {
    order.time = Math.max(0, order.time - step)
    if (!order.time) {
      game.fast = false
      game.delivery = true
      if (!order.quiet) addNoise(24)
      const t = order.rope ? 'Заказ на балконе № 152' : 'Заказ у входной двери № 152'
      say(t, 4000)
      messages.push([!order.rope && playerState.peephole ? 'Глазок' : 'Курьер', t, 1])
      if (!order.quiet) {
        uiTone(838, 0.627, 0.17)
        setTimeout(() => uiTone(626, 0.83, 0.15), 327)
      }
    }
  }
  if ((!network.live || network.host) && interior.distraction) {
    const before = interior.distraction
    interior.distraction = Math.max(0, interior.distraction - step)
    const answered = 35 - 3 / phoneWalkRate
    if (interior.distraction > answered && Math.floor(before * 2) !== Math.floor(interior.distraction * 2))
      uiTone(930, 0.251, interior.flatWorld?.num === 145 ? 0.126 : 0.033, 'triangle', 822)
    if (before > answered && interior.distraction <= answered) {
      say('Бабушка у телефона')
      messages.push(['Кирилл', 'Слышно, как бабушка отвечает в прихожей.'])
    }
  }
  if (speakerOn && (bag.includes('speaker') || interior.flatWorld?.num === 152)) {
    tune -= step
    if (tune <= 0) {
      tune = 0.246
      tone(
        'ambient',
        [110, 165, 220, 165, 146, 220, 294, 220][Math.floor(clock * 4) % 8],
        0.245,
        0.09,
        'triangle',
      )
    }
  }
  const granny = homes.get(145)
  if (granny) updateGranny(granny, step)
  if (network.host)
    for (const home of homes.values()) {
      if (home === interior.flatWorld) continue
      for (const d of home.leaves)
        if (d.p !== d.goal) {
          d.p = d.goal
          pose(d)
        }
    }
  if (!interior.flatWorld) return
  playerState.reach = Math.max(0, playerState.reach - dt * 2.05)
  advanceFurnishings(interior.flatWorld, dt)
  // Both leaves share one animation and reverse together on obstruction.
  const glass = interior.flatWorld.glass
  const panels = glass?.panels
  const first = panels?.[0]
  if (first && first.goal !== first.p) {
    const prev = first.p,
      next = clamp(prev + Math.sign(first.goal - prev) * dt * 1.32, 0, 1)
    for (const panel of panels) {
      panel.p = next
      pose(panel)
    }
    // Reopen both leaves if someone is crossing the threshold.
    const [back, front, lo, hi] = glass.threshold
    const crossingSofa =
      playerState.x > back - 0.233 &&
      playerState.x < front + 0.233 &&
      playerState.z >= lo &&
      playerState.z <= hi
    if (
      next < prev &&
      ((crossingSofa && !inOpening(glass, playerState.z)) ||
        panels.some((d) => hitsSlidingLeaf(d, playerState.x, playerState.z)))
    ) {
      for (const panel of panels) {
        panel.p = prev
        panel.goal = 1
        pose(panel)
      }
      say('Проход занят', 1100)
    } else if (next === first.goal) sound(102, 0.12, 0.085, 'triangle', 44)
  }
  for (const d of interior.flatWorld.leaves) {
    if (d.slide || d.goal === d.p) continue
    const old = d.p
    d.p = clamp(d.p + Math.sign(d.goal - d.p) * dt * 1.93, 0, 1)
    pose(d)
    if (nearEdge(playerState.x, playerState.z, d.ax, d.az, d.bx, d.bz, 0.282)) {
      d.p = old
      pose(d)
      d.goal = 1 - d.goal
      say('Отойдите от двери на шаг', 1200)
    } else if (d.p === d.goal) sound(88, 0.176, 0.124, 'triangle', 44)
  }
}

// Each sliding track has its own plane. Project its actual corners from
// the reflected eye, so sliding a panel never stretches the image.
function apartmentReflections(h) {
  const view = cam.position,
    eye = reflectionCam
  const forward = cam.getWorldDirection(new V())
  const previous = r.getRenderTarget(),
    auto = r.shadowMap.autoUpdate
  const hidden = [arms, sparkles, ...h.reflections.map((m) => m.face)]
  const visible = hidden.map((o) => o.visible)
  let started = false
  try {
    for (const { face, rt, w, h: height } of h.reflections) {
      const centre = face.getWorldPosition(new V())
      const offset = view.clone().sub(centre)
      const dist = -offset.z
      if (dist < 0.04 || dist > 6 || offset.dot(forward) > (w + height) / 2) continue
      if (Math.abs(offset.x) > w / 2 + dist * 2.5) continue
      if (!started) {
        started = true
        hidden.forEach((o) => (o.visible = false))
        mirrorPlayer(true)
        r.shadowMap.autoUpdate = false
      }
      eye.position.set(view.x, view.y, centre.z + dist)
      eye.rotation.set(0, 0, 0)
      const near = dist + 0.005,
        k = near / dist
      eye.projectionMatrix.makePerspective(
        (-offset.x - w / 2) * k,
        (-offset.x + w / 2) * k,
        (-offset.y + height / 2) * k,
        (-offset.y - height / 2) * k,
        near,
        40,
      )
      eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert()
      r.setRenderTarget(rt)
      r.clear()
      r.render(h.scene, eye)
    }
  } finally {
    if (started) {
      mirrorPlayer(false)
      hidden.forEach((o, i) => (o.visible = visible[i]))
      r.shadowMap.autoUpdate = auto
      r.setRenderTarget(previous)
    }
  }
}

// A low-resolution linear render supplies the diffused image on the panes.
function glassView(h) {
  const g = h.glass,
    dir = cam.getWorldDirection(new V())
  if (
    playerState.x > 11.85 ||
    playerState.z > 9.1 ||
    (playerState.x < 3.25 && playerState.z > 6.3) ||
    interior.resting?.closet
  )
    return
  if ((playerState.z > 6.5 && dir.z > 0.85) || (playerState.z < 0 && dir.z < -0.83)) return
  // The blurred texture can be reused between frames when the eye is still.
  const still = g.eye?.distanceToSquared(cam.position) < 0.00016 && g.dir.dot(dir) > 0.99998
  const interval = still ? 0.125 : [0.095, 0.065, 0.033, 0.016][tier]
  if (g.last >= 0 && clock - g.last < interval) return
  if (playerState.x > 5.9 && (playerState.x - 5.9) * dir.x > 1.1 && Math.abs(dir.x) > 0.87) return
  // Skip the second scene pass when both frosted surfaces lie behind the eye.
  const behind = (x, z) =>
    (x - cam.position.x) * dir.x +
      (z - cam.position.z) * dir.z +
      (dir.y > 0 ? 2.84 - cam.position.y : -cam.position.y) * dir.y <
    -0.12
  if (behind(0.6, 0.39) && behind(0.6, 1.93) && behind(5.9, 2.51) && behind(5.9, 6.19)) return
  const height = [48, 64, 86, 112][tier],
    width = Math.max(24, Math.round(height * cam.aspect))
  if (g.rt.width !== width || g.rt.height !== height) g.rt.setSize(width, height)
  const prev = r.getRenderTarget(),
    auto = r.shadowMap.autoUpdate,
    visible = arms.visible
  g.satin.visible = false
  for (const d of g.panels) d.pivot.visible = false
  arms.visible = false
  r.shadowMap.autoUpdate = false
  try {
    r.setRenderTarget(g.rt)
    r.clear()
    r.render(h.scene, cam)
    ;(g.eye ??= new V()).copy(cam.position)
    ;(g.dir ??= new V()).copy(dir)
    g.last = clock
  } finally {
    r.setRenderTarget(prev)
    arms.visible = visible
    r.shadowMap.autoUpdate = auto
    g.satin.visible = true
    for (const d of g.panels) d.pivot.visible = true
  }
}

function renderFlat(dt) {
  const h = interior.flatWorld,
    old = h.num === 145
  h.street.update(cam, clock, tier)
  h.dust.position.set(
    0.103 * Math.sin(0.53 * clock),
    0.105 * Math.sin(clock * 0.31),
    0.067 * Math.cos(0.43 * clock),
  )
  h.dust.material.opacity = 0.224 - 0.06 * h.curtains.reduce((sum, c) => sum + c.t, 0)

  const zones = h.zones
  const deepBedroom = playerState.x > 11.85 && playerState.z < 8.7,
    deepLiving = playerState.x > 5.9 && playerState.x < 11.85 && playerState.z < 8.7
  const deepKitchen = playerState.x < 5.9 && playerState.z < 6.3,
    deepBath = playerState.x < 3.25 && playerState.z > 6.3
  const outdoors = playerState.z < 0
  zones.living.visible = !deepBedroom
  zones.kitchen.visible = !deepBedroom && !deepBath
  zones.bedroom.visible = !deepLiving && !deepKitchen && !deepBath && !outdoors
  zones.bath.visible = !deepBedroom && !deepLiving && !deepKitchen
  zones.balcony.visible = playerState.x <= 11.85 && !deepBath
  for (const s of h.windows) {
    const visible = zones[s.room].visible
    s.pivot.visible = visible && !(outdoors && s.room === 'kitchen')
  }
  beam.intensity = playerState.torch ? 27 : 0
  // Maintain a constant shader light count on each tier. Keep only the closest
  // fixtures active on phones, including both kitchen and corridor near a door.
  const limit = [3, 5, 8, 12][tier]
  for (const light of h.lights)
    light.userData.distance =
      (light.intensity < 0.01 ? 400 : 0) +
      (light.position.x - playerState.x) ** 2 +
      (light.position.z - playerState.z) ** 2 +
      (light === h.ringer && !interior.distraction ? 200 : 0)
  h.lights.sort((a, b) => a.userData.distance - b.userData.distance)
  h.lights.forEach((light, i) => (light.visible = i < limit))
  if (h.studio) {
    const s = h.studio
    studioFrame(s, session.paused ? 0 : dt)
    s.deskLight.intensity = T.MathUtils.damp(s.deskLight.intensity, s.lamp ? 1.21 : 0, 12, dt)
    s.deskBulb.material.color.set(0xffeba1).multiplyScalar(0.1 + s.deskLight.intensity * 1.6)
  }
  if (interior.resting && (!interior.resting.to || interior.resting.t > 0.44)) arms.visible = false
  sparkles.visible = playerState.torch && tier > 0
  if (old) {
    const k = interior.crtOn ? 1.13 + 0.19 * Math.sin(clock * 74) + 0.077 * Math.sin(clock * 41) : 0
    h.staticLight.intensity = k * 3.35
    h.screen.color.set(0xaccfff).multiplyScalar(k)
    if (!session.paused) h.screen.map.offset.set((clock * 3.183) % 1, (clock * 5.339) % 1)
  } else {
    for (const piece of h.audioSet) piece.visible = !game.wardrobe
    h.speaker.visible = speakerPlaced && !game.wardrobe
    h.screen.color.set(interior.tvOn ? 0xffffff : 0x11151c)
    if (h.screen.map !== (interior.consoleOn ? h.tvImage : null)) {
      h.screen.map = interior.consoleOn ? h.tvImage : null
      h.screen.needsUpdate = true
    }
    h.led.color.set(interior.consoleOn ? 0x83ceff : 0x152940)
    h.soundbarLED.color.set(interior.tvOn ? 0x82d6ff : 0x46525b)
    h.packet.visible = order?.time === 0 && order.shop !== WB
    if (h.packet.visible) h.packet.position.set(order.rope ? 9.897 : 4.547, 0, order.rope ? -1.916 : 12.011)
  }
  if (h.glass) glassView(h)
  if (tier >= 2 && !interior.resting?.closet) apartmentReflections(h)
  if (audio) {
    hum.gain.value = session.paused ? 0 : old && interior.crtOn ? 0.039 : 0.009
    wind.gain.setTargetAtTime(
      session.paused ? 0 : (playerState.z < 0 ? 0.069 : 0.009) + 0.065 * (h.vent || 0),
      audio.currentTime,
      0.14,
    )
    audioNodes.motor.gain.value = 0
  }
  $('place').hidden = false
  const location =
    playerState.z < 0
      ? 'Балкон'
      : playerState.x > 11.85
        ? old
          ? 'Кладовая'
          : 'Детская'
        : playerState.x < 3.25 && playerState.z > 6.3
          ? playerState.z > 9.6
            ? 'Туалет'
            : 'Ванная'
          : playerState.x < 5.9 && playerState.z < 6.3
            ? 'Кухня'
            : playerState.x > 5.9 && playerState.z < 8.7
              ? 'Гостиная'
              : 'Прихожая'
  $('place').textContent = 'Кв. ' + h.num + '  /  ' + location
  if (!session.paused && !interior.crossing) aimFlat()
  if (outage()) for (const l of h.lights) l.visible = false
  if (high) comp.render()
  else r.render(h.scene, cam)
}

export {
  threshold,
  promptThreshold,
  restFrame,
  leaveFlat,
  transition,
  flatClear,
  aimFlat,
  tickHome,
  renderFlat,
}
