import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, beforeEach, describe, expect, it } from "vitest"
import type { TsirExpr, TsirFunction } from "@ts-lean/tsir"
import { walkStmts } from "@ts-lean/tsir"
import { extractProgram, extractTypeValid } from "../src/extract.ts"
import { memoInTests, type Extraction } from "./support/extract-cache.ts"

/** T-P6-85: a top-level overload set is lowered from its implementation, the code JavaScript runs whichever overload the
 * checker picks. What an overload says of the arguments and of the result is a claim TypeScript checks only loosely, so the
 * set is admitted when the implementation signature states the same (the same result type; every argument taken), and is
 * refused `TSL-E230` at its first signature otherwise. The runs against Node are in
 * `packages/translate/test/overloaded-functions.test.ts`. */

const REPO = resolve(import.meta.dirname, "../../..")
const DIR = "packages/front/test/fixtures/overloaded-functions"

const scratch: string[] = []
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})

/** A project of its own; TypeScript accepts it (`extractTypeValid` refuses one it does not). */
function project(files: Readonly<Record<string, readonly string[]>>): Promise<Extraction> {
  const dir = mkdtempSync(join(tmpdir(), "tsl-overloads-"))
  scratch.push(dir)
  writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { target: "ES2022", lib: ["es2022"], strict: true, module: "ESNext", moduleResolution: "bundler", noEmit: true, allowImportingTsExtensions: true, types: [] }, include: ["src"] }))
  mkdirSync(join(dir, "src"))
  for (const [name, lines] of Object.entries(files)) writeFileSync(join(dir, "src", name), [...lines, ""].join("\n"))
  return extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
}

const functionsOf = (e: Extraction): readonly TsirFunction[] => e.program.modules.flatMap((m) => m.functions)
const named = (e: Extraction, name: string): TsirFunction => functionsOf(e).find((f) => f.name === name) ?? expect.fail(`${name} is not extracted`)
const status = (e: Extraction, name: string) => e.outcomes.filter((o) => o.decl.endsWith(`#${name}`)).map((o) => [o.status, ...o.codes].join(" "))

function calls(fn: TsirFunction): Extract<TsirExpr, { k: "call" }>[] {
  const found: Extract<TsirExpr, { k: "call" }>[] = []
  walkStmts(fn.body, { expr: (e) => void (e.k === "call" && found.push(e)) })
  return found
}

describe("an overload set whose signatures state what its implementation states is lowered from the implementation (T-P6-85)", () => {
  const load = memoInTests(() => extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO }))
  let e!: Extraction
  beforeEach(async () => void (e = await load()))
  const source = readFileSync(join(REPO, DIR, "input.ts"), "utf8").split("\n")
  /** The 1-based line of the implementation: the last declaration of the name. */
  const implementationLine = (name: string): number => source.findLastIndex((line) => line.startsWith(`export function ${name}(`)) + 1

  it("every declaration of the fixture is extracted, once, with no diagnostic", () => {
    expect(e.outcomes.filter((o) => o.status !== "extracted" && o.status !== "typeOnly")).toEqual([])
    const ids = e.outcomes.map((o) => o.decl)
    expect(new Set(ids).size).toBe(ids.length)
    expect(e.program.diagnostics.filter((d) => d.category === "error")).toEqual([])
  })

  it("the function and its outcome are the implementation: its span, its parameters, its result", () => {
    for (const name of ["sameDay", "diffDays", "size", "arity", "area", "twice", "countdown", "flag", "label"]) {
      const line = implementationLine(name)
      expect(named(e, name).span.line, name).toBe(line)
      expect(e.outcomes.find((o) => o.decl === `v:${DIR}/input.ts#${name}`)?.span?.line, name).toBe(line)
    }
    const sameDay = named(e, "sameDay")
    // The first overload has `a: Date | string` and the second a required `b`: neither is the implementation's.
    expect(sameDay.params.map((p) => [p.name, p.type.k, p.type.k === "option" ? p.type.none : undefined])).toEqual([["a", "option", "null"], ["b", "option", "both"]])
    expect(sameDay.result).toEqual({ k: "bool" })
    expect(named(e, "diffDays").params.map((p) => p.name)).toEqual(["a", "b", "method"])
    expect(named(e, "arity").params).toHaveLength(3)
  })

  it("a call names the one function and passes its own arguments; an omitted one stays omitted", () => {
    const [one] = calls(named(e, "sameDayOne"))
    expect(one).toMatchObject({ callee: `v:${DIR}/input.ts#sameDay`, type: { k: "bool" } })
    expect(one!.args).toHaveLength(1)
    expect(calls(named(e, "arities")).map((c) => c.args.length)).toEqual([1, 2])
    expect(calls(named(e, "countdown")).map((c) => c.callee)).toEqual([`v:${DIR}/input.ts#countdown`])
  })
})

