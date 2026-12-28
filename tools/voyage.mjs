import { strict as assert } from 'node:assert'

// Drive the trade route using only player input. Never credit resources in the test.
export async function career(url, newPage) {
  const page = await newPage()
  await page.goto(url + '&persist')
  await page.waitForFunction(() => !!window.tide)
  const state = () => page.evaluate(() => tide.state)
  const step = (seconds) =>
    page.evaluate((seconds) => {
      for (let i = 0; i < seconds * 40 - 0.0001; i++) tide.frame(0.025, false)
      tide.frame(0)
    }, seconds)
  const key = (code) => page.keyboard.press(code)
  await key('u')
  assert.ok(await page.locator('#upgrade').isDisabled())
  await page.locator('[data-ship="4"]').click()
  assert.equal(await page.locator('#preview').getAttribute('aria-label'), '巡洋舰模型')
  assert.equal((await state()).tier, 0)
  await key('Escape')
  await key('e')
  await key('e')
  assert.equal((await state()).recovered, 0)
  await key('e')
  await step(8.1)
  assert.equal((await state()).winch, null)
  await page.locator('#salvage').click()
  await step(0.78)
  await page.locator('#salvage').click()
  await step(0.1)
  assert.deepEqual((await state()).gear, [1, 0, 0, 0])
  assert.equal((await state()).steel, 2)
  await key('e')
  assert.equal((await state()).winch, null)
  await key('f')
  await step(4.37)
  await key('f')
  await key('u')
  await page.locator('#upgrade').click()
  assert.equal((await state()).tier, 1)
  assert.equal((await state()).steel, 0)
  await page.reload()
  await page.waitForFunction(() => !!window.tide)
  assert.equal((await state()).tier, 1)
  assert.equal((await state()).recovered, 1)
  assert.equal((await state()).cargo, 1)
  assert.equal((await state()).fishing, null)
  await key('1')
  for (let i = 0; i < 3; i++) {
    await key('t')
    await page.locator('[data-hour="6"]').click()
  }
  await key('t')
  await page.locator('[data-hour="21"]').click()
  await step(4)
  assert.ok(
    await page.evaluate(() => tide.world.u.season.value.w > 0.99 && tide.world.u.night.value > 0.99),
  )
  await key('f')
  await step(4.37)
  await key('f')
  assert.equal((await state()).catches.at(-1).name, '冰银鲑')
  console.log('Winch failure, retry, cooldown, first upgrade, reload and winter night passed')
  const result = await page.evaluate(async () => {
    const { state: s, world, frame, actions } = tide
    const { canUpgrade, closestWreck, stats, fleet } = await import('/src/voyage.js')
    const key = (code, on) =>
      document.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code, bubbles: true }))
    function tick() {
      if (s.paused) document.getElementById('resume').click()
      frame(0.04, false)
    }
    const drive = (x, z) => {
      let count = 0
      while (Math.hypot(s.x - x, s.z - z) > 2.2) {
        if (++count > 500) throw new Error('Cannot steer to ' + [x, z] + ' from ' + [s.x, s.z])
        const diff = Math.atan2(s.x - x, s.z - z) - s.yaw
        const d = Math.atan2(Math.sin(diff), Math.cos(diff))
        key('KeyA', d > 0.06)
        key('KeyD', d < -0.06)
        key('KeyW', Math.abs(d) < 0.37)
        tick()
      }
      for (const k of ['KeyW', 'KeyA', 'KeyD']) key(k, false)
      if (Math.abs(s.speed) > 1.1) actions.fish()
      for (let i = 0; i < 10; i++) tick()
    }
    const route = [
      [-14, -34],
      [24, -65],
      [55, -90],
      [35, -78],
      [8, -119],
      [-25, -140],
    ]
    const ships = []
    const inspect = () => {
      const mesh = world.boat.getObjectByName(fleet[s.tier].id)
      if (!mesh.visible) throw new Error('Hidden hull ' + mesh.name)
      ships.push(mesh.name + '+' + s.refit)
    }
    inspect()
    for (let loop = 0; loop < 5 && s.refit < 2; loop++) {
      for (const point of [...route, ...route.slice(0, -1).reverse(), [0, 0]]) {
        drive(...point)
        const spot = closestWreck(s)
        if (spot && spot.distance <= stats(s).range) {
          actions.salvage()
          const start = s.time
          while (s.time - start < s.winch.period / 2) tick()
          actions.salvage()
        }
        for (let i = 0; i < 2; i++) {
          actions.fish()
          if (!s.fishing) throw new Error('Failed to cast at ' + [s.x, s.z])
          for (let n = 0; n < 110; n++) tick()
          actions.fish()
          tick()
        }
        if (canUpgrade(s)) {
          actions.upgrade()
          inspect()
        }
        if (s.refit >= 2) break
      }
    }
    frame(0)
    return {
      ships,
      gear: s.gear,
      orders: s.orders,
      crates: s.recovered,
      elapsed: s.time,
      catches: s.catches.length,
      refit: s.refit,
    }
  })
  console.log('Earned progression via steering, fishing, salvaging and deliveries', result)
  assert.deepEqual(result.ships, [
    'Trawler+0',
    'Rescue+0',
    'Corvette+0',
    'Cruiser+0',
    'Cruiser+1',
    'Cruiser+2',
  ])
  assert.ok(result.orders >= 3 && result.gear.every((x) => x > 0))
  await page.reload()
  await page.waitForFunction(() => !!window.tide)
  assert.equal((await state()).refit, 2)
  await page.evaluate(() => {
    Object.assign(tide.state, { x: 62, z: -91, yaw: 0, orbit: 0 })
    tide.frame(0)
  })
  await page.keyboard.down('w')
  await step(3.2)
  await page.keyboard.up('w')
  assert.ok((await state()).z < -117)
  await key('p')
  await page.locator('#restart').click()
  await page.locator('#new').click()
  await page.reload()
  await page.waitForFunction(() => !!window.tide)
  assert.equal((await state()).tier, 0)
  assert.deepEqual((await state()).gear, [0, 0, 0, 0])
  console.log('Cruiser arch clearance, saved refits and confirmed reset passed')
  await key('1')
  await key('m')
  await page.locator('#raceSwitch').click()
  await step(0.2)
  await key('f')
  assert.equal((await state()).fishing, null)
  assert.equal((await state()).race.start, null)
  const race = await page.evaluate(async () => {
    const { course } = await import('/src/regatta.js')
    const { state: s, frame } = tide
    const key = (code, on) =>
      document.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code, bubbles: true }))
    let log = []
    for (let i = 0; i < 2800 && s.race; i++) {
      const { x, z } = course[s.race.index]
      const diff = Math.atan2(s.x - x, s.z - z) - s.yaw
      const d = Math.atan2(Math.sin(diff), Math.cos(diff))
      key('KeyA', d > 0.05)
      key('KeyD', d < -0.05)
      key('KeyW', Math.abs(d) < 0.58)
      key('KeyS', Math.abs(d) > 0.75 && s.speed > 1)
      const last = s.race.index
      frame(0.04, false)
      if (last !== s.race?.index) log.push([s.x, s.z])
    }
    for (const code of ['KeyW', 'KeyA', 'KeyD', 'KeyS']) key(code, false)

    return { record: s.records[0], gold: s.coins, reward: s.result, passed: log.length }
  })
  assert.equal(race.passed, 9)
  assert.equal(race.record, race.reward.time)
  assert.ok(race.gold >= race.reward.coins)
  assert.ok(await page.locator('dialog.finish').isVisible())
  await page.reload()
  await page.waitForFunction(() => !!window.tide)
  assert.equal((await state()).records[0], race.record)
  console.log('Nine-gate timed course, reward and record passed', race)
  await page.close()
}
