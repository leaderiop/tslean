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

/* T-P6-67: a value whose type is a record with a key beyond the fields of an admitted record class (T-P6-05, T-P6-09),
 * flowing to a position of that class type, is refused TSL-E214, located at the value. TypeScript does not excess-check a
 * value that is not a fresh literal, so `const o = { x: 1, y: 2, z: 3 }; return o` type-checks as a `Pt`, and the record of
 * `Pt` would drop `z`, an own property Node keeps (the DRT compares an instance of a record class by its own data
 * properties, T-P6-49; T-P6-67's handoff has the DRT before and after). A value of exactly the class type (a parameter, a
 * fresh instance) still flows to every position unchanged. A literal at the class type is T-P6-62's. */

/** A record class of another module (T-P6-47): a wider value reaches it through an import. */
const OTHER = `export class Box {
  readonly v: number
  constructor(v: number) {
    this.v = v
  }
}
`

const SRC = `import { Box } from "./other.ts"
export class Rect {
  readonly w: number
  readonly h: number
  constructor(w: number, h: number) {
    this.w = w
    this.h = h
  }
  get area(): number {
    return this.w * this.h
  }
  scaled(k: number): number {
    return this.w * k
  }
}
export class Pt {
  readonly x: number = 0
  readonly y: number = 0
}
export interface IPt {
  readonly x: number
  readonly y: number
}
export type W = { readonly x: number; readonly y: number; readonly z: number }
export class TagA {
  readonly tag = "a"
  readonly v: number = 0
}
export class TagB {
  readonly tag = "b"
  readonly w: number = 0
}
export type Shape = { readonly kind: "p"; readonly x: number; readonly y: number } | { readonly kind: "q"; readonly r: number }
export function take(p: Pt): number {
  return p.x
}
export function id<T>(t: T): T {
  return t
}
export function viaLocal(): Rect {
  const o = { w: 1, h: 2, area: 7, scaled: (k: number) => k }
  return o
}
export function widePtLocal(): Pt {
  const o = { x: 1, y: 2, z: 3 }
  return o
}
export function argument(): number {
  const o = { x: 1, y: 2, z: 3 }
  return take(o)
}
export function binding(): number {
  const o = { x: 1, y: 2, z: 3 }
  const p: Pt = o
  return p.x
}
export function assignment(): Pt {
  let p: Pt = new Pt()
  const o = { x: 1, y: 2, z: 3 }
  p = o
  return p
}
export function field(): { readonly p: Pt } {
  const o = { x: 1, y: 2, z: 3 }
  return { p: o }
}
export function element(): readonly Pt[] {
  const o = { x: 1, y: 2, z: 3 }
  return [o]
}
export function option(b: boolean): Pt | undefined {
  const o = { x: 1, y: 2, z: 3 }
  return b ? o : undefined
}
export async function awaited(): Promise<Pt> {
  const o = { x: 1, y: 2, z: 3 }
  return o
}
export function generic(): Pt {
  const o = { x: 1, y: 2, z: 3 }
  return id(o)
}
export function lambda(): () => Pt {
  const o = { x: 1, y: 2, z: 3 }
  return () => o
}
export function imported(): Box {
  const o = { v: 1, u: 2 }
  return o
}
export function wholeArray(): readonly Pt[] {
  const os = [{ x: 1, y: 2, z: 3 }]
  return os
}
export function arraySpread(): readonly Pt[] {
  const os = [{ x: 1, y: 2, z: 3 }]
  return [...os]
}
export function objectSpread(): Pt {
  const o = { x: 1, y: 2, z: 3 }
  return { ...o }
}
export function objectSpreads(a: { readonly x: number }, b: { readonly y: number; readonly z: number }): Pt {
  return { ...a, ...b }
}
export function optionalElements(): readonly (Pt | undefined)[] {
  const os = [{ x: 1, y: 2, z: 3 }, undefined]
  return os
}
export function recordField(): { readonly p: Pt } {
  const n = { p: { x: 1, y: 2, z: 3 } }
  return n
}
export function tuple(): readonly [Pt, number] {
  const t: [W, number] = [{ x: 1, y: 2, z: 3 }, 1]
  return t
}
export function tupleToArray(): readonly Pt[] {
  const t: [W] = [{ x: 1, y: 2, z: 3 }]
  return t
}
export function set(): ReadonlySet<Pt> {
  const s = new Set<W>()
  return s
}
export function map(): ReadonlyMap<string, Pt> {
  const m = new Map<string, W>()
  return m
}
export function fnValue(): () => Pt {
  const f = (): W => ({ x: 1, y: 2, z: 3 })
  return f
}
export function variant(s: Shape): Pt {
  return s.kind === "p" ? s : new Pt()
}
export function wideTag(): TagA | TagB {
  const o = { tag: "b" as const, w: 1, z: 2 }
  return o
}
export function propertyRead(h: { readonly o: W }): Pt {
  return h.o
}
export function elementRead(t: readonly [W]): Pt {
  return t[0]
}
export function nullish(a: W | undefined): Pt {
  return a ?? new Pt()
}
export function nonNull(a: W | undefined): Pt {
  return a!
}
export async function wideLater(): Promise<W> {
  return { x: 1, y: 2, z: 3 }
}
export async function awaitedCall(): Promise<Pt> {
  return await wideLater()
}
export function asserted(o: Pt): Pt {
  return o as W
}
export function angled(o: Pt): Pt {
  return <W>o
}
export function tupleSlot(t: readonly [number, W]): readonly [number, Pt] {
  return t
}
export function concatArray(os: W[]): Pt[] {
  const ps: Pt[] = []
  return ps.concat(os)
}
export function concatReadonly(os: readonly W[]): readonly Pt[] {
  const ps: readonly Pt[] = []
  return ps.concat(os)
}
export function concatSeveral(os: W[], qs: Pt[]): Pt[] {
  const ps: Pt[] = []
  return ps.concat(qs, os)
}
export function concatTuple(t: readonly [W]): Pt[] {
  const ps: Pt[] = []
  return ps.concat(t)
}
export function fromArrayLike(os: readonly W[]): Pt[] {
  return Array.from<Pt>(os)
}
export function fromSet(s: ReadonlySet<W>): Pt[] {
  return Array.from<Pt>(s)
}
export function fromMap(m: ReadonlyMap<string, W>): [string, Pt][] {
  return Array.from<[string, Pt]>(m)
}
export function okConcat(qs: Pt[], p: Pt): Pt[] {
  const ps: Pt[] = []
  return ps.concat(qs, p, [new Pt()])
}
export function okFrom(ps: readonly Pt[]): Pt[] {
  return Array.from<Pt>(ps)
}
export function okFromMap(m: ReadonlyMap<string, Pt>): [string, Pt][] {
  return Array.from<[string, Pt]>(m)
}
export function okConcatInterface(os: readonly W[]): readonly IPt[] {
  const ps: readonly IPt[] = []
  return ps.concat(os)
}
export function okReturn(p: Pt): Pt {
  return p
}
export function okArgument(p: Pt): number {
  return take(p)
}
export function okBinding(p: Pt): number {
  const q: Pt = p
  return q.x
}
export function okField(p: Pt): { readonly p: Pt } {
  return { p }
}
export function okElement(p: Pt): readonly Pt[] {
  return [p, new Pt()]
}
export function okArraySpread(ps: readonly Pt[]): readonly Pt[] {
  return [...ps]
}
export function okOption(b: boolean, p: Pt): Pt | undefined {
  return b ? p : undefined
}
export async function okAwaited(p: Pt): Promise<Pt> {
  return p
}
export function okSpread(p: Pt): Pt {
  return { ...p }
}
export function okFresh(): Pt {
  return new Pt()
}
export function okFreshRect(w: number): Rect {
  return new Rect(w, 2)
}
export function okRect(r: Rect): Rect {
  return r
}
export function okGeneric(p: Pt): Pt {
  return id(p)
}
export function okUnion(t: TagB): TagA | TagB {
  return t
}
export function okExactLocal(): Pt {
  const o = { x: 1, y: 2 }
  return o
}
export interface Chain {
  readonly next: Chain | undefined
  readonly n: number
}
export interface WideChain {
  readonly next: WideChain | undefined
  readonly n: number
  readonly z: number
}
export function okChain(c: WideChain): Chain {
  return c
}
export interface Kinded {
  readonly kind: string
}
export function okNestedUnion(h: { readonly s: Shape }): { readonly s: Kinded } {
  return h
}
export function okIntoUnion(h: { readonly s: { readonly kind: "q"; readonly r: number } }): { readonly s: Shape } {
  return h
}
export function okImported(b: Box): Box {
  return b
}
export function okInterface(): IPt {
  const o = { x: 1, y: 2, z: 3 }
  return o
}
`

