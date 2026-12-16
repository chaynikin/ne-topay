import {
  $,
  PI,
  clamp,
  presets,
  fpsOptions,
  roundedPath,
  quality,
  defaults,
  binds,
  channelLabels,
  settingIds,
  prefs,
  validKey,
  keyName,
  savePreferences,
} from './config.js'
import { menu, session, playerState, mapState, interior } from './state.js'
import { canBloom, cam, r, controls, mobile, settings, mixLevels, uiTone, sound, play } from './main.js'
import {
  cars,
  requestFloor,
  entrances,
  radar,
  ink,
  mapBuildings,
  mapGround,
  mapExtent,
  stops,
  stadiumPoint,
  joinWings,
} from './world.js'
import { clear, resetDuck } from './player.js'
import { leaveFlat, transition } from './apartments.js'

let tabs,
  svgPath,
  atlas,
  closeMap,
  viewing,
  apps,
  sheet,
  selected,
  order,
  quiet,
  byRope,
  speakerOn,
  notice,
  hiddenGoods,
  speakerPlaced,
  bag,
  fridge,
  cart,
  messages,
  goods,
  icon,
  btn,
  row,
  line,
  money

function selectPrefsTab(idx, focus = false) {
  cancelBinding()
  menu.activeTab = idx
  tabs.forEach(([id], i) => {
    const tab = $('tab' + i)
    tab.setAttribute('aria-selected', idx === i)
    tab.tabIndex = idx === i ? 0 : -1
    $(id).hidden = i !== idx
  })
  $('prefBody').scrollTop = 0
  if (focus) $('tab' + idx).focus()
}

function prefRow(tab, id, name, opt, unit = '') {
  const range = Array.isArray(opt)
  const input = range
    ? '<span class=adjust><input type=range id="' +
      id +
      '" min="' +
      opt[0] +
      '" max="' +
      opt[1] +
      '" step="' +
      opt[2] +
      '"><output aria-hidden=true id="val' +
      id +
      '" data-unit="' +
      unit +
      '"></output></span>'
    : opt
      ? '<select id="' +
        id +
        '">' +
        Object.entries(opt)
          .map(([v, s]) => '<option value="' + v + '">' + s + '</option>')
          .join('') +
        '</select>'
      : '<input id="' + id + '" type=checkbox role=switch>'
  let html = '<label for="' + id + '"><span>' + name + '</span>' + input + '</label>'
  if (tab === 'mixer')
    html =
      '<div class=audioRow>' +
      html +
      '<button class=mute id="' +
      id +
      'Mute" aria-label="Без звука · ' +
      name +
      '"></button></div>'
  $(tab).insertAdjacentHTML('beforeend', html)
  settingIds.push(id)
}

function cancelBinding() {
  if (menu.binding) {
    const el = $('key_' + menu.binding)
    el.textContent = keyName(prefs[menu.binding])
    el.classList.remove('listening')
    menu.binding = ''
  }
  $('bindNote').textContent = 'Выберите действие и нажмите новую клавишу. Занятые клавиши поменяются местами.'
}

function captureKey(code) {
  if (code === 'Escape') return cancelBinding()
  if (!validKey(code)) {
    $('bindNote').textContent = 'Эта клавиша зарезервирована. Выберите другую.'
    return
  }
  const other = Object.keys(binds).find((id) => prefs[id] === code)
  if (other) prefs[other] = prefs[menu.binding]
  prefs[menu.binding] = code
  cancelBinding()
  refreshKeys()
  savePreferences()
}

function refreshKeys() {
  for (const id in binds) $('key_' + id).textContent = keyName(prefs[id])
  for (const [id, button] of [
    ['phone', 'phoneKey'],
    ['pack', 'bagKey'],
  ]) {
    const text = keyName(prefs[id])
    $(button).querySelector('kbd').textContent = text
    $(button).title = binds[id][0] + ' · ' + text
  }
  $('help').textContent = 'Осмотр — движение мышью или пальцем. Слоты — 1–5. Карта — M. Пауза — Esc.'
}

function reflectMute(id) {
  const b = $(id + 'Mute'),
    muted = prefs[id + 'Mute']
  b.setAttribute('aria-pressed', muted)
  b.title = muted ? 'Включить звук' : 'Выключить звук'
  b.innerHTML = svgPath(
    'M3 9h4l5-4v14l-5-4H3z' + (muted ? 'M16 9l6 6M16 15l6-6' : 'M16 9a4 4 0 010 6M19 6a8 8 0 010 12'),
  )
}

function reflectRange(id) {
  const s = $(id),
    v = $('val' + id)
  if (!v) return
  v.textContent = (+s.value).toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + v.dataset.unit
  s.style.setProperty('--pct', (100 * (s.value - s.min)) / (s.max - s.min) + '%')
}

