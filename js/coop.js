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
  relayTimer,
  reconnectTimer,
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
// Keep PeerJS's public relays when overriding its default RTCConfiguration.
// Metered documents a separate public TURN REST auth endpoint for Open Relay:
// https://www.metered.ca/tools/openrelay/ (Static Auth). No account keys here.
async function rtcConfig() {
  const iceServers = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
    {
      urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'],
      username: 'peerjs',
      credential: 'peerjsp',
    },
  ]
  if (crypto.subtle) {
    const encode = (s) => new TextEncoder().encode(s)
    const key = await crypto.subtle.importKey(
      'raw',
      encode('openrelayprojectsecret'),
      { name: 'HMAC', hash: 'SHA-1' },
      false,
      ['sign'],
    )
    const username = Math.floor(Date.now() / 1000 + 86400) + ':ne-topay'
    const signature = await crypto.subtle.sign('HMAC', key, encode(username))
    iceServers.push({
      urls: [
        'turn:staticauth.openrelay.metered.ca:80?transport=udp',
        'turn:staticauth.openrelay.metered.ca:443?transport=udp',
        'turn:staticauth.openrelay.metered.ca:80?transport=tcp',
        'turn:staticauth.openrelay.metered.ca:443?transport=tcp',
        'turns:staticauth.openrelay.metered.ca:443?transport=tcp',
      ],
      username,
      credential: btoa(String.fromCharCode(...new Uint8Array(signature))),
    })
  }
  return { iceServers, iceTransportPolicy: 'all', sdpSemantics: 'unified-plan' }
}

