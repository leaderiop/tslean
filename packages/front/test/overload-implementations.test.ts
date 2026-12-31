import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, beforeEach, describe, expect, it } from "vitest"
import type { TsirFunction, TsirType } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"
import { memoInTests, type Extraction } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/** T-P6-93: the implementation of an overload set may have parameters with default values or binding patterns and an inferred
 * result, as any other function may: its types are read from the signature it writes itself, never from an overload's. The
 * rule of T-P6-85 (`overloaded-functions.test.ts`) then compares the overloads with that signature. The runs against Node
 * are in `packages/translate/test/overload-implementations.test.ts`. */

const REPO = resolve(import.meta.dirname, "../../..")
const DIR = "packages/front/test/fixtures/overload-implementations"

const scratch: string[] = []
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})

function project(files: Readonly<Record<string, readonly string[]>>): Promise<Extraction> {
  const dir = mkdtempSync(join(tmpdir(), "tsl-overload-impl-"))
  scratch.push(dir)
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "ES2022", lib: ["es2022"], strict: true, module: "ESNext", moduleResolution: "bundler", noEmit: true, allowImportingTsExtensions: true, types: [] }, include: ["src"] }))
  mkdirSync(join(dir, "src"))
  for (const [name, lines] of Object.entries(files)) writeFileSync(join(dir, "src", name), [...lines, ""].join("\n"))
  return extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
}

const functionsOf = (e: Extraction): readonly TsirFunction[] => e.program.modules.flatMap((m) => m.functions)
const named = (e: Extraction, name: string): TsirFunction => functionsOf(e).find((f) => f.name === name) ?? expect.fail(`no function ${name}`)
const status = (e: Extraction, name: string) => e.outcomes.filter((o) => o.decl.endsWith(`#${name}`)).map((o) => [o.status, ...o.codes].join(" "))

/** `str`, `num?` (absent: `undefined`), `str??` (absent: `null` or `undefined`), or the kind. */
const shown = (type: TsirType): string => (type.k === "option" ? `${shown(type.some)}${type.none === "both" ? "??" : type.none === "undef" ? "?" : "|null"}` : type.k)
const params = (e: Extraction, name: string): readonly string[] => named(e, name).params.map((p) => `${p.name}: ${shown(p.type)}`)

describe("an overload implementation is read from its own signature (T-P6-93)", () => {
  const load = memoInTests(() => extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO }))
  let e!: Extraction
  beforeEach(async () => void (e = await load()))

  it("every declaration of the fixture is extracted, with no diagnostic", () => {
    expect(e.outcomes.filter((o) => o.status !== "extracted" && o.status !== "typeOnly")).toEqual([])
    expect(e.program.diagnostics.filter((d) => d.category === "error")).toEqual([])
  })

  it.each([
    // [function, the parameters at the call boundary, the names the head of the body binds]
    ["format", ["inputDateOrOptions: ref", "format: str?", "locale: str?", "genitive: bool?", "partFilter: fn?"], ["format", "locale", "genitive"]],
    ["parse", ["dateStrOrOptions: ref", "format: str?", "locale: str?"], ["format", "locale"]],
    ["pad", ["x: str", "by: num?", "suffix: str?"], ["by", "suffix"]],
    ["orNull", ["x: str??", "y: num?"], ["x", "y"]],
    ["sum", ["pat': tuple", "scale: num?"], ["a", "b", "scale"]],
    ["area", ["pat': ref?", "scale: num?"], ["pat'", "width", "height", "scale"]],
    ["single", ["x: str?"], ["x"]],
    ["tally", ["n: num", "steps: num?"], ["steps"]],
  ] as const)("%s has the implementation's parameters, `T | undefined` for a default, and binds the source names first", (name, boundary, head) => {
    expect(params(e, name)).toEqual(boundary)
    const lets = named(e, name).body.slice(0, head.length)
    expect(lets.map((s) => (s.k === "let" ? s.name : s.k))).toEqual(head)
  })

  it("an inferred result is the one of the body", () => {
    expect(named(e, "tally").result).toEqual({ k: "num" })
    expect(named(e, "inferred").result).toMatchObject({ k: "ref" })
  })
})

