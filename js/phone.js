import { WB, daySeconds } from './delivery.js'
import { room, post } from './coop.js'
import { openBook } from './handbook.js'
import { $ } from './config.js'
import { game, price, minute, night } from './campaign.js'
import { cameraWidget } from './actors.js'
import { handset } from './handset.js'
import { interior, playerState as player } from './state.js'
import { cam, uiTone } from './main.js'

export const shops = [
  { name: 'TOTOPIZZA', color: '#ff6900', accent: '#ff6900', logo: 'T', tag: 'Пицца из печи' },
  { name: 'Пятёрочка', color: '#e52322', accent: '#38a13c', logo: '5', tag: 'Продукты домой' },
  { name: 'kokogram', color: '#2aabee', accent: '#1461a9', logo: '➤', tag: 'Сообщения' },
  { name: 'Wildberries', color: '#cb11ab', accent: '#481173', logo: 'WB', tag: 'Для дома и отдыха' },
  { name: 'Здравсити', color: '#00a896', accent: '#126fba', logo: '✚', tag: 'Аптека рядом' },
]
const items = [
  ['pizza', 0, 'Пепперони', 310, 'Острая салями · 30 см'],
  ['cheese', 0, '4 Сыра', 345, 'Моцарелла и дорблю'],
  ['meat', 0, 'Мясная', 390, 'Ветчина и бекон'],
  ['combo', 0, 'Комбо для пацанов', 680, 'Две пиццы и лимонад'],
  ['chips', 1, 'Чипсы', 95, 'Сметана и зелень'],
  ['energy', 1, 'Энергетик', 110, 'Манго · 330 мл'],
  ['noodles', 1, 'Лапша быстрого приготовления', 65, 'С курицей'],
  ['sausages', 1, 'Сосиски для Барсика', 148, 'Молочные · 250 г'],
  ['zephyr', 1, 'Коробка зефира', 175, 'В подарок бабушке'],
  ['water', 1, 'Вода', 45, 'Без газа · 500 мл'],
  ['foam', 3, 'Звукоизоляционные панели', 295, 'Тише шаги', 'Установить панели'],
  ['rope', 3, 'Запасная верёвка', 155, 'Быстрее подъём заказа', 'Закрепить верёвку'],
  ['cells', 3, 'Батарейки', 89, 'Для фонарика', 'Заменить батарейки'],
  ['camera', 3, 'Мини-камера в глазок', 490, 'Оповещение о доставке', 'Подключить глазок'],
  ['games', 3, 'Настольные игры', 330, 'Для всей компании', 'Сыграть с друзьями'],
  ['drops', 4, 'Успокоительные капли', 135, 'Снижают панику', 'Принять капли'],
  ['vitamins', 4, 'Витамины', 165, 'Заряд энергии', 'Принять витамины'],
  ['bandage', 4, 'Бинт', 65, 'Первая помощь', 'Перевязать руку'],
  ['lozenges', 4, 'Пастилки для горла', 99, 'Меньше шума', 'Рассосать пастилку'],
]
const paths = [
  'M12 3 2 19Q12 23 22 19ZM4 16Q12 20 20 16M11 11h1m2 3h1m-7 0h1',
  'M3 8h18l-2 12H5zM7 8l4-6m6 6-4-6M10 11v6m4-6v6',
  '',
  'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10',
  'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
]
export const catalog = Object.fromEntries(
  items.map(([id, shop, name, price, note, effect]) => [
    id,
    { shop, name, price, note, effect, path: paths[shop] },
  ]),
)
const threads = ['Чат пацанов (Кв. 152)', 'Курьер / Доставка', 'Домовой чат Звёздная 22']
const squad = [
  ['Даня', 'Давайте без домофона. У меня ключ.'],
  ['Кирилл', 'Я за пепперони!'],
  ['Демьян', 'Я принесу настолки.'],
  ['Костя', 'Видели автобус внизу?'],
  ['Артемий', 'Давайте на балкон, там крутой вид.'],
  ['Борик', 'Барсик опять просит сосиски.'],
]
let seen = 0
let api,
  model,
  c,
  progress = 0,
  app = -1,
  chat = -1,
  checkout = false
let nextStatus = 0,
  lastCount = 0,
  nextFeed = 0,
  lastStatus = '',
  statusContext
