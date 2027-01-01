import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, describe, expect, it } from "vitest"

import { runCommand } from "../../../tests/support/run-command.mjs"
import { extractTypeValid } from "../src/extract.ts"
import { withProject } from "../src/project.ts"
import { shareChecker } from "./support/kept-checker.ts"
import { programConfig } from "./support/program-config.ts"

shareChecker()

/** T-P6-821: the compiler drops the parentheses around an assertion, and what then stands side by side can be another program. Each program is run
 * twice: as the compiler writes it, and as the source means it, which Node finds by taking the types out and leaving the parentheses. */

const directories: string[] = []
afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

const TSC = fileURLToPath(new URL("../../../node_modules/typescript/bin/tsc", import.meta.url))
const HEAD = `let x: any = 3, y: any = 2
const o: any = { q: 8, m: () => 5 }, n: any = undefined
const g = (): any => C
class C { q = 9 }
Function.prototype.toString = () => "a function"
`
/** What each program gives, with what it leaves in its variables. One whose loading fails gives the kind of the error. */
const RUN = `
  const { readdirSync } = await import("node:fs"); const { pathToFileURL } = await import("node:url")
  const shown = (value) => { try { return String(typeof value === "object" && value !== null ? JSON.stringify(value) : Object.is(value, -0) ? "-0" : value) } catch (error) { return error.name } }
  const given = {}
  for (const name of readdirSync(process.argv[1]).filter((name) => /^p\\d+\\.[jt]s$/.test(name))) {
    let value
    try { const { h, left } = await import(pathToFileURL(process.argv[1] + "/" + name).href); try { value = await h(); value = value?.next === undefined ? shown(value) : shown((await value.next()).value) } catch (error) { value = "throws " + (error instanceof Error ? error.name : shown(error)) } value += " " + shown(left()) } catch (error) { value = error.name }
    given[name.slice(1, -3)] = value
  }
  console.log(JSON.stringify(given))`

/** The programs that run as another one and are not refused, those that run as the source means and are refused, and how many run as another one. One
 * that TypeScript refuses is not asked about. */
