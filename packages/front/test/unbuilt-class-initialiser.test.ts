import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import type { Extraction } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/** T-P6-150: an admitted class without a constructor function (a derived class, or one with a field nothing gives a value)
 * has no row that carries its field initialisers. A client may still construct it, so they are code the model does not run:
 * the module state they write is refused. */

const scratch: string[] = []
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})

function project(files: Readonly<Record<string, readonly string[]>>): Promise<Extraction> {
  const dir = mkdtempSync(join(tmpdir(), "tsl-unbuilt-class-"))
  scratch.push(dir)
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "ES2022", lib: ["es2022"], strict: true, module: "ESNext", moduleResolution: "bundler", noEmit: true, allowImportingTsExtensions: true, types: [] }, include: ["src"] }))
  mkdirSync(join(dir, "src"))
  for (const [name, lines] of Object.entries(files)) writeFileSync(join(dir, "src", name), [...lines, ""].join("\n"))
  return extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
}

/** `<module>#<name> <status> <codes>` of every row, sorted. */
const rows = (e: Extraction): readonly string[] => e.outcomes.map((o) => [o.decl.slice("t:src/".length), o.status, ...o.codes].join(" ")).sort()
/** The rows that are not `extracted`, without the module. */
const refused = async (source: readonly string[]): Promise<readonly string[]> =>
  rows(await project({ "a.ts": source })).filter((row) => !row.endsWith(" extracted")).map((row) => row.slice("a.ts#".length))

const K = "export const K: number[] = [1]"
const K2 = "export const K2: number[] = [1, 2]"
const R = "export const r = (): number => K.length"
const R2 = "export const r2 = (): number => K2.length"
const STATIC = "  static s(x: number): number { return x }"
/** A member that is extracted although the module-state scan counts its push (the array is bound to a `let`). */
const LOCAL_PUSH = "  static p(x: number): number { let a: number[] = []; a.push(x); return a.length }"
const BASE = "export class B { readonly v!: number }"
const BASE_PUT = "export class B { readonly v!: number; static put(a: number[]): number { return a.push(1) } }"
const KR = ["K refused TSL-E244", "r refused TSL-E217"]

describe("module state that a field initialiser of a class without a constructor function can write is refused (T-P6-150)", () => {
  it.each<readonly [string, readonly string[], readonly string[]]>([
    ["a field without a value", [K, "export class C { readonly v!: number; readonly n: number = K.push(1) }", R], KR],
    ["a derived class", [K, BASE, "export class C extends B { readonly n: number = K.push(1) }", R], KR],
    ["a field without a value; the static method stands", [K, "export class C { readonly v!: number; readonly n: number = K.push(1)", STATIC, "}", R], KR],
    ["a derived class; the static method stands", [K, BASE, "export class C extends B { readonly n: number = K.push(1)", STATIC, "}", R], KR],
    ["a static method whose name ends in constructor is no constructor function", [K, "export class C { readonly v!: number; readonly n: number = K.push(1)", "  static xconstructor(x: number): number { return x }", "}", R], KR],
    ["a class whose record is refused; the static method stands", [K, "export class C { readonly v!: unknown; readonly n: number = K.push(1)", STATIC, "}", R], ["C refused TSL-E101", ...KR]],
    ["not exported", [K, "class C { readonly v!: number; readonly n: number = K.push(1) }", R, "export const c = (x: C): number => x.n"], KR],
    ["state that only an extracted member names, and that no write reaches, stands", [K, K2, "export class C { readonly v!: number; readonly a: number = 2; readonly n: number = K.push(this.a)", "  static s(): number { return K2.length }", "}", R, R2], KR],
    ["a caller of the static method of a class that writes stands", [K, "export class C { readonly v!: number; readonly n: number = K.push(1)", STATIC, "}", "export const t = (): number => C.s(1)", R], KR],
  ])("%s", async (_, source, expected) => {
    expect(await refused(source)).toEqual(expected)
  })

  it("the message names the construction of the class, and the write is found through an import", async () => {
    const e = await project({ "a.ts": [K, R], "b.ts": ["import { K } from \"./a.ts\"", "export class C { readonly v!: number; readonly n: number = K.push(1) }"] })
    expect(rows(e)).toEqual(["a.ts#K refused TSL-E244", "a.ts#r refused TSL-E217", "b.ts#C extracted"])
    expect(e.program.diagnostics.filter((d) => d.code === "TSL-E244").map((d) => d.message)).toEqual([
      expect.stringContaining("the construction of the class C, which has no constructor function, (src/b.ts:2:1) can write"),
    ])
  })
})

