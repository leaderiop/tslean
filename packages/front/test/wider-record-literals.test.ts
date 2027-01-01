import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import { caches, checkpointTypeMap, noteClassMember, rollbackTypeMap } from "../src/types/context.ts"
import { createTypeMapContext } from "../src/types/mapper.ts"
import { memoInTests } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/* T-P6-103: the wider values the class check of T-P6-67 did not see. A function literal's annotations are types of its own,
 * so the literal is judged against the function type of its position; a union's variant record names no class, so the mapper
 * keeps the union's class members; a type the mapper has no whole TSIR type for, or that holds an `unknown`, is still
 * related in its other parts. */

const CLASSES = `export class TA { readonly k: "a" = "a"; readonly x: number = 0 }
export class TB { readonly k: "b" = "b"; readonly y: number = 0 }
`

const FILES: Readonly<Record<string, string>> = {
  "classes.ts": CLASSES,
  "literals.ts": `import { Effect } from "effect"
import { eachAny, eachList, eachRest } from "callbacks"
export class Pt { readonly x: number = 0; readonly y: number = 0 }
export interface W { readonly x: number; readonly y: number; readonly z: number }
export interface Same { readonly x: number; readonly y: number }

export function mapArrow(ws: readonly W[]): readonly Pt[] { return ws.map((p: Pt) => p) }
export function mapFunction(ws: readonly W[]): readonly Pt[] { return ws.map(function (p: Pt) { return p }) }
export function mapRead(ws: readonly W[]): readonly number[] { return ws.map((p: Pt) => p.x) }
export function arrowRet(): (w: W) => Pt { return (p: Pt) => p }
export function arrowLocal(w: W): Pt { const f: (w: W) => Pt = (p: Pt) => p; return f(w) }
export function arrowField(): { readonly f: (w: W) => Pt } { return { f: (p: Pt) => p } }
export function arrowBranch(b: boolean, f: (w: W) => Pt): (w: W) => Pt { return b ? f : (p: Pt) => p }
export function arrowOptional(): (w?: W) => number { return (p?: Pt) => 1 }
export function arrowDefault(): (w: W) => Pt { return (p: Pt = new Pt()) => p }
export function arrowPattern(): (w: W) => number { return ({ x }: Pt) => x }
export function arrowRest(): (a: Same, b: W) => number { return (...ps: readonly Pt[]) => ps.length }
export function arrowReduce(ws: readonly W[]): number { return ws.reduce((n: number, p: Pt) => n + p.x, 0) }
export function arrowEffect(e: Effect.Effect<W>): Effect.Effect<Pt> { return Effect.map(e, (p: Pt) => p) }
export const constArrow: (w: W) => Pt = (p: Pt) => p
export const constField: { readonly f: (w: W) => Pt } = { f: (p: Pt) => p }
export const constFunction: (w: W) => Pt = function (p: Pt) { return p }
export const constResult: (w: W) => Pt = (w: W): W => w
export const constGeneric: <T>(w: W, t: T) => T = <T>(p: Pt, t: T) => t
export function useGeneric(w: W): number { return constGeneric(w, 1) }
export const constReturned: (w: W) => Pt = (w: W) => w
export function annotatedResult(): (w: W) => Pt { return (w: W): W => w }

export function returned(): (w: W) => Pt { return (w: W) => w }
export function both(): (w: W, v: W) => Pt { return (p: Pt, v: W) => v }

export function safeSame(ws: readonly Same[]): readonly Pt[] { return ws.map((p: Pt) => p) }
export function safeInterface(ws: readonly W[]): readonly number[] { return ws.map((p: Same) => p.x) }
export function safeFree(ws: readonly W[]): readonly number[] { return ws.map((p) => p.x) }
export function safeFresh(): (w: W) => Pt { return (w: W) => ({ x: w.x, y: w.y }) }
export const safeConst: (w: Same) => Pt = (p: Pt) => p

export const asyncParam: (w: W) => Promise<Pt> = async (p: Pt) => p
export const asyncResult: (w: W) => Promise<Pt> = async (w: W): Promise<W> => w
export const asyncReturned: (w: W) => Promise<Pt> = async (w: W) => w
export const safeAsync: (w: Same) => Promise<Pt> = async (p: Pt) => p
export const listFirst: (ws: readonly W[], n: number) => Promise<number> = async (ps: readonly Pt[]) => ps.length
export const toVoid: (w: W) => void = (p: Pt): any => p
export const toUnknown: (w: W) => unknown = (p: Pt): any => p
export const asyncToVoid: (w: W) => void = async (p: Pt) => { return }
export const asyncToUnknown: (w: W) => unknown = async (p: Pt) => p
export function flat(ws: readonly W[]): readonly Pt[] { return ws.flatMap((p: Pt) => [p]) }
export function filterThrows(ws: readonly W[]): readonly W[] { return ws.filter((p: Pt) => { if (p.x > 1) throw p; return true }) }
function throwing(p: Pt): boolean { if (p.x > 1) throw p; return true }
export function filterNamed(ws: readonly W[]): readonly W[] { return ws.filter(throwing) }
export function safeFlat(ws: readonly Same[]): readonly Pt[] { return ws.flatMap((p: Pt) => [p]) }
export interface HoldW { readonly p: W; readonly u: unknown }
export interface HoldPt { readonly p: Pt; readonly u: unknown }
export function holdsUnknown(h: HoldW): HoldPt { return h }
export function anyBeside(): number { return eachAny((p: Pt) => p.x) }
export function resultBeside(xs: readonly W[]): number { return eachList<Pt>((n: number): readonly W[] => xs) }
export function restOfTarget(): number { return eachRest((n: number, a: Pt, b: Pt) => 1) }
export function restOfBoth(): number { return eachRest((n: number, ...ps: readonly Pt[]) => 1) }
export function restSecond(): number { return eachRest((n: number, a: Same, b: Pt) => 1) }
`,
  "service.ts": `import { Context, Effect } from "effect"
import type { Pt, Same, W } from "./literals.ts"
export interface StoreShape { readonly put: (p: Pt) => Effect.Effect<number> }
export class Store extends Context.Service<Store, StoreShape>()("Store") {
  static readonly put: (w: W) => Effect.Effect<number, never, Store> = (p: Pt) => Store.use((s) => s.put(p))
  static readonly safe: (w: Same) => Effect.Effect<number, never, Store> = (p: Pt) => Store.use((s) => s.put(p))
}
`,
  "unions.ts": `${CLASSES}export interface WTA { readonly k: "a"; readonly x: number; readonly z: number }
export interface WTB { readonly k: "b"; readonly y: number; readonly z: number }
export interface STA { readonly k: "a"; readonly x: number }
export interface Hold { readonly h: TA | TB }
export type Tagged = { readonly kind: "p"; readonly k: "a"; readonly x: number } | { readonly kind: "q"; readonly n: number }
export function field(o: { readonly h: WTA }): { readonly h: TA | TB } { return o }
export function fieldB(o: { readonly h: WTB }): { readonly h: TA | TB } { return o }
export function held(o: { readonly h: WTA }): Hold { return o }
export function elements(o: readonly WTA[]): readonly (TA | TB)[] { return o }
export function option(o: readonly WTA[]): readonly (TA | TB | undefined)[] { return o }
export function param(f: (v: TA | TB) => number): (w: WTA) => number { return f }
export function literalParam(): (w: WTA) => number { return (v: TA | TB) => 1 }
export function otherTag(o: { readonly h: Extract<Tagged, { readonly kind: "p" }> }): { readonly h: TA | TB } { return o }
export function safe(o: { readonly h: STA }): { readonly h: TA | TB } { return o }
export function own(o: { readonly h: TA }): { readonly h: TA | TB } { return o }
export function plain(o: { readonly h: WTA }): { readonly h: { readonly k: "a"; readonly x: number } | { readonly k: "c"; readonly n: number } } { return o }
`,
  // The named union lists the classes in the other order than the inline one that is mapped to it.
  "named.ts": `import { TA, TB } from "./classes.ts"
export type Shape = { readonly k: "b"; readonly y: number } | { readonly k: "a"; readonly x: number }
export interface WTA { readonly k: "a"; readonly x: number; readonly z: number }
export function inline(o: { readonly h: WTA }): { readonly h: TA | TB } { return o }
`,
  "alias.ts": `import type { TA, TB } from "./classes.ts"
export type Shape = TA | TB
export interface WTA { readonly k: "a"; readonly x: number; readonly z: number }
export interface STA { readonly k: "a"; readonly x: number }
export function aliased(o: { readonly h: WTA }): { readonly h: Shape } { return o }
export function aliasedSafe(o: { readonly h: STA }): { readonly h: Shape } { return o }
`,
  // `Calls` and `Acts` have one variant record, of \`x\` and \`y\`: the instance of `Acts` has no own \`y\`. A getter is no field of a variant (T-P6-811), so
  // `Reads` has none.
  "shared.ts": `${CLASSES}export class Holds { readonly k: "a" = "a"; readonly x: number = 0; readonly y: number = 0 }
export class Reads { readonly k: "a" = "a"; readonly x: number = 0; get y(): number { return this.x } }
export interface XY { readonly k: "a"; readonly x: number; readonly y: number }
export function holds(o: { readonly h: XY }): { readonly h: Holds | TB } { return o }
export function reads(o: { readonly h: XY }): { readonly h: Reads | TB } { return o }
export class Calls { readonly k: "a" = "a"; readonly x: number = 0; readonly y: () => number = () => 0 }
export class Acts { readonly k: "a" = "a"; readonly x: number = 0; y(): number { return this.x } }
export interface XF { readonly k: "a"; readonly x: number; readonly y: () => number }
export function calls(o: { readonly h: XF }): { readonly h: Calls | TB } { return o }
export function acts(o: { readonly h: XF }): { readonly h: Acts | TB } { return o }
`,
}

