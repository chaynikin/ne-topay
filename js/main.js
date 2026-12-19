import { filmFrame, activeStage } from './cutscenes.js'
import { textile, releaseTextile } from './characters.js'
import { room } from './coop.js'
import { bindCampaign, frameGame } from './gameplay.js'
import { game, night, outage } from './campaign.js'
import { drawActors, weather, mirrorPlayer } from './actors.js'
import { updatePhone } from './phone.js'
import {
  $,
  presets,
  frameInterval,
  PI,
  clamp,
  rand,
  auto,
  quality,
  defaults,
  channelLabels,
  buses,
  prefs,
  readPreferences,
} from './config.js'
import {
  cancelBinding,
  drawRadar,
  hotbar,
  createPreferences,
  populateSettings,
  bindMenu,
  inventory,
} from './ui.js'
import { session, playerState, drawing, audioNodes, interior } from './state.js'
import {
  canvas,
  obj,
  point,
  shadow,
  streetWall,
  windowZ,
  animateDoors,
  floors,
  doors,
  oldBulb,
  stairCore,
  cabin,
  reflectCabin,
  riding,
  updateCar,
  yard,
  entrances,
  portals,
  distanceMeshes,
  vehicleBatches,
  breeze,
  poles,
  arcade,
  animateShops,
  campusGates,
  sectors,
  driveTraffic,
  glints,
  applyQuality,
  buildWorld,
  prepareDetails,
  releaseWorldTargets,
} from './world.js'
import { local, interact, updatePlayer, createHands, spawn, bindControls } from './player.js'
import { homes, tickHome, renderFlat } from './apartments.js'
import {
  T,
  PointerLockControls,
  EffectComposer,
  UnrealBloomPass,
  RenderPass,
  OutputPass,
} from './vendor/three.js'

let gl,
  canBloom,
  scene,
  cam,
  r,
  controls,
  comp,
  bloom,
  mobile,
  high,
  tier,
  audio,
  gain,
  hum,
  wind,
  softwareGL,
  appliedScale,
  skyDome,
  ambient,
  moon,
  bulb,
  end,
  rear,
  central,
  landing,
  entry,
  street,
  store,
  inside,
  windowLight,
  flecks,
  windowDust,
  beam,
  dust,
  motes,
  beamDust,
  sparkles,
  apron,
  depot

function tuneInterior(elapsed) {
  if (
    session.paused ||
    interior.crossing ||
    document.hidden ||
    elapsed <= 0 ||
    elapsed > 0.25 ||
    prefs.cap === '30'
  )
    return
  drawing.windowTime += elapsed
  if (++drawing.framesInWindow < 60) return
  const ms = (drawing.windowTime * 1000) / drawing.framesInWindow
  drawing.framesInWindow = 0
  drawing.windowTime = 0
  drawing.fastWindows = ms < 17.1 ? drawing.fastWindows + 1 : 0
  const next =
    ms > 18.9
      ? Math.max(0.72, drawing.roomScale - 0.095)
      : drawing.fastWindows >= 4
        ? Math.min(1, drawing.roomScale + 0.045)
        : drawing.roomScale
  if (next !== drawing.roomScale) {
    drawing.roomScale = next
    drawing.fastWindows = 0
    resize()
  }
}

function layout() {
  const coarse = matchMedia('(pointer: coarse)').matches
  const portrait = innerWidth / innerHeight < 1
  const handheld = coarse || (auto && (portrait || innerHeight <= 820 || innerWidth <= 1024))
  mobile = prefs.mode === 'show' || (prefs.mode === 'auto' && handheld)
  const root = document.documentElement
  root.classList.toggle('touch', mobile)
  root.classList.toggle('compact', mobile || innerWidth < 760 || innerHeight < 510)
  $('touch').hidden = !mobile
}

function resize() {
  layout()
  let w = Math.max(1, innerWidth),
    h = Math.max(1, innerHeight),
    d = Math.min(devicePixelRatio || 1, presets[tier].pixelRatio)
  d = Math.min(
    (d * drawing.roomScale * prefs.scale) / 100,
    auto || mobile ? Math.min(devicePixelRatio || 1, 1.5, presets[tier].pixelRatio) : Infinity,
  )
  r.setPixelRatio(d)
  r.setSize(w, h, false)
  comp.setPixelRatio(high ? d : 1)
  comp.setSize(high ? w : 2, high ? h : 2)
  if (high) bloom.setSize(w * d * (tier === 3 ? 0.55 : 0.36), h * d * (tier === 3 ? 0.55 : 0.36))
  cam.clearViewOffset()
  cam.aspect = w / h
  if (!session.started) cam.setViewOffset(w, h, w / h > 1 ? -0.116 * w : 0, w / h > 1 ? 0 : 0.15 * h, w, h)
  cam.updateProjectionMatrix()
  requestDraw()
}

