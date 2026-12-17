import assert from 'node:assert/strict'
import { test } from 'node:test'
import { character, cuffs, textile } from '../js/characters.js'
import { team, displayTeam } from '../js/campaign.js'

test('presentation order preserves saved character IDs', () => {
  assert.deepEqual(displayTeam.map(([, name]) => name), ['Борик', 'Артемий', 'Кирилл', 'Костя', 'Демьян', 'Даня'])
  for (const [id, name] of displayTeam) assert.equal(team[id][0], name)
})

// The geometry builders only use canvas for labels and the shared fabric.
globalThis.document = {
  createElement: () => ({ getContext: () => ({ fillText() {}, fillRect() {} }) }),
}

test('all roles have independent joints, finite surfaces and shared geometry', () => {
  const roles = team.map((_, i) => i)
  assert.equal(roles.length, cuffs.length)
  for (const id of [
    ...roles,
    'lyuba',
    'drill',
    'police',
    'inspector',
    'pizza',
    'grocery',
    'misha',
    'rose',
    'lilac',
    'walker',
    'commuter',
  ]) {
    const actor = character(id)
    const seated = character(id, true)
    assert.equal(actor.getObjectByName('head').geometry, seated.getObjectByName('head').geometry)
    assert.notEqual(actor.getObjectByName('leg1'), seated.getObjectByName('leg1'))
    const arm = actor.getObjectByName('arm-1')
    const angle = arm.rotation.x
    actor.pose(0.25, 1)
    assert.notEqual(arm.rotation.x, angle)
    actor.pose(1, 1.4, true, true)
    actor.updateMatrixWorld()
    actor.traverse((part) => {
      assert.ok(part.matrixWorld.elements.every(Number.isFinite))
      if (!part.isMesh) return
      const { position, normal, uv } = part.geometry.attributes
      assert.equal(position.count, uv.count)
      assert.ok(position.count && position.array.every(Number.isFinite), id)
      assert.ok(normal.array.every(Number.isFinite), id)
    })
  }
})

test('props stay parented to hands and quality changes update existing clothing', () => {
  assert.equal(character(1).heldBall.parent.name, 'fore1')
  for (const id of [0, 'police', 'inspector', 'misha', 'drill'])
    assert.equal(character(id).getObjectByName('prop').parent.name, 'fore1')
  const coat = character(5).getObjectByName('body').material
  for (const size of [256, 512, 1024]) {
    textile(size)
    assert.equal(coat.map.image.width, size)
    assert.equal(coat.map.image.height, size)
  }
})
