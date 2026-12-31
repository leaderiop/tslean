import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirType, TsirTypeDecl, TypeId } from "@ts-lean/tsir"
import { classify } from "../src/compare.ts"
import { captureNode, signatureOf } from "../src/run.ts"
import { BLIND_SPOTS } from "../src/report.ts"
import type { DrtFunction } from "../src/run.ts"
import { openTsRunner } from "../src/tsrunner.ts"
import type { TsOutcome, TsRunner } from "../src/tsrunner.ts"

/* T-P6-63: the runner's erasure walk reports a class instance and then enters it like a plain object, so a fact inside an
 * instance (a nested instance, an own accessor, symbol keys, an array hole) is reported even where the comparison drops the
 * instance fact itself (an admitted record class read at its record, T-P6-49). End to end: the real runner (a worker
 * thread, no child process) runs the module, `captureNode` drops the accepted instance fact, and `classify` against a Lean
 * answer equal to the record still puts the case in a `shape` divergence naming the inner fact's path. */

const SOURCE = `
export class Point { x: number; constructor(x: number) { this.x = x } }
export class Init { a: number; inner: { x: number }; constructor(inner: { x: number }) { this.a = 1; this.inner = inner } }
export class Held { a: number; xs: number[]; constructor(xs: number[]) { this.a = 1; this.xs = xs } }
export class Tagged { a: number; constructor() { this.a = 1; (this as unknown as Record<symbol, number>)[Symbol("s")] = 2 } }
export class Lazy { a: number; constructor() { Object.defineProperty(this, "a", { get: () => 1, enumerable: true, configurable: true }) } }
export const nestedInstance = (): Init => new Init(new Point(2))
export const nestedPlain = (): Init => new Init({ x: 2 })
export const hole = (): Held => { const xs: number[] = [1, 2, 3]; delete xs[1]; return new Held(xs) }
export const holeFree = (): Held => new Held([1, 2, 3])
export const symbolKeys = (): Tagged => new Tagged()
export const accessor = (): Lazy => new Lazy()
export const typed = (): Uint8Array => new Uint8Array([1, 2, 3])
export class Bytes extends Uint8Array { p: Point; constructor() { super(2); this.p = new Point(1) } }
export const typedWithField = (): Bytes => new Bytes()
export const date = (): Date => new Date(0)
`

const NUM: TsirType = { k: "num" }
const INNER = "t:iw.ts#Inner" as TypeId
const INIT = "t:iw.ts#Init" as TypeId
const HELD = "t:iw.ts#Held" as TypeId
const TAGGED = "t:iw.ts#Tagged" as TypeId
const LAZY = "t:iw.ts#Lazy" as TypeId
const ref = (decl: TypeId): TsirType => ({ k: "ref", decl }) as unknown as TsirType
const field = (name: string, type: TsirType) => ({ name, type, optional: false })
const decls = [
  { k: "record", id: INNER, name: "Inner", exact: true, fields: [field("x", NUM)] },
  { k: "record", id: INIT, name: "Init", exact: true, fields: [field("a", NUM), field("inner", ref(INNER))] },
  { k: "record", id: HELD, name: "Held", exact: true, fields: [field("a", NUM), field("xs", { k: "array", elem: { k: "option", some: NUM, none: "undef" }, readonly: true } as unknown as TsirType)] },
  { k: "record", id: TAGGED, name: "Tagged", exact: true, fields: [field("a", NUM)] },
  { k: "record", id: LAZY, name: "Lazy", exact: true, fields: [field("a", NUM)] },
] as unknown as TsirTypeDecl[]
const codec = valueCodec(typeTable(decls))

const fn = (name: string, result: TsirType): DrtFunction => ({
  key: `v:iw.ts#${name}`, module: "iw.ts", name, kind: "function", exported: true, params: [], result, throws: null, refused: null,
  modulePath: "/iw.ts", mutatesParams: [], mutatesCaptures: false, async: false,
})
const CASE = { index: 0, request: "", illTyped: false, illTypedReason: null, outside: null, args: [] }

let runner: TsRunner
beforeAll(() => {
  const dir = mkdtempSync(path.join(process.env.TMPDIR ?? tmpdir(), "tsl-instance-walk-"))
  const modulePath = path.join(dir, "iw.ts")
  writeFileSync(modulePath, SOURCE)
  runner = openTsRunner(modulePath, { timeoutMs: 60000, isolation: "per-module" })
})
afterAll(async () => {
  await runner?.close()
})

