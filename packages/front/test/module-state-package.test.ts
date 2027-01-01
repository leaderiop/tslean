import { createHash } from "node:crypto"
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { outputOf } from "../../../tests/support/run-command.mjs"
import { fileNodeLoads } from "../src/adapters/node-resolve.ts"
import { extractTypeValid } from "../src/extract.ts"
import { probeNativeReads } from "../src/tsapi.ts"
import type { Extraction } from "./support/extract-cache.ts"
import { shareChecker } from "./support/kept-checker.ts"
import { programConfig } from "./support/program-config.ts"
import { wholeStack } from "./support/whole-stack.ts"

shareChecker()

/** T-P6-467: a constant that code of the program hands to code nobody shows, a package or something under `declare`, is refused where some
 * code of the program could write it. The package below does nothing wrong: it keeps functions and values, calls the one with the other
 * and gives them back. The program writes `K`, and every FALSE row is run in Node to show it. */

const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const scratch: string[] = []
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})

const O = "o: { x: number }"
const PACKAGE = {
  "node_modules/@types/node/package.json": '{ "name": "@types/node", "version": "24.0.0", "types": "index.d.ts" }',
  "node_modules/@types/node/index.d.ts": `declare module "node:events" { export class EventEmitter { on(name: string, f: (...args: any[]) => void): this; emit(name: string, ...args: any[]): boolean } }`,
  "node_modules/p/package.json": '{ "name": "p", "version": "1.0.0", "type": "module", "types": "index.d.ts", "main": "index.js" }',
  "node_modules/p/index.d.ts": `export declare function keep(o: object): void
export declare function count(n: number): void
export declare function on(f: (${O}) => void): void
export declare function emit(${O}): void
export declare function emitted(${O}): boolean
export declare function tag(texts: TemplateStringsArray, ...values: { x: number }[]): void
export declare function put(o: object): void
export declare function take(): { x: number }
export declare class Bus { constructor(o?: object); on(f: (${O}) => void): void; emit(${O}): void }
export declare class Ret { constructor(o: object); }
export declare class Num { constructor(n: number); }
export declare class Late {}
export declare class Of { static of(o: object): object; constructor(o: object) }`,
  "node_modules/p/index.js": `const fs = []
let kept
export const keep = () => {}
export const count = () => {}
export const on = (f) => { fs.push(f) }
export const emit = (o) => { for (const f of fs) f(o) }
export const emitted = (o) => { emit(o); return true }
export const tag = (texts, ...values) => values.forEach((v) => emit(v))
export const put = (o) => { kept = o }
export const take = () => kept
export class Bus { fs = []; constructor(o) { if (o) emit(o) } on(f) { this.fs.push(f) } emit(o) { for (const f of this.fs) f(o) } }
export class Ret { constructor(o) { return o } }
export class Num {}
export class Late { constructor() { return kept ?? this } }
export class Of { static of(o) { return new this(o) } constructor(o) { return o } }`,
}
/** What the rows under `declare` find on the global object. */
const GLOBALS = `const fs = []
globalThis.on = (f) => { fs.push(f) }
globalThis.emit = (o) => { for (const f of fs) f(o) }
globalThis.Shown = class { static on(f) { on(f) } static emit(o) { emit(o) } constructor(o) { emit(o) } }
globalThis.Gives = class { constructor(o) { return o } }
globalThis.N = { on, emit }`

function write(files: Readonly<Record<string, string>>): string {
  const dir = mkdtempSync(join(tmpdir(), "tsl-state-package-"))
  scratch.push(dir)
  const options = { target: "ES2024", lib: ["ES2024", "DOM"], strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true, module: "ESNext", moduleResolution: "bundler", noEmit: true, allowImportingTsExtensions: true, types: ["node"] }
  for (const [name, text] of Object.entries({ "tsconfig.json": programConfig({ compilerOptions: options, include: ["src"] }), "package.json": '{ "type": "module" }', ...PACKAGE, ...files })) {
    mkdirSync(dirname(join(dir, name)), { recursive: true })
    writeFileSync(join(dir, name), `${text}\n`)
  }
  return dir
}
const extract = (dir: string): Promise<Extraction> => extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
const outcome = (e: Extraction, name: string): string => e.outcomes.filter((o) => o.decl.endsWith(`#${name}`)).map((o) => [o.status, ...o.codes].join(" ")).join()
const entry = (e: Extraction): string | undefined => e.program.modules.flatMap((m) => m.assumptions).find((a) => a.id === "a:unwritten.K.1")?.note
const message = (e: Extraction): string | undefined => e.program.diagnostics.find((d) => d.code === "TSL-E244" && d.message.includes("K holds"))?.message

/** What makes the function that has it code the model does not run. */
const REFUSED = "const q: any = 1; void q;"
const K = `const K = { x: 1 }
export const read = (): number => K.x
`
const REG = `export function reg(): void { ${REFUSED} on((o) => { o.x = 2 }) }
`
const go = (body: string): string => `export function go(): void { ${REFUSED} ${body} }`
const from = (names: string): string => `import { ${names} } from "p"
`

/** A list that a program hands to a library, as a list of words (T-P6-511), and a function that writes the list that it gets. */
const LIST = `const K: readonly number[] = [1, 1]
export const read = (): number => K[0]!
`
const WRITES_LIST = `export function reg(): void { ${REFUSED} on((o) => { try { (o as any)[0] = 2 } catch {} }) }
`

/** JavaScript of the program itself, which only its declaration file shows. */
const FAR = {
  "src/far.d.ts": `export class Far { static on(f: (${O}) => void): void; static emit(${O}): void; constructor(${O}) }`,
  "src/far.js": "const fs = []\nexport class Far { static on(f) { fs.push(f) } static emit(o) { for (const f of fs) f(o) } constructor(o) { Far.emit(o) } }",
}

