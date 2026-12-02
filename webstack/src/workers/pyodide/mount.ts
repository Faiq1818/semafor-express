import type { PyodideAPI } from 'pyodide'

const PYTHON_ROOT_PREFIX = '../../../../python/'

const pythonSources = import.meta.glob<string>(
  [
    '../../../../python/**/*.py',
    '!../../../../python/.venv/**',
    '!../../../../python/tests/**',
    '!../../../../python/**/__pycache__/**',
  ],
  {
    query: '?raw',
    import: 'default',
    eager: true,
  },
)

interface PySysModule {
  path: {
    count: (value: string) => number
    insert: (index: number, value: string) => void
  }
  destroy: () => void
}

export function mountPythonSources(
  pyodide: PyodideAPI,
  rootDir = '/app',
): void {
  pyodide.FS.mkdirTree(rootDir)

  for (const [sourcePath, content] of Object.entries(pythonSources)) {
    const relativePath = sourcePath.startsWith(PYTHON_ROOT_PREFIX)
      ? sourcePath.slice(PYTHON_ROOT_PREFIX.length)
      : sourcePath.replace(/^.*\/python\//, '')

    const targetPath = `${rootDir}/${relativePath}`
    const lastSlash = targetPath.lastIndexOf('/')
    if (lastSlash > 0) {
      pyodide.FS.mkdirTree(targetPath.slice(0, lastSlash))
    }

    pyodide.FS.writeFile(targetPath, content)
  }

  const sys = pyodide.pyimport('sys') as PySysModule
  try {
    if (sys.path.count(rootDir) === 0) {
      sys.path.insert(0, rootDir)
    }
  } finally {
    sys.destroy()
  }
}
