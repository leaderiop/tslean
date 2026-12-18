import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirFunction, TsirStmt } from "@ts-lean/tsir"
import { extractCached } from "./support/extract-cache.ts"

/** T-P6-31: a parameter with a default value (`x: T = e`) was refused `TSL-E230` (T-P0-37: the initializer was dropped,
 * so an omitted or `undefined` argument did not select it). It is now lowered as ECMA-262 §10.2.11 defines it: at the
 * call the parameter is `T | undefined` (the checker's parameter type, an `option` whose absent value is `undefined`,
 * under the synthesized id `l:x'`), and the body binds `x` to `x' ?? e` at its head, in parameter order, so `e` is
 * evaluated at each call, after the earlier parameters, and only when the argument is `undefined`. `null` never
 * selects the default: a type that admits it is `T | null | undefined` at the call, refused `TSL-E123`.
 *
 * The Node half of the agreement is here (what JavaScript does with `f()`, `f(undefined)`, `f(null)`, a default
 * reading an earlier parameter, a default with a side effect); the Lean half, every extracted probe `#guard`-evaluated
 * against Node, is `packages/translate/test/default-parameter-values.test.ts`. */

const DIR = "packages/front/test/fixtures/default-parameter-values"
const TSCONFIG = `${DIR}/tsconfig.json`
const INPUT = `${DIR}/input.ts`
const REFUSED = `${DIR}/refused.ts`
const METHOD = `${DIR}/method.ts`

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

type Fn = (...args: unknown[]) => unknown

const load = () => extractCached(TSCONFIG, repositoryRoot())
const outcome = async (file: string, name: string) => (await load()).outcomes.find((o) => o.decl === `v:${file}#${name}`)
const fn = async (name: string): Promise<TsirFunction> => {
  const found = (await load()).program.modules.flatMap((m) => m.functions).find((f) => f.name === name)
  if (found === undefined) throw new Error(`${name} is not extracted`)
  return found
}
const node = async (file: string): Promise<Record<string, Fn>> => (await import(pathToFileURL(join(repositoryRoot(), file)).href)) as Record<string, Fn>

const OPTION_NUM = { k: "option", some: { k: "num" }, none: "undef" }

/** The head binding `let <name> := <arg> ?? <default>` of a defaulted parameter. */
function headBinding(statement: TsirStmt | undefined): { readonly id: string; readonly arg: string; readonly fallback: TsirExpr; readonly type: unknown; readonly mutable: boolean } {
  if (statement?.k !== "let" || statement.init?.k !== "logic" || statement.init.op !== "nullish" || statement.init.l.k !== "var") {
    throw new Error(`not a default binding: ${JSON.stringify(statement)}`)
  }
  return { id: statement.id, arg: statement.init.l.ref, fallback: statement.init.r, type: statement.type, mutable: statement.mutable }
}

