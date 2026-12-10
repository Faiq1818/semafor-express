type AudioWindow = {
  AudioContext?: typeof AudioContext
  webkitAudioContext?: typeof AudioContext
}

/**
 * Zero-asset procedural Web Audio API sound synthesizer for tactile game feel.
 */
export class SoundFX {
  private ctx: AudioContext | null = null
  private muted = false

  private _ensure(): AudioContext | null {
    if (this.muted) return null
    if (!this.ctx) {
      const win = window as unknown as AudioWindow
      const AudioCtx = win.AudioContext ?? win.webkitAudioContext
      if (!AudioCtx) return null
      this.ctx = new AudioCtx()
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined)
    }
    return this.ctx
  }

  setMuted(muted: boolean): void {
    this.muted = muted
  }

  playSwitch(): void {
    const ctx = this._ensure()
    if (!ctx) return
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(240, now)
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.06)
    gain.gain.setValueAtTime(0.16, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08)
    osc.connect(gain).connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.09)
  }

  playStop(): void {
    const ctx = this._ensure()
    if (!ctx) return
    const now = ctx.currentTime
    const bufSize = Math.floor(ctx.sampleRate * 0.18)
    const buffer = ctx.createBuffer(1, bufSize, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < bufSize; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufSize)
    }
    const noise = ctx.createBufferSource()
    noise.buffer = buffer

    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.setValueAtTime(1600, now)

    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.14, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18)
    noise.connect(filter).connect(gain).connect(ctx.destination)
    noise.start(now)
  }

  playGo(): void {
    const ctx = this._ensure()
    if (!ctx) return
    const now = ctx.currentTime
    for (const freq of [523.25, 659.25]) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, now)
      gain.gain.setValueAtTime(0.09, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22)
      osc.connect(gain).connect(ctx.destination)
      osc.start(now)
      osc.stop(now + 0.23)
    }
  }

  playCrossingBell(): void {
    const ctx = this._ensure()
    if (!ctx) return
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(1180, now)
    gain.gain.setValueAtTime(0.07, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16)
    osc.connect(gain).connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.17)
  }

  playDeliver(combo = 1, matched = true): void {
    const ctx = this._ensure()
    if (!ctx) return
    const now = ctx.currentTime
    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5]
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    if (matched) {
      osc.type = 'triangle'
      const base = scale[Math.min(scale.length - 1, Math.max(0, combo - 1))]
      osc.frequency.setValueAtTime(base, now)
      osc.frequency.setValueAtTime(base * 1.25, now + 0.07)
      gain.gain.setValueAtTime(0.14, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24)
    } else {
      osc.type = 'sawtooth'
      osc.frequency.setValueAtTime(220, now)
      osc.frequency.linearRampToValueAtTime(160, now + 0.18)
      gain.gain.setValueAtTime(0.08, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2)
    }
    osc.connect(gain).connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.25)
  }

  playCloseCall(): void {
    const ctx = this._ensure()
    if (!ctx) return
    const now = ctx.currentTime
    const notes = [659.25, 880.0, 1174.66]
    notes.forEach((f, idx) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(f, now + idx * 0.055)
      gain.gain.setValueAtTime(0.12, now + idx * 0.055)
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.16)
      osc.connect(gain).connect(ctx.destination)
      osc.start(now + idx * 0.055)
      osc.stop(now + idx * 0.055 + 0.18)
    })
  }

  playCrash(): void {
    const ctx = this._ensure()
    if (!ctx) return
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sawtooth'
    osc.frequency.setValueAtTime(140, now)
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.35)
    gain.gain.setValueAtTime(0.24, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38)
    osc.connect(gain).connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.4)
  }
}
