import { fleet, stats } from './voyage'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { oceanNoise, coastline, randomStream } from './fields'
import { skyMaterial, pigment, waterHeight, oceanMesh } from './paint'

const getArt = (name) =>
  document.getElementById('file-' + name)?.textContent || import.meta.env.BASE_URL + 'art/' + name
const V = T.Vector3
export const sites = [
  { id: 'Beacon', name: '灯塔岛', x: -19, z: -34 },
  { id: 'Needle', name: '石拱岛', x: 62, z: -94 },
  { id: 'Mill', name: '风车港', x: -33.5, z: -140 },
]
function mountains(uniforms) {
  const rand = randomStream(203),
    points = [],
    colors = []
  for (let i = 0; i < 94; i++) {
    const a = i * 2.4,
      r = 215 + rand() * 98
    const x = r * Math.sin(a),
      z = r * Math.cos(a) - 50,
      h = 9 + rand() ** 2 * 17,
      w = 22 + rand() * 62
    let prev
    for (let j = 0; j < 5; j++) {
      const ring = []
      for (let k = 0; k < 17; k++) {
        const u = (k * Math.PI * 2) / 17,
          s = (1 - j * 0.235) * (0.82 + rand() * 0.29)
        ring.push([
          x + Math.cos(u) * w * s + j * 2,
          h * (j * 0.25 + rand() * 0.166) - 6,
          z + Math.sin(u) * w * s,
        ])
      }
      if (prev)
        for (let k = 0; k < 17; k++) {
          const l = (k + 1) % 17
          points.push(...prev[k], ...ring[k], ...prev[l], ...ring[k], ...ring[l], ...prev[l])
        }
      prev = ring
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(points.length).fill(0.5), 3))
  g.computeVertexNormals()
  return new T.Mesh(g, pigment(uniforms, 'hills'))
}

