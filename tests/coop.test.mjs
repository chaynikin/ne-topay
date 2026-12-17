import { test } from 'node:test'
import { EventEmitter } from 'node:events'
import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'

// In-memory topic broker for deterministic delivery, duplicate and will tests.
function broker(t, failures = 0) {
  const sockets = [],
    messages = []
  globalThis.window = {
    mqtt: {
      connect(url, options) {
        const c = new EventEmitter()
        const fail = sockets.length < failures
        sockets.push(c)
        Object.assign(c, {
          url,
          options,
          connected: !fail,
          subscribe(paths, opts, done) {
            c.paths = paths
            queueMicrotask(() => done(null, []))
          },
          publish(path, text, opts) {
            messages.push({ path, opts, data: JSON.parse(text).data })
            for (const dst of sockets)
              if (
                dst.connected &&
                dst.url === url &&
                dst.paths?.some((p) => p === path || (p.endsWith('+') && path.startsWith(p.slice(0, -1))))
              )
                queueMicrotask(() => dst.emit('message', path, Buffer.from(text), opts))
          },
          end() {
            c.connected = false
            c.emit('close')
          },
          crash() {
            const w = options.will
            c.end()
            c.publish(w.topic, w.payload, w)
          },
        })
        queueMicrotask(() => c.emit(fail ? 'error' : 'connect'))
        return c
      },
    },
  }
  t.after(() => delete globalThis.window)
  return { sockets, messages }
}
test('six seats, exclusive roles, ready barrier, chat, snapshots and disconnect', async (t) => {
  const { sockets, messages: packets } = broker(t)
  const all = [],
    errors = [],
    messages = [],
    world = []
  t.after(() => {
    for (const c of all) c.leave()
    delete globalThis.window
  })
  for (let i = 0; i < 7; i++) {
    const c = await import('../js/coop.js?seat=' + i)
    all.push(c)
    await c.connect(i ? all[0].room.code : '', 'Гость ' + i, {
      paint() {},
      error: (reason) => errors.push(reason),
      left() {},
      start() {},
      speed() {},
      pose: () => ({ x: i }),
      snapshot: () => ({
        campaign: { day: 17, members: Array(6).fill({}) },
        cars: Array(4).fill({}),
        world: { entry: '', flats: {}, fridge: [], hiddenGoods: [] },
      }),
      validPose: () => true,
      receive: (state) => {
        world[i] = state.campaign.day
      },
      chat: (p, text) => messages.push([p.role, text]),
      flush: () => c.sendHost({ type: 'move', pose: { x: i }, seq: 0 }),
    })
    await wait(i === 0 ? 720 : 0)
  }
  const [host, friend] = all
  assert.match(host.room.code, /^[A-Z0-9]{5}$/)
  assert.equal(errors.length, 1)
  assert.match(errors[0], /заняты/)
  friend.pick({ role: 0 })
  await wait(0)
  assert.deepEqual(
    host.room.players.map((p) => p.role),
    [0, 1, 2, 3, 4, 5],
  )
  host.startRoom()
  assert.equal(host.room.live, false)
  // Two players can release their roles and swap even in a full lobby.
  host.pick({ role: null })
  friend.pick({ role: null })
  await wait(0)
  friend.pick({ ready: true })
  await wait(0)
  assert.equal(friend.mine().ready, false)
  assert.equal(friend.room.players[0].role, null)
  host.pick({ role: 1 })
  friend.pick({ role: 0 })
  await wait(0)
  assert.equal(friend.mine().role, 0)
  assert.equal(host.mine().role, 1)
  for (const c of all.slice(0, 6)) c.pick({ ready: true })
  await wait(0)
  host.startRoom()
  await wait(0)
  assert.ok(friend.room.live)
  assert.ok(friend.canControl(0))
  assert.ok(!friend.canControl(1))
  assert.ok(host.canControl(1))
  assert.ok(!host.canControl(0))
  friend.post('Тише!')
  friend.vote()
  await wait(0)
  assert.equal(host.votes(), 1)
  assert.deepEqual(messages, Array(6).fill([0, 'Тише!']))
  await wait(140)
  assert.equal(host.room.poses.size, 6)
  assert.deepEqual(world.slice(1), Array(5).fill(17))
  assert.ok(packets.some((p) => p.path.endsWith('/state') && p.opts.qos === 0))
  friend.leave()
  await wait(0)
  assert.equal(host.room.players.length, 5)
  assert.equal(host.votes(), 0)
})

test('fallback from 443 to EMQX and HiveMQ, routing by code, Last Will and reconnect', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { sockets } = broker(t, 2)
  const host = await import('../js/coop.js?fallback'),
    guest = await import('../js/coop.js?guest')
  t.after(() => {
    host.leave()
    guest.leave()
  })
  const handlers = { paint() {}, error: assert.fail }
  await host.connect('', 'host', handlers)
  await wait(0)
  t.mock.timers.tick(651)
  assert.equal(new URL(sockets[0].url).host, 'public.cloud.shiftr.io')
  assert.equal(new URL(sockets[1].url).port, '8084')
  assert.equal(new URL(sockets[2].url).hostname, 'broker.hivemq.com')
  await guest.connect(host.room.code, 'guest', handlers)
  await wait(0)
  assert.equal(sockets[3].url, sockets[2].url)
  assert.equal(host.room.players.length, 2)
  sockets[3].crash()
  await wait(0)
  t.mock.timers.tick(800)
  await wait(0)
  t.mock.timers.tick(12001)
  assert.equal(sockets[4].options.clientId, sockets[3].options.clientId)
  assert.equal(host.room.players.length, 2)
  sockets[4].crash()
  guest.leave()
  await wait(0)
  t.mock.timers.tick(12001)
  assert.equal(host.room.players.length, 1)
})
