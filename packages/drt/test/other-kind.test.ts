import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { type TsirType, type TsirTypeDecl, type TypeTable, typeTable, valueCodec } from "@ts-lean/tsir"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { calledWith } from "../src/as-called.ts"
import { dictionariesIn, disguises } from "../src/other-kind.ts"
import type { DrtCase } from "../src/run.ts"
import { openTsRunner } from "../src/tsrunner.ts"
import type { TsOutcome, TsRunner } from "../src/tsrunner.ts"

/* T-P6-843: which values a case hands in as a function, a list or a text. The worker makes them, and gives the records back
 * (`packages/cli/test/drt-blind-spots.test.ts` has the whole run). */

const NUM: TsirType = { k: "num" }
const LIST: TsirType = { k: "array", elem: NUM, readonly: true }

describe("which records are handed in as another kind of value (T-P6-843)", () => {
  it("a record is a function and a list by turns", () => {
    const o = { id: 1 }
    expect([disguises([o], [], LIST, 0), disguises([o], [], LIST, 1)]).toEqual([[{ of: o, as: "function" }], [{ of: o, as: "list" }]])
  })
  it("`length` alone: a list of that length, and a text where the answer is a primitive", () => {
    const o = { length: 3 }
    expect([disguises([o], [], NUM, 0), disguises([o], [], { k: "option", none: "undef", some: NUM }, 0), disguises([o], [], NUM, 1), disguises([o], [], LIST, 0), disguises([o], [], { k: "option", none: "undef", some: LIST }, 0)].map(([d]) => d?.as)).toEqual(["text", "text", "list", "list", "list"])
    for (const length of [-1, 0.5, -0, 1001, "3", Number.NaN]) expect(disguises([{ length }], [], NUM, 0), String(length)).toEqual([])
    expect(disguises([{ length: 0 }, { length: 1000 }], [], NUM, 0)).toHaveLength(2)
  })
  it("a record stays one where no function and no list has its type", () => {
    for (const o of [{}, { name: "a" }, { id: 1, map: 2 }, { length: 1, id: 2 }, Object.assign(Object.create({}), { id: 1 }), Object.defineProperty({}, "__proto__", { value: 1, enumerable: true })]) expect(disguises([o], [], NUM, 0), JSON.stringify(o)).toEqual([])
  })
  it("a dictionary is a function and a list by turns, and the empty one a text where the answer is a primitive", () => {
    const [d, none] = [{ a: 1 }, {}]
    expect([disguises([], [d], NUM, 0), disguises([], [d], LIST, 1)]).toEqual([[{ of: d, as: "function" }], [{ of: d, as: "list" }]])
    for (const turn of [0, 1]) expect([disguises([], [none], NUM, turn), disguises([], [none], LIST, turn)]).toEqual([[{ of: none, as: "text" }], []])
    // A list of that length has other keys, and a function has a `name`.
    for (const of of [{ length: 3 }, { name: 1, a: 2 }]) expect(disguises([], [of], NUM, 0), JSON.stringify(of)).toEqual([])
  })
  it("a dictionary of a parameter, of a list, of an optional and under another name, each once; no `Map` and nothing typed `unknown`", () => {
    const dict: TsirType = { k: "map", key: { k: "str" }, value: NUM, plain: true }
    const types = { decl: (id: string) => (id === "t:a.ts#D" ? { k: "alias", target: dict } : undefined) } as unknown as TypeTable
    const [a, b, c, d] = [{ a: 1 }, { b: 1 }, { c: 1 }, { d: 1 }]
    const found = dictionariesIn([a, [a, b], c, undefined, new Map(), d, 1], [dict, { k: "array", elem: dict, readonly: true }, { k: "option", none: "undef", some: { k: "ref", decl: "t:a.ts#D" } as TsirType }, { k: "option", none: "undef", some: dict }, { k: "map", key: { k: "str" }, value: NUM }, { k: "opaque", reason: "unknown" } as unknown as TsirType, dict], types)
    expect(new Set(found)).toEqual(new Set([a, b, c]))
    expect(found).toHaveLength(3)
  })
  it("a case hands in none where the record would not come back as it was, or an entry excludes it", () => {
    const record = { k: "ref", decl: "t:a.ts#R" } as TsirType
    const codec = valueCodec(typeTable([{ k: "record", id: "t:a.ts#R", name: "R", typeParams: [], fields: [{ name: "id", type: NUM, optional: false, readonly: true }], span: { file: "a.ts", start: 0, end: 0, line: 1, column: 1 } } as unknown as TsirTypeDecl]))
    const args = [codec.encode({ id: 1 }, record)]
    const asked = (more: object, index = 2) => calledWith({ name: "f", params: [record], mutatesParams: [], result: NUM, async: false, ...more }, { index, args } as unknown as DrtCase, codec)
    expect(asked({})).toMatchObject({ disguised: [{ of: { id: 1 }, as: "function" }], situations: expect.arrayContaining(["other-kind"]) })
    for (const more of [{ kindsKept: true }, { onObject: true }, { schemaDomains: [{}] }, { made: { args: 1 } }, { mutatesParams: [0] }, { callbacks: [{ param: 1, optional: true }] }]) expect(asked(more).disguised, JSON.stringify(more)).toBeUndefined()
    for (const index of [0, 1, 3, 4]) expect(asked({}, index).disguised, String(index)).toBeUndefined()
  })
  it("what stands under a key `then` stays as it is for an async function, which would have it called (T-P6-844)", () => {
    const inner: TsirType = { k: "ref", decl: "t:a.ts#R" } as TsirType
    const field = (name: string, type: TsirType) => ({ name, type, optional: false, readonly: true })
    const codec = valueCodec(typeTable([{ k: "record", id: "t:a.ts#R", name: "R", fields: [field("id", NUM)] }, { k: "record", id: "t:a.ts#P", name: "P", fields: [field("then", inner), field("of", inner)] }] as unknown as TsirTypeDecl[]))
    const pair: TsirType = { k: "ref", decl: "t:a.ts#P" } as TsirType
    const held: TsirType = { k: "map", key: { k: "str" }, value: pair }
    const asked = (type: TsirType, arg: unknown, async: boolean) =>
      (calledWith({ name: "f", params: [type], mutatesParams: [], result: NUM, async }, { index: 2, args: [codec.encode(arg, type)] } as unknown as DrtCase, codec).disguised ?? []).map(({ of }) => of)
    const value = { then: { id: 1 }, of: { id: 2 } }
    expect(asked(pair, value, false)).toEqual(expect.arrayContaining([{ id: 1 }, { id: 2 }, value]))
    for (const [type, arg] of [[pair, value], [{ k: "array", elem: pair, readonly: true }, [value]], [held, new Map([["a", value]])]] as const) {
      expect(asked(type, arg, true)).not.toContainEqual({ id: 1 })
      expect(asked(type, arg, true)).toEqual(expect.arrayContaining([{ id: 2 }, value]))
    }
  })
  it("a dictionary stays one where the declaration is called with no hidden key, since a function and a list have some", () => {
    const dict: TsirType = { k: "map", key: { k: "str" }, value: NUM, plain: true }
    const codec = valueCodec(typeTable([]))
    const args = [codec.encode({ a: 1 }, dict)]
    const asked = (more: object) => calledWith({ name: "f", params: [dict], mutatesParams: [], result: NUM, async: false, ...more }, { index: 2, args } as unknown as DrtCase, codec).disguised
    expect([asked({ hiddenNames: ["a"] }), asked({})]).toEqual([[{ of: { a: 1 }, as: "function" }], undefined])
  })
})

