import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterAll, describe, expect, it } from "vitest"

import { runCommand } from "../../../tests/support/run-command.mjs"
import { declaredTwice } from "../src/declared-twice.ts"
import { withProject } from "../src/project.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-679: a name that one scope declares twice is refused, however the error of TypeScript was silenced. */

const directories: string[] = []
afterAll(() => {
  for (const directory of directories) rmSync(directory, { recursive: true, force: true })
})
const LIB = {
  "lib.ts": "export const v = 1\nexport const w = 2\nexport type T = 1\nexport interface I { p: number }\nexport class C { p: number = 1 }\nexport default 5\n",
  "lib2.ts": "export const v = 1\nexport const z = 2\n", "lib3.ts": 'export { v } from "./lib.ts"\nexport type z = 1\n', "lib4.ts": "export default 6\n",
}
function projectOf(files: Readonly<Record<string, string>>): string {
  const root = mkdtempSync(join(tmpdir(), "tsl-twice-"))
  directories.push(root)
  const compilerOptions = { target: "es2024", module: "esnext", moduleResolution: "bundler", lib: ["es2024", "esnext.disposable"], strict: true, noEmit: true, types: [], allowImportingTsExtensions: true }
  for (const [name, text] of Object.entries({ "package.json": '{"type":"module"}', "tsconfig.json": programConfig({ compilerOptions, include: ["*.ts"] }), ...LIB, ...files })) writeFileSync(join(root, name), text)
  return root
}
/** The text with every line silenced, so that nothing but the rule can refuse it. */
const silenced = (text: string): string => text.split("\n").map((line) => `// @ts-ignore\n${line}`).join("\n")

/** What `f` gives in Node with each file as `a.ts`, or the name of the error. */
function inNode(root: string, names: readonly string[]): Readonly<Record<string, string>> {
  const script = `const all = {}
for (const [name, url] of ${JSON.stringify(names.map((name) => [name, pathToFileURL(join(root, name)).href]))}) {
  try { const { f } = await import(url); all[name] = String(f()) } catch (error) { all[name] = error.name }
}
console.log(JSON.stringify(all))`
  const { code, stdout, stderr } = runCommand(process.execPath, ["--no-warnings", "--experimental-strip-types", "--input-type=module", "-e", script])
  expect(code, stderr).toBe(0)
  return JSON.parse(stdout) as Record<string, string>
}

