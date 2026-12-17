// One MQTT publication per snapshot regardless of squad size. Only the host
// assigns characters, applies player edits and advances shared time.
export const room = { host: false, live: false, players: [], bots: true, pace: 1, poses: new Map() }
export const mine = () => room.players.find((p) => p.id === room.me)
// A network player keeps the role negotiated in the lobby throughout a run.
export const canControl = (role) => !room.live || mine()?.role === role
export const occupied = (i) => room.players.some((p) => p.role === i)
export const participating = (i) => !room.live || room.bots || occupied(i)
export const votes = () => room.players.filter((p) => p.vote).length

const brokers = [
  { name: 'EMQX', url: 'wss://broker.emqx.io:8084/mqtt' },
  { name: 'HiveMQ', url: 'wss://broker.hivemq.com:8884/mqtt' },
  {
    name: 'shiftr.io',
    url: 'wss://public.cloud.shiftr.io:443/',
    auth: { username: 'public', password: 'public' },
  },
]
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const random = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (x) => alphabet[x % 32]).join('')
const clean = (v, n) =>
  typeof v === 'string'
    ? v
        .replace(/[\x00-\x1f<>\u202a-\u202e]/g, '')
        .trim()
        .slice(0, n)
    : ''
const idOK = (v) => typeof v === 'string' && /^[A-Z2-9]{16}$/.test(v)
// Broker namespaces are independent. Encode the route in the first letter
// so manually typed codes and invitation links work identically.
function codeFor(index) {
  const letters = [...alphabet].filter((_, i) => i % brokers.length === index)
  return letters[crypto.getRandomValues(new Uint8Array(1))[0] % letters.length] + random(4)
}
let loading,
  client,
  callbacks,
  heartbeat,
  deadline,
  retryTimer,
  epoch = 0,
  hostId,
  root,
  nickname,
  online = false
let sequence = 0,
  frame = 0,
  lastResend = 0
const links = new Map(),
  unconfirmed = new Map(),
  departures = new Map(),
  seen = new Map()
function load() {
  if (window.mqtt?.connect) return Promise.resolve()
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = new URL('./lib/mqtt.min.js', import.meta.url)
    script.onload = () => (window.mqtt?.connect ? resolve() : reject())
    script.onerror = reject
    document.head.append(script)
  }).finally(() => {
    loading = null
  })
  return loading
}
// A deliberate tab close should not occupy a seat during the will grace period.
globalThis.addEventListener?.('pagehide', (event) => {
  if (!event.persisted && online) leave()
})
function topic(d, id = room.me) {
  if (d.type === 'world') return root + 'state'
  if (d.type === 'chat') return root + 'chat'
  if (d.type === 'move' && !d.patch?.length) return root + 'players/' + id
  return root + 'events'
}
function transmit(data, to) {
  if (!online || !client?.connected) return
  const path = topic(data)
  const frequent = path === root + 'state' || path.startsWith(root + 'players/')
  if (frequent && client.stream?.socket?.bufferedAmount > 65536) return
  const packet = JSON.stringify({ from: room.me, to, n: ++sequence, data })
  client.publish(path, packet, { qos: frequent ? 0 : 1, retain: false })
}
export function sendHost(data) {
  if (data.type === 'move' && data.patch?.length) unconfirmed.set(data.seq, data)
  transmit(data, hostId)
}
function stop(graceful = false) {
  epoch++
  clearTimeout(deadline)
  clearTimeout(retryTimer)
  const old = client
  client = null
  online = false
  if (graceful && old?.connected) {
    old.publish(root + 'events', JSON.stringify({ from: room.me, data: { type: 'leave' } }), { qos: 0 })
    old.end()
  } else old?.end(true)
}
export function leave() {
  stop(true)
  clearInterval(heartbeat)
  for (const timer of departures.values()) clearTimeout(timer)
  departures.clear()
  seen.clear()
  links.clear()
  unconfirmed.clear()
  room.live = false
  room.players = []
  room.poses.clear()
}
function fail(reason) {
  const live = room.live
  leave()
  callbacks.error(reason, live)
}

