import { expect, it } from "vitest"
import type { TsirExpr, TsirFunction, TsirStmt, TsirType } from "@ts-lean/tsir"
import { lostNil } from "../src/instance-nils.ts"
import { translate } from "../src/translation.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { runsAsNode } from "./support/runs-as-node.ts"

/** T-P6-774: a nil that is there is not taken for a value, or for one that is absent, whatever the type argument leaves of the constraint. */

const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/instance-nils"

it("the reads that keep every nil they are written for, and those without a type parameter, give Node's value in the real Lean compiler", { timeout: 900000 }, async () => {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.status === "refused")).toEqual([])
  const input = program.modules.find((m) => m.path === `${DIR}/input.ts`)!
  const run = input.functions.filter((fn) => fn.exported && fn.instanceOf === undefined).map((fn) => fn.name)
  expect(run).toHaveLength(34)
  const { agrees, wrong } = await runsAsNode([input], DIR, ["input"], { input: run })
  expect(agrees.output).not.toContain("error")
  expect(agrees.status).toBe(0)
  expectRejected(wrong, FALSE_GUARD)
})

it("an instance that leaves only a nil, or one of two, is refused by name with the read, and so is `null | undefined` against `null`", async () => {
  const path = `${DIR}/refused.ts`
  const { program } = await recorded(`${DIR}/tsconfig.json`)
  const module = program.modules.find((m) => m.path === path)!
  const { declarations, defects } = translate([module])
  expect(defects).toEqual([])
  const why = (name: string): string => { const d = declarations.get(`v:${path}#${name}`)!; return d.status === "refused" ? `${d.code} ${d.detail}` : d.status }
  const instances = module.functions.filter((fn) => fn.instanceOf !== undefined)
  expect(instances.length).toBeGreaterThan(15)
  const said = Object.fromEntries(instances.map((fn) => [fn.name, why(fn.name)]))
  expect(Object.entries(said).filter(([, text]) => !/^TSL-E500 the read `.+` of an instance of the generic function `\w+` has no emission/.test(text))).toEqual([])
  const of = (generic: string): readonly string[] => instances.filter((fn) => fn.instanceOf!.name === generic).map((fn) => /leaves (only [\w ]+),/.exec(said[fn.name]!)![1]!)
  expect([of("orNull"), of("both")]).toEqual([["only the nil"], ["only the nil"]])
  expect([of("nullInALoop"), of("chainedNull")]).toEqual([["only one of them"], ["only one of them"]])
  expect(said[instances.find((fn) => fn.instanceOf!.name === "chained")!.name]).toContain("`.a`")
  const nil = /^TSL-E500 a comparison with `null` of a value that is `null \| undefined`/
  expect(["plainNull", "plainNotNull", "plainChain"].filter((name) => !nil.test(why(name)))).toEqual([])
  expect(module.functions.filter((fn) => fn.exported && fn.instanceOf === undefined).map((fn) => fn.name).filter((name) => !why(name).startsWith("TSL-E5"))).toEqual([])
})