function settings() {
  const next = quality.selectedIndex
  layout()
  const shadows = next >= 2 && prefs.shadows
  const rebuild = tier !== next || high !== prefs.bloom || r.shadowMap.enabled !== shadows
  if (rebuild) {
    tier = next
    textile(presets[tier].texture)
    high = prefs.bloom
    r.shadowMap.enabled = shadows
    scene.fog = tier ? new T.FogExp2(0x101e34, 0.031) : new T.Fog(0x101e34, 10, 64)
    bloom.enabled = high
    bloom.strength = tier === 3 ? 0.33 : 0.17
    cam.far = presets[tier].far
    document
      .querySelectorAll('.steps button')
      .forEach((b) => b.setAttribute('aria-pressed', String(+b.value === tier)))
    $('qualityHint').textContent = presets[tier].hint
    if (session.ready) {
      applyQuality()
      for (const home of homes.values()) home.quality()
    }
  }
  if (rebuild || appliedScale !== prefs.scale) {
    appliedScale = prefs.scale
    drawing.roomScale = 1
    drawing.framesInWindow = drawing.windowTime = drawing.fastWindows = 0
    resize()
  }
  r.toneMappingExposure = 1.12 * prefs.brightness
  controls.pointerSpeed = prefs.sense
  controls.invertY = prefs.invert
  $('touch').style.setProperty('--alpha', prefs.opacity / 100)
  $('touch').style.setProperty('--padSize', prefs.touchSize / 100)
  $('hint').hidden = !prefs.prompts
  $('radar').hidden = !prefs.map
  $('fpsMeter').hidden = !prefs.fps
  mixLevels()
  requestDraw()
}

function mixLevels() {
  if (!gain) return
  for (const id in channelLabels) {
    const node = id === 'volume' ? gain : buses[id]
    node.gain.setTargetAtTime(prefs[id + 'Mute'] ? 0 : prefs[id] / 100, audio.currentTime, 0.012)
  }
}

function buzz(value) {
  if (prefs.haptic && (auto || mobile) && navigator.vibrate)
    try {
      navigator.vibrate(value)
    } catch {}
}

function uiTone(...args) {
  tone('ui', ...args)
}

function sound(...args) {
  tone('doors', ...args)
}

function tone(bus, freq, duration = 0.28, vol = 0.13, type = 'sine', to = freq) {
  if (!audio) return
  let o = audio.createOscillator(),
    a = audio.createGain(),
    t = audio.currentTime
  o.type = type
  o.frequency.value = freq
  o.frequency.exponentialRampToValueAtTime(to, t + duration)
  a.gain.value = vol
  a.gain.exponentialRampToValueAtTime(0.0001, t + duration)
  o.connect(a).connect(buses[bus])
  o.start()
  o.stop(t + duration)
}

export function warnPlayer() {
  if (!audio || !audioNodes.warning) return
  const voice = audio.createBufferSource()
  voice.buffer = audioNodes.warning
  voice.connect(buses.danger)
  voice.start()
}

