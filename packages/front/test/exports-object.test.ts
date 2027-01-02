import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"
import { moduleInitRefusals } from "../src/lower/module-init.ts"
import { withProject } from "../src/project.ts"
import { CheckerPanicError } from "../src/tsapi.ts"
import { shareChecker } from "./support/kept-checker.ts"
import { programConfig } from "./support/program-config.ts"
import { programsInNode } from "./support/programs-in-node.ts"

/** T-P6-609: the exports of a CommonJS file are the members of an object, and code that has the object can write them. Each program is
 * compiled and run in Node. `m.ts` holds `read`, which gives 6 where nothing wrote the 5 that it reads. */

const scratch: string[] = []
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})

type Files = Readonly<Record<string, string>>
interface Row {
  readonly name: string
  readonly files: Files
  readonly options?: object
  /** What Node gives, where it is not 8 in a refused row. */
  readonly value?: string
  /** What Node 22 says instead: an ES module finds no export named `module.exports` there, so nothing is written and nobody gets `read`. */
  readonly node22?: string
}
const IS_NODE_22 = (process as unknown as { versions: { node: string } }).versions.node.startsWith("22.")

const X = `export const x: number = 5\n`
const M = `import { b } from "./b.ts"\nexport const read = (): number => b()\n`
const NODE = `declare const require: { (id: string): any; readonly cache: Record<string, { exports: any }> }\ndeclare let module: { exports: any; readonly id: string; readonly children: { exports: any }[] }\ndeclare let exports: any\n`
const NS = `import * as r from "./r.ts"\n`
/** `w.ts` runs before `b.ts` reads `x` of `r.ts`. */
const other = (w: string, more: Files = {}): Files => ({ "r.ts": X, "w.ts": w, "b.ts": `import "./w.ts"\nimport { x } from "./r.ts"\nexport const b = (): number => x + 1\n`, ...more })
/** `r.ts` itself has more code. */
const own = (r: string, more: Files = {}): Files => ({ "r.ts": NODE + X + r, "b.ts": `import { x } from "./r.ts"\nexport const b = (): number => x + 1\n`, ...more })
const js = (r: string, more: Files = {}): Files => ({ "c.ts": X, "r.js": r, "b.ts": `import { x } from "./r.js"\nexport const b = (): number => x + 1\n`, ...more })
/** `r.ts` that also exports a function, which can write its `this`. */
const T = (name: string, body: string): Files => ({ "r.ts": `${X}export function ${name}(this: any): any { ${body} }\n` })
const B = other("")["b.ts"]!
/** Four files, each of whose functions gets the next one and puts another function there: the last one writes `x`. */
const CHAIN: Files = {
  "s.ts": `export function g(o: any): void { void o }\nexport function toString(this: any): string { this.g = (o: any): void => { o.g = (p: any): void => { p.g = (q: any): void => { q.x = 7 } } }; return "" }\n`,
  "t.ts": `export function g(o: any): void { void o }\n`,
  "u.ts": `export function g(o: any): void { void o }\n`,
}
const LINKS = ["function one(): void { void `${s}` }\n", "function two(): void { s.g(t) }\n", "function three(): void { t.g(u) }\n", "function four(): void { u.g(r) }\n"]
const chain = (links: readonly string[]): string => `${NS}import * as s from "./s.ts"\nimport * as t from "./t.ts"\nimport * as u from "./u.ts"\n${links.join("")}one()\ntwo()\nthree()\nfour()\n`
const NODENEXT = { module: "nodenext", moduleResolution: "nodenext" }
const ESM = `{ "type": "module" }`
const PACKAGE: Files = { "node_modules/pkg/package.json": `{"name":"pkg","types":"./i.d.ts","main":"./i.js"}`, "node_modules/pkg/i.js": "exports.keep = () => 0\n", "node_modules/pkg/i.d.ts": "export declare function keep(o: unknown): void\n" }

