import { test } from 'node:test'
import { EventEmitter } from 'node:events'
import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'

// Deterministic substitute for signaling. Connections keep PeerJS's ordered
// JSON packet boundary, and every import has its own room and lifecycle.
const peers = new Map()
class Peer extends EventEmitter {
  constructor(id = crypto.randomUUID()) {
    super()
    this.id = id
    peers.set(id, this)
    queueMicrotask(() => this.emit('open', id))
  }
  connect(id) {
    const link = (owner, other) => {
      const c = new EventEmitter()
      Object.assign(c, { peer: other.id, open: true, dataChannel: { bufferedAmount: 0 } })
      c.send = (data) => {
        const wire = JSON.stringify(data)
        queueMicrotask(() => c.opposite.emit('data', JSON.parse(wire)))
      }
      c.close = () => {
        if (!c.open) return
        c.open = c.opposite.open = false
        c.emit('close')
        c.opposite.emit('close')
      }
      owner.channels ??= []
      owner.channels.push(c)
      return c
    }
    const host = peers.get(id)
    const client = link(this, host),
      server = link(host, this)
    client.opposite = server
    server.opposite = client
    queueMicrotask(() => {
      host.emit('connection', server)
      server.emit('open')
      client.emit('open')
    })
    return client
  }
  destroy() {
    for (const c of this.channels || []) c.close()
    peers.delete(this.id)
  }
}
test('six seats, exclusive roles, ready barrier, chat, snapshots and disconnect', async (t) => {
  globalThis.window = { Peer }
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
      snapshot: () => ({ campaign: { day: 17 }, cars: [], world: {} }),
      validPose: () => true,
      receive: (state) => {
        world[i] = state.campaign.day
      },
      chat: (p, text) => messages.push([p.role, text]),
      flush: () => c.sendHost({ type: 'move', pose: { x: i }, seq: 0 }),
    })
    await wait(0)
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
  friend.post('Тише!')
  friend.vote()
  await wait(0)
  assert.equal(host.votes(), 1)
  assert.deepEqual(messages, Array(6).fill([0, 'Тише!']))
  await wait(140)
  assert.equal(host.room.poses.size, 6)
  assert.deepEqual(world.slice(1), Array(5).fill(17))
  friend.leave()
  assert.equal(host.room.players.length, 5)
  assert.equal(host.votes(), 0)
})
