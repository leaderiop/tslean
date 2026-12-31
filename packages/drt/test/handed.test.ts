import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { STACK_LIMIT, fromJson, typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { DATE_VALUE_TYPE } from "@ts-lean/tsir/builtins"
import { notComparedOf } from "../src/as-called.ts"
import { declsOf, digest, handedOver } from "../src/handed.ts"
import { captureNode } from "../src/run.ts"
import { describeNode } from "../src/report.ts"
import type { DrtFunction } from "../src/run.ts"
import { openTsRunner } from "../src/tsrunner.ts"
import type { TsCall, TsCallback, TsRunner } from "../src/tsrunner.ts"

/* T-P6-610: what a function that a run hands in was called with, and what a member of a class does to its object. */

const NUM: TsirType = { k: "num" }
const ref = (name: string) => ({ k: "ref", decl: `t:m.ts#${name}` }) as unknown as TsirType
const decls = [
  { k: "record", id: "t:m.ts#Item", name: "Item", exact: true, fields: [{ name: "n", type: NUM, optional: false }, { name: "next", type: { k: "option", some: ref("Next"), none: "undef" }, optional: true }] },
  { k: "record", id: "t:m.ts#Next", name: "Next", exact: true, fields: [{ name: "items", type: { k: "array", elem: ref("Item"), readonly: true }, optional: false }] },
  { k: "record", id: "t:m.ts#Other", name: "Other", exact: true, fields: [] },
] as unknown as TsirTypeDecl[]
const codec = valueCodec(typeTable(decls))

describe("the number of the arguments", () => {
  it("is that of Lean", () => {
    const rows = [...readFileSync(resolve(import.meta.dirname, "../../../lean/TsLean/Tests/Oracle.lean"), "utf8").matchAll(/^ {2}\((".*"), (\d+)\)[,\]]/gm)]
    expect(rows.length).toBe(30)
    for (const [, json, number] of rows) expect(digest(2166136261, fromJson(JSON.parse(JSON.parse(json!) as string))), json).toBe(Number(number))
  })

  it("is one for what the model holds as one, and another for another value, order or place", () => {
    const of = (...values: unknown[]) => values.map((v) => fromJson(v)).reduce(digest, 2166136261)
    const rec = (...fields: unknown[]) => ({ rec: fields })
    expect(of(rec(["a", { undef: true }]))).toEqual(of(rec()))
    const apart = [of(), of({ negZero: true }), of({ int: "0" }), of({ frac: "0.5" }), of({ frac: "1.5" }), of({ frac: "-0.5" }), of({ int: "1" }), of("1"), of({ int: "1" }, { int: "2" }), of({ int: "2" }, { int: "1" }), of({ arr: [{ int: "1" }, { int: "2" }] }), of({ arr: [{ int: "2" }, { int: "1" }] }), of(rec(["a", "b"])), of(rec(["b", "a"])), of("ab"), of("a", "b"), of({ map: [["a", "b"]] }), of({ set: ["a", "b"] }), of({ variant: ["a", "b"] }), of({ undef: true }), of({ null: true }), of({ date: "NaN" }), of({ date: "0" }), of({ date: "1" })]
    expect(new Set(apart).size).toBe(apart.length)
  })

  it("reads each argument at its type, takes a rest list whole, and leaves out an argument with no codec", () => {
    const read = handedOver(declsOf([ref("Item")], codec))
    const plain = read([ref("Item")], false, "", [{ n: 1 }])
    expect(read([ref("Item")], false, "", [Object.assign(Object.create({ inherited: 1 }) as object, { more: 2, n: 1 }), 5])).toEqual(plain)
    expect(plain).toMatchObject({ shown: '{"rec":[["n",{"int":"1"}]]}', misfits: [] })
    expect(read([null, NUM], false, "", [1n, 2])).toEqual(read([NUM], false, "", [2]))
    expect(read([NUM, { k: "array", elem: NUM, readonly: true }], true, "", [1, 2, 3]).shown).toBe('{"int":"1"}, {"arr":[{"int":"2"},{"int":"3"}]}')
    expect(read([NUM, ref("Item")], false, "", [1, { n: "x" }]).misfits).toEqual([expect.stringMatching(/^argument 2\.n: /)])
  })

  it("needs every declaration that the types reach, and no other", () => {
    expect(declsOf([ref("Item")], codec).map((d) => d.name)).toEqual(["Item", "Next"])
    expect(declsOf([NUM], codec)).toEqual([])
  })

  it("is not taken when the stack is full: that says nothing of the program", () => {
    const full = { get n() { throw new RangeError(STACK_LIMIT) } }
    expect(() => handedOver(decls)([ref("Item")], false, "", [full])).toThrow(new RangeError(STACK_LIMIT))
  })

  it("picks the answers that Lean picks", () => {
    const read = handedOver([])
    expect(["", "s", "t"].map((salt) => read([], false, salt, []).answer)).toEqual([1, 0, 1])
    expect(["", "s", "t"].map((salt) => [0, 1, 2, 3].map((n) => read([NUM, { k: "bool" }], false, salt, [n, true]).answer))).toEqual([[0, 2, 1, 1], [2, 1, 1, 0], [2, 2, 0, 1]])
  })

  it("starts from the salt: no two arguments share their answer with every one", () => {
    const LIST: TsirType = { k: "array", elem: NUM, readonly: true }
    const read = handedOver([])
    const values = ([[{ k: "str" }, ["asc", "desc", "on", "off", "", "a", "b"]], [NUM, [0, 1, 2, 3, 0.5, NaN, Infinity, -Infinity]], [{ k: "bool" }, [true, false]], [{ k: "null" }, [null]], [DATE_VALUE_TYPE, [new Date(0), new Date(1), new Date(NaN)]], [{ k: "undef" }, [undefined]], [LIST, [[], [1]]]] as unknown as [TsirType, unknown[]][])
      .flatMap(([type, all]) => all.map((value) => ({ value, answers: Array.from({ length: 100 }, (_, i) => read([type], false, `s${i}`, [value]).answer) })))
    for (const [i, a] of values.entries()) {
      expect(new Set(a.answers), String(a.value)).toEqual(new Set([0, 1, 2]))
      for (const b of values.slice(i + 1)) expect(a.answers, `${String(a.value)} and ${String(b.value)}`).not.toEqual(b.answers)
    }
  })
})