export async function makeScene() {
  const canvas = document.querySelector('#world')
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(52, 1, 0.12, 820)
  const mirrorCam = camera.clone(),
    rt = new T.WebGLRenderTarget(768, 432)
  const [model, sky] = await Promise.all([
    new GLTFLoader().loadAsync(getArt('coast.glb')),
    new T.TextureLoader().loadAsync(getArt('sky.png')),
  ])
  sky.generateMipmaps = false
  sky.minFilter = T.LinearFilter
  const get = (name) => model.scene.getObjectByName(name)
  const boat = new T.Group(),
    models = fleet.map((ship) => get(ship.id)),
    rotor = get('Rotor'),
    sloop = get('Sloop')
  const objs = ['Beacon', 'Mill', 'Needle', 'Skerries'].map(get)
  model.scene.updateMatrixWorld(true)
  const shore = coastline(objs)
  const uniforms = {
    time: 0,
    storm: 0,
    dusk: 0,
    night: 0,
    daylight: 0.5,
    season: new T.Vector4(1, 0, 0, 0),
    sizeXZ: new T.Vector2(1, 1),
    flash: 0,
    surge: 0,
    front: 999,
    throttle: 0,
    hull: new T.Vector3(),
    boatPos: new T.Vector2(),
    bow: new T.Vector2(),
    waveDir: new T.Vector2(0, 1),
    sky,
    grain: oceanNoise(),
    coast: shore.texture,
    reflection: rt.texture,
    reflected: new T.Matrix4(),
  }
  const u = Object.fromEntries(Object.entries(uniforms).map(([key, value]) => [key, { value }]))
  const land = pigment(u)
  for (const o of model.scene.children) o.material = land
  const hullMaterial = pigment(u, 'boat')
  for (const mesh of models) {
    mesh.position.set(0, 0, 0)
    mesh.material = hullMaterial
    boat.add(mesh)
  }
  scene.add(boat)
  const flag = get('Pennant')
  flag.material = pigment(u, 'flag')
  boat.add(flag)
  const dome = new T.Mesh(new T.SphereGeometry(550, 48, 32), skyMaterial(u))
  dome.frustumCulled = false
  dome.renderOrder = -10
  const water = oceanMesh(u)
  scene.add(dome, water, model.scene, mountains(u))
  const height = (x, z) => waterHeight(x, z, u)
  // Only the 3D buffer changes resolution. A long sampling window avoids
  // oscillation and ignores shader compilation and tab switches.
  let quality = 1,
    elapsed = 0,
    frames = 0
  function measure(dt) {
    if (dt <= 0 || dt > 0.12) return
    elapsed += dt
    frames++
    if (elapsed < 3) return
    const fps = frames / elapsed
    const old = quality
    if (fps < 28) quality = Math.max(0.65, quality - 0.15)
    if (fps > 55) quality = Math.min(1, quality + 0.05)
    elapsed = 0
    frames = 0
    if (quality !== old) resize()
  }
  function resize() {
    renderer.setPixelRatio(
      quality * Math.min(devicePixelRatio, 1.8, Math.sqrt(2900000 / (innerWidth * innerHeight))),
    )
    renderer.setSize(innerWidth, innerHeight)
    camera.aspect = innerWidth / innerHeight
    camera.fov = camera.aspect < 1 ? 64 : 52
    camera.updateProjectionMatrix()
    mirrorCam.copy(camera)
    rt.setSize(
      Math.round(quality * Math.min(896, innerWidth)),
      Math.round(quality * Math.min(620, innerHeight)),
    )
  }
  window.addEventListener('resize', resize)
  resize()

  let lift = 0
  const gaze = new V(),
    projected = new V(),
    flat = new V()
  function place(state, dt) {
    const { x, z, yaw, orbit, tilt, time, speed } = state
    const ship = fleet[state.tier]
    if (boat.userData.tier !== state.tier) {
      boat.userData.tier = state.tier
      models.forEach((mesh, i) => (mesh.visible = i === state.tier))
      flag.position.set(0, ship.mast, state.tier ? -0.095 * ship.length : -0.18)
      flag.scale.setScalar(1 + state.tier * 0.105)
      u.sizeXZ.value.set(ship.beam / 2.32, ship.length / 5.6)
    }
    const size = u.sizeXZ.value
    u.time.value = time
    u.boatPos.value.set(x, z)
    u.bow.value.set(-Math.sin(yaw), -Math.cos(yaw))
    u.throttle.value = Math.min(1, Math.abs(speed) / 6)
    rotor.rotation.z = time * (0.38 + u.storm.value)
    sloop.position.x = 9 + Math.sin(time * 0.065) * 9
    sloop.rotation.y = 1.95
    sloop.position.y = height(sloop.position.x, sloop.position.z)
    boat.position.set(x, height(x, z) - 0.06, z)
    const sx = Math.sin(yaw),
      cz = Math.cos(yaw)
    const span = 1.86 * size.y,
      stability = stats(state).stability
    const pitch = Math.atan(
      (height(x - sx * span, z - cz * span) - height(x + sx * span, z + cz * span)) / (span * 2),
    )
    const roll =
      Math.atan(
        (height(x + cz * size.x, z - sx * size.x) - height(x - cz * size.x, z + sx * size.x)) /
          (size.x * 2),
      ) *
      (1 - stability)
    boat.rotation.set(
      pitch * 0.69 + (speed * 0.007) / size.y,
      yaw,
      roll * 0.62 - state.turn * 0.12 * (1 - stability),
      'YXZ',
    )
    u.hull.value.set(boat.position.y, pitch, roll)
    const bearing = yaw + orbit
    const narrow = camera.aspect < 1
    const range = (narrow ? 16.5 : 14.9) * state.zoom * (1 + (size.y - 1) * (narrow ? 0.73 : 0.48)),
      elev = 0.308 + tilt
    const r = range * Math.cos(elev)
    const camX = x + Math.sin(bearing) * r,
      camZ = z + Math.cos(bearing) * r
    // Raise the boom when a breaker or steep shore moves between the lens and the boat.
    const baseY = 1 + range * Math.sin(elev),
      boatY = boat.position.y
    let extra = 0
    for (let i = 3; i <= 20; i++) {
      const k = i / 20,
        px = x + (camX - x) * k,
        pz = z + (camZ - z) * k
      const top = Math.max(
        shore.elevation(px, pz),
        shore.elevation(px + 1, pz),
        shore.elevation(px - 1, pz),
        shore.elevation(px, pz + 1),
        shore.elevation(px, pz - 1),
      )
      const wave = height(px, pz)
      const obstacle = Math.max(top > 0 ? top + 1.45 : -10, wave + 0.37)
      extra = Math.max(extra, (obstacle - boatY - 0.9) / k + 0.9 - baseY)
    }
    lift =
      dt > 0
        ? T.MathUtils.lerp(lift, Math.min(extra, 21), 1 - Math.exp(-dt * (extra > lift ? 10 : 4)))
        : extra
    const targetY = baseY + boatY * (0.67 + 0.33 * u.surge.value) + lift
    const follow = dt > 0 ? 1 - Math.exp(-dt * (u.surge.value > 0.1 ? 19 : 7)) : 1
    camera.position.set(camX, T.MathUtils.lerp(camera.position.y, targetY, follow), camZ)
    camera.position.y = Math.max(
      camera.position.y,
      height(camX, camZ) + 1.5,
      shore.elevation(camX, camZ) + 1.3,
    )
    const delta = camera.position.y - boatY - baseY
    const adjust = Math.atan2(baseY + delta - 1.6, r) - Math.atan2(baseY - 1.6, r)
    camera.rotation.set(
      -0.115 - tilt * 0.92 - (1 - state.zoom) * 0.17 - adjust * 0.95,
      bearing,
      state.turn * 0.023,
      'YXZ',
    )
    camera.updateMatrixWorld()
  }
  function render() {
    camera.getWorldDirection(gaze)
    flat.copy(camera.position)
    flat.y *= -1
    mirrorCam.position.copy(flat)
    gaze.y *= -1
    mirrorCam.up.set(0, -1, 0)
    mirrorCam.lookAt(gaze.add(flat))
    mirrorCam.updateMatrixWorld()
    u.reflected.value.multiplyMatrices(mirrorCam.projectionMatrix, mirrorCam.matrixWorldInverse)
    water.visible = false
    renderer.setRenderTarget(rt)
    renderer.render(scene, mirrorCam)
    water.visible = true
    renderer.setRenderTarget(null)
    renderer.render(scene, camera)
  }
  function project(x, y, z) {
    projected.set(x, y, z).project(camera)
    return {
      x: (projected.x + 1) * innerWidth * 0.5,
      y: (1 - projected.y) * innerHeight * 0.5,
      visible: Math.abs(projected.z) < 1,
    }
  }
  // A dry-dock view uses the actual hull, isolated from weather and game camera.
  const previews = new Map()
  function preview(canvas, index) {
    const width = 960,
      height = 330
    if (!previews.has(index)) {
      const ship = fleet[index]
      const dock = new T.Scene()
      const display = models[index].clone()
      display.visible = true
      display.material = pigment(
        { ...u, night: { value: 0 }, storm: { value: 0 }, flash: { value: 0 }, dusk: { value: 0 } },
        'boat',
      )
      dock.add(display)
      const half = Math.max(3.13, ship.mast * 0.614)
      const ratio = width / height
      const lens = new T.OrthographicCamera(-half * ratio, half * ratio, half, -half, 0.1, 100)
      lens.position.set(21, ship.mast * 0.42 + 5.3, 9)
      lens.lookAt(0, ship.mast * 0.42, 0)
      const target = new T.WebGLRenderTarget(width, height, { samples: 4 })
      const pixels = new Uint8Array(width * height * 4)
      renderer.setRenderTarget(target)
      renderer.setClearColor(0, 0)
      renderer.render(dock, lens)
      renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels)
      renderer.setRenderTarget(null)
      renderer.setClearColor(0, 1)
      target.dispose()
      display.material.dispose()
      const image = new ImageData(width, height)
      for (let row = 0; row < height; row++) {
        image.data.set(
          pixels.subarray(row * width * 4, (row + 1) * width * 4),
          (height - row - 1) * width * 4,
        )
      }
      previews.set(index, image)
    }
    canvas.width = width
    canvas.height = height
    canvas.getContext('2d').putImageData(previews.get(index), 0, 0)
  }
  return {
    preview,
    renderer,
    measure,
    scene,
    camera,
    boat,
    u,
    shore,
    height,
    place,
    render,
    project,
    water,
  }
}
