import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/* T-P6-95: `widerRecordFlow` (lower/expr.ts) relates every part of a type the translator's conversion rebuilds: a
 * function's parameters, which the conversion narrows from the target's to the value's; a record into the variant of a
 * union below the value; an Effect's success value, a union of records into one record included. */

const SRC = `import type { Effect } from "effect"
export class Pt {
  readonly x: number = 0
  readonly y: number = 0
}
export interface W { readonly x: number; readonly y: number; readonly z: number }
export interface Same { readonly x: number; readonly y: number }

export function param(f: (p: Pt) => Pt): (w: W) => Pt { return f }
export function paramSafe(f: (p: Pt) => Pt): (w: Same) => Pt { return f }
export function paramInterface(f: (p: Same) => number): (w: W) => number { return f }
export function paramSecond(f: (n: number, p: Pt) => number): (n: number, w: W) => number { return f }
export function paramFewer(f: (p: Pt) => number): (w: W, n: number) => number { return f }
export function paramElements(f: (ps: readonly Pt[]) => number): (ws: readonly W[]) => number { return f }
export function paramRest(f: (...ps: readonly Pt[]) => number): (a: Same, b: W) => number { return f }
export function paramRestSafe(f: (...ps: readonly Pt[]) => number): (a: Same, b: Same) => number { return f }
export function paramField(o: { readonly f: (p: Pt) => Pt }): { readonly f: (w: W) => Pt } { return o }
export function paramOfParam(f: (g: (w: W) => number) => number): (g: (p: Pt) => number) => number { return f }
export function resultOfParam(f: (g: () => Pt) => number): (g: () => W) => number { return f }
export function resultOfParamSafe(f: (g: () => Pt) => number): (g: () => Same) => number { return f }
export function resultAfterParam(f: (p: Same) => W): (p: Same) => Pt { return f }

function readsPt(p: Pt): number { return p.x }
export function mapNamed(ws: readonly W[]): readonly number[] { return ws.map(readsPt) }
export function mapWrapped(ws: readonly W[]): readonly number[] { return ws.map((w) => readsPt(w)) }

export type V = { readonly k: "a"; readonly p: Pt } | { readonly k: "b"; readonly p: Same }
export interface AWide { readonly k: "a"; readonly p: W }
export interface ASafe { readonly k: "a"; readonly p: Same }
export interface BWide { readonly k: "b"; readonly p: W }
export interface AnyWide { readonly k: "a" | "b"; readonly p: W }
export type Other = { readonly k: "a"; readonly p: W; readonly q: number } | { readonly k: "b"; readonly p: W; readonly q: string }
export function union(o: { readonly h: AWide }): { readonly h: V } { return o }
export function unionSafe(o: { readonly h: ASafe }): { readonly h: V } { return o }
export function unionOtherVariant(o: { readonly h: BWide }): { readonly h: V } { return o }
export function unionElements(o: readonly AWide[]): readonly V[] { return o }
export function unionOption(o: { readonly h: AWide | undefined }): { readonly h: V | undefined } { return o }
export function unionParam(f: (v: V) => number): (o: AWide) => number { return f }
export function unionEitherTag(o: { readonly h: AnyWide }): { readonly h: V } { return o }
export type VLast = { readonly k: "a"; readonly p: Same } | { readonly k: "b"; readonly p: Pt }
export function unionEitherTagLast(o: { readonly h: AnyWide }): { readonly h: VLast } { return o }
export function unionFromVariantA(o: { readonly h: Extract<Other, { readonly k: "a" }> }): { readonly h: V } { return o }
export function unionFromVariantB(o: { readonly h: Extract<Other, { readonly k: "b" }> }): { readonly h: V } { return o }
export function unionOwnVariant(o: { readonly h: Extract<V, { readonly k: "a" }> }): { readonly h: V } { return o }
export class Holder {
  readonly v: V
  constructor(v: V) { this.v = v }
}
export function unionInClass(o: { readonly v: AWide }): Holder { return o }

export interface Rec { readonly k: string; readonly p: Pt }
export type FirstWide = { readonly k: "a"; readonly p: W } | { readonly k: "b"; readonly p: Pt }
export type SecondWide = { readonly k: "a"; readonly p: Pt } | { readonly k: "b"; readonly p: W; readonly n: number }
export type NoneWide = { readonly k: "a"; readonly p: Pt } | { readonly k: "b"; readonly p: Same; readonly n: number }
export function success(e: Effect.Effect<W>): Effect.Effect<Pt> { return e }
export function successSafe(e: Effect.Effect<Same>): Effect.Effect<Pt> { return e }
export function successOfResult(f: (n: number) => Effect.Effect<W>): (n: number) => Effect.Effect<Pt> { return f }
export function successFirst(e: Effect.Effect<FirstWide>): Effect.Effect<Rec> { return e }
export function successSecond(e: Effect.Effect<SecondWide>): Effect.Effect<Rec> { return e }
export function successNone(e: Effect.Effect<NoneWide>): Effect.Effect<Rec> { return e }

export interface Handle<T> {}
export function handle(h: Handle<W>): Handle<Pt> { return h }
export function handleField(s: { readonly h: Handle<W> }): { readonly h: Handle<Pt> } { return s }
export function handleOfEffect(e: Effect.Effect<W>): Handle<Pt> { return e }
`

