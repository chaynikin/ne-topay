import { T } from './vendor/three.js'
import { drawing } from './state.js'
import { at, group, obj, oval, bar, disc, rim, spot, dynamic } from './world.js'

const { PI, sin, cos, exp, sqrt } = Math
const tau = 2 * PI
const V = T.Vector3
const up = new V(0, 1, 0)

// The diffuse and relief canvases follow the apartment's existing texture tiers.
function wardrobe(paint) {
  function cloth(bg, petals) {
    return paint(
      bg,
      (c) => {
        if (petals) {
          for (let j = 0; j < 12; j++)
            for (let i = 0; i < 12; i++) {
              c.save()
              c.translate(((i + 0.5) * 512) / 12, ((j + 0.5) * 512) / 12)
              c.rotate(i * 2.7 + j * 3.1)
              c.fillStyle = '#849371'
              for (let s of [-1, 1]) {
                c.beginPath()
                c.ellipse(6, s * 7, 3, 8, s * 0.8, 0, tau)
                c.fill()
              }
              for (let k = 0; k < 6; k++) {
                c.rotate(PI / 3)
                c.fillStyle = petals[(i + j + (k % 2)) % petals.length]
                c.beginPath()
                c.ellipse(0, 5, 3.8, 5, 0.3, 0, tau)
                c.fill()
              }
              c.fillStyle = '#edbc7b'
              c.beginPath()
              c.arc(0, 0, 3, 0, tau)
              c.fill()
              c.restore()
            }
          for (let j = 0; j < 512; j += 2) {
            c.fillStyle = '#ffffff0f'
            c.fillRect(0, j, 512, 0.7)
            c.fillStyle = '#150e2119'
            c.fillRect(j, 0, 0.7, 512)
          }
        } else {
          // Stagger the paired yarn loops within the raised cable ribs.
          c.lineCap = 'round'
          for (let i = 0; i < 64; i++) {
            c.fillStyle = i % 8 < 2 ? '#25151c44' : '#fdeed910'
            c.fillRect(i * 8, 0, 8, 512)
            for (let j = -1; j < 64; j++) {
              const x = i * 8 + 4,
                y = j * 8 + 2 * sin(i)
              for (const [dy, col] of [
                [1, '#29101988'],
                [0, '#ffecdb52'],
              ]) {
                c.strokeStyle = col
                c.lineWidth = 1.6
                c.beginPath()
                c.moveTo(x - 3, y + dy)
                c.lineTo(x, y + dy + 6)
                c.lineTo(x + 3, y + dy)
                c.stroke()
              }
            }
          }
        }
      },
      16,
    )
  }
  const cardigan = cloth('#804456')
  const dress = cloth('#354b57', ['#d3a789', '#ce7964', '#e4cbaa'])
  const scarf = cloth('#5a263b', ['#e9b288', '#f4dac3', '#d35456'])
  const skin = paint(
    '#cf9576',
    (c) => {
      for (let i = 0; i < 660; i++) {
        c.fillStyle = '#752e2224'
        c.beginPath()
        c.arc((i * 73.57) % 512, (i * 135.48) % 512, 0.4 + (i % 6) * 0.31, 0, tau)
        c.fill()
      }
    },
    11,
    256,
  )
  skin.roughness = 0.63
  return { cardigan, dress, scarf, skin }
}

