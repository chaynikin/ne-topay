import { T } from './vendor/three.js'
import { team } from './campaign.js'

// IDs are the saved campaign / network roles. Measurements in metres, facing +Z.
const { sin, cos, PI, exp } = Math
const tau = PI * 2
const silver = 0xc3c8cc,
  ink = 0x15161a,
  white = 0xe9e6db,
  gold = 0xc69946
export const cuffs = [0xc6c5bf, 0xf0f4fc, 0x191b22, 0x343338, 0x101115, 0x141923]
const profiles = [
  // skin, hair, eyes, trousers, height scale, jaw width, fringe length
  [0xf1c3ae, 0x432d24, 0x577780, 0x242631, 0.97, 0.95, 0.058],
  [0xe8b69b, 0xb08654, 0x618493, 0x142d52, 1.02, 1.03, 0.052],
  [0xe9baa6, 0x35231c, 0x49332b, 0x355276, 1, 0.92, 0.061],
  [0xefbea7, 0x907153, 0x506671, 0x292d35, 1.035, 1, 0.069],
  [0xf0c6b3, 0x63402b, 0x554237, 0x202126, 0.985, 0.98, 0.048],
  [0xd79c7a, 0x39271f, 0x65402a, 0x1d2330, 0.965, 0.96, 0.017],
]
const uniforms = {
  lyuba: [0x88505c, 0xb7a59a, 0x3c3341],
  drill: [0x8c9089, 0x392b24, 0x36393f],
  inspector: [0x254368, 0x50342b, 0x222e43],
  police: [0x18263e, 0x463628, 0x192136],
  pizza: [0xed611d, 0x39261e, 0x242735],
  grocery: [0x158447, 0x382b22, 0x222b31],
  rose: [0x75394b, 0xc4bdb2, 0x4c3b42],
  lilac: [0x635678, 0x868183, 0x303343],
  misha: [0x345149, 0x888078, 0x343334],
  walker: [0x95623c, 0x33231e, 0x233145],
  commuter: [0x434854, 0x805137, 0x20222b],
}

const fabric = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 })
// Preview rigs may be detached from every scene during context loss.
export function releaseTextile() {
  fabric.map?.dispose()
  fabric.dispose()
}
export function textile(size) {
  if (fabric.map?.image.width === size) return
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const c = canvas.getContext('2d')
  c.fillStyle = '#fff'
  c.fillRect(0, 0, size, size)
  // Diagonal twill, with a white strip reserved for skin and hard surfaces.
  for (let y = 0; y < size; y += 3) {
    c.fillStyle = '#74695c26'
    c.fillRect(0, y, size, 1)
    c.fillStyle = '#28303a26'
    for (let x = y % 9; x < size; x += 9) c.fillRect(x, y, 3, 3)
  }
  c.fillStyle = '#fff'
  c.fillRect(0, 0, size / 16, size)
  fabric.map?.dispose()
  fabric.map = new T.CanvasTexture(canvas)
  fabric.map.colorSpace = T.SRGBColorSpace
  fabric.needsUpdate = true
}

