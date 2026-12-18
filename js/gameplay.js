import { WB, daySeconds, advanceShipment, atPickup, pickupNotice } from './delivery.js'
import { pursue } from './pursuit.js'
import { resident, patrolSeconds } from './stairs.js'
import { newBall, kickBall, rollBall } from './pitch.js'
import { drawPortraits } from './actors.js'
import { room, mine, canControl, occupied, participating, vote, votes } from './coop.js'
import { bindRoom } from './lobby.js'
import { syncSpeed, failedTask } from './sync.js'
import { notes, bindBook } from './handbook.js'
import {
  game as g,
  team,
  displayTeam,
  level,
  combo,
  night,
  minute,
  timeLabel,
  outage,
  fastOK,
  addNoise,
  favourite,
  eat,
  spendSlot,
  fresh,
  read,
  write,
  saveKey,
  onStairs,
} from './campaign.js'
import { playerState as p, session as s, interior as h } from './state.js'
import { $, clamp, prefs } from './config.js'
import { play, controls, sound, buzz, clock, mobile } from './main.js'
import { clear } from './player.js'
import { transition } from './apartments.js'
import { requestFloor, riding, mapBuildings, stadiumPoint, entrances } from './world.js'
import {
  closeSheet,
  say,
  bag,
  fridge,
  hiddenGoods,
  hotbar,
  messages,
  order,
  speakerOn,
  quietMusic,
  showSheet,
  sheet,
  take,
  restoreOrder,
} from './ui.js'
import { catalog } from './phone.js'
const remote = (fn) =>
  room.live &&
  room.players.some(
    (player) => player !== mine() && room.poses.has(player.id) && fn(room.poses.get(player.id), player.role),
  )
