#!/usr/bin/env node
// Per-file summary of an iterate-profile plan capture (capture.mjs with TSL_PILOT_IGNORE_STATIC=1), T-P2-99:
// Run plans and Stryker's modelled net time (the summed duration of each Run plan's covering tests in the dry run,
// i.e. the survivor cost before bail), and the model net time of each sampled or targeted mutant set.
//
//   node plan-model.mjs <capture-iterate.json> <out.json> [<name>=<R.json> ...]
//
// Canonical JSON; netTime is a dry-run clock reading, recorded once (re-running gives byte-identical output only over
// the same capture).
import { readFileSync, writeFileSync } from "node:fs"

function sortKeys(value) {
  if (Array.isArray(value)) return value.map(sortKeys)
  if (value === null || typeof value !== "object") return value
  return Object.fromEntries(Object.keys(value).sort().map((k) => [k, sortKeys(value[k])]))
}
const r1 = (x) => Math.round(x * 10) / 10

const [capturePath, outPath, ...sets] = process.argv.slice(2)
if (!outPath) throw new Error("usage: plan-model.mjs <capture-iterate.json> <out.json> [<name>=<R.json> ...]")
const capture = JSON.parse(readFileSync(capturePath, "utf8"))
if (capture.ignoreStatic !== true) throw new Error("not an iterate-profile capture (ignoreStatic must be true)")
const byKey = new Map(capture.plans.map((p) => [p.key, p]))
const files = {}
let run = 0
let net = 0
for (const p of capture.plans) {
  const f = (files[p.file] ??= { run: 0, earlyResult: 0, modelNetS: 0 })
  if (p.plan === "Run") {
    f.run++
    f.modelNetS += p.netTime / 1000
    run++
    net += p.netTime / 1000
  } else f.earlyResult++
}
for (const f of Object.values(files)) f.modelNetS = r1(f.modelNetS)
const targets = {}
for (const spec of sets) {
  const [name, file] = spec.split("=")
  const keys = JSON.parse(readFileSync(file, "utf8"))
  let s = 0
  for (const k of keys) {
    const p = byKey.get(k)
    if (p === undefined) throw new Error(`${name}: ${k} is not in the capture`)
    s += p.plan === "Run" ? p.netTime / 1000 : 0
  }
  targets[name] = { mutants: keys.length, modelNetS: r1(s) }
}
const dryRun = { tests: capture.tests.length, netS: r1(capture.tests.reduce((a, t) => a + (t.timeSpentMs ?? 0), 0) / 1000) }
writeFileSync(outPath, JSON.stringify(sortKeys({ format: "tsl-mutation-pilot-plan-model/1", ignoreStatic: true, dryRun, files, totals: { run, modelNetS: r1(net) }, targets }), null, 2) + "\n")
console.log(`plan-model: ${run} Run plans, model ${r1(net / 3600)} h`)