const F = "export const f = (): unknown => "
/** The program, what Node makes of it, and the refusal: the name, the line of each declaration in the text below, and what the two are. */
const TWICE: Readonly<Record<string, readonly [string, string, string]>> = {
  "two constants": [`const a = 1\nconst a = 2\n${F}a`, "SyntaxError", "a 1 a constant 2 a constant"],
  "two functions": [`function g(): number { return 1 }\nfunction g(): number { return 2 }\n${F}g()`, "SyntaxError", "g 1 a function 2 a function"],
  "a function and a constant": [`function g(): number { return 1 }\nconst g = 2\n${F}g`, "SyntaxError", "g 1 a function 2 a constant"],
  "two classes": [`class A { x: number = 1 }\nclass A { x: number = 2 }\n${F}new A().x`, "SyntaxError", "A 1 a class 2 a class"],
  "an import and a constant": [`import { v } from "./lib.ts"\nconst v = 7\n${F}v`, "SyntaxError", "v 1 an import 2 a constant"],
  "an import and a function": [`import { v } from "./lib.ts"\nfunction v(): number { return 7 }\n${F}v`, "SyntaxError", "v 1 an import 2 a function"],
  "two imports": [`import { v } from "./lib.ts"\nimport { w as v } from "./lib.ts"\n${F}v`, "SyntaxError", "v 1 an import 2 an import"],
  "two parameters": ["const g = (a: number, a: number): number => a\n" + `${F}g(1, 2)`, "SyntaxError", "a 1 a parameter 1 a parameter"],
  "a parameter and a constant": ["function g(a: number): number {\nconst a = 2\nreturn a }\n" + `${F}g(1)`, "SyntaxError", "a 1 a parameter 2 a constant"],
  "two local constants": [`${F}{\nconst a = 1\nconst a = 2\nreturn a }`, "SyntaxError", "a 2 a constant 3 a constant"],
  "one name twice in a pattern": [`const { a, b: a } = { a: 1, b: 2 }\n${F}a`, "SyntaxError", "a 1 a constant 1 a constant"],
  "two methods": [`class A { m(): number { return 1 }\nm(): number { return 2 } }\n${F}new A().m()`, "2", "m 1 a method 2 a method"],
  "two getters": [`class A { get m(): number { return 1 }\nget m(): number { return 2 } }\n${F}new A().m`, "2", "m 1 a getter 2 a getter"],
  "two static methods": [`class A { static m(): number { return 1 }\nstatic m(): number { return 2 } }\n${F}A.m()`, "2", "m 1 a method 2 a method"],
  "a key twice in an object": [`const o = { k: 1,\nk: 2 }\n${F}o.k`, "2", "k 1 a property 2 a property"],
  "a key twice, once in brackets": [`const o = { k: 1,\n["k"]: 2 }\n${F}o.k`, "2", "k 1 a property 2 a property"],
  "two exports of one name": [`const a = 1\nconst b = 2\nexport { a as c }\nexport { b as c }\n${F}a`, "SyntaxError", "c 3 an export 4 an export"],
  "two default exports": [`const a = 1\nexport default a\nexport default 2\n${F}a`, "SyntaxError", "default 2 an export 3 an export"],
  "two overloads with a body": [`function g(x: number): number\nfunction g(x: number): number { return 1 }\nfunction g(x: number): number { return 2 }\n${F}g(1)`, "SyntaxError", "g 2 a function 3 a function"],
  "two types": [`type T = number\ntype T = string\n${F}{ const x: T = 1; return x }`, "1", "T 1 a type 2 a type"],
  "a type and an interface": [`type T = { a: number }\ninterface T { b: number }\n${F}{ const x: T = { a: 1, b: 2 }; return x.a }`, "1", "T 1 a type 2 an interface"],
  "a member with two types": [`interface T { a: number }\ninterface T { a: string }\n${F}{ const x: T = { a: 1 }; return x.a }`, "1", "a 1 a property 2 a property"],
  "a member that is optional once": [`interface T { a: number }\ninterface T { a?: number }\n${F}{ const x: T = { a: 1 }; return x.a }`, "1", "a 1 a property 2 a property"],
  "a member of any type": [`interface T { a: any }\ninterface T { a: number }\n${F}{ const x: T = { a: 1 }; return x.a }`, "1", "a 1 a property 2 a property"],
  "two type parameters": [`const g = <T, T>(x: T): T => x\n${F}g(1)`, "1", "T 1 a type parameter 1 a type parameter"],
  "a label in itself": [`${F}{ a: for (;;) {\na: for (;;) break a\nreturn 1 } }`, "SyntaxError", "a 1 a label 2 a label"],
  "one key written as a number and as a text": [`const o = { 0x10: 1,\n"16": 2 }\n${F}o[16]`, "2", "16 1 a property 2 a property"],
  "one key past the exact numbers": [`const o = { 123456789012345678901234567890: 1,\n"1.2345678901234568e+29": 2 }\n${F}Object.keys(o).length`, "1", "1.2345678901234568e+29 1 a property 2 a property"],
  "a type of two bodies that `declare` says": [`declare namespace N { type a = 1 }\ndeclare namespace N { type a = 2 }\n${F}1`, "1", "a 1 a type 2 a type"],
  "a name of two bodies that `declare` says": [`declare namespace N { const a: number }\ndeclare namespace N { const a: string }\n${F}1`, "1", "a 1 a constant 2 a constant"],
  "a name of one such body, exported": [`declare namespace N { export const a: number\nexport const a: string }\n${F}1`, "1", "a 1 a constant 2 a constant"],
  "an import of a name that is not there": [`import { none } from "./lib.ts"\nconst none = 7\n${F}none`, "SyntaxError", "none 1 an import 2 a constant"],
  // TypeScript has no error for these. JavaScript has.
  "a `var` and a function in a block": [`${F}{ {\nvar a = 1\nfunction a(): number { return 2 }\n}\nreturn 1 }`, "SyntaxError", "a 2 a `var` 3 a function"],
  "a caught error and a function": [`${F}{ try { throw 1 } catch (a) {\nfunction a(): number { return 2 }\n}\nreturn 1 }`, "SyntaxError", "a 1 a caught error 2 a function"],
  "a caught pattern and a `var`": [`${F}{ try { throw { a: 1 } } catch ({ a }: any) {\nvar a: any = 1\n}\nreturn 1 }`, "SyntaxError", "a 1 a caught error 2 a `var`"],
  "a caught pattern and a constant": [`${F}{ try { throw 1 } catch ({ a }: any) {\nconst a = 1\n}\nreturn 1 }`, "SyntaxError", "a 1 a caught error 2 a constant"],
}
/** Forms that TypeScript makes one thing of, or that are two scopes. */
const ONCE: Readonly<Record<string, readonly [string, string]>> = {
  "overloads with one body": [`function g(x: number): number\nfunction g(x: string): number\nfunction g(x: unknown): number { return 1 }\n${F}g(1)`, "1"],
  "interfaces that agree": [`interface T { a: number }\ninterface T { a: number; b: number }\n${F}{ const x: T = { a: 1, b: 2 }; return x.a }`, "1"],
  "a type beside a constant": [`type T = number\nconst T: T = 1\n${F}T`, "1"],
  "a class and its interface": [`class A { x: number = 1 }\ninterface A { y?: number }\n${F}new A().x`, "1"],
  "a getter with its setter": [`class A { #n: number = 1; get m(): number { return this.#n } set m(x: number) { this.#n = x } }\n${F}new A().m`, "1"],
  "a static member beside one of the object": [`class A { static m(): number { return 1 } m(): number { return 2 } }\n${F}A.m()`, "1"],
  "an inner constant": [`${F}{ const a = 1; { const a = 2; void a } return a }`, "1"],
  "a parameter in an inner block": [`const g = (a: number): number => { { const a = 2; void a } return a }\n${F}g(1)`, "1"],
  "the name of a function expression": [`const g = function a(a: number): number { return a }\n${F}g(1)`, "1"],
  "two keys that a program computes": [`const k = "a" as string\nconst o = { [k]: 1, [k]: 2 }\n${F}o[k]`, "2"],
  "a key read twice": [`let x = 0, y = 0;\n({ a: x, a: y } = { a: 1 })\n${F}x + y`, "2"],
  "a label after a label": [`${F}{ a: for (;;) break a; a: for (;;) break a; return 1 }`, "1"],
  "a label in a function in it": [`${F}{ a: for (;;) { const g = (): number => { a: for (;;) break a; return 1 }; return g() } }`, "1"],
  "the default of two files with an `export *`": [`export * from "./lib.ts"\nexport * from "./lib4.ts"\n${F}1`, "1"],
  "a property and its setter in two interfaces": [`interface T { a: number }\ninterface T { set a(x: number) }\n${F}{ const x: T = { a: 1 }; return x.a }`, "1"],
  "a key after a byte order mark": [`const o = { a: 1, "\uFEFFa": 2, "\\uFEFFb": 3, b: 4 }\n${F}o.a + o.b`, "5"],
  "a private name beside its text": [`class A { #a: number = 1; "#a": number = 2; m(): number { return this.#a } }\n${F}new A().m()`, "1"],
  "a static member beside its words": [`class A { static a: number = 1; "static a": number = 2; "constructor()": number = 3; constructor() {} }\n${F}A.a`, "1"],
  "a name in brackets beside its text": [`const a = "k"\nclass A { [a]: number = 1; "[a]": number = 2 }\n${F}new A()[a]`, "1"],
  "a type of an import beside a constant": [`import type { T } from "./lib.ts"\nconst T: T = 1\n${F}T`, "1"],
  "one name of two `export *`, exported here": [`export * from "./lib.ts"\nexport * from "./lib2.ts"\nexport const v = 1\n${F}v`, "1"],
}

