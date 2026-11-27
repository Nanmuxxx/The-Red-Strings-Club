// Fixed seed gives the window and the foley pad a repeatable grain.
function grain(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

export function makeTextures(context) {
  const rate = 16000
  const random = grain(0x715a31)
  const noise = context.createBuffer(1, rate, rate)
  const white = noise.getChannelData(0)
  for (let i = 0; i < white.length; i++) white[i] = random() * 2 - 1

  // A diffuse wash behind glass and isolated, short impacts along the sill.
  const rain = context.createBuffer(2, rate * 5, rate)
  for (let side = 0; side < 2; side++) {
    const samples = rain.getChannelData(side)
    let pane = 0
    let distant = 0
    for (let i = 0; i < samples.length; i++) {
      pane += 0.26 * (random() * 2 - 1 - pane)
      distant += 0.018 * (pane - distant)
      const swell = 0.82 + 0.18 * Math.cos(i / samples.length * Math.PI * 2 + side)
      samples[i] = (0.29 * pane + 0.6 * distant) * swell
    }
    for (let drop = 0; drop < 66; drop++) {
      const start = Math.floor(random() * samples.length)
      const pitch = 780 + random() * 1450
      const gain = 0.025 + random() * 0.075
      const decay = 80 + random() * 130
      for (let j = 0; j < 640; j++) {
        const time = j / rate
        const ring = Math.sin(2 * Math.PI * pitch * time)
        samples[(start + j) % samples.length] += gain * ring * Math.exp(-time * decay)
      }
    }
    // Match the endpoints without introducing a silent beat at the join.
    const mismatch = samples[samples.length - 1] - samples[0]
    for (let j = 0; j < 96; j++) samples[j] += mismatch * (1 - j / 96)
  }
  return { noise, rain }
}
