import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterAll, describe, expect, it } from "vitest"

import { below } from "../../../tests/support/random.ts"
import { runCommand } from "../../../tests/support/run-command.mjs"
import { extractProgram } from "../src/extract.ts"
import { filesThatNeverLoad } from "../src/lower/load-order.ts"
import { withProject } from "../src/project.ts"
import { CheckerPanicError } from "../src/tsapi.ts"
import { shareChecker } from "./support/kept-checker.ts"
import { programConfig } from "./support/program-config.ts"

shareChecker()

/** T-P6-847: a module whose loading surely ends with an error has no function for anybody. Each row is compiled and loaded in Node, from each of its files. */

const scratch: string[] = []
afterAll(() => {
  for (const dir of scratch) rmSync(dir, { recursive: true, force: true })
})

const TSC = fileURLToPath(new URL("../../../node_modules/typescript/bin/tsc", import.meta.url))
type Files = Readonly<Record<string, string>>
/** Programs by name, each in a folder of its own. */
type Programs = Readonly<Record<string, Files>>

function write(programs: Programs, options: object, type: string | undefined): string {
  const root = mkdtempSync(join(tmpdir(), "tsl-failing-load-"))
  scratch.push(root)
  const compilerOptions = { target: "es2024", lib: ["ES2024", "ESNext.Disposable"], strict: true, types: [], outDir: "out", rootDir: ".", ...options }
  const all = { "tsconfig.json": programConfig({ compilerOptions, include: ["**/*.ts", "**/*.mts", "**/*.cts"] }), "package.json": JSON.stringify({ type }), ...Object.fromEntries(Object.entries(programs).flatMap(([name, files]) => Object.entries(files).map(([file, text]) => [`${name}/${file}`, text]))) }
  for (const [name, text] of Object.entries(all)) {
    mkdirSync(dirname(join(root, name)), { recursive: true })
    writeFileSync(join(root, name), text)
  }
  return root
}

/** The files that never load, as `program/file`, each with what its loading ends at. */
function judged(root: string): Readonly<Record<string, string>> {
  return withProject({ repoRoot: root, tsconfig: "tsconfig.json" }, ({ adapter, program, sourceFiles }) => {
    const files = new Map(sourceFiles.map((file) => [file.fileName.toLowerCase(), file] as const))
    const never = filesThatNeverLoad({ adapter, options: program.getCompilerOptions(), files, unitsOf: () => [], unitOf: () => undefined })
    return Object.fromEntries([...never].map(([key, { name, isUnknown }]) => [files.get(key)!.fileName.slice(root.length + 1), isUnknown === true ? "unknown" : (name ?? "throw")]).sort())
  })
}

/** The error with which the loading of each file ends in Node when it is the first one; each is loaded from a copy of its program. */
function loaded(root: string, programs: Programs): Readonly<Record<string, string>> {
  runCommand(process.execPath, [TSC, "-p", root])
  const asked = Object.entries(programs).flatMap(([name, files]) => Object.keys(files).map((file, at) => {
    cpSync(join(root, "out", name), join(root, "out", `${name}-${at}`), { recursive: true })
    return [`${name}/${file}`, `./${name}-${at}/${file.replace(/ts$/, "js")}`]
  }))
  writeFileSync(join(root, "out", "run.mjs"), `const ends = {}
for (const [name, path] of ${JSON.stringify(asked)}) await import(path).catch((error) => { ends[name] = error.name })
console.log(JSON.stringify(ends))
`)
  return JSON.parse(runCommand(process.execPath, [join(root, "out", "run.mjs")]).stdout)
}

const ES = { module: "esnext", moduleResolution: "bundler" }
const COMMONJS = { module: "commonjs", moduleResolution: "bundler" }

/** Above `const q`, with `g` that reads it. */
const above = (code: string): Files => ({ "a.ts": `export const g = (): number => q\n${code}\nconst q: number = 1\nexport function f(x: number): number { return x }\n` })
const whole = (code: string): Files => ({ "a.ts": `${code}\nexport {}\n` })

