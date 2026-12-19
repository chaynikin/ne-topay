import { WB, atPickup } from './delivery.js'
import { cuffs } from './characters.js'
import { game, team, level, addNoise } from './campaign.js'
import { spawnPoint, $, PI, V, clamp, binds, prefs, keyName } from './config.js'
import { menu, session, playerState, drawing, interior } from './state.js'
import { floorY, stairY } from './stairs.js'
import { kickBall } from './pitch.js'
import { requestKick } from './sync.js'
import { room } from './coop.js'
import {
  order,
  captureKey,
  say,
  panel,
  viewing,
  toggleMap,
  sheet,
  selectSlot,
  showSheet,
  closeSheet,
} from './ui.js'
import { scene, cam, r, controls, mobile, buzz, sound, beam, sparkles, tone, play, clock } from './main.js'
import {
  stadiumPoint,
  mapBuildings,
  canvas,
  tint,
  group,
  obj,
  oval,
  bar,
  motions,
  panelButtons,
  lobbyLeaves,
  front,
  bayMin,
  bayMax,
  endWall,
  streetWall,
  lobbyBack,
  farWall,
  sideWall,
  vestibule,
  pivotX,
  jambX,
  leafWidth,
  outerX,
  radius,
  liftZ,
  liftScale,
  hopperX,
  hopperZ,
  knock,
  swing,
  leak,
  bells,
  chutes,
  doors,
  rim,
  disc,
  personal,
  activeLift,
  riding,
  atFloor,
  requestFloor,
  drawCar,
  fleck,
  blocks,
  entrances,
  portals,
  terrace,
  loft,
  stairsStart,
  stairsEnd,
  gates,
  gateAt,
  mallAllowed,
  plazaHeight,
  radar,
  campusGates,
  obstructed,
  inTraffic,
} from './world.js'
import { threshold, promptThreshold, restFrame, flatClear, aimFlat, doorwayHeight } from './apartments.js'
import { T } from './vendor/three.js'

let arms,
  hands,
  freeRight,
  digits,
  skin,
  jointSkin,
  nails,
  cloth,
  rib,
  wardrobeOwner,
  flashRig,
  dip = 0,
  lens,
  stride,
  raise,
  turnX,
  turnY,
  keys,
  stick,
  phase,
  run,
  duck,
  height,
  local,
  last

function microSurface(color, grain, roughness, metalness = 0) {
  const t = canvas(256, 256, (c, w, h) => {
    const a = c.createImageData(w, h)
    for (let i = 0; i < w * h; i++) {
      const x = i % 256,
        y = i >> 8
      const weave =
        grain === 'pores'
          ? 0
          : grain === 'knurl'
            ? 60 * Math.cos((x * PI) / 4) * Math.cos((y * PI) / 4)
            : 42 * Math.sin(((x + y) * PI) / 3.2) + 17 * Math.cos((y * PI) / 2)
      const f = 123 + (fleck() - 0.5) * 53 + weave
      a.data.set([f, f, f, 255], i * 4)
    }
    c.putImageData(a, 0, 0)
  })
  t.colorSpace = T.NoColorSpace
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.repeat.set(grain === 'knurl' ? 1 : 2, grain === 'twill' ? 3 : 1)
  return new T.MeshStandardMaterial({
    color,
    bumpMap: t,
    bumpScale: grain === 'pores' ? 0.017 : 0.078,
    roughness,
    metalness,
  })
}

// Sweep elliptical sections through the wrist and metacarpals. Ring offsets
// let the finger pads taper and the sleeve gather at the cuff.
function loftHand(sections, m, fold = 0) {
  const p = [],
    uv = [],
    tri = [],
    n = 20
  sections.forEach(([z, w, h, x = 0, y = 0], j) => {
    for (let k = 0; k <= n; k++) {
      const t = (k * 2 * PI) / n,
        f = 1 + fold * (Math.sin(t * 5 + j * 0.7) + Math.cos(t * 7 - j * 0.42))
      p.push(x + w * f * Math.cos(t), y + h * f * Math.sin(t), z)
      uv.push(k / n, j / (sections.length - 1))
      const i = j * (n + 1) + k
      if (j && k) tri.push(i - n - 2, i - 1, i, i - n - 2, i, i - n - 1)
    }
  })
  const g = new T.BufferGeometry()
  g.setIndex(tri)
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.computeVertexNormals()
  return obj(g, m, 0, 0, 0)
}

function finger(start, angles, lengths, radius, thumb = false) {
  const base = drawing.root,
    chain = []
  lengths.forEach((len, j) => {
    const r = radius * (1 - j * 0.085)
    drawing.root = group(...(j ? [0, 0, -lengths[j - 1]] : start))
    chain.push(drawing.root)
    drawing.root.rotation.set(...angles[j])
    oval(0, 0, 0, r * 1.04, r * 0.99, r * 1.05, j ? jointSkin : skin)
    loftHand(
      [
        [0, r, r],
        [-len * 0.34, r * 0.98, r * 0.93],
        [-len * 0.75, r * 0.91, r * 0.89],
        [-len, r * 0.84, r * 0.83],
      ],
      skin,
    )
    if (j === lengths.length - 1) {
      oval(0, 0, -len, r * 0.84, r * 0.83, r * 0.82, skin)
      oval(0, r * 0.806, -len * 0.82, r * 0.61, r * 0.12, len * 0.38, nails)
    }
  })
  drawing.root = base
  digits.push({ chain, angles, thumb })
}

function clear() {
  keys = {}
  stick = [0, 0]
  session.padId = session.lookId = null
  if (prefs.crouch === 'hold') resetDuck()
  $('pad').firstElementChild.style.transform = ''
}

function flash() {
  if (playerState.equipped !== 'flashlight') return say('Выберите фонарик · 1')
  if (!playerState.charge) return say('Нужны батарейки')
  playerState.torch = !playerState.torch
  beam.castShadow = false
  $('light').classList.toggle('active', playerState.torch)
  sound(780, 0.06, 0.12, 'square', 220)
}

