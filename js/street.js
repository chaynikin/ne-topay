import { game, night } from './campaign.js'
import { T } from './vendor/three.js'

const faces = new Map()

// Keep one texture per capture, including a shared sky. Upload smaller
// copies to mobile GPUs and keep the original WebP available for preset changes.
function loadFace(file) {
  if (faces.has(file)) return faces.get(file)
  const image = new Image()
  const buffer = document.createElement('canvas')
  buffer.width = buffer.height = 1
  const texture = new T.CanvasTexture(buffer)
  texture.colorSpace = T.SRGBColorSpace
  let tier = 0

  function resize() {
    const size = [512, 768, 1280, 1280][tier]
    if (!image.naturalWidth || size === texture.image.width) return
    texture.dispose()
    if (size === image.naturalWidth) {
      texture.image = image
      buffer.width = buffer.height = 1
    } else {
      buffer.width = buffer.height = size
      const ctx = buffer.getContext('2d')
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(image, 0, 0, size, size)
      texture.image = buffer
    }
    texture.needsUpdate = true
  }
  const face = {
    texture,
    quality(level) {
      tier = level
      resize()
    },
  }
  image.onload = resize
  image.src = new URL(`../assets/${file}.webp`, import.meta.url).href
  faces.set(file, face)
  return face
}

// Captured facing -X over the Zvezdnaya stop on the street side of #22. Each window looks
// through the same five faces. The sixth direction is behind solid walls.
export function streetView(scene, apartment) {
  const skies = []
  const view = new T.Group()
  const plane = new T.PlaneGeometry(60, 60)
  const turn = Math.PI / 2
  const maps = []
  for (const [name, x, y, z, pitch, yaw] of [
    ['front', 0, 0, -30, 0, 0],
    ['left', -30, 0, 0, 0, turn],
    ['right', 30, 0, 0, 0, -turn],
    ['down', 0, -30, 0, -turn, 0],
    ['up', 0, 30, 0, turn, 0],
  ]) {
    const source = name === 'up' ? 152 : apartment
    const map = loadFace(`street-${source}-${name}`)
    maps.push(map)
    const face = new T.Mesh(
      plane,
      new T.MeshBasicMaterial({ map: map.texture, fog: false, toneMapped: false }),
    )
    face.position.set(x, y, z)
    face.rotation.set(pitch, yaw, 0)
    view.add(face)
    skies.push(face)
  }
  view.position.set(8.88, 1.58, 0)
  scene.add(view)
  // Road projected onto the front capture. Same lane speeds on all presets.
  const scale = 0.9
  const roadY = -(apartment === 152 ? 18.08 : 15.08) * scale
  // Road paint lies in front of the stop canopy and behind the moving wheels.
  const stripe = new T.PlaneGeometry(13.9, 0.984, 16, 1)
  const pos = stripe.attributes.position
  for (let i = 0; i < pos.count; i++) pos.setY(i, (i < 17 ? 0.083 : -0.083) + ((i % 17) % 2 ? 0.452 : -0.452))
  const zigzag = new T.Mesh(
    stripe,
    new T.MeshBasicMaterial({ color: 0xffc134, fog: false, toneMapped: false }),
  )
  zigzag.rotation.x = -Math.PI / 2
  zigzag.position.set(0, roadY, -21.5)
  view.add(zigzag)
  const sign = (stopSign ??= makeSign()).clone()
  sign.position.set(0, roadY + 2.42, -15.58)
  view.add(sign)
  const road = (roadTemplate ??= makeRoad(scale)).clone()
  road.position.y = roadY
  view.add(road)
  return {
    quality(level) {
      maps.forEach((map) => map.quality(level))
    },
    update(camera, time, level) {
      for (const face of skies)
        face.material.color.setScalar(night() ? 0.27 : game.weather === 'Туман' ? 0.68 : 1)
      // A distant panorama tracks the eye, retaining a little parallax.
      view.position.set(8.88 + (camera.position.x - 8.88) * 0.82, 1.58, camera.position.z * 0.9)
      // Skip all moving meshes behind the player and behind the wet-room walls.
      road.visible = camera.rotation.x < 0.61 && !(camera.position.x < 3.25 && camera.position.z > 6.3)
      streetTime.value = time
      rangeLimit.value = level > 0 ? 36 : 21
    },
  }
}

let stopSign, roadTemplate
function makeSign() {
  const board = document.createElement('canvas')
  board.width = 256
  board.height = 27
  const c = board.getContext('2d')
  c.scale(1 / 3, 27 / 80)
  c.fillStyle = '#153865'
  c.fillRect(0, 0, 768, 80)
  c.fillStyle = '#fffded'
  c.font = 'bold 54px Tsap-Tsarap, sans-serif'
  c.textAlign = 'center'
  c.fillText('А   ЗВЁЗДНАЯ     16   63   186', 384, 59, 733)
  const signMap = new T.CanvasTexture(board)
  signMap.colorSpace = T.SRGBColorSpace
  return new T.Mesh(
    new T.PlaneGeometry(7.21, 0.69),
    new T.MeshBasicMaterial({ map: signMap, fog: false, toneMapped: false }),
  )
}

// The window panorama is independent of the exterior traffic simulation.
// Animate its silhouettes in one vertex-colour batch plus the route signs.
const streetTime = { value: 0 },
  rangeLimit = { value: 36 }
