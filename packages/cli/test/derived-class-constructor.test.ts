import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { describe, expect, it } from "vitest"
import { runDrt } from "@ts-lean/drt"
import type { TsirFunction, TsirModule } from "@ts-lean/tsir"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { corpusFunctions } from "../src/pipeline/drt-corpus.ts"
import { buildProgramOracle } from "../src/pipeline/oracle-build.ts"
import { recordings } from "../../translate/test/support/recorded-tsir.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean")

/** T-P6-657: what `new` gives for a class that extends one of the program and writes no constructor, in Node and in Lean. A constructor is compared
 * as a function, so the fields, their order and what it throws are; a member is called on an object that both sides made. */

const recorded = recordings(import.meta.url)
const REPO = resolve(import.meta.dirname, "../../..")
const DIR = "packages/front/test/fixtures/derived-class-constructor"

async function compared(change: (fn: TsirFunction) => TsirFunction = (fn) => fn) {
  const { program } = await recorded(`${REPO}/${DIR}/tsconfig.json`)
  const modules: readonly TsirModule[] = program.modules.map((m) => ({ ...m, functions: m.functions.map(change) }))
  const dir = mkdtempSync(join(tmpdir(), "tsl-derived-class-"))
  try {
    const oracle = buildProgramOracle(processToolchain(resolveLake()), { modules, repository: REPO }, dir)
    if ("unavailable" in oracle) throw new Error(oracle.unavailable)
    const corpus = corpusFunctions(modules, REPO)
    const report = await runDrt({
      functions: corpus.functions, codec: corpus.codec, literals: corpus.literals, oracle, modules: modules.map((m) => ({ path: m.path, tsirHash: "0".repeat(64) })),
      seed: 7, casesPerFunction: 100, timeoutMs: 8000, profile: "test", maxShrinks: 10,
    })
    expect(report.harness).toEqual([])
    return { report, wrong: report.functions.filter((f) => f.divergences > 0).map((f) => f.key.split("#")[1]!).sort() }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/** The function with the first value of the field `name` replaced by a number that is no value of it. */
const wrongField = (constructor: string, name: string) => (fn: TsirFunction): TsirFunction => {
  if (fn.name !== constructor) return fn
  let found = 0
  const body = fn.body.map((s) => {
    if (s.k !== "let" || s.name !== name || s.init === null) return s
    found++
    return { ...s, init: { k: "lit" as const, value: 12345, type: { k: "num" as const }, span: s.init.span } }
  })
  expect(found).toBe(1)
  return { ...fn, body: body as TsirFunction["body"] }
}

describe("a derived class that writes no constructor", () => {
  it("has the object of Node: the arguments go to the base, then its initialisers run in order, and the first throw ends it", { timeout: 900000 }, async () => {
    const { report, wrong } = await compared()
    expect(wrong).toEqual([])
    const ran = report.functions.map((f) => f.key.split("#")[1]!)
    for (const name of ["Named", "Again", "Checked", "Steps", "Wide", "Shadowed", "OfTaking"]) expect(ran, name).toContain(`${name}.constructor`)
    for (const name of ["Named.text", "Again.twice", "Checked.start", "Steps.sum", "Wide.both", "Shadowed.sum", "OfTaking.sum", "Again.width"]) expect(ran, name).toContain(name)
    // `Under`'s constructor calls a method that `Over` overrides: neither has a constructor in the model, and no member of theirs is called.
    for (const name of ran) expect(name).not.toMatch(/^(Under|Over|Calls|Tall|Later|Open)\./)
  })

  it("a wrong initialiser is found, in its class and in the class below it", { timeout: 900000 }, async () => {
    expect((await compared(wrongField("Named.constructor", "size"))).wrong).toEqual(["Again.constructor", "Again.isEmpty", "Again.twice", "Named.constructor", "Named.isEmpty"])
  })
})