/** A package whose callbacks have no whole TSIR type (an \`any\`). */
const CALLBACKS = `export interface W { readonly x: number; readonly y: number; readonly z: number }
export declare function eachAny(f: (w: W, extra: any) => any): number
export declare function eachList<T>(f: (n: number, extra: any) => readonly T[]): number
export declare function eachRest(f: (n: number, ...ws: readonly W[]) => any): number
`

const FLAGS = { strict: true, exactOptionalPropertyTypes: true, noUncheckedIndexedAccess: true, noEmit: true, allowImportingTsExtensions: true, module: "nodenext", moduleResolution: "nodenext", target: "es2022", types: [], lib: ["es2022"] }

const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

const extraction = memoInTests(async () => {
  const dir = mkdtempSync(join(tmpdir(), "tsl-wider-record-literals-"))
  dirs.push(dir)
  const callbacks = join(dir, "node_modules/callbacks")
  mkdirSync(callbacks, { recursive: true })
  // The repository's own `effect`.
  symlinkSync(resolve(import.meta.dirname, "../../../node_modules/effect"), join(dir, "node_modules/effect"))
  writeFileSync(join(callbacks, "package.json"), JSON.stringify({ name: "callbacks", version: "1.0.0", type: "module", types: "index.d.ts", exports: { ".": { types: "./index.d.ts" } } }))
  writeFileSync(join(callbacks, "index.d.ts"), CALLBACKS)
  for (const [name, text] of Object.entries(FILES)) writeFileSync(join(dir, name), text)
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: FLAGS, files: Object.keys(FILES) }))
  return extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
})

