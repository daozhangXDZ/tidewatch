import { career } from './voyage.mjs'
import { strict as assert } from 'node:assert'
import { browserTest } from './browser.mjs'
await browserTest(async (url, newPage) => {
  const p = await newPage()
  await p.goto(url)
  await p.waitForFunction(() => !!window.tide)
  const advance = async (seconds) =>
    p.evaluate((seconds) => {
      for (let t = 0; t < seconds - 0.0001; t += 1 / 40) tide.frame(Math.min(1 / 40, seconds - t), false)
      tide.frame(0)
    }, seconds)
  const data = () => p.evaluate(() => tide.state)
  await p.keyboard.down('w')
  await advance(4.6)
  await p.keyboard.up('w')
  assert.deepEqual((await data()).visited, ['Beacon'])
  await p.keyboard.press('m')
  assert.ok(await p.locator('#chart').isVisible())
  await p.keyboard.press('Escape')
  assert.equal((await data()).paused, false)
  await p.keyboard.press('f')
  await advance(1)
  assert.equal((await data()).speed, 0)
  const nav = await p.evaluate(() => {
    const { state: s, world, frame } = tide
    function key(code, d) {
      document.dispatchEvent(new KeyboardEvent(d ? 'keydown' : 'keyup', { code, bubbles: true }))
    }
    let min = 20
    for (const [x, z] of [
      [54, -91],
      [36, -79],
      [3, -119],
      [-28, -137],
    ]) {
      for (let i = 0; i < 1000; i++) {
        const a = Math.atan2(s.x - x, s.z - z) - s.yaw
        const d = Math.atan2(Math.sin(a), Math.cos(a))
        if (Math.hypot(s.x - x, s.z - z) < 3.6) break
        key('KeyA', d > 0.05)
        key('KeyD', d < -0.05)
        key('KeyW', Math.abs(d) < 0.84)
        key('KeyS', Math.abs(d) > 0.85 && s.speed > 1)
        frame(0.035, false)
        min = Math.min(min, world.shore.distance(s.x, s.z))
      }
    }
    for (const code of ['KeyA', 'KeyD', 'KeyW', 'KeyS']) key(code, false)
    frame(0)
    return [s.visited, s.x, s.z, min, world.shore.distance(62, -107), world.shore.distance(-30, -61)]
  })
  console.log('Navigation, minimum clearance, arch and lighthouse samples', nav)
  assert.deepEqual(nav[0], ['Beacon', 'Needle', 'Mill'])
  assert.ok(nav[3] > 1.9 && nav[4] > 3 && nav[5] === 0)
  await p.keyboard.press('f')
  await advance(7)
  assert.equal((await data()).catches.length, 0)
  if ((await data()).fishing) await p.keyboard.press('f')
  await p.keyboard.press('f')
  await advance(7)
  assert.equal((await data()).fishing, null)
  for (let i = 0; i < 5; i++) {
    await p.locator('#cast').click()
    await advance(4.37)
    assert.equal((await data()).fishing, 'bite')
    await p.locator('#cast').click()
  }
  await advance(2.2)
  assert.equal((await data()).catches.length, 5)
  assert.ok(await p.locator('dialog.win').isVisible())
  await p.locator('#resume').click()
  await p.keyboard.press('Escape')
  await p.locator('#restart').click()
  await p.locator('#new').click()
  assert.equal((await data()).catches.length, 0)
  console.log('Fishing, completion and restart passed')
  await p.locator('#climate').click()
  await p.locator('[data-mode="4"]').click()
  await advance(3)
  assert.equal((await data()).active, 4)
  const crest = await p.evaluate(() => {
    const { u, height } = tide.world
    return height(0, u.front.value)
  })
  assert.ok(crest > 10)
  await advance(5)
  assert.ok((await data()).z > 1)
  assert.ok(
    await p.evaluate(() => tide.world.camera.position.y > tide.world.height(tide.state.x, tide.state.z)),
  )
  await p.keyboard.press('0')
  for (const [duration, expected] of [
    [5, 1],
    [62, 2],
    [24, 3],
    [25, 4],
    [26, 2],
    [15, 1],
  ]) {
    await advance(duration)
    assert.equal((await data()).active, expected)
  }
  console.log('Weather cycle and wave crest passed', crest)
  const quality = await p.evaluate(() => {
    const { world } = tide
    const ratio = world.renderer.getPixelRatio()
    for (let i = 0; i < 80; i++) world.measure(0.05)
    const lower = world.renderer.getPixelRatio()
    for (let i = 0; i < 800; i++) world.measure(1 / 60)
    return [lower, ratio, world.renderer.getPixelRatio()]
  })
  assert.ok(quality[0] < quality[1] && quality[1] === quality[2])
  console.log('Resolution scaling and recovery passed', quality)
  await p.close()
  const phone = await newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
  await phone.goto(url)
  await phone.waitForFunction(() => !!window.tide)
  await phone.locator('#joystick').tap({ position: { x: 57, y: 20 } })
  await phone.locator('#cast').tap()
  assert.equal(await phone.evaluate(() => tide.state.fishing), 'cast')
  await phone.locator('#cast').tap()
  await phone.locator('#salvage').tap()
  await phone.evaluate(() => {
    for (let i = 0; i < 31; i++) tide.frame(1 / 40, false)
    tide.frame(0)
  })
  await phone.locator('#salvage').tap()
  assert.equal(await phone.evaluate(() => tide.state.recovered), 1)
  await phone.locator('#yard').tap()
  await phone.locator('[data-ship="4"]').tap()
  assert.ok(await phone.locator('#preview').isVisible())
  await phone.locator('#dismiss').tap()
  await phone.locator('#date').tap()
  await phone.locator('[data-hour="21"]').tap()
  assert.equal(await phone.evaluate(() => tide.state.hours), 21)
  await phone.close()
  await career(url, newPage)
  const offline = await newPage()
  await offline.context().setOffline(true)
  await offline.goto(new URL('../潮汐巡航.html', import.meta.url).href)
  await offline.waitForSelector('#loading', { state: 'detached', timeout: 10000 })
  await offline.keyboard.press('t')
  await offline.locator('[data-hour="21"]').click()
  await offline.waitForSelector('#date:has-text("21:")')
  await offline.reload()
  await offline.waitForSelector('#date:has-text("21:")')
  await offline.keyboard.press('u')
  await offline.locator('[data-ship="4"]').click()
  await offline.keyboard.press('Escape')
  await offline.keyboard.press('3')
  await offline.waitForSelector('#climate:has-text("雷暴")')
  await offline.keyboard.press('f')
  await offline.waitForSelector('#bite:visible')
  console.log('Touch controls and offline build passed')
})
