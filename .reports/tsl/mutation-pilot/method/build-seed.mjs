#!/usr/bin/env node
// Builds the pilot's cost-only seed (T-P2-99) from a cold capture (capture.mjs) at the checked-out commit C.
//
//   node build-seed.mjs <capture.json> <seed.json> <counts.json>
//
// The seed is a mutation-testing report at C holding every translate mutant with a result Stryker's incremental differ
// reuses at C (incremental-differ.js mutantCanBeReused): a mutant with runtime coverage is "Killed" by its first
// covering test (a killing test still covering it is reused); a mutant without runtime coverage (only-static, or
// uncovered) is "Survived" with no covering test (no covering test was added, so it is reused). Its statuses are
// synthetic and are never cited as results: the seed only makes the seeded primitive (scripts/mutation-ledger.mjs
// seededRerun) execute the target set R, at full translate scope, with every other mutant reused. No Phase A report of
// the whole of translate exists at C, and making one is the cost this pilot projects.
//
// counts.json: per translate file { total, static, hybrid, onlyStatic, runtime, uncovered } (canonical JSON). hybrid =
// static and runtime-covered; onlyStatic = static without runtime coverage; runtime = covered and not static.
import { readFileSync, writeFileSync } from "node:fs"

const canonical = (value) => JSON.stringify(sortKeys(value), null, 2) + "\n"
function sortKeys(value) {
  if (Array.isArray(value)) return value.map(sortKeys)
  if (value === null || typeof value !== "object") return value
  return Object.fromEntries(Object.keys(value).sort().map((k) => [k, sortKeys(value[k])]))
}

const [capturePath, seedPath, countsPath] = process.argv.slice(2)
if (!countsPath) throw new Error("usage: build-seed.mjs <capture.json> <seed.json> <counts.json>")
const capture = JSON.parse(readFileSync(capturePath, "utf8"))

const index = new Map(capture.tests.map((t, i) => [t.id, String(i)]))
const testFiles = {}
capture.tests.forEach((t, i) => {
  const slot = (testFiles[t.file] ??= { source: readFileSync(t.file, "utf8"), tests: [] })
  slot.tests.push({ id: String(i), name: t.name, ...(t.start ? { location: { start: t.start } } : {}) })
})

const files = {}
const counts = {}
const seen = new Set()
for (const p of capture.plans) {
  if (seen.has(p.key)) throw new Error(`duplicate mutant key ${p.key}`)
  seen.add(p.key)
  const slot = (files[p.file] ??= { language: "typescript", source: readFileSync(p.file, "utf8"), mutants: [] })
  const covering = p.firstCovering === null ? [] : [index.get(p.firstCovering)]
  if (covering[0] === undefined && covering.length === 1) throw new Error(`the covering test of ${p.key} is not a dry-run test`)
  if ((p.covered > 0) !== (covering.length > 0)) throw new Error(`inconsistent coverage for ${p.key}`)
  const result = covering.length > 0 ? { status: "Killed", killedBy: [covering[0]], coveredBy: [covering[0]] } : { status: "Survived", coveredBy: [] }
  slot.mutants.push({ id: p.key, mutatorName: p.mutatorName, replacement: p.replacement, location: p.location, ...result })
  const c = (counts[p.file] ??= { total: 0, static: 0, hybrid: 0, onlyStatic: 0, runtime: 0, uncovered: 0 })
  c.total++
  if (p.static) {
    c.static++
    if (covering.length > 0) c.hybrid++
    else c.onlyStatic++
  } else if (covering.length > 0) c.runtime++
  else c.uncovered++
}

writeFileSync(seedPath, JSON.stringify({ schemaVersion: "2", thresholds: { high: 80, low: 60 }, files, testFiles }))
const totals = { total: 0, static: 0, hybrid: 0, onlyStatic: 0, runtime: 0, uncovered: 0 }
for (const c of Object.values(counts)) for (const k of Object.keys(totals)) totals[k] += c[k]
writeFileSync(countsPath, canonical({ files: counts, tests: capture.tests.length, totals }))
console.log(`seed: ${seen.size} mutants, ${capture.tests.length} tests; ${JSON.stringify(totals)}`)
