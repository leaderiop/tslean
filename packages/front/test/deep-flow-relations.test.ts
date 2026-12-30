import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import type { TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { below } from "../../../tests/support/random.ts"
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

/* T-P6-663: the relation of an argument to a parameter type of a function that is not in the program (`lower/call-flows.ts`) stopped at 8 levels.
 * Where the parameter mentions a type parameter with a constraint, "too deep" then gave way to a reading that compares the argument with its own type. */
describe("an argument of a package function is related at any depth", () => {
  const SHAPES = {
    Tuple: (t: string) => `readonly [number, ${t}]`,
    List: (t: string) => `readonly (${t})[]`,
    Field: (t: string) => `{ readonly v: ${t} }`,
    Option: (t: string) => `{ readonly v: ${t} | undefined }`,
    Result: (t: string) => `(() => ${t})`,
    Entry: (t: string) => `ReadonlyMap<string, ${t}>`,
  } as const
  const LEVELS = [7, 8, 12, 15]
  const nested = (shape: (t: string) => string, levels: number, leaf: string): string => Array.from({ length: levels }).reduce<string>((t) => shape(t), leaf)
  const cases = Object.entries(SHAPES).flatMap(([name, shape]) => LEVELS.map((levels) => ({ name: `${name}${levels}`, shape, levels })))
  // One export for each call, as in the fixture `generic-constraint`.
  const library = `
export interface Len { readonly length: number }
${cases.map(({ name, shape, levels }) => `export declare function flow${name}<T extends Len>(x: ${nested(shape, levels, "T")}): void
export declare function safe${name}<T extends Len>(x: ${nested(shape, levels, "T")}): void`).join("\n")}
export interface Tree<T> { readonly v: T; readonly kids: readonly Tree<T>[] }
export declare function flowTree<T extends Len>(x: Tree<T>): void
export declare function safeTree<T extends Len>(x: Tree<T>): void
export interface Two<T> { readonly l: Two<T> | undefined; readonly r: Three<T> | undefined }
export interface Three<T> { readonly l: Two<T> | undefined; readonly r: Three<T> | undefined; readonly v: T }
export declare function flowTwo<T extends Len>(x: Two<T>): void
export declare function safeTwo<T extends Len>(x: Two<T>): void
export interface Growing<T> { readonly n: number; readonly next: Growing<readonly T[]> | undefined }
export declare function growing<T extends Len>(x: Growing<T>, t: T): void
`
  const source = `import * as l from "deep-lib"
export interface Len { readonly length: number }
type Nums = readonly number[]
${cases.map(({ name, shape, levels }) => `export function flow${name}(x: ${nested(shape, levels, "Nums")}): void { l.flow${name}(x) }
export function safe${name}(x: ${nested(shape, levels, "Len")}): void { l.safe${name}(x) }`).join("\n")}
export interface NumsTree { readonly v: Nums; readonly kids: readonly NumsTree[] }
export interface LenTree { readonly v: Len; readonly kids: readonly LenTree[] }
export function flowTree(x: NumsTree): void { l.flowTree(x) }
export function safeTree(x: LenTree): void { l.safeTree(x) }
export interface NumsTwo { readonly l: NumsTwo | undefined; readonly r: NumsThree | undefined }
export interface NumsThree { readonly l: NumsTwo | undefined; readonly r: NumsThree | undefined; readonly v: Nums }
export interface LenTwo { readonly l: LenTwo | undefined; readonly r: LenThree | undefined }
export interface LenThree { readonly l: LenTwo | undefined; readonly r: LenThree | undefined; readonly v: Len }
export function flowTwo(x: NumsTwo): void { l.flowTwo(x) }
export function safeTwo(x: LenTwo): void { l.safeTwo(x) }
export interface Chain { readonly n: number; readonly next: Chain | undefined }
export function growing(x: Chain, t: Len): void { l.growing(x, t) }
`
  const calls = memoInTests(async () => {
    const dir = mkdtempSync(join(tmpdir(), "tsl-deep-call-relations-"))
    dirs.push(dir)
    mkdirSync(join(dir, "node_modules", "deep-lib"), { recursive: true })
    writeFileSync(join(dir, "node_modules", "deep-lib", "package.json"), JSON.stringify({ name: "deep-lib", version: "1.0.0", types: "index.d.ts", main: "index.js" }))
    writeFileSync(join(dir, "node_modules", "deep-lib", "index.d.ts"), library)
    writeFileSync(join(dir, "input.ts"), source)
    writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { ...FLAGS, module: "esnext", moduleResolution: "bundler" }, files: ["input.ts"] }))
    const { program, outcomes } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
    return (name: string): { readonly codes: readonly string[]; readonly messages: string } => {
      const start = source.indexOf(`export function ${name}(`)
      const end = source.indexOf("\n", start)
      return { codes: outcomes.find(({ decl }) => decl === `v:input.ts#${name}`)?.codes ?? ["none"], messages: program.diagnostics.filter((d) => d.span != null && d.span.start >= start && d.span.start < end).map(({ message }) => message).join("\n") }
    }
  })

  it.each(cases.map(({ name }) => name))("%s: a list where the callee knows a `Len` is a flow, and a `Len` is none", { timeout: 120_000 }, async (name) => {
    const found = await calls()
    expect(found(`flow${name}`).codes).toEqual(["TSL-E305"])
    expect(found(`flow${name}`).messages).toContain("(the constraint of its type parameter `T`)")
    expect(found(`flow${name}`).messages).toContain("structural flow of argument 1")
    expect(found(`safe${name}`).codes).not.toContain("TSL-E305")
    expect(found(`safe${name}`).codes).not.toContain("none")
  })

  it("a recursive type is related to its end: a flow beside or behind the recursion is found, and none where there is none", { timeout: 120_000 }, async () => {
    const found = await calls()
    for (const name of ["flowTree", "flowTwo"]) {
      expect(found(name).codes, name).toEqual(["TSL-E305"])
      expect(found(name).messages, name).toContain("structural flow of argument 1")
    }
    // The type parameter's reading finds nothing. The reading with it filled in is asked then, and the mapper has no type for a generic that recurs.
    expect(found("safeTree").messages).toContain("the parameter type `l.Tree<Len>` of deep-lib/deep-lib#safeTree (a object type the mapper refuses)")
    expect(found("safeTwo").messages).toContain("the parameter type `l.Two<Len>` of deep-lib/deep-lib#safeTwo (a object type the mapper refuses)")
  })

  it("a type that grows without end is not read to its end, and that refuses, though the type parameter has a constraint", { timeout: 120_000 }, async () => {
    const found = await calls()
    expect(found("growing").codes).toEqual(["TSL-E305"])
    expect(found("growing").messages).toMatch(/a type nested deeper than 100 levels\) cannot be related to argument 1/)
  })

  it("in types that recur through each other in any way, a flow is found exactly where one can be reached", { timeout: 300_000 }, async () => {
    // Records R0<T>, R1<T>, … whose fields lead to each other; some hold a `T`. A plain search over the edges says which of them reach one.
    const COUNT = 7
    const PROGRAMS = 60
    const next = below(663)
    const programs = Array.from({ length: PROGRAMS }, () => Array.from({ length: COUNT }, () => ({ holds: next(6) === 0, to: Array.from({ length: next(4) }, () => ({ at: next(COUNT) })) })))
    const reaches = (records: (typeof programs)[number], from: number, met = new Set<number>()): boolean => {
      if (met.has(from)) return false
      met.add(from)
      const { holds, to } = records[from]!
      return holds || to.some(({ at }) => reaches(records, at, met))
    }
    const generic = (p: number, r: number, leaf: string): string => {
      const { holds, to } = programs[p]![r]!
      const name = (at: number): string => (leaf === "T" ? `R${p}x${at}<T>` : `N${p}x${at}`)
      return `export interface ${leaf === "T" ? `R${p}x${r}<T>` : `N${p}x${r}`} { readonly n: number${to.map(({ at }, i) => `; readonly f${i}: ${name(at)} | undefined`).join("")}${holds ? `; readonly v: ${leaf}` : ""} }`
    }
    const each = programs.flatMap((records, p) => records.map((_, r) => ({ p, r })))
    const dir = mkdtempSync(join(tmpdir(), "tsl-recursive-relations-"))
    dirs.push(dir)
    mkdirSync(join(dir, "node_modules", "deep-lib"), { recursive: true })
    writeFileSync(join(dir, "node_modules", "deep-lib", "package.json"), JSON.stringify({ name: "deep-lib", version: "1.0.0", types: "index.d.ts", main: "index.js" }))
    writeFileSync(join(dir, "node_modules", "deep-lib", "index.d.ts"), `${each.map(({ p, r }) => generic(p, r, "T")).join("\n")}\n${programs.map((_, p) => `export declare function take${p}<T extends { readonly length: number }>(x: R${p}x0<T>, t: T): void`).join("\n")}\n`)
    writeFileSync(join(dir, "input.ts"), `import * as l from "deep-lib"\n${each.map(({ p, r }) => generic(p, r, "readonly number[]")).join("\n")}\n${programs.map((_, p) => `export function call${p}(x: N${p}x0, t: readonly number[]): void { l.take${p}(x, t) }`).join("\n")}\n`)
    writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { ...FLAGS, module: "esnext", moduleResolution: "bundler" }, files: ["input.ts"] }))
    const { program } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
    const said = programs.map((_, p) => program.diagnostics.some(({ message }) => message.includes(`structural flow of argument 1 of deep-lib/deep-lib#take${p} `)))
    const expected = programs.map((records) => reaches(records, 0))
    expect(expected.filter((flow) => flow).length).toBeGreaterThan(10)
    expect(expected.filter((flow) => !flow).length).toBeGreaterThan(10)
    expect(said).toEqual(expected)
  })

  it("a type that is refused does not hide a flow, in unions and in types that recur through each other", { timeout: 300_000 }, async () => {
    // Each record has the fields of its own only, and the argument has those of all, so it fits every member of a union. `Cond<T>` is refused.
    type Said = 0 | 1 | 2
    const [RELATED, REFUSED, FLOW] = [0, 1, 2] as const
    interface Shape { readonly flow: boolean; readonly refused: boolean; readonly to: readonly (readonly number[])[] }
    // The first one: 1 is a flow by its own field and hidden in the union by 2, and 3, which leads back to 1, is refused by its own field.
    const masked: readonly Shape[] = [
      { flow: false, refused: false, to: [[1, 2], [3]] },
      { flow: true, refused: false, to: [[3]] },
      { flow: false, refused: true, to: [] },
      { flow: false, refused: true, to: [[1]] },
    ]
    const next = below(663)
    const COUNT = 5
    const random = Array.from({ length: 200 }, (): readonly Shape[] => Array.from({ length: COUNT }, () => ({ flow: next(5) === 0, refused: next(3) === 0, to: Array.from({ length: 1 + next(3) }, () => (next(3) === 0 ? [next(COUNT), next(COUNT)] : [next(COUNT)])) })))
    const programs = [masked, ...random]
    // All start as related and are asked until nothing moves: a record says the last of its fields, a union the first of its members.
    const saidOf = (records: readonly Shape[]): Said => {
      let said: readonly Said[] = records.map(() => RELATED)
      for (;;) {
        const now = records.map(({ flow, refused, to }) => Math.max(flow ? FLOW : refused ? REFUSED : RELATED, ...to.map((members) => Math.min(...members.map((at) => said[at]!)))) as Said)
        if (now.every((each, at) => each === said[at])) return now[0]!
        said = now
      }
    }
    const library = programs.map((records, p) => `${records.map(({ flow, refused, to }, r) => `export interface R${p}x${r}<T> { readonly n: number${to.map((members, i) => `; readonly f${r}_${i}: ${members.map((at) => `R${p}x${at}<T>`).join(" | ")} | undefined`).join("")}${refused ? `; readonly c${r}: Cond<T>` : ""}${flow ? `; readonly v${r}: T` : ""} }`).join("\n")}
export declare function take${p}<T extends { readonly length: number }>(x: R${p}x0<T>): void`)
    const source = programs.map((records, p) => `export interface N${p} { readonly n: number${records.map(({ flow, refused, to }, r) => `${to.map((_, i) => `; readonly f${r}_${i}: N${p} | undefined`).join("")}${refused ? `; readonly c${r}: number` : ""}${flow ? `; readonly v${r}: Nums` : ""}`).join("")} }
export function call${p}(x: N${p}): void { l.take${p}<Nums>(x) }`)
    const dir = mkdtempSync(join(tmpdir(), "tsl-refused-relations-"))
    dirs.push(dir)
    mkdirSync(join(dir, "node_modules", "deep-lib"), { recursive: true })
    writeFileSync(join(dir, "node_modules", "deep-lib", "package.json"), JSON.stringify({ name: "deep-lib", version: "1.0.0", types: "index.d.ts", main: "index.js" }))
    writeFileSync(join(dir, "node_modules", "deep-lib", "index.d.ts"), `export type Cond<T> = T extends string ? string : number\n${library.join("\n")}\n`)
    writeFileSync(join(dir, "input.ts"), `import * as l from "deep-lib"\nexport type Nums = readonly number[]\n${source.join("\n")}\n`)
    writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { ...FLAGS, module: "esnext", moduleResolution: "bundler" }, files: ["input.ts"] }))
    const { program } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
    const flows = programs.map((_, p) => program.diagnostics.some(({ message }) => message.includes(`structural flow of argument 1 of deep-lib/deep-lib#take${p} `)))
    const expected = programs.map(saidOf)
    for (const kind of [RELATED, REFUSED, FLOW]) expect(expected.filter((each) => each === kind).length, String(kind)).toBeGreaterThan(10)
    // Where the plain reading says refused, a flow may be named instead: in a constraint a member that finds nothing is left out of its union
    // (`relateToUnion`), and one that leads back to an open pair can be such a member. That refuses more, never less.
    expect(programs.flatMap((_, p) => (flows[p] === (expected[p] === FLOW) || (flows[p] && expected[p] === REFUSED) ? [] : [`${p}: ${flows[p] ? "a flow" : "none"}, expected ${expected[p]}`]))).toEqual([])
  })
})
