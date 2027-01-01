import { describe, expect, it } from "vitest"

import { runCommand } from "../../../tests/support/run-command.mjs"
import { shareChecker } from "./support/kept-checker.ts"
import { NumberedPrograms } from "./support/many-programs.ts"

shareChecker()

/** T-P6-821: the places that bind a name and the places that write, each with everything that can stand there. A comment silences each line, so
 * TypeScript refuses nothing. One compilation writes all the programs, and one Node reads each without running it. */

/** The numbers of the programs of stdin that Node does not read. Where a function writes `eval` or `arguments` with an escape in a place that forbids them,
 * an older V8 (12.4, in Node 22) says so only when the function is called, and here none is. Such a V8 is asked about the same program with these two
 * names written plainly (T-P6-829). */
const READ = String.raw`
  const { SourceTextModule } = require("node:vm"); const { readFileSync } = require("node:fs")
  const reads = (text) => { try { new SourceTextModule(text); return true } catch (error) { if (error.name !== "SyntaxError") throw error; return false } }
  const plain = reads("function f() { \\u0065val = 1 }") ? (text) => text.replaceAll("\\u0065val", "eval").replaceAll("\\u0061rguments", "arguments") : (text) => text
  console.log(JSON.stringify(JSON.parse(readFileSync(0, "utf8")).filter(([, text]) => !reads(text) || !reads(plain(text))).map(([index]) => index)))`

const many = new NumberedPrograms("tsl-against-node-")

/** Of these programs, those that Node does not read and we do not refuse, those that it reads and we refuse, and how many it does not read. One
 * with an error that no comment silences is not asked about. */
function differences(programs: ReadonlySet<string>, options: object = {}): { readonly missed: readonly string[]; readonly refused: readonly string[]; readonly unread: number } {
  const texts = [...programs]
  const all = { target: "esnext", module: "esnext", moduleResolution: "bundler", strict: true, types: [], ...options }
  many.write("m.ts", "export const m: number = 1\nexport default m\n")
  many.write("package.json", '{ "type": "module" }')
  texts.forEach((text, index) => many.write(`p${index}.ts`, `${text}\nexport {}\n`.replace(/^(?=.)/gm, "// @ts-ignore\n")))
  /** The codes that we give each program, and "TSL-E001" alone where one of them has it: the rest is not looked for then. */
  const answers = (asked: readonly number[]): ReadonlyMap<number, string> => {
    many.take(asked, all)
    return many.codes()
  }
  let asked = texts.map((_, index) => index)
  let ours = answers(asked)
  // TypeScript looks for the errors of types when no error of the syntax is left.
  for (let round = 0; round < 3 && [...ours.values()].includes("TSL-E001"); round++) {
    const before = ours
    asked = asked.filter((index) => before.get(index) !== "TSL-E001")
    ours = answers(asked)
  }
  expect([...new Set(ours.values())].filter((code) => code !== "TSL-E013" && code !== "TSL-E015")).toEqual([])
  expect(asked.length).toBeGreaterThan(texts.length * 0.75)
  const compiled = [...many.texts()]
  expect(compiled).toHaveLength(asked.length)
  const unread = new Set(JSON.parse(runCommand(process.execPath, ["--no-warnings", "--experimental-vm-modules", "-e", READ], { input: JSON.stringify(compiled) }).stdout) as readonly number[])
  const textsOf = (wrong: (index: number) => boolean): readonly string[] => asked.filter(wrong).map((index) => texts[index]!.replace(`${HEAD}\n`, ""))
  return { missed: textsOf((index) => unread.has(index) && !ours.has(index)), refused: textsOf((index) => !unread.has(index) && ours.has(index)), unread: unread.size }
}

const HEAD = "let x: any = 1, o: any = {}, b: any = [[1]]; const g = (): any => 1; class C { s = 1 }"
const inFunction = (statement: string): string => `${HEAD}\nexport function h(this: any): void { ;${statement} }`

const UNDER: Readonly<Record<string, (text: string) => string>> = {
  parentheses: (text) => `(${text})`,
  as: (text) => `(${text} as any)`,
  "<>": (text) => `(<any>${text})`,
  satisfies: (text) => `(${text} satisfies any)`,
  "!": (text) => `(${text})!`,
  "as in parentheses": (text) => `((${text} as any))`,
  "parentheses in as": (text) => `((${text}) as any)`,
  "! in as": (text) => `((${text})! as any)`,
  "as in !": (text) => `((${text} as any)!)`,
  "as in as": (text) => `((${text} as any) as any)`,
}

