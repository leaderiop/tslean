import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { builtinModules } from "node:module"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { outputOf } from "../../../tests/support/run-command.mjs"
import { extractTypeValid } from "../src/extract.ts"
import { decidedNodeModule, handsOutLoader, isDebugger } from "../src/lower/node-modules.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-522: some modules of Node run a text or load a file in the process (`node:vm`, `createRequire` of `node:module`). Such code reaches
 * the state of a module that nobody named, so `read` of a constant is refused as with `eval`. Every FALSE row is run in Node: it reads 2. */

const scratch: string[] = []
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})

const CODE = `(code: string, options?: object) => unknown`
const TYPES = `declare module "node:vm" { export const runInThisContext: ${CODE}; export class Script { constructor(code: string); runInThisContext(): unknown }; export const compileFunction: (code: string) => () => unknown; export const isContext: (o: object) => boolean; export interface Context { readonly a?: number } }
declare module "vm" { export * from "node:vm" }
declare module "node:module" { export const createRequire: (u: string) => (s: string) => any; export const isBuiltin: (s: string) => boolean; const Module: { _load(s: string): any; createRequire(u: string): (s: string) => any }; export default Module }
declare module "module" { export * from "node:module"; export { default } from "node:module" }
declare module "node:inspector" { export class Session { connect(): void; post(m: string, p: object): void } }
declare module "node:inspector/promises" { export class Session { connect(): void; post(m: string, p: object): Promise<unknown> } }
declare module "node:repl" { export const start: (o: object) => unknown }
declare module "node:stream" { export class PassThrough { write(s: string): void } }
declare module "node:process" { const p: { getBuiltinModule(s: string): any; readonly pid: number }; export const getBuiltinModule: (s: string) => any; export const pid: number; export default p }
declare module "node:test" { interface T { (f: () => void): void; run(o: object): AsyncIterable<unknown>; mock: Tracker } class Tracker { fn(): () => void; module(u: string, o: object): void } export const run: T["run"]; export const mock: Tracker; export const test: T; export default test }
declare module "node:crypto" { export const setEngine: (s: string) => void; export const randomInt: (n: number) => number }
declare module "node:sqlite" { export class DatabaseSync { constructor(p: string); loadExtension(p: string): void; close(): void } }
declare module "node:path" { export const basename: (p: string) => string }
declare module "node:worker_threads" { export const threadId: number; export class Worker { constructor(f: string, o?: object); on(e: string, f: () => void): this } }
declare module "node:child_process" { export const spawn: (f: string, a: string[]) => unknown }
declare module "node:cluster" { export const isPrimary: boolean; const c: { fork(): unknown }; export default c }
declare module "node:later" { export const f: () => void }
declare module "data:text/javascript,2" {}
declare module "data:text/javascript,1" { const n: number; export default n }
declare const process: { getBuiltinModule(s: string): any; readonly pid: number; readonly mainModule?: { require(s: string): any } }
declare const require: { (s: string): any; resolve(s: string): string; readonly cache: Record<string, { exports: any }>; readonly main: { require(s: string): any } | undefined }
declare const module: { exports: object; readonly id: string; require(s: string): any; readonly children: { exports: any }[] }
interface ImportMeta { readonly url: string }`

const OPTIONS = { target: "ES2024", lib: ["ES2024", "DOM"], strict: true, module: "Preserve", moduleResolution: "bundler", noEmit: true, allowImportingTsExtensions: true, types: ["node"] }

