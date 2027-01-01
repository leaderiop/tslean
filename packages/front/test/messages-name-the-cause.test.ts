import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { describe, expect, it } from "vitest"
import { CODES } from "../src/diagnostics.ts"
import { extractTypeValid } from "../src/extract.ts"
import { TYPE_CODES } from "../src/types/codes.ts"
import { programConfig } from "./support/program-config.ts"

/* T-P6-330: a refusal says what is refused and, where such a form exists, what to write instead. Each row is a program, what the
 * message said before, what it says, and where it stands. */

interface Row {
  readonly name: string
  readonly program: string
  readonly code: string
  /** `line:column` of the refusal. */
  readonly at: string
  /** A part of the old text, which no refusal of the program has any more. */
  readonly was: string
  readonly says: string
  /** The libraries of the project, `ESNext` where nothing is said. */
  readonly lib?: readonly string[]
  /** The files beside the program. */
  readonly files?: Readonly<Record<string, string>>
}

/** A package whose one function takes a list. */
const PACKAGE = {
  "node_modules/pkg/package.json": '{ "name": "pkg", "version": "1.0.0", "type": "module", "types": "index.d.ts", "main": "index.js" }',
  "node_modules/pkg/index.d.ts": "export declare function take(xs: number[]): number\n",
  "node_modules/pkg/index.js": "export const take = (xs) => xs.length\n",
}

const FN = "export function f(n: number): number {\n"
const PUSH = "`Array#push` mutates its receiver, the local `ys`, and "