let stamp = '',
  notice = '',
  now = 0,
  nextMessage = 6,
  sender = 0,
  pending = null
const preferences = shops.map(() => ({ quiet: true, rope: false }))
const carts = shops.map(() => ({})),
  hits = [],
  unread = [3, 1, 1]
export function initPhone(services) {
  api = services
  api.messages.push(
    ['Курьер', 'Оставим заказ у двери или поднимем на верёвке.', 1],
    ['Соседка', 'Ребята, после десяти потише, пожалуйста.', 2],
  )
  seen = api.messages.length
}
export function useItem(id) {
  switch (id) {
    case 'foam':
      player.hush = Infinity
      return 'Панели установлены. Шаги стали тише.'
    case 'rope':
      player.hoist = true
      return 'Подъём на балкон ускорен.'
    case 'cells':
      player.charge = 100
      return 'Заряд фонарика 100%'
    case 'camera':
      player.peephole = true
      return 'Глазок подключён к kokogram.'
    case 'games':
      api.messages.push(['Костя', 'Ещё партию?'])
      player.calm = now + 45
      return 'Партия сыграна. Стало спокойнее.'
    case 'drops':
      player.calm = now + 90
      return 'Меньше дрожи при испуге · 90 с'
    case 'vitamins':
      player.boost = now + 60
      return 'Скорость +12% · 60 с'
    case 'bandage':
      player.steady = now + 60
      return 'Рука зафиксирована · 60 с'
    case 'lozenges':
      player.hush = Math.max(player.hush, now + 90)
      return 'Шум снижен · 90 с'
  }
}
const white = '#fff',
  ink = '#171e31',
  muted = '#69768b',
  blue = '#2aabee'
