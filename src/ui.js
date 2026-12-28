import { course, raceTime, raceCard } from './regatta'
import { calendar, seasons, fleet, stats, order, closestWreck, canUpgrade, pointer } from './voyage'
import { orderCard, yardPanel, calendarPanel } from './panels'
import { icon } from './icons'
import { sites } from './scene'
import { drawChart, drawCompass } from './map'
export const skies = ['auto', 'sun', 'dusk', 'storm', 'wave']
export const conditions = ['自动轮换', '晴朗', '晚霞', '雷暴', '海啸']
const key = (text) => '<kbd>' + text + '</kbd>'
const $ = (s) => document.getElementById(s)
const button = (id, desc, shape) =>
  '<button class="round" id="' +
  id +
  '" title="' +
  desc +
  '" aria-label="' +
  desc +
  '">' +
  icon(shape) +
  '</button>'

export function interfaceLayer(state, world, actions) {
  document.body.insertAdjacentHTML(
    'beforeend',
    `
 <div id="hud">
  <div class="shade"></div>
  <header>
    <div class="brand">${icon('crest', 49)}<div><b>潮汐巡航</b><small>TIDEWATCH</small></div></div>
    <canvas id="compass"></canvas>
    <nav>
      <button id="climate" title="切换天气 1–4" aria-expanded="false"></button>
      ${button('audio', '切换音效', 'sound')}
      ${button('pause', '暂停 · Esc', 'pause')}
    </nav>
  </header>
  <button id="missions" title="航行日志 · J">
    <span>${icon('flag', 18)}巡岛 <strong id="patrol"></strong></span>
    <span>${icon('fish', 20)}渔获 <strong id="fishCount"></strong></span>
  </button>
  <button id="date" title="航海历 · T"></button>
  <div id="skyList"  hidden>
    ${conditions.map((name, i) => `<button data-mode="${i}">${icon(skies[i])}${name}${icon('check', 17)}</button>`).join('')}
  </div>
  <button id="raceTime" hidden title="打开海图或退出比赛"></button>
  <div id="waypoint"  hidden><span id="place"></span><i></i></div>
  <div id="toast" role="status"></div>
  <section id="instruments">
    <button id="map" title="查看海图 · M" aria-label="查看海图"><canvas id="mini"></canvas></button>
    <div class="readout">
      <div class="speed"><em id="knots">0.0</em> kn</div>
      <div class="gauge"><i></i></div>
      <span>${icon('wind', 17)}<span id="wind"></span></span>
    </div>
  </section>
  <div class="commands">
    <span>${key('W')}${key('S')} <i>加减速</i></span>
    <span>${key('A')}${key('D')} <i>转向</i></span>
    <span>${icon('mouse', 17)} <i>拖动环视</i></span>
    <button id="mapKey">${key('M')} <i>海图</i></button>
  </div>
  <div id="joystick"><i></i></div>
  <div id="gear">
    <button id="yard" title="船坞升级 · U">${icon('anchor', 23)}<span>船坞 <small id="hullName"></small></span>${key('U')}</button>
    <button id="cast" title="抛竿或收竿 · F">${icon('hook', 33)}<span id="castName">抛竿</span>${key('F')}</button>
  </div>
  <button id="salvage" hidden><span>${icon('case', 21)}<span id="liftText"></span>${key('E')}</span>
    <div id="meter" hidden><i></i><b></b></div>
  </button>
  <div id="bite"  hidden></div>
 </div>
 <dialog id="panel"></dialog>
 `,
  )
  const ctx = $('mini').getContext('2d'),
    compass = $('compass').getContext('2d')
  const mapView = drawChart(world.shore)
  let lastMode,
    lastToast = 0,
    lastMap = -1,
    panel = '',
    previousTotals = '',
    lastDate = '',
    previewIndex = 0
  const on = (id, callback) =>
    $(id).addEventListener('click', (e) => {
      e.stopPropagation()
      callback()
      e.currentTarget.blur()
    })
  function closeSkies() {
    $('skyList').hidden = true
    $('climate').setAttribute('aria-expanded', 'false')
  }
  function closePanel() {
    if (!panel) return
    panel = ''
    $('panel').close()
    state.paused = false
    actions.resume()
  }
  function showPanel(id, refresh = false) {
    closeSkies()
    if (panel === id && !refresh) {
      closePanel()
      return
    }
    state.paused = true
    actions.pause()
    if (id === 'yard' && !refresh) previewIndex = state.tier
    panel = id
    const p = $('panel')
    const catches = state.catches
    const stats = `<div class="stats"><span>已巡视 <b>${state.visited.length} / 3</b></span><span>鱼获 <b>${catches.length} 尾</b></span><span>航程 <b>${Math.round(state.travel)} m</b></span></div>`
    const route = sites
      .map(
        (site) =>
          `<li class="${state.visited.includes(site.id) ? 'visited' : ''}">${icon(state.visited.includes(site.id) ? 'check' : 'flag', 16)}${site.name}<small>${state.visited.includes(site.id) ? '已巡视' : Math.round(Math.hypot(state.x - site.x, state.z - site.z)) + ' m'}</small></li>`,
      )
      .join('')
    const hints = `<p>驶入三处金色浮标周围 12 米内，钓到 5 尾鱼，完成本次巡航。停船后可在任意海域抛竿，鱼咬钩时及时收竿。</p>`
    const result = state.result
    const panels = {
      finish:
        id === 'finish'
          ? `<h2>环岛赛 · ${result.medal}</h2>
        <div class="almanac"><b>${result.time.toFixed(2)} s</b><span>${result.record ? '船型新纪录' : '顺利完赛'}</span></div>
        <p>金币 +${result.coins}　钢材 +${result.steel}<br>本船最佳 ${state.records[state.tier].toFixed(2)} 秒</p>
        <button class="primary" id="resume">继续巡航</button>`
          : '',
      yard: id === 'yard' ? yardPanel(state, previewIndex) : '',
      calendar: id === 'calendar' ? calendarPanel(state) : '',
      map: `<h2>群岛海图</h2><canvas id="chart"></canvas><button class="textLink" id="track" ${state.race ? 'hidden' : ''}>${state.tracking ? '取消补给箱追踪' : '追踪最近的补给箱'}　→</button>${raceCard(state)}<ul class="route">${route}</ul><p>金色菱形是巡岛浮标。橙圈标出交货点。蓝色方块是补给箱，紫色是深海箱。</p>`,
      pause: `<h2>航行暂停</h2>${stats}${hints}<div class="help">W / S &nbsp; 前进与倒车　 A / D &nbsp; 转向<br>F 或空格 &nbsp; 抛竿与收竿　 M &nbsp; 海图<br>拖动 &nbsp; 环视　 滚轮 &nbsp; 缩放　 C &nbsp; 隐藏界面<br>E &nbsp; 打捞　 U &nbsp; 船坞　 T &nbsp; 航海历<br>1–4 &nbsp; 切换天气　 0 &nbsp; 自动轮换</div>
       <footer><button id="cinema">${icon('camera', 18)} 观景</button><button id="full">${icon('expand', 16)} 全屏</button><button id="restart">${icon('reset', 17)} 重开</button></footer>
       <button class="primary" id="resume">继续航行</button>`,
      confirm: `<h2>重新出航？</h2><p>船只升级、装备、金币、图鉴与巡航进度将全部清零，并覆盖本机存档。</p><footer><button id="back">取消</button><button id="new">重新出航</button></footer>`,
      log:
        id !== 'log'
          ? ''
          : `<h2>航行日志</h2>${stats}${orderCard(state)}${hints}<ul>${route}</ul>
       <h3>鱼篓</h3>${
         !catches.length
           ? '<p>鱼篓还是空的。按 F 或点击抛竿开始垂钓。</p>'
           : '<ul>' +
             [...catches]
               .reverse()
               .map(
                 (c) =>
                   '<li>' +
                   icon('fish') +
                   c.name +
                   '<small>' +
                   c.kg +
                   ' kg · ' +
                   c.value +
                   ' 金币</small></li>',
               )
               .join('') +
             '</ul>'
       }`,
      win: `<h2>巡航完成</h2>${stats}<p>三个岛屿的巡访记录已收齐。这一航共捕获 ${catches.reduce((s, c) => s + Number(c.kg), 0).toFixed(1)} 千克海鱼。</p><button class="primary" id="resume">继续自由航行</button>`,
    }
    p.className = id
    p.innerHTML = button('dismiss', '关闭', 'close') + panels[id]
    if (!p.open) p.showModal()
    if (!refresh) p.scrollTop = 0
    if (id === 'yard') {
      world.preview($('preview'), previewIndex)
      p.querySelectorAll('[data-ship]').forEach(
        (b) =>
          (b.onclick = () => {
            previewIndex = +b.dataset.ship
            showPanel('yard', true)
          }),
      )
      on('upgrade', () => {
        if (!canUpgrade(state)) return
        actions.upgrade()
        closePanel()
      })
      on('findCase', () => showPanel('map'))
    }
    if (id === 'calendar') {
      p.querySelectorAll('[data-hour]').forEach(
        (b) =>
          (b.onclick = () => {
            actions.wait(+b.dataset.hour)
            closePanel()
          }),
      )
    }
    if (id === 'map')
      on('raceSwitch', () => {
        actions.race()
        closePanel()
      })
    if (id === 'map')
      on('track', () => {
        state.tracking = !state.tracking
        closePanel()
        toast(state.tracking ? '已追踪最近的补给箱' : '已恢复巡航指引')
      })
    on('dismiss', closePanel)
    if (id === 'map') mapView($('chart').getContext('2d'), state, true)
    if ($('resume')) on('resume', closePanel)
    if (id === 'pause') {
      on('cinema', () => {
        closePanel()
        actions.cinema()
      })
      on('restart', () => showPanel('confirm'))
      on('full', async () => {
        try {
          if (document.fullscreenElement) await document.exitFullscreen()
          else await document.documentElement.requestFullscreen()
        } catch {
          toast('当前浏览器不支持全屏')
        }
        closePanel()
      })
    }
    if (id === 'confirm') {
      on('back', () => showPanel('pause'))
      on('new', () => {
        actions.reset()
        lastMap = -1
        closePanel()
      })
    }
  }
  $('panel').addEventListener('cancel', (e) => {
    e.preventDefault()
    closePanel()
  })
  $('panel').addEventListener('click', (e) => {
    if (e.target === $('panel') && !e.target.matches(':hover')) closePanel()
  })
  on('audio', () => {
    actions.sound()
    $('audio').innerHTML = icon(state.sound ? 'sound' : 'mute')
  })
  on('pause', () => showPanel('pause'))
  on('yard', () => showPanel('yard'))
  on('date', () => showPanel('calendar'))
  on('salvage', actions.salvage)
  on('missions', () => showPanel('log'))
  on('raceTime', () => showPanel('map'))
  on('map', () => showPanel('map'))
  on('mapKey', () => showPanel('map'))
  on('cast', actions.fish)
  on('climate', () => {
    $('skyList').hidden = !$('skyList').hidden
    $('climate').setAttribute('aria-expanded', String(!$('skyList').hidden))
  })
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('nav,#skyList')) closeSkies()
  })
  document.querySelectorAll('[data-mode]').forEach(
    (b) =>
      (b.onclick = () => {
        actions.weather(+b.dataset.mode)
        closeSkies()
        b.blur()
      }),
  )
  function toast(msg, secs = 2.6) {
    $('toast').textContent = msg
    $('toast').classList.add('show')
    lastToast = state.time + secs
  }
  function update() {
    if (lastToast < state.time) $('toast').classList.remove('show')
    $('hud').classList.toggle('racing', !!state.race)
    if ($('hud').hidden) return
    const date = calendar(state)
    const clock = seasons[date.season] + '季　' + date.clock
    if (clock !== lastDate) {
      $('date').innerHTML = icon(date.night ? 'moon' : 'auto', 17) + clock + key('T')
      lastDate = clock
    }
    const ship = fleet[state.tier].name + (state.refit ? ' +' + state.refit : '')

    const ready = canUpgrade(state)
    $('yard').classList.toggle('ready', ready)
    const yardText = ready ? '可升级' : ship
    if ($('hullName').textContent !== yardText) $('hullName').textContent = yardText
    const box = closestWreck(state)
    const ability = stats(state)
    const winch = state.winch
    $('raceTime').hidden = !state.race
    $('gear').hidden = Boolean(state.race)
    if (state.race) {
      const target = course[state.race.index]
      const bearing = Math.atan2(state.x - target.x, state.z - target.z) - state.yaw
      const delta = Math.atan2(Math.sin(bearing), Math.cos(bearing))
      const arrow = Math.abs(delta) < 0.19 ? '↑' : delta > 0 ? '←' : '→'
      $('raceTime').textContent =
        (state.race.start === null ? '加速起跑' : raceTime(state).toFixed(1) + ' s') +
        '　' +
        (state.race.index + 1) +
        ' / ' +
        course.length +
        '　' +
        arrow +
        ' ' +
        Math.round(Math.hypot(target.x - state.x, target.z - state.z)) +
        ' m'
    }
    $('salvage').hidden =
      state.race || state.fishing || (!winch && (!box || box.distance > ability.range))
    if (!$('salvage').hidden) {
      $('liftText').textContent = winch
        ? '金色区域内起吊'
        : (box.deep ? '深海打捞' : '打捞装备') + ' · ' + Math.round(box.distance) + ' m'
      $('meter').hidden = !winch
      if (winch) {
        $('meter').firstElementChild.style.width = ability.halfWindow * 200 + '%'
        $('meter').lastElementChild.style.left = pointer(state) * 100 + '%'
      }
    }
    let mode = state.mode + '-' + state.active
    if (lastMode !== mode) {
      lastMode = mode
      $('climate').innerHTML =
        icon(skies[state.active], 23) +
        '<span>' +
        conditions[state.active] +
        '</span>' +
        icon('down', 14)
      document
        .querySelectorAll('[data-mode]')
        .forEach((b) => b.classList.toggle('active', +b.dataset.mode === state.mode))
    }
    const totals = state.visited.length + ',' + state.catches.length
    if (totals !== previousTotals) {
      $('patrol').innerHTML = state.visited.length + ' <small>/ 3</small>'
      $('fishCount').innerHTML = state.catches.length + ' <small>/ 5</small>'
      previousTotals = totals
    }
    $('wind').textContent =
      (
        3.2 +
        0.52 * Math.sin(state.time * 0.307) +
        world.u.storm.value * 13 +
        world.u.surge.value * 9
      ).toFixed(1) + ' m/s'
    $('knots').textContent = (Math.abs(state.speed) * 1.944).toFixed(1)
    document.querySelector('.gauge i').style.width = (100 * Math.abs(state.speed)) / ability.speed + '%'
    if (state.time - lastMap > 0.05 || state.time < lastMap) {
      mapView(ctx, state, false)
      drawCompass(compass, state)
      lastMap = state.time
    }
    const task = order(state),
      delivery = state.cargo === task.amount
    const target = state.race
      ? course[state.race.index]
      : state.tracking && box
        ? { ...box, name: box.deep ? '深海箱' : '补给箱' }
        : delivery
          ? { ...sites[task.destination], name: '交货 · ' + sites[task.destination].name }
          : sites
              .filter((s) => !state.visited.includes(s.id))
              .sort(
                (a, b) =>
                  Math.hypot(state.x - a.x, state.z - a.z) - Math.hypot(state.x - b.x, state.z - b.z),
              )[0]
    const wp = $('waypoint')
    wp.hidden = true
    if (target) {
      const d = Math.hypot(state.x - target.x, state.z - target.z)
      const p = world.project(target.x, world.height(target.x, target.z) + 1.66, target.z)
      if (
        p.visible &&
        p.x > 70 &&
        p.x < innerWidth - 70 &&
        p.y > 145 &&
        p.y < innerHeight * 0.8 &&
        world.u.surge.value < 0.35
      ) {
        wp.hidden = false
        wp.style.left = p.x + 'px'
        wp.style.top = p.y + 'px'
        $('place').textContent = target.name + '   ' + Math.round(d) + ' m'
      }
    }
    const fishing = state.fishing
    $('castName').textContent = fishing === 'bite' ? '收竿' : fishing ? '提竿' : '抛竿'
    $('cast').classList.toggle('biting', fishing === 'bite')
    $('bite').hidden = !fishing
    $('bite').className = fishing
    $('bite').textContent = fishing === 'bite' ? '咬钩了！立即收竿' : '等待咬钩 · · ·'
  }
  return { toast, update, showPanel, closePanel, closeSkies }
}