describe("a construction that writes reaches what the instance gives it (T-P6-150)", () => {
  it.each<readonly [string, readonly string[], readonly string[]]>([
    ["a method", [K, "export class C { readonly v!: number; readonly n: number = this.shared().push(1)", "  shared(): number[] { return K }", "}", R], KR],
    ["a method, and a field after it", [K, "export class C { readonly v!: number; readonly a: number = 2; readonly n: number = this.shared().push(this.a)", "  shared(): number[] { return K }", "}", R], KR],
    ["a static method", [K, "export class C { readonly v!: number; readonly n: number = C.shared().push(1)", "  static shared(): number[] { return K }", "}", R], KR],
    ["a static method the class inherits, which writes its argument", [K, BASE_PUT, "export class C extends B { readonly n: number = C.put(K) }", R], KR],
    ["a static method of the base of the base, which writes its argument", [K, BASE_PUT, "export class M extends B {}", "export class C extends M { readonly n: number = C.put(K) }", R], KR],
    ["an inherited static method; the base has a constructor function", [K, BASE_PUT.replace("readonly v!: number", "readonly v: number = 1"), "export class C extends B { readonly n: number = C.put(K) }", R], KR],
    ["an inherited static method, called by a function the class is handed to", [K, BASE_PUT, "const w = (c: { put(a: number[]): number }): number => c.put(K)", "export class C extends B { readonly n: number = w(C) }", R], KR],
    ["an inherited static method, called by a callback the class is handed to", [K, BASE_PUT, "export class C extends B { readonly n: readonly number[] = [C].map((c) => c.put(K)) }", R], KR],
    ["a method, called by a function the instance is handed to", [K, "function w(b: { shared(): number[] }): number { return b.shared().push(1) }", "export class C { readonly v!: number; readonly n: number = w(this)", "  shared(): number[] { return K }", "}", R], KR],
    ["a method, called through an element access", [K, "export class C { readonly v!: number; readonly n: number = this[\"shared\"]().push(1)", "  shared(): number[] { return K }", "}", R], KR],
    ["a field of the base", [K, "export class B { readonly v!: number; readonly ks: number[] = K }", "export class C extends B { readonly n: number = this.ks.push(1) }", R], KR],
    ["a field of the base of the base", [K, "export class A { readonly v!: number; readonly ks: number[] = K }", "export class B extends A {}", "export class C extends B { readonly n: number = this.ks.push(1) }", R], KR],
    ["a method the constructor of the base calls and the class overrides", [K, "export class B { readonly n: number", "  constructor() { this.n = this.shared().push(1) }", "  shared(): number[] { return [] }", "}", "export class C extends B {", "  shared(): number[] { return K }", "}", R], KR],
    ["a method of the base the class overrides", [K, "export class B { readonly v!: number", "  shared(): number[] { return K }", "}", "export class C extends B { readonly n: number = super.shared().push(1)", "  shared(): number[] { return [] }", "}", R], KR],
    ["a refused method of the base the class overrides, which writes its argument", [K, "export class B { readonly v!: number", "  put(a: number[]): number { return a.push(1) }", "}", "export class C extends B { readonly n: number = super.put(K)", "  put(a: number[]): number { return a.length }", "}", R], KR],
    ["a method the overridden method of the base calls", [K, "export class B { readonly v!: number", "  m(): number[] { return this.shared() }", "  shared(): number[] { return [] }", "}", "export class C extends B { readonly n: number = super.m().push(1)", "  m(): number[] { return [] }", "  shared(): number[] { return K }", "}", R], KR],
    ["a method the base calls and the class overrides", [K, "export class B { readonly v!: number; readonly n: number = this.shared().push(1)", "  shared(): number[] { return [] }", "}", "export class C extends B {", "  shared(): number[] { return K }", "}", R], KR],
  ])("%s", async (_, source, expected) => {
    expect(await refused(source)).toEqual(expect.arrayContaining([...expected]))
  })
})

describe("a class whose initialisers write nothing keeps its outcomes (T-P6-150)", () => {
  it.each<readonly [string, readonly string[], readonly string[]]>([
    ["it reads the state", [K, "export class C { readonly v!: number; readonly n: number = K.length", LOCAL_PUSH, "}", R], []],
    ["a derived class that reads a field of its base", [K, "export class B { readonly v!: number; readonly b: number = 1", LOCAL_PUSH, "}", "export class C extends B { readonly n: number = this.b + K.length", LOCAL_PUSH, "}", R], []],
    ["it calls a method of its own", [K, "export class C { readonly v!: number; readonly n: number = this.m() + K.length", "  m(): number { return 1 }", LOCAL_PUSH, "}", R], []],
    ["it calls a static method it inherits", [K, "export class B { readonly v!: number", STATIC, "}", "export class C extends B { readonly n: number = C.s(K.length)", LOCAL_PUSH, "}", R], []],
    ["it writes an array of its own", [K, "export class C { readonly v!: number; readonly n: number = [K.length].push(1) }", R], []],
    ["only its base writes: the state the class reads stands", [K, K2, "export class B { readonly v!: number; readonly n: number = K.push(1) }", "export class C extends B { readonly m: number = K2.length }", R, R2], KR],
    ["it reads state that other code writes: its static method, which does not, stands", [K, "K.push(1)", "export class C { readonly v!: number; readonly n: number = K.length", STATIC, "}", R], [...KR, "top-level@2 refused TSL-E242"]],
  ])("%s", async (_, source, expected) => {
    expect(await refused(source)).toEqual(expected)
  })

  it("a class with a constructor function is judged by the row of that function, as before", async () => {
    expect(await refused([K, "export class C { readonly n: number = K.push(1)", STATIC, "}", R])).toEqual(["C.constructor refused TSL-E313", "C.s refused TSL-E244", ...KR])
    expect(await refused([K, "export class C { readonly n: number = K.length", STATIC, "}", R])).toEqual([])
    // Its body is modelled: the push to an array of its own does not make the state it reads module state.
    expect(await refused([K, "export class C { readonly n: number", "  constructor(v: number) { let a: number[] = []; a.push(v); this.n = a.length + K.length }", "}", R])).toEqual([])
    // State that other code writes: the constructor function reads it, so it is refused too.
    expect(await refused([K, "K.push(1)", "export class C { readonly n: number = K.length }", R])).toEqual(["C.constructor refused TSL-E217", ...KR, "top-level@2 refused TSL-E242"])
  })
})