export function initSound() {
  // Keep the unlock in the trusted click task, including on iOS Safari.
  if (audio) {
    if (audio.state !== 'running') audio.resume()?.catch(() => {})
    return
  }
  const Context = window.AudioContext || window.webkitAudioContext
  if (!Context) return
  audio = new Context()
  const context = audio
  fetch(new URL('../assets/warning.mp3', import.meta.url))
    .then((response) => response.arrayBuffer())
    .then((bytes) => context.decodeAudioData(bytes))
    .then((buffer) => {
      audioNodes.warning = buffer
    })
    .catch(() => {
      /* The warning also appears on the HUD. */
    })
  if (audio.state !== 'running') audio.resume()?.catch(() => {})
  gain = audio.createGain()
  const boost = audio.createGain()
  boost.gain.value = 2
  const limiter = audio.createDynamicsCompressor()
  limiter.threshold.value = -6
  limiter.knee.value = 4
  limiter.ratio.value = 20
  limiter.attack.value = 0.002
  limiter.release.value = 0.14
  // Smooth peak ceiling for transients during compressor attack.
  const ceiling = audio.createWaveShaper()
  ceiling.curve = Float32Array.from({ length: 4097 }, (_, i) => {
    const x = i / 2048 - 1
    return Math.abs(x) < 0.75 ? x : Math.sign(x) * (0.75 + 0.22 * Math.tanh((Math.abs(x) - 0.75) / 0.22))
  })
  gain.connect(boost).connect(limiter).connect(ceiling).connect(audio.destination)
  for (const id in channelLabels)
    if (id !== 'volume') {
      buses[id] = audio.createGain()
      buses[id].connect(gain)
    }
  mixLevels()
  audioNodes.motor = audio.createGain()
  audioNodes.motor.gain.value = 0
  audioNodes.motor.connect(buses.doors)
  audioNodes.drive = audio.createOscillator()
  audioNodes.drive.type = 'triangle'
  audioNodes.drive.connect(audioNodes.motor)
  audioNodes.drive.start()
  hum = audio.createGain()
  hum.gain.value = 0
  hum.connect(buses.ambient)
  let o = audio.createOscillator()
  o.frequency.value = 100
  o.type = 'triangle'
  o.connect(hum)
  o.start()
  let b = audio.createBuffer(1, audio.sampleRate * 4, audio.sampleRate),
    v = b.getChannelData(0)
  for (let i = 0; i < v.length; i++) v[i] = rand() * 2 - 1
  let src = audio.createBufferSource(),
    filter = audio.createBiquadFilter()
  filter.frequency.value = 440
  wind = audio.createGain()
  src.buffer = b
  src.loop = true
  wind.gain.value = 0.012
  src.connect(filter).connect(wind).connect(buses.ambient)
  src.start()
  setInterval(() => {
    if (playerState.out && !session.paused) {
      tone('ambient', 312, 0.29, 0.035, 'sawtooth', 93)
      setTimeout(() => tone('ambient', 280, 0.33, 0.025, 'sawtooth', 96), 430)
    }
  }, 18000)
}

function play() {
  session.freeCursor = false
  cancelBinding()
  for (const id of ['home', 'hud', 'kit']) $(id).inert = false
  $('screen').hidden = true
  session.paused = false
  controls.enabled = true
  if (!session.started) {
    $('config').focus()
    return
  }
  $('home').hidden = true
  $('hud').hidden = false
  document.body.className = ''
  hotbar()
  cam.clearViewOffset()
  cam.updateProjectionMatrix()
  nextFrame = 0
  previous = performance.now()
  requestDraw()
  // Optional audio must never prevent the first playable frame.
  try {
    initSound()
  } catch (err) {
    console.warn('Не удалось включить звук', err)
    try {
      audio?.close?.()?.catch(() => {})
    } catch {}
    audio = gain = audioNodes.motor = audioNodes.drive = hum = wind = null
  }
  if (!mobile && r.domElement.requestPointerLock)
    try {
      r.domElement.requestPointerLock()?.catch(() => {})
    } catch {}
}

let previous = 0
let clock = 0

let nextFrame = 0
let lastCap = null
let fpsStart = 0
let fpsFrames = 0

// Keep a single pending callback. Do not enqueue expensive courtyard renders
// behind setup dialogs, especially on software-only WebGL devices.
let queued = false
function requestDraw() {
  if (!session.ready || queued || gl.isContextLost()) return
  queued = true
  requestAnimationFrame(frame)
}

let failedFrame = false
function frame(now) {
  queued = false
  if (gl.isContextLost()) return
  try {
    advanceFrame(now)
    failedFrame = false
  } catch (error) {
    if (!failedFrame) console.error('Frame failed', error)
    failedFrame = true
    previous = now
    r.setRenderTarget(null)
  } finally {
    requestDraw()
  }
}

function advanceFrame(now) {
  if (filmFrame(now)) {
    // Redraw the courtyard immediately on return, even with the software renderer.
    previous = session.started ? now : 0
    return
  }
  if (!session.started && now - previous < (softwareGL ? 4500 : 49)) return
  if (!$('campaign').hidden && !game.task && !room.live) {
    previous = now
    return
  }
  renderFrame(now)
}