const vehiclePaint = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false })
function makeRoad(scale) {
  const bins = new Map()
  for (const [lane, count, speed] of [
    [-23.2, 3, -7],
    [-25.8, 4, -10],
    [-28.4, 5, 9],
  ]) {
    for (let i = 0; i < count; i++) {
      const route = lane === -23.2 ? [16, 63, 186][i] : 0
      const car = vehicle(route, i)
      car.scale.setScalar(scale)
      car.rotation.y = speed > 0 ? 0 : Math.PI
      car.position.set(0, 0, lane)
      car.updateMatrixWorld()
      const start = (92 * i) / count + 46 + (route ? 0 : 7)
      car.traverse((part) => {
        if (!part.isMesh) return
        const geometry = part.geometry.clone().applyMatrix4(part.matrixWorld)
        const motion = new Float32Array(geometry.attributes.position.count * 2)
        for (let j = 0; j < motion.length; j += 2) {
          motion[j] = start
          motion[j + 1] = speed
        }
        geometry.setAttribute('motion', new T.Float32BufferAttribute(motion, 2))
        if (!bins.has(part.material)) bins.set(part.material, [])
        bins.get(part.material).push(geometry)
      })
    }
  }
  const group = new T.Group()
  for (const [material, parts] of bins) {
    const geometry = T.mergeGeometries(parts)
    geometry.computeBoundingSphere()
    geometry.boundingSphere.radius += 36
    material.onBeforeCompile = (shader) => {
      shader.uniforms.streetTime = streetTime
      shader.uniforms.rangeLimit = rangeLimit
      shader.vertexShader =
        'uniform float streetTime, rangeLimit; attribute vec2 motion;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          float x = mod(motion.x + motion.y * streetTime, 92.) - 46.;
          float limit = motion.y == -7. ? 36. : rangeLimit;
          transformed.x += abs(x) < limit ? x : 1000.;
        `,
        )
    }
    group.add(new T.Mesh(geometry, material))
  }
  return group
}

function vehicle(route, index) {
  const paint = route ? 0x199d9f : [0x973b3c, 0xa7aeb7, 0x405068, 0xc3a77c][index % 4]
  const parts = []
  function piece(g, x, y, z, color) {
    const rgb = new T.Color(color)
    const colors = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i)
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    g.translate(x, y, z)
    parts.push(g)
  }
  function slab(x, y, z, w, h, d, m) {
    piece(new T.BoxGeometry(w, h, d), x, y, z, m)
  }
  const L = route ? 10.7 : 4.2,
    W = route ? 2.36 : 1.75
  slab(0, 0.016, 0, L + 0.22, 0.013, W + 0.29, 0x151824)
  slab(0, 0.66, 0, L, 0.81, W, paint)
  if (route) {
    slab(0, 1.77, 0, L - 0.06, 1.45, W - 0.03, 0x1a303e)
    slab(0, 2.553, 0, L, 0.16, W, 0x45b9be)
    for (const z of [-1.17, 1.17]) {
      for (let i = -4; i <= 4; i++) {
        slab(i * 1.14, 1.88, z, 1.033, 0.936, 0.02, i % 3 === 0 ? 0x789592 : 0x9ca99d)
        slab(i * 1.14, 2.31, z, 1, 0.057, 0.03, 0xffefb5)
        slab(i * 1.14 + 0.27, 1.57, z * 1.009, 0.28, 0.36, 0.025, 0x343e45)
      }
      for (const x of [-3.1, 0.31, 4.37]) slab(x, 1.311, z * 1.017, 1.05, 2, 0.052, 0x172335)
    }
    for (const x of [-3.5, 0, 3.3]) {
      slab(x, 2.74, 0, 1.94, 0.26, 1.58, 0xb7c4c8)
      for (let j = -3; j <= 3; j++) slab(x + j * 0.18, 2.876, 0, 0.088, 0.024, 1.12, 0x4d6370)
    }
  } else {
    slab(-0.21, 1.187, 0, 2.58, 0.548, W - 0.2, 0x17202b)
    slab(-0.22, 1.48, 0, 1.97, 0.112, W - 0.21, paint)
  }
  for (const sign of [-1, 1]) {
    piece(
      new T.CylinderGeometry(0.397, 0.397, W + 0.077, 12).rotateX(Math.PI / 2),
      sign * L * 0.313,
      0.397,
      0,
      0x141619,
    )
    slab(L / 2, 0.683, sign * W * 0.33, 0.079, 0.208, 0.337, 0xfff8d7)
    slab(-L / 2, 0.74, sign * W * 0.33, 0.076, 0.181, 0.319, 0xff301e)
  }
  const mesh = new T.Mesh(T.mergeGeometries(parts), vehiclePaint)
  if (route) {
    const c = document.createElement('canvas')
    c.width = 128
    c.height = 64
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#101621'
    ctx.fillRect(0, 0, 128, 64)
    ctx.fillStyle = '#ffcb53'
    ctx.textAlign = 'center'
    ctx.font = 'bold 59px Tsap-Tsarap, sans-serif'
    ctx.fillText(String(route), 64, 53)
    const map = new T.CanvasTexture(c)
    map.colorSpace = T.SRGBColorSpace
    const sign = new T.Mesh(
      new T.PlaneGeometry(1.82, 0.91),
      new T.MeshBasicMaterial({ map, toneMapped: false }),
    )
    sign.position.set(-1.5, 2.015, -1.207)
    sign.rotation.y = Math.PI
    mesh.add(sign)
  }
  return mesh
}
