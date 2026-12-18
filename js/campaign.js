import { interior } from './state.js'

// Values stored in checkpoints are plain data. No live scene or UI references.
export const team = [
  ['Даня', 'Ключ и заказы', 'Соседи узнают на лестнице', 'VIP-скидка и убеждение', 0xdeddda],
  [
    'Кирилл',
    'Футбольный отвлекающий удар',
    'Чеканит мяч без спроса',
    'Точный удар по свету или лифту',
    0x167bcc,
  ],
  ['Демьян', 'Баррикада за секунду', 'Роняет вещи при поиске', 'Тихий ремонт и двойная защита', 0x20232b],
  [
    'Костя',
    'Тепловой след и раннее предупреждение',
    'Боится темноты',
    'Видит тайники и весь подъезд',
    0x34353a,
  ],
  ['Артемий', 'Двойной вайб за игры', 'Кричит в тильте', 'Wi-Fi и спокойная игра', 0x19191e],
  ['Борик', 'Тихий шаг и быстрый бег', 'Быстрее голодает', 'Тихий бег и быстрый подъём', 0x1e2735],
]
// Reference photo order, independent of save slots and MQTT role IDs.
export const displayTeam = [5, 4, 1, 3, 2, 0].map((role) => [role, ...team[role]])
export const game = { active: false }
export const saveKey = 'zvezda.campaign.v1'
export function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key))
  } catch {
    return null
  }
}
export function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}
export function fresh(selected, pace, mode) {
  return {
    active: true,
    day: 1,
    seconds: 0,
    pace,
    mode,
    selected,
    id: selected[0],
    members: team.map(() => ({ food: 100, tilt: 0, xp: 0, noodles: 0 })),
    vibe: 86,
    noise: 0,
    mess: 0,
    stars: 0,
    heat: 0,
    quiet: 0,
    fast: false,
    elapsed: 0,
    phone: 100,
    event: null,
    task: null,
    patrol: 0,
    chase: null,
    away: 0,
    decoy: 0,
    bang: 0,
    shake: 0,
    muted: 0,
    thunder: 0,
    hidden: 0,
    wardrobe: false,
    wall: 0,
    scraps: 0,
    cans: 0,
    trash: 0,
    rides: 0,
    diary: [],
    awards: [],
    log: [],
    nextBot: 42,
    nextVisit: 0,
    stats: { earned: 0, meals: 0, saves: 0, visits: 0, orders: 0, cleans: 0 },
    lastDay: {},
    cool: {},
    secrets: {},
    weather: 'Морось',
  }
}
export const level = (i = game.id) => Math.min(5, 1 + Math.floor((game.members?.[i].xp || 0) / 8))
export const combo = (a, b) => game.selected?.includes(a) && game.selected.includes(b)
export const outage = () => game.day >= 75 && game.day <= 77
export const night = () => game.seconds >= 120
export const minute = () =>
  !game.active
    ? 480
    : Math.floor((480 + (night() ? 720 + (game.seconds - 120) * 4 : game.seconds * 6)) % 1440)
export const timeLabel = () =>
  [Math.floor(minute() / 60), minute() % 60].map((n) => String(n).padStart(2, '0')).join(':')
export const fastOK = () =>
  !game.freeze &&
  !game.thunder &&
  !game.build &&
  game.members.every((m) => m.food >= 45) &&
  game.vibe > 60 &&
  game.noise <= 2 &&
  !game.event &&
  !game.patrol &&
  !game.chase &&
  !game.task &&
  !game.stuck &&
  !game.ending &&
  !game.delivery &&
  !game.shake
export const price = (id, item) =>
  Math.round(
    item.price * (game.sale && item.shop === 1 ? 0.3 : 1) * (game.id === 0 ? 1 - (level() - 1) * 0.05 : 1),
  )
export function addNoise(n) {
  if (!game.active || interior.flatWorld?.num !== 152 || game.thunder || game.drill) return
  game.noise = Math.min(100, game.noise + n * (game.foam ? 0.72 : 1))
  if (game.noise > 2) game.fast = false
}
export function favourite(i) {
  const m = game.members[i]
  m.lastActivity = game.elapsed
  m.tilt = Math.max(0, m.tilt - 16)
}
export function eat(id, i = game.id) {
  const g = game,
    m = g.members[i],
    pizza = ['pizza', 'cheese', 'meat', 'combo', 'shawarma'].includes(id)
  m.food = Math.min(100, m.food + (pizza ? 64 : id === 'water' ? 6 : 34))
  m.noodles = id === 'noodles' ? m.noodles + 1 : 0
  m.tilt = Math.max(0, Math.min(100, m.tilt + (m.noodles >= 2 ? 28 : pizza ? -26 : -6)))
  g.vibe = Math.min(100, g.vibe + (pizza ? 12 : 3))
  g.mess = Math.min(100, g.mess + (pizza ? 12 : 5))
  if (['energy', 'water'].includes(id)) g.cans++
  if (i === 5 && pizza) favourite(5)
  g.stats.meals++
}
export function spendSlot(bag, id) {
  const i = bag.indexOf(id)
  if (i < 0) return false
  bag[i] = null
  return true
}
export const onStairs = (p, h) => !h.flatWorld && !p.shop && !p.out