describe("an overload set with a claim its implementation does not state is refused, TSL-E230 at its first signature (T-P6-85)", () => {
  const load = memoInTests(() => extractTypeValid(`${DIR}/refused/tsconfig.json`, { repoRoot: REPO }))
  let e!: Extraction
  beforeEach(async () => void (e = await load()))
  const FILE = `${DIR}/refused/input.ts`
  const source = readFileSync(join(REPO, FILE), "utf8").split("\n")
  const lineOf = (text: string): number => source.findIndex((line) => line.startsWith(text)) + 1

  const WRITTEN_TWICE = "written alike but two types to the checker: a type literal written in each signature is a new type each time; name the type once"
  const REFUSED: readonly (readonly [string, string])[] = [
    ["lies", "call signature 1 returns `string` where the implementation returns `string | number`"],
    ["narrow", "call signature 1 returns `1 | 2` where the implementation returns `number`"],
    ["wider", "call signature 1 returns `string | undefined` where the implementation returns `string`"],
    ["stops", "call signature 1 returns `never` where the implementation returns `void`"],
    ["untyped", "call signature 1 passes `any` to the parameter `x` of the implementation, typed `string`"],
    ["omitted", "call signature 1 omits the parameter `y` of the implementation, typed `unknown`"],
    ["through", "call signature 1 passes `{ readonly x: number; }` to the parameter `p` of the implementation"],
    ["single", "call signature 1 passes `string` to the parameter `x` of the implementation, typed `string | number`"],
    ["singleOptional", "call signature 1 omits the parameter `_y` of the implementation, typed `number | undefined`"],
    ["guard", "a type predicate or an assertion in an overload set is outside v0"],
    ["generic", "an overload set with type parameters is outside v0"],
    ["guardOverloads", "a type predicate or an assertion in an overload set is outside v0"],
    ["guardSecond", "a type predicate or an assertion in an overload set is outside v0"],
    ["guardBody", "a type predicate or an assertion in an overload set is outside v0"],
    ["genericFirst", "an overload set with type parameters is outside v0"],
    ["genericSecond", "an overload set with type parameters is outside v0"],
    ["genericBody", "an overload set with type parameters is outside v0"],
    ["literalBeside", `call signature 1 passes \`"id" | { readonly a: number; }\` to the parameter \`p\` of the implementation, typed \`string | { readonly a: number; }\`, ${WRITTEN_TWICE}`],
    ["literalArgument", `call signature 1 passes \`{ readonly a: number; }\` to the parameter \`p\` of the implementation, typed \`string | { readonly a: number; }\`, ${WRITTEN_TWICE}`],
    ["literalResult", `call signature 1 returns \`{ readonly a: number; }\` where the implementation returns \`{ readonly a: number; }\`, ${WRITTEN_TWICE}`],
    ["literalSingle", `call signature 1 passes \`(n: number) => number\` to the parameter \`f\` of the implementation, typed \`(n: number) => number\`, ${WRITTEN_TWICE}`],
    ["sharedResult", "call signature 1 returns `{ readonly a: number; }` where the implementation returns `string | { readonly a: number; }`"],
    ["sharedSingle", "call signature 1 passes `{ readonly a: number; }` to the parameter `p` of the implementation, typed `string | { readonly a: number; }`"],
    ["sharedArgument", "call signature 1 passes `{ readonly a: number; } | { readonly b: number; }` to the parameter `p` of the implementation"],
    ["restOverload", "the rest parameter of call signature 1 is outside v0"],
    ["restBody", "the rest parameter `xs` of its implementation is outside v0"],
    ["defaulted", "the default value of the parameter `x` of its implementation is outside v0"],
    ["pattern", "the destructuring parameter `[a, b]` of its implementation is outside v0"],
    ["unannotated", "its implementation has no result annotation"],
    ["extra", "call signature 2 has 2 parameters where the implementation has 1"],
  ]
  it.each(REFUSED)("%s: %s", (name, reason) => {
    expect(status(e, name)).toEqual(["refused TSL-E230"])
    expect(functionsOf(e).map((f) => f.name)).not.toContain(name)
    const line = lineOf(`export function ${name}`)
    expect(e.outcomes.find((o) => o.decl === `v:${FILE}#${name}`)?.span?.line).toBe(line)
    const found = e.program.diagnostics.filter((d) => d.span.line === line)
    expect(found.map((d) => d.code)).toEqual(["TSL-E230"])
    expect(found[0]!.message).toContain(`function ${name} is overloaded: `)
    expect(found[0]!.message).toContain(reason)
    // The advice is given only where following it makes the two types one.
    expect(found[0]!.message.includes("written alike")).toBe(reason.includes(WRITTEN_TWICE))
  })

  it("the advice for a type literal written in each signature holds: named once, the same sets are extracted", async () => {
    const once = await project({
      "a.ts": [
        "type P = { readonly a: number }",
        "type F = (n: number) => number",
        "type L = { readonly kind: \"l\"; readonly a: number }",
        "type R = { readonly kind: \"r\"; readonly b: number }",
        "export function literalArgument(p: L): number",
        "export function literalArgument(p: R): number",
        "export function literalArgument(p: L | R): number { return p.kind === \"l\" ? p.a : p.b }",
        "export function literalResult(x: string): P",
        "export function literalResult(x: number): P",
        "export function literalResult(x: string | number): P { return { a: typeof x === \"string\" ? 0 : x } }",
        "export function literalSingle(f: F): number",
        "export function literalSingle(f: F): number { return f(1) }",
      ],
    })
    for (const name of ["literalArgument", "literalResult", "literalSingle"]) expect(status(once, name), name).toEqual(["extracted"])
  })

  it("every declaration of the fixture is judged here", () => {
    const refused = e.outcomes.filter((o) => o.status === "refused").map((o) => o.decl.split("#")[1])
    expect(new Set(refused)).toEqual(new Set([...REFUSED.map(([name]) => name), "believes", "asCallback", "asAlias", "asTyped"]))
  })

  it("a caller that believes the lie is refused with it: `lies(n) + 1` is \"51\" in Node, a number for the checker", async () => {
    expect(status(e, "believes")).toEqual(["refused TSL-E217"])
    const module = (await import(join(REPO, FILE))) as { believes(n: number): unknown }
    expect(module.believes(5)).toBe("51")
  })

  it("as a value, a set of two overloads has an overload set for a type: refused at the use, while the function is extracted", () => {
    expect(status(e, "valued")).toEqual(["extracted"])
    for (const name of ["asCallback", "asAlias", "asTyped"]) expect(status(e, name), name).toEqual(["refused TSL-E230"])
  })
})