function refreshMenu() {
  quality.selectedIndex = prefs.quality
  for (const id of settingIds) {
    const el = $(id)
    if (el.type === 'checkbox') el.checked = prefs[id]
    else el.value = prefs[id]
    reflectRange(id)
  }
  for (const id in channelLabels) reflectMute(id)
  refreshKeys()
}

function drawRadar() {
  const show = session.started && playerState.out && !playerState.shop && prefs.map
  if (show !== mapState.radarActive) {
    mapState.radarActive = show
    radar.classList.toggle('outside', show)
    // Keep the shared corner clear until the map finishes fading.
    if (!show) {
      const place = $('place')
      place.style.visibility = 'hidden'
      Promise.allSettled((radar.getAnimations?.() || []).map((a) => a.finished)).then(
        () => (place.style.visibility = ''),
      )
    }
  }
  if (!show) return
  const yaw = cam.rotation.y
  if (
    playerState.x === mapState.lastMapX &&
    playerState.z === mapState.lastMapZ &&
    yaw === mapState.lastHeading
  )
    return
  mapState.lastMapX = playerState.x
  mapState.lastMapZ = playerState.z
  mapState.lastHeading = yaw
  paintPlan(ink, false)
}

function paintPlan(c, full) {
  const W = full ? 720 : 200,
    H = full ? 800 : 200,
    k = full ? 2 : 200 / 186
  const X0 = full ? 85 : playerState.x,
    Z0 = full ? -79 : playerState.z
  const px = (X) => (X0 - X) * k,
    py = (Z) => (Z0 - Z) * k
  c.setTransform(2, 0, 0, 2, W, H)
  c.fillStyle = 'rgba(12,14,18,.88)'
  c.fillRect(-W / 2, -H / 2, W, H)
  const [cx, cz, w, d] = mapExtent
  c.drawImage(
    mapGround,
    ((cx - X0 + (w - W / k) / 2) * mapGround.width) / w,
    ((cz - Z0 + (d - H / k) / 2) * mapGround.height) / d,
    (W * mapGround.width) / (k * w),
    (H * mapGround.height) / (k * d),
    -W / 2,
    -H / 2,
    W,
    H,
  )
  c.fillStyle = 'rgba(12,14,18,.44)'
  c.fillRect(-W / 2, -H / 2, W, H)
  const labels = [],
    first = mapBuildings.findIndex((row) => row[0] === '20к2')
  c.lineJoin = 'round'
  c.lineWidth = full ? 2 : 1.2
  c.strokeStyle = '#b1987066'
  for (let i = 0; i < mapBuildings.length; i++) {
    const [name, X, Z, b, h, a, color] = mapBuildings[i]
    c.fillStyle = color || '#566473'
    c.strokeStyle = name === '22' ? '#ffcd72' : name === 'Пятёрочка' ? '#76cb97' : '#b1987080'
    if (i === first) {
      mapState.joined ??= joinWings(mapBuildings.slice(i, i + 3))
      c.beginPath()
      for (const [u, v] of mapState.joined.poly) c.lineTo(px(u), py(v))
      c.closePath()
      c.fill()
      c.stroke()
      labels.push([name, mapState.joined.X, mapState.joined.Z])
      i += 2
      continue
    }
    c.save()
    c.translate(px(X), py(Z))
    c.rotate(-a)
    c.fillRect((-b * k) / 2, (-h * k) / 2, b * k, h * k)
    c.strokeRect((-b * k) / 2, (-h * k) / 2, b * k, h * k)
    c.restore()
    if (name) labels.push([name, X, Z])
  }
  const shade = c.createRadialGradient(0, 0, W * 0.26, 0, 0, H * 0.68)
  shade.addColorStop(0, '#00000000')
  shade.addColorStop(0.79, '#05050846')
  shade.addColorStop(1, '#020305cf')
  c.fillStyle = shade
  c.fillRect(-W / 2, -H / 2, W, H)
  c.strokeStyle = '#d4af6e44'
  c.lineWidth = 1
  c.shadowBlur = 14
  c.shadowColor = '#d4af6e99'
  c.strokeRect(-W / 2 + 0.5, -H / 2 + 0.5, W - 1, H - 1)
  c.shadowBlur = 0
  if (full) labels.push(['Стадион', ...stadiumPoint], ['Пожарная\nчасть', -66, -71])
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  for (const [name, X, Z] of labels) {
    const u = px(X),
      v = py(Z)
    if (Math.abs(u) > W / 2 || Math.abs(v) > H / 2) continue
    const major = ['22', '20к2', 'Школа №362', 'Пятёрочка'].includes(name)
    const size = full ? (major ? 19 : 16) : major ? 11 : 9
    c.font = '700 ' + size + 'px poster, Arial'
    const lines = (name === '16Б' && full ? '16Б · Технолог' : name).split('\n')
    lines.forEach((text, i) => {
      const y = v + (i - (lines.length - 1) / 2) * size
      c.lineWidth = full ? 5 : 3
      c.strokeStyle = '#0b0c0ef5'
      c.strokeText(text, u, y)
      c.fillStyle =
        name === '22' ? '#ffda88' : name === 'Пятёрочка' ? '#a1f4b1' : major ? '#faebcb' : '#dfdacd'
      c.fillText(text, u, y)
    })
  }
  for (const [X, Z] of stops) {
    c.save()
    c.translate(px(X), py(Z))
    c.scale(full ? 1 : 0.48, full ? 1 : 0.48)
    c.fillStyle = '#493c2a'
    c.strokeStyle = '#e9c58b'
    c.lineWidth = 1.5
    c.beginPath()
    roundedPath(c, -10, -10, 20, 20, 5)
    c.fill()
    c.stroke()
    c.fillStyle = 'white'
    c.fillRect(-6, -7, 12, 12)
    c.fillRect(-5, 5, 2, 2)
    c.fillRect(3, 5, 2, 2)
    c.fillStyle = '#493c2a'
    c.fillRect(-4, -5, 8, 5)
    c.fillRect(-4, 2, 2, 2)
    c.fillRect(2, 2, 2, 2)
    c.restore()
  }
  c.save()
  c.translate(-W / 2 + (full ? 27 : 16), -H / 2 + (full ? 27 : 17))
  if (full) c.scale(1.6, 1.6)
  c.fillStyle = '#121215ee'
  c.beginPath()
  c.arc(0, 0, 11, 0, PI * 2)
  c.fill()
  c.fillStyle = '#e8b465'
  c.beginPath()
  c.moveTo(0, -10)
  c.lineTo(-3, -5)
  c.lineTo(3, -5)
  c.fill()
  c.fillStyle = 'white'
  c.font = 'bold 10px Arial'
  c.fillText('С', 0, 2)
  c.restore()
  c.save()
  c.translate(px(playerState.x), py(playerState.z))
  c.rotate(-cam.rotation.y)
  if (full) c.scale(1.65, 1.65)
  const cone = c.createRadialGradient(0, 0, 2, 0, 0, 44)
  cone.addColorStop(0, '#ffdc91ee')
  cone.addColorStop(1, '#eeb04b00')
  c.fillStyle = cone
  c.beginPath()
  c.moveTo(0, 0)
  c.arc(0, 0, 44, PI / 2 - 0.56, PI / 2 + 0.56)
  c.fill()
  c.fillStyle = '#ffe8b4'
  c.beginPath()
  c.moveTo(-4, 7)
  c.lineTo(0, 14)
  c.lineTo(4, 7)
  c.fill()
  c.shadowColor = '#ffae36'
  c.shadowBlur = 15
  c.beginPath()
  c.arc(0, 0, 5.3, 0, 2 * PI)
  c.fillStyle = '#ffbf50'
  c.fill()
  c.lineWidth = 2
  c.strokeStyle = 'white'
  c.stroke()
  c.restore()
}

