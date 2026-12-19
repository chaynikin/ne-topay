import { phoneGrip } from './player.js'
import { playerState } from './state.js'
import { T } from './vendor/three.js'

// Render the device directly in the player's world and camera.
export function handset(canvas, camera) {
  const rig = new T.Group()
  camera.add(rig)
  const finish = (color, metalness = 0, roughness = 0.58) =>
    new T.MeshStandardMaterial({ color, metalness, roughness })
  const rim = finish(0x9ca5b5, 0.53, 0.27),
    glass = finish(0x080a11, 0.15, 0.25)
  const chassis = new T.Group()
  rig.add(chassis)
  function part(geometry, material, x, y, z) {
    const o = new T.Mesh(geometry, material)
    o.position.set(x, y, z)
    chassis.add(o)
    return o
  }
  function shell(w, h, r, z, depth, m) {
    const path = new T.Shape()
    const a = w / 2,
      b = h / 2
    path.moveTo(-a + r, -b)
    path.lineTo(a - r, -b)
    path.quadraticCurveTo(a, -b, a, -b + r)
    path.lineTo(a, b - r)
    path.quadraticCurveTo(a, b, a - r, b)
    path.lineTo(-a + r, b)
    path.quadraticCurveTo(-a, b, -a, b - r)
    path.lineTo(-a, -b + r)
    path.quadraticCurveTo(-a, -b, -a + r, -b)
    return part(
      new T.ExtrudeGeometry(path, { depth, bevelSize: 3, bevelThickness: 2, bevelSegments: 3 }),
      m,
      0,
      0,
      z,
    )
  }
  const polished = finish(0xd5d6d7, 0.42, 0.18),
    graphite = finish(0x282e37, 0.41, 0.35)
  const optics = finish(0x11223b, 0.16, 0.09)
  shell(410, 820, 55, -43, 34, rim)
  shell(408, 818, 54, -8, 2, polished)
  shell(405, 815, 52, -6, 3, glass)
  shell(406, 816, 53, -46, 3, graphite)
  // Recessed port, internal tongue, twin acoustic grilles and antenna breaks.
  for (const s of [-1, 1]) {
    for (const y of [-300, 297]) part(new T.BoxGeometry(4, 6, 36), graphite, s * 207, y, -26)
    for (let i = 0; i < 6; i++) part(new T.CylinderGeometry(4, 4, 3, 12), glass, s * (54 + i * 13), -413, -25)
  }
  const port = shell(53, 15, 7, 0, 1, glass)
  port.rotation.x = Math.PI / 2
  port.position.set(0, -412, -25)
  part(new T.BoxGeometry(39, 3, 3), rim, 0, -415, -25)
  for (const [x, y, h] of [
    [-210, 216, 40],
    [-210, 124, 70],
    [-210, 40, 70],
    [210, 86, 109],
  ]) {
    const button = shell(10, h, 5, 0, 2, polished)
    button.rotation.y = (Math.sign(x) * Math.PI) / 2
    button.position.set(x - Math.sign(x) * 2, y, -25)
  }
  // Camera island faces the mirrors, with separate lens barrels, seals and glass.
  shell(192, 202, 41, -56, 9, rim).position.set(84, 286, -56)
  shell(188, 198, 39, -60, 2, graphite).position.set(84, 286, -60)
  function circle(x, y, z, r, d, m) {
    const mesh = part(new T.CylinderGeometry(r, r, d, 36), m, x, y, z)
    mesh.rotation.x = Math.PI / 2
  }
  for (const [x, y] of [
    [127, 334],
    [127, 238],
    [39, 286],
  ]) {
    circle(x, y, -65, 43, 13, polished)
    circle(x, y, -72, 40, 4, glass)
    circle(x, y, -75, 33, 3, optics)
    circle(x, y, -77, 21, 2, glass)
    circle(x, y, -78, 14, 2, optics)
    circle(x - 5, y + 7, -79, 3, 1, rim)
  }
  circle(38, 353, -63, 16, 5, finish(0xffecc8))
  circle(38, 222, -63, 11, 4, glass)
  circle(0, 375, -0.2, 11, 2, glass)
  circle(0, 375, 1, 7, 1, optics)
  circle(-2, 378, 2, 2, 1, rim)
  // Batch the rigid housing by finish, leaving the screen and joints independent.
  const bins = new Map()
  for (const o of chassis.children) {
    o.updateMatrix()
    if (!bins.has(o.material)) bins.set(o.material, [])
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry
    bins.get(o.material).push(g.applyMatrix4(o.matrix))
  }
  chassis.clear()
  for (const [m, meshes] of bins) part(T.mergeGeometries(meshes), m, 0, 0, 0)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.generateMipmaps = false
  texture.minFilter = texture.magFilter
  const screen = part(
    new T.PlaneGeometry(390, 800),
    // The unlit display multiplies linear RGB before bloom (threshold 0.86).
    new T.MeshBasicMaterial({
      map: texture,
      color: new T.Color().setScalar(0.55),
      alphaTest: 0.5,
      toneMapped: true,
    }),
    0,
    0,
    0,
  )
  // Keep the large screen upload independent of the clock and live video.
  const layer = document.createElement('canvas')
  layer.width = 250
  layer.height = 512
  const status = new T.CanvasTexture(layer)
  status.colorSpace = T.SRGBColorSpace
  status.generateMipmaps = false
  status.minFilter = status.magFilter
  const labels = screen.material.clone()
  labels.map = status
  labels.transparent = true
  labels.alphaTest = 0
  labels.depthWrite = false
  part(screen.geometry, labels, 0, 0, 0.3)
  const video = part(new T.PlaneGeometry(112, 74), screen.material.clone(), 121, -180, 0.2)
  video.visible = false
  // Reserve near depth for the held objects, so a nearby wall cannot cut
  // through them. Keep the world's colour buffer and normal mirror depth.
  const hooks = new Map()
  function begin(renderer, scene, view) {
    if (view === camera) renderer.getContext().depthRange(0, 0.25)
  }
  function end(renderer, scene, view) {
    if (view === camera) renderer.getContext().depthRange(0, 1)
  }
  function foreground(o) {
    if (!o.isMesh) return
    hooks.set(o, [o.onBeforeRender, o.onAfterRender])
    o.onBeforeRender = begin
    o.onAfterRender = end
  }
  return {
    texture,
    video,
    status,
    rig,
    update(progress, clock) {
      rig.visible = progress > 0.38
      if (!rig.visible) {
        for (const [mesh, callbacks] of hooks) {
          mesh.onBeforeRender = callbacks[0]
          mesh.onAfterRender = callbacks[1]
        }
        hooks.clear()
        phoneGrip(null)
        return
      }
      const lift = T.MathUtils.smoothstep(progress, 0.38, 1)
      const breath = Math.sin(clock * 1.93)
      const distance = 0.335
      // Fit the display to the current viewport without resizing the wrist.
      const halfView = distance * Math.tan((camera.fov * Math.PI) / 360)
      const unit = halfView * Math.min(0.00203, camera.aspect * 0.0038)
      chassis.scale.setScalar(unit)
      rig.position.set(
        0.004 * playerState.handSway + 0.05 * (1 - lift),
        0.002 * breath - halfView * 2.35 * (1 - lift),
        -distance,
      )
      rig.rotation.set(-0.045 - 0.3 * (1 - lift), -0.11, -0.034 + 0.004 * breath - 0.17 * (1 - lift))
      phoneGrip(rig, 208 * unit, 410 * unit, 48 * unit)
      if (!hooks.size) rig.traverse(foreground)
    },
    // Intersect the input ray with the actual animated glass in its own frame.
    point(x, y) {
      const origin = screen.worldToLocal(camera.getWorldPosition(new T.Vector3()))
      const ray = screen.worldToLocal(new T.Vector3(x, y, 0.5).unproject(camera)).sub(origin)
      origin.addScaledVector(ray, -origin.z / ray.z)
      return [195 + origin.x, 400 - origin.y]
    },
  }
}
