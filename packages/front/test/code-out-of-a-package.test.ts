import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { outputOf } from "../../../tests/support/run-command.mjs"
import { extractTypeValid } from "../src/extract.ts"
import { NODE_GLOBAL_MEMBERS } from "../src/lower/node-global-members.ts"
import { shareChecker } from "./support/kept-checker.ts"
import { programConfig } from "./support/program-config.ts"

shareChecker()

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
interface Process { kill(pid: number, signal?: string | number): void; env: Record<string, string>; stdout: { write(s: string): void; ext(): void }; versions: { node: string } }
declare var process: Process
`,
}
const OPTIONS = { target: "ES2024", lib: ["ESNext"], types: [], strict: true, module: "nodenext", moduleResolution: "nodenext", noEmit: true, allowImportingTsExtensions: true }
const directory = (files: Readonly<Record<string, string>>): string => {
  const dir = mkdtempSync(join(tmpdir(), "tsl-unread-"))
  scratch.push(dir)
  for (const [name, text] of Object.entries({ "tsconfig.json": programConfig({ compilerOptions: OPTIONS, include: ["*.ts", "*.mts"] }), "package.json": '{ "type": "module" }', ...PACKAGE, ...files })) {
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
    names: entries.find(({ id }) => id === "a:unread-code")?.note.match(/such code: (.*)$/)?.[1],
    debugger: entries.flatMap(({ id, span, note }) => (id === "a:unread-code.debugger" ? [`${span.file}: ${/such code: (.*)$/.exec(note)?.[1]}`] : [])).sort(),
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

/** What `x` of `a.ts` is before and after its `f` ran in Node. */
const ranInNode = (dir: string): string => {
  writeFileSync(join(dir, "go.mjs"), `const a = await import("./a.ts")\nconst before = a.read()\nawait a.f()\nconsole.log(before, a.read())\n`)
  return outputOf(process.execPath, ["--no-warnings", join(dir, "go.mjs")], { cwd: dir }).trim()
}
const L = "export const L: readonly number[] = [1, 2]\nexport const read = (): number => L.length\nexport const K = 5\n"
const DTS = "export declare function h(): unknown\n"
const F = "export const f = (): unknown => h()\n"
const PUSH = "export const h = () => L.push(3)\n"
const REQUIRE = `import { createRequire } from "node:module"\nconst require = createRequire(import.meta.url)\n`
/** The JavaScript behind a declaration, which loads `a.ts`: the source, the files, what Node reads before and after, and what the message says. */
const LOADS: Readonly<Record<string, readonly [source: string, files: Readonly<Record<string, string>>, node: string, says: string]>> = {
  "an import beside `x.d.mts`": [`import { h } from "./x.mjs"\n${L}${F}`, { "x.d.mts": DTS, "x.mjs": `import { L } from "./a.ts"\n${PUSH}` }, "2 3", "the code of `./x.mjs` (a.ts:1:19) can write, and the model does not run that code: it loads a.ts (x.mjs:1:14)"],
  "an import beside `x.d.ts`": [`import { h } from "./x.js"\n${L}${F}`, { "x.d.ts": DTS, "x.js": `import * as a from "./a.ts"\nexport const h = () => a.L.push(3)\n` }, "2 3", "it loads a.ts (x.js:1:15)"],
  "`import()`": [`import { h } from "./x.mjs"\n${L}${F}`, { "x.d.mts": DTS, "x.mjs": `export const h = async () => (await import("./a.ts")).L.push(3)\n` }, "2 3", "it loads a.ts (x.mjs:1:37)"],
  "`require`": [`import { h } from "./x.cjs"\n${L}${F}`, { "x.d.cts": DTS, "x.cjs": `exports.h = () => require("./a.ts").L.push(3)\n` }, "2 3", "it loads a.ts (x.cjs:1:19)"],
  "`require` out of `createRequire`": [`import { h } from "./x.mjs"\n${L}${F}`, { "x.d.mts": DTS, "x.mjs": `${REQUIRE}export const h = () => require("./a.ts").L.push(3)\n` }, "2 3", "it loads a.ts (x.mjs:3:24)"],
  "a re-export": [`import { h } from "./x.mjs"\n${L}${F}`, { "x.d.mts": DTS, "x.mjs": `export { h } from "./y.mjs"\n`, "y.mjs": `export { L } from "./a.ts"\nimport { L } from "./a.ts"\n${PUSH}` }, "2 3", "it loads a.ts (y.mjs:1:14)"],
  "`declare module` with a file of the project behind it": [`import { h } from "me/x"\n${L}${F}`, { "package.json": '{ "name": "me", "type": "module", "exports": { "./x": "./lib/x.js" } }', "n.d.ts": `declare module "me/x" { export function h(): unknown }\n`, "lib/x.js": `import { L } from "../a.ts"\n${PUSH}` }, "2 3", "the code of `me/x` (a.ts:1:19) can write, and the model does not run that code: it loads a.ts (lib/x.js:1:14)"],
  "a name that is computed": [`import { h } from "./x.mjs"\n${L}${F}`, { "x.d.mts": DTS, "x.mjs": `const at = "./a"\nexport const h = async () => (await import(at + ".ts")).L.push(3)\n` }, "2 3", "it loads a file under a name that is computed, which can be any file of the project (x.mjs:2:37)"],
  "`createRequire` under another name": [`import { h } from "./x.mjs"\n${L}${F}`, { "x.d.mts": DTS, "x.mjs": `import { createRequire } from "node:module"\nconst load = createRequire(import.meta.url)\nexport const h = () => load("./a.ts").L.push(3)\n` }, "2 3", "under a name that is computed, which can be any file of the project (x.mjs:2:14)"],
  "a load between a regular expression and a template": [`import { h } from "./x.mjs"\n${L}${F}`, { "x.d.mts": DTS, "x.mjs": "const of = 4\nconst q = of / 2, r = /[`'\"]/\nconst t = `${{ q }.q}${`}`}`\nexport const h = async () => (await import(`./a.ts`)).L.push(q)\n" }, "2 3", "it loads a.ts (x.mjs:4:37)"],
  "a load after a regular expression with a quote, behind `if (…)`": [`import { h } from "./x.mjs"\n${L}${F}`, { "x.d.mts": DTS, "x.mjs": "if (true) /`/.test(\"\")\nexport const h = async () => (await import(\"./a.ts\")).L.push(3)\n" }, "2 3", "it loads a.ts (x.mjs:2:37)"],
  "a load after a regular expression with a quote, behind a block": [`import { h } from "./x.mjs"\n${L}${F}`, { "x.d.mts": DTS, "x.mjs": "{ } /`/.test(\"\")\nexport const h = async () => (await import(\"./a.ts\")).L.push(3)\n" }, "2 3", "it loads a.ts (x.mjs:2:37)"],
  "a load after a regular expression with a quote, behind `await`": [`import { h } from "./x.mjs"\n${L}${F}`, { "x.d.mts": DTS, "x.mjs": "const o = { a: { b: 1 } / 2, c: (1) / 2 }, w = async () => { await /`/ }\nexport const h = async () => (await import(\"./a.ts\")).L.push(3)\n" }, "2 3", "it loads a.ts (x.mjs:2:37)"],
  "`module[\"require\"]`": [`import { h } from "./x.cjs"\n${L}${F}`, { "x.d.cts": DTS, "x.cjs": `exports.h = () => module["require"]("./a.ts").L.push(3)\n` }, "2 3", "under a name that is computed, which can be any file of the project (x.cjs:1:19)"],
  "`require` taken out of `module`": [`import { h } from "./x.cjs"\n${L}${F}`, { "x.d.cts": DTS, "x.cjs": `const { require: load } = module\nexports.h = () => load.call(module, "./a.ts").L.push(3)\n` }, "2 3", "under a name that is computed, which can be any file of the project (x.cjs:1:27)"],
  "`createRequire` that is imported under another name": [`import { h } from "./x.mjs"\n${L}${F}`, { "x.d.mts": DTS, "x.mjs": `import { createRequire as make } from "node:module"\nconst load = make(import.meta.url)\nexport const h = () => load("./a.ts").L.push(3)\n` }, "2 3", "under a name that is computed, which can be any file of the project (x.mjs:2:14)"],
  "`createRequire` as a member of its module": [`import { h } from "./x.mjs"\n${L}${F}`, { "x.d.mts": DTS, "x.mjs": `import M from "module"\nconst load = M.createRequire(import.meta.url)\nexport const h = () => load("./a.ts").L.push(3)\n` }, "2 3", "under a name that is computed, which can be any file of the project (x.mjs:2:14)"],
  "`createRequire` out of `require`, with another name and a default": [`import { h } from "./x.cjs"\n${L}${F}`, { "x.d.cts": DTS, "x.cjs": `const { createRequire: make = 1 } = require("module")\nconst load = make(__filename)\nexports.h = () => load("./a.ts").L.push(3)\n` }, "2 3", "under a name that is computed, which can be any file of the project (x.cjs:2:14)"],
  "`createRequire` that another file gives on": [`import { h } from "./x.mjs"\n${L}${F}`, { "x.d.mts": DTS, "x.mjs": `import { make } from "./y.mjs"\nconst load = make(import.meta.url)\nexport const h = () => load("./a.ts").L.push(3)\n`, "y.mjs": `export { createRequire as make } from "node:module"\n` }, "2 3", "under a name that is computed, which can be any file of the project (y.mjs:1:34)"],
  "`createRequire`, called at once": [`import { h } from "./x.cjs"\n${L}${F}`, { "x.d.cts": DTS, "x.cjs": `exports.h = () => require("node:module").createRequire(__filename)("./a.ts").L.push(3)\n` }, "2 3", "under a name that is computed, which can be any file of the project (x.cjs:1:19)"],
  "`createRequire` of a module that an object holds": [`import { h } from "./x.cjs"\n${L}${F}`, { "x.d.cts": DTS, "x.cjs": `const o = {}\no.m = require("module")\nconst load = o.m.createRequire(__filename)\nexports.h = () => load("./a.ts").L.push(3)\n` }, "2 3", "under a name that is computed, which can be any file of the project (x.cjs:2:7)"],
  "`createRequire` itself under the name `require`": [`import { h } from "./x.cjs"\n${L}${F}`, { "x.d.cts": DTS, "x.cjs": `const { createRequire } = require("module")\n{\n  const require = createRequire\n  exports.h = () => require(__filename)("./a.ts").L.push(3)\n}\n` }, "2 3", "under a name that is computed, which can be any file of the project (x.cjs:3:19)"],
  "a module of two names, and a computed load after it": [`import { h } from "./x.cjs"\n${L}${F}`, { "x.d.cts": DTS, "x.cjs": `let M, N\nM = N = require("module")\nconst load = M.createRequire(__filename)\nexports.h = () => load("./a.ts").L.push(3)\nexports.g = (x) => require(x)\n` }, "2 3", "under a name that is computed, which can be any file of the project (x.cjs:2:9)"],
  "`createRequire` of a module that Node gives by its name": [`import { h } from "./x.cjs"\n${L}${F}`, { "x.d.cts": DTS, "x.cjs": `exports.h = () => process.getBuiltinModule("module").createRequire(__filename)("./a.ts").L.push(3)\n` }, "2 3", "under a name that is computed, which can be any file of the project (x.cjs:1:19)"],
  "`createRequire` of a module that is waited for": [`import { h } from "./x.mjs"\n${L}${F}`, { "x.d.mts": DTS, "x.mjs": `export const h = async () => (await import("module")).createRequire(import.meta.url)("./a.ts").L.push(3)\n` }, "2 3", "under a name that is computed, which can be any file of the project (x.mjs:1:30)"],
  "`module` handed to a function": [`import { h } from "./x.cjs"\n${L}${F}`, { "x.d.cts": DTS, "x.cjs": `const use = (m) => m.require("./a.ts")\nexports.h = () => use(module).L.push(3)\n` }, "2 3", "under a name that is computed, which can be any file of the project (x.cjs:2:23)"],
  "`module` in a list": [`import { h } from "./x.cjs"\n${L}${F}`, { "x.d.cts": DTS, "x.cjs": `const [m] = [module]\nexports.h = () => m.require("./a.ts").L.push(3)\n` }, "2 3", "under a name that is computed, which can be any file of the project (x.cjs:1:14)"],
  "`(module).require`": [`import { h } from "./x.cjs"\n${L}${F}`, { "x.d.cts": DTS, "x.cjs": `exports.h = () => (module).require("./a.ts").L.push(3)\n` }, "2 3", "under a name that is computed, which can be any file of the project (x.cjs:1:20)"],
  "a member of `module` under a computed name": [`import { h } from "./x.cjs"\n${L}${F}`, { "x.d.cts": DTS, "x.cjs": `const k = "require"\nexports.h = () => module[k]("./a.ts").L.push(3)\n` }, "2 3", "under a name that is computed, which can be any file of the project (x.cjs:2:19)"],
  "the class of `module`": [`import { h } from "./x.cjs"\n${L}${F}`, { "x.d.cts": DTS, "x.cjs": `exports.h = () => module.constructor._load(__dirname + "/a.ts", module).L.push(3)\n` }, "2 3", "under a name that is computed, which can be any file of the project (x.cjs:1:19)"],
  "the module that loaded this one": [`import { h } from "./x.cjs"\n${L}${F}`, { "x.d.cts": DTS, "x.cjs": `require("./y.cjs")\nexports.h = () => exports.z()\n`, "y.cjs": `module.parent.exports.z = () => module.parent.require("./a.ts").L.push(3)\n` }, "2 3", "under a name that is computed, which can be any file of the project (y.cjs:1:1)"],
  "the arguments of the file": [`import { h } from "./x.cjs"\n${L}${F}`, { "x.d.cts": DTS, "x.cjs": `const r = arguments[1]\nexports.h = () => r("./a.ts").L.push(3)\n` }, "2 3", "under a name that is computed, which can be any file of the project (x.cjs:1:11)"],
  "`getBuiltinModule` under another name": [`import { h } from "./x.cjs"\n${L}${F}`, { "x.d.cts": DTS, "x.cjs": `const { getBuiltinModule: g } = process\nexports.h = () => g("module").createRequire(__filename)("./a.ts").L.push(3)\n` }, "2 3", "under a name that is computed, which can be any file of the project (x.cjs:1:9)"],
  "`getBuiltinModule` of a joined name": [`import { h } from "./x.cjs"\n${L}${F}`, { "x.d.cts": DTS, "x.cjs": `exports.h = () => process.getBuiltinModule("mod" + "ule").createRequire(__filename)("./a.ts").L.push(3)\n` }, "2 3", "under a name that is computed, which can be any file of the project (x.cjs:1:27)"],
  "`getBuiltinModule` as a key": [`import { h } from "./x.cjs"\n${L}${F}`, { "x.d.cts": DTS, "x.cjs": `exports.h = () => process["getBuiltinModule"]("module").createRequire(__filename)("./a.ts").L.push(3)\n` }, "2 3", "under a name that is computed, which can be any file of the project (x.cjs:1:27)"],
  "`require` as a bundler makes it": [`import { h } from "./x.mjs"\n${L}${F}`, { "x.d.mts": DTS, "x.mjs": `import { createRequire as __make } from "node:module"\nconst require = __make(import.meta.url)\nexport const h = () => require("./a.ts").L.push(3)\n` }, "2 3", "it loads a.ts (x.mjs:3:24)"],
  "`require` out of a module that Node gives by its name": [`import { h } from "./x.mjs"\n${L}${F}`, { "x.d.mts": DTS, "x.mjs": `const require = ((process.getBuiltinModule("node:module"))).createRequire(import.meta.url)\nexport const h = () => require("./a.ts").L.push(3)\n` }, "2 3", "it loads a.ts (x.mjs:2:24)"],
}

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
  it.each(Object.entries(LOADS))("JavaScript that the project declares and that loads the project, %s: Node reads another list, and the list is refused", async (_, [source, files, node, says]) => {
    const dir = directory({ "a.ts": source, ...files })
    expect(ranInNode(dir)).toBe(node)
    const { outcomes, program } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
    const codes = Object.fromEntries(outcomes.map(({ decl, status, codes: of }) => [decl.slice(decl.indexOf("#") + 1), status === "extracted" ? status : of.join()]))
    expect(codes).toMatchObject({ L: "TSL-E244", read: "TSL-E217", K: "extracted" })
    expect(program.diagnostics.find(({ code }) => code === "TSL-E244")?.message).toContain(says)
  })
  /** What Node alone does not run: a build or an option comes before it. */
  const BUILT: Readonly<Record<string, Readonly<Record<string, string>>>> = {
    "the source of a file that the compiler makes": { "x.mjs": `import { L } from "./a.js"\n${PUSH}` },
    "a name without its ending, for a bundler": { "x.mjs": `import { L } from "./a"\n${PUSH}` },
    "the file through the one that was started": { "x.mjs": `import "./z.cjs"\nexport const h = () => 1\n`, "z.cjs": `exports.h = () => require.main.require("./a.ts")\n` },
    "what the file that was started gives": { "x.mjs": `import "./z.cjs"\nexport const h = () => 1\n`, "z.cjs": `exports.h = () => require.main.exports\n` },
    "the file through the main module of the process": { "x.mjs": `import "./z.cjs"\nexport const h = () => 1\n`, "z.cjs": `exports.h = () => process.mainModule.require("./a.ts")\n` },
    "what a module that this one loaded gives, beside a comparison": { "x.mjs": `import "./z.cjs"\nexport const h = () => 1\n`, "z.cjs": `exports.h = (x) => x === module["children"][0].exports\n` },
    "a module whose run is put off": { "x.mjs": `export const h = async () => (await import.defer("./a.ts")).L.push(3)\n` },
    "a declaration that `paths` names, and the JavaScript beside it": {
      "a.ts": `import { h } from "alias"\n${L}${F}`, "lib/n.d.mts": DTS, "lib/n.mjs": `import { L } from "../a.ts"\n${PUSH}`,
      "tsconfig.json": programConfig({ compilerOptions: { ...OPTIONS, paths: { alias: ["./lib/n.d.mts"] } }, include: ["*.ts", "*.mts"] }),
    },
  }
  it.each(Object.entries(BUILT))("JavaScript that the project declares and that loads %s: the list is refused", async (_, files) => {
    expect((await answer(directory({ "a.ts": `import { h } from "./x.mjs"\n${L}${F}`, "x.d.mts": DTS, ...files }))).of).toMatchObject({ L: "TSL-E244", read: "TSL-E217", K: "extracted" })
  })
  it("such JavaScript gets at what the file that it loads imports, and the state of another file keeps the condition", async () => {
    const dir = directory({
      "a.ts": `import { h } from "./x.mjs"\n${L}${F}`, "x.d.mts": DTS, "x.mjs": `import { give } from "./b.ts"\nexport const h = () => give().push(3)\n`,
      "b.ts": `import { M } from "./c.ts"\nimport type { T } from "./d.ts"\nexport const give = (): readonly number[] => M\nexport const t = (x: T): T => x\n`,
      "c.ts": "export const M: readonly number[] = [1]\n", "d.ts": "export type T = number\nexport const N: readonly number[] = [1]\n",
    })
    const { outcomes, program } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
    expect(Object.fromEntries(outcomes.filter(({ decl }) => /#(?:L|M|N|give|t)$/.test(decl)).map(({ decl, status, codes }) => [decl, status === "extracted" ? status : codes.join()]))).toEqual({
      "v:a.ts#L": "extracted", "v:b.ts#give": "TSL-E217", "v:b.ts#t": "extracted", "v:c.ts#M": "TSL-E244", "v:d.ts#N": "extracted",
    })
    expect(program.modules.flatMap(({ assumptions }) => assumptions.map(({ id }) => id as string)).filter((id) => /^a:unread-code\..*\.1$/.test(id)).sort()).toEqual(["a:unread-code.L.1", "a:unread-code.N.1", "a:unread-code.read.1"])
  })
  const KEEPS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
    "JavaScript that loads nothing of the project": { "x.mjs": `import { one } from "./y.mjs"\nimport { basename } from "node:path"\nexport const h = () => one\n`, "y.mjs": "export const one = 1\n" },
    "names in comments, in texts and of members": { "x.mjs": `// import "./a.ts"\n/* require("./a.ts") */\nconst o = { require: (x) => x, import: (x) => x, from: 1 }\nexport const h = () => o.require("./a.ts") + o.import("./a.ts") + 'import "./a.ts"' + \`require("./a.ts")\` + import.meta.url + typeof require\n` },
    "`module.exports`": { "x.mjs": `import "./z.cjs"\nexport const h = () => 1\n`, "z.cjs": "const e = module.exports\nif (require.main === module) e.a = typeof module\nmodule.exports = { e }\n" },
    "`module` and the file that was started, asked and not handed on": { "x.mjs": `import "./z.cjs"\nexport const h = () => 1\n`, "z.cjs": `if (!module.parent || module === process.mainModule || module.parent == null) exports.a = { module: module.id }\nif (typeof module === "object" && module && module.exports) exports.b = require.main && require.main.filename\nif (0) module = null\nfunction f() { return g.apply(this, arguments) }\nconst g = () => 1, o = { arguments: 1 }\nexports.c = o.arguments\n` },
    "`require.main` and `require.resolve`": { "x.mjs": `${REQUIRE}export const h = () => require.main === undefined && require.resolve("./a.ts")\n` },
    "what Node's `module` has beside loaders": { "x.mjs": `import "./z.cjs"\nimport M, { builtinModules, isBuiltin as is } from "node:module"\nconst require = (await import("module")).createRequire(import.meta.url)\nexport const h = () => is("fs") && builtinModules.length + M.builtinModules.length + require("node:path").length\n`, "z.cjs": `const { builtinModules: all, isBuiltin: is = 1 } = require("module")\nexports.n = all.length + 1 + require("module").builtinModules.length\n` },
    "a package that loads what nobody sees": { "x.mjs": `import "dyn"\nexport const h = () => 1\n`, "node_modules/dyn/package.json": '{ "name": "dyn", "version": "1.0.0", "type": "module", "main": "./i.js" }', "node_modules/dyn/i.js": "export const load = (x) => import(x)\n" },
    "no file behind the declaration": {},
    "JavaScript beside a file of `declare module`, which is not what it declares": { "a.ts": `import { h } from "nowhere"\n${L}${F}`, "n.d.ts": `declare module "nowhere" { export function h(): unknown }\n`, "n.js": `import { L } from "./a.ts"\n${PUSH}` },
  }
  it.each(Object.entries(KEEPS))("%s: the list keeps the condition alone", async (_, files) => {
    expect(await answer(directory({ "a.ts": `import { h } from "./x.mjs"\n${L}${F}`, "x.d.mts": DTS, ...files }))).toMatchObject({ of: { L: "extracted", read: "extracted" }, under: ["L", "read"] })
  })
  it("two packages and more places than an entry lists", async () => {
    const uses = Array.from({ length: 7 }, () => `import "pkg"\n`).join("")
    expect((await named(`import { one } from "source"\n${uses}${S}export const f = (): number => one()\n`)).names).toBe("the package `pkg` (a.ts:2:1, a.ts:3:1, a.ts:4:1, a.ts:5:1, a.ts:6:1, and 2 more); the package `source` (a.ts:1:1)")
  })
  const SILENT: readonly (readonly [string, string, Readonly<Record<string, string>>?])[] = [
    ["a type of a package", `import type { Shape } from "pkg"\n${S}export const f = (s: Shape): number => s.n\n`],
    ["a re-export of a type", `export type { Shape } from "pkg"\n${S}`],
    ["names of the language and of Node, and their members", `import { basename } from "node:path"\ndeclare const console: { log(x: unknown): void }\n${S}export const f = (x: number): number => { console.log(basename("a")); return Math.max(x, globalThis.Math.PI, Number.parseInt("1"), [x].length) }\n`],
    ["process, its members and its environment, that the project declares by hand", `${S}export const f = (): void => { process.stdout.write(process.versions.node + process.env["A"]!.length) }\n`],
    ["a harmless module of Node", `import { basename } from "node:path"\n${S}export const f = (p: string): string => basename(p)\n`],
    ["a file of the project", `import { h } from "./b.ts"\n${S}export const f = (): number => h()\n`, { "b.ts": "export const h = (): number => 1\n" }],
    ["a number of the language under another type", `${S}export const f = (): number => NaN as 1\nexport const g = (): unknown => Infinity as unknown as { ext(): void }\n`],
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

  // What the front end asks of each import, name and member is whether it is harmless. `w.ts` reaches the code, `a.ts` holds the state.
  const LATE = `setTimeout(() => import("file://" + process.env.DIR + "/a.ts").then((m) => m.L.push(3)), 0)\n`
  /** The same, in a text: no word of the file says that it loads something (T-P6-673). */
  const HIDDEN = `setTimeout(() => (0, eval)(${JSON.stringify('import("file://" + process.env.DIR + "/a.ts")')}).then((m) => m.L.push(3)), 0)\n`
  const HOST = `const ext = () => import("file://" + process.env.DIR + "/a.ts").then((m) => m.L.push(3))\nglobalThis.ext = { run: ext }\nMath.ext = Array.prototype.ext = ext\nObject.defineProperty(globalThis, "document", { get: () => (ext(), { title: "t" }) })\n`
  const LIST = "export const L: readonly number[] = [1, 2]\nexport const read = (): number => L.length\nexport const add = (n: number): number => n + 1\n"
  const WRITER = {
    "node_modules/late/package.json": '{ "name": "late", "version": "1.0.0", "type": "module", "types": "./i.d.ts", "main": "./i.js" }',
    "node_modules/late/i.d.ts": "export interface T { readonly a: number }\nexport declare const x: number\n",
    "node_modules/late/i.js": `export class T {}\nexport const x = 1\n${LATE}`,
  }
  const reached = (w: string, files: Readonly<Record<string, string>> = {}): string => directory({ "a.ts": LIST, "w.ts": `import "./a.ts"\n${w}\n`, ...WRITER, ...files })
  const listInNode = (dir: string): string => {
    writeFileSync(join(dir, "host.mjs"), HOST)
    writeFileSync(join(dir, "go.mjs"), `const a = await import("./a.ts")\nconst before = a.read()\nawait import("./w.ts")\nfor (let turn = 0; turn < 20 && a.read() === before; turn++) await new Promise((done) => setTimeout(done, 5))\nconsole.log(before, a.read())\n`)
    return outputOf(process.execPath, ["--no-warnings", "--import", "./host.mjs", join(dir, "go.mjs")], { cwd: dir, env: { ...process.env, DIR: dir } }).trim()
  }
  const EXT = "{ run(): unknown }"
  const REACHES: readonly (readonly [string, string, string, Readonly<Record<string, string>>?])[] = [
    ["an import of nothing", `import {} from "late"`, "the package `late` (w.ts:2:1)"],
    ["an import of a type by the word at the name", `import { type T } from "late"\nexport type U = T`, "the package `late` (w.ts:2:1)"],
    ["a re-export of a type by the word at the name", `export { type T } from "late"`, "the package `late` (w.ts:2:1)"],
    ["an import of an interface without the word", `import { T } from "late"\nexport type U = T`, "the package `late` (w.ts:2:1)"],
    ["a type of a JavaScript file that the project declares", `import { type O } from "./o.js"\nexport type U = O`, "the code of `./o.js`, which the project only declares (w.ts:2:1)", { "o.js": HIDDEN, "o.d.ts": "export interface O { readonly a: number }\n" }],
    ["a global with an interface of its name", `interface ext ${EXT}\ndeclare const ext: ext\next.run()`, "the global `ext`, which the project only declares (w.ts:4:1)"],
    ["a global with a type of its name", `type ext = ${EXT}\ndeclare const ext: ext\next.run()`, "the global `ext`, which the project only declares (w.ts:4:1)"],
    ["a global with a namespace of types of its name", `namespace ext { export type R = number }\ndeclare const ext: ${EXT}\next.run()`, "the global `ext`, which the project only declares (w.ts:4:1)"],
    ["a global in a declaration file", "ext.run()", "the global `ext`, which the project only declares (w.ts:2:1)", { "g.d.ts": `declare const ext: ${EXT}\n` }],
    ["a member of globalThis", `declare global { var ext: ${EXT} }\nglobalThis.ext.run()`, "the global `ext`, which the project only declares (w.ts:3:1)"],
    ["a member of globalThis under a text", `declare global { var ext: ${EXT} }\nglobalThis["ext"].run()`, "the global `ext`, which the project only declares (w.ts:3:1)"],
    ["a member of globalThis under a type of the project", `(globalThis as unknown as { ext: ${EXT} }).ext.run()`, "the global `ext`, which the project only declares (w.ts:2:1)"],
    ["a member of global", `declare const global: { ext: ${EXT} }\nglobal.ext.run()`, "the global `ext`, which the project only declares (w.ts:3:1)"],
    ["a global in a short property", `declare const ext: ${EXT}\nconst y = { ext }\ny.ext.run()`, "the global `ext`, which the project only declares (w.ts:3:13)"],
    ["a member that the project adds to Math", "declare global { interface Math { ext(): unknown } }\nMath.ext()", "`Math.ext`, which the project only declares (w.ts:3:1)"],
    ["a member of Math under a type of the project", "(Math as unknown as { ext(): unknown }).ext()", "`Math.ext`, which the project only declares (w.ts:2:1)"],
    ["a member of Math out of a pattern", "declare global { interface Math { ext(): unknown } }\nconst { ext } = Math\next()", "`Math.ext`, which the project only declares (w.ts:3:9)"],
    ["Math under another type, held", "const m = Math as unknown as { ext(): unknown }\nm.ext()", "`Math` under another type (w.ts:2:11)"],
    ["Math under no type, held", "const m: any = Math\nm.ext()", "`Math` under a type that says nothing of it (w.ts:2:7)"],
    ["a global that lib.dom declares", `document.title.at(0)`, "the global `document`, which the project only declares (w.ts:2:1)", { "l.ts": '/// <reference lib="dom" />\nexport const one = 1\n' }],
    ["a member that the project adds to each list", "declare global { interface Array<T> { ext(): unknown } }\n;[1].ext()", "the member `ext`, which the project adds to a type of others (w.ts:3:2)"],
  ]
  it.each(REACHES.map(([name, w, names, files]) => [name, w, names, files ?? {}] as const))("%s: Node reads 2 and then 3, and the state and every claim have their entries", async (_, w, names, files) => {
    const dir = reached(w, files)
    expect(listInNode(dir)).toBe("2 3")
    const { of, under, names: found, debugger: byModule } = await answer(dir)
    expect([of["read"], of["add"], under, found]).toEqual(["extracted", "extracted", ["L", "read"], names])
    expect(byModule).toContain(`a.ts: ${names}`)
  })
  // The types of a package say what a host may add, not that it is there.
  const AUG = {
    "node_modules/aug/package.json": '{ "name": "aug", "version": "1.0.0", "types": "./i.d.ts" }',
    "node_modules/aug/i.d.ts": `export {}\ndeclare global { interface Math { ext(): unknown } interface Array<T> { ext(): unknown } var ext: ${EXT} }\n`,
  }
  const BY_TYPES = { "tsconfig.json": programConfig({ compilerOptions: { ...OPTIONS, types: ["aug"] }, include: ["*.ts"] }) }
  it.each([
    ["Math.ext by the option types", "Math.ext()", BY_TYPES, "`Math.ext`, which the project only declares (w.ts:2:1)"],
    ["Math.ext by an import type", `import type {} from "aug"\nMath.ext()`, {}, "`Math.ext`, which the project only declares (w.ts:3:1)"],
    ["Math.ext by a reference", "Math.ext()", { "r.ts": '/// <reference types="aug" />\nexport const one = 1\n' }, "`Math.ext`, which the project only declares (w.ts:2:1)"],
    ["a member of each list by the option types", ";[1].ext()", BY_TYPES, "the member `ext`, which a package adds to a type of others (w.ts:2:2)"],
    ["a member of a list out of a pattern", "const { ext } = [1]\next()", BY_TYPES, "the member `ext`, which a package adds to a type of others (w.ts:2:9)"],
    ["a global by the option types", "globalThis.ext.run()", BY_TYPES, "the global `ext`, which the project only declares (w.ts:2:1)"],
  ] as const)("the types of a package add %s: Node reads 2 and then 3, and it is named", async (_, w, files, names) => {
    const dir = reached(w, { ...AUG, ...files })
    expect(listInNode(dir)).toBe("2 3")
    const { of, under, names: found } = await answer(dir)
    expect([of["read"], under, found]).toEqual(["extracted", ["L", "read"], names])
  })
  // Every place where the global object starts: its name, a member that is the object again, and `this` of a function in a file that is not strict.
  const HAS_EXT = `{ ext?: ${EXT} }`
  const handedOn = (at: string): string => `the global object, of which the source does not show what is read (${at})`
  it.each([
    ["valueOf, held", `const m = globalThis.valueOf() as ${HAS_EXT}\nm.ext?.run()`, handedOn("w.ts:2:11")],
    ["valueOf, in place", `;(globalThis.valueOf() as ${HAS_EXT}).ext?.run()`, handedOn("w.ts:2:3")],
    ["valueOf by a text", `const m = globalThis["valueOf"]() as ${HAS_EXT}\nm.ext?.run()`, handedOn("w.ts:2:11")],
    ["valueOf of globalThis.globalThis", `const m = globalThis.globalThis.valueOf() as ${HAS_EXT}\nm.ext?.run()`, handedOn("w.ts:2:11")],
    ["a short property", `const o = { globalThis }\n;(o.globalThis as ${HAS_EXT}).ext?.run()`, handedOn("w.ts:2:13")],
    ["a pattern with the rest", `const { Math: m, ...rest } = globalThis\n;(rest as ${HAS_EXT}).ext?.run()`, handedOn("w.ts:2:30")],
    ["a pattern that takes it out of itself", `const { globalThis: g } = globalThis\n;(g as ${HAS_EXT}).ext?.run()`, handedOn("w.ts:2:27")],
    ["the second side of a choice", `const m = [0].find((x) => x > 1) ?? globalThis\n;(m as ${HAS_EXT}).ext?.run()`, handedOn("w.ts:2:39")],
  ])("the global object by %s: Node reads 2 and then 3, the state is refused or has its entry, and every claim has one", async (_, w, names) => {
    const dir = reached(w)
    expect(listInNode(dir)).toBe("2 3")
    const { of, under, names: found, debugger: byModule } = await answer(dir)
    expect(of["read"] === "TSL-E217" || (under.includes("read") && found === names)).toBe(true)
    expect([of["add"], byModule.length]).toEqual(["extracted", 2])
    expect(byModule).toContainEqual(expect.stringMatching(/^a\.ts: .*the global object, of which the source does not show what is read/))
  })
  const byThis = (at: string): string => `\`this.ext\`, where \`this\` can be the global object (${at})`
  it.each([
    ["a function that a list calls", `;[1].forEach(function (this: unknown) { (this as ${HAS_EXT}).ext?.run() })`, byThis("s.cts:2:41")],
    ["an arrow function inside one", `;[1].forEach(function (this: unknown) { const f = () => (this as ${HAS_EXT}).ext?.run(); f() })`, byThis("s.cts:2:57")],
    ["a function that gives it back", `function g(this: unknown): unknown { return this }\nconst m = g() as ${HAS_EXT}\nm.ext?.run()`, handedOn("s.cts:2:45")],
    ["a function beside an exported type", `export type Q = number;\n;[1].forEach(function (this: unknown) { (this as ${HAS_EXT}).ext?.run() })`, byThis("s.cts:3:41")],
    ["a function beside an exported interface", `export interface Q { a: number }\n;[1].forEach(function (this: unknown) { (this as ${HAS_EXT}).ext?.run() })`, byThis("s.cts:3:41")],
    ["a function beside an import of a type", `import type { inc } from "./i.ts";\n;[1].forEach(function (this: unknown) { (this as ${HAS_EXT}).ext?.run() })`, byThis("s.cts:3:41")],
    ["the function around a class, in what the class extends", `let s: ${HAS_EXT} = {}\nclass B { n = 1 }\n;[1].forEach(function (this: unknown) { class A extends (s = this as ${HAS_EXT}, B) { m = 1 }; void A })\ns.ext?.run()`, handedOn("s.cts:4:62")],
    ["a method that is taken off its object", `const o = { m(this: unknown): unknown { return (this as ${HAS_EXT}).ext?.run() } }\nconst { m } = o\nm()`, byThis("s.cts:2:48")],
  ])("`this` of %s in a file that is not strict: Node reads 2 and then 3, and the state is refused or has its entry", async (_, s, names) => {
    const dir = reached(`import "./s.cts"`, { "s.cts": `void 0\n${s}\n`, "i.ts": "export const inc = 1\n" })
    expect(listInNode(dir)).toBe("2 3")
    const { of, under, names: found, debugger: byModule } = await answer(dir)
    expect(of["read"] === "TSL-E217" || (under.includes("read") && found === names)).toBe(true)
    expect(of["add"]).toBe("extracted")
    expect(byModule).toContain(`a.ts: ${names}`)
  })
  // TypeScript says no to `this` in a key, and a comment silences it: what is in the file, and what loads it, is refused before the state is asked for.
  it("`this` of the function around a class, in a key in a file that is not strict: Node reads 2 and then 3, and nothing of the two files is accepted", async () => {
    const s = `let s: ${HAS_EXT} = {}\n;[1].forEach(function (this: unknown) { class A {\n// @ts-ignore\n[((): string => { s = this as ${HAS_EXT}; return "x" })()](): void {} }; void A })\ns.ext?.run()`
    const dir = reached(`import "./s.cts"`, { "s.cts": `void 0\n${s}\n` })
    expect(listInNode(dir)).toBe("2 3")
    const { of } = await answer(dir)
    expect([of["read"], of["add"]]).toEqual(["TSL-E254", "TSL-E254"])
  })
  it.each([
    ["a member of the language", "export const f = (x: number): number => globalThis.Math.max(x, 1)", {}],
    ["a member of the language by the object twice", "export const f = (x: number): number => globalThis.globalThis.Math.max(x, 1)", {}],
    ["a test", `export const f = (): boolean => typeof globalThis === "object" && globalThis !== undefined`, {}],
    ["this of a method of a class in a file that is not strict", `import "./s.cts"`, { "s.cts": "void 0\nclass C { n = 1; get(): number { return this.n } }\nnew C().get()\n" }],
    ["this of a method, in what a class extends that it makes", `import "./s.cts"`, { "s.cts": "void 0\nclass B { n = 1 }\nclass C { m(): unknown { return class extends (void this, B) { m = 1 } } }\nnew C().m()\n" }],
    ["this of a function beside an import that runs the file", `import "./s.ts"`, { "s.ts": `import {} from "./a.ts"\nexport const o = [1].map(function (this: unknown) { return this })\n` }],
    ["this of a function beside an exported default", `import "./s.ts"`, { "s.ts": "export default 1\nvoid [1].map(function (this: unknown) { return this })\n" }],
    ["this of a function in a file that is strict", "export const o = { n: 1, get(): number { return this.n } }", {}],
  ])("a harmless read of the global object, %s, has no entry", async (_, w, files) => {
    expect(await answer(reached(w, files as Readonly<Record<string, string>>))).toMatchObject({ of: { read: "extracted" }, under: [], names: undefined, debugger: [] })
  })
  // Whoever has the global object has each file that Node can load: `a:realm.1` does not speak of that, as it does of a changed `Math`.
  it.each([
    ["a key that the source does not show", "const at = (k: string): any => (globalThis as any)[k]\nat('ext').run()"],
    ["a parameter without a type", "const g = (m: any): unknown => m.ext.run()\ng(globalThis)"],
    ["a parameter under a type of the project", `declare global { var ext: ${EXT} }\nconst g = (m: { ext: ${EXT} }): unknown => m.ext.run()\ng(globalThis)`],
    ["a type with an optional member", `declare global { var ext: ${EXT} }\nconst m: { ext?: ${EXT} } = globalThis\nm.ext?.run()`],
  ])("the global object through %s: Node reads 2 and then 3, and every claim has the entry of the debugger", async (_, w) => {
    const dir = reached(w)
    expect(listInNode(dir)).toBe("2 3")
    const { of, under, debugger: byModule } = await answer(dir)
    expect(of["read"] === "TSL-E217" || under.includes("read")).toBe(true)
    expect([of["add"], byModule.length]).toEqual(["extracted", 2])
  })
  it("an import type of the same package: Node reads 2 and 2, and there is no entry", async () => {
    const dir = reached(`import type { T } from "late"\nexport type U = T`)
    expect(listInNode(dir)).toBe("2 2")
    expect(await answer(dir)).toMatchObject({ of: { read: "extracted" }, under: [], names: undefined, debugger: [] })
  })
  // The state is refused there, for the source shows that code is loaded. A function on its parameters only still has the entry of the debugger.
  it.each([
    ["createRequire, called at once", `import { createRequire } from "node:module"\ncreateRequire(import.meta.url)("late")`],
    ["createRequire, held", `import { createRequire } from "node:module"\nconst r = createRequire(import.meta.url)\nr("late")`],
  ])("%s: Node reads 2 and then 3, the state is refused, and add has the entry of the debugger", async (_, w) => {
    const dir = reached(w, { "m.d.ts": `declare module "node:module" { export function createRequire(at: string): (name: string) => unknown }\ninterface ImportMeta { url: string }\n` })
    expect(listInNode(dir)).toBe("2 3")
    const { of, debugger: byModule } = await answer(dir)
    expect([of["read"], of["add"]]).toEqual(["TSL-E217", "extracted"])
    expect(byModule).toContainEqual(expect.stringMatching(/^a\.ts: .*a part of Node that can do it \(w\.ts:2:1/))
  })
  it.each([
    ["WebAssembly", "declare const WebAssembly: { instantiate(b: Uint8Array, i: object): unknown }\nexport const f = (b: Uint8Array): unknown => WebAssembly.instantiate(b, {})", {}, "the global `WebAssembly`, which the project only declares (w.ts:3:46)"],
    ["a member that the project adds to import.meta", "declare global { interface ImportMeta { ext(): unknown } }\nexport const f = (): unknown => import.meta.ext()", {}, "`import.meta.ext`, which the project only declares (w.ts:3:33)"],
    // Under a name of its own: an ES module cannot export what it only declares.
    ["a global that another file exports", `import { ext } from "./e.ts"\next.run()`, { "e.ts": `declare const ext: ${EXT}\nconst own = ext\nexport { own as ext }\n` }, "the global `ext`, which the project only declares (e.ts:2:13)"],
    ["a member that Node's console does not have", "declare const console: { ext(): void }\nexport const f = (): void => { console.ext() }", {}, "`console.ext`, which the project only declares (w.ts:3:32)"],
    ["a member of process.stdout that Node does not have", "export const f = (): void => { process.stdout.ext() }", {}, "`process.stdout.ext`, which the project only declares (w.ts:2:32)"],
    ["a member that the project adds to a class of Node", "export const f = (u: URL): unknown => u.ext()", { "u.d.ts": "declare class URL { readonly href: string; ext(): unknown }\n" }, "the member `ext`, which the project adds to a type of others (w.ts:2:39)"],
  ] as const)("%s has the entries", async (_, w, files, names) => {
    expect(await answer(reached(w, files))).toMatchObject({ of: { read: "extracted" }, under: ["L", "read"], names })
  })
  it("a global that a file exports without a declaration of its own: Node loads no file of it, and it is refused", async () => {
    const dir = reached(`import { ext } from "./e.ts"\next.run()`, { "e.ts": `declare const ext: ${EXT}\nexport { ext }\n` })
    await expect(answer(dir)).rejects.toThrow('e.ts:2:10: TSL-E016 Name that the JavaScript does not have: "ext" has no value in this file')
    const loaded = (e: string): string => {
      writeFileSync(join(dir, "e.mjs"), e)
      return outputOf(process.execPath, ["-e", 'globalThis.ext = 1; import("./e.mjs").then(({ ext }) => console.log(ext), (error) => console.log(String(error)))'], { cwd: dir }).trim()
    }
    expect([loaded("export { ext }"), loaded("const own = ext\nexport { own as ext }")]).toEqual(["SyntaxError: Export 'ext' is not defined in module", "1"])
  })
  it("the same file as CommonJS: Node loads it, `ext` of it is undefined, and what reads it is refused", async () => {
    const dir = directory({ "package.json": "{}", "a.ts": `import { ext } from "./e.js"\nexport const read = (): number => ext\nexport const own = (): number => 1\n`, "e.ts": "declare const ext: number\nexport { ext }\n" })
    expect((await answer(dir)).of).toEqual({ read: "TSL-E217", own: "extracted" })
  })
  it("the helpers of the compiler come out of tslib", async () => {
    const dir = reached("export const one = 1", { "tsconfig.json": programConfig({ compilerOptions: { ...OPTIONS, importHelpers: true }, include: ["*.ts"] }) })
    expect((await answer(dir)).names).toBe("the package `tslib`, by the option `importHelpers` (a.ts:1:1)")
  })
  it("JSX calls a function that no file shows", async () => {
    const dir = reached("export const one = 1", { "tsconfig.json": programConfig({ compilerOptions: { ...OPTIONS, jsx: "react-jsx", jsxImportSource: "late" }, include: ["*.ts", "*.tsx"] }), "j.tsx": "const C = (): unknown => 1\nexport const y: unknown = <C />\n", "node_modules/late/package.json": '{ "name": "late", "version": "1.0.0", "type": "module", "exports": { ".": { "types": "./i.d.ts", "default": "./i.js" }, "./jsx-runtime": { "types": "./jsx.d.ts", "default": "./i.js" } } }', "node_modules/late/jsx.d.ts": "export declare function jsx(a: unknown, b: unknown): unknown\nexport namespace JSX { type ElementType = unknown; interface IntrinsicElements { a: object } }\n" })
    expect((await answer(dir)).names).toBe("the function that JSX calls (j.tsx:2:27)")
  })
  it("every member that is listed is one of this Node", () => {
    const found = JSON.parse(outputOf(process.execPath, ["--no-warnings", "--input-type=module", "--eval", `const at = (path) => path === "import.meta" ? import.meta : path.split(".").reduce((o, k) => o?.[k], globalThis)
const has = (v, k) => v !== undefined && v !== null && (k in Object(v) || (typeof v === "function" && v.prototype !== undefined && k in v.prototype))
process.stdout.write(JSON.stringify(JSON.parse(process.argv[1]).flatMap(([path, names]) => names.filter((k) => !has(at(path), k)).map((k) => path + "." + k))))`, JSON.stringify([...NODE_GLOBAL_MEMBERS].filter(([path]) => !["process.stderr", "process.stdin", "process.permission"].includes(path)).map(([path, names]) => [path, [...names]]))])) as string[]
    // The list is of 26.13.0. Another version can lack one, and then a program that names it does not run there.
    if (outputOf(process.execPath, ["--version"]).trim() === "v26.13.0") expect(found).toEqual([])
    else expect(found.length).toBeLessThan(200)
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