/** One file each. What it ends at, for those that end. */
const ENDING: Readonly<Record<string, readonly [string, Files]>> = {
  call: ["q", above("export const k = g()")],
  itself: ["k", whole("const g = (): number => k\nconst k: number = g()")],
  second: ["l", whole("const g = (): number => l\nconst k: number = g(), l = 1")],
  letToo: ["q", whole("const g = (): number => q\nexport const k = g()\nlet q = 1\nq = 2")],
  patterns: ["q", whole("const g = (): number => q\nexport const k = g()\nconst { a: [q] } = { a: [1] as const }")],
  aClass: ["C", whole("const g = (): object => C\nexport const k = g()\nclass C {}")],
  statement: ["q", above("g()")],
  block: ["q", above("{ g() }")],
  twoCalls: ["q", above("const h = (): number => { const a = 1; return a + g() }\nexport const k = h()")],
  declared: ["q", above("function h(): number { return g() }\nh()")],
  atOnce: ["q", above(";(() => { g() })()")],
  named: ["q", above(";(function () { g() })()")],
  inObject: ["q", above("export const k = { a: 1, b: [g()] }")],
  short: ["q", whole("const g = (): object => ({ q })\nexport const k = g()\nconst q = 1")],
  spread: ["q", above("export const k = [...[g()]], o = { ...{ a: g() } }")],
  spreadObject: ["q", above("export const o = { ...{ a: g() } }")],
  template: ["q", above("export const k = `${g()}`")],
  tagged: ["q", above("export const k = String.raw`${g()}`")],
  unary: ["q", above("export const k = -g()")],
  typeOf: ["q", above("const t = (): string => typeof q\nexport const k = t()")],
  voids: ["q", above("void g()")],
  sum: ["q", above("export const k = 1 + g()")],
  element: ["q", above("export const k = [1][g()]")],
  member: ["q", above("export const k = g().toFixed()")],
  argument: ["q", above("export const k = Math.max(1, g())")],
  news: ["q", above("export const k = new Array<number>(g())")],
  asserted: ["q", above("export const k = (g() as number)!")],
  satisfied: ["q", above("export const k = g() satisfies number")],
  first: ["q", above("export const k = g() && 1")],
  condition: ["q", above("export const k = g() ? 1 : 2")],
  ifs: ["q", above("if (g() > 1) { }")],
  whiles: ["q", above("while (g() > 1) { }")],
  switches: ["q", above("switch (g()) { default: }")],
  fors: ["q", above("for (let i = g(); i < 1; i++) { }")],
  forsAssigned: ["q", above("let i: number\nfor (i = g(); i < 1; i++) { }")],
  forOf: ["q", above("for (const a of [g()]) void a")],
  forIn: ["q", above("for (const a in { a: g() }) void a")],
  assigned: ["q", above("let k: number\nk = g()")],
  patternAssigned: ["q", above("let k: number\n;[k] = [g()]")],
  written: ["q", whole("const w = (): void => { q = 2 }\nw()\nlet q = 1")],
  inExtends: ["B", whole("const b = (): new () => object => B\nexport class A extends b() {}\nclass B {}")],
  inStatic: ["q", above("export class A { static k = g() }")],
  inStaticBlock: ["q", above("export class A { static { g() } }")],
  inClassExpression: ["q", above("export const A = class { static k = g() }")],
  ofDefault: ["q", above("export default g()")],
  waited: ["q", above("export const k = await g()")],
  recursive: ["q", above("const h = (n: number): number => { if (g() > n) return 1; return h(n - 1) }\nh(1)")],
  ofAModule: ["q", { "a.ts": 'import * as self from "./a.js"\nconst g = (): number => self.q\nexport const k = g()\nexport const q = 1\n' }],
  throwsInAModule: ["throw", { "a.ts": 'import * as b from "./b.js"\nexport const k: number = b.stop()\n', "b.ts": 'export function stop(): number { throw new Error("x") }\n' }],
  aboveUsing: ["q", whole("const g = (): unknown => q\nexport const k = g()\nconst q: number = 1\nusing d = { [Symbol.dispose](): void {} }\nvoid d")],
  returnedInAFunctionInside: ["q", above("const h = (): number => { for (const f of [() => { return 1 }]) f(); return g() }\nexport const k = h()")],
  throws: ["throw", whole('throw new Error("x")')],
  throwsInABlock: ["throw", whole('{ throw new Error("x") }')],
  throwsWhenCalled: ["throw", whole('const fail = (): never => { throw new Error("x") }\nfail()')],
  readsToThrow: ["q", above("const fail = (): never => { throw new Error(`${g()}`) }\nfail()")],
}