describe("an overload set the implementation's own signature does not account for stays refused, TSL-E230 (T-P6-93)", () => {
  const load = memoInTests(() => extractTypeValid(`${DIR}/refused/tsconfig.json`, { repoRoot: REPO }))
  let e!: Extraction
  beforeEach(async () => void (e = await load()))
  const FILE = `${DIR}/refused/input.ts`
  const source = readFileSync(join(REPO, FILE), "utf8").split("\n")

  /** At the first signature: a claim of an overload. */
  const CLAIMS: readonly (readonly [string, string])[] = [
    ["singleRequired", "call signature 1 passes `string` to the parameter `x` of the implementation, typed `string | undefined`"],
    ["singleOther", "call signature 1 passes `string | undefined` to the parameter `x` of the implementation, typed `string | number | undefined`"],
    ["singlePattern", "call signature 1 passes `readonly [number, number]` to the parameter `[a, b]` of the implementation, typed `readonly [number, string | number]`"],
    ["singleInferred", "call signature 1 returns `1 | 2` where the implementation returns `number`, and a call would be typed by the first"],
    ["inferredLies", "call signature 1 returns `string` where the implementation returns `string | number`, and a call would be typed by the first"],
    ["inferredLiteral", "call signature 1 returns `{ a: number; }` where the implementation returns `{ a: number; }`, read alike but two types to the checker, the second inferred from the body: annotate the implementation"],
    ["inferredAlias", "call signature 1 returns `Kind` where the implementation returns `\"count\" | \"text\"`, read alike but two types to the checker, the second inferred from the body: annotate the implementation"],
    ["untyped", "call signature 1 passes `any` to the parameter `x` of the implementation, typed `string | undefined`"],
    ["untypedPattern", "call signature 1 passes `any` to the parameter `[a, b]` of the implementation"],
    ["omitted", "call signature 1 omits the parameter `y` of the implementation, typed `unknown`"],
  ]
  it.each(CLAIMS)("%s: %s", (name, reason) => {
    expect(status(e, name)).toEqual(["refused TSL-E230"])
    const line = source.findIndex((l) => l.startsWith(`export function ${name}(`)) + 1
    const found = e.program.diagnostics.filter((d) => d.span.line === line)
    expect(found.map((d) => d.code)).toEqual(["TSL-E230"])
    expect(found[0]!.message).toContain(reason)
  })

  it.each([
    // In the implementation: a form refused in any function, with its own refusal.
    ["unknownDefault", "x: unknown = 1", "parameter `x` has a default value, but its type does not map to `T | undefined`"],
    ["nestedDefault", "a = 1 }", "a default value in a destructuring parameter"],
  ])("%s: refused at `%s`: %s", (name, at, reason) => {
    expect(status(e, name)).toEqual(["refused TSL-E230"])
    const line = source.findLastIndex((l) => l.startsWith(`export function ${name}(`))
    const found = e.program.diagnostics.filter((d) => d.span.line === line + 1)
    expect(found.map((d) => [d.code, d.span.column])).toEqual([["TSL-E230", source[line]!.indexOf(at) + 1]])
    expect(found[0]!.message).toContain(reason)
  })

  it("every declaration of the fixture is judged here", () => {
    const refused = e.outcomes.filter((o) => o.status === "refused").map((o) => o.decl.split("#")[1])
    expect(new Set(refused)).toEqual(new Set([...CLAIMS.map(([name]) => name), "unknownDefault", "nestedDefault"]))
  })

  it("the advice for an inferred result holds: annotated with the overloads' named type, the set is extracted", async () => {
    const annotated = await project({
      "a.ts": [
        "type Kind = \"text\" | \"count\"",
        "export function inferredAlias(x: string): Kind",
        "export function inferredAlias(x: number): Kind",
        "export function inferredAlias(x: string | number): Kind { return typeof x === \"string\" ? \"text\" : \"count\" }",
      ],
    })
    expect(status(annotated, "inferredAlias")).toEqual(["extracted"])
  })
})

