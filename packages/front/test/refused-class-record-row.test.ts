import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import type { Extraction } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/** T-P6-130: a class whose record is not in the program has a refused row, with the code of a diagnostic located at the class.
 * Its members keep their own outcomes. */

const scratch: string[] = []
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})

function project(files: Readonly<Record<string, readonly string[]>>): Promise<Extraction> {
  const dir = mkdtempSync(join(tmpdir(), "tsl-class-row-"))
  scratch.push(dir)
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "ES2022", lib: ["es2022"], strict: true, module: "ESNext", moduleResolution: "bundler", noEmit: true, allowImportingTsExtensions: true, types: [] }, include: ["src"] }))
  symlinkSync(resolve(import.meta.dirname, "../../../node_modules"), join(dir, "node_modules"))
  mkdirSync(join(dir, "src"))
  for (const [name, lines] of Object.entries(files)) writeFileSync(join(dir, "src", name), [...lines, ""].join("\n"))
  return extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
}

/** `<module>#<name> <status> <codes>` of every row but the re-exports, sorted. */
const rows = (e: Extraction): readonly string[] =>
  e.outcomes.filter((o) => o.status !== "reexport").map((o) => [o.decl.slice("t:src/".length), o.status, ...o.codes].join(" ")).sort()
const recordsOf = (e: Extraction): readonly string[] => e.program.modules.flatMap((m) => m.types.map((t) => t.id))
/** `<file>:<line> <code>` of each diagnostic whose message has `text`. */
const located = (e: Extraction, text: string): readonly string[] =>
  e.program.diagnostics.filter((d) => d.message.includes(text)).map((d) => `${d.span.file}:${d.span.line} ${d.code}`)

const STATIC = "  static s(x: number): number { return x } }"

describe("a class whose record the type mapper refused has a refused row (T-P6-130)", () => {
  it.each<readonly [string, readonly string[], readonly string[], readonly string[]]>([
    [
      "a field typed `unknown`: the constructor keeps its own cause, the static method stands",
      ["export class C { readonly v: unknown", "  constructor(v: unknown) { this.v = v }", STATIC],
      ["a.ts#C refused TSL-E101", "a.ts#C.constructor refused TSL-E101", "a.ts#C.s extracted"],
      ["src/a.ts:1 TSL-E101"],
    ],
    [
      "a member over the record is refused with it",
      ["export class C { readonly v?: unknown", "  get g(): number { return 1 }", STATIC],
      ["a.ts#C refused TSL-E101", "a.ts#C.g refused TSL-E217", "a.ts#C.s extracted"],
      ["src/a.ts:1 TSL-E101"],
    ],
    ["no member", ["", "export class C { readonly v!: unknown }"], ["a.ts#C refused TSL-E101"], ["src/a.ts:2 TSL-E101"]],
    ["`unknown` inside a field", ["export class C { readonly v!: { readonly a: unknown }", STATIC], ["a.ts#C refused TSL-E101", "a.ts#C.s extracted"], ["src/a.ts:1 TSL-E101"]],
    ["not exported", ["class C { readonly v!: unknown", STATIC], ["a.ts#C refused TSL-E101", "a.ts#C.s extracted"], ["src/a.ts:1 TSL-E101"]],
  ])("%s", async (_, source, expected, at) => {
    const e = await project({ "a.ts": source })
    expect(rows(e)).toEqual(expected)
    expect(located(e, "class C is refused, field v")).toEqual(at)
    expect(recordsOf(e).filter((id) => id.endsWith("#C"))).toEqual([])
  })

  it("a default export with a name, whose symbol is `default`", async () => {
    const e = await project({ "a.ts": ["export default class C { readonly v!: unknown", STATIC] })
    expect(rows(e)).toEqual(["a.ts#C refused TSL-E101", "a.ts#C.s extracted"])
    expect(located(e, "class C is refused, field v")).toEqual(["src/a.ts:1 TSL-E101"])
  })

  it("each class carries the diagnostic located at it: a base, its derived class, and the same class of another module", async () => {
    const e = await project({
      "a.ts": ["export class B { readonly v!: unknown }", "export class C extends B {", STATIC, "export class Ok { readonly n: number = 1", STATIC],
      "b.ts": ["export class B { readonly v!: unknown }"],
    })
    expect(rows(e)).toEqual(["a.ts#B refused TSL-E101", "a.ts#C refused TSL-E101", "a.ts#C.s extracted", "a.ts#Ok extracted", "a.ts#Ok.constructor extracted", "a.ts#Ok.s extracted", "b.ts#B refused TSL-E101"])
    expect(located(e, "is refused, field v")).toEqual(["src/a.ts:1 TSL-E101", "src/a.ts:2 TSL-E101", "src/b.ts:1 TSL-E101"])
  })

  it("the refused row does not make the bodies of its members code the model does not run: they and the state they read stand", async () => {
    const body = (field: string): readonly string[] => [
      "export const K: readonly number[] = [1]",
      `export class C { readonly v!: ${field}`,
      "  static p(x: number): number { let a: number[] = []; a.push(x); return a.length + K.length }",
      STATIC,
      "export const r = (): number => K.length + C.p(1)",
    ]
    const others = ["a.ts#C.p extracted", "a.ts#C.s extracted", "a.ts#K extracted", "a.ts#r extracted"]
    expect(rows(await project({ "a.ts": body("number") }))).toEqual(["a.ts#C extracted", ...others])
    expect(rows(await project({ "a.ts": body("unknown") }))).toEqual(["a.ts#C refused TSL-E101", ...others])
  })

  it("a refused member's body is still code the model does not run: the state it writes is refused", async () => {
    const e = await project({
      "a.ts": ["export const K: number[] = [1]", "export class C { readonly v!: unknown", "  static w(): void { K[0] = 2 }", STATIC, "export const r = (): number => K.length"],
    })
    const all = rows(e)
    expect(all).toContain("a.ts#C refused TSL-E101")
    expect(all).toContain("a.ts#K refused TSL-E244")
    expect(all).toContain("a.ts#r refused TSL-E217")
  })

  it("a class refused whole is still such code", async () => {
    const e = await project({ "a.ts": ["export const K: number[] = [1]", "export class C { n: number = 1", "  static w(): void { K[0] = 2 } }"] })
    expect(rows(e)).toEqual(["a.ts#C refused TSL-E121", "a.ts#K refused TSL-E244"])
  })

  it("a class with a refused record and no member is such code: no row carries its field initialiser", async () => {
    const e = await project({ "a.ts": ["export const K: number[] = [1]", "export class C { readonly v!: unknown", "  readonly n: number = K.push(1) }", "export const r = (): number => K.length"] })
    expect(rows(e)).toEqual(["a.ts#C refused TSL-E101", "a.ts#K refused TSL-E244", "a.ts#r refused TSL-E217"])
  })

  it("a service class, whose row is `typeOnly`, is judged as before: its code is not run by the model, so the state that code writes is refused, and state it only reads stands (T-P6-321)", async () => {
    const service = (state: string, body: string) => project({
      "a.ts": [
        "import { Context, Effect } from \"effect\"",
        `export const K: ${state} = [1]`,
        "export interface Shape { readonly put: (n: number) => Effect.Effect<number> }",
        "export class Store extends Context.Service<Store, Shape>()(\"Store\") {",
        `  static readonly put = (n: number) => { ${body}; return Store.use((s) => s.put(l)) } }`,
      ],
    })
    const others = ["a.ts#Shape typeOnly", "a.ts#Store typeOnly"]
    expect(rows(await service("number[]", "K.push(n); const l = K.length"))).toEqual(["a.ts#K refused TSL-E244", ...others, "a.ts#Store.put refused TSL-E313"])
    expect(rows(await service("readonly number[]", "let a: number[] = []; a.push(n); const l = a.length + K.length"))).toEqual(["a.ts#K extracted", ...others, "a.ts#Store.put refused TSL-E244"])
  })
})