function renderFrame(now) {
  const cap = frameInterval()
  if (lastCap !== cap) {
    nextFrame = now
    lastCap = cap
    fpsFrames = 0
    fpsStart = now
  }
  if (cap && now + 0.25 < nextFrame) return
  if (cap) nextFrame = now - nextFrame > cap ? now + cap : nextFrame + cap
  fpsFrames++
  if (now - fpsStart >= 750) {
    if (prefs.fps) $('fpsMeter').textContent = Math.round((fpsFrames * 1000) / (now - fpsStart)) + ' FPS'
    fpsStart = now
    fpsFrames = 0
  }
  const elapsed = Math.max(0, (now - previous) / 1000)
  const dt = Math.min(elapsed, 0.05)
  previous = now
  clock += dt

  frameGame(elapsed)
  if (game.task) return
  if (session.started && (!session.paused || room.live || playerState.equipped === 'phone'))
    tickHome(dt, elapsed * (game.fast ? 4 : 1))
  if (session.started && !session.paused && !interior.flatWorld) {
    animateDoors(dt)
    animateShops(dt)
    for (const g of campusGates) {
      const dir =
        playerState.out && Math.hypot(g.x - playerState.x, g.z - playerState.z) < g.w / 2 + 2.7 ? 1 : -1
      g.slide = clamp(g.slide + dir * dt * 1.35, 0, 1)
      g.leaf.position.x = (g.w + 0.11) * g.slide
    }
    if (!room.live) updateCar(dt)
    playerState.reach = Math.max(0, playerState.reach - dt * 2.05)
  }
  if (room.live && room.host) updateCar(dt)
  const { nearest, o, Y, L, open } = updatePlayer(dt)
  if (!session.started) {
    const t = now / 1000
    cam.position.set(34 + Math.cos(t * 0.09) * 5, 9 + Math.sin(t * 0.12), -6 + 8 * Math.sin(t * 0.09))
    cam.lookAt(11, 5, -18)
  }
  // Separate scenes share the first-person camera. Hide inactive roots before
  // any offscreen pass (including the phone peephole).
  if (interior.flatWorld) yard.visible = false
  for (const home of homes.values()) home.scene.visible = home === interior.flatWorld
  drawActors(dt)
  updatePhone(dt, clock)

  if (interior.flatWorld) {
    tuneInterior(elapsed)
    renderFlat(dt)
    return
  }
  const courtyardView =
    session.started &&
    !open &&
    !riding() &&
    playerState.landing > 1 &&
    (playerState.x > 1 || Math.abs(local()) < 1.6)
  yard.visible =
    !session.started ||
    open ||
    courtyardView ||
    (!riding() &&
      playerState.landing === 1 &&
      (playerState.x > 2.8 || doors[playerState.entrance].rotation.y > 1))
  if (session.started && !session.paused) driveTraffic(Math.min(0.5, elapsed))
  stairCore.visible = session.started && !open
  stairCore.position.z = entrances[nearest]
  floors.forEach((g, i) => {
    g.visible = !session.started
      ? false
      : !open
        ? i + 1 === playerState.floor ||
          i + 1 === playerState.landing ||
          (Math.abs(local()) < 2.33 && Math.abs(i + 1 - playerState.floor) <= 1)
        : i === 0 && playerState.out && playerState.x > 5 && playerState.x < 23
    g.position.z = entrances[nearest]
  })
  let flick =
    1 -
    0.83 * (Math.sin(clock * 2.21 + Math.cos(clock * 1.7)) > 0.94 && Math.sin(clock * 51) > -0.2 ? 1 : 0) +
    0.039 * Math.sin(clock * 28)
  bulb.position.set(0.34, Y + 2.53, o - 3.91)
  bulb.intensity = flick * 3.42
  oldBulb.color.set(0xffdfb0).multiplyScalar(flick * 3.7)
  central.intensity = 1.9 + Math.cos(clock * 11) * 0.085
  end.position.set(-0.29, Y + 2.23, o - 6.94)
  end.color.set(0xffb366)
  if (playerState.floor === 5 && playerState.entrance === 2) {
    end.position.set(-0.905, Y + 0.13, o - 6.13)
    end.color.set(0xff2103)
    end.intensity = 0.41
  } else end.intensity = 0.94
  rear.position.set(0.38, Y + 2.51, o + 3.91)
  central.position.set(-0.28, Y + 2.44, o)
  landing.position.set(5, L + 2.44, o)
  for (let a of [bulb, rear, central, landing, end]) a.visible = !open
  windowLight.visible = !open && playerState.landing > 1
  windowDust.visible = windowLight.visible && tier > 0
  windowLight.position.set(9.12, L + 2.04, o + windowZ - 0.22)
  windowDust.position.set(
    9.92,
    L + 1.56 + 0.083 * Math.sin(clock * 0.53),
    o + windowZ + 0.07 * Math.sin(clock * 0.42),
  )
  windowDust.rotation.x = 0.14 * Math.sin(clock * 0.29)
  moon.visible = open || courtyardView
  moon.intensity = open ? 0.98 : 0.64 * clamp((playerState.x - 6.1) / 3, 0, 1)
  ambient.intensity = open ? 0.445 : 0.19
  ambient.color.set(open ? 0x92b0ee : 0xd9e1fa)
  moon.castShadow = r.shadowMap.enabled && moon.visible
  if (moon.castShadow) {
    // Anchor the moon to a world grid. Reuse the static neighbourhood shadow
    // while the player moves inside a cell, including during camera turns.
    const a = Math.round(playerState.x / 12) * 12,
      b = Math.round(playerState.z / 12) * 12,
      c = Math.floor(playerState.y / 9) * 9
    const centre = moon.target.position
    if (centre.x !== a || centre.z !== b || centre.y !== c || drawing.lastShadow !== open) {
      moon.position.set(a + 36, c + 56, b + 16)
      moon.target.position.set(a, c, b)
      moon.shadow.needsUpdate = true
      r.shadowMap.needsUpdate = true
      drawing.lastShadow = open
    }
  } else drawing.lastShadow = ''
  let pole = poles.reduce((a, b) =>
    Math.hypot(a[0] - playerState.x, a[1] - playerState.z) <
    Math.hypot(b[0] - playerState.x, b[1] - playerState.z)
      ? a
      : b,
  )
  street.intensity = 39
  street.position.set(pole[0] - 1, 5, pole[1])
  entry.position.x = streetWall + 1.3
  entry.position.z = portals.reduce((a, b) =>
    Math.abs(a - playerState.z) < Math.abs(b - playerState.z) ? a : b,
  )
  street.visible = open || courtyardView
  entry.visible = yard.visible
  store.visible = inside.visible = open
  skyDome.visible = playerState.out || courtyardView
  skyDome.position.copy(cam.position)
  if (tier)
    scene.fog.density = playerState.out
      ? [0, 0.019, 0.016, 0.013][tier]
      : playerState.shop
        ? 0.036
        : courtyardView
          ? 0.016
          : 0.049
  else scene.fog.far = playerState.out ? 65 : courtyardView ? 55 : 33
  beam.intensity = playerState.torch ? 34 : 0
  sparkles.visible = playerState.torch && tier > 0
  sparkles.rotation.set(0, 0, clock * 0.048)
  sparkles.position.copy(beam.position)
  sparkles.position.z -= 0.035
  apron.visible = depot.visible = playerState.out
  inside.position.set(
    playerState.shop ? clamp(playerState.x, -6.7, 8) : -5,
    playerState.shop ? playerState.y + 2.94 : 3.85,
    clamp(playerState.z, -89, -53),
  )
  inside.color.set(
    playerState.z < -76 && playerState.z > -80 ? 0xffbe81 : playerState.z > -66 ? 0xdaf6ff : 0xfff2d5,
  )
  inside.intensity = playerState.shop ? 39 : 19
  store.position.set(-11, 4.35, clamp(playerState.z, -88, -53))
  store.color.set(0xffe6be)
  store.intensity = 26
  arcade.visible = yard.visible && Math.hypot(playerState.x, playerState.z + 71) < 145
  if (yard.visible) {
    for (const { o, near, far, bounds } of vehicleBatches) {
      o.geometry = bounds.distanceToPoint(cam.position) > (tier >= 2 ? 31 : 21) ? far : near
    }
    const radius = !session.started ? 56 : playerState.shop ? 70 : presets[tier].radius
    for (const g of sectors.values()) {
      const [a, b] = g.userData.center
      const distance = (a - playerState.x) ** 2 + (b - playerState.z) ** 2
      g.visible = distance < radius * radius
      if (g.visible)
        for (const d of g.userData.details) d.mesh.visible = distance < (tier ? 90 * 90 : d.limit * d.limit)
    }
  }

  motes.material.opacity = playerState.out ? 0.113 : 0.27
  motes.position.set(playerState.x, playerState.y + 1 + Math.sin(clock * 0.3) * 0.22, playerState.z)
  motes.rotation.y = clock * 0.019
  breeze.value = clock
  glints.position.set(
    0.14 * Math.sin(clock * 0.58),
    Math.sin(clock * 0.47) * 0.23,
    0.1 * Math.cos(clock * 0.81),
  )
  if (audio) {
    hum.gain.value = open || session.paused ? 0 : 0.025 * flick
    wind.gain.value = session.paused ? 0.012 : playerState.out ? 0.23 : 0.035
  }
  if (session.started) {
    $('place').hidden = playerState.out || playerState.shop || riding()
    $('place').textContent = playerState.out
      ? 'Звёздная, 22'
      : playerState.shop
        ? 'Пятёрочка'
        : 'Подъезд ' +
          (playerState.entrance + 1) +
          '   /   ' +
          (playerState.x >= 3.71 ? playerState.landing : playerState.floor) +
          ' этаж'
    if (!session.paused && !interior.crossing) interact()
  }
  if (!session.started) {
    ambient.intensity = 0.65
    moon.visible = skyDome.visible = street.visible = true
    street.position.set(20, 5, -16)
    street.intensity = 32 * flick
    if (tier) scene.fog.density = 0.018
    else scene.fog.far = 62
  }
  if (playerState.out && game.active && !night()) {
    ambient.color.set(0xffedd0)
    ambient.intensity = 1.32
    moon.intensity = 2.4
  }
  if (outage() || game.blackout) {
    for (const light of [bulb, central, end, rear, landing, windowLight]) light.visible = false
    oldBulb.color.set(0x181818)
  }
  weather()
  if (tier >= 2 && playerState.entrance === 2 && !playerState.out) {
    mirrorPlayer(true)
    try {
      reflectCabin()
    } finally {
      mirrorPlayer(false)
    }
  }
  drawRadar()
  if (high) comp.render()
  else r.render(scene, cam)
}