function use(doorOnly = false) {
  if (!session.started || session.paused || interior.crossing) return
  const atDoor = interior.flatWorld ? aimFlat() : interact()
  if (!session.action || (doorOnly === true && !atDoor)) return
  buzz(18)
  playerState.reach = 1
  if (interior.flatWorld?.studio) {
    interior.flatWorld.studio.reachDistance = interior.flatWorld.studio.distance
    sound(198, 0.094, 0.038, 'triangle', 83)
  }
  const label = $('hint').textContent
  if (/двер|Открыть|Закрыть|Выйти на площадку/.test(label))
    addNoise(duck || (prefs.crouch === 'hold' && pressed('crouchKey')) ? 1 : 12)
  if (game.id === 2 && /шкаф|ящик/i.test(label) && Math.random() < 0.25) addNoise(35)
  session.action()
}

function resetDuck() {
  duck = false
  $('duck').classList.remove('active')
}

function setDuck(down) {
  duck = down
  $('duck').classList.toggle('active', duck)
}

function matches(code, id) {
  if (prefs[id] === code) return true
  if (Object.keys(binds).some((k) => prefs[k] === code)) return false
  return (
    (id === 'sprint' && prefs.sprint === 'ShiftLeft' && code === 'ShiftRight') ||
    (id === 'crouchKey' && prefs.crouchKey === 'KeyC' && ['ControlLeft', 'ControlRight'].includes(code))
  )
}

function pressed(id) {
  return (
    keys[prefs[id]] ||
    (id === 'sprint'
      ? keys.ShiftRight && matches('ShiftRight', id)
      : id === 'crouchKey' &&
        ((keys.ControlLeft && matches('ControlLeft', id)) ||
          (keys.ControlRight && matches('ControlRight', id))))
  )
}

function input(ev) {
  if (ev.pointerId === session.padId) {
    let a = $('pad').getBoundingClientRect(),
      u = ev.clientX - a.left - a.width / 2,
      v = ev.clientY - a.top - a.height / 2,
      d = Math.max(a.width * 0.34, Math.hypot(u, v))
    stick = [u / d, v / d]
    $('pad').firstElementChild.style.transform = 'translate(' + stick[0] * 36 + 'px,' + stick[1] * 36 + 'px)'
  } else if (ev.pointerId === session.lookId && !session.paused && !document.pointerLockElement) {
    let s = controls.pointerSpeed * 0.004
    cam.rotation.y -= (ev.clientX - last[0]) * s
    cam.rotation.x = clamp(cam.rotation.x - (ev.clientY - last[1]) * s * (prefs.invert ? -1 : 1), -1.49, 1.49)
    last = [ev.clientX, ev.clientY]
  }
}

// Measure the player's horizontal disc against a finite edge. Rounded
// clearance at the ends lets diagonal movement slide past the door jambs.
function nearEdge(X, Z, x1, z1, x2, z2, r) {
  const dx = x2 - x1,
    dz = z2 - z1
  const t = clamp(((X - x1) * dx + (Z - z1) * dz) / (dx * dx + dz * dz), 0, 1)
  return (X - x1 - dx * t) ** 2 + (Z - z1 - dz * t) ** 2 < r * r
}

function hitsLeaf(X, Z, i, inside, angle) {
  const u = inside ? endWall : outerX,
    v = portals[i] - (inside ? pivotX : 0.495)
  const length = inside ? leafWidth : 0.99
  const dx = length * Math.sin(angle),
    dz = length * Math.cos(angle)
  return nearEdge(X, Z, u, v, u + dx, v + dz, radius + 0.055)
}

function useEntryDoor(i, inside) {
  const d = inside ? lobbyLeaves[i] : doors[i]
  if (motions.has(d)) return
  const target = d.userData.open ? 0 : PI / 2
  for (let step = 1; step <= 16; step++) {
    const a = T.MathUtils.lerp(d.rotation.y, target, step / 16)
    if (hitsLeaf(playerState.x, playerState.z, i, inside, a)) {
      say('Отойдите на шаг от двери', 1600)
      return
    }
  }
  swing(d, 'y', target, 0.72)
}

function passageClear(X, q) {
  const Z = q + entrances[playerState.entrance],
    d = lobbyLeaves[playerState.entrance]
  if (X < 4.1 || X > streetWall + 0.18 || q < lobbyBack + radius) return false
  const offset = q - vestibule.centre
  if (X > 6.04 && q > sideWall - radius) return false
  if (nearEdge(X, q, 5.54, sideWall + 0.07, endWall, sideWall + 0.07, radius + 0.08)) return false
  if (nearEdge(X, q, 3.84, farWall + 0.124, 5.215, farWall + 0.124, radius + 0.038)) return false
  if (X > endWall - radius - 0.06) {
    if (offset < -pivotX + radius + 0.055 || offset > -jambX - radius - 0.04) {
      if (X < endWall + radius + 0.06) return false
    }
    if (q > sideWall - radius || q < farWall + radius) return false
    if (X < endWall + radius + 0.06 && Math.abs(d.rotation.y) < 1.45) return false
  }
  if (hitsLeaf(X, Z, playerState.entrance, true, d.rotation.y)) return false
  if (X > streetWall - radius - 0.09) {
    if (Math.abs(q - vestibule.centre) > 0.496 - radius || doors[playerState.entrance].rotation.y < 1.45)
      return false
  }
  return !hitsLeaf(X, Z, playerState.entrance, false, doors[playerState.entrance].rotation.y)
}