const run = async (exportName: string): Promise<TsOutcome> => (await runner.run([{ exportName, kind: "function", async: false, args: [] }]))[0]!
/** The erased facts of an outcome (none on a runner fault, a timeout or a stack overflow). */
const erasedOf = (o: TsOutcome): readonly unknown[] | undefined => ("erased" in o ? o.erased : undefined)

/** Run the export, capture it at the declared result, and classify it against a Lean answer equal to what Node encodes
 * (so only the Node-side observations can make it diverge). */
async function verdictOf(exportName: string, result: TsirType) {
  const outcome = await run(exportName)
  const f = fn(exportName, result)
  const node = captureNode(f, CASE as never, outcome, codec)
  if (node.k !== "ok") return { outcome, node, verdict: null }
  return { outcome, node, verdict: classify(node, { k: "ok", value: node.value }, signatureOf(f), codec.types) }
}

describe("the runner enters an instance after reporting it (T-P6-63)", () => {
  it("a nested non-record instance inside an accepted instance: a shape divergence naming its path", async () => {
    const { outcome, verdict } = await verdictOf("nestedInstance", ref(INIT))
    expect(outcome).toMatchObject({ k: "returned", erased: [{ path: "$", what: "instance", detail: "Init" }, { path: "$.inner", what: "instance", detail: "Point" }] })
    expect(verdict).toEqual({ bucket: "divergence", kind: "shape", detail: "$.inner: an instance of Point (the model has plain values only)" })
  })

  it("an own accessor inside an accepted instance: a shape divergence naming its path", async () => {
    const { outcome, verdict } = await verdictOf("accessor", ref(LAZY))
    expect(outcome).toMatchObject({ k: "returned", erased: [{ path: "$", what: "instance", detail: "Lazy" }, { path: "$.a", what: "accessor" }] })
    expect(verdict).toEqual({ bucket: "divergence", kind: "shape", detail: "$.a: an accessor property" })
  })

  it("symbol keys on an accepted instance: a shape divergence naming its path", async () => {
    const { outcome, verdict } = await verdictOf("symbolKeys", ref(TAGGED))
    expect(outcome).toMatchObject({ k: "returned", erased: [{ path: "$", what: "instance", detail: "Tagged" }, { path: "$", what: "symbol-keys" }] })
    expect(verdict).toEqual({ bucket: "divergence", kind: "shape", detail: "$: symbol-keyed properties" })
  })

  it("a hole in an array field of an accepted instance: a shape divergence naming its path", async () => {
    const { outcome, verdict } = await verdictOf("hole", ref(HELD))
    expect(outcome).toMatchObject({ k: "returned", erased: [{ path: "$", what: "instance", detail: "Held" }, { path: "$.xs[1]", what: "hole" }] })
    expect(verdict).toEqual({ bucket: "divergence", kind: "shape", detail: "$.xs[1]: an array hole" })
  })

  it("nothing nested: the accepted instance agrees, and its instance fact is the only fact (wording and order kept)", async () => {
    const plain = await verdictOf("nestedPlain", ref(INIT))
    expect(plain.outcome).toMatchObject({ k: "returned", erased: [{ path: "$", what: "instance", detail: "Init" }] })
    expect(erasedOf(plain.outcome)).toHaveLength(1)
    expect(plain.verdict).toEqual({ bucket: "agree", outcome: "ok" })
    const dense = await verdictOf("holeFree", ref(HELD))
    expect(erasedOf(dense.outcome)).toEqual([{ path: "$", what: "instance", detail: "Held" }])
    expect(dense.verdict).toEqual({ bucket: "agree", outcome: "ok" })
  })

  it("a typed array and a Date are reported as instances and not entered: one fact each", async () => {
    expect(erasedOf(await run("typed"))).toEqual([{ path: "$", what: "instance", detail: "Uint8Array" }])
    // The clone keeps a typed array's elements only, and its instance fact is never dropped (no record class is one): its
    // own fields are not walked, so a large typed array costs no per-index walk.
    expect(erasedOf(await run("typedWithField"))).toEqual([{ path: "$", what: "instance", detail: "Bytes" }])
    expect(erasedOf(await run("date"))).toEqual([{ path: "$", what: "instance", detail: "Date" }])
  })

  it("the blind spot of T-P6-49 is narrowed: only the prototype's check by name remains", () => {
    const line = BLIND_SPOTS.filter((b) => b.startsWith("an instance of a class admitted as a record"))
    expect(line).toHaveLength(1)
    expect(line[0]).toContain("the prototype is checked by the class name, not by identity")
    expect(line[0]).not.toContain("does not look inside")
  })
})
