import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { describe, expect, it } from "vitest"
import { documentedContracts, isProse, isSameCondition } from "../src/documented-contracts.ts"
import { extractTypeValid } from "../src/index.ts"
import { programConfig } from "./support/program-config.ts"

/* T-P6-697: a contract in the words of a comment, or in a declaration file, is named, and no input that it can forbid counts. */

async function read(files: string | Readonly<Record<string, string>>) {
  const dir = mkdtempSync(join(tmpdir(), "tslean-unread-contracts-"))
  try {
    writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true }, include: ["./*.ts"] }))
    for (const [name, text] of Object.entries(typeof files === "string" ? { "a.ts": files } : files)) {
      mkdirSync(dirname(join(dir, name)), { recursive: true })
      writeFileSync(join(dir, name), text)
    }
    const { program, unreadRequires } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir, schemaDomains: true })
    return {
      said: program.diagnostics.filter(({ code }) => /^TSL-E26/.test(code)).map(({ code, category, span, message }) =>
        `${span.file}:${String(span.line)}:${String(span.column)} ${code} ${category} ${/`(@.*?)`, and/.exec(message)?.[1] ?? message}`),
      unread: Object.fromEntries([...unreadRequires].map(([id, what]) => [id.slice(id.indexOf("#") + 1), what])),
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
const f = "export function f(n: number, a: number): number { return n + a }"
const comment = (text: string, line: number): string => `comment \`@requires ${text}\` on line ${String(line)}`

describe("a contract that is not read (T-P6-697)", { timeout: 120_000 }, () => {
  it("in the words of a comment is named, and the inputs of its function are not known", async () => {
    const rows: readonly (readonly [string, readonly string[], Readonly<Record<string, string>>])[] = [
      [`/** @requires n >= 1 */\n${f}`, ["a.ts:1:5 TSL-E264 advisory @requires n >= 1"], { f: comment("n >= 1", 1) }],
      [`// @requires n >= 1\n${f}`, ["a.ts:1:4 TSL-E264 advisory @requires n >= 1"], { f: comment("n >= 1", 1) }],
      [`/**\n * Adds.\n * @param n the first\n * @requires n >= 1\n *   && a >= 1\n * @returns the sum\n */\n${f}`, ["a.ts:4:4 TSL-E264 advisory @requires n >= 1 && a >= 1"], { f: comment("n >= 1 && a >= 1", 4) }],
      [`/** Adds. @require: n is positive */\n${f}`, ["a.ts:1:11 TSL-E264 advisory @requires n is positive"], { f: comment("n is positive", 1) }],
      [`/** @requires n >= 1 @ensures __result >= 1 */\n${f}`, ["a.ts:1:5 TSL-E264 advisory @requires n >= 1", "a.ts:1:22 TSL-E264 advisory @ensures __result >= 1"], { f: comment("n >= 1", 1) }],
      // A promise forbids no input.
      [`/** @ensures __result >= 1 */\n${f}`, ["a.ts:1:5 TSL-E264 advisory @ensures __result >= 1"], {}],
      [`${f} // @requires n >= 1`, [`a.ts:1:${String(f.length + 5)} TSL-E264 advisory @requires n >= 1`], { f: comment("n >= 1", 1) }],
      // Above a member only that member; above a class each of its functions; where the syntax tree shows no function, each of the file.
      ["export class A {\n  /** @requires k >= 1 */\n  m(k: number): number { return k }\n  o(k: number): number { return k }\n}", ["a.ts:2:7 TSL-E264 advisory @requires k >= 1"], { "A.m": comment("k >= 1", 2) }],
      ["/** @requires k >= 1 */\nexport class A {\n  m(k: number): number { return k }\n  o(k: number): number { return k }\n}", ["a.ts:1:5 TSL-E264 advisory @requires k >= 1"], { "A.constructor": comment("k >= 1", 1), "A.m": comment("k >= 1", 1), "A.o": comment("k >= 1", 1) }],
      [`${f}\n/** @requires n >= 1 */`, ["a.ts:2:5 TSL-E264 advisory @requires n >= 1"], { f: comment("n >= 1", 2) }],
    ]
    for (const [source, said, unread] of rows) expect(await read(`${source}\n`), source).toEqual({ said, unread })
  })

  it("counts wherever the word stands in a comment, and wherever its condition is", async () => {
    const rows: readonly (readonly [string, string, string, number])[] = [
      // Behind the word, in the next `//` line, below an empty line, in several lines.
      ["// @requires\n//   n >= 1", "4", "n >= 1", 1], ["// @requires\n//\n// n >= 1", "4", "n >= 1", 1], ["/**\n * @requires\n *\n * n >= 1\n */", "4", "n >= 1", 2], ["// @requires n >= 1 &&\n//   a >= 1", "4", "n >= 1 && a >= 1", 1], ["// @requires\r\n// n >= 1", "4", "n >= 1", 1], ["// @requires n >= 1 @returns x\n// or more", "4", "n >= 1", 1], ["// @requires n >= 1 &&\n// a >= 1 @returns x\n// or more", "4", "n >= 1 && a >= 1", 1],
      ["/** (@requires n >= 1) */", "6", "n >= 1)", 1], ["/** Adds.@requires n >= 1 */", "10", "n >= 1", 1], ["/** Reads {@requires n >= 1}. */", "12", "n >= 1}.", 1], ["/** `@REQUIRES n` */", "6", "n`", 1],
      // Words that nobody can tell from a condition.
      ["/** @requires a network */", "5", "a network", 1], ["/** @requires lodash */", "5", "lodash", 1], ["/** @requires n > 0. Then prose. */", "5", "n > 0. Then prose.", 1], ["/** @requires node >= 18 */", "5", "node >= 18", 1],
      // In the line of an annotation, and behind an `@` of something else.
      ["//@ ensures __result >= 1 // @requires n >= 1", "30", "n >= 1", 1], ["/*@__PURE__ @requires n >= 1 */", "13", "n >= 1", 1], ["//@ts-ignore @requires n >= 1", "14", "n >= 1", 1],
    ]
    for (const [text, column, said, line] of rows) expect(await read(`${text}\n${f}\n`), text).toEqual({ said: [`a.ts:${String(line)}:${column} TSL-E264 advisory @requires ${said}`], unread: { f: comment(said, line) } })
    expect(await read(`/** @requires */\n${f}\n`)).toEqual({ said: ["a.ts:1:5 TSL-E264 advisory @requires"], unread: { f: "comment `@requires` on line 1" } })
    // The word of an annotation itself is not named a second time.
    expect((await read(`/*@requires n >= 1 */\n${f}\n`)).said.map((line) => line.split(" ")[1])).toEqual(["TSL-E261"])
    // Where it stands at no function it can be meant for each.
    expect(await read(`${f}\n/** @requires a network */\n`)).toEqual({ said: ["a.ts:2:5 TSL-E264 advisory @requires a network"], unread: { f: comment("a network", 2) } })
  })

  it("is nothing where it is known to be no condition: a module, a version in the head of a file, another word, a text", async () => {
    const imported = `import { x } from "lodash"\nexport const y: number = x`
    const files = (text: string) => ({ "a.ts": text, "node_modules/lodash/package.json": '{ "name": "lodash", "types": "index.d.ts" }', "node_modules/lodash/index.d.ts": "export declare const x: number\n" })
    for (const name of ["module:n/a~b", "{@link module:n}", "`node:fs`", "./utils", "./utils.js.", "../x", "node:fs", "@scope/name", "lodash", "lodash."]) expect(await read(files(`${imported}\n/** @requires ${name} */\n${f}\n`)), name).toEqual({ said: [], unread: {} })
    const rows = [
      `/**\n * @file Things\n * @requires node >= 18\n */\n\n${f}`, `/** @packageDocumentation\n * @requires typescript ^5.2 */\n${f}`, `/** @file Things\n * @requires npm>=9.1 */\n${f}`,
      `/** @required n >= 1 */\n${f}`, `/** @requires-x n >= 1 */\n${f}`, `/** requires n >= 1 */\n${f}`, `${f}\nexport const s = "/** @requires n >= 1 */"`, `/** @param n >= 1 */\n${f}`,
    ]
    for (const source of rows) expect(await read(`${source}\n`), source).toEqual({ said: [], unread: {} })
  })

  it("is a condition where a module, a version or prose has one word too many, or speaks of a parameter", async () => {
    const rows: readonly (readonly [string, string, number])[] = [
      ["/**\n * @file Things\n * @requires n >= 18\n */", "n >= 18", 3], ["/**\n * @file Things\n * @requires a network\n */", "a network", 3], ["/** @requires ./utils && n > 0 */", "./utils && n > 0", 1], ["/** @requires node:fs and n */", "node:fs and n", 1],
      ["// @requires module:x\n// n > 0", "module:x n > 0", 1],
      // Behind the name of a module, also in words, and glued to it.
      ["/** @requires ./utils must not be empty */", "./utils must not be empty", 1], ["// @requires module:x\n// and a count from one on", "module:x and a count from one on", 1], ["/** @requires {@link module:x} first */", "{@link module:x} first", 1],
      ["/** @requires module:x,n>=1 */", "module:x,n>=1", 1], ["/** @requires ./utils&&n>=1 */", "./utils&&n>=1", 1], ["/** @requires a module:x */", "a module:x", 1],
      // Only a tool or a package has a version, with a comparison and nothing beside it.
      ...["count >= 1", "limit > 0", "this.size >= 1", "node >= 18, npm >= 9", "node >= 18 or so", "a node >= 18", "node 18", "node"].map((text) => [`/** @file Things\n * @requires ${text} */`, text, 2] as const),
    ]
    for (const [text, said, line] of rows) expect((await read(`${text}\n${f}\n`)).unread, text).toEqual({ f: comment(said, line) })
    // A parameter that has the name of a tool or a package, whole or in part.
    const lib = { "node_modules/path/package.json": '{ "name": "path", "types": "index.d.ts" }', "node_modules/path/index.d.ts": "export declare const x: number\n" }
    const imports = 'import { x } from "path"\nimport type { Of, Way } from "./b.ts"\nexport const y: number = x\nexport type Z = Of | Way\n'
    const other = "export interface Of { readonly inner: { readonly path: string; readonly node: number } }\nexport type Way = { readonly path: \"up\" } | { readonly path: \"down\"; readonly far: number }\n"
    const texts = ["path", "path >= 1", "node >= 18"]
    /** What is said of three functions with this parameter, each below one of the texts. */
    const of = async (parameter: string, below = texts) => {
      const { said, unread } = await read({ ...lib, "b.ts": other, "a.ts": imports + below.map((text, i) => `/** @module a\n * @requires ${text} */\nexport function h${String(i)}(${parameter}): number { return 1 }\n`).join("") })
      expect(said, parameter).toHaveLength(Object.keys(unread).length)
      return Object.values(unread)
    }
    for (const parameter of ["n: number", "o: { readonly way: string }"]) expect(await of(parameter), parameter).toEqual([])
    for (const parameter of ["{ path, node }: { readonly path: string; readonly node: number }", "{ path: p, node: n }: { readonly path: string; readonly node: number }", "o: Of", "os: readonly Of[]"]) {
      expect(await of(parameter), parameter).toEqual(texts.map((text, i) => comment(text, 6 + 3 * i)))
    }
    // Its name is only in the source, or is the field that tells the variants of a union apart.
    for (const parameter of ["{ way: path }: { readonly way: string }", "w: Way"]) expect(await of(parameter, texts.slice(0, 2)), parameter).toEqual([comment("path", 6), comment("path >= 1", 9)])
    expect(await of("node: number", ["Node >= 1", "npm >= 9"])).toEqual([comment("Node >= 1", 6)])
    expect(await of("n: number", ["path must not be empty", "path is absolute"])).toEqual([comment("path must not be empty", 6), comment("path is absolute", 9)])
    const own = "export function g(lodash: boolean): number { return lodash ? 1 : 0 }"
    expect((await read({ "a.ts": `import type { X } from "lodash"\nexport type Y = X\n/** @requires lodash */\n${own}\n`, "node_modules/lodash/package.json": '{ "name": "lodash", "types": "index.d.ts" }', "node_modules/lodash/index.d.ts": "export type X = number\n" })).unread).toEqual({ g: comment("lodash", 3) })
  })

  it("is settled by an annotation that says the same, or by any where the comment has only prose, and stays beside another", async () => {
    for (const [said, read1] of [["n >= 1.", "n>=1"], ["positive numbers", "n > 0"], ["", "n > 0"], ["n >= 1.5;", "n >= 1.5"]]) expect(await read(`/** @requires ${said!} */\n//@ requires ${read1!}\n${f}\n`), said).toEqual({ said: [], unread: {} })
    for (const [said, read1] of [["n >= 2", "n >= 1"], ["n >= 15", "n >= 1.5"], ["n >= 1", "n >= 1 && a >= 1"], ["n >= 1 && a >= 1", "n >= 1"], ["n >= 1 Then prose", "n >= 1"], ["isPositive(n)", "n > 0"], ["a", "n > 0"],
      ["n is positive", "n > 0"], ["2 positive numbers", "n > 0"], ["n % 2 = 0", "n > 0"], ["n ∈ [2, 10]", "n > 0"], ["the first ≡ the second", "n > 0"], ["n => 1", "n > 0"], ["a positive number", "n > 0"], ["result is positive", "n > 0"]]) {
      expect(await read(`/** @requires ${said!} */\n//@ requires ${read1!}\n${f}\n`), said).toEqual({ said: [`a.ts:1:5 TSL-E264 advisory @requires ${said!}`], unread: { f: comment(said!, 1) } })
    }
    expect((await read(`// @requires n >= 1\n// a >= 1\n//@ requires n >= 1\n${f}\n`)).unread).toEqual({ f: comment("n >= 1 a >= 1", 1) })
    // A field of a parameter is no word of prose, wherever its type stands.
    const field = async (text: string) => (await read({ "b.ts": "export interface Of { readonly size: number }\n", "a.ts": `import type { Of } from "./b"\n/** @requires ${text} */\n//@ requires n > 0\nexport function h(o: Of, n: number): number { return o.size }\n` })).unread
    expect([await field("a positive size"), await field("a positive extent")]).toEqual([{ h: comment("a positive size", 2) }, {}])
    // An annotation with another tag, or of another function, settles nothing.
    expect((await read(`/** @requires n is positive */\n//@ ensures __result === n + a\n${f}\n//@ requires n > 0\nexport function g(n: number): number { return n }\n`)).unread).toEqual({ f: comment("n is positive", 1) })
    // Of two comments the first is quoted.
    expect((await read(`/** @requires n >= 2 @requires a >= 3 */\n${f}\n`)).unread).toEqual({ f: comment("n >= 2", 1) })
    // An annotation that is not read comes first in the row of the function.
    expect((await read(`/** @requires n >= 2 */\n//@ requires n >=\n${f}\n`)).unread).toEqual({ f: "`//@ requires`" })
  })

  it("in a declaration file of the project is named, and in one of a package not", async () => {
    const declared = "//@ requires n >= 1\nexport declare function g(n: number): number\n/** @requires n >= 1 */\nexport declare function h(n: number): number\n"
    const none = "TSL-E261 error Spec annotation is not attached to a function: it stands in a declaration file, of which nothing is extracted"
    const files = { "a.ts": `import type { g } from "p"\nexport type G = typeof g\n${f}\n`, "d.d.ts": declared, "node_modules/p/package.json": '{ "name": "p", "types": "index.d.ts" }', "node_modules/p/index.d.ts": declared }
    expect(await read(files)).toEqual({ said: [`d.d.ts:1:1 ${none}`, "d.d.ts:3:5 TSL-E264 advisory @requires n >= 1"], unread: {} })
  })
})

describe("what the words of a comment say (T-P6-697)", () => {
  it("is prose only without a digit, a sign, a call, a name alone, a parameter and the result", () => {
    const names = new Set(["n"])
    for (const text of ["a > b", "a<b", "a === b", "a = b", "a != b", "!done", "a && b", "a || b", "a ≥ b", "a ∈ b", "a ≡ b", "a ⩾ b", "a => b", "a -> b", "it is so that (!done)", "isOk(it)", "x instanceof Y", "ok", "o.ok", "xs[0].ok", "at least 2", "n is positive", "result is positive"]) expect(isProse(text, names), text).toBe(false)
    for (const text of ["", "wow !", "a, b & c", "a positive number", "no result", "note it"]) expect(isProse(text, names), text).toBe(text !== "no result")
  })

  it("is compared token by token", () => {
    for (const [a, b] of [["n>=1", "n >= 1;"], ["s === 'a b'", "s==='a b'"], ["n >= 1. ", "n >= 1"]]) expect(isSameCondition(a!, b!), a).toBe(true)
    for (const [a, b] of [["n >= 15", "n >= 1.5"], ["s === 'a b'", "s === 'ab'"], ["n >= 1", "n >= 1 && a"], ["n1 > 0", "n > 0"], ["typeof n", "typeofn"]]) expect(isSameCondition(a!, b!), a).toBe(false)
  })

  it("ends at the next tag and with the comment", () => {
    expect(documentedContracts("/**\r\n * @requires n >= 1\r\n *\r\n * && a\r\n * @returns x */").map(({ text }) => text)).toEqual(["n >= 1 && a"])
    expect(documentedContracts("/* @exact p\n@Ensures x > 1*/").map(({ tag, text }) => [tag, text])).toEqual([["exact", "p"], ["ensures", "x > 1"]])
  })

  it("is read in time in proportion to the length of the comment", () => {
    const timeOf = (text: string): number => {
      const from = process.hrtime.bigint()
      expect(documentedContracts(text).length).toBeGreaterThan(0)
      return Number(process.hrtime.bigint() - from) / 1e6
    }
    for (const run of [" ", "*", "\n", " *\n", "/", "a", "@", "x.@requires "]) expect(timeOf(`/* @requires n${run.repeat(200_000 / run.length)}. */`), JSON.stringify(run)).toBeLessThan(10_000)
  })
})
