import { gates, startRace, raceStep } from './regatta'
import {
  newVoyage,
  calendar,
  seasons,
  advanceTo,
  upgrade,
  salvage,
  checkWinch,
  stats,
  order,
  fleet,
} from './voyage'
import { restore, save } from './save'
import { makeScene, sites } from './scene'
import { effects } from './effects'
import { interfaceLayer, conditions } from './ui'
import { soundscape } from './sound'
import { tackle } from './fishing'

const $ = (id) => document.getElementById(id)
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const smooth = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-dt * rate))
const initial = () => ({
  ...newVoyage(),
  tracking: false,
  race: null,
  records: fleet.map(() => 0),
  result: null,
  x: 0,
  z: 0,
  yaw: 0.48,
  orbit: innerWidth < innerHeight ? -0.101 : -0.48,
  tilt: 0,
  time: 0,
  speed: 0,
  turn: 0,
  zoom: 1,
  travel: 0,
  active: 1,
  mode: 0,
  weatherTime: 0,
  visited: [],
  catches: [],
  fishing: null,
  paused: false,
  completed: false,
  winTime: 0,
})
async function start() {
  const world = await makeScene(),
    { u } = world,
    state = { ...initial(), sound: true }
  const capture = import.meta.env.DEV && new URLSearchParams(location.search).has('capture')
  const persistent = !capture || new URLSearchParams(location.search).has('persist')
  if (persistent) restore(state, sites)
  let savedAt = state.time
  function checkpoint() {
    if (!persistent) return
    savedAt = state.time
    if (!save(state) && !state.storageError) {
      state.storageError = true
      ui.toast('浏览器无法存档，当前进度仅在此页有效', 4)
    }
  }
  window.addEventListener('pagehide', checkpoint)
  const audio = soundscape(import.meta.env.DEV ? window.captureAudio : null),
    fx = effects(world),
    raceGates = gates(world),
    tackleBox = tackle(world, state, audio)
  let held = {},
    stickX = 0,
    stickY = 0,
    drag = null,
    viewTime = -10,
    lastHit = -10,
    waveAge = 99,
    last = performance.now()
  const actions = {
    reset() {
      Object.assign(state, initial())
      u.surge.value = u.dusk.value = u.storm.value = 0
      u.front.value = 999
      waveAge = 99
      lastHit = -10
      viewTime = -10
      updateCalendar(0, true)
      world.place(state, 0)
      checkpoint()
      tackleBox.reset()
      ui.toast('新航程已开启')
    },
    race() {
      if (state.race) {
        state.race = null
        ui.toast('已退出比赛')
      } else {
        startRace(state)
        ui.toast('依次驶过九道金色航门', 1.6)
        waveAge = 99
      }
      checkpoint()
    },
    fish() {
      if (state.race) return ui.toast('比赛中 · 从海图退出比赛')
      if (state.paused) return
      if (state.winch) return ui.toast('请先完成打捞')
      tackleBox.act(ui.toast)
      checkpoint()
    },
    salvage() {
      if (state.paused || state.race) return
      const before = state.recovered
      salvage(state, ui.toast)
      if (before !== state.recovered) audio.splash()
      checkpoint()
    },
    upgrade() {
      if (!upgrade(state)) return
      state.speed = 0
      state.zoom = 1
      state.orbit = -0.68
      state.tilt = 0
      viewTime = state.time
      world.place(state, 0)
      world.render()
      checkpoint()
      ui.toast('改装完成 · ' + fleet[state.tier].name + (state.refit ? ' +' + state.refit : ''))
    },
    wait(hour) {
      if (state.fishing || state.winch || state.race) return
      advanceTo(state, hour)
      checkpoint()
      const date = calendar(state)
      ui.toast('第 ' + date.day + ' 天　' + seasons[date.season] + '季 · ' + date.clock)
    },
    sound() {
      state.sound = !state.sound
      audio.enable(state.sound)
    },
    weather(mode) {
      state.mode = mode
      state.weatherTime = 0
      if (mode === 4) waveAge = 99
      ui.toast(mode === 4 ? '海啸来袭 · 迎向浪头' : conditions[mode], 1.65)
    },
    pause() {
      clearKeys()
      audio.enable(false)
    },
    resume() {
      if (state.sound) audio.enable(true)
      last = performance.now()
    },
    cinema() {
      $('hud').hidden = !$('hud').hidden
    },
  }
  const ui = interfaceLayer(state, world, actions)
  function unlockAudio() {
    if (state.sound && !state.paused) audio.enable(true)
    window.removeEventListener('pointerdown', unlockAudio)
    window.removeEventListener('keydown', unlockAudio)
  }
  window.addEventListener('pointerdown', unlockAudio)
  window.addEventListener('keydown', unlockAudio)
  function updateCalendar(dt, snap = false) {
    const before = calendar(state).season
    state.hours += (dt * 24) / 210
    const { hour, season } = calendar(state)
    if (before !== season) ui.toast(seasons[season] + '季到来 · 鱼群已变化')
    const sun = Math.sin(((hour - 6.5) * Math.PI) / 12)
    const k = snap ? 1 : 1 - Math.exp(-dt * 1.8)
    u.night.value += (clamp((0.15 - sun) / 0.46, 0, 1) - u.night.value) * k
    u.daylight.value += (Math.max(0, sun) - u.daylight.value) * k
    for (let i = 0; i < 4; i++) {
      const v = u.season.value.getComponent(i)
      u.season.value.setComponent(i, v + (Number(i === season) - v) * k)
    }
    return clamp(1 - Math.abs(sun) * 3.2, 0, 1)
  }
  function updateWeather(dt, snap = false) {
    const twilight = updateCalendar(dt, snap)
    state.weatherTime += dt
    const w = state.weatherTime % 152
    const next = state.mode || (w < 62 ? 1 : w < 87 ? 2 : w < 114 ? 3 : w < 139 ? 4 : 2)
    if (state.active !== next && !state.mode)
      ui.toast(['', '风平浪静', '晚霞映海', '雷暴接近', '海啸来袭 · 迎向浪头'][next])
    state.active = next
    const rate = state.mode ? 2.12 : 0.64
    const blend = snap ? 100 : dt
    u.dusk.value = smooth(u.dusk.value, next === 2 ? 1 : twilight, rate, blend)
    u.storm.value = smooth(u.storm.value, next >= 3 ? 1 : 0, rate, blend)
    u.surge.value = smooth(u.surge.value, next === 4 ? 1 : 0, rate, blend)
    if (next === 4) {
      if (waveAge > 12.8) {
        const a = state.yaw + state.orbit
        u.waveDir.value.set(Math.sin(a), Math.cos(a))
        u.front.value = state.x * Math.sin(a) + state.z * Math.cos(a) - 67
        waveAge = 0
      }
      waveAge += dt
    } else waveAge = 99
    if (u.surge.value > 0.001) u.front.value += dt * 9.7
  }

  function sail(dt) {
    const ship = stats(state)
    const steer =
      stickX + Number(!!(held.KeyA || held.ArrowLeft)) - Number(!!(held.KeyD || held.ArrowRight))
    const gas = stickY + Number(!!(held.KeyW || held.ArrowUp)) - Number(!!(held.KeyS || held.ArrowDown))
    if (Math.abs(gas) > 0.05 && state.winch) {
      state.winch = null
      ui.toast('已解开缆绳')
    }
    if (Math.abs(gas) > 0.05 && state.fishing) {
      state.fishing = null
      ui.toast('已收竿，继续航行')
    }
    if (Math.abs(gas) > 0.05)
      state.speed = clamp(
        state.speed + clamp(gas, -1, 1) * (state.speed * gas < 0 ? 9 : 4.25 + state.tier * 0.63) * dt,
        -4,
        ship.speed,
      )
    else
      state.speed =
        Math.sign(state.speed) * Math.max(0, Math.abs(state.speed) * (1 - dt * 0.61) - 0.64 * dt)
    state.turn = smooth(state.turn, clamp(steer, -1, 1), 6.7, dt)
    state.yaw += state.turn * dt * (1.15 + Math.abs(state.speed) * 0.05)
    if (!drag && state.time - viewTime > 2 && (Math.abs(state.speed) > 0.2 || Math.abs(steer) > 0.02)) {
      state.orbit = smooth(state.orbit, 0, 1.43, dt)
    }
    let x = state.x - Math.sin(state.yaw) * state.speed * dt,
      z = state.z - Math.cos(state.yaw) * state.speed * dt
    // Surge travels in world space. A broadside crossing pushes the hull further.
    if (u.surge.value > 0.03) {
      const dir = u.waveDir.value
      const toCrest = state.x * dir.x + state.z * dir.y - u.front.value
      const exposure = Math.abs(dir.x * Math.cos(state.yaw) - dir.y * Math.sin(state.yaw))
      const drift =
        dt *
        (1 - ship.stability) *
        (2.6 + exposure * 1.9) *
        u.surge.value *
        Math.exp(-0.035 * toCrest * toCrest)
      x += dir.x * drift
      z += dir.y * drift
    }
    const dist = Math.hypot(x, z + 64)
    // The long hull also probes its bow and stern, keeping narrow channels open.
    let px = x,
      pz = z,
      clearance = world.shore.distance(x, z)
    if (state.tier) {
      const segment = (fleet[state.tier].length - 4) / 4
      for (const k of [-2, -1, 1, 2]) {
        const a = x + Math.sin(state.yaw) * k * segment,
          b = z + Math.cos(state.yaw) * k * segment
        const d = world.shore.distance(a, b)
        if (d < clearance) {
          px = a
          pz = b
          clearance = d
        }
      }
    }
    if (clearance < 2.52 || dist > 174) {
      // Slide along a headland instead of getting pinned by a grazing collision.
      const dx = world.shore.distance(px + 0.88, pz) - world.shore.distance(px - 0.88, pz)
      const dz = world.shore.distance(px, pz + 0.88) - world.shore.distance(px, pz - 0.88)
      const normal =
        dist > 174 ? Math.atan2(-x, -z - 64) : dx || dz ? Math.atan2(dx, dz) : Math.atan2(x - px, z - pz)
      const force = dt * (1.48 + Math.abs(state.speed))
      x += Math.sin(normal) * force
      z += Math.cos(normal) * force
      state.speed *= 0.38
      if (state.time - lastHit > 3.2) {
        ui.toast(dist > 174 ? '已到巡航边界，请调头' : '前方有礁石，请转向')
        lastHit = state.time
      }
    }
    state.travel += Math.hypot(x - state.x, z - state.z)
    state.x = x
    state.z = z
    for (const site of sites) {
      if (Math.hypot(site.x - x, site.z - z) > 12) continue
      const first = !state.visited.includes(site.id)
      const task = order(state)
      const delivery = site === sites[task.destination] && state.cargo === task.amount
      if (first) {
        state.visited.push(site.id)
        state.coins += 40
      }
      if (delivery) {
        state.coins += task.reward
        state.steel += 2
        state.orders++
        state.cargo = 0
      }
      if (first || delivery) {
        ui.toast(
          site.name +
            (first ? ' 巡视' : '') +
            (delivery ? ' 交货 · 钢材 +2' : '') +
            '　金币 +' +
            ((first ? 40 : 0) + (delivery ? task.reward : 0)),
        )
        checkpoint()
      }
    }
    const result = raceStep(state, gas)
    if (result) {
      state.result = result
      checkpoint()
      ui.showPanel('finish')
      return
    }
    if (state.race) return
    if (!state.completed && state.visited.length >= 3 && state.catches.length >= 5) {
      state.completed = true
      state.winTime = state.time + 2
    }
    if (state.winTime && state.time > state.winTime) {
      state.winTime = 0
      checkpoint()
      ui.showPanel('win')
    }
  }
  const stick = $('joystick')
  function clearKeys() {
    held = {}
    drag = null
    stickX = stickY = 0
    stick.firstElementChild.style.transform = ''
  }
  window.addEventListener('blur', clearKeys)
  document.addEventListener('visibilitychange', () => {
    clearKeys()
    if (document.hidden) {
      audio.enable(false)
      checkpoint()
    } else if (!state.paused) actions.resume()
  })
  document.addEventListener('keydown', (e) => {
    const k = e.code
    if (e.metaKey || e.altKey || e.ctrlKey || e.repeat) return
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) e.preventDefault()
    if (k === 'Escape' && !state.paused) {
      e.preventDefault()
      if (!$('skyList').hidden) ui.closeSkies()
      else if ($('hud').hidden) actions.cinema()
      else ui.showPanel('pause')
      return
    }
    const panels = { KeyM: 'map', KeyJ: 'log', KeyU: 'yard', KeyT: 'calendar' }
    if (panels[k]) {
      ui.showPanel(panels[k])
      return
    }
    if (state.paused) {
      if (k === 'KeyP') ui.closePanel()
      return
    }
    if (k === 'KeyE') actions.salvage()
    if (k === 'KeyC') actions.cinema()
    if (k === 'KeyF' || k === 'Space') actions.fish()
    if (k === 'KeyP') ui.showPanel('pause')
    if (/^Digit[0-4]$/.test(k)) actions.weather(Number(k.at(-1)))
    held[k] = true
  })
  document.addEventListener('keyup', (e) => {
    delete held[e.code]
  })
  const canvas = $('world')
  canvas.addEventListener('pointerdown', (e) => {
    if (drag || state.paused) return
    if ($('hud').hidden && e.pointerType === 'touch') {
      actions.cinema()
      return
    }
    canvas.setPointerCapture(e.pointerId)
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY }
  })
  canvas.addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId) return
    state.orbit += (e.clientX - drag.x) * 0.0058
    state.orbit = Math.atan2(Math.sin(state.orbit), Math.cos(state.orbit))
    state.tilt = clamp(state.tilt + (drag.y - e.clientY) * 0.0032, -0.147, 0.68)
    drag.x = e.clientX
    drag.y = e.clientY
    viewTime = state.time
  })
  canvas.addEventListener('lostpointercapture', () => {
    drag = null
  })
  canvas.addEventListener('wheel', (e) => {
    if (!state.paused) state.zoom = clamp(state.zoom + e.deltaY * 0.00082, 0.69, 1.77)
  })
  canvas.addEventListener('dblclick', () => {
    state.orbit = 0
    state.tilt = 0
    state.zoom = 1
  })
  function steer(e) {
    if (!stick.hasPointerCapture(e.pointerId)) return
    const b = stick.getBoundingClientRect()
    stickX = clamp((b.x + b.width / 2 - e.clientX) / 36, -1, 1)
    stickY = clamp((b.y + b.height / 2 - e.clientY) / 36, -1, 1)
    if (Math.abs(stickX) < 0.13) stickX = 0
    if (Math.abs(stickY) < 0.13) stickY = 0
    const f = 32 / Math.max(1, Math.hypot(stickX, stickY))
    stick.firstElementChild.style.transform = 'translate(' + -stickX * f + 'px,' + -stickY * f + 'px)'
  }
  stick.addEventListener('pointerdown', (e) => {
    stick.setPointerCapture(e.pointerId)
    steer(e)
  })
  stick.addEventListener('pointermove', steer)
  stick.addEventListener('lostpointercapture', () => {
    stickX = stickY = 0
    stick.firstElementChild.style.transform = ''
  })
  function frame(dt, draw = true) {
    state.time += dt
    updateWeather(dt)
    sail(dt)
    checkWinch(state, ui.toast)
    if (state.time - savedAt >= 5) checkpoint()
    world.place(state, dt)
    tackleBox.step(ui.toast)
    raceGates(state)
    fx(state, dt, audio.thunder)
    audio.mix(u)
    if (draw) {
      ui.update()
      world.render()
    }
  }
  function tick(now) {
    const dt = clamp((now - last) / 1000, 0, 0.085)
    last = now
    if (!state.paused && !document.hidden) {
      world.measure(dt)
      frame(dt)
    }
    requestAnimationFrame(tick)
  }
  window.addEventListener('resize', () => {
    if (state.paused) {
      world.place(state, 0)
      world.render()
    }
  })
  updateWeather(0, true)
  world.place(state, 0)
  frame(0)
  if (import.meta.env.DEV) window.tide = { world, state, actions, frame }
  $('loading').remove()
  if (!capture) requestAnimationFrame(tick)
}
start().catch((e) => {
  console.error(e)
  $('loading').textContent = '海域加载失败，请检查 WebGL 2 支持并刷新页面。'
})