const SOURCE = `
export const same = (f) => f(1)
export const wrong = (f) => f("1")
export const often = (f) => [1, 2, 3, 4, 5, 6].map((x) => f(x))
export const wrongOften = (f) => Array.from({ length: 12 }, () => f("1"))[0]
export const more = (f) => f(1, 2)
export const writes = (f) => { const item = { n: 1, s: "a", b: true, not: undefined }; const xs = [1]; f(item, xs); return [item, xs] }
export class Cell {
  #hidden = 0
  constructor(v) { this.v = v; this.map = new Map([["k", { n: 1 }]]); this.set = new Set([1]); this.at = new Date(0); this.self = this; this.f = () => 1; Object.defineProperty(this, "quiet", { value: 1, writable: true, enumerable: false }); Object.defineProperty(this, "read", { get: () => 1, configurable: true }) }
  reads() { return [this.map.get("k").n, this.set.has(1), this.self.v, this.quiet, this.f()].length }
  own() { this.v += 1; return 1 }
  added() { this.w = 1; return 1 }
  gone() { delete this.v; return 1 }
  inMap() { this.map.get("k").n = 2; return 1 }
  mapSize() { this.map.set("j", 1); return 1 }
  inSet() { this.set.add(2); return 1 }
  time() { this.at.setTime(1); return 1 }
  hiddenKey() { this.quiet = 2; return 1 }
  getter() { Object.defineProperty(this, "read", { get: () => 2 }); return 1 }
  symbol() { this[Symbol.for("s")] = 1; return 1 }
  replaced() { this.map = new Map([["k", { n: 1 }]]); return 1 }
  grows() { this.list = Array.from({ length: 60000 }, (_, i) => i); this.more = [1]; return 1 }
  throws() { this.v = 9; throw new RangeError("no") }
  async later() { await null; this.v = 9; return 1 }
  privately() { this.#hidden = 1; return this.#hidden }
}
`