const ROWS: readonly Row[] = [
  { name: "a bitwise operator", program: "export const f = (a: number, b: number): number => a & b", code: "TSL-E214", at: "1:52", was: "SyntaxKind 50", says: "`&` works on the bits of a number" },
  { name: "a bitwise assignment", program: `${FN}  let a = n\n  a <<= 1\n  return a\n}`, code: "TSL-E214", at: "3:3", was: "SyntaxKind 70", says: "`<<=` works on the bits of a number" },
  { name: "bitwise not", program: "export const f = (a: number): number => ~a", code: "TSL-E214", at: "1:41", was: "bitwise not", says: "`~` works on the bits of a number" },
  { name: "a spread argument", program: "export const f = (xs: number[]): number => Math.max(...xs)", code: "TSL-E214", at: "1:53", was: "SyntaxKind 231", says: "the spread `...xs`: this call takes a fixed number of arguments" },
  { name: "a class expression", program: `${FN}  const C = class { readonly a = 1 }\n  return new C().a\n}`, code: "TSL-E214", at: "2:13", was: "SyntaxKind 232", says: "a class expression: declare the class at the top of the module" },
  { name: "a hole in an array", program: "export const f = (): number => [1, , 2].length", code: "TSL-E214", at: "1:35", was: "SyntaxKind 233", says: "a hole in an array literal: write the element" },
  { name: "new.target", program: "export function f(): number { return new.target === undefined ? 1 : 0 }", code: "TSL-E214", at: "1:38", was: "SyntaxKind 237", says: "`new.target`: its value comes from the run" },
  { name: "a get accessor of an object literal", program: `${FN}  const o = { get a() { return n } }\n  return o.a\n}`, code: "TSL-E214", at: "2:15", was: "SyntaxKind 178", says: "a `get` accessor in an object literal: write a field" },
  { name: "a method of an object literal", program: `${FN}  const o = { m(k: number): number { return k } }\n  const g = o.m\n  return g(n)\n}`, code: "TSL-E214", at: "2:15", was: "SyntaxKind", says: "a method in an object literal: write a field that holds an arrow function" },
  { name: "a comparison of a bigint", program: "export const f = (a: number, b: bigint): boolean => a < b", code: "TSL-E212", at: "1:53", was: "`+` operand mix", says: "`<` with a `bigint` operand: the model compares numbers and strings only" },
  { name: "arithmetic on bigints", program: "export const f = (a: bigint, b: bigint): bigint => a % b", code: "TSL-E212", at: "1:52", was: "non-numeric operands", says: "`%` with a `bigint` operand: the model has arithmetic on numbers only" },
  { name: "arithmetic on a number and an `any`", program: 'export const f = (n: number): number => n * JSON.parse("1")', code: "TSL-E212", at: "1:41", was: "`number` operand", says: "`*` with an operand whose type does not map: the model has arithmetic on numbers only" },
  { name: "a sum of bigints", program: "export const f = (a: bigint, b: bigint): bigint => a + b", code: "TSL-E212", at: "1:52", was: "neither both numeric", says: "`+` with a `bigint` operand: the model adds two numbers, or joins text" },
  { name: "a power of bigints", program: "export const f = (a: bigint, b: bigint): bigint => a ** b", code: "TSL-E212", at: "1:52", was: "`+` operand mix", says: "`**` with a `bigint` operand" },
  { name: "a label that is no literal", program: `${FN}  switch (n) {\n    case n + 1: return 1\n    default: return 0\n  }\n}`, code: "TSL-E235", at: "3:5", was: "Switch fall-through with a non-empty case body: a switch case label", says: "This `switch` clause or its label is outside the verified subset: a switch case label must be" },
  { name: "a list handed to a package", files: PACKAGE, program: 'import { take } from "pkg"\nexport function f(xs: number[]): number {\n  return take(xs)\n}', code: "TSL-E309", at: "2:1", was: "contract", says: "the parameter `xs` to the external `pkg#take`, and nothing says that it leaves the value unchanged" },
  { name: "a generic class", program: "export class Box<T> { constructor(readonly v: T) {} }", code: "TSL-E122", at: "1:1", was: "T-P0-19", says: "class Box is generic: only generic functions and types are instantiated" },
  { name: "a caught value that is used", program: "export function f(n: number, t: string): string {\n  try { return n.toLocaleString(t) } catch (e) { throw e }\n}", code: "TSL-E101", at: "2:56", was: "T-P0-18", says: "the handler uses the value that it caught" },
  { name: "a push before a second name", program: `${FN}  const ys: number[] = []\n  ys.push(n)\n  const zs = ys\n  return zs.length\n}`, code: "TSL-E313", at: "3:3", was: "not a fresh temporary", says: `${PUSH}it is used as a whole at line 4: a local is updated in place only while the function reads parts of it and no other name can hold its value` },
  { name: "a push into a captured list", program: `${FN}  const ys: number[] = []\n  const g = (): number => ys.length\n  ys.push(n)\n  return g()\n}`, code: "TSL-E313", at: "4:3", was: "not a fresh temporary", says: `${PUSH}a function inside the body uses it at line 3` },
  { name: "a push into a list that a function inside asks for its presence", program: `${FN}  const ys: number[] = []\n  const g = (): boolean => !ys\n  ys.push(n)\n  return g() ? 0 : 1\n}`, code: "TSL-E313", at: "4:3", was: "not a fresh temporary", says: `${PUSH}a function inside the body uses it at line 3` },
  { name: "a push into a list that a function inside compares with null", program: `${FN}  const ys: number[] = []\n  const g = (): boolean => ys === null\n  ys.push(n)\n  return g() ? 0 : 1\n}`, code: "TSL-E313", at: "4:3", was: "not a fresh temporary", says: `${PUSH}a function inside the body uses it at line 3` },
  { name: "a push from a callback without braces", program: "export function f(xs: readonly number[]): number {\n  const ys: number[] = []\n  xs.forEach((x) => ys.push(x))\n  return ys.length\n}", code: "TSL-E313", at: "3:21", was: "a statement of its own", says: `${PUSH}a function inside the body uses it at line 3` },
  { name: "a push from a callback with braces", program: "export function f(xs: readonly number[]): number {\n  const ys: number[] = []\n  xs.forEach((x) => { ys.push(x) })\n  return ys.length\n}", code: "TSL-E313", at: "3:23", was: "a statement of its own", says: `${PUSH}a function inside the body uses it at line 3` },
  { name: "a list that a function inside hands out", program: `${FN}  const ys: number[] = []\n  const g = (): number[] => ys\n  ys.push(n)\n  return g().length\n}`, code: "TSL-E313", at: "4:3", was: "as a whole", says: `${PUSH}a function inside the body uses it at line 3` },
  { name: "a push in a `finally` of a function inside", program: `${FN}  const ys: number[] = []\n  const g = (): number => {\n    try { return n } finally {\n      ys.push(n)\n    }\n  }\n  return g()\n}`, code: "TSL-E313", at: "5:7", was: "after a `return` may have", says: `${PUSH}a function inside the body uses it at line 5` },
  { name: "a push whose result is used", program: `${FN}  const ys: number[] = []\n  return ys.push(n)\n}`, code: "TSL-E313", at: "3:10", was: "not a fresh temporary", says: `${PUSH}the update at line 3 is part of a larger expression` },
  { name: "a push into a value that has another name", program: "export function f(xs: number[]): number {\n  const ys = xs\n  ys.push(1)\n  return ys.length\n}", code: "TSL-E313", at: "3:3", was: "not a fresh temporary", says: `${PUSH}it does not start as a new value that the function made` },
  { name: "a push into such a value that is used as a whole too", program: "export function f(xs: number[]): number[] {\n  const ys = xs\n  ys.push(1)\n  const zs = ys\n  return zs\n}", code: "TSL-E313", at: "3:3", was: "it is used as a whole", says: `${PUSH}it does not start as a new value that the function made` },
  { name: "a push before two uses as a whole", program: `${FN}  const ys: number[] = []\n  ys.push(n)\n  const zs = ys\n  const vs = ys\n  return zs.length + vs.length\n}`, code: "TSL-E313", at: "3:3", was: "as a whole at line 5", says: `${PUSH}it is used as a whole at line 4` },
  { name: "a push into a list that is assigned again", program: `${FN}  let ys: number[] = []\n  ys = [1]\n  ys.push(n)\n  return ys.length\n}`, code: "TSL-E313", at: "4:3", was: "not a fresh temporary", says: `${PUSH}it is assigned again at line 3` },
  { name: "a push beside a write of an element", program: `${FN}  const ys: number[] = [1]\n  ys[0] = 2\n  ys.push(n)\n  return ys.length\n}`, code: "TSL-E313", at: "4:3", was: "not a fresh temporary", says: `${PUSH}a place in it is assigned at line 3` },
  { name: "a push in a finally block", program: "export function f(n: number): number[] {\n  const ys: number[] = []\n  try { return ys } finally {\n    ys.push(n)\n  }\n}", code: "TSL-E313", at: "4:5", was: "not a fresh temporary", says: `${PUSH}it is updated in a \`finally\` block at line 4` },
  { name: "a push in a loop over the list", program: `${FN}  const ys: number[] = [1]\n  for (const y of ys) {\n    if (y < n) ys.push(y + 1)\n  }\n  return ys.length\n}`, code: "TSL-E313", at: "4:16", was: "not a fresh temporary", says: `${PUSH}the update at line 4 is within a loop over the same value` },
  { name: "a sort of a local", program: "export function f(xs: readonly number[]): number[] {\n  const ys = [...xs]\n  ys.sort((a, b) => a - b)\n  return ys\n}", code: "TSL-E313", at: "3:3", was: "not a fresh temporary", says: "the model has this update only for a new value without a name: write it where the value is made (`[...xs].sort(…)`)" },
  { name: "a dictionary with number keys", program: "export const f = (d: { [k: number]: string }): string => d[0] ?? \"\"", code: "TSL-E104", at: "1:19", was: "index signature mixed", says: "numeric index signature: the keys of a dictionary are strings here" },
  { name: "a dictionary with two types of key", program: "export interface D { [k: string]: number; [k: symbol]: number }", code: "TSL-E104", at: "1:1", was: "mixed with properties", says: "several index signatures: `string`, `symbol`: a dictionary has one type of key" },
  { name: "a dictionary with a named field", program: "export interface D { [k: string]: number; n: number }", code: "TSL-E104", at: "1:1", was: "numeric", says: "index signature mixed with properties: a record has the fields that its type names" },
  { name: "a generic that calls itself at more and more types", program: "export function f<T>(x: T, n: number): number {\n  if (n > 9) return f(x, 0)\n  return n <= 0 ? 0 : f([x], n - 1)\n}\nexport const g = (n: number): number => f(1, n)", code: "TSL-E122", at: "1:1", was: "type arguments and", says: "the last by the call at line 3" },
  { name: "a generic default export without a name", files: { "b.ts": 'import id from "./a.js"\nexport const g = (n: number): number => id(n)' }, program: "export default function <T>(x: T): T { return x }", code: "TSL-E122", at: "1:1", was: "type-argument tuple and", says: "it has no name, so no call is known to be of it: give it one" },
  { name: "a value of the standard library", program: "export const f = (): unknown => Intl", code: "TSL-E213", at: "1:33", was: "the host provides", says: "identifier Intl names an ambient declaration of the standard library: the model does not have it" },
  { name: "a value of the browser", lib: ["es2024", "dom"], program: "export const f = (): unknown => console", code: "TSL-E213", at: "1:33", was: "declaration of the standard library", says: "identifier console names an ambient declaration (a .d.ts value the host provides)" },
  { name: "a value of a worker", lib: ["es2024", "webworker"], program: "export const f = (): unknown => navigator", code: "TSL-E213", at: "1:33", was: "declaration of the standard library", says: "identifier navigator names an ambient declaration (a .d.ts value the host provides)" },
  { name: "a value of the language beside the library of the browser", lib: ["es2024", "dom"], program: "export const f = (): unknown => Intl", code: "TSL-E213", at: "1:33", was: "the host provides", says: "identifier Intl names an ambient declaration of the standard library" },
  { name: "a value of a declaration file of the project", files: { "h.d.ts": "declare const HOST: number" }, program: "export const f = (): number => HOST", code: "TSL-E213", at: "1:32", was: "the model does not have it", says: "identifier HOST names an ambient declaration (a .d.ts value the host provides)" },
  { name: "the global object", program: "export const f = (): unknown => globalThis", code: "TSL-E213", at: "1:33", was: "does not resolve", says: "identifier globalThis is the global object" },
  { name: "the content of a JSON file, where it is read", files: { "c.json": '{ "n": 1 }' }, program: 'import c from "./c.json"\nexport const f = (): number => c.n', code: "TSL-E213", at: "2:32", was: "does not resolve", says: "identifier c names the content of a JSON file: the model does not read it" },
  { name: "the content of a JSON file", files: { "c.json": '{ "n": 1 }' }, program: 'import c from "./c.json"\nexport const f = (): number => c.n', code: "TSL-E242", at: "1:1", was: "expression statement", says: "the content of a JSON file: the model does not read it" },
  { name: "a method of an interface", program: "export interface M { run(n: number): number }\nexport const f = (m: M): number => m.run(1)", code: "TSL-E213", at: "2:36", was: "does not resolve", says: "a call of a method: `m.run` is chosen by the value when the program runs: declare a field that holds a function" },
  { name: "a method of a class", program: "class A {\n  readonly n: number\n  constructor(n: number) { this.n = n }\n  m(): number { return this.n }\n}\nexport const f = (a: A): number => a.m()", code: "TSL-E213", at: "6:36", was: "does not resolve", says: "a call of a method: `a.m` is chosen by the value when the program runs: write a function that takes the instance" },
  { name: "a method of a class by a key", program: "class A {\n  readonly n: number\n  constructor(n: number) { this.n = n }\n  m(): number { return this.n }\n}\nexport const f = (a: A): number => a[\"m\"]()", code: "TSL-E213", at: "6:36", was: "in a local first", says: "a call of a method: `a[\"m\"]` is chosen by the value when the program runs: write a function that takes the instance" },
  { name: "a method of an interface by a key", program: "export interface M { run(n: number): number }\nexport const f = (m: M): number => m[\"run\"](1)", code: "TSL-E213", at: "2:36", was: "in a local first", says: "a call of a method: `m[\"run\"]` is chosen by the value when the program runs: declare a field that holds a function" },
  { name: "one of two methods by a key", program: "export interface M { a(n: number): number; b(n: number): number }\nexport const f = (m: M, k: \"a\" | \"b\"): number => m[k](1)", code: "TSL-E213", at: "2:50", was: "in a local first", says: "a call of a method: `m[k]` is chosen by the value" },
  { name: "a method of the base class", program: "class A { m(): number { return 1 } }\nexport class B extends A { m(): number { return super.m() + 1 } }", code: "TSL-E213", at: "2:49", was: "does not resolve", says: "a call of a method of the base class: `super.m`" },
  { name: "a call of what a call returns", program: "export const f = (g: () => () => number): number => g()()", code: "TSL-E213", at: "1:53", was: "does not resolve", says: "a call of the value of an expression: `g()`: keep the function in a local first" },
  { name: "a statement without a form", program: "export {}\ndebugger", code: "TSL-E242", at: "2:1", was: "SyntaxKind", says: "the statement `debugger` at module level runs when the module loads" },
  { name: "a variable of the module that changes", program: "let z = 1\nexport function f(): number { z = 2; return z }", code: "TSL-E231", at: "1:1", was: "hoists", says: "A `var`, or a variable of the module that changes: module-level `let z` is mutable state" },
  { name: "a map that nothing says the types of", program: "export const f = (): unknown => new Map()", code: "TSL-E100", at: "1:33", was: "Object.", says: "`any` from a declaration file: nothing here says what the `Map` holds, so write its type arguments" },
  { name: "the values of a record", program: "interface I { readonly a: number }\nexport const f = (o: I): number[] => Object.values(o)", code: "TSL-E100", at: "2:38", was: "`Map`", says: "`Object.values` has no type for the values of an object with named fields" },
  { name: "the text of a date in the standard format", program: "export const f = (d: Date): string => d.toISOString()", code: "TSL-E214", at: "1:39", was: "time-zone", says: "`Date#toISOString` writes the date in the format of the standard" },
  { name: "a splice with a count that may be absent", program: "export function f(n: number | undefined): number {\n  const ys: number[] = [1, 2]\n  ys.splice(0, n)\n  return ys.length\n}", code: "TSL-E313", at: "3:3", was: "not a fresh temporary", says: "an argument of the update at line 3 is not always a `number`" },
]

