import { describe, expect, it } from "vitest"
import { CLOCK_FORMS, clockConstantProblem, clockFormOf, clockReaders, clockUseProblem, clockUses } from "../src/clock.ts"
import type { TsirExpr, TsirModule, TsirStmt } from "../src/schema.ts"
import { builtinRef, builtinRow, FORM_IDS, formById, selectForm } from "../src/builtins/index.ts"

/** T-P6-60 (H-18): what reads the clock, and where a read has a position of its own (`src/clock.ts`). */

const SPAN = { file: "m.ts", start: 0, end: 0, line: 1, column: 1 }
const NUM = { k: "num" } as const
const e = (k: string, rest: object): TsirExpr => ({ k, type: NUM, span: SPAN, ...rest }) as unknown as TsirExpr
const read = (): TsirExpr => e("libCall", { model: "lib:es/DateConstructor#now", form: "Date.now", receiver: null, args: [] })
const fresh = (): TsirExpr => e("libCall", { model: "lib:es/Date#constructor", form: "Date.new:now", receiver: null, args: [] })
const one = e("lit", { value: 1 })
const call = (name: string, ...args: TsirExpr[]): TsirExpr => e("call", { callee: `v:m.ts#${name}`, args })
const value = (name: string): TsirExpr => e("var", { ref: `v:m.ts#${name}` })
const lambda = (body: TsirExpr | readonly TsirStmt[]): TsirExpr => e("lambda", { params: [], captures: [], body })
const s = (k: string, rest: object): TsirStmt => ({ k, ...rest }) as unknown as TsirStmt
const run = (expr: TsirExpr): TsirStmt => s("expr", { expr })
const loop = (parts: { init?: readonly TsirStmt[]; cond?: TsirExpr | null; update?: readonly TsirStmt[]; body?: readonly TsirStmt[] }): TsirStmt =>
  s("loop", { kind: "for", init: [], cond: null, update: [], body: [], label: null, ...parts })
const module = (bodies: Readonly<Record<string, readonly TsirStmt[]>>, path = "m.ts"): TsirModule =>
  ({ path, functions: Object.entries(bodies).map(([name, body]) => ({ id: `v:${path}#${name}`, body })), constants: [], types: [] }) as unknown as TsirModule

describe("clock reads (T-P6-60)", () => {
  it("the forms are the catalogue's, each selected for a call of no argument only", () => {
    expect([...CLOCK_FORMS].every((f) => (FORM_IDS as readonly string[]).includes(f))).toBe(true)
    expect([clockFormOf(read()), clockFormOf(fresh()), clockFormOf(one), clockFormOf(e("libCall", { model: "lib:es/Math#floor", form: "Math.floor", receiver: null, args: [one] })), clockFormOf(e("libCall", { model: "pkg:effect/Effect#gen", form: null, receiver: null, args: [] }))]).toEqual(["Date.now", "Date.new:now", undefined, undefined, undefined])
    const types = { resolve: <T,>(t: T): T => t }
    const now = builtinRow(builtinRef("lib:es/DateConstructor#now" as never)!)
    expect(selectForm(now, { receiver: null, args: [], result: NUM }, types)).toMatchObject({ k: "form", form: { id: "Date.now" } })
    expect(selectForm(now, { receiver: NUM, args: [], result: NUM }, types).k).toBe("unmodelled")
    expect(selectForm(now, { receiver: null, args: [NUM], result: NUM }, types).k).toBe("unmodelled")
    expect(formById("Date.new:now").accepts({ receiver: NUM, args: [], result: NUM }, types)).toContain("not on a receiver")
    expect(formById("Date.new:now").accepts({ receiver: null, args: [], result: NUM }, types)).toContain("not the modelled `Date`")
  })

  it("the readers are closed over calls and values, across modules and cycles; a lambda's read is the function's", () => {
    const a = module({ now: [run(read())], cb: [run(lambda(read()))], byCall: [run(call("now"))], byValue: [run(value("now"))], even: [run(call("odd"))], odd: [run(call("even")), run(call("byCall"))], plain: [run(call("other")), run(one)], other: [] })
    const b = { ...module({}, "n.ts"), functions: [{ id: "v:n.ts#far", body: [run(call("odd"))] }] } as unknown as TsirModule
    expect([...clockReaders([b, a])].sort()).toEqual(["byCall", "byValue", "cb", "even", "now", "odd"].map((n) => `v:m.ts#${n}`).concat("v:n.ts#far"))
  })

  it("a use is `once`, in a `loop` or `deferred`; an iterable and an initialiser run once; a function value in a loop, or holding one, is deferred", () => {
    const readers = new Set(["v:m.ts#now"])
    const places = (...body: readonly TsirStmt[]): string[] => clockUses(body, readers).map((u) => `${u.k}:${u.place}`)
    expect(places(run(read()), run(call("now")), run(call("other", read())))).toEqual(["read:once", "call:once", "read:once"])
    expect(places(loop({ init: [run(read())] }))).toEqual(["read:once"])
    expect(places(loop({ cond: read() }))).toEqual(["read:loop"])
    expect(places(loop({ update: [run(read())] }))).toEqual(["read:loop"])
    expect(places(loop({ body: [s("if", { cond: read(), then: [run(call("now"))], else: [] })] }))).toEqual(["read:loop", "call:loop"])
    expect(places(loop({ body: [loop({ init: [run(read())] })] }))).toEqual(["read:loop"])
    expect(places(s("forOf", { binding: "l:x", iterable: read(), body: [run(read())] }))).toEqual(["read:once", "read:loop"])
    expect(places(run(lambda(read())))).toEqual(["read:deferred"])
    expect(places(run(lambda([loop({ body: [run(read())] })])))).toEqual(["read:deferred"])
    expect(places(loop({ body: [run(lambda(read()))] }))).toEqual(["read:deferred"])
    expect(places(s("genBlock", { body: [run(read())] }))).toEqual(["read:deferred"])
    expect(places(run(value("now")), run(value("other")))).toEqual(["value:once"])
    // the same node at two places is two uses
    const shared = read()
    expect(places(run(shared), run(shared))).toEqual(["read:once", "read:once"])
  })

  it("only a `once` read or call has a position; every refusal names the use", () => {
    const readers = new Set(["v:m.ts#now"])
    const problem = (body: TsirStmt): string | null => clockUseProblem(clockUses([body], readers)[0]!)
    expect(problem(run(read()))).toBeNull()
    expect(problem(run(call("now")))).toBeNull()
    expect(problem(loop({ body: [run(fresh())] }))).toMatch(/^`new Date\(\)` reads the host clock in a loop/)
    expect(problem(run(lambda(call("now"))))).toMatch(/^`now`, which reads the host clock, is called in a function value/)
    expect(problem(run(value("now")))).toMatch(/^`now`, which reads the host clock, is used as a function value/)
    expect(clockConstantProblem(clockUses(read(), readers)[0]!)).toMatch(/^`Date\.now\(\)` reads the host clock in the initialiser of a module constant/)
  })
})
