import { course } from './regatta'
import { wrecks, order, closestWreck } from './voyage'
import { sites } from './scene'

const gold = '#ffd37b',
  ivory = '#fff7da'
function layout(ctx) {
  const { width, height } = ctx.canvas.getBoundingClientRect()
  if (!width || !height) return [0, 0]
  const dpr = Math.max(2, devicePixelRatio)
  if (ctx.canvas.width !== Math.round(width * dpr) || ctx.canvas.height !== Math.round(height * dpr)) {
    ctx.canvas.width = Math.round(width * dpr)
    ctx.canvas.height = Math.round(height * dpr)
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, width, height)
  return [width, height]
}
function line(c, x, y, X, Y, color, w = 1) {
  c.strokeStyle = color
  c.lineWidth = w
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(X, Y)
  c.stroke()
}
function circle(c, x, y, r, color, w = 1) {
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.strokeStyle = color
  c.lineWidth = w
  c.stroke()
}
export function drawCompass(c, state) {
  const [w, h] = layout(c)
  if (!w) return
  const heading = (-(state.yaw + state.orbit) * 180) / Math.PI
  c.textAlign = 'center'
  c.shadowColor = '#072637'
  c.shadowBlur = 4
  for (let k = Math.floor(heading / 5) - 22; k < Math.floor(heading / 5) + 23; k++) {
    const deg = (((k % 72) + 72) % 72) * 5
    const x = w / 2 + ((k * 5 - heading) * w) / 145
    const major = deg % 45 === 0
    c.globalAlpha = Math.max(0, 1 - Math.abs(k * 5 - heading) / 80) ** 0.56
    const col = deg === 0 ? gold : ivory
    line(c, x, 34, x, major ? 22 : deg % 15 === 0 ? 25 : 29, col, major ? 1.65 : 1)
    if (major) {
      c.fillStyle = col
      c.font = deg % 90 === 0 ? 'bold 16px Georgia' : '600 11px Arial'
      c.fillText(['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][deg / 45], x, 16)
    }
  }
  c.globalAlpha = 1
  c.fillStyle = gold
  c.beginPath()
  c.moveTo(w / 2, 36)
  c.lineTo(w / 2 - 5, 44)
  c.lineTo(w / 2 + 5, 44)
  c.fill()
}
export function drawChart(shore) {
  const tile = document.createElement('canvas')
  tile.width = tile.height = 768
  const c = tile.getContext('2d')
  for (let j = 0; j < 768; j++)
    for (let i = 0; i < 768; i++) {
      const d = shore.distance(i * 0.5 - 192, j * 0.5 - 256)
      if (d > 10) continue
      c.fillStyle =
        d < 0.1 ? '#c9b578' : d < 1.5 ? '#f0d9a0' : d < 3 ? '#40808a' : d < 7 ? '#2a6573' : '#215566'
      c.fillRect(i, j, 1, 1)
    }
  for (const site of sites) {
    const x = { Beacon: -30, Mill: -43, Needle: 62 }[site.id],
      z = { Beacon: -61, Mill: -170, Needle: -107 }[site.id]
    c.fillStyle = '#738f67'
    c.beginPath()
    c.ellipse((x + 192) * 2, (z + 256) * 2, site.id === 'Needle' ? 0 : 27, 19, -0.32, 0, Math.PI * 2)
    c.fill()
  }
  return function (ctx, state, full) {
    const [w, h] = layout(ctx)
    if (!w) return
    const r = w * 0.5,
      m = h * 0.5,
      z = full ? -64 : state.z,
      x = full ? 0 : state.x,
      k = full ? Math.min(w / 367, h / 367) : w / 211
    const X = (a) => (a - x) * k + r,
      Y = (a) => (a - z) * k + m
    ctx.save()
    ctx.fillStyle = '#0d394ddd'
    if (!full) {
      ctx.beginPath()
      ctx.arc(r, m, r - 1, 0, Math.PI * 2)
      ctx.clip()
    }
    ctx.fillRect(0, 0, w, h)
    for (let i = -12; i <= 12; i++) {
      line(ctx, X(i * 30), 0, X(i * 30), h, '#b9d6d521', 0.8)
      line(ctx, 0, Y(i * 30), w, Y(i * 30), '#b9d6d521', 0.8)
    }
    if (full) circle(ctx, X(0), Y(-64), 174 * k, '#ffc67588', 1.4)
    else for (let i = 1; i < 3; i++) circle(ctx, r, m, i * r * 0.3, '#b9d6d52f')
    ctx.drawImage(tile, X(-192), Y(-256), 384 * k, 384 * k)
    if (!state.race)
      for (const spot of wrecks) {
        if (state.ready[spot.id] > state.time) continue
        const cx = X(spot.x),
          cy = Y(spot.z),
          size = full ? 4 : 3
        ctx.fillStyle = spot.deep ? '#ed9aff' : '#6cfff2'
        ctx.fillRect(cx - size, cy - size, size * 2, size * 2)
        ctx.strokeStyle = '#0a4253'
        ctx.strokeRect(cx - size, cy - size, size * 2, size * 2)
      }
    const task = order(state)
    const ready = state.cargo === task.amount
    if (state.race) {
      const remaining = course.slice(state.race.index)
      remaining.forEach((gate, i) => {
        const prev = remaining[i - 1]
        if (prev) line(ctx, X(prev.x), Y(prev.z), X(gate.x), Y(gate.z), '#ffcc7799', 1.4)
        circle(ctx, X(gate.x), Y(gate.z), i === 0 ? 7 : 3, i === 0 ? '#fff7d1' : '#ffd371', 2)
      })
    }
    const next = state.race
      ? course[state.race.index]
      : (state.tracking && closestWreck(state)) ||
        (ready
          ? sites[task.destination]
          : sites
              .filter((a) => !state.visited.includes(a.id))
              .sort(
                (a, b) =>
                  Math.hypot(a.x - state.x, a.z - state.z) - Math.hypot(b.x - state.x, b.z - state.z),
              )[0])
    if (next) {
      ctx.setLineDash([3, 4])
      line(ctx, X(state.x), Y(state.z), X(next.x), Y(next.z), gold, 1.25)
      ctx.setLineDash([])
    }
    for (const site of sites) {
      const visited = state.visited.includes(site.id)
      if (ready && site === next) circle(ctx, X(site.x), Y(site.z), 10, '#fbad73', 2)
      ctx.save()
      ctx.translate(X(site.x), Y(site.z))
      ctx.shadowBlur = 4
      ctx.shadowColor = '#061920'
      ctx.fillStyle = visited ? '#5ce5bf' : gold
      if (full) {
        ctx.font = 'bold 13px sans-serif'
        ctx.textAlign = 'center'
        ctx.fillText(site.name, 0, 23)
      }
      ctx.rotate(Math.PI / 4)
      ctx.fillRect(-3, -3, 6, 6)
      ctx.strokeStyle = visited ? '#5ce5bf' : gold
      ctx.strokeRect(-5, -5, 10, 10)
      ctx.restore()
    }
    ctx.save()
    ctx.translate(X(state.x), Y(state.z))
    ctx.rotate(-state.yaw)
    ctx.shadowColor = '#001721'
    ctx.shadowBlur = 6
    ctx.beginPath()
    ctx.moveTo(0, -10)
    ctx.lineTo(6, 7)
    ctx.lineTo(0, 4)
    ctx.lineTo(-6, 7)
    ctx.closePath()
    ctx.fillStyle = ivory
    ctx.fill()
    ctx.restore()
    if (!full) {
      circle(ctx, r, m, r - 2, '#faebbc', 1.7)
      circle(ctx, r, m, r - 6, '#e7d8aa88', 0.8)
      for (let i = 0; i < 40; i++) {
        const a = (i * Math.PI) / 20,
          u = Math.sin(a),
          v = Math.cos(a)
        const l = i % 5 === 0 ? r - 12 : r - 9
        line(ctx, r + (r - 6) * u, m + (r - 6) * v, r + l * u, m + l * v, '#faebbc9e')
      }
    }
    ctx.font = 'bold 12px Georgia'
    ctx.textAlign = 'center'
    ctx.fillStyle = gold
    ctx.fillText('N', full ? w - 22 : r, 24)
    ctx.restore()
  }
}