describe("a class without a name has no record to key: its row is refused TSL-E121 at the class (T-P6-130)", () => {
  it.each<readonly [string, readonly string[], readonly string[]]>([
    [
      "fields, a method and a static method",
      ["", "export default class { readonly n: number = 1", "  m(): number { return this.n }", STATIC],
      ["a.ts#<anonymous> refused TSL-E121", "a.ts#<anonymous>.constructor refused TSL-E217", "a.ts#<anonymous>.m refused TSL-E217", "a.ts#<anonymous>.s extracted"],
    ],
    ["no member", ["", "export default class { readonly v!: unknown }"], ["a.ts#<anonymous> refused TSL-E121"]],
  ])("%s", async (_, source, expected) => {
    const e = await project({ "a.ts": source })
    expect(rows(e)).toEqual(expected)
    expect(located(e, "class <anonymous> has no name")).toEqual(["src/a.ts:2 TSL-E121"])
  })
})

describe("the row of a class is not changed where another rule decides it (T-P6-130)", () => {
  it.each<readonly [string, readonly string[], readonly string[]]>([
    ["a class that maps", ["export class C { readonly n: number = 1", STATIC], ["a.ts#C extracted", "a.ts#C.constructor extracted", "a.ts#C.s extracted"]],
    ["an error class has no record by design", ["export class C extends Error {}"], ["a.ts#C extracted"]],
    ["an error class without a name", ["export default class extends Error {}"], ["a.ts#<anonymous> extracted"]],
    ["merged with an interface that maps", ["export class C {", STATIC, "export interface C { readonly n?: number }"], ["a.ts#C extracted", "a.ts#C.constructor extracted", "a.ts#C.s extracted"]],
    ["a literal past the double range is the cause", ["export class C {", "  static s(): number { return 1e999 } }"], ["a.ts#C refused TSL-E218"]],
    ["the same, in a class with no other member to extract", ["export class C { readonly n: number = 1e999 }"], ["a.ts#C refused TSL-E218"]],
    ["the same, where no query meets the literal and the class has no other row", ["export class C { readonly a!: number", "  readonly n: number = 1e999 }"], ["a.ts#C refused TSL-E218"]],
    ["the same, in a class without a name", ["export default class { readonly n: number = 1e999 }"], ["a.ts#<anonymous> refused TSL-E218"]],
    ["the same, in a class without a name or a lowered member", ["export default class { readonly n!: 1e999 }"], ["a.ts#<anonymous> refused TSL-E218"]],
  ])("%s", async (_, source, expected) => {
    expect(rows(await project({ "a.ts": source }))).toEqual(expected)
  })
})