// Batch all details of one rigid joint into one indexed mesh. Templates share
// geometry and fabric between the preview, seated pose and walking pose.
function surface() {
  const pos = [],
    uv = [],
    rgb = [],
    indices = []
  function grid(n, rows, color, point, woven = false) {
    const start = pos.length / 3,
      c = new T.Color(color)
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= n; i++) {
        const u = i / n,
          v = j / rows
        const [x, y, z, shade = 1] = point(tau * (u - 0.5), v, j)
        pos.push(x, y, z)
        rgb.push(c.r * shade, c.g * shade, c.b * shade)
        uv.push(woven ? 0.07 + 0.93 * u : 0.03, v)
        if (j && i) {
          const k = start + j * (n + 1) + i
          indices.push(k - n - 2, k - n - 1, k, k - n - 2, k, k - 1)
        }
      }
    }
  }
  function oval(color, x, y, z, w, h, d, n = 10) {
    grid(n, Math.max(5, n / 2), color, (a, v) => {
      const t = PI * (v - 0.5)
      return [x + w * sin(a) * cos(t), y + h * sin(t), z + d * cos(a) * cos(t)]
    })
  }
  function line(color, a, b, radius, end = radius, sides = 7) {
    const dir = new T.Vector3(...b).sub(new T.Vector3(...a)).normalize()
    const right = new T.Vector3(0, 0, 1)
    if (Math.abs(dir.z) > 0.96) right.set(1, 0, 0)
    right.cross(dir).normalize()
    const out = right.clone().cross(dir)
    grid(sides, 1, color, (t, v) => {
      const r = v ? end : radius
      const x = sin(t) * r,
        z = cos(t) * r
      const p = v ? b : a
      return [p[0] + x * right.x + z * out.x, p[1] + x * right.y + z * out.y, p[2] + x * right.z + z * out.z]
    })
  }
  function cloth(color, rings, fold = 0.003) {
    grid(
      32,
      rings.length - 1,
      color,
      (a, v, j) => {
        const [y, w, d, z = 0] = rings[j]
        const f = fold * (sin(7 * a + 14 * v) + cos(11 * a - 5 * v))
        return [(w + f) * sin(a), y, z + (d + f) * cos(a), 0.91 + 0.09 * cos(8 * a + v * 16)]
      },
      true,
    )
  }
  function mesh(name) {
    const geo = new T.BufferGeometry()
    geo.setIndex(indices)
    for (const [k, data, size] of [
      ['position', pos, 3],
      ['color', rgb, 3],
      ['uv', uv, 2],
    ])
      geo.setAttribute(k, new T.Float32BufferAttribute(data, size))
    geo.computeVertexNormals()
    const m = new T.Mesh(geo, fabric)
    m.name = name
    return m
  }
  return { grid, oval, line, cloth, mesh }
}

