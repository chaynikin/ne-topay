// Run with node --test tests/campaign.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import { interior } from '../js/state.js'
import {
  game,
  fresh,
  level,
  combo,
  outage,
  timeLabel,
  night,
  fastOK,
  price,
  addNoise,
  eat,
  spendSlot,
} from '../js/campaign.js'

test.beforeEach(() => {
  interior.flatWorld = { num: 152 }
  for (const key of Object.keys(game)) delete game[key]
  Object.assign(game, fresh([0, 5], 1, 'normal'))
})

test('two minutes of daylight and three minutes of night across midnight', () => {
  for (const [seconds, time, isNight] of [
    [0, '08:00', false],
    [120, '20:00', true],
    [150, '22:00', true],
    [180, '00:00', true],
    [225, '03:00', true],
    [299.9, '07:59', true],
  ]) {
    game.seconds = seconds
    assert.equal(timeLabel(), time)
    assert.equal(night(), isNight)
  }
})

test('fast-forward checks all six, including unselected teammates', () => {
  assert.ok(fastOK())
  for (const field of ['patrol', 'event', 'stuck', 'task', 'delivery', 'thunder', 'freeze']) {
    game[field] = 1
    assert.equal(fastOK(), false, field)
    game[field] = 0
  }
  game.members[1].food = 44
  assert.equal(fastOK(), false)
  game.members[1].food = 45
  game.vibe = 60
  assert.equal(fastOK(), false)
  game.vibe = 61
  game.fast = true
  addNoise(8)
  assert.equal(game.fast, false)
  assert.equal(fastOK(), false)
})

test('only actions inside apartment 152 contribute to apartment noise', () => {
  game.noise = 1
  game.fast = true
  for (const location of [null, { num: 145 }]) {
    interior.flatWorld = location
    for (const amount of [1.25, 8, 20, 12, 24]) addNoise(amount)
    assert.equal(game.noise, 1)
    assert.equal(game.fast, true)
  }
  interior.flatWorld = { num: 152 }
  addNoise(8)
  assert.equal(game.noise, 9)
  assert.equal(game.fast, false)
})

test('insulation, thunder and drilling modify the noise source', () => {
  game.foam = true
  addNoise(50)
  assert.equal(game.noise, 36)
  game.thunder = 1
  addNoise(50)
  game.thunder = 0
  game.drill = true
  addNoise(90)
  assert.equal(game.noise, 36)
})

test('food, waste and tilt are accounted for once per portion', () => {
  game.members[1].food = 0
  eat('noodles', 1)
  eat('noodles', 1)
  assert.equal(game.members[1].tilt, 28)
  assert.equal(game.members[0].tilt, 0)
  eat('pizza', 1)
  eat('energy', 5)
  assert.equal(game.members[1].food, 100)
  assert.equal(game.members[1].noodles, 0)
  assert.equal(game.stats.meals, 4)
  assert.equal(game.mess, 27)
  assert.equal(game.cans, 1)
  const bag = ['phone', 'zephyr']
  assert.ok(spendSlot(bag, 'zephyr'))
  assert.equal(spendSlot(bag, 'zephyr'), false)
  assert.deepEqual(bag, ['phone', null])
})

test('team bonuses, capped VIP tiers and grocery sale pricing', () => {
  assert.ok(combo(5, 0))
  assert.equal(combo(3, 4), false)
  game.members[0].xp = 95
  assert.equal(level(), 5)
  game.sale = true
  assert.equal(price('chips', { price: 100, shop: 1 }), 24)
  assert.equal(price('pizza', { price: 100, shop: 0 }), 80)
})

test('outage lasts exactly three days', () => {
  const affected = []
  for (game.day = 1; game.day <= 100; game.day++) if (outage()) affected.push(game.day)
  assert.deepEqual(affected, [75, 76, 77])
})