/** What the study found wrong and is right by now: the program extracts. */
const TAKEN: readonly (readonly [string, string])[] = [
  ["both nils", "export const f = (x: number | null | undefined): number => x ?? 0"],
  ["an Error beside a push", `${FN}  const ys: number[] = []\n  ys.push(n)\n  if (n > 1) throw new Error("a")\n  return ys.length\n}`],
  ["`replace` with a callback", 'export const f = (s: string): string => s.replace(/a/g, (m) => m + "b")'],
  // What a message tells the user to write.
  ["a `Map` with number keys", 'export const f = (d: ReadonlyMap<number, string>): string => d.get(0) ?? ""'],
  ["a field that holds a function, read into a local", "export interface M { readonly run: (n: number) => number }\nexport const f = (m: M): number => {\n  const run = m.run\n  return run(1)\n}"],
  ["what a call returns, kept in a local", "export const f = (g: () => () => number): number => {\n  const h = g()\n  return h()\n}"],
  ["a map with its type arguments", "export const f = (): unknown => new Map<string, number>()"],
  ["the time of a date", "export const f = (d: Date): number => d.getTime()"],
  ["a field that holds an arrow function", `${FN}  const o = { m: (k: number): number => k }\n  const g = o.m\n  return g(n)\n}`],
  ["a copy that is sorted where it is made", "export const f = (xs: readonly number[]): number[] => [...xs].sort((a, b) => a - b)"],
  ["a handler without a name", `export function f(n: number): string {\n  try {\n    if (n > 1) throw new Error("a")\n    return "b"\n  } catch {\n    return "c"\n  }\n}`],
]