/** `body` is what `evil` runs, with `at` the URL of this module, `file` its path and `code` a text that writes `S`. */
interface Row {
  readonly name: string
  readonly top?: string
  readonly body: string
  readonly files?: Readonly<Record<string, string>>
}
const source = ({ top = "", body }: Row): string => `${top}
export const S: { readonly v: number } = { v: 1 }
export const read = (): number => S.v
export const limit = (n: number): number => n + 1
const wait = (ms: number): Promise<void> => new Promise((r) => { setTimeout(r, ms) })
export const evil = async (at: string): Promise<void> => {
  const file = new URL(at).pathname
  const code = \`process.getBuiltinModule("module").createRequire(\${JSON.stringify(at)})(\${JSON.stringify(file)}).S.v = 2\`
  ;${body}
  await wait(0)
}
void [wait]
`
const directory = (row: Row): string => {
  const dir = mkdtempSync(join(tmpdir(), "tsl-node-modules-"))
  scratch.push(dir)
  const files = { "tsconfig.json": programConfig({ compilerOptions: OPTIONS, include: ["*.ts"] }), "package.json": '{ "type": "module" }', "node_modules/@types/node/package.json": '{ "name": "@types/node", "version": "24.0.0", "types": "index.d.ts" }', "node_modules/@types/node/index.d.ts": TYPES, "a.ts": source(row), ...row.files }
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
  return dir
}
const codesOf = async (dir: string, decl: string): Promise<string> => {
  const { outcomes } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
  return outcomes.filter((outcome) => outcome.decl === decl).map(({ status, codes }) => [status, ...codes].join(" ")).join()
}
const RUN = `const u = new URL("./a.ts", import.meta.url).href\nconst m = await import(u)\nglobalThis.read = m.read\nawait m.evil(u)\nprocess.stdout.write("read " + m.read())\nprocess.exit(0)\n`
const nodeReads = (dir: string): string => {
  writeFileSync(join(dir, "run.mjs"), RUN)
  return outputOf(process.execPath, ["--no-warnings", "--experimental-strip-types", join(dir, "run.mjs")], { cwd: dir })
}
const statusOfRead = async (dir: string): Promise<string> => {
  const { outcomes, program } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
  const found = outcomes.find(({ decl }) => decl === "v:a.ts#read")!
  return `${found.status} ${program.diagnostics.filter(({ message }) => message.includes(": S holds module state")).map(({ message }) => /what is imported here \([^)]*\)|build code at run time \([^)]*\)/.exec(message)?.[0]).join()}`
}
const FALSE: readonly Row[] = [
  { name: "node:vm by name", top: `import { runInThisContext } from "node:vm"`, body: "runInThisContext(code)" },
  { name: "vm without the prefix", top: `import { runInThisContext } from "vm"`, body: "runInThisContext(code)" },
  { name: "renamed", top: `import { runInThisContext as path } from "node:vm"`, body: "path(code)" },
  { name: "a namespace", top: `import * as vm from "node:vm"`, body: "new vm.Script(code).runInThisContext()" },
  { name: "beside a harmless name and a type", top: `import { isContext, type Context, compileFunction } from "node:vm"`, body: "const c: Context = {}; void isContext(c); compileFunction(code)()" },
  { name: "re-exported by a file of the program", top: `import { go } from "./b.ts"`, body: "go(code)", files: { "b.ts": `export { runInThisContext as go } from "node:vm"\n` } },
  { name: "export * from", top: `import { runInThisContext } from "./b.ts"`, body: "runInThisContext(code)", files: { "b.ts": `export * from "node:vm"\n` } },
  { name: "export * from a module with one such name", top: `import { getBuiltinModule } from "./b.ts"`, body: `getBuiltinModule("vm").runInThisContext(code)`, files: { "b.ts": `export * from "node:process"\n` } },
  { name: "export * as", top: `import { vm } from "./b.ts"`, body: "vm.runInThisContext(code)", files: { "b.ts": `export * as vm from "node:vm"\n` } },
  { name: "a name of the package file", top: `import { go } from "#vm"`, body: "go(code)", files: { "package.json": '{ "type": "module", "imports": { "#vm": "./vm.mjs" } }', "vm.mjs": `export { runInThisContext as go } from "node:vm"\n`, "vm.d.ts": `declare module "#vm" { export const go: (code: string) => unknown }\n` } },
  { name: "vm where paths maps it to a file of the program", top: `import { runInThisContext } from "vm"`, body: "runInThisContext(code)", files: { "tsconfig.json": programConfig({ compilerOptions: { ...OPTIONS, paths: { vm: ["./own.ts"] } }, include: ["*.ts"] }), "own.ts": `export const runInThisContext = (s: string): string => s\n` } },
  { name: "import()", body: `(await import("node:vm")).runInThisContext(code)` },
  { name: "import() of a name in a const", body: `const n = "node:vm"; const m: any = await import(n); m.runInThisContext(code)` },
  { name: "createRequire", top: `import { createRequire } from "node:module"`, body: "createRequire(at)(file).S.v = 2" },
  { name: "the default of module", top: `import Module from "module"`, body: "Module._load(file).S.v = 2" },
  { name: "getBuiltinModule of the global process", body: `process.getBuiltinModule("module").createRequire(at)(file).S.v = 2` },
  { name: "getBuiltinModule under a written key", body: `process["getBuiltinModule"]("vm").runInThisContext(code)` },
  { name: "getBuiltinModule out of a pattern", body: `const { getBuiltinModule: g } = process; g("vm").runInThisContext(code)` },
  { name: "getBuiltinModule of any", body: `const p: any = process; p.getBuiltinModule("vm").runInThisContext(code)` },
  { name: "getBuiltinModule of an imported process", top: `import p from "node:process"`, body: `p.getBuiltinModule("vm").runInThisContext(code)` },
  { name: "getBuiltinModule imported by name", top: `import { getBuiltinModule as g } from "node:process"`, body: `g("vm").runInThisContext(code)` },
  ...["import { run } from", "import * as t from", "import t from"].map((top): Row => ({ name: `run of node:test, ${top}`, top: `${top} "node:test"`, body: `for await (const _ of ${top.includes("{") ? "" : "t."}run({ files: [file.replace("a.ts", "w.mjs")], isolation: "none" })) void _`, files: { "w.mjs": `import { S } from "./a.ts"\nS.v = 2\n` } })),
]