describe("the other readers of a function's own signature (T-P6-93)", () => {
  it("an async implementation without a result annotation: the awaited type of its own Promise", async () => {
    const e = await project({
      "a.ts": [
        "export async function later(x: string): Promise<number>",
        "export async function later(x: number): Promise<number>",
        "export async function later(x: string | number, by = 1) { return (typeof x === \"string\" ? x.length : x) + by }",
        "export async function lies(x: string): Promise<string>",
        "export async function lies(x: number): Promise<number>",
        "export async function lies(x: string | number) { return typeof x === \"string\" ? x.length : \"a\".concat(\"b\") }",
      ],
    })
    expect(status(e, "later")).toEqual(["extracted"])
    expect(named(e, "later").result).toEqual({ k: "num" })
    expect(params(e, "later")).toEqual(["x: ref", "by: num?"])
    expect(status(e, "lies")).toEqual(["refused TSL-E230"])
  })

  it("a function to which a module augmentation adds an overload answers for none of its own signature: refused, a plain one and a set", async () => {
    const e = await project({
      "a.ts": [
        "export function defaulted(x: number | string, y: string = \"q\"): number | string { return typeof x === \"string\" ? x.length : y }",
        "export function pattern([a]: readonly [number | string]): number | string { return typeof a === \"string\" ? a.length : \"q\" }",
        "export function inferred(x: number | string) { return typeof x === \"string\" ? x.length : \"q\".concat(\"r\") }",
        "export async function awaited(x: number | string) { return typeof x === \"string\" ? x.length : \"q\".concat(\"r\") }",
        "export function set(x: string): number | string",
        "export function set(x: number | string, y: string = \"q\") { return typeof x === \"string\" ? x.length : y }",
        "export function control(x: number, y = 1) { return x + y }",
      ],
      "b.ts": [
        "import \"./a.ts\"",
        "declare module \"./a.ts\" {",
        "  export function defaulted(x: number): number",
        "  export function pattern(p: readonly [number]): number",
        "  export function inferred(x: number): number",
        "  export function awaited(x: number): Promise<number>",
        "  export function set(x: number): number",
        "}",
      ],
    })
    for (const name of ["defaulted", "pattern", "inferred", "awaited", "set"]) expect(e.outcomes.filter((o) => o.decl === `v:src/a.ts#${name}`).map((o) => [o.status, ...o.codes]), name).toEqual([["refused", "TSL-E230"]])
    expect(e.program.diagnostics.map((d) => d.message)).toContainEqual(expect.stringContaining("the checker sees 2 call signatures: another declaration of the name adds one"))
    expect(status(e, "control")).toEqual(["extracted"])
  })
})

