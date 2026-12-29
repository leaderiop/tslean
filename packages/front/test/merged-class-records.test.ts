import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import type { Extraction } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/** T-P6-106: a class merged with an interface of its name has the interface's record. When the type mapper refuses that
 * record, the class is refused with its code and each member `TSL-E217`, and the rest of the project keeps its outcomes. */

const scratch: string[] = []
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})

function project(files: Readonly<Record<string, readonly string[]>>): Promise<Extraction> {
  const dir = mkdtempSync(join(tmpdir(), "tsl-merged-class-"))
  scratch.push(dir)
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "ES2022", lib: ["es2022"], strict: true, module: "ESNext", moduleResolution: "bundler", noEmit: true, allowImportingTsExtensions: true, types: [] }, include: ["src"] }))
  mkdirSync(join(dir, "src"))
  for (const [name, lines] of Object.entries(files)) writeFileSync(join(dir, "src", name), [...lines, ""].join("\n"))
  return extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
}

/** `<module>#<name> <status> <codes>` of every row but the re-exports, sorted. */
const rows = (e: Extraction): readonly string[] =>
  e.outcomes.filter((o) => o.status !== "reexport").map((o) => [o.decl.slice("t:src/".length), o.status, ...o.codes].join(" ")).sort()
const functionsOf = (e: Extraction): readonly string[] => e.program.modules.flatMap((m) => m.functions.map((f) => f.name)).sort()
/** `<file>:<line> <member>` of each `TSL-E217` that names the record of `C`, in program order. */
const membersRefused = (e: Extraction, code: string): readonly string[] =>
  e.program.diagnostics.flatMap((d) => {
    const member = /: (\S+) uses t:src\/a\.ts#C, and it is refused \((\S+)\)$/.exec(d.message)
    return d.code === "TSL-E217" && member?.[2] === code ? [`${d.span.file}:${d.span.line} ${member[1]}`] : []
  })

const OK = "export function ok(x: number): number { return x }"
const FIELD = ["export class C { readonly n: number", "  constructor(n: number) { this.n = n } }"]
const REFUSED_INTERFACE = "export interface C { readonly z: symbol }"

