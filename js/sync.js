import { WB, shippingTime, pickupNotice, atPickup } from './delivery.js'
import { game as g, fastOK, outage } from './campaign.js'
import { room, sendHost, mine, votes } from './coop.js'
import { playerState as p, interior as h } from './state.js'
import { homes } from './apartments.js'
import { cam } from './main.js'
import { kickBall } from './pitch.js'
import { mapBuildings, stadiumPoint, doors, lobbyLeaves, swing, cars, riding } from './world.js'
import {
  order,
  messages,
  restoreOrder,
  fridge,
  hiddenGoods,
  sheet,
  closeSheet,
  say,
  speakerOn,
  setSpeaker,
} from './ui.js'
import { catalog } from './phone.js'
import { notes } from './handbook.js'

export function zone() {
  return h.flatWorld?.num ?? (p.shop ? 'shop' : p.out ? 'street' : p.entrance)
}
function pose() {
  return {
    x: p.x,
    y: p.y + 0.35 * Math.sin(((g.jump || 0) * Math.PI) / 0.55),
    z: p.z,
    yaw: cam.rotation.y,
    pitch: cam.rotation.x,
    zone: zone(),
    dark: outage() || !!h.flatWorld?.studio?.lights.every((l) => !l.on),
    floor: p.floor,
    crouch: p.crouching,
    jump: !!g.jump,
    run: p.sprinting,
    moving: !!p.speed,
    item: p.equipped,
    beam: p.torch,
    busy: !!g.task,
    hidden: !!h.resting?.closet,
    ride: riding(),
  }
}
function validPose(v) {
  return (
    v &&
    [v.x, v.y, v.z, v.yaw, v.pitch].every((n) => Number.isFinite(n) && Math.abs(n) < 1e5) &&
    [0, 1, 2, 3, 145, 152, 'shop', 'street'].includes(v.zone)
  )
}
let accelerating = false
export function syncSpeed() {
  if (!room.live || !room.host) return
  if (
    (accelerating && !g.fast) ||
    !fastOK() ||
    order?.time === 0 ||
    [...room.poses.values()].some((v) => v.busy)
  ) {
    for (const p of room.players) p.vote = false
  }
  accelerating = g.fast = votes() === room.players.length
}

// A flat can be visited by a guest before the host builds its scene.
// Keep targets, never Three objects, for those unloaded flats.
const targets = new Map(),
  bindings = new WeakMap()
function controls(home) {
  if (!bindings.has(home)) {
    const s = home.studio
    const items = [
      ...home.leaves,
      ...home.curtains,
      ...(home.windows || []),
      ...(s?.panels || []),
      ...(s?.chairs || []),
      ...(home.mirror?.doors || []),
    ]
    const rows = items.map((d) => [d, 'goal'])
    for (const d of home.leaves) if (d.latch) rows.push([d, 'latched'])
    for (const l of s?.lights || []) rows.push([l, 'on'])
    bindings.set(home, rows)
    const saved = targets.get(home.num)
    if (saved) writeTargets(rows, saved)
  }
  return bindings.get(home)
}
function writeTargets(rows, bits) {
  rows.forEach(([o, k], i) => {
    if (i < bits.length) o[k] = k === 'goal' ? +bits[i] : bits[i] === '1'
  })
}
function setFlat(num, bits) {
  const home = homes.get(num)
  if (home) writeTargets(controls(home), bits)
  targets.set(num, bits)
}
const entries = () => [...doors, ...lobbyLeaves]
function world() {
  for (const [num, home] of homes)
    targets.set(
      num,
      controls(home)
        .map(([o, k]) => (o[k] ? '1' : '0'))
        .join(''),
    )
  return {
    flats: Object.fromEntries(targets),
    entry: entries()
      .map((d) => (d.userData.open ? '1' : '0'))
      .join(''),
    locked152: h.locked152,
    balance: h.balance,
    tvOn: h.tvOn,
    consoleOn: h.consoleOn,
    crtOn: h.crtOn,
    distraction: h.distraction,
    speakerOn,
    order,
    fridge,
    hiddenGoods,
  }
}
function changeEntry(i, open) {
  const d = entries()[i]
  if (d && !!d.userData.open !== open) swing(d, 'y', open ? Math.PI / 2 : 0, 0.72)
}
const local = new Set(['id', 'active', 'ending', 'hudAt', 'jump', 'phone', 'task', 'escort', 'ball', 'log'])
function snapshot() {
  syncSpeed()
  const campaign = {}
  for (const k in g) if (!local.has(k)) campaign[k] = g[k]
  return { campaign, world: world(), cars, ending: g.ending, walk: homes.get(145)?.walk }
}

