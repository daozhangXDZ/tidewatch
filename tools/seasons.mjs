import { browserTest } from './browser.mjs'
// In-engine stills, including the different wakes and deck fittings on each hull.
const takes = [
  ['海风入港', '春 · 远洋渔船', { tier: 1, x: 7, z: 4, yaw: 0.95, orbit: -0.98, hours: 10, speed: 4 }],
  ['穿越石门', '夏 · 救援艇', { tier: 2, x: 52, z: -68, yaw: 0.48, orbit: -0.76, hours: 36, speed: 8 }],
  [
    '红叶海岬',
    '秋 · 巡防舰',
    { tier: 3, x: -5, z: -18, yaw: 1.32, orbit: -0.88, hours: 64.8, speed: 6, zoom: 0.91 },
  ],
  [
    '北海极光',
    '冬 · 巡洋舰',
    { tier: 4, x: 4, z: -2, yaw: 1.16, orbit: -1.26, hours: 93, speed: 7, zoom: 0.925 },
  ],
]
await browserTest(async (url, newPage) => {
  const page = await newPage({ viewport: { width: 1600, height: 900 } })
  await page.goto(url)
  await page.waitForFunction(() => !!window.tide)
  await page.screenshot({ path: 'storyboard/游戏界面.jpg', quality: 94 })
  const cards = []
  for (const [title, subtitle, scene] of takes) {
    await page.evaluate((options) => {
      const { state, actions, frame } = tide
      actions.reset()
      document.getElementById('hud').hidden = true
      const preset = { mode: 1, ...options }
      for (let i = 0; i < 200; i++) {
        Object.assign(state, preset)
        frame(0.025, false)
      }
      Object.assign(state, preset)
      frame(0)
    }, scene)
    const bytes = await page.screenshot({
      type: 'jpeg',
      quality: 95,
      ...(scene.tier === 4 ? { path: 'storyboard/极光巡航.jpg' } : {}),
    })
    cards.push(
      `<article><img src="data:image/jpeg;base64,${bytes.toString('base64')}"><div><span>0${scene.tier}　 /　${subtitle}</span><b>${title}</b></div></article>`,
    )
  }
  const board = await newPage({ viewport: { width: 2160, height: 1220 } })
  await board.setContent(`<style>
  body{margin:0;background:#081f32;display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:10px}
  article{position:relative;background:#062839}
  img{width:100%;display:block}
  div{position:absolute;bottom:0;left:0;right:0;padding:80px 45px 38px;background:linear-gradient(transparent,#011e37cf);color:#ffdd91;font:600 18px "PingFang SC",sans-serif;letter-spacing:.14em}
  b{display:block;margin-top:9px;font:600 40px "Songti SC",serif;letter-spacing:.15em;color:#fff6d9}
  </style>${cards.join('')}`)
  await board.screenshot({ path: 'storyboard/四季航线.jpg', quality: 94 })
})
