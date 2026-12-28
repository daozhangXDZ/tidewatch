// Package the production build for file:// use. No CDNs, daemon or network permissions.
import { readFileSync, writeFileSync } from 'node:fs'
const read = (file) => readFileSync('dist/' + file, 'utf8')
const page = read('index.html')
const inline = page
  .replace(
    /<link rel="stylesheet"[^>]*href="\.\/(.*?)">/,
    (_, name) => '<style>' + read(name) + '</style>',
  )
  .replace(
    /<script type="module"[^>]*src="\.\/(.*?)"><\/script>/,
    (_, name) =>
      '<script type="module">' + read(name).replaceAll('</script', '<\\/script') + '</script>',
  )
const parts = [
  ['coast.glb', 'model/gltf-binary'],
  ['sky.png', 'image/png'],
].map(([name, mime]) => {
  const data = readFileSync('dist/art/' + name).toString('base64')
  return (
    '<script type="application/octet-stream" id="file-' +
    name +
    '">data:' +
    mime +
    ';base64,' +
    data +
    '</script>'
  )
})
writeFileSync(
  '潮汐巡航.html',
  inline.replace('</body>', () => parts.join('') + '</body>'),
)