/** A debugger changes more than state, so \`limit\`, which holds none, is refused too. */
const DEBUGGERS: readonly Row[] = [
  { name: "a session of the inspector", top: `import { Session } from "node:inspector"`, body: `const s = new Session(); s.connect(); s.post("Runtime.evaluate", { expression: code })` },
  { name: "a session of inspector/promises", top: `import { Session } from "node:inspector/promises"`, body: `const s = new Session(); s.connect(); await s.post("Runtime.evaluate", { expression: code })` },
  { name: "the repl", top: `import { start } from "node:repl"\nimport { PassThrough } from "node:stream"`, body: `const input = new PassThrough(); start({ input, output: new PassThrough(), useGlobal: true }); input.write(code + "\\n"); await wait(200)` },
  { name: "import() of the inspector", body: `const { Session } = await import("node:inspector"); const s = new Session(); s.connect(); s.post("Runtime.evaluate", { expression: code })` },
  { name: "getBuiltinModule of the inspector", body: `const { Session } = process.getBuiltinModule("inspector"); const s = new Session(); s.connect(); s.post("Runtime.evaluate", { expression: code })` },
  { name: "re-exported by a file that nobody imports for it", top: `import { Session } from "./b.ts"`, body: `const s = new Session(); s.connect(); s.post("Runtime.evaluate", { expression: code })`, files: { "b.ts": `export * from "node:inspector"\n` } },
]

/** Refused for what they are: Node does not show it with one text (native code, a flag, a file under CommonJS, a module of a later Node). */
const REFUSED: readonly Row[] = [
  { name: "mock.module changes what a module is", top: `import { mock } from "node:test"`, body: `mock.module(at, {})` },
  { name: "mock of test", top: `import { test } from "node:test"`, body: `test.mock.module(at, {})` },
  { name: "run out of a pattern", top: `import { test } from "node:test"`, body: `const { run } = test; run({})` },
  { name: "a worker", top: `import { Worker } from "node:worker_threads"`, body: "new Worker(code, { eval: true })" },
  { name: "a namespace that has Worker", top: `import * as w from "node:worker_threads"`, body: "new w.Worker(code, { eval: true })" },
  { name: "a child process", top: `import { spawn } from "node:child_process"`, body: `spawn("node", ["-e", code])` },
  { name: "a cluster", top: `import cluster from "node:cluster"`, body: "cluster.fork()" },
  { name: "process.kill opens the debugger", body: `(process as any).kill(process.pid, "SIGUSR1")` },
  { name: "process._debugProcess", body: `(process as any)._debugProcess(process.pid)` },
  { name: "process.dlopen", body: `(process as any).dlopen({}, file)` },
  { name: "process.binding", body: `(process as any).binding("contextify")` },
  { name: "process.mainModule", body: `process.mainModule!.require(file).S.v = 2` },
  { name: "crypto.setEngine", top: `import { setEngine } from "node:crypto"`, body: `setEngine(file)` },
  { name: "loadExtension of sqlite", top: `import { DatabaseSync } from "node:sqlite"`, body: `new DatabaseSync(":memory:").loadExtension(file)` },
  { name: "setEngine as a member", top: `import * as c from "node:crypto"`, body: "c.setEngine(file)" },
  { name: "process.mainModule under a name", body: "const m = process.mainModule; void m" },
  { name: "require of an object that nobody knows", body: "const h: any = {}; h.require(file)" },
  { name: "a module that nobody decided", top: `import { f } from "node:later"`, body: "f()" },
  { name: "import() of one that nobody decided", body: `(await import("node:later")).f()` },
  { name: "a data: URL is code", top: `import n from "data:text/javascript,1"`, body: "void n" },
  { name: "a data: URL without a name", top: `import "data:text/javascript,2"`, body: "" },
  { name: "import = require", files: { "b.ts": `import vm = require("vm")\nexport const go = (c: string): unknown => vm.runInThisContext(c)\n` }, body: "" },
  { name: "require of vm", body: `require("vm").runInThisContext(code)` },
  { name: "require as a value", body: `const r = require; r(file).S.v = 2` },
  { name: "require.cache", body: `require.cache[file]!.exports.S.v = 2` },
  { name: "require.main", body: `require.main!.require(file).S.v = 2` },
  { name: "require.main under a name", body: `const m = require.main; void m` },
  { name: "module as a value", body: `const m = module; void m` },
  { name: "module.require", body: `module.require(file).S.v = 2` },
  { name: "module.children", body: `module.children[0]!.exports.S.v = 2` },
]

