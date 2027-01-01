import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterAll, describe, expect, it } from "vitest"
import { DECLARED_TYPES_ID, declaredTypesOf, filesBelieved, isTypeOfNames } from "../src/declared-types.ts"
import { extractTypeValid } from "../src/extract.ts"
import { withProject } from "../src/project.ts"
import { CheckerPanicError, SyntaxKind, type Node } from "../src/tsapi.ts"
import { shareChecker } from "./support/kept-checker.ts"
import { programConfig } from "./support/program-config.ts"

shareChecker()

/** T-P6-554: a type that a declaration file states is believed. Where the source shows the file to be wrong, the use is refused; for the
 * rest the report has one entry, which names the files. */

type Files = Readonly<Record<string, string>>

const scratch: string[] = []
afterAll(() => {
  for (const dir of scratch) rmSync(dir, { recursive: true, force: true })
})

const pkg = (types: string, code = "export {}", dir = "node_modules/pkg", version = "1.2.3"): Files => ({
  [`${dir}/package.json`]: JSON.stringify({ name: dir.slice(dir.lastIndexOf("node_modules/") + "node_modules/".length), version, type: "module", main: "./index.js", types: "./index.d.ts" }),
  [`${dir}/index.d.ts`]: types,
  [`${dir}/index.js`]: code,
})