function head(id, skin, hair, eyes, jaw, fringe, coat, elderly, cap) {
  const { grid, oval, line, mesh } = surface()
  const bump = (x, y, w, h) => exp(-((x / w) ** 2 + (y / h) ** 2))
  // Continuous jaw, cheekbones, sockets, bridge of the nose and philtrum.
  grid(64, 48, skin, (a, v) => {
    const t = PI * (v - 0.5),
      y = 0.128 * sin(t)
    const x = 0.091 * sin(a) * cos(t) * (y < 0 ? jaw : 1)
    const dx = Math.abs(x),
      front = Math.max(0, cos(a))
    const socket = bump(dx - 0.034, y - 0.004, 0.023, 0.014)
    const nose = 0.017 * bump(x, y + 0.011, 0.011, 0.033) + 0.018 * bump(x, y + 0.031, 0.016, 0.012)
    const cheek = 0.007 * bump(dx - 0.045, y + 0.024, 0.024, 0.021)
    const brow = 0.004 * bump(dx - 0.035, y - 0.023, 0.029, 0.01)
    const chin = 0.032 * bump(x, y + 0.094, 0.066, 0.041)
    const z = 0.108 * cos(a) * cos(t) + front * (nose + cheek + brow + chin - socket * 0.006)
    return [x, y, z, 0.98 - 0.19 * socket - 0.09 * bump(x, y + 0.04, 0.017, 0.007)]
  })
  for (const s of [-1, 1]) {
    oval(skin, s * 0.09, -0.015, 0, 0.015, 0.03, 0.018)
    oval(0xbe806e, s * 0.097, -0.014, 0.013, 0.007, 0.017, 0.005)
    oval(0x75463b, s * 0.009, -0.037, 0.128, 0.004, 0.002, 0.003)
    const x = s * 0.033
    oval(0xe6dfd6, x, 0.003, 0.096, 0.016, 0.0065, 0.007, 16)
    oval(eyes, x, 0.003, 0.103, 0.0064, 0.0063, 0.0025)
    oval(ink, x, 0.003, 0.105, 0.0032, 0.004, 0.001)
    oval(white, x - 0.002, 0.006, 0.106, 0.0014, 0.0014, 0.001)
    line(hair, [s * 0.015, 0.022, 0.11], [s * 0.044, 0.026, 0.099], 0.003, 0.004)
    line(hair, [s * 0.044, 0.026, 0.099], [s * 0.058, 0.019, 0.086], 0.004, 0.001)
    line(0x59362b, [s * 0.02, 0.007, 0.103], [x, 0.01, 0.099], 0.0007, 0.0015)
    line(0x59362b, [x, 0.01, 0.099], [s * 0.05, 0.004, 0.09], 0.0015, 0.001)
    if (elderly || id === 'drill') {
      line(0xb77e6b, [x, -0.009, 0.102], [s * 0.055, -0.006, 0.087], 0.0014, 0.0006)
      line(0xb77e6b, [s * 0.018, -0.039, 0.11], [x, -0.068, 0.098], 0.001, 0.0007)
    }
    if (id === 0)
      for (let j = 0; j < 11; j++) {
        const u = 0.023 + j * 0.003
        oval(0xb87856, s * u, -0.024 + 0.007 * sin(j * 7), 0.111 - 5.2 * u * u, 0.001, 0.001, 0.002, 6)
      }
  }
  for (let j = -10; j <= 10; j++) {
    const u = j / 10,
      z = 0.114 - 0.009 * u * u
    const y = -0.064 + (id === 5 || elderly ? 0.006 : 0.002) * u * u + (id === 5 ? u * 0.002 : 0)
    oval(0xad605b, 0.0025 * j, y, z, 0.003, 0.0048 * (1.1 - u * u), 0.002, 6)
    oval(0x813e3a, 0.0025 * j, y, z + 0.002, 0.0024, 0.0008, 0.001, 6)
  }

  const long = id === 4 || id === 'commuter'
  const hairline = (a) => 0.068 * cos(a) - (long ? 0.043 : 0.008) * (1 - cos(a))
  grid(48, 16, hair, (a, v) => {
    const t = hairline(a) / 0.14 + v * (PI / 2 - hairline(a) / 0.14)
    return [
      0.1 * sin(a) * cos(t),
      0.143 * sin(t),
      0.119 * cos(a) * cos(t) - 0.004,
      0.84 + 0.15 * sin(27 * a + v * 4),
    ]
  })
  // Tapered locks follow the scalp, sweeping from a side part to the fringe.
  for (let i = 0; i < (cap ? 36 : 132); i++) {
    const a = i * 2.4,
      front = Math.max(0, cos(a)),
      jitter = sin(i * 43.1)
    const sweep = long ? 1.17 : id === 2 ? 0.39 : 0.61 * jitter
    const wave = long ? 0.105 : id === 1 || id === 3 ? 0.16 : 0.04
    const shade = new T.Color(hair).multiplyScalar(0.73 + 0.54 * (1 + sin(i * 23)))
    grid(5, 7, shade, (b, v) => {
      const t = a - sweep * (1 - v) + wave * sin(7 * v + 3 * a)
      const end = (hairline(a) - fringe * front * (0.67 + 0.24 * jitter)) / 0.14
      const angle = 1.5 * (1 - v) + end * v
      const volume = long ? 0.16 : id === 1 || id === 3 ? 0.12 : 0.045
      const r = cos(angle) * (1 + 0.065 * jitter + volume * sin(v * PI))
      const width = (0.012 + 0.006 * jitter) * (1 - v ** 3)
      const x = sin(b) * width,
        z = -cos(b) * width * 0.55
      return [
        (0.102 * r + z) * sin(t) + x * cos(t),
        0.148 * sin(angle) +
          (id === 5 ? 0.016 * jitter : 0.003 * sin(b) + wave * 0.11 * sin(5 * a)) * sin(v * PI),
        (0.12 * r + z) * cos(t) - x * sin(t),
        1 + 0.2 * sin(b * 2),
      ]
    })
  }
  if (long) {
    for (const side of [-1, 1]) {
      for (let j = 0; j < 19; j++) {
        const a = 0.85 + j * 0.081
        const shade = new T.Color(hair).multiplyScalar(0.82 + 0.28 * sin(j * 9))
        grid(5, 9, shade, (b, v) => {
          const t = a + 0.63 * v
          const radius = 0.067 + 0.044 * sin(2.6 * v) + 0.012 * cos(b) * sin(v * PI)
          return [
            side * radius * sin(t),
            0.113 - 0.19 * v + 0.008 * sin(j),
            radius * cos(t) + 0.014 * sin(b) * sin(v * PI),
          ]
        })
      }
    }
  }
  if (id === 5) {
    for (let i = 0; i < 68; i++) {
      const a = i * 2.4,
        r = 0.072 * Math.sqrt(i / 68)
      const x = r * sin(a),
        z = r * cos(a)
      const y = 0.14 - 5 * r * r
      line(
        hair,
        [x, y - 0.009, z],
        [x + 0.013 * sin(i), y + 0.019 + 0.006 * cos(i * 7), z + 0.013],
        0.009,
        0.0004,
        5,
      )
    }
  }
  if (elderly) oval(hair, 0, 0.045, -0.117, 0.067, 0.058, 0.067)
  if (id === 'lilac' || id === 'commuter') {
    oval(coat, 0, 0.112, -0.01, 0.115, 0.09, 0.133, 24)
    oval(coat, 0, 0.073, -0.01, 0.123, 0.042, 0.134, 24)
  }
  if (cap) {
    const peak = id === 'police'
    oval(coat, 0, 0.092, 0, peak ? 0.135 : 0.111, 0.068, 0.134, 24)
    oval(peak ? ink : coat, 0, 0.056, 0.104, 0.094, 0.009, 0.085)
    if (peak) oval(0xa32d31, 0, 0.072, 0, 0.115, 0.016, 0.139)
    oval(peak ? gold : white, 0, 0.089, 0.135, 0.018, 0.021, 0.005)
  }
  return mesh('head')
}