function allowed(X, Z) {
  if (interior.flatWorld) return flatClear(X, Z)
  if (playerState.shop) return mallAllowed(X, Z)
  if (playerState.out) {
    if (inTraffic(X, Z)) return false
    if (campusGates.some((g) => g.slide < 0.98 && nearEdge(X, Z, ...g.a, ...g.b, 0.31))) return false
    if (X < -79 || X > 248 || Z < -264 || Z > 107 || obstructed(X, Z)) return false
    if (X > 9.9 && X < 12.27 && [7, 14].some((u) => Math.abs(Math.abs(Z + 71) - u) < 2.55)) return false
    if (X > -8.55 && X < 10.32 && Z < -50.74 && Z > -91.26 && !(X < -7.6 && gateAt(Z + 71))) return false
    if (X <= -8 && X > -14 && Math.abs(Z + 71) < 21) {
      const u = Z + 71,
        t = -8 - X
      if (Math.abs(plazaHeight(u, t) - plazaHeight(playerState.z + 71, -8 - playerState.x)) > 0.19)
        return false
      if (t > 3 && t < 5.55 && [-13.9, -6, 2.77].some((a) => Math.abs(a - u) < 0.23)) return false
      if (
        (u > 4.32 && u < 16.65 && Math.abs(t - 3.24) < 0.22) ||
        (u > 2.66 && u < 16.65 && Math.abs(t - 5) < 0.22)
      )
        return false
    }
    if (X > -10.56 && X < 6.78 && Z > -45.3 && Z < 27.3) return false
    for (const [i, a] of entrances.entries()) {
      const dz = Z - portals[i]
      if (Z > a + bayMin - 0.24 && Z < a + bayMax + 0.24 && X > 6.25 && X < front + 0.55) {
        if (X < streetWall - 0.08 || Math.abs(dz) > 0.496 - radius || doors[i].rotation.y < 1.45) return false
      }
      if (i !== 2 && X > front - 0.3 && X < front + 0.34 && Math.abs(dz) < 0.85) return false
      if (X >= front && X < front + 2.98 && Math.abs(Math.abs(dz) - 1.43) < 0.25) return false
      if (hitsLeaf(X, Z, i, false, doors[i].rotation.y)) return false
    }
    return !blocks.some(([a, b, c, d]) => X > a - 0.23 && X < b + 0.23 && Z > c - 0.23 && Z < d + 0.23)
  }
  let q = Z - entrances[playerState.entrance]
  if (X <= 1.08)
    return (
      X > -1.01 &&
      Math.abs(q) < 7.08 &&
      !(X < -0.76 && Math.abs(Math.abs(q) - 4.87) < 0.45) &&
      !(
        playerState.entrance === 2 &&
        playerState.floor === 6 &&
        ((X > 0.52 && Math.abs(q + 3.32) < 1.1) || (X < -0.54 && Math.abs(q + 4.2) < 0.63))
      )
    )
  if (playerState.landing === 1 && q < -1.29 && X > 3.92) return passageClear(X, q)
  if (playerState.landing > 1 && X >= 3.92 && q > 0.8) {
    if (X < 6.04) return q < 2.39
    if (q < 0.84 || q > 2.46 || X > front - 0.96) return false
    return (
      !nearEdge(X, q, hopperX - 0.41, hopperZ - 0.8, hopperX + 0.41, hopperZ - 0.8, radius + 0.045) &&
      !(Math.abs(X - hopperX) < 0.66 && q > hopperZ - 0.8)
    )
  }
  if (Math.abs(q) > 1.29) return false
  if (playerState.landing === 1 && nearEdge(X, q, 4.455, 1.476, 6.08, 1.476, radius + 0.038)) return false
  if (X < 3.92) {
    if (Math.abs(q) < 0.53) return false
    if (
      (playerState.x <= 1.08 && q > 0 && playerState.floor === 9) ||
      (playerState.x >= 3.92 && q > 0 && playerState.landing === 1)
    )
      return false
    return true
  }
  if (X < 6.04) return true
  if (q > 0.8) return false
  const c = activeLift(),
    offset = Math.abs(q - liftZ)
  if (X > 6.88) return X < 8.03 && offset < 0.52 && riding()
  return c.open > 0.94 && c.mode === 'idle' && atFloor(c, playerState.landing) && offset < 0.286
}

function move(X, Z) {
  if (!allowed(X, Z)) return
  if (interior.flatWorld) {
    playerState.x = X
    playerState.z = Z
    return
  }
  if (!playerState.out && !playerState.shop) {
    let q = Z - entrances[playerState.entrance]
    if (playerState.x <= 1.08 && X > 1.08) playerState.landing = playerState.floor + (q > 0 ? 1 : 0)
    if (playerState.x >= 3.92 && X < 3.92) playerState.floor = playerState.landing - (q > 0 ? 1 : 0)
    if (X > streetWall && Math.abs(q - vestibule.centre) < 0.35) playerState.out = true
  } else if (
    playerState.out &&
    X <= streetWall &&
    playerState.x > streetWall &&
    portals.some((a) => Math.abs(a - Z) < 0.57)
  ) {
    playerState.entrance = portals.findIndex((a) => Math.abs(a - Z) < 0.57)
    playerState.out = false
    playerState.floor = playerState.landing = 1
  } else if (playerState.out && X >= -8 && playerState.x < -8 && gateAt(Z + 71)) {
    playerState.shop = true
    playerState.out = false
    playerState.upstairs = false
  } else if (playerState.shop) {
    if (X < -8) {
      playerState.shop = false
      playerState.out = true
      playerState.upstairs = false
    } else if (Z + 71 > 3.4 && Z + 71 < 5 && X + 8 > 1.3) playerState.upstairs = X + 8 >= stairsEnd
  }
  playerState.x = X
  playerState.z = Z
}

function ground() {
  if (interior.flatWorld) return doorwayHeight(interior.flatWorld.glass, playerState.x, playerState.z)
  if (playerState.shop)
    return playerState.upstairs
      ? loft
      : playerState.z + 71 > 3 && playerState.z + 71 < 5.4
        ? terrace + (loft - terrace) * clamp((playerState.x + 8 - stairsStart) / 7.7, 0, 1)
        : terrace
  if (playerState.out) return playerState.x <= -8 ? plazaHeight(playerState.z + 71, -8 - playerState.x) : 0
  if (riding()) return activeLift().h
  if (playerState.x <= 1.31) return height()
  if (playerState.x >= 3.71) return (playerState.landing - 1) * 3
  return stairY(playerState.floor, playerState.x, local())
}

// Reserve apartments 111–173 for entrance 3, keeping 145 and 152 vertically aligned.
function number(n, i = playerState.entrance) {
  let a = n - 111
  return [a + 1, a < 47 ? a + 64 : a + 127, n, a + 190][i]
}

const aimDelta = new V(),
  aimDirection = new V()

// Keep the narrow hardware target independent of the broad doorway prompt.
export function aimingAtCylinder(rotor) {
  const offset = rotor.getWorldPosition(aimDelta).sub(cam.position)
  const along = offset.dot(cam.getWorldDirection(aimDirection))
  return along > 0 && offset.lengthSq() - along * along < 0.078 ** 2
}

