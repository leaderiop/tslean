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

/* T-P6-82: the three flow relations (`widerRecordFlow` of lower/expr.ts, `missingOnWidening` and `nonRecordFlow` of
 * ownership/exact.ts) judge a flow at any nesting depth. Each used to stop at a counter (8, 16, 16) and answer "nothing
 * found", so the flow one level deeper was extracted. A walk now ends because it relates each pair of types once. */

/** Both sides of each old limit, and a depth just under the type mapper's own bound (32, `TSL-E118`). */
const DEPTHS = [7, 8, 9, 10, 15, 16, 17, 18, 30]

const arrays = (elem: string, depth: number): string => elem + "[]".repeat(depth)

const SRC = `export class Pt {
  readonly x: number = 0
  readonly y: number = 0
}
export interface W { readonly x: number; readonly y: number; readonly z: number }
export interface Src { readonly a: number }
export interface Dst { readonly a: number; readonly note?: string }
export interface Len { readonly length: number }
${DEPTHS.map(
  (n) => `export function wide${n}(v: ${arrays("W", n)}): ${arrays("Pt", n)} { return v }
export function missing${n}(v: ${arrays("Src", n)}): ${arrays("Dst", n)} { return v }
export function nonRecord${n}(v: ${arrays("number[]", n)}): ${arrays("Len", n)} { return v }`,
).join("\n")}

export interface PtChain { readonly next: PtChain | undefined; readonly p: Pt }
export interface PtChainToo { readonly next: PtChainToo | undefined; readonly p: Pt }
export interface WChain { readonly next: WChain | undefined; readonly p: W }
export function chainWide(v: WChain): PtChain { return v }
export function chainWideSafe(v: PtChainToo): PtChain { return v }

export interface SrcChain { readonly next: SrcChain | undefined; readonly s: Src }
export interface SrcChainToo { readonly next: SrcChainToo | undefined; readonly s: Src }
export interface DstChain { readonly next: DstChain | undefined; readonly s: Dst }
export function chainMissing(v: SrcChain): DstChain { return v }
export function chainMissingSafe(v: SrcChain): SrcChainToo { return v }

export interface ArrChain { readonly next: ArrChain | undefined; readonly l: readonly number[] }
export interface LenChain { readonly next: LenChain | undefined; readonly l: Len }
export interface LenChainToo { readonly next: LenChainToo | undefined; readonly l: Len }
export function chainNonRecord(v: ArrChain): LenChain { return v }
export function chainNonRecordSafe(v: LenChainToo): LenChain { return v }

export interface Bare { readonly next: Bare | undefined }
export interface Extra { readonly next: Extra | undefined; readonly extra?: string }
export function shallowExact(inner: Bare): Extra {
  const v: Bare = { next: inner }
  return v
}
export function deepExact(): Extra {
  const v: Bare = { next: { next: undefined } }
  return v
}

export interface MaybeZ { readonly x: number; readonly y: number; readonly z?: number }
export interface SwapFrom { readonly p: Pt; readonly q: MaybeZ }
export interface SwapTo { readonly p: MaybeZ; readonly q: Pt }
export function swapWide(v: () => SwapFrom): () => SwapTo { return v }
export interface ParamFrom { readonly p: Dst; readonly q: (d: Dst) => number }
export interface ParamTo { readonly p: Src; readonly q: (s: Src) => number }
export function swapMissing(v: ParamFrom): ParamTo { return v }

/** The flows of \`wide9\` and \`missing17\` at a second site: what one walk met does not hide another walk's finding. */
export function wideAgain(v: ${arrays("W", 9)}): ${arrays("Pt", 9)} { return v }
export function missingAgain(v: ${arrays("Src", 17)}): ${arrays("Dst", 17)} { return v }

export function fromMap(m: ReadonlyMap<string, ${arrays("W", 9)}>): [string, ${arrays("Pt", 9)}][] {
  return Array.from<[string, ${arrays("Pt", 9)}]>(m)
}
`

