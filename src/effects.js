import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { wrecks, fleet } from './voyage'
import * as T from 'three'
import { randomStream } from './fields'

const V = T.Vector3,
  rand = randomStream(3712)
const range = (a, b) => a + rand() * (b - a)
const flat = (color, options = {}) => new T.MeshBasicMaterial({ color, side: T.DoubleSide, ...options })
function glow(color, size) {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d'),
    g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [k, a] of [
    [0, 1],
    [0.1, 0.71],
    [0.28, 0.25],
    [0.7, 0.045],
    [1, 0],
  ])
    g.addColorStop(k, 'rgba(255,255,255,' + a + ')')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  const s = new T.Sprite(
    new T.SpriteMaterial({
      map: new T.CanvasTexture(c),
      color,
      blending: T.AdditiveBlending,
      depthWrite: false,
    }),
  )
  s.scale.setScalar(size)
  return s
}

function birdColony(scene) {
  const flock = new T.Group()
  scene.add(flock)
  const birds = []
  const ivory = flat(0xfff4dc),
    tips = flat(0x233b52)
  const body = new T.SphereGeometry(1, 7, 5)
  const wing = new T.BufferGeometry()
  wing.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [
        0, 0, -0.12, 0.53, 0.19, -0.16, 0.55, 0.15, 0.04, 0, 0, -0.12, 0.55, 0.15, 0.04, 0, 0, 0.146,
        0.53, 0.19, -0.16, 0.55, 0.15, 0.04, 0.956, 0.152, 0.025, 0.55, 0.15, 0.04, 0.956, 0.152, 0.025,
        0.92, 0.116, 0.142, 0.956, 0.152, 0.025, 0.92, 0.116, 0.142, 1.23, 0.065, 0.25,
      ],
      3,
    ),
  )
  wing.addGroup(0, 12, 0)
  wing.addGroup(12, 3, 1)
  for (let i = 0; i < 12; i++) {
    const group = new T.Group()
    const hull = new T.Mesh(body, ivory)
    hull.scale.set(0.079, 0.084, 0.316)
    group.add(hull)
    const wings = [-1, 1].map((s) => {
      const mesh = new T.Mesh(wing, [ivory, tips])
      group.add(mesh)
      mesh.scale.x = s
      return mesh
    })
    group.scale.setScalar(range(0.6, 1.1))
    flock.add(group)
    birds.push({ group, wings })
  }
  return ({ time: t }, f) => {
    flock.visible = f < 0.82
    birds.forEach(({ group, wings }, i) => {
      const a = t * (0.154 + i * 0.004) + i * 2.4
      const x = i < 4 ? -4 : -24,
        z = i < 4 ? -23 : -52
      group.position.set(
        x + Math.cos(a) * (14 + i),
        9 + i * 0.67 + Math.sin(t * 0.57 + i * 3) * 1.16,
        z + Math.sin(a) * 13,
      )
      group.rotation.set(0, Math.PI - a, 0.26 * Math.sin(a))
      for (const w of wings)
        w.rotation.z =
          w.scale.x * (0.17 + Math.sin(t * 5.8 + i * 5) * (0.22 + 0.247 * Math.sin(t * 1.22 + i)))
    })
  }
}