describe("a name that one scope declares twice", () => {
  const twice = Object.entries(TWICE), once = Object.entries(ONCE)
  const files = Object.fromEntries([...twice.map(([, [text]], i) => [`t${i}.ts`, silenced(text)]), ...once.map(([, [text]], i) => [`o${i}.ts`, silenced(text)])])
  const root = projectOf(files)
  // A silenced error can be there for a rule of its own (TSL-E013), beside the two declarations.
  const errors = withProject({ repoRoot: root, tsconfig: "tsconfig.json" }, (project) => project.errors.map(({ code, message, span }) => ({ code, message, file: span.file, line: span.line }))).filter(({ code }) => code !== "TSL-E013")
  const node = inNode(root, Object.keys(files))
  /** Each line of the text is the second of two. */
  const line = (written: number | string): number => Number(written) / 2

  it.each(twice.map(([name, [, inNodeToo, refusal]], i) => [name, `t${i}.ts`, inNodeToo, refusal] as const))("%s", (_name, file, inNodeToo, refusal) => {
    const own = errors.filter((error) => error.file === file)
    expect(own.map(({ code }) => code)).toEqual(["TSL-E012"])
    const [, name, first, at, second] = /^Name declared twice: "([^"]*)" is (.*?) at [^ ]*:(\d+):\d+ and (.*?) here, in one scope\./.exec(own[0]!.message)!
    expect(`${name} ${line(at!)} ${first} ${line(own[0]!.line)} ${second}`).toBe(refusal)
    expect(node[file]).toBe(inNodeToo)
  })
  it.each(once.map(([name, [, inNodeToo]], i) => [name, `o${i}.ts`, inNodeToo] as const))("is not %s", (_name, file, inNodeToo) => {
    expect(errors.filter((error) => error.file === file)).toEqual([])
    expect(node[file]).toBe(inNodeToo)
  })
})

