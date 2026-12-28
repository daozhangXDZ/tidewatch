import * as T from 'three'

export function randomStream(seed) {
  return () => ((seed = (Math.imul(1664525, seed) + 1013904223) | 0) >>> 0) / 4294967296
}

// Rasterize rocks and docks at boat height. Pixels above navigable arches stay open.
// The chamfer transform supplies both the breaker line in GLSL and clearance in metres.
const N = 1024,
  size = 384,
  offset = 64,
  scale = N / size
export function coastline(objects) {
  const d = new Float32Array(N * N).fill(1e3)
  const peaks = new Float32Array(N * N)
  for (const mesh of objects) {
    const pos = mesh.geometry.attributes.position,
      idx = mesh.geometry.index.array
    const p = new T.Vector3()
    const v = Array.from({ length: pos.count }, (_, i) => {
      p.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld)
      return [(p.x + size / 2) * scale, (p.z + offset + size / 2) * scale, p.y]
    })
    for (let k = 0; k < idx.length; k += 3) {
      const [x, y, h] = v[idx[k]],
        [b, c, j] = v[idx[k + 1]],
        [m, n, l] = v[idx[k + 2]]
      if (Math.max(h, j, l) < 0.02) continue
      const det = (b - x) * (n - y) - (m - x) * (c - y)
      if (Math.abs(det) < 0.0001) continue
      for (let t = Math.ceil(Math.min(y, c, n)); t <= Math.max(y, c, n); t++) {
        for (let s = Math.ceil(Math.min(x, b, m)); s <= Math.max(x, b, m); s++) {
          const a = ((s - x) * (n - y) - (m - x) * (t - y)) / det,
            e = ((b - x) * (t - y) - (s - x) * (c - y)) / det
          const z = h + (j - h) * a + (l - h) * e
          if (a >= 0 && e >= 0 && a + e <= 1 && z > 0.02 && t >= 0 && t < N && s >= 0 && s < N) {
            if (z < 4.9 || mesh.name !== 'Needle') d[t * N + s] = 0
            if (mesh.name !== 'Needle' || z < 6) peaks[t * N + s] = Math.max(z, peaks[t * N + s])
          }
        }
      }
    }
  }
  for (let i = N + 1; i < d.length - N - 1; i++)
    d[i] = Math.min(d[i], d[i - 1] + 1, d[i - N] + 1, d[i - N - 1] + 1.414, d[i - N + 1] + 1.414)
  for (let i = d.length - N - 2; i > N; i--)
    d[i] = Math.min(d[i], d[i + 1] + 1, d[i + N] + 1, d[i + N + 1] + 1.414, d[i + N - 1] + 1.414)
  const texture = new T.DataTexture(
    Uint8Array.from(d, (x) => Math.min(255, (x / scale) * 10)),
    N,
    N,
    T.RedFormat,
  )
  texture.minFilter = texture.magFilter = T.LinearFilter
  texture.needsUpdate = true
  return {
    texture,
    elevation(x, z) {
      const i = Math.round((x + size * 0.5) * scale),
        j = Math.round((z + offset + size * 0.5) * scale)
      return i >= 0 && i < N && j >= 0 && j < N ? peaks[i + j * N] : 0
    },
    distance(x, z) {
      const i = Math.round((x + size * 0.5) * scale),
        j = Math.round((z + offset + size * 0.5) * scale)
      return i >= 0 && i < N && j >= 0 && j < N ? d[i + j * N] / scale : 1e3
    },
  }
}

// A tileable set of brush, noise and cellular masks. Textures are generated once.
export function oceanNoise() {
  const res = 512,
    pixels = new Uint8Array(res * res * 4),
    rand = randomStream(2456)
  const grid = Float32Array.from({ length: 256 * 256 }, rand)
  const at = (x, y, w) => grid[((y + w) % w) * 256 + ((x + w) % w)]
  function noise(u, v, n) {
    const x = u * n,
      y = v * n,
      i = Math.floor(x),
      j = Math.floor(y)
    const s = x - i,
      t = y - j,
      a = s * s * (3 - 2 * s),
      b = t * t * (3 - 2 * t)
    return (
      ((1 - a) * at(i, j, n) + a * at(i + 1, j, n)) * (1 - b) +
      ((1 - a) * at(i, j + 1, n) + a * at(i + 1, j + 1, n)) * b
    )
  }
  for (let j = 0; j < res; j++)
    for (let i = 0; i < res; i++) {
      const u = i / res,
        v = j / res,
        k = (j * res + i) * 4
      const n =
        noise(u, v, 8) * 0.45 +
        noise(u, v, 16) * 0.28 +
        noise(u, v, 32) * 0.15 +
        noise(u, v, 64) * 0.08 +
        noise(u, v, 128) * 0.04
      const x = u * 16 + 1.9 * n,
        y = v * 16 + 1.9 * noise(u, v, 8)
      let d = 10,
        e = 10
      for (let a = -1; a <= 1; a++)
        for (let b = -1; b <= 1; b++) {
          const p = Math.floor(x) + a,
            q = Math.floor(y) + b
          const dx = p + 0.12 + 0.76 * at(p, q, 16) - x,
            dy = q + 0.12 + 0.76 * at(q + 8, p + 3, 16) - y
          const f = dx * dx + dy * dy
          if (f < d) {
            e = d
            d = f
          } else if (f < e) e = f
        }
      pixels[k] = n * 255
      pixels[k + 1] = (noise(u, v, 24) * 0.65 + noise(u, v, 48) * 0.21 + noise(u, v, 96) * 0.14) * 255
      pixels[k + 2] = Math.max(0, 1 - (Math.sqrt(e) - Math.sqrt(d)) * 3.5) * 255
      pixels[k + 3] = rand() * 255
    }
  const tex = new T.DataTexture(pixels, res, res)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.generateMipmaps = true
  tex.needsUpdate = true
  return tex
}
