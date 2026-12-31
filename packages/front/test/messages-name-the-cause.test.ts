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
  { name: "a sum of bigints", program: "export const f = (a: bigint, b: bigint): bigint => a + b", code: "TSL-E212", at: "1:52", was: "neither both numeric", says: "`+` with a `bigint` operand: the model adds two numbers, or joins text" },
  { name: "a power of bigints", program: "export const f = (a: bigint, b: bigint): bigint => a ** b", code: "TSL-E212", at: "1:52", was: "`+` operand mix", says: "`**` with a `bigint` operand" },
  { name: "a label that is no literal", program: `${FN}  switch (n) {\n    case n + 1: return 1\n    default: return 0\n  }\n}`, code: "TSL-E235", at: "3:5", was: "Switch fall-through with a non-empty case body: a switch case label", says: "This `switch` clause or its label is outside the verified subset: a switch case label must be" },
  { name: "a list handed to a package", files: PACKAGE, program: 'import { take } from "pkg"\nexport function f(xs: number[]): number {\n  return take(xs)\n}', code: "TSL-E309", at: "2:1", was: "contract", says: "the parameter `xs` to the external `pkg#take`, and nothing says that it leaves the value unchanged" },
  { name: "a generic class", program: "export class Box<T> { constructor(readonly v: T) {} }", code: "TSL-E122", at: "1:1", was: "T-P0-19", says: "class Box is generic: only generic functions and types are instantiated" },
  { name: "a caught value that is used", program: "export function f(n: number, t: string): string {\n  try { return n.toLocaleString(t) } catch (e) { throw e }\n}", code: "TSL-E101", at: "2:56", was: "T-P0-18", says: "the handler uses the value that it caught" },
  { name: "a push before a second name", program: `${FN}  const ys: number[] = []\n  ys.push(n)\n  const zs = ys\n  return zs.length\n}`, code: "TSL-E313", at: "3:3", was: "not a fresh temporary", says: `${PUSH}it is used as a whole at line 4: a local is updated in place only while the function reads parts of it and no other name can hold its value` },
  { name: "a push into a captured list", program: `${FN}  const ys: number[] = []\n  const g = (): number => ys.length\n  ys.push(n)\n  return g()\n}`, code: "TSL-E313", at: "4:3", was: "not a fresh temporary", says: `${PUSH}a function inside the body uses it at line 3` },
  { name: "a push whose result is used", program: `${FN}  const ys: number[] = []\n  return ys.push(n)\n}`, code: "TSL-E313", at: "3:10", was: "not a fresh temporary", says: `${PUSH}the update at line 3 is part of a larger expression` },
  { name: "a push into a value that has another name", program: "export function f(xs: number[]): number {\n  const ys = xs\n  ys.push(1)\n  return ys.length\n}", code: "TSL-E313", at: "3:3", was: "not a fresh temporary", says: `${PUSH}it does not start as a new value that the function made` },
  { name: "a push into a list that is assigned again", program: `${FN}  let ys: number[] = []\n  ys = [1]\n  ys.push(n)\n  return ys.length\n}`, code: "TSL-E313", at: "4:3", was: "not a fresh temporary", says: `${PUSH}it is assigned again at line 3` },
  { name: "a push beside a write of an element", program: `${FN}  const ys: number[] = [1]\n  ys[0] = 2\n  ys.push(n)\n  return ys.length\n}`, code: "TSL-E313", at: "4:3", was: "not a fresh temporary", says: `${PUSH}a place in it is assigned at line 3` },
  { name: "a push in a finally block", program: "export function f(n: number): number[] {\n  const ys: number[] = []\n  try { return ys } finally {\n    ys.push(n)\n  }\n}", code: "TSL-E313", at: "4:5", was: "not a fresh temporary", says: `${PUSH}it is updated in a \`finally\` block at line 4` },
  { name: "a push in a loop over the list", program: `${FN}  const ys: number[] = [1]\n  for (const y of ys) {\n    if (y < n) ys.push(y + 1)\n  }\n  return ys.length\n}`, code: "TSL-E313", at: "4:16", was: "not a fresh temporary", says: `${PUSH}the update at line 4 is within a loop over the same value` },
  { name: "a sort of a local", program: "export function f(xs: readonly number[]): number[] {\n  const ys = [...xs]\n  ys.sort((a, b) => a - b)\n  return ys\n}", code: "TSL-E313", at: "3:3", was: "not a fresh temporary", says: "the model has this update only for a new value without a name: write it where the value is made (`[...xs].sort(…)`)" },
  { name: "a splice with a count that may be absent", program: "export function f(n: number | undefined): number {\n  const ys: number[] = [1, 2]\n  ys.splice(0, n)\n  return ys.length\n}", code: "TSL-E313", at: "3:3", was: "not a fresh temporary", says: "an argument of the update at line 3 is not always a `number`" },
]

/** What the study found wrong and is right by now: the program extracts. */
const TAKEN: readonly (readonly [string, string])[] = [
  ["both nils", "export const f = (x: number | null | undefined): number => x ?? 0"],
  ["an Error beside a push", `${FN}  const ys: number[] = []\n  ys.push(n)\n  if (n > 1) throw new Error("a")\n  return ys.length\n}`],
  ["`replace` with a callback", 'export const f = (s: string): string => s.replace(/a/g, (m) => m + "b")'],
  // What a message tells the user to write.
  ["a field that holds an arrow function", `${FN}  const o = { m: (k: number): number => k }\n  const g = o.m\n  return g(n)\n}`],
  ["a copy that is sorted where it is made", "export const f = (xs: readonly number[]): number[] => [...xs].sort((a, b) => a - b)"],
  ["a handler without a name", `export function f(n: number): string {\n  try {\n    if (n > 1) throw new Error("a")\n    return "b"\n  } catch {\n    return "c"\n  }\n}`],
]

async function read(program: string, files: Readonly<Record<string, string>> = {}): Promise<readonly { readonly code: string; readonly message: string; readonly hint?: string | undefined; readonly span: { readonly line: number; readonly column: number } }[]> {
  const dir = mkdtempSync(join(tmpdir(), "tsl-messages-"))
  try {
    writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "esnext", lib: ["ESNext"], strict: true, noUncheckedIndexedAccess: true, types: [], module: "esnext", moduleResolution: "bundler" }, include: ["*.ts"] }))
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
  it.each(ROWS)("$name", async ({ program, files, code, at, was, says }) => {
    const found = await read(program, files)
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
