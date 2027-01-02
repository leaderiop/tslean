import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterAll, describe, expect, it } from "vitest"
import type { ModuleSourceMap } from "@ts-lean/translate"
import { MERGED_VALUES, type GoldenSchemaDomain, type TsirModule } from "@ts-lean/tsir"
import { runCommand } from "../../../tests/support/run-command.mjs"
import { programConfig } from "../../front/test/support/program-config.ts"
import { recordings } from "../../translate/test/support/recorded-tsir.ts"
import { ASSUMPTION_FAMILIES, familyOf } from "../src/assumption-families.ts"
import { assembleReport, validateReport, type ReportStep } from "../src/commands/verify.ts"
import { leanCorpusTranslation } from "../src/pipeline/translation.ts"

const recorded = recordings(import.meta.url)

/* T-P6-311 (EL-COMP-013 §4): what an assumption says has to be false of each program that breaks a claim resting on it, or the text protects
 * nobody. Each family of the table has a row here: a program that is accepted, a use of it that keeps the claim, a use that breaks it, and the
 * words of the entry that are false of that use. A family of the table with neither a row nor a reason why it can have none fails. */

interface Row {
  readonly files: Readonly<Record<string, string>>
  /** The claim, as the body of a function: `M` is `a.ts`; `E`, `Fiber` and `Cause` are Effect's. The entry is true there, and so is the claim. */
  readonly holds: string
  /** The same claim, where what the entry says is not so. */
  readonly breaks: string
  /** What Node finds in the place of files of the program, for the one run or the other. */
  readonly holdsWith?: Readonly<Record<string, string>>
  readonly breaksWith?: Readonly<Record<string, string>>
  /** The words of the entry that are false in the second run, and why. */
  readonly words: string
  readonly why: string
  readonly options?: object
  readonly usesEffect?: true
  /** The declaration that the entry is of, where it is not `f`. */
  readonly of?: string
  /** The parameter whose type is that of a schema, as the manifest of the front end has it: a recording has none (`schema-domain-report.test.ts` has the real one). */
  readonly domain?: GoldenSchemaDomain
}

const one = (text: string): Readonly<Record<string, string>> => ({ "a.ts": `${text}\n` })
/** A claim that a function given answers two calls alike, whose values are one value in the model. */
const alike = (program: string, args: string, breaks: string, words: string): Row => ({
  files: one(program), holds: `return M.f(() => true${args})`, breaks, words, why: "the function given tells apart two values that are one in the model",
})
const unknowns = (args: string, breaks: string, words: string): Row =>
  alike("export const f = (g: (v: unknown) => boolean, v: unknown, w: unknown): boolean => g(v) === g(w)", `, ${args}`, `return M.f(${breaks}, ${args})`, words)
const UNKNOWNS = MERGED_VALUES.unknownOther
/** An Effect that the program runs and does not build, as `given` hands it in: when `f` succeeds, the Effect had no defect. One that has a failure too is caught with it. */
const mixed = (program: string, given: string, before = ""): Row => {
  const claim = (e: string): string => `${before}const e = ${e}; const had = E.runSyncExit(e), got = E.runSyncExit(${given})
    return !(got._tag === "Success" && had._tag === "Failure" && had.cause.reasons.some((reason) => reason._tag === "Die"))`
  return {
    files: one(`import { Context, Effect } from "effect"\n${program}`), usesEffect: true, holds: claim('E.fail("missing")'),
    breaks: claim('E.ensuring(E.fail("missing"), E.sync(() => { throw "closing" }))'), words: "never with a failure and a defect in one cause", why: "the cause has both, and the handler of the failure runs",
  }
}
const NONE = '() => Effect.succeed("none")'
const PACKAGE = {
  "node_modules/pkg/package.json": '{ "name": "pkg", "version": "1.0.0", "type": "module", "types": "index.d.ts", "main": "index.js" }',
}