describe("in the worker", () => {
  const dir = mkdtempSync(join(tmpdir(), "tsl-handed-"))
  const modulePath = join(dir, "m.ts")
  let runner: TsRunner
  beforeAll(() => {
    writeFileSync(modulePath, SOURCE)
    runner = openTsRunner(modulePath, { timeoutMs: 20000, isolation: "per-module", handed: [] })
  })
  afterAll(() => {
    runner.close()
    rmSync(dir, { recursive: true, force: true })
  })
  const plan: TsCallback = { param: 0, arity: 1, takes: [NUM], drops: false, optional: false, objects: false, writes: [] }
  const call = async (exportName: string, more: Partial<TsCall>) => (await runner.run([{ exportName, kind: "function", async: false, args: [["a", "b", "c", "salt"]], ...more }]))[0]!
  const values = async (exportName: string, more: Partial<TsCall>) => {
    const outcome = await call(exportName, more)
    return outcome.k === "returned" ? outcome.value : outcome
  }

  it("a function gives the answer of its arguments, another one when it gets more and reads them, and the first calls are shown", async () => {
    const answer = ["a", "b", "c"][handedOver([])([NUM], false, "salt", [1]).answer]
    expect(await call("same", { callbacks: [plan] })).toMatchObject({ value: answer, erased: [], got: ['$arg0({"int":"1"})'] })
    expect(await values("more", { callbacks: [plan] })).toBe(answer)
    expect(await values("more", { callbacks: [plan], callbacksAlso: "read-more" })).not.toBe(answer)
    expect(await values("same", { callbacks: [plan], callbacksAlso: "read-more" })).toBe(answer)
    // The one after the last is the first, never the salt.
    const salts = [..."abcdefghijkl"]
    const picked = salts.map((salt) => handedOver([])([NUM], false, salt, [1]).answer)
    expect(new Set(picked)).toEqual(new Set([0, 1, 2]))
    expect(await Promise.all(salts.map((salt) => values("more", { args: [["a", "b", "c", salt]], callbacks: [plan], callbacksAlso: "read-more" })))).toEqual(picked.map((n) => ["b", "c", "a"][n]))
    expect(await values("more", { callbacks: [{ ...plan, arity: null, takes: [{ k: "array", elem: NUM, readonly: true }] }], callbacksAlso: "read-more" })).toBe(["a", "b", "c"][handedOver([])([{ k: "array", elem: NUM, readonly: true }], true, "salt", [1, 2]).answer])
    expect(await call("often", { callbacks: [plan] })).toMatchObject({ got: [1, 2, 3, 4].map((n) => `$arg0({"int":"${n}"})`) })
  })

  it("an argument that is not of its type is a difference, whatever the answer, and the report shows the calls", async () => {
    const outcome = await call("wrong", { callbacks: [plan] })
    expect(outcome).toMatchObject({ erased: [{ path: "$arg0", what: "misfit", detail: expect.stringMatching(/^argument 1: /) as string }] })
    // The first 8 are listed.
    expect(await call("wrongOften", { callbacks: [plan] })).toMatchObject({ erased: { length: 8 } })
    const fn = { key: "v:m.ts#wrong", params: [{ k: "array", elem: { k: "str" }, readonly: true }], result: { k: "str" }, throws: null, mutatesParams: [] } as unknown as DrtFunction
    const node = captureNode(fn, { index: 0, request: "", illTyped: false, illTypedReason: null, outside: null, args: [fromJson({ arr: ["a", "b", "c", "salt"] })] }, outcome, codec)
    expect(describeNode(node)).toMatch(/\[\$arg0: the function that was handed in got an argument that is not of its type \(argument 1: .*\)\] \(it called \$arg0\(\)\)$/)
  })

  it("a function writes a number, a text and a boolean that are there, and empties a list", async () => {
    const writer = { ...plan, arity: 2, takes: null, writes: [...["n", "s", "b", "not"].map((field) => ({ arg: 0, field })), { arg: 1 }] }
    expect(await values("writes", { args: [1], callbacks: [writer], callbacksAlso: "write" })).toEqual([{ n: 2, s: "a!", b: false, not: undefined }, []])
    expect(await values("writes", { args: [1], callbacks: [writer] })).toEqual([{ n: 1, s: "a", b: true, not: undefined }, [1]])
  })

  it("a member that writes its object is found wherever the object holds it, and one that only reads is not", async () => {
    const at = async (member: string) => {
      const outcome = await call(`Cell.${member}`, { args: [1], made: { args: 1 }, async: member === "later" })
      return outcome.k === "returned" || outcome.k === "threw" ? outcome.erased : outcome
    }
    const written = (detail: string) => [{ path: "$self", what: "written", detail }]
    expect(await at("reads")).toEqual([])
    for (const [member, detail] of [["own", ".v"], ["added", "<size>"], ["gone", "<size>"], ["inMap", ".map<value>.n"], ["mapSize", ".map<size>"], ["inSet", ".set<size>"], ["time", ".at<time>"], ["hiddenKey", ".quiet"], ["getter", ".read"], ["symbol", "<size>"], ["replaced", ".map"], ["grows", "<size>"], ["throws", ".v"], ["later", ".v"]] as const) {
      expect(await at(member), member).toEqual(written(detail))
    }
    // The blind spot of the report: nothing outside the class can see it.
    expect(await at("privately")).toEqual([])
  })

  it("a member of a class that the module does not export is not callable, also beside a default class", async () => {
    const file = join(dir, "class-members.ts")
    writeFileSync(file, "export class Shown { static one(): number { return 1 } }\nexport default class Main { static one(): number { return 2 } }\n")
    const classes = openTsRunner(file, { timeoutMs: 20000, isolation: "per-module" })
    try {
      expect(await classes.run(["Shown.one", "Main.one", "Hidden.one", "Shown.two"].map((exportName) => ({ exportName, kind: "function" as const, async: false, args: [] })))).toMatchObject([
        { k: "returned", value: 1 }, { k: "returned", value: 2 }, { k: "runner", cause: "not-callable" }, { k: "runner", cause: "not-callable" },
      ])
    } finally {
      classes.close()
    }
  })

  it("an object whose fields are filled has the prototype of its class and these keys in this order, and no code of the class has run (T-P6-657)", async () => {
    const file = join(dir, "filled.ts")
    writeFileSync(file, `let ran = 0
class Base { b = ++ran; keys() { return [...Object.keys(this), ran, this instanceof Point] } }
export class Point extends Base { x = ++ran; y = 1; constructor() { super(); ran += 10 }
  gap(k) { return this.x - this.y + k } }
`)
    const filled = openTsRunner(file, { timeoutMs: 20000, isolation: "per-module" })
    try {
      const at = (member: string, keys: readonly string[], ...rest: readonly unknown[]) => ({ exportName: `Point.${member}`, kind: "function" as const, async: false, args: [{ y: 2, x: 7, b: 1 }, ...rest], made: { args: 1, filled: keys } })
      expect(await filled.run([at("keys", ["b", "x", "y", "z"]), at("gap", ["b", "x", "y"], 10), at("gap", ["b", "x"], 10)])).toMatchObject([
        { k: "returned", value: ["b", "x", "y", 0, true] }, { k: "returned", value: 15 },
        // Without one field the member gives another value.
        { k: "returned", value: NaN },
      ])
    } finally {
      filled.close()
    }
  })

  it("a fault that a constructor leaves behind comes from the call that made the object", async () => {
    const file = join(dir, "leaves.ts")
    writeFileSync(file, "export const one = () => 1\nexport class Late { constructor() { setTimeout(() => { throw new Error(\"late\") }, 20) }\n  get() { return 1 } }\n")
    const late = openTsRunner(file, { timeoutMs: 20000, isolation: "per-module", settleMs: 1000 })
    try {
      const plainCall = { exportName: "one", kind: "function" as const, async: false, args: [] }
      await late.run([plainCall, { ...plainCall, exportName: "Late.get", made: { args: 0 } }, plainCall])
      await late.settle()
      expect(late.faults()).toMatchObject([{ message: expect.stringContaining("late") as string, call: 1 }])
    } finally {
      late.close()
    }
  })
})

