import { icon } from './icons'
import {
  fleet,
  equipment,
  canUpgrade,
  upgradeCost,
  stats,
  calendar,
  seasons,
  species,
  order,
} from './voyage'
import { sites } from './scene'

export function orderCard(s) {
  const task = order(s)
  const site = sites[task.destination]
  return `<div class="orderCard"><b>补给委托 #${s.orders + 1}　${site.name}</b>
    <p>${s.cargo < task.amount ? '新钓海鱼 ' + s.cargo + ' / ' + task.amount : '货物已备齐'}，驶近浮标自动交货。<br>酬金 ${task.reward} 金币，另获 2 份钢材。</p></div>`
}

export function yardPanel(s, index) {
  const ship = fleet[index],
    next = upgradeCost(s),
    current = fleet[s.tier],
    status = stats(s)
  const boost = s.refit ? ' +' + s.refit : ''
  const missing = [
    ['coins', '金币'],
    ['steel', '钢材'],
  ]
    .filter(([k]) => s[k] < next[k])
    .map(([k, name]) => next[k] - s[k] + ' ' + name)
  const note = s.race
    ? '比赛中，请先从海图退出'
    : s.fishing || s.winch
      ? '请先结束抛竿或打捞'
      : missing.length
        ? '还差 ' + missing.join('、')
        : '材料齐全 · 可立即改装'
  const bonus = [
    '航速 +' + (status.speed - current.speed).toFixed(1) + ' m/s',
    '打捞半径 ' + status.range.toFixed(1) + ' m',
    '收竿窗口 ' + (2.22 + status.biteExtra).toFixed(2) + ' s',
    '减摇 ' + Math.round(status.stability * 100) + '%',
  ]
  return `<h2>船坞</h2><div class="wallet">金币 <b>${s.coins}</b>　钢材 <b>${s.steel}</b></div>
    <div class="shipView">
      <canvas id="preview" aria-label="${ship.name}模型"></canvas>
      <div><small>${index === s.tier ? '当前座舰' : index < s.tier ? '已解锁' : '舰型预览'}　/　0${index + 1}</small>
      <strong>${ship.name}${index === s.tier ? boost : ''}</strong><span>全长 ${ship.length} m　基础航速 ${ship.speed} m/s</span></div>
    </div>
    <div class="fleet">${fleet.map((f, i) => `<button data-ship="${i}" class="${i === index ? 'selected' : ''}">${f.name}</button>`).join('')}</div>
    <div class="cost"><span>升级至 <b>${next.name}</b></span><span>${next.coins} 金币 · ${next.steel} 钢材</span></div>
    <button class="primary" id="upgrade" ${canUpgrade(s) ? '' : 'disabled'}>${canUpgrade(s) ? '确认升级 · ' + next.name : note}</button>
    <h3>随船装备 <small>累计打捞 ${s.recovered} 次</small></h3>
    <div class="inventory">${equipment.map((name, i) => `<div>${icon(['wind', 'anchor', 'fish', 'wave'][i], 19)}<span>${name} <b>+${s.gear[i]}</b></span><small>${bonus[i]}</small></div>`).join('')}</div>
    <p>海图上的方块是补给箱。进入打捞范围后，在金色区间起吊，装备自动装配。紫色深海箱、雷暴和海啸会提升品质。巡洋舰每次改装可增加基础鱼价的 4%，并提升航速。</p>
    <button class="textLink" id="findCase">在海图上寻找补给箱　→</button>`
}
export function calendarPanel(s) {
  const date = calendar(s)
  const found = new Set(s.catches.map((c) => c.name))
  return `<h2>航海历</h2>
    <div class="almanac">${icon(date.night ? 'moon' : 'sun', 39)} <b>${date.clock}</b> <span>第 ${date.day} 天 · ${seasons[date.season]}季</span></div>
    <p>海上每 210 秒过一天，清晨 06:00 换季。夜钓从 19:00 到次日 06:00，鱼价提高 55%。</p>
    <div class="wait">${[
      [6, '次日清晨'],
      [12, '正午'],
      [18, '黄昏'],
      [21, '星夜'],
    ]
      .map(
        ([hour, label]) =>
          `<button data-hour="${hour}" ${s.race || s.winch || s.fishing ? 'disabled' : ''}>${label}<small>${hour === 6 ? '06' : hour}:00</small></button>`,
      )
      .join('')}</div>
    <p>${s.race ? '比赛期间不能休整。' : s.winch || s.fishing ? '请先结束抛竿或打捞。' : '点击休整到下一个对应时刻。天气另行切换。'}</p>
    <h3>四季鱼谱 <small>已收集 ${found.size} / 12</small></h3>
    <div class="species">${species.map((row, i) => `<div class="${i === date.season ? 'now' : ''}"><b>${seasons[i]}</b>${row.map((fish, j) => `<span class="${found.has(fish) ? 'caught' : ''}">${j === 2 ? icon('moon', 13) : ''}${fish}</span>`).join('')}</div>`).join('')}</div>
    <p>月牙标记夜行鱼，绿色标记已钓到的品种。</p>`
}
