import { getPyodide } from '../runtime'

interface HelloModule {
  hello: (name?: string) => string
  destroy: () => void
}

export const helloHandler = {
  async greet(name?: string): Promise<string> {
    const pyodide = await getPyodide()
    const mod = pyodide.pyimport('hello') as HelloModule

    try {
      return name !== undefined ? mod.hello(name) : mod.hello()
    } finally {
      mod.destroy()
    }
  },
}