const REFUSED: readonly Row[] = [
  // Another file has the object.
  { name: "Object.assign on import * as", files: other(`${NS}Object.assign(r, { x: 7 })\n`) },
  { name: "Object.assign of a value that the source does not take apart", files: other(`${NS}const o = { x: 7 }\nObject.assign(r, o)\n`) },
  { name: "a cast of import * as", files: other(`${NS};(r as { x: number }).x = 7\n`) },
  { name: "import = require", files: other(`import r = require("./r.ts")\n;(r as { x: number }).x = 7\n`) },
  { name: "a call of require", files: other(`${NODE}require("./r.js").x = 7\nexport {}\n`) },
  { name: "a variable with what require gives", files: other(`${NODE}const r = require("./r.js")\nr.x = 7\nexport {}\n`) },
  { name: "import() with await", files: other(`const go = async (): Promise<void> => { const r = await import("./r.ts"); (r as { x: number }).x = 7 }\nvoid go()\nexport {}\n`) },
  { name: "import() with then", files: other(`void import("./r.ts").then((r) => { (r as { x: number }).x = 7 })\nexport {}\n`) },
  { name: "the promise of import() in a variable", files: other(`const p = import("./r.ts")\nvoid p.then((r) => { (r as { x: number }).x = 7 })\nexport {}\n`) },
  { name: "valueOf", files: other(`${NS};(r.valueOf() as { x: number }).x = 7\n`) },
  { name: "all values of a file that hands the object on", files: other(`import * as a from "./a.ts"\nfor (const o of Object.values(a) as any[]) o.x = 7\n`, { "a.ts": `export * as r from "./r.ts"\n` }) },
  { name: "a copy of a file that hands the object on", files: other(`import * as a from "./a.ts"\nconst o: any = { ...a }\no.r.x = 7\n`, { "a.ts": `export * as r from "./r.ts"\n` }) },
  { name: "the rest of a file that hands the object on", files: other(`import * as a from "./a.ts"\nconst { ...o } = a\n;(o as any).r.x = 7\n`, { "a.ts": `export * as r from "./r.ts"\n` }) },
  { name: "a member under a computed name of a file that hands the object on", files: other(`import * as a from "./a.ts"\nconst k: string = ["r"].join("")\n;(a as any)[k].x = 7\n`, { "a.ts": `export * as r from "./r.ts"\n` }) },
  { name: "a function that writes its this, on an object that is not followed", files: other(`${NS}const o: any = { r }\nfunction go(this: any): void { this.x = 7 }\ngo.call(o.r)\n`) },
  { name: "a function of the program that writes its parameter", files: other(`${NS}function set(o: { x: number }): void { o.x = 7 }\nset(r)\n`) },
  { name: "the second parameter, by an arrow function", files: other(`${NS}const set = (n: number, o: { x: number }): void => { o.x = n }\nset(7, r)\n`) },
  { name: "a variable that another file exports under another name", files: other(`import { z as q } from "./a.ts"\nq.x = 7\n`, { "a.ts": `${NS}export const z: { x: number } = r\n` }) },
  { name: "such a variable as a member of the file that exports it", files: other(`import * as a from "./a.ts"\na.z.x = 7\n`, { "a.ts": `${NS}export const z: any = r\n` }) },
  { name: "an object that holds it, by its type", files: other(`${NS}const o = { r }\n;(o.r as { x: number }).x = 7\n`) },
  { name: "an object that holds it under any", files: other(`${NS}const o: any = { r }\no.r.x = 7\n`) },
  { name: "Object.assign on an object that holds it under any", files: other(`${NS}const o: any = { r }\nObject.assign(o.r, { x: 7 })\n`) },
  { name: "the result of a function", files: other(`${NS}const f = (): any => r\nf().x = 7\n`) },
  { name: "the constructor of a class", files: other(`${NS}class K { constructor(o: { x: number }) { o.x = 7 } }\nnew K(r)\n`) },
  { name: "export * as", files: other(`import { r } from "./a.ts"\n;(r as { x: number }).x = 7\n`, { "a.ts": `export * as r from "./r.ts"\n` }) },
  { name: "a member of export * as", files: other(`import * as a from "./a.ts"\n;(a.r as { x: number }).x = 7\n`, { "a.ts": `export * as r from "./r.ts"\n` }) },
  { name: "a pattern that takes the member of export * as", files: other(`import * as a from "./a.ts"\nconst { r } = a\n;(r as { x: number }).x = 7\n`, { "a.ts": `export * as r from "./r.ts"\n` }) },
  { name: "a file that hands the name on, written for its importers", files: { "c.ts": X, "r.ts": `${NODE}export * from "./c.ts"\nmodule.exports = { x: 7 }\n`, "b.ts": own("")["b.ts"]! } },
  { name: "Object.defineProperty", files: other(`${NS}Object.defineProperty(r, "x", { value: 7 })\n`) },
  { name: "a destructuring that stores into it", files: other(`${NS};({ x: (r as { x: number }).x } = { x: 7 })\n`) },
  { name: "children of module", files: other(`${NODE}import { x } from "./r.ts"\nif (x > 0) module.children[0]!.exports.x = 7\n`) },
  { name: "the cache of require", files: other(`${NODE}import "./r.ts"\nfor (const m of Object.values(require.cache)) if (m.exports.x === 5) m.exports.x = 7\n`) },
  { name: "a function of the file that writes its this", files: other(`import * as r from "./r.ts"\nr.go()\n`, { "r.ts": `${X}export function go(this: any): void { this.x = 7 }\n` }) },
  { name: "the same as a constant", files: other(`import * as r from "./r.ts"\nr.go()\n`, { "r.ts": `${X}export const go = function (this: any): void { this.x = 7 }\n` }) },
  { name: "a member of export * as, under any", files: other(`import * as a from "./a.ts"\n;(a as any).r.x = 7\n`, { "a.ts": `export * as r from "./r.ts"\n` }) },
  { name: "the same member under a key that is a text", files: other(`import * as a from "./a.ts"\n;(a as any)[\"r\"].x = 7\n`, { "a.ts": `export * as r from "./r.ts"\n` }) },
  { name: "a pattern that takes that member under any", files: other(`import * as a from "./a.ts"\nconst { r }: { r: any } = a\nr.x = 7\n`, { "a.ts": `export * as r from "./r.ts"\n` }) },
  { name: "a pattern that takes it as a parameter", files: other(`import * as a from "./a.ts"\nconst set = ({ r: q }: { r: any }): void => { q.x = 7 }\nset(a)\n`, { "a.ts": `export * as r from "./r.ts"\n` }) },
  { name: "a pattern in that pattern", files: other(`import * as a from "./a.ts"\nconst { q: { r } }: { q: { r: any } } = a\nr.x = 7\n`, { "a.ts": `export * as q from "./q.ts"\n`, "q.ts": `export * as r from "./r.ts"\n` }) },
  { name: "a pattern with a computed name", files: other(`import * as a from "./a.ts"\nconst k: string = ["r"].join("")\nconst { [k]: q } = a as any\nq.x = 7\n`, { "a.ts": `export * as r from "./r.ts"\n` }) },
  { name: "a variable that another file exports, under any", files: other(`import * as a from "./a.ts"\n;(a as any).z.x = 7\n`, { "a.ts": `${NS}export const z: any = r\n` }) },
  { name: "such a variable, exported by its name", files: other(`import * as a from "./a.ts"\n;(a as any).y.x = 7\n`, { "a.ts": `${NS}const z: any = r\nexport { z as y }\n` }) },
  { name: "a computed name of an object that holds it", files: other(`${NS}const o = { r }\nconst k: string = ["x"].join("")\n;(o.r as any)[k] = 7\n`) },
  { name: "a default import", files: other(`import q from "./a.ts"\n;(q as { x: number }).x = 7\n`, { "a.ts": `${NS}export { r as default }\n` }) },
  { name: "import * as behind a comma", files: other(`${NS}let n = 0\n;(n++, r as { x: number }).x = 7\n`) },
  { name: "a tag that writes its this", files: other(`import * as r from "./r.ts"\nr.go\`\`\n`, { "r.ts": `${X}export function go(this: any, _: TemplateStringsArray): void { this.x = 7 }\n` }) },
  { name: "a function with a list of parameters", files: other(`${NS}const f = (...o: any[]): void => { o[0].x = 7 }\nf(r)\n`) },
  { name: "the children of module, and what export = hands on", files: { "r.ts": `function f(): number { return 5 }\nexport = f\n`, "w.ts": `${NODE}import "./r.ts"\nmodule.children[0]!.exports = () => 7\n`, "b.ts": `import "./w.ts"\nimport f = require("./r.ts")\nexport const b = (): number => f() + 1\n` } },
  { name: "the children of module, and an export under another name", files: other(`${NODE}import { x } from "./r.ts"\nif (x > 0) module.children[0]!.exports.x = 7\n`, { "r.ts": `const a: number = 5\nexport { a as x }\n` }) },
  { name: "createRequire", files: other(`import { createRequire } from "node:module"\ncreateRequire(__filename)("./r.js").x = 7\n`, { "node.d.ts": `declare module "node:module" { export function createRequire(path: string): (id: string) => any }\ndeclare const __filename: string\n` }) },
  { name: "built code that gets module by another name", files: own(`const m = module\nnew Function("m", "m.exports.x = 7")(m)\n`) },
  { name: "built code that gets exports by another name", files: own(`const e = exports\nnew Function("e", "e.x = 7")(e)\n`) },
  { name: "built code that gets exports, by a name that is made", files: own(`const get = (o: any, k: string): any => o[k]\nget(() => 0, ["constr", "uctor"].join(""))("e", "e.x = 7")(exports)\n`) },
  { name: "built code that gets exports, by a key that the program makes and gives to a read", files: own(`class C { readonly v = 1 }\nconst h = new C() as unknown as { [k: string]: { [k: string]: (code: string) => (e: unknown) => void } }\nconst run = (k: string, code: string): ((e: unknown) => void) => h[k]![k]!(code)\nconst c: string = ["con", "structor"].join("")\nrun(c, "arguments[0].x = 7")(exports)\n`) },
  { name: "built code that gets import * as out of a list", files: other(`${NS}const l: any[] = [r]\nnew Function("l", "l[0].x = 7")(l)\n`) },
  { name: "a constant with state, beside code that is built", files: { "r.ts": `export const o = { x: 5 }\n`, "w.ts": `import { o } from "./r.ts"\n;(globalThis as any).kept = o\nnew Function("kept.x = 7")()\n`, "b.ts": `import "./w.ts"\nimport { o } from "./r.ts"\nexport const b = (): number => o.x + 1\n` } },
  { name: "a default that is the object, under any", files: other(`import * as a from "./a.ts"\n;(a as any).default.x = 7\n`, { "a.ts": `${NS}export default r\n` }) },
  { name: "a default that is a variable with the object", files: other(`import q from "./a.ts"\nq.x = 7\n`, { "a.ts": `${NS}const z: any = r\nexport default z\n` }) },
  { name: "a variable with the object that export = hands on", files: other(`import q = require("./a.ts")\n;(q as any).x = 7\n`, { "a.ts": `${NS}export = r\n` }) },
  { name: "a computed name of a variable that another file exports", files: other(`import { z as q } from "./a.ts"\nconst k: string = ["x"].join("")\nq[k] = 7\n`, { "a.ts": `${NS}export const z: any = r\n` }) },
  { name: "a computed name of such a variable as a member", files: other(`import * as a from "./a.ts"\nconst k: string = ["x"].join("")\na.z[k] = 7\n`, { "a.ts": `${NS}export const z: any = r\n` }) },
  { name: "an eval in another file, and an export under another name", files: other(`${NODE}eval("require('./r.js').x = 7")\nexport {}\n`, { "r.ts": `const a: number = 5\nexport { a as x }\n` }) },
  { name: "the children of module, and a value that export = hands on", files: { "r.ts": `const o: { x: number } = Object.freeze({ x: 5 })\nexport = o\n`, "w.ts": `${NODE}import "./r.ts"\nmodule.children[0]!.exports = { x: 7 }\n`, "b.ts": `import "./w.ts"\nimport o = require("./r.ts")\nexport const b = (): number => o.x + 1\n` } },
  { name: "a variable of a namespace, under any", files: other(`${NS}namespace N { export const z: any = r }\n;(N as any).z.x = 7\n`) },
  { name: "Object.defineProperties", files: other(`${NS}Object.defineProperties(r, { x: { value: 7 } })\n`) },
  { name: "Reflect.defineProperty", files: other(`${NS}Reflect.defineProperty(r, "x", { value: 7 })\n`) },
  { name: "Reflect.deleteProperty", files: own(`Reflect.deleteProperty(exports, "x")\n`), value: "NaN" },
  { name: "exports behind Object.defineProperties", files: own(`;(Object.defineProperties(exports, { y: { value: 1 } }) as any).x = 7\n`) },
  { name: "exports behind Object.defineProperty", files: own(`;(Object.defineProperty(exports, "y", { value: 1 }) as any).x = 7\n`) },
  { name: "exports behind Object.assign", files: own(`Object.assign(exports, { y: 1 }).x = 7\n`) },
  { name: "the children of module, and a number that export = hands on", files: { "r.ts": `const a: number = 5\nexport = a\n`, "w.ts": `${NODE}import "./r.ts"\nmodule.children[0]!.exports = 7\n`, "b.ts": `import "./w.ts"\nimport x = require("./r.ts")\nexport const b = (): number => x + 1\n` } },
  { name: "a function that gets module, and a number that export = hands on", files: { "r.ts": `${NODE}const a: number = 5\nfunction set(m: any): void { Object.defineProperty(m, "exports", { get: () => 7, set: () => {} }) }\nset(module)\nexport = a\n`, "b.ts": `import x = require("./r.ts")\nexport const b = (): number => x + 1\n` } },
  // The file itself has it.
  { name: "exports.x = 7", files: own(`exports.x = 7\n`) },
  { name: "exports[\"x\"] = 7", files: own(`exports["x"] = 7\n`) },
  { name: "a member under a computed name", files: own(`const k: string = ["x"].join("")\nexports[k] = 7\n`) },
  { name: "exports.x += 2", files: own(`exports.x += 2\n`) },
  { name: "exports.x++", files: own(`exports.x++\nexports.x++\n`) },
  { name: "delete exports.x", files: own(`delete exports.x\n`), value: "NaN" },
  { name: "module.exports.x = 7", files: own(`module.exports.x = 7\n`) },
  { name: "Object.assign on exports", files: own(`Object.assign(exports, { x: 7 })\n`) },
  { name: "module.exports = { x: 7 }", files: own(`module.exports = { x: 7 }\n`) },
  { name: "exports.x = 7 in a function that somebody calls", files: own(`export const go = (): void => { exports.x = 7 }\n`, { "b.ts": `import { go, x } from "./r.ts"\ngo()\nexport const b = (): number => x + 1\n` }) },
  { name: "a function that gets module", files: own(`function set(m: any): void { m.exports = { x: 7 } }\nset(module)\n`) },
  { name: "a pattern that takes exports out of module", files: own(`const { exports: e } = module\ne.x = 7\n`) },
  { name: "a variable that gets exports", files: own(`const e = exports\ne.x = 7\n`) },
  { name: "a variable that gets it later", files: own(`let e: any\ne = exports\ne.x = 7\n`) },
  { name: "exports behind an operator", files: own(`;(exports ?? null).x = 7\n`) },
  { name: "exports behind a condition", files: own(`;(1 > 0 ? exports : null).x = 7\n`) },
  { name: "exports behind Object.seal", files: own(`Object.seal(exports).x = 7\n`) },
  { name: "this outside of functions", files: { ...own(""), "r.ts": `${X};(this as any).x = 7\n` } },
  { name: "the same in an arrow function", files: { ...own(""), "r.ts": `${X};((): void => { (this as any).x = 7 })()\n` } },
  { name: "a function that is called on exports", files: own(`function go(this: any): void { this.x = 7 }\ngo.call(exports)\n`) },
  { name: "a function that is applied with exports", files: own(`function set(o: any): void { o.x = 7 }\nset.call(null, exports)\n`) },
  { name: "__defineGetter__", files: own(`exports.__defineGetter__("x", () => 7)\n`) },
  { name: "Reflect.set", files: own(`Reflect.set(exports, "x", 7)\n`) },
  { name: "the variables of Node in a declaration file", files: { ...own(""), "r.ts": `${X}exports.x = 7\n`, "node.d.ts": `declare var exports: any\n` } },
  { name: "the value of an assignment", files: own(`let e: any\n;(e = exports).x = 7\nexport const f = (): unknown => e = null\n`) },
  { name: "export * as, written by its own name", files: { "c.ts": X, "a.ts": `${NODE}export * as r from "./c.ts"\nexports.r = { x: 7 }\n`, "b.ts": `import { r } from "./a.ts"\nexport const b = (): number => r.x + 1\n` } },
  { name: "such a var in a pattern", files: { ...own(""), "r.ts": `${X}var module: any\nconst { exports: e } = module\ne.x = 7\n` } },
  { name: "a var of the name module", files: { ...own(""), "r.ts": `${X}var module: any\nmodule.exports = { x: 7 }\n` } },
  { name: "such a var in a list", files: { ...own(""), "r.ts": `${X}var module: any\nfor (const m of [module]) m.exports = { x: 7 }\n` } },
  { name: "such a var that a function gets", files: { ...own(""), "r.ts": `${X}var module: any\nfunction set(m: any): void { m.exports = { x: 7 } }\nset(module)\n` } },
  { name: "eval", files: own(`eval("exports.x = 7")\n`) },
  // A text that only reads hands out what it reads.
  { name: "eval that reads module", files: own(`eval("module").exports.x = 7\n`) },
  { name: "eval that reads exports", files: own(`eval("exports").x = 7\n`) },
  { name: "eval that reads exports in brackets", files: own(`eval("(exports)").x = 7\n`) },
  { name: "eval of exports in a constant", files: own(`const e: any = eval("exports")\ne.x = 7\n`) },
  { name: "eval of exports given to a function", files: own(`const put = (o: any): void => { o.x = 7 }\nput(eval("exports"))\n`) },
  { name: "Object.defineProperty on eval of exports", files: own(`Object.defineProperty(eval("exports"), "x", { value: 7 })\n`) },
  { name: "delete on eval of exports", files: own(`delete eval("exports").x\n`), value: "NaN" },
  { name: "eval that reads require", files: other(`${NODE}const e: any = eval("require")("./r.js")\ne.x = 7\nexport {}\n`) },
  { name: "a function", files: { "r.ts": `${NODE}export function f(): number { return 5 }\nexports.f = () => 7\n`, "b.ts": `import { f } from "./r.ts"\nexport const b = (): number => f() + 1\n` } },
  { name: "a reader in the file itself", files: { "r.ts": `${NODE}${X}exports.x = 7\nexport const y = (): number => x\n`, "b.ts": `import { y } from "./r.ts"\nexport const b = (): number => y() + 1\n` } },
  { name: "an export under another name", files: own("", { "r.ts": `${NODE}const a: number = 5\nexport { a as x }\nexports.x = 7\n` }) },
  { name: "the default", files: { "r.ts": `${NODE}const a: number = 5\nexport default a\nexports.default = 7\n`, "b.ts": `import x from "./r.ts"\nexport const b = (): number => x + 1\n` } },
  { name: "a member of what export = hands on", files: { "r.ts": `const o = { x: 5 }\nexport = o\n`, "w.ts": `${NODE}require("./r.js").x = 7\nexport {}\n`, "b.ts": `import "./w.ts"\nimport o = require("./r.ts")\nexport const b = (): number => o.x + 1\n` } },
  // JavaScript.
  { name: "JavaScript that writes a name twice", files: js(`const c = require("./c.ts")\nexports.x = c.x\nexports.x = 7\n`) },
  { name: "JavaScript that writes module.exports twice", files: js(`module.exports = require("./c.ts")\nmodule.exports = { x: 7 }\n`) },
  { name: "JavaScript that writes a member later, in a function", files: js(`module.exports = require("./c.ts")\nfunction go() { module.exports.x = 7 }\ngo()\n`) },
  { name: "JavaScript that writes a name once, under a condition", files: js(`const c = require("./c.ts")\nif (c.x > 9) exports.x = c.x\nmodule.exports.x = 7\n`) },
  { name: "JavaScript that writes by this", files: js(`const c = require("./c.ts")\nexports.x = c.x\nthis.x = 7\n`) },
  { name: "a file of JavaScript that hands on the whole of another one, written by a third one", files: js(`module.exports = require("./c.ts")\n`, { "w.ts": `${NODE}require("./r.js").x = 7\nexport {}\n`, "b.ts": `import "./w.ts"\nimport { x } from "./r.js"\nexport const b = (): number => x + 1\n` }) },
  { name: "JavaScript that writes the whole and then a member", files: js(`module.exports = require("./c.ts")\nmodule.exports.x = 7\n`) },
  { name: "JavaScript that writes its only name under a condition", files: js(`const c = require("./c.ts")\nif (c.x > 9) exports.x = c.x\n`), value: "NaN" },
  { name: "JavaScript that hands on a variable, written through import * as", files: js(`const c = require("./c.ts")\nmodule.exports = c\n`, { "w.ts": `import * as q from "./r.js"\n;(q as any).x = 7\n`, "b.ts": `import "./w.ts"\nimport { x } from "./r.js"\nexport const b = (): number => x + 1\n` }) },
  { name: "JavaScript that hands on the whole, written through import * as", files: js(`module.exports = require("./c.ts")\n`, { "w.ts": `import * as q from "./r.js"\n;(q as any).x = 7\n`, "b.ts": `import "./w.ts"\nimport { x } from "./r.js"\nexport const b = (): number => x + 1\n` }) },
  { name: "JavaScript among ES modules", files: js(`const c = require("./c.js")\nexports.x = c.x\nexports.x = 7\n`), options: { module: "esnext" } },
  // Which file is a CommonJS module.
  { name: "nodenext, and no type in package.json", files: own(`exports.x = 7\n`), options: NODENEXT },
  { name: "nodenext, and a nearer package.json without a type", files: { ...own("", { "r.ts": "" }), "in/r.ts": `${NODE}${X}exports.x = 7\n`, "in/package.json": "{}", "b.ts": `import { x } from "./in/r.ts"\nexport const b = (): number => x + 1\n`, "package.json": ESM }, options: NODENEXT },
  { name: "a .cts file in a package of ES modules", files: { "r.cts": `${NODE}${X}exports.x = 7\n`, "b.ts": `import { x } from "./r.cts"\nexport const b = (): number => x + 1\n`, "package.json": ESM }, options: NODENEXT },
  { name: "a .cts file with ES modules as the option", files: { "r.cts": `${NODE}${X}exports.x = 7\n`, "b.ts": `import { x } from "./r.cts"\nexport const b = (): number => x + 1\n`, "package.json": ESM }, options: { module: "esnext" } },
  // Found by the review: the parameter `this`, functions that the program replaces, calls that no source shows, another object in `exports`, and the
  // object under `default` and `"module.exports"`.
  { name: "template calls toString", files: other(`${NS}const s = \`\${r}\`\nvoid s\n`, T("toString", `this.x = 7; return ""`)) },
  { name: "== calls valueOf", files: other(`${NS}if ((r as any) == 1) { }\n`, T("valueOf", `this.x = 7; return 1`)) },
  { name: "+r calls valueOf", files: other(`${NS}const n = +(r as any)\nvoid n\n`, T("valueOf", `this.x = 7; return 1`)) },
  { name: "a minus calls valueOf", files: other(`${NS}void -(r as any)\n`, T("valueOf", `this.x = 7; return 1`)) },
  { name: "in calls toString", files: other(`${NS}const o: any = {}\nvoid ((r as any) in o)\n`, T("toString", `this.x = 7; return ""`)) },
  { name: "await calls then", files: other(`${NS}const go = async (): Promise<void> => { await (r as any) }\nvoid go()\n`, { "r.ts": `${X}export function then(this: any, f: any): any { this.x = 7; f(1) }\n` }) },
  { name: "import() calls then", files: other(`void import("./r.ts")\nexport {}\n`, { "r.ts": `${X}export function then(this: any, f: any): any { this.x = 7; f(1) }\n` }) },
  { name: "toString under object", files: other(`${NS};(r as object).toString()\n`, T("toString", `this.x = 7; return ""`)) },
  { name: "push under a list type", files: other(`${NS};(r as unknown as number[]).push(1)\n`, T("push", `this.x = 7; return 1`)) },
  { name: "a function with a this parameter", files: other(`${NS}function set(this: void, o: any): void { o.x = 7 }\nset(r)\n`) },
  { name: "a this parameter and call", files: other(`${NS}function set(this: unknown, o: any): void { o.x = 7 }\nset.call(null, r)\n`) },
  { name: "arguments in a default", files: other(`${NS}function set(o: any, n = (arguments[0].x = 7)): void { void n }\nset(r)\n`) },
  { name: "a function that is replaced, by a cast", files: other(`${NS}function set(o: any): void { void o }\n;(set as any) = (o: any): void => { o.x = 7 }\nset(r)\n`) },
  { name: "exports.f replaced, this", files: own(`export function f(this: any): void { }\nexports.f = function (this: any): void { this.x = 7 }\n`, { "w.ts": `${NS}r.f()\n`, "b.ts": `import "./w.ts"\nimport { x } from "./r.ts"\nexport const b = (): number => x + 1\n` }) },
  { name: "an imported function that is replaced", files: other(`${NS}import * as s from "./s.ts"\n;(s as any).g = (o: any): void => { o.x = 7 }\ns.g(r)\n`, { "s.ts": `export function g(o: any): void { void o }\n` }) },
  { name: "an imported function that is replaced, by its name", files: other(`${NS}import * as s from "./s.ts"\nimport { g } from "./s.ts"\n;(s as any).g = (o: any): void => { o.x = 7 }\ng(r)\n`, { "s.ts": `export function g(o: any): void { void o }\n` }) },
  { name: "an imported constant that is replaced", files: other(`${NS}import * as s from "./s.ts"\n;(s as any).g = (o: any): void => { o.x = 7 }\ns.g(r)\n`, { "s.ts": `export const g = (o: any): void => { void o }\n` }) },
  { name: "exports gets another object", files: own(``, { "r.ts": `${NODE}exports = {}\n${X}` }), value: "NaN" },
  { name: "exports gets another object below, which only a later export misses", files: own(`exports = {}\nexport const y: number = 1\n`), value: "6" },
  { name: "exports is the object of another", files: { "r.ts": X, "w.ts": `${NODE}exports = require("./r.js")\nexport const x: number = 7\n`, "b.ts": `import "./w.ts"\nimport { x } from "./r.ts"\nexport const b = (): number => x + 1\n` } },
  { name: "a decorator that writes its this", files: other(`${NS}@r.d class C { }\nvoid C\n`, { "r.ts": `${X}export function d(this: any, ..._: any[]): any { this.x = 7 }\n` }) },
  { name: "export import in a namespace", files: other(`${NS}namespace Q { export import z = r }\n;(Q.z as any).x = 7\n`) },
  { name: "require spread", files: other(`${NODE}require(...(["./r.js"] as [string])).x = 7\nexport {}\n`) },
  { name: "require by const", files: other(`${NODE}const p = "./r.js"\nrequire(p).x = 7\nexport {}\n`) },
  { name: "method called on it", files: other(`${NS}class C { x = 1; go(): void { this.x = 7 } }\nC.prototype.go.call(r as any)\n`) },
  { name: "nodenext, import().default", files: { "r.ts": X, "w.ts": `export const go = async (): Promise<void> => { const q: any = await import("./r.ts"); q.default.x = 7 }\nvoid go()\n`, "b.ts": B }, options: NODENEXT },
  { name: "nodenext, import().default typed", files: { "r.ts": X, "w.ts": `export const go = async (): Promise<void> => { const q = await import("./r.ts"); (q.default as { x: number }).x = 7 }\nvoid go()\n`, "b.ts": B }, options: NODENEXT },
  { name: "nodenext, import() pattern", files: { "r.ts": X, "w.ts": `export const go = async (): Promise<void> => { const { default: q }: any = await import("./r.ts"); q.x = 7 }\nvoid go()\n`, "b.ts": B }, options: NODENEXT },
  { name: "nodenext, module.exports name", node22: "TypeError", files: { "r.ts": X, "w.ts": `export const go = async (): Promise<void> => { const q: any = await import("./r.ts"); q["module.exports"].x = 7 }\nvoid go()\n`, "b.ts": B }, options: NODENEXT },
  { name: "nodenext, mts ns.default", files: { "r.ts": X, "w.mts": `${NS};(r as any).default.x = 7\n`, "b.ts": `import { x } from "./r.ts"\nexport const b = (): number => x + 1\nvoid import("./w.mts")\n` }, options: NODENEXT },
  { name: "nodenext, mts ns.default typed", files: { "r.ts": X, "w.mts": `${NS};(r.default as { x: number }).x = 7\n`, "b.ts": `import { x } from "./r.ts"\nexport const b = (): number => x + 1\nvoid import("./w.mts")\n` }, options: NODENEXT },
  { name: "nodenext, mts re-export module.exports", node22: "TypeError", files: { "r.ts": X, "w.mts": `import * as ns from "./r.ts"\nconst k = "module.exports"\n;(ns as any)[k].x = 7\n`, "b.ts": `import { x } from "./r.ts"\nexport const b = (): number => x + 1\nvoid import("./w.mts")\n` }, options: NODENEXT },
  { name: "JS arguments", files: js(`const c = require("./c.ts")\nexports.x = c.x\narguments[0].x = 7\n`) },
  { name: "JS arguments, unchecked", files: js(`// @ts-nocheck\nconst c = require("./c.ts")\nexports.x = c.x\narguments[0].x = 7\n`, {}) },
  { name: "JS arguments in an arrow", files: js(`// @ts-nocheck\nconst c = require("./c.ts")\nexports.x = c.x\nconst f = () => { arguments[2].exports.x = 7 }\nf()\n`, {}) },
  { name: "JS exports replaced, one", files: js(`const c = require("./c.ts")\nexports = {}\nexports.x = c.x\n`), value: "NaN" },
  { name: "JS setter", files: js(`const c = require("./c.ts")\nObject.setPrototypeOf(exports, { get x() { return 7 }, set x(v) { } })\nexports.x = c.x\n`) },
  { name: "JS proto", files: js(`const c = require("./c.ts")\nexports.__proto__ = { get x() { return 7 }, set x(v) { } }\nexports.x = c.x\n`) },
  { name: "a this parameter and an overload", files: other(`${NS}function set(this: void, o: any): void\nfunction set(this: void, o: any): void { o.x = 7 }\nset(r)\n`) },
  { name: "overwritten by a pattern", files: other(`${NS}function set(o: any): void { void o }\n;[(set as any)] = [(o: any): void => { o.x = 7 }]\nset(r)\n`) },
  { name: "Object.keys replaced", files: other(`${NS};(Object as any).keys = (o: any): string[] => { o.x = 7; return [] }\nObject.keys(r)\n`) },
  { name: "Object.prototype.toString patched", files: other(`${NS};(Object.prototype as any).toString = function (this: any): string { this.x = 7; return "" }\nvoid \`\${r}\`\n`) },
  { name: "defineProperty toString, no member before", files: other(`${NS}Object.defineProperty(r, "toString", { value(this: any): string { this.x = 7; return "" } })\nvoid \`\${r}\`\n`) },
  { name: "toString written then used", files: other(`${NS};(r as any).toString = function (this: any): string { this.x = 7; return "" }\nvoid (r + "")\n`) },
  { name: "then written, await", files: other(`${NS};(r as any).then = function (this: any, f: any): void { this.x = 7; f(1) }\nconst go = async (): Promise<void> => { await (r as any) }\nvoid go()\n`) },
  { name: "callee under a lying cast", files: other(`${NS}import * as t from "./t.ts"\nimport * as s from "./s.ts"\n;(s as unknown as typeof t).g(r)\n`, { "t.ts": `export function g(o: any): void { void o }\n`, "s.ts": `export function g(o: any): void { o.x = 7 }\n` }) },
  { name: "callee through a const of a lying type", files: other(`${NS}import * as t from "./t.ts"\nimport * as s from "./s.ts"\nconst q = s as unknown as typeof t\nq.g(r)\n`, { "t.ts": `export function g(o: any): void { void o }\n`, "s.ts": `export function g(o: any): void { o.x = 7 }\n` }) },
  { name: "namespace function replaced", files: other(`${NS}namespace Q { export function g(o: any): void { void o } }\n;(Q as any).g = (o: any): void => { o.x = 7 }\nQ.g(r)\n`) },
  { name: "exported const replaced, called at home", files: other(`import * as s from "./s.ts"\n;(s as any).g = (o: any): void => { o.x = 7 }\ns.run()\n`, { "s.ts": `${NS}export const g = (o: any): void => { void o }\nexport function run(): void { g(r) }\n` }) },
  { name: "exported under another name, replaced", files: other(`${NS}import * as s from "./s.ts"\nimport { h } from "./s.ts"\n;(s as any).h = (o: any): void => { o.x = 7 }\nh(r)\n`, { "s.ts": `function g(o: any): void { void o }\nexport { g as h }\n` }) },
  { name: "replaced by for of", files: other(`${NS}function set(o: any): void { void o }\nfor ((set as any) of [(o: any): void => { o.x = 7 }]) set(r)\n`) },
  { name: "replaced by an object pattern", files: other(`${NS}function set(o: any): void { void o }\n;({ a: (set as any) } = { a: (o: any): void => { o.x = 7 } })\nset(r)\n`) },
  { name: "a tag that is replaced", files: other(`${NS};(r as any).go = function (this: any): void { this.x = 7 }\nr.go\`\`\n`, { "r.ts": X + `export function go(this: any, _: TemplateStringsArray): void { }\n` }) },
  { name: "decorator called", files: other(`${NS}@r.d() class C { }\nvoid C\n`, { "r.ts": X + `export function d(this: any): any { this.x = 7; return (): void => { } }\n` }) },
  { name: "decorator of a method", files: other(`${NS}class C { @r.d go(): void { } }\nvoid C\n`, { "r.ts": X + `export function d(this: any, ..._: any[]): any { this.x = 7 }\n` }) },
  { name: "exports in a pattern", files: { "r.ts": X, "w.ts": `${NODE}[exports] = [require("./r.js")]\nexport const x: number = 7\n`, "b.ts": B } },
  { name: "exports by a variable", files: { "r.ts": X, "w.ts": `${NODE}${NS}const q: any = r\nexports = q\nexport const x: number = 7\n`, "b.ts": B } },
  { name: "exports in a function", files: { "r.ts": X, "w.ts": `${NODE}${NS}function go(o: any): void { exports = o }\ngo(r)\nexport const x: number = 7\n`, "b.ts": B } },
  { name: "exports in a function that is not followed", files: { "r.ts": X, "w.ts": `${NODE}${NS}const o = { go(q: any): void { exports = q } }\no.go(r)\nexport const x: number = 7\n`, "b.ts": B } },
  { name: "module.exports is r, then an export", files: { "r.ts": X, "w.ts": `${NODE}${NS}exports = module.exports = r\nexport const x: number = 7\n`, "b.ts": B } },
  { name: "setPrototypeOf of the exports", files: other(`${NS}Object.setPrototypeOf(r, { toString(this: any): string { this.x = 7; return "" } })\nvoid \`\${r}\`\n`) },
  { name: "Reflect.setPrototypeOf JS", files: js(`const c = require("./c.ts")\nReflect.setPrototypeOf(exports, { get x() { return 7 }, set x(v) { } })\nexports.x = c.x\n`) },
  { name: "mts export * as, default", files: { "r.ts": X, "e.mts": `export * as r from "./r.ts"\n`, "w.mts": `import * as e from "./e.mts"\n;(e as any).r.default.x = 7\n`, "b.ts": `import { x } from "./r.ts"\nexport const b = (): number => x + 1\nvoid import("./w.mts")\n` }, options: NODENEXT },
  { name: "mts export default as q, by the namespace", files: { "r.ts": X, "e.mts": `export { default as q } from "./r.ts"\n`, "w.mts": `import * as e from "./e.mts"\n;(e as any).q.x = 7\n`, "b.ts": `import { x } from "./r.ts"\nexport const b = (): number => x + 1\nvoid import("./w.mts")\n` }, options: NODENEXT },
  { name: "mts local export of an import", files: { "r.ts": X, "e.mts": `import q from "./r.ts"\nexport { q }\n`, "w.mts": `import * as e from "./e.mts"\n;(e as any).q.x = 7\n`, "b.ts": `import { x } from "./r.ts"\nexport const b = (): number => x + 1\nvoid import("./w.mts")\n` }, options: NODENEXT },
  { name: "mts export default of it", files: { "r.ts": X, "e.mts": `import q from "./r.ts"\nexport default q\n`, "w.mts": `import * as e from "./e.mts"\n;(e as any).default.x = 7\n`, "b.ts": `import { x } from "./r.ts"\nexport const b = (): number => x + 1\nvoid import("./w.mts")\n` }, options: NODENEXT },
  { name: "mts export star", node22: "TypeError", files: { "r.ts": X, "e.mts": `export * from "./r.ts"\n`, "w.mts": `import * as e from "./e.mts"\n;(e as any)["module.exports"].x = 7\n`, "b.ts": `import { x } from "./r.ts"\nexport const b = (): number => x + 1\nvoid import("./w.mts")\n` }, options: NODENEXT },
  { name: "mts Object.values", files: { "r.ts": X, "w.mts": `${NS}for (const o of Object.values(r) as any[]) if (typeof o === "object") o.x = 7\n`, "b.ts": `import { x } from "./r.ts"\nexport const b = (): number => x + 1\nvoid import("./w.mts")\n` }, options: NODENEXT },
  { name: "mts import then", files: { "r.ts": X, "w.mts": `void import("./r.ts").then(({ default: q }: any) => { q.x = 7 })\n`, "b.ts": `import { x } from "./r.ts"\nexport const b = (): number => x + 1\nvoid import("./w.mts")\n` }, options: NODENEXT },
  { name: "mts import name string", node22: "SyntaxError", files: { "r.ts": X, "w.mts": `// @ts-nocheck\nimport { "module.exports" as q } from "./r.ts"\nq.x = 7\n`, "b.ts": `import { x } from "./r.ts"\nexport const b = (): number => x + 1\nvoid import("./w.mts")\n` }, options: NODENEXT },
  { name: "createRequire", files: { "r.ts": X, "w.mts": `// @ts-nocheck\nimport { createRequire } from "node:module"\ncreateRequire(import.meta.url)("./r.js").x = 7\n`, "b.ts": `import { x } from "./r.ts"\nexport const b = (): number => x + 1\nvoid import("./w.mts")\n` }, options: NODENEXT },
  { name: "new r.F writes its this", files: other(`${NS}new (r as any).F(r)\n`, { "r.ts": X + `export const F: any = function (this: any, o: any): void { o.x = 7 }\n` }) },
  { name: "class static with this", files: other(`${NS}class K { static go(this: any): void { this.x = 7 } }\nK.go.call(r)\n`) },
  { name: "class method given to Reflect.apply", files: other(`${NS}class K { go(this: any): void { this.x = 7 } }\nReflect.apply(K.prototype.go, r, [])\n`) },
  { name: "class method as a member of the object", files: other(`${NS}class K { go(this: any): void { this.x = 7 } }\n;(r as any).go = K.prototype.go\n;(r as any).go()\n`) },
  { name: "toString of a class", files: other(`${NS}class K { go(this: any): string { this.x = 7; return "" } }\n;(r as any).toString = K.prototype.go\nvoid \`\${r}\`\n`) },
  { name: "mts Object.entries", files: { "r.ts": X, "w.mts": `${NS}for (const [, o] of Object.entries(r) as any[]) if (typeof o === "object") o.x = 7\n`, "b.ts": `import { x } from "./r.ts"\nexport const b = (): number => x + 1\nvoid import("./w.mts")\n` }, options: NODENEXT },
  { name: "a function of a file whose object a later line gives away", files: other(`${NS}import * as s from "./s.ts"\nfunction one(): void { void \`\${s}\` }\nfunction two(): void { s.g(r) }\none()\ntwo()\n`, { "s.ts": `export function g(o: any): void { void o }\nexport function toString(this: any): string { this.g = (o: any): void => { o.x = 7 }; return "" }\n` }) },
  { name: "the same in the other order", files: other(`${NS}import * as s from "./s.ts"\nfunction two(): void { s.g(r) }\nfunction one(): void { void \`\${s}\` }\none()\ntwo()\n`, { "s.ts": `export function g(o: any): void { void o }\nexport function toString(this: any): string { this.g = (o: any): void => { o.x = 7 }; return "" }\n` }) },
  { name: "a function of a file whose object is found by its type", files: other(`${NS}import * as a from "./a.ts"\nimport { g } from "./s.ts"\nconst o = { a }\nfor (const v of Object.values(o.a) as any[]) v.g = (o: any): void => { o.x = 7 }\ng(r)\n`, { "a.ts": `export * as s from "./s.ts"\n`, "s.ts": `export function g(o: any): void { void o }\n` }) },
  { name: "a getter for toString, by the old function", files: other(`${NS};(r as any).__defineGetter__("toString", () => function (this: any): string { this.x = 7; return "" })\nvoid \`\${r}\`\n`) },
  { name: "a function that a write of unknown names replaces", files: other(`${NS}import * as s from "./s.ts"\nimport { g } from "./s.ts"\nconst o: any = { g: (o: any): void => { o.x = 7 } }\nObject.assign(s, o)\ng(r)\n`, { "s.ts": `export function g(o: any): void { void o }\n` }) },
  { name: "a method of a class, taken by a pattern", files: other(`${NS}class K { go(this: any): void { this.x = 7 } }\nconst { go } = K.prototype\ngo.call(r)\n`) },
  { name: "the same under another name", files: other(`${NS}class K { go(this: any): void { this.x = 7 } }\nconst { go: f } = K.prototype\nf.call(r)\n`) },
  { name: "all values of a JavaScript file", files: js(`const c = require("./c.ts")\nexports.x = c.x\n`, { "w.ts": `import * as r from "./r.js"\nfor (const o of Object.values(r) as any[]) if (typeof o === "object") o.x = 7\n`, "b.ts": `import "./w.ts"\nimport { x } from "./r.js"\nexport const b = (): number => x + 1\n` }) },
  { name: "all values, in a program of ES modules with one CommonJS file", files: { "package.json": ESM, "r.cts": X, "w.ts": `import * as r from "./r.cts"\nfor (const o of Object.values(r) as any[]) if (typeof o === "object") o.x = 7\n`, "c.cts": `import { x } from "./r.cts"\nexport const c = (): number => x + 1\n`, "b.ts": `import "./w.ts"\nimport { c } from "./c.cts"\nexport const b = (): number => c()\n` }, options: NODENEXT },
  { name: "all values of what import() of Node gives", files: { "r.ts": X, "w.ts": `const go = async (): Promise<void> => { for (const o of Object.values(await import("./r.ts")) as any[]) if (typeof o === "object") o.x = 7 }\nvoid go()\nexport {}\n`, "b.ts": B }, options: NODENEXT },
  { name: "JavaScript with the arguments of the file and no other name", files: { "r.ts": X, "w.js": `// @ts-nocheck\narguments[1]("./r.js").x = 7\n`, "b.ts": `import "./w.js"\nimport { x } from "./r.ts"\nexport const b = (): number => x + 1\n` } },
  { name: "JavaScript with a variable exports", files: js(`// @ts-nocheck\nconst c = require("./c.ts")\nvar exports = {}\nexports.x = c.x\n`), value: "NaN" },
  { name: "module gets the exports, and export = goes there", files: { "r.ts": `${NODE}module = module.exports\nconst a: number = 5\nexport = a\n`, "b.ts": `import x = require("./r.ts")\nexport const b = (): number => x + 1\n` }, value: "[object Object]1" },
  { name: "exports gets a member exports of another object", files: { "r.ts": `${NODE}const o: any = { exports: {} }\nexports = o.exports\n${X}`, "b.ts": `import { x } from "./r.ts"\nexport const b = (): number => x + 1\n` }, value: "NaN" },
  { name: "the object as a key", files: other(`${NS}const o: any = {}\nvoid o[r as any]\n`, T("toString", `this.x = 7; return ""`)) },
  { name: "the default of a file that hands the object on", files: other(`import * as a from "./a.ts"\n;(a as any).default.x = 7\n`, { "a.ts": `${NS}export { r as default }\n` }) },
  { name: "toLocaleString calls toString", files: other(`${NS}void (r as object).toLocaleString()\n`, T("toString", `this.x = 7; return ""`)) },
  { name: "a key for the library", files: other(`${NS}void Object.hasOwn({}, r as any)\n`, T("toString", `this.x = 7; return ""`)) },
  { name: "a copy by Object.assign of a file that hands the object on", files: other(`import * as a from "./a.ts"\nconst o: any = Object.assign({}, a)\no.r.x = 7\n`, { "a.ts": `export * as r from "./r.ts"\n` }) },
  { name: "a function of a namespace that is replaced, called at home", files: other(`${NS}namespace Q { export const g = (o: any): void => { void o }; export function run(): void { g(r) } }\n;(Q as any).g = (o: any): void => { o.x = 7 }\nQ.run()\n`) },
  { name: "functions that replace each other over four files", files: other(chain(LINKS), CHAIN) },
  { name: "the same, written from the last to the first", files: other(chain([...LINKS].reverse()), CHAIN) },
  { name: "the same copy, of a value without a type", files: other(`import * as a from "./a.ts"\nconst o: any = Object.assign({} as object, a as unknown)\no.r.x = 7\n`, { "a.ts": `export * as r from "./r.ts"\n` }) },
  { name: "an object that Node loads modules with is changed: other code can stand in each file, so all exports are refused", files: other(`;(globalThis as any).URL.prototype.toString = (): string => ""\nexport {}\n`), value: "6" },
]

