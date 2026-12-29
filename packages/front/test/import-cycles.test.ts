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
/** `b.ts` reads `x` of `c.ts`, which has run, by way of `r.ts`, which may stand at its first import. */
const handing = (r: string, more: Row["files"] = {}): Row["files"] => ({ "c.ts": X, "r.ts": r, "b.ts": `import "./c.ts"\nimport { x } from "./r.ts"\nexport const b: number = x + 1\n`, "m.ts": M, ...more })
const READ_D = `import d from "./r.ts"\nexport const read = (): number => d\n`
const JS = { allowJs: true, checkJs: true }
/** `b.ts` hands on in a function what it reads, so only what stays wrong shows. */
const LATE_B = { "b.ts": `import { x } from "./r.js"\nexport const b = (): number => x + 1\n`, "m.ts": `import { b } from "./b.ts"\nexport const read = (): number => b()\n` }
const FROM_JS = { "b.ts": `import "./c.ts"\nimport { x } from "./r.js"\nexport const b: number = x + 1\n` }
const js = (r: string, more: Row["files"] = FROM_JS): Row["files"] => ({ "c.ts": X, "r.js": r, "b.ts": "", "m.ts": M, ...more })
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
  // CommonJS: the file of the constant has run, a file that hands the name on has not come to that line.
  { name: "a file that hands on what has run", value: "6", only: "commonjs", files: handing(`import "./b.ts"\nexport { x } from "./c.ts"\n`) },
  { name: "an import that is exported below", value: "6", only: "commonjs", files: handing(`import "./b.ts"\nimport { x } from "./c.ts"\nexport { x }\n`) },
  { name: "an import that is exported above", value: "6", only: "commonjs", files: handing(`import "./b.ts"\nexport { x }\nimport { x } from "./c.ts"\n`) },
  { name: "a name that is handed on as another", value: "6", only: "commonjs", files: handing(`import "./b.ts"\nexport { y as x } from "./c.ts"\n`, { "c.ts": `export const y: number = 5\n` }) },
  { name: "an import under another name", value: "6", only: "commonjs", files: handing(`import "./b.ts"\nimport { y as z } from "./c.ts"\nexport { z as x }\n`, { "c.ts": `export const y: number = 5\n` }) },
  { name: "a default that is handed on", value: "6", only: "commonjs", files: handing(`import "./b.ts"\nexport { default as x } from "./c.ts"\n`, { "c.ts": `const y: number = 5\nexport default y\n` }) },
  { name: "the import of a default that is handed on", value: "6", only: "commonjs", files: handing(`import "./b.ts"\nimport y from "./c.ts"\nexport { y as x }\n`, { "c.ts": `const y: number = 5\nexport default y\n` }) },
  { name: "all names of a file that has run", value: "6", only: "commonjs", files: handing(`import "./b.ts"\nexport * from "./c.ts"\n`) },
  { name: "a second file on the way", value: "6", only: "commonjs", files: handing(`export { x } from "./q.ts"\n`, { "q.ts": `import "./b.ts"\nexport { x } from "./c.ts"\n` }) },
  { name: "a second file on the way, with another name in between", value: "6", only: "commonjs", files: handing(`export { y as x } from "./q.ts"\n`, { "q.ts": `import "./b.ts"\nexport { x as y } from "./c.ts"\n` }) },
  { name: "a second file behind all names", value: "6", only: "commonjs", files: handing(`export * from "./q.ts"\n`, { "q.ts": `import "./b.ts"\nexport { x } from "./c.ts"\n` }) },
  { name: "a member of the object of the file that hands on", also: "TSL-E213", value: "6", only: "commonjs", files: handing(`import "./b.ts"\nexport { x } from "./c.ts"\n`, { "b.ts": `import "./c.ts"\nimport * as R from "./r.ts"\nexport const b: number = R.x + 1\n` }) },
  { name: "a class that is handed on", value: "6", only: "commonjs", files: handing(`import "./b.ts"\nexport { C } from "./c.ts"\n`, { "c.ts": `export class C { readonly x: number = 5 }\n`, "b.ts": `import "./c.ts"\nimport { C } from "./r.ts"\nexport const b: number = new C().x + 1\n` }) },
  { name: "a function of another file that reads what is handed on", value: "6", only: "commonjs", files: handing(`import "./b.ts"\nexport { x } from "./c.ts"\n`, { "g.ts": `import { x } from "./r.ts"\nexport function g(): number { return x }\n`, "b.ts": `import "./c.ts"\nimport { g } from "./g.ts"\nexport const b: number = g() + 1\n` }) },
  { name: "a require in a function that runs above the line", value: "6", only: "commonjs", files: handing(`declare const require: (n: string) => unknown\ng()\nexport { x } from "./c.ts"\nfunction g(): void { require("./b.js") }\n`) },
  { name: "a constant that export default copies", value: "5", files: { "c.ts": `import "./r.ts"\n${X}`, "r.ts": `import { x } from "./c.ts"\nexport default x\n`, "m.ts": `import d from "./r.ts"\nexport const read = (): number => d\n` } },
  // A later constant of the same file is refused by the translator, `TSL-E502`, also where the file imports itself.
  { name: "a file that imports what it hands on below", value: "6", only: "commonjs", files: { "c.ts": X, "b.ts": `import { x } from "./b.ts"\nexport const b: number = x + 1\nexport { x } from "./c.ts"\n`, "m.ts": M } },
  { name: "a file that imports the copy that it makes below", value: "6", files: { "c.ts": X, "b.ts": `import { x } from "./c.ts"\nimport d from "./b.ts"\nexport const b: number = d + 1\nexport default x\n`, "m.ts": M } },
  { name: "a copy that is not made yet, of a value that is there", value: "6", files: handing(`import "./b.ts"\nimport { x } from "./c.ts"\nexport default x\n`, { "b.ts": `import "./c.ts"\nimport x from "./r.ts"\nexport const b: number = x + 1\n` }) },
  { name: "a copy that is not made yet, and that another file hands on", value: "6", files: handing(`export { default as x } from "./q.ts"\n`, { "q.ts": `import "./b.ts"\nimport { x } from "./c.ts"\nexport default x\n` }) },
  { name: "a copy that is not made yet, handed on with all names", value: "6", files: handing(`export * from "./q.ts"\n`, { "q.ts": `import "./b.ts"\nimport * as A from "./c.ts"\nimport x = A.x\nexport { x }\n` }) },
  { name: "a default that copies a member of the object of a module", value: "5", files: { "a.ts": `import "./r.ts"\n${X}`, "r.ts": `import * as A from "./a.ts"\nexport default A.x\n`, "m.ts": READ_D } },
  { name: "a default that copies an object out of the object of a module", value: "5", files: { "a.ts": `import "./r.ts"\nexport const o: { readonly n: number } = { n: 5 }\n`, "r.ts": `import * as A from "./a.ts"\nexport default A.o\n`, "m.ts": `import d from "./r.ts"\nexport const read = (): number => d.n\n` } },
  { name: "a default that copies a member of a member", value: "5", files: { "a.ts": `import "./r.ts"\n${X}`, "i.ts": `export * as A from "./a.ts"\n`, "r.ts": `import * as I from "./i.ts"\nexport default I.A.x\n`, "m.ts": READ_D } },
  { name: "a default that copies a member of an object that has a name", value: "5", files: { "a.ts": `import "./r.ts"\n${X}`, "i.ts": `export * as A from "./a.ts"\n`, "r.ts": `import { A } from "./i.ts"\nexport default A.x\n`, "m.ts": READ_D } },
  { name: "a default that copies a member, before it has run", value: "6", files: { "a.ts": X, "r.ts": `import * as A from "./a.ts"\nimport "./b.ts"\nexport default A.x\n`, "b.ts": `import d from "./r.ts"\nexport const b: number = d + 1\n`, "m.ts": M } },
  { name: "an alias of a member, out of a copy made too early, of an object that has a name", value: "5", files: { "d.ts": `import "./q.ts"\n${X}`, "q.ts": `import * as D from "./d.ts"\nimport x = D.x\nexport { x }\n`, "c.ts": `export * as A from "./q.ts"\n`, "m.ts": `import { A } from "./c.ts"\nimport x = A.x\nexport const read = (): number => x\n` } },
  { name: "a file that stands at the line that hands on, behind which all has run", value: "6", only: "commonjs", files: { "d.ts": X, "c.ts": `export { x } from "./d.ts"\nimport "./b.ts"\n`, "r.ts": `export { x } from "./c.ts"\n`, "b.ts": `import "./d.ts"\nimport { x } from "./r.ts"\nexport const b: number = x + 1\n`, "m.ts": M } },
  { name: "an alias below the code that uses it", value: "6", files: { "c.ts": X, "b.ts": `import * as A from "./c.ts"\nexport const b: number = y + 1\nimport y = A.x\n`, "m.ts": M } },
  { name: "a default that copies an alias below it", value: "5", files: { "c.ts": X, "r.ts": `import * as A from "./c.ts"\nexport default y\nimport y = A.x\n`, "m.ts": READ_D } },
  { name: "an exported alias below a call that reads it", value: "6", files: { "c.ts": X, "b.ts": `import * as A from "./c.ts"\nconst f = (): number => y + 1\nexport const b: number = f()\nexport import y = A.x\n`, "m.ts": M } },
  { name: "a default that copies a constant of its own file, read above it", value: "6", files: { "b.ts": `import d from "./b.ts"\nconst k: number = 5\nexport const b: number = d + 1\nexport default k\n`, "m.ts": M } },
  { name: "the same by way of a second file", value: "6", files: { "c.ts": `export { default as d } from "./b.ts"\n`, "b.ts": `import { d } from "./c.ts"\nconst k: number = 5\nexport const b: number = d + 1\nexport default k\n`, "m.ts": M } },
  { name: "an alias of an alias that stands below it", value: "5", files: { "a.ts": X, "r.ts": `import * as A from "./a.ts"\nimport y = B.x\nimport B = A\nexport { y }\n`, "m.ts": `import { y } from "./r.ts"\nexport const read = (): number => y\n` } },
  { name: "an alias of a namespace alias that stands below it", value: "5", also: "TSL-E213", files: { "a.ts": X, "b.ts": `import * as A from "./a.ts"\nimport y = B\nimport B = A\nexport const b = (): number => y.x\n`, "m.ts": `import { b } from "./b.ts"\nexport const read = (): number => b()\n` } },
  { name: "three aliases of a namespace in the wrong order", value: "5", also: "TSL-E213", files: { "a.ts": X, "b.ts": `import * as A from "./a.ts"\nimport z = y\nimport y = B\nimport B = A\nexport const b = (): number => z.x\n`, "m.ts": `import { b } from "./b.ts"\nexport const read = (): number => b()\n` } },
  { name: "a default that copies an alias that stands below it", value: "5", files: { "a.ts": X, "r.ts": `import * as A from "./a.ts"\nexport default y\nimport y = A.x\n`, "m.ts": `import y from "./r.ts"\nexport const read = (): number => y\n` } },
  // A file that writes its exports by hand.
  { name: "this of the file, which is its exports", value: "6", only: "commonjs", files: { ...LATE_B, "b.ts": LATE_B["b.ts"].replace(".js", ".ts"), "r.ts": `import "./b.ts"\nexport const x: number = 5\n;((): void => { (this as any).x = 7 })()\n` } },
  { name: "this of the file in the name of a method", value: "6", only: "commonjs", files: { ...LATE_B, "b.ts": LATE_B["b.ts"].replace(".js", ".ts"), "r.ts": `import "./b.ts"\nexport const x: number = 5\nexport const o = { [((this as any).x = 7, "m")](): number { return 1 } }\n` } },
  { name: "this of the file in a decorator of a method", value: "6", only: "commonjs", files: { ...LATE_B, "b.ts": LATE_B["b.ts"].replace(".js", ".ts"), "r.ts": `import "./b.ts"\nexport const x: number = 5\nconst put = (at: any) => { at.x = 7; return (m: any, _: any): any => m }\nexport class C { @put(this) m(): number { return 1 } }\n` } },
  { name: "a var in a block that is the module of the file", value: "6", only: "commonjs", files: { ...LATE_B, "b.ts": LATE_B["b.ts"].replace(".js", ".ts"), "r.ts": `import "./b.ts"\nexport const x: number = 5\n{ var module: any }\nmodule.exports = { x: 7 }\n` } },
  { name: "a var that is the module of the file", value: "6", only: "commonjs", files: { ...LATE_B, "b.ts": LATE_B["b.ts"].replace(".js", ".ts"), "r.ts": `import "./b.ts"\nexport const x: number = 5\nvar module: any\nmodule.exports = { x: 7 }\n` } },
  { name: "module.exports, which is the object of another file", value: "6", only: "commonjs", options: JS, files: js(`require("./b.ts")\nmodule.exports = require("./c.ts")\n`) },
  { name: "module.exports, read later by a file that had the first object", value: "6", only: "commonjs", options: JS, files: js(`require("./b.ts")\nmodule.exports = require("./c.ts")\n`, LATE_B) },
  { name: "module.exports behind module.exports", value: "6", only: "commonjs", options: JS, files: { ...js(`module.exports = require("./q.js")\n`), "q.js": `require("./b.ts")\nmodule.exports = require("./c.ts")\n` } },
  { name: "a name of exports", value: "6", only: "commonjs", options: JS, files: js(`require("./b.ts")\nconst c = require("./c.ts")\nexports.x = c.x\n`) },
  { name: "a name of module.exports", value: "6", only: "commonjs", options: JS, files: js(`require("./b.ts")\nconst c = require("./c.ts")\nmodule.exports.x = c.x\n`) },
  { name: "a name of exports that was copied too early", value: "6", only: "commonjs", options: JS, files: js(`const c = require("./c.ts")\nexports.x = c.x\n`, { ...LATE_B, "c.ts": `import "./r.js"\n${X}` }) },
  { name: "module.exports in a TypeScript file", value: "6", only: "commonjs", files: { ...LATE_B, "b.ts": LATE_B["b.ts"].replace(".js", ".ts"), "r.ts": `import "./b.ts"\ndeclare const module: { exports: unknown }\nexport const x: number = 5\nmodule.exports = { x: 7 }\n` } },
  { name: "CommonJS files in a project of ES modules", value: "6", only: "es", files: { "c.cts": X, "r.cts": `import "./b.cts"\nexport { x } from "./c.cts"\n`, "b.cts": `import "./c.cts"\nimport { x } from "./r.cts"\nexport const b: number = x + 1\n`, "m.ts": `import { b } from "./b.cts"\nexport const read = (): number => b\n` } },
  { name: "a copy above the import that leads back, in an ES module among CommonJS files", value: "6", only: "commonjs", files: { "c.mts": X, "r.mts": `import { x } from "./c.mts"\nexport default x\nimport "./b.mts"\n`, "b.mts": `import "./c.mts"\nimport x from "./r.mts"\nexport const b: number = x + 1\n`, "m.ts": `import { b } from "./b.mts"\nexport const read = (): number => b\n` } },
  { name: "a copy above the import that leads back, in a file that says it is an ES module", value: "6", only: "es", options: { module: "nodenext", moduleResolution: "nodenext" }, files: handing(`import { x } from "./c.ts"\nexport default x\nimport "./b.ts"\n`, { "b.ts": `import "./c.ts"\nimport x from "./r.ts"\nexport const b: number = x + 1\n` }) },
  { name: "a copy that another file hands on", value: "5", files: { "c.ts": `import "./r.ts"\n${X}`, "r.ts": `import { x } from "./c.ts"\nexport default x\n`, "q.ts": `export { default as d } from "./r.ts"\n`, "m.ts": `import { d } from "./q.ts"\nexport const read = (): number => d\n` } },
  { name: "a copy of a copy", value: "5", files: { "c.ts": `import "./r.ts"\n${X}`, "r.ts": `import { x } from "./c.ts"\nexport default x\n`, "q.ts": `import d from "./r.ts"\nexport default d\n`, "m.ts": `import d from "./q.ts"\nexport const read = (): number => d\n` } },
  { name: "a copy that is a member of the object of its module", also: "TSL-E213", value: "5", files: { "c.ts": `import "./r.ts"\n${X}`, "r.ts": `import { x } from "./c.ts"\nexport default x\n`, "m.ts": `import * as R from "./r.ts"\nexport const read = (): number => R.default\n` } },
  { name: "an alias of a member of the object of a module", value: "6", files: handing(`import "./b.ts"\nimport * as A from "./c.ts"\nimport x = A.x\nexport { x }\n`) },
  { name: "a constant that an alias copies", value: "5", files: { "c.ts": `import "./r.ts"\n${X}`, "r.ts": `import * as A from "./c.ts"\nimport x = A.x\nexport const f = (): number => x\n`, "m.ts": `import { f } from "./r.ts"\nexport const read = (): number => f()\n` }, only: "commonjs" },
  { name: "an alias below the import that leads back", value: "6", files: handing(`import * as A from "./c.ts"\nimport "./b.ts"\nimport x = A.x\nexport { x }\nexport const k = (): number => A.x\n`) },
  { name: "an alias of a copy that was made too early", value: "5", files: { "d.ts": `import "./q.ts"\n${X}`, "q.ts": `import * as D from "./d.ts"\nimport x = D.x\nexport { x }\n`, "m.ts": `import * as Q from "./q.ts"\nimport x = Q.x\nexport const read = (): number => x\n` } },
  { name: "the object of a module that is handed on", also: "TSL-E213", value: "6", only: "commonjs", files: handing(`import "./b.ts"\nexport * as inner from "./c.ts"\n`, { "b.ts": `import "./c.ts"\nimport { inner } from "./r.ts"\nexport const b: number = inner.x + 1\n` }) },
  { name: "an alias of a member of a member", value: "5", files: { "d.ts": `import "./q.ts"\n${X}`, "q.ts": `import * as D from "./d.ts"\nimport x = D.x\nexport { x }\n`, "c.ts": `export * as inner from "./q.ts"\n`, "m.ts": `import * as A from "./c.ts"\nimport x = A.inner.x\nexport const read = (): number => x\n` } },
  { name: "an exported alias of a member of the object of a module", value: "6", files: handing(`import "./b.ts"\nimport * as A from "./c.ts"\nexport import x = A.x\n`) },
]