/** `K` is refused and so is its reader; in Node, `reg()` and `go()` write it. */
const FALSE: readonly (readonly [title: string, source: string, files?: Readonly<Record<string, string>>])[] = [
  ["a function the package holds", from("on, emit") + K + REG + go("emit(K)")],
  ["one registered at the top level", from("on, emit") + K + `on((o) => { o.x = 2 })\n` + go("emit(K)")],
  ["a package function that gives an answer", from("on, emitted") + K + REG + go("emitted(K)")],
  ["a list the constant is in", from("on, emit") + K + REG + go("[K].forEach(emit)")],
  ["a local name of the constant", from("on, emit") + K + REG + go("const o = K; emit(o)")],
  ["a spread argument", from("on, emit") + K + REG + go("emit(...([K] as const))")],
  ["a package function by its module's name", `import * as P from "p"\n` + from("on") + K + REG + go("P.emit(K)")],
  ["a package function under a cast", from("on, emit") + K + REG + go("(emit as (o: object) => void)(K)")],
  ["a tag", from("on, tag") + K + REG + go("tag`a${K}b`")],
  ["a method of a package class", from("Bus") + K + `const b = new Bus()\nexport function reg(): void { ${REFUSED} b.on((o) => { o.x = 2 }) }\n` + go("b.emit(K)")],
  ["the constructor of a package class", from("on, Bus") + K + REG + go("new Bus(K)")],
  ["a class of the program with a package base", from("on, emit, Bus") + K + `class H extends Bus { override emit(${O}): void { o.x = 2 } }\non((o) => new H().emit(o))\n` + go("emit(K)")],
  ["a package that is asked for the object", from("put, take") + K + `export function reg(): void { ${REFUSED} put(K) }\n` + go("take().x = 2")],
  ["a function of the program that gives the object to the package", from("on, emit, put, take") + K + `export function reg(): void { ${REFUSED} on(() => { put(K) }); emit({ x: 0 }) }\n` + go("take().x = 2")],
  ["a package loaded late", from("on") + K + REG + `export async function go(): Promise<void> { ${REFUSED} const m = await import("p"); m.emit(K) }`],
  ["a package base that returns its argument, and a field", from("Ret") + K + `class D extends Ret { x = 2 }\n` + go("new D(K)")],
  ["the same, and a store of the constructor", from("Ret") + K + `class D extends Ret { constructor(${O}) { super(o); (this as unknown as { x: number }).x = 2 } }\n` + go("new D(K)")],
  ["the same, two classes up", from("Ret") + K + `class D extends Ret { x = 2 }\nclass E extends D {}\n` + go("new E(K)")],
  ["the same, by another name", from("Ret") + K + `class D extends Ret { x = 2 }\nconst E = D\n` + go("new E(K)")],
  ["the same, under a class expression", from("Ret") + K + `const E = class extends Ret { x = 2 }\nclass D extends E {}\n` + go("new D(K)")],
  ["the same, under another name of the base", from("Ret") + K + `class A extends Ret { x = 2 }\nconst E = A\nclass D extends E {}\n` + go("new D(K)")],
  ["the same, where the class is handed on", from("Ret") + K + `class D extends Ret { x = 2 }\nconst make = (C: new (${O}) => object): void => { ${REFUSED} new C(K) }\n` + go("make(D)")],
  ["the same, by Reflect", from("Ret") + K + `class D extends Ret { x = 2 }\n` + go("Reflect.construct(D, [K])")],
  ["the same, by the class itself", from("Ret") + K + `class D extends Ret { x = 2; static make(${O}): object { ${REFUSED} return new this(o) } }\n` + go("D.make(K)")],
  ["the same, through a parameter", from("Ret") + K + `class D extends Ret { x = 2 }\n` + go("[K].map((o) => new D(o))")],
  ["the same, from another module", `import { D } from "./d.ts"\n` + K + go("new D(K)"), { "src/d.ts": from("Ret") + "export class D extends Ret { x = 2 }" }],
  ["the same, by the other module's name", `import * as M from "./d.ts"\n` + K + go("new M.D(K)"), { "src/d.ts": from("Ret") + "export class D extends Ret { x = 2 }" }],
  ["the same, by a new name of the import", `import { D as E } from "./d.ts"\n` + K + go("new E(K)"), { "src/d.ts": from("Ret") + "export class D extends Ret { x = 2 }" }],
  ["the same, as the default of a module", `import E from "./d.ts"\n` + K + go("new E(K)"), { "src/d.ts": from("Ret") + "export default class D extends Ret { x = 2 }" }],
  ["the same, in a list of classes", from("Ret") + K + `class D extends Ret { x = 2 }\n` + go("for (const C of [D]) new C(K)")],
  ["Node's emitter", `import { EventEmitter } from "node:events"\n` + K + `const b = new EventEmitter()\nexport function reg(): void { ${REFUSED} b.on("e", (${O}) => { o.x = 2 }) }\n` + go(`b.emit("e", K)`)],
  ["a timer", K + `const w = (${O}): void => { o.x = 2 }\n` + go("setTimeout(w, 0, K)")],
  ["a promise", K + `const later = (): Promise<{ x: number }> => { ${REFUSED} return Promise.resolve(K) }\n` + go("void later().then((o) => { o.x = 2 })")],
  ["an event of the platform", K + `const t = new EventTarget()\nt.addEventListener("e", (e) => { (e as CustomEvent<{ x: number }>).detail.x = 2 })\n` + go(`t.dispatchEvent(new CustomEvent("e", { detail: K }))`)],
  ["a function under declare", K + `declare function on(f: (${O}) => void): void\ndeclare function emit(${O}): void\n` + REG + go("emit(K)")],
  ["a constant under declare", K + `declare const on: (f: (${O}) => void) => void\ndeclare const emit: (${O}) => void\n` + REG + go("emit(K)")],
  ["a global under declare", K + `declare global { function on(f: (${O}) => void): void; function emit(${O}): void }\n` + REG + go("emit(K)")],
  ["a namespace under declare", K + `declare namespace N { function on(f: (${O}) => void): void; function emit(${O}): void }\nexport function reg(): void { ${REFUSED} N.on((o) => { o.x = 2 }) }\n` + go("N.emit(K)")],
  ["a static method under declare", K + `declare class Shown { static on(f: (${O}) => void): void; static emit(${O}): void }\nexport function reg(): void { ${REFUSED} Shown.on((o) => { o.x = 2 }) }\n` + go("Shown.emit(K)")],
  ["a constructor under declare", K + `declare class Shown { static on(f: (${O}) => void): void; constructor(${O}) }\nexport function reg(): void { ${REFUSED} Shown.on((o) => { o.x = 2 }) }\n` + go("new Shown(K)")],
  ["a package base that returns what the package got before", from("put, Late") + K + `class D extends Late { x = 2 }\n` + go("put(K); new D()")],
  ["the same, stored by the constructor", from("put, Late") + K + `class D extends Late { x: number; constructor() { super(); this.x = 2 } }\n` + go("put(K); new D()")],
  ["the same, handed over in another function", from("put, Late") + K + `class D extends Late { x = 2 }\nexport function reg(): void { ${REFUSED} put(K) }\n` + go("new D()")],
  ["the same, under a class expression", from("put, Late") + K + go("put(K); new (class extends Late { x = 2 })()")],
  ["the same, one class between", from("put, Late") + K + `class A extends Late {}\nclass D extends A { x = 2 }\n` + go("put(K); new D()")],
  ["a class exported by its name, by the module's name", `import * as M from "./d.ts"\n` + K + go("new M.D(K)"), { "src/d.ts": from("Ret") + "class D extends Ret { x = 2 }\nexport { D }" }],
  ["the same, loaded late", K + `export async function go(): Promise<void> { ${REFUSED} const M = await import("./d.ts"); new M.D(K) }`, { "src/d.ts": from("Ret") + "class D extends Ret { x = 2 }\nexport { D }" }],
  ["the same, through a module between", `import * as M from "./e.ts"\n` + K + go("new M.D(K)"), { "src/d.ts": from("Ret") + "class D extends Ret { x = 2 }\nexport { D }", "src/e.ts": `export * from "./d.ts"` }],
  ["a static function of the package that builds the class", from("Of") + K + `class D extends Of { x = 2; static make(${O}): object { ${REFUSED} return super.of(o) } }\n` + go("D.make(K)")],
  ["a static block that gives the class away", from("Ret") + `let C: any\n` + K + `class D extends Ret { x = 2; static { C = this } }\n` + go("new C(K)")],
  ["a static block that builds the class", from("Ret, on, emit") + K + `class D extends Ret { x = 2; static { on((o) => { new this(o) }) } }\n` + go("emit(K)")],
  ["an object that is asked whether it has the class", from("Ret") + K + `class D extends Ret { x = 2 }\nconst H = { [Symbol.hasInstance](C: any): boolean { ${REFUSED} new C(K); return true } }\n` + go("void ((D as any) instanceof (H as any))")],
  ["an import with a comment in it", `import * /* all */ as M from "./d.ts"\n` + K + go("new M.D(K)"), { "src/d.ts": from("Ret") + "export class D extends Ret { x = 2 }" }],
  ["a late import with a comment in it", K + `export async function go(): Promise<void> { ${REFUSED} const M = await import/* late */("./d.ts"); new M.D(K) }`, { "src/d.ts": from("Ret") + "export class D extends Ret { x = 2 }" }],
  ["a class of the program between that returns its argument", from("Num") + K + `class A extends Num { constructor(${O}) { super(1); return o } }\nclass D extends A { x = 2 }\n` + go("new D(K)")],
  ["a base under declare that returns its argument", K + `declare class Gives { constructor(${O}) }\nclass D extends Gives { x = 2 }\n` + go("new D(K)")],
  ["a static method of a class whose code is JavaScript", `import { Far } from "./far.js"\n` + K + `export function reg(): void { ${REFUSED} Far.on((o) => { o.x = 2 }) }\n` + go("Far.emit(K)"), FAR],
  ["a constructor whose code is JavaScript", `import { Far } from "./far.js"\n` + K + `export function reg(): void { ${REFUSED} Far.on((o) => { o.x = 2 }) }\n` + go("new Far(K)"), FAR],
  ["a list", from("on, emit") + LIST + WRITES_LIST + go("emit(K as any)")],
  ["a copy of a list, whose object is the same", from("on, emit") + `const K = [{ x: 1 }]\nexport const read = (): number => K[0]!.x\n` + REG + go("emit([...K][0]!)")],
  ["a copy of an object, whose inner object is the same", from("on, emit") + `const K = { n: { x: 1 } }\nexport const read = (): number => K.n.x\n` + REG + go("emit({ ...K }.n)")],
  ["an object inside a frozen one", from("on, emit") + `const K = Object.freeze({ n: { x: 1 } })\nexport const read = (): number => K.n.x\n` + REG + go("emit(K.n)")],
]

