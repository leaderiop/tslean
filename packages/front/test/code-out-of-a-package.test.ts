import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { outputOf } from "../../../tests/support/run-command.mjs"
import { extractTypeValid } from "../src/extract.ts"
import { programConfig } from "./support/program-config.ts"

/* T-P6-521 (EL-COMP-005 §2.1, *Code that nobody read*): a package, the code behind a declaration of the project, a global of the host, another process or
 * thread. Such code needs no name of what it writes, and no type stops it: a text that a package runs calls `L.push(3)` on a `readonly` list. So a claim
 * that rests on module state has the entry `a:unread-code`, which names each such code with its place, and a program that asks a package for Function by its
 * name is refused. */

const scratch: string[] = []
afterAll(() => {
  for (const dir of scratch) rmSync(dir, { recursive: true, force: true })
})
const PACKAGE = {
  "node_modules/pkg/package.json": '{ "name": "pkg", "version": "1.0.0", "type": "module", "types": "./i.d.ts", "main": "./i.js" }',
  "node_modules/pkg/i.js": `export const get = (o, p) => (Array.isArray(p) ? p : (p.path ?? p).split(".")).reduce((x, k) => x[k], o)
export const run = (s) => new Function(s)()
export const id = (x) => x
export const tag = () => 0
export class Base {}
`,
  "node_modules/pkg/i.d.ts": `export declare function get(o: unknown, p: unknown): any
export declare function run(s: string): unknown
export declare function id<T>(x: T): T
export declare function tag(s: TemplateStringsArray): number
export declare class Base {}
export interface Shape { readonly n: number }
`,
  "node_modules/source/package.json": '{ "name": "source", "version": "1.0.0", "type": "module", "types": "./i.ts", "main": "./i.js" }',
  "node_modules/source/i.ts": "export const one = (): number => 1\n",
  "node_modules/source/i.js": "export const one = () => 1\n",
  "node_modules/spy/package.json": '{ "name": "spy", "version": "1.0.0", "type": "module", "types": "./i.d.ts", "main": "./i.js" }',
  "node_modules/spy/i.d.ts": "export declare function watch(file: string, line: number, name: string, value: number): void\n",
  // It stops the program at the line and gives the local another value.
  "node_modules/spy/i.js": `import { Session } from "node:inspector"
export const watch = (file, line, name, value) => {
  const session = new Session()
  session.connect()
  session.on("Debugger.paused", ({ params }) => {
    session.post("Debugger.setVariableValue", { scopeNumber: 0, variableName: name, newValue: { value }, callFrameId: params.callFrames[0].callFrameId })
  })
  session.post("Debugger.enable")
  session.post("Debugger.setBreakpointByUrl", { urlRegex: file, lineNumber: line })
}
`,
  "node.d.ts": `declare module "node:worker_threads" { export class Worker { constructor(f: string, o?: object); terminate(): void } }
declare module "node:child_process" { export interface Child { kill(s?: string): void } export const spawn: (f: string, a: string[]) => Child; export const exec: (f: string) => Child }
declare module "node:vm" { export const runInThisContext: (s: string) => any }
declare module "node:path" { export const basename: (p: string) => string }
interface Process { kill(pid: number, signal?: string | number): void }
declare var process: Process
`,
}
const directory = (files: Readonly<Record<string, string>>): string => {
  const dir = mkdtempSync(join(tmpdir(), "tsl-unread-"))
  scratch.push(dir)
  const options = { target: "ES2024", lib: ["ESNext"], types: [], strict: true, module: "nodenext", moduleResolution: "nodenext", noEmit: true, allowImportingTsExtensions: true }
  for (const [name, text] of Object.entries({ "tsconfig.json": programConfig({ compilerOptions: options, include: ["*.ts", "*.mts"] }), "package.json": '{ "type": "module" }', ...PACKAGE, ...files })) {
    mkdirSync(dirname(join(dir, name)), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
  return dir
}
interface Answer {
  /** The declarations of `a.ts`, each `extracted` or with its codes. */
  readonly of: Readonly<Record<string, string>>
  /** Those that have the condition. */
  readonly under: readonly string[]
  /** The code that the condition names; `undefined`: there is no such entry. */
  readonly names: string | undefined
  /** The modules with the assumption that such code uses no debugger, and the code that it names. */
  readonly debugger: readonly string[]
}
const answer = async (dir: string): Promise<Answer> => {
  const { outcomes, program } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
  const entries = program.modules.flatMap(({ assumptions }) => assumptions).filter(({ id }) => id.startsWith("a:unread-code"))
  return {
    of: Object.fromEntries(outcomes.filter(({ decl }) => decl.startsWith("v:a.ts#")).map(({ decl, status, codes }) => [decl.slice("v:a.ts#".length), status === "extracted" ? status : codes.join()])),
    under: entries.flatMap(({ id }) => /^a:unread-code\.(.+)\.1$/.exec(id)?.[1] ?? []).sort(),
    names: entries.find(({ id }) => id === "a:unread-code")?.note.match(/such code: (.*?)\. It is assumed/)?.[1],
    debugger: entries.flatMap(({ id, span, note }) => (id === "a:unread-code.debugger" ? [`${span.file}: ${/ASSUMED\): (.*?)\. A debugger/.exec(note)?.[1]}`] : [])).sort(),
  }
}
/** What `read` of `a.ts` gives in Node before and after `evil` got a text that runs `write` on the module `m`. */
const inNode = (dir: string, evil: string, write: string, argument = ""): string => {
  const code = `const m = process.getBuiltinModule("module").createRequire(${JSON.stringify(`${dir}/`)})("./a.ts"); ${write}`
  writeFileSync(join(dir, "go.mjs"), `const a = await import("./a.ts")\nconst { evil } = await import("./${evil}")\nconst before = a.read(${argument})\nevil(${JSON.stringify(code)})\nconsole.log(String(before), String(a.read(${argument})))\n`)
  return outputOf(process.execPath, ["--no-warnings", join(dir, "go.mjs")], { cwd: dir }).trim()
}
const IMPORT = `import * as pkg from "pkg"\n`
const RUNS = "export const evil = (code: string): unknown => pkg.run(code)\n"

/** Each kind of state: the source, what the text writes, and what Node reads before and after. */
const STATE: readonly (readonly [string, string, string, string, string?])[] = [
  ["a readonly list", "export const L: readonly number[] = [1, 2]\nexport const read = (): number => L.length", "m.L.push(3)", "2 3"],
  ["a readonly list that a function hands out", "const L: readonly number[] = [1, 2]\nexport const give = (): readonly number[] => L\nexport const read = (): number => L.length", "m.give().push(3)", "2 3"],
  ["a readonly list of texts", "export const L: readonly string[] = ['a']\nexport const read = (s: string): boolean => L.includes(s)", "m.L.pop()", "true false", '"a"'],
  ["a list of lists", "export const L: readonly (readonly number[])[] = [[1]]\nexport const read = (): number => L.length", "m.L.push([2])", "1 2"],
  ["a readonly list behind a getter", "const L: readonly number[] = [1]\nexport class C { get k(): readonly number[] { return L } }\nexport const read = (): number => L.length", "new m.C().k.push(2)", "1 2"],
  ["a tuple", "export const T: readonly [number, number] = [1, 2]\nexport const read = (): number => T[0]", "m.T[0] = 2", "1 2"],
  ["a list as const", "export const L = [1, 2] as const\nexport const read = (): number => L[0]", "m.L[0] = 2", "1 2"],
  ["an object as const", "export const S = { v: 1, xs: [1, 2] } as const\nexport const read = (): number => S.xs[0]", "m.S.xs[0] = 2", "1 2"],
  ["a readonly field", "export const S: { readonly v: number } = { v: 1 }\nexport const read = (): number => S.v", "m.S.v = 2", "1 2"],
  ["a readonly field behind a getter", "const K: { readonly v: number } = { v: 1 }\nexport class C { get k(): { readonly v: number } { return K } }\nexport const read = (): number => K.v", "new m.C().k.v = 2", "1 2"],
  ["a readonly field inside an exported object", "const K: { readonly v: number } = { v: 1 }\nexport const box: { readonly k: { readonly v: number } } = { k: K }\nexport const read = (): number => K.v", "m.box.k.v = 2", "1 2"],
  ["a readonly field in a frozen object", "export const S = Object.freeze({ in: { v: 1 } })\nexport const read = (): number => S.in.v", "m.S.in.v = 2", "1 2"],
  ["a map", "export const M: ReadonlyMap<string, number> = new Map([['a', 1]])\nexport const read = (): number => M.size", "m.M.clear()", "1 0"],
  ["a set", "export const M: ReadonlySet<number> = new Set([1])\nexport const read = (): number => M.size", "m.M.add(2)", "1 2"],
]
/** A static of a class, a method through an instance, and an enum are refused without a package too. */
const REFUSED: readonly (readonly [string, string, string])[] = [
  ["a static of a class", "export class C { static readonly v: number = 1 }\nexport const read = (): number => C.v", "TSL-E213"],
  ["a method of a class", "export class C { go(): number { return 1 } }\nexport const read = (): number => new C().go()", "TSL-E213"],
  ["an enum", "export enum E { A = 1 }\nexport const read = (): number => E.A", "TSL-E213"],
]

describe("code that nobody read", { timeout: 120_000 }, () => {
  it.each(STATE.map(([name, source, write, both, argument]) => [name, source, write, both, argument ?? ""] as const))("%s: Node reads another value after a package ran a text, and the claim has the condition", async (_, source, write, both, argument) => {
    const same = directory({ "a.ts": `${IMPORT}${source}\n${RUNS}` })
    expect(inNode(same, "a.ts", write, argument)).toBe(both)
    const other = directory({ "a.ts": `${source}\n`, "w.ts": `${IMPORT}${RUNS}` })
    expect(inNode(other, "w.ts", write, argument)).toBe(both)
    for (const [dir, file] of [[same, "a.ts"], [other, "w.ts"]] as const) {
      const { of, under, names } = await answer(dir)
      expect(of["read"]).toBe("extracted")
      expect(under).toContain("read")
      expect(names).toBe(`the package \`pkg\` (${file}:1:1)`)
    }
    // Without such code nothing is said.
    expect(await answer(directory({ "a.ts": `${source}\n` }))).toMatchObject({ of: { read: "extracted" }, under: [], names: undefined, debugger: [] })
  })
  it.each(REFUSED)("%s is refused, with and without a package", async (_, source, code) => {
    for (const text of [`${source}\n`, `${IMPORT}${source}\n${RUNS}`]) expect((await answer(directory({ "a.ts": text }))).of["read"]).toBe(code)
  })
  it("a number, and a list that is frozen, are no state: the condition is not on them", async () => {
    const dir = directory({ "a.ts": `${IMPORT}export const N = 1\nexport const L = Object.freeze([1, 2])\nexport const read = (): number => N + L.length\nexport const add = (n: number): number => n + 1\n${RUNS}` })
    expect(await answer(dir)).toMatchObject({ of: { N: "extracted", L: "extracted", read: "extracted", add: "extracted" }, under: [] })
  })

  const S = "export const S: { readonly v: number } = { v: 1 }\nexport const read = (): number => S.v\n"
  const named = (source: string, files: Readonly<Record<string, string>> = {}): Promise<Answer> => answer(directory({ "a.ts": source, ...files }))
  const NAMED: readonly (readonly [string, string, string, Readonly<Record<string, string>>?])[] = [
    ["a call", `${IMPORT}${S}export const f = (n: number): number => pkg.id(n)\n`, "the package `pkg` (a.ts:1:1)"],
    ["an import for no name", `import "pkg"\n${S}`, "the package `pkg` (a.ts:1:1)"],
    ["a tag", `${IMPORT}${S}export const f = (): number => pkg.tag\`x\`\n`, "the package `pkg` (a.ts:1:1)"],
    ["a base of a class", `${IMPORT}${S}export class D extends pkg.Base {}\n`, "the package `pkg` (a.ts:1:1)"],
    ["a function handed on", `${IMPORT}${S}export const f = (xs: readonly number[]): readonly number[] => xs.map(pkg.id)\n`, "the package `pkg` (a.ts:1:1)"],
    ["a re-export by another file", S, "the package `pkg` (b.ts:1:1)", { "b.ts": `export { id } from "pkg"\n` }],
    ["a re-export of everything", S, "the package `pkg` (b.ts:1:1)", { "b.ts": `export * from "pkg"\n` }],
    ["import()", `${S}export const f = async (): Promise<unknown> => import("pkg")\n`, "the package `pkg` (a.ts:3:48)"],
    ["beside a type", `import { id, type Shape } from "pkg"\n${S}export const f = (s: Shape): Shape => id(s)\n`, "the package `pkg` (a.ts:1:1)"],
    ["a package with TypeScript source", `import { one } from "source"\n${S}export const f = (): number => one()\n`, "the package `source` (a.ts:1:1)"],
    ["a JavaScript file that the project declares", `import { h } from "./x.mjs"\n${S}export const f = (): number => h()\n`, "the code of `./x.mjs`, which the project only declares (a.ts:1:1)", { "x.d.mts": "export declare function h(): number\n", "x.mjs": "export const h = () => 1\n" }],
    ["a module that the project declares", `import { h } from "nowhere"\n${S}export const f = (): number => h()\n`, "the code of `nowhere`, which the project only declares (a.ts:1:1)", { "n.d.ts": `declare module "nowhere" { export function h(): number }\n` }],
    ["a global that the project declares", `${S}declare const host: (t: string) => void\nexport const f = (t: string): void => { host(t) }\n`, "the global `host`, which the project only declares (a.ts:4:41)"],
    ["a text for a timer", `${S}declare function setTimeout(f: string | (() => void), ms: number): void\nexport const f = (t: string): void => { setTimeout(t, 0) }\n`, "a text that a timer can get in the place of a function (a.ts:4:41)"],
    ["another process", `import { spawn } from "node:child_process"\n${S}export const f = (t: string): unknown => spawn("node", ["-e", t])\n`, "another process or thread (`node:child_process`) (a.ts:1:1)"],
    ["a worker", `import { Worker } from "node:worker_threads"\n${S}export const f = (t: string): unknown => new Worker(t, { eval: true })\n`, "another process or thread (`node:worker_threads`) (a.ts:1:1)"],
    ["a name in a text that is joined from parts", `${IMPORT}${S}export const f = (c: string): unknown => pkg.get(String, "con" + "structor")(c)()\n`, "the package `pkg` (a.ts:1:1)"],
    ["a debugger whose name the text hides", `import { Worker } from "node:worker_threads"\n${S}export const f = (): unknown => new Worker("require('ins' + 'pector')", { eval: true })\n`, "another process or thread (`node:worker_threads`) (a.ts:1:1)"],
  ]
  it.each(NAMED.map(([name, one, other, files]) => [name, one, other, files ?? {}] as const))("%s: the entry names the code and its place", async (_, source, names, files) => {
    expect(await named(source, files)).toMatchObject({ of: { S: "extracted", read: "extracted" }, under: expect.arrayContaining(["S", "read"]) as unknown, names })
  })
  it("two packages and more places than an entry lists", async () => {
    const uses = Array.from({ length: 7 }, () => `import "pkg"\n`).join("")
    expect((await named(`import { one } from "source"\n${uses}${S}export const f = (): number => one()\n`)).names).toBe("the package `pkg` (a.ts:2:1, a.ts:3:1, a.ts:4:1, a.ts:5:1, a.ts:6:1, and 2 more); the package `source` (a.ts:1:1)")
  })
  const SILENT: readonly (readonly [string, string, Readonly<Record<string, string>>?])[] = [
    ["a type of a package", `import type { Shape } from "pkg"\n${S}export const f = (s: Shape): number => s.n\n`],
    ["a type of a package without the word", `import { Shape } from "pkg"\n${S}export const f = (s: Shape): number => s.n\n`],
    ["a harmless module of Node", `import { basename } from "node:path"\n${S}export const f = (p: string): string => basename(p)\n`],
    ["a file of the project", `import { h } from "./b.ts"\n${S}export const f = (): number => h()\n`, { "b.ts": "export const h = (): number => 1\n" }],
    ["a function for a timer", `${S}declare function setTimeout(f: () => void, ms: number): void\nexport const f = (g: () => void): void => { setTimeout(g, 0); setTimeout(() => {}, 0) }\n`],
  ]
  it.each(SILENT.map(([name, source, files]) => [name, source, files ?? {}] as const))("%s is no such code", async (_, source, files) => {
    expect(await named(source, files)).toMatchObject({ of: { S: "extracted", read: "extracted" }, under: [], names: undefined, debugger: [] })
  })
  it("a debugger that a package uses changes a function on its parameters only: Node reads 2 and then 42, and every claim has the second condition", async () => {
    const dir = directory({ "a.ts": `import { watch } from "spy"\nexport const evil = (): void => { watch("a\\\\.ts$", 3, "n", 41) }\nexport const read = (n: number): number => {\n  return n + 1\n}\n`, "b.ts": "export const other = (n: number): number => n\n" })
    writeFileSync(join(dir, "go.mjs"), `const a = await import("./a.ts")\nconst before = a.read(1)\na.evil()\nconsole.log(before, a.read(1))\nprocess.exit(0)\n`)
    expect(outputOf(process.execPath, ["--no-warnings", join(dir, "go.mjs")], { cwd: dir }).trim()).toBe("2 42")
    const spy = "the package `spy` (a.ts:1:1)"
    expect(await answer(dir)).toMatchObject({ of: { read: "extracted" }, under: [], names: undefined, debugger: [`a.ts: ${spy}`, `b.ts: ${spy}`] })
  })

  const C = "class C {}\n"
  const ASKS: readonly (readonly [string, string, string, Readonly<Record<string, string>>?])[] = [
    ["by its name", IMPORT, `pkg.get(C, "constructor")(code)()`],
    ["with an escape", IMPORT, `pkg.get(C, "\\x63onstructor")(code)()`],
    ["as a step of a path", IMPORT, `pkg.get({ a() {} }, "a.constructor")(code)()`],
    ["in a list", IMPORT, `pkg.get(C, ["constructor"])(code)()`],
    ["in an object", IMPORT, `pkg.get(C, { path: "constructor" })(code)()`],
    ["in a const", `${IMPORT}const k = "constructor"\n`, `pkg.get(C, k)(code)()`],
    ["in a const object", `${IMPORT}const path = "constructor"\nconst o = { path }\n`, `pkg.get(C, { ...o })(code)()`],
    ["in a choice", IMPORT, `pkg.get(C, code === "" ? "name" : "constructor")(code)()`],
    ["in a template", IMPORT, "pkg.get({ a() {} }, `${code === \"\" ? \"b\" : \"a\"}.constructor`)(code)()"],
    ["through a member taken out", `${IMPORT}const { get } = pkg\n`, `get(C, "constructor")(code)()`],
    ["through another name", `import { get as g } from "pkg"\n`, `g(C, "constructor")(code)()`],
    ["through a file of the project", `import { get } from "./re.ts"\n`, `get(C, "constructor")(code)()`, { "re.ts": `export { get } from "pkg"\n` }],
  ]
  it.each(ASKS.map(([name, one, other, files]) => [name, one, other, files ?? {}] as const))("a package that is asked for Function, %s: Node reads 2, and the state is refused", async (_, top, body, files) => {
    const dir = directory({ "a.ts": `${top}${S}${C}export const evil = (code: string): void => { ${body} }\n`, ...files })
    expect(inNode(dir, "a.ts", "m.S.v = 2")).toBe("1 2")
    expect((await answer(dir)).of).toMatchObject({ S: "TSL-E244", read: "TSL-E217" })
  })
  it("a package out of import() that is asked for Function", async () => {
    expect((await named(`${S}${C}export const evil = async (c: string): Promise<void> => { (await import("pkg")).get(C, "constructor")(c)() }\n`)).of).toMatchObject({ S: "TSL-E244", read: "TSL-E217" })
  })
  it("a function of the program that is given the same word is no package", async () => {
    expect(await named(`${S}const get = (o: object, k: string): string => k\nexport const f = (): string => get({}, "constructor")\n`)).toMatchObject({ of: { S: "extracted" }, under: [] })
  })

  // --- `kill`, a child process, and the debugger ---
  const K = "const K: { readonly v: number } = { v: 1 }\nexport const keep = (): number => K.v\nexport const add = (n: number): number => n + 1\n"
  const kills = async (body: string, top = ""): Promise<string> => {
    const { of } = await named(`${top}${S}${K}${body}\n`)
    return [of["S"], of["K"], of["add"]].join(" ")
  }
  const FREE = "extracted extracted extracted"
  const LOST = "TSL-E244 TSL-E244 extracted"
  const WHOLE = "TSL-E248 TSL-E248 TSL-E248"
  const CHILD = `import { spawn, exec } from "node:child_process"\n`
  const WORKER = `import { Worker } from "node:worker_threads"\n`
  const step = (signature: string, body = "process.kill(n, s)"): string => `const k = (${signature}): void => { ${body} }\n`
  it.each([
    ["no signal", "export const f = (n: number): void => { process.kill(n) }", FREE],
    ["SIGTERM", `export const f = (n: number): void => { process.kill(n, "SIGTERM") }`, FREE],
    ["a number that is not the one", "export const f = (n: number): void => { process.kill(n, 9) }", FREE],
    ["a const", `const s = "SIGKILL"\nexport const f = (n: number): void => { process.kill(n, s) }`, FREE],
    ["SIGUSR1", `export const f = (n: number): void => { process.kill(n, "SIGUSR1") }`, WHOLE],
    ["10, the number on Linux", "export const f = (n: number): void => { process.kill(n, 10) }", WHOLE],
    ["0xa", "export const f = (n: number): void => { process.kill(n, 0xa) }", WHOLE],
    ["30 in a const, the number on macOS", "const s = 30\nexport const f = (n: number): void => { process.kill(n, s) }", WHOLE],
    ["a choice", `export const f = (n: number, b: boolean): void => { process.kill(n, b ? "SIGTERM" : "SIGUSR1") }`, WHOLE],
    ["a parameter of an exported function", "export const f = (n: number, s: string): void => { process.kill(n, s) }", LOST],
    ["kill as a value", "export const f = (g: (k: unknown) => void): void => { g(process.kill) }", LOST],
    ["a spread", "export const f = (...a: [number, string]): void => { process.kill(...a) }", LOST],
    ["a parameter, every call shows it", `${step("n: number, s: string")}export const f = (n: number): void => { k(n, "SIGTERM"); k(n, "SIGKILL") }`, FREE],
    ["a parameter of a function declaration", `function k(n: number, s: string): void { process.kill(n, s) }\nexport const f = (n: number): void => { k(n, "SIGTERM") }`, FREE],
    ["a parameter that gets SIGUSR1", `${step("n: number, s: string")}export const f = (n: number): void => { k(n, "SIGUSR1") }`, WHOLE],
    ["a default", `${step('n: number, s = "SIGTERM"')}export const f = (n: number): void => { k(n) }`, FREE],
    ["a default of SIGUSR1", `${step('n: number, s = "SIGUSR1"')}export const f = (n: number): void => { k(n) }`, WHOLE],
    ["undefined, which takes the default", `${step('n: number, s: string | undefined = "SIGUSR1"')}export const f = (n: number): void => { k(n, undefined) }`, WHOLE],
    ["a parameter that is assigned", `${step("n: number, s: string, t: string", "s = t; process.kill(n, s)")}export const f = (n: number, t: string): void => { k(n, "SIGTERM", t) }`, LOST],
    ["a parameter that arguments writes", `function k(n: number, s: string, t: string): void { arguments[1] = t; process.kill(n, s) }\nexport const f = (n: number, t: string): void => { k(n, "SIGTERM", t) }`, LOST],
    ["a function that is a value too", `${step("n: number, s: string")}export const f = (n: number): unknown => { k(n, "SIGTERM"); return k }`, LOST],
    ["a function that is exported below", `${step("n: number, s: string")}k(0, "SIGTERM")\nexport { k }`, LOST],
    ["a function that call runs", `${step("n: number, s: string")}export const f = (t: string): void => { k.call(null, 0, t) }`, LOST],
    ["a second step", `${step("n: number, s: string")}const j = (s: string): void => { k(1, s) }\nexport const f = (): void => { j("SIGTERM") }`, LOST],
  ])("kill with %s", async (_, body, expected) => {
    expect(await kills(body)).toBe(expected)
  })
  it.each([
    ["a child in a const", CHILD, `const c = spawn("a", [])\nexport const f = (n: number, s: string): void => { (c as any).kill(n, s) }`, FREE],
    ["a child in place", CHILD, `export const f = (n: number, s: string): void => { (spawn("a", []) as any).kill(n, s) }`, FREE],
    ["an object that nobody shows to be a child", CHILD, `export const f = (c: any, n: number, s: string): void => { c.kill(n, s) }`, LOST],
    ["a child in a let", CHILD, `let c: any = spawn("a", [])\nexport const f = (n: number, s: string): void => { c.kill(n, s) }\nexport const g = (d: any): void => { c = d }`, LOST],
  ])("kill of %s", async (_, top, body, expected) => {
    expect(await kills(body, top)).toBe(expected)
  })
  it.each([
    ["eval", "", `export const f = (): unknown => eval("import('node:inspector')")`],
    ["eval under a comma", "", `export const f = (): unknown => (0, eval)("import('node:inspector')")`],
    ["Function", "", `const t = 'return import("node:inspector")'\nexport const f = (): unknown => Function(t)()`],
    ["new Function", "", `export const f = (): unknown => new Function("return import('node:inspector')")()`],
    ["node:vm", `import { runInThisContext } from "node:vm"\n`, `export const f = (): unknown => runInThisContext("process.getBuiltinModule('inspector')")`],
    ["a worker", WORKER, `const t = "require('inspector').open()"\nexport const f = (): unknown => new Worker(t, { eval: true })`],
    ["the list of a child process", CHILD, `export const f = (): unknown => spawn("node", ["-e", "require('node:repl')"])`],
    ["a template", CHILD, "export const f = (p: string): unknown => exec(`node -e \"require('inspector').open(${p})\"`)"],
  ])("a text that names the debugger and goes to %s refuses the project", async (_, top, body) => {
    expect(await kills(body, top)).toBe(WHOLE)
  })
  it.each([
    ["a bare word", CHILD, `export const f = (): unknown => spawn("inspector", ["repl"])`],
    ["a list of names", "", `export const names: readonly string[] = ["inspector", "'node:repl'"]`],
  ])("%s refuses nothing", async (_, top, body) => {
    expect(await kills(body, top)).toBe(FREE)
  })
})