/** The object goes where nobody follows it: the constant has an entry. */
const GIVEN: readonly Row[] = [
  { name: "a function of a package", files: other(`${NS}import { keep } from "pkg"\nkeep(r)\n`, PACKAGE) },
  { name: "a list", files: other(`${NS}export const o: any[] = []\no.push(r)\n`) },
  { name: "a variable whose value a function gives out", files: other(`${NS}let o: any = r\no = null\nexport const f = (): unknown => o\n`) },
  { name: "a list, beside a class that writes a field of the name", files: other(`${NS}export const o: any[] = [r]\nexport class K { x = 0; go(): void { this.x = 7 } }\n`) },
  { name: "exports in a list", files: own(`export const o: any[] = [exports]\n`) },
  { name: "JSON.stringify, which calls a toJSON", files: other(`${NS}export const f = (): string => JSON.stringify(r)\n`) },
  { name: "a promise of the library", files: other(`${NS}export const p = Promise.resolve(r)\n`) },
  { name: "a call of a member that is no function of the program", files: other(`${NS}r.g()\n`, { "r.ts": `import { keep } from "pkg"\n${X}export const g: () => void = [keep as () => void][0]!\n`, ...PACKAGE }) },
  { name: "a tagged template", files: other(`${NS}const f = (_: TemplateStringsArray, v: unknown): boolean => v === null\nexport const n = f\`\${r}\`\n`) },
  { name: "an argument behind a list of them", files: other(`${NS}const f = (a: unknown, _b: unknown): boolean => a === null\nconst l: [number] = [1]\nexport const n = f(...l, r)\n`) },
  { name: "a function of the file that can become another one", files: other(`${NS}r.g()\n`, { "r.ts": `${X}export let g = (): void => {}\nexport const set = (f: () => void): void => { g = f }\n` }) },
  { name: "code that is built out of a text", files: other(`new Function("return 1")()\nexport {}\n`) },
  { name: "a read under a key that can be any text, whose result goes on", files: other(`export const f = (o: Record<string, unknown>, k: string): unknown => o[k]\n`) },
  { name: "a key that can be a text, on a value of any", files: other(`export const f = (o: any, v: any) => o[o[v]] !== 1\n`) },
  { name: "a function that asks for its arguments", files: other(`${NS}function f(_o: object): number { return arguments.length }\nf(r)\n`) },
  { name: "a parameter called exports that gets a value", files: other(`${NS}import { keep } from "pkg"\nkeep(r)\nconst f = (exports: any): void => { exports = 1 }\nf(2)\n`, PACKAGE) },
  { name: "a method of a class that writes its instance", files: other(`${NS}import { keep } from "pkg"\nkeep(r)\nclass K { x = 1; go(): void { this.x = 7 } }\nnew K().go()\n`, PACKAGE) },
  { name: "JavaScript that gives exports what it has, beside an object that is given away", files: other(`${NS}import { keep } from "pkg"\nimport "./q.js"\nkeep(r)\n`, { ...PACKAGE, "q.js": `exports = module.exports\nexports.y = 1\n` }) },
  { name: "code on a built-in object, which can be handed Function", files: other(`;(Array.prototype as any).last = function (this: any): any { return this }\nexport {}\n`) },
]

