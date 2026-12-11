#!/usr/bin/env node
// Plan-only Stryker capture for the pilot (T-P2-99). Runs Stryker in-process over the pilot config at full translate
// scope (TSL_STRYKER_MUTATE is dropped), with a reporter that copies the dry run's tests and the announced plan (key,
// plan kind, static flag, covering-test count and first covering test id) and then empties the plan, so no mutant runs.
//
//   TSL_PILOT_IGNORE_STATIC=0 node capture.mjs <out.json>               cold: the coverage the seed is built from
//   TSL_PILOT_IGNORE_STATIC=0 node capture.mjs <out.json> <seed.json>   seeded: what a seeded run with that seed would run
//
// Run from the repository root. The output keys mutants exactly as scripts/mutation-enumerate.mjs and
// scripts/mutation-ledger.mjs do.
import { copyFileSync, mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"

const SELF = fileURLToPath(import.meta.url)
const CONFIG = path.join(path.dirname(SELF), "stryker-pilot.config.mjs")
const captured = { tests: undefined, plans: undefined, tested: 0 }

const schema = (p) => ({ line: p.line + 1, column: p.column + 1 })
const rel = (file) => path.relative(process.cwd(), file).split(path.sep).join("/")

class CaptureReporter {
  static inject = []
  onDryRunCompleted(event) {
    captured.tests = event.result.tests.map((t) => ({ id: t.id, name: t.name, file: rel(t.fileName), start: t.startPosition ? schema(t.startPosition) : null, timeSpentMs: t.timeSpentMs }))
  }
  onMutationTestingPlanReady(event) {
    if (captured.plans !== undefined) throw new Error("plan announced twice")
    captured.plans = event.mutantPlans.map(({ plan, mutant, netTime }) => {
      const file = rel(mutant.fileName)
      const location = { start: schema(mutant.location.start), end: schema(mutant.location.end) }
      const key = `${file}:${location.start.line}:${location.start.column}-${location.end.line}:${location.end.column} ${mutant.mutatorName} ${JSON.stringify(mutant.replacement)}`
      return { key, file, location, mutatorName: mutant.mutatorName, replacement: mutant.replacement, plan, static: mutant.static === true, covered: (mutant.coveredBy ?? []).length, firstCovering: mutant.coveredBy?.[0] ?? null, status: mutant.status ?? null, netTime: netTime ?? null }
    })
    event.mutantPlans.length = 0
  }
  onMutantTested() {
    captured.tested++
  }
}

export const strykerPlugins = [{ kind: "Reporter", name: "tsl-pilot-capture", injectableClass: CaptureReporter }]

const copyOf = (file) => {
  const to = path.join(mkdtempSync(path.join(tmpdir(), "tsl-pilot-")), "seed.json")
  copyFileSync(path.resolve(file), to)
  return to
}

async function main([out, seed]) {
  if (!out) throw new Error("usage: capture.mjs <out.json> [<seed.json>]")
  delete process.env.TSL_STRYKER_MUTATE
  delete process.env.TSL_STRYKER_INCREMENTAL
  const base = (await import(pathToFileURL(CONFIG).href)).default
  const { Stryker } = await import("@stryker-mutator/core")
  const options = {
    configFile: CONFIG,
    plugins: [...(base.plugins ?? []), SELF],
    reporters: ["tsl-pilot-capture"],
    tempDirName: ".reports/tmp/stryker/translate/pilot-capture",
    thresholds: { ...(base.thresholds ?? {}), break: null },
    concurrency: 1,
    // Stryker writes its report back to the incremental file, so a seeded capture reads a copy of the seed.
    ...(seed ? { incremental: true, incrementalFile: copyOf(seed), force: false } : { incremental: false }),
  }
  await new Stryker(options).runMutationTest()
  if (captured.plans === undefined || captured.tests === undefined) throw new Error("no plan or no dry run captured")
  if (captured.tested !== 0) throw new Error(`${captured.tested} mutants ran`)
  writeFileSync(out, JSON.stringify({ ignoreStatic: base.ignoreStatic, tests: captured.tests, plans: captured.plans }))
}

if (process.argv[1] && path.resolve(process.argv[1]) === SELF) {
  main(process.argv.slice(2)).then(
    () => process.exit(0),
    (error) => {
      console.error(`capture: ${error.stack ?? error}`)
      process.exit(1)
    },
  )
}