function script(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script')
    const timeout = setTimeout(() => s.onerror(), 5000)
    s.integrity = 'sha384-x0YgkOr/3UOZP2CRDxGW9e0Q+2Qjyr3uJrm4xU32Y7ZCNAo7Cc7bjhrZMi/dwczu'
    s.crossOrigin = 'anonymous'
    s.onload = () => {
      clearTimeout(timeout)
      if (window.Peer) resolve()
      else reject()
    }
    s.onerror = () => {
      clearTimeout(timeout)
      s.remove()
      reject()
    }
    s.src = src
    document.head.append(s)
  })
}
function load() {
  if (window.Peer) return Promise.resolve()
  loading ??= script(new URL('./lib/peerjs.min.js', import.meta.url))
    .catch(() => script('https://unpkg.com/peerjs@1.5.5/dist/peerjs.min.js'))
    .finally(() => {
      loading = null
    })
  return loading
}
function stopAttempt() {
  epoch++
  clearTimeout(timer)
  clearTimeout(relayTimer)
  clearTimeout(reconnectTimer)
  links.clear()
  peer?.destroy()
  peer = null
}
function connected() {
  clearTimeout(timer)
  clearTimeout(relayTimer)
  callbacks.status?.('Подключено!')
}
// Candidate gathering alone does not mean WebRTC actually chose a relay.
async function reportRoute(c) {
  try {
    const stats = await c.peerConnection?.getStats()
    if (!stats || links.get(c.peer) !== c || room.live) return
    let pair
    stats.forEach((s) => {
      if (s.type === 'transport' && s.selectedCandidatePairId) pair = stats.get(s.selectedCandidatePairId)
      if (!pair && s.type === 'candidate-pair' && s.nominated && s.state === 'succeeded') pair = s
    })
    if (
      pair &&
      [pair.localCandidateId, pair.remoteCandidateId].some((id) => stats.get(id)?.candidateType === 'relay')
    )
      callbacks.status?.('Подключено! Ретрансляция через TURN.')
  } catch {
    /* Statistics are optional on older mobile browsers. */
  }
}
export function leave() {
  stopAttempt()
  clearInterval(heartbeat)
  room.live = false
  room.poses.clear()
  room.players = []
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
    const joining = !room.players.length
    room.players = d.players
    room.bots = d.bots
    room.pace = d.pace
    if (d.type === 'start') begin()
    else {
      callbacks.paint()
      if (joining) {
        connected()
        reportRoute(links.get(prefix + room.code))
      }
    }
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
function channel(c, name, retry) {
  const current = epoch
  if (links.size >= 12 || links.has(c.peer) || (!room.host && c.peer !== prefix + room.code)) {
    c.close()
    return
  }
  links.set(c.peer, c)
  c.on('open', () => {
    if (current === epoch && !room.host) send(c, { type: 'join', name })
  })
  c.on('data', (d) => {
    if (current !== epoch || links.get(c.peer) !== c || !d || typeof d !== 'object') return
    if (room.host) fromGuest(c, d)
    else fromHost(d)
  })
  const drop = () => {
    if (current !== epoch || !links.delete(c.peer)) return
    if (!room.host)
      return room.players.length ? fail('Связь с хозяином потеряна') : retry('Канал WebRTC закрылся.')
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
  if (code && !/^[A-Z0-9]{5}$/.test(code)) return fail('Неверный код. Введи 5 латинских букв или цифр.')
  handlers.status?.('Подключение к серверу…')
  let config
  try {
    ;[, config] = await Promise.all([load(), rtcConfig()])
  } catch {
    if (current === epoch) fail('Не удалось загрузить PeerJS или настроить WebRTC. Одиночная игра доступна.')
    return
  }
  if (current !== epoch) return
  function attempt(n) {
    const token = epoch
    const active = () => token === epoch
    const label = ' · попытка ' + n + ' из 3'
    function retry(reason) {
      if (!active() || room.players.length) return
      if (n === 3) return fail(reason + ' Исчерпаны 3 попытки.')
      stopAttempt()
      const next = epoch
      handlers.status?.(reason + ' Повторяем подключение…')
      timer = setTimeout(() => {
        if (next === epoch) attempt(n + 1)
      }, 500 * n)
    }
    handlers.status?.('Подключение к серверу…' + label)
    timer = setTimeout(() => retry('Сервер PeerJS не ответил за 10 секунд.'), 10000)
    try {
      // Fresh guest ID prevents a stale channel from taking the next attempt's seat.
      const id = room.host ? prefix + room.code : crypto.randomUUID?.()
      const client = (peer = new window.Peer(id, { config }))
      let reconnects = 0
      client.on('open', (id) => {
        if (!active()) return
        clearTimeout(reconnectTimer)
        reconnects = 0
        if (room.players.length) {
          if (!room.live) handlers.status?.('Связь с сервером восстановлена.')
          return
        }
        clearTimeout(timer)
        room.me = id
        if (room.host) {
          seat(id, name)
          connected()
          return
        }
        handlers.status?.('Поиск хоста…' + label)
        timer = setTimeout(() => retry('Хост не ответил за 10 секунд.'), 10000)
        relayTimer = setTimeout(() => handlers.status?.('Проверка подключения через TURN…' + label), 4000)
        try {
          const c = client.connect(prefix + code, { reliable: true, serialization: 'json' })
          if (!c) return retry('Не удалось создать канал WebRTC.')
          channel(c, name, retry)
        } catch {
          retry('Ошибка создания канала WebRTC.')
        }
      })
      client.on('connection', (c) => {
        if (room.host && active()) channel(c)
        else c.close()
      })
      client.on('disconnected', () => {
        if (!active() || room.live) return
        if (!room.players.length) return retry('Потеряна связь с PeerJS.')
        if (!room.host) return
        if (++reconnects > 2) return handlers.status?.('Сервер недоступен. Новые игроки не смогут войти.')
        handlers.status?.('Восстанавливаем связь с сервером…')
        reconnectTimer = setTimeout(() => {
          if (active() && client.disconnected && !client.destroyed && !room.live) client.reconnect()
        }, 1000 * reconnects)
      })
      client.on('error', (e) => {
        if (!active() || room.live || room.players.length) return
        if (e.type === 'peer-unavailable')
          return fail('Комната ' + code + ' не найдена. Проверь код и убедись, что хост в лобби.')
        if (e.type === 'unavailable-id') return fail('Код комнаты уже занят. Создай комнату ещё раз.')
        if (e.type === 'browser-incompatible') return fail('Этот браузер не поддерживает WebRTC.')
        retry(e.type === 'webrtc' ? 'Ошибка WebRTC.' : 'Не удалось подключиться к серверу PeerJS.')
      })
    } catch {
      retry('Не удалось запустить PeerJS.')
    }
  }
  attempt(1)
}