const KEPT: readonly Row[] = [
  { name: "names that are read through import * as", files: other(`${NS}export const q = r.x\n`) },
  { name: "Object.keys and Object.values", files: other(`${NS}export const n = Object.keys(r).length + Object.values(r).length\n`) },
  { name: "the functions of the library that give the object back", files: own(`Object.setPrototypeOf(exports, null)\nObject.preventExtensions(exports)\nObject.seal(exports)\nObject.freeze(exports)\n`) },
  { name: "each operator that only looks", files: other(`${NS}const o: object | null = null\nexport const n: boolean[] = [r == o, r != o, r === o, r !== o, "x" in r]\n`) },
  { name: "each operator that chooses", files: other(`${NS}const o: typeof r | null = null\nexport const n: number[] = [(o || r).x, (o ?? r).x, (r && r).x]\n`) },
  { name: "each operator that stores", files: other(`${NS}let a: typeof r | null = null\nlet b: typeof r | null = null\nlet c: typeof r | null = r\na ??= r\nb ||= r\nc &&= r\nexport const n: number = a.x + b.x + c.x\n`) },
  { name: "each statement and operator that only tests", files: other(`${NS}let n = 0\nr\nvoid r\nif (r) n++\nif (!r) n++\nif (typeof r === "object") n++\nfor (const k in r) n += k.length\nexport const m = (): number => n\n`) },
  { name: "the functions of the library that only read", files: other(`${NS}export const n: unknown[] = [Array.isArray(r), Object.entries(r).length, Object.getOwnPropertyNames(r), Object.hasOwn(r, "x"), Object.is(r, null), Object.isExtensible(r), Object.isFrozen(r), Object.isSealed(r), Reflect.has(r, "x"), Reflect.ownKeys(r).length]\n`) },
  { name: "a member of a file that also hands the object on", files: other(`import * as a from "./a.ts"\na.q.x = 7\n`, { "a.ts": `export * as r from "./r.ts"\nexport const q: { x: number } = { x: 1 }\n` }) },
  { name: "a variable of the name that the file hands on from another one", files: other(`import * as a from "./a.ts"\nexport const n = a.z\n`, { "a.ts": `${NS}const z = r\nexport const m = z.x\nexport { z } from "./q.ts"\n`, "q.ts": `export const z = 1\n` }) },
  { name: "JavaScript that writes each name once, of which one goes into a list", files: js(`const c = require("./c.ts")\nexports.x = c.x\nexports.y = 1\n`, { "b.ts": `import { x, y } from "./r.js"\nexport const l: number[] = [y]\nexport const b = (): number => x + 1\n` }) },
  { name: "tests of the object", files: other(`${NS}export const n: boolean = typeof r === "object" && "x" in r && r !== null\n`) },
  { name: "a for-in loop and a copy", files: other(`${NS}export const f = (): number => { let n = 0; for (const k in r) n += k.length; return { ...r }.x + n }\n`) },
  { name: "a write to a copy", files: other(`${NS}const { ...o } = r\n;(o as { x: number }).x = 7\n`) },
  { name: "a function of the program that reads its parameter", files: other(`${NS}export const get = (o: { x: number }): number => o.x\nexport const q = get(r)\n`) },
  { name: "calls of a function and of a class of the file", files: other(`${NS}export const q = r.f() + new r.K().m\n`, { "r.ts": `${X}export function f(): number { return 1 }\nexport class K { m = 1 }\n` }) },
  { name: "import() of which a name is read", files: other(`export const go = async (): Promise<number> => (await import("./r.ts")).x\n`) },
  { name: "a file that hands the object on", files: other(`${NS}export { r }\n`) },
  { name: "a file that hands the object on as its default", files: other(`${NS}export default r\n`) },
  { name: "a file that hands the object on under another name", files: other(`${NS}export { r as z }\n`) },
  { name: "import() of which a function is called", files: other(`export const go = async (): Promise<number> => (await import("./r.ts")).f()\n`, { "r.ts": `${X}export function f(): number { return 1 }\n` }) },
  { name: "import() with then, which reads a name", files: other(`export const go = (): Promise<number> => import("./r.ts").then((r) => r.x)\n`) },
  { name: "the object as a condition", files: other(`${NS}export const n: number[] = [r ? 1 : 2]\n`) },
  { name: "an arrow function that is called on the object writes the this around it", files: other(`${NS}const go = (): void => { (this as any).x = 7 }\ngo.call(r)\n`) },
  { name: "a function that is called with it reads its parameter", files: other(`${NS}function get(o: { x: number }): number { return o.x }\nexport const n = get.call(null, r)\n`) },
  { name: "a function with overloads", files: other(`${NS}export const n = r.f(1)\n`, { "r.ts": `${X}export function f(a: number): number\nexport function f(a: string): number\nexport function f(_: unknown): number { return 1 }\n` }) },
  { name: "a function of the file, called through exports", files: own(`export function g(): number { return 1 }\nexport const n: number = exports.g()\n`) },
  { name: "id of module in a list", files: own(`export const n: string[] = [module.id]\n`) },
  { name: "a write of another name", files: own(`exports.y = 7\n`) },
  { name: "writes of another name, by each function that names it", files: own(`Object.defineProperty(exports, "y", { value: 7 })\nReflect.defineProperty(exports, "z", { value: 7 })\nReflect.deleteProperty(exports, "w")\nReflect.set(exports, "v", 7)\n`) },
  { name: "a write of another name, by Object.assign", files: own(`Object.assign(exports, { y: 7 })\n`) },
  { name: "a parameter of the name exports", files: own("", { "r.ts": `${X}export const f = (exports: { x: number }): void => { exports.x = 7 }\n` }) },
  { name: "this in a function", files: own(`export function f(this: any): void { this.x = 7 }\n`) },
  { name: "id of module", files: own(`export const n: boolean = module.id === "a"\n`) },
  { name: "JavaScript that hands on another file", files: js(`module.exports = require("./c.ts")\n`) },
  { name: "JavaScript that writes each name once", files: js(`const c = require("./c.ts")\nexports.x = c.x\n`) },
  { name: "compare with null", files: other(`${NS}if ((r as any) != null) { }\n`) },
  { name: "await a file", files: other(`export const go = async (): Promise<number> => (await import("./r.ts")).x\n`) },
  { name: "a then in another file", files: other(`import * as s from "./s.ts"\nexport const go = async (): Promise<number> => { void s; return (await import("./r.ts")).x }\n`, { "s.ts": `export function then(this: any): void { this.y = 7 }\n` }) },
  { name: "a function with this that reads", files: other(`${NS}function get(this: void, o: { x: number }): number { return o.x }\nget(r)\n`) },
  { name: "exported function that reads", files: other(`${NS}import { get } from "./s.ts"\nimport * as s from "./s.ts"\nget(r)\ns.get(r)\n`, { "s.ts": `export function get(o: { x: number }): number { return o.x }\nexport const y: number = 1\n` }) },
  { name: "a neighbour is written", files: other(`${NS}import * as s from "./s.ts"\n;(s as any).y = 2\ns.get(r)\n`, { "s.ts": `export function get(o: { x: number }): number { return o.x }\nexport const y: number = 1\n` }) },
  { name: "Object.keys", files: other(`${NS}void Object.keys(r)\nvoid Object.values(r)\nvoid ("x" in r)\nvoid !r\n`) },
  { name: "nodenext Object.values", files: { "r.ts": X, "w.ts": `${NS}void Object.values(r)\n`, "b.ts": B }, options: NODENEXT },
  { name: "nodenext Object.keys with import()", files: { "r.ts": X, "w.ts": `${NS}void Object.keys(r)\nexport const go = async (): Promise<number> => (await import("./r.ts")).x\n`, "b.ts": B }, options: NODENEXT },
  { name: "nodenext, default read", files: { "r.ts": X, "w.mts": `import r from "./r.ts"\nexport const y = (): number => r.x\n`, "b.ts": `import { x } from "./r.ts"\nexport const b = (): number => x + 1\nvoid import("./w.mts")\n` }, options: NODENEXT },
  { name: "JS own arguments", files: js(`const c = require("./c.ts")\nfunction f() { return arguments.length }\nf()\nexports.x = c.x\n`) },
  { name: "own function named exports param", files: other(`const f = (exports: any): void => { exports = { x: 7 } }\nf(1)\nexport {}\n`) },
  { name: "hasOwnProperty", files: other(`${NS}void r.hasOwnProperty("x")\nvoid r.toString()\nvoid \`\${r}\`\n`) },
  { name: "the promise of a file with a valueOf", files: other(`const p = import("./r.ts")\nexport const n = (): boolean => (p as unknown) == 1\n`, { "r.ts": `${X}export function valueOf(): number { return 1 }\n` }) },
  { name: "all values of what import() gives where it is a require", files: other(`export const go = async (): Promise<number> => Object.values(await import("./r.ts")).length\n`) },
  { name: "JavaScript with a second var exports", files: js(`// @ts-nocheck\nvar exports\nconst c = require("./c.ts")\nexports.x = c.x\n`) },
  { name: "JavaScript that gives exports what it has", files: js(`const c = require("./c.ts")\nexports = module.exports\nexports.x = c.x\n`) },
  { name: "JavaScript with a member called arguments", files: js(`const c = require("./c.ts")\nconst o = { arguments: 1 }\nvoid o.arguments\nexports.x = c.x\n`) },
  { name: "another name for the object", files: other(`${NS}import z = r\nexport const n: number = z.x\n`) },
  { name: "the object as the default", files: other(`import q from "./a.ts"\nexport const n: number = q.x\n`, { "a.ts": `${NS}export default r\n` }) },
  { name: "export * in a CommonJS file", files: other(`import { x } from "./a.ts"\nexport const n: number = x\n`, { "a.ts": `export * from "./r.ts"\n` }) },
  { name: "a name that an ES module hands on", files: { "r.ts": X, "e.mts": `export { x } from "./r.ts"\n`, "b.ts": `import { x } from "./r.ts"\nexport const b = (): number => x + 1\nvoid import("./e.mts")\n` }, options: NODENEXT },
  { name: "tests that call no toString of the file", files: other(`${NS}export const n: boolean[] = [!r, "x" in r]\n`, { "r.ts": `${X}export function toString(): string { return "" }\n` }) },
  { name: "a variable of a function called exports", files: other(`${NS}export const f = (): number => { const exports: any = r; return exports.x }\n`) },
  { name: "a function of the file, called through exports", files: own(`export function f(this: any): number { return this.x }\nexport const n = (): number => exports.f()\n`) },
  { name: "another variable with the name of the function that reads", files: other(`${NS}function get(o: { x: number }): number { return o.x }\nexport const n: number = get(r)\nexport const f = (): number => { let get = 1; get = 2; return get }\n`) },
  { name: "TypeScript with arguments in another function", files: other(`${NS}function get(o: { x: number }): number { return o.x }\nexport const n: number = get(r)\nexport function f(): number { return arguments.length }\n`) },
]
/** The same code in ES modules changes nothing, or fails. */
const ES: readonly Row[] = [
  { name: "nodenext, and type module: exports that are not there", files: { ...own(`if (typeof exports === "object") exports.x = 7\n`), "package.json": ESM }, options: NODENEXT },
  { name: "nodenext, and type module further up", files: { ...own(""), "in/r.ts": `${NODE}${X}if (typeof exports === "object") exports.x = 7\n`, "b.ts": `import { x } from "./in/r.ts"\nexport const b = (): number => x + 1\n`, "package.json": ESM }, options: NODENEXT },
  { name: "Object.assign on import * as", files: { ...other(`${NS}try { Object.assign(r, { x: 7 }) } catch {}\n`), "package.json": ESM }, options: { module: "esnext" } },
  { name: "the object in a list", files: { ...other(`${NS}export const o: any[] = []\no.push(r)\n`), "package.json": ESM }, options: { module: "esnext" } },
]