/** T-P6-669: the signatures of a default function may leave its name out where the implementation has one. */
describe("an overload set whose signatures have no name is the set of the implementation (T-P6-669)", () => {
  const outcomes = (e: Extraction) => e.outcomes.map((o) => [o.decl.replace("v:src/", ""), o.status, ...o.codes].join(" "))
  const errors = (e: Extraction) => e.program.diagnostics.filter((d) => d.category === "error").map((d) => `${d.code} ${d.span.file}:${d.span.line}`)
  /** What `name` calls, or names, of the module `a.ts`. */
  const uses = (e: Extraction, name: string) => [...new Set(JSON.stringify(named(e, name).body).match(/v:src\/a\.ts#\w+/g))]

  it("a signature that claims more than the body keeps: one refusal, at the signature, and its users go with it", async () => {
    const e = await project({
      "a.ts": [
        "export default function(a: string): string;",
        "export default function g(a: string | number): string | number { return 1 }",
        "export const u = (): number => g(\"x\").length",
      ],
      "b.ts": ["import h from \"./a.ts\"", "export const far = (): number => h(\"x\").length"],
    })
    expect(outcomes(e)).toEqual(["a.ts#g refused TSL-E230", "a.ts#u refused TSL-E217", "b.ts#far refused TSL-E217"])
    const [set, ...rest] = e.program.diagnostics.filter((d) => d.code === "TSL-E230")
    expect(rest).toEqual([])
    expect(set!.span.line).toBe(1)
    expect(set!.message).toContain("function g is overloaded: 1 call signature and an implementation (lines 1-2); call signature 1 returns `string` where the implementation returns `string | number`")
  })

  it("a set that fits is extracted, at the implementation, and each use names it, in its file and from others", async () => {
    const e = await project({
      "a.ts": [
        "export default function(a: string): number;",
        "export default function g(a: string): number { return a.length > 3 ? g(a.slice(1)) : a.length }",
        "export const called = (s: string): number => g(s)",
        "export const passed = (xs: readonly string[]): number[] => xs.map(g)",
        "export const held = (): { readonly g: (a: string) => number } => ({ g })",
      ],
      "b.ts": ["import h from \"./a.ts\"", "export { default as again } from \"./a.ts\"", "export const far = (s: string): number => h(s)"],
      "c.ts": ["import { again } from \"./b.ts\"", "export const farther = (s: string): number => again(s)"],
    })
    expect(errors(e)).toEqual([])
    expect(status(e, "g")).toEqual(["extracted"])
    expect(e.outcomes.find((o) => o.decl.endsWith("#g"))!.span!.line).toBe(2)
    expect(e.outcomes.filter((o) => o.decl.includes("<"))).toEqual([])
    for (const name of ["g", "called", "passed", "held", "far", "farther"]) expect(uses(e, name), name).toEqual(["v:src/a.ts#g"])
  })

  it.each([
    ["two signatures without a name", ["(a: string): number", "(a: number): number"], "g(a: string | number): number { return typeof a === \"string\" ? a.length : a }", undefined],
    ["the second one with a name", ["(a: string): number", " g(a: number): number"], "g(a: string | number): number { return typeof a === \"string\" ? a.length : a }", undefined],
    ["two, and the second claims another result", ["(a: string): string | number", "(a: number): number"], "g(a: string | number): string | number { return a }", "2 call signatures and an implementation (lines 1-3); call signature 2 returns `number` where the implementation returns `string | number`"],
    ["more parameters than the implementation", ["(a: string, b?: number): number"], "g(a: string): number { return a.length }", "call signature 1 has 2 parameters where the implementation has 1"],
    ["a generic one", ["<T>(a: T): \"a\""], "g<T>(a: T): \"a\" | \"b\" { return \"b\" }", "an overload set with type parameters is outside v0"],
  ] as const)("%s", async (_, signatures, implementation, reason) => {
    const e = await project({ "a.ts": [...signatures.map((one) => `export default function${one};`), `export default function ${implementation}`, "export const u = () => g(\"x\")"] })
    expect(outcomes(e)).toEqual(reason === undefined ? ["a.ts#g extracted", "a.ts#u extracted"] : ["a.ts#g refused TSL-E230", "a.ts#u refused TSL-E217"])
    if (reason === undefined) return
    expect(errors(e)).toEqual(["TSL-E230 src/a.ts:1", `TSL-E217 src/a.ts:${signatures.length + 2}`])
    expect(e.program.diagnostics[0]!.message).toContain(reason)
    // The user is told of the refusal, also where it names an instance that nobody lowered.
    expect(e.program.diagnostics[1]!.message).toMatch(/u uses v:src\/a\.ts#g\S*, and it is refused \(TSL-E230\)$/)
  })

  it.each(["string", "number"])("a signature that TypeScript finds no implementation for, silenced by a comment, keeps its own refusal: %s", async (result) => {
    const signature = ["// @ts-ignore", `export default function  (a: string): ${result};`]
    const other = await project({ "a.ts": [...signature, "// @ts-ignore", "function other(a: string): number { return a.length }", "export const u = () => other('x')"] })
    expect(outcomes(other)).toEqual(["a.ts#<anonymous> refused TSL-E230", "a.ts#other refused TSL-E254", "a.ts#u refused TSL-E217"])
    expect(errors(other)).toContain("TSL-E230 src/a.ts:2")
  })

  it("the same comment before a set that fits changes nothing", async () => {
    const e = await project({ "a.ts": ["// @ts-ignore", "export default function  (a: string): number;", "export default function other(a: string): number { return a.length }", "export const u = () => other('x')"] })
    expect(outcomes(e)).toEqual(["a.ts#other extracted", "a.ts#u extracted"])
  })

  it("a user of a generic set whose own name holds `__` is told of the refusal too", async () => {
    const e = await project({ "a.ts": ["export function a__b<T>(a: T): T;", "export function a__b<T>(a: T): T { return a }", "export const u = (): number => a__b(3)"] })
    expect(e.program.diagnostics.map((d) => d.message)).toContainEqual(expect.stringMatching(/u uses v:src\/a\.ts#a__b__\S+, and it is refused \(TSL-E230\)$/))
  })

  it("without a name in the implementation either, the set is as before", async () => {
    const e = await project({ "a.ts": ["export default function(a: string): number;", "export default function(a: string): number { return a.length }", "export function after(): number { return 1 }"] })
    expect(outcomes(e)).toEqual(["a.ts#<anonymous> extracted", "a.ts#after extracted"])
  })
})