function makeWeather(world) {
  const { scene, camera, u } = world
  const rainPos = []
  for (let i = 0; i < 4600; i++) {
    const x = range(-19, 19),
      y = range(0, 25),
      z = range(-23, 13)
    rainPos.push(x, y, z, x - 0.128, y + 0.567, z)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(rainPos, 3))
  const rain = new T.LineSegments(
    geo,
    new T.ShaderMaterial({
      uniforms: u,
      transparent: true,
      depthWrite: false,
      vertexShader: `
      uniform float time; varying float alpha;
      void main(){
        float shift=float(gl_VertexID%2);
        vec3 p=position-vec3(-.128,.567,0.)*shift;
        p=mod(p+vec3(time*6.,-time*26.5,0.)+vec3(19.,0.,30.),vec3(38.,25.,60.))-vec3(19.,0.,30.);
        p+=vec3(-.128,.567,0.)*shift;
        p.y+=max(0.,cameraPosition.y-8.);
        p.xz+=cameraPosition.xz;
        vec4 v=viewMatrix*vec4(p,1.);
        alpha=(.32-.22*shift)*smoothstep(1.5,5.,-v.z)*(1.-smoothstep(12.,24.,-v.z));
        gl_Position=projectionMatrix*v;
      }`,
      fragmentShader: `varying float alpha;uniform float storm;
      void main(){gl_FragColor=vec4(.72,.87,1.,alpha*storm*storm);}`,
    }),
  )
  rain.frustumCulled = false
  scene.add(rain)
  const bolt = new T.Group()
  scene.add(bolt)
  const core = flat(0xf2f9ff, { transparent: true, depthWrite: false })
  const halo = flat(0x7898ff, { transparent: true, depthWrite: false, blending: T.AdditiveBlending })
  const light = glow(0x879bff, 52)
  bolt.add(light)
  let life = 0,
    delay = 0
  function strike(state) {
    const a = state.orbit + state.yaw + range(-0.31, 0.31),
      r = range(52, 86)
    bolt.position.set(state.x - Math.sin(a) * r, 0, state.z - Math.cos(a) * r)
    bolt.rotation.y = a
    for (const mesh of bolt.children.slice(1)) {
      mesh.geometry.dispose()
      bolt.remove(mesh)
    }
    const lines = []
    function split(x, y, X, Y, w, depth) {
      if (depth <= 0) {
        lines.push([x, y, X, Y, w])
        return
      }
      const u = (x + X) * 0.5 + range(-0.23, 0.23) * Math.abs(y - Y),
        v = (y + Y) * 0.5 + range(-0.11, 0.11) * Math.abs(y - Y)
      split(x, y, u, v, w, depth - 1)
      split(u, v, X, Y, w, depth - 1)
      if (depth > 2 && rand() < 0.48)
        split(u, v, u + range(-1, 1) * (y - Y), v - (y - Y) * 0.67, w * 0.48, depth - 2)
    }
    split(5, 42, 0, 0, 0.104, 7)
    for (const f of [1, 5]) {
      const points = []
      for (const [x, y, X, Y, k] of lines) {
        const w = k * f
        points.push(x - w, y, 0, x + w, y, 0, X - w, Y, 0, X - w, Y, 0, x + w, y, 0, X + w, Y, 0)
      }
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
      bolt.add(new T.Mesh(g, f === 1 ? core : halo))
    }
    light.position.set(1, 21, 0)
    life = 0.49
    delay = range(3.6, 7)
  }
  return (state, dt, thunder) => {
    const f = u.storm.value
    rain.visible = f > 0.05
    if (f > 0.64) {
      delay -= dt
      if (delay <= 0) {
        strike(state)
        thunder()
      }
    } else delay = 0.08
    life = Math.max(0, life - dt)
    bolt.visible = life > 0
    const pulse = life > 0.38 || (life < 0.29 && life > 0.2) ? 1 : 0.28
    u.flash.value = life * pulse
    core.opacity = Math.min(1, life * 5) * (0.55 + pulse * 0.45)
    light.material.opacity = life * 2 * pulse
    halo.opacity = life * 0.55 * pulse
  }
}