function attach(parent, child, x, y, z) {
  child.position.set(x, y, z)
  parent.add(child)
  return child
}
function label(parent, text, x, y, z, width, back = false) {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 64
  const c = canvas.getContext('2d')
  c.font = 'bold 44px Tsap-Tsarap, sans-serif'
  c.textAlign = 'center'
  c.fillStyle = '#fff9e9'
  c.fillText(text, 128, 48, 246)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const m = new T.Mesh(
    new T.PlaneGeometry(width, width / 4),
    new T.MeshStandardMaterial({ map, alphaTest: 0.4 }),
  )
  attach(parent, m, x, y, z).rotation.y = back ? PI : 0
}

function torso(id, coat, skin, elderly, courier) {
  const { oval, line, cloth, mesh } = surface()
  const puffer = id === 5,
    loose = id === 3 || puffer || elderly
  const size = loose ? 1.11 : 1
  const hem = id === 4 || id === 'commuter' ? -0.15 : -0.065
  const rings = [
    [hem, 0.01, 0.01],
    [hem, 0.19, 0.144],
    [hem + 0.03, 0.195, 0.149],
  ]
  for (let j = 0; j < 20; j++) {
    const y = 0.026 * j
    const fold = puffer ? 0.015 * sin((j * PI) / 2) : 0.0025 * sin(j * 2.3)
    const hip = Math.max(0, 1 - y / 0.12)
    rings.push([
      y,
      size * (0.157 + 0.025 * (y / 0.5) ** 2 + fold) + 0.038 * hip,
      size * (0.119 + fold) + 0.03 * hip,
    ])
  }
  rings.push([0.52, 0.172, 0.104], [0.552, 0.095, 0.08], [0.55, 0.03, 0.035])
  cloth(coat, rings)
  oval(skin, 0, 0.574, 0, 0.058, 0.093, 0.065)
  if (id === 0 || id === 3) {
    cloth(
      cuffs[id],
      [
        [0.527, 0.091, 0.087],
        [0.552, 0.081, 0.079],
        [0.564, 0.06, 0.068],
      ],
      0.001,
    )
  }
  if ([2, 3, 5, 'walker'].includes(id)) {
    oval(coat, 0, 0.525, -0.095, 0.164, 0.082, 0.104)
    for (const s of [-1, 1]) {
      line(coat, [0.115 * s, 0.552, -0.064], [0.035 * s, 0.49, 0.105], 0.057, 0.032)
      if (!puffer) line(silver, [0.04 * s, 0.49, 0.138], [0.047 * s, 0.35, 0.14], 0.003)
    }
  }
  if (![0, 3, 4, 'drill'].includes(id)) {
    for (let j = 3; j < 22; j++) {
      const [y, , d] = rings[j],
        [y1, , d1] = rings[j + 1]
      line(ink, [0, y, d], [0, y1, d1], 0.008)
      line(silver, [0, y, d + 0.008], [0, y1, d1 + 0.008], 0.002)
    }
    oval(silver, 0, 0.443, 0.147, 0.006, 0.016, 0.004)
  }
  if (id === 4 || id === 1) {
    for (const s of [-1, 1]) {
      const lapel = id === 4 ? 0x323137 : white
      if (id === 4) {
        line(lapel, [s * 0.095, 0.53, 0.084], [s * 0.008, 0.19, 0.125], 0.036, 0.008)
        line(ink, [s * 0.081, 0.532, 0.094], [s * 0.009, 0.451, 0.129], 0.022, 0.015)
      }
      if (id === 1) line(white, [s * 0.175, 0.438, 0.045], [s * 0.03, 0.346, 0.12], 0.033, 0.016)
    }
    for (let j = 0; j < 5; j++) oval(ink, 0, 0.01 + j * 0.072, 0.124, 0.008, 0.008, 0.004)
    oval(id === 4 ? gold : white, 0.092, 0.342, 0.106, 0.026, 0.026, 0.009)
    oval(id === 4 ? 0x84292d : 0x1767b3, 0.092, 0.342, 0.113, 0.021, 0.021, 0.006)
  }
  if (id === 3) {
    for (const s of [-1, 1]) line(silver, [s * 0.075, 0.54, 0.11], [0, 0.375, 0.151], 0.003)
    line(silver, [0, 0.38, 0.151], [0, 0.318, 0.151], 0.005)
    line(silver, [-0.017, 0.354, 0.151], [0.017, 0.354, 0.151], 0.004)
  }
  if (elderly) {
    cloth(
      uniforms[id][2],
      [
        [-0.52, 0.249, 0.19],
        [-0.49, 0.248, 0.19],
        [-0.23, 0.222, 0.16],
        [0, 0.16, 0.109],
      ],
      0.008,
    )
    for (let i = 0; i < 32; i++) {
      const a = i * 2.4,
        x = sin(a) * 0.178,
        z = cos(a) * 0.137
      for (let j = 0; j < 5; j++)
        oval(
          i % 2 ? 0xe7a68a : 0xd7b18b,
          x + cos(a) * 0.009 * sin(j * 1.257),
          0.035 + 0.013 * i + 0.01 * cos(j * 1.257),
          z,
          0.006,
          0.006,
          0.005,
          6,
        )
    }
  }
  if (id === 'police' || id === 'inspector') {
    oval(gold, 0.085, 0.37, 0.11, 0.026, 0.032, 0.008)
    oval(silver, 0.085, 0.37, 0.117, 0.015, 0.02, 0.005)
    cloth(
      ink,
      [
        [0.02, 0.17, 0.131],
        [0.074, 0.17, 0.131],
      ],
      0,
    )
    oval(silver, 0, 0.047, 0.132, 0.036, 0.025, 0.005)
    for (const s of [-1, 1]) {
      line(0x932933, [s * 0.082, 0.554, 0.016], [s * 0.2, 0.516, 0.016], 0.019)
      oval(gold, s * 0.128, 0.56, 0.016, 0.009, 0.006, 0.009)
    }
  }
  if (courier || id === 'misha') {
    for (const s of [-1, 1])
      line(courier ? ink : 0xff9218, [s * 0.095, 0.56, 0.023], [s * 0.15, 0.083, 0.081], 0.023)
    cloth(
      silver,
      [
        [0.14, 0.167, 0.126],
        [0.169, 0.168, 0.127],
      ],
      0,
    )
  }
  const body = mesh('body')
  if (courier) {
    const pack = new T.Mesh(new T.BoxGeometry(0.42, 0.47, 0.32), new T.MeshStandardMaterial({ color: coat }))
    attach(body, pack, 0, 0.273, -0.25)
    const stripe = new T.Mesh(
      new T.BoxGeometry(0.43, 0.065, 0.33),
      new T.MeshStandardMaterial({ color: id === 'pizza' ? ink : 0xd82927 }),
    )
    attach(pack, stripe, 0, 0.134, 0)
    label(pack, id === 'pizza' ? 'TOTOPIZZA' : 'Пятёрочка', 0, -0.015, -0.162, 0.39, true)
  }
  if (id === 1) label(body, 'Зенит', 0.085, 0.276, 0.117, 0.085)
  if (id === 5) label(body, 'Strobbs', 0.085, 0.383, 0.136, 0.079)
  if (id === 'police') label(body, 'ПОЛИЦИЯ', 0, 0.39, -0.126, 0.205, true)
  return body
}

