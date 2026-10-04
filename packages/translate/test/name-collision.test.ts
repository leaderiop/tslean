import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirType } from "@ts-lean/tsir"
import { moduleDependencies, translateModules } from "../src/emit.ts"
import { callGraph, errorTypeName, mutualGroups, programFacts, throwingFunctions } from "../src/funs.ts"
import { namespacePrefix } from "../src/layout.ts"
import { HEADER, lean } from "./support/lean-probe.ts"
import { DEFAULT_LEAN_ROOT } from "../src/lean-names.ts"

/** T-BUG-04 (B4): a callee that is a LOCAL (`l:k`, a parameter or a lambda
 * bound in the body) is never a module declaration, whatever the module
 * declares under the same bare name. Three closures used to match callees by
 * name: the TSL-E507 "uses a refused declaration" closure, the thrower closure
 * (a function's ε) and recursion detection (`partial_fixpoint`). Each probe
 * is built by hand (the front-end's names are not under test), once with the
 * namesake in the same module and once in another one. */

const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const FN_TYPE: TsirType = { k: "fn", params: [NUM], result: NUM, throws: null }
const THUNK_TYPE: TsirType = { k: "fn", params: [], result: NUM, throws: null }
const SPAN = { file: "p.ts", start: 0, end: 0, line: 1, column: 1 }

const e = (k: Record<string, unknown>, type: TsirType = NUM): TsirExpr => ({ type, span: SPAN, ...k }) as unknown as TsirExpr
const lit = (value: number): TsirExpr => e({ k: "lit", value })
const variable = (ref: string, type: TsirType = NUM): TsirExpr => e({ k: "var", ref }, type)
const call = (callee: string, args: readonly TsirExpr[]): TsirExpr => e({ k: "call", callee, args })
const ret = (value: TsirExpr): unknown => ({ k: "return", value })

function fn(path: string, name: string, params: readonly [string, TsirType][], body: readonly unknown[], throws: TsirType | null = null): TsirModule["functions"][number] {
  return {
    id: `v:${path}#${name}`, name, exported: true, typeParams: [],
    params: params.map(([p, type]) => ({ id: `l:${p}`, name: p, type })),
    result: NUM, throws,
    effects: { throws: throws !== null, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] },
    ownership: null, body, span: SPAN, specs: null,
  } as unknown as TsirModule["functions"][number]
}
const mod = (path: string, functions: TsirModule["functions"]): TsirModule => ({ path, types: [], functions, constants: [], externals: [], assumptions: [] }) as unknown as TsirModule

/** `k(x)` the translator refuses: a library call with no facade row (TSL-E500). */
const refusedK = (path: string): TsirModule["functions"][number] =>
  fn(path, "k", [["x", NUM]], [ret(e({ k: "libCall", model: "lib:es/Math#nope", receiver: null, args: [variable("l:x")] }))])
/** `user(k)` calls its own parameter `k`. */
const callsOwnK = (path: string): TsirModule["functions"][number] => fn(path, "user", [["k", FN_TYPE]], [ret(call("l:k", [lit(1)]))])
/** `f()` throws. */
const throwingF = (path: string): TsirModule["functions"][number] => fn(path, "f", [], [{ k: "throw", value: e({ k: "lit", value: "boom" }, STR) }, ret(lit(0))], STR)
/** `user(f)` calls its own parameter `f`. */
const callsOwnF = (path: string): TsirModule["functions"][number] => fn(path, "user", [["f", THUNK_TYPE]], [ret(call("l:f", []))])
/** `f(n)` binds a local lambda `f` and calls it. */
const bindsLocalF = (path: string): TsirModule["functions"][number] =>
  fn(path, "f", [["n", NUM]], [
    { k: "let", id: "l:f", name: "f", type: FN_TYPE, mutable: false, init: e({ k: "lambda", params: [{ id: "l:y", name: "y", type: NUM }], body: variable("l:y"), captures: [] }, FN_TYPE) },
    ret(call("l:f", [variable("l:n")])),
  ])

const funsText = (modules: readonly TsirModule[], path: string): string =>
  translateModules(modules, { root: DEFAULT_LEAN_ROOT }).modules.find((t) => t.module.path === path)!.files[1]!.content
const defLine = (text: string, name: string): string | undefined => text.split("\n").find((l) => new RegExp(`^\\s*(partial )?def ${name}\\b`).test(l))

