import { makeScene, sites } from './scene'
import { effects } from './effects'
import { interfaceLayer, conditions } from './ui'
import { soundscape } from './sound'
import { tackle } from './fishing'

const $ = (id) => document.getElementById(id)
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
const smooth = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-dt * rate))
const initial = () => ({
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
  const audio = soundscape(import.meta.env.DEV ? window.captureAudio : null),
    fx = effects(world),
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
      world.place(state, 0)
      tackleBox.reset()
      ui.toast('新航程已开启')
    },
    fish() {
      if (!state.paused) tackleBox.act(ui.toast)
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
  function updateWeather(dt) {
    state.weatherTime += dt
    const w = state.weatherTime % 152
    const next = state.mode || (w < 62 ? 1 : w < 87 ? 2 : w < 114 ? 3 : w < 139 ? 4 : 2)
    if (state.active !== next && !state.mode)
      ui.toast(['', '风平浪静', '晚霞映海', '雷暴接近', '海啸来袭 · 迎向浪头'][next])
    state.active = next
    const rate = state.mode ? 2.12 : 0.64
    u.dusk.value = smooth(u.dusk.value, next === 2 ? 1 : 0, rate, dt)
    u.storm.value = smooth(u.storm.value, next >= 3 ? 1 : 0, rate, dt)
    u.surge.value = smooth(u.surge.value, next === 4 ? 1 : 0, rate, dt)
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
    const steer =
      stickX + Number(!!(held.KeyA || held.ArrowLeft)) - Number(!!(held.KeyD || held.ArrowRight))
    const gas = stickY + Number(!!(held.KeyW || held.ArrowUp)) - Number(!!(held.KeyS || held.ArrowDown))
    if (Math.abs(gas) > 0.05 && state.fishing) {
      state.fishing = null
      ui.toast('已收竿，继续航行')
    }
    if (Math.abs(gas) > 0.05)
      state.speed = clamp(
        state.speed + clamp(gas, -1, 1) * (state.speed * gas < 0 ? 9 : 4.25) * dt,
        -4,
        9,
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
      const drift = dt * (2.6 + exposure * 1.9) * u.surge.value * Math.exp(-0.035 * toCrest * toCrest)
      x += dir.x * drift
      z += dir.y * drift
    }
    const dist = Math.hypot(x, z + 64),
      clearance = world.shore.distance(x, z)
    if (clearance < 2.52 || dist > 174) {
      // Slide along a headland instead of getting pinned by a grazing collision.
      const dx = world.shore.distance(x + 0.88, z) - world.shore.distance(x - 0.88, z)
      const dz = world.shore.distance(x, z + 0.88) - world.shore.distance(x, z - 0.88)
      const normal = dist > 174 ? Math.atan2(-x, -z - 64) : Math.atan2(dx, dz)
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
      if (!state.visited.includes(site.id) && Math.hypot(site.x - x, site.z - z) <= 12) {
        state.visited.push(site.id)
        ui.toast('已巡视 ' + site.name + '　' + state.visited.length + ' / 3')
      }
    }
    if (!state.completed && state.visited.length >= 3 && state.catches.length >= 5) {
      state.completed = true
      state.winTime = state.time + 2
    }
    if (state.winTime && state.time > state.winTime) {
      state.winTime = 0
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
    if (document.hidden) audio.enable(false)
    else if (!state.paused) actions.resume()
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
    if (k === 'KeyM' || k === 'KeyJ') {
      ui.showPanel(k === 'KeyM' ? 'map' : 'log')
      return
    }
    if (state.paused) {
      if (k === 'KeyP') ui.closePanel()
      return
    }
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
    world.place(state, dt)
    tackleBox.step(ui.toast)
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
  world.place(state, 0)
  frame(0)
  if (import.meta.env.DEV) window.tide = { world, state, actions, frame }
  $('loading').remove()
  if (!import.meta.env.DEV || !new URLSearchParams(location.search).has('capture'))
    requestAnimationFrame(tick)
}
start().catch((e) => {
  console.error(e)
  $('loading').textContent = '海域加载失败，请检查 WebGL 2 支持并刷新页面。'
})