async function read(program: string, files: Readonly<Record<string, string>> = {}, lib: readonly string[] = ["ESNext"]): Promise<readonly { readonly code: string; readonly message: string; readonly hint?: string | undefined; readonly span: { readonly line: number; readonly column: number } }[]> {
  const dir = mkdtempSync(join(tmpdir(), "tsl-messages-"))
  try {
    writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "esnext", lib, strict: true, noUncheckedIndexedAccess: true, types: [], module: "esnext", moduleResolution: "bundler", resolveJsonModule: true }, include: ["*.ts"] }))
    for (const [file, text] of Object.entries({ ...files, "a.ts": program })) {
      mkdirSync(dirname(join(dir, file)), { recursive: true })
      writeFileSync(join(dir, file), text)
    }
    return (await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })).program.diagnostics
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

describe("a refusal names its cause (T-P6-330)", () => {
  it.each(ROWS)("$name", async ({ program, files, lib, code, at, was, says }) => {
    const found = await read(program, files, lib)
    expect(found.map((d) => `${d.code} ${d.span.line}:${d.span.column}`)).toContain(`${code} ${at}`)
    expect(found.find((d) => d.code === code && `${d.span.line}:${d.span.column}` === at)!.message).toContain(says)
    expect(found.filter((d) => `${d.message} ${d.hint ?? ""}`.includes(was))).toEqual([])
  })

  it.each(TAKEN)("%s is accepted", async (_, program) => {
    expect(await read(program)).toEqual([])
  })
})

