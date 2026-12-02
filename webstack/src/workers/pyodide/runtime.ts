import * as Comlink from 'comlink'
import { loadPyodide, version } from 'pyodide'
import type { PyodideAPI } from 'pyodide'
import { mountPythonSources } from './mount'

export const PYODIDE_INDEX_URL = `https://cdn.jsdelivr.net/pyodide/v${version}/full/`

let pyodidePromise: Promise<PyodideAPI> | null = null

async function bootPyodide(): Promise<PyodideAPI> {
  const pyodide = await loadPyodide({
    indexURL: PYODIDE_INDEX_URL,
  })

  pyodide.registerComlink(Comlink)
  mountPythonSources(pyodide)

  return pyodide
}

export function getPyodide(): Promise<PyodideAPI> {
  pyodidePromise ??= bootPyodide().catch((error: unknown) => {
    pyodidePromise = null
    throw error
  })

  return pyodidePromise
}