function initGraphics() {
  // Avoid the costly bloom and shadow passes on devices without float render targets.
  gl =
    $('view').getContext('webgl2', { antialias: true, alpha: true }) ||
    $('view').getContext('webgl2', { antialias: false, alpha: true })

  if (!gl) {
    $('bootNotice').textContent =
      'Для игры нужен WebGL 2. Включите аппаратное ускорение или откройте игру в другом браузере.'
    $('start').disabled = $('config').disabled = true
    throw new Error('WebGL 2 unavailable')
  }

  const debugGL = gl.getExtension('WEBGL_debug_renderer_info')

  softwareGL =
    debugGL &&
    /swiftshader|llvmpipe|software rasterizer/i.test(gl.getParameter(debugGL.UNMASKED_RENDERER_WEBGL))

  canBloom = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))

  if (softwareGL || !canBloom) Object.assign(defaults, { quality: 1, bloom: false, shadows: false })

  Object.assign(prefs, defaults)

  readPreferences()

  if (!canBloom) {
    prefs.bloom = false
    $('bloom').disabled = true
  }
}

function createScene() {
  scene = new T.Scene()
  cam = new T.PerspectiveCamera(72, 1, 0.026, 180)
  r = new T.WebGLRenderer({ canvas: $('view'), context: gl, antialias: true })
  controls = new PointerLockControls(cam, r.domElement)

  cam.rotation.order = 'YXZ'

  scene.add(cam)

  r.shadowMap.enabled = true
  r.shadowMap.autoUpdate = false

  r.shadowMap.type = T.PCFSoftShadowMap

  r.toneMapping = T.ACESFilmicToneMapping

  r.toneMappingExposure = 1.12

  scene.background = new T.Color(0x050b18)

  scene.fog = new T.FogExp2(0x101e34, 0.031)

  comp = new EffectComposer(r)
  bloom = new UnrealBloomPass(new T.Vector2(500, 300), 0.33, 0.55, 0.86)

  comp.addPass(new RenderPass(scene, cam))

  comp.addPass(bloom)

  comp.addPass(new OutputPass())

  tier = -1
  session.ready = false
  session.started = false
  session.paused = false

  playerState.torch = false

  // Use frame timing to adjust the apartment framebuffer, keeping HUD and texture resolution fixed.
  drawing.roomScale = 1
  drawing.framesInWindow = 0
  drawing.windowTime = 0
  drawing.fastWindows = 0

  appliedScale = 0

  settings()

  window.addEventListener('resize', resize)
}

