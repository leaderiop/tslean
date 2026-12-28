import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import type { TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"
import { missingOnWidening, nonRecordFlow } from "../src/ownership/exact.ts"
import { memoInTests } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/* T-P6-83: a flow with two gaps is judged on both. `widerRecordFlow` (lower/expr.ts) relates the fields of a record class,
 * as it does a plain record's; `missingOnWidening` (ownership/exact.ts) reports, beside a gap at the value itself, which
 * shallow exactness excuses, the first gap below it, which only deep exactness does. */

const SRC = `export class Pt {
  readonly x: number = 0
  readonly y: number = 0
}
export interface W { readonly x: number; readonly y: number; readonly z: number }
export class Outer {
  readonly p: Pt
  constructor(p: Pt) { this.p = p }
}
export class Many {
  readonly ps: readonly Pt[]
  constructor(ps: readonly Pt[]) { this.ps = ps }
}
export class Nest {
  readonly o: Outer
  constructor(o: Outer) { this.o = o }
}
export function classField(o: { readonly p: W }): Outer { return o }
export function classElements(o: { readonly ps: readonly W[] }): Many { return o }
export function classInClass(o: { readonly o: { readonly p: W } }): Nest { return o }
export function classBelowRecord(o: { readonly h: { readonly p: W } }): { readonly h: Outer } { return o }
export function classFieldSafe(o: { readonly p: Pt }): Outer { return o }
export function classInClassSafe(o: { readonly o: { readonly p: Pt } }): Nest { return o }

export interface OwnAndBelow { readonly p: W; readonly q: number }
export interface OwnOnly { readonly p: Pt; readonly q: number }
export function bothReturned(o: OwnAndBelow): Outer { return o }
function readsOnly(o: Outer): number { return o.p.x }
function handsBack(o: Outer): Outer { return o }
export function argBelow(o: { readonly p: W }): number { return readsOnly(o) }
export function argOwn(o: OwnOnly): number { return readsOnly(o) }
export function argBoth(o: OwnAndBelow): number { return readsOnly(o) }
export function argBothEscapes(o: OwnAndBelow): number { return handsBack(o).p.x }
export type OwnOrBelow = { readonly kind: "own"; readonly p: Pt } | { readonly kind: "below"; readonly p: W }
export type BothOwn = { readonly kind: "own"; readonly p: Pt } | { readonly kind: "too"; readonly p: Pt }
export function argSecondPart(o: OwnOrBelow): number { return readsOnly(o) }
export function argBothParts(o: BothOwn): number { return readsOnly(o) }
export type BelowOrOwn = { readonly kind: "below"; readonly p: W } | { readonly kind: "own"; readonly p: Pt }
export function argFirstPart(o: BelowOrOwn): number { return readsOnly(o) }
export interface V { readonly x: number; readonly y: number; readonly w: number }
export type BelowTwice = { readonly kind: "one"; readonly p: W } | { readonly kind: "two"; readonly p: V }
export function argBelowTwice(o: BelowTwice): number { return readsOnly(o) }
export class Kinded {
  readonly kind: "a" | "b"
  readonly p: Pt
  constructor(kind: "a" | "b", p: Pt) { this.kind = kind; this.p = p }
}
function readsKinded(o: Kinded): number { return o.p.x }
export type OwnThenOnlyBelow = { readonly kind: "a"; readonly p: Pt; readonly q: number } | { readonly kind: "b"; readonly p: W }
export type OnlyBelowThenOwn = { readonly kind: "a"; readonly p: W } | { readonly kind: "b"; readonly p: Pt; readonly q: number }
export type OwnTwice = { readonly kind: "a"; readonly p: Pt; readonly q: number } | { readonly kind: "b"; readonly p: Pt; readonly q: number }
export function argOwnThenOnlyBelow(o: OwnThenOnlyBelow): number { return readsKinded(o) }
export function argOnlyBelowThenOwn(o: OnlyBelowThenOwn): number { return readsKinded(o) }
export function argOwnTwice(o: OwnTwice): number { return readsKinded(o) }

export class Link {
  readonly next: Link | undefined
  readonly v: number
  constructor(next: Link | undefined, v: number) { this.next = next; this.v = v }
}
export interface WideLink { readonly next: WideLink | undefined; readonly v: number; readonly w: number }
export interface SameLink { readonly next: SameLink | undefined; readonly v: number }
function firstOf(l: Link): number { return l.v }
export function linkWide(l: WideLink): number { return firstOf(l) }
export function linkSafe(l: SameLink): Link { return l }

export interface PtTree { readonly kids: readonly PtTree[]; readonly p: Pt }
export interface PtTreeToo { readonly kids: readonly PtTreeToo[]; readonly p: Pt }
export interface WTree { readonly kids: readonly WTree[]; readonly p: W }
export function treeWide(t: WTree): PtTree { return t }
export function treeSafe(t: PtTreeToo): PtTree { return t }

export interface S { readonly a: number }
export interface D { readonly a: number; readonly n?: string }
export interface HS { readonly inner: S }
export interface HD { readonly note?: string; readonly inner: D }
export interface DH { readonly inner: D; readonly note?: string }
export function sibling(p: S): HD { const s: HS = { inner: p }; return s }
export function siblingAfter(p: S): DH { const s: HS = { inner: p }; return s }
export function siblingDeep(): HD { const s: HS = { inner: { a: 1 } }; return s }
export function siblingParam(s: HS): HD { return s }
export interface OnlyNote { readonly note?: string; readonly inner: S }
export function ownOnly(p: S): OnlyNote { const s: HS = { inner: p }; return s }

export interface Bare { readonly next: Bare | undefined }
export interface Extra { readonly extra?: string; readonly next: Extra | undefined }
export function recursive(inner: Bare): Extra { const v: Bare = { next: inner }; return v }
export function recursiveDeep(): Extra { const v: Bare = { next: { next: undefined } }; return v }

export type Shape = { readonly kind: "one"; readonly note?: string; readonly inner: S } | { readonly kind: "two"; readonly note?: string; readonly inner: D }
export interface Two { readonly kind: "two"; readonly inner: S }
export function intoVariant(p: S): Shape { const s: Two = { kind: "two", inner: p }; return s }
export function intoVariantDeep(): Shape { const s: Two = { kind: "two", inner: { a: 1 } }; return s }

function call(f: (p: S) => HD): number { return f({ a: 1 }).inner.a }
export function lambda(): number { return call((p): HS => ({ inner: p })) }
export function lambdaDeep(): number { return call((p): HS => ({ inner: { a: p.a } })) }
export function lambdaParam(s: HS): number { return call((_p): HS => s) }
function callRecursive(f: (p: Bare) => Extra): number { return f({ next: undefined }).next === undefined ? 0 : 1 }
export function lambdaRecursive(): number { return callRecursive((p): Bare => ({ next: p })) }
export interface ExtraAfter { readonly next: ExtraAfter | undefined; readonly extra?: string }
function callRecursiveAfter(f: (p: Bare) => ExtraAfter): number { return f({ next: undefined }).next === undefined ? 0 : 1 }
export function lambdaRecursiveAfter(): number { return callRecursiveAfter((p): Bare => ({ next: p })) }
export function lambdaThrows(): number { return call((_p): HS => { throw new Error("none") }) }
`

const FLAGS = { strict: true, exactOptionalPropertyTypes: true, noUncheckedIndexedAccess: true, noEmit: true, module: "nodenext", moduleResolution: "nodenext", target: "es2022", types: [], lib: ["es2022"] }

const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

const extraction = memoInTests(async () => {
  const dir = mkdtempSync(join(tmpdir(), "tsl-flow-relations-below-"))
  dirs.push(dir)
  writeFileSync(join(dir, "input.ts"), SRC)
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: FLAGS, files: ["input.ts"] }))
  return extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
})