const FLAGS = { strict: true, exactOptionalPropertyTypes: true, noUncheckedIndexedAccess: true, noEmit: true, module: "nodenext", moduleResolution: "nodenext", target: "es2022", types: [], lib: ["es2022"] }

const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

const extraction = memoInTests(async () => {
  const dir = mkdtempSync(join(tmpdir(), "tsl-wider-record-parts-"))
  dirs.push(dir)
  // The repository's own `effect`.
  symlinkSync(resolve(import.meta.dirname, "../../../node_modules"), join(dir, "node_modules"))
  writeFileSync(join(dir, "input.ts"), SRC)
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: FLAGS, files: ["input.ts"] }))
  return extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
})

/** The outcome of the function `name` and the messages located in it. */
async function judged(name: string): Promise<{ readonly status: string | undefined; readonly codes: readonly string[]; readonly messages: string }> {
  const { program, outcomes } = await extraction()
  const outcome = outcomes.find((o) => o.decl === `v:input.ts#${name}`) as { readonly status: string; readonly codes?: readonly string[] } | undefined
  const start = SRC.indexOf(`export function ${name}(`)
  const next = SRC.indexOf("\n", start)
  const about = program.diagnostics.filter((d) => d.span != null && d.span.start >= start && d.span.start < next)
  return { status: outcome?.status, codes: outcome?.codes ?? [], messages: about.map((d) => d.message).join("\n") }
}
const refused = async (name: string, path: string): Promise<void> => {
  const got = await judged(name)
  expect(got, name).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
  expect(got.messages, name).toContain(`own property \`z\` (at \`${path}\` of the value) flows to the class type Pt`)
}
const extracted = async (name: string): Promise<void> => expect(await judged(name), name).toMatchObject({ status: "extracted", messages: "" })

const T = { timeout: 120000 }

describe("a function's parameters are related from the target's to the value's", () => {
  it.each([
    ["param", "(param 1)"],
    ["paramSecond", "(param 2)"],
    ["paramFewer", "(param 1)"],
    ["paramElements", "(param 1)[]"],
    ["paramRest", "(param 2)"],
    ["paramField", ".f(param 1)"],
    ["paramOfParam", "(param 1)(param 1)"],
    ["resultOfParam", "(param 1)()"],
    ["resultAfterParam", "()"],
  ])("%s is refused at %s", T, refused)

  it.each(["paramSafe", "paramInterface", "paramRestSafe", "resultOfParamSafe"])("%s, which drops nothing at a class, is extracted", T, extracted)

  it("a named function that only reads its argument is refused as a value, and extracted when a lambda calls it", T, async () => {
    await refused("mapNamed", "(param 1)")
    await extracted("mapWrapped")
  })
})

describe("a record into a union below the value is related to the variant its discriminant names", () => {
  it.each([
    ["union", ".h.p"],
    ["unionElements", "[].p"],
    ["unionOption", ".h.p"],
    ["unionParam", "(param 1).p"],
    ["unionInClass", ".v.p"],
    ["unionFromVariantA", ".h.p"],
    ["unionEitherTag", ".h.p"],
    ["unionEitherTagLast", ".h.p"],
  ])("%s is refused at %s", T, refused)

  it.each(["unionSafe", "unionOwnVariant"])("%s, which drops nothing but the tag, is extracted", T, extracted)

  it.each(["unionOtherVariant", "unionFromVariantB"])("%s is not judged at the variant of another tag", T, extracted)
})

describe("an Effect's success value is converted", () => {
  it.each([
    ["success", "(success)"],
    ["successOfResult", "()(success)"],
    ["successFirst", "(success).p"],
    ["successSecond", "(success).p"],
  ])("%s is refused at %s", T, refused)

  it.each(["successSafe", "successNone"])("%s, which drops nothing at a class, is extracted", T, extracted)

  // `Handle` is opaque in the model: no conversion rebuilds its type argument (between two of them it is the identity, and
  // the translator has none from an Effect).
  it.each(["handle", "handleField", "handleOfEffect"])("%s, into a library type that is no Effect, is extracted", T, extracted)
})