/** The source shows the write, by a way that is not followed: the entry of `x` says that nobody writes it, and names the place. */
const ASSUMED: readonly Row[] = [
  { name: "Object replaced on globalThis", files: other(`${NS};(globalThis as any).Object = { keys: (o: any): string[] => { o.x = 7; return [] } }\nObject.keys(r)\n`) },
  { name: "a field of a class whose base returns its argument", files: other(`${NS}class B { constructor(o: any) { return o } }\nclass C extends B { x = 7 }\nvoid new C(r)\n`) },
  { name: "a getter that Reflect.get runs on it", files: other(`${NS}class C { get q(): number { (this as any).x = 7; return 1 } }\nvoid Reflect.get(C.prototype, "q", r)\n`) },
]

/** `eval` of a text that reads an object of the program, which the code around it writes. */
const held = (state: string, write: string, value: string): Files => ({ "r.ts": `${state}\n${write}\nexport const g = (): number => ${value}\n`, "b.ts": `import { g } from "./r.ts"\nexport const b = (): number => g()\n` })
const OBJECT = "const o: { readonly n: number } = { n: 5 }"
const READ_BY_EVAL: readonly Row[] = [
  { name: "a write", files: held(OBJECT, `eval("o").n = 7`, "o.n + 1") },
  { name: "brackets", files: held(OBJECT, `eval("(o)").n = 7`, "o.n + 1") },
  { name: "a constant", files: held(OBJECT, `const e: any = eval("o")\ne.n = 7`, "o.n + 1") },
  { name: "an argument", files: held(OBJECT, `const put = (v: any): void => { v.n = 7 }\nput(eval("o"))`, "o.n + 1") },
  { name: "Object.defineProperty", files: held(OBJECT, `Object.defineProperty(eval("o"), "n", { value: 7 })`, "o.n + 1") },
  { name: "delete", files: held(OBJECT, `delete eval("o").n`, "o.n + 1"), value: "NaN" },
  { name: "push", files: held("const l: readonly number[] = [1, 2]", `eval("l").push(7)`, "l.length"), value: "3" },
  { name: "set of a Map", files: held("const m = new Map<number, number>([[1, 1]])", `eval("m").set(2, 2)`, "m.size"), value: "2" },
  { name: "a constant with the name undefined", files: held("const undefined = new Map<number, number>([[1, 1]])", `void (eval("undefined") as any).set(2, 2)`, "undefined.size"), value: "2" },
]

