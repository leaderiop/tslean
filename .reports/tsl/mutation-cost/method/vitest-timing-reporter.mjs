// T-P2-102 measurement method (not a gate): a vitest reporter that writes, per test module, vitest's own phase
// timings (environment, prepare, collect = importing the module and its graph, setup files), the module's
// tests-plus-hooks duration, the import time of the workspace source it pulled in, and every test's duration.
// Output: TSL_PROFILE_OUT/vitest-timing.json. Used through vitest-profile.config.mjs.
import { mkdirSync, writeFileSync } from "node:fs"
import path from "node:path"

const OUT = process.env.TSL_PROFILE_OUT ?? ""

/** The bucket of an imported file: typescript, other node_modules, packages/<pkg>/src, packages/<pkg>/test, or other. */
function bucketOf(root, file) {
  const relative = path.relative(root, file)
  if (/node_modules\/(\.pnpm\/typescript@[^/]+\/node_modules\/)?typescript\//.test(relative)) return "typescript"
  if (relative.includes("node_modules/")) return "node_modules"
  const match = /^packages\/([a-z-]+)\/(src|test)\//.exec(relative)
  return match === null ? "other" : `${match[1]}/${match[2]}`
}

export default class TimingReporter {
  onInit(vitest) {
    this.root = vitest.config.root
  }

  onTestRunEnd(testModules) {
    if (OUT === "") throw new Error("TSL_PROFILE_OUT is not set")
    const modules = testModules.map((module) => {
      const d = module.diagnostic()
      const imports = {}
      for (const [file, entry] of Object.entries(d.importDurations ?? {})) {
        const bucket = bucketOf(this.root, file)
        imports[bucket] = (imports[bucket] ?? 0) + (entry.selfTime ?? 0)
      }
      const tests = [...module.children.allTests()].map((test) => ({ name: test.fullName, state: test.result().state, ms: test.diagnostic()?.duration ?? 0 }))
      return {
        file: path.relative(this.root, module.moduleId),
        environmentMs: d.environmentSetupDuration,
        prepareMs: d.prepareDuration,
        collectMs: d.collectDuration,
        setupMs: d.setupDuration,
        durationMs: d.duration,
        importSelfMs: imports,
        tests,
      }
    })
    mkdirSync(OUT, { recursive: true })
    writeFileSync(path.join(OUT, "vitest-timing.json"), JSON.stringify({ modules }))
  }
}
