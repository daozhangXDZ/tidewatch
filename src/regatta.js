import * as T from 'three'
import { fleet } from './voyage'

// The fourth checkpoint is inside the arch. Its smaller radius keeps the
// approach aligned with the channel, even with a cruiser.
export const course = [
  [-15, -29],
  [25, -63],
  [62, -87],
  [62, -107],
  [62, -124],
  [-24, -137],
  [8, -107],
  [19, -71],
  [0, 0],
].map(([x, z], i, route) => {
  const [a, b] = route[i - 1] || [0, 0]
  return {
    x,
    z,
    radius: i === 3 ? 4.1 : 8,
    yaw: Math.atan2(a - x, b - z),
    name: i === 8 ? '终点' : '航门 ' + (i + 1),
  }
})
export function startRace(s) {
  if (s.fishing || s.winch || s.race) return
  Object.assign(s, {
    x: 0,
    z: 0,
    orbit: 0,
    yaw: 0.48,
    turn: 0,
    speed: 0,
    tilt: 0,
    zoom: 1,
    tracking: false,
    race: { index: 0, start: null },
  })
}
export function raceTime(s) {
  return s.race.start === null ? 0 : s.time - s.race.start
}
export function raceStep(s, gas) {
  if (!s.race) return null
  if (s.race.start === null) {
    if (Math.abs(gas) < 0.05) return null
    s.race.start = s.time
  }
  const target = course[s.race.index]
  if (Math.hypot(target.x - s.x, target.z - s.z) > target.radius) return null
  s.race.index++
  if (s.race.index < course.length) return null
  const time = raceTime(s)
  const [medal, coins, steel] =
    time <= 38 ? ['金牌', 240, 5] : time <= 55 ? ['银牌', 160, 4] : ['完赛', 90, 2]
  const record = !s.records[s.tier] || time < s.records[s.tier]
  if (record) s.records[s.tier] = time
  s.coins += coins
  s.steel += steel
  s.race = null
  s.speed = 0
  return { time, medal, coins, steel, record }
}
export function raceCard(s) {
  const best = s.records[s.tier]
  const record = best ? '最佳 ' + best.toFixed(2) + ' s' : '尚无成绩'
  return `<section class="raceCard">
    <h3>环岛计时赛 <small>${fleet[s.tier].name} · ${record}</small></h3>
    <p>依次驶过 ${course.length} 道金色航门，穿过石拱后去风车港折返。38 秒内获金牌，55 秒内获银牌。完赛可领金币和钢材。</p>
    <button class="primary" id="raceSwitch" ${s.fishing || s.winch ? 'disabled' : ''}>${s.race ? '退出比赛，留在当前位置' : s.fishing || s.winch ? '请先结束抛竿或打捞' : '回到出发点 · 开始比赛'}</button></section>`
}
export function gates(world) {
  const arch = new T.Group()
  const gold = new T.MeshBasicMaterial({ color: 0xffdc62 })
  const highlight = new T.MeshBasicMaterial({ color: 0xffffe0 })
  const amber = new T.MeshBasicMaterial({ color: 0xff632c })
  const halo = new T.MeshBasicMaterial({
    color: 0xffab29,
    transparent: true,
    opacity: 0.21,
    depthWrite: false,
    blending: T.AdditiveBlending,
  })
  for (const [width, mat] of [
    [0.075, gold],
    [0.034, highlight],
    [0.29, halo],
  ]) {
    const arc = new T.Mesh(new T.TorusGeometry(8, width, 8, 72, Math.PI), mat)
    arc.scale.y = 0.87
    arc.position.y = mat === highlight ? 0.06 : 0
    arch.add(arc)
  }
  const markers = [-1, 1].map((sign) => {
    const pole = new T.Group()
    for (let i = 0; i < 5; i++) {
      const band = new T.Mesh(new T.CylinderGeometry(0.18, 0.19, 0.46, 10), i % 2 ? highlight : amber)
      band.position.y = i * 0.46
      pole.add(band)
    }
    const float = new T.Mesh(new T.CylinderGeometry(0.45, 0.66, 0.58, 12), amber)
    pole.add(float)
    pole.position.x = sign * 8
    arch.add(pole)
    return pole
  })
  world.scene.add(arch)
  return (s) => {
    arch.visible = Boolean(s.race)
    if (!s.race) return
    const { x, z, yaw, radius } = course[s.race.index]
    arch.position.set(x, world.height(x, z), z)
    arch.rotation.y = yaw
    arch.scale.setScalar(radius / 8)
    for (const pole of markers) {
      const offset = pole.position.x * arch.scale.x
      pole.position.y =
        (world.height(x + offset * Math.cos(yaw), z - offset * Math.sin(yaw)) - arch.position.y) /
        arch.scale.x
    }
  }
}