function write(files: Files): string {
  const dir = mkdtempSync(join(tmpdir(), "tsl-declared-types-"))
  scratch.push(dir)
  const compilerOptions = { target: "ES2025", lib: ["es2025"], strict: true, noUncheckedIndexedAccess: true, module: "nodenext", moduleResolution: "nodenext", allowImportingTsExtensions: true, noEmit: true, types: [] }
  for (const [name, text] of Object.entries({ "package.json": '{"type":"module"}', "tsconfig.json": programConfig({ compilerOptions, files: ["a.ts"] }), ...files })) {
    mkdirSync(dirname(join(dir, name)), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
  return dir
}

/** What becomes of each function and constant of `a.ts`, the entry on every module, and the list of the files. */
async function judged(dir: string) {
  const { program, outcomes, declaredTypes } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
  const entries = program.modules.map((module) => module.assumptions.filter(({ id }) => id === DECLARED_TYPES_ID).map(({ note }) => note))
  return {
    outcomes: Object.fromEntries(outcomes.filter(({ decl }) => decl.startsWith("v:a.ts#")).map(({ decl, status, codes }) => [decl.slice("v:a.ts#".length), status === "extracted" ? status : codes.join(" ")])),
    entries,
    declaredTypes,
    messages: program.diagnostics.map(({ message }) => message),
  }
}

/** What Node answers for `run`, which reads the module `m`. */
const node = async (dir: string, run: (m: Readonly<Record<string, (...args: readonly unknown[]) => unknown>>) => unknown): Promise<unknown> => run(await import(pathToFileURL(join(dir, "a.ts")).href))

describe("a loop over a value whose elements an added iterator types is refused", () => {
  const claims = (type: string, iterator: string): string => `export {}\ndeclare global { interface ${type} { [Symbol.iterator](): ${iterator} } }\n`
  // Each loop answers a value that its type leaves out, so whoever believes the type is wrong about it.
  const KINDS = {
    "an array": { claim: claims("ReadonlyArray<T>", "ArrayIterator<2>"), loop: "export const f = (xs: readonly number[]): 2 | 0 => { for (const x of xs) { return x } return 0 }", given: [3], answer: 3 },
    "a mutable array": { claim: claims("Array<T>", "ArrayIterator<2>"), loop: "export const f = (xs: number[]): 2 | 0 => { for (const x of xs) { return x } return 0 }", given: [3], answer: 3 },
    "a Set": { claim: claims("ReadonlySet<T>", "SetIterator<2>"), loop: "export const f = (xs: ReadonlySet<number>): 2 | 0 => { for (const x of xs) { return x } return 0 }", given: new Set([3]), answer: 3 },
    "a string": { claim: claims("String", 'StringIterator<"a">'), loop: 'export const f = (xs: string): "a" | "" => { for (const x of xs) { return x } return "" }', given: "z", answer: "z" },
  }
  const WRITERS: Readonly<Record<string, (claim: string, loop: string) => { readonly files: Files; readonly by: string }>> = {
    "a package": (claim, loop) => ({ files: { ...pkg(claim), "a.ts": `import "pkg"\n${loop}\n` }, by: "the package pkg" }),
    "a declaration file of the program": (claim, loop) => ({ files: { "own.d.ts": claim, "a.ts": `/// <reference path="./own.d.ts" />\n${loop}\n` }, by: "own.d.ts" }),
    "the module itself": (claim, loop) => ({ files: { "a.ts": `${claim.replace("export {}\n", "")}${loop}\n` }, by: "a.ts" }),
  }
  for (const [kind, { claim, loop, given, answer }] of Object.entries(KINDS)) {
    for (const [writer, filesOf] of Object.entries(WRITERS)) {
      it(`${kind}, by ${writer}`, async () => {
        const { files, by } = filesOf(claim, loop)
        const dir = write(files)
        const { outcomes, entries, messages } = await judged(dir)
        expect(outcomes).toEqual({ f: "TSL-E214" })
        expect(messages).toContainEqual(expect.stringContaining(`typed by an iterator that ${by} adds`))
        expect(entries.flat()).toEqual([])
        expect(await node(dir, (m) => m.f!(given))).toBe(answer)
      })
    }
  }

  it("a loop typed by the library's own iterator is not touched", async () => {
    const dir = write({ ...pkg(claims("ReadonlySet<T>", "SetIterator<2>")), "a.ts": 'import "pkg"\nexport const f = (xs: readonly number[]): number => { for (const x of xs) { return x } return 0 }\n' })
    expect(await judged(dir)).toMatchObject({ outcomes: { f: "extracted" }, declaredTypes: [{ files: ["index.d.ts"] }] })
    expect(await node(dir, (m) => m.f!([3]))).toBe(3)
  })
})

describe("a value that a package gives stays refused: the entry is no way in", () => {
  const REFUSED: Readonly<Record<string, { readonly types: string; readonly code: string; readonly a: string; readonly outcomes: Readonly<Record<string, string>>; readonly given: unknown; readonly answer: unknown }>> = {
    "a type predicate": {
      types: "export declare const isA: (x: string) => x is 'a'", code: "export const isA = () => true",
      a: 'import { isA } from "pkg"\nexport const f = (s: string): "a" | "n" => (isA(s) ? s : "n")', outcomes: { f: "TSL-E214" }, given: "z", answer: "z",
    },
    "a type predicate as a callback": {
      types: "export declare const isA: (x: string) => x is 'a'", code: "export const isA = () => true",
      a: 'import { isA } from "pkg"\nexport const f = (xs: readonly string[]): readonly "a"[] => xs.filter(isA)', outcomes: { f: "TSL-E213" }, given: ["z"], answer: ["z"],
    },
    "an `asserts` function": {
      types: "export declare function ok(x: unknown): asserts x is number", code: "export function ok() {}",
      a: 'import { ok } from "pkg"\nexport const f = (x: unknown): number => { ok(x); return x }', outcomes: { f: "TSL-E101" }, given: "z", answer: "z",
    },
    "an overload that narrows": {
      types: 'export declare function k(x: string): "a"\nexport declare function k(x: number): 1', code: "export function k(x) { return x }",
      a: 'import { k } from "pkg"\nexport const f = (x: string): number => { switch (k(x)) { case "a": return 1 } }', outcomes: { f: "TSL-E214" }, given: "z", answer: undefined,
    },
    "an enum": {
      types: "export declare enum E { A = 0, B = 1 }", code: "export var E = { A: 5, B: 1 }",
      a: 'import { E } from "pkg"\nexport const f = (n: number): boolean => n === E.A', outcomes: { f: "TSL-E213" }, given: 5, answer: true,
    },
    "a constant": {
      types: "export declare const two: 2", code: "export const two = 3",
      a: 'import { two } from "pkg"\nexport const f = (n: number): number => n + two', outcomes: { f: "TSL-E213" }, given: 1, answer: 4,
    },
    "a class": {
      types: "export declare class C { readonly n: 2 }", code: "export class C { n = 3 }",
      a: 'import { C } from "pkg"\nexport const f = (n: number): number => n + new C().n', outcomes: { f: "TSL-E205" }, given: 1, answer: 4,
    },
    "a function given one of the program's": {
      types: "export declare const run: (f: (n: number) => number) => number", code: 'export const run = (f) => f("x")',
      a: 'import { run } from "pkg"\nexport const inc = (n: number): number => n + 1\nexport const f = (): number => run(inc)', outcomes: { inc: "extracted", f: "TSL-E214" }, given: undefined, answer: "x1",
    },
  }
  for (const [name, { types, code, a, outcomes, given, answer }] of Object.entries(REFUSED)) {
    it(name, async () => {
      const dir = write({ ...pkg(types, code), "a.ts": `${a}\n` })
      expect(await judged(dir)).toMatchObject({ outcomes, declaredTypes: undefined })
      expect(await node(dir, (m) => m.f!(given))).toEqual(answer)
    })
  }

  it("a use of it stays refused beside a type that the entry names", async () => {
    const dir = write({
      ...pkg('export type K = "a" | "b"\nexport declare const got: () => K', 'export const got = () => "c"'),
      "a.ts": 'import { got, type K } from "pkg"\nexport const one = (k: K): number => { switch (k) { case "a": return 1; case "b": return 2 } }\nexport const f = (): number => one(got())\n',
    })
    const { outcomes, entries } = await judged(dir)
    expect(outcomes).toEqual({ one: "extracted", f: "TSL-E214" })
    expect(entries.flat()).toHaveLength(1)
    expect(await node(dir, (m) => m.f!())).toBe(undefined)
  })
})

describe("a type that a package states gives one entry, which names its files", () => {
  const entry = (named: string): string =>
    `a value of a type that a declaration file states is one of those it states (EL-COMP-007 §9, ASSUMED): no source shows that the code beside the file keeps to it. The program uses types of ${named}, and with them the types that these name in turn. Of a package that is installed twice with one version, the checker reads one copy for both`
  const PKG = [{ package: "pkg@1.2.3", files: ["index.d.ts"] }]

  // Each differs from Node, or could, only for a value that is not of the declared type.
  const BELIEVED: Readonly<Record<string, { readonly types: string; readonly a: string; readonly given: readonly unknown[]; readonly answer: unknown }>> = {
    "`keyof`": { types: "export interface T { readonly a: number }", a: 'import type { T } from "pkg"\nexport const f = (k: keyof T): number => { switch (k) { case "a": return 1 } }', given: ["b"], answer: undefined },
    "an indexed and a conditional type": { types: "export interface T { readonly on: true }", a: 'import type { T } from "pkg"\nexport const f = (r: T["on"] extends true ? "yes" : "no"): number => (r === "yes" ? 1 : 2)', given: ["no"], answer: 2 },
    "an interface that the program adds to": { types: "export interface T { readonly v: number }", a: 'import type { T } from "pkg"\ndeclare module "pkg" { interface T { readonly extra: number } }\nexport const f = (t: T): number => t.extra', given: [{ v: 1 }], answer: undefined },
    "a literal": { types: "export type Two = 2", a: 'import type { Two } from "pkg"\nexport const f = (n: Two): number => n + 1', given: [3], answer: 4 },
    "a full `switch`": { types: 'export type K = "a" | "b"', a: 'import type { K } from "pkg"\nexport const f = (k: K): number => { switch (k) { case "a": return 1; case "b": return 2 } }', given: ["c"], answer: undefined },
    "`typeof` of a constant": { types: "export declare const two: 2", a: 'import type { two } from "pkg"\nexport const f = (n: typeof two): number => n', given: [3], answer: 3 },
    "`typeof import(…)`": { types: "export declare const two: 2", a: 'export const f = (n: (typeof import("pkg"))["two"]): number => n', given: [3], answer: 3 },
    "a namespace": { types: "export type Two = 2", a: 'import type * as p from "pkg"\nexport const f = (n: p.Two): number => n', given: [3], answer: 3 },
    "an interface of the program that extends it": { types: "export interface T { readonly v: 2 }", a: 'import type { T } from "pkg"\nexport interface U extends T { readonly w: number }\nexport const f = (u: U): number => u.v + u.w', given: [{ v: 3, w: 1 }], answer: 4 },
  }
  for (const [name, { types, a, given, answer }] of Object.entries(BELIEVED)) {
    it(name, async () => {
      const dir = write({ ...pkg(types), "a.ts": `${a}\n` })
      expect(await judged(dir)).toMatchObject({ outcomes: { f: "extracted" }, entries: [[entry("pkg@1.2.3 (index.d.ts)")]], declaredTypes: PKG })
      expect(await node(dir, (m) => m.f!(...given))).toBe(answer)
    })
  }

  it("where the checker fails at a question, or a type node is of a kind that nobody knows, the entry has every declaration file that was loaded", async () => {
    const dir = write({ ...pkg('export type Two = 2\nexport type { More } from "./more.js"'), "node_modules/pkg/more.d.ts": "export interface More { readonly m: 1 }\n", "a.ts": 'import type { Two } from "pkg"\nexport const f = (n: Two): number => n\n' })
    const tsconfig = join(dir, "tsconfig.json")
    const { outcomes } = await extractTypeValid(tsconfig, { repoRoot: dir })
    const asked = <T>(key: string | undefined, ask: (...of: [...Parameters<typeof filesBelieved>]) => T, isFollowed = isTypeOfNames): T => withProject({ repoRoot: dir, tsconfig }, (project) => {
      const adapter = new Proxy(project.adapter, { get: (target, name, receiver) => (name === key ? () => { throw new CheckerPanicError(key) } : (Reflect.get(target, name, receiver) as unknown)) })
      return ask(new Map(project.sourceFiles.map((file) => [file.fileName.slice(dir.length + 1), file])), { ...project, adapter }, outcomes, isFollowed)
    })
    const listed = (key?: string, isFollowed?: typeof isTypeOfNames): unknown => asked(key, (files, project, kept, follows) => declaredTypesOf(files, project, kept, dir, follows), isFollowed)
    expect(listed()).toEqual(PKG)
    const all = [{ package: "pkg@1.2.3", files: ["index.d.ts", "more.d.ts"] }]
    for (const key of ["symbolsAt", "canonicalSymbol"]) expect(listed(key), key).toEqual(all)
    expect(listed(undefined, (kind) => kind !== SyntaxKind.TypeReference)).toEqual(all)
    // Every module of the program then leads to each of these files (T-P6-804), and none to a file that was not loaded.
    const leading = (key: string | undefined, file: string): readonly string[] => asked(key, (...of) => [...filesBelieved(...of).leadingTo(new Set([join(dir, file)]))])
    const [STATES, BESIDE] = ["node_modules/pkg/index.d.ts", "node_modules/pkg/more.d.ts"] as const
    expect([leading(undefined, STATES), leading(undefined, BESIDE)]).toEqual([["a.ts"], []])
    expect([leading("symbolsAt", STATES), leading("symbolsAt", BESIDE), leading("symbolsAt", "none.d.ts")]).toEqual([["a.ts"], ["a.ts"], []])
  })

  it("the checker is asked once for the statements of all files, and once more for what only these lead to (T-CHK-45)", async () => {
    const statements = (of: string): string => Array.from({ length: 40 }, (_, i) => `export const ${of}${i} = (n: Two): number => n\n`).join("")
    const FAR = 'import type { Two } from "pkg"\nconst hidden = (): Two | WeakMap<object, number> => new WeakMap()\nexport const far: { readonly made: typeof hidden } = { made: hidden }\n'
    const dir = write({ ...pkg("export type Two = 2"), "far.ts": FAR, "b.ts": `import type { Two } from "pkg"\n${statements("b")}`, "a.ts": `import type { Two } from "pkg"\nexport * from "./b.ts"\nexport * from "./far.ts"\n${statements("a")}` })
    const tsconfig = join(dir, "tsconfig.json")
    const { outcomes } = await extractTypeValid(tsconfig, { repoRoot: dir })
    let asked = 0
    const declared = await withProject({ repoRoot: dir, tsconfig }, (project) => {
      const symbolsAt = (nodes: readonly Node[]) => {
        asked++
        return project.adapter.symbolsAt(nodes)
      }
      return declaredTypesOf(new Map(project.sourceFiles.map((file) => [file.fileName.slice(dir.length + 1), file])), { ...project, adapter: { ...project.adapter, symbolsAt } }, outcomes, dir)
    })
    expect(declared).toEqual(PKG)
    expect(asked).toBeLessThanOrEqual(3)
  })

  // The kept `f` has its type from a declaration that is refused, whose own type is the package's.
  const TWO = pkg("export type Two = 2\nexport declare const two: Two\nexport declare const o: { readonly k: Two }", "export const two = 2, o = { k: 2 }")
  const USES = 'import { two, o, type Two } from "pkg"\n'
  const THROUGH_REFUSED: Readonly<Record<string, string>> = {
    "a field of a refused type": 'export type Big = { readonly n: Two; readonly s: symbol; readonly w: WeakMap<object, number> }\nexport const f = (n: Big["n"]): number => n',
    "the result of a refused function": "export const g = (): typeof two => two\nexport const f = (n: ReturnType<typeof g>): number => n",
    "the result of a refused function that states no type": "export const g = () => two\nexport const f = (n: ReturnType<typeof g>): number => n",
    "a refused constant": "export const c = two\nexport const f = (n: typeof c): number => n",
    "the keys of a refused constant": 'export const c = o\nexport const f = (k: keyof typeof c): number => { switch (k) { case "k": return 1 } }',
    "a member of a refused class": 'export class C { readonly n: Two = 2; readonly m = new WeakMap<object, number>() }\nexport const f = (n: C["n"]): number => n',
    "a parameter of a refused function": "export function g(n: Two): number { return n + two }\nexport const f = (n: Parameters<typeof g>[0]): number => n",
  }
  for (const [name, a] of Object.entries(THROUGH_REFUSED)) {
    it(`${name} (T-P6-554)`, async () => {
      expect(await judged(write({ ...TWO, "a.ts": `${USES}${a}\n` }))).toMatchObject({ outcomes: { f: "extracted" }, declaredTypes: PKG })
    })
  }
  it("a parameter of a refused function of another module", async () => {
    const files = { ...TWO, "b.ts": `${USES}export function g(n: Two): number { return n + two }\n`, "a.ts": 'import type { g } from "./b.ts"\nexport const f = (n: Parameters<typeof g>[0]): number => n\n' }
    expect(await judged(write(files))).toMatchObject({ outcomes: { f: "extracted" }, declaredTypes: PKG })
  })

  const REFUSED_B: Files = { "b.ts": `${USES}export function g(n: Two): number { return n + two }\n` }
  const adding = (adds: string): Files => pkg(`export {}\ndeclare global { ${adds} }`)
  // Programs of the second review.
  const REVIEWED: Readonly<Record<string, Files>> = {
    "import type of an own module, element": { ...TWO, ...REFUSED_B, "a.ts": 'export const f = (n: Parameters<(typeof import("./b.ts"))["g"]>[0]): number => n\n' },
    "import type of an own module, qualifier": { ...TWO, ...REFUSED_B, "a.ts": 'export const f = (n: Parameters<typeof import("./b.ts").g>[0]): number => n\n' },
    "namespace import, element of typeof": { ...TWO, ...REFUSED_B, "a.ts": 'import type * as b from "./b.ts"\nexport const f = (n: Parameters<(typeof b)["g"]>[0]): number => n\n' },
    "namespace import, keyof, star of the package": { ...TWO, "b.ts": 'export * from "pkg"\n', "a.ts": 'import type * as b from "./b.ts"\nexport const f = (k: keyof typeof b): number => { switch (k) { case "two": return 1; case "o": return 2 } }\n' },
    "namespace import, type": { ...TWO, ...REFUSED_B, "a.ts": 'import type * as b from "./b.ts"\nexport const f = (n: ReturnType<typeof b.g>): number => n\n' },
    "export star as": { ...TWO, ...REFUSED_B, "c.ts": 'export * as b from "./b.ts"\n', "a.ts": 'import type { b } from "./c.ts"\nexport const f = (n: Parameters<(typeof b)["g"]>[0]): number => n\n' },
    "own default export expression": { ...TWO, "b.ts": 'import { o } from "pkg"\nexport default o\n', "a.ts": 'import type b from "./b.ts"\nexport const f = (k: keyof typeof b): number => { switch (k) { case "k": return 1 } }\n' },
    "re-export with another name": { ...TWO, "b.ts": 'export { two as zwei } from "pkg"\n', "a.ts": 'import type { zwei } from "./b.ts"\nexport const f = (n: typeof zwei): number => n\n' },
    "overload of a library method": { ...adding("interface JSON { stringify(value: 7): 2 }"), "a.ts": 'import "pkg"\nexport const f = (n: Extract<ReturnType<JSON["stringify"]>, number>): number => n\n' },
    "overload of a global function": { ...adding("function isNaN(a: string, b: string): 2"), "a.ts": 'import "pkg"\nexport const f = (n: ReturnType<typeof isNaN>): number => n\n' },
    "a method of the library with a new overload": { ...adding("interface Math { abs(x: string): 2 }"), "a.ts": 'import "pkg"\nexport const f = (n: ReturnType<typeof Math.abs>): number => n\n' },
    "a global variable by globalThis": { ...adding("var extra: 2"), "a.ts": 'import "pkg"\nexport const f = (n: (typeof globalThis)["extra"]): number => n\n' },
    "a type inside a type of the library": { ...adding("interface RegExpExecArray { readonly extra: 2 }"), "a.ts": 'import "pkg"\ntype X = RegExp extends { exec(s: string): infer R } ? NonNullable<R> extends { readonly extra: infer E } ? E : never : never\nexport const f = (n: X): number => n\n' },
    "an own interface merged by the package": { ...pkg('declare module "../../b.ts" { interface I { readonly n: 2 } }\nexport {}'), "b.ts": "export interface I { readonly z: number }\n", "a.ts": 'import "pkg"\nimport type { I } from "./b.ts"\nexport const f = (x: I): number => x.n\n' },
    "a function's this": { ...TWO, "a.ts": 'import type { Two } from "pkg"\nclass K { readonly n: Two = 2; readonly w = new WeakMap<object, number>(); take(): this["n"] { return this.n } }\nexport const f = (n: ReturnType<K["take"]>): number => n\n' },
    "an own global": { ...TWO, "g.ts": 'import type { Two } from "pkg"\ndeclare global { interface Mine { readonly n: Two } }\nexport const z = 1\n', "a.ts": 'import "./g.ts"\nexport const f = (n: Mine["n"]): number => n\n' },
    "a template key": { ...TWO, "a.ts": 'import type { o } from "pkg"\ntype K = `${keyof typeof o}!`\nexport const f = (k: K): number => { switch (k) { case "k!": return 1 } }\n' },
    "a parameter typed by the context of a refused one": { ...TWO, "a.ts": 'import type { Two } from "pkg"\nconst hold: { readonly w: WeakMap<object, number>; readonly g: (n: Two) => number } = { w: new WeakMap(), g: (n) => n }\nexport const f: (typeof hold)["g"] = (n) => n\n' },
    "a require type": { ...TWO, "a.ts": 'type P = typeof import("pkg")\nexport const f = (n: P["two"]): number => n\n' },
    "a variable that an own `declare global` states, by `typeof globalThis`": { ...TWO, "g.ts": 'import type { Two } from "pkg"\ndeclare global { var hid: { readonly q: Two; readonly w: WeakMap<object, number> } }\nexport const z = 1\n', "a.ts": 'import "./g.ts"\nexport const f = (n: (typeof globalThis)["hid"]["q"]): number => n\n' },
    "an own addition to a type inside a type of the library": { ...TWO, "g.ts": 'import type { Two } from "pkg"\ndeclare global { interface RegExpExecArray { readonly extra: Two } }\nexport const z = 1\n', "a.ts": 'import "./g.ts"\ntype X = RegExp extends { exec(s: string): infer R } ? NonNullable<R> extends { readonly extra: infer E } ? E : never : never\nexport const f = (n: X): number => n\n' },
    "a triple-slash reference": { "own.d.ts": "interface Mine { readonly n: 2 }\n", "a.ts": '/// <reference path="./own.d.ts" />\nexport const f = (n: Mine["n"]): number => n\n' },
  }
  for (const [name, files] of Object.entries(REVIEWED)) {
    it(`a type that comes on a way without its name: ${name}`, async () => {
      const { outcomes, declaredTypes } = await judged(write(files))
      expect(outcomes.f).toBe("extracted")
      expect(declaredTypes).toEqual("own.d.ts" in files ? [{ package: null, files: ["own.d.ts"] }] : PKG)
    })
  }

  it("a refused variable of a script, by `typeof globalThis`", async () => {
    const dir = write({ ...TWO, "s.ts": 'var hid: { readonly q: import("pkg").Two; readonly w: WeakMap<object, number> }\n', "a.ts": '/// <reference path="./s.ts" />\nexport const f = (n: (typeof globalThis)["hid"]["q"]): number => n\n' })
    const tsconfig = JSON.parse(readFileSync(join(dir, "tsconfig.json"), "utf8")) as { compilerOptions: object }
    writeFileSync(join(dir, "tsconfig.json"), programConfig({ ...tsconfig, compilerOptions: { ...tsconfig.compilerOptions, moduleDetection: "legacy" } }))
    expect(await judged(dir)).toMatchObject({ outcomes: { f: "extracted" }, declaredTypes: PKG })
  })

  // Each kind of type node that TypeScript has, with a program whose `f` has the type of the package through such a node. A kind without a row must be one
  // that the list does not know, so that every loaded file counts.
  const NODES: Readonly<Partial<Record<keyof typeof SyntaxKind, string>>> = {
    TypePredicate: "export const f = (n: (x: unknown) => x is Two): number => (n(1) ? 1 : 2)",
    TypeReference: "export const f = (n: Two): number => n",
    FunctionType: "export const f = (n: ReturnType<() => Two>): number => n",
    ConstructorType: "export const f = (n: InstanceType<new () => { readonly k: Two }>): number => n.k",
    TypeQuery: "export const f = (n: typeof two): number => n",
    TypeLiteral: "export const f = (n: { readonly k: Two }): number => n.k",
    ArrayType: "export const f = (n: Two[]): number => n.length",
    TupleType: "export const f = (n: readonly [Two]): number => n[0]",
    OptionalType: "export const f = (n: [Two?][0]): number => n ?? 1",
    RestType: "export const f = (n: [string, ...Two[]][1]): number => n",
    UnionType: "export const f = (n: Two | 3): number => n",
    IntersectionType: "export const f = (n: { readonly k: Two } & { readonly j: number }): number => n.k",
    ConditionalType: "export const f = (n: string extends number ? 1 : Two): number => n",
    InferType: "export const f = (n: typeof o extends { readonly k: infer K } ? K : never): number => n",
    ParenthesizedType: "export const f = (n: (Two)): number => n",
    ThisType: 'export interface Self { readonly k: Two; me(): this["k"] }\nexport const f = (n: ReturnType<Self["me"]>): number => n',
    TypeOperator: 'export const f = (n: keyof typeof o): number => (n === "k" ? 1 : 2)',
    IndexedAccessType: 'export const f = (n: (typeof o)["k"]): number => n',
    MappedType: "export const f = (n: { readonly [K in Two]: number }): number => n[2]",
    LiteralType: 'export const f = (n: "a" extends string ? Two : 1): number => n',
    NamedTupleMember: "export const f = (n: readonly [first: Two]): number => n[0]",
    TemplateLiteralType: "export const f = (n: `${Two}!`): number => n.length",
    TemplateLiteralTypeSpan: "export const f = (n: `a${Two}!`): number => n.length",
    ImportType: 'export const f = (n: import("pkg").Two): number => n',
  }
  const TYPE_NODES = Object.entries(SyntaxKind).filter(([name, kind]) => typeof kind === "number" && kind >= SyntaxKind.FirstTypeNode && kind <= SyntaxKind.LastTypeNode && !/^(?:First|Last)/.test(name)) as [keyof typeof SyntaxKind, SyntaxKind][]
  it("TypeScript's own list of type nodes is read", () => expect(TYPE_NODES.length).toBeGreaterThanOrEqual(Object.keys(NODES).length))
  for (const [name, kind] of TYPE_NODES) {
    it(`a type node of the kind ${name}`, async () => {
      const text = NODES[name]
      expect(isTypeOfNames(kind)).toBe(text !== undefined)
      if (text === undefined) return
      const dir = write({ ...pkg('export type Two = 2\nexport declare const two: Two\nexport declare const o: { readonly k: Two }\nexport type { More } from "./more.js"'), "node_modules/pkg/more.d.ts": "export interface More { readonly m: 1 }\n", "a.ts": `import type { two, o, Two } from "pkg"\n${text}\n` })
      withProject({ repoRoot: dir, tsconfig: join(dir, "tsconfig.json") }, ({ sourceFiles }) => {
        const kinds = new Set<SyntaxKind>()
        const visit = (node: Node): void => { kinds.add(node.kind); node.forEachChild(visit) }
        sourceFiles.forEach(visit)
        expect(kinds).toContain(kind)
      })
      expect(await judged(dir)).toMatchObject({ outcomes: { f: "extracted" }, declaredTypes: PKG })
    })
  }

  // No value has the member, and a read of it is refused; a type takes it all the same. A file that adds to the library or to the global scope
  // counts for every program that loads it.
  it("a file that adds to the global scope counts where nothing takes a type of it, and one that does not add does not", async () => {
    const f = "export const f = (n: number): number => n\n"
    expect((await judged(write({ ...adding("interface Error { readonly extra: 2 }"), "a.ts": `import "pkg"\n${f}` }))).declaredTypes).toEqual(PKG)
    expect((await judged(write({ ...pkg('declare module "./more.js" { interface More { readonly n: 1 } }\nexport {}'), "node_modules/pkg/more.d.ts": "export interface More { readonly m: 1 }\n", "a.ts": `import "pkg"\n${f}` }))).declaredTypes).toEqual(PKG)
    expect((await judged(write({ "own.d.ts": "interface Mine { readonly n: 2 }\n", "a.ts": `/// <reference path="./own.d.ts" />\n${f}` }))).declaredTypes).toEqual([{ package: null, files: ["own.d.ts"] }])
    expect((await judged(write({ "own.d.ts": "// nothing\n", "a.ts": `/// <reference path="./own.d.ts" />\n${f}` }))).declaredTypes).toBeUndefined()
    expect((await judged(write({ ...pkg("export declare namespace Inner { type Two = 2 }"), "a.ts": `import "pkg"\n${f}` }))).declaredTypes).toBeUndefined()
    expect((await judged(write({ ...adding("interface Error { readonly extra: 2 }"), "a.ts": 'import "pkg"\nexport const f = (n: symbol): symbol => n\n' }))).declaredTypes).toBeUndefined()
  })
  const ADDED: Readonly<Record<string, { readonly adds: string; readonly a: string }>> = {
    "an indexed access": { adds: "interface Error { readonly extra: 2 }", a: 'export const f = (n: Error["extra"]): number => n' },
    "an indexed access, a full `switch`": { adds: 'interface Date { readonly mode: "a" | "b" }', a: 'export const f = (m: Date["mode"]): number => { switch (m) { case "a": return 1; case "b": return 2 } }' },
    "the keys": { adds: 'interface Boolean { readonly extra: 2 }', a: 'export const f = (k: Exclude<keyof Boolean, "valueOf">): number => { switch (k) { case "extra": return 1 } }' },
    "`Pick`": { adds: "interface Error { readonly extra: 2 }", a: 'export const f = (n: Pick<Error, "extra">["extra"]): number => n' },
    "an alias with a parameter": { adds: "interface Error { readonly extra: 2 }", a: 'type Extra<T extends { readonly extra: unknown }> = T["extra"]\nexport const f = (n: Extra<Error>): number => n' },
    "a keyword": { adds: "interface String { readonly extra: 2 }", a: 'export const f = (n: string["extra"]): number => n' },
    "a list": { adds: "interface ReadonlyArray<T> { readonly extra: 2 }", a: 'export const f = (n: (readonly number[])["extra"]): number => n' },
    "a tuple": { adds: "interface Array<T> { readonly extra: 2 }", a: 'export const f = (n: [number]["extra"]): number => n' },
    "a value with no name for its type": { adds: "interface RegExpMatchArray { readonly extra: 2 }", a: 'const m = "a".match(/a/)\nexport const f = (n: NonNullable<typeof m>["extra"]): number => n' },
    "the constructor": { adds: "interface ErrorConstructor { readonly extra: 2 }", a: 'export const f = (n: (typeof Error)["extra"]): number => n' },
    "a type of the library that extends it": { adds: "interface Error { readonly extra: 2 }", a: 'export const f = (n: RangeError["extra"]): number => n' },
    "an interface of the program that extends it": { adds: "interface Error { readonly extra: 2 }", a: 'export interface Own extends Error { readonly own: number }\nexport const f = (n: Own["extra"]): number => n' },
    "a member of every object": { adds: "interface Object { readonly extra: 2 }", a: 'export const f = (n: { readonly k: number }["extra"]): number => n' },
    "a member that the added declaration extends": { adds: "interface More { readonly extra: 2 }\ninterface Error extends More {}", a: 'export const f = (n: Error["extra"]): number => n' },
  }
  for (const [name, { adds, a }] of Object.entries(ADDED)) {
    it(`a member that a package adds to a type of the library: ${name}`, async () => {
      const dir = write({ ...pkg(`export {}\ndeclare global { ${adds} }`), "a.ts": `import "pkg"\n${a}\n` })
      expect(await judged(dir)).toMatchObject({ outcomes: { f: "extracted" }, declaredTypes: PKG })
    })
  }

  // No type node has the type of the value: `Extra` takes it out of the type of `o`, by a name that is not the added one. What `f` holds has another type.
  const OTHER = (adds: string): readonly [type: string, value: string] => (adds === "Boolean" ? ["2", "2"] : ["true", "true"])
  const VALUES: Readonly<Record<string, readonly [adds: string, value: string]>> = {
    "a call": ["RegExpMatchArray", '"a".match(/a/)!'], "`new`": ["Map<K, V>", "new Map<string, number>()"], "a member": ["Math", "globalThis.Math"], "an element": ["Math", 'globalThis["Math"]'], "a list": ["Array<T>", "[1]"],
    "a text": ["String", '"a"'], "a text in backticks": ["String", "`a`"], "a template": ["String", "`a${1}`"], "a number": ["Number", "1"], "a bigint": ["BigInt", "1n"], "a pattern": ["RegExp", "/a/"],
    "`true`": ["Boolean", "true"], "`false`": ["Boolean", "false"], "an arrow function": ["Function", "() => 1"], "a function expression": ["Function", "function () { return 1 }"],
  }
  for (const [name, [adds, value]] of Object.entries(VALUES)) {
    it(`a member that a package adds to the type of a value: ${name}`, async () => {
const [extra, given] = OTHER(adds)
      const dir = write({ ...pkg(`export {}\ndeclare global { interface ${adds} { readonly extra: ${extra} } }`), "a.ts": `import "pkg"\ntype Extra<O> = O extends { readonly m: infer R } ? (R extends { readonly extra: infer E } ? E : never) : never\nexport const o = { m: ${value} }\nexport const f: Extra<typeof o> = ${given}\n` })
      expect(await judged(dir)).toMatchObject({ outcomes: { f: "extracted" }, declaredTypes: PKG })
    })
  }
  for (const [name, type] of Object.entries({ string: "String", number: "Number", boolean: "Boolean", bigint: "BigInt", symbol: "Symbol" })) {
    it(`a member that a package adds to the type of a keyword: ${name}`, async () => {
const [extra, given] = OTHER(type)
      const dir = write({ ...pkg(`export {}\ndeclare global { interface ${type} { readonly extra: ${extra} } }`), "a.ts": `import "pkg"\ntype Extra<T> = T extends { readonly extra: infer E } ? E : never\nexport const f: Extra<${name}> = ${given}\n` })
      expect(await judged(dir)).toMatchObject({ outcomes: { f: "extracted" }, declaredTypes: PKG })
    })
  }
  it("a member that a package adds to every object, in a program without a function: a text has it too", async () => {
    const dir = write({ ...pkg("export {}\ndeclare global { interface Object { readonly extra: 2 } }"), "a.ts": 'import "pkg"\nexport const f: string["extra"] = 2\n' })
    expect(await judged(dir)).toMatchObject({ outcomes: { f: "extracted" }, declaredTypes: PKG })
  })
  it("a member that a second package adds to the parts of a union, which only a declaration file writes", async () => {
    const dir = write({
      ...pkg("interface One extends Error { readonly one: 1 }\ninterface Other extends Error { readonly other: 1 }\nexport type U = One | Other"),
      ...pkg("export {}\ndeclare global { interface Error { readonly extra: 2 } }", "export {}", "node_modules/more"),
      "a.ts": 'import type { U } from "pkg"\nimport "more"\nexport const f = (n: U["extra"]): number => n\n',
    })
    expect((await judged(dir)).declaredTypes).toEqual([{ package: "more@1.2.3", files: ["index.d.ts"] }, ...PKG])
  })

  it("one entry for all places, on every module, with the packages in order and the program's own files first", async () => {
    const dir = write({
      ...pkg("export type One = 1", "export {}", "node_modules/z"),
      ...pkg("export type Two = 2", "export {}", "node_modules/@s/b", "2.0.0"),
      "own.d.ts": "export type Three = 3\n",
      "b.ts": "export const plain = (n: number): number => n\n",
      "a.ts": 'import type { One } from "z"\nimport type { Two } from "@s/b"\nimport type { Three } from "./own.d.ts"\nimport { plain } from "./b.ts"\nexport const f = (n: One, o: One, m: Two, k: Three): number => plain(n + o + m + k)\nexport const g = (n: One): number => n\n',
    })
    const { entries, declaredTypes } = await judged(dir)
    const note = entry("the program itself (own.d.ts); @s/b@2.0.0 (index.d.ts); z@1.2.3 (index.d.ts)")
    expect(entries).toEqual([[note], [note]])
    expect(declaredTypes).toEqual([{ package: null, files: ["own.d.ts"] }, { package: "@s/b@2.0.0", files: ["index.d.ts"] }, { package: "z@1.2.3", files: ["index.d.ts"] }])
  })

  it("the text names five files of a package, the list has them all", async () => {
    const names = ["a", "b", "c", "d", "e", "f", "g"]
    const dir = write({
      ...pkg(names.map((name) => `export * from "./${name}.js"`).join("\n")),
      ...Object.fromEntries(names.map((name, i) => [`node_modules/pkg/${name}.d.ts`, `export type T${name} = ${i}\n`])),
      "a.ts": `import type { ${names.map((name) => `T${name}`).join(", ")} } from "pkg"\nexport const f = (${names.toReversed().map((name) => `${name}: T${name}`).join(", ")}): number => ${names.join(" + ")}\n`,
    })
    const { entries, declaredTypes } = await judged(dir)
    expect(entries).toEqual([[entry("pkg@1.2.3 (a.d.ts, b.d.ts, c.d.ts, d.d.ts, e.d.ts and 2 more)")]])
    expect(declaredTypes).toEqual([{ package: "pkg@1.2.3", files: names.map((name) => `${name}.d.ts`) }])
  })

  it("a refused declaration beside others: in one statement, in one class, and at the same place of another module", async () => {
    const types = "export type Two = 2\nexport declare const two: Two"
    const use = (name: string, result: string): string => `import { two, type Two } from "${name}"\nexport const f = (n: Two): number => ${result}\n`
    const dir = write({
      ...pkg(types, "export const two = 2"),
      ...pkg(types, "export const two = 2", "node_modules/qkg"),
      ...pkg(types, "export const two = 2", "node_modules/rkg"),
      ...pkg(types, "export const two = 2", "node_modules/skg"),
      "a.ts": `${use("pkg", "n + 0 ")}import "./b.ts"\nimport "./c.ts"\nimport "./d.ts"\n`,
      "b.ts": use("qkg", "n + two"),
      "c.ts": 'import { two, type Two } from "rkg"\nexport const bad = two, good = (n: Two): number => n\n',
      "d.ts": 'import { two, type Two } from "skg"\nexport class C { static bad(): number { return two }\nstatic good(n: Two): number { return n } }\n',
    })
    expect((await judged(dir)).declaredTypes?.map((row) => row.package)).toEqual(["pkg@1.2.3", "rkg@1.2.3", "skg@1.2.3"])
  })

  it("a package that is installed twice with one version: a value of the other copy is outside its type", async () => {
    const dir = write({
      ...pkg("export type N = 1 | 2", "export {}", "node_modules/x"),
      ...pkg('import type { N } from "x"\nexport interface B { readonly n: N }', "export {}", "node_modules/b"),
      ...pkg("export type N = 7 | 8", "export {}", "node_modules/b/node_modules/x"),
      "a.ts": 'import type { N } from "x"\nimport type { B } from "b"\nexport const f = (b: B): N => b.n\n',
    })
    expect(await judged(dir)).toMatchObject({ outcomes: { f: "extracted" }, declaredTypes: [{ package: "b@1.2.3", files: ["index.d.ts"] }, { package: "x@1.2.3", files: ["index.d.ts"] }] })
    expect(await node(dir, (m) => m.f!({ n: 7 }))).toBe(7)
  })

  describe("no entry", () => {
    const NONE: Readonly<Record<string, Files>> = {
      "a program with no package": { "a.ts": "export const f = (xs: readonly number[]): number => xs.length\n" },
      "a type of the program's own source": { "b.ts": "export type Two = 2\n", "a.ts": 'import type { Two } from "./b.ts"\nexport const f = (n: Two): number => n\n' },
      "a type that is imported and not used": { ...pkg("export type Two = 2"), "a.ts": 'import type { Two } from "pkg"\nexport const f = (n: number): number => n\n' },
      "a type that is only exported again": { ...pkg("export type Two = 2"), "a.ts": 'import type { Two } from "pkg"\nexport type { Two }\nexport const f = (n: number): number => n\n' },
      "a type that only a refused declaration uses": { ...pkg("export type Two = 2\nexport declare const two: Two", "export const two = 3"), "a.ts": 'import { two, type Two } from "pkg"\nexport const g = (n: Two): number => n + two\nexport const f = (n: number): number => n\n' },
    }
    for (const [name, files] of Object.entries(NONE)) {
      it(name, async () => {
        const { outcomes, entries, declaredTypes } = await judged(write(files))
        expect(outcomes.f).toBe("extracted")
        expect(entries.flat()).toEqual([])
        expect(declaredTypes).toBeUndefined()
      })
    }
  })
})

/** The parser lists a `@typedef` before the statement whose comment it stands in, and that one goes round it: who names the type reaches both. A
 * speed-up of the search must not lose the second one (T-P6-686). */
it.each([["in the comment of a function that is refused", "", ["d.d.ts"]], ["with a statement between the two", "export const y = 1\n", []]] as const)("a `@typedef` %s names the files that the function reads, or none", async (_, between, files) => {
  const { declaredTypes } = await judged(write({
    "tsconfig.json": programConfig({ compilerOptions: { target: "ES2025", lib: ["es2025"], strict: true, allowJs: true, checkJs: true, module: "nodenext", moduleResolution: "nodenext", allowImportingTsExtensions: true, noEmit: true, types: [] }, files: ["a.ts", "c.js"] }),
    "d.d.ts": "export declare const d: number\n",
    "d.js": "export const d = 1\n",
    "c.js": `import { d } from "./d.js"\n/** @typedef {number} Num */\n${between}export function* host() { yield d }\n`,
    "a.ts": 'import type { Num } from "./c.js"\nexport function f(n: Num): number { return n }\n',
  }))
  expect((declaredTypes ?? []).flatMap(({ files: named }) => named)).toEqual(files)
})
