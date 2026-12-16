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

// Captured facing +X from the third entrance of #22. Each window looks
// through the same five faces. The sixth direction is behind solid walls.
export function courtyard(scene, apartment) {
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
    const map = loadFace(`${source}-${name}`)
    maps.push(map)
    const face = new T.Mesh(
      plane,
      new T.MeshBasicMaterial({ map: map.texture, fog: false, toneMapped: false }),
    )
    face.position.set(x, y, z)
    face.rotation.set(pitch, yaw, 0)
    view.add(face)
  }
  view.position.set(8.88, 1.58, 0)
  scene.add(view)
  return (level) => maps.forEach((map) => map.quality(level))
}