export function buildGranny({ paint, surfaceGrid, movable }) {
  const { cardigan, dress, scarf, skin } = wardrobe(paint)
  const hair = 0xbcb2a4,
    crease = 0xa06550,
    stitch = 0xe0b28a,
    hem = 0x532c3c
  const wire = new T.MeshStandardMaterial({ color: 0xc2a582, metalness: 0.55, roughness: 0.27 })
  const glass = new T.MeshStandardMaterial({
    color: 0xc1dbdf,
    transparent: true,
    opacity: 0.105,
    depthWrite: false,
    roughness: 0.14,
  })
  const base = group(14.005, 0, 6.687)
  const save = drawing.root
  drawing.root = base
  // Vertical cross sections [height, half width, depth, forward offset].
  // Interpolate around the jaw, shoulder and calf instead of stacking solids.
  function loft(rows, m, warp = null, n = 32, steps = 2) {
    const g = surfaceGrid(n, (rows.length - 1) * steps, (u, v) => {
      const t = v * (rows.length - 1),
        i = Math.min(rows.length - 2, Math.floor(t)),
        f = t - i
      const a = rows[i],
        b = rows[i + 1],
        p = rows[Math.max(0, i - 1)],
        q = rows[Math.min(rows.length - 1, i + 2)]
      function sample(k) {
        const x = a[k] || 0,
          y = b[k] || 0
        return (
          x +
          f * (y - x) +
          0.5 * f * (1 - f) * ((1 - f) * (2 * x - y - (p[k] || 0)) + f * (2 * y - x - (q[k] || 0)))
        )
      }
      const theta = (0.5 - u) * tau
      const x = sin(theta) * sample(1),
        y = a[0] + f * (b[0] - a[0]),
        z = cos(theta) * sample(2) + sample(3)
      return warp ? warp(x, y, z, theta, v) : [x, y, z]
    })
    if (m === cardigan && rows[0][0] < 0) {
      const uv = g.attributes.uv
      for (let j = 0; j < uv.count; j++) uv.setXY(j, uv.getX(j) * 0.34, uv.getY(j) * 0.59)
    }
    return obj(g, m, 0, 0, 0)
  }
  function cord(points, r, m) {
    for (let i = 1; i < points.length; i++) bar(...points[i - 1], ...points[i], r, m)
  }
  spot(0, 0.026, 0.02, 1.04, 0.82, 0, 0.57)
  const legs = []
  for (const s of [-1, 1])
    at(s * 0.112, 0, 0, 0, () => {
      const leg = drawing.root
      const shade = spot(0, 0.029, 0.045, 0.295, 0.46, 0, 0.8)
      base.add(shade)
      legs.push({ leg, shade })
      const calf = loft(
        [
          [0.056, 0.042, 0.043],
          [0.125, 0.045, 0.05],
          [0.21, 0.04, 0.045],
          [0.34, 0.064, 0.073, -0.015],
          [0.46, 0.06, 0.065],
          [0.61, 0.075, 0.078],
        ],
        0x62504c,
      )
      legs.at(-1).calf = calf
      for (let k = 0; k < 5; k++) rim(0, 0.137 + k * 0.009, 0, 0.045, 0.003, 0x897066).rotation.x = PI / 2
      loft(
        [
          [0.008, 0.065, 0.132, 0.047],
          [0.017, 0.074, 0.142, 0.047],
          [0.039, 0.074, 0.142, 0.047],
          [0.044, 0.07, 0.138, 0.047],
        ],
        0x34282a,
      )
      loft(
        [
          [0.038, 0.073, 0.14, 0.047],
          [0.062, 0.071, 0.139, 0.047],
          [0.083, 0.067, 0.117, 0.037],
          [0.115, 0.055, 0.076, 0.003],
          [0.131, 0.047, 0.061, 0],
        ],
        0x75524b,
      )
      const trim = rim(0, 0.125, 0, 0.054, 0.007, 0xb99878)
      trim.rotation.x = PI / 2
      trim.scale.y = 1.2
      for (let j = -4; j <= 4; j++)
        oval(0.012 * j, 0.101 - 0.001 * j * j, 0.096, 0.0035, 0.003, 0.006, stitch)
      dynamic(calf)
      movable(drawing.root)
    })
  const torso = group()
  drawing.root = torso
  const skirt = loft(
    [
      [0.345, 0.298, 0.246],
      [0.364, 0.301, 0.248],
      [0.51, 0.287, 0.232],
      [0.711, 0.279, 0.221],
      [0.86, 0.232, 0.186, 0.06],
      [1.05, 0.202, 0.152, 0.064],
    ],
    dress,
    (x, y, z, a, v) => {
      const f = 1 + (0.05 * cos(18 * a + v * 0.74) + 0.018 * cos(36 * a) + 0.014 * sin(7 * a)) * (1 - v)
      return [x * f, y + 0.008 * sin(6 * a) * (1 - v), z * f + 0.022]
    },
    108,
    4,
  )
  const knit = loft(
    [
      [0.756, 0.266, 0.219, 0.026],
      [0.784, 0.28, 0.234, 0.026],
      [0.833, 0.28, 0.23, 0.026],
      [0.943, 0.259, 0.218, 0.019],
      [1.032, 0.251, 0.22, 0.031],
      [1.139, 0.264, 0.224, 0.036],
      [1.204, 0.253, 0.207, 0.026],
      [1.275, 0.221, 0.158, 0.016],
      [1.323, 0.132, 0.12, 0.021],
      [1.343, 0.084, 0.085, 0.043],
    ],
    cardigan,
    (x, y, z, a, v) => {
      const f =
        1 + 0.016 * cos(12 * a + 2 * v) + 0.009 * sin(23 * a + 21 * v) + 0.008 * sin(39 * v + cos(6 * a))
      return [x * f, y, z * f + 0.009 * exp(-((a - 0.42) ** 2) * 9) + 0.009 * exp(-((a + 0.42) ** 2) * 9)]
    },
    72,
    4,
  )
  knit.rotation.x = 0.06
  // Collar, placket and buttonholes follow the front of the cardigan.
  for (const s of [-1, 1]) {
    cord(
      [
        [s * 0.127, 1.308, 0.213],
        [s * 0.098, 1.265, 0.28],
        [s * 0.068, 1.214, 0.319],
        [0, 1.13, 0.339],
      ],
      0.018,
      hem,
    )
    cord(
      [
        [s * 0.012, 1.13, 0.339],
        [s * 0.012, 1.02, 0.315],
        [s * 0.012, 0.937, 0.299],
        [s * 0.012, 0.824, 0.319],
        [s * 0.012, 0.752, 0.298],
      ],
      0.012,
      hem,
    )
  }
  for (const [y, z] of [
    [1.12, 0.353],
    [1.034, 0.334],
    [0.947, 0.317],
    [0.857, 0.331],
    [0.787, 0.328],
  ]) {
    disc(0, y, z, 0.014, 0.009, 0xb58561)
    for (let j of [-1, 1]) disc(j * 0.004, y, z + 0.005, 0.002, 0.002, hem)
  }
  oval(0, 1.31, 0.116, 0.094, 0.116, 0.096, skin)
  const head = group(0, 1.474, 0.126)
  drawing.root = head
  // A single continuous face with indented orbits, cheeks, jowls and chin.
  loft(
    [
      [-0.153, 0.018, 0.042, 0.046],
      [-0.139, 0.065, 0.082, 0.026],
      [-0.109, 0.091, 0.101, 0.01],
      [-0.067, 0.106, 0.114, 0.004],
      [-0.023, 0.113, 0.121],
      [0.022, 0.11, 0.122],
      [0.068, 0.111, 0.123],
      [0.117, 0.099, 0.108, -0.009],
      [0.152, 0.061, 0.077, -0.016],
      [0.168, 0.003, 0.004, -0.02],
    ],
    skin,
    (x, y, z, a) => {
      const bulge = (u, v, w, h) => exp(-(((Math.abs(x) - u) / w) ** 2 + ((y - v) / h) ** 2))
      return [
        x,
        y,
        z +
          Math.max(0, cos(a)) *
            (0.019 * bulge(0.055, -0.035, 0.037, 0.03) -
              0.015 * bulge(0.043, 0.008, 0.03, 0.021) +
              0.011 * bulge(0.044, 0.036, 0.034, 0.018) +
              0.013 * bulge(0, -0.116, 0.038, 0.019) +
              0.009 * bulge(0, -0.071, 0.041, 0.018)),
      ]
    },
    72,
    5,
  )
  loft(
    [
      [-0.055, 0.009, 0.009, 0.135],
      [-0.043, 0.018, 0.019, 0.138],
      [-0.031, 0.017, 0.021, 0.138],
      [0.001, 0.012, 0.014, 0.124],
      [0.034, 0.012, 0.012, 0.112],
    ],
    skin,
    null,
    24,
  )
  for (const s of [-1, 1]) {
    oval(s * 0.018, -0.044, 0.139, 0.012, 0.009, 0.013, skin)
    oval(s * 0.014, -0.05, 0.148, 0.005, 0.0028, 0.004, 0x653c32)
    oval(s * 0.043, 0.004, 0.105, 0.022, 0.011, 0.014, 0xd3c1a8)
    disc(s * 0.042, 0.003, 0.119, 0.008, 0.002, 0x52533e)
    disc(s * 0.042, 0.003, 0.1205, 0.0044, 0.001, 0x231e21)
    oval(s * 0.042 - 0.002, 0.006, 0.122, 0.0018, 0.0018, 0.001, 0xffffff)
    cord(
      [
        [s * 0.02, 0.004, 0.12],
        [s * 0.036, 0.013, 0.121],
        [s * 0.05, 0.013, 0.116],
        [s * 0.065, 0.005, 0.105],
      ],
      0.0022,
      0x694736,
    )
    for (let j = 0; j < 13; j++) {
      const x = 0.017 + j * 0.0048,
        y = 0.027 + 0.011 * sin(j * 0.213),
        z = 0.129 - 0.000234 * j * j
      oval(s * x, y, z, 0.007, 0.0048 - 0.00016 * j, 0.003, j % 2 ? 0x5d4838 : 0x735b50).rotation.z =
        s * 0.36 * cos(j * 0.21)
    }
    oval(s * 0.043, 0.016, 0.105, 0.023, 0.006, 0.012, skin)
    oval(s * 0.043, -0.008, 0.109, 0.021, 0.004, 0.009, skin)
    for (let k = 0; k < 2; k++) {
      cord(
        [
          [s * 0.027, -0.009 - k * 0.006, 0.122],
          [s * 0.048, -0.014 - k * 0.006, 0.118],
          [s * 0.067, -0.007 - k * 0.007, 0.105],
        ],
        0.001,
        crease,
      )
      cord(
        [
          [s * 0.027, -0.048, 0.13],
          [s * (0.038 + k * 0.004), -0.066, 0.117],
          [s * (0.041 + k * 0.004), -0.087, 0.108],
        ],
        0.0012,
        crease,
      )
    }
    const frame = rim(s * 0.048, 0.002, 0.137, 0.04, 0.0021, wire)
    frame.scale.y = 0.81
    oval(s * 0.048, 0.002, 0.137, 0.039, 0.031, 0.002, glass)
    cord(
      [
        [s * 0.088, 0.004, 0.137],
        [s * 0.107, 0.009, 0.069],
        [s * 0.111, 0.002, -0.008],
      ],
      0.0025,
      wire,
    )
    oval(s * 0.107, -0.028, 0.01, 0.015, 0.029, 0.019, skin)
    oval(s * 0.109, -0.056, 0.024, 0.006, 0.008, 0.006, wire)
    cord(
      [
        [0, -0.073, 0.129],
        [s * 0.012, -0.072, 0.127],
        [s * 0.031, -0.079, 0.115],
      ],
      0.0033,
      0x9b655c,
    )
    cord(
      [
        [0, -0.077, 0.13],
        [s * 0.014, -0.076, 0.125],
        [s * 0.031, -0.08, 0.115],
      ],
      0.0016,
      0x623936,
    )
  }
  oval(0, -0.081, 0.123, 0.021, 0.005, 0.007, 0xb87c6b)
  cord(
    [
      [-0.01, 0.006, 0.137],
      [0, 0.011, 0.141],
      [0.01, 0.006, 0.137],
    ],
    0.002,
    wire,
  )
  for (let k = 0; k < 3; k++) {
    const y = 0.054 + k * 0.012
    cord(
      [
        [-0.061, y, 0.102],
        [-0.03, y + 0.002, 0.119],
        [0, y, 0.124],
        [0.03, y + 0.002, 0.119],
        [0.061, y, 0.102],
      ],
      0.00085,
      crease,
    )
  }
  oval(0, 0.063, -0.035, 0.124, 0.119, 0.13, hair)
  oval(0, 0.073, -0.156, 0.081, 0.071, 0.075, hair)
  for (let s of [-1, 1])
    for (let i = 0; i < 8; i++) {
      cord(
        [
          [s * 0.003, 0.103, 0.096 + i * 0.002],
          [s * 0.064, 0.066 + i * 0.004, 0.105 - i * 0.001],
          [s * 0.095, 0.046 + i * 0.004, 0.078],
          [s * 0.112, -0.007, 0.036],
        ],
        0.004,
        i % 2 ? hair : 0x958a82,
      )
    }
  // Kerchief wraps over the crown and opens around the cheeks.
  const hood = surfaceGrid(72, 36, (u, v) => {
    const a = (u - 0.5) * tau
    const brow = 1 - T.MathUtils.smoothstep(Math.abs(a), 0.51, 1.15)
    const t = v * (2.77 - 1.86 * brow)
    const r = sin(t) * (1 + 0.017 * sin(13 * a + 2 * v))
    return [
      0.147 * r * sin(a),
      0.018 + 0.187 * cos(t) - 0.024 * v,
      0.189 * r * cos(a) - 0.024 - 0.072 * exp(-((Math.abs(a) - PI) ** 2) * 4) * sin(t),
    ]
  })
  // Project the print along each meridian so flowers retain their shape at the opening.
  const uv = hood.attributes.uv,
    pos = hood.attributes.position
  for (let j = 0; j < uv.count; j++) {
    const a = (uv.getX(j) - 0.5) * tau
    uv.setXY(j, uv.getX(j) * 1.44, 0.55 + pos.getY(j) * 1.95 - pos.getZ(j) * 0.83 * cos(a))
  }
  scarf.side = 2
  obj(hood, scarf, 0, 0, 0)
  for (let s of [-1, 1]) {
    cord(
      [
        [s * 0.099, 0.086, 0.084],
        [s * 0.123, 0.014, 0.06],
        [s * 0.119, -0.066, 0.065],
        [s * 0.079, -0.126, 0.091],
        [s * 0.016, -0.159, 0.117],
      ],
      0.022,
      scarf,
    )
    oval(s * 0.036, -0.185, 0.14, 0.026, 0.056, 0.02, scarf).rotation.z = s * 0.52
  }
  oval(0, -0.158, 0.128, 0.03, 0.026, 0.028, scarf)
  movable(head)
  movable(torso)
  drawing.root = base
  const arms = []
  for (const s of [-1, 1]) {
    const segment = (r0, r1) => {
      const g = group()
      drawing.root = g
      loft(
        [
          [-0.15, 0.003, 0.003],
          [-0.065, r0 * 0.86, r0 * 0.86],
          [0, r0, r0],
          [0.18, r0 * 1.04, r0 * 1.04],
          [0.52, r1, r1],
          [0.82, r1 * 1.08, r1 * 1.08],
          [1, r1 * 0.88, r1 * 0.88],
          [1.08, r1 * 0.63, r1 * 0.63],
          [1.14, 0.001, 0.001],
        ],
        cardigan,
        (x, y, z, a, v) => {
          const f = 1 + 0.026 * sin(7 * a + v * 6) + 0.025 * cos(37 * v + a * 2)
          return [f * x, y, f * z]
        },
        24,
        3,
      )
      movable(g)
      drawing.root = base
      return g
    }
    const upper = segment(0.081, 0.095),
      lower = segment(0.053, 0.081)
    const hand = group()
    drawing.root = hand
    oval(s * 0.036, 0, -0.012, 0.025, 0.053, 0.04, skin)
    for (let j = 0; j < 4; j++) {
      const y = 0.032 - j * 0.021
      cord(
        [
          [s * 0.04, y, 0.002],
          [s * 0.028, y, 0.026],
          [s * 0.008, y, 0.033],
          [-s * 0.009, y, 0.026],
        ],
        0.01,
        skin,
      )
      oval(s * 0.028, y, 0.025, 0.011, 0.01, 0.011, skin)
      oval(s * 0.008, y, 0.032, 0.011, 0.01, 0.011, skin)
      oval(-s * 0.008, y, 0.037, 0.005, 0.006, 0.002, 0xd3a68e)
      oval(-s * 0.008, y, 0.029, 0.009, 0.009, 0.009, skin)
    }
    cord(
      [
        [s * 0.04, 0.036, -0.022],
        [s * 0.012, 0.047, -0.029],
        [-s * 0.019, 0.035, -0.016],
      ],
      0.014,
      skin,
    )
    movable(hand)
    drawing.root = base
    arms.push({ s, upper, lower, hand, shoulder: new V(), elbow: new V(), wrist: new V() })
  }
  dynamic(base)
  drawing.root = save
  const axis = new V()
  function link(o, a, b) {
    o.position.copy(a)
    o.scale.y = axis.subVectors(b, a).length()
    o.quaternion.setFromUnitVectors(up, axis.normalize())
  }
  let phase = 0
  function pose(dt, time, walk, direction, strike) {
    const stride = T.MathUtils.smoothstep(Math.min(walk, 3 - walk), 0, 0.19)
    phase += dt * 8.6 * stride
    const breath = sin(time * 2.2)
    // Release before turning away, then close both hands only after facing the handle.
    const grip =
      (1 - T.MathUtils.smoothstep(walk, 0, 0.07)) * T.MathUtils.smoothstep(sin(base.rotation.y), 0.72, 1)
    torso.position.y = 0.004 * breath + 0.021 * stride * Math.abs(sin(phase))
    torso.rotation.x = 0.008 * breath - 0.044 * strike
    torso.rotation.y = 0.048 * stride * sin(phase)
    skirt.rotation.x = 0.048 * stride * cos(phase)
    head.rotation.set(
      0.095 - 0.32 * strike + 0.021 * breath,
      0.18 * sin(time * 0.89) + 0.105 * stride * direction,
      0.027 * sin(time * 0.64),
    )
    for (let i = 0; i < 2; i++) {
      const { leg, shade, calf } = legs[i],
        s = i ? 1 : -1
      leg.position.z = s * 0.204 * stride * cos(phase)
      leg.position.y = stride * 0.071 * Math.max(0, -s * sin(phase))
      calf.rotation.x = -leg.position.z * 1.72
      calf.position.z = -0.106 * sin(calf.rotation.x)
      shade.position.set(leg.position.x, 0.029, leg.position.z + 0.045)
      shade.material.opacity = 0.8 - leg.position.y * 6
      const { upper, lower, hand, shoulder, elbow, wrist } = arms[i]
      shoulder.set(s * 0.212, 1.224 + torso.position.y, 0.104)
      const swing = -s * 0.18 * stride * cos(phase)
      hand.position.set(
        s * 0.31 * (1 - grip) + 0.473 * sin(PI / 2 - base.rotation.y) * grip,
        (0.756 + 0.042 * stride) * (1 - grip) + ((s > 0 ? 1.08 : 0.87) + 0.424 * strike) * grip,
        0.096 + swing + (0.473 * cos(PI / 2 - base.rotation.y) - 0.096) * grip,
      )
      hand.rotation.x = (1 - grip) * 0.76
      wrist.copy(hand.position)
      wrist.x += s * 0.047
      wrist.z -= 0.036
      const mid = elbow.lerpVectors(wrist, shoulder, 0.5)
      const bend = sqrt(Math.max(0.003, 0.302 ** 2 - shoulder.distanceToSquared(wrist) * 0.25))
      mid.x += s * bend * 0.71
      mid.y -= bend * 0.69
      mid.z -= 0.07 * (1 - grip)
      link(upper, elbow, shoulder)
      link(lower, wrist, elbow)
    }
  }
  pose(0, 0, 0, 1, 0)
  return { base, pose }
}
