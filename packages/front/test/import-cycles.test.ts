import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { outputOf } from "../../../tests/support/run-command.mjs"
import { extractTypeValid } from "../src/extract.ts"
import { moduleInitRefusals } from "../src/lower/module-init.ts"
import { withProject } from "../src/project.ts"
import { CheckerPanicError } from "../src/tsapi.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-543: on an import cycle a module can run before the other one has given its constants a value. Each program is compiled and
 * loaded in Node once for each of its files, that file first: a refused `read` has a file that gives another value, or no program at
 * all; one that is extracted gives the same value for each. */

const scratch: string[] = []
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})

const KINDS = { commonjs: { module: "commonjs", moduleResolution: "bundler" }, es: { module: "esnext", moduleResolution: "bundler" } } as const
type Kind = keyof typeof KINDS

/** `m.ts` holds `read`, and `value` is what it gives where every constant has its value. */
interface Row {
  readonly name: string
  readonly files: Readonly<Record<string, string>>
  readonly value: string
  readonly options?: object
  /** Refused with one kind of modules only. */
  readonly only?: Kind
  /** What refuses the shape before this rule does: the report shows that code. */
  readonly also?: string
}

const A = `import "./b.ts"\nexport const a: number = 1\n`
const M = `import { b } from "./b.ts"\nexport const read = (): number => b\n`

/** `b.ts` calls `g` of `c.ts`, which reads `x`: whether `x.ts` has run then depends on what `extra` in `b.ts` loads. */
const X = `export const x: number = 5\n`
const unsure = (extra: string, x = X): Row["files"] => ({ "x.ts": x, "c.ts": `import { b } from "./b.ts"\nimport { x } from "./x.ts"\nexport function g(): number { return x }\nexport const c = (): number => b\n`, "b.ts": `import { g } from "./c.ts"\n${extra}\nexport const b: number = g()\n`, "m.ts": M })
/** `index.ts` hands on, by way of `a.ts`, what `c.ts` has. */
const barrel = (c: string, read: string, a = `export * from "./c.ts"`): Row["files"] => ({ "c.ts": c, "index.ts": `export * from "./a.ts"\nexport const i: number = 2\n`, "a.ts": `import { i } from "./index.ts"\n${a}\nexport const h = (): number => i\n`, "m.ts": `import { c1 } from "./index.ts"\nexport const read = ${read}\n` })
const waiting = (first: string, more: Row["files"] = {}): Row["files"] => ({ "r.ts": `export { a } from "./a.ts"\nexport { b } from "./b.ts"\n`, "a.ts": `${first}\nexport const a: number = 1\n`, "b.ts": `import { a } from "./r.ts"\nexport const b: number = a\n`, "m.ts": `import { b } from "./r.ts"\nexport const read = (): number => b\n`, ...more })
const LATER = `import { b } from "./b.ts"\nexport const read = (): number => b()\n`
const INTEROP = { esModuleInterop: true }

