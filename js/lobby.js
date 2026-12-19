import { $ } from './config.js'
import { team, displayTeam, game as g, read, write } from './campaign.js'
import { room, connect, leave, mine, pick, options, startRoom, canStart, post } from './coop.js'
import { syncHandlers } from './sync.js'
import { say } from './ui.js'
import { initSound } from './main.js'

function status(text) {
  $('netStatus').textContent = text
}
function paint() {
  $('connect').hidden = true
  $('seats').hidden = false
  $('lobbyTitle').textContent = 'Комната ' + room.code
  $('roster').replaceChildren()
  displayTeam.forEach(([role, name, perk]) => {
    const b = document.createElement('button'),
      seat = room.players.find((p) => p.role === role)
    const who = document.createElement('strong'),
      state = document.createElement('span')
    who.textContent = name
    state.textContent = seat
      ? (seat.ready ? '✓ ' : '') + seat.name + (seat === mine() ? ' · ты' : '')
      : room.bots
        ? 'Бот · занять'
        : 'Свободно'
    b.disabled = !!seat && seat !== mine()
    b.classList.toggle('mySeat', seat === mine())
    b.title = seat === mine() ? 'Освободить героя' : perk
    b.append(who, state)
    b.onclick = () => pick({ role: seat === mine() ? null : role })
    $('roster').append(b)
  })
  $('readyUp').disabled = mine().role === null
  $('readyUp').textContent = mine().ready ? 'Не готов' : 'Готов'
  $('beginRoom').hidden = !room.host
  $('beginRoom').disabled = !canStart()
  $('netPace').value = room.pace
  $('fillBots').checked = room.bots
  $('netPace').disabled = $('fillBots').disabled = !room.host
  const waitingForRole = room.players.filter((p) => p.role === null)
  const summary = 'Комната найдена! Игроков: ' + room.players.length + '/6 · ' + room.broker
  const hint = waitingForRole.length
    ? 'Выбирают героя · ' + waitingForRole.map((p) => p.name).join(', ')
    : 'Готовы ' +
      room.players.filter((p) => p.ready).length +
      ' из ' +
      room.players.length +
      '. Нажми свою карточку, чтобы освободить героя.'
  status(summary + ' · ' + hint)
}
function waiting(value) {
  for (const b of $('connect').querySelectorAll('input,button')) b.disabled = value
}
function reset() {
  waiting(false)
  $('lobbyTitle').textContent = 'Кооператив'
  $('seats').hidden = $('shareLink').hidden = true
  $('connect').hidden = false
  status('')
}
export function bindRoom(launch, finish) {
  const dialog = $('network')
  const code = new URL(location.href).searchParams.get('room')
  if (code && /^[a-z0-9]{5}$/i.test(code)) $('inviteCode').value = code.toUpperCase()
  $('nickname').value = read('zvezda.name') || ''
  $('online').onclick = () => {
    $('playMode').close()
    reset()
    dialog.showModal()
  }
  dialog.onclose = () => {
    if (!room.live) leave()
  }
  const sync = syncHandlers(finish)
  function enter(code) {
    const name = $('nickname').value.trim() || 'Сосед'
    write('zvezda.name', name)
    status('Подключение…')
    waiting(true)
    connect(
      code,
      name,
      {
        ...sync,
        status,
        paint,
        start() {
          dialog.close()
          launch()
          sync.reset()
        },
        error(reason, live) {
          if (live) {
            $('compose').close()
            g.selected = team.map((_, i) => i)
            g.fast = false
            say(reason + '. Продолжаешь с ботами.', 7000)
          } else {
            reset()
            status(reason)
          }
        },
      },
      $('prefer443').checked,
    )
  }
  $('createRoom').onclick = () => enter('')
  $('joinForm').onsubmit = (e) => {
    e.preventDefault()
    const code = $('inviteCode').value.trim().toUpperCase()
    if (!/^[A-Z0-9]{5}$/.test(code)) return status('Введи 5 латинских букв или цифр')
    enter(code)
  }
  $('copyLink').onclick = async () => {
    const url = new URL(location.href)
    url.searchParams.set('room', room.code)
    try {
      await navigator.clipboard.writeText(url.href)
      status('Ссылка скопирована')
    } catch {
      const field = $('shareLink')
      field.hidden = false
      field.value = url.href
      field.select()
      status('Скопируй выделенную ссылку')
    }
  }
  $('netPace').onchange = $('fillBots').onchange = () => options($('fillBots').checked, +$('netPace').value)
  $('readyUp').onclick = () => {
    try {
      initSound()
    } catch {}
    pick({ ready: !mine().ready })
  }
  $('beginRoom').onclick = startRoom
  $('cancelText').onclick = () => $('compose').close()
  $('sendText').onsubmit = (e) => {
    e.preventDefault()
    post($('chatText').value)
    $('chatText').value = ''
    $('compose').close()
  }
}