interface Judged {
  readonly status: string | undefined
  readonly codes: readonly string[]
  /** The messages located in the declaration, and the source text from each one's position to the end of its line. */
  readonly found: readonly { readonly message: string; readonly at: string }[]
}

async function judged(file: string, name: string): Promise<Judged> {
  const { program, outcomes } = await extraction()
  const outcome = outcomes.find((o) => o.decl === `v:${file}#${name}`) as { readonly status: string; readonly codes?: readonly string[] } | undefined
  const text = FILES[file]!
  const start = text.search(new RegExp(`^export (function|const) ${name}\\b`, "m"))
  const end = text.indexOf("\n", start)
  const about = program.diagnostics.filter((d) => d.span != null && d.span.file === file && d.span.start >= start && d.span.start < end)
  return { status: outcome?.status, codes: outcome?.codes ?? [], found: about.map((d) => ({ message: d.message, at: text.slice(d.span!.start, end) })) }
}

const refusedIn = (file: string) => async (name: string, path: string, cls: string, at?: string): Promise<void> => {
  const got = await judged(file, name)
  expect(got, name).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
  expect(got.found, name).toHaveLength(1)
  const where = path === "" ? "" : ` (at \`${path}\` of the value)`
  expect(got.found[0]!.message, name).toContain(`${where} flows to the class type ${cls}:`)
  if (at !== undefined) expect(got.found[0]!.at.startsWith(at), `${name}: ${got.found[0]!.at}`).toBe(true)
}
const extractedIn = (file: string) => async (name: string): Promise<void> => expect(await judged(file, name), name).toMatchObject({ status: "extracted", found: [] })

