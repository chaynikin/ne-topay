import { T } from './vendor/three.js'

// Shared across both flats. No remote URLs or optional filename probes.
const cache = new Map()
function load(path, loader) {
  if (!cache.has(path)) {
    const url = new URL('../assets/' + path, import.meta.url)
    cache.set(path, loader.loadAsync(url.href))
  }
  return cache.get(path)
}

// Leave the procedural version in place until the entire replacement is ready.
// A quality change while decoding must never re-enable a disabled asset.
function optional(prepare, restore) {
  let enabled = false,
    pending,
    apply
  return (tier) => {
    enabled = tier >= 2
    if (!enabled) return restore()
    if (apply) return apply()
    pending ??= prepare()
      .then((show) => {
        apply = show
        if (enabled) show()
      })
      .catch(() => restore())
  }
}

export function modelSlot(fallback, id, [x, y, z], [width, height, depth], yaw = 0) {
  let model
  return optional(
    async () => {
      const asset = await load('models/' + id + '.glb', new T.GLTFLoader())
      const root = asset.scene.clone()
      const bounds = new T.Box3().setFromObject(root, true)
      const size = bounds.getSize(new T.Vector3())
      if (![size.x, size.y, size.z].every((v) => Number.isFinite(v) && v > 0)) throw new Error(id)
      const centre = bounds.getCenter(new T.Vector3())
      root.position.sub(new T.Vector3(centre.x, bounds.min.y, centre.z))
      model = new T.Group()
      model.name = id
      model.add(root)
      // Fit the existing furniture footprint so collision and interaction targets stay valid.
      model.scale.set(width / size.x, height / size.y, depth / size.z)
      model.rotation.y = yaw
      model.position.set(x, y, z)
      model.visible = false
      fallback.parent.add(model)
      return () => {
        model.visible = true
        fallback.visible = false
      }
    },
    () => {
      fallback.visible = true
      if (model) model.visible = false
    },
  )
}

export function surfaceSlot(material, id) {
  const { map, bumpMap, normalMap, roughnessMap } = material
  const assign = (maps) => {
    Object.assign(material, maps)
    material.needsUpdate = true
  }
  return optional(
    async () => {
      const loader = new T.TextureLoader()
      const [diffuse, normal, rough] = await Promise.all(
        ['Diffuse', 'nor_gl', 'Rough'].map(async (channel) => {
          const source = await load('textures/' + id + '_' + channel + '.jpg', loader)
          const t = source.clone()
          t.wrapS = t.wrapT = T.RepeatWrapping
          t.repeat.copy(map.repeat)
          t.colorSpace = channel === 'Diffuse' ? T.SRGBColorSpace : T.NoColorSpace
          t.anisotropy = 4
          return t
        }),
      )
      return () => assign({ map: diffuse, normalMap: normal, roughnessMap: rough, bumpMap: null })
    },
    () => {
      if (material.map !== map) assign({ map, bumpMap, normalMap, roughnessMap })
    },
  )
}