const REFUSED: readonly Row[] = [
  // An import that TypeScript drops loads no file, so it does not show that the file has run.
  { name: "an import whose name only a member has", value: "5", files: unsure(`import { x } from "./x.ts"\nconst o = { x: 1 }\nexport const f = (): number => o.x`) },
  { name: "an import whose name only a parameter has", value: "5", files: unsure(`import { x } from "./x.ts"\nexport const f = (x: number): number => x`) },
  { name: "an import of a class that is used as a type", value: "5", files: unsure(`import { K } from "./x.ts"\nexport type T = K\nexport const f = (o: { readonly K: number }): number => o.K`, `${X}export class K { readonly n: number = 1 }\n`) },
  { name: "an import of a const enum", value: "5", files: unsure(`import { E } from "./x.ts"\nexport const f = (): number => E.A`, `${X}export const enum E { A = 1 }\n`), also: "TSL-E213" },
  { name: "an import of a module of which only a const enum is used", value: "5", files: unsure(`import * as Q from "./x.ts"\nexport const f = (): number => Q.E.A`, `${X}export const enum E { A = 1 }\n`), also: "TSL-E213" },
  { name: "an export of a const enum", value: "5", files: unsure(`export { E } from "./x.ts"`, `${X}export const enum E { A = 1 }\n`), also: "TSL-E249" },
  { name: "an import = that only a type needs", value: "5", only: "commonjs", files: unsure(`import q = require("./x.ts")\nexport type T = typeof q.x`) },
  { name: "a require in a function that nobody called", value: "5", only: "commonjs", files: unsure(`declare const require: (n: string) => unknown\nexport const f = (): unknown => require("./x.ts")`) },
  { name: "an import below the code", value: "5", only: "commonjs", files: { ...unsure(""), "b.ts": `import { g } from "./c.ts"\nexport const b: number = g()\nimport "./x.ts"\n` } },
  // `p.ts` hands on a name of `x.ts` below the way into the cycle, and `b.ts` loads `x.ts` too late or perhaps never.
  { name: "a name that a file of the cycle hands on, with an import of its file below the code", value: "5", only: "commonjs", files: { "x.ts": X, "p.ts": `import "./b.ts"\nexport { x } from "./x.ts"\n`, "b.ts": `import { x } from "./p.ts"\nexport const b: number = x\nimport "./x.ts"\n`, "m.ts": M } },
  { name: "the same with a require in a function that nobody called", value: "5", only: "commonjs", files: { "x.ts": X, "p.ts": `import "./b.ts"\nexport { x } from "./x.ts"\n`, "b.ts": `import { x } from "./p.ts"\ndeclare const require: (n: string) => unknown\nexport const f = (): unknown => require("./x.ts")\nexport const b: number = x\n`, "m.ts": M } },
  // CommonJS loads the file where the import stands, so this needs no cycle.
  { name: "without a cycle, a constant whose import stands below", value: "5", only: "commonjs", files: { "x.ts": X, "b.ts": `export const b: number = x\nimport { x } from "./x.ts"\n`, "m.ts": M } },
  { name: "without a cycle, a function that reads such a constant", value: "5", only: "commonjs", files: { "x.ts": X, "b.ts": `export const b: number = f()\nimport { x } from "./x.ts"\nfunction f(): number { return x }\n`, "m.ts": M } },
  { name: "without a cycle, a function whose import stands below", value: "5", only: "commonjs", files: { "x.ts": `export function f(): number { return 5 }\n`, "b.ts": `export const b: number = f()\nimport { f } from "./x.ts"\n`, "m.ts": M } },
  // The file has run, but the one that reads it has no variable for it yet.
  { name: "a file that has run, imported below the way into the cycle", value: "5", only: "commonjs", files: unsure(`import { x } from "./x.ts"\nexport const y: number = x`) },
  { name: "the same with an import without names", value: "5", only: "commonjs", files: unsure(`import "./x.ts"`) },
  { name: "the same for a function", value: "5", only: "commonjs", files: { ...unsure(`import "./x.ts"`, `export function x(): number { return 5 }\n`), "c.ts": unsure("")["c.ts"]!.replace("return x ", "return x() ") } },
  { name: "an earlier constant of this file, by way of the other one", value: "3", only: "commonjs", files: { "b.ts": `import { g } from "./c.ts"\nexport const early: number = 3\nexport const b: number = g()\n`, "c.ts": `import { early } from "./b.ts"\nexport function g(): number { return early }\n`, "m.ts": M } },
  { name: "without a cycle, an import of a package below the code", value: "4", only: "commonjs", files: { "node_modules/pkg/package.json": `{"name":"pkg","types":"./i.d.ts","main":"./i.js"}`, "node_modules/pkg/i.js": `exports.p = [4]\n`, "node_modules/pkg/i.d.ts": `export const p: number[]\n`, "b.ts": `export const b: number = p[0]!\nimport { p } from "pkg"\n`, "m.ts": M }, also: "TSL-E213" },
  // A function is there from the start only under its own name.
  { name: "a function handed on by export default", value: "1", files: { "a.ts": `import "./b.ts"\nfunction f(): number { return 1 }\nexport default f\n`, "b.ts": `import f from "./a.ts"\nexport const b: number = f()\n`, "m.ts": M } },
  { name: "a function handed on by export =", value: "1", only: "commonjs", options: INTEROP, files: { "a.ts": `import "./b.ts"\nfunction f(): number { return 1 }\nexport = f\n`, "b.ts": `import f from "./a.ts"\nexport const b: number = f()\n`, "m.ts": M } },
  // What CommonJS copied too early stays wrong when all files have run.
  { name: "a later read of a function behind export =", value: "1", only: "commonjs", options: INTEROP, files: { "a.ts": `import "./b.ts"\nfunction f(): number { return 1 }\nexport = f\n`, "b.ts": `import f from "./a.ts"\nexport const b = (): number => f()\n`, "m.ts": LATER } },
  { name: "a later read of a constant behind export =", value: "1", only: "commonjs", options: INTEROP, files: { "a.ts": `import "./b.ts"\nconst f: number = 1\nexport = f\n`, "b.ts": `import f from "./a.ts"\nexport const b = (): number => f\n`, "m.ts": LATER } },
  { name: "the same with import =", value: "1", only: "commonjs", files: { "a.ts": `import "./b.ts"\nconst f: number = 1\nexport = f\n`, "b.ts": `import f = require("./a.ts")\nexport const b = (): number => f\n`, "m.ts": LATER } },
  { name: "a constant behind export * on a cycle", value: "7", only: "commonjs", files: barrel(`export const c1: number = 7\n`, `(): number => c1`) },
  { name: "a function behind export * on a cycle", value: "7", only: "commonjs", files: barrel(`export function c1(): number { return 7 }\n`, `(): number => c1()`) },
  { name: "a constant that can be undefined behind export *", value: "true", only: "commonjs", files: barrel(`export const c1: number | undefined = 7\n`, `(): boolean => c1 !== undefined`) },
  { name: "the object of a module with export * on a cycle", value: "3", only: "commonjs", also: "TSL-E213", files: { ...barrel(`export const c1: number = 7\n`, ""), "m.ts": `import * as N from "./index.ts"\nexport const read = (): number => Object.keys(N).length\n` } },
  // A module that waits lets the modules beside it run, and a package can wait too.
  { name: "a package that waits", value: "1", only: "es", files: waiting(`import "pkg"`, { "node_modules/pkg/package.json": `{"name":"pkg","type":"module","exports":{"types":"./i.d.ts","default":"./i.js"}}`, "node_modules/pkg/i.js": `await 0\nexport const p = 1\n`, "node_modules/pkg/i.d.ts": `export const p: number\n` }) },
  { name: "a constant", value: "1", files: { "a.ts": A, "b.ts": `import { a } from "./a.ts"\nexport const b: number = a\n`, "m.ts": M } },
  { name: "the program of the task", value: "1", files: { "a.ts": A, "b.ts": `import { a } from "./a.ts"\nconst b: number = a\nexport const g = (): number => b\n`, "m.ts": `import { a } from "./a.ts"\nimport { g } from "./b.ts"\nexport const read = (): number => a - a + g()\n` } },
  { name: "a constant whose type is one number", value: "1", files: { "a.ts": `import "./b.ts"\nexport const a = 1\n`, "b.ts": `import { a } from "./a.ts"\nexport const b: number = a\n`, "m.ts": M } },
  { name: "a cycle through a third file", value: "1", files: { "a.ts": `import "./c.ts"\nexport const a: number = 1\n`, "c.ts": `import "./b.ts"\nexport const c = 1\n`, "b.ts": `import { a } from "./a.ts"\nexport const b: number = a\n`, "m.ts": M } },
  { name: "a constant that another file hands on", value: "1", files: { "a.ts": A, "r.ts": `export { a } from "./a.ts"\n`, "b.ts": `import { a } from "./r.ts"\nexport const b: number = a\n`, "m.ts": M } },
  { name: "a file beside the cycle, which comes after the reader", value: "1", files: { "r.ts": `export { b } from "./b.ts"\nexport { a } from "./a.ts"\n`, "a.ts": `export const a: number = 1\n`, "b.ts": `import { a } from "./r.ts"\nexport const b: number = a\n`, "m.ts": `import { b } from "./r.ts"\nexport const read = (): number => b\n` } },
  { name: "a member of the object of the module", also: "TSL-E213", value: "1", files: { "a.ts": A, "b.ts": `import * as A from "./a.ts"\nexport const b: number = A.a\n`, "m.ts": M } },
  { name: "the object of the module taken apart", also: "TSL-E230", value: "1", files: { "a.ts": A, "b.ts": `import * as A from "./a.ts"\nconst { a } = A\nexport const b: number = a\n`, "m.ts": M } },
  { name: "the default of the module", value: "1", files: { "a.ts": `import "./b.ts"\nconst one: number = 1\nexport default one\n`, "b.ts": `import a from "./a.ts"\nexport const b: number = a\n`, "m.ts": M } },
  { name: "a function that is called at once", value: "1", files: { "a.ts": A, "b.ts": `import { a } from "./a.ts"\nconst f = (): number => a\nexport const b: number = f()\n`, "m.ts": M } },
  { name: "a function handed to a call", value: "1", files: { "a.ts": A, "b.ts": `import { a } from "./a.ts"\nconst f = (_n: number): number => a\nexport const b: number = [0].map(f)[0]!\n`, "m.ts": M } },
  { name: "a function of the other file that reads its constant", value: "1", files: { "a.ts": `import "./b.ts"\nconst one: number = 1\nexport function f(): number { return one }\n`, "b.ts": `import { f } from "./a.ts"\nexport const b: number = f()\n`, "m.ts": M } },
  { name: "a function of the other file that reads a later constant of this one", value: "2", files: { "a.ts": `import { late } from "./b.ts"\nexport function f(): number { return late }\n`, "b.ts": `import { f } from "./a.ts"\nexport const b: number = f()\nexport const late: number = 2\n`, "m.ts": M } },
  { name: "an arrow function of the other file", value: "1", files: { "a.ts": `import "./b.ts"\nexport const f = (): number => 1\n`, "b.ts": `import { f } from "./a.ts"\nexport const b: number = f()\n`, "m.ts": M } },
  { name: "a function that another file hands on", value: "1", only: "commonjs", files: { "r.ts": `import "./b.ts"\nexport { f } from "./a.ts"\n`, "a.ts": `export function f(): number { return 1 }\n`, "b.ts": `import { f } from "./r.ts"\nexport const b: number = f()\n`, "m.ts": M } },
  { name: "the same where the file says which kind it is", value: "1", only: "commonjs", options: { module: "nodenext", moduleResolution: "nodenext" }, files: { "r.ts": `import "./b.ts"\nexport { f } from "./a.ts"\n`, "a.ts": `export function f(): number { return 1 }\n`, "b.ts": `import { f } from "./r.ts"\nexport const b: number = f()\n`, "m.ts": M } },
  { name: "a class of the other file", value: "1", files: { "a.ts": `import "./b.ts"\nexport class C { readonly n: number = 1 }\n`, "b.ts": `import { C } from "./a.ts"\nexport const b: number = new C().n\n`, "m.ts": M } },
  { name: "a class that is made while the file loads", value: "1", files: { "a.ts": A, "b.ts": `import { a } from "./a.ts"\nclass C { readonly n: number = a }\nexport const b: number = new C().n\n`, "m.ts": M } },
  { name: "a constructor that runs while the file loads", value: "1", files: { "a.ts": A, "b.ts": `import { a } from "./a.ts"\nclass C { readonly n: number; constructor() { this.n = a } }\nexport const b: number = new C().n\n`, "m.ts": M } },
  { name: "a static field of a class", also: "TSL-E121", value: "1", files: { "a.ts": A, "b.ts": `import { a } from "./a.ts"\nexport class C { static readonly n: number = a }\n`, "m.ts": `import { C } from "./b.ts"\nexport const read = (): number => C.n\n` } },
  { name: "a static block of a class", also: "TSL-E121", value: "1", files: { "a.ts": A, "b.ts": `import { a } from "./a.ts"\nexport class C { static n: number; static { C.n = a } }\n`, "m.ts": `import { C } from "./b.ts"\nexport const read = (): number => C.n\n` } },
  { name: "a class that extends one of the other file", also: "TSL-E205", value: "1", files: { "a.ts": `import "./b.ts"\nexport class C { readonly n: number = 1 }\n`, "b.ts": `import { C } from "./a.ts"\nexport class D extends C {}\n`, "m.ts": `import { D } from "./b.ts"\nexport const read = (): number => new D().n\n` } },
  { name: "an enum of the other file", also: "TSL-E114", value: "1", files: { "a.ts": `import "./b.ts"\nexport enum E { One = 1 }\n`, "b.ts": `import { E } from "./a.ts"\nexport const b: number = E.One\n`, "m.ts": M } },
  { name: "a constant under a shorthand", value: "1", files: { "a.ts": A, "b.ts": `import { a } from "./a.ts"\nexport const b: { readonly a: number } = { a }\n`, "m.ts": `import { b } from "./b.ts"\nexport const read = (): number => b.a\n` } },
  { name: "a getter", also: "TSL-E310", value: "1", files: { "a.ts": A, "b.ts": `import { a } from "./a.ts"\nconst o = { get g(): number { return a } }\nexport const b: number = o.g\n`, "m.ts": M } },
  { name: "a method that the language calls", also: "TSL-E310", value: "1", files: { "a.ts": A, "b.ts": `import { a } from "./a.ts"\nconst o = { valueOf(): number { return a } }\nexport const b: number = +o\n`, "m.ts": M } },
  { name: "a name that is computed", also: "TSL-E121", value: "1", files: { "a.ts": `import "./b.ts"\nexport const a: string = "f"\n`, "b.ts": `import { a } from "./a.ts"\nexport class C { [a](): number { return 1 } }\n`, "m.ts": `import { C } from "./b.ts"\nexport const read = (): number => (new C() as unknown as { f?(): number }).f?.() ?? 0\n` } },
  { name: "a tag of a template", also: "TSL-E206", value: "1", files: { "a.ts": A, "b.ts": `import { a } from "./a.ts"\nconst f = (_: TemplateStringsArray): number => a\nexport const b: number = f\`\`\n`, "m.ts": M } },
  { name: "a decorator of a method", value: "1", also: "TSL-E242", files: { "a.ts": A, "b.ts": `import { a } from "./a.ts"\nlet n: number = 0\nconst d = (_: unknown, _c: ClassMethodDecoratorContext): void => { n = a }\nexport class C { @d m(): number { return n } }\n`, "m.ts": `import { C } from "./b.ts"\nexport const read = (): number => new C().m()\n` } },
  { name: "a module that another file hands on whole", value: "1", also: "TSL-E230", files: { "a.ts": A, "r.ts": `export * as ns from "./a.ts"\n`, "b.ts": `import * as R from "./r.ts"\nconst { a } = R.ns\nexport const b: number = a\n`, "m.ts": M } },
  { name: "a constant further down, read by a function that another file calls through a second one", value: "1", files: { "c.ts": `import { q } from "./b.ts"\nexport function k(): number { return q() }\n`, "b.ts": `import { k } from "./c.ts"\nexport const b: number = k()\nexport function q(): number { return z }\nconst z: number = 1\n`, "m.ts": M } },
  { name: "the same function, called by its own file first", value: "2", files: { "c.ts": `import { q } from "./b.ts"\nexport function k(): number { return q() }\n`, "b.ts": `import { k } from "./c.ts"\nexport const b: number = q() + k()\nexport function q(): number { return z }\nconst z: number = 1\n`, "m.ts": M } },
  { name: "a function of a file that the called one asks for later", value: "1", only: "commonjs", files: { "a.ts": `import "./b.ts"\nexport function f(): number { return 1 }\n`, "c.ts": `import "./b.ts"\nimport { f } from "./a.ts"\nexport function k(): number { return f() }\n`, "b.ts": `import { k } from "./c.ts"\nimport { f } from "./a.ts"\nexport const b: number = k()\nexport const g = (): number => f()\n`, "m.ts": M } },
  { name: "a decorator", also: "TSL-E242", value: "1", files: { "a.ts": A, "b.ts": `import { a } from "./a.ts"\nlet n: number = 0\nconst d = (_: unknown, _c: ClassDecoratorContext): void => { n = a }\n@d\nexport class C { readonly n: number = n }\n`, "m.ts": `import { C } from "./b.ts"\nexport const read = (): number => new C().n\n` } },
  { name: "a file that is asked for by import equals", value: "1", only: "commonjs", files: { "a.ts": `import b = require("./b.ts")\nexport const a: number = 1\nexport const g = (): number => b.b\n`, "b.ts": `import { a } from "./a.ts"\nexport const b: number = a\n`, "m.ts": M } },
  { name: "a folder that is asked for by require", value: "1", only: "commonjs", files: { "a.ts": `declare const require: (name: string) => unknown\nvoid require("./d")\nexport const a: number = 1\n`, "d/index.ts": `import { a } from "../a.ts"\nexport const b: number = a\n`, "m.ts": `import { b } from "./d/index.ts"\nexport const read = (): number => b\n` } },
  { name: "a file that is asked for by a name nobody knows", value: "1", only: "commonjs", files: { "a.ts": `declare const require: (name: string) => unknown\nvoid require(["./", "b"].join(""))\nexport const a: number = 1\n`, "b.ts": `import { a } from "./a.ts"\nexport const b: number = a\n`, "m.ts": M } },
  { name: "an export that only types need, and the project keeps", value: "1", only: "es", options: { verbatimModuleSyntax: true }, files: { "a.ts": `export { type T } from "./b.ts"\nexport const a: number = 1\n`, "b.ts": `import { a } from "./a.ts"\nexport type T = number\nexport const b: number = a\n`, "m.ts": M } },
  { name: "an import that the metadata of a decorator needs", value: "1", options: { experimentalDecorators: true, emitDecoratorMetadata: true }, files: { "a.ts": `import { C } from "./b.ts"\nconst d = (_: object, _k: string, _i: PropertyDescriptor): void => {}\nexport class D { @d m(c: C): number { return c.n } }\nexport const a: number = 1\n`, "b.ts": `import { a } from "./a.ts"\nexport class C { readonly n: number = 1 }\nexport const b: number = a\n`, "m.ts": M } },
  { name: "export *", value: "1", files: { "a.ts": `export * from "./b.ts"\nexport const a: number = 1\n`, "b.ts": `import { a } from "./a.ts"\nexport const b: number = a\n`, "m.ts": M } },
  { name: "a file that is asked for by require", value: "1", only: "commonjs", files: { "a.ts": `declare const require: (name: string) => unknown\nvoid require("./b")\nexport const a: number = 1\n`, "b.ts": `import { a } from "./a.ts"\nexport const b: number = a\n`, "m.ts": M } },
  { name: "a file beside the cycle that waits", value: "1", only: "es", files: { "r.ts": `export { a } from "./a.ts"\nexport { b } from "./b.ts"\n`, "a.ts": `await Promise.resolve()\nexport const a: number = 1\n`, "b.ts": `import { a } from "./r.ts"\nexport const b: number = a\n`, "m.ts": `import { b } from "./r.ts"\nexport const read = (): number => b\n` } },
  { name: "a file beside the cycle that waits in a loop", value: "1", only: "es", files: { "r.ts": `export { a } from "./a.ts"\nexport { b } from "./b.ts"\n`, "a.ts": `for await (const _ of [Promise.resolve()]) {}\nexport const a: number = 1\n`, "b.ts": `import { a } from "./r.ts"\nexport const b: number = a\n`, "m.ts": `import { b } from "./r.ts"\nexport const read = (): number => b\n` } },
  { name: "an import that only types need, and the project keeps", value: "1", only: "es", options: { verbatimModuleSyntax: true }, files: { "a.ts": `import { type T } from "./b.ts"\nexport const a: T = 1\n`, "b.ts": `import { a } from "./a.ts"\nexport type T = number\nexport const b: number = a\n`, "m.ts": M } },
  { name: "two JavaScript modules", value: "1", only: "es", options: { allowJs: true, checkJs: true }, files: { "a.mjs": `import "./b.mjs"\n/** @type {number} */\nexport const a = 1\n`, "b.mjs": `import { a } from "./a.mjs"\n/** @type {number} */\nexport const b = a\n`, "m.ts": `import { b } from "./b.mjs"\nexport const read = (): number => b\n` } },
]