function interact() {
  if (promptThreshold()) return true
  let best = 2.38,
    title = ''
  session.action = null
  function test(X, Y, Z, str, fn, entryTarget = false) {
    let v = aimDelta.set(X, Y, Z).sub(cam.position),
      d = v.length(),
      dot = v.normalize().dot(cam.getWorldDirection(aimDirection))
    if (entryTarget) {
      // Aim wins over proximity when both doors are within reach.
      if (d > 2.08 || dot < 0.29 || d * 0.32 + 1 - dot >= best) return
      best = d * 0.32 + 1 - dot
      title = str
      session.action = fn
      return
    }
    if (d > 2.25 || (dot < 0.73 && d > 0.72) || d + (1 - dot) * 0.68 >= best) return
    best = d + (1 - dot) * 0.68
    title = str
    session.action = fn
  }
  if (!playerState.out && !playerState.shop) {
    let o = entrances[playerState.entrance]
    for (const b of bells)
      if (b.y === height() && playerState.x < 1.77)
        if (playerState.entrance !== 2 || (b.n !== 152 && b.n !== 145))
          test(b.x, b.y + 1.43, b.z + o, 'Постучать', knock)
    let c = activeLift()
    if (riding()) {
      if (c.mode === 'idle') {
        if (playerState.x < 6.94) title = 'Пройдите в кабину'
        else {
          const dir = cam.getWorldDirection(aimDirection)
          let chosen = 0
          if (dir.z > 0.001) {
            for (const [i, button] of panelButtons.entries()) {
              const delta = button.getWorldPosition(aimDelta).sub(cam.position)
              const t = delta.z / dir.z
              if (t > 0 && Math.hypot(delta.x - dir.x * t, delta.y - dir.y * t) < 0.04) {
                chosen = i + 1
                break
              }
            }
          }
          if (chosen && !mobile) {
            title = 'Этаж ' + chosen
            session.action = () => requestFloor(chosen, true)
          } else if (mobile || dir.z > 0.23) {
            title = 'Выбрать этаж'
            session.action = () => panel(true)
          }
        }
      }
    } else if (playerState.x > 3.15) {
      if (c.mode === 'idle' && (!atFloor(c, playerState.landing) || c.open === 0)) {
        if (local() > -1.36 && playerState.x < 6.34) {
          for (const a of [0.91 * liftScale, 0])
            test(6.19, 3 * playerState.landing - 1.61, o + liftZ + a, 'Вызвать лифт', () =>
              requestFloor(playerState.landing, false),
            )
        }
      }
      const p = chutes[playerState.landing]
      if (p && local() > 0.79 && playerState.x > 6.36)
        test(
          hopperX,
          3 * playerState.landing - 1.87,
          o + hopperZ - 0.21,
          'Мусоропровод · ' + (p.userData.open ? 'Закрыть' : 'Открыть'),
          () => swing(p, 'x', p.userData.open ? 0 : 0.78, 0.68),
        )
      if (playerState.landing === 1 && Math.abs(local() - vestibule.centre) < 1.2) {
        const d = lobbyLeaves[playerState.entrance]
        test(
          endWall,
          1.31,
          portals[playerState.entrance] - (jambX + pivotX) / 2,
          'Тамбур · ' + (d.userData.open ? 'Закрыть' : 'Открыть'),
          () => useEntryDoor(playerState.entrance, true),
          true,
        )
      }
    }
  }
  if (
    playerState.out ||
    (!playerState.shop &&
      playerState.landing === 1 &&
      !riding() &&
      playerState.x > endWall &&
      local() > farWall &&
      local() < sideWall)
  ) {
    doors.forEach((d, i) => {
      if (i !== 2 || (!playerState.out && i !== playerState.entrance)) return
      test(
        outerX,
        1.33,
        portals[i],
        'Домофон · ' + (d.userData.open ? 'Закрыть' : 'Открыть'),
        () => useEntryDoor(i, false),
        true,
      )
    })
  }
  if ((playerState.out || playerState.shop) && !playerState.upstairs && Math.abs(playerState.x + 8) < 2.06) {
    const g = gates.find((a) => Math.abs(playerState.z + 71 - a.u) < 1.36)
    if (g) title = g.name + ' · Автоматические двери'
  }
  if (playerState.out && game.pitch) {
    const b = game.pitch,
      x = playerState.x - stadiumPoint[0],
      z = playerState.z - stadiumPoint[1]
    if (!b.net && b.y < 0.8 && Math.hypot(x - b.x, z - b.z) <= 1.65) {
      title = 'Ударить по мячу'
      session.action = () => {
        if (room.live && !room.host) requestKick()
        else kickBall(b, x, z, cam.rotation.y, true)
        sound(130, 0.13, 0.12, 'triangle', 52)
      }
    }
  }
  if (order?.shop === WB && !order.time && atPickup(playerState, mapBuildings)) {
    title = 'ПВЗ Wildberries · Забрать заказ'
    session.action = () => showSheet('collect')
  }
  $('hint').style.top = riding() ? '16%' : title.startsWith('Кв.') ? '69%' : '59%'
  $('hint').textContent = title
    ? (mobile || !session.action ? '' : '[ ' + keyName(prefs.interact) + ' ]   ') + title
    : ''
}

