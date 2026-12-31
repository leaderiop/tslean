/**
 * Notes the test files vitest has started and not ended, for a run that dies in the middle (scripts/lib/memory-scope.mjs, T-P6-444). In a run that
 * reuses nothing it also marks the records of a file before the file is loaded, and clears them when it was green (run-marks.mjs, T-P6-589).
 */
import path from "node:path"
import { noteLive } from "./memory-scope.mjs"
import { markerIn, MARKS, mixOf } from "./run-marks.mjs"

const LOOK_MS = 1000

export default class LiveReporter {
  #notes = new Map()
  #marker = null
  #vitest = null
  /** Of each file that runs: its name, since when, and whether its process was gone at the last look. */
  #running = new Map()
  #holds = false
  #looking = undefined
  #errors = () => []

  onInit(vitest) {
    this.#vitest = vitest
    this.#errors = () => vitest.state.getUnhandledErrors()
    this.#marker = markerIn(process.cwd())
    if (this.#marker !== null) vitest.provide("netMix", mixOf(process.env[MARKS]))
    // The workers start later: a test that runs vitest itself has nothing to do with these records.
    delete process.env[MARKS]
  }

  // Vitest does not wait for this. In a run with marks the setup file does, for what is answered here (`leftovers-setup.mjs`).
  onTestModuleQueued(module) {
    const file = this.#name(module)
    if (this.#marker?.mustStop()) return this.#hold(file)
    this.#running.set(module.moduleId, { file, since: Date.now(), gone: false })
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
    if (this.#running.delete(module.moduleId)) this.#giveWay()
  }

  /**
   * Asked to give way: the file waits until those that run have ended. Of a file whose process died vitest says nothing before all the others have ended, and the held one is among them.
   * So this looks for the processes itself. The run is red then, and what it has seen does not count.
   */
  #hold(file) {
    this.#marker.holds(file)
    this.#holds = true
    this.#looking ??= setInterval(() => {
      for (const [id, one] of this.#running) {
        // At the second look: the word that a file has ended may still be on its way.
        if (one.gone && this.#running.delete(id)) this.#marker.stray()
        else one.gone = this.#marker.isGone(one.file, one.since)
      }
      this.#giveWay()
    }, LOOK_MS)
    this.#giveWay()
  }

  /** Vitest drops the files that wait for a process. Of a held one it still loads the module, and skips every test and hook. */
  #giveWay() {
    if (this.#running.size > 0 || !this.#holds) return
    this.#holds = false
    clearInterval(this.#looking)
    this.#looking = undefined
    this.#vitest.cancelCurrentRun("keyboard-input")
    // The held ones go on when they see this, and ask vitest for their module over the way by which the word to stop came first.
    setImmediate(() => this.#marker.gaveWay())
  }

  onTestRunEnd() {
    clearInterval(this.#looking)
    this.#lookForErrors()
    for (const end of this.#notes.values()) end()
  }

  #lookForErrors() {
    if (this.#errors().length > 0) this.#marker?.stray()
  }

  #name = (module) => path.relative(process.cwd(), module.moduleId).split(path.sep).join("/")
}