function initLights() {
  // A cool gradient on the horizon, shaded inside by the existing fog.
  const skyline = new T.MeshBasicMaterial({ side: 1, depthWrite: false, fog: false })

  skyline.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying float elevation;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
   #include <begin_vertex>
   elevation=position.y;
 `,
      )
    shader.fragmentShader =
      'varying float elevation;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
   outgoingLight=diffuseColor.rgb*mix(vec3(.026,.039,.069),vec3(.003,.007,.018),smoothstep(-.06,.69,elevation));
   #include <opaque_fragment>
 `,
      )
  }

  skyDome = obj(new T.SphereGeometry(1, 32, 20), skyline, 0, 0, 0)

  skyDome.scale.setScalar(cam.far * 0.94)

  skyDome.renderOrder = -2

  ambient = new T.HemisphereLight(0xffe9d3, 0xc7b9ba, 0.31)
  moon = new T.DirectionalLight(0x87a5dc, 0.98)

  scene.add(ambient, moon, moon.target)

  moon.position.set(9, 14, 4)

  moon.shadow.mapSize.set(1024, 1024)

  Object.assign(moon.shadow.camera, { left: -35, right: 35, bottom: -35, top: 35, near: 0.5, far: 136 })

  moon.shadow.camera.updateProjectionMatrix()

  moon.shadow.normalBias = 0.036

  moon.shadow.bias = -0.00015

  moon.shadow.autoUpdate = false

  drawing.lastShadow = ''

  bulb = point(0.34, 2.53, -3.91, 0xffd395, 4, 5.37)
  end = point(-0.29, 2.23, -6.94, 0xffbd70, 1.3, 3.4)
  rear = point(0.38, 2.51, 3.91, 0xf6ca96, 2.41, 5.39)
  central = point(-0.28, 2.44, 0, 0xb3cfff, 2.25, 4.8)
  landing = point(5, 1, 0, 0xbdd4ff, 3.31, 5.2)
  entry = point(8, 2, 0, 0xffb963, 6, 6)
  street = point(12, 5, 6, 0xffbb71, 39, 14)
  store = point(-10, 2, -71, 0x66ff91, 9, 8)
  inside = point(-2, 2.56, -71, 0xfff6dd, 15, 10)

  windowLight = point(9.12, 2.04, windowZ, 0xa9d2ff, 3.45, 4.7)

  flecks = new T.BufferGeometry()

  flecks.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      Array.from({ length: 154 }, (_, i) => [
        -1.65 * ((i * 0.618) % 1),
        1.01 * Math.sin(i * 31.12),
        0.59 * Math.sin(i * 17.82),
      ]).flat(),
      3,
    ),
  )

  windowDust = new T.Points(
    flecks,
    new T.PointsMaterial({
      color: 0xbfe5ff,
      size: 0.014,
      map: shadow,
      opacity: 0.67,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  )

  scene.add(windowDust)

  const ledPattern = canvas(256, 256, (c, w, h) => {
    const g = c.createRadialGradient(128, 128, 0, 128, 128, 128)
    for (const [t, col] of [
      [0, '#fffef9'],
      [0.11, '#fcfcf6'],
      [0.24, '#d9dbda'],
      [0.38, '#a5a9ae'],
      [0.69, '#858893'],
      [0.93, '#545963'],
      [1, '#11141a'],
    ])
      g.addColorStop(t, col)
    c.fillStyle = g
    c.fillRect(0, 0, w, h)
  })

  beam = new T.SpotLight(0xfff6df, 34, 16, 0.49, 0.5, 1.62)

  beam.map = ledPattern

  beam.shadow.bias = -0.00017

  beam.shadow.normalBias = 0.012

  beam.shadow.camera.near = 0.066

  beam.shadow.camera.updateProjectionMatrix()

  for (let g of [...floors, stairCore, cabin, yard])
    g.traverse((o) => {
      if (!o.isMesh || o.material.transparent || o.userData.rolling) return
      o.castShadow = true
      const near = o.geometry,
        far = distanceMeshes.get(near)
      if (far) {
        o.updateWorldMatrix(true, false)
        if (o.isInstancedMesh) o.computeBoundingSphere()
        else near.computeBoundingSphere()
        const bounds = (o.isInstancedMesh ? o : near).boundingSphere.clone().applyMatrix4(o.matrixWorld)
        vehicleBatches.push({ o, near, far, bounds })
      }
    })

  dust = new T.BufferGeometry()

  dust.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      Array.from({ length: 5600 }, () => [(rand() - 0.5) * 12, rand() * 5 - 2, (rand() - 0.5) * 16]).flat(),
      3,
    ),
  )

  motes = new T.Points(
    dust,
    new T.PointsMaterial({
      color: 0xffdeac,
      size: 0.011,
      transparent: true,
      opacity: 0.27,
      map: shadow,
      depthWrite: false,
    }),
  )

  scene.add(motes)

  beamDust = new T.BufferGeometry()
  const seeds = []

  for (let j = 0; j < 830; j++) {
    let z = 0.14 + rand() * 5.4,
      a = rand() * 2 * PI,
      d = Math.sqrt(rand()) * z * 0.339
    seeds.push(Math.cos(a) * d, Math.sin(a) * d, -z)
  }

  beamDust.setAttribute('position', new T.Float32BufferAttribute(seeds, 3))

  sparkles = new T.Points(
    beamDust,
    new T.PointsMaterial({
      color: 0xffe7b1,
      map: shadow,
      size: 0.007,
      opacity: 0.28,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  )

  sparkles.material.onBeforeCompile = (shader) => {
    shader.uniforms.seconds = breeze
    shader.vertexShader =
      'uniform float seconds;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
   #include <begin_vertex>
   float phase=position.z*11.+position.y*4.;
   transformed+=vec3(.033*sin(phase+seconds*.94),.045*sin(phase*2.+seconds*.57),.048*cos(phase+seconds*.46));
 `,
      )
  }

  apron = point(-53.49, 4.5, -71, 0xffb875, 32, 13)

  depot = point(-33, 2.46, -76.5, 0xabdaff, 6, 6)
}

// Yield between expensive geometry passes so the browser can paint the loading status.
async function progress(message) {
  $('bootNotice').textContent = message
  await new Promise((resolve) => setTimeout(resolve, 16))
}

// Three attaches disposal callbacks to uploaded resources. Retire those
// bindings while the old context is still lost, before a resize or preset
// change can delete stale handles in the restored context. Keep the CPU data.
function releaseContextResources() {
  const resources = new Set()
  function collect(o) {
    if (o.geometry) resources.add(o.geometry)
    if (o.isInstancedMesh) resources.add(o)
    if (o.shadow?.map) resources.add(o.shadow.map)
    if (!o.material) return
    const materials = Array.isArray(o.material) ? o.material : [o.material]
    for (const material of materials) {
      if (resources.has(material)) continue
      resources.add(material)
      for (const value of Object.values(material)) {
        if (value?.isTexture) resources.add(value.renderTarget || value)
      }
    }
  }
  scene?.traverse(collect)
  activeStage()?.traverse(collect)
  for (const home of homes.values()) {
    home.scene.traverse(collect)
    if (home.glass) resources.add(home.glass.rt)
    for (const mirror of home.reflections) resources.add(mirror.rt)
  }
  for (const resource of resources) resource.dispose()
  releaseWorldTargets()
  releaseTextile()
  comp?.renderTarget1.dispose()
  comp?.renderTarget2.dispose()
  bloom?.dispose()
}

async function startGame() {
  const notice = document.getElementById('bootNotice')
  const view = document.getElementById('view')
  view.addEventListener('webglcontextlost', (event) => {
    event.preventDefault()
    notice.hidden = false
    notice.textContent = 'Соединение с видеокартой потеряно. Ожидание восстановления…'
    releaseContextResources()
  })
  view.addEventListener('webglcontextrestored', () => {
    if (!r) return
    notice.hidden = true
    previous = performance.now()
    drawing.lastShadow = ''
    r.shadowMap.autoUpdate = false
    for (const home of homes.values()) {
      home.lastMirror = -Infinity
      if (home.glass) home.glass.last = -1
    }
    requestDraw()
  })
  try {
    if (document.fonts) {
      await document.fonts.load('16px Tsap-Tsarap', 'Дневник').catch(() => {})
      await document.fonts.ready
    }
    createPreferences()
    initGraphics()
    populateSettings()
    createScene()
    await progress('Подъезд и лифт…')
    await buildWorld(progress)
    await progress('Освещение и персонаж…')
    initLights()
    createHands()
    prepareDetails()
    spawn()
    inventory()
    bindControls()
    bindMenu()
    bindCampaign()
    await progress('Подготовка первого кадра…')
    previous = performance.now()
    renderFrame(previous)
    session.ready = true
    requestDraw()
    $('home').removeAttribute('inert')
    document.getElementById('start').disabled = false
    document.getElementById('config').disabled = false
    notice.hidden = !gl.isContextLost()
  } catch (error) {
    if (error.message !== 'WebGL 2 unavailable') {
      console.error(error)
      notice.textContent = 'Не удалось загрузить игру. ' + error.message
    }
  }
}
startGame()

export {
  canBloom,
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
  settings,
  mixLevels,
  buzz,
  uiTone,
  sound,
  skyDome,
  moon,
  flecks,
  beam,
  dust,
  motes,
  beamDust,
  sparkles,
  tone,
  play,
  clock,
}