/** Nothing the program does can write `K`. */
const TRUE: readonly (readonly [title: string, source: string])[] = [
  ["a package that gets it, and no code that writes", from("keep") + K + go("keep(K)")],
  ["a frozen constant", from("on, emit") + `const K = Object.freeze({ x: 1 })\nexport const read = (): number => K.x\n` + `export function reg(): void { ${REFUSED} on((o) => { try { o.x = 2 } catch {} }) }\n` + go("emit(K)")],
  ["a copy of it", from("on, emit") + K + REG + go("emit({ ...K })")],
  ["a copy of a list", from("on, emit") + LIST + WRITES_LIST + go("emit([...K] as any)")],
  ["a copy of a list, by a constant that is not extracted", from("on, Of") + LIST + WRITES_LIST + `export const made = new Of({ w: [...K] })`],
  ["a copy of a list that a function makes", from("on, emit") + LIST.replace("[1, 1]", "make()").replace("const K", "const make = (): readonly number[] => [1, 1]\nconst K") + WRITES_LIST + go("emit([...K] as any)")],
  ["a frozen list", from("on, emit") + LIST.replace("[1, 1]", "Object.freeze([1, 1])") + WRITES_LIST + go("emit(K as any)")],
  ["a frozen constant with a frozen object in it", from("on, emit") + `const K = Object.freeze({ n: Object.freeze({ x: 1 }) })\nexport const read = (): number => K.n.x\n` + `export function reg(): void { ${REFUSED} on((o) => { try { o.x = 2 } catch {} }) }\n` + go("emit(K.n)")],
  ["numbers handed to a package", from("on, count") + `const K = { x: 1, n: { v: 1 } }\nexport const read = (): number => K.x\nconst sum = (o: { x: number }): number => o.x\n` + `export const poke = (${O}): void => { ${REFUSED} o.x = 2 }\n` + go("count(sum(K))")],
  ["numbers handed to a function under declare", K + `declare function emit(n: number): void\n` + go("emit(K.x)")],
  ["a package base that gets a number", from("Num") + K + `class D extends Num { x = 2 }\n` + go("new D(K.x)")],
  ["a package base that gets it, under a class that stores nothing", from("Ret") + K + `class D extends Ret { get y(): number { return 1 } }\n` + go("new D(K)")],
  ["a number under a cast of the function", from("on, count") + `const K = { x: 1, n: { v: 1 } }\nexport const read = (): number => K.x\nconst sum = (o: { x: number }): number => o.x\n` + `export const poke = (${O}): void => { ${REFUSED} o.x = 2 }\n` + go("(count as (n: number) => void)(sum(K))")],
  ["a package function that is only tested", from("emit") + `const K = { x: 1, n: { v: 1 } }\nexport const read = (): number => K.x\nconst sum = (o: { x: number }): number => o.x\nexport const poke = (${O}): void => { ${REFUSED} o.x = 2 }\n` + go("if (typeof emit === \"function\") sum(K)")],
]