const home = () => h.flatWorld?.num === 152
const stairs = () => onStairs(p, h)
const near = (x, z, r) => Math.hypot(p.x - x, p.z - z) < r
const living = () => home() && p.x > 5.9 && p.x < 11.9 && p.z > 0 && p.z < 8.7
const dark = () => outage() || (home() && h.flatWorld.studio.lights.every((l) => !l.on))
const crew = () => g.members[g.id]
const raise = (n) => (g.vibe = clamp(g.vibe + n, 0, 100))
function info(t) {
  if (mobile) t = t.replaceAll('Q', '«Команда»')
  g.log.unshift('Д' + g.day + ' · ' + timeLabel() + '  ' + t)
  g.log.length = Math.min(g.log.length, 32)
  messages.push(['Домовой чат', t, 2])
  say(t, 4300)
}
function award(t) {
  if (g.awards.includes(t)) return
  g.awards.push(t)
  sound(980, 0.45, 0.09, 'sine', 1510)
  $('medal').textContent = '✦   ДОСТИЖЕНИЕ   /   ' + t
  $('medal').hidden = false
  clearTimeout(medalTimer)
  medalTimer = setTimeout(() => ($('medal').hidden = true), 3600)
}
let medalTimer
function xp(i = g.id, n = 2) {
  const l = level(i),
    m = g.members[i]
  m.xp += n
  m.lastActivity = g.elapsed
  m.tilt = Math.max(0, m.tilt - 11)
  if (level(i) > l) info(team[i][0] + ' · Уровень ' + level(i) + ' / 5')
}
function paid(n) {
  g.stats.earned += n
  h.balance += n
  xp()
  info('Получено ' + n + ' ₽')
}
function switchTo(i) {
  if (!g.selected.includes(i) || !canControl(i)) return
  g.id = i
  p.character = team[i][0]
  if (i !== 0) spendSlot(bag, 'key152')
  else if (!bag.includes('key152') && !hiddenGoods.includes('key152') && !fridge.includes('key152')) {
    if (!take('key152')) {
      fridge.push(bag[9])
      bag[9] = 'key152'
      say('Последний предмет перенесён в холодильник')
    }
  }
  hotbar()
}
function checkpoint() {
  const data = {
    ...g,
    fast: false,
    event: null,
    task: null,
    patrol: 0,
    chase: null,
    stuck: false,
    shake: 0,
    hidden: 0,
    wardrobe: false,
  }
  const saved = write(room.live ? 'zvezda.coop.checkpoint' : saveKey, {
    data,
    bag,
    fridge,
    hiddenGoods,
    order,
    balance: h.balance,
    charge: p.charge,
    hoist: p.hoist,
    peephole: p.peephole,
    locked: h.locked152,
  })
  info(saved ? 'Контрольная точка · квартира 152' : 'Сохранение недоступно')
}
function launch(saved) {
  Object.assign(
    g,
    room.live
      ? fresh(
          room.players.map((p) => p.role),
          room.pace,
          'normal',
        )
      : saved?.data || fresh([...selection], pace, mode),
  )
  if (room.live) g.id = mine().role
  g.hudAt = 0
  if (saved) {
    for (const [dest, src] of [
      [bag, saved.bag],
      [fridge, saved.fridge],
      [hiddenGoods, saved.hiddenGoods],
    ])
      dest.splice(0, dest.length, ...src)
    Object.assign(p, { charge: saved.charge, hoist: saved.hoist, peephole: saved.peephole })
    h.balance = saved.balance
    restoreOrder(saved.order)
  }
  switchTo(g.id)
  s.started = true
  hidePanel()
  $('survival').hidden = false
  play()
  transition(152)
  if (saved) h.locked152 = saved.locked
  if (!saved && mobile) info('Нажми «Команда» для дел рядом. Открой дневник значком книги.')
  else if (!saved) info('100 дней без жалоб. Q · дела рядом, J · дневник выживания. Не забывай есть!')
  paintHud()
}
function finish(reason) {
  if (g.ending) return
  document.querySelectorAll('dialog[open]').forEach((d) => d.close())
  playingTask = false
  actions = []
  const win = !reason,
    legend = win && g.secrets.cat && g.secrets.raid && g.secrets.fire
  g.ending = win
    ? legend
      ? 'Легенды Звёздной'
      : 'Тихие выжившие'
    : g.day === 99
      ? 'Спалились на финише'
      : 'Звонок родителям'
  if (win) write('zvezda.win', true)
  g.fast = false
  g.event = null
  g.task = null
  g.active = false
  const a = g.stats
  panel(
    win ? 'ПОБЕДА   /   100 ДНЕЙ' : 'ПОРАЖЕНИЕ   /   ДЕНЬ ' + g.day,
    g.ending,
    '<p>' +
      (reason || 'Пари выиграно. Звёздная запомнит эту зиму.') +
      '</p><div class="statline">Вайб ' +
      Math.ceil(g.vibe) +
      '% · Секреты ' +
      Object.keys(g.secrets).length +
      '/3 · Жалобы ' +
      a.visits +
      '<br>Заработано ' +
      a.earned +
      ' ₽ · Заказы ' +
      a.orders +
      ' · Обеды ' +
      a.meals +
      '<br>Уборки ' +
      a.cleans +
      ' · Проверки пройдены ' +
      a.saves +
      '<br>' +
      displayTeam.map(([i, n]) => n + ' ' + level(i)).join(' · ') +
      '</div><p>' +
      g.awards.join('  /  ') +
      '</p>' +
      (win ? '<p>Открыты бесконечный режим и хардкор.</p>' : '') +
      button('В главное меню', () => location.reload(), 'red'),
    false,
  )
}
const milestones = {
  10: 'Бабушка купила слуховой аппарат. Слышимость ×1,5.',
  20: 'Барсик поселился на шестом этаже. Неси сосиски!',
  30: 'На седьмом ремонт. Перфоратор скроет шум, но бабушка идёт наверх.',
  45: 'В 03:00 замри в темноте на три минуты. Ищи дневник на лестнице.',
  50: 'На лавке дежурят соседки. Днём обходи их стороной.',
  70: 'Первый снег. Запасайтесь батарейками.',
  75: 'Авария сети! Трое суток без электричества.',
  78: 'Электричество вернулось.',
  90: 'Гирлянды зажглись. До Нового года десять дней.',
  99: 'Последняя вечеринка? Сегодня полиция рядом.',
  100: 'Последние сутки. Запусти салют с балкона!',
}
function dawn() {
  if (g.day === 100 && g.mode !== 'endless') return finish()
  g.seconds -= daySeconds
  g.day++
  g.visitAt = 28 + Math.random() * 50
  g.sale = false
  g.drill = false
  g.rides = 0
  g.weather = g.day >= 70 ? 'Снег' : g.day % 5 === 0 ? 'Туман' : g.day % 3 === 0 ? 'Гроза' : 'Морось'
  g.phone = Math.min(100, g.phone + 50)
  for (const m of g.members) m.xp++
  if (g.day % 15 === 0) {
    g.stash = true
    info('Под трибуной стадиона школы №362 спрятан пакет. Ищи у боковой линии.')
  }
  if (milestones[g.day]) {
    g.fast = false
    info(milestones[g.day])
  }
  if (g.day === 30) {
    g.drill = true
    investigate()
  }
  if (outage()) {
    h.tvOn = h.consoleOn = false
    quietMusic()
  }
  if (g.day % 10 === 0) checkpoint()
}
function incident(type, seconds, title, goal) {
  if (g.event || g.ending) return
  g.fast = false
  g.event = { type, left: seconds, title, goal }
  info(title + ' · ' + goal)
  sound(430, 0.6, 0.14, 'triangle', 160)
}
function emergency() {
  g.stars = 5
  g.patrol = 0
  g.event = null
  incident(
    'police',
    60,
    'Участковый и родители',
    'Шкаф: улики и друзья. Убери мусор до 30%, выключи звук и ответь у двери.',
  )
}
function investigate() {
  if (g.chase || g.patrol || g.event || g.decoy) return
  g.fast = false
  g.away = 0
  g.patrol = patrolSeconds + (g.wire ? 8 : 0) + (g.secrets.cat ? 10 : 0)
  g.stats.visits++
  g.cool.granny = g.elapsed + 120
  if (g.secrets.cat) sound(450, 0.6, 0.1, 'sine', 880)
  if (g.wire) sound(1080, 0.25, 0.12, 'square', 370)
  info(
    (g.secrets.cat ? 'Барсик мяукает! +10 с. ' : '') +
      (g.wire ? 'Банки звенят! +8 с. ' : '') +
      'Бабушка вышла из №145.',
  )
}
function strike() {
  g.fast = false
  g.shake = 1.1
  buzz(180)
  navigator
    .getGamepads?.()?.[0]
    ?.vibrationActuator?.playEffect('dual-rumble', {
      duration: 250,
      strongMagnitude: 0.65,
      weakMagnitude: 0.35,
    })
    ?.catch(() => {})
}
function escalate() {
  g.away = 0
  g.heat = 0
  g.stars = Math.min(5, g.stars + 1)
  if (g.stars <= 2) {
    strike()
    info('Бабушка стучит по батареям в №145. Тише!')
  }
  if (g.stars === 3) investigate()
  if (g.stars === 4) {
    g.patrol = 0
    g.fast = false
    sound(320, 0.62, 0.1)
  }
  if (g.stars === 4) info('В кв. 152 устроили притон! Вызываю участкового! · Объявление у почтовых ящиков')
  if (g.stars === 5) emergency()
}
function resolved() {
  g.stats.saves++
  g.event = null
  p.detained = false
  g.wardrobe = false
  g.hidden = 0
  g.heat = 0
  g.stars = Math.min(2, g.stars)
  xp()
  raise(6)
  info('Пронесло! +6 к вайбу')
}
function answer() {
  const e = g.event
  if (!e) return
  if (e.type === 'mom') {
    if (!living() || g.noise > 1 || !g.hidden || g.mess > 30 || !near(8, 5, 3))
      return info('Нужен чистый угол гостиной, тишина и пустой кадр.')
  } else if (e.type === 'neighbor') {
    if (g.id !== 0) return info('Отвечать придётся Дане')
    return startTask(
      'Убедить соседа',
      1,
      () => resolved(),
      () => (room.live && !room.host ? failedTask() : finish('Сосед позвонил родителям.')),
      level() * 0.045,
    )
  } else {
    if (!home() || !near(4.57, 12, 2.6)) return info('Подойди к входной двери №152')
    if (e.type === 'hold')
      return startTask(
        'Задержи дыхание',
        2,
        () => resolved(),
        () => {
          g.event = null
          escalate()
        },
      )
    if (
      !(g.hidden && g.wardrobe && g.noise < 5) ||
      (e.type === 'police' && g.mess > 30) ||
      (e.type === 'inspector' && g.id !== 0)
    )
      return info('Не готово. Проверь требования над таймером.')
  }
  resolved()
}
function events(dt, sim) {
  if (g.patrol && !g.chase) {
    g.patrol = Math.max(0, g.patrol - sim)
    if (!g.patrol && !g.event) {
      sound(164, 0.35, 0.14, 'sawtooth', 68)
      buzz(80)
      if (h.locked152) {
        info('Бабушка дёрнула ручку. Заперто!')
        g.cool.granny = g.elapsed + 90
      } else
        incident(
          'hold',
          10 + g.wall,
          'Ручка шевелится',
          'К двери №152! Задержи дыхание через Q или поверни ключ.',
        )
      g.wall = 0
    }
  }
  const e = g.event
  if (e) {
    e.left -= dt
    if (e.type === 'hold' && h.locked152) return resolved()
    if (['mom', 'inspector'].includes(e.type) && g.mess > 70) return finish('Бардак выдал компанию.')
    if (e.type === 'neighbor' && g.id === 0 && e.left > 6) p.detained = true
    if (e.left <= 0) {
      if (e.type === 'hold') {
        if (playingTask) resume()
        g.event = null
        escalate()
      } else finish(e.title + ' · время вышло')
    }
    return
  }
  if (g.stars === 3 && !g.away && !g.decoy && !g.patrol && g.elapsed > (g.cool.granny || 0)) {
    investigate()
    g.cool.granny = g.elapsed + 120
  }
  if (g.chase || g.patrol || g.task || g.stuck) return
  if (
    g.day > 1 &&
    (home() || remote((q) => q.zone === 152)) &&
    !g.freeze &&
    g.seconds > (g.visitAt || 47) &&
    g.seconds < 100 &&
    g.day % 4 === 2 &&
    g.lastDay.inspection !== g.day
  ) {
    g.lastDay.inspection = g.day
    if (Math.random() < 0.5 && g.selected.includes(0))
      incident('inspector', 15, 'Проверка счётчиков', 'В шкаф — обувь и друзей. Даня отвечает у двери.')
    else incident('mom', 25, 'Видеозвонок мамы', 'Спрячь друзей, убери гостиную до 30% и ответь в тишине.')
  }
  if (g.seconds > 101 && g.seconds < 150 && !g.sale && g.day % 3 === 1 && g.lastDay.sale !== g.day) {
    g.sale = true
    g.fast = false
    g.lastDay.sale = g.day
    info('Пятёрочка · −70% до 22:00 в магазине и приложении!')
  }
  const drill = resident(7, g.elapsed)
  const encounter = (q) => Math.hypot(q.x - drill.x, q.y - drill.y, q.z - entrances[2] - drill.z) < 1.85
  if (
    g.elapsed > g.nextVisit &&
    !g.event &&
    ((stairs() && p.entrance === 2 && !riding() && g.id === 0 && encounter(p)) ||
      remote((q, i) => i === 0 && q.zone === 2 && !q.ride && encounter(q)))
  ) {
    g.nextVisit = g.elapsed + 90
    incident('neighbor', 9, 'Даню узнали', 'Убеди соседа через Q, пока он не позвонил родителям.')
    if (g.event?.type === 'neighbor') g.event.spot = drill
  }
  const runningPast = remote(
    (q) => q.zone === 2 && q.floor === 1 && q.x > 3 && !q.ride && q.moving && !q.crouch,
  )
  if (
    g.stars === 4 &&
    ((stairs() && p.landing === 1 && p.x > 3 && !riding()) || runningPast) &&
    g.lastDay.camp !== g.day
  ) {
    g.lastDay.camp = g.day
    if ((p.speed > 1.3 || runningPast) && !g.decoy) escalate()
    else say('Бабушка у ящиков. Пройди на цыпочках.')
  }
  if (
    g.day >= 50 &&
    !night() &&
    ((p.out && near(16.42, -13, 4)) ||
      remote((q) => q.zone === 'street' && Math.hypot(q.x - 16.42, q.z + 13) < 4)) &&
    g.lastDay.bench !== g.day
  ) {
    g.lastDay.bench = g.day
    escalate()
  }
}
function bots(dt) {
  for (const [i, m] of g.members.entries()) {
    if (!participating(i)) continue
    m.food = Math.max(0, m.food - dt * (i === 5 ? 0.155 : 0.112))
    m.tilt = clamp(
      m.tilt + dt * (m.food < 22 ? 0.44 : g.elapsed - (m.lastActivity || 0) > 150 ? 0.078 : 0.018),
      0,
      100,
    )
    if (m.food < 28 && i !== g.id && !(room.live && occupied(i)) && !outage()) {
      const n = fridge.findIndex((id) => catalog[id]?.shop <= 1 && !['zephyr', 'sausages'].includes(id))
      if (n >= 0 && g.elapsed >= (g.nextMeal || 0)) {
        eat(fridge.splice(n, 1)[0], i)
        m.eating = g.elapsed + 7
        g.nextMeal = m.eating
      }
    }
  }
  if (g.elapsed < g.nextBot || g.hidden || g.freeze) return
  g.nextBot = g.elapsed + 43 + Math.random() * 52
  const index = Math.floor(Math.random() * 6)
  if (room.live && (!room.bots || occupied(index))) return
  const m = g.members[index]
  if (m.tilt >= 70) {
    if (index === 4 && level(4) === 5) return
    addNoise(34)
    info(team[index][0] + ' в тильте. Нужна смена занятия!')
  } else if (index === 1) {
    g.juggle = 2
    addNoise(20)
    sound(145, 0.28, 0.14)
    info('Кирилл чеканит мяч…')
  } else if (index === 4 && !outage() && !g.broken && !g.wardrobe && g.vibe < 60) {
    g.botGame = 12
    h.consoleOn = h.tvOn = true
  }
}
export function frameGame(elapsed) {
  if (!g.active || g.ending || (!room.live && (h.crossing || (s.paused && !sheet && !playingTask)))) return
  const dt = Math.min(0.5, elapsed)
  if (sheet === 'phone') {
    g.phone = clamp(g.phone + (g.wifi ? 1 : g.id === 4 ? -0.09 : -0.18) * dt, 0, 100)
    if (!g.phone) {
      $('compose').close()
      $('handbook').close()
      closeSheet()
    }
  }
  if (room.live && !room.host) {
    p.detained = g.event?.type === 'neighbor' && g.id === 0 && g.event.left > 6
    if (playingTask && g.task) tickTask(dt)
    if (clock >= g.hudAt) {
      g.hudAt = clock + 0.16
      paintHud()
    }
    return
  }
  syncSpeed()
  const ball = (g.pitch ??= newBall())
  const [cx, cz] = stadiumPoint
  if (p.out && p.speed && p.sprinting) kickBall(ball, p.x - cx, p.z - cz, 0, false)
  remote((q) => q.zone === 'street' && q.run && q.moving && kickBall(ball, q.x - cx, q.z - cz, 0, false))
  if (rollBall(ball, dt)) {
    raise(3)
    info('Гол! +3 к вайбу')
    sound(540, 0.4, 0.12, 'sine', 1050)
  }
  if (!fastOK() || order?.time === 0) g.fast = false
  if (g.build) {
    g.build = Math.max(0, g.build - dt)
    if (!g.build) {
      g.wall = level(2) >= 4 ? 24 : 12
      xp(2)
      info('Баррикада готова · +' + g.wall + ' с')
    }
  }
  if (g.trash > 2) g.mess = Math.min(100, g.mess + dt * 0.035)
  const sim = dt * (g.fast ? 4 : 1),
    delta = sim * g.pace
  g.elapsed += sim
  g.seconds += delta
  if (advanceShipment(order, delta)) {
    g.fast = false
    g.delivery = true
    messages.push(['Wildberries', pickupNotice, 1])
    say(pickupNotice, 4500)
    sound(860, 0.26, 0.12)
  }
  p.detained = false
  if (g.seconds >= daySeconds) dawn()
  if (g.ending) return
  if (g.stats.meals >= 12) award('Шеф-повар Звёздной')
  for (const key of [
    'away',
    'hidden',
    'decoy',
    'shake',
    'thunder',
    'muted',
    'botGame',
    'fire',
    'blackout',
    'ballTime',
    'juggle',
  ])
    g[key] = Math.max(0, (g[key] || 0) - sim)
  if (g.seconds >= 150) g.sale = false
  if (g.seconds >= 120) g.drill = false
  if (
    !g.stars &&
    !g.away &&
    !g.patrol &&
    !g.event &&
    g.seconds > 12 &&
    g.seconds < 68 &&
    g.lastDay.walk !== g.day
  ) {
    g.away = (78 - g.seconds) / g.pace
    g.lastDay.walk = g.day
    g.fast = false
    info('Бабушка вышла за покупками. Ключ от подвала остался в №145.')
  }
  if (g.weather === 'Гроза' && !g.thunder && Math.random() < dt / 35) {
    g.thunder = 8
    g.fast = false
    sound(95, 2, 0.23, 'sawtooth', 24)
    say('Гром заглушает шум · 8 с')
  }
  if (g.drill && Math.floor(g.elapsed / 7) !== Math.floor((g.elapsed - sim) / 7))
    sound(93, 1, 0.055, 'sawtooth', 142)
  if (g.day >= 45 && night() && Math.random() < dt / 38) sound(110, 2, 0.09, 'triangle', 20)
  if (g.day >= 45 && g.seconds >= 225 && g.seconds < 231 && g.lastDay.curfew !== g.day && !g.event) {
    g.lastDay.curfew = g.day
    g.fast = false
    g.freeze = 180
    info('Час Х · замри на 180 секунд в темноте без фонаря. Движение отменит бонус.')
  }
  if (g.freeze) {
    if (
      remote((q) => !q.dark || q.moving || q.beam || q.item === 'phone') ||
      p.speed ||
      p.torch ||
      g.jump ||
      sheet === 'phone' ||
      !dark() ||
      g.noise > 2
    )
      g.freeze = 0
    else {
      g.seconds -= delta
      g.freeze -= dt
      if (g.freeze <= 0) {
        g.freeze = 0
        raise(55)
        award('Час Х')
        g.courage = true
      }
    }
  }
  if (g.day >= 45 && g.seconds >= 213 && g.seconds < 225 && g.lastDay.curAlert !== g.day) {
    g.lastDay.curAlert = g.day
    g.fast = false
    info('Скоро 03:00. В Q выключи весь свет и замри.')
  }
  if (
    !g.away &&
    !g.chase &&
    (h.flatWorld?.num === 145 || remote((q) => q.zone === 145)) &&
    !h.distraction &&
    !g.decoy &&
    g.elapsed > (g.cool.raid || 0) &&
    !g.patrol &&
    g.stars !== 4
  ) {
    g.cool.raid = g.elapsed + 20
    escalate()
    info('Бабушка заметила свет в прихожей!')
  }
  bots(delta)
  const media = h.tvOn || speakerOn
  const gamer = g.id === 4 || remote((q, i) => i === 4 && q.zone === 152)
  if (!g.botGame && g.wasBot) {
    h.consoleOn = h.tvOn = false
  }
  g.wasBot = !!g.botGame
  if (media && !outage()) {
    addNoise((speakerOn ? 9 : 6) * sim)
    raise((h.consoleOn && gamer ? 0.34 : 0.17) * delta)
    if (h.consoleOn) g.members[4].lastActivity = g.elapsed
    if (h.consoleOn && gamer && level(4) < 5 && g.members[4].tilt > 55 && Math.random() < dt / 16) {
      addNoise(40)
      info('Артемий закричал на весь дом!')
    }
    if (Math.random() < dt / 600) {
      g.broken = true
      h.tvOn = h.consoleOn = false
      info('Перегорела проводка. Нужен ремонт.')
    }
  }
  const hungry = g.members.filter((m) => m.food < 22).length
  raise(
    -delta *
      ((0.042 + (g.mess > 70 ? 0.14 : 0) + hungry * 0.037) *
        ((dark() && g.id === 3) || remote((q, i) => i === 3 && q.dark) ? 2 : 1) *
        (p.calm > clock ? 0.6 : 1)),
  )
  if (!g.vibe) return finish('Вайб иссяк. Друзья разругались и ушли домой.')
  // Residual apartment noise fades without alerting Granny once everyone leaves.
  if (g.noise > 5 && (home() || remote((q) => q.zone === 152))) {
    g.quiet = 0
    const hearing =
      (g.day >= 10 || g.mode === 'hard' ? 1.5 : 1) *
      (g.muted ? 0.5 : 1) *
      (g.away || g.decoy || g.thunder || g.drill ? 0 : 1)
    g.heat += g.noise * sim * 0.09 * hearing * (g.courage ? 0.9 : 1)
    if ((g.id === 3 || remote((q, i) => i === 3)) && g.heat >= 68 && !g.warned) {
      favourite(3)
      g.warned = true
      info('Костя: «Она берёт гаечный ключ!»')
    }
    if (g.heat >= 100 && g.stars < 5) {
      g.warned = false
      escalate()
    }
  } else {
    g.quiet += delta
    g.heat = Math.max(0, g.heat - sim)
    if (g.quiet >= 600 && !g.event) {
      g.quiet = 0
      g.stars = 0
      g.patrol = 0
      award('Ниндзя 6-го этажа')
    }
  }
  g.noise = Math.max(0, g.noise - 4.6 * sim)
  pursue(dt, info, () => {
    g.patrol = 0
    g.decoy = 0
    if (g.event?.type === 'hold') g.event = null
    raise(-8)
    escalate()
    info('Бабушка поймала вас! −8 к вайбу')
  })
  events(dt, sim)
  if (g.task && playingTask) tickTask(dt)
  if (!g.ending && (!g.hudAt || clock >= g.hudAt)) {
    g.hudAt = clock + 0.16
    paintHud()
  }
}