const SOURCE = `
type R = { readonly id: number; readonly of?: R }
export const kind = (o: R): string => typeof o + Array.isArray(o)
export const inner = (o: R): string => typeof o.of
export const text = (o: { readonly length: number }): string => typeof o + o.length
export const item = (os: readonly R[]): string => typeof os[0]
export const entries = (d: Record<string, number>): string => JSON.stringify(Object.entries(d))
export const same = (o: R): R => o
export const isSame = (a: R, b: R): boolean => a === b
export const held = (o: R): unknown => ({ a: [o, 1], m: new Map([["k", o]]), s: new Set([o]), n: null })
export const frozen = (o: R): unknown => Object.freeze([Object.freeze({ o })])
export const around = (o: R): unknown => { const c: unknown[] = [o]; c.push(c); return c }
export class Box { of: R; get id(): number { return this.of.id } constructor(of: R) { this.of = of } }
export const boxed = (o: R): Box => new Box(o)
export const facts = (_: R): unknown => [new Box({ id: 2 }), { get a() { return 1 } }, { [Symbol("s")]: 1 }, Object.assign(Array(3), { 1: 0 })]
export const thrown = (o: R): never => { throw { o } }
export const later = async (o: R): Promise<unknown> => [o]
export const own = (): unknown => [() => 1]
`