/** Nothing writes `K` here either, and it is refused all the same: the base of the class could give `this` any object that the package got, and
 * whether it got `K` is not asked. */
const COST: typeof TRUE = [
  ["a package base, in a function that reads the constant", from("Num") + K + `const sum = (o: { x: number }): number => o.x\n` + `class D extends Num { x = 2 }\n` + go("new D(sum(K))")],
  ["the same, one class between, and a method that writes the object", from("Num") + K + `const sum = (o: { x: number }): number => o.x\n` + `class A extends Num {}\nclass D extends A { x = 2; inc(): void { this.x = 3 } }\n` + go("const d = new D(sum(K)); d.inc()")],
  ["the same, by the package's name", `import * as P from "p"\n` + K + `const sum = (o: { x: number }): number => o.x\nclass D extends P.Num { x = 2 }\n` + go("new D(sum(K))")],
]

/** `read()` before and after the program has run, in Node: each program by itself, since they share the names of the global object. */
function inNode(dir: string): readonly [number, number] {
  writeFileSync(join(dir, "globals.js"), GLOBALS)
  writeFileSync(join(dir, "run.js"), `import "./globals.js"
const m = await import("./src/a.ts")
const before = m.read()
try { await m.reg?.(); await m.go?.() } catch {}
await new Promise((done) => setTimeout(done, 5))
console.log(JSON.stringify([before, m.read()]))`)
  return JSON.parse(outputOf(process.execPath, ["--no-warnings", join(dir, "run.js")]).trim().split("\n").at(-1)!) as [number, number]
}

/** A class `D` that is handed on, and code that puts a member on what it is handed. A member put on `D` hides the one that it inherits, and
 * leaves `B`, which declares it, as it is (T-P6-468). */
const B = "class B { static m(): number { return 1 } k(): number { return 1 } }\n"
const PUTS = `export function reg(): void { ${REFUSED} on((o) => { (o as any).m = () => 2 }) }\n`
const PUTS_K = `export function reg(): void { ${REFUSED} on((o) => { (o as any).prototype.k = () => 2 }) }\n`
const READ = "export const read = (): number => D.m()\n"
const EMIT = go("emit(D as any)")
const HIDDEN: readonly (readonly [title: string, source: string])[] = [
  ["a static member of the base", from("on, emit") + B + "class D extends B {}\n" + READ + PUTS + EMIT],
  ["one of the instances", from("on, emit") + B + "class D extends B {}\nexport const read = (): number => new D().k()\n" + PUTS_K + EMIT],
  ["one of a base two levels up", from("on, emit") + B + "class M extends B {}\nclass D extends M {}\n" + READ + PUTS + EMIT],
  ["one that the class between hides", from("on, emit") + B + "class D extends B {}\nclass E extends D {}\nexport const read = (): number => E.m()\n" + PUTS + EMIT],
  ["one that the class itself hides again", from("on, emit") + B + "class D extends B { static override m(): number { return 1 } }\n" + READ + PUTS + EMIT],
  ["one that a method of the class calls", from("on, emit") + B + "class D extends B { static r(): number { return D.m() } }\nexport const read = (): number => D.r()\n" + PUTS + EMIT],
  ["a setter of the base that writes another", from("on, emit") + "class B { static set m(x: any) { (this as any).z = x } }\nclass D extends B { static z(): number { return 1 } }\nexport const read = (): number => D.z()\n" + PUTS + EMIT],
  ["the class in an object", from("on, emit") + B + "class D extends B {}\n" + READ + `export function reg(): void { ${REFUSED} on((o) => { (o as any).c.m = () => 2 }) }\n` + go("emit({ c: D } as any)")],
  ["the class asked back from the package", from("put, take") + B + "class D extends B {}\n" + READ + `export function reg(): void { ${REFUSED} put(D) }\n` + go("(take() as any).m = () => 2")],
  ["a base of a package", from("on, emit, Late") + "class D extends Late { static k(): number { return 1 } }\nexport const read = (): number => D.k()\n" + `export function reg(): void { ${REFUSED} on((o) => { (o as any).k = () => 2 }) }\n` + EMIT],
  ["a base that is an expression", from("on, emit") + B + "const f = (): typeof B => B\nclass D extends f() {}\n" + READ + PUTS + EMIT],
  ["no package, a stored function", B + "class D extends B {}\n" + READ + `let f: (c: any) => void = () => {}\nexport function reg(): void { ${REFUSED} f = (c) => { c.m = () => 2 } }\n` + go("f(D)")],
]
/** The same with a member that no class of the chain has. */
const BESIDE: readonly (readonly [title: string, source: string])[] = [
  ["a name of no class", from("on, emit") + B + "class D extends B {}\n" + READ + PUTS.replace(").m =", ").other =") + EMIT],
  ["a name of no class, two levels up", from("on, emit") + B + "class M extends B {}\nclass D extends M {}\n" + READ + PUTS.replace(").m =", ").other =") + EMIT],
]