/** By the name of the family; after `: ` which of its texts. */
const ROWS: Readonly<Record<string, Row>> = {
  "realm.1": {
    files: one("export const f = (xs: readonly number[]): number => xs.map((x) => x + 1).length"), holds: "return M.f([1]) === 1",
    breaks: "Array.prototype.map = () => []; return M.f([1]) === 1", words: "builtins unmodified", why: "`map` is another function",
  },
  "realm.2": {
    files: one("export const f = (o: { readonly v: number }): boolean => o.v === o.v"), holds: "return M.f({ v: 1 })",
    breaks: "let n = 0; return M.f(new Proxy({ v: 1 }, { get: () => ++n }))", words: "no Proxies", why: "the argument is one",
  },
  "realm.3": {
    files: one("export const f = (o: { readonly v: number }): boolean => o.v === o.v"), holds: "return M.f({ v: 1 })",
    breaks: "let n = 0; return M.f({ get v() { return ++n } })", words: "no accessors", why: "`v` is one",
  },
  "realm.4": {
    files: one("export async function tick(): Promise<void> {}\nexport async function f(o: { v: number }): Promise<number> { const a = o.v; await tick(); return o.v - a }"),
    holds: "return (await M.f({ v: 1 })) === 0", breaks: "const o = { v: 1 }; const p = M.f(o); o.v = 5; return (await p) === 0",
    words: "no cross-`await` shared mutable state", why: "the caller writes the object that `f` reads again after its `await`",
  },
  "realm.5": {
    files: one("export function f(n: number): number { return n <= 0 ? 0 : f(n - 1) }"), holds: "return M.f(10) === 0",
    breaks: "return M.f(1e6) === 0", words: "bounded recursion depth", why: "a million calls are more than the stack holds",
  },
  "realm.6": {
    files: one("export const f = (o: { readonly v: number }): boolean => ({ ...o }).v === o.v"), holds: "return M.f({ v: 1 })",
    breaks: 'return M.f(Object.defineProperty({}, "v", { value: 1, enumerable: false }))', words: "own, enumerable data properties", why: "`v` is not enumerable, and a spread leaves it out",
  },
  "realm.7": {
    files: one("export const f = (d: Date): number => d.getTime()"), holds: 'return typeof M.f(new Date(0)) === "number"',
    breaks: 'return typeof M.f(Object.create(Date.prototype)) === "number"', words: "was made by the `Date`, `Map` or `Set` of this realm itself", why: "the object has the prototype alone",
  },
  "realm.8": {
    files: one("export const f = (d: Date, g: () => void): boolean => { const a = d.getHours(); g(); return d.getHours() === a }"), holds: "return M.f(new Date(0), () => {})",
    breaks: 'process.env.TZ = "UTC"; return M.f(new Date(0), () => { process.env.TZ = "Asia/Tokyo" })', words: "does not change during the run", why: "the time zone is set between the two reads",
  },
  "realm.9": {
    files: one("export const f = (s: string): number => (s + s).length"), holds: 'return M.f("ab") === 4',
    breaks: 'return M.f("a".repeat(536870888)) === 1073741776', words: "a text has at most 536870888 UTF-16 code units", why: "the sum is twice as long",
  },
  "a write whose target is not shown": {
    files: one("export const f = (xs: readonly number[]): number => xs.map((x) => x + 1).length\nexport const w = (o: any, k: string): void => { o[k] = () => [] }"),
    holds: "M.w({}, \"map\"); return M.f([1]) === 1", breaks: 'M.w(Array.prototype, "map"); return M.f([1]) === 1',
    words: "it is assumed to be none of the library", why: "the write in `w` gets a prototype of the library",
  },
  "a built-in handed to a package": {
    files: {
      "a.ts": 'import { take } from "pkg"\ntake(Array)\nexport const f = (xs: readonly number[]): number => Array.from(xs).length\n', ...PACKAGE,
      "node_modules/pkg/index.d.ts": "export declare const take: (x: unknown) => void\n", "node_modules/pkg/index.js": "export const take = () => {}\n",
    },
    breaksWith: { "node_modules/pkg/index.js": "export const take = (A) => { A.from = () => [] }\n" },
    holds: "return M.f([1]) === 1", breaks: "return M.f([1]) === 1", words: "which is assumed not to change it", why: "the package replaces `Array.from`",
  },
  await: {
    files: one("export async function tick(): Promise<void> {}\nexport async function f(o: { v: number }): Promise<number> { const a = o.v; await tick(); return o.v - a }"),
    holds: "return (await M.f({ v: 1 })) === 0", breaks: "const o = { v: 1 }; const p = M.f(o); o.v = 5; return (await p) === 0",
    words: "ran to completion before the next statement", why: "the caller goes on before `tick` has answered",
  },
  "realm.5, located": {
    files: one("const down = (n: number): number => (n <= 0 ? 0 : down(n - 1))\nexport function f(n: number): number { try { return down(n) } catch { return -5 } }"), holds: "return M.f(10) === 0",
    breaks: "return M.f(1e6) === 0", words: "makes a result of the `RangeError`", why: "a million calls are more than the stack holds, and `f` gives -5",
  },
  "realm.6, located": {
    files: one("export const f = (o: { readonly v: number }): boolean => ({ ...o }).v === o.v"), holds: "return M.f({ v: 1 })",
    breaks: 'return M.f(Object.defineProperty({}, "v", { value: 1, enumerable: false }))', words: "own, enumerable data properties", why: "`v` is not enumerable, and a spread leaves it out",
  },
  "realm.6, located: the kind of a value": {
    files: one('export const f = (o: { readonly v: number }): boolean => typeof o === "object"'), holds: "return M.f({ v: 1 })",
    breaks: "return M.f(Object.assign(() => 0, { v: 1 }))", words: "is an object record, never an array, a function", why: "the value is a function that has the field",
  },
  "realm.7, located": {
    files: one("export const f = (d: Date): number => d.getTime()"), holds: 'return typeof M.f(new Date(0)) === "number"',
    breaks: 'return typeof M.f(Object.create(Date.prototype)) === "number"', words: "was made by the `Date`, `Map` or `Set` of this realm itself", why: "the object has the prototype alone",
  },
  "realm.7, located: a subclass of `Map`": {
    files: one("export const f = (m: ReadonlyMap<string, number>): boolean => m.has(\"a\") || m.get(\"a\") === undefined"), holds: "return M.f(new Map())",
    breaks: "return M.f(new (class extends Map { get(k) { return super.get(k) ?? 0 } })())", words: "not by a class that extends it", why: "the class gives 0 for a key that is not there",
  },
  "realm.7, located: a `Set` with an iterator of its own": {
    files: one("export const f = (s: ReadonlySet<string>): boolean => [...s].length === s.size"), holds: 'return M.f(new Set(["a"]))',
    breaks: 'return M.f(Object.defineProperty(new Set(["a"]), Symbol.iterator, { value: () => [][Symbol.iterator]() }))', words: "or with a well-known symbol as its key", why: "the spread asks the iterator of the object",
  },
  "realm.7, located: an `Effect` with an iterator of its own": {
    files: one('import { Effect } from "effect"\nexport const f = (e: Effect.Effect<number>): Effect.Effect<number> => Effect.gen(function* () { return yield* e })'), usesEffect: true, holds: "return E.runSync(M.f(E.succeed(1))) === 1",
    breaks: "return E.runSync(M.f(Object.defineProperty(E.succeed(1), Symbol.iterator, { value: () => E.succeed(7)[Symbol.iterator]() }))) === 1", words: "such as its iterator", why: "`yield*` runs what the iterator gives",
  },
  "realm.7, located: an `Effect` with a `value` of its own": {
    files: one('import { Effect } from "effect"\nexport const f = (e: Effect.Effect<number>): Effect.Effect<number> => Effect.map(e, (n) => n)'), usesEffect: true, holds: "const e = E.succeed(1); return E.runSync(M.f(e)) === E.runSync(e)",
    breaks: 'const e = Object.defineProperty(E.succeed(1), "value", { value: 7 }); return E.runSync(M.f(e)) === E.runSync(e)', words: "or its `value`", why: "`Effect.map` runs the `Effect` another way than who runs it alone",
  },
  "realm.10": {
    files: one("declare const top: { readonly Math: { abs: (n: number) => number } }\nexport const f = (n: number): number => Math.abs(n)\nexport function other(): void { top.Math.abs = () => 7 }"),
    holds: "try { M.other() } catch {} return M.f(-1) === 1", breaks: "globalThis.top = globalThis; try { M.other() } catch {} return M.f(-1) === 1",
    words: "none that only a browser has (e.g. `top`", why: "`top` is the global object there, so the write changes `Math.abs`; Node has no `top`, and the write throws",
  },
  "realm.8, located": {
    files: one("export const f = (d: Date, g: () => void): boolean => { const a = d.getHours(); g(); return d.getHours() === a }"), holds: "return M.f(new Date(0), () => {})",
    breaks: 'process.env.TZ = "UTC"; return M.f(new Date(0), () => { process.env.TZ = "Asia/Tokyo" })', words: "does not change during the run", why: "the time zone is set between the two reads",
  },
  sequential: {
    files: one('import { Effect } from "effect"\nexport const f = (): Effect.Effect<number> => Effect.succeed(1)'), usesEffect: true, holds: "return E.runSync(M.f()) === 1",
    breaks: 'const x = await E.runPromiseExit(E.gen(function* () { const b = yield* E.forkChild(M.f()); yield* Fiber.interrupt(b); return yield* Fiber.await(b) })); return x.value._tag === "Success"',
    words: "no fibers", why: "a fiber runs it and is stopped before it answers",
  },
  files: {
    files: { "a.ts": 'import { two } from "#x"\nexport const f = (): number => two\n', "x.ts": "export const two: number = 2\n", "out/x.js": "export const two = 2\n" },
    breaksWith: { "out/x.js": "export const two = 3\n" }, options: { paths: { "#x": ["./x.ts"] } },
    holds: "return M.f() === 2", breaks: "return M.f() === 2", words: "the program runs the files that the checker read", why: "the package names another file for `#x`",
  },
  "script-files": {
    files: { "a.ts": "function g(): number { return 1 }\nfunction f(): number { return g() }\nObject.assign(globalThis, { answer: f })\n", "b.ts": 'eval("g = () => 2")\n' },
    holds: 'await import("./b.ts").catch(() => {}); return answer() === 1',
    breaks: `const { runInThisContext } = await import("node:vm"), { stripTypeScriptTypes } = await import("node:module"), { readFileSync } = await import("node:fs")
      for (const name of ["a.ts", "b.ts"]) runInThisContext(stripTypeScriptTypes(readFileSync(new URL(name, import.meta.url), "utf8")))
      return answer() === 1`,
    words: "each file without import and export is a module of its own", why: "both files run as scripts in one scope, and `b.ts` writes the `g` of `a.ts`",
  },
  "declared-types": {
    files: {
      "a.ts": 'import type { T } from "pkg"\nexport const f = (x: T): boolean => x.k * 0 === 0\n', ...PACKAGE,
      "node_modules/pkg/index.d.ts": "export interface T { readonly k: number }\nexport declare const make: () => T\n", "node_modules/pkg/index.js": "export const make = () => ({ k: 1 })\n",
    },
    breaksWith: { "node_modules/pkg/index.js": 'export const make = () => ({ k: "x" })\n' },
    holds: 'return M.f((await import("pkg")).make())', breaks: 'return M.f((await import("pkg")).make())', words: "a value of a type that a declaration file states is one of those it states", why: "the code of the package makes one with a text for `k`",
  },
  "installed-effect": {
    files: {
      "a.ts": 'import { Effect } from "effect"\nexport const f = (n: number): Effect.Effect<number> => Effect.map(Effect.succeed(n), (x) => x + 1)\n',
      "node_modules/effect/package.json": '{ "name": "effect", "version": "4.9.9", "type": "module", "exports": { ".": { "types": "./dist/index.d.ts", "default": "./dist/index.js" } } }',
      "node_modules/effect/dist/index.d.ts": 'export * as Effect from "./Effect.js"\n', "node_modules/effect/dist/index.js": 'export * as Effect from "./Effect.js"\n',
      "node_modules/effect/dist/Effect.d.ts": `export interface Effect<out A, out E = never, out R = never> { readonly "~effect/Effect": { readonly _A: A; readonly _E: E; readonly _R: R } }
export declare const succeed: <A>(value: A) => Effect<A>\nexport declare const map: <A, E, R, B>(self: Effect<A, E, R>, f: (a: A) => B) => Effect<B, E, R>\n`,
      "node_modules/effect/dist/Effect.js": "export const succeed = (v) => ({ v })\nexport const map = (self, f) => ({ v: f(self.v) })\n",
    },
    breaksWith: { "node_modules/effect/dist/Effect.js": "export const succeed = (v) => ({ v })\nexport const map = (self) => self\n" },
    holds: "return M.f(1).v === 2", breaks: "return M.f(1).v === 2", words: "the installed effect@4.9.9 is not a copy that we compared with our rows; we assume that it behaves as they say", why: "its `map` ignores the function",
  },
  "function-input": {
    files: one("export const f = (g: (n: number) => number): boolean => g(1) === g(1)"), holds: "return M.f((n) => n)", breaks: "let n = 0; return M.f(() => ++n)",
    words: "answers equal calls equally", why: "the function given counts its calls",
  },
  "function-input: how a port operation ends": mixed(
    `export interface S { readonly load: (k: string) => Effect.Effect<string, string> }\nexport const Store = Context.Service<S>("Store")
export const f = (k: string): Effect.Effect<string, never, S> => Effect.gen(function* () { const store = yield* Store; return yield* Effect.catch(store.load(k), ${NONE}) })`,
    'E.provide(M.f("k"), Layer.succeed(M.Store, { load: () => e }))', 'const { Layer } = await import("effect"); ',
  ),
  "function-input: how an Effect that is given ends": mixed(`export const f = (e: Effect.Effect<string, string>): Effect.Effect<string> => Effect.catch(e, ${NONE})`, "M.f(e)"),
  "function-input: how the answer of a function that is given ends": mixed(`export const f = (g: () => Effect.Effect<string, string>): Effect.Effect<string> => Effect.catch(g(), ${NONE})`, "M.f(() => e)"),
  // A callback that the program does not show has no emission (TSL-E500), so nothing rests on one.
  "function-input: how an Effect that a callback answers ends": mixed(`export const f = (e: Effect.Effect<string, string>): Effect.Effect<string> => Effect.catch(Effect.flatMap(Effect.succeed(1), () => e), ${NONE})`, "M.f(e)"),
  "function-input: how an Effect that a generator runs ends": mixed(`export const f = (e: Effect.Effect<string, string>): Effect.Effect<string> => Effect.catch(Effect.gen(function* () { return yield* e }), ${NONE})`, "M.f(e)"),
  "function-input: the key order": alike("export const f = (g: (o: { readonly a: number; readonly b: number }) => boolean, o: { readonly a: number; readonly b: number }): boolean => g(o) === g({ a: o.a, b: o.b })", ", { a: 1, b: 2 }", 'return M.f((o) => Object.keys(o)[0] === "a", { b: 2, a: 1 })', "the order of the keys"),
  "function-input: the identity": alike("export const f = (g: (d: Date) => boolean, d: Date): boolean => g(d) === g(new Date(d.getTime()))", ", new Date(0)", "const d = new Date(0); return M.f((x) => x === d, d)", "the identity of an object"),
  "function-input: the frozen state": alike("export const f = (g: (o: { readonly a: number }) => boolean, o: { readonly a: number }): boolean => g(o) === g({ a: o.a })", ", { a: 1 }", "return M.f((o) => Object.isFrozen(o), Object.freeze({ a: 1 }))", "the frozen state of an object"),
  "function-input: an own undefined": alike("export const f = (g: (o: { readonly a?: number }) => boolean, o: { readonly a?: number }): boolean => o.a === undefined ? g(o) === g({}) : true", ", {}", 'return M.f((o) => "a" in o, { a: undefined })', "a key that holds `undefined` and a missing one"),
  "function-input: a field the type does not declare": alike("export const f = (g: (o: { readonly a: number }) => boolean, o: { readonly a: number }): boolean => g(o) === g({ a: o.a })", ", { a: 1 }", 'return M.f((o) => "b" in o, { a: 1, b: 2 })', "a key that the type does not name"),
  "function-input: the text of a function": alike("export const f = (g: (h: (n: number) => number) => boolean): boolean => g((x) => x) === g((y) => y)", "", 'return M.f((h) => String(h).includes("x"))', "the text of a function"),
  "function-input: two symbols": unknowns('Symbol("a"), Symbol("b")', '(v) => v.description === "a"', UNKNOWNS),
  "function-input: two bigints": unknowns("1n, 2n", "(v) => v === 1n", UNKNOWNS),
  "function-input: two functions": unknowns("Math.abs, Math.sin", "(v) => v(-1) === 1", UNKNOWNS),
  "function-input: two dates": unknowns("new Date(0), new Date(1)", "(v) => v.getTime() === 0", UNKNOWNS),
  "function-input: two objects of the library": unknowns("new Map([[1, 1]]), new Map()", "(v) => v.size === 1", UNKNOWNS),
  "code that nobody read": {
    files: {
      "a.ts": 'import { go } from "pkg"\nexport const xs: readonly number[] = [1]\nexport const start = (): void => go()\nexport const f = (): number => xs.length\n', ...PACKAGE,
      "node_modules/pkg/index.d.ts": "export declare const go: () => void\n", "node_modules/pkg/index.js": "export const go = () => {}\n",
    },
    breaksWith: { "node_modules/pkg/index.js": 'export const go = () => { void import("../../a.ts").then((m) => { m.xs.push(2) }) }\n' },
    holds: "M.start(); await later(); return M.f() === 1", breaks: "M.start(); await later(); return M.f() === 1", words: "changes nothing in this project", why: "the package loads the module and writes its list",
  },
  "the debugger of the host": {
    files: {
      "a.ts": 'import { go } from "pkg"\nexport const start = (): void => go()\nexport const f = (n: number): number => n + 1\n', ...PACKAGE,
      "node_modules/pkg/index.d.ts": "export declare const go: () => void\n", "node_modules/pkg/index.js": "export const go = () => {}\n",
    },
    breaksWith: {
      "node_modules/pkg/index.js": `import { Session } from "node:inspector"
export const go = () => { const s = new Session(); s.connect(); s.post("Debugger.enable"); s.post("Debugger.setBreakpointByUrl", { urlRegex: "a\\\\.ts$", lineNumber: 2, columnNumber: 42, condition: "(n = 41, false)" }) }
`,
    },
    holds: "M.start(); return M.f(1) === 2", breaks: "M.start(); return M.f(1) === 2", words: "none of the code that was not read uses the debugger of the host", why: "a breakpoint of the package gives the parameter another value",
  },
  unwritten: {
    files: one("export function f(o: { v: number }, g: () => void): boolean { const a = o.v; g(); return o.v === a }"), holds: "return M.f({ v: 1 }, () => {})",
    breaks: "const o = { v: 1 }; return M.f(o, () => { o.v = 9 })", words: "no write from outside", why: "the function given writes the object given",
  },
  "held-early": {
    files: { "a.ts": 'import { call } from "./b.ts"\nexport const f = (): number => limit\ncall(f)\nexport const limit: number = 2\n', "b.ts": "export const seen: string[] = []\nexport const call = (g: () => number): void => { try { seen.push(String(g())) } catch { seen.push(\"none\") } }\n" },
    holds: "return M.f() === 2", breaks: 'return (await import("./b.ts")).seen[0] === "2"', words: "no code of `f` runs before each value that it reads at module level is there", why: "`b.ts` calls it while `limit` has no value",
  },
  prototype: {
    files: one('export const f = (v: unknown): boolean => typeof v === "object" && v !== null && !Array.isArray(v) ? "toString" in v : true'), holds: "return M.f({})",
    breaks: "return M.f(Object.create(null))", words: "exactly `Object.prototype` as its prototype", why: "the object has no prototype",
  },
  "own-keys": {
    files: one('export const f = (v: unknown): boolean => (typeof v === "object" && v !== null ? Object.keys(v).length === 1 : true)'), holds: 'return M.f(["a"])',
    breaks: 'return M.f("a".match(/a/))', words: "no own key but its elements and `length`", why: "the list has the keys of a match too",
  },
  then: {
    files: one("export const f = async (o: { readonly id: number }): Promise<{ readonly id: number }> => o"), holds: "return (await M.f({ id: 1 })).id === 1",
    breaks: "return (await M.f({ id: 1, then: (give) => give({ id: 2 }) })).id === 1", words: "no member `then` that can be called, of its own or inherited", why: "the object has a `then`, and Node takes what it hands on",
  },
  "keyed-reads": {
    files: {
      "a.ts": "export const S: { readonly v: number } = { v: 1 }\nexport const f = (): number => S.v\n",
      "b.ts": `class C { readonly v: number; constructor(v: number) { this.v = v } }
const h = new C(1)
type DD = { [k: string]: { [k: string]: any } }
export const evil = (at: string, k: string): void => { const code = "imp" + "ort(" + JSON.stringify(at) + ").then((m) => { m.S.v = 2 })"; const o: any = Object.fromEntries([["replace", (h as unknown as DD)[k]![k]]]); const g = o.replace(code); void \`\${{ toString: g } as any}\` }
`,
    },
    holds: 'try { (await import("./b.ts")).evil(new URL("./a.ts", import.meta.url).href, "v") } catch {} await later(); return M.f() === 1',
    breaks: 'try { (await import("./b.ts")).evil(new URL("./a.ts", import.meta.url).href, "constructor") } catch {} await later(); return M.f() === 1',
    words: "None of the keyed reads listed here gives the built-in Function", why: "the read in `b.ts` gives it for the key `constructor`",
  },
  port: {
    files: one('import { Context, Effect } from "effect"\nexport interface Q { tags: string[] }\nexport interface S { readonly lookup: (q: Q) => Effect.Effect<number> }\nexport const Store = Context.Service<S>("Store")\nexport const f = (q: Q): Effect.Effect<boolean, never, S> => Effect.gen(function* () { const s = yield* Store; const n = q.tags.length; yield* s.lookup(q); return q.tags.length === n })'),
    usesEffect: true, holds: "return E.runSync(E.provideService(M.f({ tags: [] }), M.Store, { lookup: () => E.succeed(1) }))",
    breaks: 'return E.runSync(E.provideService(M.f({ tags: [] }), M.Store, { lookup: (q) => { q.tags.push("x"); return E.succeed(1) } }))', words: "neither writes nor retains its arguments", why: "the handler writes its argument",
  },
  cast: {
    files: one("export const f = (x: string | number): number => (x as string).length"), holds: 'return typeof M.f("ab") === "number"', breaks: 'return typeof M.f(5) === "number"',
    words: "assumed to be of the type that the `as` here gives it", why: "the value is a number",
  },
  "cast: a key of a table": {
    files: one('const table = { a: 1, b: 2 } as const\nexport const f = (k: "a" | "b"): number => table[k]'), holds: 'return typeof M.f("a") === "number"', breaks: 'return typeof M.f("c") === "number"',
    words: "the key is assumed one of the literal's own keys", why: "the key is none of them",
  },
  "cast: a function of Math": {
    files: one('export const f = (k: "floor" | "ceil", n: number): number => Math[k](n)'), holds: 'return M.f("floor", 1) === 1', breaks: 'return M.f("toString", 1) === 1',
    words: "the key is assumed one of its literal-union members", why: "the key is none of them",
  },
  nonNull: {
    files: one("export const f = (xs: readonly number[]): number => xs[0]!"), holds: 'return typeof M.f([1]) === "number"', breaks: 'return typeof M.f([]) === "number"',
    words: "assumed to be neither `null` nor `undefined`", why: "the list is empty",
  },
  predicate: {
    files: one('export const isText = (x: string | number): x is string => typeof x === "string" || x === 5\nexport const f = (x: string | number): number => isText(x) ? x.length : 0'),
    holds: 'return typeof M.f("ab") === "number"', breaks: 'return typeof M.f(5) === "number"', words: "the type predicate `x is string` is assumed to be true", why: "it says `true` of 5", of: "isText",
  },
  "in a specification": {
    files: one("//@ requires xs[0]! > 0\nexport function f(xs: readonly number[]): number { return xs.length }"), holds: "const xs = [1]; return typeof xs[0] === \"number\" && M.f(xs) === 1",
    breaks: 'const xs = []; return typeof xs[0] === "number"', words: "assumed to be neither `null` nor `undefined`", why: "the list that the condition speaks of is empty",
  },
  exact: {
    files: one("//@ exact o\nexport function f(o: { readonly v: number }): number { return Object.keys(o).length }"), holds: "return M.f({ v: 1 }) === 1", breaks: "return M.f({ v: 1, w: 2 }) === 1",
    words: "own-key set is ASSUMED to be exactly its declared type's", why: "the argument has the key `w` too",
  },
  callers: {
    files: one("export const f = (n: number): boolean => n * 0 === 0"), holds: "return M.f(1)", breaks: 'return M.f("x")', words: "every caller passes values of the declared types", why: "the argument is a text",
  },
  "callers: a list with its own `map`": {
    files: one("export const f = (xs: readonly number[]): boolean => xs.map((x) => x).length === xs.length"), holds: "return M.f([1])", breaks: "return M.f(Object.assign([1], { map: () => [] }))",
    words: "it has no own member with the name of a built-in one, or with a well-known symbol as its key", why: "Node calls the `map` of the list",
  },
  "callers: a list with its own `constructor`": {
    files: one("export const f = (xs: readonly number[]): boolean => xs.map((x) => x).length === xs.length"), holds: "return M.f([1])", breaks: "return M.f(Object.assign([1], { constructor: { [Symbol.species]: class { get length() { return 9 } } } }))",
    words: "it has no own member with the name of a built-in one, or with a well-known symbol as its key", why: "`map` asks the list for the constructor of the new one",
  },
  "callers: a list with its own iterator": {
    files: one("export const f = (xs: readonly number[]): boolean => [...xs].length === xs.length"), holds: "return M.f([1])", breaks: "return M.f(Object.assign([1], { [Symbol.iterator]: () => [][Symbol.iterator]() }))",
    words: "it has no own member with the name of a built-in one, or with a well-known symbol as its key", why: "the spread asks the iterator of the list",
  },
  "callers: a list that is not spread": {
    files: one("export const f = (xs: readonly number[]): boolean => [0].concat(xs).length === xs.length + 1"), holds: "return M.f([1, 2])", breaks: "return M.f(Object.assign([1, 2], { [Symbol.isConcatSpreadable]: false }))",
    words: "it has no own member with the name of a built-in one, or with a well-known symbol as its key", why: "`concat` takes it as one element",
  },
  "callers: a list of a class": {
    files: one("export const f = (xs: readonly number[]): boolean => xs.map((x) => x).length === xs.length"), holds: "return M.f([1])", breaks: "return M.f(new (class extends Array { map() { return [] } })(1, 2))",
    words: "its prototype is the `Array.prototype` of this realm", why: "Node calls the `map` of the class",
  },
  "callers: a list in a record": {
    files: one("export const f = (o: { readonly xs: readonly number[] }): boolean => o.xs.map((x) => x).length === o.xs.length"), holds: "return M.f({ xs: [1] })", breaks: "return M.f({ xs: Object.assign([1], { map: () => [] }) })",
    words: "Each list in them is an ordinary one", why: "the list is a part of the value",
  },
  "callers: a list that a function gives back": {
    files: one("export const f = (g: () => readonly number[]): boolean => g().map((x) => x).length === g().length"), holds: "return M.f(() => [1])", breaks: "return M.f(() => Object.assign([1], { map: () => [] }))",
    words: "Each list in them is an ordinary one", why: "the list is an answer",
  },
  "callers: a list in a list, in a union and in a dictionary": {
    files: one('export const f = (o: Readonly<Record<string, readonly (string | readonly string[])[]>>): boolean => { const x = (o["a"] ?? [])[0]; return x === undefined || typeof x === "string" || x.map((y) => y).length === x.length }'),
    holds: 'return M.f({ a: [["b"]] })', breaks: 'return M.f({ a: [Object.assign(["b"], { map: () => [] })] })', words: "Each list in them is an ordinary one", why: "the list is a part of a part",
  },
  "callers: a ring": {
    files: one("export interface Link { readonly v: number; readonly next: Link | null }\nexport const f = (l: Link, most: number): boolean => { let c = l; let n = 0; while (c.next !== null && n < most) { c = c.next; n += 1 } return c.next === null }"), holds: "return M.f({ v: 1, next: { v: 2, next: null } }, 1000)", breaks: "const ring = { v: 1, next: null }; ring.next = ring; return M.f(ring, 1000)",
    words: "a ring of linked objects, or a child that holds its parent, is not covered, and a statement that a call ends depends on this", why: "the walk never comes to an end",
  },
  schema: {
    files: one('import { Schema } from "effect"\nexport const Port = Schema.Number.check(Schema.isGreaterThan(0))\nexport const f = (p: typeof Port.Type): boolean => p > 0'), usesEffect: true,
    holds: "return M.f(1)", breaks: "return M.f(-1)", words: "is a value of the Effect schema", why: "the check of the schema refuses the argument",
    domain: { decl: "v:a.ts#f", param: 0, paramName: "p", schema: { module: "a.ts", name: "Port", exported: true }, span: { file: "a.ts", start: 0, end: 1, line: 3, column: 1 } },
  },
}