const FLAGS = { strict: true, exactOptionalPropertyTypes: true, noUncheckedIndexedAccess: true, noEmit: true, module: "nodenext", moduleResolution: "nodenext", target: "es2022", types: [], lib: ["es2022"] }

const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

const extraction = memoInTests(async () => {
  const dir = mkdtempSync(join(tmpdir(), "tsl-record-class-wider-"))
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

/** The 1-based line and column, and the source offset, of `text` on the first line at or after the line containing `anchor`. */
function siteOf(anchor: string, text: string): { readonly line: number; readonly column: number; readonly start: number } {
  const lines = SRC.split("\n")
  const from = lines.findIndex((line) => line.includes(anchor))
  for (let i = from; i >= 0 && i < lines.length; i++) {
    const column = lines[i]!.indexOf(text)
    if (column >= 0) return { line: i + 1, column: column + 1, start: lines.slice(0, i).reduce((n, l) => n + l.length + 1, 0) + column }
  }
  throw new Error(`no ${text} after ${anchor}`)
}

/** Each refused function, a text on the line of its refusal, and the value the refusal spans within that text. */
const REFUSED: readonly (readonly [string, string, string])[] = [
  ["viaLocal", "return o", "o"],
  ["widePtLocal", "return o", "o"],
  ["binding", "const p: Pt = o", "o"],
  ["assignment", "p = o", "o"],
  ["field", "{ p: o }", "o"],
  ["element", "[o]", "o"],
  ["option", "b ? o : undefined", "o"],
  ["awaited", "return o", "o"],
  ["generic", "id(o)", "id(o)"],
  ["lambda", "() => o", "o"],
  ["imported", "return o", "o"],
  ["wholeArray", "return os", "os"],
  ["arraySpread", "[...os]", "[...os]"],
  // A spread's operand is judged at the literal's contextual type; spreads no one of which is a Pt, as the whole literal.
  ["objectSpread", "{ ...o }", "o"],
  ["objectSpreads", "{ ...a, ...b }", "{ ...a, ...b }"],
  ["optionalElements", "return os", "os"],
  ["recordField", "return n", "n"],
  ["tuple", "return t", "t"],
  ["tupleToArray", "return t", "t"],
  ["set", "return s", "s"],
  ["map", "return m", "m"],
  ["fnValue", "return f", "f"],
  ["variant", "? s :", "s"],
  ["wideTag", "return o", "o"],
  ["propertyRead", "h.o", "h.o"],
  ["elementRead", "t[0]", "t[0]"],
  ["nullish", "a ?? new Pt()", "a"],
  ["nonNull", "a!", "a!"],
  ["awaitedCall", "await wideLater()", "await wideLater()"],
  ["asserted", "o as W", "o as W"],
  ["angled", "<W>o", "<W>o"],
  ["tupleSlot", "return t", "t"],
  // An argument whose contextual type has no TSIR type is judged as the array the call converts it to: `ConcatArray<Pt>`
  // of `Array#concat` (each argument of several), `ArrayLike<Pt>` and `Iterable<Pt>` of `Array.from` (a Set's elements, a
  // Map's entries).
  ["concatArray", "ps.concat(os)", "os"],
  ["concatReadonly", "ps.concat(os)", "os"],
  ["concatSeveral", "ps.concat(qs, os)", "os"],
  ["concatTuple", "ps.concat(t)", "t"],
  ["fromArrayLike", "Array.from<Pt>(os)", "os"],
  ["fromSet", "Array.from<Pt>(s)", "s"],
  ["fromMap", "Array.from<[string, Pt]>(m)", "m"],
]

describe("a value of a wider record type at a record class type is refused TSL-E214, located (T-P6-67)", () => {
  it("viaLocal and widePtLocal are refused at the returned local, naming the dropped property and the class's fields", { timeout: 120000 }, async () => {
    const { outcome, fn, e214 } = await fixture()
    for (const name of ["viaLocal", "widePtLocal"]) {
      expect(outcome(name), name).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
      expect(fn(name), name).toBeUndefined()
    }
    const via = siteOf("function viaLocal", "return o")
    const viaRefusal = e214.find((d) => d.span?.line === via.line)
    expect(viaRefusal?.span?.column).toBe(via.column + "return ".length)
    expect(viaRefusal?.message).toContain("a value of type `{ w: number; h: number; area: number; scaled: (k: number) => number; }` with its own property `area` flows to the class type Rect")
    expect(viaRefusal?.message).toContain("the record of Rect holds only its readonly fields (w, h), so it would drop the own property the object keeps")
    const wide = siteOf("function widePtLocal", "return o")
    const wideRefusal = e214.find((d) => d.span?.line === wide.line)
    expect(wideRefusal?.span?.column).toBe(wide.column + "return ".length)
    expect(wideRefusal?.message).toContain("a value of type `{ x: number; y: number; z: number; }` with its own property `z` flows to the class type Pt")
    expect(wideRefusal?.message).toContain("the record of Pt holds only its readonly fields (x, y)")
  })

  it("at every flow position, through every container, and for each value form: refused at the value, spanning it", { timeout: 120000 }, async () => {
    const { outcome, e214 } = await fixture()
    for (const [name, at, text] of REFUSED) {
      expect(outcome(name), name).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
      const start = siteOf(`function ${name}(`, at).start + at.lastIndexOf(text)
      const refusal = e214.find((d) => d.span?.start === start)
      expect(refusal, `${name}: no refusal at ${JSON.stringify(text)}`).toBeDefined()
      // The span is the value's own: an outer form (`a ?? …`, `a!`, `o as W`, `await …`) is judged before its operand.
      expect(refusal!.span!.end - refusal!.span!.start, name).toBe(text.length)
      expect(refusal!.message, name).toContain("flows to the class type")
    }
  })

  it("names where below the value the key is dropped: an element, a field, a tuple slot, a function's result, a Map's value", { timeout: 120000 }, async () => {
    const { e214 } = await fixture()
    const at = (name: string, text: string) => e214.find((d) => d.span?.line === siteOf(`function ${name}(`, text).line)?.message
    expect(at("wholeArray", "return os")).toContain("own property `z` (at `[]` of the value) flows to the class type Pt")
    expect(at("optionalElements", "return os")).toContain("own property `z` (at `[]` of the value) flows to the class type Pt")
    expect(at("recordField", "return n")).toContain("own property `z` (at `.p` of the value) flows to the class type Pt")
    expect(at("tuple", "return t")).toContain("own property `z` (at `[0]` of the value) flows to the class type Pt")
    expect(at("tupleToArray", "return t")).toContain("own property `z` (at `[]` of the value) flows to the class type Pt")
    expect(at("tupleSlot", "return t")).toContain("own property `z` (at `[1]` of the value) flows to the class type Pt")
    expect(at("concatArray", "ps.concat(os)")).toContain("a value of type `W[]` with its own property `z` (at `[]` of the value) flows to the class type Pt")
    expect(at("concatReadonly", "ps.concat(os)")).toContain("a value of type `readonly W[]` with its own property `z` (at `[]` of the value) flows to the class type Pt")
    expect(at("fromSet", "Array.from<Pt>(s)")).toContain("own property `z` (at `[]` of the value) flows to the class type Pt")
    expect(at("fromMap", "Array.from<[string, Pt]>(m)")).toContain("own property `z` (at `[][1]` of the value) flows to the class type Pt")
    expect(at("set", "return s")).toContain("own property `z` (at `[]` of the value) flows to the class type Pt")
    expect(at("map", "return m")).toContain("own property `z` (at `[]` of the value) flows to the class type Pt")
    expect(at("fnValue", "return f")).toContain("own property `z` (at `()` of the value) flows to the class type Pt")
    // The tag of a union variant is an own property its variant record leaves out.
    expect(at("variant", "? s :")).toContain("own property `kind` flows to the class type Pt")
    // A union of record classes: the part the value is assignable to.
    expect(at("wideTag", "return o")).toContain("own property `z` flows to the class type TagB")
    expect(at("imported", "return o")).toContain("own property `u` flows to the class type Box")
  })

  it("a value of exactly the class type, a fresh instance and a literal-typed local with the class's fields flow unchanged", { timeout: 120000 }, async () => {
    const { outcome, fn } = await fixture()
    // T-P6-70: `argument` passes a wider local to `take`, which reads only `p.x`: the narrowing is unobservable, admitted
    // after lowering (T-P6-67 refused it at the argument). The refused argument cases are
    // record-class-argument-unobservable.test.ts's.
    const admitted = ["argument", "okReturn", "okArgument", "okBinding", "okField", "okElement", "okArraySpread", "okOption", "okAwaited", "okSpread", "okFresh", "okFreshRect", "okRect", "okGeneric", "okUnion", "okExactLocal", "okImported", "okConcat", "okFrom", "okFromMap"]
    for (const name of admitted) expect(outcome(name)?.status, name).toBe("extracted")
    expect(fn("okReturn")?.body).toMatchObject([{ k: "return", value: { k: "var", ref: "l:p", type: { k: "ref", decl: "t:input.ts#Pt" } } }])
    expect(fn("okFresh")?.body).toMatchObject([{ k: "return", value: { type: { k: "ref", decl: "t:input.ts#Pt" } } }])
    expect(fn("okField")?.body).toMatchObject([{ k: "return", value: { k: "object", fields: [{ name: "p", value: { k: "var", ref: "l:p", type: { k: "ref", decl: "t:input.ts#Pt" } } }] } }])
    expect(fn("okUnion")?.body).toMatchObject([{ k: "return", value: { k: "var", ref: "l:t", type: { k: "ref", decl: "t:input.ts#TagB" } } }])
  })

  it("an interface target is not this task's: a wider value there stays extracted (T-P6-69 owns its DRT divergence)", { timeout: 120000 }, async () => {
    const { outcome } = await fixture()
    expect(outcome("okInterface")?.status).toBe("extracted")
    // A recursive wider record at a recursive interface: the walk ends (no class below it), the flow is extracted.
    expect(outcome("okChain")?.status).toBe("extracted")
    // A discriminated union below a field, at an interface: no class to drop a key at.
    expect(outcome("okNestedUnion")?.status).toBe("extracted")
    expect(outcome("okIntoUnion")?.status).toBe("extracted")
    // `Array#concat` at an interface element: no class below it.
    expect(outcome("okConcatInterface")?.status).toBe("extracted")
  })
})
