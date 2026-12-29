import { describe, expect, it } from "vitest"
import type { TsirFunction, TsirModule } from "@ts-lean/tsir"
import { recordedPrograms } from "../../translate/test/support/recorded-programs.ts"
import { extractTypeValid } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"
import { RULES, type Rule, rulesByFunction, unexplained } from "./support/throw-rules.ts"

/** T-P6-573: each rule by which a function throws nothing has a function in the translator's fixture `throw-free-rules`, which
 * `packages/translate/test/throw-free-compared.test.ts` runs in Node and in Lean. A rule that is new has none, and is found here. */

const REPO = new URL("../../..", import.meta.url).pathname.replace(/\/$/, "")
const sample = memoInTests(async (): Promise<readonly TsirModule[]> => (await extractTypeValid("packages/translate/test/fixtures/throw-free-rules/tsconfig.json", { repoRoot: REPO })).program.modules)

describe("T-P6-573: each rule by which a function throws nothing", () => {
  it("is met by the function of the sample that is named for it", { timeout: 120_000 }, async () => {
    const met = new Map([...rulesByFunction(await sample())].map(([id, rules]) => [id.split("#")[1]!, rules.met]))
    const missing = (Object.entries(RULES) as [Rule, { readonly by: string }][]).filter(([rule, { by }]) => met.get(by)?.has(rule) !== true)
    expect(missing.map(([rule, { by }]) => `${rule}: ${by} meets ${[...(met.get(by) ?? ["nothing"])].join(", ")}`)).toEqual([])
    expect(unexplained(await sample())).toEqual([])
  })

  it("is asked for when a call throws nothing by none of them", { timeout: 120_000 }, async () => {
    // The call of a function that is none of the program.
    const program = (await sample()).map((m) => ({ ...m, functions: m.functions.map((fn) => (fn.name === "twiceTwice" ? (JSON.parse(JSON.stringify(fn).replaceAll("#twice\"", "#gone\"")) as TsirFunction) : fn)) }))
    expect(unexplained(program).join("\n")).toMatch(/#twiceTwice: gone/)
  })

  it("explains every call of the recorded programs that throws nothing", { timeout: 300_000 }, () => {
    let programs = 0
    const calls = [...recordedPrograms()].flatMap(({ modules }) => (programs++, unexplained(modules)))
    expect([...new Set(calls)].map((call) => `${call}: say in test/support/throw-rules.ts why it throws nothing`)).toEqual([])
    expect(programs).toBeGreaterThan(300)
  })
})