export function football() {
  const { grid, oval, mesh } = surface()
  oval(white, 0, 0, 0, 0.111, 0.111, 0.111, 28)
  // Twelve pentagons on an icosahedral arrangement, batched with the shell.
  for (let j = 0; j < 12; j++) {
    const y = j === 0 ? 1 : j === 11 ? -1 : j <= 5 ? 0.447 : -0.447
    const a = (j * tau) / 5 + (j > 5 ? PI / 5 : 0)
    const d = Math.sqrt(1 - y * y)
    grid(5, 2, ink, (b, v) => {
      const r = 0.037 * (1 - v)
      const h = Math.sqrt(0.113 ** 2 - r * r)
      const along = h * d - r * cos(b) * y,
        across = -r * sin(b)
      return [along * sin(a) + across * cos(a), h * y + r * cos(b) * d, along * cos(a) - across * sin(a)]
    })
  }
  return mesh('ball')
}
function tool(id) {
  const { line, oval, mesh } = surface()
  if (id === 0) {
    for (let i = 0; i < 12; i++) {
      const ring = (j) => [0, 0.024 * sin((j * PI) / 6), 0.024 * cos((j * PI) / 6)]
      line(gold, ring(i), ring(i + 1), 0.004)
    }
    line(gold, [0, -0.023, 0], [0, -0.108, 0], 0.006)
    for (let i = 0; i < 3; i++) line(gold, [0, -0.1 + 0.011 * i, 0], [0, -0.1 + 0.011 * i, 0.015], 0.005)
  }
  if (id === 'drill' || id === 'police') {
    const drill = id === 'drill'
    line(ink, [0, -0.09, 0], [0, 0.09, 0], 0.022)
    const y = drill ? 0.082 : 0.02
    line(drill ? 0xee9a26 : ink, [0, y, -0.09], [0, y, 0.138], drill ? 0.072 : 0.026, 0.038, 16)
    oval(drill ? ink : white, 0, y, 0.139, 0.04, 0.04, 0.035)
    if (drill) {
      line(silver, [0, y, 0.16], [0, y, 0.365], 0.009)
      line(ink, [0, y, 0.094], [0, -0.09, 0.094], 0.019)
      for (let j = 0; j < 6; j++)
        oval(ink, 0, y, -0.09 + j * 0.015, 0.072 - j * 0.002, 0.072 - j * 0.002, 0.004)
    }
  }
  if (id === 'misha') {
    line(0x95623c, [0, -0.88, 0.2], [0, 0.65, -0.13], 0.014)
    for (let i = -12; i <= 12; i++) line(0xb78a51, [0, -0.68, 0.17], [i * 0.01, -0.898, 0.21], 0.009)
  }
  const prop = id === 'inspector' ? new T.Group() : mesh('prop')
  prop.name = 'prop'
  if (id === 'inspector') {
    const board = new T.Mesh(
      new T.BoxGeometry(0.215, 0.285, 0.015),
      new T.MeshStandardMaterial({ color: 0x9e7547 }),
    )
    attach(prop, board, 0, 0.05, 0.034)
    attach(
      board,
      new T.Mesh(new T.PlaneGeometry(0.19, 0.25), new T.MeshStandardMaterial({ color: white })),
      0,
      0,
      0.009,
    )
    attach(
      board,
      new T.Mesh(new T.BoxGeometry(0.07, 0.03, 0.025), new T.MeshStandardMaterial({ color: ink })),
      0,
      0.127,
      0,
    )
  }
  return prop
}