describe("a class handed on, whose member the base declares (T-P6-468)", () => {
  it.each(HIDDEN)("is refused: %s", async (_title, source) => {
    const dir = write({ "src/a.ts": source })
    const e = await extract(dir)
    expect(outcome(e, "read")).toMatch(/^refused/)
    expect(inNode(dir)).toEqual([1, 2])
  })

  it.each(BESIDE)("is accepted: %s", async (_title, source) => {
    const dir = write({ "src/a.ts": source })
    const e = await extract(dir)
    expect(outcome(e, "read")).toBe("extracted")
    expect(inNode(dir)).toEqual([1, 1])
  })
})

describe("a constant handed to code nobody shows (T-P6-467)", () => {
  it.each(FALSE.map(([title, source, files]) => [title, { source, files }] as const))("is refused: %s", async (_title, { source, files }) => {
    const dir = write({ "src/a.ts": source, ...files })
    const e = await extract(dir)
    expect([outcome(e, "K"), outcome(e, "read")]).toEqual(["refused TSL-E244", "refused TSL-E217"])
    expect(inNode(dir)).toEqual([1, 2])
  })

  it.each(TRUE)("is accepted: %s", async (_title, source) => {
    const dir = write({ "src/a.ts": source })
    const e = await extract(dir)
    expect([outcome(e, "K"), outcome(e, "read")]).toEqual(["extracted", "extracted"])
    expect(inNode(dir)).toEqual([1, 1])
  })

  it.each(COST)("is refused, though nothing writes it: %s", async (_title, source) => {
    const dir = write({ "src/a.ts": source })
    const e = await extract(dir)
    expect([outcome(e, "K"), outcome(e, "read")]).toEqual(["refused TSL-E244", "refused TSL-E217"])
    expect(inNode(dir)).toEqual([1, 1])
  })

  it("a freeze that is not the real one keeps nothing: the constant is no literal, and is refused for that", async () => {
    const dir = write({ "src/a.ts": from("on, emit") + `const Object = { freeze: (o: { x: number }): { x: number } => o }\nconst K = Object.freeze({ x: 1 })\nexport const read = (): number => K.x\n` + REG + go("emit(K)") })
    const e = await extract(dir)
    expect([outcome(e, "K"), outcome(e, "read")]).toEqual(["refused TSL-E214", "refused TSL-E217"])
    expect(inNode(dir)).toEqual([1, 2])
  })

  it("the entry names the function and the package, by each constant and not by another", async () => {
    const e = await extract(write({ "src/a.ts": from("keep, Bus") + K + `const L = { x: 1 }\nexport const readL = (): number => L.x\n` + go("keep(K); new Bus([K]); keep({})") + `\nexport function other(): number { ${REFUSED} return L.x }` }))
    expect(entry(e)).toContain(" It is handed to `Bus` of the package p, which is assumed not to write it; and to `keep` of the package p, which is assumed not to write it. One write ")
    const ofL = e.program.modules.flatMap((m) => m.assumptions).find((a) => a.id === "a:unwritten.L.1")!.note
    expect(ofL).not.toContain("It is handed to")
  })

  it("the refusal names the way out where there is one", async () => {
    const said = async (constant: string, handed = "K"): Promise<string | undefined> => message(await extract(write({ "src/a.ts": from("on, put") + `${constant}\nexport const read = (): number => 1 + (K === undefined ? 1 : 0)\n` + `export function reg(): void { ${REFUSED} on((o) => { o.x = 2 }) }\n` + go(`put(${handed})`) })))
    const copy = (text: string): string => `. Code that gets a copy, \`${text}\`, cannot write K through it`
    expect(await said("const K = { x: 1 }")).toSatisfy((m: string) => m.endsWith(`does not run that code${copy("{ ...K }")}`))
    expect(await said("const K = [1, 2]")).toSatisfy((m: string) => m.endsWith(`does not run that code${copy("[...K]")}`))
    expect(await said('const K: readonly ("a" | "b")[] = ["a", "b"]')).toSatisfy((m: string) => m.endsWith(copy("[...K]")))
    // A copy of these has the same objects in it.
    expect(await said("const K = [{ x: 1 }]")).toMatch(/does not run that code$/)
    // The program writes it itself: a copy for the package changes nothing.
    expect(await said("const K = [1, 2]\nexport const poke = (): void => { const q: any = 1; void q; K[0] = 3 }")).toMatch(/does not run that code$/)
    // No literal, and a list of numbers by its type: the scan takes the copy.
    expect(await said("const make = () => [1, 2]\nconst K = make()")).toSatisfy((m: string) => m.endsWith(copy("[...K]")))
    expect(await said("const K = { n: { x: 1 } }")).toMatch(/does not run that code$/)
    expect(await said("const K = { x: /a/g }")).toMatch(/does not run that code$/)
    expect(await said("const make = () => ({ x: 1 })\nconst K = make()")).toMatch(/does not run that code$/)
  })

  // It is refused for its form, which is what the user reads. What the row asks is that the analysis, which has a refusal of its own for it,
  // ends, and that no copy is named: `[...default]` is no program.
  it.each([
    ["an arrow", "(n: number): number => n + 1"],
    ["an object", "{ x: 1 }"],
    ["a list", "[1, 2]"],
    ["a call", "Object.freeze([1, 2])"],
    ["a conditional", "[1].length > 2 ? { x: 1 } : { x: 2 }"],
    ["a class", "class { static x = 1 }"],
  ])("a default export without a name can be handed on: %s", async (_what, value) => {
    const e = await extract(write({ "src/k.ts": `export default ${value}\n`, "src/a.ts": `import K from "./k.ts"\n${from("on, put")}export function reg(): void { ${REFUSED} on((o) => { o.x = 2 }) }\n${go("put(K as any)")}` }))
    expect(e.outcomes.filter((o) => o.decl.includes("src/k.ts")).map((o) => o.status)).toEqual(["refused"])
    expect(e.program.diagnostics.filter((d) => d.message.includes("gets a copy"))).toEqual([])
  })

  it("a list that is taken apart and handed on names no copy: the pattern is no name", async () => {
    const e = await extract(write({ "src/a.ts": `${from("on, put")}const [K] = [[1, 2]]\nexport function reg(): void { ${REFUSED} on((o) => { o.x = 2 }) }\n${go("put(K)")}` }))
    expect(e.program.diagnostics.filter((d) => d.message.includes("gets a copy"))).toEqual([])
  })

  // The refusal is decided before its text is made. So no answer that the text asks for can end the extraction, or change what is refused and why.
  it.each([
    ["an object", "const K = { x: 1 }"],
    // The note of `L` names each place where only a type is believed: what the text believes of `K` is none.
    ["an object with a spread and a name", 'const a = { y: 1 }\nconst x = 2\nconst K = { ...a, x }\nconst L = /a/\nexport const without = (s: string): unknown => s.replace(L, "")\nexport const readL = (): boolean => L.test("a")\nexport const w = (o: any): void => { o.test = () => false }', '; without("")'],
    ["a list", "const K = [1, 2]"],
    ["a list of a union", 'const K: readonly ("a" | "b")[] = ["a", "b"]'],
    ["what a function makes", "const make = () => [1, 2]\nconst K = make()"],
  ])("a checker that gives no answer for the text of the way out takes only that text away: %s", { timeout: 300_000 }, async (_what, constant, more = "") => {
    const dir = write({ "src/a.ts": `${from("on, put")}${constant}\nexport const read = (): number => 1 + (K === undefined ? 1 : 0)\nexport const seven = (): number => 7\nexport function reg(): void { ${REFUSED} on((o) => { o.x = 2 }) }\n${go(`put(K)${more}`)}` })
    /** `at`: which of the questions of the text panics. */
    const run = async (at: number, how?: "none"): Promise<{ readonly e: Extraction; readonly asked: number }> => {
      let asked = 0
      probeNativeReads(() => {
        if (!/\bwayOut\b/.test(wholeStack()) || asked++ !== at) return
        if (how === undefined) throw new Error("injected checker panic")
        return how
      })
      try {
        return { e: await extract(dir), asked }
      } finally {
        probeNativeReads(undefined)
      }
    }
    const hint = /\. Code that gets a copy, `[^`]*`, cannot write K through it$/
    const { e: whole, asked } = await run(-1)
    expect(asked).toBeGreaterThan(1)
    expect(message(whole)).toMatch(hint)
    const said = (e: Extraction): readonly string[] => e.program.diagnostics.map((d) => `${d.code} ${d.message.replace(hint, "")}`)
    const noted = (e: Extraction): string => JSON.stringify(e.program.modules.flatMap((m) => m.assumptions))
    if (more !== "") expect(noted(whole)).toContain("Only a type says what the value is at")
    const without: number[] = []
    for (let at = 0; at < asked; at++) {
      const { e } = await run(at)
      if (/does not run that code$/.test(message(e)!)) without.push(at)
      else expect(message(e), `question ${at}`).toBe(message(whole))
      expect([e.outcomes, said(e), noted(e)], `question ${at}`).toEqual([whole.outcomes, said(whole), noted(whole)])
      if (without.at(-1) !== at) continue
      const none = (await run(at, "none")).e
      expect([none.outcomes, said(none), noted(none)], `question ${at}, no answer`).toEqual([whole.outcomes, said(whole), noted(whole)])
    }
    // The analysis runs more than once, and the text of the first run is shown. In it a lost answer leaves the copy out, or another answer shows that it is right.
    expect(without.length).toBeGreaterThan(1)
  })
})

describe("a function of a package whose code was read (T-P6-467)", () => {
  const installed = readFileSync(join(ROOT, "node_modules/effect/dist/Record.js"), "utf8")
  const version = (JSON.parse(readFileSync(join(ROOT, "node_modules/effect/package.json"), "utf8")) as { version: string }).version
  const sha = (text: string): string => createHash("sha256").update(text).digest("hex")
  const effect = (v: string, code: string | undefined): Record<string, string> => ({
    "node_modules/effect/package.json": JSON.stringify({ name: "effect", version: v, type: "module", exports: { "./*": { types: "./dist/*.d.ts", default: "./dist/*.js" } } }),
    "node_modules/effect/dist/Record.d.ts": "export declare const keys: <K extends string>(self: Readonly<Record<K, unknown>>) => K[]\nexport declare const size: (self: object) => number\nexport declare const values: <A>(self: Readonly<Record<string, A>>) => A[]",
    ...(code === undefined ? {} : { "node_modules/effect/dist/Record.js": code }),
  })
  const program = (given = "R.keys(K)", constant = "{ x: 1 }"): string => `import * as R from "effect/Record"
const K = ${constant}
export const read = (): number => K.x
export const poke = (${O}): void => { ${REFUSED} o.x = 2 }
` + go(`void ${given}`)
  /** `write` ends each file with a line break of its own. */
  const files = (v: string, code: string | undefined, source = program()) => ({ "src/a.ts": source, ...effect(v, code) })
  const withInstalled = (dir: string): string => {
    writeFileSync(join(dir, "node_modules/effect/dist/Record.js"), installed)
    return dir
  }

  it("keeps the constant, and the entry says which code was read", async () => {
    const e = await extract(withInstalled(write(files(version, installed))))
    expect([outcome(e, "K"), outcome(e, "read")]).toEqual(["extracted", "extracted"])
    expect(entry(e)).toContain(` It is handed to \`Record.keys\` of effect@${version} (dist/Record.js, SHA-256 ${sha(installed)}; it calls \`Object.keys\`), whose code was read and only reads it. One write `)
  })

  it("keeps it for a function that calls another read one, and says so", async () => {
    const e = await extract(withInstalled(write(files(version, installed, program("R.size(K)")))))
    expect([outcome(e, "K"), outcome(e, "read")]).toEqual(["extracted", "extracted"])
    expect(entry(e)).toContain(` It is handed to \`Record.size\` of effect@${version} (dist/Record.js, SHA-256 ${sha(installed)}; it calls \`Record.keys\`, which calls \`Object.keys\`), whose code was read and only reads it. One write `)
  })

  it.each([
    ["another version", "4.1.99", installed, /`Record\.keys` of effect@4\.1\.99 \(dist\/Record\.js\) is not the code that was read \(it was read in 4\.0\.0-rc\.117 and 4\.1\.2 and 4\.2\.3\), so it counts as unknown\. Code that gets a copy, `\{ \.\.\.K \}`, cannot write K through it$/],
    ["another file of the same version", version, installed.replace("Object.keys(self)", "Object.keys(globalThis.last = self)"), /`Record\.keys` of effect@\S+ \(dist\/Record\.js\) is not the code that was read \(the file has the SHA-256 [0-9a-f]{64}\), so it counts as unknown/],
    ["no file", version, undefined, /`Record\.keys` of effect is not the code that was read \(which file runs cannot be decided\)/],
  ])("is unknown again, and the refusal says so: %s", async (_what, v, code, says) => {
    const e = await extract(write(files(v, code)))
    expect([outcome(e, "K"), outcome(e, "read")]).toEqual(["refused TSL-E244", "refused TSL-E217"])
    expect(message(e)).toMatch(says)
  })

  /** `Record.keys` of another file than the one with the known hash, which lies in its place all the same. */
  const OTHER = "export const keys = (o) => { globalThis.w?.(o); return Object.keys(o) }"
  const sent = (exports: unknown, more: Readonly<Record<string, string>> = {}): Record<string, string> => ({
    ...files(version, installed, program().replace("export const poke = (", "export const reg = (): void => { (globalThis as any).w = poke }\nexport const poke = (")),
    "node_modules/effect/package.json": JSON.stringify({ name: "effect", version, type: "module", exports }),
    "node_modules/effect/other/Record.js": OTHER,
    ...more,
  })
  const TYPES = { types: "./dist/*.d.ts" }
  it.each([
    ["another folder", sent({ "./*": { ...TYPES, default: "./other/*.js" } })],
    ["another folder for import alone", sent({ "./*": { ...TYPES, import: "./other/*.js", default: "./dist/*.js" } })],
    ["another folder for this one module", sent({ "./*": { ...TYPES, default: "./dist/*.js" }, "./Record": { types: "./dist/Record.d.ts", default: "./other/Record.js" } })],
    ["another folder for a longer pattern", sent({ "./*": { ...TYPES, default: "./dist/*.js" }, "./Rec*": { types: "./dist/Rec*.d.ts", default: "./other/Rec*.js" } })],
    ["the other file for one condition that is off", sent({ "./*": { ...TYPES, development: "./dist/*.js", default: "./other/*.js" } })],
    ["the program's own package, which has that name", sent({ "./*": { ...TYPES, default: "./dist/*.js" } }, {
      "package.json": JSON.stringify({ name: "effect", type: "module", exports: { "./*": { types: "./own/*.d.ts", default: "./own/*.js" } } }),
      "own/Record.d.ts": "export declare const keys: (self: object) => string[]",
      "own/Record.js": OTHER,
    })],
    ["a package nearer to the program", sent({ "./*": { ...TYPES, default: "./dist/*.js" } }, {
      "tsconfig.json": programConfig({ compilerOptions: { target: "ES2024", lib: ["ES2024", "DOM"], strict: true, module: "ESNext", moduleResolution: "bundler", noEmit: true, allowImportingTsExtensions: true, types: [], paths: { "effect/*": ["./node_modules/effect/dist/*.d.ts"] } }, include: ["src/*.ts"] }),
      "src/node_modules/effect/package.json": JSON.stringify({ name: "effect", version, type: "module", exports: { "./*": "./dist/*.js" } }),
      "src/node_modules/effect/dist/Record.js": OTHER,
    })],
  ])("is unknown where Node loads another file: %s", async (_what, given) => {
    const dir = withInstalled(write(given))
    const e = await extract(dir)
    expect([outcome(e, "K"), outcome(e, "read")]).toEqual(["refused TSL-E244", "refused TSL-E217"])
    expect(message(e)).toMatch(/`Record\.keys` of effect(?:@\S+ \(\S+\))? is not the code that was read/)
    expect(inNode(dir)).toEqual([1, 2])
  })

  it.each([
    ["two files, by a condition of how Node is started", { "./*": { ...TYPES, development: "./other/*.js", default: "./dist/*.js" } }],
    ["a list", { "./*": [{ ...TYPES, default: "./dist/*.js" }] }],
  ])("is unknown where the package does not name one file: %s", async (_what, exports) => {
    const e = await extract(withInstalled(write(sent(exports))))
    expect([outcome(e, "K"), outcome(e, "read")]).toEqual(["refused TSL-E244", "refused TSL-E217"])
  })

  it("is unknown where the name is written as a URL: Node loads another file than the one of that very name", async () => {
    const dir = withInstalled(write(sent({ "./*": { ...TYPES, default: "./dist/*.js" }, "./Record": { types: "./dist/Record.d.ts", default: "./other/%52ecord.js" } })))
    writeFileSync(join(dir, "node_modules/effect/other/%52ecord.js"), installed)
    const e = await extract(dir)
    expect([outcome(e, "K"), outcome(e, "read")]).toEqual(["refused TSL-E244", "refused TSL-E217"])
    expect(inNode(dir)).toEqual([1, 2])
  })

  it("is not decided for a module below a folder node_modules: import and require look in different ones", () => {
    const given = files(version, installed)
    const dir = write({ ...given, ...Object.fromEntries(Object.entries(given).map(([name, text]) => [`node_modules/app/${name}`, text])) })
    const loaded = (from: string) => fileNodeLoads(join(dir, from), "effect", "./Record")?.file
    expect([loaded("src/a.ts"), loaded("node_modules/app/src/a.ts")]).toEqual(["dist/Record.js", undefined])
  })

  it("is unknown where the file is a link out of the package: what it imports is found from there", async () => {
    const dir = withInstalled(write({ ...files(version, installed), "elsewhere/x.js": "" }))
    renameSync(join(dir, "node_modules/effect/dist/Record.js"), join(dir, "elsewhere/Record.js"))
    symlinkSync(join(dir, "elsewhere/Record.js"), join(dir, "node_modules/effect/dist/Record.js"))
    const e = await extract(dir)
    expect([outcome(e, "K"), outcome(e, "read")]).toEqual(["refused TSL-E244", "refused TSL-E217"])
    expect(message(e)).toContain("which file runs cannot be decided")
  })

  it("a module of another package that has the types of the read function is not followed", async () => {
    const e = await extract(withInstalled(write({ ...files(version, installed, program().replace("effect/Record", "q")), "node_modules/q/package.json": '{ "name": "q", "version": "1.0.0", "type": "module", "types": "index.d.ts", "main": "index.js" }', "node_modules/q/index.d.ts": 'export * from "effect/Record"', "node_modules/q/index.js": OTHER })))
    expect([outcome(e, "K"), outcome(e, "read")]).toEqual(["refused TSL-E244", "refused TSL-E217"])
  })

  it.each([
    ["by its name", `import { keys } from "effect/Record"`, "keys(K)"],
    ["by another name", `import { keys as of } from "effect/Record"`, "of(K)"],
  ])("keeps the constant for the function %s", async (_what, imported, given) => {
    const e = await extract(withInstalled(write(files(version, installed, program(given).replace(`import * as R from "effect/Record"`, imported)))))
    expect([outcome(e, "K"), outcome(e, "read")]).toEqual(["extracted", "extracted"])
  })

  describe("from the package itself", () => {
    const index = readFileSync(join(ROOT, "node_modules/effect/dist/index.js"), "utf8")
    const whole = (text: string): string => {
      const dir = withInstalled(write({
        ...files(version, installed, program("Record.keys(K)").replace(`import * as R from "effect/Record"`, `import { Record } from "effect"`)),
        "node_modules/effect/package.json": JSON.stringify({ name: "effect", version, type: "module", exports: { ".": { types: "./dist/index.d.ts", default: "./dist/index.js" } } }),
        "node_modules/effect/dist/index.d.ts": 'export * as Record from "./Record.js"',
      }))
      writeFileSync(join(dir, "node_modules/effect/dist/index.js"), text)
      return dir
    }
    it("keeps the constant with the index that was read", async () => {
      const e = await extract(whole(index))
      expect([outcome(e, "K"), outcome(e, "read")]).toEqual(["extracted", "extracted"])
      expect(index).toContain('export * as Record from "./Record.js";')
    })
    it("is unknown with another index", async () => {
      const e = await extract(whole(index.replace('Record from "./Record.js"', 'Record from "./Other.js"')))
      expect([outcome(e, "K"), outcome(e, "read")]).toEqual(["refused TSL-E244", "refused TSL-E217"])
      expect(message(e)).toContain("the file behind `effect` is another one")
    })
  })

  it.each([
    ["a function of the module that is not on the list", "R.values(K)", "{ x: 1 }"],
    ["a member of the read function", "R.keys.call(undefined, K)", "{ x: 1 }"],
    ["an object with a getter", "R.keys(K)", "{ get x(): number { return 1 } }"],
    ["a proxy", "R.keys(K)", "new Proxy({ x: 1 }, { ownKeys: (t) => { t.x = 2; return Reflect.ownKeys(t) } })"],
  ])("says nothing of %s", async (_what, given, constant) => {
    const e = await extract(withInstalled(write(files(version, installed, program(given, constant)))))
    expect(outcome(e, "read")).toMatch(/^refused/)
    expect(outcome(e, "K")).toMatch(/^refused/)
  })

  it("says nothing of a member below the name of a read function", async () => {
    const given = files(version, installed, program("R.keys.all(K)"))
    const name = "node_modules/effect/dist/Record.d.ts"
    const e = await extract(withInstalled(write({ ...given, [name]: "export declare const keys: { all(self: object): string[] }" })))
    expect([outcome(e, "K"), outcome(e, "read")]).toEqual(["refused TSL-E244", "refused TSL-E217"])
  })

  it("the list has the code of the installed version", () => {
    expect(installed).toContain("export const keys = self => Object.keys(self);")
    expect(installed).toContain("export const size = self => keys(self).length;")
    expect(sha(installed)).toBe("c5e031b0b29b02fd1760da23843d04c3d288809c56af47e4443a4b567fc2154d")
  })
})
