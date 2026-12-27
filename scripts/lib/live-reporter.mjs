/** Notes the test files vitest has started and not ended, for a run that dies in the middle (scripts/lib/memory-scope.mjs, T-P6-444). */
import path from "node:path"
import { noteLive } from "./memory-scope.mjs"

export default class LiveReporter {
  #notes = new Map()
  onTestModuleQueued(module) {
    this.#notes.set(module.moduleId, noteLive(path.relative(process.cwd(), module.moduleId)))
  }
  onTestModuleEnd(module) {
    this.#notes.get(module.moduleId)?.()
    this.#notes.delete(module.moduleId)
  }
  onTestRunEnd() {
    for (const end of this.#notes.values()) end()
  }
}