/** Of these nobody can say it by their form, or they load. */
const SPARED: Programs = {
  below: whole("const g = (): number => q\nconst q = 1\nexport const k = g()"),
  onlyMade: above("export const k = (): number => g(), l = { m() { return g() }, get n() { return g() } }"),
  given: above("export const k = [1].filter(() => false).map(() => g())"),
  givenTo: above("const h = (_: () => number): number => 1\nexport const k = h(g)"),
  variable: whole("const g = (): unknown => q\nexport const k = g()\nvar q = 1"),
  aboveInTheList: whole("const g = (): number => l\nconst l = 1, k = g()\nvoid k"),
  onlyImplements: whole("export class A implements B {}\nclass B {}"),
  onlyDeclared: whole("export declare class A extends B {}\nexport class B {}"),
  anotherFunction: above("let h = (): number => g()\nh = () => 1\nexport const k = h()"),
  generatedWithoutYield: above("function* h(): Generator<number> { g() }\nexport const k = h()"),
  namedDefault: above("let k: number\n;({ a: k = g() } = { a: 1 } as { a?: number })"),
  hoisted: whole("const g = (): number => q()\nexport const k = g()\nfunction q(): number { return 1 }"),
  anEnum: whole("const g = (): unknown => E\nexport const k = g()\nenum E { A }"),
  behindAnd: above("export const k = 0 as number && g()"),
  behindOr: above("export const k = 1 as number || g()"),
  behindNullish: above("export const k = (1 as number | undefined) ?? g()"),
  behindAssignment: above("let k: number | undefined = 1\nk ??= g()\nlet l: number = 1\nl ||= g()\nlet m: number = 0\nm &&= g()"),
  branches: above("export const k = (1 as number) > 0 ? 1 : g()"),
  optional: above("const o = undefined as { m(n: number): { n(n: number): number } } | undefined\nexport const k = o?.m(g()).n(g())"),
  optionalElement: above("const o = undefined as number[][] | undefined\nexport const k = o?.[g()]![g()]"),
  optionalCall: above("const o = undefined as ((n: number) => number) | undefined\nexport const k = o?.(g())"),
  inIf: above("if ((1 as number) > 1) { g() }"),
  inWhile: above("while ((1 as number) > 1) g()"),
  inFor: above("for (let i = 1; i < 1; i += g()) g()"),
  inForOf: above("for (const a of [] as number[]) { void a; g() }"),
  inCase: above("switch (1 as number) { case 2: g() }"),
  inTry: above("try { g() } catch { }"),
  labelled: above("out: { if ((1 as number) > 0) break out; g() }"),
  returned: above("const h = (n: number): number => { if (n > 0) return 1; return g() }\nexport const k = h(1)"),
  returnedInTry: above("const h = (n: number): number => { try { return n } finally { } return g() }\nexport const k = h(1)"),
  returnedInLoop: above("const h = (n: number): number => { for (;;) { return n } g() }\nexport const k = h(1)"),
  returnedInSwitch: above("const h = (n: number): number => { switch (n) { case 1: return 1 } return g() }\nexport const k = h(1)"),
  returnedInDo: above("const h = (n: number): number => { do { return n } while (n > 0); return g() }\nexport const k = h(1)"),
  returnedInBlock: above("const h = (n: number): number => { a: { if (n > 0) return n } return g() }\nexport const k = h(1)"),
  deadCode: above("const h = (n: number): number => { { return n } g() }\nexport const k = h(1)"),
  defaults: above("const h = (n: number = g()): number => n\nexport const k = h(1)"),
  patternDefault: above("export const { k = g() } = { k: 1 } as { k?: number }"),
  assignedDefault: above("let k: number\n;({ k = g() } = { k: 1 } as { k?: number })\nlet l: number\n;[l = g()] = [1] as [number?]"),
  promised: above("const h = async (): Promise<number> => g()\nh().catch(() => 0)"),
  generated: above("function* h(): Generator<number> { yield g() }\nexport const k = h()"),
  classInStatic: whole("const c = (): object | undefined => { try { return C } catch { return undefined } }\nexport class C { static k = c() }"),
  notStatic: above("export class A { k = g(); m(): number { return g() } }"),
  parameter: above("const h = (q: number): number => q\nexport const k = h(1)"),
  namedLikeAModule: { "a.ts": 'import * as self from "./a.js"\ntype S = typeof self\nconst g = (self: S): number => self.q\nexport const k = g({ q: 1 } as unknown as S)\nexport const q = 1\n' },
  calledLikeAModule: { "a.ts": 'import * as self from "./b.js"\ntype S = typeof self\nconst g = (self: S): number => self.stop()\nexport const k = g({ stop: () => 1 })\n', "b.ts": 'export function stop(): number { throw new Error("x") }\n' },
  local: above("const h = (): number => { const q = 2; return q }\nexport const k = h()"),
  inner: whole("const g = (): number => 1\nexport const k = g()\n{ const g = 2; void g }"),
  onlyType: whole("const g = (): number => { type T = typeof q; const a: T = 1; return a }\nexport const k = g()\nconst q = 1"),
  underUsing: whole("const g = (): unknown => q\nusing d = { [Symbol.dispose](): void {} }\nexport const k = g()\nconst q: number = 1\nvoid d"),
  acrossUsing: whole("const g = (): unknown => q\nexport const k = g()\nusing d = { [Symbol.dispose](): void {} }\nconst q: number = 1\nvoid d"),
  throwsInIf: whole('if ((1 as number) > 1) throw new Error("x")'),
  throwsIfCalled: whole('export const fail = (): never => { throw new Error("x") }'),
}

