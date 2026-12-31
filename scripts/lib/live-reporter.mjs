/**
 * Notes the test files vitest has started and not ended, for a run that dies in the middle (scripts/lib/memory-scope.mjs, T-P6-444). In a run that
 * reuses nothing it also marks the records of a file before the file is loaded, and clears them when it was green (run-marks.mjs, T-P6-589).
 */
import path from "node:path"
import { noteLive } from "./memory-scope.mjs"
import { markerIn, MARKS, mixOf } from "./run-marks.mjs"

export default class LiveReporter {
  #notes = new Map()
  #marker = null
  #errors = () => []

  onInit(vitest) {
    this.#errors = () => vitest.state.getUnhandledErrors()
    this.#marker = markerIn(process.cwd())
    if (this.#marker !== null) vitest.provide("TSL_MIX", mixOf(process.env[MARKS]))
    // The workers start later: a test that runs vitest itself has nothing to do with these records.
    delete process.env[MARKS]
  }

  // Vitest waits for it before it loads the file. When a mark cannot be placed, the file is red.
  onTestModuleQueued(module) {
    const file = this.#name(module)
    this.#marker?.starts(file)
    this.#notes.set(module.moduleId, noteLive(file))
  }

  onTestModuleEnd(module) {
    this.#lookForErrors()
    const counts = { passed: 0, failed: 0, skipped: 0 }
    for (const test of module.children.allTests()) {
      const { state } = test.result()
      counts[state === "passed" || state === "failed" ? state : "skipped"] += 1
    }
    this.#marker?.ends(this.#name(module), { green: module.state() === "passed", counts })
    this.#notes.get(module.moduleId)?.()
    this.#notes.delete(module.moduleId)
  }

  onTestRunEnd() {
    this.#lookForErrors()
    for (const end of this.#notes.values()) end()
  }

  #lookForErrors() {
    if (this.#errors().length > 0) this.#marker?.stray()
  }

  #name = (module) => path.relative(process.cwd(), module.moduleId).split(path.sep).join("/")
}
