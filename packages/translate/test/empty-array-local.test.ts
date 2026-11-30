import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

/** T-BLT-35 (C03.44). An empty array literal bound to a typed local (`const xs: number[] = []`) was emitted as a bare
 * `(TsLean.List.ofArray [])`: the `let` carries no ascription, so Lean could not synthesize the element type
 * (`don't know how to synthesize implicit argument α`). The empty literal now carries the Lean type of the literal
 * (`(TsLean.List.ofArray [] : (List TsLean.JsNum))`), for a plain local, a nested empty literal, an empty local whose
 * element type matters downstream (concatenated with a number list) and the generic local of each monomorphized instance. The expected values are what Node computes, by running the fixture itself. */

const DIR = "packages/translate/test/fixtures/empty-array-local"
const REL = `${DIR}/input.ts`
const FUNCTIONS = ["plainEmpty", "stringEmpty", "nestedEmpty", "spreadEmpty", "genericEmpty__str", "genericEmpty__bool", "useGenericString", "useGenericBool"]

async function fixture(): Promise<{ mod: TsirModule; outcomes: readonly { decl: string; status: string }[] }> {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  return { mod: program.modules.find((m) => m.path === REL) as TsirModule, outcomes }
}

type Fn = (...args: unknown[]) => unknown
const node = async (): Promise<Record<string, Fn>> => (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>

const header = (mod: TsirModule): string => HEADER([mod]).split("\n").filter((l) => !l.startsWith("opaque ") && !l.startsWith("/-- `x:")).join("\n")
const program = (mod: TsirModule, guards: readonly string[]): string =>
  [header(mod), moduleText(mod).join("\n"), `open ${prefixUnder(REL, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")
const leanNum = (v: number): string => `(TsLean.JsNum.int ${v})`
const leanStr = (s: string): string => `(TsLean.JsString.ofUtf16 "${s}")`
const ok = (call: string, expected: string): string => `#guard (match (${call}).run with | some (.ok v) => v == ${expected} | _ => false)`

describe("an empty array literal bound to a typed local elaborates in Lean (T-BLT-35, C03.44)", () => {
  it("every function of the fixture is extracted, the generic one as one instance per element type", async () => {
    const { outcomes } = await fixture()
    const mine = outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`))
    expect(mine.filter((o) => o.status !== "extracted")).toEqual([])
    expect(mine.map((o) => o.decl.slice(`v:${REL}#`.length)).sort()).toEqual([...FUNCTIONS].sort())
  })

  it("the empty literal carries the Lean type of the literal: plain, nested and per monomorphized instance", async () => {
    const { mod } = await fixture()
    const body = moduleText(mod).join("\n")
    expect(body).toContain("let xs := (TsLean.List.ofArray [] : (List TsLean.JsNum))")
    expect(body).toContain("let xs := (TsLean.List.ofArray [] : (List TsLean.JsString))")
    expect(body).toContain("let xs := (TsLean.List.ofArray [] : (List Bool))")
    expect(body).toContain("let xss := (TsLean.List.ofArray [(TsLean.List.ofArray [] : (List TsLean.JsNum))])")
    expect(body).not.toMatch(/ofArray \[\](?! :)/)
  })

  it("type-checks with the real compiler and evaluates to the Node results", { timeout: 600000 }, async () => {
    const { mod } = await fixture()
    const js = await node()
    const guards: string[] = []
    for (const n of [0, 3, 41]) {
      guards.push(ok(`plainEmpty (ε := Empty) ${leanNum(n)}`, leanNum(js.plainEmpty!(n) as number)))
      guards.push(ok(`nestedEmpty (ε := Empty) ${leanNum(n)}`, leanNum(js.nestedEmpty!(n) as number)))
      guards.push(ok(`spreadEmpty (ε := Empty) ${leanNum(n)}`, leanNum(js.spreadEmpty!(n) as number)))
      guards.push(ok(`useGenericString (ε := Empty) ${leanNum(n)}`, leanNum(js.useGenericString!(n) as number)))
      guards.push(ok(`useGenericBool (ε := Empty) ${leanNum(n)}`, leanNum(js.useGenericBool!(n) as number)))
    }
    for (const s of ["", "abc"]) guards.push(ok(`stringEmpty (ε := Empty) ${leanStr(s)}`, leanNum(js.stringEmpty!(s) as number)))
    // the Node values the guards pin (the empty list contributes 0; the nested literal holds one element)
    expect([js.plainEmpty!(3), js.nestedEmpty!(3), js.spreadEmpty!(3), js.useGenericString!(3), js.useGenericBool!(3), js.stringEmpty!("abc")]).toEqual([3, 4, 4, 3, 3, 3])
    const result = await lean(program(mod, guards))
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard that contradicts Node fails (the empty local has no element)", { timeout: 600000 }, async () => {
    const { mod } = await fixture()
    const result = await lean(program(mod, [ok(`plainEmpty (ε := Empty) ${leanNum(3)}`, leanNum(4))]))
    expect(result.status).not.toBe(0)
  })
})