const EXTRACTED: readonly Row[] = [
  { name: "a constant that the file with export * declares itself", value: "2", files: { ...barrel(`export const c1: number = 7\n`, `(): number => c1`), "m.ts": `import { i } from "./index.ts"\nexport const read = (): number => i\n` } },
  { name: "functions that are called later", value: "3", files: { "a.ts": `import { b } from "./b.ts"\nexport const a: number = 1\nexport const f = (): number => a + b\n`, "b.ts": `import { f } from "./a.ts"\nexport const b: number = 2\nexport const g = (): number => f()\n`, "m.ts": `import { g } from "./b.ts"\nexport const read = (): number => g()\n` } },
  { name: "a constant of its own", value: "2", files: { "a.ts": A, "b.ts": `import { a } from "./a.ts"\nconst one: number = 1\nexport const b: number = one + one\nexport const f = (): number => a\n`, "m.ts": M } },
  { name: "a function in a constant, called later", value: "1", files: { "a.ts": A, "b.ts": `import { a } from "./a.ts"\nconst f = (): number => a\nexport const g = f\n`, "m.ts": `import { g } from "./b.ts"\nexport const read = (): number => g()\n` } },
  { name: "a file beside the cycle that the reader asks for", value: "1", files: { "a.ts": `export const a: number = 1\n`, "c.ts": `import { b } from "./b.ts"\nexport const c = (): number => b\n`, "b.ts": `import { a } from "./a.ts"\nimport { c } from "./c.ts"\nexport const b: number = a\nexport const g = (): number => c()\n`, "m.ts": M } },
  { name: "a file beside the cycle that comes before the reader", value: "1", files: { "r.ts": `export { a } from "./a.ts"\nexport { g } from "./b.ts"\n`, "a.ts": `export const a: number = 1\n`, "b.ts": `import { a } from "./r.ts"\nexport const b: number = 1\nexport const g = (): number => a\n`, "m.ts": `import { g } from "./r.ts"\nexport const read = (): number => g()\n` } },
  { name: "a function that calls itself", value: "1", files: { "a.ts": `import "./b.ts"\nexport function f(n: number): number { return n === 0 ? 1 : f(n - 1) }\n`, "b.ts": `import { f } from "./a.ts"\nexport const b: number = f(2)\n`, "m.ts": M } },
  { name: "a function that another file hands on", value: "1", only: "es", files: { "r.ts": `import "./b.ts"\nexport { f } from "./a.ts"\n`, "a.ts": `export function f(): number { return 1 }\n`, "b.ts": `import { f } from "./r.ts"\nexport const b: number = f()\n`, "m.ts": M } },
  { name: "the same where the output keeps the modules", value: "1", only: "es", options: { module: "preserve" }, files: { "r.ts": `import "./b.ts"\nexport { f } from "./a.ts"\n`, "a.ts": `export function f(): number { return 1 }\n`, "b.ts": `import { f } from "./r.ts"\nexport const b: number = f()\n`, "m.ts": M } },
  { name: "a field of a class that is made later", value: "1", files: { "a.ts": A, "b.ts": `import { a } from "./a.ts"\nexport class C { readonly n: number = a }\n`, "m.ts": `import { C } from "./b.ts"\nexport const read = (): number => new C().n\n` } },
  { name: "an interface and a declared class that extend what an import gives", value: "1", files: { "a.ts": `import { T, C } from "./b.ts"\nexport interface I extends T {}\nexport declare class D extends C {}\nexport const a: number = 1\n`, "b.ts": `import { a } from "./a.ts"\nexport interface T { readonly t: number }\nexport class C { readonly n: number = 1 }\nexport const b: number = a\n`, "m.ts": M } },
  { name: "a type beside a value in one import", value: "1", files: { "a.ts": `import { type C } from "./b.ts"\nexport const f = (o: object): boolean => { const C = { a: o }; return C.a === o }\nexport const a: number = 1\nexport type D = C\n`, "b.ts": `import { a } from "./a.ts"\nexport class C { readonly n: number = 1 }\nexport const b: number = a\n`, "m.ts": M } },
  { name: "an import whose name is only a parameter of a type", value: "1", files: { "a.ts": `import { T } from "./b.ts"\nexport type X<T> = readonly T[]\nexport const a: number = 1\n`, "b.ts": `import { a } from "./a.ts"\nexport const T: number = 1\nexport const b: number = a\n`, "m.ts": M } },
  { name: "a whole import of types, where the project keeps imports", value: "1", only: "es", options: { verbatimModuleSyntax: true }, files: { "a.ts": `import type { T } from "./b.ts"\nexport type U = T\nexport const a: number = 1\n`, "b.ts": `import { a } from "./a.ts"\nexport type T = number\nexport const b: number = a\n`, "m.ts": M } },
  { name: "a whole export of types that names a class", value: "1", files: { "a.ts": `export type { C } from "./b.ts"\nexport const a: number = 1\n`, "b.ts": `import { a } from "./a.ts"\nexport class C { readonly n: number = 1 }\nexport const b: number = a\n`, "m.ts": M } },
  { name: "an export of a class as a type", value: "1", files: { "a.ts": `export { type C } from "./b.ts"\nexport const a: number = 1\n`, "b.ts": `import { a } from "./a.ts"\nexport class C { readonly n: number = 1 }\nexport const b: number = a\n`, "m.ts": M } },
  { name: "a constant that only the type of another one names", value: "1", files: { "a.ts": A, "b.ts": `import { a } from "./a.ts"\nexport const b: typeof a = 1\nexport const g = (): number => a\n`, "m.ts": M } },
  { name: "a function of the object of the module", value: "1", also: "TSL-E213", files: { "a.ts": `import "./b.ts"\nexport function f(): number { return 1 }\n`, "b.ts": `import * as A from "./a.ts"\nexport const b: number = A.f()\n`, "m.ts": M } },
  { name: "the object of a module beside the cycle", value: "1", also: "TSL-E213", files: { "k.ts": `export const n: number = 5\n`, "a.ts": A, "b.ts": `import { a } from "./a.ts"\nimport * as K from "./k.ts"\nexport const b: number = Object.keys(K).length\nexport const g = (): number => a\n`, "m.ts": M } },
  { name: "a field that only the type of the other constant names", value: "1", files: { "a.ts": `import "./b.ts"\nexport const o = { n: 2 }\n`, "b.ts": `import { o } from "./a.ts"\nconst p: typeof o = { n: 1 }\nexport const b: number = p.n\nexport const g = (): number => o.n\n`, "m.ts": M } },
  { name: "a function further down in the same file", value: "1", files: { "a.ts": A, "b.ts": `import { a } from "./a.ts"\nexport const b: number = f()\nfunction f(): number { return 1 }\nexport const g = (): number => a\n`, "m.ts": M } },
  { name: "a constant further up, read by a function that another file calls", value: "1", only: "es", files: { "c.ts": `import { q } from "./b.ts"\nexport function k(): number { return q() }\n`, "b.ts": `import { k } from "./c.ts"\nconst z: number = 1\nexport function q(): number { return z }\nexport const b: number = k()\n`, "m.ts": M } },
  { name: "two functions that call each other", value: "1", files: { "a.ts": A, "b.ts": `import { a } from "./a.ts"\nfunction p(n: number): number { return n <= 0 ? 1 : q(n - 1) }\nfunction q(n: number): number { return n <= 0 ? 1 : p(n - 1) }\nexport const b: number = p(2)\nexport const g = (): number => a\n`, "m.ts": M } },
  { name: "a file that waits in a function", value: "1", files: { "r.ts": `export { a } from "./a.ts"\nexport { b } from "./b.ts"\n`, "a.ts": `export const later = async (): Promise<unknown> => await Promise.resolve()\nexport const a: number = 1\n`, "b.ts": `import { a } from "./r.ts"\nexport const b: number = a\n`, "m.ts": `import { b } from "./r.ts"\nexport const read = (): number => b\n` } },
  { name: "a method in an object that nobody calls", value: "1", files: { "a.ts": A, "b.ts": `import { a } from "./a.ts"\nconst o = { n: 1, f: (): number => a }\nexport const b: number = o.n\nexport const g = (): number => o.f()\n`, "m.ts": M } },
  { name: "an import type", value: "1", files: { "a.ts": `import type { T } from "./b.ts"\nexport const a: T = 1\n`, "b.ts": `import { a } from "./a.ts"\nexport type T = number\nexport const b: number = a\n`, "m.ts": M } },
  { name: "without a cycle, an import below the code of a module", value: "5", only: "es", files: { "x.ts": X, "b.ts": `export const b: number = x\nimport { x } from "./x.ts"\n`, "m.ts": M } },
  // TypeScript drops no import of a JavaScript file.
  { name: "an unused import of a JavaScript file", value: "5", only: "es", options: { allowJs: true, checkJs: true }, files: { "x.ts": X, "c.ts": unsure("")["c.ts"]!.replace("./b.ts", "./b.js"), "b.js": `import { g } from "./c.ts"\nimport { x } from "./x.ts"\n/** @type {number} */\nexport const b = g()\n`, "m.ts": `import { b } from "./b.js"\nexport const read = (): number => b\n` } },
  { name: "a file that the other one imports above the way into the cycle", value: "5", files: { ...unsure(""), "c.ts": `import { x } from "./x.ts"\nimport { b } from "./b.ts"\nexport function g(): number { return x }\nexport const c = (): number => b\n` } },
  { name: "a file that surely ran, imported by both", value: "5", only: "es", files: unsure(`import "./x.ts"`) },
  { name: "a function that is itself the default", value: "1", files: { "a.ts": `import "./b.ts"\nexport default function f(): number { return 1 }\n`, "b.ts": `import f from "./a.ts"\nexport const b: number = f()\n`, "m.ts": M } },
  { name: "a function under another name", value: "1", files: { "a.ts": `import "./b.ts"\nfunction f(): number { return 1 }\nexport { f as g }\n`, "b.ts": `import { g } from "./a.ts"\nexport const b: number = g()\n`, "m.ts": M } },
  { name: "a constant behind export * of a module", value: "7", only: "es", files: barrel(`export const c1: number = 7\n`, `(): number => c1`) },
  { name: "an import that only types need", value: "1", files: { "a.ts": `import { T, C } from "./b.ts"\nexport const a: T = 1\nexport const g = (c: C | null): number => (c === null ? 1 : 2)\n`, "b.ts": `import { a } from "./a.ts"\nexport type T = number\nexport class C { readonly n: number = 1 }\nexport const b: number = a\n`, "m.ts": M } },
  { name: "an export of a type", value: "1", files: { "a.ts": `export { T } from "./b.ts"\nexport const a: number = 1\n`, "b.ts": `import { a } from "./a.ts"\nexport type T = number\nexport const b: number = a\n`, "m.ts": M } },
  { name: "a function of the other file that reads nothing", value: "1", files: { "a.ts": `import "./b.ts"\nexport function f(): number { return 1 }\n`, "b.ts": `import { f } from "./a.ts"\nexport const b: number = f()\n`, "m.ts": M } },
  { name: "a member with the name of a constant of the other file", value: "1", files: { "a.ts": A, "b.ts": `import { a } from "./a.ts"\nconst o = { a: 1 }\nexport const b: number = o.a\nexport const g = (): number => a\n`, "m.ts": M } },
  { name: "an import() while the file loads", value: "1", files: { "a.ts": `void import("./b.ts")\nexport const a: number = 1\n`, "b.ts": `import { a } from "./a.ts"\nexport const b: number = a\n`, "m.ts": M } },
  { name: "an import() in a function", value: "1", files: { "a.ts": `export const later = async (): Promise<unknown> => import("./b.ts")\nexport const a: number = 1\n`, "b.ts": `import { a } from "./a.ts"\nexport const b: number = a\n`, "m.ts": M } },
]

