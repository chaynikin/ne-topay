import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { connect, leave, room } from '../js/coop.js'

async function setup(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const peers = [],
    errors = [],
    statuses = []
  class Signal extends EventEmitter {
    constructor(id, { config }) {
      super()
      this.config = config
      this.id = id
      peers.push(this)
    }
    connect(id, options) {
      assert.equal(id, 'ne-topay-v1-AB234')
      assert.equal(options.reliable, true)
      this.link = Object.assign(new EventEmitter(), { peer: id, send() {}, open: true })
      return this.link
    }
    destroy() {
      this.destroyed = true
    }
  }
  globalThis.window = { Peer: Signal }
  t.after(() => {
    leave()
    delete globalThis.window
  })
  await connect('AB234', 'Guest', {
    status: (s) => statuses.push(s),
    error: (s) => errors.push(s),
    paint() {},
  })
  return { peers, errors, statuses }
}

test('ICE keeps direct candidates and includes TURN over UDP, TCP and TLS', async (t) => {
  const { peers } = await setup(t)
  const { iceTransportPolicy, sdpSemantics, iceServers } = peers[0].config
  assert.equal(iceTransportPolicy, 'all')
  assert.equal(sdpSemantics, 'unified-plan')
  const urls = iceServers.flatMap((s) => s.urls)
  for (const part of [
    'stun.l.google.com',
    'stun.cloudflare.com',
    ':3478',
    ':80?transport=udp',
    ':443?transport=tcp',
    'turns:',
  ])
    assert.ok(urls.some((u) => u.includes(part)))
  for (const server of iceServers.filter((s) => Array.isArray(s.urls)))
    assert.ok(server.username && server.credential)
})

test('10 second timeout, two fresh attempts, no fourth connection or stale callbacks', async (t) => {
  const { peers, errors } = await setup(t)
  for (let i = 0; i < 3; i++) {
    const p = peers[i]
    p.emit('open', p.id)
    t.mock.timers.tick(9999)
    assert.ok(!p.destroyed)
    t.mock.timers.tick(1)
    assert.ok(p.destroyed)
    p.emit('error', { type: 'peer-unavailable' })
    t.mock.timers.tick(1000)
  }
  t.mock.timers.tick(30000)
  assert.equal(peers.length, 3)
  assert.equal(errors.length, 1)
  assert.match(errors[0], /Хост не ответил/)
})

test('successful retry reports only the selected relay and cancels all timeouts', async (t) => {
  const { peers, statuses, errors } = await setup(t)
  peers[0].emit('error', { type: 'network' })
  t.mock.timers.tick(500)
  const p = peers[1]
  p.emit('open', p.id)
  p.link.peerConnection = {
    getStats: async () =>
      new Map([
        ['transport', { type: 'transport', selectedCandidatePairId: 'pair' }],
        ['pair', { type: 'candidate-pair', localCandidateId: 'relay' }],
        ['relay', { candidateType: 'relay' }],
      ]),
  }
  p.link.emit('data', { type: 'lobby', players: [{ id: p.id, name: 'Guest', role: 1 }] })
  await Promise.resolve()
  t.mock.timers.tick(60000)
  assert.match(statuses.at(-1), /Подключено! Ретрансляция через TURN/)
  assert.equal(peers.length, 2)
  assert.equal(room.players.length, 1)
  assert.deepEqual(errors, [])
})

test('invalid room and user cancellation stop retries', async (t) => {
  const { peers, errors } = await setup(t)
  peers[0].emit('error', { type: 'peer-unavailable' })
  t.mock.timers.tick(50000)
  assert.match(errors[0], /AB234 не найдена/)
  assert.equal(peers.length, 1)
  await connect('AB234', 'Guest', {})
  peers[1].emit('error', { type: 'network' })
  leave()
  t.mock.timers.tick(50000)
  assert.equal(peers.length, 2)
})