function say(str, ms = 2400) {
  $('msg').textContent = str
  clearTimeout(session.timer)
  session.timer = setTimeout(() => ($('msg').textContent = ''), ms)
}

function panel(lift = false) {
  if (interior.crossing) return
  session.paused = true
  controls.enabled = false
  clear()
  if (document.pointerLockElement) controls.unlock()
  $('screen').hidden = false
  $('options').hidden = lift
  $('lift').hidden = !lift
  $('reset').hidden = !session.started
  $('resume').textContent = session.started && !lift ? 'Продолжить' : 'Назад'
  $('screen')
    .querySelector('article')
    .setAttribute('aria-labelledby', lift ? 'liftTitle' : 'prefsTitle')
  for (const id of ['home', 'hud', 'kit']) $(id).inert = true
  if (!lift) {
    cancelBinding()
    $('tab' + menu.activeTab).focus({ preventScroll: true })
  } else $('resume').focus()
  if (lift)
    Array.from($('levels').children).forEach((b) =>
      b.classList.toggle('active', +b.textContent === playerState.landing),
    )
}

function toggleMap() {
  if (!viewing && (!session.started || session.paused || !playerState.out || playerState.shop)) return
  viewing = !viewing
  session.paused = viewing
  controls.enabled = !viewing
  clear()
  session.padId = session.lookId = null
  if (viewing) {
    session.freeCursor = false
    if (document.pointerLockElement) controls.unlock()
    paintPlan($('districtMap').getContext('2d'), true)
  }
  atlas.classList.toggle('open', viewing)
  atlas.setAttribute('aria-hidden', String(!viewing))
  if (viewing) closeMap.focus({ preventScroll: true })
  else {
    closeMap.blur()
    if (!mobile && !document.pointerLockElement)
      try {
        r.domElement.requestPointerLock()?.catch(() => {})
      } catch {}
  }
}

