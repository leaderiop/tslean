import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import { buildProgram } from "../src/lower/module.ts"
import { withProject } from "../src/project.ts"
import { libraryRegistry } from "../src/registry/index.ts"
import type { CheckerAdapter, Node } from "../src/tsapi.ts"
import { CheckerPanicError } from "../src/tsapi.ts"
import type { Extraction } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/** T-P6-148: the record of `export default class C` (and of `export default interface I`) is `t:<file>#C`, the id of its
 * outcome row, although the symbol of a default export is named `default`: the module extracts as it does without `default`. */

const scratch: string[] = []
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})

type Files = Readonly<Record<string, readonly string[]>>
type Extracted = Pick<Extraction, "outcomes" | "program">

function write(files: Files): string {
  const dir = mkdtempSync(join(tmpdir(), "tsl-default-class-"))
  scratch.push(dir)
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "ES2022", lib: ["es2022"], strict: true, module: "ESNext", moduleResolution: "bundler", noEmit: true, allowImportingTsExtensions: true, types: [] }, include: ["src"] }))
  symlinkSync(resolve(import.meta.dirname, "../../../node_modules"), join(dir, "node_modules"))
  mkdirSync(join(dir, "src"))
  for (const [name, lines] of Object.entries(files)) writeFileSync(join(dir, "src", name), [...lines, ""].join("\n"))
  return dir
}

function project(files: Files): Promise<Extraction> {
  const dir = write(files)
  return extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
}

/** The extraction of the project when the checker panics on the type of each declaration named `name`. */
async function projectUnderPanic(files: Files, name: string): Promise<Extracted> {
  const dir = write(files)
  const tsconfig = join(dir, "tsconfig.json")
  const registry = await libraryRegistry
  const faulty = (adapter: CheckerAdapter): CheckerAdapter =>
    new Proxy(adapter, {
      get(target, property) {
        const value = Reflect.get(target, property, target) as unknown
        if (property === "typeAt") {
          return (node: Node) => {
            const parent = target.parentOf(node) as unknown as { readonly name?: Node } | undefined
            if (parent?.name === node && (node as unknown as { readonly text?: string }).text === name) throw new CheckerPanicError("an injected query")
            return target.typeAt(node)
          }
        }
        return typeof value === "function" ? (value as (...args: unknown[]) => unknown).bind(target) : value
      },
    })
  return withProject({ repoRoot: dir, tsconfig }, (loaded) => buildProgram({ ...loaded, adapter: faulty(loaded.adapter) }, registry, tsconfig, dir))
}

const rows = (e: Extracted): readonly string[] => e.outcomes.map((o) => [o.decl.replace("src/", ""), o.status, ...o.codes].join(" ")).sort()
const recordsOf = (e: Extracted): readonly string[] => e.program.modules.flatMap((m) => m.types.map((t) => t.id.replace("src/", ""))).sort()
/** The records without their spans, and `<file>:<line> <code> <message>` of each diagnostic. */
const typesOf = (e: Extracted): readonly unknown[] => e.program.modules.flatMap((m) => m.types.map(({ span: _, ...type }) => type))
const diagnosticsOf = (e: Extracted): readonly string[] => e.program.diagnostics.map((d) => `${d.span.file}:${d.span.line} ${d.code} ${d.message}`)