function gradient(a, b, x = 0, y = 0, w = 390, h = 800) {
  const g = c.createLinearGradient(x, y, x + w, y + h)
  g.addColorStop(0, a)
  g.addColorStop(1, b)
  return g
}
function box(x, y, w, h, r, color) {
  c.fillStyle = color
  c.beginPath()
  c.roundRect(x, y, w, h, r)
  c.fill()
}
function text(str, x, y, size, color = white, weight = 500, align = 'left', width = 360) {
  c.font = weight + ' ' + size + 'px Tsap-Tsarap, sans-serif'
  c.textAlign = align
  c.textBaseline = 'middle'
  c.fillStyle = color
  c.fillText(str, x, y, width)
}
function hit(x, y, w, h, fn) {
  hits.push({ x, y, w, h, fn })
}
function button(label, x, y, w, h, color, fn, fg = white) {
  box(x, y, w, h, 17, color)
  text(label, x + w / 2, y + h / 2 + 1, 18, fg, 700, 'center', w - 18)
  hit(x, y, w, h, fn)
}
function home() {
  app = chat = -1
  checkout = false
  notice = ''
}
function back() {
  if (chat >= 0) chat = -1
  else if (checkout) checkout = false
  else home()
  notice = ''
}
function badge(n, x, y) {
  if (!n) return
  box(x - 14, y - 14, 28, 28, 14, '#ff4964')
  text(n, x, y + 1, 16, white, 700, 'center')
}
function desktop(day) {
  box(0, 0, 390, 800, 0, gradient('#080f24', '#224980'))
  for (let i = 0; i < 4; i++) {
    c.beginPath()
    c.arc(358 + i * 31, 538 - i * 40, 345 - i * 16, 0, Math.PI * 2)
    c.fillStyle = gradient(['#6a8efb', '#7154d7', '#1b2858', '#10162f'][i], '#080f22', 40, 200, 195, 500)
    c.fill()
  }
  text('ДЕНЬ ' + day + '   /   ЗВЁЗДНАЯ', 195, 98, 16, '#c7ddff', 700, 'center')
  box(21, 239, 348, 112, 26, '#eff7ff21')
  text('КВАРТИРА 152', 42, 268, 14, '#ccdafa', 700)
  text(interior.balance + ' ₽', 348, 269, 20, white, 700, 'right')
  if (api.order)
    hit(21, 239, 348, 112, () => {
      app = api.order.shop
      checkout = true
    })
  shops.forEach(({ color, accent, name, logo }, i) => {
    const x = [75, 195, 315, 75, 195][i],
      y = i < 3 ? 431 : 571
    box(x - 39, y - 39, 78, 78, 22, gradient(color, i === 1 ? '#bc181d' : accent, x - 40, y - 40, 75, 75))
    if (i === 1) {
      box(x - 2, y - 35, 25, 11, 8, accent)
    }
    text(logo, x, y + 2, i === 3 ? 30 : 46, white, 900, 'center')
    text(name, x, y + 62, 16, white, 600, 'center', 112)
    if (i === 2)
      badge(
        unread.reduce((n, k) => n + k, 0),
        x + 34,
        y - 35,
      )
    hit(x - 57, y - 51, 114, 128, () => {
      app = i
    })
  })
  if (player.peephole) text('● Глазок', 315, 531, 14, '#ffb277', 700, 'center')
  // Keep the notebook below the apps so it also fits with the peephole feed.
  box(68, 646, 254, 39, 17, '#775639')
  c.save()
  c.translate(88, 655)
  c.strokeStyle = '#ffedca'
  c.lineWidth = 1.8
  c.stroke(new Path2D('M11 4Q6 1 1 3V18Q6 16 11 19Q16 16 21 18V3Q16 1 11 4V19'))
  c.restore()
  text('Дневник выживания', 121, 666, 18, white, 700, 'left', 186)
  hit(68, 646, 254, 39, openBook)
  button('Убрать телефон', 68, 691, 254, 54, '#ffffff21', api.close)
}
function deliveryStatus() {
  const o = api.order
  if (o.shop === WB)
    return o.time
      ? 'В пути на ПВЗ · ' + (Math.ceil((o.time * 100) / daySeconds) / 100).toFixed(2) + ' дн.'
      : 'Готов к выдаче · ПВЗ'
  if (o.time > 0) return 'Курьер в пути  ·  ' + Math.ceil(o.time) + ' с'
  return o.rope ? 'На балконе №152' : 'У двери №152'
}
function productIcon(id, x, y) {
  const item = catalog[id]
  if (app === 0) {
    box(x - 25, y - 25, 50, 50, 25, '#d88330')
    box(x - 21, y - 21, 42, 42, 21, '#ffd072')
    for (let j = 0; j < 6; j++) {
      const a = (j * Math.PI) / 3
      box(
        x - 5 + Math.cos(a) * 13,
        y - 5 + Math.sin(a) * 13,
        10,
        10,
        5,
        id === 'cheese' ? '#fffae0' : id === 'meat' ? '#974123' : '#dc3726',
      )
    }
  } else {
    const color = shops[app].accent
    box(x - 25, y - 25, 50, 50, 16, color + '18')
    c.save()
    c.translate(x - 16, y - 16)
    c.scale(1.33, 1.33)
    c.strokeStyle = color
    c.lineWidth = 1.8
    c.lineJoin = 'round'
    c.stroke(new Path2D(item.path))
    c.restore()
  }
}
function store() {
  const { quiet, rope } = preferences[app]
  const { color, accent, tag } = shops[app],
    cart = carts[app]
  const food = Object.keys(cart).flatMap((id) => Array(cart[id]).fill(id))
  const total = food.reduce((n, k) => n + price(k, catalog[k]), 0)
  const delivery = api.order
  const list = Object.keys(catalog).filter((k) => catalog[k].shop === app && (!checkout || cart[k]))
  text(checkout ? 'Корзина' : tag, 20, 139, 23, ink, 800)
  text(interior.balance + ' ₽', 369, 139, 20, accent, 700, 'right')
  if (delivery && checkout) {
    text(shops[delivery.shop].name, 22, 204, 21, muted, 700)
    text(
      delivery.shop === WB
        ? 'Самовывоз · Wildberries на карте'
        : delivery.rope
          ? 'Подъём через балкон'
          : delivery.quiet
            ? 'Без звонка в домофон'
            : 'Со звонком',
      22,
      287,
      18,
      muted,
    )
    const unique = [...new Set(delivery.food)]
    unique.forEach((id, i) =>
      text(
        delivery.food.filter((k) => k === id).length + ' × ' + catalog[id].name,
        24,
        345 + i * 43,
        18,
        ink,
      ),
    )
    button('К переписке с курьером', 18, 675, 354, 62, blue, () => {
      app = 2
      chat = 1
      checkout = false
    })
    return
  }
  const row = checkout ? 54 : Math.min(110, 470 / list.length)
  list.forEach((id, i) => {
    const item = catalog[id],
      y = 166 + i * row
    box(13, y, 364, row - 5, 16, white)
    if (!checkout) productIcon(id, 49, y + row / 2 - 2)
    const x = checkout ? 26 : 84
    text(item.name, x, y + (checkout ? 24 : row / 2 - 15), 18, ink, 700, 'left', checkout ? 169 : 173)
    if (!checkout) text(item.note, x, y + row / 2 + 12, 15, muted, 500, 'left', 166)
    if (!cart[id] && !checkout) {
      button(price(id, item) + ' ₽  +', 260, y + row / 2 - 24, 108, 44, accent, () => {
        cart[id] = 1
      })
    } else {
      if (checkout) text(price(id, item) * cart[id] + ' ₽', 245, y + 25, 15, muted, 600, 'right')
      button(
        '−',
        253,
        y + row / 2 - 23,
        42,
        42,
        '#eaf0f6',
        () => {
          cart[id]--
          if (food.length === 1) checkout = false
        },
        ink,
      )
      text(cart[id], 310, y + row / 2 - 1, 18, ink, 700, 'center')
      button('+', 326, y + row / 2 - 23, 42, 42, accent, () => {
        if (food.length < 10) cart[id]++
      })
    }
  })
  if (checkout) {
    const allowRope = app < 2
    text('Получение', 22, 514, 18, ink, 700)
    if (allowRope) {
      button(
        'К двери кв. 152',
        16,
        533,
        157,
        54,
        rope ? '#e1e6ed' : accent,
        () => {
          preferences[app].rope = false
        },
        rope ? ink : white,
      )
      box(179, 533, 195, 54, 17, rope ? accent : '#e1e6ed')
      text('Ночью на верёвке', 276, 550, 16, rope ? white : ink, 700, 'center')
      text('через балкон', 276, 570, 16, rope ? white : ink, 700, 'center')
      hit(179, 533, 195, 54, () => {
        preferences[app].rope = true
      })
    } else if (app === WB) {
      text('ПВЗ Wildberries · самовывоз', 22, 556, 20, accent, 700)
      text('Доставка через 2 игровых дня', 22, 612, 18, ink, 600)
    } else text('Самовывоз у входа в кв. 152', 22, 562, 20, accent, 700)
    if (app !== WB) {
      box(23, 609, 26, 26, 7, quiet ? accent : '#ccd4df')
      if (quiet) text('✓', 36, 623, 21, white, 700, 'center')
      text('Не звонить в домофон', 62, 623, 18, ink, 600)
      hit(14, 597, 360, 51, () => {
        preferences[app].quiet = !quiet
      })
    }
  }
  if (notice) text(notice, 195, 657, 16, '#b32336', 700, 'center')
  const label = delivery
    ? ''
    : checkout
      ? 'Оплатить  ·  ' + total + ' ₽'
      : 'Корзина  ·  ' + food.length + ' шт.   /   ' + total + ' ₽'
  button(label, 16, 677, 358, 62, food.length || delivery ? color : '#94a1b0', () => {
    if (delivery || !checkout) {
      if (delivery || food.length) checkout = true
      return
    }
    if (app < 2 && rope && !night()) {
      notice = 'Верёвка доступна с 20:00'
      return
    }
    if (game.id !== 0) {
      notice = 'Заказы оформляет только Даня'
      return
    }
    if (total > interior.balance) {
      notice = 'Недостаточно денег'
      return
    }
    if (!api.checkout(food, app < 2 && rope, quiet, app)) {
      notice = 'Освободите место в рюкзаке'
      return
    }
    carts[app] = {}
  })
}
function thread([name, , id]) {
  return id ?? (name === 'Курьер' ? 1 : 0)
}
function messenger() {
  if (chat < 0) {
    text('Сообщения', 23, 150, 25, white, 700)
    threads.forEach((name, i) => {
      const y = 188 + i * 119,
        last = api.messages.filter((m) => thread(m) === i).at(-1)
      box(12, y, 366, 109, 20, '#1c2b40')
      box(25, y + 27, 54, 54, 27, [blue, '#ad61d8', '#358f8a'][i])
      text(['152', 'К', '22'][i], 52, y + 55, 20, white, 700, 'center')
      text(name, 91, y + 35, 18, white, 700, 'left', 239)
      text(
        last[1].length > 28 ? last[1].slice(0, 27) + '…' : last[1],
        91,
        y + 71,
        16,
        '#a4b9d1',
        500,
        'left',
        258,
      )
      badge(unread[i], 352, y + 32)
      hit(12, y, 366, 109, () => {
        chat = i
      })
    })
    button(
      interior.distraction ? 'Вызов идёт' : 'Позвонить бабушке из поликлиники',
      16,
      677,
      358,
      60,
      '#235477',
      api.call,
    )
    return
  }
  unread[chat] = 0
  const history = api.messages.filter((m) => thread(m) === chat)
  let y = 595
  for (const [name, msg] of history.slice(-6).reverse()) {
    const me = name === 'Вы',
      x = me ? 57 : 14
    const lines = ['']
    c.font = '17px Tsap-Tsarap, sans-serif'
    for (const word of msg.match(/\S{1,22}/gu) || []) {
      if (c.measureText(lines.at(-1) + ' ' + word).width > 284) lines.push(word)
      else lines[lines.length - 1] = (lines.at(-1) + ' ' + word).trim()
    }
    const h = 46 + lines.length * 22
    if (y - h < 119) break
    y -= h
    box(x, y, 319, h - 7, 17, me ? '#245993' : '#203247')
    text(name, x + 15, y + 18, 15, '#99deff', 700)
    lines.forEach((l, i) => text(l, x + 15, y + 43 + i * 22, 17))
  }
  if (chat === 0 && room.live) {
    button('Написать в чат…', 17, 606, 356, 57, '#237eb4', () => {
      $('compose').showModal()
      $('chatText').focus()
    })
    button('Тише! Бабушка услышит', 17, 672, 356, 57, '#154b72', () => post('Тише! Бабушка услышит'))
    return
  }
  const options = [
    ['Заказываем пиццу?', 'Тише! Бабушка услышит'],
    ['Где мой заказ?', 'Не звоните, пожалуйста'],
    ['Извините за шум', 'Всем спокойной ночи'],
  ][chat]
  options.forEach((label, i) =>
    button(label, 17, 606 + i * 66, 356, 57, '#154b72', () => {
      api.messages.push(['Вы', label, chat])
      if (chat === 1 && i && api.order) api.order.quiet = true
      const response =
        chat === 0
          ? squad[sender++ % squad.length]
          : chat === 1
            ? [
                'Курьер',
                api.order
                  ? i
                    ? 'Хорошо, не буду звонить.'
                    : deliveryStatus()
                  : 'Пока нет активных заказов.',
              ]
            : ['Соседка', i ? 'Спокойной ночи!' : 'Спасибо, ребята.']
      pending = { time: now + 1.5, message: [...response, chat] }
    }),
  )
}
function paintStatus(minute) {
  const battery = Math.max(0, Math.ceil(game.phone))
  const line =
    app === 2
      ? ''
      : api.order
        ? deliveryStatus()
        : app < 0
          ? 'Фонарик  ·  ' + Math.ceil(player.charge) + '%'
          : ''
  const key = minute + '/' + battery + '/' + line
  if (key === lastStatus) return
  const base = c
  try {
    c = statusContext
    c.clearRect(0, 0, 390, 800)
    const time = [Math.floor(minute / 60) % 24, minute % 60].map((n) => String(n).padStart(2, '0')).join(':')
    text(time, 33, 24, 16, white, 700)
    text('5G   ' + battery + '%', 288, 26, 15, white, 700)
    if (app < 0) {
      text(time, 195, 166, 88, white, 600, 'center')
      text(line, 42, 313, 22, white, 700, 'left', 305)
    } else if (line) {
      if (checkout) text(line, 22, 248, 26, ink, 700)
      text(line, 195, 709, 18, white, 700, 'center', 340)
    }
    model.status.needsUpdate = true
    lastStatus = key
  } finally {
    c = base
  }
}
function paint() {
  hits.length = 0
  c.clearRect(0, 0, 390, 800)
  c.save()
  c.beginPath()
  c.roundRect(0, 0, 390, 800, 48)
  c.clip()
  if (app < 0) desktop(game.day)
  else {
    const { name, color, accent } = shops[app]
    box(0, 0, 390, 800, 0, app === 2 ? '#101b2c' : '#f1f4f8')
    box(0, 0, 390, 108, 0, app === 1 ? color : gradient(color, accent, 0, 0, 390, 90))
    text('‹', 31, 72, 43, white, 500, 'center')
    hit(0, 37, 68, 72, back)
    text(chat >= 0 ? threads[chat] : name, 195, 74, chat >= 0 ? 19 : 25, white, 800, 'center', 255)
    text('×', 355, 73, 30, white, 500, 'center')
    hit(322, 37, 68, 72, api.close)
    if (app === 2) messenger()
    else store()
  }
  const sheen = c.createLinearGradient(0, 0, 390, 630)
  sheen.addColorStop(0, '#ffffff28')
  sheen.addColorStop(0.42, '#ffffff05')
  sheen.addColorStop(0.43, '#ffffff00')
  sheen.addColorStop(1, '#b1ceff0a')
  box(0, 0, 390, 800, 0, sheen)
  for (let j = 0; j < 4; j++) box(260 + j * 5, 31 - j * 3, 3, 4 + j * 3, 1, white)
  box(127, 778, 136, 6, 3, app < 0 || app === 2 ? white : ink)
  hit(0, 751, 390, 49, app < 0 ? api.close : home)
  c.restore()
  model.texture.needsUpdate = true
}
export function tapPhone(event) {
  if (!model || progress < 0.7) return
  const rect = event.currentTarget.getBoundingClientRect()
  const [x, y] = model.point(
    (2 * (event.clientX - rect.left)) / rect.width - 1,
    1 - (2 * (event.clientY - rect.top)) / rect.height,
  )
  if (x < 0 || y < 0 || x > 390 || y > 800) return api.close()
  const target = hits.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h)
  if (!target) return
  notice = ''
  target.fn()
  uiTone(655, 0.044, 0.03)
  stamp = ''
  hits.length = 0
}
export function updatePhone(dt, clock) {
  now = clock
  const open = player.equipped === 'phone'
  if (!open && !progress) return
  if (!model) {
    const canvas = document.createElement('canvas')
    canvas.width = 780
    canvas.height = 1600
    c = canvas.getContext('2d')
    c.scale(2, 2)
    model = handset(canvas, cam)
    const layer = model.status.image
    statusContext = layer.getContext('2d')
    statusContext.scale(layer.width / 390, layer.height / 800)
  }
  if (!progress) {
    home()
    stamp = ''
  }
  progress = Math.min(1, Math.max(0, progress + dt * (open ? 3.9 : -4.7)))
  player.phoneLift = progress
  model.update(progress, clock)
  if (!progress) return
  if ((!room.live && now >= nextMessage) || (pending && now >= pending.time)) {
    const reply = pending && now >= pending.time
    const m = reply ? pending.message : squad[sender++ % squad.length]
    if (reply) pending = null
    else nextMessage = now + 14
    api.messages.push(m)
  }
  while (seen < api.messages.length) {
    const msg = api.messages[seen++]
    if (msg[0] !== 'Вы') unread[thread(msg)]++
  }
  const video = model.video
  const live = player.peephole && app < 0 && model.rig.visible
  if (live && (!video.visible || now >= nextFeed)) {
    // Avoid sampling the active render target when the handset is in the stairwell.
    video.visible = false
    video.material.map = cameraWidget()
    nextFeed = now + 0.25
  }
  video.visible = !!live
  if (stamp && lastCount === api.messages.length && now < nextStatus) return
  lastCount = api.messages.length
  nextStatus = now + 0.5
  const key = [
    lastCount,
    game.day,
    game.sale,
    interior.balance,
    !!interior.distraction,
    player.peephole,
    api.order?.shop,
    api.order?.quiet,
    api.order?.rope,
  ].join('/')
  if (key !== stamp) {
    paint()
    stamp = key
    lastStatus = ''
  }
  paintStatus(minute())
}

// The device is already in the scene during the elevator mirror pass.
export function phoneReflection() {
  return model?.rig.visible
}
