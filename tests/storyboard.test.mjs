import test from 'node:test'
import assert from 'node:assert/strict'
import { films, endings, storyEvents } from '../js/storyboard.js'
import { T } from '../js/vendor/three.js'

test('dawn scenes queue once, wait for transitions, and skip restored checkpoints', () => {
  const game = { day: 1 }
  const next = storyEvents(game, false)
  assert.equal(next(false), undefined)
  assert.equal(next(true), 1)
  const days = [1, 10, 20, 30, 45, 50, 75]
  for (let day = 2; day <= 100; day++) {
    game.day = day
    const id = days.indexOf(day)
    assert.equal(next(true), id > 0 ? id + 1 : undefined)
    assert.equal(next(true), undefined)
    assert.equal(storyEvents(game, true)(true), undefined)
  }
})

test('police takes priority, repeats only on a new incident and expires while waiting', () => {
  const game = { day: 9, stars: 4 }
  const next = storyEvents(game, true)
  Object.assign(game, { day: 10, stars: 5, event: { type: 'police' } })
  assert.equal(next(false), undefined)
  assert.equal(next(true), 8)
  assert.equal(next(true), 2)
  assert.equal(next(true), undefined)
  game.event = null
  next(true)
  game.event = { type: 'police' }
  assert.equal(next(true), 8)
  game.event = null
  next(false)
  game.event = { type: 'police' }
  next(false)
  game.event = null
  assert.equal(next(true), undefined)
})

test('every timeline starts at zero and all cuts and captions fall within its duration', () => {
  assert.equal(typeof T.CatmullRomCurve3, 'function')
  assert.deepEqual(
    films.map(([, duration]) => duration),
    [22, 7, 10, 9, 9, 12, 8, 9, 8],
  )
  assert.deepEqual(Object.keys(endings), ['legend', 'quiet', 'loss'])
  for (const [title, duration, shots, captions = []] of [...films, ...Object.values(endings)]) {
    assert.equal(shots[0][0], 0, title)
    for (const cues of [shots, captions]) {
      let last = -1
      for (const [time] of cues) {
        assert.ok(time > last && time < duration, title)
        last = time
      }
    }
  }
})