function limbs(body, id, coat, skin, pants, elderly, s) {
  const cuff = cuffs[id] ?? ink
  const shoulder = surface(),
    wrist = surface(),
    thigh = surface(),
    shin = surface()
  const sleeve = id === 'drill' ? skin : coat
  shoulder.cloth(coat, [
    [-0.325, 0.06, 0.061],
    [-0.291, 0.066, 0.069],
    [-0.25, 0.059, 0.065],
    [-0.12, 0.071, 0.082],
    [-0.045, 0.076, 0.084],
    [0.02, 0.065, 0.07],
    [0.058, 0.038, 0.044],
    [0.063, 0.001, 0.001],
  ])
  // Raglan shoulder cap and the fabric compressed by the elbow.
  shoulder.oval(coat, -s * 0.018, 0.005, 0, 0.087, 0.071, 0.081, 18)
  shoulder.oval(coat, 0, -0.292, 0, 0.066, 0.062, 0.071, 14)
  if (id === 5) {
    for (let j = 0; j < 3; j++)
      shoulder.oval(coat, 0, -0.053 - j * 0.092, 0, 0.085 - 0.005 * j, 0.064, 0.087 - 0.004 * j, 14)
  }
  if (id === 2) {
    shoulder.oval(0x30333e, s * 0.063, -0.151, 0, 0.019, 0.073, 0.056)
    shoulder.line(silver, [s * 0.079, -0.105, -0.034], [s * 0.079, -0.105, 0.034], 0.003)
  }
  if (id === 1)
    for (const i of [-1, 1])
      shoulder.line(white, [s * 0.067, 0, i * 0.016], [s * 0.061, -0.302, i * 0.016], 0.009)
  const arm = attach(body, shoulder.mesh('arm' + s), s * 0.2, 0.46, 0)
  wrist.cloth(sleeve, [
    [-0.268, 0.039, 0.04],
    [-0.224, 0.046, 0.048],
    [-0.216, 0.054, 0.057],
    [-0.195, 0.05, 0.053],
    [-0.152, 0.058, 0.06],
    [-0.061, 0.064, 0.069],
    [0.018, 0.059, 0.063],
    [0.04, 0.022, 0.02],
  ])
  if (id !== 'drill')
    wrist.cloth(
      cuff,
      [
        [-0.27, 0.039, 0.042],
        [-0.222, 0.048, 0.051],
      ],
      0.001,
    )
  wrist.oval(skin, 0, -0.3, 0, 0.027, 0.064, 0.045)
  for (let j = 0; j < 4; j++) {
    const z = 0.029 - j * 0.019
    const end = -0.371 + (j - 1) ** 2 * 0.004
    wrist.line(skin, [0, -0.324, z], [-s * 0.006, end, z], 0.011, 0.009)
    wrist.line(skin, [-s * 0.006, end, z], [-s * 0.025, end - 0.027, z], 0.009, 0.007)
    wrist.oval(skin, -s * 0.025, end - 0.027, z, 0.007, 0.008, 0.007, 6)
  }
  wrist.line(skin, [-s * 0.009, -0.29, 0.033], [-s * 0.043, -0.336, 0.04], 0.017, 0.01)
  const fore = attach(arm, wrist.mesh('fore' + s), 0, -0.292, 0)
  if (s === 1) {
    if (id === 1) attach(fore, football(), -0.072, -0.323, -0.097)
    if ([0, 'inspector', 'drill', 'police', 'misha'].includes(id)) attach(fore, tool(id), -0.034, -0.343, 0)
  }
  thigh.cloth(pants, [
    [-0.439, 0.069, 0.072],
    [-0.412, 0.074, 0.078],
    [-0.374, 0.069, 0.073],
    [-0.19, 0.081, 0.095],
    [-0.075, 0.091, 0.11],
    [0.03, 0.092, 0.11],
    [0.072, 0.065, 0.077],
    [0.083, 0.005, 0.005],
  ])
  shin.cloth(pants, [
    [-0.397, 0.058, 0.068],
    [-0.379, 0.065, 0.067],
    [-0.348, 0.057, 0.06],
    [-0.328, 0.065, 0.072],
    [-0.196, 0.064, 0.069, -0.014],
    [-0.111, 0.071, 0.073, -0.012],
    [-0.042, 0.064, 0.069],
    [0.004, 0.071, 0.075],
    [0.035, 0.058, 0.059],
    [0.048, 0.001, 0.001],
  ])
  const sole = elderly ? 0x513b36 : white
  shin.oval(sole, 0, -0.468, 0.057, 0.064, 0.022, 0.146, 20)
  shin.oval(elderly ? coat : ink, 0, -0.437, 0.058, 0.063, 0.047, 0.14, 18)
  shin.oval(elderly ? coat : id === 1 ? coat : 0x383940, 0, -0.41, 0.012, 0.064, 0.056, 0.096)
  if (!elderly)
    for (let j = 0; j < 5; j++) {
      const a = -0.367 - j * 0.009,
        b = 0.052 + j * 0.016
      shin.line(sole, [-0.033, a, b], [0.033, a - 0.005, b + 0.009], 0.003)
    }
  const leg = attach(body.parent, thigh.mesh('leg' + s), s * 0.092, 0, 0)
  attach(leg, shin.mesh('shin' + s), 0, -0.416, 0)
}

