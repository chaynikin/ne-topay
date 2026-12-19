import { T } from './vendor/three.js'
import { character } from './characters.js'
import { ensureFlat } from './apartments.js'
import { yard, portals, doors, sectors, arcade, rooms, filmBus, canvas } from './world.js'
import { cam, r, tier } from './main.js'

const { sin, cos, PI } = Math
const vec = (...a) => new T.Vector3(...a)
const curve = (points) => new T.CatmullRomCurve3(points.map((p) => vec(...p)))
const ease = (t, a, b) => T.MathUtils.smoothstep(t, a, b)
const dark = 0x20232b,
  brass = 0xc59955,
  ivory = 0xeee4cc
const boxGeo = new T.BoxGeometry()
const ovalGeo = new T.SphereGeometry(1, 14, 10)
const hoopGeo = new T.TorusGeometry(1, 0.044, 6, 36)
const paint = new Map()
let granny

// A set owns only its transient props. The shared yard and apartment assets
// are borrowed for a single render and restored even if the driver throws.
export function makeShot(name) {
  const stage = new T.Scene(),
    camera = new T.PerspectiveCamera(54, 1, 0.026, 115)
  const props = new T.Group()
  stage.add(props)
  const sky = new T.HemisphereLight(0xffeed9, 0x897580, 1.42)
  const sun = new T.DirectionalLight(0xffdaa4, 2)
  sun.position.set(4, 6, 4)
  const key = new T.PointLight(0xffc28b, 8, 7)
  key.position.set(-1.6, 2.4, 1.2)
  stage.add(sky, sun, key)
  stage.background = new T.Color(0x101525)
  const updates = [],
    sounds = [],
    cleanup = [],
    overrides = [],
    windows = []
  let exposure = 1
  let backdrop,
    path,
    aim,
    fov = 53,
    shake = 0
  const animate = (fn) => updates.push(fn)
  const cue = (...args) => sounds.push(args)
  const hit = (t) => {
    cue(t, 1590, 780, 0.85, 0.11)
    cue(t, 310, 64, 0.55, 0.25, 'triangle')
    cue(t, 2900, 90, 0.32, 0.28, 'noise')
  }
  const steps = (t, n, gap = 0.39) => {
    for (let i = 0; i < n; i++) cue(t + i * gap, 104, 43, 0.19, 0.12, 'triangle')
  }
  function track(points, targets, angle = 53) {
    path = curve(points)
    aim = curve(targets.length === 1 ? [targets[0], targets[0]] : targets)
    fov = angle
  }
  function put(mesh, x, y, z, parent = props) {
    parent.add(mesh)
    mesh.position.set(x, y, z)
    return mesh
  }
  function shape(geo, color, x, y, z, w, h, d, parent, lit = false) {
    const id = color + (lit ? 'light' : 'paint')
    if (!paint.has(id))
      paint.set(
        id,
        lit ? new T.MeshBasicMaterial({ color }) : new T.MeshStandardMaterial({ color, roughness: 0.7 }),
      )
    const m = put(new T.Mesh(geo, paint.get(id)), x, y, z, parent)
    m.scale.set(w, h, d)
    return m
  }
  const box = (...a) => shape(boxGeo, ...a)
  const oval = (...a) => shape(ovalGeo, ...a)
  const hoop = (c, x, y, z, size, parent) => shape(hoopGeo, c, x, y, z, size, size, size, parent, true)
  function sign(text, x, y, z, width, height, bg = '#213857', parent) {
    const widthPx = tier < 2 ? 256 : 512
    const map = canvas(widthPx, (widthPx * 9) / 32, (c, w, h) => {
      c.fillStyle = bg
      c.fillRect(0, 0, w, h)
      c.fillStyle = '#fff5df'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.font = 'bold ' + h * 0.68 + 'px Arial'
      c.fillText(text, w / 2, h / 2, w * 0.94)
    })
    const mat = new T.MeshBasicMaterial({ map })
    const board = put(new T.Mesh(boxGeo, mat), x, y, z, parent)
    board.scale.set(width, height, 0.012)
    cleanup.push(() => {
      mat.dispose()
      map.dispose()
    })
    return board
  }
  function actor(id, x, z, angle = 0, seated = false) {
    const model = put(character(id, seated), x, 0, z)
    model.rotation.y = angle
    animate((t) => model.pose(t))
    return model
  }
  function elder(x, z, angle = 0) {
    granny ??= ensureFlat(152).makePatrol()
    const { base, head, hands } = granny
    put(base, x, 0, z)
    base.rotation.set(0, angle, 0)
    const gestures = [vec(-0.31, 0.78, 0.13), vec(0.31, 0.78, 0.13)]
    const rig = { base, head, hands, gestures, walk: 0 }
    const previous = [...hands, head].map((o) => o.children.length)
    // Animate the corners of her mouth over the fixed face mesh.
    if (name === 'bust' || name === 'aid') {
      for (const side of [-1, 1]) {
        const lip = oval(0x883a35, 0.021 * side, -0.07, 0.126, 0.023, 0.003, 0.003, head)
        lip.rotation.y = 0.35 * side
        animate((t) => (lip.rotation.z = side * (ease(t, 1.2, 2.74) * 0.69 - 0.19)))
      }
    }
    cleanup.push(() => {
      base.removeFromParent()
      ;[...hands, head].forEach((o, i) =>
        o.children.slice(previous[i]).forEach((child) => child.removeFromParent()),
      )
    })
    animate((t, u, dt) => granny.pose(dt, t, rig.walk, 1, 0, false, gestures))
    return rig
  }
  function particles(count, color, size, point) {
    const g = new T.BufferGeometry(),
      a = new T.Float32BufferAttribute(new Float32Array(count * 3), 3)
    g.setAttribute('position', a)
    const m = new T.PointsMaterial({
      color,
      size,
      transparent: true,
      opacity: 0.83,
      depthWrite: false,
      blending: T.AdditiveBlending,
    })
    const cloud = put(new T.Points(g, m), 0, 0, 0)
    cloud.frustumCulled = false
    animate((t, u) => {
      for (let i = 0; i < count; i++) point(a, i, t, u)
      a.needsUpdate = true
    })
    cleanup.push(() => {
      g.dispose()
      m.dispose()
    })
    return cloud
  }
  function city(day = false) {
    backdrop = yard
    const color = day ? 0xf9bd85 : 0x182439
    stage.background.set(color)
    stage.fog = new T.FogExp2(color, day ? 0.016 : 0.024)
    sky.color.set(day ? 0xffead0 : 0x839ddf)
    sky.intensity = day ? 1.55 : 0.64
    sun.intensity = day ? 2.45 : 0.55
    sun.position.set(8, 3, -4)
    overrides.push([yard, true], [arcade, ['street', 'morning', 'stop'].includes(name)])
    for (const g of sectors.values()) overrides.push([g, false])
    for (const o of yard.children) if (o.userData.rolling) overrides.push([o, false])
    key.position.set(13, 2.7, portals[2])
    key.distance = 12
    key.intensity = 27
  }
  function flat() {
    const home = ensureFlat(152)
    backdrop = home.scene
    overrides.push([backdrop, true], [cam, false])
    for (const o of home.scene.children) if (o.pose) overrides.push([o, false])
    for (const zone of Object.values(home.zones))
      overrides.push([
        zone,
        zone === home.zones.living || zone === home.zones.hall || zone === home.zones.balcony,
      ])
    for (const light of home.lights) overrides.push([light, false])
    key.position.set(8.7, 2.5, 4.2)
    key.intensity = 12
  }
  function bus(id, z) {
    const m = put(filmBus(id), -37, 0, z)
    m.visible = true
    m.rotation.y = 0
    cleanup.push(() =>
      m.traverse((o) => {
        if (o.isInstancedMesh) o.dispose()
      }),
    )
    return m
  }
  function landing(number, open = false) {
    box(0x88817b, 0, -0.07, 0, 9, 0.14, 10)
    box(0xafa99c, 0, 3.04, 0, 9, 0.1, 10)
    for (let i = -5; i <= 5; i++) {
      box(0x585457, i * 0.8, 0.002, 0, 0.012, 0.005, 10)
      box(0x585457, 0, 0.002, i * 0.8, 9, 0.005, 0.012)
    }
    for (const s of [-1, 1]) {
      box(0xd2c7af, s * 2.52, 1.5, -1.16, 3.95, 3, 0.18)
      box(0x447470, s * 2.52, 0.68, -1.055, 3.95, 1.36, 0.063)
      box(0x315454, s * 2.52, 1.38, -1.02, 3.95, 0.052, 0.04)
      box(dark, s * 0.56, 1.11, -1, 0.088, 2.22, 0.21)
      box(0x829396, s * 3.59, 1.5, 1.4, 0.15, 3, 5)
      box(0xb7bbb4, s * 2.54, 1.5, -0.94, 0.09, 3, 0.1)
    }
    box(0xd2c7af, 0, 2.61, -1.16, 1.14, 0.81, 0.18)
    box(dark, 0, 2.2, -1, 1.18, 0.08, 0.2)
    box(0xffe6a3, 0, 2.55, -0.91, 0.54, 0.11, 0.21, props, true)
    const pivot = put(new T.Group(), -0.525, 0, -1)
    box(0x553126, 0.525, 1.07, 0, 1.05, 2.14, 0.11, pivot)
    for (let j = 0; j < 3; j++) box(0x714431, 0.525, 0.38 + j * 0.684, 0.066, 0.84, 0.55, 0.03, pivot)
    sign(String(number), 0.525, 1.74, 0.092, 0.35, 0.148, '#634127', pivot)
    oval(brass, 0.9, 1, 0.13, 0.048, 0.048, 0.072, pivot)
    if (open) {
      box(0x51483c, 0, 1.5, -3.3, 9, 3, 0.14)
      pivot.rotation.y = -PI / 2
    }
    return pivot
  }
  function stairs() {
    for (let i = 0; i < 18; i++) {
      const y = i / 6,
        z = 2.7 - i * 0.3
      box(0x888888, 0, y - 0.1, z, 2.3, 0.2, 0.31)
      box(0xd8d3c7, 0, y, z + 0.13, 2.3, 0.016, 0.045)
      if (!(i % 2)) box(0x2d4643, 1, y + 0.45, z, 0.036, 0.9, 0.036)
    }
    box(0x54352c, 1, 2.31, 0.15, 0.084, 0.085, 6.17).rotation.x = 0.507
    for (const side of [-1, 1]) box(0x60807c, side * 1.22, 2, 0.15, 0.17, 7, 9)
    box(0xaab3ae, 0, 2, -3.15, 2.6, 7, 0.13)
    box(0xe4ddca, 0, 5.95, 0, 2.6, 0.1, 9)
    box(0xffedb5, 0, 5.22, -3, 0.5, 0.13, 0.21, props, true)
    for (const n of [0, 1]) sign(n ? '6' : '5', 0, 1.6 + 3 * n, 2.3 - 5 * n, 0.37, 0.31)
  }
  function cat(x, z) {
    const m = put(new T.Group(), x, 0, z),
      ginger = 0xbe7037
    oval(ginger, 0, 0.2, 0, 0.13, 0.15, 0.243, m)
    for (let j = 0; j < 4; j++) oval(0x775745, 0, 0.24, -0.14 + j * 0.077, 0.129, 0.124, 0.029, m)
    const face = put(new T.Group(), 0, 0.345, 0.181, m)
    oval(0xe4964c, 0, 0, 0, 0.143, 0.126, 0.118, face)
    const paws = []
    for (const s of [-1, 1]) {
      oval(ginger, 0.09 * s, 0.096, -0.01, 0.047, 0.077, 0.055, face).rotation.z = s * 0.32
      oval(0x9acf67, 0.054 * s, 0.013, 0.105, 0.023, 0.023, 0.009, face)
      oval(dark, 0.054 * s, 0.013, 0.114, 0.006, 0.02, 0.004, face)
      oval(ivory, 0.03 * s, -0.043, 0.108, 0.042, 0.032, 0.019, face)
      for (const a of [-1, 1]) paws.push(oval(ivory, 0.075 * s, 0.082, 0.135 * a, 0.041, 0.088, 0.05, m))
    }
    oval(0x522b24, 0, -0.02, 0.13, 0.019, 0.012, 0.009, face)
    const tail = put(new T.Group(), 0, 0.19, -0.172, m)
    for (let j = 0; j < 9; j++)
      oval(
        j % 2 ? ginger : 0x766050,
        0.02 * sin(j),
        j * 0.042,
        -0.13 * sin(j * 0.26),
        0.035,
        0.053,
        0.04,
        tail,
      )
    animate((t) => {
      face.rotation.y = 0.35 * sin(4 * t)
      tail.rotation.z = 0.64 * sin(t * 3)
      paws.forEach(
        (paw, i) =>
          (paw.position.y = 0.082 + (m.walking ? 0.052 : 0) * Math.max(0, sin(17 * t + i * PI * 0.5))),
      )
    })
    return m
  }
  function squad() {
    return [0, 1, 2, 3, 4, 5].map((i) => {
      const m = actor(i, 0, 0)
      animate((t) => m.pose(t + i, 0.84))
      return m
    })
  }
  const doorZ = portals[2]
  switch (name) {
    case 'street':
    case 'morning':
    case 'stop': {
      const morning = name === 'morning',
        rain = name === 'street'
      city(!rain)
      // Clip distant blocks behind the shops in these street-level shots.
      camera.far = 48
      const coach = bus(morning ? 63 : 16, -76.5)
      if (rain) {
        track(
          [
            [-43, 7, -54],
            [-40, 5, -65],
            [-43, 3.8, -84],
            [-40, 1.7, -98],
          ],
          [
            [-8, 4, -69],
            [-32, 2, -76],
            [-37, 1.6, -88],
          ],
          60,
        )
        const drops = Array.from({ length: tier < 2 ? 230 : 570 }, () => [
          Math.random() * 25,
          Math.random() * 10,
          Math.random() * 39,
        ])
        particles(drops.length * 4, 0xb5d0ed, 0.025, (a, i, t) => {
          const [x, y, z] = drops[Math.floor(i / 4)]
          const h = 10 - ((y + 9 * t + 0.032 * (i % 4)) % 10)
          a.setXYZ(i, -48 + x - h * 0.1, h, -93 + z)
        }).material.opacity = 0.48
        key.position.set(-39, 4, -81)
        key.intensity = 48
        animate((t) => (coach.position.z = -76.5 - Math.max(0, t - 1.6) ** 2 * 0.81))
        cue(0.25, 8000, 1600, 1.9, 0.26, 'noise')
        cue(1.6, 56, 155, 3.4, 0.15, 'triangle')
      } else if (morning) {
        // The first move leaves the sill behind before cutting down to street level.
        stage.add(camera)
        const frame = put(new T.Group(), 0, 0, -1, camera)
        for (const x of [-0.79, 0.25, 0.79]) box(ivory, x, 0, 0, 0.052, 1.4, 0.09, frame)
        box(ivory, 0, -0.353, 0, 2.6, 0.049, 0.4, frame)
        animate((t) => (frame.position.z = -1 + 1.4 * ease(t, 0.25, 1.29)))
        track(
          [
            [-16, 16, -65],
            [-23, 9, -70],
            [-28, 2.2, -74],
          ],
          [
            [-37, 1, -77],
            [-31, 1, -76],
          ],
        )
        const m = actor('misha', -30, -76, 1)
        animate((t) => (m.getObjectByName('arm1').rotation.z = 0.34 * sin(t * 4)))
        for (let i = 0; i < 4; i++) cue(i * 0.6, 1550, 400, 0.5, 0.13, 'noise')
      } else {
        const boys = squad()
        animate((t, u) =>
          boys.forEach((m, i) => {
            m.position.set(-27 - (i % 3) * 1.03 - 3 * u, 0, -67 - Math.floor(i / 3) * 1.5 - u * 6)
            m.rotation.y = -2.72
          }),
        )
        track(
          [
            [-23, 2, -63],
            [-25, 3, -69],
          ],
          [
            [-30, 1, -71],
            [-36, 1.8, -77],
          ],
        )
        steps(0, 10)
      }
      break
    }
    case 'porch':
    case 'sunrise':
    case 'rise':
    case 'blackout':
    case 'heroes': {
      const darken = name === 'blackout',
        entry = name === 'porch'
      city(!darken && !entry)
      const z = doorZ
      if (entry) {
        overrides.push([doors[2], false])
        box(0x697778, 7.6, 1.35, z, 0.12, 2.7, 3.8)
        box(0xb8b1a3, 9, 0.001, z, 3, 0.01, 3.8)
        box(0xffe7a2, 7.69, 2, z, 0.06, 0.12, 0.58, props, true)
        track(
          [
            [26, 4, z + 8],
            [18, 2, z + 2],
            [13, 1.51, z],
            [10.23, 1.46, z],
          ],
          [
            [11, 1.4, z],
            [8, 1.5, z],
          ],
          71,
        )
        cue(0.83, 180, 51, 0.55, 0.24, 'triangle')
      } else if (name === 'heroes') {
        overrides.push([doors[2], false])
        const boys = squad(),
          pet = cat(13.45, z + 0.3)
        pet.rotation.y = -1
        animate((t, u) =>
          boys.forEach((m, i) => {
            const v = ease(t, i * 0.24, 2.5 + i * 0.22)
            m.position.set(
              10.47 + v * (i ? 2.54 : 2.55),
              0,
              z + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.87 * v,
            )
            m.rotation.y = 1.57 - (i % 2 ? 1 : -1) * 0.86 * v
            if (!i) {
              m.pose(t, 1 - v, v)
              m.getObjectByName('body').rotation.x = 0.85 * v
              m.getObjectByName('arm1').rotation.x = (-1.12 + 0.14 * sin(t * 9)) * v
            }
          }),
        )
        track(
          [
            [18, 1.78, z + 3],
            [16, 1.29, z],
            [14.7, 0.58, z - 1.7],
          ],
          [
            [11, 1, z],
            [13, 0.52, z],
          ],
        )
        steps(0.05, 9)
        cue(3.2, 410, 820, 0.51, 0.08)
      } else {
        track(
          name === 'sunrise'
            ? [
                [38, 24, z + 23],
                [25, 7, z + 5],
                [18, 2, z],
              ]
            : [
                [18, 3, z],
                [26, 10, z + 3],
                [41, 34, z + 11],
              ],
          [
            [10, 7, z],
            [10, 4, z],
          ],
          62,
        )
        if (darken) {
          for (const material of rooms.flat()) windows.push([material, material.emissiveIntensity])
          animate((t, u, dt, flash) => {
            exposure = 1 - ease(t, 0.25, 0.43)
            flash.style.background = '#010512'
            flash.style.opacity = 0.06 + 0.51 * (1 - exposure)
            sky.intensity = 0.11 + exposure
            key.intensity = 0
          })
          cue(0.26, 168, 31, 1.6, 0.24, 'sawtooth')
        }
      }
      break
    }
    case 'ascent':
    case 'climb': {
      stairs()
      if (name === 'climb') {
        const m = cat(0, 0)
        m.rotation.y = PI
        m.walking = true
        animate((t, u) => m.position.set(0, Math.floor(17 * u) / 6, 2.7 - 5.1 * u))
        track(
          [
            [0.95, 0.55, 3.7],
            [0.78, 1.9, 1.3],
            [0.75, 3.52, -1],
          ],
          [
            [0, 0.32, 2.7],
            [0, 3.2, -2.36],
          ],
        )
        steps(0.1, 10, 0.21)
      } else {
        track(
          [
            [0.3, 0.87, 3.5],
            [0, 2, 0.5],
            [0.4, 4.2, -2.48],
          ],
          [
            [0, 2.2, 0.3],
            [0, 4.6, -3.4],
          ],
          68,
        )
        cue(0, 240, 2400, 1.65, 0.21, 'noise')
      }
      break
    }
    case 'door': {
      landing(152)
      track(
        [
          [1.52, 1.36, 2.85],
          [0.1, 1.65, 0.12],
        ],
        [[0, 1.73, -0.94]],
      )
      hit(0.3)
      break
    }
    case 'bet':
    case 'lounge': {
      flat()
      if (name === 'lounge') {
        track(
          [
            [8.8, 1.56, 2],
            [9.42, 1.57, 3.2],
            [9, 1.56, 6.2],
          ],
          [
            [8.8, 1.54, 0],
            [6.4, 1, 4],
            [8.65, 1.45, 8.5],
          ],
          72,
        )
        break
      }
      const cast = [0, 4, 1, 5, 3, 2].map((id, i) => {
        const x = i < 4 ? 7.1 : 8.37,
          z = [3.09, 3.93, 4.77, 5.61, 2.74, 5.96][i]
        const m = actor(id, x, z, i < 4 ? PI / 2 : i === 4 ? 0.18 : 3, true)
        if (i >= 4) box(0x754028, x, 0.25, z, 0.55, 0.5, 0.55)
        return m
      })
      box(0x825132, 8.25, 0.42, 4.35, 0.76, 0.09, 1.98)
      for (const z of [3.58, 5.13]) box(dark, 8.25, 0.2, z, 0.49, 0.42, 0.12)
      const keyProp = cast[0].getObjectByName('prop'),
        ball = cast[2].heldBall
      keyProp.scale.setScalar(1.7)
      const origins = [keyProp, ball].map((o) => o.position.clone())
      animate((t, u, dt, flash) => {
        keyProp.position.copy(origins[0])
        keyProp.position.z += 0.51 * Math.abs(sin((Math.min(t, 1.7) * PI) / 1.7))
        keyProp.rotation.x += t < 1.7 ? t * 7.39 : 0
        if (t < 6.28) {
          ball.position.copy(origins[1])
          ball.position.z += 0.31 * Math.abs(sin(t * 4))
        } else {
          // Drop the ball onto the table, freeing Kirill's hand for the clap.
          if (ball.parent !== props) props.attach(ball)
          const v = ease(t, 6.28, 6.94)
          ball.position.set(7.59 + 0.66 * v, 0.83 - 0.245 * v + 0.21 * sin(v * PI), 4.49 + 0.44 * v)
        }
        ball.rotation.y = t * 5
        const clap = ease(t, 6.85, 7.36) - ease(t, 7.46, 7.94)
        for (const [i, s] of [
          [1, -1],
          [2, 1],
        ]) {
          const arm = cast[i].getObjectByName('arm' + s)
          arm.rotation.z = s * (0.11 + 0.39 * clap)
          arm.rotation.x -= 1.7 * clap
        }
        if (t > 8.1) flash.style.opacity = ease(t, 8.1, 8.45)
      })
      track(
        [
          [9.3, 1.37, 2.35],
          [9.45, 1.34, 3.93],
          [9.55, 1.31, 4.63],
          [9.31, 1.44, 6],
          [9.58, 1.12, 4.49],
          [8.97, 0.1, 4.3],
        ],
        [
          [7.1, 1.17, 3.09],
          [7.1, 1.18, 3.93],
          [7.1, 1.15, 4.77],
          [7.1, 1.18, 5.61],
          [7.2, 1.3, 4.36],
          [8.1, -0.6, 4],
        ],
        55,
      )
      cue(0.51, 1810, 2490, 0.34, 0.06)
      steps(3.71, 3, 0.76)
      cue(7.36, 8400, 240, 0.29, 0.45, 'noise')
      break
    }
    case 'arrival': {
      flat()
      key.position.set(4.5, 2.25, 10)
      const finish = cam.position.clone()
      const target = cam.getWorldDirection(vec()).add(finish)
      track(
        [[6.55, 1.53, 10.48], [4.57, 1.55, 10.17], finish.toArray()],
        [[4.57, 1.42, 12.21], [4.57, 1.44, 12.21], [5.87, 1.5, 10.57], target.toArray()],
        cam.fov,
      )
      hit(0.73)
      animate((t) => (shake = 0.032 * Math.exp(-6 * Math.abs(t - 0.76))))
      break
    }
    case 'tv': {
      flat()
      const panel = put(new T.Group(), 11.49, 1.835, 5.162)
      panel.rotation.y = -PI / 2
      box(0x090b0e, 0, 0, 0, 2.65, 1.47, 0.012, panel, true)
      const screen = box(0xb9ebfa, 0, 0, 0.02, 2.64, 1.46, 0.01, panel, true)
      const colors = [0xfafafa, 0xf5c140, 0x4fe0dc, 0x49b054, 0xf48af9, 0xdc5341, 0x5664ef]
      const bars = colors.map((color, i) =>
        box(color, (i - 3) * 0.375, 0, 0.04, 0.375, 1.46, 0.01, panel, true),
      )
      animate((t) => {
        const off = ease(t, 0.45, 0.66)
        screen.scale.y = Math.max(0.001, 1.46 * (1 - off))
        bars.forEach((o) => (o.visible = t < 0.45))
        screen.visible = t < 0.77
        sky.intensity = 1.6 - 1.45 * off
        sun.intensity = key.intensity = 1 - off
      })
      track(
        [
          [9.38, 1.68, 6.21],
          [8.49, 1.49, 5.16],
        ],
        [[11.5, 1.835, 5.16]],
      )
      cue(0.44, 1200, 60, 0.26, 0.18, 'noise')
      break
    }
    case 'wrench':
    case 'aid':
    case 'curtain':
    case 'clock': {
      box(0x86563d, 0, -0.055, 0, 9, 0.11, 8)
      box(0xb89975, 0, 1.5, -1.34, 9, 3, 0.12)
      for (let j = -13; j <= 13; j++) box(0x9a7354, j * 0.32, 1.5, -1.27, 0.022, 3, 0.016)
      for (const s of [-1, 1]) box(0xb69976, s * 3, 1.5, 0.4, 0.14, 3, 3.45)
      box(0x543726, 0, 0.088, -1.21, 9, 0.176, 0.13)
      box(0x613728, -1, 0.406, -0.82, 1.27, 0.812, 0.69)
      for (const y of [0.22, 0.61]) {
        box(0x885637, -1, y, -0.46, 1.19, 0.33, 0.06)
        oval(brass, -1, y, -0.4, 0.046, 0.046, 0.039)
      }
      if (name === 'clock') {
        oval(dark, 0, 1.69, -1.176, 0.427, 0.427, 0.08)
        oval(ivory, 0, 1.69, -1.126, 0.396, 0.396, 0.06)
        for (let j = 0; j < 12; j++)
          box(
            dark,
            0.34 * sin((j * PI) / 6),
            1.69 + 0.34 * cos((j * PI) / 6),
            -1.055,
            0.019,
            0.066,
            0.016,
          ).rotation.z = (-j * PI) / 6
        const hands = put(new T.Group(), 0, 1.69, -1.035)
        box(dark, 0.105, 0, 0, 0.21, 0.03, 0.021, hands)
        const minute = put(new T.Group(), 0, 0, 0.017, hands)
        box(0x7d2727, 0, 0.16, 0, 0.022, 0.32, 0.021, minute)
        animate((t) => (minute.rotation.z = 0.105 * (1 - ease(t, 1.98, 2.1))))
        track(
          [
            [1.18, 1.32, 0.56],
            [0, 1.69, -0.042],
          ],
          [[0, 1.69, -1.1]],
          43,
        )
        steps(0, 3, 1)
        cue(2.07, 233, 230, 1.43, 0.21)
        cue(2.07, 465, 463, 1.37, 0.1)
        break
      }
      const aid = name === 'aid'
      const g = elder(0, -0.31)
      const [left, right] = g.gestures
      if (aid) {
        box(0xfaf5e2, -0.81, 1.04, -0.7, 0.55, 0.44, 0.28)
        hoop(0x3c8475, -0.81, 1.28, -0.7, 0.106)
        sign('Здравсити', -0.81, 1.04, -0.55, 0.51, 0.133, '#146e76')
        const device = put(new T.Group(), 0, 0, 0)
        oval(0xdec798, 0, 0, 0, 0.039, 0.068, 0.036, device)
        const dial = hoop(0x575041, 0.037, 0, 0.002, 0.025, device)
        dial.rotation.y = PI / 2
        box(0xf9f4ce, 0, 0.011, 0, 0.009, 0.023, 0.012, dial)
        const rings = [0, 1, 2].map(() => hoop(0xffcc75, 0, 2.02, -0.08, 0.05))
        animate((t) => {
          const lift = ease(t, 1.4, 4.14),
            drop = ease(t, 5.51, 6.54)
          right.set(0.39 - 0.197 * lift + 0.15 * drop, 1 + 0.405 * lift - 0.58 * drop, 0.34 - 0.115 * lift)
          g.head.rotation.x -= 0.59 * ease(t, 5.84, 7.53)
          g.head.rotation.y = -0.23 * (1 - drop)
          device.position.set(0.39 - 0.24 * lift, 1.042 + 0.448 * lift, 0.05 - 0.215 * lift)
          dial.rotation.z = -ease(t, 4.25, 5.33) * PI * 1.65
          rings.forEach((m, i) => {
            const phase = (t + i * 0.38) % 1.21
            m.visible = t >= 6
            m.scale.setScalar(0.055 + phase * 0.47)
            m.position.y = 2.64 - phase * 0.51
            m.rotation.x = 1.14
          })
        })
        track(
          [
            [-1.28, 1.14, 0.32],
            [-0.39, 1.25, 1.19],
            [0.65, 1.52, 0.47],
            [0.44, 1.61, 0.38],
            [0.27, 1.3, 1.57],
            [0, 1.26, 1.79],
          ],
          [
            [-0.81, 1.08, -0.64],
            [0, 1.36, -0.18],
            [0.095, 1.48, -0.15],
            [0.114, 1.48, -0.14],
            [0, 1.73, -0.18],
            [0, 1.83, -0.2],
          ],
          45,
        )
        cue(4.5, 930, 860, 0.13, 0.125)
        cue(5.1, 1710, 3560, 1.03, 0.048)
        steps(6, 7, 0.55)
      } else if (name === 'wrench') {
        for (let j = 0; j < 11; j++) box(0xb9c0bd, 0.42 + j * 0.091, 0.42, -0.8, 0.075, 0.63, 0.24)
        for (const y of [0.17, 0.67]) box(0x778383, 0.94, y, -0.8, 1.31, 0.066, 0.069)
        const glass = put(new T.Group(), 0, 0, 0, g.hands[0])
        for (let i = 0; i < 8; i++) hoop(0xbfe5fa, 0, i * 0.022, 0, 0.053, glass).rotation.x = PI / 2
        const wrench = put(new T.Group(), 0, 0, 0)
        box(0x697580, 0, 0, 0, 0.042, 0.46, 0.045, wrench)
        box(0xaf4230, 0, -0.128, 0, 0.052, 0.23, 0.053, wrench)
        for (const s of [-1, 1]) box(0xb2b9bc, s * 0.053, 0.244, 0, 0.042, 0.105, 0.069, wrench)
        box(0x4c535d, 0, 0.192, 0, 0.148, 0.055, 0.069, wrench)
        animate((t) => {
          const lower = ease(t, 0.07, 1.56),
            grab = ease(t, 1.3, 2.65),
            raise = ease(t, 2.64, 3.8)
          left.set(-0.19 - 0.14 * lower, 1.64 - 0.73 * lower, 0.22)
          right.set(
            0.32 + 0.14 * grab - 0.13 * raise,
            0.81 + 0.13 * grab + 0.35 * raise,
            0.13 - 0.48 * grab + 0.72 * raise,
          )
          wrench.position.set(0.46 - 0.13 * raise, 0.94 + 0.35 * raise, -0.66 + 0.72 * raise)
          wrench.rotation.z = 0.32 * raise
          g.head.rotation.x += -0.54 + 0.76 * lower
          g.head.rotation.y = 0.56 * (grab - raise)
        })
        track(
          [
            [0.61, 2.91, 1.12],
            [-0.41, 1.59, 1.18],
            [0.93, 1.12, 0.97],
            [0.15, 1.46, 0.92],
          ],
          [
            [0, 1.52, -0.13],
            [0, 1.45, -0.18],
            [0.36, 1.21, -0.49],
            [0.06, 1.42, -0.12],
          ],
          47,
        )
        cue(0.36, 840, 570, 0.68, 0.082)
        hit(2.68)
      } else {
        const curtains = []
        for (const s of [-1, 1]) {
          box(ivory, s * 0.9, 1.46, 0.54, 0.097, 2.21, 0.094)
          for (let j = 0; j < 15; j++)
            curtains.push([
              box(j % 2 ? 0x873944 : 0xa44c54, 0, 1.44, 0.43 + (j % 2) * 0.027, 0.082, 2.6, 0.063),
              s,
              j,
            ])
        }
        animate((t) => {
          const v = ease(t, 0.47, 1.94)
          curtains.forEach(([m, s, j]) => (m.position.x = s * (0.956 - j * (0.017 + 0.05 * v))))
          for (const [i, p] of g.gestures.entries()) p.set((i ? 1 : -1) * (0.63 - 0.58 * v), 1.47, 0.47)
        })
        track(
          [
            [0.46, 1.73, 2.7],
            [0, 1.5, 1.56],
          ],
          [[0, 1.43, 0]],
        )
        cue(0.41, 4100, 640, 1.7, 0.13, 'noise')
      }
      break
    }
    case 'cat':
    case 'meow': {
      const end = name === 'meow'
      landing(end ? 152 : 145)
      const m = cat(0, -0.42)
      animate((t) => {
        const v = ease(t, 0, end ? 0.78 : 2.4)
        m.position.x = -2.24 * (1 - v)
        m.rotation.y = 1.57 * (1 - v) + 0.13 * sin(3 * t)
        m.walking = v < 1
        m.scale.y = 1 - 0.19 * ease(t, 2.35, 2.86) + 0.09 * sin(t * 7)
      })
      track(
        [
          [-1.45, 0.42, 1.72],
          [0.18, 0.38, 1.05],
          [0.45, 0.81, 1.56],
        ],
        [
          [-1.43, 0.35, -0.53],
          [0, 0.32, -0.4],
          [0, 0.86, -0.64],
        ],
        54,
      )
      if (end) {
        cue(0.66, 460, 872, 0.34, 0.12, 'triangle')
        cue(0.96, 821, 373, 0.68, 0.13, 'triangle')
      } else steps(2.51, 4, 0.48)
      break
    }
    case 'drill': {
      landing('7 этаж')
      const m = actor('drill', 1.45, -0.041, PI)
      animate((t) => {
        m.getObjectByName('arm1').rotation.x = -1.05
        m.getObjectByName('fore1').rotation.x = -0.48
        m.getObjectByName('prop').rotation.x = 1.5
        m.position.z = -0.03 + 0.012 * sin(t * 114)
        shake = t > 0.4 ? 0.026 : 0
      })
      particles(110, 0xffe6c6, 0.024, (a, i, t) => {
        const q = (i * 0.57 + t) % 1
        a.setXYZ(i, 1.21 + 0.18 * q * sin(i), 1.28 - q * q * 1.4, -1 + 0.41 * q)
      })
      track(
        [
          [-0.72, 1.8, 0.81],
          [0.41, 1.25, 0.04],
          [0.65, 1.33, -0.57],
        ],
        [
          [1.31, 1.37, -0.53],
          [1.24, 1.3, -1.01],
        ],
        50,
      )
      for (let i = 0; i < 30; i++) {
        cue(0.4 + i * 0.14, 185, 59, 0.161, 0.14, 'sawtooth')
        cue(0.4 + i * 0.14, 3000, 600, 0.18, 0.18, 'noise')
      }
      break
    }
    case 'storm':
    case 'police':
    case 'bust': {
      const bust = name === 'bust',
        raid = name === 'police'
      const door = landing(bust ? 152 : 145, true)
      const g = elder(-0.27, 0)
      const officer = raid || bust ? actor('police', 0.38, 0) : null
      if (bust) {
        for (const s of [-1, 1]) {
          const parent = actor(s < 0 ? 'walker' : 'lyuba', s * 1.03, -0.43, -s * 0.38)
          animate((t) => {
            parent.getObjectByName('head').rotation.x = 0.18
            for (const arm of [-1, 1]) parent.getObjectByName('fore' + arm).rotation.x = -1.42
            parent.position.z = -0.43 + 0.58 * ease(t, 1.8, 4)
          })
        }
      }
      if (raid) {
        for (let i = 0; i < 5; i++) {
          box(0x848582, 0, 0.12 * i - 0.061, 2.05 + i * 0.28, 3, 0.12, 0.28)
          for (const s of [-1, 1]) box(dark, s * 1.22, 0.12 * i + 0.45, 2.05 + i * 0.28, 0.033, 0.9, 0.033)
        }
        for (const s of [-1, 1]) box(0x665145, s * 1.22, 1.14, 2.61, 0.066, 0.072, 1.4).rotation.x = -0.406
      }
      animate((t) => {
        const v = ease(t, 0.35, bust ? 3.5 : 2.5)
        door.rotation.y = -1.65 * ease(t, 0.15, bust ? 2.45 : 0.95)
        g.walk = v > 0 && v < 1 ? 1 : 0
        g.base.position.z = -1.47 + v * (bust ? 1.98 : 2.66)
        if (officer) {
          officer.position.z = g.base.position.z - 0.215
          officer.pose(t + 0.57, g.walk)
          g.gestures[1].set(0.467, 1.11, -0.043)
          g.gestures[0].set(-0.44, 1 + ease(t, 1.92, 2.99) * 0.71, 0.364)
          g.head.rotation.x = -0.22
          if (bust) g.gestures[0].x += 0.14 * sin(t * 8)
        } else
          for (const [i, v] of g.gestures.entries())
            v.set(i ? 0.16 : -0.16, 1.49 - 0.55 * ease(t, 1.72, 3.41), 0.17)
      })
      track(
        bust
          ? [
              [0, 1.6, 1.43],
              [0.38, 1.57, 3.56],
              [-0.55, 1.48, 2.03],
              [-0.29, 1.53, 1.47],
            ]
          : [
              [0.8, 2.89, 4.69],
              [0.41, 1.73, 3.12],
              [-0.62, 1.43, 2.52],
            ],
        [
          [0, 1.4, -1],
          [0, 1.28, 0.17],
          [-0.21, 1.44, bust ? 0.46 : 1.28],
        ],
        54,
      )
      hit(0.21)
      steps(0.74, 4)
      if (bust)
        for (let i = 0; i < 5; i++) {
          cue(8 + i * 0.56, 697, 697, 0.35, 0.08)
          cue(8 + i * 0.56, 1209 + i * 31, 1209 + i * 31, 0.36, 0.065)
        }
      else if (raid) cue(1.33, 199, 62, 3, 0.135, 'triangle')
      break
    }
    case 'lift':
    case 'halt':
    case 'mist': {
      const mist = name === 'mist',
        halt = name === 'halt'
      landing(mist ? 'ПОДВАЛ' : 'ЛИФТ')
      const leaves = []
      if (!mist) {
        box(dark, 0, 1.14, -0.802, 1.66, 2.28, 0.1)
        box(0xffe4a5, 0, 2.1, -0.72, 1.35, 0.052, 0.4, props, true)
        for (const s of [-1, 1]) leaves.push(box(0x818991, s * 0.42, 1.13, -0.558, 0.809, 2.26, 0.072))
        const display = []
        for (let j = 1; j <= 9; j++) {
          display.push(sign(String(j), 0, 2.45, -0.73, 0.26, 0.202, '#811c0f'))
        }
        animate((t) => {
          const phase = halt ? 0.44 : 1 - ease(t, 0.53, 1.11)
          leaves.forEach((o, i) => (o.position.x = (i ? 1 : -1) * (0.41 + 0.35 * phase)))
          display.forEach((o, i) => (o.visible = i === (halt ? 5 : Math.floor(8 * ease(t, 1.26, 4.9)))))
          key.intensity = halt && t > 0.6 ? 0 : 6 + 4 * sin(29 * t)
          if (halt && t > 0.6) {
            sky.intensity = 0.14
            sun.intensity = 0.02
            shake = 0.02 * Math.exp(-4 * (t - 0.61))
          }
        })
        hit(halt ? 0.61 : 1.12)
        cue(0.36, 117, halt ? 21 : 197, halt ? 0.4 : 4, 0.13, 'sawtooth')
        if (!halt) steps(1.4, 9, 0.39)
      } else {
        box(0x31343b, 0, 1, -0.82, 1.47, 0.075, 0.058)
        hoop(brass, 0.24, 0.98, -0.773, 0.061)
        box(brass, 0.24, 0.88, -0.77, 0.14, 0.133, 0.067)
        const vapor = canvas(64, 64, (ctx) => {
          const fade = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
          fade.addColorStop(0, '#fff')
          fade.addColorStop(1, '#fff0')
          ctx.fillStyle = fade
          ctx.fillRect(0, 0, 64, 64)
        })
        cleanup.push(() => vapor.dispose())
        const mistCloud = particles(120, 0xd4e5e9, 0.41, (a, i, t) => {
          const q = (i * 0.273 + t * 0.25) % 1
          a.setXYZ(i, sin(i * 12) * (0.47 + q), q * 0.26 * (1 + sin(i)), q * 1.6 - 0.81)
        })
        mistCloud.material.map = vapor
        mistCloud.material.opacity = 0.075
        cue(0.03, 768, 158, 2.96, 0.29, 'noise')
      }
      sky.color.set(0x7e9cad)
      sun.intensity = 0.35
      track(
        mist
          ? [
              [0, 1.39, 2.23],
              [0.48, 0.21, 0.96],
            ]
          : [
              [1.2, 1.38, 3],
              [0, 1.41, 2.29],
              [0, 2.1, 0.895],
            ],
        mist
          ? [
              [0, 0.99, -0.8],
              [0, 0.09, -0.78],
            ]
          : [
              [0, 1.35, -0.67],
              [0, 2.33, -0.8],
            ],
        60,
      )
      break
    }
    case 'watch':
    case 'sneak':
    case 'bump': {
      city(true)
      const z = -13
      if (name === 'watch') {
        for (const s of [-1, 1]) {
          const m = actor(s > 0 ? 'rose' : 'lilac', 16.32, z + s * 0.47, -PI / 2, true)
          const bag = box(s > 0 ? 0x743c29 : 0x4a655c, 15.87, 0.22, z + s * 0.71, 0.26, 0.4, 0.32)
          hoop(brass, 15.87, 0.42, bag.position.z, 0.131).rotation.y = PI / 2
          animate((t) => {
            m.position.y = 0.36 * (1 - ease(t, 0.15, 1.53))
            m.getObjectByName('head').rotation.y =
              s * 0.69 * (1 - ease(t, 4.5, 5.13)) - 0.93 * ease(t, 4.65, 5.3)
            m.getObjectByName('fore1').rotation.x -= 0.81 * Math.abs(sin(t * 3))
          })
        }
        for (let j = 0; j < 30; j++)
          oval(dark, 15.34 + 0.3 * cos(j), 0.031, z + 0.61 * sin(j * 4), 0.012, 0.013, 0.027)
        track(
          [
            [12.96, 2.08, z - 2.6],
            [14.12, 1.4, z + 0.62],
            [14.65, 1.26, z],
            [13, 1.91, z - 2],
          ],
          [
            [16.31, 1, z],
            [16.29, 1.24, z],
            [16.35, 1.27, z],
          ],
          50,
        )
        for (const hz of [73, 110, 147]) cue(0, hz, hz * 1.04, 7, 0.072, 'triangle')
        hit(4.74)
      } else {
        const sleeper = actor('rose', 16.29, z, -PI / 2, true)
        const boys = squad()
        // Keep the football on the outside of the pair as they bump fists.
        const ball = boys[1].heldBall
        boys[1].getObjectByName('fore-1').add(ball)
        ball.position.x *= -1
        animate((t, u) => {
          sleeper.getObjectByName('head').rotation.x = 0.45 + 0.05 * sin(3 * t)
          boys.forEach((m, i) => {
            m.position.set(
              13.71 + (i % 2) * 0.77,
              0.04 * Math.abs(sin(6 * t + i)),
              z + Math.floor(i / 2) * 1.2 + (name === 'sneak' ? 2.3 - 6 * u : -3.7),
            )
            m.rotation.y = PI
            m.pose(t + i, 0.49, 0.21)
            if (name === 'bump') {
              const s = i % 2 ? 1 : -1
              const bump = ease(t, 0.25, 1.22) - ease(t, 1.36, 2.24)
              const arm = m.getObjectByName('arm' + s)
              arm.rotation.z = s * (0.12 + 0.32 * bump)
              arm.rotation.x = -0.3 * bump
              m.getObjectByName('fore' + s).rotation.x = -1.13
            }
          })
        })
        track(
          name === 'sneak'
            ? [
                [12, 1.24, z - 3],
                [12.15, 1.49, z - 6],
              ]
            : [
                [14, 1.2, z - 6],
                [14, 1.19, z - 5],
              ],
          [
            [14.8, 1.1, z],
            [14.12, 1.08, z - 3.56],
          ],
          57,
        )
        steps(0.06, 6, 0.86)
      }
      break
    }
    case 'spark': {
      city()
      key.position.set(17.91, 1.36, -43.32)
      key.color.set(0x58abff)
      animate((t, u, dt, flash) => {
        const zap = Math.exp(-10 * Math.abs(t - 1.45))
        key.intensity = 5 + zap * 170
        shake = zap * 0.14
        flash.style.background = '#75cbff'
        flash.style.opacity = zap * 0.73
      })
      particles(85, 0xb7eaff, 0.039, (a, i, t) => {
        const q = Math.max(0, t - 1.41)
        a.setXYZ(i, 18.16 - q * (1 + (i % 4)), 1.48 + q * 3 * sin(i) - 4 * q * q, -43.3 + q * 3 * cos(i))
      })
      track(
        [
          [14, 2, -40],
          [16.46, 1.51, -43.2],
        ],
        [[18.3, 1.35, -43.4]],
      )
      cue(0.1, 97, 278, 1.4, 0.12, 'sawtooth')
      hit(1.43)
      cue(1.45, 6800, 55, 0.8, 0.44, 'noise')
      break
    }
    case 'fireworks': {
      city(true)
      const x = 123.75,
        z = -10.23
      const school = sectors.get(Math.floor(x / 48) + ',' + Math.floor(z / 48))
      for (const entry of overrides) if (entry[0] === school) entry[1] = true
      for (let j = 0; j < 3; j++) {
        const start = 0.65 + 1.12 * j
        const shell = oval(0xffe3b4, x - 10 + 10 * j, 0, z + 13, 0.107, 0.253, 0.107, props, true)
        animate((t) => {
          shell.visible = t >= start - 0.65 && t < start
          shell.position.y = 0.2 + 20.8 * ease(t, start - 0.65, start)
        })
        particles(tier < 2 ? 90 : 182, [0xffd774, 0xff5844, 0x66e9fa][j], 0.195, (a, i, t) => {
          const q = Math.max(0, t - start)
          const b = i * 2.39,
            d = q * (3 + (i % 6))
          a.setXYZ(
            i,
            x - 10 + 10 * j + sin(b) * d,
            t >= start ? 21 + cos(b) * d - 4 * q * q : -3,
            z + 13 + sin(i) * d,
          )
        })
        cue(start, 1940, 36, 1.07, 0.42, 'noise')
        cue(start, 119, 38, 1.2, 0.27)
      }
      const boys = squad()
      boys.forEach((m, i) => {
        m.position.set(x - 4 + i * 1.6, 0, z + 18)
        m.rotation.y = PI
        animate((t) => {
          m.pose(t, 0)
          m.getObjectByName('head').rotation.x = -0.66
          m.getObjectByName('arm1').rotation.x = -2.41 + 0.38 * sin(t * 5 + i)
        })
      })
      for (const hz of [354, 438]) cue(3.21, hz, hz, 0.91, 0.08, 'sawtooth')
      track(
        [
          [x + 3, 1.43, z + 25],
          [x, 5, z + 34],
          [x - 11, 13, z + 40],
        ],
        [
          [x, 3, z + 16],
          [x, 19, z + 13],
          [x, 20, z + 13],
        ],
        66,
      )
      break
    }
    default:
      throw Error('Unknown shot ' + name)
  }

  const focus = vec()
  const saved = new Array(overrides.length)
  return {
    stage,
    sounds,
    draw(t, u, dt, flash) {
      for (const fn of updates) fn(t, u, dt, flash)
      const aspect = innerWidth / innerHeight
      camera.aspect = aspect
      camera.fov = Math.min(
        108,
        (2 * Math.atan(Math.tan((fov * PI) / 360) * Math.max(1, 1.15 / aspect)) * 180) / PI,
      )
      camera.updateProjectionMatrix()
      path.getPoint(u, camera.position)
      camera.position.x += shake * sin(91 * t)
      camera.position.y += shake * cos(76 * t)
      camera.lookAt(aim.getPoint(u, focus))
      const parent = backdrop?.parent
      for (let i = 0; i < overrides.length; i++) saved[i] = overrides[i][0].visible
      const shadows = r.shadowMap.enabled
      try {
        if (backdrop) stage.add(backdrop)
        for (const [o, value] of overrides) o.visible = value
        for (const [m, intensity] of windows) m.emissiveIntensity = intensity * exposure
        r.shadowMap.enabled = false
        r.render(stage, camera)
      } finally {
        r.shadowMap.enabled = shadows
        for (const [m, intensity] of windows) m.emissiveIntensity = intensity
        overrides.forEach(([o], i) => (o.visible = saved[i]))
        if (backdrop) stage.remove(backdrop)
        if (parent) parent.add(backdrop)
      }
    },
    dispose() {
      cleanup.forEach((fn) => fn())
      props.clear()
      stage.clear()
      updates.length = cleanup.length = overrides.length = windows.length = 0
      path = aim = backdrop = null
    },
  }
}
