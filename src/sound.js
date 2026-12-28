// Environmental audio only. All sound sources start with filtered noise.
export function soundscape(renderContext = null) {
  let ac, master, surf, rain, motor, buffer
  const now = () => renderContext?.time ?? ac.currentTime
  function noise(hz, gain, type = 'lowpass', loop = true) {
    const source = ac.createBufferSource(),
      filter = ac.createBiquadFilter(),
      amp = ac.createGain()
    source.buffer = buffer
    source.loop = loop
    filter.type = type
    filter.frequency.value = hz
    amp.gain.value = gain
    source.connect(filter).connect(amp).connect(master)
    source.start()
    return { amp, filter, source }
  }
  function init() {
    ac = renderContext?.ac ?? new AudioContext()
    master = ac.createGain()
    master.gain.value = 0.47
    master.connect(ac.destination)
    buffer = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate)
    const d = buffer.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    surf = noise(550, 0.13)
    rain = noise(3700, 0, 'bandpass')
    motor = noise(71, 0, 'bandpass')
    motor.filter.Q.value = 7
  }
  function enable(on) {
    if (on) {
      if (!ac) init()
      if (!renderContext) ac.resume()
    } else if (ac && !renderContext) ac.suspend()
  }
  function burst(freq, peak, length, delay = 0) {
    if (!ac || (!renderContext && ac.state !== 'running')) return
    const { amp, filter, source } = noise(freq, 0, 'lowpass', true)
    const t = now() + delay
    amp.gain.setValueAtTime(0, t)
    amp.gain.linearRampToValueAtTime(peak, t + 0.046)
    amp.gain.exponentialRampToValueAtTime(0.0001, t + length)
    filter.frequency.setValueAtTime(freq, t)
    filter.frequency.exponentialRampToValueAtTime(freq * 0.27, t + length)
    source.stop(t + length + 0.01)
  }
  function mix(u) {
    if (!ac || (!renderContext && ac.state !== 'running')) return
    const t = now(),
      f = u.storm.value,
      v = u.throttle.value,
      b = u.surge.value
    surf.amp.gain.setTargetAtTime(
      0.093 + 0.04 * Math.sin(t * 1.15) + 0.19 * f + 0.12 * v + 0.27 * b,
      t,
      0.07,
    )
    surf.filter.frequency.setTargetAtTime(530 + 170 * Math.sin(t * 0.87) + v * 630, t, 0.05)
    rain.amp.gain.setTargetAtTime(0.15 * f, t, 0.2)
    motor.amp.gain.setTargetAtTime((0.41 + 0.16 * Math.sin(t * 41)) * v, t, 0.04)
    motor.filter.frequency.setTargetAtTime(63 + 76 * v, t, 0.04)
  }
  return {
    enable,
    mix,
    thunder() {
      burst(146, 2.43, 3.84, 0.287)
      burst(89, 1.73, 3, 0.89)
    },
    splash() {
      burst(2300, 0.46, 0.65)
      burst(600, 0.51, 1.2, 0.08)
    },
  }
}
