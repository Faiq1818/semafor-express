import * as Comlink from 'comlink'
import PyodideWorker from './pyodide.worker?worker'
import type { PyodideWorkerApi } from './pyodide.worker'

export interface PyodideClient {
  api: Comlink.Remote<PyodideWorkerApi>
  terminate: () => void
}

export function createPyodideClient(): PyodideClient {
  const worker = new PyodideWorker()
  const api = Comlink.wrap<PyodideWorkerApi>(worker)

  return {
    api,
    terminate() {
      api[Comlink.releaseProxy]()
      worker.terminate()
    },
  }
}
