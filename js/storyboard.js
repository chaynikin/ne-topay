// Shots start at absolute times in seconds. Audio, captions and camera use the
// same playhead, including after a slow frame or a background-tab suspension.
const days = [0, 1, 10, 20, 30, 45, 50, 75]
export const films = [
  [
    'Пари на 100 дней',
    22,
    [
      [0, 'street'],
      [5, 'porch'],
      [6.55, 'ascent'],
      [8, 'door'],
      [9, 'bet'],
      [17.45, 'wrench'],
    ],
    [
      [9, 'Даня', 'Предки уехали на 100 дней. Хата полностью наша!'],
      [10.7, 'Артемий', 'Спорим, что мы тут 100 дней проживём и ни разу не спалимся?'],
      [12.6, 'Кирилл', 'Да легко! Главное — не топать, а то бабка снизу с ума сойдёт.'],
      [14.55, 'Борик', 'По рукам! Кто спалится — проставляется шавермой на всех.'],
      [16.9],
    ],
  ],
  [
    'День 1. Тишина — залог успеха',
    7,
    [
      [0, 'morning'],
      [2.7, 'lounge'],
      [4.45, 'arrival'],
    ],
  ],
  ['День 10. Слуховой аппарат', 10, [[0, 'aid']], [[6.2, '', 'Слух бабки вырос в 1.5 раза!']]],
  [
    'День 20. Кот Барсик',
    9,
    [
      [0, 'cat'],
      [4.5, 'climb'],
      [7, 'meow'],
    ],
    [[7.65, 'Барсик', 'Мяу!']],
  ],
  [
    'День 30. Симфония перфоратора',
    9,
    [
      [0, 'drill'],
      [4.7, 'storm'],
    ],
  ],
  [
    'День 45. Час Х — 03:00 ночи',
    12,
    [
      [0, 'clock'],
      [3.5, 'lift'],
      [9, 'mist'],
    ],
  ],
  ['День 50. Патруль на лавочке', 8, [[0, 'watch']]],
  [
    'День 75. Авария на подстанции',
    9,
    [
      [0, 'spark'],
      [2.4, 'blackout'],
      [4.55, 'tv'],
      [6.55, 'halt'],
    ],
  ],
  [
    'Участковый у двери!',
    8,
    [
      [0, 'police'],
      [5.7, 'door'],
    ],
    [
      [1.25, 'Бабушка', 'Вот они, товарищ лейтенант! Весь дом на уши поставили!'],
      [6.5, '', '60 секунд на уборку!'],
    ],
  ],
]
export const endings = {
  legend: [
    'Легенды Звёздной',
    18,
    [
      [0, 'sunrise'],
      [3, 'heroes'],
      [7.7, 'fireworks'],
      [12, 'curtain'],
      [14.5, 'rise'],
    ],
  ],
  quiet: [
    'Тихие выжившие',
    12,
    [
      [0, 'sneak'],
      [5.4, 'bump'],
      [8, 'stop'],
    ],
  ],
  loss: ['Звонок родителям', 12, [[0, 'bust']], [[5.2, 'Бабушка', 'Допрыгались, голубки!'], [9.5]]],
}

// Observe authoritative day and police incident edges, including replicated
// changes on guests. A restored checkpoint must not replay its dawn.
export function storyEvents(game, saved) {
  let day = game.day
  let police = game.event?.type === 'police'
  const queue = saved ? [] : [1]
  return function next(ready) {
    if (day !== game.day) {
      day = game.day
      const id = days.indexOf(day)
      if (id > 1) queue.push(id)
    }
    const alert = game.stars === 5 && game.event?.type === 'police'
    if (alert && !police) queue.unshift(8)
    if (!alert && police && queue[0] === 8) queue.shift()
    police = alert
    return ready ? queue.shift() : undefined
  }
}