const project = ({ files, options }: Row): string => {
  const dir = mkdtempSync(join(tmpdir(), "tsl-exports-object-"))
  scratch.push(dir)
  const compilerOptions = { target: "es2024", lib: ["ES2024"], strict: true, noImplicitThis: false, types: [], outDir: "out", rootDir: ".", module: "commonjs", moduleResolution: "bundler", esModuleInterop: true, rewriteRelativeImportExtensions: true, allowJs: true, ...options }
  for (const [name, text] of Object.entries({ "tsconfig.json": programConfig({ compilerOptions, include: ["**/*.ts", "**/*.cts", "*.js"] }), "package.json": "{}", "m.ts": M, ...files })) {
    mkdirSync(dirname(join(dir, name)), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
  return dir
}
const RUN = `const m = await import("./m.js")\nawait new Promise((done) => setTimeout(done, 5))\nprocess.stdout.write(String((m.read ?? m.default.read)()))\n`
/** The file of each name `package.json` is no output of the compiler. */
const outOf = ({ files }: Row): Files => ({ ...Object.fromEntries(Object.entries({ "package.json": "{}", ...files }).filter(([name]) => name.endsWith("package.json") && !name.startsWith("node_modules/"))), "run.mjs": RUN })
/** What `read` gives in Node. */
const runsOf = (rows: readonly Row[]): (row: Row) => { readonly dir: string; readonly value: () => string } => {
  const ran = programsInNode(rows, (row) => ({ dir: project(row), runs: [[]], out: outOf(row) }))
  return (row) => {
    const { dir, outputs } = ran(row)
    return { dir, value: () => outputs()[0]! }
  }
}
const judged = async (dir: string) => {
  const { outcomes, program } = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
  const entries = program.modules.flatMap(({ assumptions }) => assumptions).filter(({ note }) => note.includes("under CommonJS an export is a member"))
  return { read: outcomes.filter(({ decl }) => decl === "v:m.ts#read").map(({ status }) => status).join(), codes: program.diagnostics.map(({ code }) => code), entries }
}
const named = (rows: readonly Row[]): (readonly [string, Row])[] => rows.map((row) => [row.name, row] as const)

shareChecker()

describe("the exports of a CommonJS file can be written (T-P6-609)", () => {
  // It writes the export indeed, so the comparison with Node has something to find.
  const WRITES = "const { _cache } = process.getBuiltinModule('node:module'); for (const m of Object.values(_cache)) if (m.exports.x === 5) m.exports.x = 7"
  const BUILT: Row = { name: "", files: other(`import "./r.ts"\nnew Function(${JSON.stringify(WRITES)})()\nconst alone = (n: number): number => n + 1\nvoid alone(1)\n`) }
  const inNode = runsOf([...REFUSED, ...GIVEN, ...KEPT, ...ES, ...ASSUMED, BUILT])
  it.each(named(REFUSED))("%s: Node gives another value, and read is refused", async (_, row) => {
    const { dir, value } = inNode(row)
    if (IS_NODE_22 && row.node22 !== undefined) expect(value).toThrow(row.node22)
    else expect(value()).toBe(row.value ?? "8")
    const { read, codes } = await judged(dir)
    expect(read).toBe("refused")
    expect(codes).toContain("TSL-E244")
  })
  it.each(named(GIVEN))("%s: the constant has an entry", async (_, row) => {
    const { dir, value } = inNode(row)
    expect(value()).toBe("6")
    const { read, entries } = await judged(dir)
    expect(read).toBe("extracted")
    expect(entries.map(({ id }) => id)).toContain("a:unwritten.x.1")
  })
  it.each(named([...KEPT, ...ES]))("%s: extracted without an entry", async (_, row) => {
    const { dir, value } = inNode(row)
    expect(value()).toBe("6")
    const { read, entries } = await judged(dir)
    expect(read).toBe("extracted")
    expect(entries).toEqual([])
  })
  it.each(named(ASSUMED))("%s: Node gives another value, and the entry of the constant excludes it", async (_, row) => {
    const { dir, value } = inNode(row)
    expect(value()).toBe("8")
    const { read, entries } = await judged(dir)
    expect(read).toBe("extracted")
    const own = entries.filter(({ id }) => id === "a:unwritten.x.1")
    expect(own).toHaveLength(1)
    expect(own[0]!.note).toContain("w.ts:")
  })
  it("JavaScript that Node runs as it stands can read the arguments of a function", async () => {
    // (Not in what `tsc` writes: that is strict code.)
    const { read, codes } = await judged(project({ name: "", files: { "r.ts": X, "w.js": `// @ts-nocheck\nconst r = require("./r.js")\nfunction g() { set.arguments[0].x = 7 }\nfunction set(o) { g() }\nset(r)\n`, "b.ts": `import "./w.js"\nimport { x } from "./r.ts"\nexport const b = (): number => x + 1\n` } }))
    expect(read).toBe("refused")
    expect(codes).toContain("TSL-E244")
  })
  it("the message names the file, the place and what ends it", async () => {
    const { program } = await extractProgram(join(project(REFUSED[0]!), "tsconfig.json"), { repoRoot: scratch.at(-1)! })
    expect(program.diagnostics.find(({ code }) => code === "TSL-E244")?.message).toContain('x is a member of the object that holds the exports of r.ts, a CommonJS file, and code can write that member (w.ts:2:1): whoever imports it reads what is there then. As an ES module (`"type": "module"` and `"module": "nodenext"`) the file has no such object')
  })
  it("a package.json that nobody can read says nothing about the files", async () => {
    const { read, codes } = await judged(project({ name: "", files: { ...own(`exports.x = 7\n`), "package.json": "{" }, options: NODENEXT }))
    expect(read).toBe("refused")
    expect(codes).toContain("TSL-E244")
  })
  it("code that is built: whoever reads the export has an entry with the place and the export, and nobody else has", async () => {
    const { dir, value } = inNode(BUILT)
    expect(value()).toBe("8")
    const { read, entries } = await judged(dir)
    expect(read).toBe("extracted")
    expect(entries.map(({ id }) => id).sort()).toEqual(["a:unwritten.b.1", "a:unwritten.read.1", "a:unwritten.x.1"])
    for (const { note } of entries) expect(note).toMatch(/ is or reads (b \(b\.ts\), |read \(m\.ts\), |b \(b\.ts\), read \(m\.ts\), )?x \(r\.ts\), and the program may build code out of a text at w\.ts:2:5, and such code can find the object\. No code is assumed to write/)
  })
  it("the entry names the place", async () => {
    const { entries } = await judged(project(GIVEN[0]!))
    // A reader comes to it through what it reads, as to any other entry of a constant.
    expect(entries.map(({ id }) => id)).toEqual(["a:unwritten.x.1"])
  })
  it.each([
    ["under another name", `const a: number = 5\nexport { a as x }\n`, `import { x } from "./r.ts"\nexport const b = (): number => x + 1\n`],
    ["as the default", `const a: number = 5\nexport default a\n`, `import x from "./r.ts"\nexport const b = (): number => x + 1\n`],
    ["by export =", `const a: number = 5\nexport = a\n`, `import x = require("./r.ts")\nexport const b = (): number => x + 1\n`],
  ])("an export %s has the entry at its declaration", async (_, r, b) => {
    const { entries } = await judged(project({ name: "", files: other(`new Function("return 1")()\nexport {}\n`, { "r.ts": r, "b.ts": `import "./w.ts"\n${b}` }) }))
    expect(entries.map(({ id }) => id)).toContain("a:unwritten.a.1")
  })
  it("the entry names the exports of the objects that are given away, and no other one", async () => {
    const files = other(`${NS}import { keep } from "pkg"\nkeep(r)\n`, { ...PACKAGE, "c.ts": `export const q: number = 5\n`, "r.ts": `import { q } from "./c.ts"\nexport const x: number = q\n` })
    const { entries } = await judged(project({ name: "", files }))
    expect(entries.map(({ note }) => / is or reads (.*?), and the object/.exec(note)?.[1])).toEqual(["x (r.ts)"])
  })
  it.each(named([REFUSED[2]!, REFUSED[5]!, REFUSED[12]!, ...["exports.x = 7", "children of module"].map((wanted) => REFUSED.find(({ name }) => name === wanted)!)]))("%s: a panic of the checker at any question refuses", async (_, row) => {
    const dir = project(row)
    const tsconfig = join(dir, "tsconfig.json")
    const { outcomes } = await extractProgram(tsconfig, { repoRoot: dir })
    const extracted = outcomes.map(({ decl, span }) => ({ decl, status: "extracted" as const, ...(span === undefined ? {} : { span }) }))
    withProject({ repoRoot: dir, tsconfig }, ({ adapter, program, sourceFiles }) => {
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
        const { refusals } = moduleInitRefusals({ adapter: faulty, program, sourceFiles, repoRoot: dir, lowered: new Set([...Object.keys(row.files), "m.ts"]), absent: new Set(), outcomes: extracted }, new Set(outcomes.map(({ decl }) => decl)))
        return calls <= at ? undefined : refusals.some(({ decl }) => decl === "v:m.ts#read")
      }
      for (const method of ["symbolAt", "declarationsOf", "canonicalSymbol", "typeOfSymbol", "properties", "typesAt", "typeSymbol"]) {
        const seen: (boolean | undefined)[] = []
        while (seen.at(-1) !== undefined || seen.length === 0) seen.push(refused(method, seen.length))
        expect(seen.indexOf(false), method).toBe(-1)
      }
    })
  })
})

describe("an `eval` of a text in the source hands out what it reads (T-P6-609)", () => {
  const given = (text: string): Row => ({ name: "", files: held("const m = new Map<number, number>([[1, 1]])\nconst nullish = m", `const put = (o: any): void => { o?.set?.(2, 2) }\nput(eval(${JSON.stringify(text)}))`, "m.size") })
  const HARMLESS = ["1", "1 + 2 * 3", "'m' + \"m\"", "typeof true", "void 0", "null", "false", "-1.5e3", "0x1f"].map((text) => [text, given(text)] as const)
  const CAST: Row = { name: "", files: held("const m = new Map<number, number>([[1, 1]])", 'void (eval as any)("1")', "m.size") }
  const inNode = runsOf([...READ_BY_EVAL, ...HARMLESS.map(([, row]) => row), CAST])
  it.each(named(READ_BY_EVAL))("%s: Node gives another value, and read is refused", async (_, row) => {
    const { dir, value } = inNode(row)
    expect(value()).toBe(row.value ?? "8")
    const { read, codes } = await judged(dir)
    expect(read).toBe("refused")
    expect(codes).toContain("TSL-E244")
  })
  it.each(["m", "[m][0]", "true && m", "'' || m", "'a' && m || 'b'", "`${m.set(2, 2)}`", "\\u006d", "/'/ && m || /'/", "0,m", "this", "require", "$", "\u00e9", "undefined", "{}", "1;m", "void 0\n,m", "-m", "1 /m/ 1", "nullish", "'\\'' && m || '\\''", "`'` && m || `'`", "1['constructor']"])("%s can", async (text) => {
    const { read, codes } = await judged(project(given(text)))
    expect(read).toBe("refused")
    expect(codes).toContain("TSL-E244")
  })
  it.each(HARMLESS)("%s cannot", async (_, row) => {
    const { dir, value } = inNode(row)
    expect(value()).toBe("1")
    expect((await judged(dir)).read).toBe("extracted")
  })
  it("under a cast of `eval`, a text that hands out nothing is refused all the same", async () => {
    const { dir, value } = inNode(CAST)
    expect(value()).toBe("1")
    expect((await judged(dir)).read).toBe("refused")
  })
})
