import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import * as nodeModule from "node:module"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
// @ts-expect-error The workspace deliberately carries only the Node declarations used by production packages.
import { createContext, runInContext } from "node:vm"
import { afterEach, describe, expect, it } from "vitest"

import { runCommand } from "../../../tests/support/run-command.mjs"
import { extractProgram } from "../src/extract.ts"
import { withProject } from "../src/project.ts"
import { SCRIPT_FILES_ID } from "../src/script-files.ts"
import { probeNativeReads } from "../src/tsapi.ts"
import { shareChecker } from "./support/kept-checker.ts"
import { programConfig } from "./support/program-config.ts"

shareChecker()

/** T-P6-563 (ADR-EL-006): what a file without import and export declares is global for the checker and local for Node. */

const directories: string[] = []
afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

type Files = Readonly<Record<string, string>>

function projectOf(files: Files, options: object = {}): string {
  const root = mkdtempSync(join(tmpdir(), "tsl-script-"))
  directories.push(root)
  const compilerOptions = { target: "esnext", module: "esnext", moduleResolution: "bundler", lib: ["esnext"], strict: true, noEmit: true, types: [], allowImportingTsExtensions: true, ...options }
  const all = { "package.json": '{"type":"module"}', "tsconfig.json": programConfig({ compilerOptions, include: ["*.ts", "*.js"] }), ...files }
  for (const [name, text] of Object.entries(all)) writeFileSync(join(root, name), text)
  return root
}

/** The refusals of a project: where, and what the message says of the name. */
const errorsOf = (repoRoot: string): ReadonlyArray<string> =>
  withProject({ repoRoot, tsconfig: "tsconfig.json" }, ({ errors }) => errors.map(({ code, message, span }) =>
    `${code} ${span.file}:${span.line} ${message.replace(/^[^:]*: /, "").replace(/\. For the checker.*/, "").replace(", which has no import and no export,", "")}`))

/** What `f` of a.ts gives in Node, or the name of the error. */
function inNode(root: string): string {
  const script = `const { f } = await import(${JSON.stringify(pathToFileURL(join(root, "a.ts")).href)}); console.log(f())`
  const { code, stdout, stderr } = runCommand(process.execPath, ["--no-warnings", "--experimental-strip-types", "--input-type=module", "-e", script])
  return code === 0 ? stdout.trim() : (/^(\w*Error)/m.exec(stderr)?.[1] ?? stderr)
}

const f = (value: string, before = ""): string => `${before}export const f = (): number => ${value}\n`
const G = "const G: number = 1\n"
const used = (name: string, line = 1, from = "g.ts"): string => `TSL-E011 a.ts:${line} "${name}" is declared in ${from} and is used in a.ts`

describe("a name of a file without import and export, used in another file", () => {
  it.each<[string, Files, string, string, object?]>([
    ["a constant", { "g.ts": G, "a.ts": f("G") }, used("G"), "ReferenceError"],
    ["a file that is imported", { "g.ts": G, "a.ts": f("G", 'import "./g.ts"\n') }, used("G", 2), "ReferenceError"],
    ["a file that is referenced", { "g.ts": "function G(): number { return 1 }\n", "a.ts": f("G()", '/// <reference path="./g.ts" />\n') }, used("G", 2), "ReferenceError"],
    ["a function that Node has too", { "g.ts": "function btoa(x: number): number { return 1 }\n", "a.ts": f("btoa(5)") }, used("btoa"), "NQ=="],
    ["a function that the library has too", { "g.ts": "function parseInt(s: string): number { return 1 }\n", "a.ts": f('parseInt("7")') }, used("parseInt"), "7"],
    ["moduleDetection legacy", { "g.ts": G, "a.ts": f("G") }, used("G"), "ReferenceError", { module: "nodenext", moduleResolution: "nodenext", moduleDetection: "legacy" }],
    ["JavaScript", { "g.js": "const G = 1\n", "a.ts": f("G") }, used("G", 1, "g.js"), "ReferenceError", { allowJs: true, checkJs: true }],
    ["a shorthand property", { "g.ts": G, "a.ts": f("h({ G })", "const h = (x: { G: number }): number => x.G\n") }, used("G", 2), "ReferenceError"],
    ["a property of globalThis", { "g.ts": "function G(): number { return 1 }\n", "a.ts": f("globalThis.G()") }, used("G"), "TypeError"],
    ["an operand of typeof", { "g.ts": G, "a.ts": f('typeof G === "number" ? 1 : 2') }, used("G"), "2"],
    ["a function with a type argument", { "g.ts": "function G<T>(x: T): T { return x }\n", "a.ts": f("h(1)", "const h = G<number>\n") }, used("G"), "ReferenceError"],
    ["a class", { "g.ts": "class C { readonly v: number = 1 }\n", "a.ts": f("new C().v") }, used("C"), "ReferenceError"],
    ["a class that is extended", { "g.ts": "class C { readonly v: number = 1 }\n", "a.ts": f("new D().v", "class D extends C {}\n") }, used("C"), "ReferenceError"],
    ["a name of a pattern", { "g.ts": "const { G } = { G: 1 }\n", "a.ts": f("G") }, used("G"), "ReferenceError"],
    ["a name for a member of a namespace", { "g.ts": "namespace N { export const v: number = 1 }\nimport X = N.v\n", "a.ts": f("X") }, used("X"), "ReferenceError"],
    ["an enum", { "g.ts": "enum E { A = 1 }\n", "a.ts": f("E.A") }, used("E"), "ReferenceError"],
  ])("%s", (_name, files, error, node, options) => {
    const root = projectOf(files, options)
    expect(errorsOf(root)).toEqual([error])
    expect(inNode(root)).toBe(node)
  })

  it("an assignment", () => {
    const root = projectOf({ "g.ts": "let G: number = 1\n", "a.ts": "const set = (): void => { G = 2 }\nexport const f = (): number => { set(); return 1 }\n" })
    expect(errorsOf(root)).toEqual([used("G")])
    expect(inNode(root)).toBe("ReferenceError")
  })

  it("a value of Node's own is another number", () => {
    const root = projectOf({ "g.ts": "const performance: { readonly timeOrigin: number } = { timeOrigin: 1 }\n", "a.ts": f("performance.timeOrigin") })
    expect(errorsOf(root)).toEqual([used("performance")])
    expect(Number(inNode(root))).toBeGreaterThan(1)
  })

  it("the first use of each name in each file, also between two such files", () => {
    const root = projectOf({ "g.ts": `${G}const H: number = 2\n`, "h.ts": "function q(): number { return G }\n", "a.ts": f("G + H + G") })
    expect(errorsOf(root)).toEqual([used("G"), used("H"), 'TSL-E011 h.ts:1 "G" is declared in g.ts and is used in h.ts'])
  })

  it("a declaration in a module makes no value of it", () => {
    expect(errorsOf(projectOf({ "g.ts": "var G: number = 1\n", "a.ts": f("G", "declare global { var G: number }\n") }))).toEqual([used("G", 2)])
  })
})

