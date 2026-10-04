/**
 * Vitest reporter for the known-failures ratchet (T-TRK-02, finding F1).
 *
 * The JSON reporter records an error thrown by a suite- or file-level hook
 * (`afterAll`, `beforeAll`) nowhere in its report when some test of the same
 * file also fails: the file `message` stays empty and the hook error appears
 * only in the default reporter's text. The ratchet therefore cannot judge from the
 * JSON report alone. This reporter writes every error the JSON reporter drops
 * to the file named by `TSL_VITEST_ERRORS_FILE`:
 *
 *   { "errors": [ { "where": "<file> > <suite titles>" | "unhandled", "message": "..." } ] }
 *
 * Sources: `TestModule.errors()` and `TestSuite.errors()` (collection and
 * hook errors of every module and nested suite) and the run's unhandled errors.
 * Errors of individual tests are NOT recorded here: the JSON report carries them
 * and the ratchet matches those by test id. Any entry written here is a
 * violation, never listable.
 *
 * The file is written even when empty, so a missing file means "the reporter did
 * not run" and the ratchet fails closed.
 */
import { mkdirSync, writeFileSync } from "node:fs"
import path from "node:path"

const messageOf = (error) => String(error?.stack ?? error?.message ?? error).slice(0, 800)

export default class RatchetErrorReporter {
  onInit(vitest) {
    this.root = vitest.config?.root ?? process.cwd()
  }

  onTestRunEnd(testModules, unhandledErrors) {
    const root = this.root ?? process.cwd()
    const errors = []
    for (const module of testModules) {
      const file = path.relative(root, module.moduleId).split(path.sep).join("/")
      for (const error of module.errors()) errors.push({ where: file, message: messageOf(error) })
      for (const suite of module.children.allSuites()) {
        for (const error of suite.errors()) errors.push({ where: `${file} > ${suite.fullName}`, message: messageOf(error) })
      }
    }
    for (const error of unhandledErrors) errors.push({ where: "unhandled", message: messageOf(error) })
    const target = process.env.TSL_VITEST_ERRORS_FILE
    if (target === undefined || target === "") return
    mkdirSync(path.dirname(target), { recursive: true })
    writeFileSync(target, JSON.stringify({ errors }, null, 2))
  }
}
