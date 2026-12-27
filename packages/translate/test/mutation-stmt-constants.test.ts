import { describe, expect, it } from "vitest"
import type { TsirConst, TsirExpr, TsirExternal, TsirFunction, TsirStmt, TsirType } from "@ts-lean/tsir"
import { translate } from "../src/index.ts"
import { functionOf, moduleOf } from "./support/translate-one.ts"

/** In-process coverage of module-constant emission (`emitConstant`, `src/funs.ts`) for the Stryker run (T-P2-74). The same
 * rules are covered against Node and Lean by `constant-calls-function.test.ts`, which extracts with the front end and is
 * a SPAWNING_TESTS file the mutation run leaves out. Each case states a rule of T-OUT-15/16/18/19 (CCR-EL-228):
 * - the temporal dead zone (T-OUT-18): a constant whose initialiser reaches, at load, a constant or a non-hoisted
 *   function of the same module declared AFTER it (source position, then the module's list order) is `TSL-E502`; a
 *   lambda that is only stored is deferred; the argument, receiver and callee positions of a call are walked, a module
 *   declaration there in full; a literal `cond` test decides its branch; a constant only read is not walked;
 * - an initialiser that needs bindings is a value only when everything it reaches is total and pure (T-OUT-15): the
 *   first blocker in reference order is named; otherwise the `def` evaluates the computation (`Option.get … rfl`). */

const PATH = "input.ts"
const NUM: TsirType = { k: "num" }
const FN_TYPE: TsirType = { k: "fn", params: [], result: NUM, throws: null } as unknown as TsirType
const spanAt = (start: number) => ({ file: PATH, start, end: start + 1, line: 1, column: 1 })
const at = (start: number, e: Record<string, unknown>): TsirExpr => ({ span: spanAt(start), type: NUM, ...e }) as unknown as TsirExpr
const lit = (value: number): TsirExpr => at(0, { k: "lit", value })
const read = (name: string): TsirExpr => at(0, { k: "var", ref: `v:${PATH}#${name}` })
const callOf = (name: string, ...args: TsirExpr[]): TsirExpr => at(0, { k: "call", callee: `v:${PATH}#${name}`, args })
const add = (l: TsirExpr, r: TsirExpr): TsirExpr => at(0, { k: "num", op: "add", args: [l, r] })
const lambdaOf = (body: TsirExpr): TsirExpr => at(0, { k: "lambda", params: [], body, captures: [], type: FN_TYPE })
const cond = (test: TsirExpr, then: TsirExpr, other: TsirExpr): TsirExpr => at(0, { k: "cond", test, then, else: other })
const bool = (value: boolean): TsirExpr => at(0, { k: "lit", value, type: { k: "bool" } })
const ret = (value: TsirExpr): TsirStmt => ({ k: "return", value }) as TsirStmt

const constOf = (name: string, value: TsirExpr, start: number, type: TsirType = NUM): TsirConst =>
  ({ id: `v:${PATH}#${name}`, name, exported: true, type, value, span: spanAt(start) }) as unknown as TsirConst

interface FnFacts {
  readonly start?: number
  readonly hoisted?: boolean
  readonly throws?: boolean
  readonly async?: boolean
  readonly mutates?: readonly string[]
  readonly params?: Readonly<Record<string, TsirType>>
  readonly result?: TsirType
}
const fnOf = (name: string, body: readonly TsirStmt[], facts: FnFacts = {}): TsirFunction => {
  const base = functionOf(PATH, name, { params: facts.params ?? {}, result: facts.result ?? NUM, body }) as unknown as Record<string, unknown>
  const effects = base.effects as Record<string, unknown>
  return {
    ...base,
    span: spanAt(facts.start ?? 0),
    ...(facts.hoisted === true ? { hoisted: true } : {}),
    effects: { ...effects, throws: facts.throws === true, async: facts.async === true, mutatesParams: (facts.mutates ?? []).map((p) => `l:${p}`) },
    ownership: facts.mutates === undefined ? null : { ownedLocals: facts.mutates.map((p) => `l:${p}`), borrowedLocals: [], escapingLocals: [] },
  } as unknown as TsirFunction
}

