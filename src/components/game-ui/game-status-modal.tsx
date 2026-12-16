import type { GameSnapshot } from '#/game'
import { useI18n } from '#/modules/i18n'

export interface GameStatusModalProps {
  readonly snapshot: GameSnapshot
  readonly onStart: () => void
}

/**
 * Centered start / game-over modal shown whenever the game is not `PLAYING`.
 */
export function GameStatusModal({ snapshot, onStart }: GameStatusModalProps) {
  const { messages } = useI18n()

  if (snapshot.state === 'PLAYING') {
    return null
  }

  const isGameOver = snapshot.state === 'GAME_OVER'

  return (
    <section className="fixed inset-0 z-20 grid place-items-center bg-slate-950/50 p-4">
      <div className="pixel-card w-full max-w-md px-6 py-7 text-center">
        <h2 className="font-pixel-head mb-3.5 text-sm leading-relaxed text-slate-900">
          {isGameOver ? messages.modal.gameOverTitle : messages.appTitle}
        </h2>
        <p className="mb-5 text-xs leading-relaxed text-slate-500">
          {isGameOver
            ? messages.modal.gameOverSummary({
                score: snapshot.score,
                wave: snapshot.wave,
                clearedCount: snapshot.clearedCount,
                maxCombo: snapshot.maxCombo,
              })
            : messages.modal.introBody}
        </p>
        <button
          type="button"
          onClick={onStart}
          className="pixel-chip cursor-pointer bg-slate-900 px-5 py-3 text-xs font-bold text-white hover:bg-slate-800 active:translate-x-0.5 active:translate-y-0.5"
        >
          {isGameOver
            ? messages.modal.playAgainButton
            : messages.modal.startPlayingButton}
        </button>
      </div>
    </section>
  )
}
