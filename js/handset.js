import { T } from './vendor/three.js'

// Model units match the logical pixels of the display. The camera pass keeps the
// hand clear of nearby walls without changing the player's FOV or depth buffer.
export function handset(canvas) {
  const scene = new T.Scene(),
    eye = new T.PerspectiveCamera(45, 1, 0.01, 5)
  const rig = new T.Group()
  scene.add(rig, new T.HemisphereLight(0xfff4e8, 0xb6b8d4, 1.52))
  const key = new T.DirectionalLight(0xffebce, 2.1)
  key.position.set(-2, 4, 3)
  scene.add(key)
  const finish = (color, metalness = 0, roughness = 0.58) =>
    new T.MeshStandardMaterial({ color, metalness, roughness })
  const rim = finish(0x9ca5b5, 0.53, 0.27),
    glass = finish(0x080a11, 0.15, 0.25)
  function part(geometry, material, x, y, z) {
    const o = new T.Mesh(geometry, material)
    o.position.set(x, y, z)
    rig.add(o)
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
    part(
      new T.ExtrudeGeometry(path, { depth, bevelSize: 3, bevelThickness: 2, bevelSegments: 3 }),
      m,
      0,
      0,
      z,
    )
  }
  shell(414, 824, 54, -44, 34, rim)
  shell(406, 816, 51, -10, 7, glass)
  for (const [x, y, h] of [
    [-211, 216, 40],
    [-211, 124, 70],
    [-211, 40, 70],
    [211, 86, 109],
  ])
    part(new T.BoxGeometry(6, h, 15), rim, x, y, -25)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  const screen = part(
    new T.PlaneGeometry(390, 800),
    new T.MeshBasicMaterial({ map: texture, alphaTest: 0.5, toneMapped: false }),
    0,
    0,
    0,
  )
  const skin = finish(0xc28868),
    nail = finish(0xe4b296),
    cloth = finish(0x323d49)
  const sphere = new T.SphereGeometry(1, 24, 16)
  function pad(x, y, z, w, h, d, m = skin, angle = 0) {
    const o = part(sphere, m, x, y, z)
    o.scale.set(w, h, d)
    o.rotation.z = angle
    return o
  }
  pad(164, -263, -127, 175, 241, 89, skin, 0.37)
  pad(292, -493, -151, 129, 244, 99, skin, 0.52)
  pad(380, -646, -135, 157, 301, 131, cloth, 0.52)
  pad(304, -512, -138, 154, 89, 133, cloth, 0.52)
  for (let i = 0; i < 4; i++) {
    const y = 43 - i * 96,
      x = -201 + i * i * 2
    pad(-66, y - 36, -94, 175, 42, 38, skin, -0.18)
    pad(x, y, -49, 48, 42, 61)
    pad(x - 4, y, 1, 33, 38, 28)
    pad(x - 2, y, 25, 19, 23, 5, nail)
  }
  pad(252, -204, -31, 67, 140, 68, skin, 0.27)
  pad(238, -102, 11, 45, 103, 44, skin, 0.31)
  pad(219, -39, 37, 42, 72, 37, skin, 0.22)
  pad(222, -20, 68, 23, 34, 6, nail, 0.22)
  return {
    texture,
    draw(renderer, progress) {
      const canvas = renderer.domElement
      eye.aspect = canvas.clientWidth / canvas.clientHeight
      eye.updateProjectionMatrix()
      rig.scale.setScalar(Math.min(0.00093, 0.00184 * eye.aspect))
      const dip = 1 - T.MathUtils.smoothstep(progress, 0, 1)
      rig.position.set(0.1 * dip, -0.91 * dip, -1)
      rig.rotation.set(-0.045 - 0.47 * dip, -0.11 + 0.28 * dip, -0.034 - 0.23 * dip)
      const auto = renderer.autoClear
      renderer.autoClear = false
      renderer.clearDepth()
      renderer.render(scene, eye)
      renderer.autoClear = auto
    },
    // Intersect the input ray with the actual animated glass in its own frame.
    point(x, y) {
      const origin = screen.worldToLocal(new T.Vector3())
      const ray = screen.worldToLocal(new T.Vector3(x, y, 0.5).unproject(eye)).sub(origin)
      origin.addScaledVector(ray, -origin.z / ray.z)
      return [195 + origin.x, 400 - origin.y]
    },
  }
}
