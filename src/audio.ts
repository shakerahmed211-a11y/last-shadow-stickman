export type Sound = 'swing' | 'block' | 'impact' | 'heavy' | 'parry' | 'jump' | 'dash' | 'clear' | 'warn'
const sounds: Record<Sound, [number, number, number, OscillatorType, number]> = {
  block:[96,50,.11,'triangle',.16], swing:[210,85,.10,'triangle',.10], impact:[150,45,.15,'square',.15], heavy:[105,32,.24,'sawtooth',.17],
  parry:[430,1560,.31,'triangle',.23], jump:[165,440,.13,'sine',.09], dash:[400,66,.14,'triangle',.11],
  clear:[280,840,.52,'sine',.23], warn:[565,330,.14,'triangle',.11],
}
export class Audio {
  muted = false
  private context?: AudioContext

  unlock() {
    if (this.muted || !window.AudioContext) return
    this.context ??= new AudioContext()
    void this.context.resume().catch(() => {})
  }

  play(sound: Sound) {
    const context = this.context
    if (!context || this.muted || context.state !== 'running') return
    const [start, end, duration, wave, volume] = sounds[sound]
    const at = context.currentTime
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    oscillator.type = wave
    oscillator.frequency.setValueAtTime(start, at)
    oscillator.frequency.exponentialRampToValueAtTime(end, at + duration)
    gain.gain.setValueAtTime(.001, at)
    gain.gain.exponentialRampToValueAtTime(volume, at + .008)
    gain.gain.exponentialRampToValueAtTime(.001, at + duration)
    oscillator.connect(gain).connect(context.destination)
    oscillator.start(at)
    oscillator.stop(at + duration)
  }
}