const project = (row: Row, kind: Kind): string => {
  const dir = mkdtempSync(join(tmpdir(), "tsl-import-cycles-"))
  scratch.push(dir)
  const compilerOptions = { target: "es2024", lib: ["ES2024"], strict: true, types: [], outDir: "out", allowImportingTsExtensions: true, rewriteRelativeImportExtensions: true, ...KINDS[kind], ...row.options }
  for (const [name, text] of Object.entries({ "tsconfig.json": programConfig({ compilerOptions, include: ["**/*.ts"] }), "package.json": kind === "es" ? '{ "type": "module" }' : "{}", ...row.files })) {
    mkdirSync(dirname(join(dir, name)), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
  return dir
}

/** What `read` gives when each file is the first one that is loaded. */
const inNode = (dir: string, row: Row): readonly string[] => {
  outputOf(process.execPath, [resolve("node_modules/typescript/bin/tsc"), "-p", dir])
  writeFileSync(join(dir, "out", "run.mjs"), `const { default: _, ...m } = await import("./" + process.argv[2]).then(() => import("./m.js")).catch(() => ({ read: () => "no program" }))\nlet value\ntry {\n  value = (m.read ?? _.read)()\n} catch (error) {\n  value = error\n}\nprocess.stdout.write(String(value))\n`)
  return Object.keys(row.files).filter((name) => !name.startsWith("node_modules/")).map((name) => outputOf(process.execPath, [join(dir, "out", "run.mjs"), name.replace(/\.ts$/, ".js")]))
}
/** What becomes of `read`, and what this rule refuses by itself, also where another rule refuses the same declaration first. */
const judged = async (dir: string): Promise<{ readonly read: string; readonly codes: readonly string[]; readonly early: readonly string[] }> => {
  const tsconfig = join(dir, "tsconfig.json")
  const { outcomes, program } = await extractTypeValid(tsconfig, { repoRoot: dir })
  const early = withProject({ repoRoot: dir, tsconfig }, ({ adapter, program: loaded, sourceFiles }) => {
    const extracted = outcomes.map(({ decl, span }) => ({ decl, status: "extracted" as const, ...(span === undefined ? {} : { span }) }))
    const { refusals } = moduleInitRefusals({ adapter, program: loaded, sourceFiles, repoRoot: dir, lowered: new Set(program.modules.map(({ path }) => path)), absent: new Set(), outcomes: extracted }, new Set(outcomes.map(({ decl }) => decl)))
    return refusals.filter(({ code }) => code === "TSL-E249").map(({ decl }) => decl)
  })
  return { read: outcomes.filter(({ decl }) => decl === "v:m.ts#read").map(({ status }) => status).join(), codes: program.diagnostics.map(({ code }) => code), early }
}
const both = (rows: readonly Row[]): (readonly [Kind, string, Row])[] => rows.flatMap((row) => (row.only === undefined ? (["commonjs", "es"] as const) : [row.only]).map((kind) => [kind, row.name, row] as const))

describe("a value that is read on an import cycle before it exists (T-P6-543)", () => {
  it.each(both(REFUSED))("%s, %s: Node has another value, and read is refused", async (kind, _, row) => {
    const dir = project(row, kind)
    const values = new Set(inNode(dir, row))
    expect([...values]).not.toEqual([row.value])
    const { read, codes, early } = await judged(dir)
    expect(read).toBe("refused")
    expect(codes).toContain(row.also ?? "TSL-E249")
    expect(early).not.toEqual([])
  })
  it.each(both(EXTRACTED))("%s, %s: every order gives one value, and this rule refuses nothing", async (kind, _, row) => {
    const dir = project(row, kind)
    expect([...new Set(inNode(dir, row))]).toEqual([row.value])
    const { read, codes, early } = await judged(dir)
    expect(read).toBe(row.also === undefined ? "extracted" : "refused")
    if (row.also !== undefined) expect(codes).toContain(row.also)
    expect(early).toEqual([])
  })
  it("a panic of the checker hides no early read", async () => {
    const dir = project(REFUSED[0]!, "es")
    const tsconfig = join(dir, "tsconfig.json")
    const { outcomes } = await extractTypeValid(tsconfig, { repoRoot: dir })
    const extracted = outcomes.map(({ decl, span }) => ({ decl, status: "extracted" as const, ...(span === undefined ? {} : { span }) }))
    withProject({ repoRoot: dir, tsconfig }, ({ adapter, program, sourceFiles }) => {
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
        const { refusals } = moduleInitRefusals({ adapter: faulty, program, sourceFiles, repoRoot: dir, lowered: new Set(Object.keys(REFUSED[0]!.files)), absent: new Set(), outcomes: extracted }, new Set(outcomes.map(({ decl }) => decl)))
        return calls <= at ? undefined : refusals.some(({ decl }) => decl === "v:m.ts#read")
      }
      for (const method of ["symbolAt", "declarationsOf", "canonicalSymbol", "declarationPaths"]) {
        const seen: (boolean | undefined)[] = []
        while (seen.at(-1) !== undefined || seen.length === 0) seen.push(refused(method, seen.length))
        expect(seen.length, method).toBeGreaterThan(1)
        expect(seen.indexOf(false), method).toBe(-1)
      }
    })
  })
})
