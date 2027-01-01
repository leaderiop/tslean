import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { outputOf } from "../../../tests/support/run-command.mjs"
import { extractTypeValid } from "../src/extract.ts"
import { heldEarlyAssumptions, running, RUNS_NOTHING } from "../src/held-early.ts"
import { withProject } from "../src/project.ts"
import { CheckerPanicError, SyntaxKind, type Node } from "../src/tsapi.ts"
import { shareChecker } from "./support/kept-checker.ts"
import { programConfig } from "./support/program-config.ts"

shareChecker()

/** T-P6-640: the model reads a module's constant as its value; in Node a function that is called before the line of the constant has run, or
 * after the loading has thrown above it, finds none. Each such function has an entry. Every program is compiled and run in Node: `limit` is
 * 2, so a call that answers anything else is one that the entry has to speak of. */

const scratch: string[] = []
afterAll(() => {
  for (const dir of scratch) rmSync(dir, { recursive: true, force: true })
})

type Files = Readonly<Record<string, string>>
const KINDS = {
  commonjs: [{ module: "commonjs", moduleResolution: "bundler" }, "{}"],
  es: [{ module: "esnext", moduleResolution: "bundler" }, '{ "type": "module" }'],
} as const
type Kind = keyof typeof KINDS
const NODE = { module: "nodenext", moduleResolution: "nodenext" }
const at = (kind: Kind, files: Files): string => write(files, KINDS[kind][0], KINDS[kind][1])

