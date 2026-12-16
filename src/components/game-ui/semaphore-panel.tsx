import type { SemaphoreCommand, SignalState, SwitchDirection } from '#/game'
import type { GestureIntent, GestureSource } from '#/modules/control'
import { useI18n } from '#/modules/i18n'

export interface SemaphorePanelProps {
  readonly switchDirection: SwitchDirection
  readonly signalState: SignalState
  readonly gestureSource: GestureSource
  readonly voiceEnabled: boolean
  readonly onCommand: (command: SemaphoreCommand) => void
  readonly onRestart: () => void
}

const COMMAND_ITEMS: ReadonlyArray<{
  readonly cmd: SemaphoreCommand
  readonly gesture: GestureIntent
  readonly icon: string
  readonly iconClass: string
}> = [
  {
    cmd: 'LEFT',
    gesture: 'turn_left',
    icon: '↖',
    iconClass: 'bg-sky-200 text-sky-700',
  },
  {
    cmd: 'RIGHT',
    gesture: 'turn_right',
    icon: '↗',
    iconClass: 'bg-amber-200 text-amber-700',
  },
  {
    cmd: 'STOP',
    gesture: 'stop',
    icon: '▼',
    iconClass: 'bg-red-200 text-red-700',
  },
  {
    cmd: 'GO',
    gesture: 'start',
    icon: '▲',
    iconClass: 'bg-emerald-200 text-emerald-700',
  },
]

function isCommandActive(
  cmd: SemaphoreCommand,
  switchDirection: SwitchDirection,
  signalState: SignalState,
): boolean {
  switch (cmd) {
    case 'LEFT':
      return switchDirection === 'LEFT'
    case 'RIGHT':
      return switchDirection === 'RIGHT'
    case 'STOP':
      return signalState === 'STOP'
    case 'GO':
      return signalState === 'GO'
  }
}

/**
 * Bottom-left semaphore command cheat-sheet & manual click controls
 * (clickable only in Keyboard-only mode; read-only status indicators otherwise).
 */
export function SemaphorePanel({
  switchDirection,
  signalState,
  gestureSource,
  voiceEnabled,
  onCommand,
  onRestart,
}: SemaphorePanelProps) {
  const { messages } = useI18n()
  const manualClickAllowed = gestureSource === 'keyboard' && !voiceEnabled

  return (
    <aside className="pixel-card fixed bottom-4 left-4 z-10 hidden w-64 p-3.5 md:block">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <h2 className="font-pixel-head text-[9px] tracking-wider text-slate-500 uppercase">
          {messages.hud.semaphorePanelTitle}
        </h2>
        {!manualClickAllowed ? (
          <span className="text-[9px] font-bold text-slate-400 uppercase">
            {gestureSource === 'pose'
              ? messages.hud.modePoseBadge
              : messages.hud.modeHoldVoiceBadge}
          </span>
        ) : null}
      </div>

      <ul className="flex flex-col gap-1.5">
        {COMMAND_ITEMS.map((item) => {
          const copy = messages.commands[item.gesture]
          const active = isCommandActive(item.cmd, switchDirection, signalState)

          return (
            <li key={item.cmd}>
              <button
                type="button"
                disabled={!manualClickAllowed}
                onClick={() => onCommand(item.cmd)}
                className={`pixel-chip flex w-full items-center gap-2.5 px-2 py-1.5 text-left transition-transform disabled:cursor-default disabled:opacity-80 ${
                  manualClickAllowed
                    ? 'cursor-pointer active:translate-x-0.5 active:translate-y-0.5'
                    : ''
                } ${
                  active
                    ? 'bg-sky-100 text-slate-900'
                    : 'bg-slate-100 text-slate-900 hover:bg-slate-200'
                }`}
              >
                <span
                  className={`grid h-6 w-6 shrink-0 place-items-center text-xs font-bold ${item.iconClass}`}
                >
                  {item.icon}
                </span>
                <span className="min-w-0">
                  <strong className="block text-[11px] leading-tight font-bold">
                    {copy.shortTitle}
                  </strong>
                  <small className="block text-[10px] text-slate-500">
                    {copy.gestureHint}
                  </small>
                </span>
              </button>
            </li>
          )
        })}
      </ul>

      <div className="mt-2.5 flex gap-1.5">
        <button
          type="button"
          onClick={onRestart}
          className="pixel-chip cursor-pointer bg-slate-100 px-3 py-1.5 text-[11px] font-bold text-slate-900 hover:bg-slate-200 active:translate-x-0.5 active:translate-y-0.5"
        >
          {messages.hud.restartButton}
        </button>
      </div>
    </aside>
  )
}
