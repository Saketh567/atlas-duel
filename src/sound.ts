/** Small sounds made in code, so there are no audio files. */
let audio: AudioContext | undefined
let muted = false
export const setMuted = (m: boolean) => (muted = m)

function tone(freq: number, at: number, length: number, type: OscillatorType = 'sine', volume = 0.08) {
  if (muted) return
  try {
    audio ??= new AudioContext()
    void audio.resume()
    const osc = audio.createOscillator()
    const gain = audio.createGain()
    const t = audio.currentTime + at
    osc.type = type
    osc.frequency.value = freq
    gain.gain.setValueAtTime(volume, t)
    gain.gain.exponentialRampToValueAtTime(0.001, t + length)
    osc.connect(gain).connect(audio.destination)
    osc.start(t)
    osc.stop(t + length)
  } catch { /* no audio on this device */ }
}
const buzz = (ms: number) => { if (!muted) navigator.vibrate?.(ms) }

export const sounds = {
  /** Rises with the chain: each link is a step up a five-note scale. */
  accept(link: number) {
    const f = 330 * 2 ** ([0, 2, 4, 7, 9][link % 5] / 12) * (1 + Math.min(2, Math.floor(link / 5)) * 0.5)
    tone(f, 0, 0.18, 'triangle')
    tone(f * 1.5, 0.08, 0.25, 'triangle')
    buzz(15)
  },
  refuse() { tone(140, 0, 0.2, 'square', 0.05); buzz(60) },
  tick() { tone(900, 0, 0.04, 'sine', 0.04) },
  lose() { tone(220, 0, 0.3, 'sawtooth', 0.05); tone(165, 0.2, 0.45, 'sawtooth', 0.05); buzz(120) },
  win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.11, 0.3, 'triangle')) },
}
