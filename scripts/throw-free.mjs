#!/usr/bin/env node
/**
 * Does a function that says it throws nothing throw, and does Lean give Node's value for it? The wide run, by hand, of
 * `packages/translate/test/throw-free-compared.test.ts` (T-P6-573): every such function of the recorded programs, called with values made from the
 * types of its parameters.
 *
 *   node --experimental-strip-types scripts/throw-free.mjs [--only <part of a tsconfig path>] [--cases <n>] [--seed <n>] [--out <file>]
 *
 * Default: all programs, 5 cases, seed 573. The whole run takes about 40 minutes on one core. `--out` writes one row for each function.
 *
 * Exit 0: every call that throws in Node fails in the model, and no value differs. 1: the first fault of each function is listed. 2: usage.
 */
import { writeFileSync } from "node:fs"
import { parseArgs } from "node:util"
import { compareThrowFree, recordedPrograms } from "../packages/translate/test/support/throw-free.ts"

const usage = (text) => {
  console.error(`throw-free: ${text}`)
  process.exit(2)
}
let values
try {
  values = parseArgs({ options: { only: { type: "string", default: "" }, cases: { type: "string", default: "5" }, seed: { type: "string", default: "573" }, out: { type: "string" } } }).values
} catch (error) {
  usage(error.message)
}
const cases = Number(values.cases)
const seed = Number(values.seed)
if (!Number.isInteger(cases) || cases < 1 || !Number.isInteger(seed)) usage("--cases and --seed take whole numbers, --cases at least 1")

process.env.TZ = "UTC"
const done = new Set()
const rows = []
for (const { tsconfig, modules } of recordedPrograms()) {
  if (!tsconfig.includes(values.only)) continue
  const start = Date.now()
  const found = await compareThrowFree(modules, { seed, cases }, done)
  if (found.length === 0) continue
  rows.push(...found)
  console.error(`${((Date.now() - start) / 1000).toFixed(0)} s  ${found.length} functions  ${tsconfig}`)
  for (const { faults } of found) if (faults.length > 0) console.log(`FAULT  ${faults[0]}${faults.length === 1 ? "" : `  (and ${faults.length - 1} calls more)`}`)
  if (values.out !== undefined) writeFileSync(values.out, JSON.stringify(rows, null, 1))
}
if (rows.length === 0) usage(`no function in a program with ${JSON.stringify(values.only)} in its path`)
const count = (of) => rows.filter(of).length
const reasons = (k) => {
  const by = new Map()
  for (const { how } of rows) if (how.k === k) by.set(how.why, (by.get(how.why) ?? 0) + 1)
  return [...by].sort(([, a], [, b]) => b - a).map(([why, n]) => `    ${n}  ${why}`)
}
const faults = count((r) => r.faults.length > 0)
console.log(`throw-free: seed ${seed}, ${cases} cases, ${rows.length} functions that say they throw nothing`)
console.log(`  ${count((r) => r.how.k === "value")} compared by value`)
console.log([`  ${count((r) => r.how.k === "throw alone")} compared for the throw alone`, ...reasons("throw alone")].join("\n"))
console.log([`  ${count((r) => r.how.k === "not compared")} not compared`, ...reasons("not compared")].join("\n"))
console.log(`  calls: ${rows.reduce((n, r) => n + r.same, 0)} as Node, ${rows.reduce((n, r) => n + r.stopped, 0)} fail in the model, ${rows.reduce((n, r) => n + r.tooLarge, 0)} end at the greatest size of a list or a text`)
console.log(`  ${faults} functions with a fault`)
process.exitCode = faults === 0 ? 0 : 1
