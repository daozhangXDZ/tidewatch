// Metres, seconds, and unwrapped local hours. Each season starts at 06:00.
export const fleet = [
  {
    id: 'Kestrel',
    name: '小渔船',
    length: 5.6,
    beam: 2.32,
    deck: 0.8,
    mast: 4.49,
    speed: 9,
    coins: 0,
    steel: 0,
  },
  {
    id: 'Trawler',
    name: '远洋渔船',
    length: 8,
    beam: 2.95,
    deck: 1.03,
    mast: 5.35,
    speed: 10,
    coins: 50,
    steel: 2,
  },
  {
    id: 'Rescue',
    name: '救援艇',
    length: 10.6,
    beam: 3.24,
    deck: 1.19,
    mast: 5.65,
    speed: 12,
    coins: 180,
    steel: 5,
  },
  {
    id: 'Corvette',
    name: '巡防舰',
    length: 13.6,
    beam: 3.66,
    deck: 1.43,
    mast: 6.2,
    speed: 14,
    coins: 360,
    steel: 9,
  },
  {
    id: 'Cruiser',
    name: '巡洋舰',
    length: 17.6,
    beam: 4.35,
    deck: 1.66,
    mast: 7.65,
    speed: 16,
    coins: 640,
    steel: 15,
  },
]
export const seasons = ['春', '夏', '秋', '冬']
export const species = [
  ['樱鲷', '银鲳', '月光鲈'],
  ['黄鳍金枪鱼', '飞鱼', '夜光鱿'],
  ['秋刀鱼', '红斑鱼', '赤鳍鲷'],
  ['鳕鱼', '大比目鱼', '冰银鲑'],
]
export const equipment = ['涡轮', '绞盘', '声呐', '减摇鳍']
export const wrecks = [
  [5, -6],
  [-9, -39],
  [24, -65],
  [51, -85],
  [8, -119],
  [-21, -143],
  [-73, -111],
  [-62, -27],
  [107, -49],
  [-113, -50],
  [47, -188],
  [-103, -165],
].map(([x, z], id) => ({ id, x, z, deep: id >= 8 }))
export const newVoyage = () => ({
  hours: 9,
  tier: 0,
  refit: 0,
  coins: 0,
  steel: 0,
  gear: [0, 0, 0, 0],
  recovered: 0,
  ready: wrecks.map(() => 0),
  winch: null,
  orders: 0,
  cargo: 0,
})
export function calendar(s) {
  const hour = s.hours % 24,
    day = Math.floor((s.hours - 6) / 24)
  const minute = Math.floor(hour * 60)
  const pad = (n) => String(n).padStart(2, '0')
  return {
    hour,
    season: day % 4,
    day: day + 1,
    night: hour >= 19 || hour < 6,
    clock: pad(Math.floor(minute / 60)) + ':' + pad(minute % 60),
  }
}
export function advanceTo(s, hour) {
  s.hours = 24 * (Math.floor((s.hours - hour) / 24) + 1) + hour
}
export function order(s) {
  return { destination: s.orders % 3, amount: 1 + (s.orders % 3), reward: 75 + 35 * (s.orders % 3) }
}
export function landFish(s) {
  const { night, season } = calendar(s)
  const name = species[season][night ? 2 : Math.floor(Math.random() * 2)]
  const kg = (0.8 + Math.random() * (1.4 + s.active * 1.55) + 0.4 * s.tier).toFixed(1)
  const value = Math.round((25 + kg * 4) * (night ? 1.55 : 1) * (1 + 0.1 * s.tier + 0.04 * s.refit))
  s.coins += value
  s.cargo = Math.min(order(s).amount, s.cargo + 1)
  s.catches.push({ name, kg, value })
  return { name, kg, value }
}
export function upgradeCost(s) {
  return (
    fleet[s.tier + 1] || {
      name: '巡洋舰 +' + (s.refit + 1),
      coins: 420 + 100 * s.refit,
      steel: 10 + 2 * s.refit,
    }
  )
}
export function canUpgrade(s) {
  const cost = upgradeCost(s)
  return s.coins >= cost.coins && s.steel >= cost.steel && !s.winch && !s.fishing && !s.race
}
export function upgrade(s) {
  if (!canUpgrade(s)) return false
  const cost = upgradeCost(s)
  s.coins -= cost.coins
  s.steel -= cost.steel
  if (s.tier < fleet.length - 1) s.tier++
  else s.refit++
  return true
}
export function stats(s) {
  const [turbo, winch, sonar, fins] = s.gear
  const gain = (n) => n / (n + 5)
  return {
    speed: fleet[s.tier].speed + 4 * gain(turbo) + 3 * gain(s.refit),
    range: 10 + 2 * s.tier + 9 * gain(winch),
    halfWindow: 0.15 + 0.17 * gain(winch),
    biteExtra: 2 * gain(sonar),
    stability: 0.08 * s.tier + 0.5 * gain(fins),
  }
}
export function closestWreck(s) {
  let closest = null
  for (const spot of wrecks) {
    if (s.ready[spot.id] > s.time) continue
    const distance = Math.hypot(spot.x - s.x, spot.z - s.z)
    if (!closest || distance < closest.distance) closest = { ...spot, distance }
  }
  return closest
}
export function pointer(s) {
  const elapsed = s.time - s.winch.start
  return 1 - Math.abs((elapsed % (s.winch.period * 2)) / s.winch.period - 1)
}
export function salvage(s, toast) {
  if (s.fishing) return toast('请先收竿')
  if (!s.winch) {
    const spot = closestWreck(s)
    if (!spot) return toast('补给箱补充中，请稍候')
    if (spot.distance > stats(s).range)
      return toast('靠近海图上的蓝色方箱 · 最近 ' + Math.ceil(spot.distance) + ' m')
    s.speed = 0
    s.winch = { id: spot.id, start: s.time, period: spot.deep ? 1.06 : 1.56 }
    return
  }
  if (Math.abs(pointer(s) - 0.5) > stats(s).halfWindow) {
    s.winch = null
    return toast('吊钩滑脱 · 可立即重试')
  }
  const { id } = s.winch
  const quality = 1 + Number(wrecks[id].deep) + Number(s.active >= 3)
  const slot = (id + Math.floor(s.recovered / wrecks.length)) % equipment.length
  const steel = quality + 1
  const coins = 25 * quality
  s.gear[slot] += quality
  s.steel += steel
  s.coins += coins
  s.recovered++
  s.ready[id] = s.time + 65
  s.winch = null
  toast(equipment[slot] + ' +' + quality + ' 已装配　钢材 +' + steel + '　金币 +' + coins, 3.3)
}
export function checkWinch(s, toast) {
  if (!s.winch) return
  const spot = wrecks[s.winch.id]
  if (s.time - s.winch.start > 8 || Math.hypot(spot.x - s.x, spot.z - s.z) > stats(s).range + 2) {
    s.winch = null
    toast('缆绳松脱，请重新打捞')
  }
}