const FLAGS = { strict: true, exactOptionalPropertyTypes: true, noUncheckedIndexedAccess: true, noEmit: true, module: "nodenext", moduleResolution: "nodenext", target: "es2022", types: [], lib: ["es2022"] }

const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

const extraction = memoInTests(async () => {
  const dir = mkdtempSync(join(tmpdir(), "tsl-deep-flow-relations-"))
  dirs.push(dir)
  writeFileSync(join(dir, "input.ts"), SRC)
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: FLAGS, files: ["input.ts"] }))
  return extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
})

async function fixture() {
  const { program, outcomes } = await extraction()
  const outcome = (name: string) => outcomes.find((o) => o.decl === `v:input.ts#${name}`)
  /** The messages of the diagnostics about the function `name`: a lowering refusal is located in it, an exactness one names it. */
  const messages = (name: string): string => {
    const start = SRC.indexOf(`export function ${name}(`)
    const next = SRC.indexOf("\nexport ", start + 1)
    const end = next === -1 ? SRC.length : next
    const about = program.diagnostics.filter((d) => JSON.stringify(d).includes(`input.ts#${name}"`) || (d.span != null && d.span.start >= start && d.span.start < end))
    return about.map((d) => d.message).join("\n")
  }
  return { program, outcome, messages }
}

describe("each relation refuses a flow on both sides of its old limit and near the mapper's bound", () => {
  it.each(DEPTHS)("at %i nested arrays", { timeout: 120000 }, async (n) => {
    const { outcome, messages } = await fixture()
    expect(outcome(`wide${n}`)).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
    expect(messages(`wide${n}`)).toContain(`own property \`z\` (at \`${"[]".repeat(n)}\` of the value) flows to the class type Pt`)
    expect(outcome(`missing${n}`)).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
    expect(messages(`missing${n}`)).toContain(`reads \`${"[].".repeat(n)}note\`, which the value's declared type does not have`)
    expect(outcome(`nonRecord${n}`)).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
    expect(messages(`nonRecord${n}`)).toContain(`at \`${Array.from({ length: n }, () => "[]").join(".")}\`: the value there is an array, not an object record`)
  })
})

describe("a recursive type ends the walk, not the verdict", () => {
  it("an unsafe pair of recursive records is refused at its first occurrence; a safe one is extracted", { timeout: 120000 }, async () => {
    const { outcome, messages } = await fixture()
    expect(outcome("chainWide")).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
    expect(messages("chainWide")).toContain("own property `z` (at `.p` of the value) flows to the class type Pt")
    expect(outcome("chainMissing")).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
    expect(messages("chainMissing")).toContain("reads `next.s.note`")
    expect(outcome("chainNonRecord")).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
    expect(messages("chainNonRecord")).toContain("at `l`: the value there is an array")
    for (const name of ["chainWideSafe", "chainMissingSafe", "chainNonRecordSafe"]) expect(outcome(name)?.status, name).toBe("extracted")
  })

  it("a recursive record missing a field misses it below the value too, where only a deeply exact value is excused", { timeout: 120000 }, async () => {
    const { outcome, messages } = await fixture()
    // `v` is a fresh literal around a parameter: `inner.extra` can exist in JavaScript.
    expect(outcome("shallowExact")).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
    expect(messages("shallowExact")).toContain("reads `next.extra`")
    expect(outcome("deepExact")?.status).toBe("extracted")
  })
})

describe("what one walk remembers", () => {
  it("a pair is ordered: the same two types the other way round are another flow", { timeout: 120000 }, async () => {
    const { outcome, messages } = await fixture()
    expect(outcome("swapWide")).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
    expect(messages("swapWide")).toContain("own property `z` (at `().q` of the value) flows to the class type Pt")
    // A function's parameter is related from the target's to the value's.
    expect(outcome("swapMissing")).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
    expect(messages("swapMissing")).toContain("reads `q.(param 1).note`")
  })

  it("nothing survives the walk: the same flow at a second site is refused too", { timeout: 120000 }, async () => {
    const { outcome } = await fixture()
    expect(outcome("wideAgain")).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
    expect(outcome("missingAgain")).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
  })

  it("a Map at an iterable is followed through its entry tuple, at any depth", { timeout: 120000 }, async () => {
    const { outcome, messages } = await fixture()
    expect(outcome("fromMap")).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
    expect(messages("fromMap")).toContain(`(at \`[][1]${"[]".repeat(9)}\` of the value)`)
  })
})