function foamSystem(world) {
  const { scene, height, u } = world
  const count = 2800,
    pos = new T.BufferAttribute(new Float32Array(count * 3), 3)
  const prop = new T.BufferAttribute(new Float32Array(count * 2), 2)
  const g = new T.BufferGeometry()
  g.setAttribute('position', pos)
  g.setAttribute('prop', prop)
  const mat = new T.ShaderMaterial({
    uniforms: u,
    depthWrite: false,
    transparent: true,
    vertexShader: `attribute vec2 prop;varying float opacity;
      void main(){
        opacity=prop.y;
        vec4 p=modelViewMatrix*vec4(position,1.);
        gl_PointSize=clamp(prop.x*960./-p.z,1.,60.);
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader: `varying float opacity;uniform float storm;
      void main(){
        float r=length(gl_PointCoord-.5);
        gl_FragColor=vec4(mix(vec3(.93,1.,1.),vec3(.68,.87,1.),storm),opacity*(1.-smoothstep(.24,.5,r)));
      }`,
  })
  const pts = new T.Points(g, mat)
  pts.frustumCulled = false
  scene.add(pts)
  const particles = Array.from({ length: count }, () => ({ age: 10, duration: 0 }))
  let slot = 0,
    emit = 0
  function add(x, z, y, vx, vz, vy, r, duration, spray) {
    Object.assign(particles[slot], { x, z, y, vx, vz, vy, r, duration, age: 0, spray })
    slot = (slot + 1) % count
  }
  return (state, dt) => {
    const bow = u.bow.value,
      wind = u.storm.value,
      rate = u.throttle.value,
      surge = u.surge.value
    const front = u.front.value,
      dir = u.waveDir.value
    emit += dt * (35 + rate * 358 + wind * 120 + surge * 2200)
    for (; emit >= 1; emit--) {
      const s = rand() < 0.5 ? 1 : -1
      if (surge > 0 && rand() < 0.81 * surge) {
        const d = front + range(-1.7, 1.8),
          w = range(-56, 56) - state.x * dir.y + state.z * dir.x
        const x = d * dir.x - w * dir.y,
          z = d * dir.y + w * dir.x
        add(
          x,
          z,
          height(x, z) + 0.04,
          dir.x * 8 + s,
          dir.y * 8 + s,
          range(0.2, 6),
          range(0.025, 0.54),
          range(0.31, 1.25),
          true,
        )
      } else {
        const along = range(-2.32, 1.77) * u.sizeXZ.value.y,
          r = range(0.97, 1.24) * s * u.sizeXZ.value.x
        const x = state.x + along * bow.x - r * bow.y,
          z = state.z + along * bow.y + r * bow.x
        const speed = range(0.3, 1.8) * (rate + wind * 0.63 + 0.21),
          spray = rand() < 0.38
        add(
          x,
          z,
          height(x, z),
          -s * bow.y * speed - bow.x * rate * 1.9,
          s * bow.x * speed - bow.y * rate * 1.9,
          range(0.8, 3.2) * (rate + wind * 0.59 + 0.27),
          spray ? range(0.014, 0.082) : range(0.04, 0.195),
          range(0.47, 1.61),
          spray,
        )
      }
    }
    for (let i = 0; i < count; i++) {
      const p = particles[i]
      if (p.age >= p.duration) {
        prop.setY(i, 0)
        continue
      }
      p.age += dt
      const t = p.age,
        f = t / p.duration
      const x = p.x + p.vx * t,
        z = p.z + p.vz * t
      pos.setXYZ(i, x, p.spray ? p.y + p.vy * t - 4.85 * t * t : height(x, z) + 0.038, z)
      prop.setXY(i, p.r * (1 + f * 0.51), Math.max(0, (1 - f) * 0.89))
    }
    prop.needsUpdate = pos.needsUpdate = true
  }
}

function beacons(world) {
  const { scene, u } = world
  const light = glow(0xffb444, 9)
  light.position.set(-31, 19.4, -61)
  scene.add(light)
  const beam = new T.Mesh(
    new T.ConeGeometry(5, 61, 32, 1, true).translate(0, -30.5, 0).rotateZ(Math.PI / 2),
    new T.ShaderMaterial({
      uniforms: u,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      vertexShader: `varying float f; void main(){f=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying float f;uniform float storm,dusk,night;void main(){gl_FragColor=vec4(1.,.81,.4,pow(f,1.6)*(.03+.24*max(night,max(dusk,storm))));}`,
    }),
  )
  beam.position.copy(light.position)
  scene.add(beam)
  const lamp = glow(0xff9750, 2.3)
  lamp.position.set(0, 2.03, 1.1)
  world.boat.add(lamp)
  return (state) => {
    const night = Math.max(u.storm.value, u.dusk.value, u.night.value)
    lamp.position.set(0, 2.03 + state.tier * 0.37, state.tier ? 0.5 : 1.1)
    lamp.scale.setScalar(fleet[state.tier].beam)
    lamp.material.opacity = night * 0.51
    light.material.opacity = 0.44 + night
    beam.rotation.y = -state.time * 0.61
  }
}

function flurries({ scene, u }) {
  const random = randomStream(941)
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(Array.from({ length: 3 * 2400 }, random), 3))
  const flakes = new T.Points(
    g,
    new T.ShaderMaterial({
      uniforms: u,
      transparent: true,
      depthWrite: false,
      vertexShader: `
    uniform float time,storm;
    uniform vec4 season;
    varying float alpha,angle;
    void main(){
      float winter=season.w;
      float t=time*(.62+position.x*.75);
      angle=t*2.+position.y*52.;
      vec3 p=position*vec3(48.,20.,48.);
      p.x+=t*(1.1+storm*3.)+sin(angle)*.31;
      p.z+=.72*cos(t*1.2);
      p.y-=t*(.77+winter);
      p=mod(p,vec3(48.,20.,48.))-vec3(24.,.7,24.);
      p.xz+=cameraPosition.xz;
      p.y+=max(0.,cameraPosition.y-10.);
      vec4 v=viewMatrix*vec4(p,1.);
      float count=season.x*.087+season.z*.146+winter;
      alpha=smoothstep(.0,.045,count-float(gl_VertexID)/2400.)*smoothstep(1.,5.,-v.z)*(1.-smoothstep(16.,27.,-v.z));
      gl_PointSize=clamp((89.-winter*23.)/max(.1,-v.z),1.,17.);
      gl_Position=projectionMatrix*v;
    }`,
      fragmentShader: `
    varying float alpha,angle;
    uniform vec4 season;
    void main(){
      vec2 p=gl_PointCoord-.5;
      p=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*p;
      p.x*=1.+(1.-season.w)*(1.1+sin(angle)*.8);
      vec3 c=mix(mix(vec3(1.,.81,.807),vec3(1.,.52,.11),season.z),vec3(.94,.987,1.),season.w);
      gl_FragColor=vec4(c,alpha*(1.-smoothstep(.21,.49,length(p)))*.84);
    }`,
    }),
  )
  flakes.frustumCulled = false
  scene.add(flakes)
  return () => (flakes.visible = u.season.value.y < 0.995)
}

function salvageBuoys({ scene, height }) {
  // A single vertex-coloured mesh per case, with an enamel lid and brass clasps.
  function caseMesh(tint) {
    const parts = []
    function plank(x, y, z, w, h, d, color) {
      const box = new T.BoxGeometry(w, h, d).translate(x, y, z)
      const c = new T.Color(color)
      const colors = Array.from({ length: box.attributes.position.count }, () => c.toArray()).flat()
      box.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
      parts.push(box)
    }
    plank(0, 0, 0, 1.29, 0.37, 0.98, 0x173949)
    plank(0, 0.27, 0, 1.16, 0.45, 0.86, 0xbb6228)
    plank(0, 0.55, 0, 1.24, 0.18, 0.96, tint)
    for (const x of [-0.39, 0.39]) plank(x, 0.41, 0, 0.095, 0.5, 0.99, 0xffda7a)
    for (const z of [-0.493, 0.493]) plank(0, 0.44, z, 0.21, 0.19, 0.065, 0xffe8ab)
    const g = mergeGeometries(parts)
    parts.forEach((p) => p.dispose())
    return new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 }))
  }
  const models = [caseMesh(0x28dce8), caseMesh(0xce75ff)]
  const ring = new T.TorusGeometry(0.31, 0.052, 6, 4)
  const cases = wrecks.map((spot) => {
    const group = new T.Group()
    const mesh = models[Number(spot.deep)].clone()
    const tint = spot.deep ? 0xe898ff : 0x79fffa
    const marker = new T.Mesh(ring, flat(tint))
    marker.rotation.z = Math.PI / 4
    const light = glow(tint, 2.35)
    group.add(mesh, marker, light)
    scene.add(group)
    return { group, mesh, marker, light, spot }
  })
  return (s) => {
    for (const { group, mesh, marker, light, spot } of cases) {
      const { id, x, z } = spot
      const distance = Math.hypot(s.x - x, s.z - z)
      group.visible = !s.race && s.time >= s.ready[id] && distance < 115
      if (!group.visible) continue
      const a = s.time * 1.9 + id
      group.position.set(x, height(x, z) + 0.05, z)
      mesh.rotation.set(0.11 * Math.cos(a), id + 0.3, 0.16 * Math.sin(a))
      marker.position.y = light.position.y = 1.35 + 0.135 * Math.sin(a)
      marker.rotation.y = s.time * 1.41 + id
      light.material.opacity = 0.61 + 0.22 * Math.sin(a)
    }
  }
}

export function effects(world) {
  const birds = birdColony(world.scene),
    weather = makeWeather(world),
    spray = foamSystem(world),
    flakes = flurries(world),
    crates = salvageBuoys(world),
    lights = beacons(world)
  return (state, dt, thunder) => {
    birds(state, world.u.storm.value)
    weather(state, dt, thunder)
    spray(state, dt)
    lights(state)
    flakes()
    crates(state)
  }
}