interface Parts {
  readonly constants: readonly TsirConst[]
  readonly functions?: readonly TsirFunction[]
  readonly externals?: readonly TsirExternal[]
}
const translated = (parts: Parts) => translate([moduleOf(PATH, { constants: parts.constants, functions: parts.functions ?? [], externals: parts.externals ?? [] })])
/** The outcome of constant `name`: `emitted`, or `CODE: detail`. */
const outcomeOf = (name: string, parts: Parts): string => {
  const outcome = translated(parts).declarations.get(`v:${PATH}#${name}`)!
  return outcome.status === "refused" ? `${outcome.code}: ${outcome.detail}` : outcome.status
}
const DEAD = "TSL-E502: reads a constant declared after it (temporal dead zone): "
const reaches = (name: string, via: string | null = null): string =>
  `${DEAD}it reaches \`${name}\`, declared after it in the module (JavaScript evaluates the initialiser at its place in the load, when \`${name}\` is not yet initialised: a ReferenceError${via === null ? "" : `; reached through \`${via}\``})`
const FALLIBLE = "TSL-E502: has a fallible initialiser (not a pure term): "
const LEAVES = "TSL-E502: has an initialiser that leaves the verified model when the module loads: "

describe("the temporal dead zone (T-OUT-18): judged by source position", () => {
  it("a read of a constant declared after it is refused; one declared before is emitted", () => {
    expect(outcomeOf("C", { constants: [constOf("C", read("LATER"), 10), constOf("LATER", lit(1), 20)] })).toBe(reaches("LATER"))
    expect(outcomeOf("C", { constants: [constOf("EARLIER", lit(1), 5), constOf("C", read("EARLIER"), 10)] })).toBe("emitted")
  })

  it("constants of one statement share a span: the module's list order breaks the tie", () => {
    expect(outcomeOf("C", { constants: [constOf("C", read("LATER"), 10), constOf("LATER", lit(1), 10)] })).toBe(reaches("LATER"))
    expect(outcomeOf("C", { constants: [constOf("EARLIER", lit(1), 10), constOf("C", read("EARLIER"), 10)] })).toBe("emitted")
  })

  it("a read in any operand counts, a pure term as well as a binding initialiser", () => {
    expect(outcomeOf("C", { constants: [constOf("C", add(lit(1), read("LATER")), 10), constOf("LATER", lit(1), 20)] })).toBe(reaches("LATER"))
  })

  it("a non-hoisted function declared after it is in its dead zone, read or called; a hoisted one is not", () => {
    const later = fnOf("f", [ret(lit(1))], { start: 20 })
    expect(outcomeOf("C", { constants: [constOf("C", callOf("f"), 10)], functions: [later] })).toBe(reaches("f"))
    const fnRead = at(0, { k: "var", ref: `v:${PATH}#f`, type: FN_TYPE })
    expect(outcomeOf("C", { constants: [constOf("C", fnRead, 10, FN_TYPE)], functions: [later] })).toBe(reaches("f"))
    const hoisted = fnOf("f", [ret(lit(1))], { start: 20, hoisted: true })
    expect(outcomeOf("C", { constants: [constOf("C", callOf("f"), 10)], functions: [hoisted] })).toBe("emitted")
  })

  it("a called declaration is walked in full: what a hoisted callee reaches is judged at the constant's place, named through it", () => {
    const hoisted = fnOf("f", [ret(read("LATER"))], { start: 30, hoisted: true })
    expect(outcomeOf("C", { constants: [constOf("C", callOf("f"), 10), constOf("LATER", lit(1), 20)], functions: [hoisted] })).toBe(reaches("LATER", "f"))
    const chain = fnOf("g", [ret(callOf("f"))], { start: 5 })
    expect(outcomeOf("C", { constants: [constOf("C", callOf("g"), 10), constOf("LATER", lit(1), 20)], functions: [chain, hoisted] })).toBe(reaches("LATER", "f"))
  })

  it("a called constant is walked too (its value, lambdas included)", () => {
    const holder = constOf("H", lambdaOf(read("LATER")), 5, FN_TYPE)
    const caller = constOf("C", at(0, { k: "call", callee: `v:${PATH}#H`, args: [] }), 10)
    expect(outcomeOf("C", { constants: [holder, caller, constOf("LATER", lit(1), 20)] })).toBe(reaches("LATER", "H"))
  })

  it("a constant that is only read is not walked: it is judged on its own", () => {
    const earlier = constOf("E", read("LATER"), 5)
    expect(outcomeOf("C", { constants: [earlier, constOf("C", read("E"), 10), constOf("LATER", lit(1), 20)] })).not.toContain("temporal dead zone")
    expect(outcomeOf("E", { constants: [earlier, constOf("C", read("E"), 10), constOf("LATER", lit(1), 20)] })).toBe(reaches("LATER"))
  })

  it("a stored lambda is deferred; a lambda passed to a call may run at load", () => {
    const deferred = constOf("C", lambdaOf(read("LATER")), 10, FN_TYPE)
    expect(outcomeOf("C", { constants: [deferred, constOf("LATER", lit(1), 20)] })).not.toContain("temporal dead zone")
    const apply = fnOf("apply", [ret(lit(0))], { start: 5, params: { g: FN_TYPE } })
    const passed = constOf("C", callOf("apply", lambdaOf(read("LATER"))), 10)
    expect(outcomeOf("C", { constants: [passed, constOf("LATER", lit(1), 20)], functions: [apply] })).toBe(reaches("LATER"))
  })

  it("a literal test decides the branch; any other test may take either", () => {
    const pick = (test: TsirExpr): TsirConst => constOf("C", cond(test, read("E"), read("LATER")), 10)
    const others = [constOf("E", lit(1), 5), constOf("LATER", lit(2), 20)]
    expect(outcomeOf("C", { constants: [pick(bool(true)), ...others] })).toBe("emitted")
    expect(outcomeOf("C", { constants: [pick(bool(false)), ...others] })).toBe(reaches("LATER"))
    expect(outcomeOf("C", { constants: [pick(read("E")), ...others] })).toBe(reaches("LATER"))
    expect(outcomeOf("C", { constants: [pick(lit(1)), ...others] })).toBe(reaches("LATER"))
  })

  it("a declaration of another module is never in this module's dead zone, whatever its position", () => {
    const other = moduleOf("b.ts", {
      constants: [{ ...constOf("LATER", lit(1), 20), id: "v:b.ts#LATER" } as unknown as TsirConst],
      functions: [{ ...(fnOf("f", [ret(lit(1))], { start: 20 }) as unknown as Record<string, unknown>), id: "v:b.ts#f" } as unknown as TsirFunction],
    })
    const reader = constOf("C", add(at(0, { k: "var", ref: "v:b.ts#LATER" }), at(0, { k: "call", callee: "v:b.ts#f", args: [] })), 10)
    const t = translate([moduleOf(PATH, { constants: [reader] }), other])
    const outcome = t.declarations.get(`v:${PATH}#C`)!
    expect(outcome.status === "refused" ? outcome.detail : "emitted").not.toContain("temporal dead zone")
    expect(outcome.status === "refused" ? outcome.detail : "emitted").not.toContain("declared after it")
  })

  it("a read of itself is no dead zone (it is the reference cycle's)", () => {
    expect(outcomeOf("C", { constants: [constOf("C", read("C"), 10)] })).not.toContain("temporal dead zone")
  })
})

