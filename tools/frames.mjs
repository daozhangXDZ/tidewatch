import { browserTest } from './browser.mjs'
import { writeFileSync } from 'node:fs'
import { palette } from './palette.mjs'
const takes = [
  [
    'sail',
    '晴空出港',
    '晨光落在右舷，跟随橙色小船驶向白塔。',
    { yaw: 0.52, orbit: -0.52, speed: 3.2, mode: 1, time: 1 },
  ],
  [
    'fishing',
    '石拱垂钓',
    '在石门前停船，浮标下沉时收竿。',
    { x: 51, z: -62, yaw: 0.78, orbit: -0.58, mode: 1, zoom: 0.72, tilt: 0.198, time: 8 },
  ],
  [
    'mill',
    '风车港的晚霞',
    '向西北转舵，风车在金紫色的霞光里转动。',
    { x: -22, z: -112, yaw: 0.65, orbit: -0.54, speed: 4, mode: 2, time: 3 },
  ],
  [
    'lightning',
    '雷暴压境',
    '雷光照亮云底，船舱里亮起一盏暖灯。',
    { x: 0, z: 3, yaw: 0.36, orbit: -0.41, mode: 3, time: 2.38 },
  ],
  [
    'breaker',
    '越过浪墙',
    '浪头合拢，船首上扬，镜头随涌浪升高。',
    { x: -2, z: 1, yaw: 0.22, orbit: -0.22, mode: 4, time: 4.2 },
  ],
  [
    'home',
    '风止归航',
    '沿海岬绕过灯塔，白色尾流铺开在身后。',
    { x: 10, z: -31, yaw: 1.1, orbit: -0.68, speed: 4.2, mode: 2, time: 14 },
  ],
]
await browserTest(async (url, newPage) => {
  const p = await newPage({ viewport: { width: 1600, height: 900 } })
  await p.goto(url)
  await p.waitForFunction(() => !!window.tide)
  const data = []
  for (const [id, title, description, options] of takes) {
    const info = await p.evaluate(
      ({ id, options: o }) => {
        const { state: s, actions, world, frame } = tide
        actions.reset()
        document.getElementById('hud').hidden = true
        Object.assign(s, o)
        const { u } = world
        u.storm.value = +(o.mode > 2)
        u.surge.value = +(o.mode === 4)
        u.dusk.value = +(o.mode === 2)
        if (id === 'fishing') actions.fish()
        for (let i = 0; i < (id === 'breaker' ? 190 : 46); i++) {
          Object.assign(s, o, { time: o.time + i * 0.025 })
          frame(0.025, false)
          if (id === 'lightning' && u.flash.value > 0.39) break
        }
        Object.assign(s, o, { time: s.time })
        if (id === 'breaker') u.front.value = -20
        if (id === 'fishing') {
          for (let i = 0; i < 162 && s.fishing !== 'bite'; i++) frame(0.025, false)
          actions.fish()
          for (let i = 0; i < 14; i++) frame(0.025, false)
        }
        world.place(s, 0)
        frame(0)
        return [s.time, u.flash.value, s.catches]
      },
      { id, options },
    )
    const jpg = await p.screenshot({ type: 'jpeg', quality: 94, path: 'storyboard/' + id + '.jpg' })
    const colors = await p.evaluate(palette, jpg.toString('base64'))
    data.push({ id, title, description, colors })
    console.log(id, info)
  }
  writeFileSync('storyboard/takes.js', 'window.takes = ' + JSON.stringify(data, null, 2))
  await p.goto(new URL('../storyboard/index.html', import.meta.url).href, { waitUntil: 'load' })
  await p.screenshot({ type: 'jpeg', quality: 95, path: 'storyboard/分镜.jpg', fullPage: true })
})
