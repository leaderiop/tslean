import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { typeTable, valueCodec, type TsirType, type TsirTypeDecl, type TypeId } from "@ts-lean/tsir"
import { classify } from "../src/compare.ts"
import { LEFT_OUT, captureNode, makeCase, runDrt, signatureOf, type DrtFunction, type DrtOptions } from "../src/run.ts"
import type { TsOutcome } from "../src/tsrunner.ts"

/* T-P6-831: a project's own test gave a function a record that holds itself. Written out at its type it has no end, and the run of the whole
 * project ended without memory and without a word on any function. */

const execPath = (process as unknown as { execPath: string }).execPath
const TREE: TsirType = { k: "ref", decl: "t:m#Tree" as TypeId }
const types = typeTable([{ k: "record", id: "t:m#Tree" as TypeId, name: "Tree", exact: true, fields: [{ name: "v", type: { k: "num" }, optional: false }, { name: "below", type: { k: "array", elem: TREE, readonly: true }, optional: false }] } as unknown as TsirTypeDecl])
// So low that a walk which does not see the cycle ends as well, with the other reason.
const codec = valueCodec(types, 1000)
interface Tree { readonly v: number; readonly below: Tree[] }
const leaf = (v: number): Tree => ({ v, below: [] })
const loop = (): Tree => {
  const x = leaf(1)
  x.below.push(x)
  return x
}
const twice = (levels: number): Tree => {
  let x = leaf(0)
  for (let i = 0; i < levels; i += 1) x = { v: i, below: [x, x] }
  return x
}

const PROGRAM = "export const top = (x) => x.v\nexport const first = (x) => x.length\nexport const big = (n) => { let x = { v: 0, below: [] }; for (let i = 0; i < 12; i++) x = { v: i, below: [x, x] }; return x }\n"
const ORACLE = `
import { createInterface } from "node:readline"
for await (const line of createInterface({ input: process.stdin })) {
  const { fn, args } = JSON.parse(line)
  console.log(fn.endsWith("#top") ? JSON.stringify({ ok: args[0].rec[0][1] }) : fn.endsWith("#first") ? JSON.stringify({ ok: { int: String(args[0].str?.length ?? args[0].length) } }) : fn.endsWith("#big") ? '{"ok":{"rec":[["v",{"int":"0"}],["below",{"arr":[]}]]}}' : JSON.stringify({ error: "unknown function " + fn }))
}
`
let dir: string
let path: string
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "tsl-endless-"))
  path = join(dir, "m.mjs")
  writeFileSync(path, PROGRAM)
  writeFileSync(join(dir, "oracle.mjs"), ORACLE)
})
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const fnOf = (name: string, more: Partial<DrtFunction> = {}): DrtFunction => ({
  key: `v:m.mjs#${name}`, module: "m.mjs", name, kind: "function", exported: true, params: [TREE], result: { k: "num" }, throws: null, refused: null, modulePath: path, mutatesParams: [], mutatesCaptures: false, async: false, ...more,
})
const drt = (fn: DrtFunction, given?: DrtOptions["given"]) =>
  runDrt({ functions: [fn], codec, oracle: { command: execPath, args: [join(dir, "oracle.mjs")], cwd: dir }, modules: [], seed: 1, casesPerFunction: 5, timeoutMs: 20_000, profile: "test", ...(given === undefined ? {} : { given }) })

