import { useI18n } from '#/modules/i18n'

export interface GameHudProps {
  readonly lives: number
  readonly score: number
  readonly combo: number
  readonly wave: number
}

const MAX_LIVES = [0, 1, 2] as const

function PixelHeart({ filled }: { readonly filled: boolean }) {
  return (
    <svg
      className="pixel-heart-shadow block"
      viewBox="0 0 9 8"
      width="24"
      height="22"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <path
        fill={filled ? '#ef4444' : 'rgba(255, 255, 255, 0.25)'}
        d="M1 0h2v1h1v1h1V1h1V0h2v1h1v3H8v1H7v1H6v1H5v1H4V7H3V6H2V5H1V4H0V1h1V0z"
      />
      {filled ? <rect x="1" y="1" width="1" height="1" fill="#fca5a5" /> : null}
    </svg>
  )
}

function HudStat({
  label,
  value,
  valueClassName = 'text-white',
}: {
  readonly label: string
  readonly value: string | number
  readonly valueClassName?: string
}) {
  return (
    <div className="flex flex-col items-end gap-1">
      <span className="pixel-text-shadow-sm text-[11px] font-bold tracking-wider text-white/80">
        {label}
      </span>
      <strong
        className={`font-pixel-head pixel-text-shadow text-lg leading-none ${valueClassName}`}
      >
        {value}
      </strong>
    </div>
  )
}

/**
 * Top HUD overlay showing remaining lives (pixel hearts) and live score/combo/wave.
 */
export function GameHud({ lives, score, combo, wave }: GameHudProps) {
  const { messages } = useI18n()

  return (
    <header className="pointer-events-none fixed top-4 right-5 left-5 z-10 flex items-start justify-between gap-4 select-none">
      <div
        className="flex items-center gap-2"
        aria-label={messages.aria.lives}
      >
        {MAX_LIVES.map((i) => (
          <PixelHeart key={i} filled={i < lives} />
        ))}
      </div>

      <div className="flex items-start gap-7">
        <HudStat label={messages.hud.score} value={score} />
        <HudStat
          label={messages.hud.combo}
          value={`x${combo}`}
          valueClassName="text-yellow-300"
        />
        <HudStat label={messages.hud.wave} value={wave} />
      </div>
    </header>
  )
}
