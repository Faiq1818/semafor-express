import * as Comlink from 'comlink'
import { version } from 'pyodide'
import { helloHandler } from './handlers/hello'
import { getPyodide } from './runtime'

const api = {
  version,
  async init(): Promise<void> {
    await getPyodide()
  },
  hello: helloHandler,
}

export type PyodideWorkerApi = typeof api

Comlink.expose(api)