/** The outcome of the function `name` and the messages about it: a lowering refusal is located in it, a later one names it. */
async function judged(name: string): Promise<{ readonly status: string | undefined; readonly codes: readonly string[]; readonly messages: string }> {
  const { program, outcomes } = await extraction()
  const outcome = outcomes.find((o) => o.decl === `v:input.ts#${name}`) as { readonly status: string; readonly codes?: readonly string[] } | undefined
  const start = SRC.lastIndexOf("\n", SRC.indexOf(`function ${name}(`)) + 1
  const next = SRC.indexOf("\n", start)
  const about = program.diagnostics.filter((d) => JSON.stringify(d).includes(`input.ts#${name}"`) || (d.span != null && d.span.start >= start && d.span.start < next))
  return { status: outcome?.status, codes: outcome?.codes ?? [], messages: about.map((d) => d.message).join("\n") }
}
const refused = async (name: string, code: string, text: string): Promise<void> => {
  const got = await judged(name)
  expect(got, name).toMatchObject({ status: "refused", codes: [code] })
  expect(got.messages, name).toContain(text)
}
const extracted = async (name: string): Promise<void> => expect(await judged(name), name).toMatchObject({ status: "extracted", messages: "" })

const T = { timeout: 120000 }

describe("widerRecordFlow looks at the fields of a record class", () => {
  it.each([
    ["classField", "`z` (at `.p` of the value) flows to the class type Pt"],
    ["classElements", "`z` (at `.ps[]` of the value) flows to the class type Pt"],
    ["classInClass", "`z` (at `.o.p` of the value) flows to the class type Pt"],
    ["classBelowRecord", "`z` (at `.h.p` of the value) flows to the class type Pt"],
    ["argBelow", "`z` (at `.p` of the value) flows to the class type Pt"],
  ])("%s is refused at the field", T, (name, text) => refused(name, "TSL-E214", text))

  it.each(["classFieldSafe", "classInClassSafe", "linkSafe"])("%s, which drops nothing, is extracted", T, (name) => extracted(name))

  it("a class pair that drops a key itself keeps that finding", T, () => refused("bothReturned", "TSL-E214", "own property `q` flows to the class type Outer"))

  it("an argument its callee only reads is excused the key dropped at the value, not one dropped below", T, async () => {
    await extracted("argOwn")
    await refused("argBoth", "TSL-E214", "`z` (at `.p` of the value) flows to the class type Pt")
    await refused("argBothEscapes", "TSL-E214", "own property `q` flows to the class type Outer")
    expect((await judged("argBothEscapes")).messages).toContain("handsBack can let the narrowed value out")
  })

  it("an argument of a union type is judged below in each part, not only in the first", T, async () => {
    await extracted("argBothParts")
    await refused("argSecondPart", "TSL-E214", "`z` (at `.p` of the value) flows to the class type Pt")
    expect((await judged("argSecondPart")).messages).toContain('a value of type `{ readonly kind: "below"')
    await refused("argFirstPart", "TSL-E214", "`z` (at `.p` of the value) flows to the class type Pt")
    await refused("argBelowTwice", "TSL-E214", "`z` (at `.p` of the value) flows to the class type Pt")
  })

  it("an argument with one part that only drops a key below is never deferred to its callee", T, async () => {
    await extracted("argOwnTwice")
    await refused("argOwnThenOnlyBelow", "TSL-E214", "own property `q` flows to the class type Kinded")
    await refused("argOnlyBelowThenOwn", "TSL-E214", "`z` (at `.p` of the value) flows to the class type Pt")
  })

  it("a recursive class pair met again below the value drops its key there too", T, () => refused("linkWide", "TSL-E214", "`w` (at `.next` of the value) flows to the class type Link"))

  it("a record recursive through an array: refused when unsafe, extracted when safe", T, async () => {
    await refused("treeWide", "TSL-E214", "`z` (at `.p` of the value) flows to the class type Pt")
    await extracted("treeSafe")
  })
})

