// T-P2-102 measurement method (not a gate, read by nothing in `pnpm check`): a Stryker reporter plugin that records
// the dry run's per-test net times, the mutant test plan and a timestamp per tested mutant, as raw JSON under
// TSL_PROFILE_OUT (a gitignored scratch directory). analyse.mjs turns that raw data into figures.json.
//
//   TSL_PROFILE_OUT=<dir> [TSL_PROFILE_PLAN_ONLY=1] TSL_STRYKER_PACKAGE=<pkg> \
//     npx stryker run .reports/tsl/mutation-cost/method/stryker-profile.config.mjs
//
// TSL_PROFILE_PLAN_ONLY=1 ends the process once the plan is written: Stryker's own --dryRunOnly stops before the
// planner (4-mutation-test-executor.js), so it cannot give the plan.
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs"
import path from "node:path"
import { performance } from "node:perf_hooks"

const OUT = process.env.TSL_PROFILE_OUT ?? ""
const ROOT = process.cwd()

const rel = (file) => (file === undefined ? undefined : path.relative(ROOT, file).replace(/^\.reports\/tmp\/stryker\/[a-z]+\/sandbox[^/]*\//, ""))

class ProfileReporter {
  static inject = []

  constructor() {
    if (OUT === "") throw new Error("TSL_PROFILE_OUT is not set")
    mkdirSync(OUT, { recursive: true })
    this.testIndex = new Map()
    this.start = performance.now()
    writeFileSync(path.join(OUT, "mutants.jsonl"), "")
  }

  onDryRunCompleted(event) {
    const tests = event.result.tests.map((test, index) => {
      this.testIndex.set(test.id, index)
      return { id: test.id, file: rel(test.fileName), ms: test.timeSpentMs, status: test.status }
    })
    const perTest = event.result.mutantCoverage?.perTest ?? {}
    const staticCount = Object.keys(event.result.mutantCoverage?.static ?? {}).length
    writeFileSync(
      path.join(OUT, "dry-run.json"),
      JSON.stringify({ atMs: performance.now() - this.start, timing: event.timing, tests, testsWithCoverage: Object.keys(perTest).length, staticCoveredMutants: staticCount }),
    )
  }

  onMutationTestingPlanReady(event) {
    const plans = event.mutantPlans.map((entry) => {
      const mutant = entry.mutant
      const filter = entry.runOptions?.testFilter
      return {
        id: mutant.id,
        file: rel(mutant.fileName),
        line: mutant.location.start.line + 1, // Stryker's locations are 0-based
        mutator: mutant.mutatorName,
        plan: entry.plan,
        status: mutant.status ?? null,
        static: mutant.static ?? false,
        coveredBy: (mutant.coveredBy ?? []).length,
        // undefined = no filter: the run executes every test (a static mutant without ignoreStatic)
        tests: filter === undefined ? null : filter.map((id) => this.testIndex.get(id) ?? -1),
        netTime: entry.netTime ?? null,
        timeout: entry.runOptions?.timeout ?? null,
      }
    })
    writeFileSync(path.join(OUT, "plan.json"), JSON.stringify({ atMs: performance.now() - this.start, plans }))
    if (process.env.TSL_PROFILE_PLAN_ONLY === "1") {
      process.stdout.write(`profile: plan written (${plans.length} mutants); ending the run (TSL_PROFILE_PLAN_ONLY=1)\n`)
      process.exit(0)
    }
  }

  onMutantTested(result) {
    const line = { id: result.id, status: result.status, testsCompleted: result.testsCompleted ?? null, atMs: performance.now() - this.start }
    appendFileSync(path.join(OUT, "mutants.jsonl"), `${JSON.stringify(line)}\n`)
  }
}

export const strykerPlugins = [{ kind: "Reporter", name: "tsl-profile", injectableClass: ProfileReporter }]
