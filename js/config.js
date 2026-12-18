import { drawing } from './state.js'
import { T } from './vendor/three.js'

const $ = (id) => document.getElementById(id)
const PI = Math.PI
const V = T.Vector3
const clamp = T.MathUtils.clamp

const rand = () => (drawing.seed = (Math.imul(drawing.seed, 1664525) + 1013904223) >>> 0) / 4294967296

// Older WebKit versions lack roundRect on the texture canvas.
function roundedPath(ctx, ...args) {
  if (ctx.roundRect) ctx.roundRect(...args)
  else ctx.rect(...args.slice(0, 4))
}

const auto = 'ontouchstart' in window || navigator.maxTouchPoints > 0

const quality = $('quality')

// Ordered like the four choices in the settings and home menus.
export const presets = [
  {
    name: 'Ультра-низкая',
    hint: 'Экономия заряда',
    pixelRatio: 0.75,
    far: 70,
    radius: 79,
    texture: 256,
    terrain: 1024,
    traffic: 5,
    shadows: false,
    bloom: false,
  },
  {
    name: 'Низкая',
    hint: 'Полная геометрия',
    pixelRatio: 1,
    far: 125,
    radius: 142,
    texture: 512,
    terrain: 1536,
    traffic: 12,
    shadows: false,
    bloom: false,
  },
  {
    name: 'Средняя',
    hint: 'Детальные материалы',
    pixelRatio: 1.5,
    far: 148,
    radius: 163,
    texture: 1024,
    terrain: 3072,
    traffic: 17,
    shadows: true,
    bloom: true,
  },
  {
    name: 'Высокая',
    hint: 'Максимальная детализация',
    pixelRatio: 2,
    far: 160,
    radius: 181,
    texture: 1024,
    terrain: 3072,
    traffic: 21,
    shadows: true,
    bloom: true,
  },
]
export const fpsOptions = { 30: '30 FPS', 60: '60 FPS', 120: '120 FPS', off: 'Без ограничений' }
export const frameInterval = () => (prefs.cap === 'off' ? 0 : 1000 / Number(prefs.cap))
export const doorRange = 2.6
export const spawnPoint = { entrance: 2, floor: 6, x: -0.12, offset: -1.61 }

const defaults = {
  quality: auto ? 1 : 3,
  cap: '60',
  scale: 100,
  fov: 72,
  brightness: 1,
  shadows: !auto,
  bloom: !auto,
  fps: false,
  sense: 1,
  invert: false,
  bob: 100,
  crouch: 'hold',
  mode: 'auto',
  touchSize: 100,
  opacity: 100,
  cutscenes: true,
  prompts: true,
  map: true,
  haptic: true,
}

const binds = {
  forward: ['Вперёд', 'KeyW'],
  back: ['Назад', 'KeyS'],
  left: ['Влево', 'KeyA'],
  right: ['Вправо', 'KeyD'],
  sprint: ['Бег', 'ShiftLeft'],
  crouchKey: ['Присесть', 'KeyC'],
  interact: ['Действие', 'KeyE'],
  flash: ['Фонарь', 'KeyF'],
  phone: ['Телефон', 'KeyP'],
  pack: ['Рюкзак', 'Tab'],
}

const channelLabels = {
  volume: 'Общая громкость',
  steps: 'Шаги и движение',
  doors: 'Двери и взаимодействия',
  danger: 'Бабка и тревога',
  ambient: 'Фон и атмосфера',
  ui: 'Интерфейс и телефон',
}

const buses = {}
const settingIds = []
const storageKey = 'z22.settings.v2'

for (const [id, [, key]] of Object.entries(binds)) defaults[id] = key

for (const id of Object.keys(channelLabels)) {
  defaults[id] = id === 'volume' ? 50 : 100
  defaults[id + 'Mute'] = false
}

const prefs = { ...defaults }

function validKey(code) {
  return (
    typeof code === 'string' &&
    /^(Key[A-Z]|Tab|Space|Enter|Backspace|CapsLock|Arrow(Left|Right|Up|Down)|(Shift|Control|Alt)(Left|Right)|Numpad[0-9]|Comma|Period|Semicolon|Slash|Quote|Bracket(Left|Right)|Minus|Equal|Backslash|Backquote|Home|End|PageUp|PageDown|Insert|Delete)$/.test(
      code,
    ) &&
    !['KeyJ', 'KeyM', 'AltLeft'].includes(code)
  )
}

function keyName(code) {
  return (
    {
      Space: 'Пробел',
      ControlLeft: 'Ctrl L',
      ControlRight: 'Ctrl R',
      ShiftLeft: 'Shift L',
      ShiftRight: 'Shift R',
      AltRight: 'Alt R',
      ArrowUp: '↑',
      ArrowDown: '↓',
      ArrowLeft: '←',
      ArrowRight: '→',
    }[code] || code.replace(/^Key/, '')
  )
}

function readPreferences() {
  try {
    let rec = JSON.parse(localStorage.getItem(storageKey) || 'null')
    if (!rec) {
      const q = Array.from(quality.options).findIndex((o) => o.value === localStorage.z22quality)
      rec = { mode: { ПК: 'hide', Телефон: 'show' }[localStorage.z22mode] || 'auto' }
      if (q !== -1) Object.assign(rec, { quality: q, shadows: q >= 2, bloom: q >= 2 })
      for (const k of ['sense', 'fov', 'volume'])
        if (localStorage['z22' + k]) rec[k] = +localStorage['z22' + k] / (k === 'sense' ? 50 : 1)
    }
    for (const id in defaults) {
      const v = rec[id],
        el = $(id)
      if (typeof v !== typeof defaults[id]) continue
      if (el?.type === 'range') {
        if (Number.isFinite(v)) prefs[id] = clamp(v, +el.min, +el.max)
      } else if (el?.options && id !== 'quality') {
        if (Array.from(el.options).some((o) => o.value === v)) prefs[id] = v
      } else if (id === 'quality') {
        if (Number.isInteger(v) && presets[v]) prefs[id] = v
      } else if (!(id in binds)) prefs[id] = v
    }
    const ids = Object.keys(binds)
    if (ids.every((id) => validKey(rec[id])) && new Set(ids.map((id) => rec[id])).size === ids.length)
      for (const id of ids) prefs[id] = rec[id]
  } catch {}
}

function savePreferences() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(prefs))
    $('saved').textContent = 'Сохранено'
  } catch {
    $('saved').textContent = 'Только в этой вкладке'
  }
}

export {
  $,
  PI,
  V,
  clamp,
  rand,
  roundedPath,
  auto,
  quality,
  defaults,
  binds,
  channelLabels,
  buses,
  settingIds,
  prefs,
  validKey,
  keyName,
  readPreferences,
  savePreferences,
}