function slots(n) {
  return bag
    .slice(0, n)
    .map(
      (id, i) =>
        '<button class="slot" data-cmd="slot ' +
        i +
        '" aria-label="' +
        (i + 1) +
        ' · ' +
        (id ? goods[id][0] : 'Пусто') +
        '" aria-pressed="' +
        (i === selected) +
        '"><b>' +
        (i + 1) +
        '</b>' +
        (id ? icon(goods[id][4]) : '') +
        '</button>',
    )
    .join('')
}

function hotbar() {
  $('kit').hidden = !session.started
  $('quickSlots').innerHTML = slots(5)
}

function selectSlot(i) {
  selected = i
  hotbar()
  if (!sheet) say(bag[i] ? goods[bag[i]][0] : 'Пустой слот', 950)
}

function take(id) {
  let slot = bag.indexOf(null)
  if (slot < 0) return false
  bag[slot] = id
  hotbar()
  return true
}

function showSheet(page) {
  if (!session.started || interior.crossing || viewing || (session.paused && !sheet)) return
  session.paused = true
  controls.enabled = false
  clear()
  session.padId = session.lookId = null
  if (document.pointerLockElement) controls.unlock()
  uiTone(566, 0.096, 0.045, 'sine', 832)
  sheet = page
  notice = ''
  $('desk').hidden = false
  drawSheet()
  $('sheet').scrollTop = 0
}

function closeSheet() {
  sheet = ''
  $('desk').hidden = true
  hotbar()
  play()
}

function drawSheet() {
  const phone = apps.includes(sheet),
    sub = phone && sheet !== 'phone',
    id = bag[selected],
    item = goods[id]
  const title = {
    pack: 'Рюкзак',
    phone: 'Телефон',
    order: 'Пятёрочка Доставка',
    clinic: 'Звонок из поликлиники',
    chat: 'Чаты',
    stash: 'Шкаф-купе',
    fridge: 'Общий холодильник',
    sound: 'Bluetooth · Колонка',
    collect: 'Доставка',
  }[sheet]
  const pane = $('sheet')
  pane.className = phone ? 'phone' : ''
  let html =
    (phone ? '<div class="status">ЗВЁЗДНАЯ &nbsp; LTE ▴ &nbsp; ▰</div>' : '') +
    '<header>' +
    (sub ? btn('phone', '‹') : '') +
    '<div id="sheetTitle">' +
    title +
    '</div>' +
    btn('close', '×') +
    '</header>'
  if (sheet === 'phone') {
    html += line('Квартира № 152', money())
    for (const [a, d, n, t] of [
      [
        'order',
        'M2 4h3l3 12h11l3-9H6M10 20h1m6 0h1',
        'Пятёрочка Доставка',
        order ? (order.time > 0 ? 'Курьер уже в пути' : 'Заказ доставлен') : 'Еда и напитки',
      ],
      [
        'clinic',
        'M4 3h5l1 5-3 2q2 5 7 7l2-3 5 1v5Q6 23 4 3',
        'Звонок из поликлиники',
        interior.distraction ? 'Линия занята' : 'Позвонить в квартиру № 145',
      ],
      ['chat', 'M3 4h18v13H9l-6 4zM7 9h10m-10 4h6', 'Чаты', 'Наша компания · ' + messages.length],
    ])
      html += btn(a, icon(d) + '<span>' + n + '<em>' + t + '</em></span>', 'app')
  } else if (sheet === 'order') {
    if (order)
      html +=
        '<p><b>' +
        (order.time ? 'Курьер в пути' : 'Можно забирать') +
        '</b>' +
        (order.rope ? 'На балконе' : 'У входной двери') +
        ' · кв. 152<br>' +
        (order.quiet ? 'Не звонить в домофон' : 'Со звонком') +
        '</p>' +
        order.food.map((k) => line(goods[k][0])).join('')
    else {
      for (let k of Object.keys(goods).filter((k) => goods[k][3])) {
        const [name, , , price, path] = goods[k]
        html += line(
          icon(path),
          '<strong>' + name + '<em>' + price + ' ₽</em></strong>',
          btn('minus ' + k, '−', '', !cart[k]),
          cart[k] || 0,
          btn('plus ' + k, '+', '', cartSize() >= 10),
        )
      }
      html +=
        '<label>Не звонить в домофон<input id="quiet" type="checkbox" ' +
        (quiet ? 'checked' : '') +
        '></label>'
      html += row(
        btn('door', 'К двери', !byRope ? 'chosen' : ''),
        btn('rope', 'На верёвке через балкон', byRope ? 'chosen' : ''),
      )
      html +=
        line('Кв. 152 · Баланс', money()) +
        btn(
          'pay',
          cost() > interior.balance ? 'Недостаточно средств' : 'Заказать · ' + cost() + ' ₽',
          'wide',
          !cost() || cost() > interior.balance,
        )
    }
  } else if (sheet === 'clinic') {
    html +=
      '<p>В прихожей квартиры № 145 зазвонит телефон. Бабушка выйдет из спальни, чтобы ответить.</p>' +
      btn('call', interior.distraction ? 'Линия занята' : 'Позвонить', 'wide', !!interior.distraction)
  } else if (sheet === 'chat') {
    html +=
      line('Наша компания') +
      messages
        .slice(-8)
        .reverse()
        .map(([n, t]) => '<p><b>' + n + '</b>' + t + '</p>')
        .join('')
  } else if (sheet === 'pack') {
    html +=
      line(
        bag.filter(Boolean).length +
          ' / 10 · ' +
          bag.reduce((v, k) => v + (goods[k]?.[1] || 0), 0).toFixed(2) +
          ' кг',
        money(),
      ) +
      '<div class="grid">' +
      slots(10) +
      '</div>'
    html += item
      ? '<p><b>' + item[0] + '</b>' + item[1] + ' кг &nbsp; · &nbsp; Шум ' + item[2] + ' / 5</p>'
      : '<p>Пустой слот</p>'
    if (id) {
      if (item[3]) html += btn('eat', id === 'water' || id === 'energy' ? 'Выпить' : 'Съесть', 'wide')
      if (id === 'speaker') html += btn('music', speakerOn ? 'Выключить колонку' : 'Включить колонку', 'wide')
      html +=
        line('Поменять местами со слотом') +
        row(...[0, 1, 2, 3, 4].map((i) => btn('swap ' + i, i + 1, '', selected === i)))
    }
  } else if (sheet === 'sound') {
    html +=
      btn('music', speakerOn ? 'Выключить колонку' : 'Включить колонку', 'wide') +
      btn('pickup', 'Взять в рюкзак', 'wide')
  } else {
    const fridgePage = sheet === 'fridge',
      collect = sheet === 'collect',
      source = fridgePage ? fridge : collect ? order.food : hiddenGoods
    if (sheet === 'stash') html += btn('hide', 'Спрятаться в шкафу', 'wide')
    if (collect) html += btn('pass', order.rope ? 'Спуститься без заказа' : 'Выйти без заказа', 'wide')
    if (!source.length) html += '<p>Здесь пока пусто.</p>'
    source.forEach(
      (k, i) =>
        (html += line(icon(goods[k][4]), '<strong>' + goods[k][0] + '</strong>', btn('get ' + i, 'Забрать'))),
    )
    if (!collect) {
      html += line(fridgePage ? 'Из рюкзака' : 'Спрятать улики в шкаф')
      let any = false
      bag.forEach((k, i) => {
        if (k && (fridgePage ? goods[k][3] : ['speaker', 'pizza', 'box', 'key152'].includes(k))) {
          html += line(
            '<strong>' + goods[k][0] + '</strong>',
            btn('store ' + i, fridgePage ? 'Положить' : 'Спрятать'),
          )
          any = true
        }
      })
      if (!any)
        html +=
          '<p>' + (fridgePage ? 'В рюкзаке нет еды.' : 'Сюда можно убрать колонку, пиццу и коробки.') + '</p>'
    }
  }
  pane.innerHTML = html + '<div class="note" role="status">' + notice + '</div>'
}