describe("a program is refused exactly when Node does not read what the compiler makes of it", () => {
  const TARGETS = [
    "x", "o.q", "o[0]", "o!.q", "g().q", "super.q", "arguments[0]", "(o?.q).r", "(o?.q as any).r", "undefined", // JavaScript writes to these
    "eval", "arguments", "\\u0065val", "o?.q", "o?.q.r", "o?.q!.r", "o?.[0]", "o?.q().r", "g()", "g?.()", "o.q()", "import('./m.js')", "import.meta", "new C()", "new.target", "this", "null", "1", "'s'",
    "`t`", "g`t`", "/a/", "[x]", "[x = 1, , ...o.q]", "[eval]", "[x + 1]", "[(x = 1)]", "[...x, ]", "[...x /* , */]", "[...[x]]", "[[x], { q: [arguments] }]", "{ x }", "{ q: x = 1, ...o.q }", "{ eval }",
    "{ arguments = 1 }", "{ q: eval }", "{ eval: x }", "{ q: ([x]) }", "{ q() {} }", "{ get q() { return 1 } }", "{ ...o, }", "{ ...[x] }", "{ ...o?.q }", "(x + 1)", "(x ? x : o)", "(x, o)", "(x = 1)", "(-x)", "(() => 1)",
    "(function () {})", "(class {})", "(void 0)",
  ]
  const WRITES: Readonly<Record<string, (target: string) => string>> = {
    "=": (target) => `${target} = [1]`,
    "+=": (target) => `${target} += 1`,
    ">>>=": (target) => `${target} >>>= 1`,
    "&&=": (target) => `${target} &&= 1`,
    "||=": (target) => `${target} ||= 1`,
    "??=": (target) => `${target} ??= 1`,
    "x++": (target) => `${target}++`,
    "--x": (target) => `--${target}`,
    "[x] =": (target) => `[${target}] = b`,
    "[x = 1] =": (target) => `[${target} = 1] = b`,
    "[...x] =": (target) => `[...${target}] = b`,
    "{ q: x } =": (target) => `({ q: ${target} } = o)`,
    "{ ...x } =": (target) => `({ ...${target} } = o)`,
    "for (x of …)": (target) => `{ for (${target} of b) {} }`,
    "for (x in …)": (target) => `{ for (${target} in o) {} }`,
  }
  it.each(Object.entries(WRITES))("what is written to: %s", (_, write) => {
    const programs = new Set(Object.values(UNDER).flatMap((under) => TARGETS.map((target) => `${HEAD}\nexport class K extends C { static h(): void { ;${write(under(target))} } }`)))
    const { missed, refused, unread } = differences(programs)
    expect({ missed, refused }).toEqual({ missed: [], refused: [] })
    expect(unread).toBeGreaterThan(300)
  })

  it("a target that nothing stands around, and what only looks like a write", () => {
    const written = ["x = 1", "(x) = 1", "o?.q = 1", "o!.q! = 1", "[x, o.q] = b", "[...x, o] = b", "({ x } = o)", "({ x: o?.q } = o)", "x = y = 1 as any", "x = (eval as any) = 1", "({ q: x.eval } = o)", "x.eval = 1", "(eval as any).q = 1"]
    const read = ["x === (1 as any)", "(1 as any) == 1", "(1 as any) <= 1", "(1 as any) >= 1", "(1 as any) >> 1", "- -(1 as any)", "-(eval as any)", "typeof (arguments as any)", "(eval as any)('1')", "x = { eval, arguments }", "x = [eval, ...b, ]", "x = { ...o, }", "g(...b, )"]
    const loops = ["for (const q of (b as any)) {}", "for (const q in (1 as any)) {}", "for ((eval as any) = 1;;) break", "for (x = 1;;) break", "for ((1 as any);;) break"]
    const rests = ["const [...q, ] = b", "const [...q /* , */ ] = b", "const [...q /* c */, ] = b", "const { ...q, } = o", "const [q, ] = b", "const f = (...q: any[]) => q", "const f = ([...q, ]: any) => q", "for (const [...q, ] of b) {}", "try {} catch ({ ...q, }) {}", "const [[...q, ]] = b"]
    const { missed, refused } = differences(new Set([...written, ...read, ...loops, ...rests].map(inFunction)))
    expect({ missed, refused }).toEqual({ missed: [], refused: [] })
  })

  it("what `delete` takes", () => {
    const TAKEN = ["x", "eval", "arguments", "undefined", "C", "o.q", "o?.q", "o[0]", "this", "1", "g()", "(x, o)", "(x ? x : o)", "[x]", "new C()", "this.#p", "this.#p.q", "this.#p?.q", "o.q.#p"]
    const programs = new Set(Object.values(UNDER).flatMap((under) => TAKEN.map((taken) => `${HEAD}\nexport class K { #p: any = 1; h(): void { ;delete ${under(taken)} } }`)))
    const { missed, refused, unread } = differences(programs)
    expect({ missed, refused }).toEqual({ missed: [], refused: [] })
    expect(unread).toBeGreaterThan(50)
  })

  // Each form has the time of a test for itself. The number: how many of its programs Node does not read, none where the compiler leaves parentheses.
  it.each([
    ["parentheses", 0], ["as", 82], ["<>", 82], ["satisfies", 82], ["!", 0], ["as in parentheses", 82], ["parentheses in as", 0], ["! in as", 0], ["as in !", 0], ["as in as", 82],
  ] as const)("what stands first in a statement, where the compiler drops an assertion: %s", (form, wrong) => {
    const under = UNDER[form]!
    const FIRST = ["class {}", "class Q {}", "class { static {} }", "function () {}", "function q() {}", "async function () {}", "{}", "{ q: 1 }", "() => 1", "`t`"]
    const AFTER = ["", ".q", "?.q", "()", ".q = 1", ", 1", " in o"]
    const IN: ReadonlyArray<(text: string) => string> = [
      (text) => `export const h = (): void => { ;${text} }`, (text) => `;${text}`, (text) => `export const h = (): void => { if (x) ${text} }`, (text) => `export const h = (): void => { l: ${text} }`, (text) => `export const h = (): any => ${text}`,
      (text) => `export default ${text}`, (text) => `export const h = (): any => { return ${text} }`, (text) => `export const h = (): void => { for (${text};;) break }`, (text) => `export const h = (): void => { x = ${text} }`, (text) => `export const h = (): void => { ;-${text} }`,
    ]
    const programs = new Set(FIRST.flatMap((first) => AFTER.flatMap((after) => IN.map((place) => `${HEAD}\n${place(under(first) + after)}`))))
    const { missed, refused, unread } = differences(programs)
    // A class with a name that is alone in its statement gives the name to the block around it: Node reads that, as another program.
    expect({ missed, refused: refused.filter((text) => !/;\(*(?:<any>)?class Q \{\}[^.,(]*$/.test(text)) }).toEqual({ missed: [], refused: [] })
    expect(unread).toBe(wrong)
  })

  const NAMES = ["eval", "arguments", "\\u0065val", "await", "\\u0061wait", "let", "static", "yield", "package", "q"]
  it("a comment before `++` and `--`, and what the compiler leaves of it", () => {
    const COMMENTS = ["", " ", "\n", "/* a */", "/* a\n */", "\n/* a */", "/* a */\n", "/* a */ /* b\n */", "/* a */\n/* b */", "// a\n", "/* // */", "/* a\r */", "/* a\u2028 */", "/* a\n */ // b\n"]
    const LAST: ReadonlyArray<(comment: string) => string> = [
      (comment) => `(x as any ${comment})`, (comment) => `(x satisfies any ${comment})`, (comment) => `(<any>x ${comment})`, (comment) => `(x ${comment})`, (comment) => `(x! ${comment})`, (comment) => `((x as any) ${comment})`, (comment) => `((x as any ${comment}))`,
      (comment) => `((x ${comment}) as any)`, (comment) => `(x as any ${comment})!`, (comment) => `((x as any ${comment}) as any)`, (comment) => `(${comment} x as any)`, (comment) => `(o.q as any ${comment})`, (comment) => `(x as { q: 1 ${comment} })`,
    ]
    const programs = LAST.flatMap((last) => COMMENTS.flatMap((comment) => ["++", "--"].map((sign) => inFunction(`${last(comment)}${sign}`))))
    const { missed, refused, unread } = differences(new Set(programs))
    expect({ missed, refused }).toEqual({ missed: [], refused: [] })
    expect(unread).toBeGreaterThan(50)
  })

  it("an `in` in the first part of a `for`", () => {
    const IN: ReadonlyArray<(text: string) => string> = [(text) => `(${text})`, (text) => `(${text} as any)`, (text) => `(<any>(${text}))`, (text) => `(${text} satisfies any)`, (text) => `(${text})!`, (text) => `((${text}) as any)`]
    const AROUND: ReadonlyArray<(text: string) => string> = [
      (text) => text, (text) => `${text} + 1`, (text) => `1 + ${text}`, (text) => `${text} < 1`, (text) => `1 < ${text}`, (text) => `${text} in o`, (text) => `${text} === 1`, (text) => `1 === ${text}`, (text) => `${text} && 1`, (text) => `1 || ${text}`, (text) => `${text} << 1`,
      (text) => `${text} ? 1 : 2`, (text) => `1 ? ${text} : 2`, (text) => `1 ? 2 : ${text}`, (text) => `(1, ${text})`, (text) => `!${text}`, (text) => `[${text}]`, (text) => `g(${text})`, (text) => `{ q: ${text} }`, (text) => `() => ${text}`, (text) => `(q = ${text}) => q`, (text) => `() => { ${text} }`,
      (text) => `${text}.q`, (text) => `o[${text}]`, (text) => `\`\${${text}}\``, (text) => `x = ${text}`, (text) => `(${text} as any)`, (text) => `function () { return ${text} }`,
    ]
    const HEADS: ReadonlyArray<(text: string) => string> = [
      (text) => `for (let q: any = ${text};;) break`, (text) => `for (let p = 1, q: any = ${text};;) break`, (text) => `for (x = ${text};;) break`, (text) => `for (x = 1, x = ${text};;) break`, (text) => `for (; ${text};) break`, (text) => `for (;; ${text}) break`, (text) => `for (const q of ${text}) break`,
    ]
    const programs = HEADS.flatMap((head) => AROUND.flatMap((around) => IN.map((of) => inFunction(head(around(of("'s' in o")))))))
    const { missed, refused, unread } = differences(new Set(programs))
    expect({ missed, refused }).toEqual({ missed: [], refused: [] })
    expect(unread).toBeGreaterThan(75)
  })

  it("a text that becomes a directive, by the parameters of its function", () => {
    const TEXTS = ["('use strict' as any)", "(<any>'use strict')", "('use strict' satisfies any)", "('use strict')", "('use strict')!", "(('use strict') as any)", "(('use strict' as any))", '("use strict" as any)', "('use  strict' as any)", "('use\\u0020strict' as any)", "(`use strict` as any)", "('use strict' as any).length", "('use strict' as any), 1"]
    const BEFORE = ["", "'a'; ", "('a' as any); ", "('a'); ", "x = 1; ", "(`a` as any); ", "function q() {} "]
    const OF: ReadonlyArray<(text: string) => string> = [
      (text) => `export function h(z: any = 1): void { ${text} }`, (text) => `export function h({ z }: any): void { ${text} }`, (text) => `export function h([z]: any): void { ${text} }`, (text) => `export function h(...z: any[]): void { ${text} }`, (text) => `export function h(z: any): void { ${text} }`, (text) => `export function h(): void { ${text} }`,
      (text) => `export const h = (z: any = 1): void => { ${text} }`, (text) => `export const h = { m(z: any = 1): void { ${text} } }`, (text) => `export class K { constructor(z: any = 1) { ${text} } }`, (text) => `export class K { set q({ z }: any) { ${text} } }`, (text) => `export function h(z: any = 1): void { { ${text} } }`,
      (text) => `export function h(z: any = 1): void { if (x) ${text} }`, (text) => `${text}; export function h(z: any = 1): void {}`, (text) => `export function h(z: any = 1): void { (() => { ${text} })() }`,
    ]
    const programs = OF.flatMap((of) => TEXTS.flatMap((text) => BEFORE.map((before) => `${HEAD}\n${of(before + text)}`)))
    const { missed, refused, unread } = differences(new Set(programs))
    expect({ missed, refused }).toEqual({ missed: [], refused: [] })
    expect(unread).toBeGreaterThan(50)
  })

  it("the name `async` before `of`", () => {
    const WRITTEN = ["async", "(async)", "(async as any)", "(<any>async)", "((async) as any)", "async!", "(async!)", "(async as any)!", "async.q", "[async]", "const async", "x"]
    const programs = WRITTEN.flatMap((name) => [`for (${name} of b) {}`, `for (${name} in b) {}`].map((loop) => `${HEAD}\nlet async: any\nexport function h(): void { ${loop} }\nexport async function k(): Promise<void> { ${loop.replace("for", "for await")} }`))
    const own = WRITTEN.flatMap((name) => [`for (${name} of b) {}`, `for await (${name} of b) {}`].map((loop) => `${HEAD}\nlet async: any\nexport async function k(): Promise<void> { ${loop} }`))
    const { missed, refused, unread } = differences(new Set([...programs.filter((text) => !text.includes(" in b")), ...own]))
    expect({ missed, refused }).toEqual({ missed: [], refused: [] })
    expect(unread).toBeGreaterThan(5)
  })

  it.each(["es2016", "es2017", "es2019"])("an `in` behind an `await` in the first part of a `for`, for the target %s", (target) => {
    const AROUND: ReadonlyArray<(text: string) => string> = [
      (text) => text, (text) => `${text} + 1`, (text) => `1 + (${text})`, (text) => `${text} ? 1 : 2`, (text) => `1 ? ${text} : 2`, (text) => `1 ? 2 : ${text}`, (text) => `(1, ${text})`, (text) => `[${text}]`, (text) => `x = ${text}`, (text) => `x += ${text}`, (text) => `1 || ${text}`, (text) => `${text} && 1`, (text) => `!${text}`, (text) => `async () => ${text}`, (text) => `${text} in o`,
    ]
    const HEADS: ReadonlyArray<(text: string) => string> = [(text) => `for (let q: any = ${text};;) break`, (text) => `for (x = ${text};;) break`, (text) => `for (${text};;) break`, (text) => `for (; ${text};) break`]
    const OF = ["await ('s' in o)", "await ('s' in o as any)", "(await ('s' in o as any))", "(await ('s' in o) as any)", "await (await ('s' in o as any))", "await [('s' in o as any)]", "('s' in o as any)"]
    const programs = HEADS.flatMap((head) => AROUND.flatMap((around) => OF.flatMap((of) => ["async function", "async function*"].map((kind) => `${HEAD}\nexport ${kind} h(): any { ${head(around(of))} }`))))
    const { missed, refused, unread } = differences(new Set(programs), { target })
    // The compiler writes what an async arrow function gives into a call for es2016.
    expect({ missed, refused }).toEqual({ missed: [], refused: [] })
    expect(unread).toBeGreaterThan(20)
  })

  it.each<[object, number]>([
    [{ target: "es2016" }, 110], [{ target: "es2017" }, 110], [{ target: "es2021" }, 110], [{ target: "es2022" }, 110], [{ target: "esnext" }, 110], [{ target: "esnext", useDefineForClassFields: false }, 110],
    [{ target: "es2016", experimentalDecorators: true }, 30], [{ target: "es2022", experimentalDecorators: true }, 30],
  ])("an `await` or a `yield` in what the compiler puts into a function: %j", (options, least) => {
    const PLACES: ReadonlyArray<(value: string) => string> = [
      (value) => `@g(${value}) class K {}`, (value) => `class K { @g(${value}) m() {} }`, (value) => `class K { @g(${value}) static async m() {} }`, (value) => `class K { @g(${value}) async *m() {} }`, (value) => `class K { @g(${value}) get q() { return 1 } }`,
      (value) => `class K { @g(${value}) q = 1 }`, (value) => `class K { @g(${value}) #q = 1 }`, (value) => `@g class K extends g(${value}) {}`, (value) => `class K extends g([${value}]) { @g m() {} }`, (value) => `class K { @g m() {} [g(${value})]() {} }`,
      (value) => `class K { @g m() {} [g(${value})] = 1 }`, (value) => `class K { @g [g(${value})]() {} }`, (value) => `class K extends g(${value}) {}`, (value) => `class K extends g(class { @g m() {} }, ${value}) {}`, (value) => `@g class K extends g(class { [g(${value})]() {} }) {}`,
      (value) => `abstract class K extends g(${value}) { @g abstract q: any }`, (value) => `class K extends g(${value}) { @g declare q: any }`, (value) => `class K { @g m() {} } g(${value})`, (value) => `g(@g class extends g(${value}) {})`, (value) => `class K { @g m() { ${value} } }`,
      (value) => `enum E { A = g(${value}) }`, (value) => `namespace N { g(${value}) }`, (value) => `namespace N { export class K extends g(${value}) {} }`, (value) => `namespace N { export class K { [g(${value})]() {} } }`, (value) => `namespace N.M { const k = ${value} }`,
    ]
    const AROUND: ReadonlyArray<(value: (word: string) => string) => string> = [
      (of) => `export async function h(): Promise<any> { ${of("await x")} }`, (of) => `export const h = async (): Promise<any> => { ${of("await x")} }`, (of) => `export async function* h(): any { ${of("await x")} }`, (of) => of("await x"),
      (of) => `export function* h(): any { ${of("(yield x)")} }`, (of) => `export async function* h(): any { ${of("(yield x)")} }`, (of) => `export function h(): any { ${of("arguments")} }`, (of) => `export function h(): any { ${of("async () => await x")} }`, (of) => of("async () => await x"),
    ]
    const { missed, refused, unread } = differences(new Set(PLACES.flatMap((place) => AROUND.map((around) => `${HEAD}\n${around(place)}`))), options)
    // TypeScript has an error for both, which is under a comment here: a decorator at a field without code, and an `await` at the top of a module for es2016.
    const isKnown = (text: string): boolean => /@g abstract/.test(text) || (/^@g class K extends g\(class/.test(text) && /"es2016"/.test(JSON.stringify(options)))
    expect({ missed, refused: refused.filter((text) => !isKnown(text)) }).toEqual({ missed: [], refused: [] })
    expect(unread).toBeGreaterThan(least)
  })

  it.each(["es2016", "es2017", "es2022"])("an `await` outside of a function, for the target %s", (target) => {
    const TOP = ["await x", "await (await x)", "g(await (await x))", "[await x, await (await x)]", "{ [await x]: 1 }", "{ [await x]() {} }", "class extends (await (await x)) {}", "class extends g(await (await x)) {}", "class extends g([await x]) {}", "class extends (class extends (await x) {}) {}", "class extends g({ m: async () => await x }) {}", "class { [await x]() {} }", "{ async *[await x]() {} }", "class { static async *[await x]() {} }", "class extends g(await (await x)) { [await x]() {} }", "class { static m = async () => await x }", "async () => await x", "async () => { for await (const q of b) {} }"]
    const programs = TOP.flatMap((text) => [`export const k = ${text}`, `;(${text})`, `if (x) { ;(${text}) }`, `export default (${text})`])
    const { missed, refused, unread } = differences(new Set([...programs.map((text) => `${HEAD}\n${text}`), `${HEAD}\nfor await (const q of b) {}`]), { target })
    expect({ missed, refused }).toEqual({ missed: [], refused: [] })
    expect(unread).toBe({ es2016: 28, es2017: 8 }[target] ?? 0)
  })

  it.each<[object, number]>([
    [{ target: "es2016" }, 20], [{ target: "es2019", module: "commonjs" }, 20], [{ target: "es2021", useDefineForClassFields: false }, 20], [{ target: "es2019", useDefineForClassFields: true }, 20], [{ target: "es2022" }, 5], [{ target: "es2022", useDefineForClassFields: false }, 0], [{ target: "es2024" }, 5], [{ target: "es2024", experimentalDecorators: true }, 5],
  ])("a default class without a name: %j", (options, least) => {
    const MEMBERS = ["#q = 1", "static #q = 1", "#m() {}", "static #m() {}", "get #g() { return 1 }", "static set #g(q: any) {}", "q = 1", "static q = 1", "accessor q = 1", "static accessor q = 1", "accessor #q = 1", "static accessor #q = 1", "static {}", "static q = this", "m() {}", "[x] = 1", "static [x] = 1", "['q'] = 1", "[x]() {}", "get [x]() { return 1 }", "declare q: 1", "declare [x]: 1", "q: any", "[x]: any", "[1] = 1", "[`t`] = 1", "[-1] = 1", "['q' as any] = 1", "abstract q: any", "abstract accessor q: any", "[('q')] = 1", "[null as any] = 1", "accessor [x] = 1", "static accessor [x] = 1", ""]
    const OF: ReadonlyArray<(member: string) => string> = [(member) => `class { ${member} }`, (member) => `class K { ${member} }`, (member) => `(class { ${member} })`, (member) => `abstract class { ${member} }`, (member) => `class extends C { ${member} }`, (member) => `class { ${member}; r = 1; static s = 1 }`, (member) => `class { ${member}; static r: any }`, (member) => `class { static {} ${member} }`, (member) => `class { ${member}; static #r = 1 }`]
    const { missed, refused, unread } = differences(new Set(MEMBERS.flatMap((member) => OF.map((of) => `${HEAD}\nexport default ${of(member)}`))), options)
    expect({ missed, refused }).toEqual({ missed: [], refused: [] })
    expect(unread).toBeGreaterThanOrEqual(least)
  })

  it.each<[object, number]>([
    [{ target: "es2016" }, 50], [{ target: "es2019", useDefineForClassFields: true }, 50], [{ target: "es2021", experimentalDecorators: true }, 50], [{ target: "es2022" }, 0], [{ target: "es2022", experimentalDecorators: true }, 10], [{ target: "es2024", useDefineForClassFields: false }, 0],
  ])("a default class without a name and with a decorator: %j", (options, least) => {
    const DECORATED = ["@g q = 1", "@g static q = 1", "@g m() {}", "@g get q() { return 1 }", "@g accessor q = 1", "@g static accessor q = 1", "@g #q = 1", "@g static #q = 1", "@g #m() {}", "@g static #m() {}", "@g static accessor #q = 1", "@g [x] = 1", "@g [x]() {}", "@g accessor [x] = 1"]
    const BESIDE = ["", "r = 1", "static r = 1", "static r: any", "static {}", "#r = 1", "static #r = 1", "#n() {}", "accessor r = 1", "static accessor r = 1", "[x] = 1"]
    // A decorator at a parameter, and at a field without code.
    const OLDER = "experimentalDecorators" in options ? ["m(@g z: any) {}", "static m(@g z: any) {}", "constructor(@g z: any) {}", "@g abstract q: any", "@g declare q: any"] : ["@g abstract q: any", "@g declare q: any"]
    const classes = [...DECORATED, ...OLDER].flatMap((member) => BESIDE.map((beside) => `export default ${/abstract/.test(member) ? "abstract " : ""}class { ${member}; ${beside} }`))
    const whole = [...DECORATED, ...BESIDE].flatMap((member) => [`@g export default class { ${member} }`, `export default @g class { ${member} }`])
    const { missed, refused, unread } = differences(new Set([...classes, ...whole].map((text) => `${HEAD}\n${text}`)), options)
    expect({ missed, refused }).toEqual({ missed: [], refused: [] })
    expect(unread).toBeGreaterThanOrEqual(least)
  })

  it.each([{ target: "es2021" }, { target: "es2022" }, { target: "esnext" }, { target: "es2022", useDefineForClassFields: false }, { target: "es2024", useDefineForClassFields: false }, { target: "esnext", useDefineForClassFields: false }])("`arguments` in a class: %j", (options) => {
    const { target } = options
    const MEMBERS: ReadonlyArray<(text: string) => string> = [
      (text) => `q = ${text}`, (text) => `static q = ${text}`, (text) => `static { ${text} }`, (text) => `q = () => ${text}`, (text) => `q = function () { return ${text} }`, (text) => `q = { m() { return ${text} } }`, (text) => `m() { return ${text} }`, (text) => `constructor() { ${text} }`,
      (text) => `get q() { return ${text} }`, (text) => `static { () => ${text} }`, (text) => `static { function k() { ${text} } }`, (text) => `q = class { r = ${text} }`, (text) => `q = class { m() { ${text} } }`,
      (text) => `#q = ${text}`, (text) => `static #q = ${text}`, (text) => `[${text} as any] = 1`, (text) => `static [${text} as any] = 1`, (text) => `[${text} as any]() {}`, (text) => `q = { [${text} as any]() {} }`, (text) => `q = { get [${text} as any]() { return 1 } }`, (text) => `q = class { [${text} as any]() {} }`, (text) => `static q = class { [${text} as any] = 1 }`,
      (text) => `q = (r = ${text}) => r`, (text) => `m(r = ${text}) {}`, ...(target === "esnext" ? [] : [(text: string) => `accessor q = ${text}`, (text: string) => `static accessor q = ${text}`]),
    ]
    const VALUES = ["arguments", "(arguments as any)", "arguments.length", "({ arguments })", "({ arguments: 1 })", "(1 as any).arguments", "typeof arguments", "\\u0061rguments", "x"]
    const programs = MEMBERS.flatMap((member) => VALUES.flatMap((value) => [`${HEAD}\nexport class A { ${member(value)} }`, `${HEAD}\nexport function h(): void { class A { ${member(value)} } }`]))
    const { missed, refused, unread } = differences(new Set(programs), options)
    expect({ missed, refused }).toEqual({ missed: [], refused: [] })
    if (target !== "es2021") expect(unread).toBeGreaterThan(50)
  })

  it("what gives a name", () => {
    const GIVES: ReadonlyArray<(name: string) => string> = [
      (name) => `try {} catch (${name}) {}`, (name) => `try {} catch ({ ${name} }) {}`, (name) => `const h = (${name}: number): number => 1`, (name) => `const h = ({ ${name} }: any): number => 1`, (name) => `const h = ([${name}]: any): number => 1`,
      (name) => `const h = (...${name}: any[]): number => 1`, (name) => `for (const ${name} of [1]) {}`, (name) => `for (let ${name} in {}) {}`, (name) => `for (let ${name} = 0;;) break`, (name) => `const h = function ${name}() {}`, (name) => `class ${name} {}`,
      (name) => `const h = class ${name} {}`, (name) => `enum ${name} { A }`, (name) => `namespace ${name} { export const r = 1 }`, (name) => `namespace N { export const r = 1 }\nimport ${name} = N.r\nexport const k = ${name}`, (name) => `const { ${name} } = {} as any`,
      (name) => `const h = { set r(${name}: any) {} }`, (name) => `class A { constructor(private ${name}: any) {} }`, (name) => `namespace N { const ${name} = 1 }`, (name) => `const h = { ${name}: 1 }`, (name) => `class A { ${name} = 1 }`, (name) => `enum E { ${name} }`,
      (name) => `interface ${name} { q: 1 }`, (name) => `type T = { ${name}: 1 }`, (name) => `declare function h(${name}: number): void`,
    ]
    const { missed, refused, unread } = differences(new Set(NAMES.flatMap((name) => GIVES.map((gives) => gives(name)))))
    expect({ missed, refused }).toEqual({ missed: [], refused: [] })
    expect(unread).toBeGreaterThan(50)
  })

  it.each([false, true])("what an import gives a name, and who uses it (verbatimModuleSyntax: %s)", (verbatimModuleSyntax) => {
    const IMPORTS: ReadonlyArray<(name: string) => string> = [
      (name) => `import { m as ${name} } from "./m.js"`, (name) => `import ${name} from "./m.js"`, (name) => `import * as ${name} from "./m.js"`, (name) => `import ${name}, { m as z } from "./m.js"`, (name) => `import z, { m as ${name} } from "./m.js"`,
      (name) => `import type { m as ${name} } from "./m.js"`, (name) => `import { type m as ${name} } from "./m.js"`,
    ]
    const USES: ReadonlyArray<(name: string) => string> = [
      () => "", (name) => `export const k = { ${name}: 1 }`, (name) => `export const k = (1 as any).${name}`, (name) => `export type T = typeof ${name}`, (name) => `export const k = "${name}"`, (name) => `export class Q { ${name} = 1 }`,
      (name) => `export { m as ${name} } from "./m.js"`, (name) => `const r = 1\nexport { r as ${name} }`, (name) => `${name}: for (;;) break ${name}`, (name) => `export class Q implements ${name} {}`, (name) => `export enum E { ${name} }`, (name) => `export const k: ${name} = 1 as any`,
    ]
    // A type-only import that the program uses is TSL-E013, whatever Node does with it.
    const USED: ReadonlyArray<(name: string) => string> = [
      (name) => `export const k = ${name}`, (name) => `export const k = { ${name} }`, (name) => `export { ${name} }`, (name) => `export { ${name} as r }`, (name) => `export const k = () => (${name} as any)("1")`, (name) => `export default ${name}`,
      (name) => `export const k = { [${name} as any]: 1 }`, (name) => `export const k = () => { const { r = ${name} } = {} as any; return r }`,
    ]
    const names = ["eval", "arguments", "\\u0065val", "q"]
    const programs = names.flatMap((name) => IMPORTS.flatMap((gives, index) => (index < 5 ? [...USES, ...USED] : USES).map((use) => `${gives(name)}\n${use(name)}`)))
    const { missed, refused, unread } = differences(new Set(programs), { verbatimModuleSyntax })
    expect({ missed, refused }).toEqual({ missed: [], refused: [] })
    expect(unread).toBeGreaterThan(100)
  })
})
