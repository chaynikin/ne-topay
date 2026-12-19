import { surfaceSlot } from './assets.js'
import { goal } from './pitch.js'
import { room as network } from './coop.js'
import { callLift } from './sync.js'
import { game, outage, minute } from './campaign.js'
import { phoneReflection } from './phone.js'
import { presets, $, PI, V, clamp, rand, roundedPath, auto, buses, prefs } from './config.js'
import { drawing, session, playerState, audioNodes, mapState, interior } from './state.js'
import {
  scene,
  cam,
  r,
  comp,
  tier,
  audio,
  sound,
  skyDome,
  moon,
  flecks,
  beam,
  dust,
  motes,
  beamDust,
  sparkles,
} from './main.js'
import { arms, local, hitsLeaf } from './player.js'
import { T } from './vendor/three.js'

let white,
  steel,
  brown,
  black,
  red,
  mats,
  flat,
  lamp,
  ruby,
  green,
  metal,
  cube,
  tube,
  ball,
  boxes,
  shadow,
  hallDoors,
  motions,
  panelButtons,
  lobbyLeaves,
  front,
  bayMin,
  bayMax,
  endWall,
  streetWall,
  lobbyBack,
  farWall,
  sideWall,
  vestibule,
  pivotX,
  jambX,
  leafWidth,
  outerX,
  radius,
  liftZ,
  liftScale,
  windowZ,
  hopperX,
  hopperZ,
  lastKnock,
  blackVoid,
  leak,
  floors,
  bells,
  chutes,
  doors,
  profiles,
  rings,
  brass,
  coolBulb,
  oldBulb,
  personal,
  sash,
  stairGlass,
  sashWidth,
  sashBottom,
  sashTop,
  stairCore,
  cabin,
  cars,
  mirrors,
  reflectionCam,
  carDoors,
  carLight,
  variation,
  textures,
  zinc,
  clearPane,
  motorGlass,
  rooms,
  softened,
  yard,
  blocks,
  entrances,
  portals,
  concrete,
  pale,
  graphite,
  limeBrick,
  redBrick,
  leafCloud,
  sprig,
  bark25,
  bole,
  limb,
  carPaint,
  carTrim,
  tyre,
  frontLens,
  tailLens,
  lowBeam,
  tailOn,
  lacquers,
  plates,
  plateGeo,
  carShade,
  shadeGeo,
  fleet,
  distanceMeshes,
  vehicleBatches,
  parkedCount,
  breeze,
  mistMat,
  shaftGeo,
  floating,
  poles,
  terrace,
  loft,
  stairsStart,
  stairsEnd,
  gates,
  fixtures,
  spit,
  arcade,
  ivory,
  fluorescent,
  carton,
  engineRed,
  blueLens,
  radar,
  ink,
  mapBuildings,
  mapGround,
  mapExtent,
  stops,
  stadiumPoint,
  campusGates,
  terrainMaps,
  route,
  sectors,
  solids,
  lanes,
  movingBodies,
  azure,
  transitWhite,
  trimBus,
  passengerGlass,
  busStrip,
  routeBoards,
  safetyBus,
  rollingWheel,
  roadPool,
  suspended,
  glints,
  sources,
  qualityExtras,
  foliageCounts,
  detailRanges

function canvas(w, h, draw) {
  let a = document.createElement('canvas')
  a.width = w
  a.height = h
  draw(a.getContext('2d'), w, h)
  let t = new T.CanvasTexture(a)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}

function surface(kind, color, size) {
  const painted = kind === 'brick' && (color === '#E2C265' || color === '#4A4E54')
  // Painted masonry uses a height map only, with constant diffuse paint.
  let t = canvas(768, 768, (c, w) => {
    c.fillStyle = color
    c.fillRect(0, 0, w, w)
    if (kind === 'brick' || kind === 'tile') {
      let h = kind === 'tile' ? 192 : 48,
        b = kind === 'tile' ? 192 : 144 + 9.6
      for (let j = 0; j < w / h; j++)
        for (let i = -1; i < 6; i++) {
          let x = b * (i + (j % 2) / 2),
            y = h * j
          if (painted) {
            const height = 175 + Math.floor(rand() * 5)
            c.fillStyle = '#777'
            c.fillRect(x, y, b, h)
            for (let k = 1; k <= 3; k++) {
              const v = height - (3 - k) * 17
              c.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')'
              c.beginPath()
              roundedPath(c, x + k, y + k, b - 2 * k, h - 2 * k, 3)
              c.fill()
            }
            continue
          }
          c.fillStyle = kind === 'tile' ? '#292729' : '#80735f'
          c.fillRect(x, y, b, h)
          c.fillStyle = '#e8ddc5'
          c.beginPath()
          roundedPath(c, x + 2, y + 2, b - 3, h - 3, 4)
          c.fill()
          c.fillStyle = color
          c.beginPath()
          roundedPath(c, x + 2, y + 5, b - 4, h - 7, 4)
          c.fill()
          c.fillStyle = 'rgba(20,12,7,' + rand() * 0.14 + ')'
          c.fill()
        }
    }
    if (painted) c.globalAlpha = 0.35
    for (let i = 0; i < 2500; i++) {
      let x = rand() * w,
        y = rand() * w,
        s = rand() * 38
      c.fillStyle = 'rgba(28,19,10,' + rand() * 0.042 + ')'
      c.fillRect(x, y, s, s * rand())
    }
    for (let i = 0; i < 26000; i++) {
      c.fillStyle = rand() < 0.5 ? '#20150842' : '#ffecca52'
      c.fillRect(rand() * w, rand() * w, rand() * 3, rand() * 2)
    }
    // Scaled paint flakes, branching fractures and worn patches.
    if (kind === 'brick' || kind === 'steel')
      for (let i = 0; i < 67; i++) {
        let X = rand() * 768,
          Y = rand() * 768
        for (let j = 0; j < 8; j++) {
          let a = X + rand() * 22,
            b = Y + rand() * 13,
            s = rand() ** 3 * 6 + 0.38
          c.fillStyle = '#fff1c657'
          c.fillRect(a, b + 1, s, s * 0.72)
          c.fillStyle = kind === 'brick' ? '#64473a82' : '#51250e91'
          c.fillRect(a, b, s, s * 0.74)
        }
      }
    if (kind === 'tile' || kind === 'stone' || kind === 'wet') {
      for (let j = 0; j < 5; j++) {
        let X = rand() * 723,
          Y = rand() * 715
        c.beginPath()
        c.moveTo(X, Y)
        for (let i = 0; i < 18; i++) {
          X += rand() * 14 - 4
          Y += rand() * 12 - 4
          c.lineTo(X, Y)
          if (i % 6 === 3) {
            c.lineTo(X - 11, Y + 12)
            c.moveTo(X, Y)
          }
        }
        c.lineWidth = 1.3
        c.strokeStyle = '#1d140f91'
        c.stroke()
      }
      for (let i = 0; i < 410; i++) {
        let X = rand() * 768,
          Y = rand() * 768
        c.fillStyle = '#ded3b42e'
        c.fillRect(X, Y, rand() * 21, rand() * 1.8)
      }
    }

    let a = c.getImageData(0, 0, w, w)
    for (let i = 0; i < a.data.length; i += 4) {
      let v = (rand() - 0.5) * (painted ? 8 : kind === 'brick' ? 19 : 43)
      for (let k = 0; k < 3; k++) a.data[i + k] += v
    }
    c.putImageData(a, 0, 0)
  })
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.repeat.set(1 / size, 1 / size)
  let b = t.clone()
  b.colorSpace = T.NoColorSpace
  if (painted) {
    const wallPaint = color === '#E2C265'
    const paint = new T.MeshStandardMaterial({
      color,
      bumpMap: b,
      bumpScale: 0.62,
      roughness: wallPaint ? 0.82 : 0.88,
    })
    // Attenuate only the specular reflection of the yellow paint.
    if (wallPaint)
      paint.onBeforeCompile = (shader) => {
        const lighting = '#include <lights_physical_fragment>'
        shader.fragmentShader = shader.fragmentShader.replace(
          lighting,
          lighting + '\nmaterial.specularColor *= 0.32;',
        )
      }
    return paint
  }
  return new T.MeshStandardMaterial({
    map: t,
    bumpMap: b,
    bumpScale: kind === 'brick' ? 0.85 : 0.32,
    roughnessMap: kind === 'steel' ? null : b,
    roughness: kind === 'steel' ? 0.68 : 1.24,
  })
}

function tint(m, col) {
  let a = m.clone()
  a.color.set(col)
  return a
}

function group(x = 0, y = 0, z = 0, a = 0) {
  let o = new T.Group()
  drawing.root.add(o)
  o.position.set(x, y, z)
  o.rotation.y = a
  return o
}

function at(x, y, z, a, fn) {
  let p = drawing.root
  drawing.root = group(x, y, z, a)
  fn()
  drawing.root = p
}

function obj(g, m, x, y, z) {
  let o = new T.Mesh(
    g,
    m.isMaterial ? m : (mats[m] ??= new T.MeshStandardMaterial({ color: m, roughness: 0.72 })),
  )
  if (!m.isMaterial) o.userData.paint = true
  o.position.set(x, y, z)
  drawing.root.add(o)
  o.receiveShadow = true
  return o
}

function box(x, y, z, w, h, d, m) {
  let g = cube
  if (m.bumpMap) {
    let key = [w, h, d].join()
    if (!boxes[key]) {
      g = cube.clone()
      let u = g.attributes.uv
      for (let i = 0; i < 24; i++)
        u.setXY(i, u.getX(i) * (i < 8 ? d : w), u.getY(i) * (i >= 8 && i < 16 ? d : h))
      boxes[key] = g
    }
    g = boxes[key]
  }
  let o = obj(g, m, x, y, z)
  o.scale.set(w, h, d)
  return o
}

function oval(x, y, z, a, b, c, m) {
  let o = obj(ball, m, x, y, z)
  o.scale.set(a, b, c)
  return o
}

function bar(x, y, z, X, Y, Z, s, m) {
  let v = new V(X - x, Y - y, Z - z),
    o = obj(tube, m, (x + X) / 2, (y + Y) / 2, (z + Z) / 2)
  o.scale.set(s, v.length(), s)
  o.quaternion.setFromUnitVectors(new V(0, 1, 0), v.normalize())
  return o
}

const instancePaint = new T.MeshStandardMaterial({ roughness: 0.72 })

// Shared primitives stay instanced. Fold the remaining static UV-sized
// boxes into a single indexed buffer per finish within this culling cell.
function mergeShell(g, bins, inv) {
  const finishes = new Map()
  for (const [key, list] of Object.entries(bins)) {
    const o = list[0]
    if (
      list.length > 32 ||
      !o.geometry.index ||
      o.geometry.attributes.position.count !== 24 ||
      !o.material.bumpMap
    )
      continue
    if (!finishes.has(o.material)) finishes.set(o.material, [])
    finishes.get(o.material).push(key)
  }
  const matrix = new T.Matrix4()
  for (const [material, keys] of finishes) {
    if (keys.length < 2) continue
    const parts = keys.flatMap((key) => bins[key])
    for (const key of keys) delete bins[key]
    const data = parts.map((o) =>
      o.geometry.clone().applyMatrix4(matrix.multiplyMatrices(inv, o.matrixWorld)),
    )
    const merged = new T.Mesh(T.mergeGeometries(data), material)
    merged.receiveShadow = true
    merged.castShadow = true
    merged.userData.move = true
    for (const part of parts) part.removeFromParent()
    g.add(merged)
  }
}

function batch(g) {
  g.updateWorldMatrix(true, true)
  let inv = g.matrixWorld.clone().invert(),
    bins = {}
  g.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.userData.move) return
    if (o.material.transparent && o.material !== passengerGlass && !o.material.userData.spot) return
    const paint = o.userData.paint && (g === yard || g === arcade || g.parent === yard)
    // Separate small fittings so Ultra-Low can still cull them independently.
    const small = paint && g.parent === yard && Math.max(o.scale.x, o.scale.y, o.scale.z) < 1.6
    const key = o.geometry.id + (small ? '-detail' : '') + '-' + (paint ? 'paint' : o.material.id)
    ;(bins[key] ??= []).push(o)
  })
  if (g === yard || g === arcade || g.parent === yard) mergeShell(g, bins, inv)
  const matrix = new T.Matrix4()
  for (let [key, a] of Object.entries(bins)) {
    if (a.length < 2) continue
    let mesh = new T.InstancedMesh(
      a[0].geometry,
      key.endsWith('-paint') ? instancePaint : a[0].material,
      a.length,
    )
    mesh.receiveShadow = true
    mesh.castShadow = !mesh.material.transparent && (g === yard || g.parent === yard)
    a.forEach((o, i) => {
      if (mesh.material === instancePaint) mesh.setColorAt(i, o.material.color)
      mesh.setMatrixAt(i, matrix.multiplyMatrices(inv, o.matrixWorld))
      o.removeFromParent()
    })
    g.add(mesh)
  }
}

// Only immutable finishes are shared. Switches, animated lights and
// character shadows retain independent material state.
const labels = new Map(),
  spotMaterials = new Map(),
  glows = new Map()
const unitPlane = new T.PlaneGeometry(1, 1)
function label(str, x, y, z, w, h, fg = '#f2e5ca', bg = '', lit = false) {
  const key = [str, w, h, fg, bg, lit].join('|')
  if (labels.has(key)) {
    const [geometry, material] = labels.get(key)
    return obj(geometry, material, x, y, z)
  }
  let t = canvas(512, Math.max(64, Math.round((512 * h) / w)), (c, W, H) => {
    if (bg) {
      c.fillStyle = bg
      c.fillRect(0, 0, W, H)
    }
    c.fillStyle = fg
    c.font = 'bold ' + H * 0.76 + 'px Tsap-Tsarap, sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(str, W / 2, H * 0.54, W * 0.94)
  })
  let m = lit
    ? new T.MeshBasicMaterial({ map: t, color: new T.Color(2, 2, 2) })
    : new T.MeshStandardMaterial({ map: t })
  m.alphaTest = 0.45
  const geometry = new T.PlaneGeometry(w, h)
  labels.set(key, [geometry, m])
  return obj(geometry, m, x, y, z)
}

function point(x, y, z, color, v, d) {
  let l = new T.PointLight(color, v, d, 1.65)
  l.position.set(x, y, z)
  drawing.root.add(l)
  return l
}

function spot(x, y, z, w, h, col = 0, opacity = 0.8, vertical = false) {
  const key = col + '/' + opacity
  if (!spotMaterials.has(key)) {
    const material = new T.MeshBasicMaterial({
      map: shadow,
      color: col,
      transparent: true,
      depthWrite: false,
      opacity,
      blending: col ? T.AdditiveBlending : T.NormalBlending,
    })
    material.userData.spot = true
    spotMaterials.set(key, material)
  }
  const o = obj(unitPlane, spotMaterials.get(key), x, y, z)
  o.scale.set(w, h, 1)
  if (!vertical) o.rotation.x = -PI / 2
  return o
}

function halo(x, y, z, s, col) {
  if (!glows.has(col))
    glows.set(
      col,
      new T.SpriteMaterial({
        map: shadow,
        color: col,
        blending: T.AdditiveBlending,
        transparent: true,
        opacity: 0.38,
        depthWrite: false,
      }),
    )
  const o = new T.Sprite(glows.get(col))
  drawing.root.add(o)
  o.position.set(x, y, z)
  o.scale.set(s, s, 1)
}

function dynamic(g) {
  g.traverse((a) => (a.userData.move = true))
}

function knock(danger = false) {
  if (!audio || audio.currentTime - lastKnock < 0.6) return
  lastKnock = audio.currentTime
  for (const delay of [0, 0.165, 0.385]) {
    const t = lastKnock + delay
    // A short impact excites a hollow panel and a weaker metal resonance.
    for (const [hz, level, decay] of [
      [116, 0.33, 0.2],
      [209, 0.16, 0.128],
      [573, 0.044, 0.101],
      [1270, 0.05, 0.02],
    ]) {
      const osc = audio.createOscillator(),
        env = audio.createGain()
      const pitch = hz * (1 + delay * 0.063)
      osc.frequency.setValueAtTime(pitch * 1.22, t)
      osc.frequency.exponentialRampToValueAtTime(pitch, t + 0.017)
      env.gain.setValueAtTime(0, t)
      env.gain.linearRampToValueAtTime(level, t + 0.002)
      env.gain.exponentialRampToValueAtTime(0.0001, t + decay)
      osc.connect(env).connect(danger ? buses.danger : buses.doors)
      osc.start(t)
      osc.stop(t + decay + 0.01)
    }
  }
}

function sliders(depth) {
  return [-1, 1].map((s) => {
    let keep = drawing.root
    drawing.root = group(0.31 * s, 0, depth)
    box(0, 1.078, 0, 0.618, 2.156, 0.07, steel)
    box(-s * 0.303, 1.078, 0, 0.012, 2.156, 0.088, black)
    for (let side of [-1, 1]) {
      box(-0.293 * s, 1.078, 0.039 * side, 0.019, 2.153, 0.008, black)
      box(0, 0.142, 0.039 * side, 0.6, 0.19, 0.008, metal)
    }
    dynamic(drawing.root)
    let leaf = drawing.root
    drawing.root = keep
    return leaf
  })
}

function swing(g, axis, target, duration = 0.78) {
  motions.set(g, { axis, from: g.rotation[axis], target, duration, t: 0 })
  g.userData.open = !!target
  sound(236, 0.09, 0.14, 'triangle', 61)
  sound(target ? 133 : 242, duration, 0.034, 'sawtooth', target ? 267 : 89)
}

function animateDoors(dt) {
  for (let [g, a] of motions) {
    const t = Math.min(1, a.t + dt / a.duration)
    const angle = T.MathUtils.lerp(a.from, a.target, t * t * (3 - 2 * t))
    if (a.axis === 'y' && !playerState.shop && (playerState.out || playerState.landing === 1)) {
      const inside = lobbyLeaves.includes(g),
        i = (inside ? lobbyLeaves : doors).indexOf(g)
      if (i >= 0 && hitsLeaf(playerState.x, playerState.z, i, inside, angle)) continue
    }
    a.t = t
    g.rotation[a.axis] = angle
    if (a.t === 1) {
      motions.delete(g)
      sound(98, 0.17, 0.15, 'triangle', 41)
    }
  }
}

function mould(x, y, z, w, h, r, d, m) {
  const key = [w, h, r, d].join('/')
  if (!profiles.has(key)) {
    let v = [],
      uv = [],
      indices = [],
      path = [
        [0, 0],
        [0, 0.38],
        [0.18, 0.87],
        [0.29, 1],
        [0.73, 1],
        [0.88, 0.68],
        [1, 0.35],
        [1, 0],
      ]
    for (let j = 0; j < path.length; j++) {
      let [u, k] = path[j],
        W = w / 2 - u * r,
        H = h / 2 - u * r
      for (let [a, b] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        v.push(a * W, b * H, d * k)
        uv.push(a * W, b * H)
      }
      if (j)
        for (let i = 0; i < 4; i++) {
          let a = (j - 1) * 4 + i,
            b = (j - 1) * 4 + ((i + 1) % 4)
          indices.push(a, b, b + 4, a, b + 4, a + 4)
        }
    }
    let shape = new T.BufferGeometry()
    shape.setIndex(indices)
    shape.setAttribute('position', new T.Float32BufferAttribute(v, 3))
    shape.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    shape.computeVertexNormals()
    profiles.set(key, shape)
  }
  return obj(profiles.get(key), m, x, y, z)
}

function rim(x, y, z, r, d, m) {
  let k = r + '/' + d
  if (!rings.has(k)) rings.set(k, new T.TorusGeometry(r, d, 6, 24))
  return obj(rings.get(k), m, x, y, z)
}

function disc(x, y, z, r, depth, m) {
  return bar(x, y, z - depth / 2, x, y, z + depth / 2, r, m)
}

// Shared by the landing and the isolated entrance hall.
export const keyCylinders = []
export const entranceHandles = []
export function door(n, x, z, a, indoor = false) {
  at(x, 0, z, a, () => {
    let m = n % 2 ? brown : black
    box(0, 1.09, 0, 1.18, 2.18, 0.115, blackVoid)
    for (let i of [-1, 1]) {
      box(i * 0.55, 1.08, 0.084, 0.1, 2.16, 0.127, m)
      box(i * 0.51, 1.057, 0.128, 0.024, 2.114, 0.034, black)
    }
    box(0, 2.145, 0.085, 1.19, 0.107, 0.122, m)
    mould(0, 1.104, 0.14, 1.197, 2.2, 0.049, 0.026, m)
    box(0, 0.016, 0.147, 1.051, 0.031, 0.196, metal)
    for (let j = 0; j < 4; j++) box(0, 0.034, 0.128 + j * 0.029, 1.02, 0.005, 0.011, black)
    for (let h of [0.235, 1.052, 1.887]) {
      bar(-0.499, h - 0.087, 0.157, -0.499, h + 0.087, 0.157, 0.019, metal)
      for (let off of [-0.074, 0, 0.074])
        bar(-0.499, h + off - 0.007, 0.157, -0.499, h + off + 0.007, 0.157, 0.022, black)
    }
    box(0, 1.062, 0.089, 0.987, 2.055, 0.063, m)
    mould(0, 1.06, 0.119, 0.96, 2.02, 0.032, 0.016, m)
    for (let i of [-1, 1])
      for (let [j, h] of [
        [0.31, 0.344],
        [1.008, 0.89],
        [1.786, 0.348],
      ]) {
        let X = i * 0.196
        mould(X, j, 0.119, 0.352, h, 0.046, 0.032, m)
        mould(X, j, 0.12, 0.275, h - 0.076, 0.017, 0.014, black)
        box(X, j, 0.122, 0.235, h - 0.119, 0.012, m)
      }
    disc(0, 1.53, 0.144, 0.029, 0.052, brass)
    rim(0, 1.53, 0.169, 0.022, 0.006, metal)
    disc(0, 1.53, 0.172, 0.015, 0.009, blackVoid)
    box(0.412, 1.019, 0.13, 0.084, 0.334, 0.02, black)
    mould(0.412, 1.019, 0.14, 0.082, 0.33, 0.009, 0.009, metal)
    for (let h of [0.934, 1.124]) {
      disc(0.412, h, 0.152, 0.031, 0.033, metal)
      disc(0.412, h, 0.176, 0.021, 0.023, brass)
      if (n !== 152) box(0.412, h, 0.189, 0.005, 0.023, 0.004, blackVoid)
      else
        at(0.412, h, 0.189, 0, () => {
          const rotor = drawing.root
          box(0, 0, 0, 0.005, 0.023, 0.004, blackVoid)
          at(0, 0, 0, 0, () => {
            const key = drawing.root
            bar(0, 0, -0.013, 0, 0, 0.071, 0.006, metal)
            rim(0, 0, 0.096, 0.026, 0.006, brass).scale.x = 0.63
            box(0, -0.009, 0.034, 0.008, 0.015, 0.029, brass)
            key.visible = false
            keyCylinders.push({ indoor, rotor, key })
          })
          dynamic(rotor)
        })
    }
    disc(0.412, 1.022, 0.159, 0.032, 0.036, brass)
    disc(0.412, 1.022, 0.202, 0.017, 0.074, metal)
    at(0.412, 1.022, 0.239, 0, () => {
      bar(0, 0, 0, -0.164, 0, 0, 0.018, brass)
      oval(-0.164, 0, 0, 0.019, 0.018, 0.018, brass)
      if (n === 152) {
        dynamic(drawing.root)
        entranceHandles.push(drawing.root)
      }
    })
    box(0, 0.009, 0.38, 0.94, 0.016, 0.56, brown)
    for (let i = -4; i <= 4; i++) box(i * 0.099, 0.019, 0.38, 0.012, 0.008, 0.51, black)
    spot(0, 0.022, 0.23, 2, 1)
    if (n === 145 && !indoor) {
      let before = drawing.root
      drawing.root = leak = group()
      box(-0.214, 0.049, 0.176, 0.543, 0.012, 0.025, ruby)
      spot(-0.21, 0.038, 0.29, 1.32, 1.8, 0xff1704)
      box(0.276, 0.049, 0.176, 0.412, 0.012, 0.025, green)
      spot(0.32, 0.039, 0.341, 0.893, 1.72, 0x12ff78, 0.84)
      drawing.root.children.forEach((c) => (c.userData.move = true))
      drawing.root = before
    }
  })
}

function bike() {
  at(0.92, 0, -3.32, PI / 2, () => {
    const paint = 0xc72417,
      tyre = 0x181618
    spot(0, 0.012, 0, 2.2, 0.56)
    for (let x of [-0.52, 0.52]) {
      for (let [s, d, m] of [
        [0.305, 0.038, tyre],
        [0.265, 0.016, metal],
        [0.244, 0.005, black],
      ])
        obj(new T.TorusGeometry(s, d, 8, 40), m, x, 0.345, 0)
      for (let i = 0; i < 20; i++)
        bar(
          x,
          0.345,
          0,
          x + 0.26 * Math.cos((i * PI) / 10),
          0.345 + 0.26 * Math.sin((i * PI) / 10),
          0.01,
          0.003,
          metal,
        )
      bar(x, 0.345, -0.06, x, 0.345, 0.06, 0.032, black)
    }
    for (let z of [-0.046, 0.046]) {
      bar(-0.52, 0.345, z, -0.17, 0.775, z, 0.017, paint)
      bar(-0.52, 0.345, z, 0, 0.32, z, 0.017, paint)
      bar(0.52, 0.345, z, 0.36, 0.75, z, 0.021, metal)
    }
    bar(0, 0.32, 0, -0.21, 0.867, 0, 0.031, paint)
    bar(0, 0.32, 0, 0.395, 0.68, 0, 0.04, paint)
    bar(-0.16, 0.71, 0, 0.36, 0.77, 0, 0.025, paint)
    bar(0.405, 0.662, 0, 0.29, 0.986, 0, 0.028, paint)
    bar(0.29, 0.986, 0, 0.29, 1.08, 0, 0.021, metal)
    oval(-0.22, 0.906, 0, 0.17, 0.052, 0.1, tyre)
    bar(0.29, 1.08, -0.3, 0.29, 1.08, 0.3, 0.017, metal)
    for (let z of [-0.31, 0.31]) {
      bar(0.29, 1.08, z, 0.29, 1.08, z * 0.56, 0.027, tyre)
      bar(0, 0.32, z / 4, 0.1, 0.21, z / 4, 0.014, metal)
      box(0.1, 0.21, z * 0.4, 0.09, 0.026, 0.1, tyre)
    }
    obj(new T.TorusGeometry(0.109, 0.011, 6, 28), metal, 0, 0.32, 0.06)
    for (let y of [0.24, 0.35]) bar(-0.52, 0.345, 0.061, 0, y, 0.061, 0.006, black)
  })
  at(-0.96, 0, -4.2, PI / 2, () => {
    box(0, 0.096, 0, 0.61, 0.045, 0.12, steel)
    bar(0.3, 0.09, 0, 0.21, 0.97, 0, 0.02, metal)
    bar(0.21, 0.97, -0.18, 0.21, 0.97, 0.18, 0.024, black)
    for (let x of [-0.3, 0.3]) bar(x, 0.069, -0.027, x, 0.069, 0.027, 0.069, black)
    oval(-0.13, 0.24, 0.18, 0.19, 0.26, 0.14, 0x782649)
    oval(-0.13, 0.18, 0.27, 0.16, 0.13, 0.07, 0xac4377)
  })
}

function lampCase(x, z) {
  box(x, 2.81, z, 0.42, 0.074, 0.42, steel)
  bar(x, 2.717, z, x, 2.79, z, 0.172, oldBulb)
  halo(x, 2.68, z, 1.45, 0xffcc7a)
}

function stairSash() {
  const w = sashWidth,
    h = sashTop - sashBottom,
    y = (sashBottom + sashTop) / 2
  for (const sign of [-1, 1]) {
    box(sign * (w / 2 - 0.04), y, 0, 0.08, h, 0.116, sash)
    box(0, y + sign * (h / 2 - 0.04), 0, w - 0.16, 0.08, 0.116, sash)
  }
  box(0, y, 0, w - 0.154, h - 0.154, 0.012, stairGlass)
  for (const side of [-1, 1])
    at(0, y, side * 0.018, side < 0 ? PI : 0, () => {
      mould(0, 0, 0, w - 0.154, h - 0.154, 0.034, 0.027, sash)
      mould(0, 0, 0.003, w - 0.217, h - 0.217, 0.011, 0.007, 0x46525b)
    })
  box(-0.468, 1.46, 0.064, 0.043, 0.144, 0.025, metal)
  bar(-0.468, 1.49, 0.07, -0.468, 1.49, 0.135, 0.015, sash)
  bar(-0.468, 1.49, 0.135, -0.468, 1.35, 0.135, 0.016, sash)
  for (const h of [0.72, 2.28]) bar(0.462, h, 0.064, 0.462, h + 0.087, 0.064, 0.014, metal)
}