function updatePlayer(dt) {
  let crouch = duck || (prefs.crouch === 'hold' && pressed('crouchKey')),
    sprint = !crouch && (pressed('sprint') || (mobile && run)),
    speed = 0
  if (
    session.started &&
    !session.paused &&
    !interior.crossing &&
    !interior.resting &&
    !playerState.detained
  ) {
    let u = +!!pressed('right') - !!pressed('left') + stick[0],
      v = +!!pressed('back') - !!pressed('forward') + stick[1],
      d = Math.hypot(u, v),
      a = cam.rotation.y
    speed =
      (crouch ? 1.16 : sprint ? (game.id === 5 ? 5.85 : 4.55) : 2.42) *
      Math.min(1, d) *
      (playerState.boost > clock ? 1.12 : 1)
    if (d) {
      let dist = (speed * dt) / d / 5
      for (let i = 0; i < 5; i++) {
        move(playerState.x + (u * Math.cos(a) + v * Math.sin(a)) * dist, playerState.z)
        move(playerState.x, playerState.z + (v * Math.cos(a) - u * Math.sin(a)) * dist)
      }
      let old = phase
      phase += speed * dt * 4.5
      if (
        Math.floor(phase / PI) !== Math.floor(old / PI) &&
        !crouch &&
        !(game.id === 5 && (!sprint || level() >= 4 || playerState.stealthUntil > clock))
      ) {
        addNoise((sprint ? 8 : 1.25) * (playerState.hush > clock ? 0.45 : 1))
      }
      if (
        Math.floor(phase / PI) !== Math.floor(old / PI) &&
        !(game.id === 5 && (crouch || level() >= 4 || playerState.stealthUntil > clock))
      )
        tone(
          'steps',
          128,
          0.19,
          (crouch ? 0.028 : 0.104) * (playerState.hush > clock ? 0.4 : 1),
          'triangle',
          39,
        )
    }
  }
  playerState.crouching = crouch
  playerState.sprinting = !!(sprint && speed)
  playerState.speed = speed
  leak.visible = personal.visible = playerState.entrance === 2
  const nearest = playerState.out
    ? portals.reduce(
        (p, v, i) => (Math.abs(v - playerState.z) < Math.abs(portals[p] - playerState.z) ? i : p),
        0,
      )
    : playerState.entrance
  lobbyLeaves.forEach((d, i) => (d.visible = i === nearest))
  if (!interior.flatWorld) drawCar()
  playerState.y = riding() ? ground() : T.MathUtils.damp(playerState.y, ground(), 24, dt)
  if (!interior.resting) playerState.eye = T.MathUtils.damp(playerState.eye, crouch ? 1 : 1.58, 10, dt)
  let o = entrances[playerState.entrance],
    Y = height(),
    L = (playerState.landing - 1) * 3,
    open = playerState.out || playerState.shop
  let shake = riding() && activeLift().mode === 'travel' ? 0.004 : 0
  cam.position.set(
    playerState.x + shake * Math.cos(clock * 52),
    playerState.y +
      (session.started
        ? playerState.eye +
          ((Math.sin(phase) * speed * 0.012 + Math.sin(clock * 2) * 0.008) * prefs.bob) / 100 +
          shake * Math.sin(clock * 62)
        : 1.47),
    session.started ? playerState.z : o - 1.26,
  )
  if (game.jump && !session.paused) {
    game.jump = Math.max(0, game.jump - dt)
    cam.position.y += 0.35 * Math.sin((PI * game.jump) / 0.55)
  }
  if (game.shake && interior.flatWorld?.num === 152)
    cam.position.y += 0.009 * game.shake * Math.sin(clock * 59)
  if (mobile) {
    const rest = interior.resting
    const exit = $('leaveMode')
    exit.hidden = rest ? rest.goal === 0 : !game.hidden
    $('actions').classList.toggle('resting', !!rest)
    const label = rest && !rest.closet ? 'ВСТАТЬ' : 'ВЫЙТИ'
    if (exit.textContent !== label) exit.textContent = label
    $('mapKey').hidden = !playerState.out || playerState.shop || prefs.map
  }
  if (interior.resting?.to) restFrame(session.paused ? 0 : dt)
  if (!session.started) cam.rotation.set(-0.018, 0.016, 0)
  cam.fov = session.started ? +$('fov').value + (sprint && speed ? 6 : 0) : innerWidth < innerHeight ? 76 : 68
  cam.updateProjectionMatrix()
  // Lower the hands in the narrow passage before they meet a wall.
  let clearance = 1
  if (interior.flatWorld || (!open && playerState.landing === 1 && playerState.x > 4 && local() < -1.25)) {
    const heading = cam.rotation.y
    for (let i = 1; i <= 8; i++) {
      const distance = i * 0.081
      if (
        !allowed(playerState.x - distance * Math.sin(heading), playerState.z - distance * Math.cos(heading))
      ) {
        clearance = 0.28 + (0.72 * (i - 1)) / 8
        break
      }
    }
  }
  const ease = T.MathUtils.damp
  stride = ease(stride, ((speed / 4.55) * prefs.bob) / 100, 7, dt)
  raise = ease(raise, playerState.torch ? 1 : 0, 12, dt)
  turnY = ease(
    turnY,
    clamp(((playerState.prevYaw - cam.rotation.y) / Math.max(dt, 0.008)) * 0.042, -0.205, 0.205),
    10,
    dt,
  )
  turnX = ease(
    turnX,
    clamp(((playerState.prevPitch - cam.rotation.x) / Math.max(dt, 0.008)) * 0.036, -0.15, 0.15),
    11,
    dt,
  )
  playerState.prevPitch = cam.rotation.x
  playerState.prevYaw = cam.rotation.y
  const sway = Math.sin(phase * 0.5) * stride,
    breath = Math.sin(clock * 1.93) * (playerState.steady > clock ? 0.18 : 1),
    bob = Math.cos(phase) * stride
  const touchReach = Math.sin(PI * playerState.reach) ** 2
  const ext = interior.flatWorld?.studio ? 0 : touchReach,
    press = interior.flatWorld?.studio ? 0 : Math.sin(PI * playerState.reach) ** 0.72
  const span = clamp(cam.aspect * 1.18, 0.53, 1)
  const framing = clamp(Math.tan((cam.fov * PI) / 360) / 0.727, 0.68, 1.08)
  if (wardrobeOwner !== playerState.character) dressSleeves()
  arms.visible = session.started && playerState.phoneLift < 0.49
  arms.scale.set(clearance * framing, clearance * framing, clearance)
  arms.position.set(0.007 * sway, 0.005 * breath + 0.012 * bob, 0).multiplyScalar(clearance)
  arms.position.y -= clearance * 0.36 * T.MathUtils.smoothstep(playerState.phoneLift, 0, 0.49)
  playerState.handSway = sway
  const held = playerState.equipped === 'flashlight'
  dip = clamp(dip + (held === flashRig.visible ? -1 : 1) * dt * 6, 0, 1)
  if (dip === 1) flashRig.visible = held
  const left = hands[0],
    torchHand = hands[1]
  torchHand.visible = flashRig.visible
  freeRight.hand.visible = !torchHand.visible
  const right = torchHand.visible ? torchHand : freeRight.hand
  // Mirror the same rest transform. Only the gait is half a cycle apart.
  function rest(hand, side, swing, reach) {
    hand.position.set(
      side * 0.186 * span * (1 - 0.78 * reach),
      -0.215 + 0.204 * reach + 0.018 * swing,
      -0.373 - 0.211 * reach - 0.061 * swing,
    )
    hand.rotation.set(
      0.24 + 0.08 * swing - 0.14 * reach,
      side * (0.28 - 0.23 * reach) + turnY * 0.41,
      -side * (0.47 - 0.38 * reach + 0.09 * swing),
    )
  }
  rest(left, -1, sway, ext)
  if (!torchHand.visible) rest(right, 1, -sway, 0)
  else {
    right.position.set(
      0.192 * span,
      -0.223 + 0.055 * raise - 0.02 * sway,
      -0.427 + 0.039 * sway + 0.014 * raise,
    )
    right.rotation.set(
      0.094 - 0.044 * (1 - raise) + turnX + 0.021 * sway,
      0.096 * span + turnY + 0.02 * sway,
      -0.12 - 0.07 * sway,
    )
  }
  if (interior.flatWorld?.studio && touchReach) {
    // Aim the hand along the sight ray and stop the torch just short of the surface.
    const length = clamp((interior.flatWorld.studio.reachDistance || 0.75) / clearance - 0.203, 0.219, 0.565)
    right.position.lerp(aimDelta.set(0.014, -0.026, -length), touchReach)
    right.rotation.x -= 0.117 * touchReach
    right.rotation.y -= 0.092 * touchReach
    right.rotation.z += 0.194 * touchReach
  }
  for (const [i, { chain, angles }] of digits.entries()) {
    if (i >= 5) break
    chain.forEach((bone, j) => {
      const bend = angles[j][0]
      freeRight.chains[i][j].rotation.x = bend + (i === 0 ? 0 : 0.036 * breath)
      bone.rotation.x = i === 0 ? bend * (1 - press) - 0.012 * ext : bend - 0.16 * press + 0.036 * breath
    })
  }
  right.position.y -= 0.47 * T.MathUtils.smoothstep(dip, 0, 1)
  if (playerState.torch && !session.paused) {
    playerState.charge = Math.max(0, playerState.charge - dt / 12)
    if (!playerState.charge) {
      playerState.torch = beam.castShadow = false
      $('light').classList.remove('active')
      say('Фонарик разрядился')
    }
  }
  lens.emissiveIntensity = playerState.torch ? 2.45 : 0.018
  return { nearest, o, Y, L, open }
}

