import type { Point2D } from './types'

interface PixelParticle {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  grow: number
  life: number
  maxLife: number
  color: string
}

interface FloatingPopup {
  x: number
  y: number
  text: string
  color: string
  scale: number
  life: number
  maxLife: number
}

/**
 * High-density pixel-art 2D particle system (2px virtual pixel grid),
 * pixel popups, and snapped screen shake.
 */
export class ParticlesFX {
  particles: PixelParticle[] = []
  popups: FloatingPopup[] = []
  shakeTrauma = 0

  reset(): void {
    this.particles = []
    this.popups = []
    this.shakeTrauma = 0
  }

  addShake(amount: number): void {
    this.shakeTrauma = Math.min(1.0, this.shakeTrauma + amount)
  }

  getShakeOffset(): Point2D {
    if (this.shakeTrauma <= 0.005) return { x: 0, y: 0 }
    const mag = this.shakeTrauma * this.shakeTrauma * 14
    const step = 2
    return {
      x: Math.round(((Math.random() * 2 - 1) * mag) / step) * step,
      y: Math.round(((Math.random() * 2 - 1) * mag) / step) * step,
    }
  }

  spawnSteam(x: number, y: number, intense = false): void {
    this.particles.push({
      x: x + (Math.random() - 0.5) * 8,
      y: y + (Math.random() - 0.5) * 8,
      vx: (Math.random() - 0.5) * (intense ? 32 : 14),
      vy: -18 - Math.random() * (intense ? 24 : 12),
      size: intense ? 8 : 5,
      grow: 10,
      life: 0,
      maxLife: intense ? 0.55 : 0.44,
      color: intense ? '#fffbeb' : '#e7ded0',
    })
  }

  spawnBurst(
    x: number,
    y: number,
    color: string,
    count = 14,
    speed = 130,
  ): void {
    for (let i = 0; i < count; i += 1) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4
      const sp = speed * (0.4 + Math.random() * 0.7)
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        size: 4 + Math.random() * 5,
        grow: -5,
        life: 0,
        maxLife: 0.42 + Math.random() * 0.22,
        color,
      })
    }
  }

  spawnCrash(x: number, y: number): void {
    this.addShake(0.95)
    this.spawnBurst(x, y, '#ef4444', 18, 195)
    this.spawnBurst(x, y, '#facc15', 14, 155)
    this.spawnBurst(x, y, '#57534e', 14, 105)
  }

  spawnPopup(
    x: number,
    y: number,
    text: string,
    color = '#ffffff',
    scale = 1.0,
  ): void {
    this.popups.push({
      x,
      y,
      text,
      color,
      scale,
      life: 0,
      maxLife: 1.15,
    })
  }

  update(dt: number): void {
    this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.3)

    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i]
      p.life += dt
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1)
        continue
      }
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.vx *= 0.94
      p.vy *= 0.94
      p.size = Math.max(2, p.size + p.grow * dt)
    }

    for (let i = this.popups.length - 1; i >= 0; i -= 1) {
      const pop = this.popups[i]
      pop.life += dt
      if (pop.life >= pop.maxLife) {
        this.popups.splice(i, 1)
        continue
      }
      pop.y -= 36 * dt
    }
  }

  /** Drawn into the 600x380 pixel buffer (2px grid). */
  drawParticles(ctx: CanvasRenderingContext2D): void {
    ctx.save()
    for (const p of this.particles) {
      const ratio = 1 - p.life / p.maxLife
      ctx.globalAlpha = ratio > 0.66 ? 1 : ratio > 0.33 ? 0.68 : 0.36
      ctx.fillStyle = p.color
      const s = Math.max(2, Math.round(p.size / 2) * 2)
      const px = Math.round((p.x - s * 0.5) / 2) * 2
      const py = Math.round((p.y - s * 0.5) / 2) * 2
      ctx.fillRect(px, py, s, s)
    }
    ctx.restore()
  }

  /** Drawn on display pass for razor-sharp pixel-font legibility. */
  drawPopups(ctx: CanvasRenderingContext2D): void {
    ctx.save()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (const pop of this.popups) {
      const t = pop.life / pop.maxLife
      const alpha = t < 0.7 ? 1 : Math.max(0, (1 - t) / 0.3)
      const size = Math.round(13 * pop.scale)
      ctx.globalAlpha = alpha
      ctx.font = `${size}px "Press Start 2P", monospace`
      const rx = Math.round(pop.x)
      const ry = Math.round(pop.y)
      ctx.fillStyle = '#1c120c'
      ctx.fillText(pop.text, rx + 3, ry + 3)
      ctx.fillStyle = pop.color
      ctx.fillText(pop.text, rx, ry)
    }
    ctx.restore()
  }

  draw(ctx: CanvasRenderingContext2D): void {
    this.drawParticles(ctx)
    this.drawPopups(ctx)
  }
}