const T = { timeout: 120000 }

describe("a function literal is judged against the function type of its position", () => {
  it.each([
    ["mapArrow", "(param 1)", "Pt", "(p: Pt) => p"],
    ["mapFunction", "(param 1)", "Pt", "function (p: Pt)"],
    ["mapRead", "(param 1)", "Pt"],
    ["arrowRet", "(param 1)", "Pt"],
    ["arrowLocal", "(param 1)", "Pt"],
    ["arrowField", "(param 1)", "Pt"],
    ["arrowBranch", "(param 1)", "Pt"],
    ["arrowOptional", "(param 1)", "Pt"],
    ["arrowDefault", "(param 1)", "Pt"],
    ["arrowPattern", "(param 1)", "Pt"],
    ["arrowRest", "(param 2)", "Pt"],
    ["arrowReduce", "(param 2)", "Pt"],
    ["arrowEffect", "(param 1)", "Pt"],
    ["constArrow", "(param 1)", "Pt", "(p: Pt) => p"],
    ["constFunction", "(param 1)", "Pt", "function (p: Pt)"],
    ["constResult", "()", "Pt"],
    ["constField", "(param 1)", "Pt"],
    ["annotatedResult", "()", "Pt", "(w: W): W => w"],
  ])("%s is refused at %s", T, refusedIn("literals.ts"))

  it.each([
    ["returned", "", "Pt", "w }"],
    ["both", "", "Pt", "v }"],
    ["constReturned", "", "Pt", "w"],
  ])("%s is refused once, at the returned expression", T, refusedIn("literals.ts"))

  it.each(["safeSame", "safeInterface", "safeFree", "safeFresh", "safeConst"])("%s, which drops nothing at a class, is extracted", T, extractedIn("literals.ts"))
})

it("the instance of a generic constant is judged as the constant is", T, async () => {
  const { outcomes } = await extraction()
  expect(outcomes.filter((o) => o.decl.startsWith("v:literals.ts#constGeneric"))).toEqual([expect.objectContaining({ status: "refused", codes: ["TSL-E214"] })])
})

it("the accessor of a service is judged as a constant is", T, async () => {
  const { program, outcomes } = await extraction()
  const of = (name: string): unknown => outcomes.find((o) => o.decl === `v:service.ts#Store.${name}`)
  expect(of("put")).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
  expect(of("safe")).toMatchObject({ status: "extracted" })
  expect(program.diagnostics.filter((d) => d.span?.file === "service.ts").map((d) => d.message)).toEqual([expect.stringContaining("(at `(param 1)` of the value) flows to the class type Pt:")])
})