function dressSleeves() {
  wardrobeOwner = playerState.character
  cloth.color.set(team[game.id ?? 0][4])
  rib.color.set(cuffs[game.id ?? 0])
}

function forearm(wrist, s) {
  drawing.root = wrist
  loftHand(
    [
      [0.34, 0.066, 0.059, 0.11 * s, -0.145],
      [0.23, 0.058, 0.056, 0.067 * s, -0.088],
      [0.12, 0.044, 0.044, 0.031 * s, -0.042],
      [0.045, 0.032, 0.029, 0.008 * s, -0.012],
      [0, 0.029, 0.023],
      [-0.029, 0.031, 0.023],
    ],
    skin,
  )
  loftHand(
    [
      [0.4, 0.077, 0.081, 0.14 * s, -0.19],
      [0.31, 0.082, 0.08, 0.102 * s, -0.129],
      [0.24, 0.073, 0.071, 0.077 * s, -0.085],
      [0.207, 0.079, 0.072, 0.062 * s, -0.079],
      [0.172, 0.063, 0.065, 0.044 * s, -0.058],
      [0.15, 0.073, 0.066, 0.037 * s, -0.052],
      [0.133, 0.06, 0.062, 0.032 * s, -0.049],
      [0.104, 0.065, 0.061, 0.024 * s, -0.036],
      [0.078, 0.049, 0.048, 0.019 * s, -0.022],
      [0.067, 0.041, 0.039, 0.017 * s, -0.019],
    ],
    cloth,
    0.043,
  )
  loftHand(
    [
      [0.086, 0.049, 0.045, 0.02 * s, -0.024],
      [0.072, 0.048, 0.044, 0.017 * s, -0.019],
      [0.033, 0.039, 0.036, 0.007 * s, -0.01],
      [0.028, 0.037, 0.034, 0.006 * s, -0.009],
      [0.027, 0.023, 0.02, 0.006 * s, -0.009],
    ],
    rib,
    0.012,
  )
  for (let j = 0; j < 3; j++)
    rim(0.008 * s + j * 0.002 * s, -0.011 - j * 0.002, 0.034 + j * 0.008, 0.038 + j * 0.0015, 0.0014, cloth)
}

// Clone transforms only. Both poses share every vertex, material and joint
// offset with the walking hand, including the character-specific cuff.
function mirroredHand(parent) {
  const source = hands[0],
    hand = source.clone()
  const copies = new Map()
  function pair(a, b) {
    copies.set(a, b)
    a.children.forEach((child, i) => pair(child, b.children[i]))
  }
  pair(source, hand)
  hand.scale.x = -1
  parent.add(hand)
  const chains = digits.slice(0, 5).map(({ chain }) => chain.map((b) => copies.get(b)))
  return { hand, chains }
}

// The walking wrist moves to the handset mount while the arm is below view.
// Only joint rotations change. The mirrored scale and the bones stay untouched.
export function phoneGrip(mount, halfWidth, halfHeight, depth) {
  const { hand, chains } = freeRight
  if (!mount) {
    if (hand.parent !== arms) {
      arms.add(hand)
      hand.rotation.order = 'XYZ'
      chains.forEach((chain, i) => chain.forEach((bone, j) => bone.rotation.set(...digits[i].angles[j])))
    }
    return
  }
  if (hand.parent !== mount) mount.add(hand)
  hand.visible = true
  hand.position.set(halfWidth + 0.032, -halfHeight + 0.009, -depth - 0.032)
  hand.rotation.set(-PI / 2, 0, -PI / 2 - 0.55, 'ZXY')
  // The fingertips rest across the rear, below the camera island.
  for (let i = 0; i < 4; i++) {
    const [root, middle, tip] = chains[i]
    root.rotation.set(-0.19, 0.065 * (i - 1.5), 0)
    middle.rotation.set(0.05, 0, 0)
    tip.rotation.set(0.14, 0, 0)
  }
  const [base, middle, tip] = chains[4]
  base.rotation.set(-0.91, -0.83, -0.21)
  middle.rotation.set(-0.35, 0.27, 0)
  tip.rotation.set(-0.32, 0.38, 0)
}