describe("a file whose own code surely ends its loading", () => {
  const programs = { ...Object.fromEntries(Object.entries(ENDING).map(([name, [, files]]) => [name, files])), ...SPARED }
  it("is found by its form, and Node agrees on each", () => {
    // Written with the oldest target that the compiler has for `using`, which makes variables of the constants beside it.
    const root = write(programs, { ...ES, target: "es2022" }, "module")
    expect(judged(root)).toEqual(Object.fromEntries(Object.entries(ENDING).map(([name, [at]]) => [`${name}/a.ts`, at]).sort()))
    const ends = loaded(root, programs)
    expect(Object.keys(ends).sort()).toEqual(Object.keys(ENDING).map((name) => `${name}/a.ts`).sort())
    for (const [name, [at]] of Object.entries(ENDING)) expect(ends[`${name}/a.ts`], name).toBe(at === "throw" ? "Error" : "ReferenceError")
  })

  it("under CommonJS an exported constant is a member of an object, which is no error", () => {
    const rows: Programs = {
      own: { "a.ts": "const g = (): number => q\nexport const k = g()\nconst q = 1\n" },
      onDemand: { "a.ts": "const g = (): number => q\nexport const k = g()\nconst q = 1\n", "b.ts": 'declare function require(name: string): unknown\nexport const l = (): unknown => require("./a.js")\nexport const c = (): number => 1\n' },
      handed: { "a.ts": "const g = (): number => q\nexport const k = g()\nconst q = 1\nexport { q }\n" },
      aClass: { "a.ts": "const g = (): object => C\nexport const k = g()\nexport class C {}\n" },
      exported: { "a.ts": "const g = (): number => q\nexport const k = g()\nexport const q = 1\n" },
      pattern: { "a.ts": "const g = (): number => q\nexport const k = g()\nexport const [q] = [1] as const\n" },
      twice: { "a.ts": "const g = (): number => q\n// @ts-ignore\nfunction h(): number { return g() }\n// @ts-ignore\nfunction h(): number { return 1 }\nexport const k = h()\nconst q: number = 1\n" },
      classes: { "a.ts": 'import * as b from "./b.js"\nexport class T {}\nconst c = (): object => b.T\nexport const k = c()\n', "b.ts": 'import * as a from "./a.js"\nexport class T {}\nconst c = (): object => a.T\nexport const k = c()\n' },
      cycle: { "a.ts": 'import * as b from "./b.js"\nexport const t = 1\nexport const k = (): number => b.t\nexport const l = k()\n', "b.ts": 'import * as a from "./a.js"\nexport const t = 1\nexport const k = (): number => a.t\nexport const l = k()\n' },
    }
    const root = write(rows, COMMONJS, "commonjs")
    expect(judged(root)).toEqual({ "aClass/a.ts": "C", "handed/a.ts": "q", "onDemand/a.ts": "q", "own/a.ts": "q" })
    expect(Object.keys(loaded(root, rows)).sort()).toEqual(["aClass/a.ts", "handed/a.ts", "onDemand/a.ts", "own/a.ts"])
  })

  it("a class has its value before its static fields where the compiler writes them below it", () => {
    const rows: Programs = { p: whole("const c = (): object => C\nexport class C { static k = c() }") }
    const root = write(rows, { ...ES, target: "es2021" }, "module")
    expect(judged(root)).toEqual({})
    expect(loaded(root, rows)).toEqual({})
  })

  it("where the checker gives no answer about such code, the file is taken for one", () => {
    const root = write({ p: whole("const h = (): number => 1\nexport const k = h()") }, ES, "module")
    const ends = withProject({ repoRoot: root, tsconfig: "tsconfig.json" }, ({ adapter, program, sourceFiles }) => {
      const broken = new Proxy(adapter, { get: (target, name) => (name === "symbolAt" ? () => { throw new CheckerPanicError("symbolAt") } : Reflect.get(target, name)) })
      const files = new Map(sourceFiles.map((file) => [file.fileName.toLowerCase(), file] as const))
      const given = { options: program.getCompilerOptions(), files, unitsOf: () => [], unitOf: () => undefined }
      return [adapter, broken].map((each) => [...filesThatNeverLoad({ ...given, adapter: each }).values()].map(({ isUnknown }) => isUnknown))
    })
    expect(ends).toEqual([[], [true]])
  })

  it("a `function` of a JavaScript file can be another one by then", () => {
    const text = "function g() { return q }\ng = () => 1\nexport const k = g()\nconst q = 1\n"
    const root = write({ js: { "a.js": text } }, { ...ES, allowJs: true }, "module")
    writeFileSync(join(root, "tsconfig.json"), programConfig({ compilerOptions: { ...ES, target: "es2024", lib: ["ES2024"], types: [], allowJs: true, outDir: "out", rootDir: "." }, files: ["js/a.js"] }))
    expect(judged(root)).toEqual({})
    expect(loaded(root, { js: { "a.js": text } })).toEqual({})
  })
})

