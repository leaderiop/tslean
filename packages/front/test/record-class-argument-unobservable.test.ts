import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/* T-P6-70: a value of a wider record type passed as an argument of a program function at a record class parameter is
 * narrowed by the conversion to the class's record (it drops an own property the JavaScript object keeps, T-P6-67). The
 * narrowing is unobservable when the narrowed value never leaves the callee, so the lowering no longer refuses such an
 * argument: it hands it to a judgement after lowering, on the callee's TSIR (`argumentNarrowingRefusals`,
 * `ownership/exact.ts`). Admitted when the callee throws nothing (transitively), its result and its other parameters hold
 * no record, and it uses the parameter only to read its fields; otherwise refused TSL-E214 (the caller's declaration,
 * T-P6-67's message, the argument's place and the reason). A wider value below the argument (an array of them) and a
 * generic callee stay refused at lowering, located at the argument. */

const OTHER = `export class Box {
  readonly v: number
  constructor(v: number) {
    this.v = v
  }
}
export function takeBox(b: Box): number {
  return b.v * 2
}
`

const SRC = `import { Box, takeBox } from "./other.ts"
import * as ns from "./other.ts"
export class Pt {
  readonly x: number = 0
  readonly y: number = 0
}
export type Color = "red" | "blue"
export function take(p: Pt): number {
  return p.x + p.y
}
export function mix(n: number, p: Pt, s: string): string {
  return s + String(n * p.x)
}
export function colorOf(p: Pt): Color {
  return p.x > 0 ? "red" : "blue"
}
export function reader(p: Pt): () => number {
  return () => p.x
}
export function idPt(p: Pt): Pt {
  return p
}
export function maybePt(p: Pt, b: boolean): Pt | undefined {
  return b ? undefined : new Pt()
}
export function listOf(p: Pt): readonly number[] {
  return [p.x, p.y]
}
export function ptsOf(p: Pt): readonly Pt[] {
  return [new Pt()]
}
export function maker(p: Pt): () => Pt {
  return () => new Pt()
}
export function throwIt(p: Pt): number {
  throw p
}
export function boom(n: number): number {
  if (n > 100) throw new Error("big")
  return n
}
export function throwsLater(p: Pt): number {
  return boom(p.x)
}
export function passOn(p: Pt): number {
  return take(p)
}
export function aliased(p: Pt): number {
  const q = p
  return q.x
}
export function pair(p: Pt, q: Pt): number {
  return p.x + q.y
}
export async function later(p: Pt): Promise<number> {
  return p.x
}
export function sumAll(ps: readonly Pt[]): number {
  return ps.length
}
export function numOrStr(p: Pt): string | number {
  return p.x > 0 ? p.x : "none"
}
export function tupleOf(p: Pt): readonly [number, Pt] {
  return [p.x, new Pt()]
}
export function mapOf(p: Pt): ReadonlyMap<string, Pt> {
  return new Map<string, Pt>()
}
export function unknownOf(p: Pt): unknown {
  return p.x
}
export function emptyOf(p: Pt): {} {
  return p.x
}
export function curried(p: Pt): (q: Pt) => number {
  return (q) => q.x + p.x
}
export function thrower(p: Pt): () => number {
  return () => {
    if (p.x > 0) throw new Pt()
    return p.y
  }
}
export function pick(p: Pt): (n: number) => number {
  return p.x > 0 ? boom : boom
}
export class Holder {
  readonly p: Pt
  constructor(p: Pt) {
    this.p = p
  }
}
export function restTake(...ps: Pt[]): number {
  return ps.length
}
export function okRead(): number {
  const o = { x: 1, y: 2, z: 3 }
  return take(o)
}
export function okMiddle(o: { readonly x: number; readonly y: number; readonly z: number }): string {
  return mix(1, o, "a")
}
export function okEnum(): Color {
  const o = { x: 1, y: 2, z: 3 }
  return colorOf(o)
}
export function okCapture(): number {
  const o = { x: 1, y: 2, z: 3 }
  const f = reader(o)
  return f()
}
export function okList(): readonly number[] {
  const o = { x: 1, y: 2, z: 3 }
  return listOf(o)
}
export function okImported(): number {
  const b = { v: 1, u: 2 }
  return takeBox(b)
}
export function okExact(p: Pt): number {
  return passOn(p) + pair(p, p)
}
export function okTypeofUnion(): string | number {
  const o = { x: 1, y: 2, z: 3 }
  return numOrStr(o)
}
export function viaTuple(): number {
  const o = { x: 1, y: 2, z: 3 }
  return tupleOf(o)[0]
}
export function viaMap(): number {
  const o = { x: 1, y: 2, z: 3 }
  return mapOf(o).size
}
export function viaUnknown(): unknown {
  const o = { x: 1, y: 2, z: 3 }
  return unknownOf(o)
}
export function viaEmpty(): {} {
  const o = { x: 1, y: 2, z: 3 }
  return emptyOf(o)
}
export function viaCurried(): number {
  const o = { x: 1, y: 2, z: 3 }
  const f = curried(o)
  return f(new Pt())
}
export function viaThrower(): number {
  const o = { x: 1, y: 2, z: 3 }
  const f = thrower(o)
  return f()
}
export function viaPick(): number {
  const o = { x: 1, y: 2, z: 3 }
  const f = pick(o)
  return f(1)
}
export function viaNew(): number {
  const o = { x: 1, y: 2, z: 3 }
  return new Holder(o).p.x
}
export function viaRest(): number {
  const o = { x: 1, y: 2, z: 3 }
  return restTake(o)
}
export function viaNamespace(): number {
  const b = { v: 1, u: 2 }
  return ns.takeBox(b)
}
export function viaId(): number {
  const o = { x: 1, y: 2, z: 3 }
  return idPt(o).x
}
export function viaOption(): boolean {
  const o = { x: 1, y: 2, z: 3 }
  return maybePt(o, true) === undefined
}
export function viaArray(): number {
  const o = { x: 1, y: 2, z: 3 }
  return ptsOf(o).length
}
export function viaMaker(): number {
  const o = { x: 1, y: 2, z: 3 }
  const f = maker(o)
  return f().x
}
export function viaThrow(): number {
  const o = { x: 1, y: 2, z: 3 }
  return throwIt(o)
}
export function viaThrowsLater(): number {
  const o = { x: 1, y: 2, z: 3 }
  return throwsLater(o)
}
export function viaPassOn(): number {
  const o = { x: 1, y: 2, z: 3 }
  return passOn(o)
}
export function viaAlias(): number {
  const o = { x: 1, y: 2, z: 3 }
  return aliased(o)
}
export function viaPair(): number {
  const o = { x: 1, y: 2, z: 3 }
  return pair(o, new Pt())
}
export async function viaAsync(): Promise<number> {
  const o = { x: 1, y: 2, z: 3 }
  return await later(o)
}
export function viaArrayArgument(): number {
  const os = [{ x: 1, y: 2, z: 3 }]
  return sumAll(os)
}
`

