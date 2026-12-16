import { useCallback, useEffect, useRef, useState } from 'react'
import { GameEngine2D } from '#/game'
import type {
  GameLabels,
  GameSnapshot,
  LivePoseInput,
  SemaphoreCommand,
} from '#/game'

const INITIAL_SNAPSHOT: GameSnapshot = {
  state: 'IDLE',
  score: 0,
  clearedCount: 0,
  combo: 1,
  maxCombo: 1,
  wave: 1,
  lives: 3,
  switchDirection: 'LEFT',
  signalState: 'GO',
  lastEvent: null,
}

export interface UseGameEngineOptions {
  readonly labels: GameLabels
  readonly onFrameRendered?: (nowMs: number) => void
}

export interface UseGameEngineResult {
  readonly containerRef: React.RefObject<HTMLDivElement | null>
  readonly snapshot: GameSnapshot
  readonly startNewGame: () => void
  readonly applyCommand: (command: SemaphoreCommand) => void
  readonly setLivePose: (input: LivePoseInput) => void
  readonly clearLivePose: () => void
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return (
    target.isContentEditable ||
    target.tagName === 'INPUT' ||
    target.tagName === 'TEXTAREA' ||
    target.tagName === 'SELECT'
  )
}

/**
 * Owns `GameEngine2D` mount/dispose lifecycle, localized canvas labels sync,
 * imperative engine handlers, and the `R` quick-restart shortcut.
 */
export function useGameEngine({
  labels,
  onFrameRendered,
}: UseGameEngineOptions): UseGameEngineResult {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const engineRef = useRef<GameEngine2D | null>(null)
  const labelsRef = useRef<GameLabels>(labels)
  labelsRef.current = labels

  const [snapshot, setSnapshot] = useState<GameSnapshot>(INITIAL_SNAPSHOT)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const engine = new GameEngine2D(container, {
      onStateChange: (next) => {
        setSnapshot(next)
      },
      onFrameRendered,
      labels: labelsRef.current,
    })
    engineRef.current = engine
    engine.startRenderLoop()

    return () => {
      engine.dispose()
      engineRef.current = null
    }
  }, [onFrameRendered])

  useEffect(() => {
    engineRef.current?.setLabels(labels)
  }, [labels])

  const startNewGame = useCallback(() => {
    engineRef.current?.startNewGame()
  }, [])

  const applyCommand = useCallback((command: SemaphoreCommand) => {
    engineRef.current?.applyCommand(command)
  }, [])

  const setLivePose = useCallback((input: LivePoseInput) => {
    engineRef.current?.setLivePose(input)
  }, [])

  const clearLivePose = useCallback(() => {
    engineRef.current?.clearLivePose()
  }, [])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.repeat ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        isEditableTarget(e.target)
      ) {
        return
      }
      if (e.key.toLowerCase() === 'r') {
        startNewGame()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [startNewGame])

  return {
    containerRef,
    snapshot,
    startNewGame,
    applyCommand,
    setLivePose,
    clearLivePose,
  }
}