function publish(type = 'lobby') {
  transmit({ type, players: room.players, bots: room.bots, pace: room.pace })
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
  return (
    online && room.host && room.players.length > 0 && room.players.every((p) => p.ready && p.role !== null)
  )
}
export function startRoom() {
  if (canStart() && !room.live) {
    publish('start')
    begin()
  }
}
function begin() {
  if (room.live) return
  room.live = true
  callbacks.start()
  heartbeat = setInterval(() => {
    if (!online) return
    if (room.host) {
      if (!links.size) return
      room.poses.set(room.me, callbacks.pose())
      const ack = Object.fromEntries([...links].map(([id, c]) => [id, c.ack]))
      transmit({
        type: 'world',
        frame: ++frame,
        state: callbacks.snapshot(),
        poses: [...room.poses],
        ack,
        players: room.players,
      })
    } else {
      callbacks.flush()
      // A QoS 1 acknowledgement only confirms delivery to the broker. Keep
      // gameplay edits until the simulation has processed each sequence number.
      if (unconfirmed.size && performance.now() - lastResend > 1000) {
        for (const edit of unconfirmed.values()) transmit(edit, hostId)
        lastResend = performance.now()
      }
    }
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
  transmit({ type: 'chat', id: p.id, text })
}
export function post(text) {
  if (!room.live) return
  if (room.host) relay(mine(), text)
  else sendHost({ type: 'chat', text })
}
function drop(id) {
  clearTimeout(departures.get(id))
  departures.delete(id)
  if (!room.host) {
    if (id === hostId) fail('Хост покинул комнату.')
    return
  }
  const old = room.players.find((p) => p.id === id)
  if (!old || !links.delete(id)) return
  room.players = room.players.filter((p) => p !== old)
  room.poses.delete(id)
  for (const k of seen.keys()) if (k.startsWith(id)) seen.delete(k)
  if (room.live) callbacks.left(old)
  else publish()
}
function fromGuest(id, d) {
  const p = room.players.find((p) => p.id === id)
  if (d.type === 'occupied' && !room.players.length) {
    clearTimeout(deadline)
    const index = brokers.findIndex((b) => b.name === room.broker)
    stop()
    dial(index, 1)
    return
  }
  if (d.type === 'probe') {
    if (room.players.length || room.me < id) transmit({ type: 'occupied' }, id)
    return
  }
  if (d.type === 'join') {
    if (!room.players.length) return
    if (!p) {
      if (room.live || room.players.length >= 6) return transmit({ type: 'refuse', started: room.live }, id)
      links.set(id, { ack: 0 })
      seat(id, d.name)
    } else if (room.live)
      transmit({ type: 'start', players: room.players, bots: room.bots, pace: room.pace }, id)
    else publish()
    return
  }
  if (!p) return
  if (!room.live) {
    if (d.type === 'pick') change(p, d)
    return
  }
  if (d.type === 'chat') relay(p, d.text)
  if (d.type === 'vote') {
    p.vote = d.active === true
    callbacks.speed()
  }
  if (d.type === 'move' && callbacks.validPose(d.pose)) {
    room.poses.set(id, d.pose)
    const link = links.get(id)
    if (d.seq === link.ack + 1 && Array.isArray(d.patch) && d.patch.length) {
      callbacks.apply(p, d.patch)
      link.ack = d.seq
    }
  }
}
function roster(seats, lobby) {
  if (!Array.isArray(seats) || !seats.length || seats.length > 6 || !seats.some((p) => p?.id === room.me))
    return false
  const roles = new Set()
  for (const p of seats) {
    if (!idOK(p?.id) || typeof p.name !== 'string') return false
    if (lobby && p.role === null) continue
    if (!Number.isInteger(p.role) || p.role < 0 || p.role >= 6 || roles.has(p.role)) return false
    roles.add(p.role)
  }
  return true
}
function fromHost(id, d) {
  if ((hostId && hostId !== id) || (room.live && d.type === 'lobby')) return
  if (d.type === 'refuse' && !room.players.length)
    return fail(d.started ? 'Игра уже началась' : 'Все шесть мест заняты')
  if (d.type === 'chat' && room.live) {
    const player = room.players.find((p) => p.id === d.id)
    if (player) callbacks.chat(player, clean(d.text, 120))
    return
  }
  if (
    !['world', 'start', 'lobby'].includes(d.type) ||
    !roster(d.players, d.type === 'lobby') ||
    d.players[0].id !== id
  )
    return
  if (d.type === 'world') {
    if (!room.live || !Number.isSafeInteger(d.frame) || d.frame <= frame || !Array.isArray(d.poses)) return
    const s = d.state
    if (
      !s?.campaign ||
      !s.world ||
      !Array.isArray(s.cars) ||
      s.cars.length !== 4 ||
      !Array.isArray(s.campaign.members) ||
      s.campaign.members.length !== 6 ||
      !Array.isArray(s.world.fridge) ||
      !Array.isArray(s.world.hiddenGoods) ||
      !s.world.flats ||
      typeof s.world.entry !== 'string'
    )
      return
    frame = d.frame
    room.players = d.players
    room.poses = new Map(d.poses.filter((pair) => Array.isArray(pair) && callbacks.validPose(pair[1])))
    const ack = d.ack?.[room.me] || 0
    for (const n of unconfirmed.keys()) if (n <= ack) unconfirmed.delete(n)
    callbacks.receive(s, ack)
    return
  }
  clearTimeout(deadline)
  hostId = id
  room.players = d.players
  room.bots = !!d.bots
  room.pace = d.pace === 2 ? 2 : 1
  if (d.type === 'start') begin()
  else if (!room.live) callbacks.paint()
}
function message(path, bytes, packet) {
  if (packet?.retain || bytes.length > 100000) return
  let parsed
  try {
    const text = bytes.toString()
    parsed = JSON.parse(text)
    if (/<|"(?:__proto__|constructor|prototype)"\s*:/.test(JSON.stringify(parsed))) return
  } catch {
    return
  }
  const { from, to, n, data: d } = parsed || {}
  if (!idOK(from) || from === room.me || (to && to !== room.me) || !d || path !== topic(d, from)) return
  const known = room.host ? links.has(from) : from === hostId
  if (d.type === 'offline' || d.type === 'leave') {
    if (!known) return
    if (d.type === 'leave') return drop(from)
    if (!departures.has(from))
      departures.set(
        from,
        setTimeout(() => drop(from), 12000),
      )
    return
  }
  if (!Number.isSafeInteger(n)) return
  if (known) {
    clearTimeout(departures.get(from))
    departures.delete(from)
    const key = from + path
    if (n <= (seen.get(key) || 0)) return
    seen.set(key, n)
  }
  if (room.host) fromGuest(from, d)
  else fromHost(from, d)
}
function dial(index, remaining, retries = 0) {
  const broker = brokers[index]
  room.broker = broker.name
  if (!room.players.length && room.host) room.code = codeFor(index)
  root = 'ne-topay-zvezdnaya/rooms/' + room.code + '/'
  const token = ++epoch
  const current = () => epoch === token
  const status = (text) => callbacks.status?.(text + ' · ' + broker.name)
  status(retries ? 'Восстанавливаем связь…' : 'Подключение к ретранслятору…')
  function lost() {
    if (!current()) return
    stop()
    const stopped = epoch
    // Never split an established room across unrelated brokers.
    if (!room.players.length && remaining > 1) return dial((index + 1) % brokers.length, remaining - 1)
    if (retries >= 2)
      return fail(
        'Нет связи с ретранслятором ' + broker.name + '. Проверь интернет или создай новую комнату.',
      )
    retryTimer = setTimeout(
      () => {
        if (epoch === stopped) dial(index, 1, retries + 1)
      },
      750 * (retries + 1),
    )
  }
  deadline = setTimeout(lost, 7000)
  try {
    const socket = window.mqtt.connect(broker.url, {
      ...broker.auth,
      clientId: 'nt-' + room.me,
      protocolVersion: 4,
      clean: true,
      connectTimeout: 6000,
      reconnectPeriod: 0,
      keepalive: 10,
      queueQoSZero: false,
      will: {
        topic: root + 'events',
        payload: JSON.stringify({ from: room.me, data: { type: 'offline' } }),
        qos: 1,
        retain: false,
      },
    })
    client = socket
    socket.on('error', lost)
    socket.on('close', lost)
    socket.on('message', (path, bytes, packet) => {
      if (!current() || !online) return
      message(path, bytes, packet)
    })
    socket.on('connect', () => {
      if (!current()) return
      const topics = ['events', 'chat', room.host ? 'players/+' : 'state'].map((p) => root + p)
      socket.subscribe(topics, { qos: 1 }, (err, granted) => {
        if (!current()) return
        if (err || granted?.some((g) => g.qos === 128)) return lost()
        online = true
        clearTimeout(deadline)
        if (room.host) {
          if (room.players.length) {
            if (room.live)
              transmit({ type: 'start', players: room.players, bots: room.bots, pace: room.pace })
            else publish()
            return
          }
          // Check the randomly generated namespace before showing its invite link.
          transmit({ type: 'probe' })
          deadline = setTimeout(() => {
            if (current()) seat(room.me, nickname)
          }, 650)
        } else {
          status('Поиск комнаты ' + room.code + '…')
          transmit({ type: 'join', name: nickname }, hostId)
          deadline = setTimeout(() => {
            if (!current()) return
            if (room.players.length) return lost()
            fail('Комната ' + room.code + ' не найдена. Проверь код и подключение хоста.')
          }, 7000)
        }
      })
    })
  } catch {
    lost()
  }
}
export async function connect(code, name, handlers, prefer443 = true) {
  leave()
  callbacks = handlers
  const token = epoch
  if (code && !/^[A-Z0-9]{5}$/.test(code)) return fail('Введи 5 латинских букв или цифр.')
  room.host = !code
  room.code = code
  room.me = random(16)
  nickname = clean(name, 16) || 'Сосед'
  hostId = null
  frame = sequence = lastResend = 0
  room.bots = true
  room.pace = 1
  handlers.status?.('Подключение к ретранслятору…')
  try {
    await load()
  } catch {
    if (epoch === token) fail('Не удалось загрузить MQTT. Одиночная игра доступна.')
    return
  }
  if (epoch !== token) return
  const index = code ? alphabet.indexOf(code[0]) % brokers.length : prefer443 ? 2 : 0
  if (index < 0) return fail('Неверный код комнаты.')
  dial(index, code ? 1 : brokers.length)
}