const FLAGS = { strict: true, exactOptionalPropertyTypes: true, noUncheckedIndexedAccess: true, noEmit: true, module: "nodenext", moduleResolution: "nodenext", target: "es2022", types: [], lib: ["es2022"] }

const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

const extraction = memoInTests(async () => {
  const dir = mkdtempSync(join(tmpdir(), "tsl-record-class-argument-"))
  dirs.push(dir)
  writeFileSync(join(dir, "input.ts"), SRC)
  writeFileSync(join(dir, "other.ts"), OTHER)
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { ...FLAGS, allowImportingTsExtensions: true }, files: ["input.ts", "other.ts"] }))
  return extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
})

async function fixture() {
  const { program, outcomes } = await extraction()
  const outcome = (name: string) => outcomes.find((o) => o.decl === `v:input.ts#${name}`)
  const fn = (name: string) => (program.modules.find((m) => m.path === "input.ts") as TsirModule).functions.find((f) => f.name === name)
  const e214 = program.diagnostics.filter((d) => d.code === "TSL-E214" && d.span?.file === "input.ts")
  return { outcome, fn, e214 }
}

/** The 1-based line of the first line of SRC containing `text`, and the 1-based column of `text` on it. */
function lineOf(text: string): { readonly line: number; readonly column: number } {
  const lines = SRC.split("\n")
  const index = lines.findIndex((line) => line.includes(text))
  if (index < 0) throw new Error(`no line contains ${text}`)
  return { line: index + 1, column: lines[index]!.indexOf(text) + 1 }
}

/** Each caller refused after lowering, the statement text before its call, the call, and the reason its message gives. */
const REFUSED: readonly (readonly [string, string, string, string])[] = [
  ["viaId", "return ", "idPt(o)", "its result type holds a record"],
  ["viaOption", "return ", "maybePt(o, true)", "its result type holds a record"],
  ["viaArray", "return ", "ptsOf(o)", "its result type holds a record"],
  ["viaMaker", "const f = ", "maker(o)", "its result type holds a record"],
  ["viaTuple", "return ", "tupleOf(o)", "its result type holds a record"],
  ["viaMap", "return ", "mapOf(o)", "its result type holds a record"],
  // `unknown` and `{}` are values the model does not see into; a returned function over a record is judged as holding one.
  ["viaUnknown", "return ", "unknownOf(o)", "its result type holds a record"],
  ["viaEmpty", "return ", "emptyOf(o)", "its result type holds a record"],
  ["viaCurried", "const f = ", "curried(o)", "its result type holds a record"],
  // A throw inside a returned lambda is the callee's own (its effect summary walks lambda bodies).
  ["viaThrower", "const f = ", "thrower(o)", "it may throw"],
  // A reference to a function that may throw is the callee's own throw (a returned function value included).
  ["viaPick", "const f = ", "pick(o)", "it may throw"],
  ["viaThrow", "return ", "throwIt(o)", "it may throw"],
  ["viaThrowsLater", "return ", "throwsLater(o)", "it may throw"],
  ["viaPassOn", "return ", "passOn(o)", "it uses p other than by reading its fields"],
  ["viaAlias", "return ", "aliased(o)", "it uses p other than by reading its fields"],
  ["viaPair", "return ", "pair(o, new Pt())", "its parameter q holds a record"],
]

