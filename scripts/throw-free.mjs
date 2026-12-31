#!/usr/bin/env node
/**
 * Does a function that says it throws nothing throw, and does Lean give Node's value for it? The wide run, by hand, of
 * `packages/translate/test/throw-free-compared.test.ts` (T-P6-573): every such function of the recorded programs, called with values made from the
 * types of its parameters. A function among them is handed in too, and the calls that it gets are compared (T-P6-704).
 * A library function without a body in Lean answers from the record of Node, and the calls that it gets are compared (T-P6-705).
 *
 *   node --experimental-strip-types scripts/throw-free.mjs [--only <part of a tsconfig path>] [--cases <n>] [--seed <n>] [--out <file>] [--write]
 *
 * Default: all programs, 5 cases, seed 573. `--out` writes one row for each function. The same comparison runs by itself in six shares
 * (`packages/translate/test/throw-free-programs-<n>.test.ts`): whole in the daily complete run of main and in the check `throw-free` of the gate, one
 * small program each everywhere else.
 *
 * `not-compared.json` beside the fixture lists each function with a call that Node does not answer (it does not load, or gives what has no copy; it
 * does not end, when that is so for each call), each that throws in Node where Lean cannot be asked, so that nothing says whether
 * the model fails first, each that ends at the greatest size of a list, or at each call at that of a text, and each member of a class whose
 * constructor or initialiser is refused, or that the source does not show. The list excuses that one reason and
 * nothing else: a call with another value counts for a listed function too. A function that the list does not have, or has for another reason, is a
 * fault. One that is compared by now is named, and so is one that no program has any more (seen without `--only`); `--write` takes both out. One whose
 * reason changes with the load of the machine (no end, a greatest size) stays. A function whose type has no value that can be written down is counted
 * with the reason; it needs no list.
 *
 * Exit 0: every other call that throws in Node fails in the model, and no value differs, nor a call of the library or of a function that was handed in. 1: what is wrong is listed. 2: usage.
 */
import "./lib/memory-limit.mjs"
import "./lib/handed-over.mjs"
import { writeFileSync } from "node:fs"
import { parseArgs } from "node:util"
import { recordedPrograms } from "../packages/translate/test/support/recorded-programs.ts"
import { NOT_COMPARED, compareThrowFree, dependsOnTheLoad, groupOf, judge, notCompared } from "../packages/translate/test/support/throw-free.ts"

const usage = (text) => {
  console.error(`throw-free: ${text}`)
  process.exit(2)
}
let values
try {
  values = parseArgs({ options: { only: { type: "string", default: "" }, cases: { type: "string", default: "5" }, seed: { type: "string", default: "573" }, out: { type: "string" }, write: { type: "boolean", default: false } } }).values
} catch (error) {
  usage(error.message)
}
const cases = Number(values.cases)
const seed = Number(values.seed)
if (!Number.isInteger(cases) || cases < 1 || !Number.isInteger(seed)) usage("--cases and --seed take whole numbers, --cases at least 1")

const listed = notCompared()

process.env.TZ = "UTC"
const done = new Set()
const rows = []
for (const { tsconfig, modules } of recordedPrograms()) {
  if (!tsconfig.includes(values.only)) continue
  const start = Date.now()
  const found = await compareThrowFree(modules, { seed, cases, patient: (id) => listed[id] === undefined }, done)
  if (found.length === 0) continue
  rows.push(...found)
  console.error(`${((Date.now() - start) / 1000).toFixed(0)} s  ${found.length} functions  ${tsconfig}`)
  for (const row of found) {
    const { wrong } = judge(row, listed[row.id])
    if (wrong.length > 0) console.log(`FAULT  ${wrong[0]}${wrong.length === 1 ? "" : `  (and ${wrong.length - 1} more)`}`)
  }
  if (values.out !== undefined) writeFileSync(values.out, JSON.stringify(rows, null, 1))
}
if (rows.length === 0) usage(`no function in a program with ${JSON.stringify(values.only)} in its path`)
const count = (of) => rows.filter(of).length
const reasons = (k) => {
  const by = new Map()
  for (const row of rows) if (groupOf(row) === k) by.set(row.how.why, (by.get(row.how.why) ?? 0) + 1)
  return [...by].sort(([, a], [, b]) => b - a).map(([why, n]) => `    ${n}  ${why}`)
}
const inGroup = (group) => count((row) => groupOf(row) === group)
const sum = (of) => rows.reduce((n, row) => n + of(row), 0)
const judged = rows.map((row) => ({ id: row.id, ...judge(row, listed[row.id]) }))
const faults = judged.filter(({ wrong }) => wrong.length > 0).length
const compared = judged.filter((row) => row.gone && !dependsOnTheLoad(listed[row.id])).map(({ id }) => id)
const lost = values.only === "" ? Object.keys(listed).filter((id) => !done.has(id)) : []
const gone = [...compared, ...lost]
for (const id of compared) console.log(`COMPARED BY NOW  ${id}`)
for (const id of lost) console.log(`NO FUNCTION ANY MORE  ${id}`)
for (const row of rows) if (groupOf(row) === "never a value") console.log(`NEVER A VALUE  ${row.id}`)
if (values.write && gone.length > 0) writeFileSync(new URL(`../${NOT_COMPARED}`, import.meta.url), `${JSON.stringify(Object.fromEntries(Object.entries(listed).filter(([id]) => !gone.includes(id))), null, 1)}\n`)
console.log(`throw-free: seed ${seed}, ${cases} cases, ${rows.length} functions that say they throw nothing`)
console.log(`  ${inGroup("value")} compared by value`)
console.log(`  ${inGroup("fields filled")} compared on an object whose fields are filled: its class has no code that gives them a value`)
console.log(`  ${inGroup("never a value")} compared, and the model fails at every call`)
console.log([`  ${inGroup("throw alone")} compared for the throw alone`, ...reasons("throw alone")].join("\n"))
console.log([`  ${inGroup("not compared")} not compared`, ...reasons("not compared")].join("\n"))
console.log(`  calls: ${sum((r) => r.same)} as Node, ${sum((r) => r.quiet)} without a throw in either, ${sum((r) => r.stopped)} fail in the model, ${sum((r) => r.ran)} throw nothing in Node, where Lean is not asked, ${sum((r) => r.tooLarge)} end at the greatest size of a text, ${sum((r) => Object.values(r.unanswered).reduce((n, m) => n + m, 0))} have no answer of Node`)
console.log(`  ${faults} functions with a fault`)
process.exitCode = faults === 0 ? 0 : 1