it("a panic of the checker at any read of the rule is not taken for no use", () => {
  const root = projectOf({ "g.ts": G, "a.ts": f("h({ G })", "const h = (x: { G: number }): number => x.G\n") })
  let reads = 0
  const panicAt = (at: number): void => {
    reads = 0
    probeNativeReads(() => {
      if ((new Error().stack ?? "").includes("/src/script-files.ts") && ++reads === at) throw new Error("injected checker panic")
    })
  }
  try {
    panicAt(0)
    expect(errorsOf(root)).toEqual([used("G", 2)])
    const all = reads
    expect(all).toBeGreaterThan(2)
    for (let at = 1; at <= all; at++) {
      panicAt(at)
      expect(() => errorsOf(root), `read ${at} of ${all}`).toThrow("panic")
    }
  } finally {
    probeNativeReads(undefined)
  }
})

describe("what the rule does not see is not extracted", () => {
  it.each<[string, Files]>([
    ["a key of globalThis", { "g.ts": "var G: number = 1\n", "a.ts": f('globalThis["G"]') }],
    ["a pattern of globalThis", { "g.ts": "var G: number = 1\n", "a.ts": f("G", "const { G } = globalThis\n") }],
  ])("%s", async (_name, files) => {
    const { outcomes } = await extractProgram("tsconfig.json", { repoRoot: projectOf(files) })
    expect(outcomes.find(({ decl }) => (decl as string).endsWith("a.ts#f"))?.status).toBe("refused")
  })
})

describe("a name that is declared elsewhere too, used in its own file", () => {
  const own = (name: string, also: string): string => `TSL-E011 g.ts:2 "${name}" is declared in g.ts and also in ${also}`
  it.each<[string, Files, string]>([
    ["a function of the library", { "g.ts": 'function parseInt(s: string): number { return 1 }\nfunction q(): number { return parseInt("7") }\n' }, own("parseInt", "the library of TypeScript")],
    ["a variable of the library", { "g.ts": "var NaN: number = 5\nfunction q(): number { return NaN }\n" }, own("NaN", "the library of TypeScript")],
    ["a variable of another such file", { "g.ts": "var G: number = 1\nfunction q(): number { return G }\n", "h.ts": "var G: number = 2\n" }, own("G", "h.ts")],
  ])("%s", (_name, files, error) => {
    expect(errorsOf(projectOf({ ...files, "a.ts": f("1") }))).toEqual([error])
  })
})