describe("a local callee never stands for a module declaration (T-BUG-04, B4)", () => {
  it("E507, same module: a local k beside a refused module k does not refuse its caller", () => {
    const modules = [mod("p.ts", [refusedK("p.ts"), callsOwnK("p.ts")])]
    const facts = programFacts(modules)
    expect(facts.refusals.get("v:p.ts#k")?.code).toBe("TSL-E500")
    expect(facts.refusals.has("v:p.ts#user")).toBe(false)
    const text = funsText(modules, "p.ts")
    expect(defLine(text, "user")).toBeDefined()
    expect(text).not.toMatch(/TSL-E507[^\n]*user/)
    expect(text).not.toContain("TSL-E507")
    // The edge by id is kept: a call of the refused module k itself is still refused.
    const direct = fn("p.ts", "user", [], [ret(call("v:p.ts#k", [lit(1)]))])
    const real = programFacts([mod("p.ts", [refusedK("p.ts"), direct])])
    expect(real.refusals.get("v:p.ts#user")).toEqual({ code: "TSL-E507", detail: "uses k, which the translator refused (TSL-E500)" })
    // A bare callee (hand-written TSIR) is the module's own declaration.
    const bare = fn("p.ts", "user", [], [ret(call("k", [lit(1)]))])
    expect(programFacts([mod("p.ts", [refusedK("p.ts"), bare])]).refusals.get("v:p.ts#user")?.code).toBe("TSL-E507")
  })

  it("E507, two modules: the refused k is in a.ts, the caller of its own k in b.ts", () => {
    const modules = [mod("a.ts", [refusedK("a.ts")]), mod("b.ts", [callsOwnK("b.ts")])]
    const facts = programFacts(modules)
    expect(facts.refusals.get("v:a.ts#k")?.code).toBe("TSL-E500")
    expect(facts.refusals.has("v:b.ts#user")).toBe(false)
    const text = funsText(modules, "b.ts")
    expect(defLine(text, "user")).toBeDefined()
    expect(text).not.toContain("TSL-E507")
  })

  it("thrower, same module: calling a local f beside a throwing module f stays generic in ε", () => {
    const m = mod("p.ts", [throwingF("p.ts"), callsOwnF("p.ts")])
    const facts = programFacts([m])
    expect([...throwingFunctions(m)]).toEqual(["f"])
    expect([...throwingFunctions(m, facts)]).toEqual(["f"])
    expect(errorTypeName(m.functions[1]!, undefined, throwingFunctions(m, facts))).toBeNull()
    const line = defLine(funsText([m], "p.ts"), "user")!
    expect(line).toContain("{ε : Type}")
    expect(line).not.toContain("TsLean.TslValue")
  })

  it("thrower, two modules: the throwing f is in a.ts, the caller of its own f in b.ts", () => {
    const a = mod("a.ts", [throwingF("a.ts")])
    const b = mod("b.ts", [callsOwnF("b.ts")])
    const facts = programFacts([a, b])
    expect([...facts.throwers].sort()).toEqual(["v:a.ts#f"])
    expect(throwingFunctions(b, facts).size).toBe(0)
    expect(throwingFunctions(b).size).toBe(0)
    const line = defLine(funsText([a, b], "b.ts"), "user")!
    expect(line).toContain("{ε : Type}")
    expect(line).not.toContain("TsLean.TslValue")
  })

  it("fixpoint, same module: a lambda bound to a local f is not a recursive call of the module f", () => {
    const m = mod("p.ts", [bindsLocalF("p.ts")])
    expect(callGraph(m).get("f")).toEqual([])
    expect(mutualGroups(m)).toEqual([["f"]])
    const text = funsText([m], "p.ts")
    expect(text).not.toContain("partial_fixpoint")
    expect(defLine(text, "f")).toBeDefined()
  })

  it("fixpoint, two modules: g's local f is no edge to a.ts's f, no recursion, and no import", () => {
    const a = mod("a.ts", [fn("a.ts", "f", [["n", NUM]], [ret(variable("l:n"))])])
    const g = fn("b.ts", "g", [["n", NUM]], [
      { k: "let", id: "l:f", name: "f", type: FN_TYPE, mutable: false, init: e({ k: "lambda", params: [{ id: "l:y", name: "y", type: NUM }], body: variable("l:y"), captures: [] }, FN_TYPE) },
      ret(call("l:f", [variable("l:n")])),
    ])
    const b = mod("b.ts", [g])
    expect(callGraph(b).get("g")).toEqual([])
    expect(mutualGroups(b)).toEqual([["g"]])
    expect(funsText([a, b], "b.ts")).not.toContain("partial_fixpoint")
    expect(moduleDependencies(b)).toEqual([])
    expect(translateModules([a, b], { root: DEFAULT_LEAN_ROOT }).modules.find((t) => t.module.path === "b.ts")!.dependencies).toEqual([])
  })

  it("elaborates in the real Lean compiler, and user answers what Node answers", { timeout: 600000 }, async () => {
    // Cases 1 and 3 in one module: k refused beside user(k), f throwing beside user(f).
    const userK = fn("p.ts", "userK", [["k", FN_TYPE]], [ret(call("l:k", [lit(1)]))])
    const userF = fn("p.ts", "userF", [["f", THUNK_TYPE]], [ret(call("l:f", []))])
    const modules = [mod("p.ts", [refusedK("p.ts"), userK, throwingF("p.ts"), userF])]
    const text = translateModules(modules, { root: DEFAULT_LEAN_ROOT }).modules.find((t) => t.module.path === "p.ts")!.files.map((f) => f.content).join("\n")
    const p = namespacePrefix("p.ts")
    // Node: userK(x => x + 1) = 2, userF(() => 7) = 7.
    const node = { userK: ((k: (x: number) => number) => k(1))((x) => x + 1), userF: ((f: () => number) => f())(() => 7) }
    expect(node).toEqual({ userK: 2, userF: 7 })
    const guards = [
      `#guard (match (${p}.userK (ε := Empty) (fun x => TsLean.JsNum.add x (TsLean.JsNum.int 1))).run with | some (.ok v) => decide (v = TsLean.JsNum.int ${node.userK}) | _ => false)`,
      `#guard (match (${p}.userF (ε := Empty) (fun _ => pure (TsLean.JsNum.int ${node.userF}))).run with | some (.ok v) => decide (v = TsLean.JsNum.int ${node.userF}) | _ => false)`,
    ]
    const result = await lean(`${HEADER(modules)}\n${text}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })
})