/** The reviewer's first program, in both files. */
const both = (other: string, ending = "js"): string => `import o from "./${other}.${ending}"\nconst t = { n: 1 }\nexport function f(): boolean { return o.n === 1 }\nconst g = (): number => o.n\nexport const k = g()\nexport default t\n`

describe("a cycle whose files fail whichever of them is loaded first", () => {
  const CYCLES: Readonly<Record<string, readonly [Files, readonly string[]]>> = {
    both: [{ "a.ts": both("b"), "b.ts": both("a") }, ["a", "b"]],
    loader: [{ "a.ts": both("b"), "b.ts": both("a"), "c.ts": 'import { f } from "./a.js"\nexport const c = (): boolean => f()\n', "d.ts": "export const d = (): number => 1\n" }, ["a", "b", "c"]],
    onDemand: [{ "a.ts": both("b"), "b.ts": both("a"), "c.ts": 'export const l = (): Promise<unknown> => import("./a.js")\nexport const c = (): number => 1\n' }, ["a", "b"]],
    onlyNamed: [{ "a.ts": both("b"), "b.ts": both("a"), "c.ts": 'import { f } from "./a.js"\nexport type F = typeof f\nexport const c = (): number => 1\n' }, ["a", "b"]],
    one: [{ "a.ts": both("b"), "b.ts": 'import o from "./a.js"\nconst t = { n: 1 }\nexport const g = (): number => o.n\nexport default t\n' }, []],
    namespace: [{ "a.ts": 'import * as b from "./b.js"\nexport const t = 1\nexport const k = b.t\n', "b.ts": 'import * as a from "./a.js"\nexport const t = 1\nexport const k = a.t\n' }, ["a", "b"]],
    calledThere: [{ "a.ts": 'import * as b from "./b.js"\nexport const t = 1\nexport const k = b.g()\nexport function g(): number { return b.t }\n', "b.ts": 'import * as a from "./a.js"\nexport const t = 1\nexport const k = a.g()\nexport function g(): number { return a.t }\n' }, []],
    threeWays: [{ "a.ts": 'import { t } from "./b.js"\nexport const s = 1\nexport const k = t\n', "b.ts": 'import { t as u } from "./c.js"\nexport const t = 1\nexport const k = u\n', "c.ts": 'import { s } from "./a.js"\nexport const t = 1\nexport const k = s\n' }, ["a", "b", "c"]],
    waits: [{ "a.ts": `${both("b")}await 0\n`, "b.ts": both("a") }, []],
    perhaps: [{ "a.ts": `${both("b")}export const l = (): Promise<unknown> => import("./b.js")\n`, "b.ts": both("a") }, ["a", "b"]],
    ownEnd: [{ "a.ts": 'import { h } from "./b.js"\nexport const g = (): number => h() + q\nexport const k = g()\nconst q = 1\n', "b.ts": 'import { g } from "./a.js"\nexport function h(): number { return 1 }\nexport const l = (): number => g()\n' }, ["a", "b"]],
  }
  const programs = Object.fromEntries(Object.entries(CYCLES).map(([name, [files]]) => [name, files]))
  const never = Object.entries(CYCLES).flatMap(([name, [, files]]) => files.map((file) => `${name}/${file}.ts`)).sort()

  it.each([["esnext", ES], ["preserve", { ...ES, module: "preserve" }], ["nodenext", { module: "nodenext", moduleResolution: "nodenext" }]])("with module %s", (_, options) => {
    const root = write(programs, options, "module")
    expect(Object.keys(judged(root))).toEqual(never)
    const ends = loaded(root, programs)
    expect(never.filter((name) => ends[name] !== "ReferenceError")).toEqual([])
    // Node fails from one entry only, or the order is not computed.
    expect(Object.keys(ends).filter((name) => !never.includes(name)).sort()).toEqual(["one/b.ts", "waits/a.ts", "waits/b.ts"])
  })
})