function differences(asked: readonly string[], options: object = {}): { readonly missed: readonly string[]; readonly refused: readonly string[]; readonly others: number } {
  const root = mkdtempSync(join(tmpdir(), "tsl-another-"))
  directories.push(root)
  writeFileSync(join(root, "package.json"), '{ "type": "module" }')
  const compilerOptions = { target: "es2024", module: "esnext", moduleResolution: "bundler", strict: true, types: [], rootDir: ".", outDir: "out", ...options }
  const whole = (text: string): string => `${HEAD}${text}\nexport const left = (): any => [x, y, o.q]\nvoid [C, g, n]\n`
  const refusals = (texts: readonly string[], config: string): ReadonlyMap<number, string> => {
    texts.forEach((text, index) => writeFileSync(join(root, `p${index}.ts`), whole(text)))
    writeFileSync(join(root, config), programConfig({ compilerOptions, files: texts.map((_, index) => `p${index}.ts`) }))
    return withProject({ repoRoot: root, tsconfig: config }, ({ errors }) => new Map(errors.map(({ code, span }) => [Number(/^p(\d+)\.ts$/.exec(span.file)![1]), code])))
  }
  let programs = asked
  let ours = refusals(programs, "tsconfig.json")
  // TypeScript looks for the errors of types when no error of the syntax is left.
  for (let round = 0; round < 3 && [...ours.values()].includes("TSL-E001"); round++) {
    programs.forEach((_, index) => rmSync(join(root, `p${index}.ts`)))
    const before: ReadonlyMap<number, string> = ours
    programs = programs.filter((_, index) => before.get(index) !== "TSL-E001")
    ours = refusals(programs, "tsconfig.json")
  }
  expect([...new Set(ours.values())].filter((code) => code !== "TSL-E015")).toEqual([])
  expect(programs.length).toBeGreaterThan(asked.length * 0.6)
  runCommand(process.execPath, [TSC, "-p", root])
  // Node takes every form of an assertion out but this one, and does not read `accessor`, which is a field for the value.
  programs.forEach((text, index) => writeFileSync(join(root, `p${index}.ts`), whole(text).replaceAll("<any>", "     ").replaceAll("accessor ", "")))
  const run = (directory: string): Readonly<Record<string, string>> => JSON.parse(runCommand(process.execPath, ["--no-warnings", "--experimental-strip-types", "--input-type=module", "-e", RUN, directory]).stdout) as Record<string, string>
  const [meant, written] = [run(root), run(join(root, "out"))]
  const isOther = (index: number): boolean => meant[index] !== written[index]
  expect(Object.keys(meant)).toHaveLength(programs.length)
  return {
    missed: programs.filter((_, index) => isOther(index) && !ours.has(index)).map((text) => `${text} => ${written[programs.indexOf(text)]}`),
    refused: programs.filter((_, index) => !isOther(index) && ours.has(index)),
    others: programs.filter((_, index) => isOther(index)).length,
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
  it("an expression in each place of an expression", () => {
    const programs = PLACES.flatMap((place) => VALUES.flatMap((value) => ASSERTIONS.map((assertion) => returned(place(assertion(value))))))
    const { missed, refused, others } = differences(programs)
    expect({ missed, refused }).toEqual({ missed: [], refused: [] })
    expect(others).toBeGreaterThan(50)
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

  it.each([{}, { removeComments: true }, { target: "es2017" }, { target: "es2016" }])("a comment in the parentheses, behind `return`, `yield` and `throw`: %j", (options) => {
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
    const programs = BEHIND.flatMap((behind) => COMMENTS.flatMap((comment) => IN_THEM.map((value) => behind(comment(value)))))
    const { missed, refused, others } = differences([...programs, ...COMMENTS.map((comment) => `export function* h(): any { yield* ${comment("[x]")} }`)], options)
    // For a target below ES2020 the compiler makes a test of a `?.`, with parentheses of its own around what it asks. Whether it writes a `return` for
    // the body of an arrow function depends on the whole function and on the target.
    const isKnown = (text: string): boolean => (Object.hasOwn(options, "target") && text.includes("?.")) || / => (?!\{)/.test(text)
    expect({ missed, refused: refused.filter((text) => !isKnown(text)) }).toEqual({ missed: [], refused: [] })
    if (Object.hasOwn(options, "removeComments")) expect(others).toBe(0)
    else expect(others).toBeGreaterThan(300)
  })
})

it.each([
  ["export const f = (n: number): number => -(-n as number)", "1:41", "a second sign under an assertion, which becomes `--` or `++`", "Leave the assertion out, or give the value a name first."],
  ["export function f(n: number): number {\n  return (/* one\n  two */ n as number)\n}", "2:3", "a comment of several lines under an assertion behind `return`, `yield`, `throw` or `=>`, which can then end before the value", "Put the comment above the statement, or write it with `//`."],
  [";(class K { static q = 1 } as any).q = 2\nexport {}", "1:3", "a class under an assertion at the start of a statement", "Give the class a name in a statement of its own."],
])("the message: %s", (text, place, what, hint) => {
  const root = mkdtempSync(join(tmpdir(), "tsl-another-"))
  directories.push(root)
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

describe("the repairs that the message gives", () => {
  it.each([
    ["no assertion", "const f = (n: number): number => -(-n)"],
    ["a name for the value", "const f = (n: number): number => { const m = -n as number; return -m }"],
    ["the comment above the statement", "function f(n: number): number {\n  /* one\n     two */\n  return (n as number)\n}"],
    ["the comment with `//`", "function f(n: number): number { return (// one\n  // two\n  n as number) }"],
  ])("%s", async (_, text) => {
    const root = mkdtempSync(join(tmpdir(), "tsl-repair-"))
    directories.push(root)
    writeFileSync(join(root, "a.ts"), `export ${text}\n`)
    writeFileSync(join(root, "package.json"), '{ "type": "module" }')
    writeFileSync(join(root, "tsconfig.json"), programConfig({ compilerOptions: { target: "es2024", module: "esnext", moduleResolution: "bundler", strict: true, types: [], rootDir: ".", outDir: "out" }, files: ["a.ts"] }))
    expect((await extractTypeValid("tsconfig.json", { repoRoot: root })).outcomes.map(({ status }) => status)).toEqual(["extracted"])
    runCommand(process.execPath, [TSC, "-p", root])
    expect(runCommand(process.execPath, ["--input-type=module", "-e", `import { f } from ${JSON.stringify(join(root, "out/a.js"))}; console.log(f(5))`]).stdout.trim()).toBe("5")
  })
})