const HARMLESS: readonly Row[] = [
  { name: "a type of node:vm", top: `import type { Context, Script } from "node:vm"`, body: "const c: Context = {}; const s = null as Script | null; void [c, s]" },
  { name: "a type beside no value", top: `import { type Script } from "node:vm"`, body: "void (null as Script | null)" },
  { name: "an interface without the word type", top: `import { Context } from "node:vm"`, body: "void (null as Context | null)" },
  { name: "a type re-exported", body: "", files: { "b.ts": `export type { Script } from "node:vm"\nexport { type Context } from "node:vm"\n` } },
  { name: "the harmless name of node:vm", top: `import { isContext } from "node:vm"`, body: "void isContext({})" },
  { name: "the harmless name of node:module", top: `import { isBuiltin } from "node:module"`, body: "void isBuiltin(at)" },
  { name: "the rest of process", top: `import p, { pid } from "node:process"`, body: "void [process.pid, p.pid, pid]" },
  { name: "tests with a mock function", top: `import test, { mock } from "node:test"`, body: "test(() => {}); mock.fn()()" },
  { name: "randomInt out of the whole module", top: `import * as c from "node:crypto"`, body: "void c.randomInt(3)" },
  { name: "randomInt", top: `import { randomInt } from "node:crypto"`, body: "void randomInt(3)" },
  { name: "a database", top: `import { DatabaseSync } from "node:sqlite"`, body: `new DatabaseSync(":memory:").close()` },
  { name: "a type of the inspector", top: `import type { Session } from "node:inspector"`, body: "void (null as Session | null)" },
  { name: "a text with the word inspector", body: `void "node:inspector"` },
  { name: "node:path, and what a worker asks of itself", top: `import { basename } from "node:path"\nimport { threadId } from "node:worker_threads"\nimport { isPrimary } from "node:cluster"`, body: "void [basename(at), threadId, isPrimary]" },
  { name: "the question whether the file was started", body: "if (require.main === module) void 0" },
  { name: "require of a harmless module, and the question whether there is one", body: `if (typeof require === "function" && typeof module === "object") void require("node:path")` },
  { name: "names of the program that a CommonJS file has too", body: "const module = { children: [at] }; const require = (s: string): string => s; const own = require; void [module.children, own]" },
  { name: "require.resolve and module.id", body: "void [require.resolve(at), module.id]" },
  { name: "run, require, module and binding of the program", body: "const o = { run: () => 1, require: () => 2, module: 3, binding: 4, kill: () => 5 }; void [o.run(), o.require(), o.module, o.binding, o.kill()]" },
  { name: "a file of the program with the name of a module", top: `import { runInThisContext } from "./vm.ts"`, body: "void runInThisContext(code)", files: { "vm.ts": `export const runInThisContext = (s: string): string => s\n` } },
]