let actions = [],
  playingTask = false,
  selection = new Set([0, 1, 2, 3, 4, 5]),
  pace = 1,
  mode = 'normal'
const button = (text, fn, cls = '') =>
  '<button class="' + cls + '" data-do="' + (actions.push(fn) - 1) + '">' + text + '</button>'
function hidePanel() {
  $('campaign').hidden = true
  actions = []
}
function resume(next) {
  hidePanel()
  playingTask = false
  g.task = null
  if (!s.started || g.ending) return
  s.paused = false
  if (typeof next === 'function') next()
  if (!s.paused && !g.ending) play()
}
function panel(tag, title, html, close = true) {
  if (s.started) {
    s.paused = true
    controls.enabled = false
    clear()
    if (document.pointerLockElement) controls.unlock()
  }
  const el = $('campaign')
  el.hidden = false
  el.innerHTML =
    '<article><header><small>' +
    tag +
    '</small>' +
    (close ? button('×', resume, 'exit') : '') +
    '</header><h2>' +
    title +
    '</h2>' +
    html +
    '</article>'
}
let fullLength = false
function setup() {
  const panelScroll = $('campaign').querySelector('.portrait')?.closest('article').scrollTop || 0
  actions = []
  const shared = read('zvezda.coop.checkpoint')
  const saved = read(saveKey),
    won = read('zvezda.win')
  const choice = (label, on, fn) =>
    button(
      label,
      () => {
        fn()
        setup()
      },
      on ? 'chosen' : '',
    )
  panel(
    'ЗВЁЗДНАЯ 22   /   КВ. 152',
    'Кто в деле?',
    button(
      fullLength ? 'Портреты' : 'В полный рост',
      () => {
        fullLength = !fullLength
        setup()
      },
      'previewSize',
    ) +
      '<p>Выбери от 1 до 6 героев. Остальные останутся в квартире под управлением игры.</p><div class="squad">' +
      displayTeam
        .map(([i, name, perk, risk]) =>
          choice(
            '<canvas class="portrait" width="300" height="340" aria-hidden="true"></canvas><b>' +
              name +
              '</b><span>' +
              perk +
              '</span><em>' +
              risk +
              '</em>',
            selection.has(i),
            () => (selection.has(i) ? selection.size > 1 && selection.delete(i) : selection.add(i)),
          ),
        )
        .join('') +
      '</div><p>Длина суток</p><div class="row3">' +
      choice('Стандартный · 5 мин', pace === 1, () => (pace = 1)) +
      choice('Быстрый · 2:30', pace === 2, () => (pace = 2)) +
      '</div>' +
      (won
        ? '<div class="row3">' +
          ['normal', 'endless', 'hard']
            .map((m, i) => choice(['100 дней', 'Бесконечный', 'Хардкор'][i], mode === m, () => (mode = m)))
            .join('') +
          '</div>'
        : '') +
      '<footer>' +
      button('Начать · ' + selection.size + ' из 6', () => launch(), 'red') +
      (saved?.data ? button('Продолжить · день ' + saved.data.day, () => launch(saved)) : '') +
      (shared?.data
        ? button('С ботами · сетевой день ' + shared.data.day, () => {
            shared.data.selected = team.map((_, i) => i)
            launch(shared)
          })
        : '') +
      '</footer>',
  )
  drawPortraits($('campaign').querySelectorAll('.portrait'), fullLength)
  $('campaign').querySelector('article').scrollTop = panelScroll
}
const chat = [
  'Даня|Родители уехали. Сотню дней квартира наша. Только не топайте.',
  'Кирилл|Ставлю мяч, что нас выселят ещё до завтрака.',
  'Костя|Тише. Из 145-й слышно, как она достаёт гаечный ключ.',
  'Демьян|А если обклеить дверь лотками для яиц?',
  'Артемий|А если выиграть сто вечеров подряд? Без жалоб и звонков маме.',
  'Борик|Спорим! Я за едой. Ночью поднимем её на верёвке.',
  'Даня|Договорились. Сто дней, шесть друзей и ни одного звонка родителям.',
]
function story(n = 2) {
  actions = []
  panel(
    'kokogram   /   6 в сети',
    'Чат пацанов · 152',
    chat
      .slice(0, n)
      .map((line) => {
        const [sender, t] = line.split('|')
        return '<div class="bubble"><b>' + sender + '</b> ' + t + '</div>'
      })
      .join('') +
      '<footer>' +
      button(
        n >= 7 ? 'Принимаю пари' : n === 2 ? 'А что скажут соседи?' : 'Как продержаться сто дней?',
        n >= 7
          ? () => {
              hidePanel()
              $('mode').showModal()
            }
          : () => story(n + 3),
        'red',
      ) +
      '</footer>',
  )
  $('campaign').firstChild.scrollTop = 9999
}
function paintHud() {
  const m = crew(),
    e = g.event
  $('switchHero').hidden = room.live || g.selected.length < 2
  $('switchHero').disabled = g.event?.type === 'neighbor'
  $('skill').title = team[g.id][1]
  $('summary').textContent =
    'Д' + g.day + '  ' + timeLabel() + '   ·   ' + p.character + ' ' + level() + '   ·   ' + h.balance + ' ₽'
  $('meters').innerHTML = ['Шум', 'Вайб', 'Еда', 'Тильт', 'Хлам']
    .map((n, i) => {
      const v = Math.ceil([g.noise, g.vibe, m.food, m.tilt, g.mess][i])
      return (
        '<span style="--pct:' +
        v +
        '%;--bar:' +
        ['#ff906a', '#68dbbc', '#f6c56f', '#d996d9', '#dfab84'][i] +
        '">' +
        n +
        ' ' +
        v +
        '</span>'
      )
    })
    .join('')
  $('stars').textContent =
    '★'.repeat(g.stars) +
    '☆'.repeat(5 - g.stars) +
    '  ' +
    (g.thunder ? 'Гром' : g.drill ? 'Ремонт' : outage() ? 'Авария' : g.weather)
  $('speedup').textContent = room.live ? '×4 ' + votes() + '/' + room.players.length : '×4'
  $('speedup').classList.toggle('chosen', room.live ? !!mine()?.vote : g.fast)
  $('speedup').disabled = !fastOK() || order?.time === 0 || !!g.freeze
  const notice = e
    ? e.title + ' · ' + Math.ceil(e.left) + ' с — ' + e.goal
    : g.stuck
      ? 'Лифт застрял · Q → диспетчер'
      : g.chase
        ? 'Бабушка гонится за вами! Спрячьтесь!'
        : g.patrol
          ? 'Бабушка идёт · ' + Math.ceil(g.patrol) + ' с'
          : g.freeze
            ? 'Час Х · ' + Math.ceil(g.freeze) + ' с'
            : g.sale
              ? 'Пятёрочка −70% до 22:00'
              : g.id === 3
                ? 'Тепловой след · ' +
                  (g.away
                    ? 'во дворе'
                    : g.stars === 4
                      ? 'почта'
                      : g.seconds < 90
                        ? 'кухня №145'
                        : 'спальня №145')
                : ''
  $('alarm').hidden = !notice
  $('alarm').textContent = mobile ? notice.replaceAll('Q', '«Команда»') : notice
}
let taskWin, taskLose
function startTask(title, count, win, lose, width = 0.13) {
  actions = []
  g.fast = false
  playingTask = true
  g.task = { t: 0, count, width, goal: 0.55, progress: 0 }
  taskWin = win
  taskLose = lose
  panel(
    mobile ? 'ТОЧНОСТЬ   /   КАСАНИЕ' : 'ТОЧНОСТЬ   /   ПРОБЕЛ',
    title,
    '<p>Нажми в зелёной зоне. Попаданий подряд — ' +
      count +
      '.</p><div id="pulse"><i></i><b></b></div>' +
      button('Сейчас!', hit, 'red hit'),
    false,
  )
  tickTask(0)
}
function tickTask(dt) {
  const a = g.task
  a.t += dt
  a.progress = 0.5 - 0.5 * Math.cos(a.t * 3.9)
  const target = $('pulse').firstChild
  target.style.left = (a.goal - a.width) * 100 + '%'
  target.style.width = a.width * 200 + '%'
  target.nextSibling.style.left = a.progress * 100 + '%'
  if (a.t > 10) {
    resume(taskLose)
  }
}
function hit() {
  const a = g.task
  if (!a) return
  if (Math.abs(a.progress - a.goal) > a.width) {
    resume(taskLose)
    return
  }
  if (--a.count) {
    a.goal = a.goal > 0.5 ? 0.25 : 0.73
    $('pulse').nextSibling.textContent = 'Осталось: ' + a.count
    a.t = 0
    tickTask(0)
    sound(735)
    return
  }
  resume(taskWin)
}
export function hoist() {
  if (order?.lifted || (combo(0, 5) && night())) return showSheet('collect')
  startTask(
    'Поднять заказ',
    p.hoist || (g.id === 5 && level() >= 3) ? 2 : 4,
    () => {
      if (!order) return say('Заказ уже забрали')
      order.lifted = true
      xp()
      showSheet('collect')
    },
    () => {
      addNoise(54)
      info('Пакет ударился о балкон! Попробуй снова.')
    },
  )
}
function cards() {
  actions = []
  const n = 6 + Math.floor(Math.random() * 7)
  panel(
    'ДУРАК   /   ♠ КОЗЫРЬ',
    'Отбей ' + n + ' ♥',
    '<p>Старшая карта той же масти или козырь?</p><div class="row3 cards">' +
      [[n - 1, '♥'], [n + 1, '♦'], Math.random() < 0.5 ? [n + 1, '♥'] : [7, '♠']]
        .sort(() => Math.random() - 0.5)
        .map(([v, k]) =>
          button(v + ' ' + k, () => {
            resume()
            if (k === '♠' || (k === '♥' && v > n)) {
              raise(12)
              xp()
              info('Отбился! +12 к вайбу')
            } else {
              raise(-3)
              info('Бито не той мастью!')
            }
          }),
        )
        .join('') +
      '</div>',
  )
}

