import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirFunction, TsirModule, TsirStmt } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { admittedLocalBuilders } from "../../front/src/lower/receiver-mutation.ts"
import { localBuilderRebindings } from "../src/builders.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

/** T-P2-140: an owned local builder declared, updated and returned inside ONE lambda block body is judged in the
 * lambda's own frame (spec 007 §4a) and emitted as a rebinding of a `let mut` inside the lambda's `do` block, as T-P2-31
 * does for a function body. A builder of an outer frame that a lambda reads, updates or captures stays `TSL-E313`, and so
 * does a lambda's own builder that a closure nested in it reads, or that a record stores. A `genBlock` body is no such
 * frame (out of scope). The expected values are what Node computes, by running the fixture. */

const DIR = "packages/translate/test/fixtures/lambda-builders"
const REL = `${DIR}/input.ts`

const EXTRACTED = ["insideLambda", "upToEach", "distinctPerRow", "nested", "lastPlusRest", "pairs"]
const REFUSED_E313 = ["readByClosure", "pushedByCallback", "copiedByLambda", "readByInnerClosure", "storedInLambda"]

type Outcome = { readonly decl: string; readonly status: string; readonly codes?: readonly string[] }
type Fn = (...args: unknown[]) => unknown

async function fixture(): Promise<{ mod: TsirModule; outcomes: readonly Outcome[] }> {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  return { mod: program.modules.find((m) => m.path === REL) as TsirModule, outcomes }
}
const node = async (): Promise<Record<string, Fn>> => (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>

const num = (k: number): string => `(TsLean.JsNum.int (${Object.is(k, -0) ? 0 : k}))`
const nums = (xs: readonly number[]): string => `[${xs.map(num).join(", ")}]`
const numss = (xss: readonly (readonly number[])[]): string => `[${xss.map(nums).join(", ")}]`
const numsss = (xsss: readonly (readonly (readonly number[])[])[]): string => `[${xsss.map(numss).join(", ")}]`
const strss = (xss: readonly (readonly string[])[]): string => `[${xss.map((xs) => `[${xs.map((x) => `(TsLean.JsString.ofUtf16 ${JSON.stringify(x)})`).join(", ")}]`).join(", ")}]`
const ok = (call: string, expected: string): string => `#guard (match (${call}).run with | some (.ok v) => v == ${expected} | _ => false)`

function program(mod: TsirModule, guards: readonly string[]): string {
  const header = HEADER([mod]).split("\n").filter((l) => !l.startsWith("opaque ") && !l.startsWith("/-- `x:")).join("\n")
  return [header, moduleText(mod).join("\n"), `open ${prefixUnder(REL, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")
}

const fn = (mod: TsirModule, name: string): TsirFunction => mod.functions.find((f) => f.id === `v:${REL}#${name}`) as TsirFunction

/** The block body of the first lambda in `stmts` (walk order). */
function firstLambda(stmts: readonly TsirStmt[]): Extract<TsirExpr, { readonly k: "lambda" }> {
  let found: Extract<TsirExpr, { readonly k: "lambda" }> | undefined
  const visit = (node: unknown): void => {
    if (found !== undefined || node === null || typeof node !== "object") return
    if ((node as { k?: unknown }).k === "lambda" && Array.isArray((node as { body?: unknown }).body)) {
      found = node as Extract<TsirExpr, { readonly k: "lambda" }>
      return
    }
    for (const value of Object.values(node)) visit(value)
  }
  visit(stmts)
  if (found === undefined) throw new Error("no block-bodied lambda")
  return found
}

describe("owned local builders in a lambda body are rebindings in the lambda's frame (T-P2-140)", () => {
  it("a builder of the lambda's own frame extracts; one used from another frame stays TSL-E313", async () => {
    const { outcomes } = await fixture()
    const mine = new Map(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`)).map((o) => [o.decl.slice(`v:${REL}#`.length), o]))
    for (const name of EXTRACTED) expect([name, mine.get(name)?.status, mine.get(name)?.codes]).toEqual([name, "extracted", []])
    for (const name of REFUSED_E313) expect([name, mine.get(name)?.status, mine.get(name)?.codes]).toEqual([name, "refused", ["TSL-E313"]])
    expect(mine.size).toBe(EXTRACTED.length + REFUSED_E313.length)
  })

  it("each update is a rebinding of a `let mut` inside the lambda's `do` block, never a dropped library call", async () => {
    const { mod } = await fixture()
    const body = moduleText(mod).join("\n")
    expect(body).toMatch(/\(fun \(x : TsLean\.JsNum\) => do\n\s+let mut out := \(TsLean\.List\.ofArray \[\] : \(List TsLean\.JsNum\)\)\n\s+out := \(TsLean\.Array\.concat out \(TsLean\.List\.ofArray \[x\]\)\)\n\s+return out\)/)
    expect(body).toMatch(/let mut seen := \(TsLean\.JsSet\.ofValues \[\]\)\n\s+for w in row do\n\s+seen := \(TsLean\.JsSet\.add seen \(TsLean\.JsKey\.str w\)\)/)
    expect(body).toMatch(/out := \(TsLean\.Array\.concat \(TsLean\.List\.ofArray \[\(TsLean\.JsNum\.int 0\)\]\) out\)/)
    expect(body).toMatch(/let mut st := xs\n\s+let top := \(_root_\.List\.getLast\? st\)\n\s+st := \(_root_\.List\.dropLast st\)/)
    expect(body).toMatch(/let mut r := \(TsLean\.List\.ofArray \[\] : \(List TsLean\.JsNum\)\)\n\s+r := \(TsLean\.Array\.concat r \(TsLean\.List\.ofArray \[n, n\]\)\)/)
    // The loop inside the lambda carries the builder in its state.
    expect(body).toMatch(/let mut out := loop_\d+\.1/)
    expect(body).not.toMatch(/ext_es_(Array|Set)_prototype_(push|unshift|pop|add)_/)
  })

  it("type-checks with the real compiler and evaluates to the Node results", { timeout: 600000 }, async () => {
    const { mod } = await fixture()
    const js = await node()
    const guards: string[] = []
    for (const xs of [[], [1], [3, 1, 2]]) guards.push(ok(`insideLambda ${nums(xs)}`, numss(js.insideLambda!(xs) as number[][])))
    for (const ns of [[], [0], [3, 1, 0, 2]]) guards.push(ok(`upToEach ${nums(ns)}`, numss(js.upToEach!(ns) as number[][])))
    for (const rows of [[], [[]], [["a", "b", "a"], ["c"], ["d", "d", "d"]]]) guards.push(ok(`distinctPerRow ${strss(rows)}`, nums(js.distinctPerRow!(rows) as number[])))
    for (const xss of [[], [[]], [[1, 2], [3]]]) guards.push(ok(`nested ${numss(xss)}`, numsss(js.nested!(xss) as number[][][])))
    for (const xss of [[], [[]], [[4], [1, 2, 3], []]]) guards.push(ok(`lastPlusRest ${numss(xss)}`, nums(js.lastPlusRest!(xss) as number[])))
    for (const xs of [[], [5], [1, 2]]) guards.push(ok(`pairs ${nums(xs)}`, numss(js.pairs!(xs) as number[][])))
    // Node's values for the shapes the guards pin.
    expect(js.insideLambda!([3, 1, 2])).toEqual([[3], [1], [2]])
    expect(js.upToEach!([3, 1, 0])).toEqual([[0, 1, 2], [0], []])
    expect(js.distinctPerRow!([["a", "b", "a"], ["c"]])).toEqual([2, 1])
    expect(js.nested!([[1, 2], [3]])).toEqual([[[0, 1], [0, 2]], [[0, 3]]])
    expect(js.lastPlusRest!([[4], [1, 2, 3], []])).toEqual([40, 32, -1])
    expect(js.pairs!([1, 2])).toEqual([[1, 1], [2, 2]])
    const result = await lean(program(mod, guards), { name: "LambdaBuilders" })
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    expect(guards.length).toBe(18)
  })

  it("control: a guard that contradicts Node fails (a builder shared across the lambda's calls would accumulate)", { timeout: 600000 }, async () => {
    const { mod } = await fixture()
    const result = await lean(program(mod, [ok(`insideLambda ${nums([1, 2])}`, numss([[1], [1, 2]]))]), { name: "LambdaBuildersControl" })
    expect(result.status).not.toBe(0)
  })

  it("a `genBlock` body is no rebinding frame; a lambda inside a `genBlock` still is (front end and translator agree)", async () => {
    const { mod } = await fixture()
    const lambda = firstLambda(fn(mod, "insideLambda").body)
    const lambdaBody = lambda.body as readonly TsirStmt[]
    const push = (lambdaBody[1] as Extract<TsirStmt, { readonly k: "expr" }>).expr
    // The lambda's own statements, as the body of the function itself: admitted (T-P2-31) and rebound.
    expect(admittedLocalBuilders(lambdaBody).has(push)).toBe(true)
    expect(localBuilderRebindings({ body: lambdaBody }).has(push)).toBe(true)
    // The same statements as a `genBlock` body: neither admitted nor rebound.
    const inGen: TsirStmt[] = [{ k: "genBlock", lib: "pkg:effect/Effect#gen" as never, body: lambdaBody }]
    expect(admittedLocalBuilders(inGen).has(push)).toBe(false)
    expect(localBuilderRebindings({ body: inGen }).has(push)).toBe(false)
    // The lambda itself inside a `genBlock`: its block body is its own frame, on both sides.
    const lambdaInGen: TsirStmt[] = [{ k: "genBlock", lib: "pkg:effect/Effect#gen" as never, body: [{ k: "expr", expr: lambda }] }]
    expect(admittedLocalBuilders(lambdaInGen).has(push)).toBe(true)
    expect(localBuilderRebindings({ body: lambdaInGen }).has(push)).toBe(true)
  })

  it("a node kind the schema does not have is left to the emitter, which refuses it by name (D-05 Decision 1)", () => {
    const bogusStmt = { k: "bogusStmt" } as unknown as TsirStmt
    const bogusExpr: TsirStmt = { k: "expr", expr: { k: "bogusKind", type: { k: "num" } } as unknown as TsirExpr }
    expect(localBuilderRebindings({ body: [bogusStmt] }).size).toBe(0)
    expect(localBuilderRebindings({ body: [bogusExpr] }).size).toBe(0)
  })

  it("the translator reads the frames the front end admits: every rebinding is an admitted call, and back", async () => {
    const { mod } = await fixture()
    for (const name of EXTRACTED) {
      const body = fn(mod, name).body
      const rebound = [...localBuilderRebindings({ body }).keys()]
      const admitted = admittedLocalBuilders(body)
      expect([name, admitted.size > 0, rebound.length, rebound.every((call) => admitted.has(call))]).toEqual([name, true, admitted.size, true])
    }
  })
})