describe("a module of Node that runs a text or loads a file reaches the state of every module (T-P6-522)", () => {
  it.each(FALSE.map((row) => [row.name, row] as const))("%s: Node reads 2, and read is refused", async (_, row) => {
    const dir = directory(row)
    expect(nodeReads(dir)).toMatch(/read 2$/)
    expect(await statusOfRead(dir)).toMatch(/^refused .+/)
  })
  it.each(DEBUGGERS.map((row) => [row.name, row] as const))("%s: Node reads 2, and the whole program is refused", async (_, row) => {
    const dir = directory(row)
    expect(nodeReads(dir)).toMatch(/read 2$/)
    expect([await codesOf(dir, "v:a.ts#read"), await codesOf(dir, "v:a.ts#limit"), await codesOf(dir, "v:a.ts#S")]).toEqual(["refused TSL-E248", "refused TSL-E248", "refused TSL-E248"])
  })
  it.each([
    ["require", { name: "", body: `require("inspector")` }],
    ["getBuiltinModule by its own name", { name: "", top: `import { getBuiltinModule } from "node:process"`, body: `getBuiltinModule("node:repl")` }],
    ["the name of native code", { name: "", body: `process.getBuiltinModule("node:ffi")` }],
    ["a name in a const", { name: "", body: `const n = "node:inspector"; await import(n)` }],
  ] as const)("a debugger asked for by %s refuses the whole program", async (_, row) => {
    expect(await codesOf(directory(row), "v:a.ts#limit")).toBe("refused TSL-E248")
  })
  it("other code that runs a text leaves what holds no state", async () => {
    expect(await codesOf(directory(FALSE[0]!), "v:a.ts#limit")).toBe("extracted")
  })
  it.each(REFUSED.map((row) => [row.name, row] as const))("%s: read is refused", async (_, row) => {
    expect(await statusOfRead(directory(row))).toMatch(/^refused .+/)
  })
  it.each(HARMLESS.map((row) => [row.name, row] as const))("%s: read is extracted", async (_, row) => {
    expect(await statusOfRead(directory(row))).toBe("extracted ")
  })
  // `const read = () => S.v` with an `S` that no module exports: a session of the inspector finds it in the scope of `read`.
  const HIDDEN = `const { Session } = process.getBuiltinModule("inspector"); const s = new Session(); s.connect()
    const post = (m, p) => { let r; s.post(m, p, (e, x) => { r = x }); return r }
    const of = (objectId, key) => post("Runtime.getProperties", { objectId, ownProperties: true })[key]
    const f = post("Runtime.evaluate", { expression: "globalThis.read" }).result.objectId
    const scopes = of(f, "internalProperties").find((p) => p.name === "[[Scopes]]").value.objectId
    for (const { value } of of(scopes, "result")) if (value?.description?.startsWith("Module")) for (const { name, value: v } of of(value.objectId, "result")) if (name === "S") post("Runtime.callFunctionOn", { objectId: v.objectId, functionDeclaration: "function () { this.v = 2 }" })`
  it.each([
    ["an import", { name: "", top: `import { runInThisContext } from "node:vm"`, body: "runInThisContext(hidden)" }],
    ["an import in another file", { name: "", top: `import { go } from "./b.ts"`, body: "go(hidden)", files: { "b.ts": `export { runInThisContext as go } from "node:vm"\n` } }],
    ["a member", { name: "", body: `process.getBuiltinModule("vm").runInThisContext(hidden)` }],
    ["a member taken", { name: "", body: `const { getBuiltinModule: g } = process; g("vm").runInThisContext(hidden)` }],
    ["a member beside built code", { name: "", body: `void Function(""); process.getBuiltinModule("vm").runInThisContext(hidden)` }],
    ["import()", { name: "", body: `(await import("node:vm")).runInThisContext(hidden)` }],
  ] as const)("a constant that no module exports is reached too: %s", async (_, row) => {
    const dir = directory({ ...row, body: `const hidden = ${JSON.stringify(HIDDEN)}; ${row.body}` })
    writeFileSync(join(dir, "a.ts"), source({ ...row, body: `const hidden = ${JSON.stringify(HIDDEN)}; ${row.body}` }).replace("export const S", "const S"))
    expect(nodeReads(dir)).toMatch(/read 2$/)
    expect(await statusOfRead(dir)).toMatch(/^refused .+/)
  })
  it("the message names the import", async () => {
    expect(await statusOfRead(directory(FALSE[0]!))).toBe("refused what is imported here (a.ts:1:1)")
  })
  it("every module of this Node is decided, and one of a later Node is refused", () => {
    expect(builtinModules.map((name) => name.replace(/^node:/, "")).filter((name) => !decidedNodeModule(name))).toEqual([])
    expect([handsOutLoader("node:later", ["f"]), handsOutLoader("later", ["f"]), handsOutLoader("test", ["run"]), handsOutLoader("node:test", ["run"])]).toEqual([true, false, false, true])
    expect([handsOutLoader("node:vm", ["laterName"]), handsOutLoader("node:process", ["laterName"]), handsOutLoader("https://a.b/c.js", [])]).toEqual([true, false, true])
    expect(["inspector", "node:inspector/promises", "repl", "node:ffi", "ffi", "node:vm"].map(isDebugger)).toEqual([true, true, true, true, false, false])
  })
})