function cost() {
  return Object.keys(cart).reduce((s, k) => s + cart[k] * goods[k][3], 0)
}

function cartSize() {
  return Object.values(cart).reduce((a, b) => a + b, 0)
}

function drawTitle() {
  // Decorating the logo must not change procedural world generation.
  const rand = Math.random
  const font = document.fonts?.load('700 300px poster', 'НЕ')
  Promise.resolve(font)
    .catch(() => {})
    .then(() => {
      let c = $('logo').getContext('2d')
      if (!c) return
      c.font = '700 300px poster'
      c.scale(1585 / c.measureText('НЕ ТОПАЙ!').width, 1.14)
      c.fillStyle = '#f2ebd9'
      c.fillText('НЕ ТОПАЙ', -5, 285)
      c.fillStyle = '#e13427'
      c.fillText('!', c.measureText('НЕ ТОПАЙ').width - 4, 285)
      c.globalCompositeOperation = 'destination-out'
      for (let i = 0; i < 28000; i++) {
        c.globalAlpha = rand() * 0.9
        c.fillRect(rand() * 1500, rand() * 300, rand() ** 4 * 5 + 1, rand() * 3)
      }
      for (let i = 0; i < 130; i++) {
        c.save()
        c.translate(rand() * 1400, rand() * 300)
        c.rotate(rand() * 3)
        c.fillRect(0, 0, rand() * 60, rand() * 1.4)
        c.restore()
      }
    })
}

