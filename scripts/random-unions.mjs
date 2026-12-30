#!/usr/bin/env node
/**
 * Does Lean give Node's value for every way from one tagged union to another? The wide run, by hand, of the generated part of
 * `packages/translate/test/contradicting-constants.test.ts` (T-P6-572): the front end, the translator, Node and Lean on unions made from a seed.
 *
 *   node --experimental-strip-types scripts/random-unions.mjs [<pairs>] [<seed>]
 *
 * Default: 60 pairs, a seed of the clock. It prints the seed first, so that a run can be made again. Ten pairs take about a minute.
 *
 * Exit 0: no value that Node does not give, and no true claim that fails in the model. 1: each such function is listed as `<program>.<function>`,
 * and the programs stay in the directory that is named. 2: usage.
 */
import "./lib/memory-limit.mjs"
import "./lib/handed-over.mjs"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { extractTypeValid } from "../packages/front/src/extract.ts"
import { unionPairs, unionProgram } from "../packages/translate/test/support/random-unions.ts"
import { unionVerdict } from "../packages/translate/test/support/union-answers.ts"

const AT_ONCE = 10
const [count = 60, seed = Date.now() % 1_000_000, ...rest] = process.argv.slice(2).map(Number)
if (rest.length > 0 || !Number.isInteger(count) || count < 1 || !Number.isInteger(seed)) {
  console.error("usage: node --experimental-strip-types scripts/random-unions.mjs [<pairs>] [<seed>]")
  process.exit(2)
}
console.log(`random-unions: ${count} pairs from the seed ${seed}`)
const compilerOptions = {
  strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true, noEmit: true, allowImportingTsExtensions: true, module: "nodenext", moduleResolution: "nodenext", target: "es2024", skipLibCheck: true, types: [],
}
const programs = unionPairs(seed, count).map((pair, i) => unionProgram(pair, `u${i}`))
const total = { ran: 0, "=": 0, model: 0, refused: 0 }
let faults = 0
for (let at = 0; at < programs.length; at += AT_ONCE) {
  const some = programs.slice(at, at + AT_ONCE)
  const root = mkdtempSync(path.join(os.tmpdir(), "random-unions-"))
  mkdirSync(path.join(root, "gen"))
  writeFileSync(path.join(root, "gen/tsconfig.json"), JSON.stringify({ compilerOptions, files: some.map((p) => `${p.name}.ts`) }))
  const { found, wrong, lost, count: number } = await unionVerdict(some, root, () => extractTypeValid(path.join(root, "gen/tsconfig.json"), { repoRoot: root }), "RandomUnions")
  total.ran += found.size
  for (const answer of ["=", "model", "refused"]) total[answer] += number(answer)
  for (const each of wrong) console.log(`FALSE  ${each}`)
  for (const each of lost) console.log(`A TRUE CLAIM FAILS  ${each}`)
  faults += wrong.length + lost.length
  if (wrong.length + lost.length === 0) rmSync(root, { recursive: true, force: true })
  else console.log(`the programs: ${root}/gen`)
}
console.log(`random-unions: seed ${seed}, ${total.ran} functions: ${total["="]} as Node, ${total.model} fail in the model, ${total.refused} refused, ${faults} faults`)
process.exitCode = faults === 0 ? 0 : 1