const familyOfRow = (name: string): string => name.split(": ")[0]!
const REPO = join(dirname(fileURLToPath(import.meta.url)), "../../..")
const COMPILER = { target: "es2024", lib: ["ES2024", "ESNext.Disposable", "DOM"], strict: true, noUncheckedIndexedAccess: true, noEmit: true, module: "esnext", moduleResolution: "bundler", allowImportingTsExtensions: true, types: [] }
const steps: ReportStep[] = (["extract", "translate", "build", "audit", "theorems"] as const).map((step) => ({ step, status: "pass", detail: "", failures: [] }))
type Entry = { readonly id: string; readonly kind: string; readonly statement: string; readonly scope: string; readonly decls: readonly string[] }
type Report = { readonly assumptions: readonly Entry[]; readonly declarations: readonly { readonly id: string; readonly assumptions: readonly string[]; readonly translation: string }[] }

const root = mkdtempSync(join(tmpdir(), "tsl-assumption-texts-"))
afterAll(() => rmSync(root, { recursive: true, force: true }))
let folders = 0
function write(row: Pick<Row, "files" | "options" | "usesEffect">, instead: Readonly<Record<string, string>> = {}): string {
  const dir = join(root, String(folders++))
  const files = { "package.json": '{ "type": "module", "imports": { "#x": "./out/x.js" } }', "tsconfig.json": programConfig({ compilerOptions: { ...COMPILER, ...row.options }, include: ["*.ts"] }), ...row.files, ...instead }
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
  if (row.usesEffect === true) {
    mkdirSync(join(dir, "node_modules"), { recursive: true })
    symlinkSync(join(REPO, "node_modules/effect"), join(dir, "node_modules/effect"))
  }
  return dir
}
/** The report of a program, as `tsl verify` assembles it; only the Lean side is made up. */
async function reported(dir: string, schemaDomains: readonly GoldenSchemaDomain[] = []): Promise<{ readonly report: Report; readonly refused: ReadonlySet<string> }> {
  const { program, outcomes, realmReliances, installedEffect } = await recorded(join(dir, "tsconfig.json"), { root: dir })
  const modules = program.modules as readonly TsirModule[]
  const { files, translation } = leanCorpusTranslation({ refused: [] }, [...modules], { root: "TsLeanCorpus", prefix: "" })
  const maps = Object.entries(files).filter(([rel]) => rel.endsWith(".sourcemap.json")).map(([, text]) => JSON.parse(text) as ModuleSourceMap)
  const names = maps.flatMap(({ entries }) => entries.map(({ lean }) => lean))
  const report = assembleReport({
    root: dir, lakeRoot: dir, proofBase: dir, proofBuild: null, proofs: "TsLeanProofs",
    manifest: { goldenVersion: "tsir-goldens/1", schemaVersion: "tsir/0.1", source: "", scope: "", modules: modules.map((m) => m.path), refused: [], typeSpans: [], errorDiagnostics: [], realmReliances, schemaDomains, ...(installedEffect === undefined ? {} : { installedEffect }) },
    modules, leanModules: new Map([...translation.modules].map(([path, m]) => [path, m.lean])), maps,
    intro: { kernel: { ok: true, checked: names.length, error: null }, decls: names.map((lean) => ({ lean, present: true, deps: [], opaques: [], stops: { reasons: [], operations: [], given: [], later: false } })), hypotheses: [], theorems: [] },
  } as unknown as Parameters<typeof assembleReport>[0], steps) as Report
  const refused = new Set([...outcomes.filter(({ status }) => status === "refused").map(({ decl }) => String(decl)), ...maps.flatMap((m) => m.refused.map(({ tsirId }) => String(tsirId)))])
  return { report, refused }
}
/** What the claim is in Node: `true`, or what came in its place. */
function inNode(dir: string, claim: string, usesEffect: boolean): string {
  writeFileSync(join(dir, "run.mjs"), `const later = () => new Promise((done) => setTimeout(done, 50))
try {
  const M = await import("./a.ts")
  ${usesEffect ? 'const { Effect: E, Fiber } = await import("effect")' : ""}
  process.stdout.write(String(await (async () => { ${claim} })()))
} catch (error) { process.stdout.write(\`\${error.name}: \${error.message}\`) }
`)
  const { code, stdout, stderr } = runCommand(process.execPath, [join(dir, "run.mjs")])
  expect(code, stderr).toBe(0)
  return stdout
}

