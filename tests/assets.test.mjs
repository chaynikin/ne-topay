import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { setImmediate } from 'node:timers/promises'
import { T } from '../js/vendor/three.js'
import { modelSlot, surfaceSlot } from '../js/assets.js'

test('each local glTF embeds its textures and geometry', () => {
  const dir = new URL('../assets/models/', import.meta.url)
  for (const file of readdirSync(dir).filter((name) => name.endsWith('.glb'))) {
    const data = readFileSync(new URL(file, dir))
    assert.equal(data.toString('ascii', 0, 4), 'glTF')
    assert.equal(data.readUInt32LE(8), data.length)
    const gltf = JSON.parse(data.toString('utf8', 20, 20 + data.readUInt32LE(12)))
    assert.ok(gltf.meshes.length)
    for (const resource of [...gltf.images, ...gltf.buffers]) assert.equal(resource.uri, undefined)
  }
})

test('failed decoding keeps both procedural geometry and canvas maps', async (t) => {
  const fail = async () => {
    throw new Error('unavailable')
  }
  const gltf = t.mock.method(T.GLTFLoader.prototype, 'loadAsync', fail)
  const texture = t.mock.method(T.TextureLoader.prototype, 'loadAsync', fail)
  const fallback = new T.Group()
  const map = new T.CanvasTexture({})
  const material = new T.MeshStandardMaterial({ map })
  const slots = [modelSlot(fallback, 'test', [0, 0, 0], [1, 1, 1]), surfaceSlot(material, 'test')]
  for (const slot of slots) slot(1)
  assert.equal(gltf.mock.callCount() + texture.mock.callCount(), 0)
  for (const slot of slots) slot(3)
  await setImmediate()
  assert.equal(gltf.mock.callCount(), 1)
  assert.equal(texture.mock.callCount(), 3)
  assert.equal(material.map, map)
  assert.ok(fallback.visible)
})

test('switching to Low during loading preserves the fallback until Medium is reselected', async (t) => {
  const scene = new T.Group(),
    fallback = new T.Group(),
    parent = new T.Group()
  const mesh = new T.Mesh(new T.BoxGeometry(4, 6, 8))
  mesh.position.set(6, 7, -4)
  scene.add(mesh)
  parent.add(fallback)
  const loader = t.mock.method(T.GLTFLoader.prototype, 'loadAsync', async () => ({ scene }))
  const apply = modelSlot(fallback, 'offset', [2, 3, 4], [1, 2, 3])
  apply(3)
  apply(1)
  await setImmediate()
  const model = parent.getObjectByName('offset')
  assert.ok(fallback.visible && !model.visible)
  apply(2)
  assert.ok(model.visible && !fallback.visible)
  const bounds = new T.Box3().setFromObject(model, true)
  assert.equal(bounds.min.y, 3)
  assert.deepEqual(bounds.getSize(new T.Vector3()).toArray(), [1, 2, 3])
  assert.equal(loader.mock.callCount(), 1)
})