/** The rule alone, for the places that another refusal reaches first today, or that no source reaches. */
it("the place of a read is what the local, the callee, the field or the member was declared at", () => {
  const num: TsirType = { k: "num" }, undef: TsirType = { k: "undef" }
  const or = (none: "undef" | "null" | "both", some: TsirType = num): TsirType => ({ k: "option", some, none })
  const ref = (id: string, type: TsirType): TsirExpr => ({ k: "var", ref: id, type }) as unknown as TsirExpr
  const record = (id: string, a: TsirType) => [id, { k: "record", id, name: id, fields: [{ name: "a", type: a, optional: false }] }] as const
  const decls = new Map([record("Nil", undef), record("Null", or("null")), record("Wide", or("undef"))]) as never
  const at = (id: string): TsirType => ({ k: "ref", decl: id, args: [] }) as unknown as TsirType
  const lost = (body: readonly unknown[], params: Readonly<Record<string, TsirType>> = {}, instance = true): string | undefined =>
    lostNil({ id: "v:a.ts#f", name: "f", params: Object.entries(params).map(([id, type]) => ({ id, name: id, type })), result: num, body: body as readonly TsirStmt[], ...(instance ? { instanceOf: { name: "f" } } : {}) } as unknown as TsirFunction, decls)
  const read = (value: TsirExpr): unknown => ({ k: "return", value })
  const field = (obj: TsirExpr, type: TsirType): TsirExpr => ({ k: "field", obj, name: "a", type }) as unknown as TsirExpr
  const first = (arr: TsirExpr, type: TsirType): TsirExpr => ({ k: "index", arr, index: { k: "lit", value: 0, type: num }, type }) as unknown as TsirExpr
  const call = (callee: string, type: TsirType): TsirExpr => ({ k: "call", callee, args: [], type }) as unknown as TsirExpr
  const set = (elem: TsirType): TsirType => ({ k: "set", elem }) as unknown as TsirType
  const loop = (iterable: TsirExpr, body: unknown): unknown => ({ k: "forOf", binding: "v", iterable, body: [body] })
  const cast = (arg: TsirExpr, type: TsirType): TsirExpr => ({ k: "assumeCast", arg, to: type, type }) as unknown as TsirExpr
  const list = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: true })
  const only = "only the nil", one = "only one of them"
  // Read from what does not say it: the variable of a loop and of a lambda, a chain, a cast, an element.
  const inLoop = (held: TsirType, asked: TsirType, instance = true): string | undefined => lost([loop(ref("x", list(held)), read(ref("v", asked)))], { x: list(held) }, instance)
  expect(inLoop(undef, or("undef"))).toContain(only)
  expect(inLoop(undef, or("undef"), false)).toBeUndefined()
  expect(inLoop({ k: "void" }, or("undef"))).toContain(only)
  expect(inLoop(set(undef), set(or("undef")))).toContain(only)
  expect(inLoop({ k: "map", key: num, value: undef } as unknown as TsirType, { k: "map", key: num, value: or("undef") } as unknown as TsirType)).toContain(only)
  expect(inLoop({ k: "fn", params: [], result: undef } as unknown as TsirType, { k: "fn", params: [], result: or("undef") } as unknown as TsirType)).toContain(only)
  expect(inLoop({ k: "tuple", elems: [num, undef], readonly: true }, { k: "tuple", elems: [num, or("undef")], readonly: true })).toContain(only)
  expect(inLoop(at("Nil"), at("Wide"))).toContain(only)
  // A place without a nil: every value it has is one of the read.
  expect(inLoop(num, or("undef"))).toBeUndefined()
  expect(lost([read({ k: "lambda", params: [{ id: "p", name: "p", type: undef }], body: [read(ref("p", or("undef")))], type: { k: "fn", params: [undef], result: num } } as unknown as TsirExpr)])).toContain(only)
  expect(lost([read(cast(ref("x", list(undef)), list(or("undef"))))], { x: list(undef) })).toContain(only)
  expect(lost([read(cast(ref("x", undef), or("undef")))], { x: undef })).toBeUndefined()
  expect(lost([read(first(ref("x", list(undef)), or("undef")))], { x: list(undef) })).toContain(only)
  // Behind `?.`, where the read can also find nothing: `undefined` is among what it says.
  const tuple = (elem: TsirType): TsirType => ({ k: "tuple", elems: [elem], readonly: true })
  const fn = (result: TsirType): TsirType => ({ k: "fn", params: [], result }) as unknown as TsirType
  const chained = (receiver: TsirType, of: (x: TsirExpr) => TsirExpr): string | undefined => lost([read(of(ref("x", or("undef", receiver))))], { x: or("undef", receiver) })
  expect(chained(at("Nil"), (x) => field(x, or("undef")))).toContain(only)
  expect(chained(at("Null"), (x) => field(x, or("both")))).toBeUndefined()
  expect(chained(tuple(undef), (x) => first(x, or("undef")))).toContain(only)
  expect(chained(tuple(or("null")), (x) => first(x, or("both")))).toBeUndefined()
  expect(chained(list(num), (x) => first(x, or("both")))).toContain(one)
  expect(chained(fn(undef), () => call("x", or("undef")))).toContain(only)
  expect(chained(fn(or("null")), () => call("x", or("both")))).toBeUndefined()
  const maybe = or("undef", fn(undef))
  expect(lost([{ k: "let", id: "g", name: "g", mutable: false, type: maybe, init: ref("z", maybe) }, read(call("g", or("undef")))])).toContain(only)
  // Converted from the type of the place: a local, a parameter, a field, a member of a tuple, a call, an element that has other values.
  expect(lost([read(ref("x", or("undef")))], { x: undef })).toBeUndefined()
  expect(lost([read(field(ref("x", at("Nil")), or("undef")))], { x: at("Nil") })).toBeUndefined()
  expect(lost([read(first(ref("x", tuple(undef)), or("undef")))], { x: tuple(undef) })).toBeUndefined()
  expect(lost([read(call("x", or("undef")))], { x: fn(undef) })).toBeUndefined()
  expect(lost([read(call("v:a.ts#g", or("undef")))])).toBeUndefined()
  expect(lost([read(first(ref("x", list(num)), or("both")))], { x: list(num) })).toBeUndefined()
})