describe("what each assumption says is false of a program that breaks the claim", () => {
  it("every family has a row, or a reason why no program makes its text false", () => {
    const withRow = new Set(Object.keys(ROWS).map(familyOfRow))
    expect(ASSUMPTION_FAMILIES.filter(({ name, noProgram }) => withRow.has(name) === (noProgram !== undefined)).map(({ name }) => name)).toEqual([])
    expect([...withRow].filter((name) => !ASSUMPTION_FAMILIES.some((family) => family.name === name))).toEqual([])
  })

  it.each(Object.entries(ROWS))("%s", async (name, row) => {
    const dir = write(row)
    const { report, refused } = await reported(dir, row.domain === undefined ? [] : [row.domain])
    const id = `v:a.ts#${row.of ?? "f"}`
    expect(refused).not.toContain(id)
    const own = report.declarations.find((d) => d.id === id)!
    const entries = report.assumptions.filter((a) => familyOf(a.id, a.kind)?.name === familyOfRow(name) && (own.assumptions.includes(a.id) || a.scope !== "declaration"))
    expect(entries.map(({ statement }) => statement).join("\n")).toContain(row.words)
    expect(inNode(write(row, row.holdsWith), row.holds, row.usesEffect === true)).toBe("true")
    expect(inNode(write(row, row.breaksWith), row.breaks, row.usesEffect === true), row.why).not.toBe("true")
  })

  it("an entry that no program makes false says that it is no assumption", async () => {
    const { report } = await reported(write({ files: one('export const f = (s: string): boolean => JSON.parse(s) === null\nexport const g = ["a"] as const\nexport const h = (v: unknown): unknown => (Array.isArray(v) ? v[0] : 1)\nexport const k = (n: number): number => n\n// @ts-ignore\nexport const l = (n: 1): boolean => n === 2') }))
    const of = (kind: string): readonly string[] => report.assumptions.filter((a) => a.kind === kind).map(({ statement }) => statement)
    for (const kind of ["any", "cast", "numberInput", "tsIgnore"]) {
      expect(of(kind).length, kind).toBeGreaterThan(0)
      for (const statement of of(kind)) expect(statement).toMatch(/^no assumption, a note: /)
    }
  })

  it("nothing that needs more of an `any` than an `unknown` has is accepted", async () => {
    const LIST = "Array.isArray(v)"
    const uses: Readonly<Record<string, string>> = {
      initial: "(s: string): number => { const n: number = JSON.parse(s); return n }", result: "(s: string): number => JSON.parse(s)", member: "(s: string): number => JSON.parse(s).length",
      element: "(s: string): readonly number[] => [JSON.parse(s)]", argument: "(s: string): number => same(JSON.parse(s))", parameter: "(x: any): number => x",
      ofList: `(v: unknown): number => (${LIST} ? v[0] : 1)`, field: `(v: unknown): number => (${LIST} ? v[0].k : 1)`, list: `(v: unknown): readonly number[] => (${LIST} ? v : [])`,
      compared: `(v: unknown): boolean => ${LIST} && v[0] > 1`, text: `(v: unknown): string => (${LIST} ? \`\${v[0]}\` : "")`, sum: `(v: unknown): number => { let t = 0; if (${LIST}) for (const x of v) t += x; return t }`,
      mapped: `(v: unknown): readonly number[] => (${LIST} ? v.map((x) => x + 1) : [])`, record: `(v: unknown): { readonly k: number } => ({ k: ${LIST} ? v[0] : 1 })`, truth: "(s: string): boolean => (JSON.parse(s) ? true : false)",
    }
    const { refused } = await reported(write({ files: one(["const same = (n: number): number => n", ...Object.entries(uses).map(([name, text]) => `export const ${name} = ${text}`)].join("\n")) }))
    expect(Object.keys(uses).filter((name) => !refused.has(`v:a.ts#${name}`))).toEqual([])
  })

  it("the report refuses an entry of no family", async () => {
    const { report } = await reported(write({ files: one("export const f = (n: number): number => n") }))
    expect(validateReport(report).filter((problem) => problem.includes("no family"))).toEqual([])
    const added = { ...report, assumptions: [...report.assumptions, { ...report.assumptions[0]!, id: "a:other.1" }] }
    expect(validateReport(added)).toContainEqual(expect.stringContaining("no family of assumptions has a:other.1"))
  })
})