describe("the worker hands in another kind of value and gives the record back (T-P6-843)", () => {
  let dir: string
  let runner: TsRunner
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "tsl-other-kind-"))
    writeFileSync(join(dir, "m.ts"), SOURCE)
    runner = openTsRunner(join(dir, "m.ts"), { timeoutMs: 20000, isolation: "per-module" })
  })
  afterAll(async () => {
    await runner.close()
    rmSync(dir, { recursive: true, force: true })
  })
  const call = async (exportName: string, args: readonly unknown[], disguised: readonly { readonly of: object; readonly as: "function" | "list" | "text" }[]): Promise<TsOutcome> =>
    (await runner.run([{ exportName, kind: "function", async: exportName === "later", args, disguised }]))[0]!
  const value = async (...given: Parameters<typeof call>): Promise<unknown> => {
    const outcome = await call(...given)
    return "value" in outcome ? outcome.value : outcome
  }
  const o = { id: 1 }

  it("the function sees the other kind, in a record and in a list too", async () => {
    expect(await value("kind", [o], [{ of: o, as: "function" }])).toBe("functionfalse")
    expect(await value("kind", [o], [{ of: o, as: "list" }])).toBe("objecttrue")
    expect(await value("kind", [o], [])).toBe("objectfalse")
    expect(await value("inner", [{ id: 2, of: o }], [{ of: o, as: "function" }])).toBe("function")
    expect(await value("item", [[o]], [{ of: o, as: "function" }])).toBe("function")
    const sized = { length: 3 }
    expect(await value("text", [sized], [{ of: sized, as: "text" }])).toBe("string3")
    expect(await value("text", [sized], [{ of: sized, as: "list" }])).toBe("object3")
    const empty = {}
    expect(await value("kind", [empty], [{ of: empty, as: "text" }])).toBe("stringfalse")
    const keys = { b: 1, a: 2 }
    expect(await value("entries", [keys], [{ of: keys, as: "function" }])).toBe('[["b",1],["a",2]]')
  })
  it.each(["function", "list"] as const)("what comes back holds the record, wherever it is (%s)", async (as) => {
    const disguised = [{ of: o, as }]
    expect(await value("same", [o], disguised)).toEqual({ id: 1 })
    expect(await value("isSame", [o, o], disguised)).toBe(true)
    expect(await value("held", [o], disguised)).toEqual({ a: [{ id: 1 }, 1], m: new Map([["k", { id: 1 }]]), s: new Set([{ id: 1 }]), n: null })
    expect(await value("frozen", [o], disguised)).toEqual([{ o: { id: 1 } }])
    const box = await call("boxed", [o], disguised)
    expect(box).toMatchObject({ k: "returned", value: { of: { id: 1 } } })
    expect(box).toMatchObject({ erased: [{ path: "$", what: "instance", detail: "Box" }] })
    const facts = await call("facts", [o], disguised)
    expect(facts).toMatchObject({ erased: [{ path: "$[0]", what: "instance", detail: "Box" }, { path: "$[1].a", what: "accessor" }, { path: "$[2]", what: "symbol-keys" }, { path: "$[3][0]", what: "hole" }, { path: "$[3][2]", what: "hole" }] })
    expect(await value("later", [o], disguised)).toEqual([{ id: 1 }])
    expect(await call("thrown", [o], disguised)).toMatchObject({ k: "threw", thrown: { k: "value", value: { o: { id: 1 } } } })
    const outer = { id: 2, of: o }
    expect(await value("same", [outer], [...disguised, { of: outer, as }])).toEqual({ id: 2, of: { id: 1 } })
  })
  it("the arguments of the reply are those that came, and a function of the module itself is still one that cannot be copied", async () => {
    const outcome = await call("kind", [o], [{ of: o, as: "function" }])
    expect(outcome).toMatchObject({ k: "returned", argsAfter: [{ id: 1 }] })
    expect(await call("own", [], [])).toMatchObject({ k: "runner", message: expect.stringContaining("could not be cloned") })
  })
  it("a value that holds itself", async () => {
    const list = (await value("around", [o], [{ of: o, as: "list" }])) as unknown[]
    expect(list[0]).toEqual({ id: 1 })
    expect(list[1]).toBe(list)
  })
})