const canKick = () => g.id === 1 && (stairs() || (home() && p.z > 8)) && !g.ballTime
const entrance = () => home() && p.z > 8.5 && p.x > 3.3 && p.x < 12
function kick() {
  g.ballTime = 3
  g.decoy = combo(1, 2) ? 60 : 28
  g.patrol = 0
  if (combo(1, 2) && g.wall) g.wall += 8
  if (g.event?.type === 'hold') resolved()
  xp()
  sound(145, 0.4)
  info('Бабушка пошла за мячом')
}
function barricade() {
  g.build = 1
  info('Собираю подушки…')
}
function playMatch() {
  startTask(
    'Попади в ритм',
    3,
    () => {
      raise((g.id === 4 ? 24 : 12) * (combo(3, 4) && g.seconds < 90 ? 2 : 1))
      favourite(4)
      xp()
      addNoise(13)
      info('Победа команды!')
    },
    () => {
      crew().tilt = Math.min(100, crew().tilt + 12)
      addNoise(g.id === 4 && level() < 5 ? 37 : 9)
    },
  )
}

// Keep boosts local to the player. Permanent shop upgrades still take precedence.
function skill() {
  if (!g.active || s.paused || h.crossing || g.ending || !canControl(g.id)) return
  switch (g.id) {
    case 0:
      if (['neighbor', 'inspector'].includes(g.event?.type)) return answer()
      return showSheet('phone')
    case 1:
      if (canKick()) return kick()
      return say(g.ballTime ? 'Дождись мяча' : 'Подойди к входу №152 или выйди на лестницу')
    case 2:
      if (!entrance()) return say('Подойди к входной двери в квартире №152')
      if (g.wall || g.build) return say('Баррикада уже стоит или строится')
      return barricade()
    case 3:
      p.thermalUntil = clock + 6
      return say('Тепловой след · 6 с')
    case 4:
      if (outage() || g.broken) return say('Нужно восстановить питание')
      if (home() && (living() || p.x > 12)) return playMatch()
      return say('Подойди к приставке или ПК в №152')
    case 5:
      if (home() && p.z < 0 && order?.rope && !order.time) return hoist()
      if (p.stealthUntil > clock) return say('Тихий шаг уже действует')
      if (p.stealthUntil + 20 > clock) return say('Тихий шаг восстанавливается')
      p.stealthUntil = clock + 10
      return say('Тихий шаг · 10 с. Заказ поднимай с балкона.')
  }
}
function cycleHero() {
  if (s.paused || h.crossing || g.ending || room.live || g.event?.type === 'neighbor') return
  const next = g.selected[(g.selected.indexOf(g.id) + 1) % g.selected.length]
  if (next === g.escort) delete g.escort
  switchTo(next)
  paintHud()
  say(p.character + ' · ' + team[next][1])
}
function commands(tab = 0) {
  if (!g.active || g.ending || h.crossing || playingTask) return
  actions = []
  const opts = [],
    e = g.event,
    day = g.day
  const add = (label, fn) =>
    opts.push(
      button(label, () => {
        resume(fn)
        hotbar()
        paintHud()
      }),
    )
  const daily = (key, label, fn) => {
    if (g.lastDay[key] !== day)
      add(label, () => {
        g.lastDay[key] = day
        fn()
      })
  }
  const buy = (id, cost) => {
    if (h.balance < cost) return say('Мало денег')
    if (take(id)) h.balance -= cost
    else say('Рюкзак полон')
  }
  const craft = (label, cost, fn) =>
    add(label + ' · ' + cost + ' лома', () => {
      if (g.scraps < cost) return say('Поищи лом в шкафах')
      g.scraps -= cost
      fn()
      xp()
    })
  const point = (name) => mapBuildings.find((b) => b[0] === name)
  const distance = (name) => {
    const b = point(name)
    return b ? Math.round(Math.hypot(p.x - b[1], p.z - b[2])) : 999
  }
  const edge = (name) => {
    const b = point(name)
    if (!b) return false
    const [, x, z, w, d, a = 0] = b,
      u = p.x - x,
      v = p.z - z
    return (
      Math.abs(u * Math.cos(a) - v * Math.sin(a)) < w / 2 + 6 &&
      Math.abs(u * Math.sin(a) + v * Math.cos(a)) < d / 2 + 6
    )
  }
  if (!tab) {
    if (e) add(e.title + ' · ответить', answer)
    if (g.stuck)
      add(g.called ? 'Разжать двери тихо' : 'Связаться с диспетчером', () => {
        if (!g.called) {
          g.called = true
          info('Диспетчер: «Попробуйте разжать створки».')
        } else
          startTask(
            'Освободить кабину',
            2,
            () => {
              g.stuck = g.called = false
              g.rides = 0
              xp()
            },
            () => addNoise(24),
          )
      })
    if (home() && !playingTask) {
      if (!outage())
        add(dark() ? 'Включить освещение' : 'Погасить свет во всей квартире', () => {
          const on = dark()
          for (const light of h.flatWorld.studio.lights) light.on = on
        })
      if (!g.hidden)
        add('Всем спрятаться · шкафы и балкон', () => {
          if (g.members.some((m) => m.tilt >= 85)) return info('Ребята в тильте. Сначала успокой их.')
          g.hidden = 90
          g.botGame = 0
          h.consoleOn = h.tvOn = false
          quietMusic()
          xp()
          info('Все спрятались на 90 с')
        })
      else add('Всем выйти', () => (g.hidden = 0))
      if (g.mess || bag.includes('box'))
        add('Тихая уборка · −30% бардака', () => {
          g.mess = Math.max(0, g.mess - 30)
          g.trash++
          g.stats.cleans++
          spendSlot(bag, 'box')
          xp()
        })
      if (entrance()) {
        add('Шкаф-купе · спрятать обувь, еду и звук', () => {
          g.wardrobe = true
          quietMusic()
          h.tvOn = h.consoleOn = false
          for (const id of ['box', 'pizza', 'speaker']) if (spendSlot(bag, id)) hiddenGoods.push(id)
          info('Прихожая в порядке')
        })
        if (g.id === 2 && !g.wall && !g.build) add('Баррикада · 1 с', barricade)
        if (order && order.shop !== WB && !order.time && !order.rope)
          add('Забрать у двери', () => showSheet('collect'))
      }
      if (p.z < 0) {
        if (order?.rope && !order.time) add('Поднять верёвку', hoist)
        if (day === 100 && !g.secrets.fire)
          add('Запустить новогодний салют', () => {
            g.secrets.fire = true
            g.fire = 8
            award('Над Звёздной')
            sound(1020, 1, 0.12, 'triangle', 94)
          })
      }
      if (living() || near(2.33, 2.14, 2.7) || p.x > 12) {
        daily('search', 'Поиск · диван и шкафчики', () => {
          paid(80 + Math.floor(Math.random() * 90))
          g.scraps += 2
          g.cans++
          if (g.id === 2 && Math.random() < 0.45) {
            addNoise(61)
            info('Уронил посуду!')
          }
        })
      }
      if (near(2.33, 2.14, 2.6)) add('Дурак за столом', cards)
      if (living() || p.x > 12) {
        if (g.broken)
          add('Починить проводку', () => {
            g.broken = false
            if (g.id !== 2 || level() < 3) addNoise(38)
            xp()
          })
        else if (!outage()) add(living() ? 'Матч на приставке' : 'Матч на ПК', playMatch)
        if (g.id === 4 && level() >= 3 && !g.wifi)
          add('Подключить соседский Wi-Fi', () => {
            g.wifi = true
            g.phone = 100
            xp()
          })
      }
      if (!outage() && fridge.length)
        add('Раздать еду из холодильника', () => {
          for (const i of [0, 1, 2, 3, 4, 5].sort((a, b) => g.members[a].food - g.members[b].food)) {
            const idx = fridge.findIndex((k) => catalog[k]?.shop < 2 && !['sausages', 'zephyr'].includes(k))
            if (idx >= 0 && g.members[i].food < 90) eat(fridge.splice(idx, 1)[0], i)
          }
        })
      if (!g.foam) craft('Лотки и ковры · −28% шума', 4, () => (g.foam = true))
      if (!p.peephole) craft('Камера в глазок', 6, () => (p.peephole = true))
      if (!g.wire && !g.tin) {
        if (g.cans >= 2)
          add('Растяжка · 2 банки', () => {
            g.cans -= 2
            g.tin = true
            xp()
          })
        else craft('Связка жестянок', 2, () => (g.tin = true))
      }
      if (day === 99 && !g.event)
        add('Громкая прощальная вечеринка', () => {
          if (!home()) return
          raise(35)
          g.noise = 100
          g.mess = 100
          emergency()
        })
      if (!g.selected.includes(0) && !outage())
        daily('supply', 'Попросить Даню пополнить холодильник', () => {
          if (h.balance >= 120) {
            h.balance -= 120
            fridge.push('pizza', 'noodles', 'chips')
          } else info('Нужно 120 ₽')
        })
    }
    if (canKick()) {
      add('Ударить мячом в коридор', kick)
      if (level() >= 3 && stairs())
        add('Точный удар по кнопке лифта', () => {
          requestFloor(p.landing === 1 ? 6 : 1, false)
          g.decoy = 35
          g.patrol = 0
          g.blackout = 12
          xp()
        })
    }
    if (stairs() && p.entrance === 2) {
      if (p.floor === 5) {
        if (g.tin)
          add('Поставить растяжку у лестницы', () => {
            g.tin = false
            g.wire = true
          })
        if (bag.includes('zephyr') && p.x < 2)
          add('Оставить зефир и записку у №145', () => {
            spendSlot(bag, 'zephyr')
            g.stars = g.heat = g.patrol = 0
            info('Бабушка простила вас.')
          })
      }
      if (p.floor === 6 && day >= 20 && !g.secrets.cat && bag.includes('sausages'))
        add('Покормить Барсика', () => {
          spendSlot(bag, 'sausages')
          g.secrets.cat = true
          award('Дрессировщик Барсика')
        })
      const aunt = resident(3, g.elapsed)
      if (!g.lyuba && Math.abs(aunt.y - p.y) < 1.2 && near(aunt.x, entrances[2] + aunt.z, 2.4))
        daily('lyuba', 'Взять мусор у тёти Любы', () => {
          g.lyuba = true
          info('Бак во дворе у лавочки третьего подъезда')
        })
      if (day >= 45 && [2, 5, 8, 9].includes(p.floor) && !g.diary.includes(p.floor))
        add(p.floor === 9 ? 'Осмотреть чердак · 1988' : 'Подобрать листок · 1988', () => {
          g.diary.push(p.floor)
          info(notes[p.floor])
          if ([2, 5, 8].every((n) => g.diary.includes(n))) award('Тайна шахты')
        })
      if (g.basement && p.landing === 1 && !g.cellar)
        add('Открыть подвал ключом', () => {
          g.cellar = true
          g.diary.push(1)
          info(notes[1])
          g.scraps += 8
          paid(400)
        })
    }
    if (h.flatWorld?.num === 145 && (g.away || h.distraction || g.patrol || g.stars === 4)) {
      const raid = () => {
        g.secrets.raid = true
        award('В логове зверя')
        xp()
      }
      if (!g.basement)
        add('Взять ключ от подвала', () => {
          raid()
          g.basement = true
        })
      add('Прочитать тетрадь жалоб', () => {
        raid()
        if (!g.diary.includes(145)) g.diary.push(145)
        info(notes[145])
      })
      if (day >= 10 && !g.muted)
        add('Убавить слуховой аппарат на 5 дней', () => {
          raid()
          g.muted = 1500 / g.pace
        })
    }
    if (p.out) {
      if (near(16.4, -13, 6) && (g.lyuba || g.trash) && night())
        add('Вынести мусор в бак', () => {
          paid((g.lyuba ? 200 : 0) + g.trash * 15)
          g.lyuba = false
          g.trash = 0
          g.cans++
        })
      if (order?.shop === WB && !order.time && atPickup(p, mapBuildings))
        add('ПВЗ Wildberries · Забрать заказ', () => showSheet('collect'))
      if (edge('20к2') && g.cans)
        add('Сдать тару · ' + g.cans * 45 + ' ₽', () => {
          paid(g.cans * 45)
          g.cans = 0
        })
      if (g.job && edge(g.job) && !night())
        add('Передать заказ · ' + g.job, () => {
          paid(360)
          g.job = null
        })
      if (g.stash && near(...stadiumPoint, 36))
        add('Открыть тайник на стадионе', () => {
          g.stash = false
          paid(500)
          g.scraps += 6
          take('cells')
        })
    }
    if (p.shop || (p.out && Math.abs(p.x + 8) < 4)) {
      if (Math.abs(p.z + 71) < 5 && minute() >= 480 && minute() < 1320) {
        if (g.id === 5 && !g.job && !night())
          add('Взять смену курьера', () => {
            g.job = ['20к2', '18', '24'][day % 3]
            info('Курьер · дом ' + g.job)
          })
        for (const id of ['noodles', 'sausages', 'zephyr', 'chips']) {
          const cost = Math.round(catalog[id].price * (g.sale ? 0.3 : 1))
          add(catalog[id].name + ' · ' + cost + ' ₽', () => buy(id, cost))
        }
      }
      if (near(-8, -78, 9) && night())
        add('Горячая шаверма · 140 ₽', () => {
          if (h.balance >= 140) {
            h.balance -= 140
            eat('shawarma')
            xp()
          }
        })
      if (near(-8, -62, 9) && night())
        for (const id of ['drops', 'vitamins', 'lozenges'])
          add(catalog[id].name + ' · ' + catalog[id].price + ' ₽', () => buy(id, catalog[id].price))
    }
    if (home() && !outage() && !g.broken && !g.wardrobe && living())
      add(speakerOn ? 'Выключить музыку' : 'Музыка через саундбар', () => showSheet('sound'))
    if (home() && g.wardrobe && !e) add('Достать вещи из шкафа', () => (g.wardrobe = false))
    if (!room.live && g.escort === undefined && home() && g.selected.length > 1)
      add('Позвать напарника в подъезд', () => {
        g.escort = g.selected.find((i) => i !== g.id)
        info(team[g.escort][0] + ' идёт с тобой')
      })
    if (g.escort !== undefined) add('Отпустить напарника', () => delete g.escort)
    if (g.elapsed >= (g.cool.cheer || 0))
      add('Поддержать друзей · +5 шума', () => {
        addNoise(5)
        g.cool.cheer = g.elapsed + 30
        for (const m of g.members) m.tilt = Math.max(0, m.tilt - 16)
      })
  } else if (tab === 1) {
    displayTeam.forEach(([i, name, perk, risk, upgrade]) => {
      const m = g.members[i]
      const label =
        '<b>' +
        name +
        ' · Ур. ' +
        level(i) +
        '</b><span>' +
        Math.ceil(m.food) +
        '% еды · ' +
        Math.ceil(m.tilt) +
        '% тильта</span><span>' +
        perk +
        ' · ' +
        upgrade +
        '</span><em>' +
        risk +
        '</em>'
      opts.push(
        button(
          label,
          () => {
            if (room.live && (occupied(i) || !room.bots)) return resume()
            if (g.selected.includes(i)) {
              if (g.event?.type === 'neighbor') return
              if (i === g.escort) delete g.escort
              switchTo(i)
              resume()
            } else if (home()) {
              g.escort = i
              resume()
              info(name + ' идёт с тобой')
            }
          },
          g.id === i ? 'chosen' : g.selected.includes(i) ? '' : 'bot',
        ),
      )
    })
  } else {
    opts.push(
      (mobile
        ? '<p>«Команда» — дела рядом. Нажми ×4 для ускорения. '
        : '<p>Q — дела рядом. G — способность. T — время ×4. Пробел — прыжок. ') +
        'Ускорение требует сытости ≥45 у всех, вайба >60 и шума ≤2. Двое тихих суток или зефир у №145 снимают звёзды.</p><p>Поиск раз в сутки. Диван / шкафы — монеты и лом. Стол — карты. Гостиная — приставка. У входа — шкаф и баррикада. 3 этаж — тётя Люба. Ночью вынеси мешки к лавке у третьего подъезда. За домом 20к2 принимают банки. Борик берёт заказы в Пятёрочке днём. В 22:00 остаются шаверма и аптека.</p><p>Секреты: Барсик, разведка №145, салют на балконе в день 100. Листы 1988 года на этажах 2, 5 и 8. Для Часа Х выключи свет заранее.</p><p>' +
        g.diary.map((f) => notes[f]).join(' ') +
        '</p><p>' +
        g.awards.join(' · ') +
        '</p><p>' +
        g.log.join('<br>') +
        '</p>',
    )
  }
  const tags = ['Рядом', 'Команда', 'Журнал']
  const pairHints = [
    combo(0, 5) && 'Даня + Борик · мгновенная верёвка ночью',
    combo(1, 2) && 'Кирилл + Демьян · усиленная защита',
    combo(3, 4) && 'Костя + Артемий · двойной бонус за игру, пока бабушка на кухне',
  ].filter(Boolean)
  const nav = tags.map((t, i) => button(t, () => commands(i), i === tab ? 'chosen' : '')).join('')
  const status =
    'Лом ' +
    g.scraps +
    ' · Тара ' +
    g.cans +
    ' · Мешки ' +
    g.trash +
    ' · Тайны ' +
    Object.keys(g.secrets).length +
    '/3' +
    (g.job ? ' · Дом ' + g.job + ' — ' + distance(g.job) + ' м' : '')
  panel(
    'ДЕНЬ ' + day + '   /   ' + timeLabel() + '   /   ' + h.balance + ' ₽',
    p.character + ' · Ур. ' + level(),
    '<div class="row3">' +
      nav +
      '</div><p>' +
      status +
      '</p>' +
      (tab === 1
        ? (room.live
            ? '<p>Роли закреплены в лобби. Чат команды в kokogram.</p><p>'
            : '<p>Выбери героя. Серые карточки — боты, их можно позвать с собой дома.</p><p>') +
          pairHints.join('<br>') +
          '</p>'
        : '') +
      '<div class="' +
      (tab === 2 ? 'journal' : 'squad') +
      '">' +
      opts.join('') +
      '</div>',
  )
}
export function bindCampaign() {
  bindBook()
  bindRoom(launch, finish)
  const chooseMode = () => $('mode').showModal()
  $('start').onclick = chooseMode
  $('closeMode').onclick = () => $('mode').close()
  $('solo').onclick = () => {
    $('mode').close()
    setup()
  }
  $('prologue').onclick = () => story()
  $('campaign').onclick = (ev) => {
    if (playingTask && ev.target.closest('#pulse')) return hit()
    const b = ev.target.closest('[data-do]')
    if (b) actions[+b.dataset.do]?.()
  }
  $('skill').onclick = skill
  $('switchHero').onclick = cycleHero
  $('squadKey').onclick = () => commands()
  $('speedup').onclick = () => {
    if (fastOK()) {
      if (room.live) vote()
      else g.fast = !g.fast
    }
    paintHud()
  }
  $('jump').onclick = () => {
    if (!s.paused && !g.jump && !h.resting) {
      g.jump = 0.55
      addNoise(20)
    }
  }
  window.addEventListener(
    'keydown',
    (ev) => {
      if (!$('campaign').hidden) {
        ev.stopImmediatePropagation()
        if (!ev.repeat && playingTask && ev.code === 'Space') {
          ev.preventDefault()
          hit()
        } else if (!playingTask && !g.ending && ['Escape', 'KeyQ'].includes(ev.code)) resume()
        return
      }
      if (
        !g.active ||
        s.paused ||
        ev.repeat ||
        h.crossing ||
        !['KeyQ', 'KeyT', 'KeyG', 'Space'].includes(ev.code) ||
        Object.values(prefs).includes(ev.code)
      )
        return
      if (ev.code === 'KeyG') skill()
      if (ev.code === 'KeyQ') {
        if (h.resting) $('leaveMode').click()
        else commands()
      }
      if (ev.code === 'KeyT') $('speedup').click()
      if (ev.code === 'Space') {
        $('jump').click()
        ev.preventDefault()
      }
    },
    true,
  )
}