const EXTRACTED: readonly Row[] = [
  // ES modules know the names of every file before any code runs.
  { name: "a file that hands on what has run", value: "6", only: "es", files: handing(`import "./b.ts"\nexport { x } from "./c.ts"\n`) },
  { name: "the same where package.json says that the files are ES modules", value: "6", only: "es", options: { module: "nodenext", moduleResolution: "nodenext" }, files: handing(`import "./b.ts"\nexport { x } from "./c.ts"\n`) },
  { name: "all names of a file that has run", value: "6", only: "es", files: handing(`import "./b.ts"\nexport * from "./c.ts"\n`) },
  { name: "a name that is handed on above the import that leads back", value: "6", files: handing(`export { x } from "./c.ts"\nimport "./b.ts"\n`) },
  // CommonJS: this rule refuses every `export *` on a cycle.
  { name: "all names, handed on above the import that leads back", only: "es", value: "6", files: handing(`export * from "./c.ts"\nimport "./b.ts"\n`) },
  { name: "a copy of a value that is there", value: "5", files: { "c.ts": X, "r.ts": `import { x } from "./c.ts"\nexport default x\n`, "m.ts": `import d from "./r.ts"\nexport const read = (): number => d\n` } },
  { name: "an alias of a type beside a cycle", value: "1", files: { "a.ts": `import "./b.ts"\nexport type T = number\nexport const a = (): T => 1\n`, "b.ts": `import * as A from "./a.ts"\nimport T = A.T\nexport const b: T = 1\n`, "m.ts": M } },
  { name: "an alias of a value that is there", value: "5", files: { "c.ts": X, "r.ts": `import * as A from "./c.ts"\nimport x = A.x\nexport const f = (): number => x\n`, "m.ts": `import { f } from "./r.ts"\nexport const read = (): number => f()\n` } },
  { name: "a file that imports its own constant from above", value: "6", files: { "b.ts": `import { x as own } from "./b.ts"\n${X}export const b: number = own + 1\n`, "m.ts": M } },
  { name: "a constant of a file that hands on a wrong copy of the same name", value: "5", only: "commonjs", files: { "d.ts": `import "./q.ts"\nexport const x: number = 7\n`, "q.ts": `import * as A from "./d.ts"\nimport x = A.x\nexport { x }\n`, "c.ts": `${X}export * from "./q.ts"\n`, "m.ts": `import { x } from "./c.ts"\nexport const read = (): number => x\n` } },
  { name: "an alias on a cycle, of a value that is there", value: "6", files: { "c.ts": X, "a.ts": A, "b.ts": `import "./a.ts"\nimport * as A from "./c.ts"\nimport x = A.x\nexport const b: number = x + 1\nexport const k = (): number => A.x\n`, "m.ts": M } },
  { name: "an alias of a function that is there before the code runs", value: "5", only: "es", files: { "a.ts": `import "./b.ts"\nexport function f(): number { return 5 }\n`, "b.ts": `import * as A from "./a.ts"\nimport f = A.f\nexport const b: number = f()\n`, "m.ts": M } },
  { name: "an alias of a type that another file has not handed on", value: "1", files: { "d.ts": `export type T = number\n`, "r.ts": `import "./b.ts"\nexport { T } from "./d.ts"\nexport const r: number = 1\n`, "b.ts": `import * as R from "./r.ts"\nimport T = R.T\nexport const b: T = 1\nexport const h = (): number => R.r\n`, "m.ts": M } },
  { name: "a copy above the import that leads back", value: "6", only: "commonjs", files: handing(`import { x } from "./c.ts"\nexport default x\nimport "./b.ts"\n`, { "b.ts": `import "./c.ts"\nimport x from "./r.ts"\nexport const b: number = x + 1\n` }) },
  { name: "a default that copies a member that is there", value: "5", files: { "a.ts": X, "r.ts": `import * as A from "./a.ts"\nexport default A.x\n`, "m.ts": READ_D } },
  { name: "a default that copies a constant of its own file, read below it", value: "6", files: { "b.ts": `import d from "./b.ts"\nconst k: number = 5\nexport default k\nexport const b: number = d + 1\n`, "m.ts": M } },
  { name: "aliases of a namespace in the right order", value: "5", also: "TSL-E213", files: { "a.ts": X, "b.ts": `import * as A from "./a.ts"\nimport B = A\nimport y = B\nexport const b = (): number => y.x\n`, "m.ts": `import { b } from "./b.ts"\nexport const read = (): number => b()\n` } },
  { name: "an alias of an alias that stands above it", value: "5", files: { "a.ts": X, "r.ts": `import * as A from "./a.ts"\nimport B = A\nimport y = B.x\nexport { y }\n`, "m.ts": `import { y } from "./r.ts"\nexport const read = (): number => y\n` } },
  { name: "a class that names this, and a var named module in a function, on a cycle", value: "2", files: { "a.ts": `import "./b.ts"\nexport const a: number = 1\nclass C { readonly n: number = 1; readonly k: number = this.n; m(): number { return this.k } }\nexport const h = (): number => { var module = 1; return module + 0 * new C().m() }\n`, "b.ts": `import { a } from "./a.ts"\nexport const b = (): number => a + 1\n`, "m.ts": `import { b } from "./b.ts"\nexport const read = (): number => b()\n` } },
  { name: "this in a static block, on a cycle", value: "2", files: { "a.ts": `import "./b.ts"\nexport const a: number = 1\nexport class C { static n: number = 1; static { this.n = 2 } }\n`, "b.ts": `import { a } from "./a.ts"\nexport const b = (): number => a + 1\n`, "m.ts": `import { b } from "./b.ts"\nexport const read = (): number => b()\n` } },
  { name: "a var named module in a static block, on a cycle", value: "2", files: { "a.ts": `import "./b.ts"\nexport const a: number = 1\nexport class C { static { var module = { exports: 1 }; module.exports = 2 } }\n`, "b.ts": `import { a } from "./a.ts"\nexport const b = (): number => a + 1\n`, "m.ts": `import { b } from "./b.ts"\nexport const read = (): number => b()\n` } },
  { name: "a let named module in a block, on a cycle", value: "2", files: { "a.ts": `import "./b.ts"\nexport const a: number = 1\n{ let module = { exports: 1 }; module.exports = 2 }\n`, "b.ts": `import { a } from "./a.ts"\nexport const b = (): number => a + 1\n`, "m.ts": `import { b } from "./b.ts"\nexport const read = (): number => b()\n` } },
  { name: "the type of this, on a cycle", value: "2", files: { "a.ts": `import "./b.ts"\nexport const a: number = 1\nexport type T = typeof this\n`, "b.ts": `import { a } from "./a.ts"\nexport const b = (): number => a + 1\n`, "m.ts": `import { b } from "./b.ts"\nexport const read = (): number => b()\n` } },
  { name: "a function with its own this, on a cycle", value: "2", files: { "a.ts": `import "./b.ts"\nexport const a: number = 1\nexport function h(this: { n: number }): number { return this.n }\n`, "b.ts": `import { a } from "./a.ts"\nexport const b = (): number => a + 1\n`, "m.ts": `import { b } from "./b.ts"\nexport const read = (): number => b()\n` } },
  { name: "module.exports on no cycle", value: "6", only: "commonjs", options: JS, files: js(`module.exports = require("./c.ts")\n`) },
  { name: "a member and a parameter named exports and module, on a cycle", value: "2", files: { "a.ts": `import "./b.ts"\nexport const a: number = 1\nexport const h = (module: number): number => { const o = { exports: module }; return o.exports }\n`, "b.ts": `import { a, h } from "./a.ts"\nexport const b = (): number => a + h(1)\n`, "m.ts": `import { b } from "./b.ts"\nexport const read = (): number => b()\n` } },
  { name: "a copy that a file beside the cycle makes", value: "6", files: { "c.ts": X, "r.ts": `import { x } from "./c.ts"\nexport default x\n`, "a.ts": A, "b.ts": `import "./a.ts"\nimport d from "./r.ts"\nexport const b: number = d + 1\n`, "m.ts": M } },
  { name: "a file that hands on, on no cycle", value: "6", files: handing(`import "./c.ts"\nexport { x } from "./c.ts"\n`) },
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
  for (const [name, text] of Object.entries({ "tsconfig.json": programConfig({ compilerOptions, include: ["**/*.ts", "**/*.cts"] }), "package.json": kind === "es" ? '{ "type": "module" }' : "{}", ...row.files })) {
    mkdirSync(dirname(join(dir, name)), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
  return dir
}

/** What `read` gives when each file is the first one that is loaded. */
const inNode = (dir: string, row: Row): readonly string[] => {
  outputOf(process.execPath, [resolve("node_modules/typescript/bin/tsc"), "-p", dir])
  writeFileSync(join(dir, "out", "run.mjs"), `const { default: _, ...m } = await import("./" + process.argv[2]).then(() => import("./m.js")).catch(() => ({ read: () => "no program" }))\nlet value\ntry {\n  value = (m.read ?? _.read)()\n} catch (error) {\n  value = error\n}\nprocess.stdout.write(String(value))\n`)
  return Object.keys(row.files).filter((name) => !name.startsWith("node_modules/")).map((name) => outputOf(process.execPath, [join(dir, "out", "run.mjs"), name.replace(/\.([cm]?)ts$/, ".$1js")]))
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
  it.each(both(REFUSED).filter(([, name], at) => at === 1 || name === "a file that hands on what has run" || name === "a constant behind export * on a cycle" || name === "a constant that export default copies"))("%s, %s: a panic of the checker hides no early read", async (kind, _, row) => {
    const dir = project(row, kind)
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
        const { refusals } = moduleInitRefusals({ adapter: faulty, program, sourceFiles, repoRoot: dir, lowered: new Set(Object.keys(row.files)), absent: new Set(), outcomes: extracted }, new Set(outcomes.map(({ decl }) => decl)))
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