describe("a binding initialiser is a value only when what it reaches is total and pure (T-OUT-15)", () => {
  const before = (name: string, body: readonly TsirStmt[], facts: FnFacts = {}): TsirFunction => fnOf(name, body, { start: 5, ...facts })
  const callerOf = (callee: string): TsirConst => constOf("C", callOf(callee), 10)

  it("a call of a pure function declared before it is evaluated by the `def` (`Option.get` of the run, `rfl`)", () => {
    const t = translated({ constants: [callerOf("f")], functions: [before("f", [ret(lit(2))])] })
    const outcome = t.declarations.get(`v:${PATH}#C`)!
    expect(outcome.status).toBe("emitted")
    const text = t.files[t.modules.get(PATH)!.file]!
    const lines = text.split("\n")
    const start = lines.findIndex((l) => l.startsWith("def C : TsLean.JsNum :="))
    expect(lines.slice(start, start + 4)).toEqual(["def C : TsLean.JsNum :=", "  (_root_.Option.get", "    (((do", expect.stringMatching(/^ {6}\S/)])
    const end = lines.indexOf("    (by decide +kernel))", start)
    expect(lines[end - 1]).toBe("    ) : TsLean.JsResult _root_.Empty (TsLean.JsNum)).run.bind _root_.Except.toOption)")
    expect(lines[end - 2]).toMatch(/^ {6}pure /)
  })

  it("a callee that may throw", () => {
    expect(outcomeOf("C", { constants: [callerOf("f")], functions: [before("f", [ret(lit(1))], { throws: true })] })).toBe(
      `${FALLIBLE}it calls \`f\`, which may throw (JavaScript fails to load the module when an initialiser throws)`,
    )
  })

  it("a callee whose own callee's effect summary throws: the walk goes on and names the thrower", () => {
    const thrower = before("g", [ret(lit(1))], { throws: true })
    expect(outcomeOf("C", { constants: [callerOf("f")], functions: [before("f", [ret(callOf("g"))]), thrower] })).toBe(
      `${FALLIBLE}it calls \`g\`, which may throw (JavaScript fails to load the module when an initialiser throws)`,
    )
  })

  it("an opaque external, in the initialiser or reached through callees, is named by its id without `x:`", () => {
    const random: TsirExternal = { id: "x:Math.random", origin: { k: "lib", name: "Math.random" }, params: [], result: NUM, throws: null } as unknown as TsirExternal
    const ext = at(0, { k: "extCall", ext: "x:Math.random", args: [] })
    expect(outcomeOf("C", { constants: [constOf("C", ext, 10)], externals: [random] })).toBe(
      `${FALLIBLE}its initialiser calls an external library operation that has no model: \`Math.random\` (it has no value Lean can compute)`,
    )
    const f = before("f", [ret(ext)])
    expect(outcomeOf("C", { constants: [callerOf("f")], functions: [f], externals: [random] })).toBe(
      `${FALLIBLE}it calls \`f\`, which reaches an external library operation that has no model: \`Math.random\` (it has no value Lean can compute)`,
    )
    const g = before("g", [ret(add(lit(1), callOf("f")))])
    expect(outcomeOf("C", { constants: [callerOf("g")], functions: [g, f], externals: [random] })).toBe(
      `${FALLIBLE}it calls \`g\`, which reaches an external library operation that has no model: \`Math.random\` (it has no value Lean can compute)`,
    )
  })

  it("a callee that writes into its parameters", () => {
    const f = before("f", [{ k: "assign", target: { k: "local", local: "l:c" }, value: lit(1) } as unknown as TsirStmt, ret(lit(1))], { params: { c: NUM }, mutates: ["c"] })
    expect(outcomeOf("C", { constants: [constOf("C", callOf("f", lit(0)), 10)], functions: [f] })).toBe(`${FALLIBLE}it calls \`f\`, which writes into its parameters`)
  })

  it("a library call with no facade form in a callee is named by its model; a pure facade form is judged by the reference run", () => {
    const adapter = at(0, { k: "libCall", model: "lib:effect/Effect#runSync", form: null, receiver: null, args: [] })
    expect(outcomeOf("C", { constants: [callerOf("f")], functions: [before("f", [ret(adapter)])] })).toBe(
      `${FALLIBLE}it calls \`f\`, which uses the library call \`lib:effect/Effect#runSync\`, which has no facade form (it has no value Lean can compute)`,
    )
    const other = at(0, { k: "libCall", model: "lib:effect/Effect#runPromise", form: null, receiver: null, args: [] })
    expect(outcomeOf("C", { constants: [callerOf("f")], functions: [before("f", [{ k: "expr", expr: adapter } as TsirStmt, ret(other)])] })).toContain("the library call `lib:effect/Effect#runSync`")
    const floor = at(0, { k: "libCall", model: "lib:es/test#Math.floor", form: "Math.floor", receiver: null, args: [lit(2)] })
    expect(outcomeOf("C", { constants: [callerOf("f")], functions: [before("f", [ret(floor)])] })).not.toContain("library call")
  })

  it("an asynchronous callee", () => {
    expect(outcomeOf("C", { constants: [callerOf("f")], functions: [before("f", [ret(lit(1))], { async: true })] })).toBe(`${FALLIBLE}it calls \`f\`, which is asynchronous`)
  })

  it("a callee that contains a while loop, and a recursive one", () => {
    const loop = { k: "loop", kind: "while", init: [], cond: bool(false), update: [], body: [], label: null } as unknown as TsirStmt
    expect(outcomeOf("C", { constants: [callerOf("f")], functions: [before("f", [loop, ret(lit(1))])] })).toBe(
      `${FALLIBLE}it calls \`f\`, which contains a while loop (Lean cannot compute it)`,
    )
    const self = before("f", [{ k: "if", cond: bool(false), then: [ret(callOf("f"))], else: [ret(lit(1))] } as unknown as TsirStmt])
    expect(outcomeOf("C", { constants: [callerOf("f")], functions: [self] })).toBe(`${LEAVES}it calls \`f\`, which is recursive (a \`partial_fixpoint\`, not reduced by Lean)`)
  })

  it("a transitive callee is judged too, and a recursive group found in a later callee of the same module", () => {
    const self = before("g", [{ k: "if", cond: bool(false), then: [ret(callOf("g"))], else: [ret(lit(1))] } as unknown as TsirStmt])
    expect(outcomeOf("C", { constants: [callerOf("f")], functions: [before("f", [ret(callOf("g"))]), self] })).toBe(
      `${LEAVES}it calls \`g\`, which is recursive (a \`partial_fixpoint\`, not reduced by Lean)`,
    )
  })

  it("the same reasons are judged through a constant that holds the callee (T-P6-350)", () => {
    const through = (f: TsirFunction, externals: readonly TsirExternal[] = []): string =>
      outcomeOf("C", { constants: [constOf("held", read("f"), 5, FN_TYPE), constOf("C", add(callOf("held"), lit(1)), 10)], functions: [f], externals })
    const loop = { k: "loop", kind: "while", init: [], cond: bool(false), update: [], body: [], label: null } as unknown as TsirStmt
    const random: TsirExternal = { id: "x:Math.random", origin: { k: "lib", name: "Math.random" }, params: [], result: NUM, throws: null } as unknown as TsirExternal
    const adapter = at(0, { k: "libCall", model: "lib:effect/Effect#runSync", form: null, receiver: null, args: [] })
    expect(through(before("f", [ret(lit(1))]))).toBe("emitted")
    const writes = before("f", [{ k: "assign", target: { k: "local", local: "l:c" }, value: lit(1) } as unknown as TsirStmt, ret(lit(1))], { params: { c: NUM }, mutates: ["c"] })
    for (const [f, why] of [
      [before("f", [{ k: "if", cond: bool(false), then: [ret(callOf("f"))], else: [ret(lit(1))] } as unknown as TsirStmt]), "which is recursive"],
      [before("f", [loop, ret(lit(1))]), "loop is a `TsLean.Loop.run`"],
      [before("f", [ret(at(0, { k: "extCall", ext: "x:Math.random", args: [] }))]), "an external library operation"],
      [before("f", [ret(adapter)]), "runSync"],
      [before("f", [ret(lit(1))], { async: true }), "which is asynchronous"],
      [writes, "uses held, which the translator refused (TSL-E500)"],
    ] as const) expect(through(f, [random]), why).toContain(why)
  })

  it("a constant the callee reads is not followed (it is placed and checked on its own)", () => {
    const k = constOf("K", lit(3), 1)
    expect(outcomeOf("C", { constants: [k, callerOf("f")], functions: [before("f", [ret(read("K"))])] })).toBe("emitted")
  })

  it("a run that leaves the verified model is refused at the constant (T-OUT-17)", () => {
    expect(outcomeOf("C", { constants: [callerOf("f")], functions: [before("f", [ret(add(lit(0.5), lit(1)))])] })).toMatch(
      /^TSL-E502: has an initialiser that leaves the verified model when the module loads: /,
    )
  })

  it("a while loop in the initialiser itself (a lambda passed to a call)", () => {
    const loop = { k: "loop", kind: "while", init: [], cond: bool(false), update: [], body: [], label: null } as unknown as TsirStmt
    const body = at(0, { k: "lambda", params: [], body: [loop, ret(lit(1))], captures: [], type: FN_TYPE })
    const apply = before("apply", [ret(lit(0))], { params: { g: FN_TYPE } })
    expect(outcomeOf("C", { constants: [constOf("C", callOf("apply", body), 10)], functions: [apply] })).toBe(`${FALLIBLE}its initialiser contains a while loop (Lean cannot compute it)`)
  })
})