describe("what a report says beside a function", () => {
  const plan: TsCallback = { param: 0, arity: 1, takes: [NUM], drops: false, optional: false, objects: false, writes: [] }
  const always = ["how often and in which order it calls a function that it is given", "what it does when a function that it is given throws"]
  it.each([
    ["nothing, where it takes no function", {}, []],
    ["the calls and the throw", { callbacks: [plan] }, always],
    ["a member", { made: { args: 0 } }, ["a second call on the same object"]],
    ["a function that gives nothing", { callbacks: [{ ...plan, drops: true, takes: null }] }, [...always, "what it gives to a function that gives nothing back"]],
    ["an argument with no codec", { callbacks: [{ ...plan, takes: [null, NUM] }] }, [...always, "an argument that has no codec, of a function that it is given"]],
    ["an object", { callbacks: [{ ...plan, objects: true }] }, [...always, "a function that it is given and that writes an object that it gets later, or inside another object, a map or a set"]],
    ["an object, with the entries of the report", { callbacks: [{ ...plan, objects: true }], assumes: { writes: true, reads: true } }, [...always, "a function that it is given and that writes an object that it gets, then or later (a:function-input assumes none)", "a function that it is given and that reads arguments past those of its type (a:function-input assumes none)"]],
  ] as const)("%s", (_, fn, said) => {
    expect(notComparedOf(fn)).toEqual(said)
  })
})