function createPreferences() {
  for (const preset of presets) quality.add(new Option(preset.name, preset.name))
  tabs = [
    ['display', 'Графика и Экран', 'M3 4h18v13H3zM8 21h8M12 17v4'],
    ['mixer', 'Звук', 'M3 14v-3a9 9 0 0118 0v3M3 13h4v7H5a2 2 0 01-2-2zM21 13h-4v7h2a2 2 0 002-2z'],
    [
      'bindings',
      'Управление',
      'M2 5h20v14H2zM6 9h.2M10 9h.2M14 9h.2M18 9h.2M6 12h.2M10 12h.2M14 12h.2M18 12h.2M8 15h8',
    ],
    ['interface', 'Интерфейс', 'M3 4h18v16H3zM9 4v16M9 10h12'],
  ]

  svgPath = (d) => '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + d + '"/></svg>'

  tabs.forEach(([id, label, path], i) => {
    const b = document.createElement('button')
    b.id = 'tab' + i
    b.setAttribute('role', 'tab')
    b.setAttribute('aria-controls', id)
    $(id).setAttribute('aria-labelledby', b.id)
    b.innerHTML = svgPath(path) + label
    b.onclick = () => selectPrefsTab(i)
    b.onkeydown = (e) => {
      if (['ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault()
        selectPrefsTab((i + (e.code === 'ArrowLeft' ? 3 : 1)) % 4, true)
      }
    }
    $('prefTabs').append(b)
  })

  prefRow('display', 'cap', 'Лимит кадров', fpsOptions)

  prefRow('display', 'scale', 'Масштаб рендера', [50, 100, 1], '%')

  prefRow('display', 'fov', 'Угол обзора (FOV)', [65, 105, 1], '°')

  prefRow('display', 'brightness', 'Яркость', [0.7, 1.5, 0.01], '×')

  prefRow('display', 'shadows', 'Тени')

  prefRow('display', 'bloom', 'Свечение (Bloom)')

  prefRow('display', 'fps', 'Счётчик FPS')

  for (const [id, name] of Object.entries(channelLabels)) {
    prefRow('mixer', id, name, [0, 100, 1], '%')
    $(id + 'Mute').onclick = () => {
      prefs[id + 'Mute'] = !prefs[id + 'Mute']
      reflectMute(id)
      mixLevels()
      savePreferences()
    }
  }

  prefRow('bindings', 'sense', 'Чувствительность камеры', [0.2, 3, 0.05], '×')

  prefRow('bindings', 'invert', 'Инверсия оси Y')

  prefRow('bindings', 'bob', 'Покачивание камеры', [0, 100, 1], '%')

  prefRow('bindings', 'crouch', 'Приседание', { hold: 'Удержание', toggle: 'Переключение' })

  $('bindings').insertAdjacentHTML(
    'beforeend',
    '<h3>Клавиатура</h3><div id=bindList></div><p id=bindNote role=status></p><h3>Сенсорные кнопки</h3>',
  )

  for (const [id, [name]] of Object.entries(binds)) {
    const b = document.createElement('button')
    b.id = 'key_' + id
    b.setAttribute('aria-label', name)
    b.title = 'Назначить клавишу'
    const line = document.createElement('div')
    line.className = 'bindRow'
    line.textContent = name
    line.append(b)
    $('bindList').append(line)
    b.onclick = () => {
      const same = menu.binding === id
      cancelBinding()
      if (same) return
      menu.binding = id
      b.textContent = '…'
      b.classList.add('listening')
      $('bindNote').textContent = 'Нажмите клавишу. Esc отменяет назначение.'
    }
  }

  prefRow('bindings', 'mode', 'Показывать кнопки', { auto: 'Авто', show: 'Всегда', hide: 'Скрыть' })

  prefRow('bindings', 'touchSize', 'Размер', [65, 135, 1], '%')

  prefRow('bindings', 'opacity', 'Непрозрачность', [20, 100, 1], '%')

  $('bindings').insertAdjacentHTML('beforeend', '<p id=help></p>')

  prefRow('interface', 'prompts', 'Подсказки действий')

  prefRow('interface', 'map', 'Мини-карта на улице')

  prefRow('interface', 'haptic', 'Вибрация при действиях и стуках')

  for (const id of settingIds)
    $(id).oninput = () => {
      const el = $(id)
      prefs[id] = el.type === 'checkbox' ? el.checked : el.type === 'range' ? +el.value : el.value
      if (id === 'crouch' || id === 'mode') resetDuck()
      reflectRange(id)
      settings()
      savePreferences()
    }

  quality.oninput = () => {
    const i = quality.selectedIndex
    prefs.quality = i
    prefs.shadows = presets[i].shadows
    prefs.bloom = canBloom && presets[i].bloom
    refreshMenu()
    settings()
    savePreferences()
  }

  $('defaults').onclick = () => {
    cancelBinding()
    Object.assign(prefs, defaults)
    resetDuck()
    refreshMenu()
    settings()
    savePreferences()
  }
}

function populateSettings() {
  refreshMenu()

  selectPrefsTab(0)

  for (const row of document.querySelectorAll('.steps')) {
    Array.from(quality.options).forEach(({ text }, i) => {
      const b = document.createElement('button')
      b.value = i
      b.innerHTML =
        '<i aria-hidden="true">' +
        [0, 1, 2, 3]
          .map((k) => '<b style="height:' + (4 + 2 * k) + 'px;opacity:' + (k <= i ? 1 : 0.18) + '"></b>')
          .join('') +
        '</i>' +
        text
      b.onclick = () => {
        quality.selectedIndex = i
        quality.dispatchEvent(new Event('input'))
      }
      row.append(b)
    })
  }
}

function bindMenu() {
  $('start').onclick = () => {
    if (session.started || !session.ready) return
    session.started = true
    cam.rotation.set(0, 0, 0)
    play()
    say(
      mobile
        ? 'Осмотритесь движением пальца'
        : keyName(prefs.forward) +
            ' — вперёд   ·   ' +
            keyName(prefs.interact) +
            ' — действие   ·   ' +
            keyName(prefs.flash) +
            ' — фонарь   ·   Esc — пауза',
      4600,
    )
  }

  $('config').onclick = $('gear').onclick = () => panel()

  $('resume').onclick = $('dismiss').onclick = play

  $('screen').addEventListener('click', () => uiTone(572, 0.049, 0.035, 'sine', 389))

  $('screen').addEventListener('pointerdown', (ev) => {
    if (menu.binding && !ev.target.closest('.listening')) cancelBinding()
  })

  $('reset').onclick = () => {
    if (interior.flatWorld) leaveFlat()
    playerState.x = 0.41
    playerState.z = entrances[2] - 5.42
    playerState.entrance = 2
    playerState.floor = playerState.landing = 6
    playerState.y = 16.5
    playerState.out = playerState.shop = playerState.upstairs = false
    for (let c of cars) Object.assign(c, { mode: 'idle', h: 0, open: 0, rider: false })
    cam.rotation.set(-0.06, 1.08, 0)
    play()
  }

  atlas = $('atlas')
  closeMap = $('hideMap')

  viewing = false
  session.freeCursor = false

  radar.onclick = toggleMap

  atlas.onclick = (ev) => {
    if (viewing && (ev.target === atlas || ev.target === closeMap)) toggleMap()
  }

  controls.addEventListener('unlock', () => {
    if (!session.paused && !mobile && !session.freeCursor) panel()
  })

  controls.addEventListener('lock', () => {
    session.freeCursor = false
  })

  $('levels').style.gridTemplateColumns = 'repeat(2,1fr)'

  for (const i of [8, 9, 6, 7, 4, 5, 2, 3, 1]) {
    const b = document.createElement('button')
    b.textContent = i
    b.style.gridColumn = i > 1 && i % 2 ? '2' : '1'
    b.style.gridRow = 5 - Math.floor(i / 2)
    b.style.height = 'clamp(30px,9dvh,48px)'
    $('levels').append(b)
    b.onclick = () => {
      play()
      playerState.reach = 1
      requestFloor(i, true)
    }
  }
}

function inventory() {
  // Apartment state lives across visits. Only the active Scene owns the camera.
  apps = ['phone', 'order', 'clinic', 'chat']

  sheet = ''
  selected = 0
  order = null
  quiet = true
  byRope = false

  speakerOn = false
  notice = ''
  hiddenGoods = []
  speakerPlaced = true

  bag = Array(10).fill(null)
  if (playerState.character === 'Даня') bag[0] = 'key152'
  fridge = ['water', 'energy', 'pizza', 'chips']
  cart = {}
  messages = [
    ['Кирилл', 'Мяч на диване. Кто во двор?'],
    ['Макс', 'Если закажете пиццу, не звоните в домофон. Бабушка снизу всё слышит.'],
    ['Кирилл', 'Можно через балкон. Верёвка у окна.'],
  ]

  goods = {
    key152: ['Ключ от кв. 152', 0.035, 1, 0, 'M14 10a5 5 0 1 0-4 4L3 21h5v-3h3v-3l3-3zM16 7h1'],
    pizza: ['Пицца', 0.68, 2, 310, 'M12 3 2 19Q12 23 22 19ZM4 16Q12 20 20 16M11 11h1m2 3h1m-7 0h1'],
    energy: ['Энергетик', 0.34, 2, 110, 'M8 3h8v18H8zM9 5h6m-2 3-3 5h4l-3 4'],
    chips: ['Чипсы', 0.14, 3, 95, 'M5 3h14l-1 6v6l1 6H5l1-6V9zM6 6h12M6 18h12M9 13q3-7 6 0-3 4-6 0'],
    water: ['Вода', 0.52, 1, 45, 'M10 3h4v4l2 3v10q-4 2-8 0V10l2-3zM8 11h8m-8 5h8'],
    speaker: ['Колонка', 0.88, 5, 0, 'M7 3h10v18H7zM11 7h2M12 11a3.5 3.5 0 1 0 .01 0'],
    box: ['Коробка от пиццы', 0.09, 2, 0, 'M2 9l10-5 10 5v6l-10 5-10-5zM2 9l10 5 10-5M12 14v6'],
    ball: [
      'Мяч Кирилла',
      0.43,
      3,
      0,
      'M12 2a10 10 0 1 0 .01 0M12 7l5 4-2 5H9l-2-5zM12 7V2m5 9 4-1m-6 6 3 4m-9-4-3 4m1-9-4-1',
    ],
  }

  icon = (d) => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'

  btn = (a, t, cls = '', disabled = false) =>
    '<button data-cmd="' + a + '" class="' + cls + '" ' + (disabled ? 'disabled' : '') + '>' + t + '</button>'

  row = (...a) => '<div class="row">' + a.join('') + '</div>'

  line = (...a) => '<div class="line">' + a.join('') + '</div>'

  money = () => '<span class="cash">' + interior.balance + ' ₽</span>'

  $('bagKey').onclick = () => showSheet('pack')

  $('phoneKey').onclick = () => showSheet('phone')

  $('quickSlots').onclick = (ev) => {
    let b = ev.target.closest('button')
    if (b && !session.paused) selectSlot(+b.dataset.cmd.split(' ')[1])
  }

  $('desk').onchange = (ev) => {
    if (ev.target.id === 'quiet') quiet = ev.target.checked
  }

  $('desk').onclick = (ev) => {
    if (ev.target === $('desk')) return closeSheet()
    const b = ev.target.closest('button')
    if (!b) return
    const [cmd, k] = b.dataset.cmd.split(' ')
    notice = ''
    if (cmd === 'close') return closeSheet()
    if (cmd === 'pass') {
      closeSheet()
      return transition(order.rope ? 145 : 0, order.rope)
    }
    if (cmd === 'hide') {
      interior.resting = {
        x: playerState.x,
        z: playerState.z,
        pitch: cam.rotation.x,
        yaw: cam.rotation.y,
        closet: true,
      }
      playerState.x = clamp(playerState.x, 6.88, 11.38)
      playerState.z = 11.286
      playerState.eye = 1.285
      cam.rotation.set(-0.057, 0, 0)
      $('hud').classList.add('hiding')
      return closeSheet()
    }
    if (apps.includes(cmd)) return showSheet(cmd)
    if (cmd === 'slot') selectSlot(+k)
    if (cmd === 'swap') {
      ;[bag[k], bag[selected]] = [bag[selected], bag[k]]
      selected = +k
    }
    if (cmd === 'eat') {
      bag[selected] = bag[selected] === 'pizza' ? 'box' : null
      sound(290, 0.14, 0.08, 'triangle', 110)
    }
    if (cmd === 'pickup') {
      if (take('speaker')) {
        speakerPlaced = false
        return closeSheet()
      }
      notice = 'Рюкзак полон'
    }
    if (cmd === 'music') {
      speakerOn = !speakerOn
      return closeSheet()
    }
    if (cmd === 'get') {
      const src = sheet === 'fridge' ? fridge : sheet === 'collect' ? order.food : hiddenGoods
      if (take(src[k])) {
        src.splice(+k, 1)
        if (sheet === 'collect' && !src.length) {
          order = null
          return closeSheet()
        }
      } else notice = 'Рюкзак полон'
    }
    if (cmd === 'store') {
      const id = bag[k],
        dest = sheet === 'fridge' ? fridge : hiddenGoods
      if (id === 'speaker') speakerOn = false
      dest.push(id)
      bag[k] = null
    }
    if (cmd === 'plus' || cmd === 'minus') cart[k] = clamp((cart[k] || 0) + (cmd === 'plus' ? 1 : -1), 0, 10)
    if (cmd === 'door' || cmd === 'rope') byRope = cmd === 'rope'
    if (cmd === 'pay' && !order && cost() > 0 && cost() <= interior.balance) {
      interior.balance -= cost()
      order = {
        food: Object.keys(cart).flatMap((k) => Array(cart[k]).fill(k)),
        time: 12,
        rope: byRope,
        quiet,
      }
      for (let id in cart) cart[id] = 0
      messages.push(['Вы', 'Заказ оформлен. ' + (byRope ? 'Встречаем на балконе!' : 'Заберём у двери.')])
      uiTone(690)
    }
    if (cmd === 'call' && !interior.distraction) {
      interior.distraction = 35
      messages.push(['Вы', 'Звоню бабушке из поликлиники.'])
      closeSheet()
      say('Идёт вызов · Квартира № 145')
      uiTone(430, 0.68)
      return
    }
    hotbar()
    drawSheet()
  }
}

export {
  cancelBinding,
  captureKey,
  drawRadar,
  say,
  panel,
  viewing,
  toggleMap,
  apps,
  sheet,
  order,
  speakerOn,
  speakerPlaced,
  bag,
  messages,
  hotbar,
  selectSlot,
  take,
  showSheet,
  closeSheet,
  drawTitle,
  createPreferences,
  populateSettings,
  bindMenu,
  inventory,
}
