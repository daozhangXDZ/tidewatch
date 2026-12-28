import { browserTest } from './browser.mjs'
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
const fps = 30,
  shots = [4, 4.5, 3.5, 3.5, 6, 4],
  duration = shots.reduce((x, y) => x + y)
const dir = mkdtempSync(join(tmpdir(), 'tidewatch-'))
try {
  await browserTest(async (url, newPage) => {
    const p = await newPage({ viewport: { width: 1440, height: 810 } })
    await p.addInitScript((d) => {
      window.captureAudio = { ac: new OfflineAudioContext(1, d * 48000, 48000), time: 0 }
      let seed = 80645
      Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296
    }, duration)
    await p.goto(url)
    await p.waitForFunction(() => !!window.tide)
    await p.evaluate(() => {
      const { state, world, actions, frame } = tide
      actions.sound()
      actions.sound()
      const u = world.u
      window.shot = (n, k, t, progress, clock, dt) => {
        captureAudio.time = clock
        if (k === 0) {
          actions.reset()
          document.getElementById('hud').hidden = true
          Object.assign(
            state,
            [
              { x: 8, z: 7, yaw: 0.55, mode: 1, speed: 5, time: 2 },
              { x: 49, z: -63, yaw: 0.95, mode: 1, time: 8, zoom: 0.78, tilt: 0.18 },
              { x: -23, z: -108, yaw: 0.55, mode: 2, time: 2, speed: 4.8 },
              { x: 1, z: 0, yaw: 0.47, mode: 3, time: 2, speed: 1 },
              { x: 0, z: 2, yaw: 0.233, mode: 4, time: 4 },
              { x: 18, z: -28, yaw: 1.18, mode: 2, time: 3, speed: 4.3 },
            ][n],
          )
          u.dusk.value = +(state.mode === 2)
          u.storm.value = n === 3 ? 0.26 : +(n === 4)
          u.surge.value = +(n === 4)
          if (n === 1) {
            const random = Math.random
            Math.random = () => 0.31
            actions.fish()
            Math.random = random
          }
        }
        const f = progress
        switch (n) {
          case 0:
            state.orbit = -0.65 + f * 0.42
            state.speed = 5.3
            break
          case 1:
            state.orbit = -1.25 + 0.46 * f
            if (state.fishing === 'bite' && t > 3.22) actions.fish()
            break
          case 2:
            state.orbit = -0.68 + 0.36 * f
            state.speed = 4.8
            break
          case 3:
            state.orbit = -0.53 + 0.21 * f
            state.speed = 1.48
            break
          case 4:
            state.orbit = -0.233
            state.speed = 1.2
            if (k === 1) u.front.value = -49
            break
          case 5:
            state.orbit = -0.96 + 0.34 * f
            state.speed = 4.3
            state.zoom = 0.92 + f * 0.46
            state.tilt = 0.055 + f * 0.18
            break
        }
        if (!k) world.place(state, 0)
        frame(dt)
        return world.renderer.domElement.toDataURL('image/jpeg', 0.935).split(',')[1]
      }
    })
    let count = 0
    for (const [i, d] of shots.entries()) {
      for (let k = 0; k < d * fps; k++, count++) {
        const jpg = await p.evaluate(
          (args) => window.shot(...args),
          [i, k, k / fps, k / (d * fps), count / fps, 1 / fps],
        )
        writeFileSync(join(dir, String(count).padStart(4, '0') + '.jpg'), Buffer.from(jpg, 'base64'))
      }
      console.log('Captured shot', i + 1)
    }
    const samples = await p.evaluate(async () => {
      const b = await captureAudio.ac.startRendering(),
        a = new Uint8Array(b.getChannelData(0).buffer)
      let s = ''
      for (let i = 0; i < a.length; i += 4096) s += String.fromCharCode(...a.subarray(i, i + 4096))
      return btoa(s)
    })
    writeFileSync(join(dir, 'effects.raw'), Buffer.from(samples, 'base64'))
  })
  execFileSync('ffmpeg', [
    '-hide_banner',
    '-loglevel',
    'error',
    '-framerate',
    String(fps),
    '-i',
    dir + '/%04d.jpg',
    '-f',
    'f32le',
    '-ar',
    '48000',
    '-ac',
    '1',
    '-i',
    dir + '/effects.raw',
    '-vf',
    'fade=t=in:d=0.35,fade=t=out:st=' + (duration - 0.6) + ':d=0.6',
    '-af',
    'volume=1.65,alimiter=limit=0.93,afade=t=out:st=' + (duration - 0.8) + ':d=0.8',
    '-c:v',
    'libx264',
    '-crf',
    '18',
    '-preset',
    'fast',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-b:a',
    '160k',
    '-movflags',
    '+faststart',
    '-y',
    'storyboard/潮汐巡航.mp4',
  ])
} finally {
  rmSync(dir, { recursive: true, force: true })
}