function write(files: Files, options: object, manifest: string): string {
  const dir = mkdtempSync(join(tmpdir(), "tsl-held-early-"))
  scratch.push(dir)
  const compilerOptions = { target: "es2024", lib: ["ES2024", "ESNext.Disposable"], strict: true, types: [], outDir: "out", allowImportingTsExtensions: true, rewriteRelativeImportExtensions: true, ...options }
  const config = { "tsconfig.json": programConfig({ compilerOptions, include: ["**/*.ts", "**/*.mts", "**/*.cts"] }), "package.json": manifest }
  for (const [name, text] of Object.entries({ ...config, ...files })) {
    mkdirSync(dirname(join(dir, name)), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
  return dir
}

/** The entry of each declaration that has one, and every declaration that is extracted. */
async function judged(dir: string) {
  const { program, outcomes } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
  const entries = program.modules.flatMap(({ path, assumptions }) => assumptions.filter(({ id }) => id.startsWith("a:held-early.")).map(({ id, note }) => [`${path}#${id.slice("a:held-early.".length, -".1".length)}`, note] as const))
  return {
    entries: Object.fromEntries(entries),
    extracted: outcomes.filter(({ status }) => status === "extracted").map(({ decl }) => decl.slice("v:".length)),
    refused: outcomes.filter(({ status }) => status === "refused").map(({ decl }) => decl.slice("v:".length)),
    messages: program.diagnostics.map(({ code, message }) => `${code} ${message}`),
  }
}

/** What `run` prints, with `load` for one of the program's files, which gives nothing where the loading throws, and `answer` for a call. */
function node(dir: string, run: string): string {
  outputOf(process.execPath, [resolve("node_modules/typescript/bin/tsc"), "-p", dir])
  const load = 'const load = async (name) => { try { const { default: whole, ...m } = await import("./" + name + ".js"); return { ...whole, ...m } } catch { return undefined } }'
  const answer = "const answer = (f) => { try { return String(f()) } catch (error) { return error.name } }"
  writeFileSync(join(dir, "out", "run.mjs"), `${load}\n${answer}\nconsole.log(await (${run})(load, answer))\n`)
  return outputOf(process.execPath, [join(dir, "out", "run.mjs")]).trim()
}

/** `keep` holds on to a function, `call` calls it at once. Neither names one of the program's. */
const HOLDER = `export const kept: (() => number)[] = []
export const seen: string[] = []
export const keep = (f: () => number): void => { kept.push(f) }
export const call = (f: () => number): void => { try { seen.push(String(f())) } catch (error) { seen.push((error as Error).name) } }
`
const IMPORT = 'import { keep, call } from "./holder.ts"\nexport const used = [keep, call].length\n'
const THROWS = 'const boom = (n: number): number => { if (n > 0) throw new Error("x"); return n }\n'
const LIMIT = "export const limit: number = 2\n"
const SEEN = 'async (load) => { await load("a"); return (await load("holder")).seen.join() }'
const KEPT = 'async (load, answer) => { await load("a"); return answer((await load("holder")).kept[0]) }'
/** What Node has beside the language, as far as these programs ask. */
const HOST = `declare module "node:module" { export function createRequire(path: string): (path: string) => unknown }
declare module "node:vm" { export function runInThisContext(code: string): unknown }
declare const process: { readonly argv: readonly string[]; getBuiltinModule(name: string): { createRequire(path: string): (path: string) => unknown } }
declare const module: { readonly require: (path: string) => unknown; readonly parent?: { readonly exports: { readonly g: () => number } } }
declare const require: { (path: string): unknown; readonly cache: { readonly [path: string]: { readonly exports: { readonly g?: () => number } } | undefined } }
`
const TWO = "export function two(): number { return 2 }\n"
const FROM_C = 'async (load, answer) => { await load("c"); return answer((await load("b")).h) }'
const THROUGH_B = 'async (load, answer) => { await load("a"); return answer((await load("b")).h) }'

interface Row {
  readonly files: Files
  readonly run: string
  /** What Node answers, by the kind of the modules; a kind that is missing is not asked. */
  readonly node: { readonly [kind in Kind]?: string }
  /** Which declarations have the entry; `g` of `a.ts` when it is left out. */
  readonly held?: readonly string[]
  readonly options?: object
}
const one = (a: string): Files => ({ "holder.ts": HOLDER, "a.ts": IMPORT + a })
const G = "export const g = (): number => limit\n"
/** `poke` of `b.ts` runs above the line of `limit`. */
/** Who has a loader can write the exports of a CommonJS file, so an exported reader is refused there (T-P6-609). What such a one calls is not. Node throws in `own` when it runs too early, and `g` gives 0 then. */
const OWN = "const own = (): number => limit\nexport const g = (): number => { try { return own() } catch { return 0 } }\n"
const HOISTED_OWN = "function own(): number { return limit }\nexport function g(): number { try { return own() } catch { return 0 } }\n"
const OWN_LIMIT = "const limit: number = 2\n"
const POKES = `import { poke } from "./b.ts"\n${OWN}export const early: string = poke()\n${OWN_LIMIT}`
const ASKED = 'async (load) => String((await load("a")).early)'
/** A constant above `limit` runs what is handed to it. */
const used = (a: string, f: string): Files => ({ "a.ts": `const use = (f: () => number): number => f()\n${a}export const early: number = use(${f})\n${LIMIT}` })
const EARLY = 'async (load) => { const a = await load("a"); return a === undefined ? "does not load" : String(a.early) }'
const LOADS = { commonjs: "undefined", es: "does not load" } as const
/** An exported constant is a member of `exports` under CommonJS, which has no error for one that is not there. */
const BOTH = { commonjs: "undefined", es: "ReferenceError" } as const

const HELD: Readonly<Record<string, Row>> = {
  "a file of the cycle, after a constant threw": { files: { "a.ts": `import { one } from "./b.ts"\n${G}export const k = (): number => one\n${THROWS}export const bad: number = boom(1)\n${LIMIT}`, "b.ts": 'import * as a from "./a.ts"\nexport const one: number = 1\nexport const h = (): number => a.g()\n' }, run: THROUGH_B, node: { commonjs: "undefined" } },
  "a file of the cycle, after an imported module threw": { files: { "a.ts": `import { one } from "./b.ts"\nimport { bad } from "./c.ts"\nexport function g(): number { return limit }\nexport const k = (): number => one + bad\n${LIMIT}`, "b.ts": 'import * as a from "./a.ts"\nexport const one: number = 1\nexport const h = (): number => a.g()\n', "c.ts": `${THROWS}export const bad: number = boom(1)\n` }, run: THROUGH_B, node: { commonjs: "undefined" } },
  "a list, before a constant throws": { files: one(`${G}keep(g)\n${THROWS}export const bad: number = boom(1)\n${LIMIT}`), run: KEPT, node: BOTH },
  "a list, before a statement throws": { files: one(`${G}keep(g)\n${THROWS}boom(1)\n${LIMIT}`), run: KEPT, node: BOTH },
  "a list, before a static field throws": { files: one(`${G}keep(g)\n${THROWS}export class K { static readonly bad: number = boom(1) }\n${LIMIT}`), run: KEPT, node: BOTH },
  "a file of the cycle that kept it, before the throw": { files: { "holder.ts": HOLDER, "a.ts": `import "./b.ts"\nexport function g(): number { return limit }\n${THROWS}export const bad: number = boom(1)\n${LIMIT}`, "b.ts": 'import { g } from "./a.ts"\nimport { keep } from "./holder.ts"\nkeep(g)\n' }, run: KEPT, node: BOTH },
  "an `import()` that failed and was caught": { files: { ...one(`${G}keep(g)\n${THROWS}export const bad: number = boom(1)\n${LIMIT}`), "m.ts": 'export const start = async (): Promise<void> => { try { await import("./a.ts") } catch { return } }\n' }, run: 'async (load, answer) => { await (await load("m")).start(); return answer((await load("holder")).kept[0]) }', node: BOTH },
  "a statement that calls it": { files: one(`${G}call(g)\n${LIMIT}`), run: SEEN, node: BOTH },
  "a closure that calls it, above its own line": { files: one(`keep(() => g())\n${G}${THROWS}export const bad: number = boom(1)\n${LIMIT}`), run: KEPT, node: BOTH },
  "a constant that calls it": { files: used(G, "g"), run: EARLY, node: LOADS },
  "a file of the cycle that calls it": { files: { "holder.ts": HOLDER, "a.ts": `import "./b.ts"\nexport function g(): number { return limit }\n${LIMIT}`, "b.ts": 'import { g } from "./a.ts"\nimport { call } from "./holder.ts"\ncall(g)\n' }, run: SEEN, node: BOTH },
  "a `function` declaration, whose value stands above it": { files: one(`call(g)\n${LIMIT}export function g(): number { return limit }\n`), run: SEEN, node: BOTH },
  "a method of an instance": { files: used("export class C { m(): number { return limit } }\n", "() => new C().m()"), run: EARLY, node: LOADS, held: ["a.ts#C.constructor", "a.ts#C.m"] },
  "an accessor": { files: used("export class C { get v(): number { return limit } }\n", "() => new C().v"), run: EARLY, node: LOADS, held: ["a.ts#C.constructor", "a.ts#C.v"] },
  "a member of an object": { files: used("export const o = { m: (): number => limit }\n", "o.m"), run: EARLY, node: LOADS, held: ["a.ts#o"] },
  "an element of a list": { files: one(`${G}export const fs = [g]\nfor (const f of fs) call(f)\n${LIMIT}`), run: SEEN, node: BOTH, held: ["a.ts#fs", "a.ts#g"] },
  "a closure that a function returns": { files: one(`export const g = (): (() => number) => () => limit\ncall(g())\n${LIMIT}`), run: SEEN, node: BOTH },
  "a default argument": { files: one(`export const g = (n: number = limit): number => n\ncall(() => g())\n${LIMIT}`), run: SEEN, node: BOTH },
  "a third file that exports it again": { files: { "holder.ts": HOLDER, "a.ts": `import "./b.ts"\nexport function g(): number { return limit }\n${LIMIT}`, "c.ts": 'export { g } from "./a.ts"\n', "b.ts": 'import { g } from "./c.ts"\nimport { call } from "./holder.ts"\ncall(() => g())\n' }, run: SEEN, node: BOTH },
  "a function that it calls": { files: one(`export const h = (): number => limit\nexport const g = (): number => h()\ncall(g)\n${LIMIT}`), run: SEEN, node: BOTH, held: ["a.ts#g", "a.ts#h"] },
  "a file of the cycle that calls it before another import of its file has run": { files: { "holder.ts": HOLDER, "a.ts": 'import "./b.ts"\nimport { limit } from "./d.ts"\nexport function g(): number { return limit }\n', "b.ts": 'import { g } from "./a.ts"\nimport { call } from "./holder.ts"\ncall(() => g())\n', "d.ts": LIMIT }, run: SEEN, node: { commonjs: "ReferenceError", es: "ReferenceError" } },
  "an import below the code": { files: { "holder.ts": HOLDER, "x.ts": LIMIT, "a.ts": `${IMPORT}${G}call(g)\nimport { limit } from "./x.ts"\n` }, run: SEEN, node: { commonjs: "ReferenceError" } },
  "an import below the code, and a `function` declaration below that": { files: { "holder.ts": HOLDER, "x.ts": LIMIT, "a.ts": `${IMPORT}call(g)\nimport { limit } from "./x.ts"\nexport function g(): number { return limit }\n` }, run: SEEN, node: { commonjs: "ReferenceError" } },
  "a member of `exports`": { files: one(`declare const exports: { readonly g: () => number }\n${G}call(() => exports.g())\n${LIMIT}`), run: SEEN, node: { commonjs: "undefined" } },
  "`this` of the module": { files: one(`${G}call(() => (this as unknown as { readonly g: () => number }).g())\n${LIMIT}`), run: SEEN, node: { commonjs: "undefined" } },
  "an object that names it": { files: one(`${G}const o = { g }\nfor (const f of [o.g]) call(f)\n${LIMIT}`), run: SEEN, node: BOTH },
  "a decorator": { files: one(`const tag = (f: () => number) => (_: unknown, __: unknown): void => call(f)\n${G}@tag(g) class K {}\n${LIMIT}`), run: SEEN, node: BOTH },
  "a static block": { files: one(`${G}class K { static { call(g) } }\n${LIMIT}`), run: SEEN, node: BOTH },
  "a class that is extended": { files: one(`const base = (f: () => number) => { call(f); return class {} }\n${G}class K extends base(g) {}\n${LIMIT}`), run: SEEN, node: BOTH },
  "an accessor that is read": { files: one(`${G}const o = { get v(): number { call(g); return 1 } }\nexport const w = o.v\n${LIMIT}`), run: SEEN, node: BOTH },
  "an accessor behind a member that a type says to be a field": { files: one(`${G}const o: { readonly v: number } = { get v(): number { call(g); return 1 } }\nexport const w: number = o.v\n${LIMIT}`), run: SEEN, node: BOTH },
  "an accessor behind a field, read with `?.` in an object": { files: one(`${G}const o: { readonly v: number } | undefined = { get v(): number { call(g); return 1 } }\nexport const w = { v: o?.v }\n${LIMIT}`), run: SEEN, node: BOTH },
  "an accessor whose name is computed": { files: one(`const KEY = "v"\n${G}const o: { readonly v: number } = { get [KEY](): number { call(g); return 1 } }\nexport const w: number = o.v\n${LIMIT}`), run: SEEN, node: BOTH },
  "an accessor whose name is a text": { files: one(`${G}const o: { readonly v: number } = { get "v"(): number { call(g); return 1 } }\nexport const w: number = o.v\n${LIMIT}`), run: SEEN, node: BOTH },
  "an accessor that a pattern reads": { files: one(`${G}const o = { get v(): number { call(g); return 1 } }\nconst { v } = o\n${LIMIT}`), run: SEEN, node: BOTH },
  "an iterator that a pattern reads": { files: one(`${G}const o = { *[Symbol.iterator](): Generator<number> { call(g); yield 1 } }\nconst [v] = o\n${LIMIT}`), run: SEEN, node: BOTH },
  "an object that becomes a key": { files: one(`${G}const o = { toString(): string { call(g); return "k" } }\nexport const w = { [o as unknown as string]: 1 }\n${LIMIT}`), run: SEEN, node: BOTH },
  "an object that becomes the key of a method": { files: one(`const KEY = "k"\n${G}const o = { toString(): string { call(g); return "k" } }\nclass K { [o as unknown as typeof KEY](): number { return 1 } }\n${LIMIT}`), run: SEEN, node: BOTH },
  "an object that is a member of an enum": { files: one(`${G}const o = { toString(): string { call(g); return "k" } }\nenum E { A = o as unknown as number }\n${LIMIT}`), run: SEEN, node: BOTH },
  "the clean-up of a `using`, after a throw": { files: one(`${G}using d = { [Symbol.dispose](): void { call(g) } }\n${THROWS}export const bad: number = boom(1)\n${LIMIT}`), run: SEEN, node: { commonjs: "undefined", es: "undefined" } },
  "a default export without a name": { files: one(`export default function (): number { return limit }\nimport own from "./a.ts"\ncall(own)\n${LIMIT}`), run: SEEN, node: BOTH, held: ["a.ts#default"] },
  "an object that becomes a number": { files: one(`${G}const o = { valueOf(): number { call(g); return 1 } }\nexport const w: number = -(o as unknown as number)\n${LIMIT}`), run: SEEN, node: BOTH },
  "a file of the cycle, after a division of `bigint` literals threw": { files: { "a.ts": `import { one } from "./b.ts"\n${G}export const k = (): number => one\nexport const bad: bigint = 1n / 0n\n${LIMIT}`, "b.ts": 'import * as a from "./a.ts"\nexport const one: number = 1\nexport const h = (): number => a.g()\n' }, run: THROUGH_B, node: { commonjs: "undefined" } },
  "a function that an import below the code brings": { files: { "holder.ts": HOLDER, "x.ts": TWO, "a.ts": `${IMPORT}export const g = (): number => two()\ncall(g)\nimport { two } from "./x.ts"\n` }, run: SEEN, node: { commonjs: "ReferenceError" } },
  "a function that an import below the code brings, through another file": { files: { "holder.ts": HOLDER, "y.ts": TWO, "x.ts": 'export { two } from "./y.ts"\n', "a.ts": `${IMPORT}export const g = (): number => two()\ncall(g)\nimport { two } from "./x.ts"\n` }, run: SEEN, node: { commonjs: "ReferenceError" } },
  "a function whose import has not run when a file of the cycle does": { files: { "holder.ts": HOLDER, "x.ts": TWO, "a.ts": 'import { one } from "./b.ts"\nimport { two } from "./x.ts"\nexport function g(): number { return two() }\nexport const k = (): number => one\n', "b.ts": `${IMPORT}import { g } from "./a.ts"\nexport const one: number = 1\ncall(() => g())\n` }, run: SEEN, node: { commonjs: "ReferenceError" }, held: ["a.ts#g", "a.ts#k"] },
  "a function that a file of the cycle has not handed on yet": { files: { "holder.ts": HOLDER, "y.ts": TWO, "c.ts": 'import "./b.ts"\nexport { two } from "./y.ts"\n', "a.ts": 'import { two } from "./c.ts"\nexport const g = (): number => two()\n', "b.ts": `${IMPORT}import { g } from "./a.ts"\ncall(() => g())\n` }, run: 'async (load) => { await load("c"); return (await load("holder")).seen.join() }', node: { commonjs: "TypeError" } },
  "a function that a file of the cycle copies into its default export below": { files: { "holder.ts": HOLDER, "c.ts": 'import "./b.ts"\nfunction two(): number { return 2 }\nexport default two\n', "a.ts": 'import two from "./c.ts"\nexport const g = (): number => two()\n', "b.ts": `${IMPORT}import { g } from "./a.ts"\ncall(() => g())\n` }, run: 'async (load) => { await load("c"); return (await load("holder")).seen.join() }', node: { commonjs: "TypeError" } },
  "a function of a package, imported below the code": { files: { "effect.txt": "", "holder.ts": HOLDER, "a.ts": `${IMPORT}export const g = (): Effect.Effect<number> => Effect.succeed(2)\ncall(g as unknown as () => number)\nimport { Effect } from "effect"\n` }, run: SEEN, node: { commonjs: "ReferenceError" }, options: { lib: ["ES2024", "ESNext.Disposable", "DOM"] } },
  "a member of a value of the cycle that is not there throws": { files: { "c.ts": 'import { z } from "./a.ts"\nexport const obj = { v: 1 }\nexport const use = (): number => z\n', "a.ts": `import { h } from "./b.ts"\nimport { obj } from "./c.ts"\nexport const z: number = obj.v\n${LIMIT}export const again = (): number => h()\n`, "b.ts": 'import { limit } from "./a.ts"\nexport const h = (): number => limit\n' }, run: FROM_C, node: { commonjs: "undefined" }, held: ["b.ts#h"] },
  "a class of the cycle that is extended and not there throws": { files: { "c.ts": 'import { D } from "./a.ts"\nexport class B {}\nexport const use = (): unknown => D\n', "a.ts": `import { h } from "./b.ts"\nimport { B } from "./c.ts"\nexport class D extends B {}\n${LIMIT}export const again = (): number => h()\n`, "b.ts": 'import { limit } from "./a.ts"\nexport const h = (): number => limit\n' }, run: FROM_C, node: { commonjs: "undefined" }, held: ["b.ts#h"] },
  "a name whose import stands below throws": { files: { "c.ts": 'import { z } from "./a.ts"\nexport const obj = 1\nexport const use = (): number => z\n', "a.ts": `import { h } from "./b.ts"\nexport const z = { obj }\n${LIMIT}export const again = (): number => h()\nimport { obj } from "./c.ts"\n`.replace("z = { obj }", "z = obj"), "b.ts": 'import { limit } from "./a.ts"\nexport const h = (): number => limit\n' }, run: FROM_C, node: { commonjs: "undefined" }, held: ["b.ts#h"] },
  "a member of what is `null`, in an imported module, throws": { files: { "a.ts": `import { one } from "./b.ts"\nimport { bad } from "./c.ts"\nexport function g(): number { return limit }\nexport const k = (): number => one\nexport const used = (): unknown => bad\n${LIMIT}`, "b.ts": 'import * as a from "./a.ts"\nexport const one: number = 1\nexport const h = (): number => a.g()\n', "c.ts": "export const bad: number = (null as unknown as { readonly n: number }).n\n" }, run: THROUGH_B, node: { commonjs: "undefined" } },
  "an `extends` of what is no class, in an imported module, throws": { files: { "a.ts": `import { one } from "./b.ts"\nimport { bad } from "./c.ts"\nexport function g(): number { return limit }\nexport const k = (): number => one\nexport const used = (): unknown => bad\n${LIMIT}`, "b.ts": 'import * as a from "./a.ts"\nexport const one: number = 1\nexport const h = (): number => a.g()\n', "c.ts": "export class bad extends ((() => 1) as unknown as { new (): object }) { readonly n: number = 1 }\n" }, run: THROUGH_B, node: { commonjs: "undefined" } },
  "an `import x = A.x` of what the cycle has not made throws": { files: { "c.ts": 'import { usedZ } from "./a.ts"\nexport enum E { v = 1 }\nexport const use = (): number => usedZ()\n', "a.ts": `import { h } from "./b.ts"\nimport { E } from "./c.ts"\nimport z = E.v\n${LIMIT}export const again = (): number => h()\nexport const usedZ = (): number => z\n`, "b.ts": 'import { limit } from "./a.ts"\nexport const h = (): number => limit\n' }, run: FROM_C, node: { commonjs: "undefined" }, held: ["b.ts#h"] },
  "the line of the value itself calls it": { files: { "a.ts": "const use = (f: () => number): number => f()\nexport const g = (): number => limit\nexport const limit: number = use(g)\n" }, run: 'async (load) => String((await load("a")).limit)', node: { commonjs: "undefined" } },
  "a cycle where the other file catches the error": { files: { "host.d.ts": HOST, "a.ts": `import { again } from "./b.ts"\n${G}export const text = again\n${THROWS}export const bad: number = boom(1)\n${LIMIT}`, "b.ts": 'let held: { readonly g: () => number } | undefined\ntry { held = require("./a.js") as { readonly g: () => number } } catch { held = undefined }\nexport const again = (): string => String(held?.g())\n' }, run: 'async (load) => { await load("a"); return (await load("b")).again() }', node: { commonjs: "undefined" } },
  "a module that is asked for by a `createRequire`": { files: { "host.d.ts": HOST, "a.ts": POKES, "b.ts": 'import { createRequire } from "node:module"\nexport function poke(): string { return String((createRequire(process.argv[1]!)("./a.js") as { readonly g: () => number }).g()) }\n' }, run: ASKED, node: { commonjs: "0" } },
  "a module that `module.require` gives": { files: { "host.d.ts": HOST, "a.ts": POKES, "b.ts": 'export function poke(): string { return String((module.require("./a.js") as { readonly g: () => number }).g()) }\n' }, run: ASKED, node: { commonjs: "0" } },
  "a module out of the cache of `require`": { files: { "host.d.ts": HOST, "a.ts": POKES, "b.ts": 'export function poke(): string { return String(Object.values(require.cache).find((m) => m?.exports.g !== undefined)!.exports.g!()) }\n' }, run: ASKED, node: { commonjs: "0" } },
  "a `createRequire` that another file hands on": { files: { "host.d.ts": HOST, "a.ts": POKES, "c.ts": 'export { createRequire } from "node:module"\n', "b.ts": 'import { createRequire } from "./c.ts"\nexport function poke(): string { return String((createRequire(process.argv[1]!)("./a.js") as { readonly g: () => number }).g()) }\n' }, run: ASKED, node: { commonjs: "0" } },
  "a `createRequire` that another file imports and hands on, as a member": { files: { "host.d.ts": HOST, "a.ts": POKES, "c.ts": 'import { createRequire } from "node:module"\nexport { createRequire as make }\n', "b.ts": 'import * as c from "./c.ts"\nexport function poke(): string { return String((c.make(process.argv[1]!)("./a.js") as { readonly g: () => number }).g()) }\n' }, run: ASKED, node: { commonjs: "0" } },
  "a `createRequire` that another file hands on with `export *`": { files: { "host.d.ts": HOST, "a.ts": POKES, "c.ts": 'export * from "node:module"\n', "b.ts": 'import { createRequire } from "./c.ts"\nexport function poke(): string { return String((createRequire(process.argv[1]!)("./a.js") as { readonly g: () => number }).g()) }\n' }, run: ASKED, node: { commonjs: "0" } },
  "a module that `process.getBuiltinModule` leads to": { files: { "host.d.ts": HOST, "a.ts": POKES, "b.ts": "export function poke(): string { return String((process.getBuiltinModule(\"node:module\").createRequire(process.argv[1]!)(\"./a.js\") as { readonly g: () => number }).g()) }\n" }, run: ASKED, node: { commonjs: "0" } },
  "the `require` that `eval` hands out": { files: { "host.d.ts": HOST, "a.ts": POKES, "b.ts": "export function poke(): string { return String((eval(\"require\")(\"./a.js\") as { readonly g: () => number }).g()) }\n" }, run: ASKED, node: { commonjs: "0" } },
  "code that an indirect `eval` makes": { files: { "host.d.ts": HOST, "a.ts": POKES, "b.ts": "export function poke(): string { return String((0, eval)(\"process.getBuiltinModule('node:module').createRequire(process.argv[1])('./a.js').g()\")) }\n" }, run: ASKED, node: { commonjs: "0" } },
  "code that `Function` makes": { files: { "host.d.ts": HOST, "a.ts": POKES, "b.ts": "export function poke(): string { return String(new Function(\"return process.getBuiltinModule('node:module').createRequire(process.argv[1])('./a.js').g()\")()) }\n" }, run: ASKED, node: { commonjs: "0" } },
  "code that the constructor of a function makes": { files: { "host.d.ts": HOST, "a.ts": POKES, "b.ts": "export function poke(): string { return String((poke.constructor as FunctionConstructor)(\"return process.getBuiltinModule('node:module').createRequire(process.argv[1])('./a.js').g()\")()) }\n" }, run: ASKED, node: { commonjs: "0" } },
  "a `require` under another name": { files: { "host.d.ts": HOST, "a.ts": POKES, "b.ts": "const r = require\nexport function poke(): string { return String((r(\"./a.js\") as { readonly g: () => number }).g()) }\n" }, run: ASKED, node: { commonjs: "0" } },
  "a `require` of a text that is computed": { files: { "host.d.ts": HOST, "a.ts": POKES, "b.ts": "export function poke(): string { const p = [\"./a\", \"js\"].join(\".\"); return String((require(p) as { readonly g: () => number }).g()) }\n" }, run: ASKED, node: { commonjs: "0" } },
  "the exports of the module that asked for this one": { files: { "host.d.ts": HOST, "a.ts": POKES, "b.ts": "export function poke(): string { return String(module.parent!.exports.g()) }\n" }, run: ASKED, node: { commonjs: "0" } },
  "the cache of `node:module`": { files: { "host.d.ts": HOST, "a.ts": POKES, "b.ts": "import m = require(\"node:module\")\nexport function poke(): string { return String(Object.values((m as any)._cache as Record<string, any>).find((x) => x.exports?.g !== undefined).exports.g()) }\n" }, run: ASKED, node: { commonjs: "0" } },
  "code that `node:vm` runs": { files: { "host.d.ts": HOST, "a.ts": POKES, "b.ts": "import { runInThisContext } from \"node:vm\"\nexport function poke(): string { return String(runInThisContext(\"process.getBuiltinModule('node:module').createRequire(process.argv[1])('./a.js').g()\")) }\n" }, run: ASKED, node: { commonjs: "0" } },
  "a module that the first line of an imported file asks for": { files: { "host.d.ts": HOST, "a.ts": `import { got } from "./c.ts"\n${HOISTED_OWN}export const early: string = got\n${OWN_LIMIT}`, "c.ts": "import { createRequire } from \"node:module\"\nexport const got: string = String((createRequire(process.argv[1]!)(\"./a.js\") as { readonly g: () => number }).g())\n" }, run: ASKED, node: { commonjs: "0" } },
  "a module that a file behind another one asks for": { files: { "host.d.ts": HOST, "a.ts": `import { got } from "./d.ts"\n${HOISTED_OWN}export const early: string = got\n${OWN_LIMIT}`, "d.ts": "export { got } from \"./c.ts\"\n", "c.ts": "export const got: string = String((module.require(\"./a.js\") as { readonly g: () => number }).g())\n" }, run: ASKED, node: { commonjs: "0" } },
  "a loader that lies on `globalThis`": { files: { "host.d.ts": HOST, "a.ts": `import "./c.ts"\n${POKES}`, "c.ts": "(globalThis as any).req = (path: string): unknown => require(path)\n", "b.ts": "export function poke(): string { return String((globalThis as any).req(\"./a.js\").g()) }\n" }, run: ASKED, node: { commonjs: "0" } },
  "a loader that lies in an object of a third file": { files: { "host.d.ts": HOST, "a.ts": `import "./c.ts"\n${POKES}`, "d.ts": "export const kept: { f?: (path: string) => unknown } = {}\n", "c.ts": "import { kept } from \"./d.ts\"\nkept.f = require\n", "b.ts": "import { kept } from \"./d.ts\"\nexport function poke(): string { return String((kept.f!(\"./a.js\") as { readonly g: () => number }).g()) }\n" }, run: ASKED, node: { commonjs: "0" } },
  "a loader in a map": { files: { "host.d.ts": HOST, "a.ts": `import "./c.ts"\n${POKES}`, "d.ts": "export const store = new Map<string, (path: string) => unknown>()\n", "c.ts": "import { store } from \"./d.ts\"\nstore.set(\"r\", require)\n", "b.ts": "import { store } from \"./d.ts\"\nexport function poke(): string { return String((store.get(\"r\")!(\"./a.js\") as { readonly g: () => number }).g()) }\n" }, run: ASKED, node: { commonjs: "0" } },
  "a loader behind a function that is only declared": { files: { "host.d.ts": HOST, "a.ts": `import "./c.ts"\n${POKES}`, "outside.d.ts": "declare function outside(): string\n", "c.ts": "(globalThis as any).outside = (): string => String((require(\"./\" + \"a.js\") as { readonly g: () => number }).g())\n", "b.ts": "export function poke(): string { return outside() }\n" }, run: ASKED, node: { commonjs: "0" } },
  // Node gives nothing here, but the program asks the loader itself, and no more is asked then.
  "a `require` that is tried again after the loading threw": { files: { "a.ts": `${G}${THROWS}export const bad: number = boom(1)\n${LIMIT}`, "host.d.ts": HOST, "x.ts": 'export function twice(): string { let held: { readonly g: () => number } | undefined; for (let i = 0; i < 2; i++) try { held = require("./a.js") as { readonly g: () => number } } catch { continue } return String(held?.g()) }\n' }, run: 'async (load) => (await load("x")).twice()', node: { commonjs: "undefined" } },
  "a name of a package that a file of the cycle has not handed on yet": { files: { "effect.txt": "", "holder.ts": HOLDER, "c.ts": 'import "./b.ts"\nexport { Effect } from "effect"\n', "a.ts": 'import { Effect } from "./c.ts"\nexport const g = (): Effect.Effect<number> => Effect.succeed(2)\n', "b.ts": `${IMPORT}import { g } from "./a.ts"\ncall(() => (g as unknown as () => number)())\n` }, run: 'async (load) => { await load("c"); return (await load("holder")).seen.join() }', node: { commonjs: "TypeError" }, options: { lib: ["ES2024", "ESNext.Disposable", "DOM"] } },
  "a decorator of a parameter": { files: one(`const dec = (_: object, __: string | symbol | undefined, ___: number): void => call(g)\n${G}class K { m(@dec p: number): number { return p } }\n${LIMIT}`), run: SEEN, node: BOTH, options: { experimentalDecorators: true } },
  "a decorator of a parameter of the constructor": { files: one(`const dec = (_: object, __: string | symbol | undefined, ___: number): void => call(g)\n${G}class K { constructor(@dec p: number) { void p } }\n${LIMIT}`), run: SEEN, node: BOTH, options: { experimentalDecorators: true } },
  "a decorator of a member, which gets the other members": { files: one(`${G}const dec = (all: { readonly n: () => number }, _: string): void => call(() => all.n())\nclass K { @dec m(): number { return 1 }\nn(): number { return g() } }\n${LIMIT}`), run: SEEN, node: BOTH, options: { experimentalDecorators: true } },
  "an object that becomes a text": { files: one(`${G}const o = { toString(): string { call(g); return "" } }\nexport const w = "x" + o\n${LIMIT}`), run: SEEN, node: BOTH },
  "the module as a whole": { files: { "holder.ts": HOLDER, "a.ts": `import "./b.ts"\nexport function g(): number { return limit }\n${LIMIT}`, "b.ts": 'import * as a from "./a.ts"\nimport { call } from "./holder.ts"\nconst use = (m: { readonly g: () => number }): void => call(() => m.g())\nuse(a)\n' }, run: SEEN, node: BOTH },
  "a value that is no constant but a class": { files: { "a.ts": "const use = (f: () => number): number => f()\nexport const g = (): number => new K(2).n\nexport const early: number = use(g)\nexport class K { readonly n: number\nconstructor(n: number) { this.n = n } }\n" }, run: EARLY, node: { commonjs: "does not load", es: "does not load" } },
}

const cases = Object.entries(HELD).flatMap(([name, row]) => (Object.keys(row.node) as Kind[]).map((kind) => [name, kind, row] as const))

describe("a function that can run before a value it reads is there has an entry", () => {
  it.each(cases)("%s (%s)", async (_, kind, { files, run, node: answers, held = [/\bown\(\)/.test(files["a.ts"] ?? "") ? "a.ts#own" : "a.ts#g"], options }) => {
    const dir = write(files, { ...KINDS[kind][0], ...options }, KINDS[kind][1])
    if ("effect.txt" in files) {
      mkdirSync(join(dir, "node_modules"))
      symlinkSync(resolve("node_modules/effect"), join(dir, "node_modules/effect"))
    }
    expect(node(dir, run)).toBe(answers[kind])
    // Where Node surely takes the files for ES modules, only what can happen without a throw is left on a cycle.
    for (const place of [dir, ...(kind === "es" ? [write(files, { ...NODE, ...options }, KINDS.es[1])] : [])]) {
      const { entries, extracted } = await judged(place)
      expect(Object.keys(entries).filter((name) => held.includes(name)).sort()).toEqual(held.filter((name) => extracted.includes(name)))
      expect(held.filter((name) => extracted.includes(name))).not.toEqual([])
    }
  })

  // All are refused today. Who takes such a refusal away has to see that the entry comes in its place.
  it.each([
    ["a member of a module that is imported as a whole below the code", { "holder.ts": HOLDER, "x.ts": TWO, "a.ts": `${IMPORT}export const g = (): number => x.two()\ncall(g)\nimport * as x from "./x.ts"\n` }],
    ["a name that a file of the cycle has not handed on with `export *` yet", { "holder.ts": HOLDER, "y.ts": TWO, "c.ts": 'import "./b.ts"\nexport * from "./y.ts"\n', "a.ts": 'import { two } from "./c.ts"\nexport const g = (): number => two()\n', "b.ts": `${IMPORT}import { g } from "./a.ts"\ncall(() => g())\n` }],
    ["what a file of the cycle puts in the place of its names with `export =`", { "holder.ts": HOLDER, "c.ts": 'import "./b.ts"\nfunction two(): number { return 2 }\nexport = two\n', "a.ts": 'import two = require("./c.ts")\nexport const g = (): number => two()\n', "b.ts": `${IMPORT}import { g } from "./a.ts"\ncall(() => g())\n` }],
    ["a copy of a member of a member, whose way is not followed", { "holder.ts": HOLDER, "c.ts": 'import "./b.ts"\nexport namespace N { export namespace M { export function two(): number { return 2 } } }\n', "a.ts": 'import * as c from "./c.ts"\nimport two = c.N.M.two\nexport const g = (): number => two()\n', "b.ts": `${IMPORT}import { g } from "./a.ts"\ncall(() => g())\n` }],
    ["a value of a file that has not ended, which no import leads back to", { "host.d.ts": HOST, "holder.ts": HOLDER, "c.ts": `import { createRequire } from "node:module"\ncreateRequire(process.argv[1]!)("./a.js")\n${LIMIT}`, "a.ts": `import { limit } from "./c.ts"\n${IMPORT}export const g = (): number => limit\ncall(g)\n` }],
  ])("%s: refused, or it has the entry", async (_, files) => {
    const { entries, refused } = await judged(at("commonjs", files))
    expect([...Object.keys(entries), ...refused]).toContain("a.ts#g")
  })

  it("the entry names the first value that can be missing and the code that comes before it", async () => {
    const { entries } = await judged(at("es", one(`export const g = (): number => limit + more\ncall(g)\n${LIMIT}export const more: number = 3\n`)))
    expect(entries).toEqual({ "a.ts#g": "no code of `g` runs before each value that it reads at module level is there (EL-COMP-007 §9, ASSUMED): `limit` (a.ts:5:14) has none until its line has run, and the code at a.ts:4:1 can run before that and has a way to `g`. In Node such a run finds `undefined`, or throws a `ReferenceError`" })
  })
  it("the entry of a file of the cycle names the throw", async () => {
    const { entries } = await judged(at("commonjs", HELD["a file of the cycle, after a constant threw"]!.files))
    expect(entries["a.ts#g"]).toContain("`limit` (a.ts:6:14) has none until its line has run, and never has one when the loading throws before that; a file whose imports lead back to a.ts still has a way to `g` then.")
  })
})

describe("what hands a loader on, whoever takes it, gives every function that reads a value below it an entry", () => {
  const WHOLE = ["f(globalThis)", "f(process)", "f(module)", "f(require)", "const { require: r } = module; f(r)", "f((globalThis as any)['pro' + 'cess'])", "f(eval)", "f(Function)", "f(f.constructor)"]
  it.each(WHOLE)("%s", async (line) => {
    const files = { "host.d.ts": HOST, "a.ts": OWN + OWN_LIMIT, "b.ts": `import { g } from "./a.ts"\nexport const f = (x: any): void => { void x; void g }\n${line}\n` }
    const { entries, refused } = await judged(at("commonjs", files))
    expect(entries["a.ts#own"]).toMatch(/the code at b\.ts:3:\d+ can get at a file that has not ended, and so at `own`/)
    expect([...Object.keys(entries), ...refused]).toContain("a.ts#g")
    expect((await judged(write(files, NODE, KINDS.es[1]))).entries).toEqual({})
  })
  it.each(["f(1)", "f(process.argv)", "f(globalThis.Math)", "f(module.id)"])("not %s", async (line) => {
    const files = { "host.d.ts": HOST.replace("declare const module: {", "declare const module: { readonly id: string;"), "a.ts": OWN + OWN_LIMIT, "b.ts": `import { g } from "./a.ts"\nexport const f = (x: any): void => { void x; void g }\n${line}\n` }
    expect((await judged(at("commonjs", files))).entries).toEqual({})
  })
})

describe("a cycle that loads code of a package, which can throw", () => {
  it.each([["a package", "pkg", true], ["a module of Node", "node:path", false]] as const)("%s", async (_, name, isHeld) => {
    const { entries, extracted } = await judged(at("commonjs", {
      "a.ts": `import { one } from "./b.ts"\nimport "${name}"\n${G}export const k = (): number => one\n${LIMIT}`, "b.ts": 'import * as a from "./a.ts"\nexport const one: number = 1\nexport const h = (): number => a.g()\n',
      "node.d.ts": 'declare module "node:path" { export const sep: string }\n',
      "node_modules/pkg/package.json": '{ "name": "pkg", "version": "1.0.0", "types": "index.d.ts", "main": "index.js" }', "node_modules/pkg/index.d.ts": "export {}\n", "node_modules/pkg/index.js": 'throw new Error("x")\n',
    }))
    expect(extracted).toContain("a.ts#g")
    expect(Object.hasOwn(entries, "a.ts#g")).toBe(isHeld)
  })
})

describe("a constant whose own line hands on the function that reads the value", () => {
  const effect = (order: string): Files => ({ "a.ts": `import { Effect } from "effect"\n${order}` })
  const g = "export const g = Effect.sync(() => limit)\n"
  const linked = (files: Files): string => {
    const dir = at("es", files)
    mkdirSync(join(dir, "node_modules"))
    symlinkSync(resolve("node_modules/effect"), join(dir, "node_modules/effect"))
    return dir
  }
  it.each([["above the value", g + LIMIT, true], ["below it", LIMIT + g, false]] as const)("%s", async (_, order, isHeld) => {
    const { entries, extracted } = await judged(linked(effect(order)))
    expect(extracted).toContain("a.ts#g")
    expect(Object.hasOwn(entries, "a.ts#g")).toBe(isHeld)
  })
})

describe("which declarations have it", () => {
  it("each instance of a generic function", async () => {
    const { entries } = await judged(at("es", one(`export function g<T>(xs: readonly T[]): number { return xs.length + limit }\nexport const n = (): number => g([1])\nexport const s = (): number => g(["a"])\ncall(n)\ncall(s)\n${LIMIT}`)))
    expect(Object.keys(entries).sort()).toEqual(["a.ts#g__num", "a.ts#g__str", "a.ts#n", "a.ts#s"])
  })
  it("not a constant that only names such a function, or that hands one on beside a function of its own: it rests on the entry of the function", async () => {
    const { entries, extracted } = await judged(at("es", { "a.ts": `const use = (f: () => number): number => f()\n${G}export const first = g\nuse(first)\nexport const beside = { m: (): number => 1, k: use(g) }\n${LIMIT}` }))
    expect(extracted).toEqual(expect.arrayContaining(["a.ts#g", "a.ts#first", "a.ts#beside"]))
    expect(Object.keys(entries)).toEqual(["a.ts#g"])
  })
  it("where the checker cannot say what a name means, every function that is above a value", async () => {
    const dir = at("es", one(`${G}export const h = (): number => 1\n${LIMIT}call(h)\n`))
    const tsconfig = join(dir, "tsconfig.json")
    const { program, outcomes } = await extractTypeValid(tsconfig, { repoRoot: dir })
    expect(outcomes.filter(({ status }) => status === "extracted")).not.toEqual([])
    const names = (fails: boolean): readonly string[] => withProject({ repoRoot: dir, tsconfig }, (project) => {
      const adapter = new Proxy(project.adapter, { get: (target, key, receiver) => (fails && key === "symbolsAt" ? () => { throw new CheckerPanicError("symbolsAt") } : (Reflect.get(target, key, receiver) as unknown)) })
      return [...heldEarlyAssumptions(program, outcomes, { ...project, adapter }, dir, () => undefined).values()].flat().map(({ id }) => id)
    })
    expect(names(false)).toEqual([])
    expect(names(true)).toEqual(expect.arrayContaining(["a:held-early.g.1", "a:held-early.h.1"]))
  })
})

describe("no entry", () => {
  const NONE: Readonly<Record<string, Row>> = {
    "a throw, and nobody has the function": { files: one(`${G}${THROWS}export const bad: number = boom(1)\n${LIMIT}`), run: 'async (load) => String(await load("a"))', node: { commonjs: "undefined", es: "undefined" } },
    "the value stands above the function": { files: one(`${LIMIT}${G}call(g)\n`), run: SEEN, node: { commonjs: "2", es: "2" } },
    "an import below the code, which ES modules load first": { files: { "holder.ts": HOLDER, "x.ts": LIMIT, "a.ts": `${IMPORT}${G}call(g)\nimport { limit } from "./x.ts"\n` }, run: SEEN, node: { es: "2" } },
    "the function is handed out below the value": { files: one(`${G}${LIMIT}call(g)\n`), run: SEEN, node: { commonjs: "2", es: "2" } },
    "the throw stands below the value": { files: one(`${LIMIT}${G}keep(g)\n${THROWS}export const bad: number = boom(1)\n`), run: KEPT, node: { commonjs: "2", es: "2" } },
    "a cycle where nothing can throw": { files: { "a.ts": `import { one } from "./b.ts"\nimport { bad } from "./c.ts"\nexport function g(): number { return limit }\nexport const k = (): number => one + bad\nexport const text: string = "x"\n${LIMIT}`, "b.ts": 'import * as a from "./a.ts"\nexport const one: number = 1\nexport const h = (): number => a.g()\n', "c.ts": "export const bad: number = 1\n" }, run: THROUGH_B, node: { commonjs: "2", es: "2" } },
    "a throw in a file that imports itself alone": { files: { "a.ts": `import * as self from "./a.ts"\n${G}export const k = (): number => self.g()\n${THROWS}export const bad: number = boom(1)\n${LIMIT}` }, run: 'async (load) => String(await load("a"))', node: { commonjs: "undefined", es: "undefined" } },
    "a module that `createRequire` cannot give half loaded, for it is an ES module": { files: { "host.d.ts": HOST, "a.ts": POKES, "b.ts": 'import { createRequire } from "node:module"\nexport function poke(): string { try { return String((createRequire(process.argv[1]!)("./a.js") as { readonly g: () => number }).g()) } catch { return "refused" } }\n' }, run: ASKED, node: { es: "refused" } },
    "an `import()` that is tried again after the loading threw": { files: { "a.ts": `${G}${THROWS}export const bad: number = boom(1)\n${LIMIT}`, "x.ts": 'export async function twice(): Promise<string> { let held: { readonly g: () => number } | undefined; for (let i = 0; i < 2; i++) try { held = await import("./a.ts") } catch { continue } return String(held?.g()) }\n' }, run: 'async (load) => await (await load("x")).twice()', node: { commonjs: "undefined", es: "undefined" } },
    "a module of Node that gives no way to a loaded module": { files: { "path.d.ts": 'declare module "node:path" { export const sep: string }\n', ...one(`import * as path from "node:path"\nexport const n = path.sep.length\n${G}${LIMIT}call(g)\n`) }, run: SEEN, node: { commonjs: "2" } },
    "a class with a type parameter": { files: { "a.ts": `import { one } from "./b.ts"\n${G}export class K<T = number> { readonly x?: T }\nexport const k = (): number => one\n${LIMIT}`, "b.ts": 'import * as a from "./a.ts"\nexport const one: number = 1\nexport const h = (): number => a.g()\n' }, run: 'async (load) => String((await load("a")).g())', node: { commonjs: "2" } },
    "a class that only extends another": { files: one(`export class B { m(): number { return limit } }\nexport class D extends B {}\n${LIMIT}`), run: 'async (load) => String(new (await load("a")).D().m())', node: { commonjs: "2", es: "2" } },
  }
  it.each(Object.entries(NONE).flatMap(([name, row]) => (Object.keys(row.node) as Kind[]).map((kind) => [name, kind, row] as const)))("%s (%s)", async (_, kind, { files, run, node: answers }) => {
    const dir = at(kind, files)
    expect(node(dir, run)).toBe(answers[kind])
    const { entries, extracted } = await judged(dir)
    expect(Object.keys(entries)).toEqual([])
    expect(extracted).not.toEqual([])
  })
})

it("of the names of a package that a file hands on, a function waits for the one that it uses", async () => {
  const program = (above: string, below: string, a = 'import { Effect } from "./c.ts"\nexport const g = (): Effect.Effect<number> => Effect.succeed(2)\n'): string => {
    const dir = write({ "holder.ts": HOLDER, "a.ts": a, "c.ts": `${IMPORT}import { g } from "./a.ts"\n${above}\ncall(() => typeof g() === "object" ? 2 : 1)\n${below}\n` }, { ...KINDS.commonjs[0], lib: ["ES2024", "ESNext.Disposable", "DOM"] }, "{}")
    mkdirSync(join(dir, "node_modules"))
    symlinkSync(resolve("node_modules/effect"), join(dir, "node_modules/effect"))
    return dir
  }
  const seen = 'async (load) => { await load("c"); return (await load("holder")).seen.join() }'
  const [there, later] = [program('export { Effect } from "effect"', 'export { Option } from "effect"'), program('export { Option } from "effect"', 'export { Effect } from "effect"')]
  expect([node(there, seen), node(later, seen)]).toEqual(["2", "TypeError"])
  // The loading of a package can throw, so both have an entry; only one of them has it for the call.
  expect((await judged(there)).entries["a.ts#g"]).toContain("the import at c.ts:4:1 gives nothing until its line has run, and never has one when the loading throws")
  expect((await judged(later)).entries["a.ts#g"]).toContain("the import at c.ts:6:1 gives nothing until its line has run, and the code at c.ts:5:1 can run before that")
  const whole = program("", 'import fx = require("effect")\nexport { fx }', 'import { fx } from "./c.ts"\nexport const g = (): fx.Effect.Effect<number> => fx.Effect.succeed(2)\n')
  expect(node(whole, seen)).toBe("TypeError")
  expect((await judged(whole)).entries["a.ts#g"]).toContain("and the code at c.ts:5:1 can run before that")
  // What the file declares itself comes from there, whatever its `export *` brings.
  const own = program("export function two(): object { return {} }", 'export * from "effect"', 'import { two } from "./c.ts"\nexport const g = (): number => typeof two() === "object" ? 2 : 1\n')
  expect((await judged(own)).entries["a.ts#g"] ?? "").not.toContain("the code at c.ts")
})

it("a CommonJS file that asks the loader gets no ES module of the program half loaded, and only that one has no entry", async () => {
  const poke = (name: string): string => `import { createRequire } from "node:module"\nexport function poke(): string { try { return String((createRequire(process.argv[1]!)("${name}") as { readonly g: () => number }).g()) } catch { return "refused" } }\n`
  const es = write({ "host.d.ts": HOST, "a.ts": POKES.replace("./b.ts", "./b.cts"), "b.cts": poke("./a.js") }, NODE, KINDS.es[1])
  expect(node(es, ASKED)).toBe("refused")
  const whole = await judged(es)
  expect(whole.entries).toEqual({})
  expect(whole.extracted).toContain("a.ts#g")
  const commonjs = write({ "host.d.ts": HOST, "a.ts": 'export { early } from "./c.cts"\n', "c.cts": POKES.replace("./b.ts", "./b.cts"), "b.cts": poke("./c.cjs") }, NODE, KINDS.es[1])
  expect(node(commonjs, ASKED)).toBe("0")
  expect(Object.keys((await judged(commonjs)).entries)).toEqual(["c.cts#own"])
})

it("a module that is given half loaded: a function below the value has an entry, and one that needs functions alone has none", async () => {
  const poke = 'import { createRequire } from "node:module"\nexport function poke(): string { try { return String((createRequire(process.argv[1]!)("./a.js") as { readonly g: () => number }).g()) } catch { return "refused" } }\n'
  const early = 'import { poke } from "./b.ts"\nexport const early: string = poke()\n'
  const below = at("commonjs", { "host.d.ts": HOST, "a.ts": `${early}${OWN_LIMIT}${HOISTED_OWN}`, "b.ts": poke })
  expect(node(below, ASKED)).toBe("0")
  expect(Object.keys((await judged(below)).entries)).toContain("a.ts#own")
  const functions = at("commonjs", { "host.d.ts": HOST, "a.ts": `${early}export function g(): number { return own() }\nfunction own(): number { return two() }\nfunction two(): number { return 2 }\n`, "b.ts": poke })
  expect(node(functions, ASKED)).toBe("2")
  const { entries, extracted } = await judged(functions)
  expect(extracted).toContain("a.ts#own")
  expect(entries).toEqual({})
})

it("a program that asks the loader somewhere: the way to a function that is in sight is still found, in an ES module too", async () => {
  const dir = at("es", { "host.d.ts": HOST, "c.ts": 'import { createRequire } from "node:module"\nexport const asks = (path: string): unknown => createRequire(path)("./x.cjs")\n', "holder.ts": HOLDER, "a.ts": `${IMPORT}${G}call(g)\n${LIMIT}` })
  expect(node(dir, SEEN)).not.toBe("2")
  expect((await judged(dir)).entries["a.ts#g"]).toContain("can run before that and has a way to `g`")
})

it("a function asks for the names of an import that it uses, and not for the others", async () => {
  const dir = at("commonjs", {
    "holder.ts": HOLDER, "x.ts": `import { limit } from "./a.ts"\nexport function one(): number { return 1 }\nexport function two(): number { return limit }\n`,
    "a.ts": `${IMPORT}import { one, two } from "./x.ts"\nexport const g = (): number => one()\ncall(g)\n${LIMIT}export const h = (): number => two()\n`,
  })
  expect(node(dir, SEEN)).toBe("1")
  const { entries, extracted } = await judged(dir)
  expect(extracted).toContain("a.ts#g")
  expect(Object.keys(entries)).not.toContain("a.ts#g")
})

describe("whether a file of the cycle is an ES module takes the entry away only where it is sure", () => {
  const files = HELD["a file of the cycle, after a constant threw"]!.files
  it("ES modules of a cycle all fail with the throw, so nobody gets to what they export", () => {
    expect(node(write(files, { ...NODE, rewriteRelativeImportExtensions: true }, '{ "type": "module" }'), 'async (load) => `${await load("a")} ${await load("b")}`')).toBe("undefined undefined")
  })
  const nested = Object.fromEntries(Object.entries(files).map(([name, text]) => [`in/${name}`, text]))
  const withEnding = (ending: string): Files => Object.fromEntries(Object.entries(files).map(([name, text]) => [name.replace(/\.ts$/, ending), text.replaceAll(/"\.\/(\w)\.ts"/g, `"./$1${ending}"`)]))
  const mts = withEnding(".mts")
  it.each([
    ["the nearest package.json says so", files, NODE, '{ "type": "module" }', false],
    ["it says CommonJS", files, NODE, '{ "type": "commonjs" }', true],
    ["it says nothing", files, NODE, "{}", true],
    ["it says what Node does not know", files, NODE, '{ "type": "modul" }', true],
    ["one that stands nearer says CommonJS", { ...files, ...nested, "in/package.json": "{}" }, NODE, '{ "type": "module" }', true],
    ["the one above says so", { ...files, ...nested }, NODE, '{ "type": "module" }', false],
    ["the ending says so", mts, NODE, "{}", false],
    ["the ending says CommonJS, whatever the package.json says", withEnding(".cts"), NODE, '{ "type": "module" }', true],
    ["TypeScript does not read the package.json", files, KINDS.es[0], '{ "type": "module" }', true],
    ["TypeScript writes CommonJS, whatever the ending says", mts, KINDS.commonjs[0], "{}", true],
    ["TypeScript writes CommonJS, whatever the package.json says", files, KINDS.commonjs[0], '{ "type": "module" }', true],
  ] as const)("%s", async (_, program, options, manifest, isHeld) => {
    const { entries, extracted } = await judged(write(program, options, manifest))
    const g = ["in/a.ts#g", "a.mts#g", "a.cts#g", "a.ts#g"].find((name) => extracted.includes(name))
    expect(g).toBeDefined()
    expect(Object.hasOwn(entries, g!)).toBe(isHeld)
  })
  // Node refuses a cycle with a `require` of an ES module (T-P6-862), and every file below a `package.json` that it cannot read.
  it.each([
    ["one file of the two is none", { ...mts, "a.mts": mts["a.mts"]!.replace("b.mts", "b.ts"), "b.ts": mts["b.mts"]! }, "{}", "a.mjs", "ERR_REQUIRE_CYCLE_MODULE"],
    ["the package.json cannot be read", files, "{", "a.js", "ERR_INVALID_PACKAGE_CONFIG"],
  ] as const)("%s: no file loads, and the function is refused", async (_, program, manifest, main, says) => {
    const dir = write(program, { ...NODE, rewriteRelativeImportExtensions: true }, manifest)
    outputOf(process.execPath, [resolve("node_modules/typescript/bin/tsc"), "-p", dir])
    writeFileSync(join(dir, "run.mjs"), `console.log(await import("./out/${main}").then(() => "loads", (error) => error.code))\n`)
    expect(outputOf(process.execPath, [join(dir, "run.mjs")]).trim()).toBe(says)
    expect((await judged(dir)).refused.filter((name) => name.endsWith("#g"))).toHaveLength(1)
  })
})

describe("a module whose loading always throws is refused", () => {
  const g = "export const g = (): number => 2\n"
  it.each([["bare", "throw new Error('x')\n"], ["in a block", "{ throw new Error('x') }\n"]])("%s", async (_, thrown) => {
    const dir = at("es", { "a.ts": g + thrown, "b.ts": 'import { g } from "./a.ts"\nexport const h = (): number => 1\nexport const k = (): number => g()\n', "c.ts": "export const c = (): number => 3\n" })
    expect(node(dir, 'async (load) => `${await load("a")} ${await load("b")} ${(await load("c")).c()}`')).toBe("undefined undefined 3")
    const { extracted, refused, messages } = await judged(dir)
    expect(extracted).toEqual(["c.ts#c"])
    expect(refused).toEqual(expect.arrayContaining(["a.ts#g", "b.ts#h", "b.ts#k"]))
    for (const each of ["a.ts, so g", "b.ts, so h", "b.ts, so k"]) expect(messages.filter((message) => message.startsWith("TSL-E242") && message.includes("(a.ts:2:") && message.includes(`always ends the loading of ${each} is never there`))).toHaveLength(1)
  })
  const LOADED: readonly (readonly [name: string, files: Files, kind?: Kind])[] = [
    ["one that a condition stands before", { "a.ts": `${g}if (g() > 5) throw new Error("x")\n` }],
    ["one in a function", { "a.ts": `${g}export const f = (): never => { throw new Error("x") }\n` }],
    ["one in a module that is loaded beside it, and whose end nobody waits for", { "a.ts": `${g}import("./t.ts").catch(() => 0)\n`, "t.ts": 'export const t: number = 1\nthrow new Error("x")\n' }],
    ["one in a module that a function loads with `require`", { "a.ts": `declare const require: (name: string) => unknown\n${g}export const later = (): unknown => require("./t.ts")\n`, "t.ts": 'export const t: number = 1\nthrow new Error("x")\n' }, "commonjs"],
    ["one in a module that a function loads", { "a.ts": `${g}export const later = async (): Promise<unknown> => import("./t.ts")\n`, "t.ts": 'export const t: number = 1\nthrow new Error("x")\n' }],
    ["one in a module that only types are taken from", { "a.ts": `${g}export type T = number\n`, "t.ts": 'export type T = number\nthrow new Error("x")\n', "b.ts": 'import type { T } from "./t.ts"\nexport const h = (n: T): T => n\n' }],
  ]
  it.each(LOADED.map(([name, files, kind]) => [name, files, kind ?? "es"] as const))("not %s", async (_, files, kind) => {
    const dir = at(kind, files)
    expect(node(dir, 'async (load) => String((await load("a")).g())')).toBe("2")
    const { extracted } = await judged(dir)
    expect(extracted).toEqual(expect.arrayContaining(["a.ts#g", ...("b.ts" in files ? ["b.ts#h"] : [])]))
  })
})

describe("only what surely runs nothing is left out", () => {
  // Every kind that the list has, with a line that has it and `g`, and that calls nobody.
  const SURE: Readonly<Partial<Record<keyof typeof SyntaxKind, string>>> = {
    Identifier: "const x = g", StringLiteral: 'const x = ["a", g]', NoSubstitutionTemplateLiteral: "const x = [`a`, g]", NumericLiteral: "const x = [1, g]", BigIntLiteral: "const x = [1n, g]", RegularExpressionLiteral: "const x = [/a/, g]",
    TrueKeyword: "const x = [true, g]", FalseKeyword: "const x = [false, g]", NullKeyword: "const x = [null, g]",
    ObjectLiteralExpression: "const x = {}\nconst y = g", PropertyAssignment: "const x = { a: g }", ShorthandPropertyAssignment: "const x = { g }", ArrayLiteralExpression: "const x = [g]", OmittedExpression: "const x = [, g]",
    ComputedPropertyName: 'const x = { ["a"]: g }', FunctionDeclaration: "function x(): number { return g() }", FunctionExpression: "const x = function (): number { return g() }", ArrowFunction: "const x = (): number => g()",
    MethodDeclaration: "const x = { m(): number { return g() } }", GetAccessor: "const x = { get m(): number { return g() } }", SetAccessor: "const x = { set m(_: number) { g() } }", Constructor: "class X { constructor() { g() } }",
    ClassDeclaration: "class X { m(): number { return g() } }", ClassExpression: "const x = class { m(): number { return g() } }", PropertyDeclaration: "class X { static readonly s = g; readonly n = g() }", SemicolonClassElement: "class X { m(): number { return g() }; }",
    EnumDeclaration: "enum E { A }\nconst x = [E, g]", EnumMember: "enum E { A = -1, B = 1 << 2 }\nconst x = [E, g]", VariableDeclaration: "let x = g", ExportAssignment: "export default g", EmptyStatement: "const x = g;;",
    ParenthesizedExpression: "const x = (g)", AsExpression: "const x = g as () => number", SatisfiesExpression: "const x = g satisfies () => number", TypeAssertionExpression: "const x = <() => number>g", NonNullExpression: "const x = g!",
    PropertyAccessExpression: "const o = { a: { b: g } }\nconst x = o.a.b", ConditionalExpression: 'const x = typeof g === "function" ? g : 1', TypeOfExpression: "const x = typeof g", VoidExpression: "const x = void g",
    BinaryExpression: "const x = [g === undefined, g ?? 1, 1 + 2]", PrefixUnaryExpression: "const x = [!g, -1, -1n]",
  }
  const kinds = Object.entries(SyntaxKind).filter(([name, kind]) => typeof kind === "number" && !/^(?:First|Last)/.test(name)) as [keyof typeof SyntaxKind, SyntaxKind][]
  it("of TypeScript's own kinds each is in the list, or a type or a modifier, or it counts, and so does one that TypeScript has not yet", () => {
    const counts = (kind: number): boolean => running({ kind, forEachChild: () => undefined } as unknown as Node, () => true).length === 1
    expect(counts(100_000)).toBe(true)
    const notCounted = kinds.filter(([, kind]) => !RUNS_NOTHING.has(kind) && !counts(kind)).map(([name]) => name)
    const typesAndModifiers = /^(?:(?:Any|Unknown|Never|Void|Undefined|Object|String|Number|Boolean|BigInt|Symbol)Keyword|(?:Export|Default|Declare|Abstract|Async|Static|Readonly|Const|Public|Private|Protected|Override|Accessor)Keyword|TypeParameter|InterfaceDeclaration|TypeAliasDeclaration)$/
    expect(notCounted.filter((name) => !typesAndModifiers.test(name) && !(SyntaxKind[name] >= SyntaxKind.FirstTypeNode && SyntaxKind[name] <= SyntaxKind.LastTypeNode))).toEqual([])
    expect(kinds.filter(([, kind]) => RUNS_NOTHING.has(kind)).map(([name]) => name).filter((name) => SURE[name] === undefined)).toEqual([])
  })
  it.each(Object.entries(SURE))("%s", async (name, line) => {
    const dir = at("commonjs", one(`${G}${line}\n${LIMIT}`))
    expect(node(dir, SEEN)).toBe("")
    withProject({ repoRoot: dir, tsconfig: join(dir, "tsconfig.json") }, ({ sourceFiles }) => {
      const found = new Set<SyntaxKind>()
      const visit = (at: Node): void => { found.add(at.kind); at.forEachChild(visit) }
      sourceFiles.forEach(visit)
      expect(found).toContain(SyntaxKind[name as keyof typeof SyntaxKind])
    })
    const { entries, extracted } = await judged(dir)
    expect(extracted).toContain("a.ts#g")
    expect(entries).toEqual({})
  })
  it("a static field that a setter of the class below sees, where a field is an assignment", async () => {
    const options = { ...KINDS.es[0], useDefineForClassFields: false }
    const dir = write(one(`${G}class B { static set x(_: number) { call(g) } }\nclass K extends (B as unknown as new () => object) { static x = 1 }\n${LIMIT}`), options, KINDS.es[1])
    expect(node(dir, SEEN)).toBe("ReferenceError")
    expect(Object.keys((await judged(dir)).entries)).toEqual(["a.ts#g"])
  })
})

it.each([["a variable, beside a refused one of its statement", "export const r = (): boolean => new WeakMap().has({}), g = (): number => limit\n"], ["a function, beside a refused one", "export const r = (): boolean => new WeakMap().has({})\nexport function g(): number { return limit }\n"]])(
  "a function that can run too early and that is neither extracted nor refused is an error, and is not left out in silence: %s", async (_, declared) => {
    const dir = at("es", one(`${declared}call(g)\n${LIMIT}`))
    const tsconfig = join(dir, "tsconfig.json")
    const { program, outcomes } = await extractTypeValid(tsconfig, { repoRoot: dir })
    expect(outcomes.filter(({ status }) => status === "refused").map(({ decl }) => decl)).toContain("v:a.ts#r")
    const without = { ...program, modules: program.modules.map((module) => ({ ...module, functions: module.functions.filter(({ name }) => name !== "g") })) }
    const ids = (given: typeof outcomes): readonly string[] => withProject({ repoRoot: dir, tsconfig }, (project) => [...heldEarlyAssumptions(without, given, project, dir, () => undefined).values()].flat().map(({ id }) => id))
    expect(() => ids(outcomes)).toThrow(/a\.ts:\d+:\d+ can run before a value it reads is there, and nothing says what became of it/)
    // One of that name in another file says nothing of it.
    const elsewhere = outcomes.filter(({ decl }) => decl === "v:a.ts#g").map((each) => ({ ...each, status: "refused" as const, decl: "v:b.ts#g" as typeof each.decl, span: { ...each.span!, file: "b.ts" } }))
    expect(() => ids([...outcomes, ...elsewhere])).toThrow(/nothing says what became of it/)
    expect(ids(outcomes.map((each) => (each.decl === "v:a.ts#g" ? { ...each, status: "refused" as const } : each)))).toEqual([])
  })

it("a class whose member nobody accounts for is an error too, and no type alone", async () => {
  const dir = at("es", { "a.ts": `const call = (f: () => number): void => { f() }\nexport class K { m(): number { return limit } }\ncall(() => new K().m())\n${LIMIT}` })
  const tsconfig = join(dir, "tsconfig.json")
  const { program, outcomes } = await extractTypeValid(tsconfig, { repoRoot: dir })
  const entries = (given: typeof program, judgedAs = outcomes): number => withProject({ repoRoot: dir, tsconfig }, (project) => [...heldEarlyAssumptions(given, judgedAs, project, dir, () => undefined).values()].flat().length)
  expect(entries(program)).toBeGreaterThan(0)
  const without = { ...program, modules: program.modules.map((module) => ({ ...module, functions: module.functions.filter(({ name }) => !name.startsWith("K")) })) }
  expect(() => entries(without)).toThrow(/nothing says what became of it/)
  expect(() => entries(without, outcomes.filter(({ decl }) => !decl.includes("#K")))).toThrow(/nothing says what became of it/)
})

it.each([
  ["a field with a value", "export class B { readonly n: number; constructor() { this.n = limit } }\nexport class D extends B { readonly z: number = 1 }\n"],
  ["a field without a value", "export class B { readonly n: number; constructor() { this.n = limit } }\nexport class D extends B { readonly z!: number }\n"],
  ["an abstract method", "export class B { readonly n: number; constructor() { this.n = limit } }\nexport abstract class A extends B { abstract m(): number }\nexport class D extends A { m(): number { return 1 } }\n"],
])("a class that is a type and has no function of its own is no error: %s", async (_, classes) => {
  const { entries, extracted, refused } = await judged(at("commonjs", one(`${classes}export const mk = (): number => new D().n\ncall(mk)\n${LIMIT}`)))
  expect([...Object.keys(entries), ...refused]).toEqual(expect.arrayContaining(["a.ts#B.constructor", "a.ts#mk"]))
  expect(extracted).toContain("a.ts#limit")
})

it("a pattern that is refused is no error", async () => {
  const { entries, refused } = await judged(at("es", one(`export const { g } = { g: (): number => limit }\ncall(g)\n${LIMIT}`)))
  expect(entries).toEqual({})
  expect(refused.filter((name) => name.startsWith("a.ts#"))).not.toEqual([])
})

it.each([["the implementation", "return limit", ["a.ts#g"], []], ["a refused one", "return new WeakMap().has({}) ? 1 : limit", [], ["a.ts#g"]], ["one whose first signature is refused", "for (const [i = 0] of [[n]]) return Number(i); return limit", [], ["a.ts#g"]]] as const)("an overload set: %s", async (_, body, held, refusedToo) => {
  const { entries, refused } = await judged(at("es", one(`export function g(n: number): number\nexport function g(n: string): number\nexport function g(n: number | string): number { ${body} }\ncall(() => g(1))\n${LIMIT}`)))
  expect(Object.keys(entries)).toEqual(held)
  expect(refused).toEqual(expect.arrayContaining([...refusedToo]))
})

it("a function that is refused together with a namespace of its name, or with others of its statement, is no error", async () => {
  const { entries, refused } = await judged(at("es", one(`export function g(): number { return limit }\nexport namespace g { export const k = 1 }\nexport const a = (): number => new WeakMap().has({}) ? 1 : limit, b = (): number => limit\ncall(g)\ncall(a)\ncall(b)\n${LIMIT}`)))
  expect(refused).toEqual(expect.arrayContaining(["a.ts#g", "a.ts#a"]))
  expect(Object.keys(entries)).toEqual(["a.ts#b"])
})

/** In JavaScript the parser lists what it makes of a comment before the statement that the comment stands in, and that one goes round it (T-P6-686). */
describe("a function of a JavaScript file with JSDoc", () => {
  const DOCS = {
    "@typedef": (i: number) => `/** @typedef {number} T${i} */\n`,
    "@overload": () => "/**\n * @overload\n * @returns {number}\n */\n",
    "@import": (i: number) => `/** @import { R as T${i} } from "./b.js" */\n`,
  } as const
  const rows = (["a.js", "a.cjs"] as const).flatMap((file) => (Object.keys(DOCS) as (keyof typeof DOCS)[]).flatMap((doc) => [2, 4, 7].map((count) => ({ file, doc, count }))))
  it.each(rows)("$file, $doc before each of $count functions that call each other: all have an entry, and it names the call", async ({ file, doc, count }) => {
    const e = file === "a.js" ? "export " : ""
    const functions = Array.from({ length: count }, (_, i) => `${DOCS[doc](i)}/** @returns {number} */\n${e}function f${i}() { return ${i + 1 < count ? `f${i + 1}()` : "limit"} }\n`)
    const text = `${functions.join("")}/** @param {() => number} g @returns {number} */\nfunction call(g) { return g() }\n${e}const early = call(f0)\n/** @typedef {number} Z */\n${e}const limit = Math.max(1, 2)\n${e === "" ? "module.exports = { f0, early }\n" : ""}`
    const config = programConfig({ compilerOptions: { target: "es2024", lib: ["ES2024"], strict: true, types: [], allowJs: true, checkJs: true, noEmit: true, ...NODE }, include: ["*"] })
    const dir = write({ [file]: text, "b.ts": "export interface R { readonly a: number }\n", "tsconfig.json": config }, NODE, KINDS.es[1])
    const { program } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
    const place = (part: string): string => {
      const before = text.slice(0, text.indexOf(part)).split("\n")
      return `${file}:${before.length}:${before.at(-1)!.length + 1}`
    }
    const entries = program.modules.flatMap(({ assumptions }) => assumptions).filter(({ id }) => id.startsWith("a:held-early."))
    expect(entries.map(({ id }) => id)).toEqual(functions.map((_, i) => `a:held-early.f${i}.1`))
    for (const { note } of entries) expect(note).toContain(`\`limit\` (${place("limit = ")}) has none until its line has run, and the code at ${place("call(f0)")} can run before that`)
  })

  it("of two that can call it early, the one that is listed first is named, though it stands lower", async () => {
    const config = programConfig({ compilerOptions: { target: "es2024", lib: ["ES2024"], strict: true, types: [], allowJs: true, checkJs: true, noEmit: true, ...NODE }, include: ["*"] })
    const dir = write({
      "a.js": '/** @returns {number} */\nexport function g() { return limit }\n/** @import { back as B } from "./b.js" */\ng()\nexport const limit = Math.max(1, 2)\n',
      "b.js": 'import { g } from "./a.js"\n/** @returns {number} */\nexport function back() { return g() }\n',
      "tsconfig.json": config,
    }, NODE, KINDS.es[1])
    const { program } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
    const notes = program.modules.flatMap(({ assumptions }) => assumptions).filter(({ id }) => id === "a:held-early.g.1").map(({ note }) => note)
    expect(notes).toEqual([expect.stringContaining("the code at a.js:3:5 can run before that")])
  })
})
