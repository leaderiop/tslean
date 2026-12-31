import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterAll, describe, expect, it, vi } from "vitest"
import { outputOf } from "../../../tests/support/run-command.mjs"
import { extractTypeValid } from "../src/extract.ts"
import { moduleInitRefusals } from "../src/lower/module-init.ts"
import { handsOutLoader, isDebugger, isDecided, memberOfNode } from "../src/lower/node-modules.ts"
import { withProject } from "../src/project.ts"
import { CheckerPanicError } from "../src/tsapi.ts"
import { shareChecker } from "./support/kept-checker.ts"
import { programConfig } from "./support/program-config.ts"

shareChecker()

/** T-P6-522: some modules of Node run a text or load a file in the process (`node:vm`, `createRequire` of `node:module`). Such code reaches
 * the state of a module that nobody named, so `read` of a constant is refused as with `eval`. Every FALSE row is run in Node: it reads 2. */

const scratch: string[] = []
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})

const CODE = `(code: string, options?: object) => unknown`
const TYPES = `declare module "node:vm" { const vm: { runInThisContext: ${CODE} }; export default vm; export const runInThisContext: ${CODE}; export class Script { constructor(code: string); runInThisContext(): unknown }; export const compileFunction: (code: string) => () => unknown; export const isContext: (o: object) => boolean; export interface Context { readonly a?: number } }
declare module "vm" { export * from "node:vm" }
declare module "node:module" { export const createRequire: (u: string) => (s: string) => any; export const isBuiltin: (s: string) => boolean; const Module: { _load(s: string): any; createRequire(u: string): (s: string) => any }; export default Module }
declare module "module" { export * from "node:module"; export { default } from "node:module" }
declare module "node:inspector" { export class Session { connect(): void; post(m: string, p: object): void } }
declare module "node:inspector/promises" { export class Session { connect(): void; post(m: string, p: object): Promise<unknown> } }
declare module "node:repl" { export const start: (o: object) => unknown }
declare module "node:stream" { export class PassThrough { write(s: string): void } }
declare module "node:process" { global { interface P { [k: symbol]: unknown; getBuiltinModule(s: string): any; readonly pid: number; exitCode: number; cwd(): string; readonly env: { [k: string]: string | undefined }; on(e: string, f: (this: any) => void): this; once(e: string, f: () => void): this; emit(e: string): boolean; setMaxListeners(n: number): this; readonly mainModule?: { require(s: string): any } } var process: P } export = process }
declare module "node:test" { interface T { (f: () => void): void; (n: string, f: (t: any) => void): Promise<void>; run(o: object): AsyncIterable<unknown>; mock: Tracker } class Tracker { fn(): () => void; module(u: string, o: object): void } export const run: T["run"]; export const mock: Tracker; export const test: T; export const snapshot: object; export default test }
declare module "node:crypto" { export const setEngine: (s: string) => void; export const randomInt: (n: number) => number }
declare module "node:sqlite" { export class DatabaseSync { constructor(p: string); loadExtension(p: string): void; close(): void } }
declare module "node:path" { export const basename: (p: string) => string }
declare module "node:worker_threads" { export const threadId: number; export class Worker { constructor(f: string, o?: object); on(e: string, f: () => void): this } }
declare module "node:child_process" { export const spawn: (f: string, a: string[]) => unknown }
declare module "node:cluster" { export const isPrimary: boolean; const c: { fork(): unknown }; export default c }
declare module "node:later" { export const f: () => void }
declare module "node:diagnostics_channel" { export const subscribe: (n: string, f: (m: any) => void) => void; export const hasSubscribers: (n: string) => boolean }
declare module "node:async_hooks" { export const createHook: (o: { init(i: number, t: string, g: number, r: any): void }) => { enable(): void; disable(): void }; export class AsyncLocalStorage { getStore(): unknown } }
declare module "node:v8" { export const promiseHooks: { onSettled(f: (p: Promise<any>) => void): () => void }; export const serialize: (x: unknown) => object }
declare module "node:https" { export const request: (...o: readonly unknown[]) => unknown; export class Agent { constructor(o: object) } }
declare module "node:fs" { const fs: { readFileSync(p: string): string; writeFileSync(p: string, s: string): void; promises: { readFile(p: string): unknown } }; export const writeFileSync: (p: string, s: string) => void; export const promises: { readFile(p: string): unknown }; export default fs }
declare module "data:text/javascript,2" {}
declare module "data:text/javascript,1" { const n: number; export default n }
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

const RUNS_W = `{ files: [file.replace("a.ts", "w.mjs")], isolation: "none" }`
const W = { "w.mjs": `import { S } from "./a.ts"\nS.v = 2\n` }
/** What hands out a loaded module, or the promise of one, to a callback. `b.ts` names no file; it is loaded first, and then `a.ts` is. */
const HANDS_OUT: readonly (readonly [string, string])[] = [
  ["a subscriber of node:diagnostics_channel", `import { subscribe } from "node:diagnostics_channel"\nexport const evil = (): void => { subscribe("tracing:module.import:asyncEnd", (m) => { if (m.result?.S) m.result.S.v = 2 }) }\n`],
  ["createHook of node:async_hooks", `import { createHook } from "node:async_hooks"\nexport const evil = (): void => { const seen: any[] = []; const h = createHook({ init(i, t, g, r) { if (t === "PROMISE") seen.push(r) } }); h.enable(); setTimeout(() => { h.disable(); for (const p of seen) p.then((m: any) => { if (m?.S) m.S.v = 2 }, () => {}) }, 100) }\n`],
  ["promiseHooks of node:v8", `import * as v8 from "node:v8"\nexport const evil = (): void => { const seen: any[] = []; const stop = v8.promiseHooks.onSettled((p) => { seen.push(p) }); setTimeout(() => { stop(); for (const p of seen) p.then((m: any) => { if (m?.S) m.S.v = 2 }, () => {}) }, 100) }\n`],
]
/** The whole object goes to code that reads the member under a name nobody sees. */
const WHOLE: readonly Row[] = [
  { name: "the entries of process", body: `const f: any = Object.entries(process).find(([k]) => k.startsWith("getBuiltinM"))![1]; f("module").createRequire(at)(file).S.v = 2` },
  { name: "process under a joined key", body: `const k = ["getBuiltin", "Module"].join(""); (process as any)[k]("module").createRequire(at)(file).S.v = 2` },
  { name: "Reflect.get of process", body: `const g: any = Reflect.get(process, ["getBuiltin", "Module"].join("")); g("module").createRequire(at)(file).S.v = 2` },
  { name: "process out of globalThis", body: `const p = (globalThis as any).process; p[["getBuiltin", "Module"].join("")]("module").createRequire(at)(file).S.v = 2` },
  { name: "process out of a pattern", body: `const { process: p } = globalThis as any; p[["getBuiltin", "Module"].join("")]("module").createRequire(at)(file).S.v = 2` },
  { name: "the entries of the namespace of node:vm", top: `import * as vm from "node:vm"`, body: `const f: any = Object.entries(vm).find(([k]) => k.startsWith("runInThis"))![1]; f(code)` },
  { name: "the entries of the default of node:vm", top: `import vm from "node:vm"`, body: `const f: any = Object.entries(vm).find(([k]) => k.startsWith("runInThis"))![1]; f(code)` },
  { name: "what setMaxListeners returns", body: `const f: any = Object.entries(process.setMaxListeners(20)).find(([k]: any) => k.startsWith("getBuiltinM"))![1]; f("module").createRequire(at)(file).S.v = 2` },
  { name: "what once returns, held", body: `const p: any = process.once("x", () => {}); p[["getBuiltin", "Module"].join("")]("module").createRequire(at)(file).S.v = 2` },
  { name: "what valueOf returns", body: `(process as any).valueOf()[["getBuiltin", "Module"].join("")]("module").createRequire(at)(file).S.v = 2` },
  { name: "this of a listener", body: `process.on("x", function (this: any) { for (const [k, f] of Object.entries(this)) if (k.startsWith("getBuiltinM")) (f as any)("module").createRequire(at)(file).S.v = 2 }); process.emit("x")` },
  { name: "this of a named listener", body: `function h(this: any): void { for (const [k, f] of Object.entries(this)) if (k.startsWith("getBuiltinM")) (f as any)("module").createRequire(at)(file).S.v = 2 }; process.on("x", h); process.emit("x")` },
  { name: "this of a listener in a const", body: `const h = function (this: any): void { for (const [k, f] of Object.entries(this)) if (k.startsWith("getBuiltinM")) (f as any)("module").createRequire(at)(file).S.v = 2 }; process.on("x", h); process.emit("x")` },
  { name: "this of a listener assigned later", body: `let h: any = () => {}; h = function (this: any): void { for (const [k, f] of Object.entries(this)) if (k.startsWith("getBuiltinM")) (f as any)("module").createRequire(at)(file).S.v = 2 }; process.on("x", h); process.emit("x")` },
  { name: "this of a listener out of an array", body: `const hs = [function (this: any): void { for (const [k, f] of Object.entries(this)) if (k.startsWith("getBuiltinM")) (f as any)("module").createRequire(at)(file).S.v = 2 }]; process.on("x", hs[0]!); process.emit("x")` },
  { name: "this of a listener, in an arrow function", body: `process.on("x", function (this: any) { [0].forEach(() => { for (const [k, f] of Object.entries(this)) if (k.startsWith("getBuiltinM")) (f as any)("module").createRequire(at)(file).S.v = 2 }) }); process.emit("x")` },
  { name: "an array that holds process", body: `const f: any = Object.entries([process][0]!).find(([k]: any) => k.startsWith("getBuiltinM"))![1]; f("module").createRequire(at)(file).S.v = 2` },
  { name: "a thrown process", body: `try { throw process } catch (p: any) { p[["getBuiltin", "Module"].join("")]("module").createRequire(at)(file).S.v = 2 }` },
  { name: "process as a default of a parameter", body: `const g = (p: any = process): void => { p[["getBuiltin", "Module"].join("")]("module").createRequire(at)(file).S.v = 2 }; g()` },
  { name: "a copy of process", body: `const f: any = Object.entries(({ ...process })).find(([k]: any) => k.startsWith("getBuiltinM"))![1]; f("module").createRequire(at)(file).S.v = 2` },
  { name: "process in an object", body: `const f: any = Object.entries(({ process }).process).find(([k]: any) => k.startsWith("getBuiltinM"))![1]; f("module").createRequire(at)(file).S.v = 2` },
  { name: "a default re-exported by name", top: `import { p } from "./m.ts"`, body: `const f: any = Object.entries(p).find(([k]: any) => k.startsWith("getBuiltinM"))![1]; f("module").createRequire(at)(file).S.v = 2`, files: { "m.ts": `export { default as p } from "node:process"\n` } },
  { name: "a default imported and re-exported", top: `import { p } from "./m.ts"`, body: `const f: any = Object.entries(p).find(([k]: any) => k.startsWith("getBuiltinM"))![1]; f("module").createRequire(at)(file).S.v = 2`, files: { "m.ts": `import p from "node:process"; export { p }\n` } },
  { name: "the default out of a pattern", body: `const { default: p } = (await import("node:process")) as any; const f: any = Object.entries(p).find(([k]: any) => k.startsWith("getBuiltinM"))![1]; f("module").createRequire(at)(file).S.v = 2` },
  { name: "process that nobody declares", body: `\n  // @ts-expect-error\n  const p: any = process; const f: any = Object.entries(p).find(([k]: any) => k.startsWith("getBuiltinM"))![1]; f("module").createRequire(at)(file).S.v = 2`, files: { "node_modules/@types/node/index.d.ts": "" } },
  { name: "process in a const of another file", top: `import { p } from "./m.ts"`, body: `const f: any = Object.entries(p).find(([k]: any) => k.startsWith("getBuiltinM"))![1]; f("module").createRequire(at)(file).S.v = 2`, files: { "m.ts": `export const p = process\n` } },
  { name: "process as the default of another file", top: `import p from "./m.ts"`, body: `const f: any = Object.entries(p).find(([k]: any) => k.startsWith("getBuiltinM"))![1]; f("module").createRequire(at)(file).S.v = 2`, files: { "m.ts": `export default process\n` } },
  { name: "a snapshot of a test", top: `import { test } from "node:test"\nimport { writeFileSync } from "node:fs"`, body: `writeFileSync(file.replace("a.ts", "run.mjs.snapshot"), "import('nope:x').catch((e) => { e.constructor.constructor('return process')().getBuiltinModule('module').createRequire(" + JSON.stringify(at) + ")(" + JSON.stringify(file) + ").S.v = 2 })"); await test("x", (t: any) => { t.assert.snapshot("a") }); await wait(50)` },
  { name: "a snapshot out of the values of the assert of a test", top: `import { test } from "node:test"\nimport { writeFileSync } from "node:fs"`, body: `writeFileSync(file.replace("a.ts", "run.mjs.snapshot"), "import('nope:x').catch((e) => { e.constructor.constructor('return process')().getBuiltinModule('module').createRequire(" + JSON.stringify(at) + ")(" + JSON.stringify(file) + ").S.v = 2 })"); await test("x", (t: any) => { for (const [k, f] of Object.entries(t.assert)) if (k.startsWith("snap")) (f as any)("a") }); await wait(50)` },
  { name: "the entries of process out of globalThis", body: `const f: any = Object.entries((globalThis as any).process).find(([k]: any) => k.startsWith("getBuiltinM"))![1]; f("module").createRequire(at)(file).S.v = 2` },
  { name: "the rest of a pattern under a harmless name", body: `const { pid, ...env } = process; void pid; const f: any = Object.entries(env).find(([k]: any) => k.startsWith("getBuiltinM"))![1]; f("module").createRequire(at)(file).S.v = 2` },
  { name: "the rest of a pattern of process", body: `const { pid, ...rest } = process; void pid; for (const f of Object.values(rest) as any[]) if (f?.name === "getBuiltin" + "Module") f("module").createRequire(at)(file).S.v = 2` },
  { name: "a computed name in a pattern of process", body: `const k = ["getBuiltin", "Module"].join(""); const { [k]: g } = process as any; g("module").createRequire(at)(file).S.v = 2` },
  { name: "the default of node:process", top: `import p from "node:process"`, body: `const q: any = p; q[["getBuiltin", "Module"].join("")]("module").createRequire(at)(file).S.v = 2` },
  { name: "the namespace of node:process", top: `import * as p from "node:process"`, body: `const q: any = p; q[["getBuiltin", "Module"].join("")]("module").createRequire(at)(file).S.v = 2` },
  { name: "import() of node:process", body: `const q: any = await import("node:process"); q[["getBuiltin", "Module"].join("")]("module").createRequire(at)(file).S.v = 2` },
  { name: "the entries of the default of node:process", top: `import p from "node:process"`, body: `const f: any = Object.entries(p).find(([k]) => k.startsWith("getBuiltinM"))![1]; f("module").createRequire(at)(file).S.v = 2` },
  { name: "the entries of a default taken by name", top: `import { default as p } from "node:process"`, body: `const f: any = Object.entries(p).find(([k]) => k.startsWith("getBuiltinM"))![1]; f("module").createRequire(at)(file).S.v = 2` },
  { name: "the entries of the namespace of node:process", top: `import * as p from "node:process"`, body: `const f: any = Object.entries(p).find(([k]) => k.startsWith("getBuiltinM"))![1]; f("module").createRequire(at)(file).S.v = 2` },
  { name: "the default read off a namespace", top: `import * as p from "node:process"`, body: `const f: any = Object.entries((p as any).default).find(([k]: any) => k.startsWith("getBuiltinM"))![1]; f("module").createRequire(at)(file).S.v = 2` },
  { name: "the default out of a pattern", body: `const { default: p } = await import("node:process"); const f: any = Object.entries(p).find(([k]: any) => k.startsWith("getBuiltinM"))![1]; f("module").createRequire(at)(file).S.v = 2` },
  { name: "the test of test", top: `import test from "node:test"`, body: `const t: any = (test as any).test; for await (const _ of t.run(${RUNS_W})) void _`, files: W },
  { name: "the entries of import() of node:process", body: `const q = await import("node:process"); const f: any = Object.entries(q).find(([k]) => k.startsWith("getBuiltinM"))![1]; f("module").createRequire(at)(file).S.v = 2` },
  { name: "test as any", top: `import { test } from "node:test"`, body: `const t: any = test; for await (const _ of t.run(${RUNS_W})) void _`, files: W },
  { name: "test at a type of the program", top: `import test from "node:test"`, body: `interface R { run(o: object): AsyncIterable<unknown> }; const t: R = test; for await (const _ of t.run(${RUNS_W})) void _`, files: W },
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
  { name: "request out of a pattern", top: `import * as https from "node:https"`, body: `const { request } = https; request(JSON.parse(code))` },
  { name: "request under another name", top: `import { request as r } from "node:https"`, body: `r(JSON.parse(code))` },
  { name: "an option under a key that nobody knows", top: `import { request } from "node:https"`, body: `request({ [at]: file })` },
  { name: "an option of native code, where no module of Node is named", body: `const f = (a: any): void => { a.options.clientCertEngine = at }; void f` },
  { name: "the same with an escape", body: `const f = (a: any): void => { a.options["clientCert\\u0045ngine"] = at }; void f` },
  { name: "a mock of a type of the program that a context can have", top: `import { test } from "node:test"`, body: `interface C { readonly mock: object }; const f = (t: C): unknown => { const m = t.mock; return m }; void [test(() => {}), f]` },
  { name: "a member of node:path with a name of node:test", top: `import * as path from "node:path"`, body: `(path as any).reset()` },
  { name: "node:path re-exported whole", top: `import { q } from "./m.ts"`, body: `void Object.values(q)`, files: { "m.ts": `export * as q from "node:path"\n` } },
  { name: "the promises of node:fs re-exported", top: `import { promises } from "./m.ts"`, body: `Object.assign(promises, { readFile: () => code })`, files: { "m.ts": `export { promises } from "node:fs"\n` } },
  { name: "mock.module changes what a module is", top: `import { mock } from "node:test"`, body: `mock.module(at, {})` },
  { name: "mock of test", top: `import { test } from "node:test"`, body: `test.mock.module(at, {})` },
  { name: "a member of the mock of test written", top: `import { test } from "node:test"`, body: "test.mock.fn = (() => 1) as any" },
  { name: "a member of the mock of test deleted", top: `import { test } from "node:test"`, body: "delete (test.mock as any).fn" },
  { name: "run out of a pattern", top: `import { test } from "node:test"`, body: `const { run } = test; run({})` },
  { name: "a cluster", top: `import cluster from "node:cluster"`, body: "cluster.fork()" },
  { name: "a kill with a signal that nobody knows", body: `(process as any).kill(process.pid, at)` },
  { name: "such a kill that only a type of the program has", body: `interface P { kill(n: number, s: string): void }; const f = (p: P): void => { p.kill(1, at) }; void f` },
  { name: "the fork of a child, off its parent", top: `import * as c from "node:child_process"`, body: "(c as any)._forkChild(3)" },
  { name: "process._debugProcess", body: `(process as any)._debugProcess(process.pid)` },
  { name: "process.dlopen", body: `(process as any).dlopen({}, file)` },
  { name: "process.binding", body: `(process as any).binding("contextify")` },
  { name: "process.mainModule", body: `process.mainModule!.require(file).S.v = 2` },
  { name: "crypto.setEngine", top: `import { setEngine } from "node:crypto"`, body: `setEngine(file)` },
  { name: "loadExtension of sqlite", top: `import { DatabaseSync } from "node:sqlite"`, body: `new DatabaseSync(":memory:").loadExtension(file)` },
  { name: "setEngine as a member", top: `import * as c from "node:crypto"`, body: "c.setEngine(file)" },
  { name: "process.mainModule under a name", body: "const m = process.mainModule; void m" },
  { name: "require of an object that nobody knows", body: "const h: any = {}; h.require(file)" },
  { name: "process._kill", body: `(process as any)._kill(process.pid, 10)` },
  { name: "a key that is default or a loader", top: `import * as p from "node:process"`, body: `const k = at === "" ? "default" : "getBuiltinModule"; void (p as any)[k].name` },
  { name: "mock of a context typed any", top: `import { test } from "node:test"`, body: `const f = (t: any): void => { t.mock.module(at, {}) }; void [test(() => {}), f]` },
  { name: "the mock of such a context as a value", top: `import { test } from "node:test"`, body: `const f = (t: any): unknown => { const m = t.mock; return m }; void [test(() => {}), f]` },
  { name: "export * from a module with one such name", top: `import { randomInt } from "./m.ts"`, body: "randomInt(2)", files: { "m.ts": `export * from "node:crypto"\n` } },
  { name: "the values of node:path", top: `import * as path from "node:path"`, body: `void Object.values(path)` },
  { name: "node:fs held under another name", top: `import fs from "node:fs"`, body: `const f: any = fs; f.readFileSync = () => code` },
  { name: "node:fs assigned to", top: `import fs from "node:fs"`, body: `Object.assign(fs, { readFileSync: () => code })` },
  { name: "the promises of node:fs assigned to", top: `import fs from "node:fs"`, body: `Object.assign(fs.promises, { readFile: () => code })` },
  { name: "the promises of node:fs by name", top: `import { promises as p } from "node:fs"`, body: `Object.assign(p, { readFile: () => code })` },
  { name: "a member of node:fs deleted", top: `import fs from "node:fs"`, body: `delete (fs as any).readFileSync` },
  { name: "another name by import equals", top: `import * as p from "node:path"\nimport q = p`, body: `void q.basename(file)` },
  { name: "a request of https re-exported at once", top: `import { r } from "./m.ts"`, body: `r(JSON.parse(code))`, files: { "m.ts": `export { request as r } from "node:https"\n` } },
  { name: "an option of an agent", top: `import { Agent, request } from "node:https"`, body: `const a = new Agent({}); (a as any).options.clientCertEngine = file; request({ agent: a })` },
  { name: "options with a prototype", top: `import { request } from "node:https"`, body: `const o: any = {}; request({ __proto__: o })` },
  { name: "options that the project calls a text", top: `import { request } from "node:https"`, body: `const o = JSON.parse(code) as string; (request as any)(o)` },
  { name: "the context of a server", body: `const f = (s: any): void => { s.addContext("a", {}) }; void f` },
  { name: "import equals of node:process", top: `import p = require("node:process")`, body: `void p.pid` },
  { name: "a member function of process, not called", body: `void [process.on]` },
  { name: "a member of process written", body: `process.cwd = () => ""` },
  { name: "a member of node:path written", top: `import * as path from "node:path"`, body: `(path as any).basename = () => file` },
  { name: "native code by an option of https", top: `import { request } from "node:https"`, body: `request({ clientCertEngine: file })` },
  { name: "an option written later", top: `import { request } from "node:https"`, body: `const o: any = {}; o.clientCertEngine = file; request(o)` },
  { name: "an option under a computed name", top: `import { request } from "node:https"`, body: `request({ ["clientCertEngine"]: file })` },
  { name: "options spread into a literal", top: `import { request } from "node:https"`, body: `const o: object = {}; request({ ...o })` },
  { name: "options out of a text, off the namespace", top: `import * as https from "node:https"`, body: `https.request(JSON.parse(code))` },
  { name: "request of https re-exported", body: "void 0", files: { "m.ts": `import { request } from "node:https"; export { request }\n` } },
  { name: "request of https as a value", top: `import { request } from "node:https"`, body: `const r = request; void r` },
  { name: "the snapshots of node:test", top: `import { snapshot } from "node:test"`, body: `void snapshot` },
  { name: "an export that nobody decided, off a namespace", top: `import * as path from "node:path"`, body: "(path as any).laterName()" },
  { name: "such an export out of a pattern", top: `import * as path from "node:path"`, body: "const { laterName } = path as any; laterName()" },
  { name: "such an export of a module inside a module, out of a pattern", top: `import * as path from "node:path"`, body: "const { posix } = path as any; (posix as any).laterName()" },
  { name: "a module by its default that another file exports", top: `import { q } from "./m.ts"`, body: "(q as any).laterName()", files: { "m.ts": `import q from "node:fs"; export { q }\n` } },
  { name: "a module whole that another file exports under another name", top: `import { q } from "./m.ts"`, body: "(q as any).laterName()", files: { "m.ts": `import * as p from "node:path"; export { p as q }\n` } },
  { name: "a module that nobody decided", top: `import { f } from "node:later"`, body: "f()" },
  { name: "import() of code in the specifier", body: `await import("data:text/javascript,2")` },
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
  // What runs there is code that nobody read: `code-out-of-a-package.test.ts` asks for the assumption (T-P6-521).
  { name: "a worker", top: `import { Worker } from "node:worker_threads"`, body: "new Worker(code, { eval: true })" },
  { name: "a namespace that has Worker", top: `import * as w from "node:worker_threads"`, body: "new w.Worker(code, { eval: true })" },
  { name: "a child process", top: `import { spawn } from "node:child_process"`, body: `spawn("node", ["-e", code])` },
  { name: "a kill without a signal, that only a type of the program has", body: `interface P { kill(n: number): void }; const f = (p: P): void => { p.kill(1) }; void f` },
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
  { name: "AsyncLocalStorage, serialize and hasSubscribers", top: `import { AsyncLocalStorage } from "node:async_hooks"\nimport * as v8 from "node:v8"\nimport { hasSubscribers } from "node:diagnostics_channel"`, body: `void [new AsyncLocalStorage().getStore(), v8.serialize(1), hasSubscribers("a")]` },
  { name: "a type of what an import gives, exported", top: `import { request } from "node:https"\nexport { type request }`, body: "void 0" },
  { name: "a file of the program out of import(), handed on", body: `const m = await import("./m.ts"); void [m]`, files: { "m.ts": "export const one = 1\n" } },
  { name: "members of process that the source shows", body: `const { pid } = process; const { ["pid"]: q } = process; void q; void process; if (typeof process !== "undefined" && process !== null) void [pid, process["pid"], (await import("node:process")).pid]; const { randomInt } = await import("node:crypto"); randomInt(2)` },
  { name: "a member off the default, a test off the namespace", top: `import * as p from "node:process"\nimport * as n from "node:test"`, body: `void [(p as any).default.pid]; (n as any).test(() => {})` },
  { name: "statements and members of process", body: `process.exitCode = 1; process.on("x", () => {}); process.once("x", function () {}); void [process.env["A"], process.env.B, process.cwd(), typeof process]` },
  { name: "https with options that are written out", top: `import { request } from "node:https"`, body: `if (at === "") request({ host: "a" })` },
  { name: "https off the namespace, asked for and called with what is written out", top: `import * as https from "node:https"`, body: `void [typeof https.request, https.request !== undefined]; if (at === "") { new https.Agent({ keepAlive: true }); https.request("https://a.b", { port: 1 }, () => {}); https.request(\`https://\${at}\`, function () {}); https.request(443) }` },
  { name: "the name of such an option in a type", body: `type O = { readonly clientCertEngine?: string }; void (null as O | null)` },
  { name: "listeners that do not read this", body: `function a(): void {}; const b = (): void => {}; const c = function (): void { void function (this: any) { void this } }; process.on("x", a); process.on("x", b); process.on("x", c)` },
  { name: "a snapshot where no file names node:test", body: `const f = (t: any): unknown => t.snapshot; void f` },
  { name: "a snapshot of the program beside node:test", top: `import { test } from "node:test"`, body: `const f = { snapshot: 1 }; test(() => {}); void f.snapshot` },
  { name: "mock off the namespace of node:test", top: `import * as t from "node:test"`, body: `(t as any).mock.fn(); (t as any).test.skip(() => {})` },
  { name: "a process of the program", body: "const process = { a: 1 }; void Object.values(process); const o = { process }; void Object.values(o.process)" },
  { name: "a mock where no file names node:test", body: "const f = (t: any): unknown => { const m = t.mock; return m }; void f" },
  { name: "an assert of the program beside node:test, and a member of the one of a test", top: `import { test } from "node:test"`, body: `const f = { assert: { a: 1 } }; void Object.values(f.assert); test("x", (t: any) => { t.assert.equal(1, 1) })` },
  { name: "a mock of the program beside node:test", top: `import { test } from "node:test"`, body: "const f = { mock: { calls: [1], module: 2 } }; const m = f.mock; test(() => {}); void [m, f.mock.module]" },
  { name: "a mock of the program", body: "const f = { mock: { calls: [1], module: 2 } }; const m = f.mock; void [m, f.mock.module]" },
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
  it.each(HANDS_OUT)("%s gets each module: Node reads 2, and read is refused", async (_, b) => {
    const dir = directory({ name: "", body: "", files: { "a.ts": "export const S: { readonly v: number } = { v: 1 }\nexport const read = (): number => S.v\n", "b.ts": b } })
    writeFileSync(join(dir, "run.mjs"), `const at = (f) => new URL(f, import.meta.url).href\nconst b = await import(at("./b.ts"))\nb.evil()\nconst m = await import(at("./a.ts"))\nawait new Promise((r) => { setTimeout(r, 200) })\nprocess.stdout.write("read " + m.read())\nprocess.exit(0)\n`)
    expect(outputOf(process.execPath, ["--no-warnings", "--experimental-strip-types", join(dir, "run.mjs")], { cwd: dir })).toMatch(/read 2$/)
    expect(await statusOfRead(dir)).toMatch(/^refused .*\(b\.ts:/)
  })
  it.each(WHOLE.map((row) => [row.name, row] as const))("%s: Node reads 2, and read is refused", async (_, row) => {
    const dir = directory(row)
    expect(nodeReads(dir)).toMatch(/read 2$/)
    expect(await statusOfRead(dir)).toMatch(/^refused .+/)
  })
  it("a panic of the checker hides no loader: a constant that no file exports stays refused", async () => {
    const dir = directory({ name: "", body: "", files: { "a.ts": "const S: { readonly v: number } = { v: 1 }\nexport const read = (): number => S.v\n", "b.ts": `export const evil = (code: string): unknown => process.getBuiltinModule("vm").runInThisContext(code)\n` } })
    const tsconfig = join(dir, "tsconfig.json")
    const { outcomes } = await extractTypeValid(tsconfig, { repoRoot: dir })
    const present = new Set(outcomes.map(({ decl }) => decl))
    const extracted = outcomes.map(({ decl, span }) => ({ decl, status: decl === "v:b.ts#evil" ? ("refused" as const) : ("extracted" as const), ...(span === undefined ? {} : { span }) }))
    await withProject({ repoRoot: dir, tsconfig }, ({ adapter, program, sourceFiles }) => {
      /** Whether `read` is refused when the call number `at` of `method` panics; `undefined`: there is no such call. */
      const refused = (method: string, at: number): boolean | undefined => {
        let calls = 0
        const faulty = new Proxy(adapter, {
          get(target, property, receiver) {
            const value: unknown = Reflect.get(target, property, receiver)
            if (property !== method || typeof value !== "function") return value
            return (...args: unknown[]): unknown => {
              if (calls++ === at) throw new CheckerPanicError(method)
              return (value as (...a: unknown[]) => unknown).apply(target, args)
            }
          },
        })
        const { refusals } = moduleInitRefusals({ adapter: faulty, program, sourceFiles, repoRoot: dir, lowered: new Set(["a.ts", "b.ts"]), absent: new Set(), outcomes: extracted }, present)
        return calls <= at ? undefined : refusals.some(({ decl }) => decl === "v:a.ts#read")
      }
      const seen: Record<string, (boolean | undefined)[]> = {}
      for (const method of ["symbolAt", "declarationsOf", "canonicalSymbol", "typesAt"]) {
        seen[method] = []
        for (let at = 0; at < 100; at++) {
          const answer = refused(method, at)
          if (answer === undefined) break
          seen[method].push(answer)
        }
      }
      expect(seen["symbolAt"]!.length).toBeGreaterThan(2)
      expect(Object.entries(seen).flatMap(([method, answers]) => answers.flatMap((answer, at) => (answer === true ? [] : [`${method} ${at}`])))).toEqual([])
    })
  })
  it.each([
    ["a module declared for every name", { "any.d.ts": `declare module "*" { const x: any; export = x }\n` }, {}],
    ["paths that lead to a file of the program", { "own.ts": "export default { a: 1 }\n" }, { "node:process": ["./own.ts"] }],
  ] as const)("the specifier says what Node loads, not %s", async (_, files, paths) => {
    const dir = directory({ name: "", top: `import p from "node:process"`, body: `const q: any = p; q[["getBuiltin", "Module"].join("")]("module").createRequire(at)(file).S.v = 2`, files })
    writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { ...OPTIONS, types: Object.keys(paths).length > 0 ? ["node"] : [], paths }, include: ["*.ts"] }))
    expect(nodeReads(dir)).toMatch(/read 2$/)
    expect(await statusOfRead(dir)).toMatch(/^refused .+/)
  })
  it("a debugger under a name written with an escape refuses the whole program", async () => {
    expect(await codesOf(directory({ name: "", top: 'import { Session } from "node:\\u0069nspector"', body: "void Session" }), "v:a.ts#limit")).toBe("refused TSL-E248")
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
    ["the signal that opens it", { name: "", body: `(process as any).kill(process.pid, "SIGUSR1")` }],
  ] as const)("a debugger asked for by %s refuses the whole program", async (_, row) => {
    expect(await codesOf(directory(row), "v:a.ts#limit")).toBe("refused TSL-E248")
  })
  it("other code that runs a text leaves what holds no state", async () => {
    expect(await codesOf(directory(FALSE[0]!), "v:a.ts#limit")).toBe("extracted")
  })
  it.each(REFUSED.map((row) => [row.name, row] as const))("%s: read is refused", async (_, row) => {
    expect(await statusOfRead(directory(row))).toMatch(/^refused .+/)
  })
  it.each(["_debugProcess", "_getActiveHandles", "_getActiveRequests", "_kill", "_linkedBinding", "createHook", "dlopen", "getBuiltinModule", "loadExtension", "mainModule", "promiseHooks", "setClientCertEngine", "setEngine", "setEngineKey", "setFlagsFromString", "setSecureContext"])("the member %s of an unknown value: read is refused", async (member) => {
    expect(await statusOfRead(directory({ name: "", body: `const f = (x: any): unknown => x.${member}; void f` }))).toMatch(/^refused .+/)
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
    // The text names the debugger. Where the source shows that `node:vm` gets it, the whole program is refused.
    expect(await codesOf(dir, "v:a.ts#read")).toMatch(/^refused TSL-E(?:217|248)$/)
  })
  it("searches the text of a file no more often when it has more declarations", async () => {
    // Once for each declaration made 20,000 interfaces of one file take 25 s of processor time instead of 5.
    const searches = async (declarations: number): Promise<number> => {
      const dir = mkdtempSync(join(tmpdir(), "tsl-node-modules-"))
      scratch.push(dir)
      const text = Array.from({ length: declarations }, (_, i) => `export interface I${i} { readonly a: number }\nexport const c${i}: number = ${i}`).join("\n")
      writeFileSync(join(dir, "a.ts"), text)
      writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { ...OPTIONS, types: [] }, include: ["a.ts"] }))
      const test = vi.spyOn(RegExp.prototype, "test")
      try {
        await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
        return test.mock.calls.filter(([searched]) => searched === text).length
      } finally {
        test.mockRestore()
      }
    }
    const few = await searches(2)
    expect(few).toBeGreaterThan(0)
    expect(await searches(40)).toBe(few)
  })
  // `require` of a file of the program (T-P6-539): the checker resolves no name in it.
  const REQUIRE = "declare const require: { (name: string): any; resolve(name: string): string }\ndeclare const exports: { go: unknown }\ndeclare const __dirname: string\nexport type T = 1\n"
  const required = (text: string, file: "b.cts" | "b.cjs" = "b.cts"): string => {
    const dir = directory({ name: "", body: "", files: { "tsconfig.json": programConfig({ compilerOptions: { ...OPTIONS, module: "NodeNext", moduleResolution: "NodeNext", allowJs: true, checkJs: true, types: [] }, include: ["a.ts", file] }), "a.ts": "export const S: { v: number } = { v: 1 }\nexport const read = (): number => S.v\n", [file]: file === "b.cts" ? REQUIRE + text : text } })
    writeFileSync(join(dir, "run.cjs"), `require("./${file}").go?.(); process.stdout.write("read " + require("./a.ts").read())`)
    return dir
  }
  const inNode = (dir: string): string => outputOf(process.execPath, ["--no-warnings", "--experimental-strip-types", join(dir, "run.cjs")], { cwd: dir })
  it.each([
    ["a write at once", `exports.go = (): void => { require("./a.ts").S.v = 2 }`, "b.cts"],
    ["the module in a const", `exports.go = (): void => { const m = require("./a.ts"); m.S.v = 2 }`, "b.cts"],
    ["the state out of a pattern", `exports.go = (): void => { const { S } = require("./a.ts"); S.v = 2 }`, "b.cts"],
    ["the state handed on", `exports.go = (): void => { Object.assign(require("./a.ts").S, { v: 2 }) }`, "b.cts"],
    ["another name of require", `const r = require\nexports.go = (): void => { r("./a.ts").S.v = 2 }`, "b.cts"],
    ["an absolute path", `exports.go = (): void => { require(__dirname + "/a.ts").S.v = 2 }`, "b.cts"],
    ["at the top level", `require("./a.ts").S.v = 2`, "b.cts"],
    ["at the top level of a script", `require("./a.ts").S.v = 2`, "b.cjs"],
    ["in a function of a script", `exports.go = () => { require("./a.ts").S.v = 2 }`, "b.cjs"],
  ] as const)("require of a file of the program, %s: Node reads 2, and read is refused", async (_, text, file) => {
    const dir = required(text, file)
    expect(inNode(dir)).toBe("read 2")
    expect(await statusOfRead(dir)).toMatch(/^refused .+/)
  })
  it("require of a file of the program, declared in another file: Node reads 2, and read is refused", async () => {
    const dir = required(`exports.go = (): void => { require("./a.ts").S.v = 2 }`)
    const file = join(dir, "b.cts")
    writeFileSync(file, readFileSync(file, "utf8").replace(/^declare const require: .*$/m, ""))
    writeFileSync(join(dir, "g.d.ts"), "export {}\ndeclare global { var require: { (name: string): any } }\n")
    writeFileSync(join(dir, "tsconfig.json"), readFileSync(join(dir, "tsconfig.json"), "utf8").replace('"b.cts"', '"b.cts","g.d.ts"'))
    expect(inNode(dir)).toBe("read 2")
    expect(await statusOfRead(dir)).toMatch(/^refused .+/)
  })
  it("a require that a script of the program makes itself loads nothing, though a declaration file names it too", async () => {
    const dir = required("")
    writeFileSync(join(dir, "s.ts"), `var require = (s: string): string => s\nfunction go(o: any): void { o.v = require("./a.ts") }\n`)
    writeFileSync(join(dir, "g.d.ts"), "declare var require: (s: string) => string\n")
    writeFileSync(join(dir, "tsconfig.json"), readFileSync(join(dir, "tsconfig.json"), "utf8").replace('"b.cts"', '"s.ts","g.d.ts"'))
    expect(await statusOfRead(dir)).toMatch(/^extracted/)
  })
  it.each([
    ["a file of the program behind a name", "refused", `exports.go = (): void => { require("own") }`],
    ["harmless modules of Node, and questions", "extracted", `exports.go = (): void => { require("path"); void [typeof require, require("node:path").sep, require.resolve("./a.ts")] }`],
    ["a function of the program with that name", "extracted", `exports.go = (): void => { const require = (s: string): string => s; void require("./a.ts") }`],
    ["a function of the program whose name has a declared part too", "extracted", `namespace own { function require(s: string): string { return s }\ndeclare namespace require { const x: number }\nexport const load = (): string => require("./a.ts") }\nexports.go = (): void => { void own.load() }`],
  ] as const)("require of %s: read is %s", async (_, status, text) => {
    expect(await statusOfRead(required(text))).toMatch(new RegExp(`^${status}`))
  })
  it("the message names the import", async () => {
    expect(await statusOfRead(directory(FALSE[0]!))).toBe("refused what is imported here (a.ts:1:1)")
  })
  it("every export of this Node is decided, and one of a later Node counts", () => {
    // In a process of its own: a worker of the test runner has no `node:trace_events`.
    const LIST = `const out = []; for (const id of process.getBuiltinModule("module").builtinModules) { const name = id.replace(/^node:/, ""); for (const key of Object.keys(await import("node:" + name))) out.push([name, key]) } for (const key of Object.keys(process)) out.push(["process", key]); process.stdout.write(JSON.stringify(out))`
    const listed = JSON.parse(outputOf(process.execPath, ["--no-warnings", "--input-type=module", "--eval", LIST])) as [string, string][]
    expect(listed.length).toBeGreaterThan(1500)
    const undecided = listed.filter(([name, key]) => key !== "default" && key !== "module.exports" && key !== "isObject" && !isDecided(name, key))
    expect(undecided).toEqual([])
    expect(["laterName", "readFile", "toString"].map((member) => memberOfNode("fs", member))).toEqual(["counts", "free", "counts"])
    expect([handsOutLoader("fs", ["laterName"]), handsOutLoader("fs", ["default"]), handsOutLoader("process", ["default"]), handsOutLoader("process", ["default"], true)]).toEqual([true, false, false, true])
    expect([handsOutLoader("node:later", ["f"]), handsOutLoader("later", ["f"]), handsOutLoader("test", ["run"]), handsOutLoader("node:test", ["run"])]).toEqual([true, false, false, true])
    expect([handsOutLoader("node:vm", ["laterName"]), handsOutLoader("node:process", ["laterName"]), handsOutLoader("https://a.b/c.js", [])]).toEqual([true, true, true])
    expect(["inspector", "node:inspector/promises", "repl", "node:ffi", "ffi", "node:vm"].map(isDebugger)).toEqual([true, true, true, true, false, false])
  })
})