function cabinMirror(X, Z, angle, w, h) {
  at(X, 1.54, Z, angle, () => {
    box(0, 0, 0, w + 0.069, h + 0.069, 0.03, black)
    mould(0, 0, 0.014, w + 0.072, h + 0.072, 0.041, 0.024, metal)
    // Reuse the bundled composer's render-target type. No new imports.
    const rt = comp.renderTarget1.clone()
    rt.setSize(256, 214)
    const silver = new T.MeshBasicMaterial({ map: rt.texture, color: 0xb1b5b1 })
    silver.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
       vec2 p=vMapUv, stepUV=0.82/vec2(textureSize(map,0));
       vec3 image=texture2D(map,p).rgb*0.52;
       for(int i=0;i<4;i++){
         vec2 offset=vec2(i<2?-1.:1.,i%2==0?1.:-1.);
         image+=texture2D(map,p+offset*stepUV).rgb*.12;
       }
       float dust=fract(sin(dot(floor(p*620.),vec2(12.9898,78.233)))*43758.5453);
       float edge=pow(max(abs(p.x-.5),abs(p.y-.5))*2.,8.);
       diffuseColor.rgb=diffuseColor.rgb*image/(1.+image*.65)+vec3(.011+.012*dust+.035*edge*dust);
     `,
      )
    }
    const glass = obj(new T.PlaneGeometry(w, h), silver, 0, 0, 0.035)
    glass.userData.move = true
    mirrors.push({ glass, rt, w: w * (angle === 0 ? 1 : liftScale), h, side: angle === 0 })
  })
}

let mirrorObjects
const mirrorVisibility = []
let reflectedPhone = false,
  lastReflection = -Infinity
const mirrorCentre = new V(),
  mirrorOffset = new V(),
  mirrorLook = new V()
const sideNormal = new V(0, 0, 1),
  backNormal = new V(-1, 0, 0)
function reflectCabin() {
  const phone = playerState.equipped === 'phone' && phoneReflection()
  if (
    !cabin.visible ||
    performance.now() - lastReflection < 33 ||
    (session.paused && (!phone || reflectedPhone)) ||
    (!riding() && (activeLift().open < 0.05 || playerState.x < 2 || Math.abs(local() - liftZ) > 1.5))
  )
    return
  lastReflection = performance.now()
  cam.getWorldDirection(mirrorLook)
  reflectedPhone = !!phone
  const target = r.getRenderTarget(),
    shadows = r.shadowMap.autoUpdate
  const shown = (mirrorObjects ??= [arms, sparkles, ...mirrors.map((m) => m.glass)])
  for (let i = 0; i < shown.length; i++) {
    mirrorVisibility[i] = shown[i].visible
    shown[i].visible = false
  }
  r.shadowMap.autoUpdate = false
  try {
    for (const { glass, rt, w, h, side } of mirrors) {
      const centre = glass.getWorldPosition(mirrorCentre)
      const normal = side ? sideNormal : backNormal
      const distance = mirrorOffset.subVectors(cam.position, centre).dot(normal)
      if (distance < 0.04 || mirrorOffset.lengthSq() > 12.25 || mirrorOffset.dot(mirrorLook) >= 0) continue
      const eye = reflectionCam
      eye.position.copy(cam.position).addScaledVector(normal, -2 * distance)
      eye.rotation.set(0, side ? PI : PI / 2, 0)
      eye.updateMatrixWorld(true)
      const q = centre.applyMatrix4(eye.matrixWorldInverse)
      const near = distance + 0.006,
        k = near / distance
      eye.projectionMatrix.makePerspective(
        (q.x - w / 2) * k,
        (q.x + w / 2) * k,
        (q.y + h / 2) * k,
        (q.y - h / 2) * k,
        near,
        40,
      )
      eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert()
      rt.texture.repeat.x = -1
      rt.texture.offset.x = 1
      r.setRenderTarget(rt)
      r.clear()
      r.render(scene, eye)
    }
  } finally {
    r.setRenderTarget(target)
    r.shadowMap.autoUpdate = shadows
    for (let i = 0; i < shown.length; i++) shown[i].visible = mirrorVisibility[i]
  }
}

function activeLift() {
  return cars[playerState.entrance]
}

function riding() {
  return (
    !interior.flatWorld &&
    !playerState.out &&
    !playerState.shop &&
    playerState.x > 6.53 &&
    Math.abs(local() - liftZ) < 0.71
  )
}

function atFloor(c, floor) {
  return Math.abs(c.h - 3 * (floor - 1)) < 0.001
}

function requestFloor(i, passenger) {
  if (outage()) return

  const c = activeLift()
  if (c.mode !== 'idle' || (passenger && (!riding() || playerState.x < 6.94))) return
  if (network.live && !network.host) {
    if (passenger && !atFloor(c, i)) game.rides++
    callLift(playerState.entrance, i, passenger)
    return
  }
  c.target = i
  c.rider = passenger
  c.t = 0
  c.start = c.h
  sound(782, 0.175, 0.09)
  if (atFloor(c, i)) {
    c.mode = 'opening'
    return
  }
  if (passenger) game.rides++
  c.mode = 'closing'
}

function updateCar(dt) {
  if (network.live) {
    for (const car of cars)
      if (car.mode !== 'idle' || car === activeLift())
        advanceCar(car, dt, car === activeLift() && !interior.flatWorld && !playerState.out)
  } else advanceCar(activeLift(), dt, true)
}
function advanceCar(c, dt, local) {
  if (game.stuck) return
  if (c.rider && game.rides >= 4 && c.mode === 'travel' && c.t > 0.35) {
    game.stuck = true
    game.fast = false
    return
  }
  if (c.mode === 'closing') {
    c.open = Math.max(0, c.open - dt / 1.06)
    if (!c.open) {
      c.mode = 'travel'
      sound(106, 0.34, 0.21, 'triangle', 44)
    }
  } else if (c.mode === 'travel') {
    c.t = Math.min(1, c.t + dt / (1.25 + Math.abs(c.start / 3 + 1 - c.target) * 1.05))
    let t = c.t
    c.h = T.MathUtils.lerp(c.start, (c.target - 1) * 3, t * t * (3 - 2 * t))
    if (t === 1) {
      if (local && riding()) playerState.landing = playerState.floor = c.target
      c.mode = 'opening'
      sound(890, 0.87, 0.13)
      sound(445, 0.5, 0.065)
    }
  } else if (c.mode === 'opening') {
    c.open = Math.min(1, c.open + dt / 1.06)
    if (c.open === 1) {
      c.mode = 'idle'
      c.rider = false
      sound(77, 0.18, 0.11, 'triangle', 36)
    }
  }
  if (local && audioNodes.motor) {
    audioNodes.motor.gain.setTargetAtTime(
      session.paused ? 0 : c.mode === 'travel' ? 0.105 : c.mode !== 'idle' ? 0.034 : 0,
      audio.currentTime,
      0.09,
    )
    audioNodes.drive.frequency.value = c.mode === 'travel' ? 47 + 18 * Math.sin(c.t * PI) : 112
  }
}

function drawCar() {
  const c = activeLift(),
    o = entrances[playerState.entrance] + liftZ,
    v = c.open * c.open * (3 - 2 * c.open)
  cabin.position.set(6.34, c.h, o)
  cabin.visible = carLight.visible = !playerState.out && !playerState.shop && session.started
  if (outage()) carLight.visible = false
  carLight.position.set(7.44, c.h + 2.09, o)
  for (let k = 0; k < 2; k++) {
    const side = 2 * k - 1
    carDoors[k].position.x = side * (0.31 + v * 0.63)
    hallDoors.forEach((pair, i) => (pair[k].position.x = side * (0.31 + (atFloor(c, i + 1) ? v * 0.63 : 0))))
  }
}

function fleck() {
  return (variation = (Math.imul(1664525, variation) + 1013904223) >>> 0) / 4294967296
}

function finish(base, kind, size) {
  const masonry = kind === 'brick',
    paving = kind === 'asphalt',
    slab = kind === 'cement',
    bark = kind === 'bark'
  if (!textures.has(kind)) {
    const N = 512,
      channels = Array.from({ length: 3 }, () => new ImageData(N, N))
    const [albedo, height, rough] = channels.map((c) => c.data)
    const noise = new Float32Array(256 * 256).map(() => fleck() - 0.5)
    function field(x, y, period) {
      const u = (x * period) / N,
        v = (y * period) / N,
        i = u | 0,
        j = v | 0
      const a = u - i,
        b = v - j,
        l = (i + 1) % period,
        k = (j + 1) % period
      return (
        (noise[i + 256 * j] * (1 - a) + noise[l + 256 * j] * a) * (1 - b) +
        (noise[i + 256 * k] * (1 - a) + noise[l + 256 * k] * a) * b
      )
    }
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const i = (y * N + x) * 4,
          patch = field(x, y, 8),
          grit = field(x, y, 128),
          // Average the four original grain samples per texel so the next
          // seeded placements in the courtyard stay unchanged.
          n = (fleck() + fleck() + fleck() + fleck()) * 0.25 - 0.5
        const stain = patch + 0.58 * field(x, y, 32) + 0.28 * grit
        let gray = 218 + stain * 46 + grit * 25 + n * 28,
          relief = 150 + stain * 20 + grit * 35 + n * 25,
          r = 216 + stain * 24 + n * 24
        if (masonry) {
          const row = Math.floor((y * 24) / N),
            col = (x * 8) / N + 0.5 * (row % 2),
            brickTone = noise[(Math.floor(col) % 8) + row * 8]
          const dx = Math.abs(col - Math.round(col)) * 128,
            dy = (Math.abs((y * 24) / N - Math.round((y * 24) / N)) * 1024) / 24
          const edge = clamp((Math.min(dx, dy) + grit * 1.9 + n * 1.7 - 1.6) / 2.2, 0, 1)
          gray = 151 + edge * (72 + brickTone * 42) + stain * 47 + n * 26
          relief = 64 + edge * (113 + brickTone * 16) + n * 16 + grit * 14
          r = 234 - edge * 34 + grit * 30 + n * 15
        } else if (paving) {
          const damp = clamp((patch + 0.49 * field(x, y, 16) + grit * 0.12 - 0.13) * 4, 0, 1)
          const stone = field(x, y, 256),
            chip = stone > 0.21 ? 38 : stone < -0.22 ? -36 : 0
          gray = 207 + chip + grit * 41 + n * 73 - damp * 41
          relief = 135 + (chip + stone * 51 + n * 75) * (1 - 0.67 * damp)
          r = clamp(243 - damp * 24 + grit * 9 + n * 12, 217, 255)
        } else if (slab) {
          const seam = Math.min(x, y, N - x, N - y) < 1.5 + grit
          if (seam || n < -0.491) {
            gray -= 49
            relief -= seam ? 71 : 36
          }
          gray += field(x, y * 0.125, 64) * 16
        } else if (bark) {
          const groove = field(x, y >> 3, 128)
          gray += groove * 107
          relief += groove * 154
        } else if (stain < -0.36) {
          gray -= 26
          relief -= 52
          r += 16
        }
        for (let j = 0; j < 3; j++) {
          albedo[i + j] = gray + (1 - j) * stain * 14
          height[i + j] = relief
          rough[i + j] = r
        }
        albedo[i + 3] = height[i + 3] = rough[i + 3] = 255
      }
    textures.set(
      kind,
      channels.map((pixels, i) => {
        const t = canvas(N, N, (c) => c.putImageData(pixels, 0, 0))
        if (i) t.colorSpace = T.NoColorSpace
        if (paving) {
          const c = t.image.getContext('2d')
          c.scale(N / 1024, N / 1024)
          let state = 527
          const next = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296
          for (let j = 0; j < 6; j++) {
            let x = 135 + next() * 700,
              y = 155 + next() * 700,
              angle = next() * 6.28
            c.beginPath()
            c.moveTo(x, y)
            for (let k = 0; k < 23; k++) {
              angle += next() * 1.85 - 0.92
              x += Math.sin(angle) * (2 + next() * 10)
              y += Math.cos(angle) * (3 + next() * 9)
              c.lineTo(x, y)
              if (k % 8 === 5) {
                c.lineTo(x + 8, y - 7)
                c.lineTo(x + 10 + next() * 8, y - 17)
                c.moveTo(x, y)
              }
            }
            c.lineWidth = 0.85 + next() * 1.25
            c.strokeStyle = ['#191812a8', '#181818ad', '#e6e6e6bd'][i]
            c.stroke()
          }
        }
        t.wrapS = t.wrapT = T.RepeatWrapping
        return t
      }),
    )
  }
  const [map, bumpMap, roughnessMap] = textures.get(kind).map((t) => {
    const copy = t.clone()
    copy.repeat.set(1 / size, 1 / size)
    return copy
  })
  return new T.MeshStandardMaterial({
    color: base,
    map,
    bumpMap,
    bumpScale: masonry ? 0.46 : paving ? 0.16 : 0.24,
    roughnessMap,
    roughness: paving ? 0.92 : 1,
  })
}

// Keep the shop shelves and the actual landing visible through one tinted layer.
function glazingMaterial(color, opacity) {
  const m = new T.MeshStandardMaterial({
    color,
    opacity,
    transparent: true,
    depthWrite: false,
    roughness: 0.36,
    metalness: 0.065,
  })
  m.onBeforeCompile = (shader) => {
    const p = '#include <lights_physical_fragment>'
    shader.fragmentShader = shader.fragmentShader.replace(p, p + '\nmaterial.specularColor *= 0.3;')
  }
  return m
}

// Draw folds and pelmets into the interior layer. Use a separate light mask
// so the curtains attenuate the lamps even on the shaded facades.
function room(lit, style) {
  const drape = canvas(256, 256, (c, w, h) => {
    const light = c.createRadialGradient(102 + style * 22, 59, 8, 128, 100, 182)
    light.addColorStop(0, '#fff')
    light.addColorStop(0.6, '#dadada')
    light.addColorStop(1, '#737373')
    c.fillStyle = light
    c.fillRect(0, 0, w, h)
    for (let x = 0; x < w; x++) {
      const d = Math.min(x, w - x)
      const f = 90 + 35 * Math.cos(x * 0.34) + 19 * Math.sin(x * 0.77)
      c.fillStyle = 'rgb(' + f + ',' + f + ',' + f + ')'
      if (x < (style ? 77 : 43) || x > w - (style ? 33 : 70)) c.fillRect(x, 0, 1, h)
      else if (style === 2) c.fillRect(x, 0, 1, 86 + 3 * Math.sin(x * 0.09))
      else if (d < 93) {
        c.globalAlpha = 0.22
        c.fillRect(x, 0, 1, h)
        c.globalAlpha = 1
      }
    }
    c.fillStyle = '#14141492'
    c.fillRect(0, 0, w, 14)
    if (style === 1) {
      c.fillRect(139, 216, 36, 40)
      for (let j = 0; j < 12; j++) {
        c.beginPath()
        c.ellipse(158 + Math.sin(j * 2.7) * 17, 204 - j * 3, 5, 21, Math.sin(j * 3), 0, 2 * PI)
        c.fill()
      }
    }
  })
  return new T.MeshStandardMaterial({
    map: drape,
    color: lit ? [0x905b36, 0x59748b, 0x9a7046][style] : 0x141922,
    roughness: 0.38,
    metalness: 0.07,
    emissiveMap: drape,
    emissive: lit ? [0xd9a05b, 0x98caff, 0xffcf91][style] : 0x2d3b50,
    emissiveIntensity: lit ? 0.35 : 0.32,
  })
}

function apartment(lit, x, y) {
  return rooms[+!!lit][Math.abs(Math.floor(x * 41 + y * 17)) % 3]
}

function rounded(x, y, z, w, h, d, m) {
  const q = obj(softened, m, x, y, z)
  q.scale.set(w, h, d)
  return q
}

function block(x, z, w, d) {
  blocks.push([x - w / 2, x + w / 2, z - d / 2, z + d / 2])
}

function casement(x, y, z, w, h, lit = false) {
  box(x, y, z, w, h, 0.113, graphite)
  box(x, y, z + 0.065, w - 0.104, h - 0.096, 0.044, apartment(lit, x, y))
  for (let a of [-1, 1]) {
    box(x + (a * (w - 0.073)) / 2, y, z + 0.112, 0.073, h, 0.145, pale)
    box(x, y + (a * (h - 0.068)) / 2, z + 0.112, w, 0.068, 0.145, pale)
  }
  box(x - 0.143 * w, y, z + 0.118, 0.049, h, 0.107, pale)
  box(x + 0.167 * w, y + 0.209 * h, z + 0.116, 0.61 * w, 0.043, 0.1, pale)
  box(x, y - h * 0.5 - 0.029, z + 0.161, w + 0.204, 0.092, 0.365, zinc)
  box(x, y + h * 0.5 + 0.067, z + 0.102, w + 0.148, 0.116, 0.179, concrete)
}

function guardRail(x, y, z, w) {
  for (let h of [0.055, 0.937]) box(x, y + h, z, w, 0.047, 0.053, graphite)
  for (let i = -6; i <= 6; i++) box(x + (i * w) / 12, y + 0.494, z, 0.022, 0.904, 0.023, graphite)
  box(x, y + 0.978, z, w + 0.05, 0.037, 0.085, pale)
}

// Coordinates here are in the wall frame, with +Z pointing out of the building.
const plaques = new Map()
const signFace = new T.PlaneGeometry(1, 1)
function plaque(lines, x, y, z, w, h) {
  const key = lines.join('|')
  if (!plaques.has(key)) {
    const map = canvas(512, Math.round((512 * h) / w), (c, W, H) => {
      c.fillStyle = '#10356c'
      c.fillRect(0, 0, W, H)
      c.strokeStyle = c.fillStyle = '#faf8ea'
      c.lineWidth = 4
      c.strokeRect(7, 7, W - 14, H - 14)
      c.textBaseline = 'middle'
      c.textAlign = 'center'
      const step = (H - 20) / lines.length
      lines.forEach((text, i) => {
        c.font = 'bold ' + Math.floor(step * 0.74) + 'px Arial, sans-serif'
        c.fillText(text, W / 2, 12 + (i + 0.5) * step, W - 36)
      })
    })
    plaques.set(key, new T.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0x575757 }))
  }
  obj(signFace, plaques.get(key), x, y, z).scale.set(w, h, 1)
}
function compressor(x, y, z) {
  box(x, y, z + 0.23, 0.92, 0.59, 0.41, 0xcacbc1)
  disc(x - 0.12, y, z + 0.44, 0.25, 0.02, graphite)
  for (let i = 0; i < 5; i++) {
    const a = (2 * PI * i) / 5
    box(
      x - 0.12 + 0.11 * Math.cos(a),
      y + 0.11 * Math.sin(a),
      z + 0.454,
      0.21,
      0.08,
      0.012,
      0x738087,
    ).rotation.z = a + 0.39
  }
  for (let i = -5; i <= 5; i++)
    box(x - 0.12, y + 0.042 * i, z + 0.47, Math.sqrt(0.25 - 0.007 * i * i), 0.012, 0.013, pale)
  disc(x - 0.12, y, z + 0.48, 0.055, 0.022, pale)
  box(x + 0.21, y, z + 0.445, 0.012, 0.56, 0.02, graphite)
  box(x + 0.33, y + 0.17, z + 0.449, 0.14, 0.045, 0.02, 0x255279)
  for (const a of [-0.32, 0.32]) box(x + a, y - 0.32, z + 0.21, 0.052, 0.054, 0.48, steel)
  bar(x + 0.46, y, z + 0.23, x + 0.58, y - 0.42, z, 0.022, steel)
}
function dish(x, y, z) {
  bar(x, y - 0.42, z, x, y - 0.42, z + 0.44, 0.035, steel)
  bar(x, y - 0.42, z + 0.44, x, y, z + 0.44, 0.035, steel)
  oval(x, y, z + 0.46, 0.41, 0.42, 0.085, 0xd3d1c2).rotation.x = -0.42
  bar(x, y - 0.37, z + 0.61, x, y + 0.04, z + 0.99, 0.017, graphite)
  bar(x, y + 0.04, z + 0.99, x, y + 0.1, z + 0.87, 0.046, graphite)
}
function balconyLife(x, y, z, variant, base = 0) {
  if (variant % 2) {
    for (const side of [-1, 1]) {
      const u = x + side * 0.34
      box(u, y - 0.22, z + 0.056, 0.035, 0.035, 0.4, steel)
      box(u, y - 0.11, z - 0.071, 0.035, 0.25, 0.052, steel)
    }
    box(x, y - 0.1, z + 0.12, 0.96, 0.23, 0.26, 0x9e4930)
    box(x, y, z + 0.12, 1, 0.05, 0.29, 0xc3744d)
    for (let i = -3; i <= 3; i++) {
      const u = x + i * 0.124,
        v = y + 0.06 + 0.06 * Math.cos(i * 4 + variant)
      oval(u, v, z + 0.12, 0.102, 0.127, 0.123, i % 2 ? 0x47632e : 0x678442)
      oval(u, v + 0.105, z + 0.17, 0.061, 0.064, 0.058, i % 3 ? 0xd33c4a : 0xffbf78)
    }
  } else {
    for (const a of [-1, 1]) bar(x + a * 0.57, y + 0.99, base, x + a * 0.57, y + 0.99, z - 0.23, 0.019, steel)
    bar(x - 0.57, y + 0.99, z - 0.23, x + 0.57, y + 0.99, z - 0.23, 0.009, pale)
    for (const a of [-1, 0, 1]) {
      const u = x + a * 0.33
      box(u, y + 0.69, z - 0.23, 0.291, 0.6, 0.025, [0x9db6c3, 0xe1d6be, 0xb77264][a + 1])
      box(u, y + 0.46, z - 0.23, 0.293, 0.034, 0.029, 0xece6d6)
      for (const b of [-1, 1]) box(u + 0.116 * b, y + 0.99, z - 0.23, 0.026, 0.076, 0.044, 0xb7844e)
    }
  }
}
function vent(x, z) {
  box(x, 0.42, z + 0.05, 1.14, 0.47, 0.12, 0x888781)
  box(x, 0.42, z + 0.12, 1, 0.35, 0.035, 0x141820)
  for (let i = -3; i <= 3; i++) box(x + i * 0.13, 0.42, z + 0.15, 0.026, 0.38, 0.034, steel)
}
function downpipe(x, z, h) {
  bar(x, 0.34, z + 0.18, x, h, z + 0.18, 0.084, zinc)
  bar(x, 0.34, z + 0.18, x, 0.14, z + 0.46, 0.09, zinc)
  for (let y = 0.78; y < h; y += 3) {
    bar(x, y, z + 0.18, x, y + 0.085, z + 0.18, 0.101, graphite)
    bar(x, y + 0.04, z - 0.05, x, y + 0.04, z + 0.14, 0.026, steel)
  }
}
function porchHardware(x, z, awningY, number, range) {
  for (const s of [-1, 1]) {
    const u = x + s * 1.14
    bar(u, 0.92, z + 0.21, u, 0.92, z + 1.29, 0.033, steel)
    for (const d of [0.26, 1.26]) bar(u, 0, z + d, u, 0.92, z + d, 0.028, steel)
    bar(u, 1.97, z, u, awningY, z + 1.25, 0.04, steel)
  }
  box(x - 1, 1.35, z + 0.119, 0.19, 0.36, 0.238, graphite)
  for (let i = 0; i < 12; i++)
    box(x - 1.05 + (i % 3) * 0.05, 1.42 - Math.floor(i / 3) * 0.052, z + 0.244, 0.029, 0.026, 0.012, coolBulb)
  if (number) {
    box(x + 1.24, 1.58, z + 0.078, 0.68, 0.38, 0.156, graphite)
    plaque(['ПОДЪЕЗД ' + number, range], x + 1.24, 1.58, z + 0.16, 0.68, 0.38)
  }
}

function ventilator(x, y, z) {
  box(x, y + 0.111, z, 1.91, 0.218, 1.42, graphite)
  box(x, y + 0.694, z, 1.76, 1.02, 1.29, steel)
  for (let s of [-1, 1]) {
    for (let i = 0; i < 8; i++)
      box(x, y + 0.352 + i * 0.095, z + s * 0.66, 1.43, 0.046, 0.09, graphite).rotation.x = s * 0.35
    for (let j of [-1, 1]) box(x + j * 0.775, y + 0.694, z + s * 0.669, 0.055, 0.992, 0.059, metal)
  }
  box(x, y + 1.23, z, 1.94, 0.084, 1.397, pale)
  bar(x, y + 1.275, z, x, y + 1.36, z, 0.468, black)
  for (let k = 0; k < 6; k++) box(x, y + 1.379, z, 0.823, 0.03, 0.041, steel).rotation.y = (k * PI) / 6
}

function aerial(x, y, z) {
  bar(x, y, z, x, y + 3.26, z, 0.031, zinc)
  bar(x - 1.11, y + 3.12, z, x + 1.23, y + 3.12, z, 0.022, zinc)
  for (let i = 0; i < 8; i++) {
    const d = 0.64 - i * 0.049,
      u = x - 1 + i * 0.304
    bar(u, y + 3.14, z - d, u, y + 3.14, z + d, 0.014, zinc)
  }
  for (let s of [-1, 1]) bar(x, y + 2, z, x + 0.65, y, z + s * 1.36, 0.009, graphite)
}

function parapet(x, y, z, w, d) {
  aerial(x - w * 0.23, y, z + d * 0.26)
  for (let s of [-1, 1]) {
    box(x, y + 0.25, z + (s * d) / 2, w, 0.55, 0.24, white)
    box(x, y + 0.545, z + (s * d) / 2, w + 0.32, 0.091, 0.36, steel)
    box(x + (s * w) / 2, y + 0.25, z, 0.24, 0.55, d, white)
    box(x + (s * w) / 2, y + 0.545, z, 0.36, 0.091, d + 0.32, steel)
  }
}

function facing(X, Z, angle, width, baseY, topY, band = true) {
  const h = topY - baseY
  at(X, 0, Z, angle, () => {
    const geo = new T.PlaneGeometry(width, h),
      uv = geo.attributes.uv
    for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * width, baseY + uv.getY(i) * h)
    obj(geo, limeBrick, 0, baseY + h / 2, 0)
    if (band)
      for (let y = 3.26; y < 27.8; y += 3) {
        if (y - 0.17 >= baseY && y + 0.17 <= topY) box(0, y, 0.009, width, 0.34, 0.016, redBrick)
      }
  })
}

function tuft(x, y, z, r, phase) {
  let m = obj(sprig, leafCloud, x, y, z)
  m.rotation.set((fleck() - 0.5) * 0.81, phase, (fleck() - 0.5) * 0.62)
  m.scale.set(r * 2.85, r * 2.63, 1)
  return m
}

function branch(x, y, z, h) {
  const v = new V(x, y - h, z)
  const o = obj(limb, 0x443329, x * 0.5, (h + y) * 0.5, z * 0.5)
  o.scale.y = v.length()
  o.quaternion.setFromUnitVectors(new V(0, 1, 0), v.normalize())
}

function coachwork(style, distant = false, rolling = false) {
  const hatch = style === 1,
    suv = style === 2,
    belt = suv ? 1.043 : 0.94,
    top = suv ? 1.74 : hatch ? 1.52 : 1.455
  const roofFront = suv ? -0.51 : -0.38,
    roofBack = suv ? 1.46 : hatch ? 1.32 : 0.81
  const screen = -1.145,
    rear = suv ? 1.805 : hatch ? 1.77 : 1.585
  const graphite = 0x202229,
    seal = 0x101115,
    alloy = 0xaaaeb1,
    parts = new Map()
  const matrix = new T.Matrix4(),
    axis = new V(0, 1, 0)
  function add(g, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const o = new T.Mesh(g, carPaint)
    o.position.set(x, y, z)
    o.rotation.set(rx, ry, rz)
    o.updateMatrix()
    put(g, m, o.matrix)
  }
  function put(g, m, transform) {
    const geo = (g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(transform)
    geo.deleteAttribute('uv')
    geo.clearGroups()
    if (typeof m === 'number') {
      const color = new T.Color(m),
        rgb = new Float32Array(geo.attributes.position.count * 3)
      for (let i = 0; i < rgb.length; i += 3) color.toArray(rgb, i)
      geo.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
      m = carTrim
    }
    if (!parts.has(m)) parts.set(m, [])
    parts.get(m).push(geo)
  }
  function strip(a, b, r, m) {
    const A = new V(...a),
      B = new V(...b),
      dir = B.clone().sub(A)
    const g = new T.CylinderGeometry(r, r, dir.length() + r * 0.36, 6, 1, true)
    matrix.makeRotationFromQuaternion(
      new T.Mesh(g, carPaint).quaternion.setFromUnitVectors(axis, dir.normalize()),
    )
    put(g, m, matrix.setPosition(A.lerp(B, 0.5)))
  }
  function patch(n, k, m, fn, flip = false) {
    if (distant) {
      n = Math.min(n, 6)
      k = Math.min(k, 2)
    }
    const p = [],
      indices = []
    for (let j = 0; j <= k; j++)
      for (let i = 0; i <= n; i++) {
        p.push(...fn(i / n, j / k))
        if (i && j) {
          const d = j * (n + 1) + i,
            a = d - n - 2,
            b = a + 1,
            c = d - 1
          indices.push(...(flip ? [a, b, c, c, b, d] : [a, c, b, c, d, b]))
        }
      }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
    g.setIndex(indices)
    g.computeVertexNormals()
    add(g, m)
  }
  function panel(points, depth, bevel, m, x, y, z, angle = 0) {
    const profile = new T.Shape(points.map((p) => new T.Vector2(...p)))
    const g = new T.ExtrudeGeometry(profile, {
      depth,
      bevelEnabled: true,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: distant ? 1 : 3,
    })
    g.translate(0, 0, -depth / 2)
    add(g, m, x, y, z, 0, angle)
  }
  // True circular wheel openings cut through the extruded rocker and fenders.
  const shape = new T.Shape()
  shape.moveTo(-2.01, 0.38)
  shape.lineTo(-1.715, 0.29)
  for (const axle of [-1.31, 1.31]) {
    shape.lineTo(axle - 0.405, 0.34)
    shape.absarc(axle, 0.34, 0.405, PI, 0, true)
    shape.lineTo(axle + 0.405, 0.29)
  }
  shape.lineTo(1.984, 0.34)
  shape.lineTo(2.008, belt - 0.181)
  shape.quadraticCurveTo(2.005, belt - 0.047, 1.85, belt - 0.042)
  shape.lineTo(-0.89, belt - 0.042)
  shape.lineTo(-1.83, belt - 0.132)
  shape.quadraticCurveTo(-2.012, belt - 0.15, -2.01, belt - 0.282)
  shape.closePath()
  const shell = new T.ExtrudeGeometry(shape, {
    depth: 1.72,
    bevelSize: 0.038,
    bevelThickness: 0.065,
    bevelSegments: distant ? 1 : 4,
    curveSegments: distant ? 4 : 9,
  })
  shell.translate(0, 0, -0.86)
  shell.rotateY(-PI / 2)
  const xyz = shell.attributes.position,
    norm = shell.attributes.normal
  for (let i = 0; i < xyz.count; i++) {
    const x = xyz.getX(i),
      y = xyz.getY(i),
      z = xyz.getZ(i)
    const taper = Math.max(0, Math.abs(z) - 1.54)
    // Transform the normals with the taper too. Face normals on the
    // cap triangulation otherwise draw long creases across the doors.
    const width = 1 - 0.47 * taper * taper - 0.216 * (y - 0.63) ** 2
    xyz.setX(i, x * width)
    const n = new V().fromBufferAttribute(norm, i)
    n.x /= width
    n.y += n.x * x * 0.432 * (y - 0.63)
    n.z += n.x * x * 0.94 * taper * Math.sign(z)
    n.normalize()
    norm.setXYZ(i, n.x, n.y, n.z)
  }
  add(shell, carPaint)
  add(new T.BoxGeometry(1.38, 0.43, 3.8), seal, 0, 0.49, 0)
  // Curved front and rear glazing, a crowned roof, hood and boot lid.
  function glassPoint(s, u, t) {
    const w = 0.842 - 0.152 * t + 0.023 * Math.sin(PI * t),
      bulge = 1 - u * u
    const z = s < 0 ? screen : rear,
      end = s < 0 ? roofFront : roofBack
    return [
      u * w,
      belt - 0.018 + (top - belt - 0.005) * t + bulge * 0.035,
      z + (end - z) * t + s * (bulge * (0.091 - 0.058 * t) + 0.047 * Math.sin(PI * t)),
    ]
  }
  for (const s of [-1, 1]) {
    patch(12, 5, motorGlass, (u, t) => glassPoint(s, 2 * u - 1, t), s > 0)
    for (const side of [-1, 1])
      for (let i = 0; i < 5; i++) {
        strip(glassPoint(s, side, i / 5), glassPoint(s, side, (i + 1) / 5), s > 0 ? 0.067 : 0.043, carPaint)
      }
    const edge = s < 0 ? screen : rear
    patch(
      14,
      6,
      carPaint,
      (u, v) => {
        const x = 2 * u - 1,
          z = edge + (s * 1.976 - edge) * v
        const y = belt + 0.013 + 0.037 * (1 - x * x) - (s < 0 ? 0.126 : 0.043) * v ** 1.5
        return [x * (0.856 - 0.104 * v * v), y, z]
      },
      s < 0,
    )
    for (const k of [-1, 1]) {
      strip(
        [k * 0.812, belt + 0.015, edge],
        [k * 0.713, belt - (s < 0 ? 0.108 : 0.028), s * 1.971],
        0.007,
        graphite,
      )
    }
  }
  patch(14, 8, carPaint, (u, v) => {
    const a = 2 * u - 1,
      b = 2 * v - 1
    return [
      a * (0.705 + 0.018 * (1 - b * b)),
      top + 0.054 * (1 - a * a) - 0.022 * b * b,
      roofFront + (roofBack - roofFront) * v + b * (0.039 + 0.024 * (1 - a * a)),
    ]
  })
  for (const s of [-1, 1]) {
    function flank(u, t) {
      const a = glassPoint(-1, 1, t)[2],
        b = glassPoint(1, 1, t)[2]
      return [
        s * (0.842 - 0.152 * t + 0.023 * Math.sin(PI * t)),
        belt - 0.018 + (top - belt - 0.005) * t,
        a + (b - a) * u,
      ]
    }
    patch(9, 3, motorGlass, flank, s < 0)
    for (const t of [0, 1]) {
      strip(flank(0, t), flank(1, t), t ? 0.036 : 0.017, t ? carPaint : alloy)
    }
    for (let j = 0; j < 16 && !distant; j++) {
      const a = (PI * j) / 16,
        b = (PI * (j + 1)) / 16
      strip(
        [s * 0.926, 0.343 + 0.376 * Math.sin(a), 1.31 + 0.376 * Math.cos(a)],
        [s * 0.926, 0.343 + 0.376 * Math.sin(b), 1.31 + 0.376 * Math.cos(b)],
        0.016,
        suv ? graphite : carPaint,
      )
      strip(
        [s * 0.926, 0.343 + 0.376 * Math.sin(a), -1.31 + 0.376 * Math.cos(a)],
        [s * 0.926, 0.343 + 0.376 * Math.sin(b), -1.31 + 0.376 * Math.cos(b)],
        0.016,
        suv ? graphite : carPaint,
      )
    }
    strip([s * 0.864, belt - 0.022, 0.179], [s * 0.713, top - 0.016, 0.232], 0.054, graphite)
    strip(flank(0.85, 0), flank(0.94, 1), 0.031, graphite)
    strip(flank(0.97, 0), flank(0.96, 1), 0.051, carPaint)
    if (suv) {
      strip([s * 0.591, top + 0.083, -0.41], [s * 0.591, top + 0.083, 1.34], 0.027, alloy)
      for (const z of [-0.4, 1.33]) strip([s * 0.59, top, z], [s * 0.59, top + 0.086, z], 0.033, graphite)
    }
    if (!distant) {
      const wiper = (u, t) => {
        const p = glassPoint(-1, u, t)
        p[2] -= 0.016
        return p
      }
      strip(wiper(s * 0.75, 0.16), wiper(s * 0.075, 0.13), 0.011, graphite)
      strip(wiper(s * 0.55, 0.08), wiper(s * 0.395, 0.146), 0.01, seal)
      if (hatch || suv)
        strip([s * 0.705, top - 0.017, roofBack + 0.055], [0, top + 0.011, roofBack + 0.068], 0.031, carPaint)
    }
    strip([s * 0.916, 0.31, -0.92], [s * 0.916, 0.31, 0.92], 0.036, suv ? graphite : carPaint)
    for (const z of [-0.911, 0.176, 1.154]) {
      const path = [
        [s * 0.904, belt - 0.035, z],
        [s * 0.923, belt - 0.156, z],
        [s * 0.928, 0.673, z * 0.97],
        [s * 0.915, 0.357, z * 0.76],
      ]
      for (let j = 1; j < path.length; j++) strip(path[j - 1], path[j], 0.005, seal)
    }
    for (const z of [-0.042, 0.927]) {
      strip([s * 0.929, belt - 0.143, z - 0.084], [s * 0.929, belt - 0.143, z + 0.084], 0.023, seal)
      strip([s * 0.94, belt - 0.131, z - 0.076], [s * 0.94, belt - 0.131, z + 0.076], 0.016, alloy)
    }
    strip([s * 0.835, belt, -0.84], [s * 0.99, belt + 0.098, -0.87], 0.032, graphite)
    add(new T.SphereGeometry(1, 12, 7).scale(0.132, 0.066, 0.094), carPaint, s * 1.01, belt + 0.117, -0.89)
    add(new T.SphereGeometry(1, 10, 5).scale(0.108, 0.047, 0.021), motorGlass, s * 1.01, belt + 0.12, -0.828)
    // Wraparound bumper, lower valance, lamp surrounds and a recessed grille.
    for (const [h, rise, material] of [
      [0.308, 0.225, carPaint],
      [0.255, 0.067, graphite],
      [0.333, 0.063, seal],
    ]) {
      patch(
        20,
        5,
        material,
        (u, v) => {
          const a = 2 * u - 1
          return [
            0.882 * a,
            h + rise * v + 0.042 * a * a,
            s * (2.055 - 0.227 * a ** 6 + 0.038 * Math.sin(PI * v) + (material === seal ? 0.022 : 0)),
          ]
        },
        s > 0,
      )
    }
    if (s < 0) {
      panel(
        [
          [-0.31, -0.052],
          [0.31, -0.052],
          [0.397, 0.081],
          [-0.397, 0.081],
        ],
        0.022,
        0.013,
        seal,
        0,
        0.611,
        -2.045,
      )
      for (const side of [-1, 1]) {
        strip([side * 0.324, 0.551, -2.073], [side * 0.402, 0.695, -2.073], 0.013, alloy)
        add(new T.SphereGeometry(1, 10, 5).scale(0.113, 0.041, 0.018), seal, side * 0.63, 0.428, -2.079)
        add(new T.SphereGeometry(1, 10, 5).scale(0.054, 0.027, 0.014), 0x73767a, side * 0.63, 0.428, -2.089)
      }
    } else {
      strip([-0.78, 0.562, 2.053], [0.78, 0.562, 2.053], 0.009, graphite)
      strip([-0.27, belt - 0.206, 2.058], [0.27, belt - 0.206, 2.058], 0.015, alloy)
      add(new T.CylinderGeometry(0.039, 0.039, 0.106, 12), graphite, 0.583, 0.248, 2.03, PI / 2)
      add(new T.TorusGeometry(0.04, 0.006, 5, 12), alloy, 0.583, 0.248, 2.087)
      if (suv || hatch)
        strip(
          [-0.227, top - 0.041, roofBack + 0.106],
          [0.227, top - 0.041, roofBack + 0.106],
          0.014,
          tailLens,
        )
    }
    if (s < 0)
      for (let j = 0; j < 4; j++)
        strip(
          [-0.345 + j * 0.013, 0.676 - j * 0.032, -2.075],
          [0.345 - j * 0.013, 0.676 - j * 0.032, -2.075],
          0.009,
          j ? 0x434549 : alloy,
        )
    panel(
      [
        [-0.26, -0.061],
        [0.26, -0.061],
        [0.26, 0.061],
        [-0.26, 0.061],
      ],
      0.024,
      0.012,
      seal,
      0,
      0.469,
      2.088 * s,
    )
    for (const k of [-1, 1]) {
      const y = s < 0 ? belt - 0.243 : belt - 0.195,
        angle = s * k * 0.193
      const lens = [
        [-0.185, -0.049],
        [0.112, -0.055],
        [0.176, -0.024],
        [0.196, 0.059],
        [0.135, 0.071],
        [-0.16, 0.045],
      ].map(([x, y]) => [x * k, y])
      panel(lens, 0.083, 0.018, graphite, k * 0.617, y, s * 2.013, angle)
      panel(lens, 0.023, 0.005, s < 0 ? 0x454954 : tailLens, k * 0.632, y, s * 2.079, angle)
      if (s < 0)
        for (const d of [-0.072, 0.048]) {
          const u = k * (0.636 + d),
            v = s * (2.105 - d * 0.196)
          add(new T.CylinderGeometry(0.043, 0.043, 0.012, 16), frontLens, u, y, v, PI / 2, 0, -angle)
          add(new T.TorusGeometry(0.045, 0.006, 4, 16), alloy, u, y, v + s * 0.005, 0, angle)
        }
      strip(
        [k * 0.489, y - 0.041, s * 2.135],
        [k * 0.774, y - 0.038, s * 2.079],
        0.01,
        s < 0 ? frontLens : 0x801208,
      )
    }
  }
  if (rolling) return [...parts].map(([m, geos]) => [T.mergeGeometries(geos), m])
  // Recessed wheel wells, grooved rubber, split spokes and disc brakes.
  for (const x of [-1, 1])
    for (const z of [-1.31, 1.31]) {
      const y = 0.338
      function hub(r, depth, offset, m, segments = 24) {
        add(new T.CylinderGeometry(r, r, depth, segments), m, x * offset, y, z, 0, 0, PI / 2)
      }
      if (distant) {
        hub(0.335, 0.226, 0.833, tyre, 14)
        hub(0.206, 0.017, 0.953, 0x78797e, 12)
        continue
      }
      hub(0.367, 0.085, 0.69, seal)
      patch(
        20,
        1,
        seal,
        (u, v) => [x * (0.66 + v * 0.214), y + 0.359 * Math.sin(PI * u), z + 0.359 * Math.cos(PI * u)],
        x < 0,
      )
      const profile = [
        [0.214, -0.089],
        [0.295, -0.109],
        [0.327, -0.093],
        [0.338, -0.076],
        [0.338, -0.036],
        [0.331, -0.033],
        [0.338, -0.029],
        [0.338, 0.029],
        [0.331, 0.033],
        [0.338, 0.036],
        [0.338, 0.077],
        [0.327, 0.095],
        [0.29, 0.109],
        [0.218, 0.102],
        [0.214, -0.089],
      ]
      const rubber = new T.LatheGeometry(
        profile.map((p) => new T.Vector2(...p)),
        32,
      )
      add(rubber, tyre, x * 0.832, y, z, 0, 0, (-x * PI) / 2)
      for (let j = 0; j < 36; j++) {
        const a = (j * PI) / 18
        add(
          new T.BoxGeometry(0.012, 0.036, 0.009),
          tyre,
          x * 0.938,
          y + 0.304 * Math.cos(a),
          z + 0.304 * Math.sin(a),
          a + 0.24,
        )
      }
      hub(0.207, 0.028, 0.852, graphite)
      hub(0.166, 0.014, 0.89, 0x777470)
      hub(0.063, 0.063, 0.92, alloy, 14)
      hub(0.035, 0.014, 0.956, graphite, 12)
      for (const [r, t, m] of [
        [0.216, 0.014, alloy],
        [0.263, 0.004, 0x333333],
      ])
        add(new T.TorusGeometry(r, t, 5, 30), m, x * 0.94, y, z, 0, PI / 2)
      for (let i = 0; i < 6; i++)
        for (let s of [-1, 1]) {
          const a = (i * PI) / 3
          strip(
            [x * 0.937, y + 0.042 * Math.cos(a), z + 0.042 * Math.sin(a)],
            [x * 0.944, y + 0.214 * Math.cos(a + s * 0.17), z + 0.214 * Math.sin(a + s * 0.17)],
            0.013,
            alloy,
          )
        }
    }
  return [...parts].map(([m, geos]) => [T.mergeGeometries(geos), m])
}

// Short wheelbase panel van, same axles and clearance as the passenger cars.
function deliveryVan(paint, parked = false) {
  box(0, 0.64, 0, 1.81, 0.68, 4.14, paint)
  box(0, 1.4, 0.62, 1.82, 1.36, 2.9, paint)
  box(0, 1.35, -1.16, 1.74, 0.81, 0.94, motorGlass)
  box(0, 1.38, -1.66, 1.73, 0.79, 0.19, motorGlass).rotation.x = 0.29
  box(0, 1.82, -1.12, 1.81, 0.14, 0.87, paint)
  box(0, 0.69, -2.08, 0.96, 0.29, 0.04, graphite)
  for (const s of [-1, 1]) {
    box(0, 0.38, s * 2.08, 1.83, 0.15, 0.07, graphite)
    box(s * 0.87, 1.37, -1.65, 0.06, 0.94, 0.06, paint).rotation.x = 0.29
    box(s * 0.91, 1.32, -1.56, 0.21, 0.17, 0.13, graphite)
    box(s * 0.7, 0.72, -2.08, 0.32, 0.19, 0.05, parked ? frontLens : lowBeam)
    box(s * 0.79, 1, 2.083, 0.13, 0.55, 0.038, parked ? tailLens : tailOn)
    box(s * 0.917, 1.44, 0.62, 0.016, 0.65, 2.82, 0x378184)
    box(s * 0.92, 0.86, 0.55, 0.03, 0.067, 2.96, graphite)
    box(s * 0.929, 1.32, -0.48, 0.026, 0.153, 0.045, graphite)
    box(s * 0.93, 1.97, 0.59, 0.04, 0.034, 2.82, zinc)
    if (parked)
      for (const z of [-1.31, 1.31]) {
        bar(s * 0.72, 0.335, z, s * 0.94, 0.335, z, 0.335, black)
        bar(s * 0.94, 0.335, z, s * 0.95, 0.335, z, 0.21, zinc)
        bar(s * 0.95, 0.335, z, s * 0.96, 0.335, z, 0.09, graphite)
      }
  }
  box(0, 1.32, 2.08, 0.026, 1.44, 0.027, graphite)
  box(-0.12, 1.03, 2.11, 0.17, 0.04, 0.052, graphite)
}

function vehicle(tone) {
  const i = parkedCount++,
    type = i % 3,
    active = i % 10 === 1
  const paint = lacquers[(i + tone) % lacquers.length],
    number = plates[(i * 3 + tone) % plates.length]
  at(0, 0, 0, i % 5 === 3 ? PI : 0, () => {
    drawing.root.name = ['Sedan', 'Hatchback', 'SUV'][type]
    if (i % 8 === 1) {
      drawing.root.name = 'Delivery van'
      deliveryVan(paint, true)
    } else {
      drawing.root.scale.z = [1, 0.923, 0.99][type]
      for (const [g, m] of fleet[type]) {
        const finish =
          m === carPaint ? paint : active && m === frontLens ? lowBeam : active && m === tailLens ? tailOn : m
        obj(g, finish, 0, 0, 0)
      }
    }
    for (const s of [-1, 1]) {
      obj(plateGeo, number, 0, 0.469, s * 2.114).rotation.y = s < 0 ? PI : 0
      if (active) halo(s * 0.63, type === 2 ? 0.8 : 0.7, -2.126, 0.63, 0xffd69a)
    }
    if (active) spot(0, 0.036, -3.3, 3.61, 4.76, 0xfed292, 0.19)
    obj(shadeGeo, carShade, 0, 0.033, 0).rotation.x = -PI / 2
  })
}

function shrub(x, y, z, r) {
  for (let k = 0; k < 4; k++) {
    const a = k * 2.39
    tuft(
      x + 0.23 * r * Math.sin(a),
      y + 0.13 * r * Math.cos(a * 2),
      z + 0.21 * r * Math.cos(a),
      r * (0.72 + fleck() * 0.24),
      a,
    )
  }
}

let birchBark
// Cut hedges use the same wind shader and density budget as the tree crowns.
function hedge(x, z, length) {
  for (let i = 0; i < length; i++) {
    const u = x + i * 0.52
    box(u, 0.365, z, 0.526, 0.65, 0.59, 0x334a28)
    for (let j = 0; j < 3; j++) {
      const card = obj(sprig, leafCloud, u, 0.5 + 0.044 * Math.sin(i), z + 0.21 * (j - 1))
      card.scale.set(1.32, 1, 1)
      card.rotation.set(j === 1 ? -1.35 : 0, j === 1 ? 0 : 0.19 * Math.cos(i), 0.04)
    }
  }
}

function tree(x, z, h, r) {
  // Species depend on the existing tree dimensions, leaving the seeded plan untouched.
  const species = Math.floor(h * 137) % 3
  const bark = species === 0 ? birchBark : bark25
  if (species === 2) {
    h *= 1.28
    r *= 0.66
  }
  at(x, 0, z, 0, () => {
    obj(bole, bark, 0, h * 0.45, 0).scale.set(species === 0 ? 0.73 : 1, h * 0.9, species === 0 ? 0.73 : 1)
    for (let j = 0; j < 7; j++) {
      const a = j * 2.399 + z + h,
        reach = r * (0.81 - j * 0.084),
        X = reach * Math.cos(a),
        Z = reach * Math.sin(a),
        Y = h * (0.59 + 0.069 * j)
      branch(X, Y, Z, h * (0.28 + 0.07 * j))
      for (let k of [-1, 1]) {
        const u = X + k * 0.28 * Z,
          v = Z - k * 0.28 * X,
          b = Y + 0.15 * r * (1 + k)
        bar(X * 0.78, Y - 0.39, Z * 0.78, u, b, v, 0.036, bark)
        const crown = tuft(u, b, v, r * (0.5 + fleck() * 0.22), a + k * 0.85)
        if (species === 2) crown.scale.y *= 1.72
        if (species === 0) crown.rotation.z += k * 0.38
      }
    }
  })
}

function bench(X, Z, rot) {
  at(X, 0, Z, rot, () => {
    for (let s of [-1, 1]) {
      box(s * 0.84, 0.25, 0, 0.089, 0.51, 0.57, black)
      bar(s * 0.84, 0.13, -0.2, s * 0.84, 1.11, -0.34, 0.043, steel)
      bar(s * 0.84, 0.71, -0.28, s * 0.84, 0.71, 0.27, 0.037, steel)
      bar(s * 0.84, 0.47, 0.26, s * 0.84, 0.71, 0.26, 0.031, steel)
    }
    for (let j = 0; j < 5; j++) rounded(0, 0.49, j * 0.124 - 0.248, 2.25, 0.075, 0.108, brown)
    for (let j = 0; j < 3; j++) rounded(0, 0.73 + j * 0.144, -0.28 - j * 0.016, 2.25, 0.121, 0.063, brown)
    for (const s of [-1, 1])
      for (let j = 0; j < 3; j++)
        bar(s * 0.84, 0.73 + j * 0.144, -0.3, s * 0.84, 0.73 + j * 0.144, -0.21, 0.018, zinc)
    spot(0, 0.031, 0, 3.1, 1.46)
  })
  block(X, Z, 0.74, 2.34)
}

function lightShaft(x, z, h) {
  obj(shaftGeo, mistMat, x, h * 0.5, z).scale.y = h
  for (let j = 0; j < 42; j++) {
    const y = fleck() * h * 0.87 + 0.34,
      r = (h - y) * 0.39 * Math.sqrt(fleck()),
      a = fleck() * PI * 2
    floating.push(x + r * Math.sin(a), y, z + r * Math.cos(a))
  }
}

function fixture(u, v, w, d, f = 0) {
  fixtures[f].push([u, v, w / 2 + 0.24, d / 2 + 0.24])
}

function slab(a, b, from, to, y, mat) {
  box((a + b) / 2, y - 0.105, -(from + to) / 2, b - a, 0.21, to - from, mat)
}

function tubeRail(u, v, y, U, V, Y, segments) {
  for (let H of [0.63, 1.02]) bar(u, y + H, v, U, Y + H, V, 0.038, zinc)
  for (let i = 0; i <= segments; i++) {
    let t = i / segments,
      a = u + (U - u) * t,
      b = v + (V - v) * t,
      c = y + (Y - y) * t
    bar(a, c, b, a, c + 1.02, b, 0.034, zinc)
    bar(a, c, b, a, c + 0.06, b, 0.078, graphite)
  }
}

// Display fixtures use the same local coordinates for geometry and collision.
function rack(u, v, w, f = 0, medicine = false, fridge = false) {
  const base = f ? loft : terrace
  fixture(u, v, w, 0.81, f)
  box(u, base + 1.04, -v - 0.32, w, 2.08, 0.1, fridge ? graphite : ivory)
  for (let s of [-1, 1])
    box(u + s * (w / 2 - 0.04), base + 1.04, -v, 0.074, 2.08, 0.78, fridge ? graphite : ivory)
  for (let j = 0; j < 5; j++) {
    let H = base + 0.14 + j * 0.389
    box(u, H, -v, w, 0.057, 0.78, ivory)
    box(u, H, -v + 0.4, w, 0.047, 0.03, medicine ? 0x00899a : 0xb73026)
    let n = Math.floor(w / 0.21)
    for (let i = 0; i < n; i++) {
      let a = u - w / 2 + 0.18 + (i * (w - 0.36)) / (n - 1)
      const color = carton[Math.floor(fleck() * 6)]
      if (fridge) {
        bar(a, H + 0.035, -v + 0.16, a, H + 0.293, -v + 0.16, 0.078, color)
        bar(a, H + 0.29, -v + 0.16, a, H + 0.342, -v + 0.16, 0.043, red)
      } else {
        const height = medicine ? 0.16 + fleck() * 0.11 : 0.22 + fleck() * 0.11
        box(a, H + 0.04 + height / 2, -v + 0.17, 0.171, height, 0.22, medicine ? ivory : color)
        box(a, H + 0.12, -v + 0.286, 0.16, 0.054, 0.012, medicine ? color : ivory)
      }
      if (i % 3 === 0) box(a, H, -v + 0.425, 0.14, 0.05, 0.009, 0xffe399)
    }
  }
  box(u, base + 2.07, -v + 0.22, w, 0.05, 0.12, fluorescent)
  if (fridge) {
    box(u, base + 1, -v + 0.44, w, 2, 0.02, clearPane)
    for (let k of [-1, 1])
      bar(u + k * 0.07, base + 0.69, -v + 0.5, u + k * 0.07, base + 1.38, -v + 0.5, 0.022, zinc)
  }
}

function counter(u, v, w, mat, glazed = false) {
  fixture(u, v, w, 0.84)
  rounded(u, terrace + (glazed ? 0.26 : 0.48), -v, w, glazed ? 0.52 : 0.96, 0.82, mat)
  if (glazed) {
    box(u, terrace + 0.72, -v, w, 0.48, 0.78, clearPane)
    for (let j = 0; j < w * 4 - 1; j++)
      box(u - w / 2 + 0.2 + j * 0.25, terrace + 0.59, -v, 0.2, 0.13, 0.41, carton[j % 6])
  }
  box(u, terrace + 1, -v, w + 0.08, 0.087, 0.89, glazed ? clearPane : graphite)
  const a = u + w * 0.27
  box(a, terrace + 1.16, -v, 0.091, 0.35, 0.09, graphite)
  rounded(a, terrace + 1.37, -v, 0.56, 0.37, 0.09, graphite)
  box(a, terrace + 1.37, -v + 0.05, 0.48, 0.29, 0.018, flat(0x86c8c0, 0.58))
  box(a - 0.5, terrace + 1.1, -v + 0.21, 0.19, 0.09, 0.27, graphite).rotation.x = 0.29
}

function clothes(u, v, w) {
  fixture(u, v, w, 0.77, 1)
  for (let s of [-1, 1]) {
    bar(u + (s * w) / 2, loft, -v, u + (s * w) / 2, loft + 1.72, -v, 0.033, zinc)
    bar(u + (s * w) / 2, loft + 0.06, -v - 0.39, u + (s * w) / 2, loft + 0.06, -v + 0.39, 0.049, zinc)
  }
  bar(u - w / 2, loft + 1.69, -v, u + w / 2, loft + 1.69, -v, 0.037, zinc)
  for (let j = 0.24; j < w - 0.18; j += 0.36) {
    let a = u - w / 2 + j,
      C = carton[Math.floor(fleck() * 6)]
    bar(a, loft + 1.51, -v, a, loft + 1.72, -v, 0.014, steel)
    rounded(a, loft + 1.11, -v, 0.31, 0.8, 0.42, C).rotation.y = 0.43
    for (let s of [-1, 1]) oval(a + s * 0.156, loft + 1.23, -v, 0.086, 0.261, 0.146, C).rotation.z = s * 0.28
  }
}

function gateAt(u) {
  return gates.find((g) => Math.abs(u - g.u) < g.slide * 0.9 - 0.23)
}

function mallAllowed(X, Z) {
  const u = Z + 71,
    v = X + 8
  if (Math.abs(u) > 19.61 || v > 17.58) return false
  if (v < 0.38) return !playerState.upstairs && !!gateAt(u)
  const stair = u > 3 && u < 5.4
  if (playerState.upstairs) {
    if (Math.abs(u + 5) < 0.31 && v < 14) return false
    if (v < stairsEnd + 0.23 && u > 2.76 && u < 5.64 && !(u > 3.44 && u < 4.96 && v > stairsEnd - 0.15))
      return false
  } else {
    if ([-14, -9, -5, 3, 5.4, 12.6].some((a) => Math.abs(u - a) < 0.32)) return false
    if (stair && (u < 3.44 || u > 4.96 || v > 10.23)) return false
  }
  return !fixtures[playerState.upstairs ? 1 : 0].some(
    ([a, b, w, d]) => Math.abs(u - a) < w && Math.abs(v - b) < d,
  )
}

function plazaHeight(u, t) {
  if (Math.abs(u) <= 20 && t <= 3.2) return terrace
  if (t <= 5.36 && ((u >= -6 && u <= 2.8) || (u >= -13.9 && u <= -6.1)))
    return 0.14 * (6 - Math.floor((t - 3.2) / 0.36))
  if (u >= 2.8 && u <= 16.5 && t <= 5.03) return clamp((16.5 - u) * 0.07, 0, 0.84)
  return 0
}

function animateShops(dt) {
  spit.rotation.y += dt * 1.15
  for (let g of gates) {
    const open =
      (g.u !== 0 || playerState.shop || (minute() >= 480 && minute() < 1320)) &&
      !playerState.upstairs &&
      (playerState.out || playerState.shop) &&
      Math.abs(playerState.x + 8) < 2.06 &&
      Math.abs(playerState.z + 71 - g.u) < 1.36
    g.slide = clamp(g.slide + (open ? 1 : -1) * dt * 2.45, 0, 1)
    g.leaves.forEach((o, i) => (o.position.x = g.u + (i ? 1 : -1) * (0.47 + 0.93 * g.slide)))
  }
}

function fireEngine(x, z) {
  block(x, z, 7.79, 2.51)
  at(x, 0, z, PI / 2, () => {
    box(0, 0.745, 0, 2.429, 0.577, 7.71, graphite)
    box(0, 1.981, 2.594, 2.48, 2.206, 2.278, engineRed)
    box(0, 1.987, -1.194, 2.442, 2.136, 5.209, engineRed)
    box(0, 2.388, 3.751, 2.252, 0.959, 0.073, motorGlass)
    box(0, 2.388, 3.803, 0.082, 0.961, 0.053, graphite)
    box(0, 1.76, 3.811, 2.482, 0.273, 0.087, pale)
    box(0, 0.739, 3.879, 2.56, 0.376, 0.187, metal)
    for (let j = 0; j < 5; j++) box(0, 1.023 + j * 0.106, 3.754, 1.23, 0.062, 0.103, graphite)
    for (let s of [-1, 1]) {
      box(s * 0.946, 1.238, 3.76, 0.475, 0.271, 0.094, lamp)
      box(s * 0.783, 3.227, 2.876, 0.415, 0.194, 0.32, blueLens)
      box(s * 1.251, 2.411, 2.581, 0.069, 0.874, 1.84, motorGlass)
      box(s * 1.253, 1.758, 2.57, 0.081, 0.24, 2.28, pale)
      bar(s * 1.176, 2.71, 3.52, s * 1.49, 2.71, 3.52, 0.031, black)
      box(s * 1.49, 2.498, 3.52, 0.126, 0.393, 0.187, graphite)
      for (let a of [-2.91, -1.184, 0.542]) {
        for (let i = 0; i < 11; i++) box(1.236 * s, 1.364 + i * 0.135, a, 0.074, 0.125, 1.52, steel)
        box(1.296 * s, 1.567, a, 0.07, 0.043, 0.492, black)
      }
      for (let a of [-2.751, -1.35, 2.587]) {
        bar(s * 1.027, 0.604, a, s * 1.314, 0.604, a, 0.606, 0x101115)
        bar(s * 1.304, 0.604, a, s * 1.355, 0.604, a, 0.339, metal)
        bar(s * 1.347, 0.604, a, s * 1.376, 0.604, a, 0.17, graphite)
      }
      bar(s * 0.51, 3.244, -3.673, s * 0.51, 3.244, 2.366, 0.054, metal)
    }
    for (let j = 0; j < 18; j++)
      bar(-0.51, 3.244, -3.54 + j * 0.339, 0.51, 3.244, -3.54 + j * 0.339, 0.033, steel)
    spot(0, 0.038, 0, 4, 9)
  })
}

function shelter(X, Z, a) {
  stops.push([X, Z])
  at(X, 0, Z, a, () => {
    box(0, 0.052, 0, 8.16, 0.104, 2.87, concrete)
    for (let a of [-3.72, -1.24, 1.24, 3.72]) bar(a, 0.1, -1, a, 2.761, -1, 0.074, steel)
    const glass = glazingMaterial(0x385358, 0.66)
    for (let a of [-2.48, 0, 2.48]) box(a, 1.392, -1, 2.37, 2.334, 0.051, glass)
    for (let a of [-3.72, 3.72]) {
      box(a, 1.394, 0, 0.063, 2.343, 1.976, glass)
      bar(a, 0.1, 1, a, 2.78, 1, 0.071, steel)
    }
    for (let j = 0; j < 8; j++) box(0, 0.61, -0.741 + j * 0.072, 5.03, 0.069, 0.06, brown)
    for (let j = 0; j < 4; j++) box(0, 0.837 + j * 0.123, -0.806, 5.034, 0.099, 0.049, brown)
    for (let a of [-2.23, 0, 2.23]) box(a, 0.342, -0.493, 0.111, 0.54, 0.56, steel)
    box(0, 2.829, 0, 8.054, 0.153, 2.663, steel)
    box(0, 2.706, 0.357, 5.581, 0.064, 0.089, coolBulb)
    label('ЗВЁЗДНАЯ', 0, 2.813, 1.341, 7.964, 0.484, 'white', '#15447b', true)
    bar(-4.69, 0, 1.37, -4.69, 3.28, 1.37, 0.046, steel)
    label('А', -4.69, 2.94, 1.45, 0.752, 0.841, 'white', '#175dc5', true)
    box(2.84, 1.83, -0.93, 1.13, 1.29, 0.069, steel)
    plaque(
      [
        'ЗВЁЗДНАЯ',
        'МАРШРУТ    ИНТЕРВАЛ',
        '16     06:00–00:00   8 мин',
        '63     05:45–23:50  12 мин',
        '186   06:10–23:40  15 мин',
        '● ─── ○ ─── ○ ─── ○',
      ],
      2.84,
      1.83,
      -0.886,
      1.07,
      1.23,
    )
    for (let j = 0; j < 13; j++)
      box(-6 + j, 0.016, 3, 0.125, 0.027, 1.43, 0xffad15).rotation.y = j % 2 ? 0.786 : -0.786
    box(-2.48, 1.39, -0.93, 2.21, 2.19, 0.079, graphite)
    label('ЗВЁЗДНАЯ', -2.48, 2.22, -0.876, 2.06, 0.39, '#fff5cd', '#302541', true)
    label('−30%', -2.48, 1.49, -0.873, 2.06, 1.09, '#fff5cd', '#a42a45', true)
    label('НА ОДЕЖДУ', -2.48, 0.68, -0.87, 2.06, 0.54, '#ffffff', '#302541', true)
  })

  solid(X - Math.sin(a) * 0.58, Z - Math.cos(a) * 0.58, 7.66, 1.12, a)
  for (const k of [-1, 1]) solid(X + k * 3.72 * Math.cos(a), Z - k * 3.72 * Math.sin(a), 0.12, 2.08, a)
}

// Intersect the actual wing axes, then offset the polyline on both sides.
function joinWings(parts) {
  const axes = parts.map(([, X, Z, W, D, a]) => ({ X, Z, W, u: Math.cos(a), v: -Math.sin(a) }))
  function end(b, s) {
    return [b.X + (s * b.u * b.W) / 2, b.Z + (s * b.v * b.W) / 2]
  }
  function joint(a, b) {
    const t = ((b.X - a.X) * b.v - (b.Z - a.Z) * b.u) / (a.u * b.v - a.v * b.u)
    return [a.X + t * a.u, a.Z + t * a.v]
  }
  const line = [end(axes[0], 1), joint(axes[0], axes[1]), joint(axes[1], axes[2]), end(axes[2], -1)]
  function edge(side) {
    return line.map(([X, Z], i) => {
      const a = axes[Math.max(0, i - 1)],
        b = axes[Math.min(i, 2)]
      const t = (side * parts[0][4]) / (2 * (1 + a.u * b.u + a.v * b.v))
      return [X - t * (a.v + b.v), Z + t * (a.u + b.u)]
    })
  }
  const poly = edge(1).concat(edge(-1).reverse())
  let area = 0,
    cx = 0,
    cz = 0
  poly.forEach(([X, Z], i) => {
    const [U, V] = poly[(i + 1) % poly.length],
      r = X * V - Z * U
    area += r
    cx += (X + U) * r
    cz += (Z + V) * r
  })
  return { poly, X: cx / (3 * area), Z: cz / (3 * area) }
}

function offsetRoute(distance) {
  return route.map(([x, z], i) => {
    const a = route[(i + route.length - 1) % route.length],
      b = route[(i + 1) % route.length]
    const dx = b[0] - a[0],
      dz = b[1] - a[1],
      k = distance / Math.hypot(dx, dz)
    return [x - dz * k, z + dx * k]
  })
}

function sector(X, Z) {
  return Math.floor(X / 48) + ',' + Math.floor(Z / 48)
}

function solid(X, Z, w, d, a = 0) {
  const c = Math.cos(a),
    s = Math.sin(a),
    r = Math.hypot(w, d) / 2 + 0.4
  for (let i = Math.floor((X - r) / 48); i <= Math.floor((X + r) / 48); i++)
    for (let j = Math.floor((Z - r) / 48); j <= Math.floor((Z + r) / 48); j++) {
      const k = i + ',' + j
      if (!solids.has(k)) solids.set(k, [])
      solids.get(k).push([X, Z, w / 2, d / 2, c, s])
    }
}

function obstructed(X, Z, p = 0.24) {
  return solids
    .get(sector(X, Z))
    ?.some(
      ([u, v, w, d, c, s]) =>
        Math.abs((X - u) * c - (Z - v) * s) < w + p && Math.abs((X - u) * s + (Z - v) * c) < d + p,
    )
}

// Closed, one-way distance tables. Each lane uses its own arc length, including
// the transitions between the three perimeter streets.
function trafficLane(side) {
  const pts = offsetRoute(side * 4.12)
  if (side < 0) pts.reverse()
  const lengths = [0],
    count = pts.length
  for (let i = 0; i < count; i++) {
    const a = pts[i],
      b = pts[(i + 1) % count]
    lengths.push(lengths[i] + Math.hypot(a[0] - b[0], a[1] - b[1]))
  }
  const total = lengths[count],
    wrap = (s) => ((s % total) + total) % total
  function sample(distance, out) {
    const d = wrap(distance)
    let i = 0,
      j = count
    while (j - i > 1) {
      const k = (i + j) >> 1
      if (lengths[k] <= d) i = k
      else j = k
    }
    const a = pts[i],
      b = pts[(i + 1) % count],
      l = lengths[i + 1] - lengths[i],
      dx = (b[0] - a[0]) / l,
      dz = (b[1] - a[1]) / l
    out.x = a[0] + dx * (d - lengths[i])
    out.z = a[1] + dz * (d - lengths[i])
    out.dx = dx
    out.dz = dz
    return out
  }
  function nearest(x, z) {
    let best = Infinity,
      d = 0
    for (let i = 0; i < count; i++) {
      const a = pts[i],
        dist = (a[0] - x) ** 2 + (a[1] - z) ** 2
      if (dist < best) {
        best = dist
        d = lengths[i]
      }
    }
    return { d, dist: Math.sqrt(best) }
  }
  return { total, wrap, sample, nearest, halts: [], units: [] }
}

function routeSign(id, x, y, z, w, h, angle) {
  if (!routeBoards.has(id)) {
    const map = canvas(256, 96, (c, W, H) => {
      c.fillStyle = '#0c0d0e'
      c.fillRect(0, 0, W, H)
      c.font = '900 96px Tsap-Tsarap, sans-serif'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.shadowColor = '#ff8400'
      c.shadowBlur = 6
      c.fillStyle = '#ff9f20'
      c.fillText(id, 128, 50)
      c.fillStyle = '#120c06a8'
      for (let i = 0; i < 256; i += 4) c.fillRect(i, 0, 0.9, H)
      for (let j = 0; j < 96; j += 4) c.fillRect(0, j, W, 0.9)
    })
    routeBoards.set(id, new T.MeshBasicMaterial({ map, color: new T.Color(2.4, 2.1, 1.8) }))
  }
  obj(new T.PlaneGeometry(w, h), routeBoards.get(id), x, y, z).rotation.y = angle
}

function cityBus(id, doors) {
  rounded(0, 0.82, 0, 2.46, 0.98, 10.64, azure)
  // Leave the window band open. The seat backs and grab poles read through smoked panes.
  box(0, 2.75, 0, 2.44, 0.24, 10.55, trimBus)
  box(0, 1.311, 0, 2.32, 0.026, 10.45, 0x40515b)
  for (const s of [-1, 1]) {
    box(s * 0.48, 2.62, 0, 0.071, 0.04, 9.99, busStrip)
    bar(s * 0.57, 2.38, -4.87, s * 0.57, 2.38, 4.85, 0.022, safetyBus)
    for (let i = 0; i < 10; i++) {
      const z = -5.13 + i * 1.14
      box(s * 1.19, 1.94, z, 0.082, 1.49, 0.084, trimBus)
      if (i === 9) continue
      const row = z + 0.57
      if (s > 0 && [0, 4, 8].includes(i)) continue
      const seat = i === 0 ? graphite : id === 63 ? 0x38758a : 0x385580
      box(s * 0.849, 1.356, row, 0.55, 0.102, 0.47, seat)
      box(s * 0.849, 1.647, row + 0.22, 0.55, 0.672, 0.093, seat).rotation.x = 0.1
      bar(s * 0.59, 1.95, row + 0.276, s * 1.1, 1.95, row + 0.276, 0.022, safetyBus)
      if (i % 2 === 1) {
        bar(s * 0.57, 1.29, row + 0.3, s * 0.57, 2.64, row + 0.3, 0.024, safetyBus)
        bar(s * 0.57, 2.38, row, s * 0.57, 2.19, row, 0.014, trimBus)
        box(s * 0.57, 2.17, row, 0.043, 0.039, 0.159, safetyBus)
      }
    }
    for (const k of [-1, 1]) box(s * 1.17, 1.96, k * 5.2, 0.14, 1.47, 0.18, azure)
  }
  box(-0.81, 1.39, -5.01, 0.71, 0.24, 0.31, trimBus)
  bar(-0.81, 1.4, -5, -0.81, 1.61, -4.86, 0.037, trimBus)
  rim(-0.81, 1.61, -4.86, 0.19, 0.026, graphite).rotation.x = -0.8
  rounded(0, 2.944, 0, 2.51, 0.236, 10.63, transitWhite)
  for (const z of [-2.25, 1.74]) {
    rounded(0, 3.154, z, 1.78, 0.24, 2.37, transitWhite)
    for (let i = 0; i < 11; i++) box(0, 3.28, z + 0.16 * i - 0.8, 1.14, 0.026, 0.067, graphite)
  }
  for (const s of [-1, 1]) {
    box(0, 1.867, s * 5.264, 2.34, 1.427, 0.118, passengerGlass)
    box(0, 2.696, s * 5.291, 2.21, 0.38, 0.059, trimBus)
    routeSign(id, 0, 2.697, s * 5.33, 1.15, 0.366, s < 0 ? PI : 0)
    box(0, 0.498, s * 5.324, 2.41, 0.138, 0.059, trimBus)
    box(0, 0.983, s * 5.328, 2.37, 0.094, 0.035, transitWhite)
    obj(plateGeo, plates[+id % 8], 0, 0.681, s * 5.348).rotation.y = s < 0 ? PI : 0
    for (const k of [-1, 1]) {
      rounded(k * 0.918, 0.776, s * 5.325, 0.435, 0.229, 0.09, trimBus)
      for (const j of [-1, 1])
        disc(k * 0.918 + j * 0.095, 0.779, s * 5.386, 0.071, 0.036, s < 0 ? lowBeam : tailOn)
      box(k * 1.04, 2.62, s * 5.321, 0.14, 0.035, 0.038, s < 0 ? lowBeam : tailOn)
    }
    box(s * 1.223, 2.82, 0, 0.04, 0.114, 10.37, azure)
    box(s * 1.237, 1.047, 0, 0.028, 0.129, 10.46, transitWhite)
    for (let j = 0; j < 9; j++) {
      const z = -4.56 + j * 1.139
      if (s > 0 && [0, 4, 8].includes(j)) continue
      const left = s > 0 && j === 1 ? -3.82 : s > 0 && j === 5 ? 0.37 : z - 0.536
      const right = s > 0 && j === 3 ? -0.93 : s > 0 && j === 7 ? 3.62 : z + 0.536
      const center = (left + right) / 2
      box(s * 1.222, 1.983, center, 0.041, 1.393, right - left, passengerGlass)
      box(s * 1.25, 2.566, center, 0.014, 0.028, right - left, 0x70858d)
      box(s * 1.248, 2.63, center, 0.012, 0.02, 0.66, busStrip)
    }
    routeSign(id, s * 1.268, 2.233, -3.39, 0.81, 0.298, (s * PI) / 2)
    for (const z of [-3.02, 3.08]) {
      bar(s * 1.198, 0.534, z, s * 1.26, 0.534, z, 0.617, trimBus)
      for (let j = 0; j < 10; j++) {
        const a = (j * PI) / 10,
          b = a + PI / 10
        bar(
          s * 1.253,
          0.51 + 0.61 * Math.sin(a),
          z + 0.61 * Math.cos(a),
          s * 1.253,
          0.51 + 0.61 * Math.sin(b),
          z + 0.61 * Math.cos(b),
          0.036,
          azure,
        )
      }
    }
    for (let j = 0; j < 6; j++) box(s * 1.242, 0.562 + j * 0.056, 4.479, 0.02, 0.032, 1.031, graphite)
    bar(s * 1.14, 2.64, -5.22, s * 1.504, 2.64, -5.37, 0.035, trimBus)
    rounded(s * 1.494, 2.431, -5.34, 0.154, 0.406, 0.207, trimBus)
    bar(s * 0.82, 1.222, -5.345, s * 0.095, 1.719, -5.346, 0.017, graphite)
  }
  box(1.206, 1.947, 4.99, 0.084, 1.428, 0.21, trimBus)
  for (const z of [-4.47, -0.28, 4.27]) {
    box(1.265, 0.825, z, 0.034, 1.034, 1.38, trimBus)
    for (const k of [-1, 1]) box(1.265, 1.96, z + k * 0.66, 0.034, 1.54, 0.064, trimBus)
    for (const s of [-1, 1]) {
      const parent = drawing.root,
        leaf = group(1.292, 1.5, z + 0.326 * s)
      drawing.root = leaf
      for (const k of [-1, 1]) box(0, 0, k * 0.29, 0.034, 2.314, 0.049, graphite)
      box(0, 1.097, 0, 0.034, 0.12, 0.624, graphite)
      box(0, -0.799, 0, 0.034, 0.719, 0.624, graphite)
      box(0.026, 0.307, 0, 0.024, 1.49, 0.513, passengerGlass)
      box(0.03, -0.814, 0, 0.025, 0.621, 0.513, azure)
      box(0.044, -0.408, 0, 0.034, 0.059, 0.522, safetyBus)
      batch(drawing.root)
      dynamic(drawing.root)
      doors.push({ leaf, s, z: leaf.position.z })
      drawing.root = parent
    }
  }
}

function roadUser(index, bus, id) {
  const keep = drawing.root,
    body = group(),
    doors = [],
    wheels = [],
    style = index % 2
  drawing.root = body
  if (bus) cityBus(id, doors)
  else {
    if (index % 7 === 0) deliveryVan(lacquers[3])
    else
      for (const [g, m] of movingBodies[style]) {
        obj(
          g,
          m === carPaint
            ? lacquers[(index * 5 + id) % 8]
            : m === frontLens
              ? lowBeam
              : m === tailLens
                ? tailOn
                : m,
          0,
          0,
          0,
        )
      }
    for (const s of [-1, 1]) obj(plateGeo, plates[index % 8], 0, 0.469, 2.115 * s).rotation.y = s < 0 ? PI : 0
  }
  const half = bus ? 5.39 : 2.14
  for (const s of [-1, 1]) halo(s * (bus ? 0.92 : 0.63), bus ? 0.78 : 0.7, -half - 0.04, 0.82, 0xffcb8b)
  spot(0, 0.018, -half - 2.1, 4.22, 6.41, 0xffdd9d, 0.22)
  spot(0, 0.013, half + 0.39, 2.44, 1.92, 0xff3117, 0.09)
  obj(shadeGeo, carShade, 0, 0.016, 0).rotation.x = -PI / 2
  if (bus) body.children[body.children.length - 1].scale.set(1.2, 2, 1)
  batch(body)
  for (const s of [-1, 1])
    for (const a of [-1, 1]) {
      const wheel = rollingWheel.clone(),
        size = bus ? 1.52 : 1
      wheel.scale.setScalar(size)
      wheel.position.set(s * (bus ? 1.13 : 0.835), 0.335 * size, bus ? (a < 0 ? -3.02 : 3.08) : 1.31 * a)
      body.add(wheel)
      wheels.push(wheel)
    }
  body.traverse((o) => {
    o.userData.move = true
    o.userData.rolling = true
  })
  drawing.root = keep
  return {
    body,
    doors,
    wheels,
    bus,
    id,
    half,
    radius: bus ? 0.51 : 0.335,
    cruise: bus ? 10.3 : 11.2 + (index % 4) * 0.8,
  }
}

// Film vehicles share the fleet's geometry and materials, never its position or door state.
export function filmBus(id) {
  return roadPool.find((unit) => unit.bus && unit.id === id).body.clone()
}

function setTrafficLevel() {
  const count = presets[tier].traffic
  for (const unit of roadPool) unit.body.visible = false
  let busIndex = 0,
    carIndex = 6
  for (const [i, lane] of lanes.entries()) {
    lane.units = []
    const start = lane.nearest(i ? -38 : -46, i ? -54 : -91).d
    for (let j = 0; j < count; j++) {
      const isBus =
        j === 0 ||
        (j === Math.floor(count / 2) && (!i || tier > 0)) ||
        (tier > 1 && j === Math.floor(count * 0.78))
      const u = roadPool[isBus ? busIndex++ : carIndex++]
      const d = lane.wrap(start + (lane.total * (j + (j ? Math.sin(j * 3.75 + i) * 0.14 : 0))) / count)
      Object.assign(u, {
        d,
        pos: u.pos ?? {},
        v: u.cruise,
        spin: 0,
        station: lane.halts.findIndex((h) => h > d),
        wait: 0,
        opening: 0,
      })
      if (u.station < 0) u.station = 0
      lane.units.push(u)
    }
  }
  driveTraffic(0)
}

function inTraffic(X, Z) {
  return lanes.some((lane) =>
    lane.units.some((u) => {
      const dx = X - u.pos.x,
        dz = Z - u.pos.z
      return (
        Math.abs(dx * u.pos.dx + dz * u.pos.dz) < u.half + 0.23 &&
        Math.abs(dx * u.pos.dz - dz * u.pos.dx) < (u.bus ? 1.56 : 1.26)
      )
    }),
  )
}

// Position stays on the vehicle for collision tests. Only two additional
// samples are needed at a time for braking and wheelbase orientation.
const frontSample = {},
  rearSample = {}
function driveTraffic(dt) {
  for (const lane of lanes) {
    const { units, sample, wrap } = lane
    for (let left = dt; left > 1e-6; left -= 0.04) {
      const step = Math.min(left, 0.04)
      for (let i = 0; i < units.length; i++) {
        const u = units[i]
        const next = units[(i + 1) % units.length],
          gap = wrap(next.d - u.d) - u.half - next.half - 3
        const ahead = sample(u.d + 12, frontSample),
          pos = sample(u.d, u.pos)
        const corner = 1 - (pos.dx * ahead.dx + pos.dz * ahead.dz)
        let target = Math.min(
          u.cruise,
          Math.sqrt(Math.max(0, next.v * next.v + 4.4 * (gap - u.v * 0.95))),
          corner > 0.075 ? 5.1 : 15,
        )
        let limit = Math.max(0, gap)
        if (playerState.out) {
          const dx = playerState.x - pos.x,
            dz = playerState.z - pos.z,
            along = dx * pos.dx + dz * pos.dz
          if (along > 0 && along < 26 && Math.abs(dx * pos.dz - dz * pos.dx) < (u.bus ? 1.61 : 1.32)) {
            limit = Math.min(limit, Math.max(0, along - u.half - 1.6))
            target = Math.min(target, Math.sqrt(5 * limit))
          }
        }
        if (u.bus) {
          const raw = wrap(lane.halts[u.station] - u.d),
            distance = raw > lane.total - 0.01 ? 0 : raw
          if (u.wait > 0) {
            u.wait = Math.max(0, u.wait - step)
            target = limit = 0
            if (!u.wait) u.station = (u.station + 1) % lane.halts.length
          } else {
            target = Math.min(target, Math.sqrt(distance * 3.63))
            limit = Math.min(distance, limit)
            if (distance < 0.024) {
              u.wait = 6 + (u.id % 5) * 0.49
              target = limit = 0
            }
          }
          u.opening = clamp(u.opening + (u.wait > 0.8 ? 1 : -1) * step * 1.5, 0, 1)
        }
        u.v = clamp(target, Math.max(0, u.v - step * 3.1), u.v + step * (u.bus ? 1.39 : 2.03))
        const travel = Math.min(limit, u.v * step)
        if (travel >= limit) u.v = 0
        u.d = wrap(u.d + travel)
        u.spin = (u.spin - travel / u.radius) % (2 * PI)
      }
    }
    for (const u of units) {
      const p = sample(u.d, u.pos)
      u.body.visible =
        yard.visible &&
        Math.hypot(p.x - cam.position.x, p.z - cam.position.z) < Math.min(cam.far, presets[tier].radius) + 6
      if (!u.body.visible) continue
      const a = sample(u.d - u.half * 0.64, rearSample),
        b = sample(u.d + u.half * 0.64, frontSample)
      u.body.position.set(p.x, 0, p.z)
      u.body.rotation.y = Math.atan2(a.x - b.x, a.z - b.z)
      for (const wheel of u.wheels) wheel.rotation.x = u.spin
      for (const door of u.doors) door.leaf.position.z = door.z + door.s * u.opening * 0.582
    }
  }
}

function trackTexture(tex) {
  if (!tex?.isCanvasTexture) return
  const src = tex.source
  if (!sources.has(src)) {
    // Keep only the highest usable resolution for subsequent quality changes.
    let original = tex.image
    const scale = 512 / Math.max(original.width, original.height)
    if (scale < 1) {
      const small = document.createElement('canvas')
      small.width = Math.max(1, Math.round(original.width * scale))
      small.height = Math.max(1, Math.round(original.height * scale))
      small.getContext('2d').drawImage(original, 0, 0, small.width, small.height)
      original = small
    }
    sources.set(src, { original, views: new Set() })
  }
  sources.get(src).views.add(tex)
}

let asphaltQuality
function applyQuality() {
  asphaltQuality?.(tier)
  const cap = presets[tier].texture
  if (tier !== 0) for (const { mesh } of detailRanges) mesh.visible = true
  for (const o of qualityExtras) o.visible = tier > 0
  for (const [o, count] of foliageCounts) o.count = tier === 0 ? Math.ceil(count * 0.66) : count
  for (const [src, { original, views }] of sources) {
    const scale = Math.min(1, cap / Math.max(original.width, original.height))
    const w = Math.max(1, Math.round(original.width * scale)),
      h = Math.max(1, Math.round(original.height * scale))
    if (src.data.width === w && src.data.height === h) continue
    if (scale === 1) src.data = original
    else {
      const copy = document.createElement('canvas')
      copy.width = w
      copy.height = h
      const c = copy.getContext('2d')
      c.imageSmoothingQuality = 'high'
      c.drawImage(original, 0, 0, w, h)
      src.data = copy
    }
    for (const t of views) {
      t.dispose()
      t.needsUpdate = true
    }
  }
  for (const light of [moon, beam]) {
    const shadow = light.shadow,
      size = tier === 3 ? 1024 : 512
    if (shadow.map && (!r.shadowMap.enabled || shadow.mapSize.x !== size)) {
      shadow.map.dispose()
      shadow.map = null
    }
    shadow.mapSize.set(size, size)
    shadow.needsUpdate = true
  }
  beam.castShadow = false
  drawing.lastShadow = ''
  setTrafficLevel()
  skyDome.scale.setScalar(cam.far * 0.94)
  motes.visible = glints.visible = tier > 0
  for (const g of [dust, beamDust, suspended, flecks])
    g.setDrawRange(0, Math.floor(g.attributes.position.count * [0, 0.23, 0.58, 1][tier]))
}

async function buildWorld(progress) {
  const brick = surface('brick', '#E2C265', 1.44)
  white = surface('brick', '#ddd7bf', 1.44)
  const tile = surface('tile', '#99938a', 1.6)
  const floor = surface('stone', '#847970', 1.9)
  const iron = surface('steel', '#9a9694', 1.3)

  const paintSeed = drawing.seed
  const base = surface('brick', '#4A4E54', 1.44)

  drawing.seed = paintSeed

  steel = tint(iron, 0xa9bec5)
  brown = tint(iron, 0x834635)
  black = tint(iron, 0x5f5554)
  const ceil = tint(floor, 0xffffff)
  red = tint(iron, 0xa82215)

  mats = {}
  flat = (color, power = 1) => new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power) })
  lamp = flat(0xffe7b0, 5)
  ruby = flat(0xff1805, 5)
  green = flat(0x54ff94, 4)
  metal = new T.MeshStandardMaterial({ color: 0xb4a997, roughness: 0.61, metalness: 0.26 })

  drawing.root = scene

  cube = new T.BoxGeometry()
  tube = new T.CylinderGeometry(1, 1, 1, 12)
  ball = new T.SphereGeometry(1, 12, 8)

  boxes = {}

  shadow = canvas(128, 128, (c) => {
    let g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, '#fff')
    g.addColorStop(1, '#fff0')
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })

  hallDoors = []
  motions = new Map()
  panelButtons = []

  lobbyLeaves = []

  // Metres. The landing uses q = world Z minus the entrance centre.
  // The four bays are 9.6 m wide, projected 4 m from the original wall.
  front = 10.5
  bayMin = -5.55
  bayMax = 4.05

  // Clear dimensions in metres, measured between finished wall faces.
  // Keep the shaft at X=6.34. The steel screen stands 80 cm closer to the street.
  endWall = 6.34 + 0.8
  streetWall = front

  const entryAxis = -3.75
  lobbyBack = -5.38
  const lobbyEnd = -1.6

  // Full sheet span, with a masonry return separating it from the lift.
  farWall = lobbyBack
  sideWall = -1.94
  const clearWidth = sideWall - farWall

  vestibule = { width: clearWidth, length: streetWall - 0.09 - endWall, centre: entryAxis }

  pivotX = 0.44
  jambX = -0.44
  leafWidth = pivotX - jambX - 0.043

  outerX = streetWall + 0.053
  radius = 0.205

  liftZ = -0.52
  liftScale = 0.8
  windowZ = 1.6
  hopperX = 7.86
  hopperZ = 2.7

  lastKnock = -Infinity

  blackVoid = flat(0x060507)

  floors = []
  bells = []
  chutes = []
  doors = []
  const wall = 1.31

  // Closed rectangular mouldings. Cross sections run inward from the outer arris.
  profiles = new Map()

  rings = new Map()

  brass = new T.MeshStandardMaterial({ color: 0xdca96a, roughness: 0.56, metalness: 0.31 })

  coolBulb = flat(0xd5ebff, 3.8)
  oldBulb = flat(0xffdb94, 4)

  sash = new T.MeshStandardMaterial({ color: 0xeee9da, roughness: 0.58 })

  stairGlass = glazingMaterial(0x465b6b, 0.65)

  stairGlass.emissive.set(0x1e2b38)

  stairGlass.emissiveIntensity = 0.17

  // Single continuous glazed opening through the deep masonry reveal.
  sashWidth = 1.02
  sashBottom = 0.48
  sashTop = 2.62

  // Keep the whole well visible through the rails independently of floor culling.
  stairCore = group()

  for (let f = 1; f <= 9; f++) {
    let y = 3 * f - 1.5,
      g = group(0, y, 0)
    drawing.root = g
    floors.push(g)
    box(0, -0.06, 0, 2.72, 0.12, 15.2, floor)
    box(0, 2.91, 0, 2.72, 0.12, 15.2, ceil)
    function wallPart(x, z, w, d) {
      box(x, 1.425, z, w, 2.85, d, brick)
      box(x, 0.157, z, w + 0.009, 0.314, d + 0.009, base)
      box(x, 0.041, z, w + 0.04, 0.082, d + 0.04, steel)
      box(x, 0.311, z, w + 0.032, 0.033, d + 0.032, base)
      box(x, 0.33, z, w + 0.022, 0.013, d + 0.022, steel)
      box(x, 2.818, z, w + 0.08, 0.057, d + 0.08, ceil)
      box(x, 2.771, z, w + 0.045, 0.034, d + 0.045, ceil)
    }
    wallPart(-1.39, 0, 0.16, 15.2)
    for (let s of [-1, 1]) {
      wallPart(1.39, s * 4.55, 0.16, 5.9)
      wallPart(0, s * 7.58, 2.8, 0.16)
      wallPart(-1.18, s * 4.87, 0.31, 0.36)
      for (let x of [-1.15, 1.15]) {
        bar(x, 0, s * 7.32, x, 2.85, s * 7.32, 0.056, steel)
        for (let a of [0.39, 2.52]) bar(x, a, s * 7.32, x, a + 0.06, s * 7.32, 0.068, black)
      }
      bar(-1.28, 2.48, 0, -1.28, 2.48, s * 7.5, 0.027, steel)
      bar(1.27, 2.56, s * 1.6, 1.27, 2.56, s * 7.5, 0.022, steel)
      lampCase(0.38, s * 3.91)
    }
    lampCase(-0.33, 0)
    let num = 111 + (f - 1) * 7
    let coords = [
      [0, 7.49, PI],
      [1.3, 4.87, -PI / 2],
      [0, -7.49, 0],
      [-1.3, 0, PI / 2],
      [-1.3, 6.38, PI / 2],
      [1.3, -5.52, -PI / 2],
      [-1.3, -6.38, PI / 2],
    ]
    coords.forEach(([x, z, a], i) => {
      door(num + i, x, z, a)
      bells.push({ x, z, y, n: num + i })
    })
    at(1.3, 0, -3.47, -PI / 2, () => {
      box(0, 1.91, 0.077, 0.62, 0.79, 0.15, steel)
      box(0, 1.91, 0.16, 0.56, 0.72, 0.027, black)
      box(0, 1.91, 0.18, 0.544, 0.702, 0.03, steel)
      for (let i = 0; i < 5; i++) box(0.09, 2.13 - i * 0.023, 0.198, 0.24, 0.011, 0.01, black)
      let sign = label(' ', 0, 1.88, 0.201, 0.19, 0.19)
      let ctx = sign.material.map.image.getContext('2d')
      ctx.fillStyle = '#ffbf26'
      ctx.beginPath()
      ctx.moveTo(256, 11)
      ctx.lineTo(8, 463)
      ctx.lineTo(504, 463)
      ctx.fill()
      ctx.fillStyle = '#131211'
      ctx.fill(new Path2D('M250 152 L330 152 257 269 315 246 210 413 245 300 189 320 Z'))
      for (let x of [-0.23, -0.155, 0.145]) bar(x, 2.28, 0.063, x, 2.85, 0.063, 0.021, steel)
    })
    if (f === 6) {
      personal = group()
      drawing.root = personal
      bike()
      batch(personal)
      dynamic(personal)
      drawing.root = g
    }

    for (let s of [-1, 1]) {
      spot(s * 1.33, 0.004, 0, 0.94, 25, 0, 0.74)
      spot(0, 0.004, s * 7.49, 4, 0.95, 0, 0.74)
    }
    // The upper flight meets the roof at a higher level than the lift landing.
    drawing.root = stairCore
    const flight = group(0, y, 0)
    drawing.root = flight
    if (f === 9) {
      box(2.53, 2.245, 0, 2.54, 0.18, 3.54, ceil)
      box(1.34, 2.53, 0, 0.16, 0.75, 3.35, brick)
      box(3.75, 1.82, 0, 0.16, 1.0, 3.5, brick)
      box(4.99, 1.405, 0.55, 2.74, 0.18, 4.4, ceil)
      box(1.42, 1.4, 0.79, 0.17, 2.84, 1.57, brick)
    }
    box(5.016, -1.59, 0, 2.65, 0.18, 3.22, tile)
    for (let s of [-1, 1]) box(2.53, 1.5, s * 1.68, 2.41, 3, 0.16, brick)
    if (f === 1) {
      for (let s of [-1, 1]) box(2.53, -0.75, s * 1.68, 2.41, 1.5, 0.16, brick)
      box(2.53, -1.59, 0, 2.44, 0.18, 3.28, tile)
      box(1.29, -0.81, 0, 0.12, 1.38, 3.2, brick)
    }
    drawing.root = g
    const extra = f > 1 ? 1.1 : 0
    box(f > 1 ? 4.99 : 5.08, -0.01, 1.68 + extra, f > 1 ? 2.72 : 2.9, 3, 0.16, brick)
    if (f > 1) {
      box(3.65, 0, 2.15, 0.16, 3, 1.1, brick)
      box(5.04, -1.59, 2.15, 2.62, 0.18, 1.1, tile)
    }
    drawing.root = flight
    for (let s of [-1, 1]) {
      if (f === 9 && s === -1) continue
      let low = s === 1 ? -1.5 : 0
      for (let i = 0; i < 9; i++) {
        let x = 1.31 + ((i + 0.5) * 2.4) / 9,
          h = low + (s === 1 ? 9 - i : i + 1) / 6
        box(x, h - 0.136, -s * 0.925, 0.269, 0.272, 1.35, floor)
        box(x, h - 0.029, -s * 0.925, 0.308, 0.059, 1.35, ceil)
        let nose = x + 0.154 * s
        bar(nose, h - 0.026, -s * 0.26, nose, h - 0.026, -s * 1.601, 0.026, steel)
        for (let k of [0.08, 0.119]) box(x + k * s, h + 0.001, -s * 0.925, 0.009, 0.003, 1.3, black)
        for (let k = 0; k < 4; k++)
          box(
            x - 0.11 + rand() * 0.195,
            h + 0.001,
            -s * (0.35 + rand() * 0.94),
            0.02 + rand() * 0.048,
            0.002,
            0.003 + rand() * 0.013,
            0x59544c,
          ).rotation.y = rand()
      }
      // Half returns are swept through small circular arcs at the landing.
      for (let z of [0.29, 1.485]) {
        let Z = -z * s
        bar(1.34, 0.93, Z, 3.7, 0.93 - 1.5 * s, Z, 0.034, metal)
        for (let end of [-1, 1]) {
          let X = end < 0 ? 1.34 : 3.7,
            H = end < 0 ? 0.93 : 0.93 - 1.5 * s
          let px = X,
            py = H
          for (let j = 1; j <= 8; j++) {
            let t = (j * PI) / 8,
              nx = X + end * 0.084 * Math.sin(t),
              ny = H - 0.084 * (1 - Math.cos(t))
            bar(px, py, Z, nx, ny, Z, 0.034, metal)
            px = nx
            py = ny
          }
          bar(px, py, Z, px + 0.121 * -end, py, Z, 0.034, metal)
        }
        bar(1.34, -0.12, Z, 3.7, -0.12 - 1.5 * s, Z, 0.054, steel)
        if (z < 1) {
          for (let a = 0; a <= 18; a++) {
            const X = 1.34 + (2.36 * a) / 18,
              H = 0.93 - (1.5 * s * a) / 18
            bar(X, H - 1.05, Z, X, H, Z, a % 18 === 0 ? 0.025 : 0.012, steel)
          }
          bar(1.34, 0.13, Z, 3.7, 0.13 - 1.5 * s, Z, 0.019, metal)
          continue
        }
        for (let j = 0; j < 9; j++) {
          let a = (j + 0.5) / 9,
            X = 1.34 + 2.36 * a,
            Y = 0.93 - 1.5 * a * s
          bar(X, Y - 0.965, Z, X, Y, Z, 0.015, steel)
          bar(X, Y - 0.864, Z, X, Y - 0.8, Z, 0.025, metal)
          if (j % 3 === 1 && z > 1) bar(X, Y - 0.17, Z, X, Y - 0.17, -1.6 * s, 0.016, metal)
        }
      }
      for (let [H, W, M] of [
        [0.08, 0.314, base],
        [0.248, 0.03, steel],
        [-0.067, 0.05, black],
      ]) {
        let band = box(2.51, H - 0.75 * s, -s * 1.59, 2.839, W, 0.049, M)
        band.rotation.z = -s * Math.atan2(1.5, 2.4)
      }
      let stringer = box(2.51, -0.18 - 0.75 * s, -s * 0.29, 2.842, 0.132, 0.088, steel)
      stringer.rotation.z = -s * Math.atan2(1.5, 2.4)
    }
    // Short guards across the ends of the open well.
    for (const X of [1.34, 3.7]) {
      const H = X === 1.34 ? 0 : -1.5
      bar(X, H + 0.93, -0.29, X, H + 0.93, 0.29, 0.034, metal)
      for (let k = -2; k <= 2; k++) bar(X, H, k * 0.1, X, H + 0.93, k * 0.1, 0.014, steel)
    }
    drawing.root = g
    if (f === 1) {
      box(3.58, -0.26, 0.81, 0.25, 2.48, 1.6, brick)
      at(3.71, -1.5, 0.81, PI / 2, () => {
        box(0, 1.06, 0, 1.38, 2.12, 0.08, steel)
        box(0.51, 1.08, 0.09, 0.26, 0.08, 0.14, black)
      })
    }
    at(6.34, -1.5, liftZ, -PI / 2, () => {
      drawing.root.scale.x = liftScale
      for (let s of [-1, 1]) {
        box(s * 0.973, 1.5, -0.04, 0.706, 3, 0.17, steel)
        box(s * 0.664, 1.12, 0.077, 0.108, 2.24, 0.13, black)
        box(s * 0.615, 1.077, 0.018, 0.028, 2.154, 0.135, metal)
      }
      box(0, 2.61, -0.04, 1.24, 0.78, 0.17, steel)
      box(0, 2.205, 0.074, 1.42, 0.112, 0.14, black)
      box(0, 0.014, -0.07, 1.26, 0.028, 0.43, metal)
      mould(0, 1.122, 0.116, 1.51, 2.23, 0.103, 0.05, steel)
      for (let j = 0; j < 4; j++) box(0, 0.031, -0.18 + j * 0.081, 1.25, 0.007, 0.018, black)
      box(0.91, 1.25, 0.1, 0.184, 0.364, 0.075, black)
      mould(0.91, 1.25, 0.139, 0.182, 0.36, 0.014, 0.018, metal)
      for (let j of [-1, 1]) disc(0.91, 1.25 + j * 0.139, 0.146, 0.011, 0.019, metal)
      rim(0.91, 1.25, 0.168, 0.053, 0.008, ruby)
      oval(0.91, 1.25, 0.15, 0.058, 0.058, 0.018, metal)
      disc(0.91, 1.25, 0.173, 0.042, 0.017, black)
      hallDoors.push(sliders(-0.072))
    })
    if (f > 1) box(5.08, 0, -1.68, 2.9, 3, 0.16, brick)
    else {
      // Ground floor entrance and mailbox lobby.
      for (const [Y, H, M] of [
        [-1.59, 0.18, tile],
        [1.4, 0.19, ceil],
      ]) {
        box((3.7 + endWall) / 2, Y, (lobbyBack + lobbyEnd) / 2, endWall - 3.7, H, lobbyEnd - lobbyBack, M)
        box(
          (endWall + streetWall) / 2,
          Y,
          (farWall + sideWall) / 2,
          streetWall - endWall,
          H,
          clearWidth + 0.16,
          M,
        )
      }
      function partition(x0, x1, z0, z1) {
        const X = (x0 + x1) / 2,
          Z = (z0 + z1) / 2
        box(X, 0, Z, x1 - x0, 3, z1 - z0, brick)
        box(X, -1.356, Z, x1 - x0 + 0.012, 0.288, z1 - z0 + 0.012, base)
        box(X, -1.458, Z, x1 - x0 + 0.018, 0.084, z1 - z0 + 0.018, steel)
      }
      partition(3.57, 3.73, lobbyBack, lobbyEnd)
      partition(3.73, endWall, lobbyBack - 0.14, lobbyBack)
      const frameEnd = 0.88
      partition(endWall + 0.06, streetWall, farWall - 0.14, farWall)
      partition(endWall + 0.06, streetWall, sideWall, sideWall + 0.12)
      partition(5.54, endWall + 0.06, sideWall, sideWall + 0.14)
      partition(6.26, 6.4, sideWall + 0.14, -1.58)
      at(endWall, 0, vestibule.centre, PI / 2, () => {
        const innerZ = 0,
          frameRoot = drawing.root
        // A wide moving leaf and a narrower fixed leaf in a common red steel frame.
        const oxide = tint(iron, 0x9f4330)
        const centre = (frameEnd + jambX) / 2
        oxide.metalness = 0.22
        oxide.roughness = 0.71
        // Folded sheet panels, seams and fasteners on both faces use the door paint.
        function sheet(left, right, bottom, top) {
          const w = right - left,
            h = top - bottom,
            u = (left + right) / 2,
            v = (bottom + top) / 2
          box(u, v, 0, w, h, 0.12, oxide)
          for (const sign of [-1, 1]) {
            const z = sign * 0.064
            at(u, v, sign * 0.059, sign > 0 ? 0 : PI, () =>
              mould(0, 0, 0, w - 0.027, h - 0.035, 0.026, 0.012, oxide),
            )
            for (const a of [left + 0.044, right - 0.044])
              for (const b of [bottom + 0.056, top - 0.056])
                oval(a, b, z + sign * 0.007, 0.008, 0.008, 0.005, oxide)
          }
        }
        sheet(entryAxis - sideWall, -1.19, -1.5, 1.5)
        sheet(-1.19, jambX, -1.5, 1.5)
        sheet(frameEnd, entryAxis - farWall, -1.5, 1.5)
        sheet(jambX, frameEnd, 0.68, 1.5)
        for (const a of [jambX, frameEnd]) box(a, -0.41, innerZ, 0.074, 2.18, 0.143, oxide)
        box(centre, 0.666, innerZ, frameEnd - jambX, 0.078, 0.144, oxide)
        box(centre, -1.489, innerZ, frameEnd - jambX, 0.022, 0.152, metal)
        const fixedW = frameEnd - pivotX - 0.054
        box(pivotX + 0.015 + fixedW / 2, -0.418, innerZ, fixedW, 2.123, 0.084, oxide)
        for (const sign of [-1, 1]) {
          at(pivotX + 0.015 + fixedW / 2, -0.414, innerZ + 0.043 * sign, sign === 1 ? 0 : PI, () => {
            mould(0, 0, 0, fixedW - 0.052, 2.032, 0.032, 0.016, brown)
            box(0, 0, 0.018, 0.058, 1.917, 0.025, oxide)
          })
        }
        // Each entrance retains its own door state when the shared stairwell is relocated.
        for (let i = 0; i < 4; i++) {
          const leaf = group(pivotX, -1.5, innerZ)
          drawing.root = leaf
          const w = leafWidth,
            handle = 0.715
          box(-w / 2, 1.084, 0, w, 2.117, 0.079, oxide)
          for (const sign of [-1, 1]) {
            at(-w / 2, 1.084, sign * 0.041, sign === 1 ? 0 : PI, () =>
              mould(0, 0, 0, w - 0.071, 2.04, 0.037, 0.017, brown),
            )
            bar(-handle, 0.881, sign * 0.103, -handle, 1.285, sign * 0.103, 0.023, metal)
            for (const h of [0.881, 1.285]) bar(-handle, h, 0, -handle, h, sign * 0.103, 0.018, metal)
          }
          for (const h of [0.224, 1.807]) bar(0, h, 0.04, 0, h + 0.155, 0.04, 0.021, metal)
          dynamic(leaf)
          lobbyLeaves.push(leaf)
          drawing.root = frameRoot
        }
      })
      const corridorLight = endWall + vestibule.length / 2
      box(corridorLight, 1.245, vestibule.centre, 0.421, 0.07, 0.258, coolBulb)
      point(corridorLight, 0.87, vestibule.centre, 0xffe3b9, 1.76, 2.59)
      point(6.32, 0.897, -2.38, 0xffdfbb, 3.1, 5)
      at(3.76, -1.5, entryAxis, PI / 2, () => {
        box(0, 1.4, 0, 2.18, 1.35, 0.11, black)
        for (let i = -3; i <= 3; i++)
          for (let j = 0; j < 9; j++) {
            let a = i * 0.303,
              b = 0.826 + 0.143 * j
            box(a, b, 0.065, 0.294, 0.136, 0.047, steel)
            box(a, b + 0.031, 0.09, 0.206, 0.011, 0.006, black)
            oval(a + 0.107, b - 0.026, 0.099, 0.012, 0.012, 0.008, metal)
            if ((i + j) % 4 === 0) box(a, b + 0.025, 0.11, 0.12, 0.047, 0.01, 0xdfd1ac).rotation.z = 0.17
          }
      })
      box(5.75, 1.234, vestibule.centre, 0.7, 0.06, 0.24, lamp)
      // Each coil is mounted against an existing first-floor wall.
      function heatingCoil(feed) {
        const pipe = new T.MeshStandardMaterial({ color: 0x92979a, metalness: 0.27, roughness: 0.52 })
        const collar = tint(iron, 0xaab1b4),
          R = 0.034,
          D = 0.124
        function run(a, b, c, d, z = D, r = R) {
          bar(a, b, z, c, d, z, r, pipe)
        }
        function bend(x, y, r, start, angle, z = D) {
          const elbow = new T.TorusGeometry(r, R, 12, Math.ceil(angle * 10), angle)
          obj(elbow, pipe, x, y, z).rotation.z = start
        }
        // Supply and return lie at different depths where they cross.
        run(feed, 0.122, 2.34, 0.122)
        bend(2.34, 0.212, 0.09, -PI / 2, PI / 2)
        run(2.43, 0.212, 2.43, 1.02)
        bend(2.52, 1.02, 0.09, PI / 2, PI / 2)
        for (let j = 0; j < 4; j++) {
          const y = 1.11 - j * 0.19
          run(j === 0 ? 2.52 : 2.68, y, 3.47, y)
          if (j < 3) bend(j === 1 ? 2.68 : 3.47, y - 0.095, 0.095, j === 1 ? PI / 2 : -PI / 2, PI)
          for (const x of [2.695, 3.455]) bar(x - 0.006, y, D, x + 0.006, y, D, R + 0.003, collar)
        }
        bend(2.68, 0.45, 0.09, PI / 2, PI / 2)
        run(2.59, 0.45, 2.59, 0.34)
        bend(2.5, 0.34, 0.09, -PI / 2, PI / 2)
        bar(2.5, 0.25, D, 2.28, 0.25, 0.045, R, pipe)
        run(feed, 0.25, 2.28, 0.25, 0.045)
        for (const [y, z] of [
          [0.122, D],
          [0.25, 0.045],
        ]) {
          bar(feed, y, -0.012, feed, y, z, R, pipe)
          oval(feed, y, z, R, R, R, pipe)
        }
        for (const x of [2.85, 3.29]) {
          box(x, 0.825, 0.093, 0.027, 0.644, 0.023, pipe)
          for (const y of [0.54, 1.11]) {
            box(x, y, 0.012, 0.09, 0.116, 0.024, collar)
            bar(x, y, 0, x, y, D, 0.015, pipe)
          }
        }
        run(feed, 0, feed, 2.81, 0.079, 0.019)
        for (const y of [0.48, 1.64, 2.5]) {
          bar(feed, y, 0, feed, y, 0.079, 0.012, collar)
          bar(feed, y - 0.02, 0.079, feed, y + 0.02, 0.079, 0.026, collar)
        }
        for (const x of feed < 1 ? [0.95, 1.77] : [])
          for (const [y, z] of [
            [0.122, D],
            [0.25, 0.045],
          ]) {
            bar(x, y, 0, x, y, z, 0.014, collar)
            bar(x - 0.024, y, z, x + 0.024, y, z, 0.041, collar)
          }
        spot(3.08, 0.82, 0.014, 1.56, 1.25, 0, 0.34, true)
      }
      // Shorten the supply runs to keep both risers on their wall sections.
      at(1.65, -1.5, farWall, 0, () => heatingCoil(2.19))
      at(8.02, -1.5, 1.6, PI, () => heatingCoil(1.94))
      point(5.07, 0.8, -4.05, 0xffefd7, 2.6, 3.94)
    }
    at(0, 0, extra, 0, () => {
      if (f > 1) {
        for (let h of [-1.26, -1.12, -0.98, -0.84]) bar(4.64, h, 1.442, 5.72, h, 1.442, 0.041, steel)
        for (let a of [4.64, 5.72]) bar(a, -1.26, 1.442, a, -0.84, 1.442, 0.041, steel)
      }
      for (let a of [4.76, 4.83]) bar(a, 0.53, 1.514, a, 1.5, 1.514, 0.017, black)
      box(4.81, 0.51, 1.49, 0.26, 0.238, 0.13, steel)
      for (let i = 0; i < 3; i++)
        bar(4.81, 0.565 + i * 0.04, 1.48, 6.28, 0.565 + i * 0.04, 1.48, 0.014, black)
    })
    at(-1.285, 0, 2.68, PI / 2, () => {
      box(0.43, 1.21, 0.02, 0.105, 0.105, 0.04, ceil)
      box(0.43, 1.21, 0.049, 0.07, 0.065, 0.022, steel)
    })
    if (f === 1) {
      // No opening, recess or interaction on the entrance level.
      box(6.34, 0, 1.066, 0.17, 3, 1.096, brick)
      box(6.33, -1.35, 1.066, 0.18, 0.3, 1.096, base)
      box(6.317, -1.46, 1.066, 0.18, 0.08, 1.096, steel)
    } else {
      // Walkable upper landing between the shaft and the flat chute wall.
      box(8.42, -1.59, 1.61, 4.14, 0.18, 2.18, tile)
      box(8.42, 1.405, 1.61, 4.14, 0.18, 2.18, ceil)
      function returnWall(x0, x1, z0, z1) {
        const x = (x0 + x1) / 2,
          z = (z0 + z1) / 2
        box(x, 0, z, x1 - x0, 3, z1 - z0, brick)
        box(x, -1.35, z, x1 - x0 + 0.012, 0.3, z1 - z0 + 0.012, base)
      }
      returnWall(6.34, 10.41, 0.422, 0.566)
      returnWall(6.35, 10.41, hopperZ, hopperZ + 0.16)
      // Deep masonry reveals, sloped exterior flashing and projecting interior sill.
      at(front - 0.58, -1.5, windowZ, -PI / 2, () => {
        const jamb = (2.2 - sashWidth) / 2
        for (const sign of [-1, 1]) box((sign * (sashWidth + jamb)) / 2, 1.5, -0.245, jamb, 3, 0.49, brick)
        box(0, sashBottom / 2, -0.245, sashWidth, sashBottom, 0.49, brick)
        box(0, (3 + sashTop) / 2, -0.245, sashWidth, 3 - sashTop, 0.49, brick)
        box(0, 0.15, 0.007, 2.2, 0.3, 0.02, base)
        const sillBack = -0.489,
          sillFront = 0.04
        box(
          0,
          sashBottom + 0.01,
          (sillBack + sillFront) / 2,
          sashWidth + 0.11,
          0.04,
          sillFront - sillBack,
          sash,
        )
        box(0, sashBottom - 0.012, sillFront - 0.009, sashWidth + 0.11, 0.044, 0.018, sash)
        spot(0, 1.54, 0.02, 1.8, 2.64, 0x86baff, 0.095, true)
      })
      at(hopperX, -1.5, hopperZ, PI, () => {
        box(0, 1.052, 0.034, 0.853, 0.91, 0.083, blackVoid)
        mould(0, 1.052, 0.074, 0.873, 0.949, 0.062, 0.067, steel)
        bar(-0.407, 0.652, 0.166, 0.407, 0.652, 0.166, 0.037, metal)
        const mount = drawing.root,
          pivot = group(0, 0.653, 0.16)
        chutes[f] = pivot
        drawing.root = pivot
        box(0, 0.391, 0, 0.742, 0.782, 0.088, steel)
        box(0, 0.358, -0.057, 0.671, 0.654, 0.03, black)
        box(0, 0.076, -0.17, 0.71, 0.07, 0.322, steel)
        for (let s of [-1, 1]) {
          box(0.351 * s, 0.263, -0.157, 0.036, 0.492, 0.271, steel)
          bar(0.236 * s, 0.603, 0.031, 0.236 * s, 0.603, 0.15, 0.02, metal)
        }
        bar(-0.236, 0.603, 0.15, 0.236, 0.603, 0.15, 0.026, metal)
        dynamic(pivot)
        drawing.root = mount
      })
    }
    box(5.2, 1.26, 0, 0.57, 0.086, 0.21, lamp)
    batch(g)
    drawing.root = scene
  }

  batch(stairCore)

  // One shaft per entrance, with saved car position when leaving a building.
  cabin = group(6.34, 0, 0)
  cars = Array.from({ length: 4 }, () => ({
    h: 0,
    target: 1,
    start: 0,
    t: 0,
    open: 0,
    mode: 'idle',
    rider: false,
  }))

  drawing.root = cabin

  cabin.scale.z = liftScale

  const enamel = tint(iron, 0xddd0b0)

  box(1.12, -0.064, 0, 2.02, 0.128, 2.22, black)

  box(1.12, 2.359, 0, 2.02, 0.1, 2.22, steel)

  box(1.15, 2.287, 0, 1.31, 0.079, 0.83, black)

  box(1.15, 2.242, 0, 1.21, 0.033, 0.735, coolBulb)

  for (let j = -7; j <= 7; j++) box(1.15 + 0.081 * j, 2.219, 0, 0.009, 0.024, 0.737, steel)

  for (let s of [-1, 1]) box(1.15, 2.229, 0.373 * s, 1.247, 0.037, 0.036, metal)

  for (let s of [-1, 1]) {
    box(1.12, 1.15, 1.1 * s, 2.08, 2.3, 0.09, enamel)
    box(0.202, 1.13, 0.866 * s, 0.094, 2.26, 0.493, steel)
    for (let h of [0.1, 2.21]) box(1.12, h, 1.039 * s, 1.97, 0.152, 0.055, black)
    for (let j of [0.39, 0.89, 1.39, 1.89]) box(j, 1.15, 1.049 * s, 0.012, 2.19, 0.016, steel)
    if (s < 0) {
      bar(0.45, 0.86, 0.955 * s, 1.87, 0.86, 0.955 * s, 0.034, metal)
      for (const a of [0.45, 1.87]) bar(a, 0.86, 0.955 * s, a, 0.86, 1.06 * s, 0.023, metal)
    }
  }

  box(2.113, 1.15, 0, 0.085, 2.3, 2.22, enamel)

  box(0.205, 2.237, 0, 0.1, 0.15, 2.2, black)

  mirrorObjects = null
  mirrors = []
  reflectionCam = new T.PerspectiveCamera()

  cabinMirror(1.14, -1.023, 0, 1.358, 1.038)

  cabinMirror(2.046, 0, -PI / 2, 1.745, 1.038)

  at(1.16, 0, 1.033, PI, () => {
    box(0, 1.347, 0.041, 0.232, 0.552, 0.081, steel)
    mould(0, 1.347, 0.082, 0.232, 0.552, 0.012, 0.008, metal)
    for (let i = 1; i <= 9; i++) {
      const a = i > 1 && i % 2 ? 0.043 : -0.043,
        b = 1.175 + Math.floor(i / 2) * 0.086
      rim(a, b, 0.089, 0.029, 0.0035, metal)
      disc(a, b, 0.093, 0.025, 0.015, black)
      // Painted numerals on physical buttons only.
      const button = label(i, a, b, 0.102, 0.042, 0.044, '#ede5cf')
      button.userData.move = true
      panelButtons.push(button)
    }
    for (const s of [-1, 1]) for (const j of [1.102, 1.592]) disc(0.087 * s, j, 0.09, 0.005, 0.006, metal)
  })

  at(0, 0, 0, -PI / 2, () => {
    carDoors = sliders(-0.157)
  })

  batch(cabin)

  drawing.root = scene

  carLight = point(7.4, 2.11, 0, 0xffe4bd, 3.7, 3.36)

  playerState.reach = 0

  await progress('Фасады и материалы…')
  // Outdoor materials have a private random stream, independent of the stairwell.
  variation = 61

  // Tileable noise at independent scales. Colour, height and microsurface
  // smoothness share the same joints and wear, but carry different signals.
  textures = new Map()

  const sandBrick = finish(0xe4c69e, 'brick', 2.08)
  const renderCoat = finish(0xf5ebd6, 'stucco', 3.3)
  const poured = finish(0xbcb9b2, 'cement', 3.8)

  const tarmac = finish(0x626671, 'asphalt', 6.7)
  asphaltQuality = surfaceSlot(tarmac, 'asphalt_01')

  zinc = new T.MeshStandardMaterial({ color: 0xb8c1c6, metalness: 0.29, roughness: 0.63 })

  clearPane = glazingMaterial(0x485d66, 0.65)

  motorGlass = new T.MeshStandardMaterial({
    color: 0x192331,
    metalness: 0.1,
    roughness: 0.2,
    emissive: 0x101924,
    emissiveIntensity: 0.71,
  })

  motorGlass.onBeforeCompile = (shader) => {
    const light = '#include <lights_physical_fragment>'
    shader.fragmentShader = shader.fragmentShader
      .replace(light, light + '\nmaterial.specularColor *= 0.18;')
      .replace(
        '#include <opaque_fragment>',
        `
     outgoingLight=outgoingLight/(1.0+outgoingLight*14.0);
     #include <opaque_fragment>
   `,
      )
  }

  const darkGlass = new T.MeshStandardMaterial({ color: 0x141922, roughness: 0.39, metalness: 0.06 })

  rooms = [false, true].map((lit) => [0, 1, 2].map((style) => room(lit, style)))

  const pane = rooms[0][0]
  const glow = rooms[1][0]

  softened = new T.BoxGeometry(1, 1, 1, 4, 4, 4)

  {
    const p = softened.attributes.position,
      n = softened.attributes.normal
    for (let i = 0; i < p.count; i++) {
      const src = new V().fromBufferAttribute(p, i)
      for (const axis of ['x', 'y', 'z']) if (Math.abs(src[axis]) === 0.25) src[axis] *= 1.8
      const middle = src.clone().clampScalar(-0.45, 0.45),
        dir = src.sub(middle).normalize()
      if (dir.lengthSq() === 0) continue
      n.setXYZ(i, dir.x, dir.y, dir.z)
      middle.addScaledVector(dir, 0.05)
      p.setXYZ(i, middle.x, middle.y, middle.z)
    }
  }

  yard = group()
  blocks = []
  entrances = [18, 0, -18, -36]

  portals = entrances.map((z) => z + vestibule.centre)

  drawing.root = yard

  const grass = tint(floor, 0x457047)
  concrete = tint(poured, 0xc1c6cc)

  pale = 0xb7b6ae
  graphite = 0x2e3642

  // Exterior cladding only. The inside wall, landing sashes and portals are independent.
  limeBrick = finish(0xc4c6c1, 'brick', 2.1)
  redBrick = finish(0x8c3b30, 'brick', 2.1)

  facing(-10.257, -9, -PI / 2, 72, 0, 27.8)

  for (const s of [-1, 1]) facing(-1.9, -9 + s * 36.078, s === 1 ? 0 : PI, 16.8, 0, 27.8)

  for (const [i, az] of entrances.entries()) {
    for (const [a, b] of [
      [-9, bayMin],
      [bayMax, 9],
    ])
      facing(6.586, az + (a + b) / 2, PI / 2, b - a, 0, 27.8)
    for (const s of [-1, 1])
      facing(
        (6.5 + front) / 2,
        az + (s < 0 ? bayMin : bayMax) + s * 0.091,
        s === 1 ? 0 : PI,
        front - 6.5,
        0,
        27.8,
      )
    for (const [a, b] of [
      [bayMin, windowZ - sashWidth / 2],
      [windowZ + sashWidth / 2, bayMax],
    ])
      facing(front + 0.096, az + (a + b) / 2, PI / 2, b - a, 3, 27.8)
    for (let j = 1; j <= 8; j++) {
      const Y = 3 * j
      facing(front + 0.096, az + windowZ, PI / 2, sashWidth, Y, Y + sashBottom)
      facing(front + 0.096, az + windowZ, PI / 2, sashWidth, Y + sashTop, j === 8 ? 27.8 : Y + 3)
    }
    for (const [a, b] of [
      [az + bayMin, portals[i] - 0.55],
      [portals[i] + 0.55, az + bayMax],
    ])
      facing(front + 0.096, (a + b) / 2, PI / 2, b - a, 0, 3)
  }

  drawing.seed = 274335724

  parapet(-1.89, 28, -9, 16.72, 71.89)

  for (let j = -41; j < 26; j += 9) {
    ventilator(-4, 28, j)
    box(2.37, 29, j, 1.6, 2, 1.55, brick)
    box(2.37, 30.04, j, 1.927, 0.17, 1.886, steel)
    for (let k = -2; k <= 2; k++) box(3.191, 29.49 + k * 0.142, j, 0.055, 0.083, 1.182, graphite)
  }

  box(-6, 13.9, -9, 8.5, 27.8, 72, white)

  for (let [i, z] of portals.entries()) {
    let az = entrances[i]
    // Each 18 m frontage has two recessed shoulders and a projecting centre.
    for (const [lo, hi] of [
      [-9, bayMin],
      [bayMax, 9],
    ]) {
      const mid = az + (lo + hi) / 2
      box(6.5, 13.9, mid, 0.16, 27.8, hi - lo, white)
      at(6.5, 0, mid, PI / 2, () => {
        vent(0, 0.1)
        downpipe((lo - hi) / 2 + 0.24, 0.1, 27.75)
        for (let f = 1; f < 9; f++) {
          if ((f + i) % 4 === 0) dish(0, 0.82 + 3 * f, 0.1)
          else if ((f + i) % 3 === 1) compressor(0, 0.84 + 3 * f, 0.1)
        }
        for (let j = 0; j < 9; j++) casement(0, 2.31 + 3 * j, 0.14, 1.963, 1.77, rand() < 0.21)
      })
    }
    const depth = front - 6.5,
      bayWidth = bayMax - bayMin,
      centre = az + (bayMin + bayMax) / 2
    for (const edge of [bayMin, bayMax]) {
      box(6.5 + depth / 2, 13.9, az + edge, depth, 27.8, 0.17, white)
    }
    // Split the outer skin around the eight real landing windows in each entrance.
    for (const [a, b] of [
      [bayMin, windowZ - sashWidth / 2],
      [windowZ + sashWidth / 2, bayMax],
    ]) {
      box(front, 15.38, az + (a + b) / 2, 0.18, 24.84, b - a, white)
    }
    for (let j = 1; j <= 8; j++) {
      const h = 3 * j
      box(front, h + sashBottom / 2, az + windowZ, 0.18, sashBottom, sashWidth, white)
      const top = j === 8 ? 27.8 : h + 3
      box(front, (h + sashTop + top) / 2, az + windowZ, 0.18, top - h - sashTop, sashWidth, white)
      at(front - 0.058, h, az + windowZ, -PI / 2, stairSash)
      box(
        front + 0.084,
        h + sashBottom - 0.014,
        az + windowZ,
        0.21,
        0.036,
        sashWidth + 0.08,
        steel,
      ).rotation.z = -0.1
    }
    // Intercom threshold directly in the facade opening beneath the canopy.
    for (const [lo, hi] of [
      [az + bayMin, z - 0.55],
      [z + 0.55, az + bayMax],
    ]) {
      box(front, 1.5, (lo + hi) / 2, 0.18, 3, hi - lo, white)
    }
    box(front, 2.6, z, 0.18, 0.8, 1.1, white)
    box(front - depth / 2, 27.86, centre, depth + 0.19, 0.18, bayWidth + 0.18, concrete)
    box(front, 28.116, centre, 0.23, 0.49, bayWidth + 0.22, white)
    box(front, 28.384, centre, 0.31, 0.068, bayWidth + 0.31, steel)
    for (let edge of [bayMin, bayMax]) box(front - depth / 2, 28.112, az + edge, depth, 0.5, 0.191, white)
    at(front, 0, az, PI / 2, () => {
      // Local positive X points toward decreasing street Z.
      for (let j = 0; j < 9; j++) {
        const h = 2.28 + j * 3
        if (j > 0) casement(-vestibule.centre, h - 0.39, 0.14, 1.83, 2.23, j % 3 === 1)
        casement(0.33, h, 0.135, 1.921, 1.82, rand() < 0.23)
        if (!j) {
          casement(-2.29, h, 0.135, 2.085, 1.885, rand() < 0.23)
          continue
        }
        if ((j + i) % 3 === 0) balconyLife(-3.23, h + 0.09, 1.68, j + i)
        // Keep the adjacent balcony to the right of the clear opening.
        at(-3.23, 0, 0, 0, () => {
          drawing.root.scale.x = 0.48
          at(2.29, 0, 0, 0, () => {
            casement(-2.29, h, 0.135, 2.085, 1.885, rand() < 0.23)
            box(-2.29, h - 1, 0.821, 3.017, 0.172, 1.658, concrete)
            box(-2.29, h - 0.562, 1.54, 2.989, 0.72, 0.112, white)
            guardRail(-2.29, h - 0.876, 1.612, 2.98)
            for (const s of [-1, 1]) box(-2.29 + s * 1.46, h - 0.497, 0.82, 0.096, 0.87, 1.519, white)
            if ((j + i) % 3 !== 0) {
              box(-2.29, h + 0.839, 1.526, 2.899, 1.74, 0.069, clearPane)
              for (let k = -2; k <= 2; k++) box(-2.29 + 0.727 * k, h + 0.84, 1.581, 0.055, 1.756, 0.063, pale)
              box(-2.29, h + 1.731, 1.564, 3.02, 0.072, 0.16, steel)
            }
          })
        })
      }
    })
    at(front, 0, z, PI / 2, () => {
      // Door indices match player.number(), including the split second range.
      const ranges = ['1–63', '64–110, 174–189', '111–173', '190–252']
      plaque(['ПОДЪЕЗД ' + (i + 1), 'кв. ' + ranges[i]], -0.91, 1.58, 0.16, 0.66, 0.42)
      plaque(['ул. Звёздная, д. 22'], 0, 2.408, 0.252, 2.46, 0.354)
      for (let s of [-1, 1]) {
        for (let j = 0; j < 12; j++)
          box(s * 1.51, 0.14 + j * 0.28, 0.14, 0.53, 0.28, 0.25, j % 2 ? white : red)
        box(s * 0.54, 1.11, 0.059, 0.073, 2.22, 0.167, brown)
        box(s * 1.43, 0.4, 1.61, 0.057, 0.8, 0.057, metal)
        bar(s * 1.43, 0.8, 0.22, s * 1.43, 0.8, 2.76, 0.039, metal)
        for (let j = 0; j < 12; j++) {
          let X = s * (j + 0.5) * 0.149
          box(X, 2.98 - Math.abs(X) * 0.28, 1.06, 0.156, 0.08, 2.28, steel).rotation.z = -s * 0.27
          box(X, 3 - Math.abs(X) * 0.28, 1.06, 0.024, 0.08, 2.28, metal)
        }
      }
      box(0, 2.41, 0.12, 2.79, 0.46, 0.24, brown)
      for (let s of [-1, 1]) {
        bar(0, 3, 2.216, s * 1.801, 2.491, 2.216, 0.047, metal)
        bar(s * 1.62, 2.499, 0.13, s * 1.62, 2.499, 2.194, 0.049, steel)
        bar(s * 1.62, 1.874, 0.16, s * 1.62, 2.499, 1.377, 0.043, metal)
        for (let j = 0; j < 10; j++) box(s * 1.51, 0.164 + j * 0.277, 0.291, 0.536, 0.023, 0.049, steel)
      }
      box(0, 2.494, 2.187, 3.581, 0.086, 0.101, steel)
      mould(0, 1.122, 0.116, 1.182, 2.239, 0.064, 0.042, brown)
      // Intercom, recessed speaker, metal keypad, and blue contactless reader.
      box(0.808, 1.296, 0.153, 0.241, 0.498, 0.113, black)
      mould(0.808, 1.296, 0.212, 0.236, 0.492, 0.016, 0.012, metal)
      for (let j = 0; j < 4; j++) box(0.808, 1.486 - j * 0.019, 0.217, 0.142, 0.008, 0.008, blackVoid)
      for (let j = 0; j < 4; j++)
        for (let k = -1; k <= 1; k++)
          disc(0.808 + k * 0.054, 1.366 - j * 0.047, 0.225, 0.016, 0.016, coolBulb)
      disc(0.808, 1.133, 0.219, 0.041, 0.017, blackVoid)
      rim(0.808, 1.133, 0.231, 0.035, 0.008, flat(0x208bff, 3.8))
      halo(0.808, 1.133, 0.245, 0.247, 0x167aff)
      oval(-1.5, 2.01, 0.29, 0.166, 0.166, 0.115, lamp)
      halo(-1.5, 2, 0.41, 1.6, 0xffad48)
      box(0, 0.004, 1.67, 2.81, 0.016, 3.3, concrete)
      for (let k = 0; k < 17; k++) box(0, 0.014, 0.46 + k * 0.153, 2.46, 0.008, 0.024, steel)
      for (let s of [-1, 1])
        for (let k of [0.39, 2.69]) bar(s * 1.43, 0.02, k, s * 1.43, 0.81, k, 0.029, metal)
    })
    const leaf = group(outerX, 0, z - 0.495)
    drawing.root = leaf
    box(0, 1.092, 0.495, 0.097, 2.172, 0.99, brown)
    for (const s of [-1, 1]) {
      at(s * 0.05, 1.09, 0.495, (s * PI) / 2, () => mould(0, 0, 0, 0.908, 2.071, 0.032, 0.014, black))
      bar(s * 0.128, 0.881, 0.683, s * 0.128, 1.384, 0.849, 0.027, metal)
      for (const [h, d] of [
        [0.881, 0.683],
        [1.384, 0.849],
      ])
        bar(0, h, d, s * 0.128, h, d, 0.021, metal)
    }
    dynamic(leaf)
    drawing.root = yard
    doors.push(leaf)
    box(streetWall - 0.672, 0.011, z, 1.119, 0.018, 0.902, black)
    for (let j = -5; j <= 5; j++) box(streetWall - 0.672, 0.023, z + j * 0.077, 1.086, 0.006, 0.021, steel)
  }

  for (let z of [-45, 27]) box(-1.9, 13.9, z, 16.8, 27.8, 0.14, white)

  // Layered leaves with holes between branches and a wind-torn silhouette.
  const leaves = canvas(384, 384, (c) => {
    for (let j = 0; j < 90; j++) {
      const a = fleck() * PI * 2,
        r = Math.sqrt(fleck()) * 149
      const x = 192 + Math.sin(a) * r,
        y = 192 + Math.cos(a) * r
      for (let i = 0; i < 78; i++) {
        let u = x + fleck() * 65 - 32,
          v = y + fleck() * 65 - 32
        c.fillStyle =
          'hsl(' + (92 + fleck() * 34) + ' 34% ' + (16 + fleck() * 29 + (0.5 - v / 384) * 18) + '%)'
        c.beginPath()
        c.ellipse(u, v, 2 + fleck() * 4, 1 + fleck() * 2, fleck() * PI, 0, 2 * PI)
        c.fill()
      }
    }
  })

  leafCloud = new T.MeshStandardMaterial({ map: leaves, alphaTest: 0.39, side: 2, roughness: 0.89 })

  sprig = new T.PlaneGeometry(1, 1)

  bark25 = finish(0x584735, 'bark', 2.45)
  birchBark = new T.MeshStandardMaterial({
    roughness: 0.94,
    map: canvas(128, 512, (c) => {
      const w = 256,
        h = 1024
      c.scale(0.5, 0.5)
      c.fillStyle = '#d5d4c6'
      c.fillRect(0, 0, w, h)
      for (let i = 0; i < 860; i++) {
        const t = (i * 71) % h
        c.fillStyle = i % 4 ? '#77756b63' : '#27282a'
        c.fillRect((i * 137) % w, t, 3 + 19 * (1 + Math.sin(i * 12.7)), i % 9 ? 2 : 11)
        if (t > 884) c.fillRect((i * 73) % w, t, 9, 47)
      }
    }),
  })

  bole = new T.CylinderGeometry(0.11, 0.27, 1, 7)

  limb = new T.CylinderGeometry(0.034, 0.12, 1, 5)

  await progress('Двор и машины…')
  // Cars share three sets of meshes. Local -Z is forward. Compose the panels
  // once, then batch by finish and neighbourhood sector.
  carPaint = new T.MeshStandardMaterial({ roughness: 0.43, metalness: 0.24 })

  carTrim = new T.MeshStandardMaterial({ roughness: 0.59, metalness: 0.24, vertexColors: true })

  tyre = new T.MeshStandardMaterial({ color: 0x151619, roughness: 0.85 })

  frontLens = new T.MeshStandardMaterial({ color: 0xaca99e, roughness: 0.33, metalness: 0.09 })

  tailLens = new T.MeshStandardMaterial({ color: 0x9b120e, roughness: 0.34, metalness: 0.08 })

  lowBeam = frontLens.clone()
  tailOn = tailLens.clone()

  lowBeam.emissive.set(0xffda99)

  lowBeam.emissiveIntensity = 1.17

  tailOn.emissive.set(0xf21e0a)

  tailOn.emissiveIntensity = 0.93

  const paintColours = [0x395270, 0x993636, 0x949491, 0xccc6b8, 0x30353b, 0x506557, 0x6a4d49, 0x294253]

  lacquers = paintColours.map((c) => tint(carPaint, c))

  plates = [
    'А 418 МК',
    'В 326 ХР',
    'Р 659 ОС',
    'К 217 АТ',
    'Е 942 ТУ',
    'Н 573 КМ',
    'О 377 МН',
    'Х 128 СЕ',
  ].map(
    (str, i) =>
      new T.MeshStandardMaterial({
        roughness: 0.64,
        map: canvas(256, 58, (c, w, h) => {
          c.fillStyle = '#242528'
          c.fillRect(0, 0, w, h)
          c.fillStyle = '#dbd9cc'
          c.fillRect(4, 4, w - 8, h - 8)
          c.fillStyle = '#171923'
          c.font = 'bold 46px Tsap-Tsarap, sans-serif'
          c.fillText(str, 9, 46, 177)
          c.fillRect(193, 4, 2, 50)
          c.font = 'bold 29px Tsap-Tsarap, sans-serif'
          c.fillText(i % 2 ? '178' : '78', 202, 32)
          c.font = '13px Tsap-Tsarap, sans-serif'
          c.fillText('RUS', 198, 49)
          ;['white', '#15439b', '#af332e'].forEach((col, j) => {
            c.fillStyle = col
            c.fillRect(228, 37 + j * 4, 17, 4)
          })
        }),
      }),
  )

  plateGeo = new T.PlaneGeometry(0.507, 0.115)

  carShade = new T.MeshBasicMaterial({
    map: shadow,
    color: 0x050408,
    transparent: true,
    opacity: 0.93,
    depthWrite: false,
  })

  shadeGeo = new T.PlaneGeometry(3.47, 6.35)

  fleet = [0, 1, 2].map((i) => coachwork(i))
  distanceMeshes = new Map()
  vehicleBatches = []

  for (const [i, parts] of fleet.entries()) {
    const far = new Map(coachwork(i, true).map(([g, m]) => [m, g]))
    for (const [g, m] of parts) distanceMeshes.set(g, far.get(m))
  }

  parkedCount = 0

  for (let j = -88; j < -55; j += 7)
    if (Math.abs(j + 71) > 4) {
      block(-17, j, 1.97, 4.14)
      at(-17, 0, j, 0, () => vehicle(Math.floor(rand() * 4)))
    }

  drawing.seed = 1068088995

  // East elevation, basement grilles and paths around both end walls.
  at(-10.25, 0, -9, -PI / 2, () => {
    for (let i = -9; i <= 9; i++) {
      let X = i * 3.67
      box(X, 0.535, 0.027, 1.18, 0.46, 0.072, black)
      for (let k = -2; k <= 2; k++) box(X, 0.535 + k * 0.082, 0.085, 1.19, 0.029, 0.067, steel)
      for (let f = 0; f < 9; f++) {
        let Y = 2.35 + 3 * f
        if (i % 3 && (f + i) % 4 === 0) compressor(X, Y - 1.35, 0.09)
        if (i % 3 && (f - i) % 5 === 1) dish(X + 1.5, Y, 0.09)
        box(X, Y, 0.048, 2.19, 1.91, 0.104, graphite)
        for (let s of [-1, 1]) box(X + s * 1.069, Y, 0.176, 0.089, 1.91, 0.193, pale)
        let lit = rand() < 0.27
        for (let s of [-1, 0, 1]) {
          box(X + s * 0.687, Y, 0.117, 0.628, 1.74, 0.052, apartment(lit, X, Y))
          if (lit && rand() < 0.75) box(X + s * 0.687, Y + 0.66, 0.154, 0.628, 0.42, 0.023, 0x976e56)
        }
        box(X, Y - 0.947, 0.148, 2.31, 0.084, 0.31, zinc)
        if (i % 3 === 0) {
          guardRail(X, Y - 0.711, 1.619, 3.04)
          box(X, Y - 0.99, 0.79, 3.04, 0.175, 1.61, concrete)
          box(X, Y - 0.45, 1.52, 3.04, 0.97, 0.11, white)
          for (let s of [-1, 1]) box(X + s * 1.47, Y - 0.45, 0.82, 0.107, 0.97, 1.47, white)
          if (rand() < 0.64) {
            box(X, Y + 0.963, 1.492, 2.98, 1.85, 0.048, apartment(lit, X, Y))
            for (let j = -2; j <= 2; j++) box(X + j * 0.718, Y + 0.963, 1.53, 0.061, 1.88, 0.064, steel)
            for (let s of [-1, 1]) box(X + s * 1.47, Y + 0.957, 0.82, 0.064, 1.85, 1.42, pane)
          } else {
            balconyLife(X, Y + 0.27, 1.65, f + i + 12)
            for (let j = -6; j <= 6; j++) box(X + j * 0.238, Y + 0.129, 1.54, 0.025, 0.24, 0.022, steel)
            box(X, Y + 0.255, 1.54, 3, 0.04, 0.043, metal)
          }
        }
      }
    }
    for (let a of [-35, -20, 2, 20, 35]) {
      bar(a, 0, 0.237, a, 27.92, 0.237, 0.084, steel)
      for (let k = 1; k < 28; k += 3) bar(a, k, 0.237, a, k + 0.084, 0.237, 0.102, black)
    }
  })

  box(-1.94, 27.89, -9, 17.51, 0.26, 72.47, concrete)

  for (let a of [-1, 1]) {
    let z = a > 0 ? 27 : -45
    at(-1.9, 0, z + 0.11 * a, a > 0 ? 0 : PI, () => {
      plaque(['ул. Звёздная, д. 22'], 0, 3.8, 0.05, 3.45, 0.53)
      for (const s of [-1, 1]) {
        downpipe(s * 8, 0.04, 27.7)
        vent(s * 4.4, 0.04)
      }
    })
    for (let j = 0; j < 9; j++)
      for (let X of [-6.3, 2.7]) {
        at(X, 2.53 + j * 3, z + 0.115 * a, a > 0 ? 0 : PI, () => casement(0, 0, 0, 1.98, 1.86, rand() < 0.23))
        for (let i of [-1, 0, 1]) box(X + i * 0.971, 2.53 + j * 3, z + 0.16 * a, 0.059, 1.92, 0.072, steel)
        box(X, 1.58 + j * 3, z + 0.19 * a, 2.16, 0.094, 0.34, steel)
      }
    box(-1.26, 0.003, z + 1.44 * a, 21.9, 0.03, 2.73, tile)
    for (let k = 0; k < 22; k++) box(-11.83 + k, 0.052, z + 2.856 * a, 0.974, 0.117, 0.174, concrete)
  }

  for (let X of [-11.6, front + 1.49]) {
    box(X, 0.005, -9, 2.89, 0.034, 72, tile)
    for (let k = -44; k <= 26; k++)
      if (X < 0 || portals.every((a) => Math.abs(k - a) > 1.92))
        box(X + Math.sign(X) * 1.47, 0.061, k, 0.164, 0.152, 0.977, concrete)
  }

  breeze = { value: 0 }

  leafCloud.onBeforeCompile = (shader) => {
    shader.uniforms.seconds = breeze
    shader.vertexShader =
      'uniform float seconds;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
   #include <begin_vertex>
   vec4 anchor=vec4(0.,0.,0.,1.);
   #ifdef USE_INSTANCING
     anchor=instanceMatrix*anchor;
   #endif
   vec3 worldAnchor=(modelMatrix*anchor).xyz;
   float t=seconds*1.41+dot(worldAnchor.xz,vec2(.34,.13));
   float force=(.5+position.y)*(.022*sin(t)+.011*sin(t*2.7+worldAnchor.y));
   transformed.x+=force;
   transformed.y+=force*.38*position.x;
 `,
      )
  }

  for (let j = -42; j < 26; j += 5) {
    const x = -19 - rand() * 2
    tree(x, j, 5.9 + rand() * 1.8, 2.51)
    spot(x, 0.023, j, 4, 4, 0, 0.61)
  }

  // Keep the new cars on the outer asphalt strip, clear of the end walks.
  for (const [i, z] of [-39, -30, -24, -8, 2, 13, 22].entries())
    at(-17.05, 0, z, i % 2 ? PI : 0, () => vehicle(i))

  // Planted verge behind the benches, beyond the paved entry approaches.
  for (let i = 0; i < 11; i++) {
    const z = -41 + i * 6.2
    tree(21 + Math.sin(i * 2), z, 6.6 + 1.4 * Math.cos(i), 2.13)
    if (i !== 2) at(18.9, 0, z, -PI / 2, () => hedge(0, 0, 8))
  }
  at(19.2, 0, -43.45, -PI / 2, () => {
    box(0, 0.12, 0, 3.54, 0.24, 1.94, concrete)
    box(0, 1.29, 0, 3.25, 2.12, 1.68, 0x778686)
    box(0, 2.41, 0, 3.57, 0.14, 1.99, graphite)
    for (const k of [-1, 1]) {
      const x = k * 0.78
      box(x, 1.29, 0.86, 1.46, 1.95, 0.067, 0x495b60)
      for (let j = 0; j < 9; j++)
        box(x, 0.51 + j * 0.052, 0.91, 1.19, 0.028, 0.046, graphite).rotation.x = 0.41
      bar(k * 0.21, 1.05, 0.94, k * 0.21, 1.31, 0.94, 0.018, zinc)
      plaque(['⚡', 'ОПАСНО'], x, 1.55, 0.91, 0.45, 0.36)
    }
    plaque(['ТПК  22'], 0, 2.14, 0.91, 0.89, 0.21)
  })
  for (const s of [-1, 1])
    at(18.1, 0, -29 + s * 0.81, -PI / 2, () => {
      const paint = s < 0 ? 0x436d60 : 0x376187
      box(0, 0.67, 0, 1.28, 1, 0.95, paint)
      box(0, 1.19, 0, 1.39, 0.11, 1.04, graphite)
      for (const a of [-1, 1]) {
        for (const b of [-1, 1]) bar(0.49 * a, 0.12, 0.34 * b, 0.58 * a, 0.12, 0.34 * b, 0.12, black)
        bar(a * 0.49, 0.97, 0.56, a * 0.49, 1.12, 0.56, 0.035, steel)
        for (let i = 0; i < 3; i++) box(a * (0.12 + i * 0.169), 0.61, 0.49, 0.038, 0.72, 0.034, paint)
      }
      box(0, 1.245, 0.32, 0.51, 0.04, 0.092, steel)
      plaque([s < 0 ? 'ТКО' : 'БУМАГА'], 0, 0.85, 0.523, 0.64, 0.2)
    })
  for (let j of [-34, -13, 7, 19]) {
    bench(16.42, j, -PI / 2)
    spot(17.89, 0.025, j, 3.8, 7.3, 0, 0.56)
    for (let k = 0; k < 10; k++) shrub(17.67 + rand(), 0.52, j - 2 + k * 0.45, 0.68 + rand() * 0.23)
  }

  for (let j of [8.78, -11.22]) {
    const X = 16.42
    if (X > 0) {
      box(X, 0.49, j, 0.7, 0.98, 0.7, steel)
      for (let i = 0; i < 4; i++)
        at(X, 0, j, (i * PI) / 2, () => {
          for (let k = -3; k <= 3; k++) box(k * 0.093, 0.49, 0.359, 0.032, 0.87, 0.039, graphite)
          for (const y of [0.08, 0.87]) box(0, y, 0.36, 0.755, 0.062, 0.047, black)
        })
      block(X, j, 0.74, 0.74)
    }
    box(X, 1.034, j, 0.643, 0.084, 0.643, black)
    for (let k = 0; k < 9; k++) {
      let u = X + rand() * 0.41 - 0.21,
        v = j + rand() * 0.41 - 0.21
      oval(u, 1.04 + rand() * 0.15, v, 0.137, 0.142, 0.156, k % 2 ? black : 0xc4b694)
      box(u, 1.227, v, 0.152, 0.03, 0.115, k % 3 ? 0xc6c0a9 : 0xa74531).rotation.z = rand()
    }
  }

  // The cone fades across the line of sight as well as along the lamp axis.
  mistMat = new T.MeshBasicMaterial({
    color: 0xffcb87,
    transparent: true,
    opacity: 0.115,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: 1,
  })

  mistMat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying float altitude; varying vec3 coneNormal,coneEye;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
   #include <project_vertex>
   altitude=uv.y; coneNormal=normalMatrix*normal; coneEye=-mvPosition.xyz;
 `,
      )
    shader.fragmentShader =
      'varying float altitude; varying vec3 coneNormal,coneEye;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
   float pathLength=abs(dot(normalize(coneEye),normalize(coneNormal)));
   diffuseColor.a*=pathLength*pathLength*pow(max(altitude,0.),2.3);
   #include <opaque_fragment>
 `,
      )
  }

  shaftGeo = new T.CylinderGeometry(0.172, 2.52, 1, 32, 1, true)

  const rainMap = canvas(512, 512, (c) => {
    c.fillStyle = 'white'
    c.filter = 'blur(5px)'
    c.beginPath()
    for (let i = 0; i < 144; i++) {
      const a = (i * PI) / 72,
        d = 182 + fleck() * 16 + Math.sin(a * 5) * 22 + Math.cos(a * 9) * 13
      c.lineTo(256 + d * Math.cos(a), 256 + d * Math.sin(a))
    }
    c.fill()
  })

  const wetMat = new T.MeshStandardMaterial({
    map: rainMap,
    transparent: true,
    depthWrite: false,
    opacity: 0.68,
    color: 0x272f39,
    bumpMap: tarmac.bumpMap.clone(),
    bumpScale: 0.061,
    roughnessMap: tarmac.roughnessMap.clone(),
    roughness: 0.72,
    metalness: 0.055,
  })

  wetMat.bumpMap.repeat.set(0.59, 0.91)

  wetMat.roughnessMap.repeat.set(0.59, 0.91)

  floating = []

  poles = []

  for (let [x, z] of [
    [-13.66, -37],
    [-13.66, -18],
    [-13.66, 4],
    [-13.66, 22],
    [12, 6],
    [12, -10],
    [12, -26],
    [12, -44],
    [7, -49.5],
    [-12, -49],
    [-20, -58],
    [-20, -81],
    [-20, -63],
    [-32, -57],
    [-32, -84],
    [-49, -81],
    [15, -70],
    [25, -85],
    [26, -45],
    [18, 30],
    [-30, 14],
    [28, 0],
    [11, 22],
  ]) {
    let X = x - 1.14
    lightShaft(X, z, 5.29)
    obj(new T.PlaneGeometry(2.47, 3.94), wetMat, X, 0.029, z + 1.13).rotation.x = -PI / 2

    poles.push([x, z])
    bar(x, 0, z, x, 5, z, 0.081, steel)
    bar(x, 5, z, x - 1.1, 5.42, z, 0.06, steel)
    bar(x, 0, z, x, 0.94, z, 0.125, graphite)
    for (const y of [0.14, 0.89, 4.92]) bar(x, y, z, x, y + 0.08, z, 0.144, zinc)
    box(x - 1.14, 5.46, z, 0.84, 0.114, 0.437, graphite)
    for (let j = -2; j <= 2; j++) box(x - 1.14 + j * 0.134, 5.36, z, 0.02, 0.15, 0.384, steel)
    box(x - 1.14, 5.36, z, 0.73, 0.124, 0.36, lamp)
    halo(x - 1.14, 5.29, z, 3, 0xffca7a)
    spot(x - 1, 0.035, z, 8, 10, 0xffab54, 0.24)
    block(x, z, 0.22, 0.22)
  }

  for (let s of [-1, 1]) {
    for (let i = 0; i < 12; i++) {
      let angle = (i * PI) / 24
      rounded(
        -25 + s * 2.6 * Math.cos(angle),
        0.066,
        -45 + 2.6 * Math.sin(angle),
        0.18,
        0.15,
        0.348,
        0xa1a09b,
      ).rotation.y = -angle * s
    }
    for (let i = 0; i < 33; i++) rounded(-25 + s * 2.6, 0.066, -45.48 - i, 0.18, 0.15, 0.985, 0x96948f)
  }

  for (let z = -92; z < 53; z += 13) {
    obj(new T.PlaneGeometry(2.4 + fleck() * 2, 3.65), wetMat, -39 + fleck() * 3, 0.009, z).rotation.x =
      -PI / 2
  }

  await progress('Магазины…')
  // Store on the avenue
  drawing.seed = 1672963749

  terrace = 0.84
  loft = 4.94
  stairsStart = 1.6
  stairsEnd = 9.3

  const bays = [
    [-17, 6, 'Овощи • фрукты'],
    [-11.5, 5, 'Булочная'],
    [-7, 4, 'Вкусная шаверма'],
    [-1, 8, 'Пятёрочка'],
    [4.2, 2.4, 'Одежда'],
    [9, 7.2, 'Здравсити'],
    [16.3, 7.4, 'Оптика'],
  ]

  gates = [-7, 0, 4.2, 9].map((u, i) => ({
    u,
    name: ['Вкусная шаверма', 'Пятёрочка', 'Магазин одежды', 'Здравсити'][i],
    leaves: [],
    slide: 0,
  }))

  fixtures = [[], []]

  playerState.upstairs = false

  arcade = group(-8, 0, -71, -PI / 2)

  drawing.root = arcade

  const espresso = 0x43332a
  const jade = 0x058338
  ivory = 0xe6e1d7

  fluorescent = flat(0xfff8ec, 2)
  const ledGreen = flat(0x20ee70, 2)
  const shopRed = flat(0xf33726, 1.4)

  carton = [0xe7d49e, 0x9e2730, 0xeda71c, 0x387652, 0x4277ac, 0xe5e1d5]

  box(0, 0.41, -9, 40, 0.86, 18, poured)

  box(0, 4.67, -17.94, 40, 7.7, 0.16, sandBrick)

  for (const s of [-1, 1]) {
    box(19.93 * s, 4.67, -9, 0.14, 7.7, 18, sandBrick)
    at(20 * s, 0, -9, (s * PI) / 2, () => {
      downpipe(-8.66, 0, 8.48)
      for (const x of [-6, -2, 2, 6]) {
        vent(x, 0)
        compressor(x, 7.99, 0)
      }
      for (let u of [-6, -2, 2, 6]) for (let y of [2.54, 6.51]) casement(u, y, 0.06, 3.04, 2.2, false)
      box(0, 4.51, 0.1, 18, 0.24, 0.31, poured)
      label('Пятёрочка', 0, 4.54, 0.34, 6.6, 0.89, 'white', '#12783a', true)
    })
  }

  slab(-20, 20, 0, 18, terrace, tile)

  slab(-20, 3, 0, 18, loft, tile)

  slab(5.4, 20, 0, 18, loft, tile)

  slab(3, 5.4, 0, stairsStart, loft, tile)

  slab(3, 5.4, stairsEnd, 18, loft, tile)

  slab(-20, 20, 0, 18, 8.65, poured)

  parapet(0, 8.65, -9, 39.82, 17.79)

  for (let j of [-16, -8, 3, 12, 16]) {
    ventilator(j, 8.65, -4)
    ventilator(j, 8.65, -14)
    bar(j, 8.94, -14, j, 8.94, -4, 0.122, metal)
  }

  at(0, 0, -18, PI, () => {
    for (let u = -16; u <= 16; u += 4) casement(u, 6.51, 0.098, 2.7, 2.137, false)
    for (let X of [-14, -7, 7, 14]) {
      box(X, 1.76, 0.11, 4.35, 3.42, 0.18, graphite)
      for (let k = 0; k < 14; k++) box(X, 0.18 + 0.231 * k, 0.253, 4.06, 0.222, 0.134, steel)
      box(X, 3.73, 0.92, 5.16, 0.174, 2.32, steel)
      box(X, 0.18, 0.8, 4.97, 0.36, 1.86, poured)
    }
    label('ПРИЁМ ТОВАРА', 0, 3.21, 0.16, 4.6, 0.68, 'white', '#33404a')
  })

  // Raised forecourt with two stairs and a steel ramp down towards the pharmacy.
  box(0, terrace / 2, 1.6, 40, terrace, 3.2, poured)

  for (let [u, w] of [
    [-1.6, 8.8],
    [-10, 7.8],
  ]) {
    for (let i = 0; i < 6; i++) {
      const h = (6 - i) * 0.14
      box(u, h / 2, 3.38 + i * 0.36, w, h, 0.36, poured)
      box(u, h, 3.535 + i * 0.36, w, 0.014, 0.036, 0xe0d5bb)
    }
  }

  for (let u of [-6, 2.75, -13.9]) tubeRail(u, 3.2, terrace, u, 5.36, 0.015, 4)

  tubeRail(-20, 3.16, terrace, -14, 3.16, terrace, 5)

  tubeRail(4.5, 3.16, terrace, 19.9, 3.16, terrace, 12)

  for (let u of [-19.9, 19.9]) tubeRail(u, 0, terrace, u, 3.13, terrace, 3)

  box(3.66, 0.77, 4.11, 1.72, 0.14, 1.87, zinc)

  box(10.5, 0.364, 4.12, 12.04, 0.105, 1.8, zinc).rotation.z = -Math.atan(0.84 / 12)

  for (let i = 0; i < 94; i++) {
    const u = 4.5 + (i * 12) / 94,
      h = (16.5 - u) * 0.07
    box(u, h + 0.006, 4.12, 0.025, 0.014, 1.78, graphite)
    if (i % 10 === 0) for (let v of [3.36, 4.86]) bar(u, 0, v, u, h, v, 0.05, steel)
  }

  for (let v of [3.24, 5]) {
    tubeRail(4.51, v, 0.84, 16.5, v, 0.01, 9)
    box(10.5, 0.42, v, 12.04, 0.18, 0.08, zinc).rotation.z = -Math.atan(0.07)
  }

  tubeRail(2.82, 5, 0.84, 4.5, 5, 0.84, 2)

  box(0, -0.077, 9.3, 42, 0.16, 18.6, tarmac)

  for (let j = -20; j < 21; j++) box(j, 0.026, 18.5, 0.987, 0.108, 0.19, poured)

  for (const u of [-14, -9, -5, 3, 5.4, 12.6]) box(u, 2.8, -9, 0.16, 3.89, 18, renderCoat)

  box(4.2, 2.78, -10.65, 2.4, 3.95, 0.14, sandBrick)

  box(-5, 6.67, -7, 0.17, 3.53, 14, renderCoat)

  for (let i = 0; i < 22; i++) {
    const v = stairsStart + i * 0.35,
      h = terrace + ((i + 1) * (loft - terrace)) / 22
    box(4.2, (h + terrace) / 2, -v - 0.175, 2.36, h - terrace, 0.35, poured)
    box(4.2, h, -v - 0.02, 2.36, 0.017, 0.041, 0xe2c893)
  }

  for (const u of [3.18, 5.22]) {
    tubeRail(u, -stairsStart, terrace, u, -stairsEnd, loft, 8)
    tubeRail(u, -stairsStart, loft, u, -stairsEnd, loft, 7)
  }

  tubeRail(3.18, -stairsStart, loft, 5.22, -stairsStart, loft, 2)

  label('2 ЭТАЖ   •   ОДЕЖДА   /   FIX PRICE', 4.2, 6.85, -10.53, 4.2, 0.46, 'white', '#263740', true)

  // Glazed shopfronts and segmental upper arches.
  for (let [u, w, name] of bays) {
    const gate = gates.find((g) => g.name === name)
    const left = u - w / 2 + 0.23,
      right = u + w / 2 - 0.23
    const frame = name === 'Пятёрочка' ? jade : espresso
    box(u, 4.15, 0, w, 1.27, 0.28, renderCoat)
    box(u, 5.08, 0, w, 0.59, 0.19, sandBrick)
    box(u, 8.02, 0, w, 1.08, 0.24, renderCoat)
    box(u, 5.31, 0.1, w, 0.14, 0.56, poured)
    box(u, 5.39, 0.14, w, 0.025, 0.51, zinc)
    box(u, 8.51, 0.12, w, 0.17, 0.49, poured)
    box(u, 6.42, -0.018, right - left, 2.13, 0.027, clearPane)
    const n = 20
    for (let j = 0; j < n; j++) {
      let a = left + ((right - left) * j) / n,
        b = left + ((right - left) * (j + 1)) / n
      const arch = (X) => 7.03 + 0.49 * (1 - ((X - u) / (w / 2)) ** 2)
      let h = arch(a),
        H = arch(b)
      box(
        (a + b) / 2,
        7.51 + (Math.min(h, H) - 7.51) / 2,
        0.02,
        b - a + 0.002,
        Math.max(0.01, 7.55 - Math.min(h, H)),
        0.21,
        renderCoat,
      )
      bar(a, h, 0.153, b, H, 0.153, 0.064, espresso)
    }
    for (let i = 0; i <= 4; i++) {
      const t = i / 4,
        U = left + t * (right - left)
      box(U, 6.22 + 0.24 * Math.sin(t * PI), 0.086, 0.088, 1.78 + 0.48 * Math.sin(t * PI), 0.16, espresso)
    }
    box(left - 0.23, 4.28, 0.17, 0.49, 8.54, 0.57, sandBrick)
    box(left - 0.23, 0.56, 0.18, 0.55, 1.11, 0.63, poured)
    bar(left - 0.09, 0.25, 0.53, left - 0.09, 8.43, 0.53, 0.071, graphite)
    bar(left - 0.09, 0.27, 0.53, left - 0.09, 0.14, 0.76, 0.072, graphite)
    for (let i = 1; i < 9; i += 2) bar(left - 0.09, i, 0.53, left - 0.09, i + 0.06, 0.53, 0.088, zinc)
    const panes = gate
      ? [
          [left, gate.u - 0.96],
          [gate.u + 0.96, right],
        ]
      : [[left, right]]
    for (let [a, b] of panes) {
      if (b - a < 0.025) continue
      const width = b - a
      box((a + b) / 2, 2.21, 0.02, width, 2.65, 0.029, clearPane)
      box((a + b) / 2, 1.02, 0.08, width, 0.36, 0.19, sandBrick)
      box((a + b) / 2, 1.21, 0.12, width, 0.033, 0.31, zinc)
      for (let i = 0; i <= Math.ceil(width / 1.26); i++)
        box(a + (i * width) / Math.ceil(width / 1.26), 2.3, 0.07, 0.07, 2.48, 0.13, frame)
      box((a + b) / 2, 3.05, 0.08, width, 0.065, 0.14, frame)
    }
    if (gate) {
      for (const s of [-1, 1]) {
        box(gate.u + s * 0.99, 2.21, 0.1, 0.11, 2.74, 0.22, frame)
        const leaf = group(gate.u + s * 0.47, terrace, 0.22)
        gate.leaves.push(leaf)
        drawing.root = leaf
        box(0, 1.23, 0, 0.91, 2.44, 0.032, clearPane)
        for (const k of [-1, 1]) {
          box(k * 0.454, 1.23, 0, 0.046, 2.46, 0.079, frame)
          box(0, 1.23 + k * 1.19, 0, 0.94, 0.08, 0.08, frame)
        }
        box(0, 1.11, 0, 0.94, 0.066, 0.06, frame)
        bar(-s * 0.34, 0.93, 0.068, -s * 0.34, 1.42, 0.068, 0.024, zinc)
        dynamic(leaf)
        drawing.root = arcade
      }
      box(gate.u, 3.42, 0.2, 2.18, 0.21, 0.46, frame)
      box(gate.u, 3.29, 0.3, 1.73, 0.041, 0.09, fluorescent)
      box(gate.u, 3.36, 0.48, 0.21, 0.073, 0.06, graphite)
    }
    const signColor = name === 'Пятёрочка' ? '#ff3928' : name === 'Здравсити' ? '#39bef4' : '#ffdc9c'
    label(name, u, 3.99, 0.23, w * 0.82, Math.min(0.88, w * 0.19), signColor, '#28201d', true)
    box(u, 4.65, 0.23, w - 0.56, 0.089, 0.37, espresso)
    if (u === 9) {
      box(11.98, 4.01, 0.36, 0.23, 1, 0.12, ledGreen)
      box(11.98, 4.01, 0.36, 0.94, 0.23, 0.13, ledGreen)
      halo(11.98, 4, 0.5, 2.15, 0x35ff65)
    }
    if (u === -1) {
      oval(-4.33, 4, 0.38, 0.48, 0.48, 0.068, shopRed)
      label('5', -4.33, 4, 0.46, 0.61, 0.72, 'white', '', true)
      for (let s of [-1, 1]) box(s * 1.68, 2.2, 0.15, 1.3, 2.7, 0.14, jade)
      label('ЕЖЕДНЕВНО', 1.68, 2.51, 0.245, 1.19, 0.25, 'white', '#068434', true)
      label('08 — 23', 1.68, 2.16, 0.245, 1.13, 0.39, 'white', '#068434', true)
    }
  }

  box(19.8, 4.28, 0.17, 0.43, 8.54, 0.57, sandBrick)

  label('FIX', -14.56, 7.99, 0.69, 1.85, 0.88, '#98eb44', '#183b83', true)

  label('price', -12.4, 7.99, 0.69, 2.5, 0.88, 'white', '#183b83', true)

  box(-13.38, 7.99, 0.55, 4.6, 1.01, 0.22, 0x21345a)

  label('МАГАЗИН ОДЕЖДЫ', -0.94, 7.98, 0.22, 6.4, 0.74, '#ffefe3', '#563243', true)

  for (let v of [5.4, 8.2, 11, 13.8, 16.7]) {
    rack(-3.13, v, 3.1, 0, false, v > 15)
    rack(1.37, v, 2.64, 0, false, v > 12)
  }

  counter(1.7, 2.76, 1.81, 0x1e8e4a)

  counter(-3.74, 2.78, 1.68, 0x1e8e4a)

  for (let i = 0; i < 3; i++) {
    const u = -4 + i * 1.01
    fixture(u, 1.27, 1, 0.95)
    box(u, 1.22, -1.27, 0.97, 0.78, 0.94, 0x694e30)
    for (let j = 0; j < 4; j++) box(u, 1.03 + j * 0.18, -0.784, 0.97, 0.12, 0.038, 0xa07e49)
    for (let k = 0; k < 23; k++)
      oval(
        u + fleck() * 0.81 - 0.4,
        1.64 + fleck() * 0.13,
        -1.65 + fleck() * 0.78,
        0.105,
        0.094,
        0.1,
        [0xc33125, 0x89b042, 0xf89924][i],
      )
  }

  label('ФРУКТЫ   •   ОВОЩИ', -3, 2.81, -1.18, 2.83, 0.38, 'white', '#198746', true)

  for (let i = 0; i < 5; i++) {
    rack(7.5, 6.6 + i * 2.52, 3.68, 0, true)
    rack(11.45, 6.6 + i * 2.52, 1.68, 0, true)
  }

  counter(7.63, 4.25, 3.61, 0xe3f5f1, true)

  counter(11.44, 4.25, 1.82, 0xdbf0ee, true)

  label('ЗДРАВСИТИ   /   АПТЕКА', 9, 3.88, -5.52, 5.51, 0.59, 'white', '#008e9c', true)

  for (let i = 0; i < 3; i++) rack(6.11 + i * 2.62, 16.96, 2.41, 0, true)

  counter(-6.48, 5.58, 2.72, 0x8e4525)

  rack(-8.21, 7.53, 1.24, 0, false, true)

  box(-6.28, 1.34, -7.42, 1.4, 1, 0.95, zinc)

  box(-6.28, 2.48, -7.87, 1.47, 1.54, 0.12, graphite)

  for (let j = -2; j <= 2; j++)
    bar(-6.28 + j * 0.21, 1.94, -7.77, -6.28 + j * 0.21, 3.02, -7.77, 0.035, shopRed)

  bar(-6.28, 1.85, -7.32, -6.28, 3.33, -7.32, 0.024, zinc)

  spit = group(-6.28, 2.52, -7.32)

  drawing.root = spit

  for (let j = 0; j < 28; j++) {
    let radius = 0.172 + j * 0.005 + fleck() * 0.033
    oval(
      fleck() * 0.05 - 0.025,
      j * 0.042 - 0.58,
      0,
      radius,
      0.062,
      radius * 0.92,
      [0xaf5e28, 0xd99051, 0x8e4822, 0xd38438][j % 4],
    ).rotation.y = j * 1.75
  }

  dynamic(spit)

  drawing.root = arcade

  box(-6.29, 3.37, -7.42, 1.52, 0.23, 1.24, zinc)

  for (let [i, text] of [
    'ШАВЕРМА  •  МЕНЮ',
    'Классическая     220 ₽',
    'С сыром               250 ₽',
    'Морс                      90 ₽',
  ].entries()) {
    label(text, -7, 4.24 - i * 0.26, -6.48, 2.85, 0.27, i ? '#fff5cf' : '#ffb83b', '#321d16', true)
  }

  for (let v of [2.05, 3.89, 10, 12.3, 14.6]) {
    const u = -8.26
    fixture(u, v, 1.05, 1.68)
    bar(u, 0.84, -v, u, 1.61, -v, 0.054, zinc)
    rounded(u, 1.62, -v, 1.05, 0.081, 0.71, 0xce904d)
    for (const s of [-1, 1]) {
      bar(u, 0.84, -v + s * 0.63, u, 1.27, -v + s * 0.63, 0.065, zinc)
      oval(u, 1.28, -v + s * 0.63, 0.242, 0.062, 0.242, 0xb64725)
    }
  }

  for (const u of [-17, -11.5, 16.3]) for (const v of [1.71, 4.26, 7]) rack(u, v, 3.58)

  for (const v of [1.45, 4.9, 8.3, 12.1, 15.77]) for (const u of [-17.32, -12.56, -8]) rack(u, v, 3.53, 1)

  for (let v of [2.32, 5.67, 9.1, 13.4, 16.3]) for (let u of [-2, 8.5, 14.82]) clothes(u, v, 4)

  for (let u of [-3.34, -0.99, 6.9, 9.07, 11.31, 15.12]) {
    fixture(u, 0.81, 0.65, 0.56, 1)
    const C = carton[Math.floor(fleck() * 6)]
    bar(u, loft, -0.81, u, loft + 0.08, -0.81, 0.32, zinc)
    oval(u, loft + 1.68, -0.81, 0.115, 0.163, 0.128, ivory)
    bar(u, loft + 1.42, -0.81, u, loft + 1.59, -0.81, 0.065, ivory)
    oval(u, loft + 1.21, -0.81, 0.247, 0.362, 0.151, C)
    for (let s of [-1, 1]) {
      bar(u + s * 0.102, loft + 0.08, -0.81, u + s * 0.084, loft + 0.99, -0.81, 0.082, espresso)
      oval(u + s * 0.245, loft + 1.15, -0.81, 0.072, 0.3, 0.087, C).rotation.z = s * 0.185
      oval(u + s * 0.302, loft + 0.84, -0.81, 0.053, 0.1, 0.049, ivory)
    }
  }

  for (let u of [-17, -12, -7, -2, 1.4, 7.3, 10.6, 15, 18])
    for (let v of [1.1, 4.1, 7.9, 11.8, 15.8]) {
      for (let H of [4.67, 8.35]) {
        box(u, H, -v, 1.58, 0.075, 0.36, graphite)
        box(u, H - 0.062, -v, 1.48, 0.06, 0.29, u === -7 && H < 5 ? lamp : fluorescent)
      }
    }

  const retailPaint = new Map()

  arcade.traverse((m) => {
    if (!m.isMesh || !m.material.isMeshStandardMaterial || m.material.transparent || m.material.map) return
    const p = m.position
    if (p.z > 0 || p.y < terrace || p.y > 8.38) return
    const warm = p.x < -5 && p.x > -9 && p.y < loft
    const tag = m.material.id + '-' + warm
    if (!retailPaint.has(tag)) {
      const finish = m.material.clone()
      finish.emissive.copy(finish.color).multiplyScalar(warm ? 0.31 : 0.21)
      if (warm) {
        finish.emissive.g *= 0.59
        finish.emissive.b *= 0.26
      }
      retailPaint.set(tag, finish)
    }
    m.material = retailPaint.get(tag)
  })

  for (const u of [-12, -7, 0, 4.2, 9, 16]) {
    spot(u, terrace + 0.009, 1.39, 5.3, 3.54, u === -7 ? 0xff9638 : u === 9 ? 0x8be4de : 0xffe6bc, 0.28)
    spot(u, loft + 0.008, -1.62, 5.1, 3.24, 0xffefd1, 0.26)
  }

  batch(arcade)

  dynamic(arcade)

  drawing.root = yard

  // Across the avenue, the station faces the shops. Local positive Z faces the road.
  const kiln = tint(sandBrick, 0xc16450)
  engineRed = new T.MeshStandardMaterial({ color: 0xcc2219, roughness: 0.57, metalness: 0.16 })

  blueLens = flat(0x265ae1, 1.6)
  const sideline = 0xe3d4ab

  at(-60, 0, -71, PI / 2, () => {
    box(0, 4.51, -6.2, 32, 9.02, 12.4, kiln)
    parapet(0, 9, -6.2, 31.91, 12.24)
    for (let a of [-12, -6, 0, 6, 12]) {
      box(a, 2.463, 0.108, 5.41, 4.926, 0.23, graphite)
      for (let k = 0; k < 16; k++) box(a, 0.168 + k * 0.292, 0.24, 5.111, 0.276, 0.141, engineRed)
      for (let j of [-2, -1, 0, 1, 2]) {
        box(a + j * 0.957, 2.714, 0.31, 0.894, 0.734, 0.073, graphite)
        box(a + j * 0.957, 2.714, 0.363, 0.79, 0.623, 0.048, darkGlass)
      }
      for (let j of [-1, 1]) {
        box(a + j * 2.741, 2.52, 0.198, 0.207, 5.04, 0.443, white)
        casement(a + 1.237 * j, 7.099, 0.093, 2.038, 1.916, rand() > 0.55)
      }
      box(a, 4.937, 0.618, 5.59, 0.18, 1.352, steel)
      box(a, 4.808, 0.986, 1.476, 0.098, 0.237, coolBulb)
      spot(a, 0.039, 1.23, 5, 7, 0xffce7d, 0.28)
      ventilator(a, 9.02, -4.33)
    }
    box(0, 5.519, 0.311, 32, 0.971, 0.654, 0x9a151b)
    for (let s of [-1, 1]) {
      box(10.72 + s * 2.552, 12.79, -0.33, 0.225, 7.55, 0.23, pale)
      box(10.72 + s * 2.552, 12.79, -0.188, 0.076, 7.59, 0.073, glow)
    }
    label('ПОЖАРНАЯ  ЧАСТЬ', 0, 5.512, 0.654, 13.98, 0.931, 'white', '#ab1618', true)
    for (let s of [-1, 1]) label('101', s * 13, 5.51, 0.66, 2.32, 0.851, 'white', '#ab1618', true)
    box(10.72, 8.41, -3.19, 5.32, 16.82, 5.5, kiln)
    for (let k = 0; k < 4; k++) {
      at(10.72, 0, -3.19, (k * PI) / 2, () => {
        for (let j = 0; j < 3; j++) casement(0, 10.34 + j * 2.11, 2.816, 1.37, 1.36, j > 0)
        box(0, 16.14, 2.788, 5.32, 0.841, 0.091, glow)
        for (let k = -2; k <= 2; k++) box(k, 16.14, 2.864, 0.087, 0.917, 0.107, graphite)
        guardRail(0, 15.49, 3.238, 6.38)
      })
    }
    box(10.72, 15.37, -3.19, 6.64, 0.231, 6.64, concrete)
    box(10.72, 16.937, -3.19, 6.158, 0.229, 6.118, steel)
    bar(10.72, 17, -3.19, 10.72, 22, -3.19, 0.06, steel)
    oval(10.72, 22, -3.19, 0.117, 0.117, 0.117, ruby)
    for (let s of [-1, 1]) {
      for (let x = 5; x <= 15; x++) {
        box(s * x, 0.931, 10.36, 0.043, 1.86, 0.051, steel)
        for (let k = 1; k < 5; k++) box(s * (x + k / 5), 0.918, 10.36, 0.023, 1.76, 0.035, steel)
      }
      for (let h of [0.24, 1.64]) box(s * 10.42, h, 10.36, 10.94, 0.069, 0.064, steel)
      for (let j of [5, 15.86]) box(s * j, 1, 10.36, 0.397, 2, 0.485, kiln)
    }
  })

  block(-66, -71, 12.8, 32)

  for (let s of [-1, 1]) block(-49.64, -71 + 10.45 * s, 0.43, 11.34)

  fireEngine(-55, -65)

  fireEngine(-55, -77)

  await progress('Карта района…')
  // North is +Z and west is +X. Coordinates follow the supplied street plan.
  // North-up HUD. Use world X/Z, including the rotated wings of 20к2.
  radar = $('radar')
  ink = radar.getContext('2d')

  mapBuildings = [
    ['22', -1.9, -9, 16.8, 72, 0, '#bd853b'],
    ['Пятёрочка', 1, -71, 18, 40, 0, '#236447'],
    ['', -66, -71, 12.4, 32, 0, '#343e3e'],
  ]

  mapState.radarActive = false

  stops = []

  mapState.joined = null

  campusGates = []
  const enclosures = []
  const playAreas = []
  terrainMaps = []

  // One continuous centreline drives pavement, wheel tracks, curbs and both
  // traffic directions. Rounded turns use distance, never frame count.
  route = []
  const routeNodes = [
    [-39.15, 83.75],
    [284, 78.25],
    [284, -235.1],
    [40, -236.8],
    [-11, -260.6],
    [-46, -260.6],
    [-42.1, -58],
  ]

  {
    const at = (i) => routeNodes[(i + routeNodes.length) % routeNodes.length]
    function inset(a, b, d) {
      const k = d / Math.hypot(b[0] - a[0], b[1] - a[1])
      return [a[0] + k * (b[0] - a[0]), a[1] + k * (b[1] - a[1])]
    }
    for (let i = 0; i < routeNodes.length; i++) {
      const a = at(i),
        r = i === 4 ? 11 : 15,
        b = inset(a, at(i - 1), r),
        c = inset(a, at(i + 1), r),
        d = inset(at(i + 1), a, i + 1 === 4 ? 11 : 15)
      for (let j = 0; j < 30; j++) {
        const t = j / 30,
          u = 1 - t
        route.push([0, 1].map((k) => u * u * b[k] + 2 * u * t * a[k] + t * t * c[k]))
      }
      const n = Math.ceil(Math.hypot(d[0] - c[0], d[1] - c[1]) / 1.5)
      for (let j = 0; j < n; j++) route.push([0, 1].map((k) => c[k] + ((d[k] - c[k]) * j) / n))
    }
  }

  sectors = new Map()
  solids = new Map()

  {
    const mx = (u) => (1040 - u) * 0.225,
      mz = (v) => 27 + (325 - v) * 0.227
    function site(X, Z, a, fn) {
      const k = sector(X, Z)
      if (!sectors.has(k)) {
        drawing.root = yard
        sectors.set(k, group())
      }
      drawing.root = sectors.get(k)
      at(X, 0, Z, a, fn)
      drawing.root = yard
    }
    const green = '#477044',
      streetGrey = '#545962',
      walkGrey = '#a09f95'
    let pixels
    const playSites = [
      [841, 881],
      [1009, 1221],
      [826, 684],
      [578, 1120],
    ]
    // On touch devices avoid allocating two 36 MiB terrain buffers at low quality.
    const terrainSize = auto ? presets[tier].terrain : 3072
    const terrainScale = terrainSize / 2048
    const groundMap = canvas(terrainSize, terrainSize, (c, W, H) => {
      c.fillStyle = green
      c.fillRect(0, 0, W, H)
      c.scale(terrainScale, terrainScale)
      c.translate(320, 220)
      c.lineJoin = c.lineCap = 'round'
      function line(color, w, pts) {
        c.strokeStyle = color
        c.lineWidth = w
        c.beginPath()
        for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1])
        c.stroke()
      }
      function rect(color, x, y, w, h) {
        c.fillStyle = color
        c.fillRect(x, y, w, h)
      }
      const streets = [
        [62, 1214, -220, 1214, 75, 1227, 700, 1243, 1790],
        [56, -300, 102, 1214, 75, 1740, 76],
        [52, -300, 1460, 860, 1480, 1140, 1640, 1700, 1640],
        [64, -280, -45, 1720, -76],
        [64, -200, 1580, 1730, 1594],
      ]
      const drives = [
        [-180, 220, 305, 211, 305, 90],
        [305, 211, 303, 254, 166, 324, -200, 330],
        [303, 254, 370, 264, 438, 310, 574, 308, 660, 196, 1216, 194],
        [305, 184, 373, 159, 495, 158, 495, 309],
        [320, 182, 356, 242, 495, 244],
        [495, 158, 543, 90],
        [660, 90, 660, 196, 582, 209, 582, 294],
        [660, 310, 988, 305],
        [984, 196, 997, 689, 1227, 686, 1540, 680],
        [1049, 196, 1049, 281, 1217, 281],
        [166, 324, 180, 734, -150, 745],
        [170, 430, -130, 440],
        [177, 689, 252, 687, 254, 849, 674, 839],
        [995, 410, 665, 419, 677, 840, 669, 1190],
        [664, 590, 592, 590, 592, 461, 388, 462, 388, 589, 592, 590],
        [673, 698, 998, 689],
        [768, 417, 778, 453, 815, 484, 864, 436, 962, 542, 993, 541],
        [962, 542, 985, 638, 891, 640, 880, 609, 840, 579, 793, 600, 694, 510, 665, 510],
        [793, 600, 730, 632, 674, 699],
        [730, 632, 889, 640],
        [815, 484, 840, 579],
        [677, 839, 734, 839, 831, 828, 886, 832, 972, 869, 1170, 857, 1227, 826],
        [735, 840, 761, 869, 870, 880, 968, 868],
        [826, 829, 818, 936, 844, 974, 1230, 973],
        [878, 831, 870, 918, 818, 936],
        [844, 974, 934, 850],
        [1030, 860, 1030, 695],
        [178, 731, 251, 850, 312, 929, 362, 1044, 405, 1070, 672, 1070],
        [180, 735, 40, 928, -160, 928],
        [40, 928, 312, 929],
        [677, 934, 817, 934],
        [362, 1044, 439, 1178, 442, 1257, 177, 1251, 177, 1375],
        [177, 1251, 180, 1130, 224, 1128, 224, 1061, 328, 1064, 325, 1193, 224, 1191, 224, 1128],
        [439, 1178, 739, 1193, 757, 1296, 838, 1299],
        [739, 1193, 841, 1020],
        [844, 974, 835, 1388],
        [1114, 859, 1117, 1389],
        [756, 1296, 710, 1309, 696, 1341, 709, 1371],
        [-150, 1370, 368, 1381, 411, 1362, 710, 1372, 772, 1387, 1238, 1390],
        [368, 1381, 367, 1470],
        [772, 1387, 772, 1477],
        [1220, 220, 1360, 232, 1360, 392, 1220, 443],
        [1220, 495, 1460, 491],
        [1230, 800, 1290, 800, 1290, 923, 1230, 935],
        [1230, 1235, 1560, 1235],
        [1230, 974, 1540, 966],
      ]
      const paths = [
        [-150, 131, 1175, 106, 1190, 295, 1192, 1447],
        [143, 215, 166, 324, 88, 431],
        [265, 274, 270, 640, 251, 690],
        [267, 348, 382, 461, 483, 452, 495, 310],
        [369, 265, 487, 428, 580, 305],
        [484, 430, 668, 420],
        [542, 350, 616, 419],
        [270, 640, 340, 613, 388, 589],
        [440, 589, 440, 662],
        [592, 590, 672, 679],
        [715, 570, 731, 634],
        [790, 600, 832, 639, 868, 696],
        [985, 197, 1050, 282],
        [985, 282, 1049, 197],
        [1080, 280, 1120, 398, 1190, 493],
        [251, 850, 238, 929],
        [292, 898, 363, 845],
        [312, 929, 678, 934, 823, 880],
        [678, 934, 748, 933, 841, 1020],
        [361, 1045, 361, 1255],
        [362, 1125, 415, 1126],
        [510, 1070, 583, 1126, 538, 1185],
        [675, 1090, 585, 1127, 636, 1190],
        [441, 1257, 535, 1300, 634, 1320, 747, 1254],
        [634, 1320, 642, 1366],
        [178, 1250, 45, 1310, 39, 1464],
        [844, 974, 988, 1116, 1116, 1012],
        [928, 976, 928, 1323, 1118, 1285],
        [838, 1119, 985, 1135, 1116, 1101],
        [838, 1328, 922, 1307, 1040, 1082],
        [984, 1130, 1025, 1208, 1011, 1304, 981, 1387],
        [1025, 1208, 1116, 1250],
        [1116, 1314, 1192, 1390],
        [938, 1320, 939, 1388],
        [73, 930, 74, 1290],
        [-100, 1511, 1200, 1537],
      ]
      for (const p of paths) line(walkGrey, 6, p)
      for (const p of drives) line('#918e83', 23, p)
      for (const p of drives) line(streetGrey, 19, p)
      for (const [w, ...p] of streets) {
        line(walkGrey, w + 26, p)
        line('#b9b7ac', w + 4, p)
        line('#424851', w, p)
      }
      c.setLineDash([12, 11])
      for (const [, ...p] of streets) line('#ddd5ae', 1, p)
      c.setLineDash([])
      for (const p of [
        [978, 309, 978, 674],
        [1109, 309, 1109, 673],
        [957, 311, 1110, 311],
        [957, 661, 1110, 661],
        [1126, 307, 1126, 680],
        [1067, 757, 1067, 849, 1204, 849],
      ])
        line(streetGrey, 28, p)
      rect(streetGrey, 744, 426, 205, 51)
      rect(streetGrey, 915, 469, 61, 72)
      rect(streetGrey, 1248, 400, 241, 265)
      rect(streetGrey, 1248, 700, 153, 242)
      rect(streetGrey, 985, 673, 184, 182)
      rect(streetGrey, 994, 856, 143, 109)
      rect('#99958a', 406, 494, 169, 87)
      for (let v = 350; v < 644; v += 79) line(walkGrey, 7, [953, v, 979, v])
      for (let v of [300, 674, 931, 1410])
        for (let u = 1196; u < 1266; u += 6) rect('#ece6d0', u + (v < 600 ? -13 : 0), v, 3, 14)
      for (let u = 746; u < 951; u += 12) rect('#c5c2a8', u, 426, 1, 20)
      function roadLine(dist, width, color) {
        const coords = offsetRoute(dist).flatMap(([x, z]) => [1040 - x / 0.225, 325 + (27 - z) / 0.227])
        line(color, width, coords.concat(coords.slice(0, 2)))
      }
      roadLine(0, 60, '#494c51')
      for (const s of [-1, 1]) {
        roadLine(s * 6.28, 0.76, '#b1aa94')
        for (const d of [1.71, 3.95])
          for (const w of [-0.78, 0.78]) {
            roadLine(s * (d + w), 2.15, '#15161628')
            roadLine(s * (d + w), 0.75, '#8e928b13')
          }
      }
      c.setLineDash([12, 10])
      roadLine(0, 1, '#d9d3b9')
      for (const s of [-1, 1]) roadLine(s * 3, 0.64, '#998f7d')
      c.setLineDash([])
      for (let v of [300, 674, 931, 1410])
        for (let u = 1196; u < 1266; u += 6) rect('#ece6d0', u + (v < 600 ? -13 : 0), v, 3, 14)
      for (const [u, v] of playSites) rect('#a77855', u - 24, v - 20, 48, 40)

      pixels = c.getImageData(0, 0, W, H)
      const data = pixels.data
      let noise = 71
      for (let i = 0; i < data.length; i += 4) {
        noise = (Math.imul(noise, 1664525) + 1013904223) | 0
        const n = noise / 485000000
        data[i] += n
        data[i + 1] += n
        data[i + 2] += n
      }
      c.putImageData(pixels, 0, 0)
    })
    const streetGrain = tarmac.bumpMap.clone()
    streetGrain.repeat.set(69, 69)
    const streetRough = tarmac.roughnessMap.clone()
    streetRough.repeat.copy(streetGrain.repeat)
    const terrain = obj(
      new T.PlaneGeometry(2048 * 0.225, 2048 * 0.227),
      new T.MeshStandardMaterial({
        map: groundMap,
        bumpMap: streetGrain,
        bumpScale: 0.146,
        roughnessMap: streetRough,
        roughness: 0.94,
      }),
      mx(704),
      -0.01,
      mz(804),
    )
    terrain.rotation.set(-PI / 2, 0, PI)
    // The street plan doubles as a material mask. Preserve the playing field,
    // road paint and paths, and swap all three PBR channels over grass.
    const turf = Array.from({ length: 3 }, (_, i) => {
      const t = canvas(512, 512, () => {})
      t.wrapS = t.wrapT = T.RepeatWrapping
      if (i) t.colorSpace = T.NoColorSpace
      return t
    })
    {
      const [c, b, r] = turf.map((t) => t.image.getContext('2d'))
      const paint = (ctx, color) => {
        ctx.scale(0.5, 0.5)
        ctx.fillStyle = color
        ctx.fillRect(0, 0, 1024, 1024)
      }
      paint(c, '#374629')
      paint(b, '#545454')
      paint(r, '#fafafa')
      let seed = 410
      const dice = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
      for (let i = 0; i < 78; i++) {
        const x = dice() * 1024,
          y = dice() * 1024,
          s = 28 + dice() * 106
        const g = c.createRadialGradient(x, y, 0, x, y, s)
        g.addColorStop(0, ['#2d3b22', '#435431', '#4a3926', '#566339'][i % 4])
        g.addColorStop(1, '#38452900')
        c.fillStyle = g
        c.fillRect(x - s, y - s, 2 * s, 2 * s)
      }
      // Draw tapered grass in a single CPU buffer. Wrap blade tips across tile edges.
      const colors = [
        [33, 45, 25],
        [53, 70, 34],
        [73, 86, 52],
        [83, 99, 54],
        [117, 128, 73],
        [97, 79, 49],
      ]
      const sod = c.getImageData(0, 0, 512, 512)
      for (const color of colors)
        for (let i = 0; i < 2950; i++) {
          const x = dice() * 512,
            y = dice() * 512,
            d = 2 + dice() * 7.5,
            f = 2 * Math.sin(x / 36 + y / 20.5) + dice() * 5 - 2.5
          for (let j = 0; j < d; j++) {
            const t = j / d,
              centre = x + f * t * (0.37 + 0.63 * t),
              u = Math.floor(centre),
              v = (Math.floor(y) - j) & 511
            for (let k = 0; k < 2; k++) {
              const offset = (v * 512 + ((u + k) & 511)) * 4
              const alpha = (0.89 - 0.45 * t) * (1 - Math.abs(centre - u - k) * 0.8)
              for (let ch = 0; ch < 3; ch++)
                sod.data[offset + ch] += (color[ch] - sod.data[offset + ch]) * alpha
            }
          }
        }
      c.putImageData(sod, 0, 0)
      for (let i = 0; i < 640; i++) {
        const x = dice() * 1024,
          y = dice() * 1024
        for (let j = 0; j < 3; j++) {
          const a = j * 2.094 + i
          c.fillStyle = j % 2 ? '#455323' : '#576b35'
          c.beginPath()
          c.ellipse(x + 3 * Math.sin(a), y + 3 * Math.cos(a), 2.6, 3.8, -a, 0, 2 * PI)
          c.fill()
        }
      }
      b.filter = 'grayscale(100%) contrast(160%) brightness(165%)'
      b.drawImage(c.canvas, 0, 0, 1024, 1024)
      b.filter = 'none'
      for (let i = 0; i < 51; i++) {
        const x = dice() * 1024,
          y = dice() * 1024,
          a = dice() * PI,
          s = 5 + dice() * 8
        for (const ctx of [c, b, r]) {
          ctx.save()
          ctx.translate(x, y)
          ctx.rotate(a)
          ctx.fillStyle =
            ctx === c ? ['#886332', '#74512e', '#9e803c'][i % 3] : ctx === b ? '#d8d8d8' : '#e7e7e7'
          ctx.beginPath()
          ctx.moveTo(-s, 0)
          ctx.quadraticCurveTo(0, -s * 0.88, s, 0)
          ctx.quadraticCurveTo(0, s * 0.86, -s, 0)
          ctx.fill()
          ctx.fillStyle = ctx === c ? '#5c412693' : '#999'
          ctx.fillRect(-s * 1.22, 0, s * 2, 0.68)
          ctx.restore()
        }
      }
    }
    terrainMaps.push(...turf, tarmac.map)
    terrain.material.onBeforeCompile = (shader) => {
      for (const [key, value] of Object.entries({
        aggregate: tarmac.map,
        grassColor: turf[0],
        grassBump: turf[1],
        grassMatte: turf[2],
      }))
        shader.uniforms[key] = { value }
      shader.fragmentShader =
        'uniform sampler2D aggregate,grassColor,grassBump,grassMatte;\n' +
        shader.fragmentShader
          .replace(
            '#include <map_fragment>',
            `
   #include <map_fragment>
   vec2 atlas=vMapUv*2048.-vec2(320.,220.);
   float field=step(abs(atlas.x-491.),134.)*step(abs(1828.-atlas.y-220.-716.),61.);
   float lawn=smoothstep(.021,.065,diffuseColor.g-diffuseColor.r)*(1.-field);
   vec2 grassUV=vBumpMapUv*1.86;
   vec3 wear=texture2D(aggregate,vBumpMapUv).rgb*1.48;
   float grey=1.-smoothstep(.17,.48,diffuseColor.r);
   diffuseColor.rgb*=mix(vec3(1.),wear,(1.-field)*grey*.74);
   vec3 grassRGB=texture2D(grassColor,grassUV).rgb;
   diffuseColor.rgb=mix(diffuseColor.rgb,grassRGB*clamp(diffuseColor.g*7.6,.38,1.34),lawn);
 `,
          )
          .replace(
            '#include <roughnessmap_fragment>',
            `
   float roughnessFactor=mix(clamp(texture2D(roughnessMap,vRoughnessMapUv).g*.92,.78,.92),texture2D(grassMatte,grassUV).g*.95,lawn);
 `,
          )
          .replace(
            '#include <normal_fragment_maps>',
            `
   float elevation=mix(texture2D(bumpMap,vBumpMapUv).r,texture2D(grassBump,grassUV).r,lawn);
   normal=perturbNormalArb(-vViewPosition,normal,bumpScale*vec2(dFdx(elevation),dFdy(elevation)),faceDirection);
 `,
          )
    }

    const slate = 0x535761,
      clay = 0x995b49
    const finishes = [0xc4bcaa, 0xb7b8b2, 0xd3c6b3, 0xb9b3a5]
    const litRoom = flat(0xffcb82, 0.89)
    await progress('Дома и школа…')
    // Address -> floor count, entrance count, facade colour, family.
    const stock = {}
    function series(ids, levels, doors, paint, type = 'panel') {
      for (const address of ids.split(' ')) stock[address] = { levels, doors, paint, type }
    }
    series('24 83 85к1 88', 14, 1, 0xc8c9c4, 'tower')
    series('14 81к1 76 82 92', 9, 4, 0xc4c6c1, 'brick')
    series('18 79к3 80', 5, 7, 0xd4c9b4)
    series('87к1 85к3 94', 5, 7, 0xbfc2be)
    series('87к3 74 84', 5, 7, 0xd9c99e)
    series('79к2 90', 5, 4, 0xbfc2be)
    series('81к2', 5, 4, 0xd4c9b4)
    series('75', 5, 10, 0xd9c99e)
    series('86к2', 5, 6, 0xd4c9b4)
    series('74Д', 2, 1, 0xd4c9b4, 'annex')
    series('16Б', 1, 1, 0xd4c9b4, 'shopfront')
    const towerBrick = finish(0xc8c9c4, 'brick', 2.1),
      towerAccent = finish(0x8f3d32, 'brick', 2.1),
      schoolBrick = finish(0xd5d7d2, 'brick', 2.1)
    const panels = new Map(
      [0xd9c99e, 0xd4c9b4, 0xbfc2be, 0xdfcfa8].map((col) => [col, finish(col, 'cement', 4.5)]),
    )
    const balustrade = canvas(256, 96, (c, w, h) => {
      c.fillStyle = '#40484a'
      c.fillRect(0, 0, w, 6)
      c.fillRect(0, 82, w, 5)
      for (let i = 0; i < 16; i++) c.fillRect(i * 16, 0, 3, h)
      c.fillStyle = '#b6bab3'
      c.fillRect(0, 0, w, 2)
    })
    const railMaterial = new T.MeshStandardMaterial({
      map: balustrade,
      alphaTest: 0.32,
      side: 2,
      roughness: 0.68,
      metalness: 0.17,
    })
    const railFace = new T.PlaneGeometry(1, 1)
    function facade(id, w, d, h, levels, type, doors) {
      const tower = type === 'tower',
        nine = type === 'brick',
        panel = type === 'panel'
      const school = type === 'school',
        kids = type === 'kids',
        pavilion = type === 'shopfront'
      const C = 0x444a4c,
        trim = 0xc9cbc5
      if (tower) {
        box(0, h + 1.87, 0, 6.6, 3.33, 5.3, towerBrick)
        box(0, h + 3.62, 0, 7, 0.25, 5.73, graphite)
        for (let s of [-1, 1]) {
          box(0, h + 2.18, s * 2.67, 4.23, 1.08, 0.1, graphite)
          for (let j = 0; j < 6; j++) box(0, h + 1.78 + j * 0.15, s * 2.77, 4.25, 0.056, 0.17, 0x989893)
        }
        box(-2.48, h + 5.25, 1.8, 0.07, 3.4, 0.07, steel)
        box(-2.48, h + 6.97, 1.8, 0.17, 0.17, 0.17, ruby)
      }
      for (let side = 0; side < 4; side++) {
        const end = side % 2 !== 0,
          W = end ? d : w,
          D = (end ? w : d) / 2
        const frontSide = side === 0
        at(0, 0, 0, (side * PI) / 2, () =>
          at(0, 0, D, 0, () => {
            function glazing(u, y, width, height, lit = false) {
              for (let s of [-1, 1]) {
                box(u + s * (width * 0.5 + 0.074), y, 0.149, 0.112, height + 0.27, 0.31, 0xb6b8b2)
                box(u, y + s * (height * 0.5 + 0.092), 0.14, width + 0.19, 0.106, 0.29, trim)
              }
              box(u, y, 0.05, width + 0.18, height + 0.2, 0.13, graphite)
              box(u, y, 0.13, width, height, 0.065, apartment(lit, u, y))
              const count = Math.ceil(width / 1.16)
              for (let j = 1; j < count; j++)
                box(u + width * (j / count - 0.5), y, 0.184, 0.062, height, 0.07, trim)
              box(u, y - height / 2 - 0.078, 0.18, width + 0.35, 0.095, 0.51, zinc)
            }
            function entry(u) {
              if (school || kids || pavilion) {
                porchHardware(u, 0, 2.56)
                plaque(
                  [school ? 'ШКОЛА № 362' : kids ? 'ДЕТСКИЙ САД № 22' : 'ТЕХНОЛОГ', 'ВХОД'],
                  u + 1.43,
                  1.59,
                  0.18,
                  1,
                  0.42,
                )
              }
              box(u, 1.26, 0.11, 1.78, 2.52, 0.23, C)
              box(u, 1.24, 0.25, 1.5, 2.29, 0.1, 0x314747)
              box(u + 0.48, 1.21, 0.34, 0.05, 0.41, 0.09, pale)
              box(u - 0.98, 1.38, 0.13, 0.15, 0.29, 0.12, graphite)
              box(u, 2.65, 0.78, 2.94, 0.18, 1.78, slate)
              box(u, 2.53, 0.92, 0.78, 0.08, 0.19, litRoom)
              box(u, 0.08, 0.68, 2.58, 0.16, 1.41, 0x858681)
            }
            function balcony(u, y, b) {
              box(u, y - 1.08, 0.59, b, 0.15, 1.31, poured)
              if (panel) {
                obj(railFace, railMaterial, u, y - 0.52, 1.2).scale.set(b, 1, 1)
                for (const s of [-1, 1]) {
                  let q = obj(railFace, railMaterial, u + s * (b / 2 - 0.03), y - 0.52, 0.6)
                  q.rotation.y = PI / 2
                  q.scale.set(1.19, 1, 1)
                  box(u + s * (b / 2 - 0.03), y - 0.52, 1.2, 0.045, 1, 0.045, C)
                }
              } else {
                box(u, y - 0.76, 1.19, b, 0.58, 0.11, tower ? towerBrick : 0xb9c0bf)
                obj(railFace, railMaterial, u, y - 0.33, 1.19).scale.set(b, 0.48, 1)
                box(u, y - 0.133, 1.19, b, 0.07, 0.17, C)
                for (const s of [-1, 1])
                  box(
                    u + s * (b / 2 - 0.065),
                    y + (tower ? 0.34 : -0.6),
                    0.61,
                    0.13,
                    tower ? 2.98 : 0.88,
                    1.19,
                    tower ? towerAccent : trim,
                  )
              }
            }
            if (school || kids || pavilion) {
              if (side === 2) downpipe(-W / 2 + 0.24, 0, h)
              for (let i = 2; i < W - 1; i += 5) {
                const x = i - W / 2
                if (frontSide && Math.abs(x) < 2) continue
                if (!pavilion) vent(x, 0.08)
                if (!frontSide && !pavilion) compressor(x, 3.54, 0.08)
              }
            }
            if (pavilion) {
              box(0, 3.29, 0.66, W + 2.54, 0.33, 1.56, 0xb4b3a5)
              box(0, 3.05, 1.38, W + 2.6, 0.41, 0.15, graphite)
              const n = Math.max(3, Math.floor(W / 1.78) | 1)
              for (let i = 0; i < n; i++) {
                let u = ((i + 0.5) / n - 0.5) * W
                if (!i && end) continue
                if (frontSide && i === (n - 1) / 2) entry(0)
                else glazing(u, 1.61, W / n - 0.19, 2.17)
              }
              if (frontSide) label('ТЕХНОЛОГ', 0, 3.27, 1.51, 8.5, 0.87, '#f8e7bf', '#283c42', true)
              return
            }
            if (nine) for (let j = 1; j <= 9; j++) box(0, j * 3.02 + 0.37, 0.011, W, 0.36, 0.027, redBrick)
            if (tower)
              for (const s of [-1, 1]) {
                box(s * (W / 2 - 0.45), h / 2, 0.017, 0.89, h, 0.052, towerAccent)
                box(s * W * 0.225, h / 2, 0.017, 0.54, h, 0.055, towerAccent)
              }
            if (panel) {
              for (let j = 0; j < levels; j++) box(0, 0.69 + j * 3.02, 0.024, W, 0.052, 0.04, 0x817e73)
              const n = end ? 3 : doors * 3
              for (let j = 1; j < n; j++) box((j / n - 0.5) * W, h / 2, 0.024, 0.048, h, 0.043, 0x817e73)
            }
            if (frontSide) for (let i = 0; i < doors; i++) entry(((i + 0.5) / doors - 0.5) * W)
            if (school || kids || type === 'annex') {
              const n = Math.max(1, Math.floor(W / 3.5))
              for (let j = 0; j < levels; j++) {
                box(0, 0.71 + j * 3.02, 0.031, W, 0.14, 0.08, school ? 0x757d81 : 0xb79066)
                for (let i = 0; i < n; i++) {
                  const u = ((i + 0.5) / n - 0.5) * W
                  if (!j && frontSide && doors && Math.abs(u) < (W / n) * 0.5 + 1) continue
                  glazing(
                    u,
                    2.06 + j * 3.02,
                    W / n - (school ? 0.24 : 0.56),
                    school ? 2.08 : 1.88,
                    rand() < 0.11,
                  )
                }
              }
              if (frontSide && id)
                label(
                  school ? 'ШКОЛА №362' : kids ? 'ДЕТСКИЙ САД №22' : id,
                  0,
                  3.54,
                  0.31,
                  Math.min(W - 0.4, kids ? 9 : 7),
                  0.76,
                  'white',
                  '#365364',
                  true,
                )
              return
            }
            const groups = tower || end ? 1 : doors,
              pitch = W / groups
            const bays = tower ? (end ? 5 : 7) : end ? 3 : nine ? 5 : 3
            for (let g = 0; g < groups; g++) {
              const center = (g + 0.5) * pitch - W / 2
              if (frontSide && nine) box(center, h / 2, 0.035, 2.04, h, 0.072, 0xa0a5a2)
              for (let i = 0; i < bays; i++) {
                const middle = i === (bays - 1) / 2,
                  u = center + ((i + 0.5) / bays - 0.5) * pitch
                if (end && !tower && !middle) continue
                const stair = middle && frontSide
                for (let j = stair ? 1 : 0; j < levels; j++) {
                  const y = 2.04 + j * 3.02
                  glazing(
                    u,
                    y,
                    stair ? 1.18 : Math.min(1.91, pitch / bays - 0.58),
                    stair ? 2.22 : 1.59,
                    rand() < 0.16,
                  )
                  if (j === 0 || stair || (end && !tower)) continue
                  const paired = id === '86к2' && !frontSide
                  if (
                    tower
                      ? middle || i === 0 || i === bays - 1
                      : nine
                        ? i === 0 || i === 4
                        : paired
                          ? !middle
                          : frontSide
                            ? i === 0
                            : i === 2
                  )
                    balcony(
                      paired ? center + Math.sign(u - center) * 1.5 : u,
                      y,
                      Math.min(2.94, pitch / bays - 0.12),
                    )
                }
              }
            }
            if (frontSide) label(id, -W / 2 + 1.58, 3.58, 0.28, 2.35, 0.96, 'white', '#244462', true)
          }),
        )
      }
    }
    let wingEntrance = 0
    function shell(id, u, v, len, depth, levels = 5, angle = 0, roof = slate, kind = '') {
      const spec = stock[id]
      const zigzag = levels === 10 && !spec
      const shop = id === 'Wildberries'
      if (spec) {
        levels = spec.levels
        kind = spec.type
        if (kind === 'tower') depth = 60
        if (kind === 'panel') roof = slate
      }
      const X = mx(u),
        Z = mz(v),
        w = len * 0.225,
        d = depth * 0.227,
        h = levels * 3.02 + 0.71
      const school = kind === 'school',
        wall = school
          ? schoolBrick
          : kind === 'kids'
            ? panels.get(0xdfcfa8)
            : kind === 'tower'
              ? towerBrick
              : kind === 'brick'
                ? limeBrick
                : (panels.get(spec?.paint) ?? finishes[Math.floor(rand() * 4)])
      mapBuildings.push([
        id,
        X,
        Z,
        w,
        d,
        angle,
        levels >= 14 ? '#97634f' : levels >= 9 ? '#566473' : levels >= 5 ? '#4c4a40' : '#343e3e',
      ])
      solid(X, Z, w, d, angle)
      site(X, Z, angle, () => {
        box(0, h / 2, 0, w, h, d, wall)
        for (let s of [-1, 1]) {
          const u = s * (w / 2 - 0.23),
            v = d / 2 + 0.19
          bar(u, 0.36, v, u, h + 0.38, v, 0.091, 0x5d6469)
          bar(u, 0.36, v, u, 0.15, v + 0.38, 0.092, 0x5d6469)
          for (let j = 1; j < h; j += 3.02) bar(u, j, v, u, j + 0.08, v, 0.113, 0x353c3e)
          bar(-w / 2, h + 0.19, s * v, w / 2, h + 0.19, s * v, 0.081, 0x686b6b)
        }
        if (w > 26) {
          box(-w * 0.26, h + 1.23, 0, 3.61, 2.4, 2.97, 0x8e8a82)
          box(-w * 0.26, h + 2.52, 0, 3.93, 0.19, 3.24, graphite)
          for (let i = 0; i < 7; i++) box(-w * 0.26, h + 0.81 + i * 0.16, 1.54, 2.12, 0.085, 0.21, graphite)
        }
        box(0, 0.41, 0, w + 0.12, 0.82, d + 0.12, 0x64666a)
        box(0, h + 0.14, 0, w + 0.43, 0.29, d + 0.43, roof)
        aerial(w * 0.22, h + 0.26, -d * 0.21)
        if (w <= 4) ventilator(-w * 0.1, h + 0.29, 0)
        for (const s of [-1, 1]) {
          box(0, h + 0.42, (s * d) / 2, w + 0.3, 0.31, 0.16, roof)
          box((s * w) / 2, h + 0.42, 0, 0.16, 0.31, d, roof)
        }
        if (kind !== 'tower')
          for (let i = 4; i < w; i += 10) {
            box(i - w / 2, h + 0.68, 0, 1.56, 1.01, 1.32, 0x848078)
            box(i - w / 2, h + 1.23, 0, 1.86, 0.13, 1.53, graphite)
            box(i - w / 2, h + 0.31, 0, 0.085, 0.07, d, 0x787777)
          }
        if (spec || school || kind === 'kids') {
          facade(id, w, d, h, levels, kind, spec?.doors ?? (id ? 1 : 0))
          return
        }
        for (let side = 0; side < 4; side++) {
          const width = side % 2 ? d : w,
            offset = (side % 2 ? w : d) / 2
          const n = Math.max(1, Math.floor(width / (school ? 2.75 : 3.34)))
          at(0, 0, 0, (side * PI) / 2, () => {
            const spacing = width / n
            if (zigzag || shop) {
              if (side === 2) downpipe(-width / 2 + 0.28, offset, h)
              if (side === 0 && zigzag) {
                box(width / 2 - 2, 3.58, offset + 0.053, 3.36, 0.41, 0.106, graphite)
                plaque(['ул. Звёздная, д. 20 к. 2'], width / 2 - 2, 3.58, offset + 0.11, 3.36, 0.41)
              }
            }
            for (let i = 0; i < n; i++) {
              let a = (i + 0.5) * spacing - width / 2,
                door = side % 2 === 0 && i % 5 === Math.min(2, n - 1)
              if (side % 2 && n > 1 && i === 1) continue
              if (door) {
                if (zigzag) {
                  // Matching doors on the reverse face share their stair's plaque.
                  const k = side === 0 ? ++wingEntrance : wingEntrance - Math.floor(i / 5)
                  porchHardware(a, offset, 2.44, k, 'кв. ' + (40 * k - 39) + '–' + 40 * k)
                } else if (shop) porchHardware(a, offset, 2.44)
                box(a, 1.19, offset + 0.07, 1.72, 2.38, 0.16, graphite)
                box(a, 1.16, offset + 0.18, 1.42, 2.28, 0.08, 0x344c50)
                box(a + 0.46, 1.08, offset + 0.24, 0.052, 0.39, 0.066, pale)
                box(a, 2.53, offset + 0.61, 2.65, 0.19, 1.61, slate)
                box(a, 2.39, offset + 0.87, 0.69, 0.07, 0.16, litRoom)
                box(a, 0.079, offset + 0.55, 2.41, 0.16, 1.15, 0x909394)
              }
              if ((zigzag || shop) && !door) vent(a, offset + 0.09)
              if (i % 5 === 0) box(a - spacing * 0.46, h / 2, offset + 0.09, 0.115, h, 0.13, 0x757675)
              for (let j = door ? 1 : 0; j < levels; j++) {
                const y = 2.03 + j * 3.02,
                  bay = side % 2 === 0 && !school && j > 0 && i % 5 === 0
                const width = school ? 2.39 : door ? 1.27 : 1.88
                const roll = rand()
                if (zigzag || shop) {
                  if (bay && j % 3 === 0) balconyLife(a, y, offset + 1.3, j + i, offset)
                  else if (!bay && j > 0 && (i + j * 3 + side) % 5 === 0) compressor(a, y - 1.31, offset)
                  else if (zigzag && side % 2 && i === 0 && j % 3 === 2) dish(a + 1.32, y, offset)
                }
                box(a, y, offset + 0.046, width + 0.18, 1.82, 0.122, graphite)
                box(a, y, offset + 0.124, width, 1.62, 0.054, apartment(roll < 0.17, a, y))
                box(a - 0.16, y, offset + 0.172, 0.066, 1.65, 0.06, 0xcacbc6)
                box(a, y - 0.9, offset + 0.16, width + 0.24, 0.092, 0.35, zinc)
                if (bay) {
                  box(a, y - 1.09, offset + 0.57, 2.89, 0.16, 1.28, poured)
                  obj(railFace, railMaterial, a, y - 0.49, offset + 1.235).scale.set(2.81, 1.02, 1)
                  box(a, y - 0.58, offset + 1.16, 2.83, 0.93, 0.12, j % 3 ? wall : 0x819097)
                  for (let s of [-1, 1]) box(a + s * 1.35, y - 0.58, offset + 0.59, 0.09, 0.93, 1.13, wall)
                  if (j % 3) {
                    box(a, y + 0.66, offset + 1.15, 2.8, 1.51, 0.055, pane)
                    for (let k of [-1, 0, 1])
                      box(a + k * 0.93, y + 0.66, offset + 1.22, 0.056, 1.54, 0.063, pale)
                  }
                }
              }
            }
            if (id && side === 0) {
              const sign = id === 'Wildberries' || school
              label(
                id,
                sign ? 0 : -width / 2 + 1.55,
                sign ? 3.96 : 3.46,
                offset + 0.35,
                sign ? Math.min(width - 0.4, 11) : 2.32,
                sign ? 1.25 : 1.11,
                'white',
                id === 'Wildberries' ? '#94258b' : '#22477b',
                true,
              )
            }
          })
        }
      })
    }
    // The north and south wings follow the changes of direction at the courtyard.
    for (const row of [
      ['20к2', 757, 495, 107, 48, 10, -PI / 4],
      ['', 814, 534, 59, 46, 10, 0.39],
      ['', 887, 554, 143, 50, 10, -PI / 4],
      ['24', 1110, 237, 80, 40, 9],
      ['87к3', 745, 378, 266, 35, 5],
      ['87к2', 784, 268, 266, 35, 5, 0, clay],
      ['87к1', 876, 153, 372, 33, 9],
      ['Wildberries', 564, 164, 92, 42, 2],
      ['', 537, 229, 107, 41, 9, PI / 2],
      ['83', 327, 305, 81, 39, 9],
      ['85к1', 405, 200, 78, 60, 14],
      ['75', 85, 170, 380, 34, 9],
      ['16Б', 1060, 906, 75, 64, 1],
      ['18', 829, 746, 266, 35, 5],
      ['86к2', 513, 886, 261, 34, 5],
      ['86к1', 517, 1031, 264, 34, 5],
      ['90', 714, 1076, 181, 35, 5, PI / 2],
      ['92', 882, 1146, 320, 36, 9, PI / 2],
      ['14', 1159, 1147, 320, 36, 9, PI / 2],
      ['88', 768, 1346, 82, 39, 9],
      ['94', 998, 1431, 374, 34, 9],
      ['84', 596, 1230, 264, 34, 5],
      ['80', 327, 1294, 265, 34, 5],
      ['82', 567, 1413, 316, 37, 9, 0, clay],
      ['74', 161, 1422, 300, 35, 5],
      ['74Д', 332, 1422, 42, 33, 2],
      ['78', 274, 1094, 87, 31, 2, 0, slate, 'kids'],
      ['', 274, 1162, 87, 33, 2, 0, slate, 'kids'],
      ['', 252, 1128, 47, 24, 2, PI / 2, slate, 'kids'],
      ['76', 47, 1136, 316, 38, 9, PI / 2],
      ['81к1', 219, 504, 320, 38, 9, PI / 2],
      ['81к2', 295, 749, 182, 34, 5, PI / 2],
      ['79к3', 36, 779, 259, 34, 5, 0, clay],
      ['79к2', 9, 561, 161, 35, 5, PI / 2],
      ['', -47, 393, 263, 34, 5],
      ['85к3', 0, 283, 265, 34, 5],
      ['13', 1335, 841, 138, 39, 4, PI / 2],
      ['', 1337, 1118, 211, 45, 7, PI / 2],
      ['', 1340, 1375, 217, 46, 9, PI / 2],
      ['', 1382, 157, 225, 47, 3],
      ['Школа №362', 490, 489, 195, 39, 4, 0, slate, 'school'],
      ['', 411, 539, 92, 35, 3, PI / 2, slate, 'school'],
      ['', 572, 539, 92, 35, 3, PI / 2, slate, 'school'],
    ])
      shell(...row)
    // Background beyond the visible map.
    for (let i = -1; i < 6; i++) {
      for (const v of [-149, 1705]) shell('', i * 277, v, 231, 45, 7 + (i % 3))
      for (const u of [-284, 1570]) shell('', u, i * 277, 227, 41, 9, PI / 2)
    }
    const pitch = canvas(1536, 704, (c, w, h) => {
      c.fillStyle = '#a04f41'
      c.fillRect(0, 0, w, h)
      c.strokeStyle = '#e4c4a4'
      c.lineWidth = 4
      for (let i = 0; i < 4; i++) {
        c.beginPath()
        roundedPath(c, 16 + i * 20, 16 + i * 20, w - 32 - i * 40, h - 32 - i * 40, 336 - i * 20)
        c.stroke()
      }
      for (let i = 0; i < 12; i++) {
        c.fillStyle = i % 2 ? '#39734d' : '#427d53'
        c.fillRect(276 + 82 * i, 86, 82, 532)
      }
      c.strokeStyle = 'white'
      c.lineWidth = 5
      c.strokeRect(300, 106, 936, 492)
      c.beginPath()
      c.moveTo(768, 106)
      c.lineTo(768, 598)
      c.stroke()
      c.beginPath()
      c.arc(768, 352, 81, 0, 2 * PI)
      c.stroke()
      for (const s of [-1, 1]) {
        let a = 768 - 468 * s
        c.strokeRect(a, 205, 158 * s, 294)
        c.strokeRect(a, 275, 61 * s, 154)
        c.fillStyle = 'white'
        c.fillRect(a + 105 * s, 349, 7, 7)
      }
    })
    const fieldX = mx(491),
      fieldZ = mz(716)
    const meshFence = canvas(128, 128, (c) => {
      c.strokeStyle = '#7b9790'
      c.lineWidth = 2.2
      c.beginPath()
      for (let j = -128; j <= 256; j += 16) {
        c.moveTo(j, 0)
        c.lineTo(j + 128, 128)
        c.moveTo(j, 0)
        c.lineTo(j - 128, 128)
      }
      c.stroke()
    })
    meshFence.wrapS = meshFence.wrapT = T.RepeatWrapping
    meshFence.repeat.set(3, 3)
    const fencing = new T.MeshStandardMaterial({
      map: meshFence,
      side: 2,
      alphaTest: 0.35,
      metalness: 0.26,
      roughness: 0.67,
    })
    const net = new T.PlaneGeometry(3, 3)
    for (const s of [-1, 1]) {
      const X = fieldX + 30.5 * s
      solid(X, fieldZ, 0.11, 21)
      site(X, fieldZ, PI / 2, () => {
        for (let j = -3; j <= 3; j++) obj(net, fencing, j * 3, 1.61, 0)
        for (let j = -3.5; j < 4; j++) bar(j * 3, 0, 0, j * 3, 3.24, 0, 0.052, 0x405e56)
        for (let y of [0.11, 3.11]) bar(-10.5, y, 0, 10.5, y, 0, 0.045, 0x405e56)
      })
    }
    stadiumPoint = [fieldX, fieldZ]
    groundMap.image
      .getContext('2d')
      .drawImage(pitch.image, 491 - 30 / 0.225, 716 - 13.75 / 0.227, 60 / 0.225, 27.5 / 0.227)
    groundMap.needsUpdate = true
    // A separate muted base layer keeps the actual world texture intact.
    mapGround = document.createElement('canvas')
    mapGround.width = mapGround.height = 1536
    {
      const ctx = mapGround.getContext('2d')
      ctx.filter = 'saturate(28%) brightness(84%)'
      ctx.drawImage(groundMap.image, 0, 0, 1536, 1536)
    }
    mapExtent = [
      terrain.position.x,
      terrain.position.z,
      terrain.geometry.parameters.width,
      terrain.geometry.parameters.height,
    ]
    pitch.dispose()
    for (const s of [-1, 1]) {
      const X = fieldX + goal.line * s
      for (const k of [-1, 1]) {
        const Z = fieldZ + k * goal.halfWidth
        box(X, 1.17, Z, 0.12, 2.34, 0.12, white)
        solid(X, Z, 0.14, 0.14)
        bar(X, 2.32, Z, X + 1.45 * s, 0.04, Z, 0.048, white)
      }
      box(X, goal.height, fieldZ, 0.12, 0.12, 5.88, white)
      for (let i = -14; i <= 14; i++)
        bar(X, 2.3, fieldZ + i * 0.2, X + 1.45 * s, 0.03, fieldZ + i * 0.2, 0.011, pale)
      for (let j = 0; j < 11; j++)
        box(X + 1.45 * s * (1 - j / 11), 0.04 + j * 0.207, fieldZ, 0.018, 0.018, 5.8, pale)
      for (let k of [-1, 1]) {
        let A = fieldX + 29 * s,
          B = fieldZ + 12 * k
        box(A, 4, B, 0.16, 8, 0.16, graphite)
        solid(A, B, 0.2, 0.2)
        box(A, 8, B, 1.61, 0.64, 0.38, graphite)
        box(A, 8, B - 0.2 * k, 1.48, 0.5, 0.04, coolBulb)
      }
    }
    // Covered play verandas around kindergarten 22.
    for (const [u, v] of [
      [189, 1041],
      [267, 1027],
      [293, 1218],
      [145, 1178],
    ]) {
      const X = mx(u),
        Z = mz(v)
      site(X, Z, 0, () => {
        box(0, 0.09, 0, 4.7, 0.18, 2.85, 0xa79172)
        box(0, 2.51, 0, 5.25, 0.25, 3.32, 0x557277)
        box(0, 0.73, -1.32, 4.6, 1.31, 0.1, 0xc1a478)
        box(0, 0.54, -0.87, 4.37, 0.13, 0.61, 0xaf7450)
        for (let s of [-1, 1])
          for (let t of [-1, 1]) {
            box(s * 2.22, 1.25, t * 1.3, 0.14, 2.5, 0.14, 0xa04d38)
            solid(X + s * 2.22, Z + t * 1.3, 0.16, 0.16)
          }
      })
      solid(X, Z - 1.04, 4.65, 0.91)
      mapBuildings.push(['', X, Z, 5.25, 3.32, 0, '#343e3e'])
    }
    // Dark welded sections, sliding service entrances and narrow foot gates.
    const weld = new T.MeshStandardMaterial({ color: 0x2c3338, roughness: 0.65, metalness: 0.26 })
    const gateTrim = tint(weld, 0x697778)
    function weldPanel(w, h, mat, gate = false) {
      for (const y of [0.155, h - 0.12]) box(0, y, 0, w, 0.048, 0.045, mat)
      const n = Math.ceil(w / 0.149)
      for (let i = 0; i < n; i++) box(w * ((i + 0.5) / n - 0.5), h * 0.51, 0, 0.019, h - 0.085, 0.022, mat)
      if (gate) {
        for (const s of [-1, 1]) box((s * w) / 2, h * 0.51, 0, 0.053, h - 0.05, 0.06, gateTrim)
        bar(-w / 2, 0.15, 0, w / 2, h - 0.12, 0, 0.023, gateTrim)
        box(-w * 0.39, 1.02, 0.051, 0.082, 0.22, 0.036, zinc)
      }
    }
    function campus(name, u0, v0, u1, v1) {
      const x0 = mx(u0),
        x1 = mx(u1),
        z0 = mz(v0),
        z1 = mz(v1),
        w = x0 - x1,
        d = z0 - z1
      enclosures.push({ name, x0, x1, z0, z1 })
      for (const [x, z, len, angle, gate] of [
        [x1, z0, w, 0, 1.64],
        [x0, z0, d, PI / 2, 4.52],
        [x0, z1, w, PI, 1.64],
        [x1, z1, d, -PI / 2, 1.64],
      ]) {
        const dx = Math.cos(angle),
          dz = -Math.sin(angle)
        const coord = (k) => [x + dx * k, z + dz * k]
        const centre = len * (gate > 2 ? 0.69 : 0.48)
        const a = centre - gate * 0.5,
          b = centre + gate * 0.5
        for (const [from, to] of [
          [0, a],
          [b, len],
        ]) {
          const n = Math.ceil((to - from) / 2.52),
            step = (to - from) / n
          for (let i = 0; i < n; i++) {
            const t = from + step * (i + 0.5),
              [X, Z] = coord(t)
            solid(X, Z, step, 0.082, angle)
            site(X, Z, angle, () => {
              weldPanel(step, 2, weld)
              box(-step / 2, 1, 0, 0.075, 2.045, 0.077, weld)
              box(-step / 2, 2.023, 0, 0.088, 0.034, 0.09, gateTrim)
            })
          }
        }
        const [X, Z] = coord(centre)
        site(X, Z, angle, () => {
          for (const side of [-1, 1]) {
            box((side * gate) / 2, 1.049, 0, 0.119, 2.098, 0.124, weld)
            box((side * gate) / 2, 2.115, 0, 0.142, 0.046, 0.149, gateTrim)
          }
          const frame = drawing.root,
            leaf = group(0, 0, 0.116)
          drawing.root = leaf
          weldPanel(gate, 2, weld, true)
          batch(leaf)
          dynamic(leaf)
          drawing.root = frame
          campusGates.push({ leaf, w: gate, x: X, z: Z, slide: 0, a: coord(a), b: coord(b) })
          if (angle === 0) label(name, -gate * 0.5 - 1.11, 1.38, 0.096, 1.93, 0.426, '#f2dfaf', '#203644')
        })
      }
    }
    campus('ШКОЛА № 362', 341, 443, 642, 804)
    campus('ДЕТСКИЙ САД № 22', 121, 1006, 351, 1239)
    // Playground locations are in the same survey coordinates as the old pads.
    // The 20к2 yard moves 19 plan units (4.31 m) south of its previous centre.
    const rubberTile = new T.MeshStandardMaterial({
      color: 0x9a5341,
      roughness: 0.96,
      bumpMap: tarmac.bumpMap,
      bumpScale: 0.21,
    })
    const tealTile = tint(rubberTile, 0x37646a)
    const safetyYellow = tint(weld, 0xe6a43b),
      playRed = tint(weld, 0xc74132),
      playTeal = tint(weld, 0x258587)
    for (const [u, v] of playSites) {
      const X = mx(u),
        Z = mz(v)
      playAreas.push([X, Z])
      site(X, Z, 0, () => {
        for (let i = -5; i <= 5; i++)
          for (let j = -4; j <= 4; j++)
            box(
              i,
              0.018,
              j,
              0.993,
              0.053,
              0.993,
              (i + j) % 5 === 0 || Math.abs(i) === 5 || Math.abs(j) === 4 ? tealTile : rubberTile,
            )
        for (const [x, z, w, a] of [
          [0, -4.5, 11, 0],
          [-3.23, 4.5, 4.54, 0],
          [3.23, 4.5, 4.54, 0],
          [-5.5, 0, 9, PI / 2],
          [5.5, 0, 9, PI / 2],
        ]) {
          solid(X + x, Z + z, w, 0.071, a)
          at(x, 0, z, a, () => {
            const count = Math.ceil(w / 0.19)
            for (let i = 0; i <= count; i++)
              box((i / count - 0.5) * w, 0.411, 0, 0.032, 0.743, 0.032, i % 2 ? safetyYellow : playTeal)
            for (const y of [0.18, 0.75]) bar(-w / 2, y, 0, w / 2, y, 0, 0.031, playTeal)
          })
        }
        // Elevated slide with a curved runout, two rails, and a ladder.
        at(-3.25, 0, -1.59, 0, () => {
          for (const side of [-1, 1])
            for (const end of [-1, 1])
              bar(0.55 * side, 0, 0.53 * end, 0.55 * side, 3.01, 0.53 * end, 0.054, playTeal)
          box(0, 1.56, 0, 1.22, 0.13, 1.15, 0xaa7744)
          for (const s of [-1, 1]) {
            box(s * 0.32, 3.17, 0, 0.79, 0.087, 1.69, playRed).rotation.z = -s * 0.49
            for (let i = 0; i < 6; i++)
              bar(s * 0.55, 1.58, i * 0.18 - 0.45, s * 0.55, 2.36, i * 0.18 - 0.45, 0.027, safetyYellow)
            bar(s * 0.55, 2.37, -0.52, s * 0.55, 2.37, 0.52, 0.034, safetyYellow)
            bar(s * 0.41, 0.05, -1.45, s * 0.41, 1.67, -0.51, 0.037, playTeal)
          }
          for (let j = 1; j <= 6; j++)
            bar(-0.42, j * 0.233, -1.45 + j * 0.137, 0.42, j * 0.233, -1.45 + j * 0.137, 0.034, safetyYellow)
          const drop = (t) => 1.63 - 1.405 * t * t * (3 - 2 * t)
          for (let i = 0; i < 19; i++) {
            const a = drop(i / 19),
              b = drop((i + 1) / 19),
              z = 0.53 + i * 0.17
            box(
              0,
              (a + b) * 0.5,
              z + 0.085,
              0.91,
              0.061,
              Math.hypot(0.17, a - b) + 0.009,
              safetyYellow,
            ).rotation.x = Math.atan2(a - b, 0.17)
            for (const s of [-1, 1])
              bar(s * 0.446, a + 0.079, z, s * 0.446, b + 0.079, z + 0.17, 0.074, playRed)
          }
        })
        solid(X - 3.25, Z - 0.49, 1.19, 5.25)
        // Double swings with suspended seats.
        for (const s of [-1, 1])
          for (const end of [-1, 1])
            bar(2 + s * 1.94, 0.04, -2.36 + end * 1.03, 2 + s * 1.94, 2.53, -2.36, 0.055, playTeal)
        bar(-0.08, 2.53, -2.36, 4.08, 2.53, -2.36, 0.067, safetyYellow)
        for (const x of [1.06, 2.94]) {
          for (const s of [-1, 1]) {
            rim(x + s * 0.34, 2.45, -2.36, 0.072, 0.013, zinc)
            bar(x + s * 0.34, 2.42, -2.36, x + s * 0.32, 0.56, -2.36, 0.014, zinc)
          }
          rounded(x, 0.54, -2.36, 0.78, 0.073, 0.37, playRed)
          solid(X + x, Z - 2.36, 0.75, 0.37)
        }
        for (const s of [-1, 1]) solid(X + 2 + s * 1.94, Z - 2.36, 0.11, 2.15)
        // Sandbox with timber edging and corner seats.
        box(3.21, 0.154, 2.33, 2.85, 0.21, 2.28, 0xcfac74)
        for (const s of [-1, 1]) {
          box(3.21 + s * 1.41, 0.2, 2.33, 0.142, 0.33, 2.47, 0x955d3c)
          box(3.21, 0.2, 2.33 + s * 1.16, 2.91, 0.33, 0.138, 0xac714b)
          for (const k of [-1, 1])
            box(3.21 + s * 1.19, 0.406, 2.33 + k * 0.94, 0.61, 0.09, 0.6, s > 0 ? playTeal : safetyYellow)
        }
        oval(3.2, 0.24, 2.44, 0.55, 0.22, 0.48, 0xe3c48e)
        bar(2.6, 0.26, 2, 2.6, 0.54, 2, 0.147, playRed)
        bar(2.6, 0.534, 2, 2.6, 0.546, 2, 0.128, 0x603825)
        rim(2.6, 0.56, 2, 0.15, 0.012, safetyYellow)
        bar(3.41, 0.4, 2.32, 3.82, 0.77, 2.41, 0.025, playTeal)
        rim(3.82, 0.77, 2.41, 0.069, 0.018, playTeal)
        solid(X + 3.21, Z + 2.33, 2.96, 2.49)
        for (const a of [-1, 1])
          for (const s of [-1, 1])
            bar(a * 0.66, 0, 0.97 + s * 1.13, a * 0.66, 1.93, 0.97 + s * 1.13, 0.043, playRed)
        for (let j = 0; j <= 9; j++) {
          bar(-0.66, 1.93, -0.16 + 0.25 * j, 0.66, 1.93, -0.16 + 0.25 * j, 0.033, safetyYellow)
          if (j < 7)
            for (const s of [-1, 1])
              bar(
                -0.66,
                0.25 + j * 0.25,
                0.97 + s * 1.13,
                0.66,
                0.25 + j * 0.25,
                0.97 + s * 1.13,
                0.026,
                playTeal,
              )
        }
        for (const s of [-1, 1]) bar(s * 0.66, 1.93, -0.16, s * 0.66, 1.93, 2.1, 0.043, playTeal)
        solid(X, Z + 0.97, 1.37, 2.3)
        for (const [x, z, w, d] of [
          [-3.2, -1.1, 4, 5],
          [2, -2.4, 6, 2],
          [0, 0.8, 2.4, 4],
          [3.2, 2.3, 4, 4],
        ])
          spot(x, 0.049, z, w, d, 0, 0.44)
      })
    }
    // Concrete edge courses follow the same bends as the traffic lanes.
    for (const s of [-1, 1]) {
      const edge = offsetRoute(s * 6.82)
      for (let i = 0; i < edge.length; i++) {
        const [x, z] = edge[i],
          [a, b] = edge[(i + 1) % edge.length],
          w = Math.hypot(a - x, b - z)
        const X = (x + a) * 0.5,
          Z = (z + b) * 0.5
        if (Math.abs(X + 42) < 12 && [-55, -91, 32, -122].some((v) => Math.abs(Z - v) < 3.2)) continue
        site(X, Z, Math.atan2(z - b, a - x), () => box(0, 0.042, 0, w - 0.008, 0.116, 0.193, 0x979994))
      }
    }

    drawing.seed = 4258669014
    function park(u, v, a = 0, bus = false) {
      const X = mx(u),
        Z = mz(v),
        w = bus ? 2.54 : 1.88,
        d = bus ? 10.6 : 4.15
      if (
        (X > -28 && X < 38 && Z > -53 && Z < 37) ||
        playAreas.some(([x, z]) => Math.abs(X - x) < 7 && Math.abs(Z - z) < 7) ||
        obstructed(X, Z, 1.14) ||
        blocks.some(([a, b, c, d]) => X > a - 1.1 && X < b + 1.1 && Z > c - 2.2 && Z < d + 2.2)
      )
        return
      solid(X, Z, w, d, a)
      site(X, Z, a, () => {
        if (!bus) {
          vehicle(Math.floor(rand() * 6))
          return
        }
        const col = 0x12afaf
        rounded(0, 0.66, 0, w, 0.7, d, col)
        for (const s of [-1, 1]) {
          box(0, 0.481, s * (d / 2 + 0.011), w * 0.93, 0.129, 0.054, graphite)
          box(0, 0.667, s * (d / 2 + 0.043), 0.55, 0.14, 0.028, ivory)
          for (let k of [-1, 1]) {
            bar(k * (w * 0.52), 0.36, s * d * 0.32, k * (w * 0.534), 0.36, s * d * 0.32, 0.308, 0x939899)
            bar(k * (w * 0.534), 0.36, s * d * 0.32, k * (w * 0.539), 0.36, s * d * 0.32, 0.094, graphite)
          }
        }
        const h = 1.84
        rounded(0, 1 + h / 2, 0, w - 0.18, h, d - 0.16, motorGlass)
        rounded(0, 1 + h, 0, w - 0.15, 0.12, d, 0xc6cece)
        for (const s of [-1, 1]) {
          for (const k of [-1, 1]) {
            box(k * w * 0.34, 0.77, s * d * 0.5, 0.41, 0.16, 0.052, s === 1 ? red : 0xdfdace)
            bar(k * w * 0.39, 0.36, s * d * 0.32, k * w * 0.52, 0.36, s * d * 0.32, 0.51, 0x15161a)
          }
          for (let j = -4; j <= 4; j++) box((s * (w - 0.16)) / 2, 1 + h / 2, j * 1.12, 0.065, h, 0.095, col)
        }
      })
    }
    for (let i = 0; i < 16; i++) park(752 + 12 * i, 437, (rand() - 0.5) * 0.24)
    for (let i = 0; i < 6; i++) park(879 + i * 13, 460 + i * 12, -PI / 4)
    for (const [u, v, n] of [
      [695, 682, 17],
      [635, 400, 17],
      [402, 855, 9],
      [670, 292, 11],
      [377, 1055, 12],
      [464, 1198, 16],
      [840, 1400, 16],
      [872, 954, 10],
      [24, 139, 20],
    ]) {
      for (let j = 0; j < n; j++) if (rand() > 0.26) park(u + 14 * j, v)
    }
    for (let i = 0; i < 8; i++) {
      park(1287 + i * 16, 433, 0, true)
      park(1320 + i * 16, 570, -0.34, true)
    }
    for (let i = 0; i < 8; i++) park(1294, 716 + i * 23, PI / 2)

    const trees = []
    function grow(u, v) {
      const X = mx(u),
        Z = mz(v)
      if (playAreas.some(([x, z]) => Math.abs(X - x) < 7 && Math.abs(Z - z) < 6)) return
      if (
        (Math.abs(X - fieldX) < 32 && Math.abs(Z - fieldZ) < 16) ||
        (X > -36 && X < 18 && Z > -94 && Z < 31) ||
        (X < -47 && Z < -38 && Z > -91) ||
        obstructed(X, Z, 2.4)
      )
        return
      const i =
        4 * (Math.floor((v + 220) * terrainScale) * terrainSize + Math.floor((u + 320) * terrainScale))
      if (pixels.data[i + 1] - pixels.data[i] < 38) return
      if (trees.some(([a, b]) => (X - a) ** 2 + (Z - b) ** 2 < 16)) return
      trees.push([X, Z])
      solid(X, Z, 0.38, 0.38)
      const h = 4.2 + rand() * 5.7,
        r = 1.7 + rand() * 1.7
      site(X, Z, 0, () => {
        tree(0, 0, h, r)
        if (rand() < 0.4) shrub(0, 0.63, 0, 1.02)
      })
    }
    for (let [u, v, w, d] of [
      [323, 488, 121, 254],
      [498, 970, 354, 155],
      [530, 1114, 270, 112],
      [770, 344, 394, 70],
      [502, 800, 308, 61],
      [1018, 1147, 180, 367],
      [831, 784, 300, 75],
      [1147, 485, 53, 343],
      [164, 876, 183, 137],
      [108, 541, 109, 435],
      [665, 172, 644, 95],
      [273, 1197, 368, 369],
    ]) {
      for (let i = 0; i < (w * d) / 120; i++) grow(u + (rand() - 0.5) * w, v + (rand() - 0.5) * d)
    }
    for (let i = 0; i < 3600; i++) grow(rand() * 1680 - 178, rand() * 1780 - 133)
    for (let [u, v] of [
      [944, 591],
      [926, 621],
      [872, 666],
      [845, 652],
      [761, 665],
      [709, 580],
      [713, 548],
      [933, 352],
      [954, 383],
      [705, 473],
      [1139, 365],
      [1153, 413],
      [1147, 547],
    ])
      grow(u, v)
    // Search the grass mask on either side of a path. Test the full bed
    // against paving and existing walls, gates, trunks and parked vehicles.
    function grassAt(u, v) {
      const i =
        4 * (Math.floor((v + 220) * terrainScale) * terrainSize + Math.floor((u + 320) * terrainScale))
      return pixels.data[i + 1] - pixels.data[i] >= 38
    }
    for (const [u, v] of [
      [255, 1068],
      [271, 1186],
      [454, 461],
      [492, 461],
      [523, 461],
      [753, 452],
      [896, 603],
      [775, 552],
      [850, 491],
      [941, 544],
      [986, 544],
      [954, 680],
      [1024, 728],
    ]) {
      for (const offset of [0, -5, 5, -12, 12, -18, 18, -24, 24, -31, 31]) {
        const row = v + offset,
          z = mz(row)
        let clear = true
        for (let d = -13; d <= 13; d += 2) {
          if (!grassAt(u + d, row - 2) || !grassAt(u + d, row + 2) || obstructed(mx(u + d), z, 0.54)) {
            clear = false
            break
          }
        }
        if (!clear) continue
        site(mx(u), z, 0, () => hedge(-2.86, 0, 12))
        break
      }
    }
    // Ground contact shadows are baked after copying the independent HUD layer.
    {
      const c = groundMap.image.getContext('2d')
      c.save()
      c.setTransform(terrainSize / 3072, 0, 0, terrainSize / 3072, 0, 0)
      for (const [x, z] of trees) {
        const u = (1360 - x / 0.225) * 1.5,
          v = (545 + (27 - z) / 0.227) * 1.5
        const g = c.createRadialGradient(u, v, 0, u, v, 26)
        g.addColorStop(0, '#0c100ac0')
        g.addColorStop(1, '#0a0c0a00')
        c.fillStyle = g
        c.fillRect(u - 26, v - 26, 52, 52)
      }
      c.restore()
      groundMap.needsUpdate = true
    }
    pixels = null
    function post(u, v) {
      let X = mx(u),
        Z = mz(v)
      if (v === 60) Z = 83.75 - ((X + 39.15) * 5.5) / 323.15 + 8.1
      if (v === 1446) Z = -236.8 + ((X - 40) * 1.7) / 244 + 8.45
      if (route.some(([a, b]) => (X - a) ** 2 + (Z - b) ** 2 < 55)) return
      if (obstructed(X, Z, 1)) return
      poles.push([X, Z])
      solid(X, Z, 0.19, 0.19)
      site(X, Z, 0, () => {
        bar(0, 0, 0, 0, 5.41, 0, 0.083, graphite)
        bar(0, 0, 0, 0, 0.91, 0, 0.14, graphite)
        for (let j = 0; j < 5; j++) {
          let a = (j * PI) / 10,
            b = a + PI / 10
          bar(
            0.62 * (Math.cos(a) - 1),
            5.41 + 0.62 * Math.sin(a),
            0,
            0.62 * (Math.cos(b) - 1),
            5.41 + 0.62 * Math.sin(b),
            0,
            0.059,
            graphite,
          )
        }
        oval(-1, 6.03, 0, 0.57, 0.157, 0.24, graphite)
        oval(-1, 5.94, 0, 0.452, 0.084, 0.185, lamp)
        lightShaft(-1, 0, 5.88)
        halo(-1, 5.83, 0, 2.5, 0xffcb85)
        spot(-1, 0.018, 0, 8.2, 8.2, 0xffb965, 0.19)
      })
    }
    for (let i = 0; i < 14; i++) {
      post(1171 + i * 2, 131 + i * 98)
      post(i * 89, 60)
      post(i * 89, 1446)
    }
    for (let [u, v, n, du, dv] of [
      [652, 416, 10, 1, 86],
      [309, 840, 8, 90, -1],
      [184, 315, 6, 1, 79],
      [995, 326, 5, 0, 81],
      [840, 1010, 5, 0, 81],
      [675, 704, 4, 91, -1],
      [764, 413, 3, 90, 0],
      [397, 593, 3, 95, 0],
    ])
      for (let j = 0; j < n; j++) post(u + j * du, v + j * dv)
    for (const [key, g] of sectors) {
      const [ix, iz] = key.split(',').map(Number)
      g.userData.center = [ix * 48 + 24, iz * 48 + 24]
      batch(g)
      // Flatten empty transforms left after instancing.
      const prune = (o) => {
        for (const child of [...o.children])
          if (child.isGroup) {
            prune(child)
            if (!child.children.length) o.remove(child)
          }
      }
      prune(g)
      dynamic(g)
    }
  }

  shelter(-30.6, 19.5, -PI / 2)

  shelter(-49.3, -42.2, PI / 2)

  shelter(-32.8, -76.5, -PI / 2)

  shelter(-53.7, -236, PI / 2)

  shelter(7.7, 92.9, PI)

  shelter(224, -244.8, 0)

  shelter(-18, -252, 0)

  await progress('Транспорт…')
  lanes = [trafficLane(1), trafficLane(-1)]

  for (const [x, z] of stops) {
    const nearest = lanes.map((l) => l.nearest(x, z)),
      i = +(nearest[1].dist < nearest[0].dist)
    lanes[i].halts.push(nearest[i].d)
  }

  for (const lane of lanes) lane.halts.sort((a, b) => a - b)

  movingBodies = [coachwork(0, false, true), coachwork(1, false, true)]

  azure = new T.MeshStandardMaterial({ color: 0x0db7b7, roughness: 0.5, metalness: 0.16 })

  transitWhite = tint(azure, 0xe1e7e5)
  trimBus = tint(azure, 0x151f2a)

  passengerGlass = motorGlass.clone()

  Object.assign(passengerGlass, { transparent: true, opacity: 0.38, depthWrite: false })
  passengerGlass.emissive.set(0x243849)

  passengerGlass.emissiveIntensity = 0.58

  busStrip = flat(0xffebc3, 1.52)

  routeBoards = new Map()

  safetyBus = tint(azure, 0xe5b551)

  // Wheels are separate from the coachwork, with off-centre lug nuts and spokes.
  rollingWheel = new T.Group()

  {
    const old = drawing.root
    drawing.root = rollingWheel
    bar(-0.102, 0, 0, 0.102, 0, 0, 0.335, tyre)
    bar(-0.11, 0, 0, 0.11, 0, 0, 0.216, graphite)
    for (const s of [-1, 1]) {
      rim(0.112 * s, 0, 0, 0.208, 0.014, zinc).rotation.y = PI / 2
      for (let i = 0; i < 7; i++) {
        const a = (i * 2 * PI) / 7
        bar(0.114 * s, 0, 0, 0.114 * s, 0.194 * Math.sin(a), 0.194 * Math.cos(a), 0.022, zinc)
      }
    }
    bar(-0.132, 0, 0, 0.132, 0, 0, 0.061, zinc)
    batch(drawing.root)
    drawing.root = old
  }

  roadPool = []

  for (let i = 0; i < 42; i++) roadPool.push(roadUser(i, i < 6, [16, 63, 186, 63, 186, 16][i % 6]))

  suspended = new T.BufferGeometry()

  suspended.setAttribute('position', new T.Float32BufferAttribute(floating, 3))

  glints = new T.Points(
    suspended,
    new T.PointsMaterial({
      size: 0.027,
      color: 0xffdaa5,
      transparent: true,
      opacity: 0.59,
      map: shadow,
      depthWrite: false,
    }),
  )

  glints.material.onBeforeCompile = (shader) => {
    shader.uniforms.seconds = breeze
    shader.vertexShader =
      'uniform float seconds;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
   #include <begin_vertex>
   float phase=position.x*27.+position.z*19.;
   transformed+=vec3(.11*sin(phase+seconds*.74),.17*sin(phase*2.+seconds*.42),.09*cos(phase+seconds*.56));
 `,
      )
  }

  yard.add(glints)

  drawing.seed = 1308895722

  batch(yard)

  drawing.root = scene
}

export function releaseWorldTargets() {
  // Includes terrain samplers bound through shader uniforms.
  if (sources) for (const { views } of sources.values()) for (const tex of views) tex.dispose()
  if (mirrors) for (const { rt } of mirrors) rt.dispose()
  lastReflection = -Infinity
}

function prepareDetails() {
  // Texture copies with different UV scales often share one Three.js Source.
  // Resize the source once and invalidate all corresponding GPU samplers.
  // Small static hardware can be skipped outside a short radius on weak GPUs.
  sources = new Map()
  qualityExtras = []
  foliageCounts = []
  detailRanges = []

  yard.updateWorldMatrix(true, true)

  for (const sector of sectors.values()) {
    const details = []
    sector.traverse((mesh) => {
      if (!mesh.isInstancedMesh || mesh.material === leafCloud || mesh.material.transparent) return
      const matrix = new T.Matrix4(),
        scale = new V()
      let max = 0
      for (let i = 0; i < mesh.count && max < 1.6; i++) {
        mesh.getMatrixAt(i, matrix)
        scale.setFromMatrixScale(matrix)
        max = Math.max(max, scale.x, scale.y, scale.z)
      }
      if (max > 1.6 || (mesh.geometry !== cube && mesh.geometry !== tube)) return
      const entry = { mesh, limit: max < 0.3 ? 39 : 55 }
      details.push(entry)
      detailRanges.push(entry)
    })
    sector.userData.details = details
  }

  yard.traverse((o) => {
    if (o.material === mistMat || o.isSprite) qualityExtras.push(o)
    if (o.isInstancedMesh && o.material === leafCloud) {
      // Interleave leaves from different trees so reduced density keeps every crown.
      const a = o.instanceMatrix.array,
        copy = a.slice()
      for (let i = 0; i < o.count; i++) {
        const source = i < Math.ceil(o.count / 2) ? i * 2 : (i - Math.ceil(o.count / 2)) * 2 + 1
        a.set(copy.subarray(source * 16, source * 16 + 16), 16 * i)
      }
      foliageCounts.push([o, o.count])
    }
  })

  for (const t of terrainMaps) trackTexture(t)

  scene.traverse((o) => {
    const m = o.material
    if (m) for (const tex of [m.map, m.bumpMap, m.roughnessMap, m.emissiveMap]) trackTexture(tex)
  })

  applyQuality()
}

export {
  canvas,
  tint,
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
  shadow,
  spot,
  halo,
  motions,
  panelButtons,
  lobbyLeaves,
  dynamic,
  front,
  bayMin,
  bayMax,
  endWall,
  streetWall,
  lobbyBack,
  farWall,
  sideWall,
  vestibule,
  pivotX,
  jambX,
  leafWidth,
  outerX,
  radius,
  liftZ,
  liftScale,
  windowZ,
  hopperX,
  hopperZ,
  knock,
  swing,
  animateDoors,
  leak,
  floors,
  bells,
  chutes,
  doors,
  mould,
  rim,
  disc,
  brass,
  oldBulb,
  personal,
  stairCore,
  cabin,
  cars,
  reflectionCam,
  reflectCabin,
  activeLift,
  riding,
  atFloor,
  requestFloor,
  updateCar,
  drawCar,
  fleck,
  rounded,
  rooms,
  yard,
  blocks,
  entrances,
  portals,
  distanceMeshes,
  vehicleBatches,
  breeze,
  poles,
  terrace,
  loft,
  stairsStart,
  stairsEnd,
  gates,
  arcade,
  gateAt,
  mallAllowed,
  plazaHeight,
  animateShops,
  radar,
  ink,
  mapBuildings,
  mapGround,
  mapExtent,
  stops,
  stadiumPoint,
  joinWings,
  campusGates,
  sectors,
  obstructed,
  inTraffic,
  driveTraffic,
  glints,
  applyQuality,
  buildWorld,
  prepareDetails,
}