// Merge only rigid siblings. Each finger bone and the torch still move
// independently, and the mirrored hand reuses the already merged buffers.
function batchHand(group) {
  const finishes = new Map()
  for (const part of group.children) {
    if (part.isGroup) batchHand(part)
    if (!part.isMesh || !part.geometry.index || part.children.length) continue
    if (!finishes.has(part.material)) finishes.set(part.material, [])
    finishes.get(part.material).push(part)
  }
  for (const [material, parts] of finishes) {
    if (parts.length < 2) continue
    const buffers = parts.map((part) => {
      part.updateMatrix()
      return part.geometry.clone().applyMatrix4(part.matrix)
    })
    const mesh = new T.Mesh(T.mergeGeometries(buffers), material)
    mesh.receiveShadow = true
    for (const part of parts) group.remove(part)
    group.add(mesh)
  }
}

function createHands() {
  // Both hand rigs use metres and point down the camera's negative Z axis.
  drawing.root = cam

  arms = group()
  hands = []
  digits = []

  skin = microSurface(0xc28868, 'pores', 0.64)
  // Fine warm mottling on both the standard hands and the in-hand pose.
  skin.map = canvas(256, 256, (c) => {
    c.fillStyle = '#fffcf8'
    c.fillRect(0, 0, 256, 256)
    for (let i = 0; i < 2400; i++) {
      c.fillStyle = i % 3 ? '#ae634112' : '#aa493824'
      c.beginPath()
      c.arc((i * 17.814) % 256, (i * i * 9.161) % 256, 0.4 + (i % 3) * 0.55, 0, 2 * PI)
      c.fill()
    }
  })
  jointSkin = tint(skin, 0xb87859)
  nails = new T.MeshStandardMaterial({ color: 0xd9a28a, roughness: 0.5 })

  cloth = microSurface(0x323d49, 'twill', 0.91)
  rib = tint(cloth, 0x1e252e)
  dressSleeves()

  const grip = microSurface(0x393e41, 'knurl', 0.56, 0.31)
  const anodized = new T.MeshStandardMaterial({ color: 0x434b54, roughness: 0.46, metalness: 0.43 })

  const bezel = tint(anodized, 0x879099)
  lens = new T.MeshStandardMaterial({
    color: 0x8ba7ac,
    roughness: 0.28,
    metalness: 0.09,
    emissive: 0xfff3cf,
    emissiveIntensity: 0,
  })

  for (const s of [-1, 1]) {
    drawing.root = arms
    const hand = group()
    hands.push(hand)
    drawing.root = hand
    const left = s < 0
    const wrist = group(left ? 0 : 0.036, left ? 0 : -0.037, left ? 0 : 0.076)
    forearm(wrist, s)
    drawing.root = hand
    if (left) {
      loftHand(
        [
          [0.01, 0.028, 0.021],
          [-0.023, 0.036, 0.023],
          [-0.055, 0.043, 0.022],
          [-0.082, 0.041, 0.017],
          [-0.093, 0.034, 0.011],
          [-0.096, 0, 0],
        ],
        skin,
      )
      oval(0.021, -0.011, -0.043, 0.022, 0.017, 0.031, skin)
      for (let j = 0; j < 4; j++) {
        const x = 0.031 - j * 0.0203,
          k = [1, 1.09, 1, 0.8][j]
        finger(
          [x, 0.002, -0.087 + Math.abs(j - 1) * 0.004],
          [
            [-0.27 - j * 0.11, (j - 1.3) * 0.098, 0],
            [-0.48 - j * 0.14, 0, 0],
            [-0.28 - j * 0.09, 0, 0],
          ],
          [0.039 * k, 0.024 * k, 0.018 * k],
          0.0108 - j * 0.00047,
        )
        bar(x, 0.014, -0.079, x * 0.51, 0.02, -0.029, 0.0016, skin)
      }
      finger(
        [0.031, -0.008, -0.034],
        [
          [-0.49, -0.87, -0.25],
          [-0.35, 0.31, 0],
          [-0.27, 0.49, 0],
        ],
        [0.026, 0.024, 0.021],
        0.014,
        true,
      )
    } else {
      // Opposed thumb and four curled digits around the 39 mm grip.
      loftHand(
        [
          [0.093, 0.021, 0.022, 0.036, -0.039],
          [0.064, 0.026, 0.032, 0.031, -0.031],
          [0.025, 0.022, 0.039, 0.031, -0.021],
          [-0.019, 0.018, 0.032, 0.032, -0.014],
          [-0.049, 0.011, 0.021, 0.033, -0.006],
          [-0.052, 0, 0, 0.033, -0.006],
        ],
        skin,
      )
      oval(0.01, -0.031, 0.02, 0.026, 0.018, 0.042, skin)
      for (let j = 0; j < 4; j++) {
        const z = -0.036 + j * 0.0213
        finger(
          [0.032, 0.003, z],
          [
            [1.57, 0, 0.5, 'ZXY'],
            [0, 1.16, 0],
            [0, 0.98, 0],
          ],
          [0.035, 0.024, 0.018],
          0.0108 - j * 0.00035,
        )
      }
      finger(
        [0.012, -0.034, 0.042],
        [
          [0.14, 0.91, 0],
          [0.56, -0.56, 0.13],
          [0.35, -0.3, 0],
        ],
        [0.037, 0.028, 0.021],
        0.014,
        true,
      )
      drawing.root = flashRig = group()
      flashRig.visible = false
      disc(0, 0, 0.006, 0.0195, 0.185, grip)
      for (const z of [0.098, 0.089, 0.073, -0.054, -0.074, -0.083]) disc(0, 0, z, 0.0214, 0.005, anodized)
      disc(0, 0, 0.102, 0.018, 0.006, rib)
      disc(0, 0, 0.106, 0.011, 0.005, anodized)
      disc(0, 0, -0.099, 0.022, 0.04, anodized)
      for (let i = 0; i < 5; i++) disc(0, 0, -0.089 - 0.006 * i, 0.024 + i * 0.0018, 0.003, bezel)
      disc(0, 0, -0.135, 0.035, 0.048, anodized)
      for (const z of [-0.118, -0.142, -0.153, -0.16]) rim(0, 0, z, 0.034, 0.002, bezel)
      for (let i = 0; i < 10; i++) {
        const a = (i * PI) / 5
        bar(
          0.034 * Math.cos(a),
          0.034 * Math.sin(a),
          -0.143,
          0.034 * Math.cos(a),
          0.034 * Math.sin(a),
          -0.164,
          0.0026,
          anodized,
        )
      }
      disc(0, 0, -0.161, 0.031, 0.004, lens)
      disc(0, 0, -0.164, 0.011, 0.003, lens)
      oval(0, 0.021, -0.068, 0.009, 0.005, 0.011, bezel)
      hand.add(beam, beam.target, sparkles)
      beam.position.set(0, 0, -0.181)
      beam.target.position.set(0, 0, -6)
    }
  }

  for (const hand of hands) batchHand(hand)
  freeRight = mirroredHand(arms)
  drawing.root = scene

  stride = 0
  raise = 0
  turnX = 0
  turnY = 0
}

