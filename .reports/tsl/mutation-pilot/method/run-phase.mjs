#!/usr/bin/env node
// Runs one pilot phase through the seeded re-run primitive (T-P2-99): scripts/mutation-ledger.mjs seededRerun(seed, R)
// at the checked-out commit, full translate scope, over the pilot config (stryker-pilot.config.mjs).
//
//   node run-phase.mjs --id <phase> --seed <seed.json> --targets <R.json> --ignore-static 0|1 --out <result.json> [--report <report.json.gz>]
//
// Run from the repository root under /usr/bin/time (the CPU time of the whole process tree is taken from it). The
// 1-minute load is sampled every 60 s. result.json: the targets, the executed set, extras and misses, each executed
// mutant's status, statusReason, testsCompleted and killing-test count, wall time and load samples.
import { readFileSync, writeFileSync } from "node:fs"
import { loadavg } from "node:os"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { gzipSync } from "node:zlib"

const SELF = fileURLToPath(import.meta.url)
const ROOT = path.resolve(path.dirname(SELF), "../../../..")
const CONFIG = path.relative(ROOT, path.join(path.dirname(SELF), "stryker-pilot.config.mjs"))

const args = {}
const argv = process.argv.slice(2)
for (let i = 0; i < argv.length; i += 2) args[argv[i].replace(/^--/, "")] = argv[i + 1]
for (const k of ["id", "seed", "targets", "ignore-static", "out"]) if (args[k] === undefined) throw new Error(`missing --${k}`)

const { seededRerun, normalizeReport } = await import(pathToFileURL(path.join(ROOT, "scripts/mutation-ledger.mjs")).href)
const seed = JSON.parse(readFileSync(args.seed, "utf8"))
const targets = JSON.parse(readFileSync(args.targets, "utf8"))

const samples = []
const sample = () => samples.push({ t: new Date().toISOString(), load1: loadavg()[0] })
sample()
const timer = setInterval(sample, 60_000)
const started = Date.now()
const run = await seededRerun(seed, targets, {
  root: ROOT,
  configFile: CONFIG,
  id: args.id,
  env: { TSL_STRYKER_PACKAGE: "translate", TSL_PILOT_IGNORE_STATIC: args["ignore-static"] },
})
const wallMs = Date.now() - started
clearInterval(timer)
sample()

const { mutants } = normalizeReport(run.report)
const executed = new Set(run.executed)
const targetSet = new Set(targets)
const results = {}
for (const key of run.executed) {
  const m = mutants.get(key)?.mutant
  results[key] = m === undefined ? null : { status: m.status, statusReason: m.statusReason ?? null, testsCompleted: m.testsCompleted ?? null, killedBy: (m.killedBy ?? []).length, static: m.static ?? null }
}
const out = {
  id: args.id,
  ignoreStatic: args["ignore-static"] === "1",
  reportIgnoreStatic: run.report?.config?.ignoreStatic ?? null,
  concurrency: run.report?.config?.concurrency ?? null,
  dryRun: run.dryRun,
  targets: [...targetSet].sort(),
  executed: run.executed,
  extra: run.executed.filter((k) => !targetSet.has(k)),
  missing: [...targetSet].filter((k) => !executed.has(k)).sort(),
  results,
  wallMs,
  samples,
}
writeFileSync(args.out, JSON.stringify(out, null, 1))
if (args.report) writeFileSync(args.report, gzipSync(JSON.stringify(run.report)))
console.log(`${args.id}: dry run ${run.dryRun}, ${run.executed.length} executed (${out.extra.length} extra, ${out.missing.length} missing), wall ${(wallMs / 1000).toFixed(0)} s`)