describe("in generated programs", () => {
  it("no module that Node loads is refused, and of the programs without a condition none that fails from every file is missed", () => {
    const next = below(847)
    const pick = <A>(items: readonly A[]): A => items[next(items.length)]!
    const program = (isPlain: boolean): Files => {
      const names = ["a", "b", "c"].slice(0, 2 + next(2))
      return Object.fromEntries(names.map((name) => {
        const others = names.filter((other) => other !== name && next(5) > 0)
        const imports = others.map((other) => (next(2) === 0 ? `import { v_${other}, w_${other}, r_${other}, h_${other} } from "./${other}.js"` : `import * as m_${other} from "./${other}.js"\nconst x_${other} = (): number => m_${other}.v_${other} + m_${other}.r_${other}()`))
        const isNamed = (other: string): boolean => imports.some((line) => line.includes(` v_${other},`))
        const values = ["1", `v_${name}`, `w_${name}`, ...others.flatMap((other) => (isNamed(other) ? [`v_${other}`, `w_${other}`, `r_${other}()`, `h_${other}()`] : [`m_${other}.v_${other}`, `m_${other}.h_${other}()`, `x_${other}()`]))]
        const value = (): string => pick([pick(values), pick(values), `r_${name}()`, isPlain ? pick(values) : `(${pick(values)} > 5 ? ${pick(values)} : 1)`, "2"])
        const body = [`export const v_${name}: number = ${pick(["1", "1", value()])}`, `export let w_${name}: number = ${pick(["1", value()])}`, `export const r_${name} = (): number => ${value()}`, `export function h_${name}(): number { ${isPlain ? "" : pick(["", `if (Math.abs(1) > 2) return 1; `])}return ${pick(["3", value()])} }`]
        for (let i = body.length - 1; i > 0; i--) {
          const j = next(i + 1)
          ;[body[i], body[j]] = [body[j]!, body[i]!]
        }
        return [`${name}.ts`, [...imports, ...body, ...(next(3) === 0 ? [`void ${value()}`] : []), ""].join("\n")]
      }))
    }
    const programs = Object.fromEntries(Array.from({ length: 300 }, (_, at) => [`p${at}`, program(at % 2 === 0)]))
    const root = write(programs, { ...ES, noImplicitAny: false }, "module")
    const never = new Set(Object.keys(judged(root)))
    const ends = loaded(root, programs)
    // Two functions that call each other for ever end with a RangeError; of that nothing is said.
    expect([...never].filter((name) => ends[name] === undefined)).toEqual([])
    // What stands behind a condition may run or not, by its value: a program without one is judged by its form alone.
    const plain = Object.entries(programs).filter(([, files]) => !Object.values(files).some((text) => /\? |if \(/.test(text)))
    const missed = plain.filter(([name, files]) => Object.keys(files).every((file) => ends[`${name}/${file}`] === "ReferenceError" && !never.has(`${name}/${file}`)))
    expect(missed.map(([, files]) => files)).toEqual([])
    expect(never.size).toBeGreaterThan(50)
    expect(plain.length).toBeGreaterThan(149)
    expect(Object.values(programs).flatMap(Object.keys).length - Object.keys(ends).length).toBeGreaterThan(100)
  })
})

describe("the declarations of such a file", () => {
  it("are all refused, with the place and the reason, and one that is beside it is not", async () => {
    const root = write({ p: { "a.ts": both("b"), "b.ts": both("a"), "c.ts": "export const c = (): number => 1\n" }, q: ENDING["call"]![1], r: whole('const fail = (): never => { throw new Error("x") }\nfail()\nexport const f = (): number => 1') }, ES, "module")
    const { outcomes, program } = await extractProgram("tsconfig.json", { repoRoot: root })
    expect(outcomes.filter(({ status }) => status === "extracted").map(({ decl }) => decl)).toEqual(["v:p/c.ts#c"])
    const messages = program.diagnostics.filter(({ code }) => code === "TSL-E242").map(({ message }) => message)
    for (const each of [
      "`o` is read before it has its value (p/b.ts:4:25), whichever module is loaded first. This always ends the loading of p/a.ts, so f is never there for anybody",
      "`q` is read before it has its value (q/a.ts:1:32), whichever module is loaded first. This always ends the loading of q/a.ts, so f is never there for anybody",
      "the `throw` (r/a.ts:1:29), which runs whenever the module is loaded, always ends the loading of r/a.ts, so f is never there for anybody",
    ]) expect(messages.map((message) => message.slice(message.indexOf(": ") + 2))).toContain(each)
  })
})