describe("a type the mapper has no whole TSIR type for, or that holds an `unknown`, is related in its other parts", () => {
  it.each([
    ["flat", "(param 1)", "Pt"],
    ["filterThrows", "(param 1)", "Pt"],
    ["filterNamed", "(param 1)", "Pt"],
    ["holdsUnknown", ".p", "Pt"],
    ["anyBeside", "(param 1)", "Pt"],
    ["resultBeside", "()[]", "Pt"],
    ["restOfTarget", "(param 2)", "Pt"],
    ["restOfBoth", "(param 2)", "Pt"],
    ["restSecond", "(param 3)", "Pt"],
    ["asyncParam", "(param 1)", "Pt", "async (p: Pt) => p"],
    ["asyncResult", "()", "Pt"],
    ["asyncReturned", "", "Pt", "w"],
    // A last array parameter is no rest parameter.
    ["listFirst", "(param 1)[]", "Pt"],
    // The position maps as a whole, the literal does not.
    ["toVoid", "(param 1)", "Pt"],
    ["toUnknown", "(param 1)", "Pt"],
  ])("%s is refused at %s", T, refusedIn("literals.ts"))

  it.each(["asyncToVoid", "asyncToUnknown"])("%s is refused before that: its constant hides the promise (T-P6-262)", T, async (name) => {
    expect(await judged("literals.ts", name), name).toMatchObject({ status: "refused", codes: ["TSL-E406"] })
  })

  it.each(["safeFlat", "safeAsync"])("%s, which drops nothing at a class, is extracted", T, extractedIn("literals.ts"))
})

describe("a union of record classes below the value", () => {
  it.each([
    ["field", ".h", "TA"],
    ["fieldB", ".h", "TB"],
    ["held", ".h", "TA"],
    ["elements", "[]", "TA"],
    ["option", "[]", "TA"],
    ["param", "(param 1)", "TA"],
    ["literalParam", "(param 1)", "TA"],
    ["otherTag", ".h", "TA"],
  ])("%s is refused at %s", T, refusedIn("unions.ts"))

  it.each(["safe", "own", "plain"])("%s, which drops nothing at a class, is extracted", T, extractedIn("unions.ts"))

  it("is judged through the named union the mapper takes it for, and through an alias, for classes of another module", T, async () => {
    await refusedIn("named.ts")("inline", ".h", "TA")
    await refusedIn("alias.ts")("aliased", ".h", "TA")
    await extractedIn("alias.ts")("aliasedSafe")
  })

  it("is judged at every class its variant stands for", T, async () => {
    await refusedIn("shared.ts")("acts", ".h", "Acts")
    await extractedIn("shared.ts")("calls")
    expect(await judged("shared.ts", "reads")).toMatchObject({ status: "refused", codes: ["TSL-E310"] })
  })
})

it("the class members of a union are kept once each, and a rollback forgets them", () => {
  const adapter = { typeId: (type: { readonly id: number }) => type.id }
  const ctx = createTypeMapContext({ adapter: adapter as never, sourceFile: {} as never, sourceFiles: [], repoRoot: "/" })
  const note = (id: number): void => noteClassMember(ctx, "t:a.ts#U", { tag: "a", type: { id } as never, at: {} as never })
  const kept = (): readonly unknown[] => (caches(ctx).classMembers.get("t:a.ts#U") ?? []).map((entry) => entry.type)
  note(1)
  const checkpoint = checkpointTypeMap(ctx)
  note(1)
  note(2)
  expect(kept()).toEqual([{ id: 1 }, { id: 2 }])
  rollbackTypeMap(ctx, checkpoint)
  expect(kept()).toEqual([{ id: 1 }])
})