/** The literals in the lines of `source`, which a user may read; a line that throws a defect of ours is left out. */
function texts(source: string): string[] {
  return source.split("\n").flatMap((line) => {
    if (/^\s*(?:\/?\*|\/\/)/.test(line) || /\b(?:bug|new Error)\(/.test(line)) return []
    return [...line.matchAll(/\/\/.*|\/\*.*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`?/g)].map(([text]) => text).filter((text) => !text.startsWith("/"))
  })
}
/** The source files under `root`, by their path from it. */
function sources(root: string, at = ""): string[] {
  return readdirSync(join(root, at), { withFileTypes: true }).flatMap((entry) => {
    const file = at === "" ? entry.name : `${at}/${entry.name}`
    if (entry.isDirectory()) return sources(root, file)
    return file.endsWith(".ts") && !file.endsWith(".d.ts") ? [file] : []
  })
}
const INTERNAL = /\bT-[A-Z]+\d*-[A-Z]*\d+|\bP\d+-\d+|SyntaxKind(?!\.)/

describe("no message names a task or a number of the compiler (T-P6-330)", () => {
  it("the titles and hints", () => {
    expect(Object.entries({ ...CODES, ...TYPE_CODES }).filter(([, { title, hint }]) => INTERNAL.test(`${title} ${hint}`)).map(([code]) => code)).toEqual([])
  })

  it("the texts in the source of the front end", () => {
    const root = join(import.meta.dirname, "../src")
    // `compiler-options.ts` says for each option where the front end reads it: a table for its test, in no message.
    const files = sources(root).filter((file) => file !== "compiler-options.ts")
    expect(files.length).toBeGreaterThan(100)
    expect(files.flatMap((file) => texts(readFileSync(join(root, file), "utf8")).filter((text) => INTERNAL.test(text)).map((text) => `${file}: ${text}`))).toEqual([])
  })

  it("the guard sees a task and a number in each kind of literal, and leaves a defect of ours alone", () => {
    const seen = (source: string): boolean => texts(source).some((text) => INTERNAL.test(text))
    expect(['f("a (T-P0-18)")', "f(`${a} lands in T-P5-03b`)", "f(`x (SyntaxKind ${k})`)", 'const a = { hint: "T-FLOW-12" }', 'f("at module level (P0-08)")'].map(seen)).toEqual([true, true, true, true, true])
    expect(["bug(`no type at SyntaxKind ${k}`)", "throw new Error(`two rows (T-P6-38)`)", "// T-P6-38\nf(1)", "f(\"a\") // T-P6-38", "f(`${k === SyntaxKind.Block}`)"].map(seen)).toEqual([false, false, false, false, false])
  })
})