describe("calls that are given to a function", { timeout: 50_000 }, () => {
  it("what cannot be written out is no case, and is counted by its reason; the others are compared", async () => {
    const report = await drt(fnOf("top"), new Map([["v:m.mjs#top", [[leaf(1234.5)], [loop()], [twice(40)], [{ v: "a", below: [] }], [leaf(1234.5)], [loop()], [leaf(77.25)]]]]))
    expect(report.verdict).toBe("pass")
    expect(report.functions[0]).toMatchObject({ cases: 7, ok: 7, given: { cases: 2, ok: 2, same: 1, left: { [LEFT_OUT.cyclic]: 2, [LEFT_OUT.size]: 1, [LEFT_OUT.type]: 1 } } })
  })

  it("that could not even be given are counted with them, in the totals too", async () => {
    const fn = fnOf("top")
    const opts = { functions: [fn], codec, oracle: { command: execPath, args: [join(dir, "oracle.mjs")], cwd: dir }, modules: [], seed: 1, casesPerFunction: 5, timeoutMs: 20_000, profile: "test" }
    const report = await runDrt({ ...opts, given: new Map([[fn.key, [[loop()]]]]), notGiven: new Map([[fn.key, { "a symbol": 4, [LEFT_OUT.cyclic]: 2 }]]) })
    expect(report.functions[0]!.given).toEqual({ cases: 0, ok: 0, left: { "a symbol": 4, [LEFT_OUT.cyclic]: 3 } })
    expect(report.totals.left).toEqual({ "a symbol": 4, [LEFT_OUT.cyclic]: 3 })
    expect((await runDrt(opts)).totals).not.toHaveProperty("left")
    expect((await runDrt({ ...opts, functions: [fnOf("top", { callbacks: [{ param: 0, arity: 1, takes: null, drops: true, optional: true, objects: true, writes: [{ arg: 0 }] }] } as unknown as Partial<DrtFunction>)], given: new Map([[fn.key, [[leaf(1)], [leaf(2)]]]]) })).totals.left).toEqual({ [LEFT_OUT.made]: 2 })
  })

  it("that are a copy and not exactly what was given are counted among the compared ones, and not among those left out", async () => {
    const fn = fnOf("top")
    const [exact, copied, again, endless] = [[leaf(1234.5)], [leaf(77.25)], [leaf(1234.5)], [loop()]]
    const report = await runDrt({ functions: [fn], codec, oracle: { command: execPath, args: [join(dir, "oracle.mjs")], cwd: dir }, modules: [], seed: 1, casesPerFunction: 5, timeoutMs: 20_000, profile: "test", given: new Map([[fn.key, [exact!, copied!, again!, endless!]]]), givenInexact: new Set([copied!, again!, endless!]) })
    expect(report.functions[0]!.given).toEqual({ cases: 2, ok: 2, same: 1, inexact: 2, left: { [LEFT_OUT.cyclic]: 1 } })
    expect(report.totals.inexact).toBe(2)
    expect((await drt(fn, new Map([[fn.key, [exact!]]]))).totals).not.toHaveProperty("inexact")
  })

  it("that have a field which the type does not declare are not exactly the input, at any depth", async () => {
    let deep: unknown = { ...leaf(1), extra: 1 }
    for (let i = 0; i < 200; i += 1) deep = { v: i, below: [deep] }
    const given = new Map([["v:m.mjs#top", [[leaf(1234.5)], [{ ...leaf(77.25), extra: 1 }], [deep]]]])
    expect((await drt(fnOf("top"), given)).functions[0]!.given).toEqual({ cases: 3, ok: 3, inexact: 2 })
  })

  it("are taken until their requests together are too long to be held", async () => {
    const text: TsirType = { k: "str" }
    const report = await drt(fnOf("first", { params: [text] }), new Map([["v:m.mjs#first", ["a", "b", "c"].map((x) => [x.repeat(x === "c" ? 5 : 33_000_000)])]]))
    expect(report.functions[0]!.given).toMatchObject({ cases: 2, ok: 2, left: { [LEFT_OUT.size]: 1 } })
  })

  it("that are all left out are still told, and none is told where none was given or left", async () => {
    expect((await drt(fnOf("top"), new Map([["v:m.mjs#top", [[loop()]]]]))).functions[0]).toMatchObject({ cases: 5, given: { cases: 0, ok: 0, left: { [LEFT_OUT.cyclic]: 1 } } })
    expect((await drt(fnOf("top"))).functions[0]).not.toHaveProperty("given")
    expect((await drt(fnOf("top"), new Map([["v:m.mjs#top", [[leaf(9.5)]]]]))).functions[0]!.given).toEqual({ cases: 1, ok: 1 })
  })
})

