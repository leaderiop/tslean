import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import type { Extraction } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/** T-P6-142: an interface of a class's name in a module augmentation, in `declare global` or in another script file adds a
 * member to the class's type that no instance holds. The class is refused `TSL-E121` (`recordClassShape`), and so is every
 * use of an instance. An interface in the class's own file: `merged-class-records.test.ts`, `merged-class-constructor.test.ts`. */

const scratch: string[] = []
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})

function project(files: Readonly<Record<string, readonly string[]>>): Promise<Extraction> {
  const dir = mkdtempSync(join(tmpdir(), "tsl-augmented-class-"))
  scratch.push(dir)
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "ES2022", lib: ["es2022"], strict: true, module: "ESNext", moduleResolution: "bundler", noEmit: true, allowImportingTsExtensions: true, types: [] }, include: ["src"] }))
  mkdirSync(join(dir, "src"))
  for (const [name, lines] of Object.entries(files)) writeFileSync(join(dir, "src", name), [...lines, ""].join("\n"))
  return extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
}

/** `<module>#<name> <status> <codes>` of every row but the re-exports and the augmentations' own, sorted. */
const rows = (e: Extraction): readonly string[] =>
  e.outcomes.filter((o) => o.status !== "reexport" && !/#(\.\/|global$)/.test(o.decl)).map((o) => [o.decl.slice("t:src/".length), o.status, ...o.codes].join(" ")).sort()
const typesOf = (e: Extraction): readonly string[] => e.program.modules.flatMap((m) => m.types.map((t) => t.id)).sort()
/** `<file>:<line> <class> <what is added>` of each `TSL-E121` that names an added member (a derived class names its base). */
const added = (e: Extraction): readonly string[] =>
  e.program.diagnostics.flatMap((d) => {
    const found = /: class (\S+) has (the member (?:keyed by the symbol )?\S+|an? \w+ signature) that its class body does not define/.exec(d.message)
    return d.code === "TSL-E121" && found !== null ? [`${d.span.file}:${d.span.line} ${found[1]} ${found[2]}`] : []
  })

const CLASS = ["export class C { readonly n: number = 1", "  get(): number { return this.n } }"]
const IMPORT = "import { C } from \"./a.ts\""
const INNER = "declare module \"./a.ts\" { interface C { readonly inner: number } }"
const EXTENDS = "declare module \"./a.ts\" { interface C extends X {} }"
const ELEMENT = "export const element = (c: C): boolean => c[\"inner\"] === undefined"
const OK = "export const ok = (x: number): number => x"
const REFUSED = ["a.ts#C refused TSL-E121", "b.ts#element refused TSL-E107"]
const MEMBER = ["src/a.ts:1 C the member inner"]

describe("a class to whose type another declaration adds a member is refused, TSL-E121 (T-P6-142)", () => {
  it("a field: the class with its members, and each read, widening and construction of an instance; the others are extracted", async () => {
    const e = await project({
      "a.ts": [...CLASS, OK],
      "b.ts": [
        IMPORT,
        INNER,
        "export interface I { readonly inner: number }",
        ELEMENT,
        "const K = \"inner\"",
        "export const keyed = (c: C): boolean => c[K] === undefined",
        "export const widened = (c: C): I => c",
        "export const picked = (c: C): Pick<C, \"inner\"> => c",
        "export const array = (cs: readonly C[]): readonly I[] => cs",
        "export const made = (): I => new C()",
        "export const optional = (): { readonly inner?: number } => new C()",
        OK,
      ],
    })
    expect(rows(e)).toEqual([
      "a.ts#C refused TSL-E121",
      "a.ts#ok extracted",
      "b.ts#I typeOnly",
      "b.ts#K extracted",
      "b.ts#array refused TSL-E107",
      "b.ts#element refused TSL-E107",
      "b.ts#keyed refused TSL-E107",
      "b.ts#made refused TSL-E205",
      "b.ts#ok extracted",
      "b.ts#optional refused TSL-E205",
      "b.ts#picked refused TSL-E107",
      "b.ts#widened refused TSL-E107",
    ])
    expect(typesOf(e)).not.toContain("t:src/a.ts#C")
    expect(e.program.modules.flatMap((m) => m.functions.map((f) => f.name))).toEqual(["ok", "ok"])
    expect(added(e)).toEqual(MEMBER)
  })

  it.each<readonly [string, Readonly<Record<string, readonly string[]>>, readonly string[], readonly string[]]>([
    ["an optional field", { "a.ts": CLASS, "b.ts": [IMPORT, INNER.replace("inner:", "inner?:"), ELEMENT] }, REFUSED, MEMBER],
    ["a method", { "a.ts": CLASS, "b.ts": [IMPORT, "declare module \"./a.ts\" { interface C { inner(): number } }", ELEMENT] }, REFUSED, MEMBER],
    ["a field the added interface inherits", { "a.ts": CLASS, "b.ts": [IMPORT, "interface X { readonly inner: number }", "declare module \"./a.ts\" { interface C extends X {} }", ELEMENT] }, ["a.ts#C refused TSL-E121", "b.ts#X typeOnly", "b.ts#element refused TSL-E107"], MEMBER],
    ["through a declaration file", { "a.ts": CLASS, "aug.d.ts": ["import \"./a.ts\"", INNER], "b.ts": [IMPORT, ELEMENT] }, REFUSED, MEMBER],
    ["an index signature", { "a.ts": ["export class C { readonly n: number = 1 }"], "b.ts": [IMPORT, "declare module \"./a.ts\" { interface C { readonly [k: string]: number } }", ELEMENT] }, REFUSED, ["src/a.ts:1 C an index signature"]],
    ["a call signature", { "a.ts": CLASS, "b.ts": [IMPORT, "declare module \"./a.ts\" { interface C { (x: number): number } }", "export const element = (c: C): number => c(1)"] }, REFUSED, ["src/a.ts:1 C a call signature"]],
    ["a default export", { "a.ts": ["export default class C { readonly n: number = 1 }"], "b.ts": ["import C from \"./a.ts\"", INNER.replace("interface", "export default interface"), ELEMENT] }, REFUSED, MEMBER],
    [
      "a class of a script, by another script file",
      { "a.ts": ["class C { readonly n: number = 1 }", "const made = (): C => new C()"], "b.ts": ["interface C { readonly inner: number }", ELEMENT.replace("export ", "")] },
      ["a.ts#C refused TSL-E121", "a.ts#made refused TSL-E205", "b.ts#C typeOnly", "b.ts#element refused TSL-E107"],
      MEMBER,
    ],
    ["a class of a script, by `declare global`", { "a.ts": ["class C { readonly n: number = 1 }"], "b.ts": ["export {}", "declare global { interface C { readonly inner: number } }", ELEMENT] }, REFUSED, MEMBER],
    [
      "the base of a class: both, and the use of the derived one",
      { "a.ts": [...CLASS, "export class D extends C {}"], "b.ts": ["import { D } from \"./a.ts\"", INNER, ELEMENT.replace(": C", ": D")] },
      ["a.ts#C refused TSL-E121", "a.ts#D refused TSL-E121", "b.ts#element refused TSL-E107"],
      ["src/a.ts:1 C the member inner", "src/a.ts:3 C the member inner"],
    ],
    ["the merged base of a base", { "a.ts": [...CLASS, "export interface C { readonly inner?: number }", "class D extends C {}", "export class E extends D {}"], "b.ts": [OK] }, ["a.ts#C extracted", "a.ts#C.constructor refused TSL-E121", "a.ts#C.get extracted", "a.ts#D refused TSL-E121", "a.ts#E refused TSL-E121", "b.ts#ok extracted"], ["src/a.ts:4 D the member inner", "src/a.ts:5 D the member inner"]],
    [
      "a derived class merged in its own file: its record holds the member, that of a class extending it does not",
      { "a.ts": [...CLASS, "export interface D { readonly inner?: number }", "export class D extends C {}", "export class E extends D {}"], "b.ts": [OK] },
      ["a.ts#C extracted", "a.ts#C.constructor extracted", "a.ts#C.get extracted", "a.ts#D extracted", "a.ts#D.constructor refused TSL-E121", "a.ts#D.get extracted", "a.ts#E refused TSL-E121", "b.ts#ok extracted"],
      ["src/a.ts:5 E the member inner"],
    ],
    [
      "a class whose base an interface of its own file merges with: the derived record is not the interface's",
      { "a.ts": [...CLASS, "export interface C { readonly inner: number }", "export class D extends C {}"], "b.ts": ["import { D } from \"./a.ts\"", ELEMENT.replace(": C", ": D")] },
      ["a.ts#C extracted", "a.ts#C.constructor refused TSL-E121", "a.ts#C.get extracted", "a.ts#D refused TSL-E121", "b.ts#element refused TSL-E107"],
      ["src/a.ts:4 D the member inner"],
    ],
    // An interface may extend a class: a member that class declares is no member of `C`.
    [
      "a field of a class the added interface extends: the class, a read, a widening and a construction",
      { "a.ts": CLASS, "b.ts": [IMPORT, "class X { readonly inner: number = 2 }", EXTENDS, "export interface I { readonly inner: number }", ELEMENT, "export const widened = (c: C): I => c", "export const made = (): I => new C()"] },
      ["a.ts#C refused TSL-E121", "b.ts#I typeOnly", "b.ts#X extracted", "b.ts#X.constructor extracted", "b.ts#element refused TSL-E107", "b.ts#made refused TSL-E205", "b.ts#widened refused TSL-E107"],
      MEMBER,
    ],
    ["a field of an ambient class the added interface extends", { "a.ts": CLASS, "b.ts": [IMPORT, "declare class X { readonly inner: number }", EXTENDS, ELEMENT] }, ["a.ts#C refused TSL-E121", "b.ts#X refused TSL-E107", "b.ts#element refused TSL-E107"], MEMBER],
    [
      "a field of a class that an interface of another script file extends",
      { "a.ts": ["class C { readonly n: number = 1 }"], "b.ts": ["class X { readonly inner: number = 2 }", "interface C extends X {}", ELEMENT.replace("export ", "")] },
      ["a.ts#C refused TSL-E121", "b.ts#C typeOnly", "b.ts#X extracted", "b.ts#X.constructor extracted", "b.ts#element refused TSL-E107"],
      MEMBER,
    ],
    [
      "a field of a class that the interface merged with a base extends",
      { "a.ts": ["class X { readonly inner: number = 2 }", ...CLASS, "export interface C extends X {}", "export class D extends C {}"], "b.ts": ["import { D } from \"./a.ts\"", ELEMENT.replace(": C", ": D")] },
      ["a.ts#C extracted", "a.ts#C.constructor refused TSL-E121", "a.ts#C.get extracted", "a.ts#D refused TSL-E121", "a.ts#X extracted", "a.ts#X.constructor extracted", "b.ts#element refused TSL-E107"],
      ["src/a.ts:5 D the member inner"],
    ],
    ["a field with a computed key, named by its value", { "a.ts": CLASS, "b.ts": [IMPORT, "const K = \"inner\"", "declare module \"./a.ts\" { interface C { readonly [K]: number } }", "export const read = (c: C): number => c.n"] }, ["a.ts#C refused TSL-E121", "b.ts#K extracted", "b.ts#read refused TSL-E107"], MEMBER],
    // The checker's names of these two hold a symbol id, which differs between runs.
    ["a member keyed by a symbol", { "a.ts": CLASS, "b.ts": [IMPORT, "declare module \"./a.ts\" { interface C { [Symbol.iterator](): Iterator<number> } }", "export const read = (c: C): number => c.n"] }, ["a.ts#C refused TSL-E121", "b.ts#read refused TSL-E107"], ["src/a.ts:1 C the member keyed by the symbol `iterator`"]],
    ["a private name of a class the added interface extends", { "a.ts": CLASS, "b.ts": [IMPORT, "class X { readonly #inner: number = 2", "  get(): number { return this.#inner } }", EXTENDS, "export const read = (c: C): number => c.n"] }, ["a.ts#C refused TSL-E121", "b.ts#X refused TSL-E121", "b.ts#read refused TSL-E107"], ["src/a.ts:1 C the member #inner"]],
  ])("%s", async (_, files, expected, named) => {
    const e = await project(files)
    expect(rows(e)).toEqual(expected)
    expect(added(e)).toEqual(named)
  })
})

describe("a class to which no other declaration adds a member is lowered as before (T-P6-142)", () => {
  const LOWERED = ["a.ts#C extracted", "a.ts#C.constructor extracted", "a.ts#C.get extracted"]
  it.each<readonly [string, Readonly<Record<string, readonly string[]>>, readonly string[]]>([
    ["an empty interface", { "a.ts": CLASS, "b.ts": [IMPORT, "declare module \"./a.ts\" { interface C {} }", "export const read = (c: C): number => c.n"] }, [...LOWERED, "b.ts#read extracted"]],
    ["its own field again, and an overload of its method", { "a.ts": CLASS, "b.ts": [IMPORT, "declare module \"./a.ts\" { interface C { readonly n: number; get(): number } }", "export const read = (c: C): number => c.n"] }, [...LOWERED, "b.ts#read extracted"]],
    ["an interface of another name", { "a.ts": CLASS, "b.ts": [IMPORT, "declare module \"./a.ts\" { interface E { readonly inner: number } }", "export const read = (c: C): number => c.n"] }, [...LOWERED, "b.ts#read extracted"]],
    ["a derived class: its own members and its base's", { "a.ts": [...CLASS, "export class D extends C { twice(): number { return this.n + this.n } }"], "b.ts": ["import { D } from \"./a.ts\"", "export const read = (d: D): number => d.n"] }, [...LOWERED, "a.ts#D extracted", "a.ts#D.constructor extracted", "a.ts#D.get extracted", "a.ts#D.twice extracted", "b.ts#read extracted"]],
    ["a derived class whose base merges with an interface that adds nothing", { "a.ts": [...CLASS, "export interface C { readonly n: number }", "export class D extends C {}"], "b.ts": ["import { D } from \"./a.ts\"", "export const read = (d: D): number => d.n"] }, ["a.ts#C extracted", "a.ts#C.constructor refused TSL-E121", "a.ts#C.get extracted", "a.ts#D extracted", "a.ts#D.constructor refused TSL-E217", "a.ts#D.get extracted", "b.ts#read extracted"]],
    ["an interface that extends a class with a field of its own", { "a.ts": CLASS, "b.ts": [IMPORT, "class X { readonly n: number = 2 }", EXTENDS, "export const read = (c: C): number => c.n"] }, [...LOWERED, "b.ts#X extracted", "b.ts#X.constructor extracted", "b.ts#read extracted"]],
    ["an interface that extends the base of the class", { "a.ts": [...CLASS, "export class D extends C {}"], "b.ts": ["import { C, D } from \"./a.ts\"", "declare module \"./a.ts\" { interface D extends C {} }", "export const read = (d: D): number => d.n"] }, [...LOWERED, "a.ts#D extracted", "a.ts#D.constructor extracted", "a.ts#D.get extracted", "b.ts#read extracted"]],
    ["an interface that extends another class with a field of the base", { "a.ts": [...CLASS, "export class D extends C {}"], "b.ts": ["import { D } from \"./a.ts\"", "class X { readonly n: number = 2 }", "declare module \"./a.ts\" { interface D extends X {} }", "export const read = (d: D): number => d.n"] }, [...LOWERED, "a.ts#D extracted", "a.ts#D.constructor extracted", "a.ts#D.get extracted", "b.ts#X extracted", "b.ts#X.constructor extracted", "b.ts#read extracted"]],
    ["an augmented derived class with a field of its own, its base in another module", { "a.ts": CLASS, "d.ts": [IMPORT, "export class D extends C { readonly m: number = 2 }"], "b.ts": ["import { D } from \"./d.ts\"", "declare module \"./d.ts\" { interface D {} }", "export const read = (d: D): number => d.n + d.m"] }, [...LOWERED, "b.ts#read extracted", "d.ts#D extracted", "d.ts#D.constructor extracted", "d.ts#D.get extracted"]],
    ["keys the checker may spell another way (a leading `__`, a leading U+FEFF)", { "a.ts": ["export class C { readonly __n: number = 1", "  readonly \"\\uFEFFk\": number = 2 }"], "b.ts": [IMPORT, "declare module \"./a.ts\" { interface C {} }", "export const read = (c: C): number => c.__n"] }, ["a.ts#C extracted", "a.ts#C.constructor extracted", "b.ts#read extracted"]],
    ["merged with an interface of its own file too: its record is that of the whole type", { "a.ts": [...CLASS, "export interface C { readonly z?: number }"], "b.ts": [IMPORT, INNER, ELEMENT] }, ["a.ts#C extracted", "a.ts#C.constructor refused TSL-E121", "a.ts#C.get extracted", "b.ts#element refused TSL-E107"]],
  ])("%s", async (_, files, expected) => {
    const e = await project(files)
    expect(rows(e)).toEqual(expected)
    expect(added(e)).toEqual([])
  })
})