// Send only local edits since the last applied state. Meter deltas from
// simultaneous players add up; door targets are independent per leaf.
const meters = ['noise', 'vibe', 'mess', 'heat', 'stars', 'cans', 'scraps', 'trash', 'rides']
const flags = [
  'build',
  'wall',
  'hidden',
  'wardrobe',
  'wire',
  'tin',
  'lyuba',
  'basement',
  'cellar',
  'foam',
  'ballTime',
  'decoy',
  'blackout',
  'muted',
  'wifi',
  'broken',
  'stash',
  'called',
  'stuck',
  'delivery',
  'fire',
  'patrol',
  'job',
  'shake',
  'bang',
]
const switches = ['locked152', 'tvOn', 'consoleOn', 'crtOn', 'speakerOn', 'distraction']
const fields = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k]]))
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const bounded = (n, max = 100) => Math.min(max, Math.max(0, n))
const lists = ['fridge', 'hiddenGoods']
function baseline() {
  return structuredClone({
    ...world(),
    ...fields(g, [
      ...meters,
      ...flags,
      'members',
      'secrets',
      'lastDay',
      'cool',
      'stats',
      'diary',
      'awards',
      'event',
    ]),
  })
}
let base,
  seq = 0,
  pending = [],
  finish
function diff(a, b) {
  const patch = []
  for (const k of [...meters, 'balance']) if (a[k] !== b[k]) patch.push(['delta', k, b[k] - a[k]])
  for (const k of [...flags, ...switches]) if (b[k] !== a[k]) patch.push(['set', k, b[k]])
  for (const k of ['secrets', 'lastDay', 'cool', 'stats'])
    for (const [key, v] of Object.entries(b[k]))
      if (a[k][key] !== v) patch.push([k, key, k === 'stats' ? v - a[k][key] : v])
  b.members.forEach((m, i) => {
    for (const k of Object.keys(m))
      if (a.members[i][k] !== m[k]) patch.push(['member', k, m[k] - (a.members[i][k] || 0), i])
  })
  for (const k of ['diary', 'awards']) for (const v of b[k]) if (!a[k].includes(v)) patch.push([k, v])
  if (a.event && !b.event) patch.push(['resolve', a.event.type])
  if (b.event?.type === 'police' && !a.event) patch.push(['party'])
  for (const k of lists)
    if (!same(a[k], b[k])) {
      const old = a[k].slice()
      for (const v of b[k]) {
        const i = old.indexOf(v)
        if (i < 0) patch.push(['store', k, v])
        else old.splice(i, 1)
      }
      for (const v of old) patch.push(['take', k, v])
    }
  if (!same(a.order, b.order)) patch.push(['order', 0, b.order])
  for (const n of [145, 152, 'entry']) {
    const before = n === 'entry' ? a.entry : a.flats[n],
      after = n === 'entry' ? b.entry : b.flats[n]
    if (before === after || !after) continue
    if (!before) patch.push(['initial', n, after])
    else
      for (let i = 0; i < after.length; i++) if (before[i] !== after[i]) patch.push(['leaf', n, after[i], i])
  }
  return patch
}
function apply(player, changes) {
  if (!Array.isArray(changes)) return
  for (const row of changes.slice(0, 256)) {
    if (!Array.isArray(row)) continue
    const [type, k, v, i] = row,
      number = Number.isFinite(v) && Math.abs(v) <= 1000000
    if (type === 'delta' && number) {
      if (k === 'balance') h.balance = bounded(h.balance + v, 1e6)
      if (meters.includes(k)) g[k] = bounded(g[k] + v, k === 'stars' ? 5 : meters.indexOf(k) < 4 ? 100 : 1e5)
    }
    if (
      type === 'set' &&
      typeof k === 'string' &&
      (number || typeof v === 'boolean' || (k === 'job' && [null, '20к2', '18', '24'].includes(v)))
    ) {
      if (flags.includes(k)) g[k] = v
      if (k === 'speakerOn') setSpeaker(!!v)
      else if (switches.includes(k) && (k !== 'locked152' || player.role === 0)) h[k] = v
    }
    if (
      type === 'member' &&
      Number.isInteger(i) &&
      i >= 0 &&
      i < 6 &&
      number &&
      ['xp', 'tilt', 'food', 'lastActivity', 'noodles'].includes(k)
    ) {
      const m = g.members[i]
      m[k] = bounded((m[k] || 0) + v, ['food', 'tilt'].includes(k) ? 100 : 1e6)
    }
    if (type === 'stats' && typeof k === 'string' && number && Object.hasOwn(g.stats, k)) g.stats[k] += v
    if (type === 'lastDay' && ['search', 'supply', 'lyuba'].includes(k)) g.lastDay[k] = g.day
    if (type === 'cool' && number && ['cheer', 'granny'].includes(k)) g.cool[k] = v
    if (type === 'secrets' && ['raid', 'fire', 'cat'].includes(k)) g.secrets[k] = true
    if (type === 'diary' && Number.isInteger(k) && notes[k] && !g.diary.includes(k)) g.diary.push(k)
    if (
      type === 'awards' &&
      typeof k === 'string' &&
      /^[А-Яа-яЁё0-9 -]{1,50}$/.test(k) &&
      !g.awards.includes(k)
    )
      g.awards.push(k)
    if (type === 'resolve' && g.event?.type === k) g.event = null
    if (type === 'party' && g.day === 99)
      g.event = { type: 'police', left: 60, title: 'Полиция', goal: 'Убери хлам и спрячь всех' }
    if (
      lists.includes(k) &&
      typeof v === 'string' &&
      (Object.hasOwn(catalog, v) || ['key152', 'speaker', 'box'].includes(v))
    ) {
      const list = k === 'fridge' ? fridge : hiddenGoods
      if (type === 'store' && list.length < 300) list.push(v)
      if (type === 'take' && list.includes(v)) list.splice(list.indexOf(v), 1)
    }
    if (type === 'order') {
      if (room.host && order?.shop === WB && !order.time) {
        const pos = room.poses.get(player.id)
        if (!pos || !atPickup(pos, mapBuildings)) continue
      }
      if (v === null && order?.time === 0) {
        restoreOrder(null)
        if (sheet === 'collect') closeSheet()
      } else if (
        v &&
        Array.isArray(v.food) &&
        v.food.length <= 10 &&
        v.food.every((id) => Object.hasOwn(catalog, id) && catalog[id].shop === v.shop) &&
        Number.isFinite(v.time) &&
        Number.isInteger(v.shop) &&
        v.shop >= 0 &&
        v.shop <= 4
      ) {
        if (!order && player.role === 0)
          restoreOrder({ ...v, time: v.shop === WB ? shippingTime : bounded(v.time, 12) })
        else if (order) {
          order.quiet = !!v.quiet
          if (!order.time) {
            order.food = v.food.slice()
            order.lifted = !!v.lifted
          }
        }
      }
    }
    if (
      type === 'initial' &&
      [145, 152].includes(k) &&
      !targets.has(k) &&
      typeof v === 'string' &&
      /^[01]{1,512}$/.test(v)
    )
      setFlat(k, v)
    if (type === 'leaf' && Number.isInteger(i) && i >= 0 && ['0', '1'].includes(v)) {
      if (k === 'entry') changeEntry(i, v === '1')
      else if ([145, 152].includes(k)) {
        const bits = targets.get(k)
        if (bits && i < bits.length) setFlat(k, bits.slice(0, i) + v + bits.slice(i + 1))
      }
    }
    if (type === 'lift' && Number.isInteger(k) && k >= 0 && k < 4 && Number.isInteger(v) && v > 0 && v <= 9) {
      const c = cars[k]
      if (c.mode === 'idle')
        Object.assign(c, {
          target: v,
          start: c.h,
          t: 0,
          rider: !!i,
          mode: c.h === (v - 1) * 3 ? 'opening' : 'closing',
        })
    }
    if (type === 'kick' && room.host && g.pitch) {
      const q = room.poses.get(player.id)
      if (q?.zone === 'street') kickBall(g.pitch, q.x - stadiumPoint[0], q.z - stadiumPoint[1], q.yaw, true)
    }
    if (type === 'failed' && player.role === 0 && g.event?.type === 'neighbor')
      finish('Сосед позвонил родителям.')
  }
}
function send(patch) {
  if (patch.length) pending.push({ seq: ++seq, patch })
  sendHost({ type: 'move', pose: pose(), seq, patch })
}
export function callLift(index, target, rider) {
  send([['lift', index, target, rider]])
}
export function requestKick() {
  send([['kick']])
}
export function failedTask() {
  send([['failed']])
}
function flush(force = true) {
  if (!g.active) return
  const next = baseline()
  const patch = diff(base, next)
  base = next
  if (force || patch.length) send(patch)
}
function receive(data, ack) {
  if (!g.active) return
  flush(false)
  const { campaign, world: w } = data
  if (campaign.day > g.day) g.phone = Math.min(100, g.phone + 50)
  for (const [k, v] of Object.entries(campaign)) if (!local.has(k)) g[k] = v
  for (const key of switches) if (key !== 'speakerOn') h[key] = w[key]
  h.balance = w.balance
  setSpeaker(w.speakerOn)
  for (const n of [145, 152]) if (w.flats[n]) setFlat(n, w.flats[n])
  for (let i = 0; i < w.entry.length; i++) changeEntry(i, w.entry[i] === '1')
  for (const [dest, source] of [
    [fridge, w.fridge],
    [hiddenGoods, w.hiddenGoods],
  ])
    if (!same(dest, source)) dest.splice(0, dest.length, ...source)
  if (w.order?.time === 0 && order?.time !== 0) {
    const wb = w.order.shop === WB
    const text = wb ? pickupNotice : w.order.rope ? 'Заказ на балконе №152' : 'Заказ у входной двери №152'
    messages.push([wb ? 'Wildberries' : 'Курьер', text, 1])
    say(text)
  }
  if (!w.order && sheet === 'collect') closeSheet()
  restoreOrder(w.order)
  if (data.walk !== undefined && homes.has(145)) homes.get(145).walk = data.walk
  data.cars.forEach((c, i) => Object.assign(cars[i], c))
  if (riding() && ['opening', 'idle'].includes(cars[p.entrance].mode))
    p.floor = p.landing = cars[p.entrance].target
  pending = pending.filter((change) => change.seq > ack)
  for (const change of pending) apply(mine(), change.patch)
  base = baseline()
  if (data.ending)
    finish(
      ['Легенды Звёздной', 'Тихие выжившие'].includes(data.ending) ? '' : 'Команда не выдержала испытание.',
    )
}
export function syncHandlers(onFinish) {
  finish = onFinish
  return {
    pose,
    validPose,
    snapshot,
    flush,
    apply,
    receive,
    speed: syncSpeed,
    reset() {
      accelerating = false
      targets.clear()
      pending = []
      seq = 0
      base = baseline()
    },
    chat(player, text) {
      messages.push([player.id === room.me ? 'Вы' : player.name, text, 0])
    },
    left(player) {
      g.selected = room.players.map((p) => p.role)
      g.fast = false
      room.players.forEach((p) => (p.vote = false))
      say(player.name + ' вышел из игры')
    },
  }
}