describe("a named class that is the default export (T-P6-148)", () => {
  it("has the record of its name, and its members and its users in both modules are extracted", async () => {
    const e = await project({
      "a.ts": [
        "export default class C { readonly v: number",
        "  constructor(v: number) { this.v = v }",
        "  m(): number { return this.v } }",
        "export const f = (c: C): number => c.v",
        "export const n = (): C => new C(1)",
      ],
      "b.ts": ['import C from "./a.ts"', "export const g = (c: C): number => c.v", "export const n = (): number => new C(1).v"],
    })
    expect(diagnosticsOf(e)).toEqual([])
    expect(rows(e)).toEqual(["t:a.ts#C extracted", "v:a.ts#C.constructor extracted", "v:a.ts#C.m extracted", "v:a.ts#f extracted", "v:a.ts#n extracted", "v:b.ts#g extracted", "v:b.ts#n extracted"])
    expect(recordsOf(e)).toEqual(["t:a.ts#C"])
    expect(JSON.stringify(e.program)).not.toContain("#default")
  })

  it("an interface that is the default export has the record of its name too", async () => {
    const e = await project({ "a.ts": ["export default interface I { readonly v: number; readonly next: I | null }", "export const f = (i: I): number => i.v", "export interface Held { readonly i: I }"] })
    expect(diagnosticsOf(e)).toEqual([])
    expect(rows(e)).toEqual(["t:a.ts#Held typeOnly", "t:a.ts#I typeOnly", "v:a.ts#f extracted"])
    expect(recordsOf(e)).toEqual(["t:a.ts#Held", "t:a.ts#I"])
    expect(JSON.stringify(e.program)).not.toContain("#default")
  })

  const uses = (type: string): readonly string[] => [`export const f = (x: ${type}): number => 1`, `export type A = ${type}`, `export interface Held { readonly d: ${type} }`]
  // The codes are those of the uses of `D`: each refused declaration is refused at every reference to it, by its symbol.
  it.each<readonly [string, readonly string[], string]>([
    ["a class admitted", ["class D { readonly v: number = 1 }"], "extracted"],
    ["a class with a base", ["class D extends P { readonly v: number = 1 }", 'import { P } from "./p.ts"'], "extracted"],
    ["a class outside the record shape", ["class D { n: number = 1 }"], "refused TSL-E107"],
    ["an error class", ["class D extends Error {}"], "refused TSL-E107"],
    ["a class whose field does not map", ["class D { readonly v!: unknown }"], "refused TSL-E101"],
    ["a class that spells an infinite literal", ["class D { readonly v: number = 1e999 }"], "refused TSL-E107"],
    ["a tagged data class", ['class D extends Data.TaggedClass("D")<{ readonly v: number }> {}', 'import { Data } from "effect"'], "extracted"],
    ["an interface", ["interface D { readonly v: number }"], "extracted"],
    ["an interface with a call signature", ["interface D { (x: number): number; readonly v: number }"], "refused TSL-E230"],
    ["an interface with an index signature", ["interface D { readonly [k: number]: number }"], "refused TSL-E104"],
    ["an interface whose field does not map", ["interface D { readonly s: symbol }"], "refused TSL-E102"],
    ["an interface that spells an infinite literal", ["interface D { readonly v: 1e999 }"], "refused TSL-E218"],
    ["a generic interface", ["interface D<T> { readonly v: T }"], "extracted"],
    ["a recursive generic interface", ["interface D<T> { readonly v: T; readonly next: D<T> | null }"], "extracted"],
    ["a generic interface whose instantiations never close", ["interface D<T> { readonly v: T; readonly next: D<D<T>> | null }"], "refused TSL-E118"],
  ])("%s: the module extracts as it does without `default`", async (_, [declaration, ...rest], use) => {
    const type = declaration!.includes("<T>") ? "D<number>" : "D"
    const at = async (keywords: string, clause: string): Promise<Extraction> =>
      project({ "a.ts": [`${keywords} ${declaration!}`, ...rest, ...uses(type)], "p.ts": ["export class P { readonly p: number = 1 }"], "b.ts": [`import type ${clause} from "./a.ts"`, `export const g = (x: ${type}): number => 1`] })
    const [asDefault, asNamed] = [await at("export default", "D"), await at("export", "{ D }")]
    expect(rows(asDefault)).toContain(`v:a.ts#f ${use}`)
    expect(rows(asDefault)).toEqual(rows(asNamed))
    expect(typesOf(asDefault)).toEqual(typesOf(asNamed))
    expect(diagnosticsOf(asDefault)).toEqual(diagnosticsOf(asNamed))
    // Both could name the declaration `default` alike: no id and no message does.
    expect(JSON.stringify(asDefault.program)).not.toMatch(/#default|`default`|\bgeneric default\b/)
  })

  it("two default exports are one symbol: a class merged with an interface of another name is refused as a merged class", async () => {
    const e = await project({
      "a.ts": ["export default class C { readonly v: number = 1 }", "export default interface J { readonly w: number }", "export const f = (c: C): number => c.w", "export const n = (): number => new C().w"],
    })
    expect(rows(e)).toEqual(["t:a.ts#C refused TSL-E107", "t:a.ts#J typeOnly", "v:a.ts#C.constructor refused TSL-E217", "v:a.ts#f extracted", "v:a.ts#n refused TSL-E205"])
    expect(diagnosticsOf(e)).toContainEqual(expect.stringContaining("class C (an ambient or merged class is outside v0 records)"))
    expect(recordsOf(e)).toEqual(["t:a.ts#J"])
  })

  it("an instantiation of a generic default export is named by the generic's identifier, in the program and in a refusal", async () => {
    const e = await project({
      "a.ts": ["export default interface D<T> { readonly v: T }", "export const f = (x: D<number>): number => x.v"],
      "r.ts": ["export default interface R<T> { readonly v: T; readonly next: R<T> | null }"],
      "b.ts": ['import type R from "./r.ts"', "export const g = (x: R<number>): number => x.v"],
    })
    expect(recordsOf(e)).toEqual(["t:a.ts#D__num"])
    expect(rows(e)).toEqual(expect.arrayContaining(["v:a.ts#f extracted", "v:b.ts#g refused TSL-E118"]))
    expect(diagnosticsOf(e)).toContainEqual(expect.stringContaining("recursive instantiation of the generic R of another module (src/r.ts)"))
  })

  it("a refusal that depends on a default export names it by its identifier, and by `default` when it has none", async () => {
    const e = await project({
      "a.ts": ["export default interface I { readonly v: 1e999 }", "export interface Held { readonly i: I }"],
      "v.ts": ["export default 1e999"],
      "b.ts": ['import v from "./v.ts"', "export const w = v"],
    })
    const messages = diagnosticsOf(e).filter((d) => d.includes("it depends on"))
    expect(messages).toContainEqual(expect.stringMatching(/^src\/a\.ts:2 TSL-E218 .*Held: it depends on `I`, which spells `1e999`.* in `I`$/))
    expect(messages).toContainEqual(expect.stringMatching(/^src\/b\.ts:2 TSL-E218 .*w: it depends on `default`, which spells `1e999`/))
  })

  it.each(["class", "class C"])("a class that extends a merged default export (`export default %s`) is refused for the member its record would not hold", async (declaration) => {
    const e = await project({
      "a.ts": [`export default ${declaration} { readonly v: number = 1 }`, "export default interface J { readonly w?: number }"],
      "b.ts": ['import B from "./a.ts"', "export class D extends B {}", "export const f = (d: D): number => d.v"],
    })
    expect(rows(e)).toEqual(expect.arrayContaining(["t:b.ts#D refused TSL-E121", "v:b.ts#f refused TSL-E107"]))
    expect(diagnosticsOf(e)).toContainEqual(expect.stringContaining("class D has the member w that its class body does not define"))
    expect(recordsOf(e)).toEqual(["t:a.ts#J"])
  })

  it("a default export whose collection a checker panic interrupts is refused at every reference", async () => {
    const e = await projectUnderPanic({ "a.ts": ["export default interface I { readonly v: number }", "export const f = (i: I): number => i.v"] }, "I")
    expect(rows(e)).toEqual(["t:a.ts#I refused TSL-E241", "v:a.ts#f refused TSL-E241"])
    expect(recordsOf(e)).toEqual([])
  })

  it("a class merged with such an interface is refused with it", async () => {
    const e = await projectUnderPanic({ "a.ts": ["export default class C { readonly v: number = 1 }", "export default interface J { readonly w: number }", "export const f = (c: C): number => c.v"] }, "J")
    expect(diagnosticsOf(e)).toContainEqual(expect.stringContaining("the collection of the interface merged with class C failed"))
    expect(rows(e)).toEqual(expect.arrayContaining(["t:a.ts#C refused TSL-E241", "v:a.ts#f refused TSL-E241"]))
    expect(recordsOf(e)).toEqual([])
  })
})