describe("the rules that read a function's statements read the implementation (T-P6-85)", () => {
  it("module state: an extracted set writes nothing the model does not run; a refused one still taints what it writes; one refusal per declaration", async () => {
    const e = await project({
      "a.ts": [
        "export const other: { n: number } = { n: 1 }",
        "export function readsOther(x: number): number",
        "export function readsOther(x: number, y: number): number",
        "export function readsOther(x: number, y?: number): number { return other.n + x + (y ?? 0) }",
        "export const table: { n: number } = { n: 1 }",
        "export function writer(x: string): string",
        "export function writer(x: number): number",
        "export function writer(x: string | number): string | number { table.n = 3; return x }",
        "export function readsTable(): number { return table.n }",
        "export function expando(x: number): number",
        "export function expando(x: number, y: number): number",
        "export function expando(x: number, y?: number): number { return x + (y ?? 0) }",
        "expando.v = 1",
      ],
    })
    expect([status(e, "other"), status(e, "readsOther")]).toEqual([["extracted"], ["extracted"]])
    expect([status(e, "table"), status(e, "writer"), status(e, "readsTable")]).toEqual([["refused TSL-E244"], ["refused TSL-E230"], ["refused TSL-E217"]])
    expect(status(e, "expando")).toEqual(["refused TSL-E244"])
    expect(e.program.diagnostics.filter((d) => d.code === "TSL-E244" && d.message.includes("expando holds"))).toHaveLength(1)
  })

  it("module state: a set that reads refused state is refused for the state, once, and not for naming itself", async () => {
    const e = await project({
      "a.ts": [
        "export const table: { n: number } = { n: 1 }",
        "table.n = 2",
        "export function reads(x: number): number",
        "export function reads(x: number, y: number): number",
        "export function reads(x: number, y?: number): number { return table.n + x + (y ?? 0) }",
      ],
    })
    expect(status(e, "reads")).toEqual(["refused TSL-E217"])
    const found = e.program.diagnostics.filter((d) => d.code === "TSL-E217")
    expect(found.map((d) => [d.span.line, d.message.slice(d.message.indexOf(": ") + 2)])).toEqual([[5, "reads uses v:src/a.ts#table, and it is refused (TSL-E244)"]])
  })

  it("module state: every declaration one statement stands for is refused, instances with one message and methods located at their class included", async () => {
    const e = await project({
      "a.ts": [
        "export function ident<T>(x: T): T { return x }",
        "ident.v = 1",
        "export function atNumber(n: number): number { return ident(n) }",
        "export function atString(s: string): string { return ident(s) }",
        "export class Box {",
        "  readonly n: number",
        "  constructor(n: number) { this.n = n }",
        "  get(): number { return this.n }",
        "  twice(): number { return this.n * 2 }",
        "}",
        "Box.prototype.get = () => 0",
      ],
    })
    const held = e.outcomes.filter((o) => /#(ident__|Box\.)/.test(o.decl)).map((o) => [o.decl.split("#")[1], o.status, ...o.codes].join(" "))
    expect(held.sort()).toEqual(["Box.constructor refused TSL-E244", "Box.get refused TSL-E244", "Box.twice refused TSL-E244", "ident__num refused TSL-E244", "ident__str refused TSL-E244"])
    expect(functionsOf(e)).toEqual([])
  })

  it("async: an overloaded async function is awaited; `Promise.all` of one whose body awaits is refused, as for a plain function", async () => {
    const e = await project({
      "a.ts": [
        "export async function later(x: string): Promise<number>",
        "export async function later(x: number): Promise<number>",
        "export async function later(x: string | number): Promise<number> { return typeof x === \"string\" ? x.length : x }",
        "export async function waits(x: string): Promise<number>",
        "export async function waits(x: number): Promise<number>",
        "export async function waits(x: string | number): Promise<number> { return (await later(1)) + (typeof x === \"string\" ? 1 : x) }",
        "export async function one(n: number): Promise<number> { return (await waits(n)) + 1 }",
        "export async function both(n: number): Promise<number> { const [a, b] = await Promise.all([later(n), later(\"a\")]); return a + b }",
        "export async function interleaved(n: number): Promise<number> { const [a, b] = await Promise.all([waits(n), waits(\"a\")]); return a + b }",
      ],
    })
    for (const name of ["later", "waits", "one", "both"]) expect(status(e, name), name).toEqual(["extracted"])
    expect(status(e, "interleaved")).toEqual(["refused TSL-E406"])
    expect(e.program.diagnostics.find((d) => d.code === "TSL-E406")?.message).toContain("waits awaits")
  })

  it("an overload added by a module augmentation is no part of the set the file writes: refused", async () => {
    const e = await project({
      "a.ts": [
        "export function open(x: number): number",
        "export function open(x: string): number",
        "export function open(x: number | string | boolean): number { return typeof x === \"number\" ? x : 1 }",
      ],
      "b.ts": ["import \"./a.ts\"", "declare module \"./a.ts\" { export function open(x: boolean): number }"],
    })
    expect(e.outcomes.filter((o) => o.decl === "v:src/a.ts#open").map((o) => o.status)).toEqual(["refused"])
    expect(e.program.diagnostics.map((d) => d.message)).toContainEqual(expect.stringContaining("the checker sees 3 call signatures: another declaration of the name adds one"))
  })

  it("an `unknown` parameter takes every overload's argument; a default export and a `this` parameter change nothing", async () => {
    const e = await project({
      "a.ts": [
        "interface P { readonly x: number }",
        "export function kind(x: P): string",
        "export function kind(x: string): string",
        "export function kind(x: unknown): string { return typeof x }",
        "export function bare(this: void, x: string): number",
        "export function bare(this: void, x: number): number",
        "export function bare(this: void, x: string | number): number { return typeof x === \"string\" ? x.length : x }",
        "export default function dflt(x: string): number",
        "export default function dflt(x: number): number",
        "export default function dflt(x: string | number): number { return bare(x === \"a\" ? 1 : 2) }",
      ],
    })
    for (const name of ["kind", "bare", "dflt"]) expect(status(e, name), name).toEqual(["extracted"])
    expect(named(e, "bare").params.map((p) => p.name)).toEqual(["x"])
    expect(named(e, "dflt")).toMatchObject({ exported: true, defaultExport: true })
  })

  it("a parameter TypeScript itself rejects and a set with no implementation are refused by the rule too, when the program is extracted without the type check", async () => {
    const dir = mkdtempSync(join(tmpdir(), "tsl-overloads-"))
    scratch.push(dir)
    writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { target: "ES2022", strict: true, noEmit: true, types: [] }, files: ["a.ts"] }))
    writeFileSync(join(dir, "a.ts"), ["export function wide(x: string): number", "export function wide(x: string | null): number", "export function wide(x: string): number { return x.length }", "export function bodiless(x: string): number", "export function bodiless(x: number): number", ""].join("\n"))
    const e = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
    expect(status(e, "wide")).toEqual(["refused TSL-E230"])
    expect(e.program.diagnostics.map((d) => d.message)).toContainEqual(expect.stringContaining("call signature 2 passes `string | null` to the parameter `x` of the implementation, typed `string`"))
    expect(status(e, "bodiless")).toEqual(["refused TSL-E230"])
    expect(e.program.diagnostics.map((d) => d.message)).toContainEqual(expect.stringContaining("function bodiless is overloaded: 2 call signatures and no implementation (lines 4-5); an overload set is outside v0"))
  })

  it("tempo's own `sameDay` and `diffDays` are extracted over a `date` that is", async () => {
    const upstream = (name: string): readonly string[] => readFileSync(join(REPO, "fixtures/generality/tempo@e80e7f2/src", name), "utf8").split("\n")
    const e = await project({
      "sameDay.ts": upstream("sameDay.ts"),
      "diffDays.ts": upstream("diffDays.ts"),
      "diffRound.ts": upstream("diffRound.ts"),
      "types.ts": upstream("types.ts"),
      // The upstream `date` parses ISO 8601 text and is refused for its own reasons.
      "date.ts": [
        "import type { MaybeDateInput } from \"./types\"",
        "export function date(date?: MaybeDateInput): Date {",
        "  if (!date) return new Date(0)",
        "  return date instanceof Date ? new Date(date) : new Date(date.length)",
        "}",
      ],
    })
    for (const name of ["date", "diffRound", "sameDay", "diffDays"]) expect(status(e, name), name).toEqual(["extracted"])
  })
})