describe("a gap excused at the value does not excuse one below it", () => {
  it.each([
    ["sibling", "reads `inner.n`"],
    ["siblingAfter", "reads `inner.n`"],
    ["siblingParam", "reads `note`"],
    ["recursive", "reads `next.extra`"],
    ["intoVariant", "reads `inner.n`"],
    ["lambda", "reads `(result).inner.n`"],
    ["lambdaParam", "reads `(result).note`"],
    ["lambdaRecursive", "reads `(result).next.extra`"],
    // Refused before too, by the widening's own first path.
    ["lambdaRecursiveAfter", "reads `(result).extra`"],
    ["lambdaThrows", "reads `(result).note`"],
  ])("%s is refused: it %s", T, (name, text) => refused(name, "TSL-E305", text))

  it.each(["siblingDeep", "ownOnly", "recursiveDeep", "intoVariantDeep", "lambdaDeep"])("%s, exact as deep as its gaps, is extracted", T, (name) => extracted(name))
})

describe("the relations of exact.ts on declaration tables", () => {
  const NUM: TsirType = { k: "num" }
  const ref = (decl: string): TsirType => ({ k: "ref", decl }) as TsirType
  const array = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: false })
  const option = (some: TsirType): TsirType => ({ k: "option", some, none: "undef" })
  const table = (records: Readonly<Record<string, Readonly<Record<string, TsirType>>>>, ...others: readonly unknown[]): ReadonlyMap<string, TsirTypeDecl> =>
    new Map([
      ...Object.entries(records).map(([id, fields]) => [id, { k: "record", id, name: id, exact: true, fields: Object.entries(fields).map(([name, type]) => ({ name, type, optional: false })) } as unknown as TsirTypeDecl] as const),
      ...others.map((decl) => [(decl as { readonly id: string }).id, decl as TsirTypeDecl] as const),
    ])

  it("missingOnWidening names the first gap, and the first one below when the first is at the value", () => {
    const decls = table({ S: {}, D: { n: option(NUM) }, HS: { inner: ref("S") }, HD: { note: option(NUM), inner: ref("D") }, DH: { inner: ref("D"), note: option(NUM) } })
    expect(missingOnWidening(ref("HS"), ref("HD"), decls)).toEqual({ path: "note", nested: false, below: "inner.n" })
    expect(missingOnWidening(option(ref("HS")), option(ref("HD")), decls)).toEqual({ path: "note", nested: false, below: "inner.n" })
    expect(missingOnWidening(ref("HS"), option(ref("HD")), decls)).toEqual({ path: "note", nested: false, below: "inner.n" })
    expect(missingOnWidening(option(ref("HS")), ref("HD"), decls)).toEqual({ path: "note", nested: false, below: "inner.n" })
    expect(missingOnWidening(ref("HS"), ref("DH"), decls)).toEqual({ path: "inner.n", nested: true })
    expect(missingOnWidening(array(ref("HS")), array(ref("HD")), decls)).toEqual({ path: "[].note", nested: true })
    expect(missingOnWidening(ref("S"), ref("D"), decls)).toEqual({ path: "n", nested: false })
  })

  it("missingOnWidening starts below the value inside a container: a recursive element keeps its shortest path", () => {
    const decls = table({ Bare: { next: option(ref("Bare")) }, After: { next: option(ref("After")), extra: option(NUM) } })
    expect(missingOnWidening(array(ref("Bare")), array(ref("After")), decls)).toEqual({ path: "[].extra", nested: true })
    expect(missingOnWidening(ref("Bare"), ref("After"), decls)).toEqual({ path: "next.extra", nested: true })
  })

  it("missingOnWidening looks below in every variant the value can be", () => {
    // The first variant has a gap at the value only; the second also one below it.
    const union = { k: "union", id: "U", name: "U", tagField: "k", variants: [{ tag: "a", record: "A" }, { tag: "b", record: "B" }] }
    const decls = table({ S: {}, D: { n: option(NUM) }, From: { k: { k: "str" }, inner: ref("S") }, A: { note: option(NUM), inner: ref("S") }, B: { note: option(NUM), inner: ref("D") } }, union)
    expect(missingOnWidening(ref("From"), ref("U"), decls)).toEqual({ path: "note", nested: false, below: "inner.n" })
  })

  it("nonRecordFlow judges each variant of a union at a record", () => {
    const union = { k: "union", id: "U", name: "U", tagField: "k", variants: [{ tag: "a", record: "A" }, { tag: "b", record: "B" }] }
    const decls = table({ Len: { length: NUM }, To: { l: ref("Len") }, A: { l: ref("Len") }, B: { l: array(NUM) } }, union)
    expect(nonRecordFlow(ref("U"), ref("To"), decls)).toEqual({ path: "l", kind: "an array" })
    expect(nonRecordFlow(ref("A"), ref("To"), decls)).toBeUndefined()
  })

  it("a key a union member leaves undeclared is no constant of the record it lands at (EL-COMP-018)", () => {
    const open = { k: "record", id: "Open", name: "Open", exact: false, fields: [{ name: "k", type: { k: "str" }, optional: true }, { name: "v", type: NUM, optional: false }] }
    const named = (id: string, constant: string) => ({ k: "record", id, name: id, exact: true, fields: [{ name: "v", type: NUM, optional: false }], constants: [{ name: constant, value: "a" }] })
    const decls = table({ Plain: { v: NUM } }, open, named("K", "k"), named("Z", "z"))
    expect(nonRecordFlow(ref("Open"), ref("K"), decls)).toMatchObject({ path: "k" })
    for (const id of ["Z", "Plain"]) expect(nonRecordFlow(ref("Open"), ref(id), decls), id).toBeUndefined()
  })

  it("nonRecordFlow judges an option narrowed away by its payload", () => {
    const decls = table({ Len: { length: NUM } })
    expect(nonRecordFlow(option(array(NUM)), ref("Len"), decls)).toEqual({ path: "", kind: "an array" })
    expect(nonRecordFlow(option(ref("Len")), ref("Len"), decls)).toBeUndefined()
  })
})
