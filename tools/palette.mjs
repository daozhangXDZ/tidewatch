// Sample each actual frame and fit five swatches in perceptual OKLab space.
export async function palette(image) {
  const img = new Image()
  img.src = 'data:image/jpeg;base64,' + image
  await img.decode()
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 72
  const g = c.getContext('2d')
  g.drawImage(img, 0, 0, 128, 72)
  const pixels = g.getImageData(0, 0, 128, 72).data
  const linear = (v) => (v < 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  const points = []
  for (let i = 0; i < pixels.length; i += 4) {
    const rgb = Array.from(pixels.slice(i, i + 3))
    const [r, g, b] = rgb.map((x) => linear(x / 255))
    const l = Math.cbrt(0.412221 * r + 0.536333 * g + 0.051446 * b),
      m = Math.cbrt(0.211903 * r + 0.6807 * g + 0.107397 * b),
      s = Math.cbrt(0.088302 * r + 0.281719 * g + 0.629979 * b)
    points.push([
      0.210454 * l + 0.793618 * m - 0.004072 * s,
      1.977998 * l - 2.428592 * m + 0.450594 * s,
      0.025904 * l + 0.782772 * m - 0.808676 * s,
      ...rgb,
    ])
  }
  const distance = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2
  const centers = [points[0]]
  while (centers.length < 5) {
    let far = 0,
      next
    for (const p of points) {
      const d = Math.min(...centers.map((c) => distance(p, c)))
      if (d > far) {
        far = d
        next = p
      }
    }
    centers.push(next)
  }
  for (let i = 0; i < 14; i++) {
    const sums = centers.map(() => Array(7).fill(0))
    for (const p of points) {
      const d = centers.map((c) => distance(p, c))
      const sum = sums[d.indexOf(Math.min(...d))]
      p.forEach((v, k) => (sum[k] += v))
      sum[6]++
    }
    for (let k = 0; k < 5; k++)
      if (sums[k][6]) centers[k] = sums[k].slice(0, 6).map((v) => v / sums[k][6])
  }
  return centers
    .sort((a, b) => a[0] - b[0])
    .map(
      (c) =>
        '#' +
        c
          .slice(3)
          .map((x) => Math.round(x).toString(16).padStart(2, '0'))
          .join(''),
    )
}