describe("no value is shared", () => {
  it.each<[string, Files, string]>([
    ["a name that only its file uses", { "g.ts": `${G}function q(): number { return G }\n`, "a.ts": f("1") }, "1"],
    ["the same name, declared again", { "g.ts": G, "a.ts": f("G", "const G = 2\n") }, "2"],
    ["a property of the same name", { "g.ts": G, "a.ts": f("h({ G: 2 })", "const h = (x: { G: number }): number => x.G\n") }, "2"],
    ["an interface", { "g.ts": "interface I { readonly v: number }\n", "a.ts": f("h({ v: 1 })", "const h = (x: I): number => x.v\n") }, "1"],
    ["the type of a value", { "g.ts": "const G = 1\n", "a.ts": f("h(1)", "const h = (x: typeof G): number => x\n") }, "1"],
    ["a class as a type", { "g.ts": "class C { readonly v: number = 1 }\n", "a.ts": f("h({ v: 2 })", "const h = (x: C): number => x.v\n") }, "2"],
    ["a class that is implemented", { "g.ts": "class C { readonly v: number = 1 }\n", "a.ts": f("new D().v", "class D implements C { readonly v: number = 2 }\n") }, "2"],
    ["a variable that the program declares too", { "g.ts": "var G: number = 1\nfunction q(): number { return G }\n", "d.d.ts": "declare var G: number\n", "a.ts": f("1") }, "1"],
    ["a global of the library in such a file", { "g.ts": 'function q(): number { return parseInt("7") }\n', "a.ts": f("1") }, "1"],
  ])("%s", async (_name, files, node) => {
    const root = projectOf(files)
    expect(errorsOf(root)).toEqual([])
    const { outcomes } = await extractProgram("tsconfig.json", { repoRoot: root })
    expect(outcomes.find(({ decl }) => (decl as string).endsWith("a.ts#f"))?.status).toBe("extracted")
    expect(inNode(root)).toBe(node)
  })

  it.each<[string, Files]>([
    ["a declaration file", { "g.d.ts": "declare const G: number\n", "a.ts": f("G") }],
    ["declare in a source file", { "g.ts": "declare const G: number\n", "a.ts": f("G") }],
    ["declare global in a module", { "a.ts": f("G", "declare global { var G: number }\n") }],
  ])("%s is read as before: the use is refused, not the project", async (_name, files) => {
    const root = projectOf(files)
    expect(errorsOf(root)).toEqual([])
    const { outcomes } = await extractProgram("tsconfig.json", { repoRoot: root })
    expect(outcomes.find(({ decl }) => (decl as string).endsWith("a.ts#f"))?.status).toBe("refused")
  })
})

/* ---------------- what the report says of the files that are accepted (T-P6-687) ---------------- */

const { stripTypeScriptTypes } = nodeModule as unknown as { readonly stripTypeScriptTypes: (code: string) => string }
const SCRIPT = "function g(): number { return 1 }\nfunction f(): number { return g() }\n"

/** What `f()` gives in Node when each file is a module of its own, and in a page that loads the files as scripts, `a.ts` first. */
function inBoth(files: Files): string {
  const root = projectOf({ ...files, "a.ts": `${files["a.ts"]!}Object.assign(globalThis, { answer: f })\n` })
  const script = `for (const name of ${JSON.stringify(Object.keys(files).map((name) => pathToFileURL(join(root, name)).href))}) try { await import(name) } catch {}\nconsole.log(answer())`
  const { stdout, stderr } = runCommand(process.execPath, ["--no-warnings", "--experimental-strip-types", "--input-type=module", "-e", script])
  return `Node ${stdout.trim() || stderr}, page ${pageOf(files)}`
}
function pageOf(files: Files): unknown {
  const page = createContext({})
  // What a browser has beside the language, as far as the rows use it: names of the global object, and the functions that run a text.
  runInContext(`globalThis.window = globalThis.self = globalThis.frames = globalThis.top = globalThis.root = globalThis
    const run = (code) => (typeof code === "string" ? (0, eval)(code) : code())
    globalThis.setTimeout = globalThis.setInterval = run
    globalThis.document = { defaultView: globalThis, write: (html) => run(html.replace(/<.?script>/g, "")) }`, page)
  for (const text of Object.values(files)) runInContext(stripTypeScriptTypes(text).replaceAll(/^export .*$/gm, ""), page)
  return runInContext("f()", page)
}

