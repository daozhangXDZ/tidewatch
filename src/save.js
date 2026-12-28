import { species, wrecks, fleet, order } from './voyage'

const key = 'tidewatch.v1'
const numeric = ['x', 'z', 'yaw', 'travel', 'time', 'hours', 'weatherTime']
const counters = ['tier', 'refit', 'coins', 'steel', 'recovered', 'orders', 'cargo', 'mode']
const fields = [...numeric, ...counters, 'visited', 'catches', 'ready', 'gear', 'completed', 'records']
const count = (n) => Number.isSafeInteger(n) && n >= 0
export function save(state) {
  try {
    localStorage.setItem(key, JSON.stringify(Object.fromEntries(fields.map((k) => [k, state[k]]))))
    return true
  } catch {
    return false
  }
}
export function restore(state, sites) {
  try {
    const data = JSON.parse(localStorage.getItem(key))
    if (
      !data ||
      !numeric.every((k) => Number.isFinite(data[k]) && Math.abs(data[k]) < 1e12) ||
      !counters.every((k) => count(data[k])) ||
      data.mode > 4 ||
      data.tier >= fleet.length ||
      (data.refit > 0 && data.tier !== fleet.length - 1) ||
      data.hours < 6 ||
      data.time < 0 ||
      data.travel < 0 ||
      data.weatherTime < 0 ||
      data.cargo > order(data).amount ||
      Math.hypot(data.x, data.z + 64) > 175 ||
      typeof data.completed !== 'boolean' ||
      !Array.isArray(data.visited) ||
      new Set(data.visited).size !== data.visited.length ||
      !data.visited.every((id) => sites.some((site) => site.id === id)) ||
      !Array.isArray(data.gear) ||
      data.gear.length !== 4 ||
      !data.gear.every(count) ||
      !Array.isArray(data.ready) ||
      data.ready.length !== wrecks.length ||
      !data.ready.every((n) => Number.isFinite(n) && n >= 0 && n <= data.time + 66) ||
      !Array.isArray(data.catches) ||
      !data.catches.every(
        (c) =>
          species.flat().includes(c.name) &&
          typeof c.kg === 'string' &&
          /^\d{1,2}\.\d$/.test(c.kg) &&
          count(c.value),
      )
    )
      return false
    data.records ??= fleet.map(() => 0)
    if (
      !Array.isArray(data.records) ||
      data.records.length !== fleet.length ||
      !data.records.every((n) => Number.isFinite(n) && n >= 0)
    )
      return false
    for (const k of fields) state[k] = data[k]
    return true
  } catch {
    return false
  }
}
