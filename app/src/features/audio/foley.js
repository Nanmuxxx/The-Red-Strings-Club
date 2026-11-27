// The six fundamentals follow the tuning board in the accepted build.
const strings = [174.61, 207.65, 233.08, 261.63, 311.13, 349.23]

export function playCue(name, index, { context, output, noise, voices, pouring }) {
  const now = context.currentTime

  function strike(source, nodes, delay, attack, duration, level) {
    const amp = context.createGain()
    const start = now + delay
    amp.gain.setValueAtTime(0, start)
    amp.gain.linearRampToValueAtTime(level, start + attack)
    amp.gain.exponentialRampToValueAtTime(0.00002, start + duration)
    let tail = source
    for (const node of [...nodes, amp]) {
      tail.connect(node)
      tail = node
    }
    tail.connect(output)
    voices.add(source)
    if (name === 'pour') pouring.add(source)
    source.onended = () => {
      voices.delete(source)
      pouring.delete(source)
      for (const node of [source, ...nodes, amp]) node.disconnect()
    }
    source.start(start)
    source.stop(start + duration + 0.015)
  }

  function tone(hz, level, duration, delay = 0, endHz = hz, type = 'sine') {
    const osc = context.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(hz, now + delay)
    osc.frequency.exponentialRampToValueAtTime(endHz, now + delay + duration)
    strike(osc, [], delay, 0.003, duration, level)
  }

  function rustle(hz, endHz, level, duration, delay = 0, attack = 0.006, q = 0.8) {
    const source = context.createBufferSource()
    source.buffer = noise
    source.loop = true
    const filter = context.createBiquadFilter()
    filter.type = 'bandpass'
    filter.Q.value = q
    filter.frequency.setValueAtTime(hz, now + delay)
    filter.frequency.exponentialRampToValueAtTime(endHz, now + delay + duration)
    strike(source, [filter], delay, attack, duration, level)
  }

  switch (name) {
    case 'door':
      // Two slightly unequal strikes of a brass tongue.
      for (const [delay, gain] of [[0, 1], [0.14, 0.51]]) {
        tone(826, 0.2 * gain, 0.74, delay)
        tone(2179, 0.055 * gain, 0.34, delay)
        tone(3611, 0.018 * gain, 0.13, delay)
      }
      break
    case 'bottle':
      tone(148, 0.33, 0.105, 0, 78)
      rustle(580, 224, 0.29, 0.088)
      tone(611, 0.047, 0.15, 0.011)
      break
    case 'glass':
      tone(1321, 0.18, 0.61)
      tone(3491, 0.076, 0.29)
      tone(1382, 0.065, 0.48, 0.022)
      break
    case 'pour':
      rustle(560, 1720, 0.47, 0.37, 0, 0.075)
      rustle(910, 2100, 0.18, 0.21, 0.12, 0.06)
      tone(369, 0.073, 0.057, 0.053, 570)
      tone(506, 0.055, 0.061, 0.203, 833)
      break
    case 'ice':
      for (const [delay, hz, gain] of [[0, 1846, 0.13], [0.057, 2423, 0.09], [0.146, 1517, 0.1]]) {
        tone(hz, gain, 0.106, delay)
        rustle(3450, 1820, gain * 1.8, 0.038, delay)
      }
      break
    case 'paper':
      rustle(1150, 3600, 0.39, 0.19, 0, 0.055)
      rustle(2800, 870, 0.35, 0.23, 0.095, 0.045)
      rustle(3100, 1740, 0.29, 0.046, 0.22)
      break
    case 'string': {
      const hz = strings[index]
      tone(hz, 0.24, 0.65, 0, hz, 'triangle')
      tone(hz * 2.004, 0.068, 0.24)
      tone(hz * 3.01, 0.028, 0.14)
      rustle(1640, 910, 0.085, 0.045)
      break
    }
    case 'rain':
      rustle(1250, 590, 0.29, 0.72, 0, 0.19)
      for (const [delay, hz] of [[0.08, 1450], [0.21, 1940], [0.43, 1120]]) {
        tone(hz, 0.053, 0.058, delay, hz * 0.73)
      }
      break
    default:
      return false
  }
  return true
}