/* ---------------- every pair of declarations in every scope, next to what TypeScript says of it ---------------- */

const DECLARATIONS: Readonly<Record<string, string>> = {
  const: "const a = 1", let: "let a = 1", var: "var a: number = 1", pattern: "const { a } = { a: 1 }", function: "function a(): number { return 1 }", class: "class a { p: number = 1 }",
  interface: "interface a { p: number }", "interface, p: string": "interface a { p: string }", "interface, q": "interface a { q: string }", type: "type a = { p: number }",
  enum: "enum a { X = 1 }", "enum, Y": "enum a { Y = 2 }", "const enum": "const enum a { Z = 3 }",
}
const AT_THE_TOP: Readonly<Record<string, string>> = {
  ...DECLARATIONS, signature: "declare function a(x: string): number", "declare class": "declare class a { p: number }", "declare const": "declare const a: number",
  namespace: "namespace a { export const n = 1 }", "namespace, m": "namespace a { export const m = 1 }", "namespace of types": "namespace a { export type T = 1 }",
}
const IMPORTS: Readonly<Record<string, string>> = {
  "import v": 'import { v as a } from "./lib.ts"', "import w": 'import { w as a } from "./lib.ts"', "import T": 'import { T as a } from "./lib.ts"', "import C": 'import { C as a } from "./lib.ts"',
  "import type C": 'import type { C as a } from "./lib.ts"', "import *": 'import * as a from "./lib.ts"', "import default": 'import a from "./lib.ts"', "import I": 'import { I as a } from "./lib.ts"',
}
const CLASS_MEMBERS: Readonly<Record<string, string>> = {
  property: "a: number = 1", string: "a: string = ''", optional: "a?: number", readonly: "readonly a: number = 1", quoted: '"a": number = 1', brackets: '["a"]: number = 1', method: "a(): number { return 1 }", overload: "a(x: string): number",
  get: "get a(): number { return 1 }", set: "set a(x: number) {}", static: "static a: number = 1", "static method": "static a(): number { return 1 }", "#": "#a: number = 1", "static #": "static #a: number = 1", "# method": "#a(): number { return 1 }",
  constructor: "constructor() {}", "constructor with a": "constructor(public a: number) {}", symbol: "[Symbol.iterator](): number { return 1 }", 1: "1: number = 1", "'1'": "'1': number = 1", "0x1": "0x1: number = 1",
}
const TYPE_MEMBERS: Readonly<Record<string, string>> = {
  property: "a: number", string: "a: string", optional: "a?: number", readonly: "readonly a: number", method: "a(): number", overload: "a(x: string): string", get: "get a(): number", set: "set a(x: number)", quoted: '"a": number',
  brackets: '["a"]: number', b: "b: number", function: "a: () => number", alias: "a: Num", any: "a: any", 1: "1: number", "'1'": '"1": number', symbol: "[Symbol.iterator]: number",
}
const KEYS: Readonly<Record<string, string>> = {
  property: "a: 1", quoted: '"a": 2', brackets: '["a"]: 3', short: "a", method: "a() { return 1 }", get: "get a() { return 1 }", set: "set a(x: number) {}", computed: "[k]: 1", spread: "...o", 1: "1: 1", "'1'": '"1": 2', template: "[`a`]: 1",
}
const EXPORTS: Readonly<Record<string, string>> = {
  "p as a": "export { p as a }", "q as a": "export { q as a }", "type a": "export type { P as a }", "a type a": "export { type P as a }", from: 'export { v as a } from "./lib.ts"', "* as a": 'export * as a from "./lib.ts"', default: "export default p", "q as default": "export { q as default }",
  "default function": "export default function (): number { return 1 }", "default function r": "export default function r(): number { return 1 }", "default overload": "export default function r(x: string): number", "default interface": "export default interface R { x: number }", "default class": "export default class {}",
  const: "export const a = 1", var: "export var a: number = 1", type: "export type a = 1", function: "export function a(): number { return 1 }", "*": 'export * from "./lib.ts"', "* 2": 'export * from "./lib2.ts"', "* 3": 'export * from "./lib3.ts"', v: "export const v = 7",
}
/** The errors of TypeScript that say that a name is declared twice. */
const TWICE_IN_TYPESCRIPT = new Set([
  1117, 1118, 1119, 2300, 2308, 2323, 2383, 2384, 2392, 2393, 2395, 2403, 2434, 2440, 2451, 2481, 2484, 2492, 2528, 2567, 2687, 2717, 2804, 2813, 2814,
])

