import { fleet, stats, landFish } from './voyage'
import * as T from 'three'
import { sites } from './scene'
const red = new T.MeshBasicMaterial({ color: 0xff5828 })
const white = new T.MeshBasicMaterial({ color: 0xffecc5 })
const dark = new T.MeshBasicMaterial({ color: 0x214e5a })
const amber = new T.MeshBasicMaterial({ color: 0xffbd30 })
const V = T.Vector3
function part(parent, g, mat, x, y, z) {
  const mesh = new T.Mesh(g, mat)
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}
function fishModel() {
  const fish = new T.Group()
  const body = part(
    fish,
    new T.SphereGeometry(1, 12, 9),
    new T.MeshStandardMaterial({ color: 0x58b4c1 }),
    0,
    0,
    0,
  )
  body.scale.set(0.112, 0.195, 0.459)
  part(fish, new T.ConeGeometry(0.162, 0.257, 4), red, 0, 0, 0.454).rotation.x = -Math.PI / 2
  for (const s of [-1, 1]) part(fish, new T.SphereGeometry(0.034), dark, 0.088 * s, 0.04, -0.23)
  return fish
}
export function tackle(world, state, audio) {
  const { scene, boat, height } = world
  const bobber = new T.Group()
  scene.add(bobber)
  part(bobber, new T.SphereGeometry(0.12), red, 0, 0.092, 0)
  part(bobber, new T.CylinderGeometry(0.04, 0.04, 0.42), white, 0, 0.183, 0)
  part(bobber, new T.SphereGeometry(0.062), red, 0, 0.42, 0)
  const line = new T.Line(
    new T.BufferGeometry().setFromPoints(Array.from({ length: 18 }, () => new V())),
    new T.LineBasicMaterial({ color: 0xfff3dc, transparent: true, opacity: 0.86 }),
  )
  line.frustumCulled = false
  scene.add(line)
  const rings = Array.from({ length: 3 }, () => {
    const mat = new T.MeshBasicMaterial({ side: T.DoubleSide, color: 0xebffff, transparent: true })
    const f = part(scene, new T.RingGeometry(0.96, 1, 48), mat, 0, 0, 0)
    f.rotation.x = -Math.PI * 0.5
    return f
  })
  const markers = sites.map((site) => {
    const m = new T.Group()
    scene.add(m)
    part(m, new T.CylinderGeometry(0.43, 0.62, 0.43, 12), red, 0, 0.19, 0)
    part(m, new T.CylinderGeometry(0.441, 0.441, 0.14, 12), white, 0, 0.423, 0)
    part(m, new T.CylinderGeometry(0.057, 0.057, 1.08, 8), dark, 0, 1, 0)
    part(m, new T.SphereGeometry(0.158, 8, 5), amber, 0, 1.5, 0)
    m.position.set(site.x, 0, site.z)
    return m
  })
  const catchFish = fishModel()
  scene.add(catchFish, new T.HemisphereLight(0xfff5ce, 0x416ebf, 2.2))
  const schools = Array.from({ length: 6 }, (_, i) => {
    const fish = fishModel()
    fish.scale.setScalar(0.61 + i * 0.04)
    scene.add(fish)
    return fish
  })
  const start = new V(),
    target = new V(),
    end = new V()
  let when = 0,
    bite = 0,
    caught = -10
  function act(toast) {
    const t = state.time
    if (state.fishing) {
      if (state.fishing === 'bite') {
        const { name, kg, value } = landFish(state)
        toast(name + '　' + kg + ' kg　金币 +' + value)
        audio.splash()
        caught = t
      } else toast('鱼还没有咬钩，已收竿')
      state.fishing = null
    } else {
      if (Math.abs(state.speed) > 1.1) {
        toast('已减速停船，停稳后再抛竿')
        state.speed = 0
        return
      }
      const a = state.yaw,
        offset = fleet[state.tier].length * 0.536
      for (const s of [1, -1]) {
        target.set(
          state.x + 5.25 * s * Math.cos(a) + offset * Math.sin(a),
          0,
          state.z - 5.25 * s * Math.sin(a) + offset * Math.cos(a),
        )
        if (world.shore.distance(target.x, target.z) > 1) break
      }
      if (world.shore.distance(target.x, target.z) <= 1) {
        toast('离礁石太近，请驶向开阔水面')
        return
      }
      state.fishing = 'cast'
      state.speed = 0
      when = t
      bite = t + 2.2 + Math.random() * 2.15
      caught = -10
    }
  }
  function step(toast) {
    const t = state.time
    if (state.fishing && t >= bite && state.fishing !== 'bite') {
      state.fishing = 'bite'
      audio.splash()
    }
    if (state.fishing && t > bite + 2.22 + stats(state).biteExtra) {
      state.fishing = null
      toast('鱼脱钩了，再试一次吧')
    }
    for (const m of markers) {
      m.position.y = height(m.position.x, m.position.z)
      m.rotation.z = 0.16 * Math.sin(1.54 * t + m.position.x)
    }
    const leap = t - caught
    catchFish.visible = leap >= 0 && leap < 1.12
    bobber.visible = line.visible = Boolean(state.fishing)
    if (state.fishing || catchFish.visible) {
      boat.updateMatrixWorld()
      const ship = fleet[state.tier]
      if (state.tier) start.set(ship.beam / 2 + 0.7, ship.deck + 1.6, ship.length * 0.38)
      else start.set(1.587, 2.8, 2.115)
      start.applyMatrix4(boat.matrixWorld)
      target.y =
        height(target.x, target.z) + 0.06 + (state.fishing === 'bite' ? 0.18 * Math.sin(t * 20) : 0)
      const prog = Math.min(1, (t - when) * 1.54)
      end.lerpVectors(start, target, prog)
      end.y += 4.4 * prog * (1 - prog)
      bobber.position.copy(end)
      const a = line.geometry.attributes.position
      for (let i = 0; i < a.count; i++) {
        const k = i / (a.count - 1)
        a.setXYZ(
          i,
          T.MathUtils.lerp(start.x, end.x, k),
          T.MathUtils.lerp(start.y, end.y + 0.33, k) - 0.95 * k * (1 - k),
          T.MathUtils.lerp(start.z, end.z, k),
        )
      }
      a.needsUpdate = true
      if (catchFish.visible) {
        const u = leap / 1.12
        catchFish.position.lerpVectors(target, boat.position, u)
        catchFish.position.y += Math.sin(Math.PI * u) * 3.45 + u
        catchFish.rotation.set(u * 5, 1.57, t * 5)
      }
    }
    const visible = state.fishing || catchFish.visible
    rings.forEach((mesh, i) => {
      mesh.visible = visible
      if (!visible) return
      const f = (t * (state.fishing === 'bite' ? 1.82 : 0.56) + i / 3) % 1
      mesh.scale.setScalar(0.31 + f * 1.31)
      mesh.material.opacity = 1 - f
      mesh.position.copy(end)
      mesh.position.y += 0.006
    })
    schools.forEach((fish, i) => {
      const angle = t * 0.7 + i * 0.22
      const x = 8 + Math.cos(angle) * 3.47 + i * 0.38,
        z = 1.87 + Math.sin(angle) * 2.17 - i * 0.36
      const k = (t + i * 0.38) % 8
      fish.visible = k < 1.15
      if (fish.visible) {
        fish.position.set(x, height(x, z) - 0.27 + Math.sin((k * Math.PI) / 1.15) * 0.98, z)
        fish.rotation.set(0.94 * Math.cos((k * Math.PI) / 1.15), Math.PI - angle, 0, 'YXZ')
      }
    })
  }
  return {
    act,
    step,
    reset() {
      caught = -10
    },
  }
}