function build(id) {
  const elderly = ['lyuba', 'rose', 'lilac'].includes(id)
  const courier = id === 'pizza' || id === 'grocery'
  const cap = courier || ['inspector', 'police', 'misha'].includes(id)
  const [coat, hue, jeans] = uniforms[id] ?? [team[id][4]]
  const [skin, hair, eyes, pants, height, jaw, fringe] = profiles[id] ?? [
    elderly ? 0xd7a28a : 0xc89273,
    hue,
    0x48342b,
    jeans,
    elderly ? 0.94 : 1.04,
    1.08,
    0.016,
  ]
  const root = new T.Group()
  const hips = attach(root, new T.Group(), 0, 0.906, 0)
  hips.name = 'hips'
  const body = attach(hips, torso(id, coat, skin, elderly, courier), 0, 0, 0)
  attach(body, head(id, skin, hair, eyes, jaw, fringe, coat, elderly, cap), 0, 0.697, 0.015)
  for (const s of [-1, 1]) limbs(body, id, coat, skin, pants, elderly, s)
  root.scale.setScalar(height)
  return root
}

const templates = new Map()
export function character(id, seated = false) {
  if (!templates.has(id)) templates.set(id, build(id))
  const root = templates.get(id).clone()
  const nodes = {}
  root.traverse((m) => {
    if (m.name) nodes[m.name] = m
  })
  const { hips, head, body, ball, prop } = nodes
  root.heldBall = ball
  // Only runtime instances hold functions and joint references.
  root.pose = (t, speed = 0, crouch = false, airborne = false) => {
    const phase = t * (speed > 1 ? 14 : 9)
    const breath = sin(t * 2.3 + id.toString().length)
    const bend = T.MathUtils.clamp(Number(crouch), 0, 1)
    hips.position.y = seated
      ? 0.61
      : 0.906 - bend * 0.32 - (airborne ? 0.07 : 0) - 0.025 * speed * sin(phase) ** 2
    body.rotation.x = (seated ? 0.11 : 0.025 + speed * 0.08 + bend * 0.31) + breath * 0.009
    body.rotation.y = 0.072 * speed * sin(phase) + 0.026 * sin(t * 1.6)
    head.rotation.y = 0.13 * sin(t * 0.89) - body.rotation.y * 0.4
    head.rotation.x = -body.rotation.x * 0.72 + 0.029 * sin(t * 1.54)
    for (const s of [-1, 1]) {
      const stride = s * sin(phase) * speed
      nodes['leg' + s].rotation.x = seated ? -1.53 : -0.49 * stride - bend * 0.96 - (airborne ? 0.42 : 0)
      nodes['shin' + s].rotation.x = seated
        ? 1.57
        : bend * 1.66 + speed * 0.63 * Math.max(0, -s * cos(phase)) + (airborne ? 0.7 : 0)
      const carrying = s === 1 && (ball?.visible || prop)
      const arm = nodes['arm' + s],
        fore = nodes['fore' + s]
      arm.rotation.z = s * (0.105 + breath * 0.013 + (ball && s === 1 ? 0.16 : 0))
      arm.rotation.x = seated ? -0.23 : carrying ? 0.03 : 0.42 * stride + 0.056
      fore.rotation.x = seated
        ? -1.08
        : carrying && id !== 0 && id !== 'misha'
          ? -1.28
          : -0.22 - 0.25 * speed + 0.036 * breath
    }
    if (prop) prop.rotation.x = -nodes.fore1.rotation.x - nodes.arm1.rotation.x - body.rotation.x
  }
  root.pose(0)
  return root
}