describe("the two relations of exact.ts on types TypeScript does not reach", () => {
  const NUM: TsirType = { k: "num" }
  const ref = (decl: string): TsirType => ({ k: "ref", decl }) as TsirType
  const array = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: false })
  const option = (some: TsirType): TsirType => ({ k: "option", some, none: "undef" })
  const fn = (param: TsirType): TsirType => ({ k: "fn", params: [param], result: NUM, throws: null }) as TsirType
  const table = (records: Readonly<Record<string, Readonly<Record<string, TsirType>>>>): ReadonlyMap<string, TsirTypeDecl> =>
    new Map(Object.entries(records).map(([id, fields]) => [id, { k: "record", id, name: id, exact: true, fields: Object.entries(fields).map(([name, type]) => ({ name, type, optional: false })) } as unknown as TsirTypeDecl]))

  it("nonRecordFlow relates a parameter's pair after the same two types were related the other way round", () => {
    const decls = table({ Len: { length: NUM }, HoldLen: { v: ref("Len") }, HoldArr: { v: array(NUM) }, From: { p: ref("HoldLen"), q: fn(ref("HoldLen")) }, To: { p: ref("HoldArr"), q: fn(ref("HoldArr")) } })
    expect(nonRecordFlow(ref("HoldLen"), ref("HoldArr"), decls)).toBeUndefined()
    const flow = { path: "q.(param 1).v", kind: "an array" }
    expect(nonRecordFlow(ref("From"), ref("To"), decls)).toEqual(flow)
    // A second walk over the same types reports it again.
    expect(nonRecordFlow(ref("From"), ref("To"), decls)).toEqual(flow)
  })

  it.each([
    ["an option on both sides", option, option, "next.extra"],
    ["an array", array, array, "next.[].extra"],
    ["a value into an option", (t: TsirType) => t, option, "next.extra"],
    ["an option narrowed to its payload", option, (t: TsirType) => t, "next.extra"],
  ] as const)("missingOnWidening finds the field below the value when a record recurs through %s", (_, from, to, path) => {
    const decls = table({ Bare: { next: from(ref("Bare")) }, Extra: { next: to(ref("Extra")), extra: option(NUM) } })
    expect(missingOnWidening(ref("Bare"), ref("Extra"), decls)).toEqual({ path, nested: true })
  })

  it("two cycles of different lengths end, and a flow at the last pair they form is found", () => {
    const cycle = (prefix: string, length: number, last: Readonly<Record<string, TsirType>>) =>
      Object.fromEntries(Array.from({ length }, (_, i) => [`${prefix}${i}`, { next: option(ref(`${prefix}${(i + 1) % length}`)), ...(i === length - 1 ? last : {}) }]))
    const safe = table({ ...cycle("a", 11, {}), ...cycle("b", 9, {}) })
    expect(missingOnWidening(ref("a0"), ref("b0"), safe)).toBeUndefined()
    expect(nonRecordFlow(ref("a0"), ref("b0"), safe)).toBeUndefined()
    // a10 meets b8 only at the 99th pair (11 × 9), 98 steps down.
    const steps = "next.".repeat(98)
    const missing = table({ ...cycle("a", 11, { v: array(ref("Src")) }), ...cycle("b", 9, { v: array(ref("Dst")) }), Src: {}, Dst: { note: option(NUM) } })
    expect(missingOnWidening(ref("a0"), ref("b0"), missing)).toEqual({ path: `${steps}v.[].note`, nested: true })
    const nonRecord = table({ ...cycle("a", 11, { v: array(NUM) }), ...cycle("b", 9, { v: ref("Len") }), Len: { length: NUM } })
    expect(nonRecordFlow(ref("a0"), ref("b0"), nonRecord)).toEqual({ path: `${steps}v`, kind: "an array" })
  })
})
