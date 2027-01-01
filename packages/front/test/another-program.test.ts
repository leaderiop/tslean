import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterAll, describe, expect, it } from "vitest"

import { runCommand } from "../../../tests/support/run-command.mjs"
import { extractTypeValid } from "../src/extract.ts"
import { withProject } from "../src/project.ts"
import { shareChecker } from "./support/kept-checker.ts"
import { programConfig } from "./support/program-config.ts"
import { WrittenFiles } from "./support/written-files.ts"

shareChecker()

/** T-P6-821: the compiler drops the parentheses around an assertion, and what then stands side by side can be another program. Each program is run
 * twice: as the compiler writes it, and as the source means it, which Node finds by taking the types out and leaving the parentheses. */

const directories: string[] = []
afterAll(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
})
const newDirectory = (name: string): string => {
  const directory = mkdtempSync(join(tmpdir(), name))
  directories.push(directory)
  return directory
}

/** The programs `p<index>.ts` of many rows, in one folder. */
class Programs {
  readonly #files: WrittenFiles
  constructor(name: string) {
    this.#files = new WrittenFiles(name)
  }
  write(name: string, text: string): void {
    this.#files.write(name, text)
  }
  /** From here on the project has the programs `p<index>.ts` of these numbers, and no other: what an earlier row left is not in it. */
  choose(indices: Iterable<number>, options: object): void {
    this.write("tsconfig.json", programConfig({ compilerOptions: { ...options, rootDir: ".", outDir: "out" }, files: [...indices].map((index) => `p${index}.ts`) }))
  }
  /** The codes of the chosen programs that the front end refuses. */
  refusals(): ReadonlyMap<number, string> {
    return withProject({ repoRoot: this.#files.root, tsconfig: "tsconfig.json" }, ({ errors }) => new Map(errors.map(({ code, span }) => [Number(/^p(\d+)\.ts$/.exec(span.file)![1]), code])))
  }
  /** The JavaScript of each chosen program, written by the compiler now. */
  compiled(): ReadonlyMap<number, string> {
    const emitted = runCommand(process.execPath, [TSC, "-p", this.#files.root, "--listEmittedFiles"]).stdout.matchAll(/^TSFILE: .*\/p(\d+)\.js\r?$/gm)
    return new Map([...emitted].map(([, index]) => [Number(index), readFileSync(join(this.#files.root, `out/p${index}.js`), "utf8")]))
  }
}

const TSC = fileURLToPath(new URL("../../../node_modules/typescript/bin/tsc", import.meta.url))
const HEAD = `let x: any = 3, y: any = 2
const o: any = { q: 8, m: () => 5 }, n: any = undefined
const g = (): any => C
class C { q = 9 }
Function.prototype.toString = () => "a function"
`
/** What each program of stdin gives, by its name, with what it leaves in its variables. One whose loading fails gives the kind of the error. Node loads them from memory, a
 * `.ts` as it loads a file of that name. */
const RUN = `
  const { readFileSync } = await import("node:fs"); const { registerHooks } = await import("node:module")
  const shown = (value) => { try { return String(typeof value === "object" && value !== null ? JSON.stringify(value) : Object.is(value, -0) ? "-0" : value) } catch (error) { return error.name } }
  const programs = JSON.parse(readFileSync(0, "utf8"))
  const formatOf = (url) => url.endsWith(".ts") ? "module-typescript" : "module"
  registerHooks({
    resolve: (name, context, next) => name.startsWith("program:") ? { url: name, format: formatOf(name), shortCircuit: true } : next(name, context),
    load: (url, context, next) => url.startsWith("program:") ? { format: formatOf(url), source: programs[url.slice(8)], shortCircuit: true } : next(url, context),
  })
  const given = {}
  for (const name of Object.keys(programs).sort()) {
    let value
    try { const { h, left } = await import("program:" + name); try { value = await h(); value = value?.next === undefined ? shown(value) : shown((await value.next()).value) } catch (error) { value = "throws " + (error instanceof Error ? error.name : shown(error)) } value += " " + shown(left()) } catch (error) { value = error.name }
    given[name.slice(1, -3)] = value
  }
  console.log(JSON.stringify(given))`

const many = new Programs("tsl-another-")

/** The programs that run as another one and are not refused, those that run as the source means and are refused, and how many run as another one. One
 * that TypeScript refuses is not asked about. */
function differences(asked: readonly string[], options: object = {}): { readonly missed: readonly string[]; readonly refused: readonly string[]; readonly others: number } {
  const all = { target: "es2024", module: "esnext", moduleResolution: "bundler", strict: true, types: [], ...options }
  const texts = asked.map((text) => `${HEAD}${text}\nexport const left = (): any => [x, y, o.q]\nvoid [C, g, n]\n`)
  many.write("package.json", '{ "type": "module" }')
  texts.forEach((text, index) => many.write(`p${index}.ts`, text))
  const refusals = (indices: readonly number[]): ReadonlyMap<number, string> => {
    many.choose(indices, all)
    return many.refusals()
  }
  let indices: readonly number[] = asked.map((_, index) => index)
  let ours = refusals(indices)
  // TypeScript looks for the errors of types when no error of the syntax is left.
  for (let round = 0; round < 3 && [...ours.values()].includes("TSL-E001"); round++) {
    const before = ours
    indices = indices.filter((index) => before.get(index) !== "TSL-E001")
    ours = refusals(indices)
  }
  expect([...new Set(ours.values())].filter((code) => code !== "TSL-E015")).toEqual([])
  expect(indices.length).toBeGreaterThan(asked.length * 0.6)
  const compiled = many.compiled()
  const run = (ending: string, textOf: (index: number) => string): Readonly<Record<string, string>> => JSON.parse(runCommand(process.execPath, ["--no-warnings", "--experimental-strip-types", "--input-type=module", "-e", RUN], { input: JSON.stringify(Object.fromEntries(indices.map((index) => [`p${index}.${ending}`, textOf(index)]))) }).stdout) as Record<string, string>
  // Node takes every form of an assertion out but this one, and does not read `accessor`, which is a field for the value.
  const meant = run("ts", (index) => texts[index]!.replaceAll("<any>", "     ").replaceAll("accessor ", ""))
  const written = run("js", (index) => compiled.get(index)!)
  const isOther = (index: number): boolean => meant[index] !== written[index]
  for (const given of [meant, written]) expect(Object.keys(given)).toHaveLength(indices.length)
  return {
    missed: indices.filter((index) => isOther(index) && !ours.has(index)).map((index) => `${asked[index]} => ${written[index]}`),
    refused: indices.filter((index) => !isOther(index) && ours.has(index)).map((index) => asked[index]!),
    others: indices.filter(isOther).length,
  }
}

const VALUES = [
  "x", "-x", "+x", "--x", "++x", "- -x", "- --x", "-x!", "x--", "!x", "~x", "typeof x", "-1", "1", "1.5", "'s'", "`t`", "/a/g", "x + 1", "x ** 2", "x ?? y", "x || y", "x < y", "(x, y)", "(x ? x : y)", "(-x)", "o.q", "-o.q", "o?.q", "n?.q", "n?.q.r", "g()", "n?.()", "o.m()",
  "o.m", "new C()", "(() => 1)", "(z => z)", "(function () { return 1 })", "{ q: 1 }", "[x]", "null", "undefined",
]
const ASSERTIONS: ReadonlyArray<(value: string) => string> = [(value) => `(${value} as any)`, (value) => `(${value} satisfies any)`, (value) => `((${value}) as any)`, (value) => `((${value} as any) as any)`, (value) => `(${value} as any)!`, (value) => `(<any>${value})`]
const returned = (text: string): string => `export function h(): any { return ${text} }`

describe("the parentheses of an assertion are gone, and the program is refused exactly when it is another one", () => {
  const PLACES: ReadonlyArray<(value: string) => string> = [
    (value) => `-${value}`, (value) => `+${value}`, (value) => `- -${value}`, (value) => `-+${value}`, (value) => `!${value}`, (value) => `typeof ${value}`, (value) => `x - ${value}`, (value) => `x + ${value}`, (value) => `${value} - x`, (value) => `${value} ** x`,
    (value) => `x / ${value}`, (value) => `${value} ?? x`, (value) => `x || ${value}`, (value) => `${value} ? 1 : 2`, (value) => `${value}?.q`, (value) => `o[${value}]`, (value) => `\`\${${value}}\``, (value) => `(() => ${value})()`,
    (value) => `new ${value}()`, (value) => `new ${value}`, (value) => `${value}()`, (value) => `${value}.q`, (value) => `${value}.q.r`, (value) => `${value}[0]`, (value) => `${value} * x`, (value) => `x * ${value}`, (value) => `x < ${value}`, (value) => `[...${value}]`,
  ]
  // Each group of places has the time of a test for itself. The signs, and with them every program that is another one, stand in the first.
  const GROUP = 6
  it.each(PLACES.flatMap((_, index) => (index % GROUP === 0 ? [index] : [])))("an expression in each place of an expression, from place %i on", (from) => {
    const programs = PLACES.slice(from, from + GROUP).flatMap((place) => VALUES.flatMap((value) => ASSERTIONS.map((assertion) => returned(place(assertion(value))))))
    const { missed, refused, others } = differences(programs)
    expect({ missed, refused }).toEqual({ missed: [], refused: [] })
    expect(others).toBe(from === 0 ? 90 : 0)
  })

  it("what stands first in a statement", () => {
    const FIRST = ["class {}", "class K {}", "class K { static q = 1 }", "function () {}", "function k() {}", "{}", "{ q: 1 }", "() => 1", "async () => 1"]
    const AFTER = [".q", "?.q", ".q = 1", "('a')", "\n(1)", "\n[0]", ", 1", ""]
    const programs = FIRST.flatMap((first) => AFTER.flatMap((after) => ASSERTIONS.filter((_, index) => index !== 2).map((assertion) => `export function h(): any { ;${assertion(first)}${after}; return x }`)))
    const { missed, refused, others } = differences(programs)
    // A class with a name is a declaration then, and the program another one, also where the value is the same.
    expect({ missed, refused: refused.filter((text) => !/class K/.test(text)) }).toEqual({ missed: [], refused: [] })
    expect(others).toBeGreaterThan(20)
  })

  it.each([{}, { removeComments: true }, { target: "es2016" }])("a comment between two signs: %j", (options) => {
    const COMMENTS = ["", " ", "/* a */", "/*! a */", "/* a\n */", "// a\n"]
    const OVER: ReadonlyArray<(value: string, comment: string) => string> = [
      (value, comment) => `(${comment} ${value} as any)`, (value, comment) => `${comment} (${value} as any)`, (value, comment) => `(<any>${comment} ${value})`, (value, comment) => `((${comment} ${value}) as any)`, (value, comment) => `(${comment} (${value} as any) as any)`,
      (value, comment) => `((${comment} ${value} as any) as any)`, (value, comment) => `(${value} as any ${comment})`, (value, comment) => `(${comment} ${value})`, (value, comment) => `(${value} ${comment} as any)`,
    ]
    const programs = ["-", "+", "!", "x -", "x +"].flatMap((sign) => ["-x", "+x", "--x", "++x", "x"].flatMap((value) => OVER.flatMap((over) => COMMENTS.map((comment) => returned(`${sign}${over(value, comment)}`)))))
    const { missed, refused, others } = differences(programs, options)
    expect({ missed, refused }).toEqual({ missed: [], refused: [] })
    expect(others).toBeGreaterThan(50)
  })

  it.each<[object, number, number]>([[{}, 0, 6], [{}, 6, 11], [{ removeComments: true }, 0, 11], [{ target: "es2017" }, 0, 11], [{ target: "es2016" }, 0, 11]])("a comment in the parentheses, behind `return`, `yield` and `throw`: %j, from value %i on", (options, from, to) => {
    const COMMENTS: ReadonlyArray<(value: string) => string> = [
      (value) => `(/* a\n */ ${value} as any)`, (value) => `(/* a */ ${value} as any)`, (value) => `(/* a */\n ${value} as any)`, (value) => `(\n/* a */ ${value} as any)`, (value) => `(// a\n ${value} as any)`, (value) => `(/* a\n */ // b\n ${value} as any)`,
      (value) => `(/* a */ /* b\n */ ${value} satisfies any)`, (value) => `((/* a\n */ ${value}) as any)`, (value) => `(/* a\n */ (${value}) as any)`, (value) => `(/* a\n */ (/* b */ ${value} as any) as any)`, (value) => `(/* a */ (/* b\n */ ${value} as any) as any)`,
      (value) => `(/* a\n */ ${value})!`, (value) => `(${value} as any /* a\n */)`, (value) => `(${value} /* a\n */ as any)`, (value) => `(/* a\r */ ${value} as any)`, (value) => `(/* a\u2028 */ ${value} as any)`, (value) => `(/* // */ ${value} as any)`, (value) => `(/* a * /\n */ ${value} as any)`,
    ]
    const BEHIND: ReadonlyArray<(value: string) => string> = [
      (value) => returned(value), (value) => returned(`${value} + 1`), (value) => returned(`${value}.q + 1`), (value) => returned(`${value} ? 1 : 2`), (value) => returned(`[${value}]`), (value) => returned(`1 + ${value}`), (value) => returned(`(${value} + 1 as any)`), (value) => returned(`${value}?.q + 1`),
      (value) => returned(`(${value})`), (value) => `export function h(): any { throw ${value} }`, (value) => `export function h(): any { throw ${value} + 1 }`, (value) => `export function* h(): any { yield ${value} }`, (value) => `export const h = (): any => ${value}`, (value) => `export function h(): any { x = ${value}; return }`,
      (value) => `export const h = async (): Promise<any> => ${value}`, (value) => `export const h = async (): Promise<any> => ${value} + 1`, (value) => `export async function h(): Promise<any> { return await ${value} }`, (value) => `export async function h(): Promise<any> { const r = await ${value}; return r }`,
      (value) => `export async function* h(): any { yield ${value} }`, (value) => `export async function* h(): any { return ${value} }`, (value) => `export async function* h(): any { const r = await ${value}; yield r }`, (value) => `export async function* h(): any { throw ${value} }`,
      (value) => `export function* h(): any { yield* [${value}] }`, (value) => `export function* h(): any { const r = (q: any) => { return ${value} }; yield r(1) }`, (value) => `export async function* h(): any { const r = async () => ${value}; yield await r() }`,
    ]
    const IN_THEM = ["x", "-x", "x + 1", "o.q", "o?.q", "o.m()", "{ q: 1 }", "`t`", "new C()", "(x)", "(z: any) => z"]
    const programs = BEHIND.flatMap((behind) => COMMENTS.flatMap((comment) => (Object.keys(options).length === 0 ? IN_THEM.slice(from, to) : ["x", "x + 1", "o?.q"]).map((value) => behind(comment(value)))))
    const { missed, refused, others } = differences([...programs, ...COMMENTS.map((comment) => `export function* h(): any { yield* ${comment("[x]")} }`)], options)
    // For a target below ES2020 the compiler makes a test of a `?.`, with parentheses of its own around what it asks. Whether it writes a `return` for
    // the body of an arrow function depends on the whole function and on the target.
    const isKnown = (text: string): boolean => (Object.hasOwn(options, "target") && text.includes("?.")) || / => (?!\{)/.test(text)
    expect(IN_THEM.length).toBe(11)
    expect({ missed, refused: refused.filter((text) => !isKnown(text)) }).toEqual({ missed: [], refused: [] })
    if (Object.hasOwn(options, "removeComments")) expect(others).toBe(0)
    else expect(others).toBeGreaterThan(200)
  })
})

it.each([
  ["export const f = (n: number): number => -(-n as number)", "1:41", "a second sign under an assertion, which becomes `--` or `++`", "Leave the assertion out, or give the value a name first."],
  ["export function f(n: number): number {\n  return (/* one\n  two */ n as number)\n}", "2:3", "a comment of several lines under an assertion behind `return`, `yield`, `throw` or `=>`, which can then end before the value", "Put the comment above the statement, or write it with `//`."],
  [";(class K { static q = 1 } as any).q = 2\nexport {}", "1:3", "a class under an assertion at the start of a statement", "Give the class a name in a statement of its own."],
])("the message: %s", (text, place, what, hint) => {
  const root = newDirectory("tsl-another-")
  writeFileSync(join(root, "a.ts"), `${text}\n`)
  writeFileSync(join(root, "tsconfig.json"), programConfig({ compilerOptions: { target: "es2024", module: "esnext", moduleResolution: "bundler", strict: true, types: [] }, files: ["a.ts"] }))
  expect(withProject({ repoRoot: root, tsconfig: "tsconfig.json" }, ({ errors }) => errors.map(({ code, message, span, hint: way }) => `${code} ${span.file}:${span.line}:${span.column} ${message} ${way}`))).toEqual([
    `TSL-E015 a.ts:${place} Syntax that the compiler turns into another program: ${what}. Node runs that one, or loads nothing of this file. ${hint}`,
  ])
})

it.each<[string, readonly string[], object]>([
  ["a test of `?.` and `??`", ["(z?.q ?? 0)", "(o.q?.r ?? o.q)", "(g()?.prototype ? 1 : 2)"], { target: "es2019" }],
  ["a class with a static field", ["new (class { static s = 1; r = 1 })().r", "(class { static { x = 4 } }, 1)", "(class { static #s = 1; static t() { return this.#s } }).t()"], { target: "es2021" }],
  ["a class with an accessor", ["[class { static accessor s = 1 }].length"], { target: "es2024" }],
  ["a class whose field has a computed name", ["(class { [x] = 1; static s = 1 }).s"], { target: "esnext", useDefineForClassFields: false }],
])("the body of an arrow function in which the compiler needs a variable: %s", (_, parts, options) => {
  const PARAMETERS = ["z: any", "z: any = o.q?.r", "{ z, ...r }: any"]
  const programs = PARAMETERS.flatMap((parameter) => parts.flatMap((part) => [`(/* a\n */ x as any) + ${part}`, `(/* a\n */ x as any) ? ${part} : 1`, `(/* a\n */ x as any)`, `x + ${part}`].map((body) => `const r = (${parameter}): any => ${body}\n${returned("r({ z: 1, q: 2 })")}`)))
  const { missed, refused, others } = differences(programs, options)
  expect({ missed, refused: refused.filter((text) => !text.includes("=> (/*")) }).toEqual({ missed: [], refused: [] })
  expect(others).toBeGreaterThan(0)
})

describe("a comment on a line of its own, without an assertion", () => {
  const COMMENTS = ["", "\n", "\n// a\n", "\n/* a */\n", "\n/* a */ ", "\n/* a\n */ ", "/* a */ ", "/* a\n */ ", "// a\n", "/* a */\n", "/* a */\n/* b */ ", "// a\n// b\n", "/* a\n */\n// b\n", "/* a\n// b */ ", "\r\n// a\r\n", "\u2028// a\n"]
  const PARTS = [
    "1", "(z?.q.r ?? 0)", "(o.q?.r ? 1 : 2)", "(o.f?.() ? 1 : 2)", "(o.z ?? 1)", "(o.q ||= 1)", "(o.q ??= 1)", "(o.q &&= 1)", "(o[x] **= 1)", "(x **= 1)", "({ ...o, a: 1 }).a", "((v: any) => v?.q.r ?? 1)(o)", "[class {}].length", "(class { static s = 1 }).s",
    "new (class { #s = 1; m() { return this.#s } })().m()", "[class { m() { return o.q?.r ?? 1 } }].length", "(function () { return o.q?.r ?? 1 })()", "`${o.q}`.length", "(1 as any as { q?: 1 }).q",
    "Object.keys({ [o.z?.q.r ?? 'k']() { return 1 } }).length", "Object.keys({ get [o.z?.q.r ?? 'k']() { return 1 } }).length", "Object.keys({ ['k']() { return o.z?.q } }).length",
  ]
  /** What the compiler writes in another way for a lower target. It does without a variable for some uses, which are refused too. */
  const MAY_NEED = /\?[.?]|class|\.\.\.|\*\*=|\|\|=|&&=/
  it.each<[object, number]>([[{ target: "es2016" }, 50], [{ target: "es2019" }, 100], [{ target: "es2021" }, 15], [{ target: "es2022" }, 0], [{ target: "es2019", removeComments: true }, 0], [{}, 0]])("before the body of an arrow function: %j", (options, least) => {
    const programs = ["z: any", "z: any = o.q?.r", "{ z, ...r }: any"].flatMap((parameter) => ["", "async "].flatMap((async) => PARTS.flatMap((part) => (JSON.stringify(options) === '{"target":"es2019"}' ? COMMENTS : COMMENTS.slice(0, 4)).map((comment) => `const r = ${async}(${parameter}): ${async === "" ? "any" : "Promise<any>"} =>${comment}x + ${part}\n${returned("r({ z: 1, q: 2 })")}`))))
    const { missed, refused, others } = differences(programs, options)
    expect({ missed, refused: refused.filter((text) => !MAY_NEED.test(text)) }).toEqual({ missed: [], refused: [] })
    if (least === 0) expect({ others, refused }).toEqual({ others: 0, refused: [] })
    else expect(others).toBeGreaterThan(least)
  })

  it.each<[object, number]>([[{ target: "es2016" }, 15], [{ target: "es2021" }, 15], [{ target: "es2022" }, 0]])("before the body of an arrow function with a private name: %j", (options, least) => {
    const PRIVATE = ["z.#x", "mk().#x", "z.#x++", "++mk().#x", "(mk().#x += 1)", "(z.#x ??= 1)", "(z.#x **= 2)", "P.#s++", "z.#m()", "mk().#m()", "mk().#m`a`", "([mk().#x] = [1]).length", "({ a: mk().#x } = { a: 1 }).a", "(#x in z ? 1 : 2)"]
    const programs = PRIVATE.flatMap((part) => ["", "\n// a\n", "\n/* a\n */ "].map((comment) => `class P { #x: any = 1; static #s = 1; #m(..._: any[]): any { return 1 }; static t(mk: () => P): any { return (z: P): any =>${comment}x + ${part} } }\n${returned("P.t(() => new P())(new P())")}`))
    const { missed, refused, others } = differences(programs, options)
    expect({ missed, refused: refused.filter((text) => !text.includes("=>\n/")) }).toEqual({ missed: [], refused: [] })
    if (least === 0) expect({ others, refused }).toEqual({ others: 0, refused: [] })
    else expect(others).toBeGreaterThan(least)
  })

  it.each(["es2016", "es2017", "es2019", "es2020"])("behind `await` and `delete`, for the target %s", (target) => {
    const IN: ReadonlyArray<(text: string) => string> = [
      (text) => `export async function h(): Promise<any> { const r = ${text}; return r }`, (text) => `export async function h(): Promise<any> { return ${text} }`, (text) => `export async function h(): Promise<any> { return [${text}] }`, (text) => `export async function h(): Promise<any> { throw ${text} }`,
      (text) => `export async function* h(): any { const r = ${text}; yield r }`, (text) => `export const h = async (): Promise<any> => ${text}`,
    ]
    const WORDS: ReadonlyArray<(comment: string) => string> = [(comment) => `await${comment}x`, (comment) => `await${comment}(x as any)`, (comment) => `await${comment}g()`, (comment) => `delete${comment}o.q`, (comment) => `delete${comment}o?.q`, (comment) => `delete${comment}(o?.q as any)`, (comment) => `delete${comment}o.z?.q`]
    const programs = IN.flatMap((place) => COMMENTS.flatMap((comment) => WORDS.map((word) => place(word(comment === "" ? " " : comment)))))
    const { missed, refused, others } = differences(programs, { target })
    // A comment behind `delete` does no harm within brackets, or in the call that a generator makes of its values. The compiler takes U+2028 for no line break here.
    expect({ missed, refused: refused.filter((text) => !/delete|\u2028/.test(text)) }).toEqual({ missed: [], refused: [] })
    if (target === "es2020") expect({ others, refused }).toEqual({ others: 0, refused: [] })
    else expect(others).toBeGreaterThan(20)
  })
})

it.each<[string, number]>([["es2016", 50], ["es2017", 20], ["es2018", 0], ["es2022", 0]])("an `await` in the computed name of a method, for the target %s", (target, least) => {
  const AROUND: ReadonlyArray<(text: string) => string> = [
    (text) => `export async function h(): Promise<any> { return ${text} }`, (text) => `export async function* h(): any { const r = ${text}; yield r }`, (text) => `export const h = async (): Promise<any> => ${text}`, (text) => `export async function h(): Promise<any> { return await (async () => ${text})() }`,
    (text) => `export const h = { async m(): Promise<any> { return ${text} } }.m`,
  ]
  const METHODS = ["", "async ", "*", "async *", "get "]
  const programs = AROUND.flatMap((around) => ["x", "await x", "'a' + (await x)", "await (async () => await x)()"].flatMap((name) => [
    ...METHODS.flatMap((kind) => [`Object.keys({ ${kind}[${name}]() { return 1 as any } }).join()`, `Object.getOwnPropertyNames(class { static ${kind}[${name}]() { return 1 as any } }).sort().join()`]),
    `Object.keys(Object.getOwnPropertyDescriptors(class { static accessor [${name}] = 1 })).sort().join()`,
    `Object.keys({ [${name}]: 1 }).join()`, `Object.keys({ [${name}]: async () => await x }).join()`, `Object.keys({ async *m() { await x; yield 1 } }).join() + (${name})`,
  ]).map(around))
  const { missed, refused, others } = differences(programs, { target })
  expect({ missed, refused }).toEqual({ missed: [], refused: [] })
  if (least === 0) expect(others).toBe(0)
  else expect(others).toBeGreaterThan(least)
})

/** This asks the compiler and no list of ours: a comment stands in each gap of each program, and whatever makes the line of a word end before its value
 * in the JavaScript has to be refused. A new version of TypeScript is asked the same. */
describe("no word of the JavaScript ends its line before its value", () => {
  // The rows ask about the same programs for other targets.
  const inGaps = new Programs("tsl-words-")
  const PLACES: ReadonlyArray<(value: string) => string> = [
    (value) => `export function f(): any { if (x) throw ${value}; return (z: any) => ${value} }`, (value) => `export const f = async (z: any = o.q?.r, { a, ...b }: any = {}): Promise<any> => [${value}, a, b]`,
    (value) => `export async function* f(): any { const r = yield ${value}; return await r }`, (value) => `export class F { static r: any = ${value}; async n(): Promise<any> { for (const z of o) { if (z) continue; else break } return await (${value}) } }`,
    (value) => `export class F { #p: any = x; m(): any { return (z: F): any => [z.#p, ${value}, z.#p++] } }`,
  ]
  const IN_THEM = [
    "x", "(x as any)", "(<any>x)", "x!", "o?.q", "o.q?.r", "o.f?.()", "(o.q ?? y)", "(o.q ??= x)", "(o.q **= x)", "{ ...o, a: x }.a", "(class { static s = x })", "(class { #p = x; m() { return this.#p } })", "(class K { static accessor s = x })", "(class K { accessor s = x })", "((z: any) => o.q?.r)", "(async () => await x)", "(async (z: any) => (await z)?.q)",
    "(async function* () { yield* x; await x; return x })", "`a${x}b`", "(x ? y : o.q?.r)", "-x", "typeof x", "delete o.q", "delete o?.q", "new B(x)", "new (B as any)()", "g(x)", "<T,>(z: T) => z", "{ [o.q?.r ?? x]() {} }",
  ]
  const WORD = /\b(?:return|throw|yield|break|continue|async)\b(?:[^\S\n\r]|\/\*(?:(?!\*\/)[^\n\r])*\*\/)*(?:\/\/|\/\*(?:(?!\*\/)[^\n\r])*[\n\r]|[\n\r])(?:\s|\/\*[^]*?\*\/|\/\/.*)*(?![;}\s/])/
  const TOKENS = /\s+|`(?:\\.|[^`])*`|#?[\w$]+|\.\.\.|\*\*=|\?\?=|=>|\?\?|\?\.|[^]/g
  it.each<[object, number]>([[{ target: "es2016" }, 50], [{ target: "es2019" }, 30], [{ target: "es2022" }, 10], [{ target: "esnext", module: "commonjs", useDefineForClassFields: false }, 0]])("with %j", (options, least) => {
    const gaps = PLACES.flatMap((place) => IN_THEM.flatMap((value) => {
      const text = place(value)
      let end = 0
      return text.match(TOKENS)!.flatMap((token) => {
        end += token.length
        return /^\s/.test(token) ? [] : ["\n// c\n", "/* c\n */"].map((comment) => `${text.slice(0, end)} ${comment}${text.slice(end)}`)
      })
    }))
    const programs = [...new Set(gaps)].filter((text) => !WORD.test(text))
    programs.forEach((text, index) => inGaps.write(`p${index}.ts`, `declare const x: any, y: any, o: any, g: any, B: any\n${text}\n`))
    const choose = (indices: Iterable<number>): void => inGaps.choose(indices, { module: "esnext", moduleResolution: "bundler", strict: true, types: [], lib: ["esnext", "dom"], ...options })
    choose(programs.keys())
    // Some gaps take no comment, and TypeScript says so: that is asked below.
    const compiled = inGaps.compiled()
    expect(compiled.size).toBe(programs.length)
    let hits = new Map([...programs.entries()].filter(([index]) => WORD.test(compiled.get(index)!.replace(/^var __[^]*?^\};$/gm, ""))))
    expect(hits.size).toBeGreaterThanOrEqual(least)
    // An error of TypeScript is a refusal too, and hides ours.
    for (let round = 0; round < 4 && hits.size > 0; round++) {
      choose(hits.keys())
      const codes = inGaps.refusals()
      if (codes.size === 0) break
      hits = new Map([...hits].filter(([index]) => !codes.has(index)))
    }
    expect([...hits.values()]).toEqual([])
  })
})

describe("the repairs that the message gives", () => {
  it.each([
    ["no assertion", "const f = (n: number): number => -(-n)"],
    ["a name for the value", "const f = (n: number): number => { const m = -n as number; return -m }"],
    ["the comment above the statement", "function f(n: number): number {\n  /* one\n     two */\n  return (n as number)\n}"],
    ["braces and a `return`", "const f = (n: number, o?: { q: number }): number => {\n  // one\n  return n + (o?.q ?? 0)\n}"],
    ["the comment with `//`", "function f(n: number): number { return (// one\n  // two\n  n as number) }"],
  ])("%s", async (_, text) => {
    const root = newDirectory("tsl-repair-")
    writeFileSync(join(root, "a.ts"), `export ${text}\n`)
    writeFileSync(join(root, "package.json"), '{ "type": "module" }')
    writeFileSync(join(root, "tsconfig.json"), programConfig({ compilerOptions: { target: "es2024", module: "esnext", moduleResolution: "bundler", strict: true, types: [], rootDir: ".", outDir: "out" }, files: ["a.ts"] }))
    expect((await extractTypeValid("tsconfig.json", { repoRoot: root })).outcomes.map(({ status }) => status)).toEqual(["extracted"])
    runCommand(process.execPath, [TSC, "-p", root])
    expect(runCommand(process.execPath, ["--input-type=module", "-e", `import { f } from ${JSON.stringify(join(root, "out/a.js"))}; console.log(f(5))`]).stdout.trim()).toBe("5")
  })
})
