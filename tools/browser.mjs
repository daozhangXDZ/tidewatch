import { chromium } from 'playwright'
import { createServer } from 'vite'
export async function browserTest(run) {
  const server = await createServer({ server: { host: '127.0.0.1', port: 5294 }, logLevel: 'error' })
  await server.listen()
  const url = server.resolvedUrls.local[0] + '?capture'
  let b
  try {
    b = await chromium
      .launch({ headless: true, channel: 'chrome', args: ['--enable-gpu'] })
      .catch(() => chromium.launch({ args: ['--enable-unsafe-swiftshader'] }))
    const errors = []
    const newPage = async (options = {}) => {
      const p = await b.newPage({ viewport: { width: 1440, height: 900 }, ...options })
      p.on('pageerror', (e) => errors.push(e.message))
      p.on('console', (e) => {
        if (e.type() === 'error') errors.push(e.text().slice(0, 1200))
      })
      return p
    }
    await run(url, newPage)
    if (errors.length) throw new Error(errors.join('\n'))
  } finally {
    await b?.close()
    await server.close()
  }
}