describe("what Node gives back", () => {
  let fn: DrtFunction
  beforeAll(() => { fn = fnOf("big", { params: [{ k: "num" }], result: TREE }) })
  const back = (over: object): TsOutcome => ({ k: "returned", value: leaf(0), argsAfter: [1], erased: [], ...over }) as unknown as TsOutcome
  const ok = { k: "ok", value: codec.encode(leaf(0), TREE) } as const

  it("with more parts than are written out is outside the model, and no difference", { timeout: 50_000 }, async () => {
    const node = captureNode(fn, makeCase(fn, [1], 0, codec), back({ value: twice(40) }), codec)
    expect(node).toEqual({ k: "size" })
    expect(classify(node, ok, signatureOf(fn), types)).toEqual({ bucket: "outside", reason: "node-size" })
    expect((await drt(fn)).totals).toMatchObject({ divergences: 0, harness: 0, outside: { "node-size": 5 } })
  })

  it("that holds itself has left its type: a difference", () => {
    const node = captureNode(fn, makeCase(fn, [1], 0, codec), back({ value: loop() }), codec)
    expect(classify(node, ok, signatureOf(fn), types)).toMatchObject({ bucket: "divergence", kind: "unencodable/ok" })
  })

  it.each([[[]], [[0]]] as readonly (readonly [readonly number[]])[])("an argument that holds itself after the call is told (written: %j)", (mutatesParams) => {
    const g = fnOf("top", { mutatesParams: [...mutatesParams] })
    const node = captureNode(g, makeCase(g, [leaf(1)], 0, codec), back({ value: 1, argsAfter: [loop()] }), codec)
    if (mutatesParams.length === 0) expect(node).toMatchObject({ k: "ok", violations: [expect.stringContaining("$arg0: argument mutated by the call (it no longer encodes ($.below[0]: a cyclic value has no")] })
    else expect(node).toMatchObject({ k: "unencodable", what: "post" })
  })

  it("an argument that is too large after the call was changed by it: a difference where the program does not declare that it writes it, else not known", () => {
    const at = (mutatesParams: number[], over: object, params: readonly TsirType[] = [TREE, { k: "num" }]) => {
      const g = fnOf("top", { params: [...params], mutatesParams })
      const node = captureNode(g, makeCase(g, [leaf(1), 1], 0, codec), back({ value: 1, ...over }), codec)
      return classify(node, { k: "ok", value: codec.encode(1, { k: "num" }), ...(mutatesParams.length === 0 ? {} : { post: [] }) } as never, signatureOf(g), types)
    }
    const tree = expect.stringContaining("$arg0: argument mutated by the call (it no longer encodes") as string
    const number = expect.stringContaining("$arg1: argument mutated by the call (its encoding changed)") as string
    expect(at([], { argsAfter: [twice(40), 1] })).toMatchObject({ bucket: "divergence", kind: "shape", detail: tree })
    expect(at([], { argsAfter: [twice(40), 2] })).toMatchObject({ bucket: "divergence", kind: "shape", detail: number })
    expect(at([0], { argsAfter: [twice(40), 1] })).toEqual({ bucket: "outside", reason: "node-size" })
    expect(at([0], { argsAfter: [twice(40), 2] })).toMatchObject({ bucket: "divergence", kind: "shape", detail: number })
  })

  it("a change that is certain is told beside a result or a thrown value that is too large", () => {
    for (const [result, over] of [[TREE, { value: twice(40) }], [TREE, { k: "threw", thrown: { k: "value", value: twice(40) } }]] as const) {
      const g = fnOf("top", { params: [{ k: "num" }], result })
      expect(captureNode(g, makeCase(g, [1], 0, codec), back({ ...over, argsAfter: [2] }), codec)).toMatchObject({ k: "size", violations: [expect.stringContaining("$arg0: argument mutated")] })
      expect(captureNode(g, makeCase(g, [1], 0, codec), back(over), codec)).toEqual({ k: "size" })
    }
  })

  it("the walks over a field that the type does not declare end, and name every bigint that they come to", () => {
    const [a, b] = [{}, {}] as Record<string, unknown>[]
    Object.assign(a!, { a, b, big: 1n })
    Object.assign(b!, { a, b })
    const named = (extra: unknown): readonly string[] => (captureNode(fn, makeCase(fn, [1], 0, codec), back({ value: { ...leaf(0), extra } }), codec) as { violations: readonly string[] }).violations
    expect(named(a)).toEqual(["$.extra.big: a bigint value"])
    expect(named(twice(60))).toEqual([])
    const shared = { n: 5n }
    expect(named([shared, shared])).toEqual(["$.extra[0].n: a bigint value", "$.extra[1].n: a bigint value"])
    // What was too deep to be looked at from one place is looked at from a higher one.
    let chain: unknown = shared
    for (let i = 0; i < 40; i += 1) chain = [chain]
    let low: unknown = chain
    for (let i = 0; i < 30; i += 1) low = [low]
    expect(named([low, chain])).toEqual([`$.extra[1]${"[0]".repeat(40)}.n: a bigint value`])
  })

  it("an argument that has left its type is not walked for its fields: it may have no end behind the place that did", () => {
    const x = { v: "text", below: [] as unknown[] }
    x.below.push(x, x)
    const g = fnOf("top")
    const node = captureNode(g, makeCase(g, [leaf(1)], 0, codec), back({ value: 1, argsAfter: [x], erased: [{ path: "$arg0.below[0]", what: "instance", detail: "Tree" }] }), codec)
    expect(node).toMatchObject({ k: "ok", violations: ["$arg0.below[0]: an instance of Tree (the model has plain values only)", expect.stringContaining("$arg0: argument mutated")] })
  })
})
