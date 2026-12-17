// One reliable data channel per guest. Only the host assigns seats and relays packets.
export const room = { host: false, live: false, players: [], bots: true, pace: 1, poses: new Map() }
export const mine = () => room.players.find((p) => p.id === room.me)
export const occupied = (i) => room.players.some((p) => p.role === i)
export const participating = (i) => !room.live || room.bots || occupied(i)
export const votes = () => room.players.filter((p) => p.vote).length
const prefix = 'ne-topay-v1-'
const links = new Map()
let peer,
  callbacks,
  timer,
  heartbeat,
  epoch = 0,
  loading
const clean = (v, n) =>
  typeof v === 'string'
    ? v
        .replace(/[\x00-\x1f<>\u202a-\u202e]/g, '')
        .trim()
        .slice(0, n)
    : ''
function load() {
  if (window.Peer) return Promise.resolve()
  if (!loading)
    loading = new Promise((resolve, reject) => {
      const s = document.createElement('script')
      s.src = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js'
      s.integrity = 'sha384-x0YgkOr/3UOZP2CRDxGW9e0Q+2Qjyr3uJrm4xU32Y7ZCNAo7Cc7bjhrZMi/dwczu'
      s.crossOrigin = 'anonymous'
      s.onload = resolve
      s.onerror = () => {
        loading = null
        reject()
      }
      document.head.append(s)
    })
  return loading
}
export function leave() {
  epoch++
  clearTimeout(timer)
  clearInterval(heartbeat)
  room.live = false
  room.poses.clear()
  room.players = []
  links.clear()
  peer?.destroy()
  peer = null
}
function fail(reason) {
  const live = room.live
  leave()
  callbacks.error(reason, live)
}
function send(c, data) {
  if (c?.open) c.send(data)
}
export function sendHost(data) {
  send(links.get(prefix + room.code), data)
}
function broadcast(data) {
  for (const c of links.values()) if (known(c)) send(c, data)
}
const known = (c) => room.players.find((p) => p.id === c.peer)
function publish(type = 'lobby') {
  broadcast({ type, players: room.players, bots: room.bots, pace: room.pace })
  if (!room.live) callbacks.paint()
}
function seat(id, name) {
  room.players.push({
    id,
    name: clean(name, 16) || 'Сосед',
    role: [0, 1, 2, 3, 4, 5].find((i) => !occupied(i)),
    ready: false,
    vote: false,
  })
  publish()
}
function change(player, { role, ready }) {
  if (role === null || (Number.isInteger(role) && role >= 0 && role < 6 && !occupied(role))) {
    player.role = role
    player.ready = false
  }
  if (typeof ready === 'boolean') player.ready = ready && player.role !== null
  publish()
}
export function pick(data) {
  if (room.live || !mine()) return
  if (room.host) change(mine(), data)
  else sendHost({ type: 'pick', ...data })
}
export function options(bots, pace) {
  if (!room.host || room.live) return
  room.bots = bots
  room.pace = pace
  publish()
}
export function canStart() {
  return room.host && room.players.length > 0 && room.players.every((p) => p.ready && p.role !== null)
}
export function startRoom() {
  if (canStart() && !room.live) {
    publish('start')
    begin()
  }
}
function begin() {
  room.live = true
  callbacks.start()
  heartbeat = setInterval(() => {
    if (room.host) {
      room.poses.set(room.me, callbacks.pose())
      const state = callbacks.snapshot()
      const poses = Array.from(room.poses)
      for (const c of links.values())
        if (known(c) && c.open && c.dataChannel.bufferedAmount < 65536)
          send(c, { type: 'world', state, poses, ack: c.ack || 0, players: room.players })
    } else callbacks.flush()
  }, 60)
}
export function vote() {
  const active = !mine().vote
  if (room.host) {
    mine().vote = active
    callbacks.speed()
  } else sendHost({ type: 'vote', active })
}
function relay(p, msg) {
  const text = clean(msg, 120)
  if (!text) return
  callbacks.chat(p, text)
  broadcast({ type: 'chat', id: p.id, text })
}
export function post(text) {
  if (!room.live) return
  if (room.host) relay(mine(), text)
  else sendHost({ type: 'chat', text })
}
function fromGuest(c, d) {
  const p = known(c)
  if (!p) {
    if (d.type !== 'join') return
    if (room.live || room.players.length >= 6) {
      send(c, { type: 'refuse', started: room.live })
      setTimeout(() => c.close(), 500)
      return
    }
    seat(c.peer, d.name)
    return
  }
  if (!room.live) {
    if (d.type === 'pick') change(p, d)
    return
  }
  if (d.type === 'chat') relay(p, d.text)
  if (d.type === 'vote') {
    p.vote = d.active === true
    callbacks.speed()
  }
  if (d.type === 'move' && callbacks.validPose(d.pose) && validData(d)) {
    room.poses.set(p.id, d.pose)
    if (Number.isSafeInteger(d.seq) && d.seq > (c.ack || 0)) {
      callbacks.apply(p, d.patch)
      c.ack = d.seq
    }
  }
}
// The host sends plain data. Do not forward markup or object prototype keys
// into campaign panels or persisted checkpoints.
function validData(d) {
  const json = JSON.stringify(d)
  return json.length <= 64000 && !/<|"(?:__proto__|constructor|prototype)"\s*:/.test(json)
}
function fromHost(d) {
  if (!validData(d)) return
  if (['world', 'start', 'lobby'].includes(d.type)) {
    const seats = d.players
    if (!Array.isArray(seats)) return
    const assigned = seats.filter((p) => p?.role !== null)
    if (
      (d.type !== 'lobby' && assigned.length !== seats.length) ||
      seats.length > 6 ||
      !seats.some((p) => p?.id === room.me) ||
      !seats.every(
        (p) =>
          p &&
          typeof p.name === 'string' &&
          (p.role === null || (Number.isInteger(p.role) && p.role >= 0 && p.role < 6)),
      ) ||
      new Set(assigned.map((p) => p.role)).size !== assigned.length
    )
      return
  }
  if (d.type === 'refuse') return fail(d.started ? 'Игра уже началась' : 'Все шесть мест заняты')
  if (!room.live && ['lobby', 'start'].includes(d.type)) {
    clearTimeout(timer)
    room.players = d.players
    room.bots = d.bots
    room.pace = d.pace
    if (d.type === 'start') begin()
    else callbacks.paint()
  } else if (room.live && d.type === 'world') {
    if (
      !Array.isArray(d.poses) ||
      !d.state ||
      !Array.isArray(d.state.cars) ||
      !d.state.campaign ||
      !d.state.world
    )
      return
    room.players = d.players
    room.poses = new Map(d.poses.filter((pair) => Array.isArray(pair) && callbacks.validPose(pair[1])))
    callbacks.receive(d.state, d.ack)
  } else if (room.live && d.type === 'chat') {
    const player = room.players.find((p) => p.id === d.id)
    if (player) callbacks.chat(player, clean(d.text, 120))
  }
}
function channel(c, name) {
  const current = epoch
  if (links.size >= 12 || links.has(c.peer) || (!room.host && c.peer !== prefix + room.code)) {
    c.close()
    return
  }
  links.set(c.peer, c)
  c.on('open', () => {
    if (!room.host) send(c, { type: 'join', name })
  })
  c.on('data', (d) => {
    if (current !== epoch || links.get(c.peer) !== c || !d || typeof d !== 'object') return
    if (room.host) fromGuest(c, d)
    else fromHost(d)
  })
  const drop = () => {
    if (current !== epoch || !links.delete(c.peer)) return
    if (!room.host) return fail('Связь с хозяином потеряна')
    const old = known(c)
    if (!old) return
    room.players = room.players.filter((p) => p !== old)
    room.poses.delete(c.peer)
    if (room.live) callbacks.left(old)
    else publish()
  }
  c.on('close', drop)
  c.on('error', drop)
}
export async function connect(code, name, handlers) {
  leave()
  callbacks = handlers
  const current = epoch
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  room.host = !code
  room.code = code || Array.from(crypto.getRandomValues(new Uint8Array(5)), (x) => alphabet[x % 32]).join('')
  room.bots = true
  room.pace = 1
  timer = setTimeout(() => fail('Нет ответа. Проверьте код и подключение к сети.'), 18000)
  try {
    await load()
    if (current !== epoch) return
    peer = new window.Peer(code ? undefined : prefix + room.code)
    peer.on('open', (id) => {
      if (current !== epoch || room.players.length) return
      room.me = id
      if (room.host) {
        clearTimeout(timer)
        seat(id, name)
      } else channel(peer.connect(prefix + code, { reliable: true, serialization: 'json' }), name)
    })
    peer.on('connection', (c) => {
      if (room.host && current === epoch) channel(c)
      else c.close()
    })
    peer.on('error', (e) => {
      if (current !== epoch || room.live || room.players.length) return
      fail(
        e.type === 'peer-unavailable'
          ? 'Комната не найдена. Проверьте код.'
          : 'Не удалось подключиться к PeerJS. Попробуйте ещё раз.',
      )
    })
  } catch {
    if (current === epoch) fail('Нет связи с PeerJS. Одиночная игра доступна.')
  }
}