describe("a merged class whose record was refused is refused with its members (T-P6-106)", () => {
  it.each<readonly [string, readonly string[], string, readonly string[], readonly string[]]>([
    ["a field and a constructor", [...FIELD, REFUSED_INTERFACE], "TSL-E102", ["C.constructor"], ["src/a.ts:2 C.constructor"]],
    ["the interface first", [REFUSED_INTERFACE, ...FIELD], "TSL-E102", ["C.constructor"], ["src/a.ts:3 C.constructor"]],
    ["a method the interface overloads", ["export class C { m(x: number): number { return x } }", "export interface C { m(x: number): 1 | 2 }"], "TSL-E230", ["C.constructor", "C.m"], ["src/a.ts:1 C.m", "src/a.ts:1 C.constructor"]],
    [
      "methods that read a field, call each other, return and copy `this`, or build the class",
      [
        "export class C { readonly n: number",
        "  constructor(n: number) { this.n = n }",
        "  get(): number { return this.n }",
        "  twice(): number { return this.get() + this.n }",
        "  self(): C { return this }",
        "  copy(): { readonly n: number } { return { ...this } }",
        "  next(): C { return new C(this.n + 1) } }",
        REFUSED_INTERFACE,
      ],
      "TSL-E102",
      ["C.constructor", "C.copy", "C.get", "C.next", "C.self", "C.twice"],
      ["src/a.ts:3 C.get", "src/a.ts:4 C.twice", "src/a.ts:5 C.self", "src/a.ts:6 C.copy", "src/a.ts:7 C.next", "src/a.ts:2 C.constructor"],
    ],
    ["no field", ["export class C { m(x: number): number { return x } }", REFUSED_INTERFACE], "TSL-E102", ["C.constructor", "C.m"], ["src/a.ts:1 C.m", "src/a.ts:1 C.constructor"]],
    ["a get accessor and a static method", ["export class C {", "  get one(): number { return 1 }", "  static s(x: number): number { return x } }", REFUSED_INTERFACE], "TSL-E310", ["C.constructor", "C.one", "C.s"], ["src/a.ts:2 C.one", "src/a.ts:3 C.s", "src/a.ts:1 C.constructor"]],
    ["a static method, neither declaration exported", ["class C { static s(x: number): number { return x } }", "interface C { readonly z: symbol }"], "TSL-E102", ["C.constructor", "C.s"], ["src/a.ts:1 C.s", "src/a.ts:1 C.constructor"]],
    ["a static method, the interface first", [REFUSED_INTERFACE, "export class C { static s(x: number): number { return x } }"], "TSL-E102", ["C.constructor", "C.s"], ["src/a.ts:2 C.s", "src/a.ts:2 C.constructor"]],
    ["an overloaded method, once, at its first signature", ["export class C {", "  m(x: number): number", "  m(x: string): number", "  m(x: unknown): number { return 1 } }", REFUSED_INTERFACE], "TSL-E230", ["C.constructor", "C.m"], ["src/a.ts:2 C.m", "src/a.ts:1 C.constructor"]],
    ["no constructor function: a field without an initialiser", ["export class C { readonly n?: number", "  m(): number { return 1 } }", REFUSED_INTERFACE], "TSL-E102", ["C.m"], ["src/a.ts:2 C.m"]],
    ["an interface whose dependency is refused", [...FIELD, "interface B { readonly z: symbol }", "export interface C { readonly b: B }"], "TSL-E102", ["C.constructor"], ["src/a.ts:2 C.constructor"]],
    ["a callable interface", [...FIELD, "export interface C { (x: number): number }"], "TSL-E230", ["C.constructor"], ["src/a.ts:2 C.constructor"]],
    ["an interface that recurses through a map", [...FIELD, "export interface C { readonly m: ReadonlyMap<string, C> }"], "TSL-E109", ["C.constructor"], ["src/a.ts:2 C.constructor"]],
  ])("%s", async (_, source, code, members, located) => {
    const e = await project({ "a.ts": [...source, OK] })
    expect(rows(e).filter((row) => !row.startsWith("a.ts#B "))).toEqual([`a.ts#C refused ${code}`, ...members.map((m) => `a.ts#${m} refused TSL-E217`), "a.ts#ok extracted"].sort())
    expect(membersRefused(e, code)).toEqual(located)
    expect(functionsOf(e)).toEqual(["ok"])
  })

  it("its users are refused, in its module and in another one, and the other declarations stand", async () => {
    const users = ["export function s(): number { return C.s(1) }", "export function read(c: C): number { return c.n }", "export function build(): number { return [new C(1)].length }", OK]
    const e = await project({
      "a.ts": ["export class C { readonly n: number", "  constructor(n: number) { this.n = n }", "  static s(x: number): number { return x } }", REFUSED_INTERFACE, ...users],
      "b.ts": ["import { C } from \"./a.ts\"", ...users],
    })
    expect(rows(e)).toEqual([
      "a.ts#C refused TSL-E102",
      "a.ts#C.constructor refused TSL-E217",
      "a.ts#C.s refused TSL-E217",
      "a.ts#build refused TSL-E205",
      "a.ts#ok extracted",
      "a.ts#read refused TSL-E102",
      "a.ts#s refused TSL-E217",
      "b.ts#build refused TSL-E205",
      "b.ts#ok extracted",
      "b.ts#read refused TSL-E107",
      "b.ts#s refused TSL-E217",
    ])
    expect(functionsOf(e)).toEqual(["ok", "ok"])
  })

  it("a derived class: its inherited members are refused at the base's declarations, in the base's file, and the base stands", async () => {
    const e = await project({
      "base.ts": ["", "", "export class B { readonly n: number = 1", "  get(): number { return this.n } }"],
      "a.ts": ["import { B } from \"./base.ts\"", "export class C extends B {}", REFUSED_INTERFACE, OK],
    })
    expect(rows(e)).toEqual(["a.ts#C refused TSL-E102", "a.ts#C.constructor refused TSL-E217", "a.ts#C.get refused TSL-E217", "a.ts#ok extracted", "base.ts#B extracted", "base.ts#B.constructor extracted", "base.ts#B.get extracted"])
    expect(membersRefused(e, "TSL-E102")).toEqual(["src/base.ts:4 C.get", "src/a.ts:2 C.constructor"])
  })
})

describe("a class that is not merged, or whose merged record maps, is lowered as before (T-P6-106)", () => {
  it("merged with an interface that maps: only the constructor is refused, for the method the record requires (T-P6-120)", async () => {
    const e = await project({ "a.ts": ["export class C { readonly n: number", "  constructor(n: number) { this.n = n }", "  get(): number { return this.n }", "  static s(x: number): number { return x } }", "export interface C { readonly n: number }", OK] })
    expect(rows(e)).toEqual(["a.ts#C extracted", "a.ts#C.constructor refused TSL-E121", "a.ts#C.get extracted", "a.ts#C.s extracted", "a.ts#ok extracted"])
    expect(functionsOf(e)).toEqual(["C.get", "C.s", "ok"])
  })

  it("not merged, its record refused for a field's type: each member keeps its own cause", async () => {
    const e = await project({ "a.ts": ["export class C { readonly v: unknown", "  constructor(v: unknown) { this.v = v }", "  static s(x: number): number { return x } }", "export interface D { readonly n: number }", OK] })
    expect(rows(e)).toEqual(["a.ts#C refused TSL-E101", "a.ts#C.constructor refused TSL-E101", "a.ts#C.s extracted", "a.ts#D typeOnly", "a.ts#ok extracted"])
  })

  it("a class without a name: its row is refused, for the record it cannot have (T-P6-130)", async () => {
    const e = await project({ "a.ts": ["export default class { static s(x: number): number { return x } }", OK] })
    expect(rows(e)).toEqual(["a.ts#<anonymous> refused TSL-E121", "a.ts#<anonymous>.constructor refused TSL-E217", "a.ts#<anonymous>.s extracted", "a.ts#ok extracted"])
  })
})
