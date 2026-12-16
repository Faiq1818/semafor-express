import { createFileRoute } from '@tanstack/react-router'
import { BenchmarkPanel } from '#/components/benchmark'
import { ControlDock } from '#/components/control-dock'
import {
  GameHud,
  GameStatusModal,
  SemaphorePanel,
} from '#/components/game-ui'
import { useBenchmark } from '#/hooks/use-benchmark'
import { useGameEngine } from '#/hooks/use-game-engine'
import { useTrainControl } from '#/hooks/use-train-control'
import { useI18n } from '#/modules/i18n'

export const Route = createFileRoute('/')({ component: Home })

function Home() {
  const { messages, voiceLexicon } = useI18n()
  const benchmark = useBenchmark()

  const game = useGameEngine({
    labels: messages.game,
    onFrameRendered: benchmark.onFrameRendered,
  })

  const trainControl = useTrainControl({
    onLivePose: game.setLivePose,
    onCommand: game.applyCommand,
    onCameraStop: game.clearLivePose,
    voiceLexicon,
    poseDelegate: benchmark.poseDelegate,
    telemetry: benchmark.telemetry,
  })

  return (
    <div className="relative h-full w-full overflow-hidden">
      {/* Full-screen 2D Pixel Railway Canvas */}
      <div
        ref={game.containerRef}
        className="fixed inset-0 z-1"
        aria-label={messages.aria.railwayArena}
      />

      <GameHud
        lives={game.snapshot.lives}
        score={game.snapshot.score}
        combo={game.snapshot.combo}
        wave={game.snapshot.wave}
      />

      <SemaphorePanel
        switchDirection={game.snapshot.switchDirection}
        signalState={game.snapshot.signalState}
        gestureSource={trainControl.gestureSource}
        voiceEnabled={trainControl.voiceEnabled}
        onCommand={game.applyCommand}
        onRestart={game.startNewGame}
      />

      {benchmark.collector ? (
        <BenchmarkPanel
          collector={benchmark.collector}
          gestureSource={trainControl.gestureSource}
          gameState={game.snapshot.state}
          poseDelegate={trainControl.snapshot.poseDelegate}
          voiceEnabled={trainControl.voiceEnabled}
          voiceProcessingLocally={trainControl.snapshot.voiceProcessingLocally}
          environment={benchmark.environment}
        />
      ) : null}

      <ControlDock
        videoRef={trainControl.videoRef}
        canvasRef={trainControl.canvasRef}
        snapshot={trainControl.snapshot}
        browserInfo={trainControl.browserInfo}
        gestureSource={trainControl.gestureSource}
        voiceEnabled={trainControl.voiceEnabled}
        micLevel={trainControl.micLevel}
        calibration={trainControl.calibration}
        onGestureSourceChange={(source) => {
          void trainControl.setGestureSource(source)
        }}
        onVoiceEnabledChange={(enabled) => {
          void trainControl.setVoiceEnabled(enabled)
        }}
        onInstallLocalVoicePack={() => {
          void trainControl.installLocalVoicePack()
        }}
        onStartPose={() => {
          void trainControl.startPose()
        }}
        onStopPose={trainControl.stopPose}
        onStartCalibration={() => {
          void trainControl.startCalibration()
        }}
        onSkipCalibrationWord={trainControl.skipCalibrationWord}
        onCancelCalibration={trainControl.cancelCalibration}
        onDismissCalibrationDone={trainControl.dismissCalibrationDone}
        onResetCalibration={trainControl.resetCalibration}
      />

      <GameStatusModal snapshot={game.snapshot} onStart={game.startNewGame} />
    </div>
  )
}
