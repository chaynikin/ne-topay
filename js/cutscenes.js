import { $, buses, prefs, frameInterval } from './config.js'
import { game } from './campaign.js'
import { interior, session } from './state.js'
import { audio, controls, initSound, r, wind, hum, mobile } from './main.js'
import { clear } from './player.js'
import { makeShot } from './filmsets.js'
import { films, endings, storyEvents } from './storyboard.js'

let active, nextEvent, bannerTimer
function banner(text) {
  const el = $('filmBanner')
  clearTimeout(bannerTimer)
  el.textContent = text
  el.hidden = false
  bannerTimer = setTimeout(() => (el.hidden = true), 3200)
}
export function beginStory(saved) {
  nextEvent = storyEvents(game, saved)
}
export function finishStory(ending, done) {
  nextEvent = null
  if (active) stop()
  const film = [...endings[ending]]
  film[0] = game.ending
  if (!prefs.cutscenes) {
    done()
    banner(film[0])
  } else start(9, film, done)
}

export function bindCinema(chooseMode) {
  const dialog = $('cinema')
  $('prologue').onclick = () => start(0, films[0])
  $('filmPlay').onclick = () => {
    stop()
    chooseMode()
  }
  $('filmMenu').onclick = $('filmSkip').onclick = stop
  dialog.oncancel = (e) => {
    e.preventDefault()
    stop()
  }
  window.addEventListener(
    'keydown',
    (e) => {
      if (!active) return
      e.stopImmediatePropagation()
      if (!['Space', 'Enter', 'NumpadEnter', 'Escape'].includes(e.code)) return
      if (active.card && e.code !== 'Escape' && e.target.closest?.('#filmEnd')) return
      e.preventDefault()
      if (!e.repeat) stop()
    },
    true,
  )
}

function start(id, film, done) {
  if (active) return
  const dialog = $('cinema')
  active = {
    id,
    film,
    done,
    time: 0,
    last: null,
    paused: session.paused,
    controls: controls.enabled,
    relock: session.started && !mobile && !session.freeCursor,
    sources: [],
    focus: document.activeElement,
  }
  session.paused = true
  controls.enabled = false
  clear()
  if (document.pointerLockElement) {
    // Unlock is asynchronous. Suppress the pause menu even if Skip wins the
    // race with pointerlockchange. The normal lock listener clears freeCursor.
    session.freeCursor = true
    controls.unlock()
  }
  try {
    initSound()
  } catch {
    /* Silent playback if audio is unavailable. */
  }
  if (audio && (id === 8 || film[2][0][1] === 'bust')) {
    const f = active
    const clip =
      id === 8
        ? new URL('../assets/film-raid.mp3', import.meta.url)
        : new URL('../assets/film-bust.mp3', import.meta.url)
    fetch(clip)
      .then((res) => res.arrayBuffer())
      .then((bytes) => audio.decodeAudioData(bytes))
      .then((buffer) => {
        if (active === f) f.voice = buffer
      })
      .catch(() => {
        /* The complete lines are also captioned. */
      })
  }
  if (hum) hum.gain.value = 0
  if (wind) wind.gain.value = 0.012
  $('filmEnd').hidden = true
  $('filmTitle').textContent = film[0]
  $('filmTitle').hidden = false
  $('filmCaption').replaceChildren()
  $('filmFlash').style.opacity = 0
  dialog.showModal()
  $('filmSkip').focus()
}
function stop() {
  if (!active) return
  const f = active
  active = null
  f.shot?.dispose()
  for (const node of f.sources) node.stop()
  $('cinema').close()
  clear()
  session.paused = f.paused
  controls.enabled = f.controls
  if (f.done) return f.done()
  f.focus?.focus({ preventScroll: true })
  if (f.relock && !session.paused) r.domElement.requestPointerLock?.()?.catch(() => {})
}

// Route through the same user volume, 2x boost and limiter as gameplay.
// Noise bursts use a filtered buffer; tonal cues sweep between two frequencies.
function cue(from, to, duration, volume, type = 'sine') {
  if (!audio || !buses.danger) return
  const now = audio.currentTime,
    gain = audio.createGain()
  const hiss = type === 'noise'
  const source = hiss ? audio.createBufferSource() : audio.createOscillator()
  const filter = hiss ? audio.createBiquadFilter() : source
  if (hiss) {
    const buffer = audio.createBuffer(1, Math.ceil(duration * audio.sampleRate), audio.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    source.buffer = buffer
    source.connect(filter)
  } else source.type = type
  filter.frequency.setValueAtTime(from, now)
  filter.frequency.exponentialRampToValueAtTime(to, now + duration)
  gain.gain.setValueAtTime(0, now)
  gain.gain.linearRampToValueAtTime(volume, now + 0.009)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)
  filter.connect(gain).connect(buses.danger)
  source.start(now)
  source.stop(now + duration)
  active.sources.push(source)
}

function draw(f, dt) {
  const [, end, shots, lines = []] = f.film
  const t = f.time
  if (t >= end) {
    if (f.id !== 0) return stop()
    f.card = true
    f.shot?.dispose()
    f.shot = null
    $('filmTitle').hidden = true
    $('filmCaption').replaceChildren()
    $('filmEnd').hidden = false
    $('filmPlay').focus()
    return
  }
  const index = shots.findLastIndex(([at]) => t >= at)
  const [start, name] = shots[index],
    duration = (shots[index + 1]?.[0] ?? end) - start
  if (f.index !== index) {
    f.shot?.dispose()
    f.shot = null
    f.shot = makeShot(name)
    f.index = index
    f.prev = -1
  }
  const local = t - start,
    shot = f.shot
  for (const [at, ...sound] of shot.sounds) if (at > f.prev && at <= local) cue(...sound)
  f.prev = local
  const line = lines.findLast(([at]) => t >= at)
  if (f.voice && line?.[1] === 'Бабушка') {
    const offset = t - line[0]
    if (offset < f.voice.duration) {
      const voice = audio.createBufferSource()
      voice.buffer = f.voice
      voice.connect(buses.danger)
      voice.start(0, offset)
      f.sources.push(voice)
    }
    f.voice = null
  }
  if (line !== f.line) {
    f.line = line
    const caption = $('filmCaption')
    caption.replaceChildren()
    if (line?.[2]) {
      const speaker = document.createElement('b')
      speaker.textContent = line[1]
      caption.append(speaker, line[2])
      caption.animate(
        [
          { opacity: 0, transform: 'translateY(7px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 160 },
      )
    }
  }
  $('filmTitle').hidden = t > 3.1
  const flash = $('filmFlash')
  flash.style.background = f.id === 8 ? '#d00' : 'black'
  flash.style.opacity = Math.max(0, 1 - t * 4, 1 - (end - t) / (f.id === 9 ? 1.35 : 0.43))
  shot.draw(local, local / duration, dt, flash)
}

export function filmFrame(now) {
  if (!active && game.active && nextEvent) {
    const ready = !interior.crossing && !game.task && $('campaign').hidden && $('screen').hidden
    const id = nextEvent(ready)
    if (id !== undefined) {
      if (prefs.cutscenes) start(id, films[id])
      else banner(films[id][0])
    }
  }
  if (!active) return false
  const f = active
  if (f.card) return true
  const elapsed = f.last === null ? 0 : now - f.last
  if (f.last !== null && elapsed + 0.3 < frameInterval()) return true
  f.last = now
  const dt = Math.max(0, Math.min(0.15, elapsed / 1000))
  f.time += dt
  try {
    draw(f, dt)
  } catch (err) {
    console.error('Cutscene failed', err)
    stop()
  }
  return true
}