describe("each pair of declarations in each scope", () => {
  const cases: string[] = []
  const files: Record<string, string> = {}
  const put = (name: string, text: string): void => {
    files[`x${cases.length}.ts`] = `${text}\n`
    cases.push(name)
  }
  const pairs = (forms: Readonly<Record<string, string>>, visit: (names: string, first: string, second: string) => void): void => {
    for (const [a, first] of Object.entries(forms)) for (const [b, second] of Object.entries(forms)) visit(`${a} | ${b}`, first, second)
  }
  pairs({ ...AT_THE_TOP, ...IMPORTS }, (names, a, b) => put(`module: ${names}`, `${a}\n${b}\nexport {}`))
  pairs(AT_THE_TOP, (names, a, b) => {
    put(`both exported: ${names}`, `export ${a}\nexport ${b}`)
    put(`the first exported: ${names}`, `export ${a}\n${b}`)
    put(`namespace: ${names}`, `namespace N {\n${a}\n${b}\n}\nexport {}`)
    put(`two bodies of a namespace: ${names}`, `namespace N {\nexport ${a}\n}\nnamespace N {\nexport ${b}\n}\nexport {}`)
    put(`two bodies, one exported: ${names}`, `namespace N {\n${a}\n}\nnamespace N {\nexport ${b}\n}\nexport {}`)
  })
  pairs(DECLARATIONS, (names, a, b) => {
    put(`function: ${names}`, `export function f(): void {\n${a}\n${b}\n}`)
    put(`block: ${names}`, `export function f(): void { {\n${a}\n${b}\n} }`)
    put(`an inner block: ${names}`, `export function f(): void {\n${a}\n{\n${b}\n}\n}`)
    put(`after a block: ${names}`, `export function f(): void {\n{\n${a}\n}\n${b}\n}`)
    put(`cases: ${names}`, `export function f(n: number): void { switch (n) { case 1:\n${a}\nbreak\ncase 2:\n${b}\n} }`)
  })
  for (const [name, text] of Object.entries(DECLARATIONS)) for (const [scope, before, after] of [
    ["parameter", "export function f(a: number): void {", "}"], ["parameter, block", "export function f(a: number): void { {", "} }"], ["parameter of an arrow", "export const f = (a: number): void => {", "}"],
    ["catch", "export function f(): void { try {} catch (a) {", "} }"], ["catch pattern", "export function f(): void { try {} catch ({ a }: any) {", "} }"], ["catch, block", "export function f(): void { try {} catch (a) { {", "} } }"],
    ["for", "export function f(): void { for (let a = 0; a < 1; a++) {", "} }"], ["for of", "export function f(): void { for (const a of [1]) {", "} }"],
    ["type parameter", "export function f<a>(): void {", "}"], ["type parameter of the class", "export class K<a> { m(): void {", "} }"], ["static block", "export class K { static { const a = 1", "} }"],
    ["name of the function", "export const f = function a(): void {", "}"], ["name of the method", "export class K { a(): void {", "} }"],
  ] as const) put(`${scope}: ${name}`, `${before}\n${text}\n${after}`)
  pairs(CLASS_MEMBERS, (names, a, b) => put(`class: ${names}`, `export class K {\n${a}\n${b}\n}`))
  pairs(TYPE_MEMBERS, (names, a, b) => {
    const num = "type Num = number\n"
    put(`interface: ${names}`, `${num}export interface K {\n${a}\n${b}\n}`)
    put(`type: ${names}`, `${num}export type K = {\n${a}\n${b}\n}`)
    put(`two interfaces: ${names}`, `${num}export interface K {\n${a}\n}\nexport interface K {\n${b}\n}`)
    put(`a class and an interface: ${names}`, `${num}export declare class K {\n${a}\n}\nexport interface K {\n${b}\n}`)
  })
  pairs(KEYS, (names, a, b) => put(`object: ${names}`, `const a = 1, o = { a: 2 }\nlet k = "a" as string\nexport const K = {\n${a},\n${b} }\nexport const u = [a, o, k]`))
  pairs(EXPORTS, (names, a, b) => put(`exports: ${names}`, `const p = 1, q = 2\ntype P = 1\n${a}\n${b}`))
  for (const [name, text] of Object.entries({
    "a pattern beside a parameter": "export function f(a: number, { a }: { a: number }): void {}", "type parameters of a class": "export class K<T, T> {}", "of an alias": "export type K<T, T> = T",
    "parameters of a type": "export type K = (a: number, a: string) => void", "of a method of an interface": "export interface K { m(a: number, a: string): void }", "members of an enum": "export enum K { A = 1, A = 2 }",
    "of its two bodies": "export enum K { A = 1 }\nexport enum K { A = 2 }", "exports of an inner namespace": "namespace A.B { export const a = 1 }\nnamespace A.B { export const a = 2 }\nexport {}",
    "of one written in two ways": "namespace A.B { export const a = 1 }\nnamespace A { export namespace B { export const a = 2 } }\nexport {}", "not exported": "namespace A.B { const a = 1 }\nnamespace A.B { const a = 2 }\nexport {}",
    "`declare namespace`": "declare namespace A { const a: number\nconst a: string }\nexport {}", "overloads there": "declare namespace A { function a(x: number): void\nfunction a(x: string): void }\nexport {}", "the head of a `for`": "export function f(): void { for (let i = 0, i = 1; i < 1; i++) {} }",
    "`import =`": "import a = N.x\nnamespace N { export const x = 1 }\nconst a = 2\nexport {}", "a property of the constructor": "export class K { a: number = 1; constructor(readonly a: number) {} }", "`infer` twice": "export type K<X> = X extends [infer U, infer U] ? U : never",
    "`declare global`": "declare global { interface Q { a: number }\ninterface Q { a: string } }\nexport {}", "abstract overloads": "export abstract class K { abstract m(x: number): number; abstract m(x: string): number }", "`accessor`": "export class K { accessor a: number = 1; accessor a: number = 2 }",
    "a class expression": "export const K = class { a: number = 1; a: number = 2 }", "a type parameter of a merged interface": "export interface K<T> { a: T }\nexport interface K<T> { b: T }",
  })) put(name, text)

  it("is refused where TypeScript or JavaScript has an error for it, and nowhere else", () => {
    const root = projectOf(files)
    const [mine, theirs] = withProject({ repoRoot: root, tsconfig: "tsconfig.json" }, ({ sourceFiles, adapter, errors }) => [
      new Set(declaredTwice(sourceFiles, adapter).map(({ file }) => file.fileName.split("/").at(-1)!)),
      new Set(errors.filter(({ typescriptCode }) => TWICE_IN_TYPESCRIPT.has(typescriptCode!)).map(({ span }) => span.file)),
    ])
    const of = (names: ReadonlySet<string>, others: ReadonlySet<string>): readonly string[] => cases.filter((_, i) => names.has(`x${i}.ts`) && !others.has(`x${i}.ts`))
    expect(mine.size).toBeGreaterThan(2000)
    // The members of two bodies are of different types, and nothing in the file hides the error of TypeScript, which stops the program.
    const isShown = (name: string): boolean => /^(?:two interfaces|a class and an interface): /.test(name) || /interface, p: string/.test(name) || name === "`declare global`"
    // One variable, or one function or class beside a declaration that is erased: Node runs the one that there is.
    expect(of(theirs, mine).filter((name) => !isShown(name))).toEqual([
      "the first exported: var | var", "both exported: function | declare class", "the first exported: function | declare class", "the first exported: signature | declare class", "both exported: declare class | function",
      "the first exported: declare class | function", "the first exported: declare class | signature", "exports: default interface | default",
    ])
    // An error of JavaScript that TypeScript does not report.
    const isJavaScripts = (name: string): boolean => /^(?:block|cases): (?:var \| (?:function|class|enum|const enum)|(?:function|class|enum|const enum)(?:, Y)? \| var)/.test(name) || name === "catch pattern: var" || /^catch(?: pattern)?: (?:const|let|pattern|function|class|enum|const enum)/.test(name)
    expect(of(mine, theirs).filter((name) => !isJavaScripts(name))).toEqual([])
  }, 120_000)
})