describe("a parameter with a default value lowers to `T | undefined` and a head binding `x' ?? e` (T-P6-31)", () => {
  it("Node: an omitted argument and `undefined` select the default, `null` and a given value do not", async () => {
    const js = await node(INPUT)
    expect([js.inc!(3), js.inc!(3, undefined), js.inc!(3, 4)]).toEqual([4, 4, 7])
    // `3 + null` is 3: `null` is passed through, never replaced by the default 1.
    expect(js.inc!(3, null)).toBe(3)
    const refused = await node(REFUSED)
    expect([refused.nullable!(), refused.nullable!(undefined), refused.nullable!(null)]).toEqual([false, false, true])
  })

  it("Node: a default reads the earlier parameters and is evaluated at each call, only when selected", async () => {
    const js = await node(INPUT)
    expect([js.width!(1), js.width!(5), js.width!(1, 3)]).toEqual([10, 10, 2])
    expect([js.pair!(), js.pair!(5), js.pair!(undefined, 1)]).toEqual([206, 515, 201])
    // `[n, n]` is built per call from that call's `n`.
    expect([js.seed!(1), js.seed!(7)]).toEqual([21, 27])
    // The throwing default runs only for the call that omits the argument.
    expect(js.needGiven!(3)).toBe(6)
    expect(js.needOmitted!(3)).toBe(-3)
    expect(() => js.need!()).toThrow("missing")
  })

  it("every probe of the fixture is extracted, the callers included", async () => {
    const { outcomes } = await load()
    const probes = outcomes.filter((o) => (o.decl as string).startsWith(`v:${INPUT}#`))
    expect(probes.length).toBeGreaterThan(25)
    for (const o of probes) expect({ decl: o.decl, status: o.status }).toEqual({ decl: o.decl, status: "extracted" })
    expect((await outcome(METHOD, "Tally.add"))?.status).toBe("extracted")
  })

  it("the parameter is `T | undefined` under a synthesized id, and the body binds the source name to `x' ?? e`", async () => {
    const inc = await fn("inc")
    expect(inc.params).toEqual([
      { id: "l:x", name: "x", type: { k: "num" } },
      { id: "l:step'", name: "step", type: OPTION_NUM },
    ])
    const head = headBinding(inc.body[0])
    expect(head).toMatchObject({ id: "l:step", arg: "l:step'", type: { k: "num" }, mutable: false })
    expect(head.fallback).toMatchObject({ k: "lit", value: 1 })
    // The body reads the binding, never the boundary parameter.
    expect(JSON.stringify(inc.body.slice(1))).toContain('"ref":"l:step"')
    expect(JSON.stringify(inc.body.slice(1))).not.toContain("l:step'")
  })

  it("defaults bind in parameter order, and a later default reads the earlier binding", async () => {
    const pair = await fn("pair")
    expect(pair.params.map((p) => p.id)).toEqual(["l:a'", "l:b'"])
    const [a, b] = [headBinding(pair.body[0]), headBinding(pair.body[1])]
    expect([a.id, b.id]).toEqual(["l:a", "l:b"])
    expect(JSON.stringify(b.fallback)).toContain('"ref":"l:a"')
    expect(JSON.stringify(b.fallback)).not.toContain("l:a'")
    const width = await fn("width")
    expect(JSON.stringify(headBinding(width.body[0]).fallback)).toContain('"ref":"l:lo"')
  })

  it("a parameter already typed `T | undefined` keeps that type at the call; the body reads `T`", async () => {
    const optTyped = await fn("optTyped")
    expect(optTyped.params[0]?.type).toEqual(OPTION_NUM)
    expect(headBinding(optTyped.body[0]).type).toEqual({ k: "num" })
  })

  it("an initializer that may be `undefined` leaves the body reading `T | undefined`", async () => {
    const maybe = headBinding((await fn("maybeDefault")).body[0])
    expect(maybe.type).toEqual(OPTION_NUM)
    expect(maybe.fallback).toMatchObject({ k: "call" })
  })

  it("an initializer that IS `undefined` (TSIR `undef`) leaves the body reading `T | undefined` too", async () => {
    const rev = await fn("revUndef")
    expect(rev.params[0]?.type).toEqual(OPTION_NUM)
    const binding = headBinding(rev.body[0])
    expect(binding.type).toEqual(OPTION_NUM)
    expect(binding.fallback).toMatchObject({ type: { k: "undef" } })
  })

  it("a lambda captures the enclosing locals its defaults read, before the body's, each once", async () => {
    const captures = async (name: string): Promise<readonly string[]> => {
      const local = (await fn(name)).body[0]
      if (local?.k !== "let" || local.init?.k !== "lambda") throw new Error(`${name} does not bind a lambda`)
      return local.init.captures.map(String)
    }
    // `n` is named only in the default `(k: number = n)`: the lowered head binding `let k := k' ?? n` reads it.
    expect(await captures("localBlockDefault")).toEqual(["l:n"])
    expect(await captures("localDefault")).toEqual(["l:n"])
    expect(await captures("localOrderDefault")).toEqual(["l:b", "l:a"])
  })

  it("a `this` parameter is skipped: the defaulted parameter reads its type at its position in the signature", async () => {
    expect((await fn("thisDefault")).params).toEqual([
      { id: "l:x", name: "x", type: { k: "num" } },
      { id: "l:k'", name: "k", type: OPTION_NUM },
    ])
    const local = (await fn("fnExprDefault")).body[0]
    if (local?.k !== "let" || local.init?.k !== "lambda") throw new Error("fnExprDefault does not bind a lambda")
    expect(local.init.params).toEqual([{ id: "l:k'", name: "k", type: OPTION_NUM }])
  })

  it("a reassigned defaulted parameter is a mutable binding", async () => {
    expect(headBinding((await fn("countdown")).body[0]).mutable).toBe(true)
  })

  it("a lambda: an expression body becomes the block that binds the default and returns the expression", async () => {
    const scale = await fn("scale")
    expect(scale.params.map((p) => p.type)).toEqual([{ k: "num" }, OPTION_NUM])
    const local = (await fn("localDefault")).body[0]
    if (local?.k !== "let" || local.init?.k !== "lambda") throw new Error("localDefault does not bind a lambda")
    const lambda = local.init
    expect(lambda.params).toEqual([{ id: "l:k'", name: "k", type: OPTION_NUM }])
    if (!Array.isArray(lambda.body)) throw new Error("the lambda body is not a block")
    const body = lambda.body as readonly TsirStmt[]
    expect(headBinding(body[0])).toMatchObject({ id: "l:k", arg: "l:k'" })
    expect(body[1]?.k).toBe("return")
    // The lambda's `fn` type, and the local's, take the option at the call (the checker's parameter type).
    expect(lambda.type).toMatchObject({ k: "fn", params: [OPTION_NUM] })
    expect(local.type).toMatchObject({ k: "fn", params: [OPTION_NUM] })
  })

  it("a method's defaulted parameter follows its receiver", async () => {
    const add = await fn("Tally.add")
    expect(add.params.map((p) => p.id)).toEqual(["l:self", "l:a", "l:b'"])
    expect(add.params[2]?.type).toEqual(OPTION_NUM)
    expect(headBinding(add.body[0]).id).toBe("l:b")
  })

  it("a call that omits the argument passes only the given ones (the translator pads `none` from the signature, T-FLOW-27)", async () => {
    const ret = (await fn("incOmit")).body[0]
    expect(ret?.k === "return" && ret.value?.k === "call" ? ret.value.args.length : -1).toBe(1)
  })

  it("what stays refused is refused by its own kind", async () => {
    const { program } = await load()
    // `T | null` with a default is `T | null | undefined` at the call: the option of both nils since T-P6-56 (TSL-E123
    // before), lowered as `x' === undefined ? d : x'` (`null` passes through); its Lean rows are
    // `null-and-undefined-option.test.ts`'s.
    expect((await outcome(REFUSED, "nullable"))?.status).toBe("extracted")
    // A refused default expression keeps its own code, located at the expression.
    expect((await outcome(REFUSED, "badDefault"))?.codes).toEqual(["TSL-E214"])
    const bad = program.diagnostics.find((d) => d.code === "TSL-E214" && d.span.file === REFUSED)
    expect(bad?.span.line).toBe(9)
    // A destructuring parameter with a default composes with T-P6-45: `pat' ?? d` first, then the pattern reads it.
    expect(await outcome(REFUSED, "patterned")).toMatchObject({ status: "extracted", codes: [] })
    // `unknown` has no `T | undefined` option the model can test.
    expect((await outcome(REFUSED, "unknownDefault"))?.codes).toEqual(["TSL-E230"])
    expect(program.diagnostics.some((d) => d.code === "TSL-E230" && d.span.file === REFUSED && d.message.includes("parameter `x` has a default value, but its type does not map to `T | undefined`"))).toBe(true)
    // The binding may be the caller's value: writes into it are refused as for any local that may share it.
    expect((await outcome(REFUSED, "writeDefault"))?.codes).toEqual(["TSL-E314"])
    expect((await outcome(REFUSED, "pushDefault"))?.codes).toEqual(["TSL-E313"])
    // A lambda that assigns its own defaulted parameter is refused as for any lambda parameter.
    expect((await outcome(REFUSED, "lambdaWrite"))?.codes).toEqual(["TSL-E230"])
    // A local read only in a lambda's default escapes at the closure's creation, as one its body reads (review F1).
    expect((await outcome(REFUSED, "captureInBody"))?.codes).toEqual(["TSL-E313"])
    expect((await outcome(REFUSED, "captureOnlyInDefault"))?.codes).toEqual((await outcome(REFUSED, "captureInBody"))?.codes)
    expect(program.diagnostics.some((d) => d.message.includes('the lambda assigns its own parameter "k"'))).toBe(true)
    // No declaration is refused for having a default value any more.
    expect(program.diagnostics.some((d) => d.message.includes("the initializer is not modelled"))).toBe(false)
  })
})