describe("a file without import and export is taken as a module of its own", () => {
  const entries = async (files: Files, options?: object): Promise<Readonly<Record<string, readonly string[]>>> => {
    const root = projectOf(files, options)
    const { outcomes, program } = await extractProgram(join(root, "tsconfig.json"), { repoRoot: root })
    expect(outcomes.find(({ decl }) => decl === "v:a.ts#f")).toMatchObject({ status: "extracted" })
    return Object.fromEntries(program.modules.map((module) => [module.path, module.assumptions.filter(({ id }) => (id as string) === SCRIPT_FILES_ID).map(({ note }) => note)] as const).filter(([, notes]) => notes.length > 0))
  }
  const note = (files: string): string =>
    `each file without import and export is a module of its own, as Node loads it (EL-COMP-008, ASSUMED): ${files}. A web page that loads such files as scripts gives them one scope, where code can change what they declare from another file or through the global object`

  it.each<[string, string]>([
    ["`eval`", 'eval("g = () => 2")\n'],
    ["`eval` by another name", '(0, eval)("g = () => 2")\n'],
    ["`Function`", 'new Function("g = () => 2")()\n'],
    ["a key of `globalThis`", '// @ts-ignore\nglobalThis["g"] = () => 2\n'],
    ["`globalThis` with a cast", "(globalThis as any).g = () => 2\n"],
    ["`Object.assign`", "Object.assign(globalThis, { g: () => 2 })\n"],
    ["another name for `globalThis`", "const all = globalThis as any\nall.g = () => 2\n"],
    ["`globalThis` of `globalThis`", "const all: any = globalThis.globalThis\nall.g = () => 2\n"],
    ["`globalThis` as a property by its name alone", "const all: any = { globalThis }\nall.globalThis.g = () => 2\n"],
    ["`eval` as a property by its name alone", 'const all = { eval }\n;(0, all.eval)("g = () => 2")\n'],
    ["`eval` of `globalThis`", 'globalThis.eval("g = () => 2")\n'],
    ["`eval` by a key of `globalThis`", 'globalThis["eval"]("g = () => 2")\n'],
    ["a key that is computed", 'const k = "g"\n;(globalThis as any)[k] = () => 2\n'],
    ["`self`", "declare const self: any\nself.g = () => 2\n"],
    ["a key that is computed and read", 'const k = "eval"\n;(globalThis as any)[k]("g = () => 2")\n'],
    ["`eval.call`", 'eval.call(undefined, "g = () => 2")\n'],
    ["`this` of an arrow function", "const w = (): void => { (this as any).g = () => 2 }\nw()\n"],
    ["`this` of the file", "(this as any).g = () => 2\n"],
    ["`document.defaultView`", "(document.defaultView as any).g = () => 2\n"],
    ["`eval` of `document.defaultView`", 'document.defaultView!.eval("g = () => 2")\n'],
    ["`Object.assign` on `document.defaultView`", "Object.assign(document.defaultView!, { g: () => 2 })\n"],
    ["`document.write`", 'document.write("<script>g = () => 2</script>")\n'],
    ["`document` of `globalThis`", 'globalThis.document.write("<script>g = () => 2</script>")\n'],
    ["`frames`", "(frames as any).g = () => 2\n"],
    ["`top`", "(top as any).g = () => 2\n"],
    ["a name that the program only declares", "declare const root: any\nroot.g = () => 2\n"],
    ["a timer that is given a text", 'setTimeout("g = () => 2")\n'],
    ["an interval that is given a text", 'setInterval("g = () => 2")\n'],
    ["a timer of `globalThis`", 'globalThis.setTimeout("g = () => 2")\n'],
    ["a timer as a property by its name alone", 'const all = { setTimeout }\nall.setTimeout("g = () => 2")\n'],
    ["a timer of the `this` of an arrow function", 'const w = (): void => { (this as any).setTimeout("g = () => 2") }\nw()\n'],
    ["a constructor that is taken out first", 'const make = ((() => 1) as any).constructor\nmake("g = () => 2")()\n'],
    ["the constructor of a constructor", '// @ts-ignore\n;[].constructor.constructor("g = () => 2")()\n'],
    ["the constructor of a function, with a cast", ';((() => 1) as any).constructor("g = () => 2")()\n'],
    ["the constructor under a key", 'const k = "constructor"\n;((() => 1) as any)[k]("g = () => 2")()\n'],
    ["`eval` in what a class extends", 'class Z extends (eval("g = () => 2"), Object) {}\n'],
  ])("is said for one such file beside a module with %s", async (_name, text) => {
    // The page has no modules: there `b.ts` stands for a script, or for the code of a module, where `this` is not the global object.
    const files = { "a.ts": SCRIPT, "b.ts": `${text}export {}\n` }
    expect(await entries(files, { lib: ["esnext", "dom"] })).toEqual({ "a.ts": [note("a.ts")] })
    expect(inBoth(files)).toBe("Node 1, page 2")
  })
  it("is said for two such files, and not of a module", async () => {
    const files = { "a.ts": SCRIPT, "b.ts": "const x: number = 1\n", "c.ts": "export const y: number = 1\n" }
    expect(await entries(files)).toEqual({ "a.ts": [note("a.ts, b.ts")], "b.ts": [note("a.ts, b.ts")] })
  })
  it("names five files and counts the rest", async () => {
    const more = Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [`s${n}.ts`, `const x${n}: number = 1\n`]))
    expect((await entries({ "a.ts": SCRIPT, ...more }))["a.ts"]).toEqual([note("a.ts, s1.ts, s2.ts, s3.ts, s4.ts and 2 more")])
  })
  it.each<[string, string]>([
    ["nothing else", "export const y: number = 1\n"],
    ["a label, `undefined` and names of the language", "export function y(xs: readonly number[]): number | undefined { out: for (const x of xs) { if (x > 1) break out }\nif (xs.length > 1) return Math.max(xs[0]!, 2)\nreturn undefined }\n"],
    ["patterns on objects of its own", "interface P { readonly a: number; readonly b?: { readonly c: string } }\nexport const y = ({ a, b }: P): number => { const { c: d } = b ?? { c: \"x\" }; const [e] = [a] as const; return e + d.length }\n"],
    ["a key that is one of two", 'export function h(e: { a: number; b: number }, k: "a" | "b"): void { void e[k] }\n'],
    ["keys that are known", 'export const y = (o: { readonly a: number }): number => { const k = "a"; return o["a"] + o[k] }\n'],
    ["a class, an enum and an object by its name alone", 'enum E { A, B }\nclass C { #v: number = 1\nget v(): number { return this.#v } }\nclass D extends C {}\nexport const y = (): number => { const v = new D().v; const o = { v }; return o.v + E.A }\n'],
    ["a write to an object from outside, by another name", "export const y = (o: { a: number }): void => { o.a = 2 }\n"],
    ["the same under a key", 'export const y = (o: { a: number }): void => { o["a"] = 2 }\n'],
    ["a function of the module that is called on an object", "export function y(this: { v: number }): void { this.v = 2 }\n"],
    ["`declare global`", "declare global { interface Mine { readonly a: number } }\nexport const y = (): number => 1\n"],
    ["the member `global` of a regular expression", "export const y = (): boolean => /a/g.global\n"],
    ["a name `self` of its own", "export const y = (self: { a: number }): void => { self.a = 2 }\n"],
    ["`this` of a class and of a function", "export class Y { v: number = 1\nset(): void { this.v = 2 } }\nexport const y = { v: 1, set(): void { this.v = 2 } }\n"],
    ["an interface that extends its own", "interface Q<A> { readonly a: A }\ninterface P extends Q<number> { readonly b: number }\nexport const y = (p: P): number => p.a + p.b\n"],
    ["a type that has a member with the name `eval`", "export const y = (h: { eval(s: string): void }): number => 1\n"],
    ["a pattern under a text and under a key", 'export const y = (): number => { const k = "a"; const { "a": b } = { a: 1 }; const { [k]: c } = { a: 1 }; return b + c }\n'],
    ["a key of an object that may be missing", 'export const y = (o?: { a: number }): number => o?.["a"] ?? 1\n'],
    ["an element of a list that is read only", "export const y = (): number => { const t = [1, 2] as const; return t[0] }\n"],
    ["`this` in a field of a class without a name", "export const Y = class { v: number = 1; w: number = this.v }\n"],
  ])("is not said for one such file beside a module with %s", async (_name, text) => {
    expect(await entries({ "a.ts": SCRIPT, "b.ts": text })).toEqual({})
  })
  it.each<[string, string]>([
    ["`globalThis` gives a name that the program only declares", "declare global { var given: { a: number } }\nexport const y = (): number => globalThis.given.a\n"],
    ["the name is taken from any value", "export const y = (): number => (globalThis as any).Math.abs(1)\n"],
    ["the program only declares the name", "declare const given: { a: number }\nexport const y = (): number => given.a\n"],
    ["a name that such a file declares is written to an object from outside", "export const y = (o: { g: number }): void => { o.g = 2 }\n"],
    ["a read of `this`", "// @ts-ignore\nexport const y = this.Math\n"],
    ["the same under a key", 'export const y = (o: { g: number }): void => { o["g"] = 2 }\n'],
    ["a key that is only a name", "export const y = (o: Record<string, number>, a: string): void => { o[a] = 2 }\n"],
    ["a class of the page is extended", "export class Y extends EventTarget {}\n"],
    ["a read of `globalThis`", 'export const y = (): number => globalThis.Math.abs(1) + globalThis["Math"].abs(1)\n'],
    ["a dictionary and patterns on objects of its own", 'export const y = (o: Record<string, number>): number => { const { a } = { a: 1 }; let b: number; ({ b } = { b: 1 }); return (o["b"] ?? 0) + a + b }\n'],
    ["`this` in a field of a class", "export class Y { readonly all: unknown = this }\nexport const y = class { readonly all: unknown = this }\n"],
    ["a key and a member with the name `eval`", "export const y = (h: { eval(s: string): void }): unknown => ({ eval: 1, self: 2, Function: 3 })\n"],
    ["`Function` as a type", "export const y = (h: Function): Function => h\n"],
    ["a type of the page is named", "export const y = (of: typeof document, from: Window): number => 1\n"],
    ["a member of `console` is read", "export const y = (): void => { console.log(1) }\n"],
    ["a type parameter", "export const y = <T>(x: T): T => x\n"],
    ["the type `unknown`", "export const y = (x: unknown): boolean => x === 1\n"],
    ["the type `object`", "export const y = (x: object): number => 1\n"],
    ["the rest of an object", "export const y = ({ a, ...rest }: { a: number; b: number }): number => rest.b\n"],
    ["a pattern that is assigned", "export const y = (o: { a: number }): number => { let a: number; ({ a } = o); return a }\n"],
    ["a key that is any text", "export const y = (o: Record<string, number>, k: string): number => o[k] ?? 0\n"],
    ["`Reflect`", 'export const y = (o: { a: number }): boolean => Reflect.has(o, "a")\n'],
    ["a constructor is read", "export const y = (o: { a: number }): boolean => o.constructor === Object\n"],
    ["`console` is handed on", "export const y: unknown = [console]\n"],
    ["a class extends a value of the type `any`", 'const base = JSON.parse("1")\nexport class Y extends base {}\n'],
    ["a parameter of the type `any` that nobody reads", "export const y = (x: any): number => 1\n"],
    ["a name that the program only declares is a property by its name alone", "declare const given: number\nexport const y = { given }\n"],
    ["a number that the program only declares", "declare const given: number\nexport const y = given\n"],
    ["a member of the type `any`", 'const q = { d: JSON.parse("1") }\nexport const y = q.d\n'],
    ["a member of the type `any`, under a key", 'const q = { d: JSON.parse("1") }\nexport const y = q["d"]\n'],
    ["the rest of an object that has a member with the name of the rest", "export const y = ({ a, ...rest }: { a: number; rest: number }): number => a\n"],
    ["a pattern takes a member with the name `eval` under a text", 'export const y = (): number => { const { "eval": e } = { eval: 1 }; return e }\n'],
    ["a key can be `eval`", 'export function h(o: { a: number; eval: number }, k: "a" | "eval"): void { void o[k] }\n'],
    ["a type parameter or a number", "export const y = <T>(x: T | number): number => { void x; return 1 }\n"],
    ["a type parameter that is an object of its own too", "export const y = <T>(x: T & { a: number }): number => { void x; return 1 }\n"],
    ["`this` in an arrow function of a module", "// @ts-ignore\nexport const y = (): void => { void this }\n"],
    ["a key that can be a name of such a file is written", 'export const y = (o: { g: number; h: number }, a: "g" | "h"): void => { o[a] = 2 }\n'],
  ])("is said where nothing shows that the use is harmless: %s", async (_name, text) => {
    expect(await entries({ "a.ts": SCRIPT, "b.ts": text }, { lib: ["esnext", "dom"] })).toEqual({ "a.ts": [note("a.ts")] })
  })
  it.each<[string, string]>([
    ["a function", "function put(this: any): void { if (this) this.g = () => 2 }\n// @ts-ignore\nput()\n"],
    ["a function in a constant", 'const put = function (this: any): void { if (this) this["g"] = () => 2 }\n// @ts-ignore\nput()\n'],
    ["a function that takes a timer from it", 'function put(this: any): void { if (this) this.setTimeout("g = () => 2") }\n// @ts-ignore\nput()\n'],
    ["a function that says a type of its own for it", 'interface Own { setTimeout(text: string): void }\nfunction put(this: Own | void): void { if (this) this.setTimeout("g = () => 2") }\nput()\n'],
    ["a method that is taken out of its object", "const o = { put(this: any): void { if (this) this.g = () => 2 } }\nconst { put } = o\n// @ts-ignore\nput()\n"],
  ])("is said for one such file with a `this` in %s of its own", async (_name, text) => {
    const files = { "a.ts": `${SCRIPT}${text}` }
    expect(await entries(files)).toEqual({ "a.ts": [note("a.ts")] })
    expect(inBoth(files)).toBe("Node 1, page 2")
  })
  it.each<[string, string, string]>([
    ["a timer of the view of an event", "e: UIEvent", 'e.view!.setTimeout("g = () => 2")'],
    ["the document of an element", "e: HTMLElement", 'e.ownerDocument.write("<script>g = () => 2</script>")'],
    ["a timer of the view of a document", "e: HTMLElement", 'e.ownerDocument.defaultView!.setTimeout("g = () => 2")'],
    ["a member of `any`", "e: any", 'e.view.setTimeout("g = () => 2")'],
    ["a key", "e: Document", 'e["write"]("<script>g = () => 2</script>")'],
    ["a key in a constant", "e: Document", 'const k = "write"; e[k]("<script>g = () => 2</script>")'],
    ["a pattern", "e: Document", 'const { write } = e; write("<script>g = () => 2</script>")'],
    ["a pattern with another name", "e: Document", 'const { write: w } = e; w("<script>g = () => 2</script>")'],
    ["a pattern in the parameter", "{ write }: Document", 'write("<script>g = () => 2</script>")'],
    ["a pattern that is assigned", "e: Document", 'let w: (html: string) => void; ({ write: w } = e); w("<script>g = () => 2</script>")'],
    ["a pattern that is assigned by the same name", "e: Document", 'let write: (html: string) => void; ({ write } = e); write("<script>g = () => 2</script>")'],
    ["a pattern inside another one", "e: { d: Document }", 'let w: (html: string) => void; ({ d: { write: w } } = e); w("<script>g = () => 2</script>")'],
    ["a pattern under a key", "e: Document", 'const k = "write"; const { [k]: w } = e; w("<script>g = () => 2</script>")'],
    ["a pattern under a text", "e: Document", 'const { "write": w } = e; w("<script>g = () => 2</script>")'],
    ["a pattern on `any`", "e: any", 'const { ownerDocument: { write } } = e; write("<script>g = () => 2</script>")'],
    ["an object that may be missing", "e: Document | undefined", 'e?.write("<script>g = () => 2</script>")'],
    ["one of two types", "e: Document | { write(text: string): void }", 'e.write("<script>g = () => 2</script>")'],
    ["a type that is not known, under `@ts-ignore`", "\n// @ts-ignore\ne: Missing", 'e.write("<script>g = () => 2</script>")'],
    ["a type parameter", "e: T", 'e.write("<script>g = () => 2</script>")'],
    ["a type of the program that extends one of the page", "e: Mine", 'e.write("<script>g = () => 2</script>")'],
  ])("is said for one such file beside a module that is given an object of the page: %s", async (_name, parameter, body) => {
    const files = { "a.ts": SCRIPT, "b.ts": `interface Mine extends Document { readonly mine?: number }\nexport function h<T extends Document>(${parameter}): void { ${body} }\n` }
    expect(await entries(files, { lib: ["esnext", "dom"] })).toEqual({ "a.ts": [note("a.ts")] })
    const page = pageOf({ "a.ts": SCRIPT, "b.ts": `${files["b.ts"].replace("export ", "")}h(${/^[^:]*: (?:Document|Mine|T$|Missing)/.test(parameter) ? "document" : "{ view: window, ownerDocument: document, d: document }"} as any)\n` })
    expect(page).toBe(2)
  })
  it.each<[string, string, string]>([
    ["a key of two texts", 'export function h(e: Document, k: "write" | "writeln"): void { e[k]("<script>g = () => 2</script>") }', 'h(document, "write")'],
    ["a key of the document", 'export function h(e: Document, k: keyof Document): void { (e[k] as (t: string) => void)("<script>g = () => 2</script>") }', 'h(document, "write")'],
    ["a generic key", 'export function h<K extends keyof Document>(e: Document, k: K): void { (e[k] as unknown as (t: string) => void)("<script>g = () => 2</script>") }', 'h(document, "write")'],
    ["a pattern under a key of two texts", 'export function h(e: Document, k: "write" | "writeln"): void { const { [k]: w } = e; w("<script>g = () => 2</script>") }', 'h(document, "write")'],
    ["an assigned pattern with a default inside another one", 'export function h(e: { d?: Document }): void { let w: (t: string) => void; ({ d: { write: w } = { write: (_t: string): void => {} } } = e); w("<script>g = () => 2</script>") }', "h({ d: document })"],
    ["an assigned pattern with a default in a list", 'export function h(e: readonly [Document?]): void { let w: (t: string) => void; [{ write: w } = { write: (_t: string): void => {} }] = e; w("<script>g = () => 2</script>") }', "h([document])"],
    ["a declared pattern with a default", 'export function h(e: { d?: Document }): void { const { d: { write: w } = { write: (_t: string): void => {} } } = e; w("<script>g = () => 2</script>") }', "h({ d: document })"],
    ["the pattern of a loop", 'export function h(e: readonly Document[]): void { let w: (t: string) => void = () => {}; for ({ write: w } of e) w("<script>g = () => 2</script>") }', "h([document])"],
    ["`Pick`", 'export function h(e: Pick<Document, "write">): void { e.write("<script>g = () => 2</script>") }', "h(document)"],
    ["`Omit`", 'export function h(e: Omit<Document, "close">): void { e.write("<script>g = () => 2</script>") }', "h(document)"],
    ["`eval` of a window", 'export function h(w: Window & typeof globalThis): void { w.eval("g = () => 2") }', "h(globalThis)"],
    ["`eval` by a pattern", 'export function h(w: Window & typeof globalThis): void { const { eval: r } = w; r("g = () => 2") }', "h(globalThis)"],
    ["`Function` of a window", 'export function h(w: typeof globalThis): void { w.Function("g = () => 2")() }', "h(globalThis)"],
    ["`Function` by a pattern", 'export function h(w: typeof globalThis): void { const { Function: F } = w; F("g = () => 2")() }', "h(globalThis)"],
    ["`eval` by the type of a key", 'export function h(w: typeof globalThis, k: "eval"): void { w[k]("g = () => 2") }', 'h(globalThis, "eval")'],
    ["a key that can be `eval`", 'export function h(w: typeof globalThis, k: "eval" | "escape"): void { w[k]("g = () => 2") }', 'h(globalThis, "eval")'],
    ["`Reflect.get`", 'export function h(e: Document): void { const w: (t: string) => void = Reflect.get(e, "write"); w("<script>g = () => 2</script>") }', "h(document)"],
    ["`Object.values`", 'export function h(e: Window): void { const [r] = Object.values(e) as [(t: string) => void]; r("g = () => 2") }', "h({ setTimeout: globalThis.setTimeout })"],
    ["`Reflect.set`", 'export function h(e: Window): void { Reflect.set(e, "g", () => 2) }', "h(globalThis)"],
    ["`Object.assign`", "export function h(e: Window): void { Object.assign(e, { g: () => 2 }) }", "h(globalThis)"],
    ["`this`", 'export function h(this: Window): void { this.setTimeout("g = () => 2") }', "h.call(globalThis)"],
    ["the rest of an object", 'export function h(e: Document): void { const { close, ...rest } = e; rest.write("<script>g = () => 2</script>") }', "h(document)"],
    ["`in`", 'export function h(e: Document): void { if ("write" in e) e.write("<script>g = () => 2</script>") }', "h(document)"],
    ["`bind`", 'export function h(e: Document): void { const w = e.write.bind(e); w("<script>g = () => 2</script>") }', "h(document)"],
    ["another type", 'export function h(e: Document): void { const d: { write(t: string): void } = e; d.write("<script>g = () => 2</script>") }', "h(document)"],
    ["a parameter of another type", 'export function h(e: Document): void { const put = (d: { write(t: string): void }): void => d.write("<script>g = () => 2</script>"); put(e) }', "h(document)"],
    ["a cast to another type", 'export function h(e: Document): void { (e as unknown as { write(t: string): void }).write("<script>g = () => 2</script>") }', "h(document)"],
    ["the elements under another type", 'export function h(e: readonly Document[]): void { for (const d of e as readonly { write(t: string): void }[]) d.write("<script>g = () => 2</script>") }', "h([document])"],
    ["`any` under a type", 'export function h(e: any): void { const d: { write(t: string): void } = e; d.write("<script>g = () => 2</script>") }', "h(document)"],
    ["the descriptor of a member under another type", 'type F = (s: string) => () => number\nexport function h(): void { const F = Object.values<F>(Object.getOwnPropertyDescriptor(Object.getPrototypeOf((): number => 0), "con" + "structor") as {})[0]; if (F !== undefined) F("g = () => 2")() }', "h()"],
    ["a key that a cast calls by another name", 'type H = { x: (s: string) => () => number }\nexport function h(): void { const k = ("con" + "structor") as "x"; const f = (Object.getPrototypeOf((): number => 0) as H)[k]; f("g = () => 2")() }', "h()"],
  ])("is said for one such file beside a module that takes from an object of the page or of the language: %s", async (_name, text, call) => {
    expect(await entries({ "a.ts": SCRIPT, "b.ts": `${text}\n` }, { lib: ["esnext", "dom"] })).toEqual({ "a.ts": [note("a.ts")] })
    expect(pageOf({ "a.ts": SCRIPT, "b.ts": `${text.replace("export ", "")}\n${call}\n` })).toBe(2)
  })
  it.each<[string, string]>([
    ["a pattern on a window", "export function h(w: Window & typeof globalThis): void { const { globalThis: x } = w; void x }\n"],
    ["a document that is only held", "export function h(e: Document): void { void e }\n"],
    ["a module whose text is in its name", 'export const y = (): Promise<unknown> => import("data:text/javascript,globalThis.g=()=>2")\n'],
  ])("is said also where the names of the file stay, or the page of these tests cannot tell: %s", async (_name, text) => {
    expect(await entries({ "a.ts": SCRIPT, "b.ts": text }, { lib: ["esnext", "dom"] })).toEqual({ "a.ts": [note("a.ts")] })
  })
  it.each<[string, Files]>([
    ["a value that a package declares", { "b.ts": 'import { given } from "pkg"\nexport const y = given\n', "p.d.ts": 'declare module "pkg" { export const given: number }\n' }],
    ["a type of a declaration file", { "b.ts": 'export function h(x: Given): void { x.run("g = () => 2") }\n', "p.d.ts": "interface Given { run(text: string): void }\n" }],
  ])("is said for one such file beside %s", async (_name, files) => {
    expect(await entries({ "a.ts": SCRIPT, ...files }, { lib: ["esnext", "dom"] })).toEqual({ "a.ts": [note("a.ts")] })
  })
  it("is said for one such file that declares a member of the page once more", async () => {
    const files = { "a.ts": `${SCRIPT}interface Document { write(text: string): void }\n`, "b.ts": 'function h(e: Document): void { e.write("<script>g = () => 2</script>") }\n' }
    expect(await entries({ ...files, "b.ts": `export ${files["b.ts"]}` }, { lib: ["esnext", "dom"] })).toEqual({ "a.ts": [note("a.ts")] })
    expect(pageOf({ ...files, "b.ts": `${files["b.ts"]}h(document)\n` })).toBe(2)
  })
  // Here no type of the page has a name in the code: only the values have one.
  it.each<[string, string, string]>([
    ["a member", "Document", 'e.write("<script>g = () => 2</script>")'],
    ["the object under another type", "Document", '/** @type {{ write(text: string): void }} */ const d = e; d.write("<script>g = () => 2</script>")'],
    ["the object in a list", "readonly Document[]", 'for (const d of e) d.write("<script>g = () => 2</script>")'],
    ["a pattern", "Document", 'const { write } = e; write("<script>g = () => 2</script>")'],
    ["a pattern in a pattern", "{ d: Document }", 'const { d: { write: w } } = e; w("<script>g = () => 2</script>")'],
    ["`any`", "any", 'e.write("<script>g = () => 2</script>")'],
    ["`any` under a type", "any", '/** @type {{ write(text: string): void }} */ const d = e; d.write("<script>g = () => 2</script>")'],
    ["one of two types", "Document | { write(text: string): void }", 'e.write("<script>g = () => 2</script>")'],
  ])("is said for one such file beside a JavaScript module that is given an object of the page: %s", async (_name, type, body) => {
    const code = `/** @param {${type}} e @returns {void} */\nfunction h(e) { ${body} }\n`
    expect(await entries({ "a.ts": SCRIPT, "b.js": `${code}export { h }\n` }, { lib: ["esnext", "dom"], allowJs: true, checkJs: true })).toEqual({ "a.ts": [note("a.ts")] })
    expect(pageOf({ "a.ts": SCRIPT, "b.js": `${code}h(${type.startsWith("readonly") ? "[document]" : type.startsWith("{") ? "{ d: document }" : "document"})\n` })).toBe(2)
  })
  it("is not said for one such file with a class", async () => {
    expect(await entries({ "a.ts": `${SCRIPT}class C { v: number = 1\nset(): void { this.v = 2 } }\n` })).toEqual({})
  })
  it("is not said beside a module that reads JSON under a type", async () => {
    expect(await entries({ "a.ts": SCRIPT, "b.ts": 'type J = { a: number }\nexport function h(): number { const j = JSON.parse("{\\"a\\":1}") as J; return j.a }\n' }, { lib: ["esnext", "dom"] })).toEqual({})
  })
  it("is not said where the compiler makes modules of all files", async () => {
    expect(await entries({ "a.ts": SCRIPT, "b.ts": "const x: number = 1\n" }, { moduleDetection: "force" })).toEqual({})
  })
})
