import { readFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-BLT-35 (C03.44). An empty array literal bound to a typed local (`const xs: number[] = []`) was emitted as a bare
 * `(TsLean.List.ofArray [])`: the `let` carries no ascription, so Lean could not synthesize the element type
 * (`don't know how to synthesize implicit argument α`). The empty literal now carries the Lean type of the literal
 * (`(TsLean.List.ofArray [] : (List TsLean.JsNum))`), for a plain local, a nested empty literal, an empty local whose
 * element type matters downstream (concatenated with a number list) and the generic local of each monomorphized instance. The expected values are what Node computes, by running the fixture itself. */

const DIR = "packages/translate/test/fixtures/empty-array-local"
const REL = `${DIR}/input.ts`
const FUNCTIONS = ["plainEmpty", "stringEmpty", "nestedEmpty", "spreadEmpty", "genericEmpty__str", "genericEmpty__bool", "useGenericString", "useGenericBool"]
/** T-FLOW-35 (C01.29): the optional/nullable rows, all extracted, and the one ambiguous context, refused located. */
const OPTIONAL = ["optUndefEmpty", "optNullEmpty", "optUndefOne", "optCondEmpty", "optReturnEmpty", "useOptReturn", "countOpt", "useOptParam", "useOptField"]
const AMBIGUOUS = "optAmbiguousEmpty"

async function fixture(): Promise<{ mod: TsirModule; outcomes: readonly { decl: string; status: string; codes?: readonly string[] }[] }> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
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
    expect(mine.filter((o) => o.status !== "extracted").map((o) => o.decl)).toEqual([`v:${REL}#${AMBIGUOUS}`])
    expect(mine.filter((o) => o.status === "extracted").map((o) => o.decl.slice(`v:${REL}#`.length)).sort()).toEqual([...FUNCTIONS, ...OPTIONAL].sort())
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
    expectRejected(result, FALSE_GUARD)
  })
})

/** T-FLOW-35 (C01.29). An empty array literal under an optional or nullable contextual type
 * (`const xs: number[] | undefined = []`) took the WHOLE mapped contextual type, `Option (List JsNum)`: the literal's
 * type then equalled the slot's, the one conversion point (`convert.ts#plan`) saw identity and emitted no `some`, and
 * the ascription stated a list literal at an `Option` type (`Type mismatch`). The literal is now typed by the
 * non-nullish constituent of its context (`List JsNum`) and the existing flow site wraps it `some …`, exactly as the
 * checker-typed `[n]` already was (D-02 Decision 8c). An ambiguous context (`number[] | string[] | undefined`) stays
 * the located TSL-E116 refusal. */
describe("an empty array literal into an optional or nullable slot lands as `some …` (T-FLOW-35, C01.29)", () => {
  const SOME_EMPTY = "(some (TsLean.List.ofArray [] : (List TsLean.JsNum)))"

  it("the empty literal is typed by the non-nullish constituent and wrapped `some` at its flow site", async () => {
    const { mod } = await fixture()
    const body = moduleText(mod).join("\n")
    // `| undefined` and `| null` locals
    expect(body).toContain(`let xs := ${SOME_EMPTY}`)
    // an optional return type
    expect(body).toContain(`return ${SOME_EMPTY}`)
    // an optional parameter argument
    expect(body).toContain(`countOpt n ${SOME_EMPTY}`)
    // an optional record field (regression guard)
    expect(body).toContain(`{ xs := ${SOME_EMPTY} }`)
    // the non-empty control keeps its `some`
    expect(body).toContain("let xs := (some (TsLean.List.ofArray [n]))")
    // never a list literal stated at an `Option` type
    expect(body).not.toContain("ofArray [] : (Option")
  })

  it("the conditional arm `c ? [] : [n]` into an optional slot is a list on both arms, converted once", async () => {
    const { mod } = await fixture()
    const body = moduleText(mod).join("\n")
    const start = body.indexOf("def optCondEmpty")
    expect(start).toBeGreaterThanOrEqual(0)
    const text = body.slice(start, body.indexOf("\ndef ", start + 1))
    expect(text).toContain("(TsLean.List.ofArray [] : (List TsLean.JsNum))")
    expect(text).not.toContain("ofArray [] : (Option")
  })

  it("an ambiguous context is refused located TSL-E116 at the literal, never typed by a silent pick", async () => {
    const { outcomes } = await fixture()
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    const refused = outcomes.find((o) => o.decl === `v:${REL}#${AMBIGUOUS}`)
    expect(refused?.status).toBe("refused")
    expect(refused?.codes).toEqual(["TSL-E116"])
    const source = readFileSync(join(REPO, REL), "utf8")
    const literal = source.indexOf("= []", source.indexOf(`function ${AMBIGUOUS}`)) + 2
    const located = program.diagnostics.filter((d) => d.code === "TSL-E116" && d.span.file === REL)
    expect(located.map((d) => [d.span.start, d.span.end])).toEqual([[literal, literal + 2]])
  })

  it("type-checks with the real compiler and evaluates to the Node results", { timeout: 600000 }, async () => {
    const { mod } = await fixture()
    const js = await node()
    const guards: string[] = []
    const names = ["optUndefEmpty", "optNullEmpty", "optUndefOne", "optCondEmpty", "useOptReturn", "useOptParam", "useOptField"]
    for (const n of [0, 3, 41]) {
      for (const name of names) guards.push(ok(`${name} (ε := Empty) ${leanNum(n)}`, leanNum(js[name]!(n) as number)))
    }
    // the Node values the guards pin: the empty list is present (not -1) and contributes 0; `[n]` contributes 1; the
    // conditional takes the `[]` arm above 10
    expect(names.map((name) => js[name]!(3))).toEqual([3, 3, 4, 4, 3, 3, 3])
    expect(js.optCondEmpty!(41)).toBe(41)
    const result = await lean(program(mod, guards))
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard that reads the empty optional local as absent fails", { timeout: 600000 }, async () => {
    const { mod } = await fixture()
    const result = await lean(program(mod, [ok(`optUndefEmpty (ε := Empty) ${leanNum(3)}`, "(TsLean.JsNum.int (-1))")]))
    expectRejected(result, FALSE_GUARD)
  })
})