function spawn() {
  playerState.entrance = spawnPoint.entrance
  playerState.x = spawnPoint.x
  playerState.z = entrances[spawnPoint.entrance] + spawnPoint.offset
  playerState.floor = playerState.landing = spawnPoint.floor
  playerState.out = false
  playerState.shop = false
  playerState.eye = 1.58

  keys = {}
  stick = [0, 0]
  phase = 0
  run = false
  duck = false
  session.timer = 0

  height = () => floorY(playerState.floor)
  local = () => playerState.z - entrances[playerState.entrance]
  playerState.y = ground()
  cam.position.set(playerState.x, playerState.y + playerState.eye, playerState.z)
}

function bindControls() {
  $('use').onclick = () => use()

  $('light').onclick = () => {
    if (playerState.equipped !== 'flashlight') selectSlot(0)
    flash()
  }
  $('leaveMode').onclick = () => {
    if (interior.resting) use()
    else if (game.hidden) game.hidden = 0
  }

  $('run').onclick = () => {
    $('run').classList.toggle('active', (run = !run))
  }

  $('duck').onpointerdown = (e) => {
    if (prefs.crouch === 'hold') {
      $('duck').setPointerCapture(e.pointerId)
      setDuck(true)
    }
  }

  $('duck').onpointerup =
    $('duck').onpointercancel =
    $('duck').onlostpointercapture =
      () => {
        if (prefs.crouch === 'hold') resetDuck()
      }

  $('duck').onclick = () => {
    if (prefs.crouch === 'toggle') setDuck(!duck)
  }

  window.onkeydown = (ev) => {
    const code = ev.code
    if (!$('screen').hidden) {
      if (menu.binding) {
        ev.preventDefault()
        if (!ev.repeat) captureKey(code)
        return
      }
      if (code === 'Escape') {
        ev.preventDefault()
        if (!ev.repeat) play()
        return
      }
      if (code === 'Tab') {
        const items = [...$('screen').querySelectorAll('button:not([tabindex="-1"]),select,input')].filter(
          (el) => el.getClientRects().length,
        )
        if (
          (ev.shiftKey && document.activeElement === items[0]) ||
          (!ev.shiftKey && document.activeElement === items[items.length - 1])
        ) {
          ev.preventDefault()
          items[ev.shiftKey ? items.length - 1 : 0].focus()
        }
      }
      return
    }
    if (!session.started) {
      if (code === 'Escape' && !ev.repeat) panel()
      return
    }
    if (interior.crossing) {
      ev.preventDefault()
      return
    }
    if (viewing) {
      ev.preventDefault()
      if (!ev.repeat && (code === 'KeyM' || code === 'Escape')) toggleMap()
      return
    }
    if (sheet === 'phone' && code === 'KeyQ' && !ev.repeat) return closeSheet()
    if (sheet === 'phone' && /^Digit[1-5]$/.test(code)) {
      if (!ev.repeat) selectSlot(+code.slice(-1) - 1)
      return
    }
    if (matches(code, 'pack') || matches(code, 'phone') || (sheet && code === 'Escape')) {
      ev.preventDefault()
      if (!ev.repeat) {
        const dest = matches(code, 'pack') ? 'pack' : matches(code, 'phone') ? 'phone' : ''
        if (!dest || sheet === dest) closeSheet()
        else showSheet(dest)
      }
      return
    }
    if (sheet || session.paused) return
    if (code === 'Escape') {
      if (!ev.repeat) panel()
      return
    }
    if (Object.keys(binds).some((id) => matches(code, id))) ev.preventDefault()
    if (ev.repeat) return
    if (playerState.out && !playerState.shop) {
      if (code === 'KeyM') {
        ev.preventDefault()
        toggleMap()
        return
      }
    }
    // The diary HUD button is also available inside apartments.
    if (
      code === 'AltLeft' &&
      document.pointerLockElement &&
      (game.active || (playerState.out && !playerState.shop))
    ) {
      ev.preventDefault()
      session.freeCursor = true
      controls.unlock()
      return
    }
    if (!riding() && /^Digit[1-5]$/.test(code)) {
      selectSlot(+code.slice(-1) - 1)
      return
    }
    if (riding() && /^Digit[1-9]$/.test(code) && playerState.x >= 6.94) {
      requestFloor(Number(code.slice(-1)), true)
      playerState.reach = 1
    }
    keys[code] = true
    if (matches(code, 'crouchKey') && prefs.crouch === 'toggle') setDuck(!duck)
    if (matches(code, 'flash')) flash()
    if (matches(code, 'interact')) use()
  }

  window.onkeyup = (ev) => (keys[ev.code] = false)

  window.onblur = clear

  // A mouse click at a threshold uses the same current target as E and touch.
  r.domElement.addEventListener('click', (ev) => {
    if (
      ev.button === 0 &&
      ev.pointerType !== 'touch' &&
      session.started &&
      !session.paused &&
      !interior.crossing &&
      threshold()
    )
      use(true)
  })

  window.onpointerdown = (ev) => {
    if (ev.target.closest('#survival,#campaign')) return
    if (
      !session.started ||
      session.paused ||
      interior.crossing ||
      ev.target === radar ||
      ev.target.closest('button') ||
      document.pointerLockElement
    )
      return
    if (ev.target.closest('#pad')) session.padId = ev.pointerId
    else {
      session.lookId = ev.pointerId
      last = [ev.clientX, ev.clientY]
    }
    input(ev)
  }

  window.onpointermove = input

  window.onpointerup = window.onpointercancel = (ev) => {
    if (ev.pointerId === session.padId) {
      stick = [0, 0]
      $('pad').firstElementChild.style.transform = ''
      session.padId = null
    }
    if (ev.pointerId === session.lookId) session.lookId = null
  }
}

export {
  arms,
  height,
  local,
  clear,
  resetDuck,
  nearEdge,
  hitsLeaf,
  interact,
  updatePlayer,
  createHands,
  spawn,
  bindControls,
}
