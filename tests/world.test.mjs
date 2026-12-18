import test from 'node:test'
import assert from 'node:assert/strict'
import { WB, atPickup, advanceShipment, shippingTime } from '../js/delivery.js'
import { newBall, kickBall, rollBall, goal } from '../js/pitch.js'
import { treadY, stairY, patrolPosition, resident, hallway, flight, stairRoute, walk } from '../js/stairs.js'

test('both flights use the same height as the player in either direction', () => {
  for (let floor = 1; floor < 9; floor++) {
    for (const path of [flight(floor), flight(floor).reverse()]) {
      for (let i = 0; i <= 200; i++) {
        const { x, y, z } = walk(path, i / 200)
        const height = x >= 3.71 ? floor * 3 : stairY(z > 0 ? floor : floor + 1, x, z)
        assert.ok(Math.abs(y - height) < 1e-6)
      }
    }
  }
  assert.equal(patrolPosition(30).y, 13.5)
  assert.equal(patrolPosition(0).y, 16.5)
  assert.equal(stairRoute(hallway(6), hallway(3)).at(-1).y, 7.5)
  for (const n of [3, 7])
    for (let i = 0; i < 280; i++) {
      const { x, y, z } = resident(n, i / 10)
      assert.ok(Math.abs(y - stairY(n, x, z)) < 1e-6)
      if (x > 1.31 && x < 3.71) assert.ok(z > 0.53)
    }
})
test('WB takes exactly two full days across save and pace changes', () => {
  let order = { time: shippingTime, shop: WB }
  for (const scale of [1, 2, 4, 8]) {
    for (let i = 0; i < 40; i++) assert.equal(advanceShipment(order, scale * 0.5), false)
    order = JSON.parse(JSON.stringify(order))
  }
  assert.equal(order.time, 300)
  assert.equal(advanceShipment(order, 299.99), false)
  assert.equal(advanceShipment(order, 0.02), true)
  assert.equal(advanceShipment(order, 1), false)
  assert.equal(advanceShipment({ shop: 0, time: 1 }, 2), false)
  const sites = [['Wildberries', 30, 20, 20, 10]]
  assert.equal(atPickup({ out: false, x: 30, z: 26 }, sites), false)
  assert.equal(atPickup({ out: true, x: 20, z: 38 }, sites), false)
  assert.equal(atPickup({ zone: 'street', x: 30, z: 26 }, sites), true)
})
test('manual shots score once in either goal and reset to centre', () => {
  for (const side of [-1, 1]) {
    const b = newBall()
    assert.equal(kickBall(b, 4, 0, 0, true), false)
    assert.ok(kickBall(b, -side, 0, (-side * Math.PI) / 2, true))
    let goals = 0
    for (let i = 0; i < 200; i++) if (rollBall(b, 1 / 60)) goals++
    assert.equal(goals, 1)
    assert.deepEqual(b, newBall())
  }
})
test('dribbles settle, shots into the post or over the crossbar do not score', () => {
  const b = newBall()
  kickBall(b, 0, -0.42, 0, false)
  for (let i = 0; i < 180; i++) rollBall(b, 0.03)
  assert.equal(b.vz, 0)
  assert.ok(b.z > 1 && b.z < 13)
  for (const [z, y] of [
    [goal.halfWidth, 1],
    [0, goal.height + 1],
  ]) {
    Object.assign(b, { x: goal.line - 0.2, vx: 15, z, y })
    assert.equal(rollBall(b, 0.05), false)
    if (z) assert.ok(b.vx < 0)
  }
})

test('feet meet the top of every tread in both directions', () => {
  for (let i = 0; i < 9; i++) {
    const x = 1.31 + ((i + 0.5) * 2.4) / 9
    assert.equal(treadY(stairY(5, x, 0.93)), 13.5 + (i + 1) / 6)
    assert.equal(treadY(stairY(6, x, -0.93)), 16.5 - i / 6)
  }
})

test('Granny takes a third off her pace without changing the route', async () => {
  const { patrolSeconds, chaseSpeed, phoneWalkRate } = await import('../js/stairs.js')
  assert.equal(patrolSeconds, 22.5)
  assert.ok(chaseSpeed < 2.42 && chaseSpeed >= 3.35 * 0.65)
  assert.ok(3 / phoneWalkRate > 10 && 3 / phoneWalkRate < 12)
  assert.deepEqual(patrolPosition(patrolSeconds + 8), patrolPosition(patrolSeconds))
  assert.equal(patrolPosition(patrolSeconds / 2).y, 15)
})