describe("a wider record value at a record class argument the callee cannot let out is admitted (T-P6-70)", () => {
  it("a callee that only reads the fields, returns no record and throws nothing: the caller is extracted, its argument the wider value", { timeout: 120000 }, async () => {
    const { outcome, fn, e214 } = await fixture()
    for (const name of ["okRead", "okMiddle", "okEnum", "okCapture", "okList", "okImported", "okExact", "okTypeofUnion"]) expect(outcome(name), name).toMatchObject({ status: "extracted", codes: [] })
    // The argument is the wider local itself; the translation converts it at the parameter (T-P6-06's conversion).
    const returned = fn("okRead")?.body.at(-1)
    expect(returned).toMatchObject({ k: "return", value: { k: "call", callee: "v:input.ts#take", args: [{ k: "var" }] } })
    const arg = (returned as unknown as { value: { args: { type: { k: string; decl: string } }[] } }).value.args[0]!
    expect(arg.type.k).toBe("ref")
    expect(arg.type.decl).not.toBe("t:input.ts#Pt")
    expect(e214.filter((d) => d.span?.line === lineOf("return take(o)").line)).toEqual([])
  })
})

describe("a callee that can let the narrowed value out keeps the argument refused TSL-E214 (T-P6-70)", () => {
  it("returns it (a record result, an option, an array, a tuple, a Map, a function, an opaque value), throws (itself or through a callee), passes it on, stores it, or has another record parameter", { timeout: 120000 }, async () => {
    const { outcome, fn, e214 } = await fixture()
    for (const [name, before, call, reason] of REFUSED) {
      // `viaCurried` is also TSL-E309: it hands a value to the function value `f`.
      expect(outcome(name)?.status, name).toBe("refused")
      expect(outcome(name)?.codes, name).toEqual(name === "viaCurried" ? ["TSL-E214", "TSL-E309"] : ["TSL-E214"])
      expect(fn(name), name).toBeUndefined()
      const header = lineOf(`function ${name}(`)
      const refusal = e214.find((d) => d.span?.line === header.line)
      expect(refusal, `${name}: no refusal at its declaration`).toBeDefined()
      const site = lineOf(`${before}${call}`)
      expect(refusal!.message, name).toContain("a value of type `{ x: number; y: number; z: number; }` with its own property `z` flows to the class type Pt")
      expect(refusal!.message, name).toContain(`it is argument 1 of the call of ${call.slice(0, call.indexOf("("))} at input.ts:${site.line}:${site.column + before.length + call.indexOf("(") + 1}`)
      expect(refusal!.message, name).toContain(reason)
    }
  })

  it("an async callee: its result is a promise of a number, but a rejection is its throw channel and it is judged by its effects", { timeout: 120000 }, async () => {
    const { outcome } = await fixture()
    // `later` cannot throw, holds no record in its result and reads only `p.x`: admitted like a plain callee.
    expect(outcome("viaAsync")?.status).toBe("extracted")
  })

  it("a wider value below the argument, a constructor's, a rest parameter's and a namespace member's argument are judged at lowering, located at the argument", { timeout: 120000 }, async () => {
    const { outcome, e214 } = await fixture()
    for (const [name, before, value, text] of [
      ["viaArrayArgument", "return sumAll(", "os", "own property `z` (at `[]` of the value) flows to the class type Pt"],
      ["viaNew", "return new Holder(", "o", "own property `z` flows to the class type Pt"],
      ["viaRest", "return restTake(", "o", "own property `z` flows to the class type Pt"],
      ["viaNamespace", "return ns.takeBox(", "b", "own property `u` flows to the class type Box"],
    ] as const) {
      expect(outcome(name), name).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
      const site = lineOf(`${before}${value})`)
      const refusal = e214.find((d) => d.span?.line === site.line)
      expect(refusal?.span?.column, name).toBe(site.column + before.length)
      expect(refusal?.span && refusal.span.end - refusal.span.start, name).toBe(value.length)
      expect(refusal?.message, name).toContain(text)
      expect(refusal?.message, name).not.toContain("can let the narrowed value out")
    }
    // A generic callee (`id(o)`, a monomorphized instance) stays refused at the argument: record-class-wider-value.test.ts.
  })
})
