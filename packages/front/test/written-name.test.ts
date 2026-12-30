import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { runCommand } from "../../../tests/support/run-command.mjs"
import { extractTypeValid } from "../src/extract.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-682: a name that the program writes somewhere is no constant for its readers, whatever it is declared as and however the error is silenced. */

const directories: string[] = []
afterAll(() => {
  for (const directory of directories) rmSync(directory, { recursive: true, force: true })
})

type Files = Readonly<Record<string, string>>
interface Row {
  readonly files: Files
  /** What `f` of `a.ts` gives in Node, or the name of the error. */
  readonly node: string
  /** The refusal of `f`, where it is at the use of the class and not one for what `f` depends on. */
  readonly code?: string
}
interface Judged {
  readonly outcome: (row: number) => string
  readonly reason: (row: number) => string
  readonly node: readonly string[]
  /** The declarations with two outcomes, which no report can hold. */
  readonly twice: readonly string[]
}
/** One project with a directory for each row. Each line has the comment that hides the error of TypeScript, so that nothing but the rule can refuse. */
async function judged(rows: Readonly<Record<string, Row>>): Promise<Judged> {
  const root = mkdtempSync(join(tmpdir(), "tsl-written-"))
  directories.push(root)
  const put = (name: string, text: string): void => {
    mkdirSync(dirname(join(root, name)), { recursive: true })
    writeFileSync(join(root, name), text)
  }
  const compilerOptions = { target: "es2024", module: "esnext", moduleResolution: "bundler", lib: ["es2024"], strict: true, noEmit: true, types: [], allowImportingTsExtensions: true, moduleDetection: "force" }
  put("package.json", '{"type":"module"}')
  put("tsconfig.json", programConfig({ compilerOptions, include: ["**/*.ts"] }))
  const all = Object.values(rows)
  for (const [i, { files }] of all.entries()) for (const [name, text] of Object.entries(files)) put(`r${i}/${name}`, text.split("\n").map((line) => `// @ts-ignore\n${line}`).join("\n"))
  const urls = all.map(({ files }, i) => Object.keys(files).sort((a, b) => Number(a === "a.ts") - Number(b === "a.ts")).map((name) => pathToFileURL(join(root, `r${i}`, name)).href))
  const script = `const all = []
for (const urls of ${JSON.stringify(urls)}) {
  let result
  for (const url of urls) try { const m = await import(url); try { m.w?.() } catch {} result = m.f === undefined ? result : String(m.f()) } catch (error) { result = error.name }
  all.push(result)
}
console.log(JSON.stringify(all))`
  const { code, stdout, stderr } = runCommand(process.execPath, ["--no-warnings", "--experimental-strip-types", "--input-type=module", "-e", script])
  expect(code, stderr).toBe(0)
  const { outcomes, program } = await extractTypeValid(join(root, "tsconfig.json"), { repoRoot: root })
  return {
    node: JSON.parse(stdout) as string[],
    twice: outcomes.map(({ decl }) => decl as string).filter((decl, i, all) => all.indexOf(decl) !== i),
    outcome: (row) => {
      const own = outcomes.find(({ decl }) => decl === `v:r${row}/a.ts#f`)
      return own === undefined ? "none" : own.status === "extracted" ? "extracted" : own.codes.join(" ")
    },
    reason: (row) => program.diagnostics.filter(({ code: own, span }) => own === "TSL-E253" && span.file.startsWith(`r${row}/`)).map(({ message }) => message).join("\n"),
  }
}

const F = "\nexport const f = (): unknown => "
const row = (node: string, text: string, more: Files = {}): Row => ({ node, files: { "a.ts": text, ...more } })

/** What can be written, a use of it, and a value that shows the write. */
const KINDS = {
  function: ["function g(): number { return 1 }", "g()", "((): number => 2)"],
  class: ["class g { static m(): number { return 1 } }", "g.m()", "(class { static m(): number { return 2 } })"],
  constant: ["const g: number = 1", "g", "2"],
  "constant with a function": ["const g = (): number => 1", "g()", "((): number => 2)"],
} as const
/** Each form of a write to `g`, and what Node gives for a function or a class. A write to a `const` throws. */
const WRITES: Readonly<Record<string, readonly [string, string]>> = {
  "g = v": ["2", "g = V"], "(g) = v": ["2", ";(g) = V"], "(g as T) = v": ["2", ";(g as any) = V"], "g! = v": ["2", "g! = V"], "g &&= v": ["2", "g &&= V"], "g ??= v": ["1", "g ??= V"],
  "g += v": ["TypeError", "g += V"], "g++": ["TypeError", "g++"], "--g": ["TypeError", "--g"], "(g)++": ["TypeError", ";(g)++"], "a chain": ["2", "let z: any = 0\nz = g = V"], "in an expression": ["2", "void (g = V)"],
  "[g] = v": ["2", ";[g] = [V]"], "[...g] = v": ["TypeError", ";[...g] = [V]"], "[g = v] = v": ["2", ";[g = V] = []"], "({ g } = v)": ["2", ";({ g } = { g: V })"], "({ k: g } = v)": ["2", ";({ k: g } = { k: V })"],
  "({ g = v } = v)": ["2", ";({ g = V } = {})"], "({ ...g } = v)": ["TypeError", ";({ ...g } = { a: 1 })"], "[{ k: [g] }] = v": ["2", ";[{ k: [g] }] = [{ k: [V] }]"],
  "for (g of v)": ["2", "for (g of [V]) {}"], "for (g in v)": ["TypeError", "for (g in { a: 1 }) {}"], "for ([g] of v)": ["2", "for ([g] of [[V]]) {}"], "delete g": ["SyntaxError", "delete g"],
}
const LIB = { "lib.ts": "export const v: number = 1\nexport function g(): number { return 1 }" }
const G = "function g(): number { return 1 }\n", W = "g = (): number => 2"
const REFUSED: Readonly<Record<string, Row>> = {
  ...Object.fromEntries(Object.entries(KINDS).flatMap(([kind, [declaration, use, value]]) => Object.entries(WRITES).map(([form, [node, text]]) => {
    const isConstant = kind.startsWith("constant")
    return [`${kind}: ${form}`, row(isConstant && form !== "g ??= v" && node !== "SyntaxError" ? "TypeError" : node, `${declaration}\n${text.replaceAll("V", value)}${F}${use}`)]
  }))),
  "in a function that is refused": row("2", `${G}export const w = (): void => { ${W} }${F}g()`),
  "in a function that nobody calls": row("1", `${G}const w = (): void => { ${W} }${F}g()`),
  "in a method": row("1", `${G}export class W { m(): void { ${W} } }${F}g()`),
  "in a function of an object": row("1", `${G}export const o = { m(): void { ${W} } }${F}g()`),
  "in a function of a function": row("1", `${G}export const o = () => (): void => { ${W} }${F}g()`),
  "in the function itself": row("1", `function g(): number { ${W}\nreturn 1 }${F}g()`),
  "in another file": row("1", `import { g } from "./lib.ts"${F}g()`, { ...LIB, "b.ts": `import { g } from "./lib.ts"\n${W}` }),
  "in another file, by another name": row("1", `import { v } from "./lib.ts"${F}v`, { ...LIB, "b.ts": 'import { v as q } from "./lib.ts"\nq = 2\nq = 3' }),
  "in another file, through a re-export": row("1", `import { v } from "./lib.ts"${F}v`, { ...LIB, "c.ts": 'export { v as r } from "./lib.ts"', "b.ts": 'import { r } from "./c.ts"\nr = 2' }),
  "of a function with overloads": row("2", `function g(x: number): number\nfunction g(x: string): number\nfunction g(x: unknown): number { return 1 }\n${W}${F}g(1)`),
  "of a generic function": row("2", `function g<T>(x: T): T { return x }\n${W}${F}g(1)`),
  "of a function that is the default export": row("2", `export default ${G}${W}${F}g()`),
  "of the class of an object": { ...row("2", `class K { v(): number { return 1 } }\nK = class { v(): number { return 2 } }${F}new K().v()`), code: "TSL-E213" },
  "of the class of an object with a constructor": { ...row("2", `class K { readonly v: number; constructor() { this.v = 1 } }\nK = class { readonly v: number; constructor() { this.v = 2 } }${F}new K().v`), code: "TSL-E205" },
  "of the class of an error": { ...row("TypeError", `class K extends Error {}\nK = TypeError${F}{ try { throw new K("a") } catch (e) { return e instanceof TypeError ? "TypeError" : 1 } }`), code: "TSL-E205" },
  "of the class that another extends": { ...row("2", `class K { readonly v: number; constructor() { this.v = 1 } }\nK = class { readonly v: number; constructor() { this.v = 2 } }\nclass D extends K {}${F}new D().v`), code: "TSL-E205" },
  "by the text of `eval`": row("2", `${G}eval("g = () => 2")${F}g()`),
  "of a class, by the text of `eval`": row("2", `class K { static m(): number { return 1 } }\n;(eval as any)("K = class { static m() { return 2 } }")${F}K.m()`),
  "by the text of a second `eval`": row("2", `${G}eval(String(1))\neval("g = () => 2")${F}g()`),
  "by the text of `eval` that counts": row("TypeError", `${G}export const w = (): void => { eval("g++") }${F}g()`),
  "by the text of `eval` that counts down": row("TypeError", `${G}export const w = (): void => { eval("--g") }${F}g()`),
  "by the text of `eval` that deletes": row("1", `${G}export const w = (): void => { eval("delete g") }${F}g()`),
  "by the text of `eval` in the head of a loop": row("2", `${G}const h = (): number => 2\nexport const w = (): void => { eval("for (g of [h]) 0") }${F}g()`),
  // A call without a parenthesis, with an escaped `=`. It writes the global `g`, which only a page has.
  "by the text of `eval` that calls with a template": row("1", `${G}export const w = (): void => { eval("Function\`g\\\\x3d h\`\`\`") }${F}g()`),
  "by a text of `eval` that is no literal": row("2", `${G}const e: string = "g = () => 2"\nexport const w = (): void => { eval(e) }${F}g()`),
  "by a text of `eval` with a second argument": row("2", `${G}export const w = (): void => { (eval as any)("g = () => 2", 0) }${F}g()`),
  // JavaScript ignores the second argument. More is refused here than must be.
  "by a text of `eval` that only reads, with a second argument": row("1", `${G}export const w = (): void => { (eval as any)("g", 0) }${F}g()`),
  "by the text of `eval` in a function": row("2", `${G}export const w = (): void => { eval("g = () => 2") }${F}g()`),
}
/** A name that the function itself declares: the refusal is at its declaration. */
const LOCAL: Readonly<Record<string, Row>> = Object.fromEntries(Object.entries({
  "a = 2": ["TypeError", "const a: number = 1\na = 2\nreturn a"], "a++": ["TypeError", "const a: number = 1\na++\nreturn a"], "a += 2": ["TypeError", "const a: number = 1\na += 2\nreturn a"],
  "in a function of it": ["1", "const a: number = 1\nconst c = (): void => { a = 2 }\nreturn a"], "of a `for`": ["TypeError", "let t = 0\nfor (const x of [1, 2]) { x = 5\nt += x }\nreturn t"],
  "of a pattern": ["TypeError", "const { a } = { a: 1 }\na = 2\nreturn a"], "of a pattern of a list": ["TypeError", "const [a] = [1]\na = 2\nreturn a"],
}).map(([name, [node, body]]) => [name, row(node!, `${F}{\n${body}\n}`)]))
const EXTRACTED: Readonly<Record<string, Row>> = {
  "no write": row("1", `${G}${F}g()`),
  "a key of that name": row("1", `${G}let z = 0\n;({ g: z } = { g: 2 })${F}g()`),
  "a value for a key": row("1", `${G}export const h = (): unknown => { const o = { g }\nreturn o }${F}g()`),
  "a value in a pattern that is written": row("1", `const g: number = 1\nlet z: number | undefined = 0\n;({ z = g } = {})${F}g`),
  "a `let` of a loop": row("10", `${F}{\nlet t = 0\nfor (let x of [1, 2]) { x = 5\nt += x }\nreturn t }`),
  "a local of that name": row("1", `${G}export const h = (): number => { let g = 1\ng = 2\nreturn g }${F}g()`),
  "a `const` beside `eval`": row("1", `const g: number = 1\nexport const w = (): void => { eval("g = 2") }${F}g`),
  "a method with the name `eval`": row("1", `${G}export const w = (h: { eval(s: string): void }): void => { h.eval("g = 2") }${F}g()`),
  "`eval` of a text that writes nothing": row("1", `${G}export const w = (): unknown => eval("1 + 1")${F}g()`),
  // T-P6-721: a text that only reads.
  "`eval` of a parameter": row("1", `${G}export function w(n: number): number { return eval("n") as number }${F}g()`),
  "`eval` of a text with members, operators and a second statement": row("1", `${G}export const w = (o: { readonly n: number }, l: readonly number[]): unknown => (eval as any)("o.n + l[0] / 2 - -1; typeof g")${F}g()`),
  "`eval` of a template": row("1", `${G}export const w = (n: number): unknown => eval(\`n > 1 ? "a" : 'b'\`)${F}g()`),
  "`eval` of the function itself": row("1", `${G}export const w = (): unknown => eval("g")${F}g()`),
  // The text calls `eval` with "g= 2" and shows neither a call nor the `=`. By such a call `eval` has the global names alone (review of T-P6-721).
  "`eval` of a text with a hidden call": row("1", `${G}export const w = (): unknown => eval("'g\\\\x3d 2' instanceof { [Symbol.hasInstance]: eval }")${F}g()`),
  "`eval` by another name": row("1", `${G}export const w = (): void => { (0, eval)("1") }${F}g()`),
  // An ES module throws at a write through its object.
  "a write through the object of the module": row("1", `import { v } from "./lib.ts"${F}v`, { ...LIB, "b.ts": 'import * as L from "./lib.ts"\nL.v = 2' }),
  "a local `let`": row("2", `${F}{\nlet a = 1\na = 2\nreturn a }`),
  "a local `let` of a pattern": row("2", `${F}{\nlet { a } = { a: 1 }\na = 2\nreturn a }`),
  "a local `let` of a pattern of a list": row("2", `${F}{\nlet [a] = [1]\na = 2\nreturn a }`),
  "a parameter": row("2", `const h = (a: number): number => { a = a + 1\nreturn a }${F}h(1)`),
  "a parameter of a pattern": row("2", `const h = ({ a }: { a: number }): number => { a = a + 1\nreturn a }${F}h({ a: 1 })`),
}

describe("a name that the program writes", () => {
  const rows: Readonly<Record<string, Row>> = { ...REFUSED, ...LOCAL, ...EXTRACTED }
  let outcome: Judged["outcome"], reason: Judged["reason"], node: Judged["node"], twice: Judged["twice"]
  beforeAll(async () => {
    ({ outcome, reason, node, twice } = await judged(rows))
  }, 120_000)
  const names = Object.keys(rows)
  it.each(names.map((name, i) => [name, i] as const))("%s", (name, i) => {
    expect(node[i]).toBe(rows[name]!.node)
    if (name in EXTRACTED) return expect(outcome(i)).toBe("extracted")
    expect(outcome(i)).toBe(name in LOCAL ? "TSL-E253" : rows[name]!.code ?? "TSL-E217")
    expect(reason(i)).toMatch(name in LOCAL ? /: the `const` is written at r\d+\/a\.ts:\d+:\d+, and JavaScript throws there$/ : /: (?:function|class|constant) \w+ is written at r\d+\/\w+\.ts:\d+:\d+, and a reader gets what is there then$/m)
  })
  it("gives each declaration one outcome", () => {
    expect(twice).toEqual([])
  })
  it("says where the first write is", () => {
    const i = names.indexOf("in another file, by another name")
    expect(reason(i)).toContain(`: constant v is written at r${i}/b.ts:4:1, and a reader gets what is there then`)
    const second = names.indexOf("by the text of a second `eval`")
    expect(reason(second)).toContain(`is written at r${second}/a.ts:4:1, `)
  })
})

describe("a class of Effect whose name the program writes", () => {
  const DECLARED = 'import { Context, Data, Effect } from "effect"\nexport class A extends Data.TaggedError("A")<{ readonly n: number }> {}\nexport class S extends Context.Service<S, { readonly get: Effect.Effect<number> }>()("S") {}\n'
  const READ = "export const f = Effect.gen(function* () { const s = yield* S\nreturn yield* s.get })\n"
  it.each([
    ["is refused with its readers", "// @ts-ignore\nA = 1\n// @ts-ignore\nS = 1\n", ["t:a.ts#A TSL-E253", "t:a.ts#S TSL-E253", "v:a.ts#f TSL-E217"]],
    ["is not refused without a write", "", ["t:a.ts#A ", "t:a.ts#S ", "v:a.ts#f "]],
  ] as const)("%s", async (_name, writes, expected) => {
    const root = mkdtempSync(join(tmpdir(), "tsl-written-"))
    directories.push(root)
    symlinkSync(join(import.meta.dirname, "../../../node_modules"), join(root, "node_modules"))
    writeFileSync(join(root, "a.ts"), DECLARED + writes + READ)
    const compilerOptions = { target: "es2024", module: "esnext", moduleResolution: "bundler", lib: ["es2024", "dom"], strict: true, noEmit: true, types: [] }
    writeFileSync(join(root, "tsconfig.json"), programConfig({ compilerOptions, include: ["*.ts"] }))
    const { outcomes } = await extractTypeValid(join(root, "tsconfig.json"), { repoRoot: root })
    expect(outcomes.filter(({ decl }) => !decl.includes("top-level")).map(({ decl, codes }) => `${decl} ${codes.join()}`)).toEqual(expected)
  })
})

/** T-P6-721: `eval` of a text that only reads writes no name, but it hands out what it reads, and the code around it can write that. */
describe("what `eval` of a name hands out", () => {
  const DECLARED = "export function g(): number { return 1 }\nexport class K { static m(): number { return 1 } }\nexport const o: { readonly n: number } = { n: 1 }\nexport const l: readonly number[] = [1]\nexport const k: number = 1\nclass R { constructor() { return K } }\n"
  const USES: Readonly<Record<string, string>> = { g: "g()", K: "K.m()", o: "o.n", l: "l.length", k: "k", at: "[2].at(0) === 2 ? 1 : 0", abs: "Math.abs(-1)" }
  /** The text, what the code does with its value, and whose readers get another value in an ES module and in a CommonJS file. */
  const HANDED: Readonly<Record<string, readonly [string, string, string, string]>> = {
    globalThis: ["globalThis", "m.g = () => 2\nm.k = 2", "", ""],
    "a function": ["g", "m.x = 2\nm.prototype = {}", "", ""],
    "a class": ["K", "m.m = () => 2", "K", "K"],
    "a getter that gives the class": ["zz", "m.m = () => 2", "K", "K"],
    "a field on what a constructor gives": ["new class extends R { m }", "", "K", "K"],
    "a built-in": ["Math", "m.abs = () => 2", "abs", "abs"],
    "the prototype of a built-in": ["Array.prototype", "m.at = () => 3", "at", "at"],
  }
  /** An ES module has none of these names, and Node does not load it. */
  const COMMONJS_ALONE: typeof HANDED = {
    module: ["module", "m.exports.g = () => 2\nm.exports.k = 2", "", "g k"],
    exports: ["exports", "m.g = () => 2\nm.k = 2", "", "g k"],
    require: ["require", 'm("./c.js").g = () => 2\nm("./c.js").k = 2', "", "g k"],
    "the cache of require": ["require.cache", "for (const e of Object.values(m) as any[]) if (e.exports.K !== undefined) e.exports.g = () => 2", "", "g"],
  }
  /** Those whose text names a `const`, which a CommonJS file has as a member of `exports` alone. */
  const ES_ALONE: typeof HANDED = { "an object": ["o", "m.n = 2", "o", ""], "a list": ["l", "m.push(3)", "l", ""] }
  const ARGUMENTS = 'export function w(a: () => number): any { const m: any = eval("arguments")\nm[0] = () => 2\nreturn a() }\nw(g)'
  const root = mkdtempSync(join(tmpdir(), "tsl-handed-"))
  directories.push(root)
  const rows = (["module", "commonjs"] as const).flatMap((type) => [
    ...Object.entries(type === "module" ? { ...HANDED, ...ES_ALONE } : { ...HANDED, ...COMMONJS_ALONE }).map(([name, [text, write, es, commonjs]]) => ({ name, type, code: `const m: any = eval(${JSON.stringify(text)})\ntry { ${write} } catch {}`, changed: type === "module" ? es : commonjs })),
    { name: "arguments", type, code: ARGUMENTS, changed: "" },
  ])
  const at = (i: number): string => join(root, `r${i}`)
  let node: Readonly<Record<string, number>>[]
  beforeAll(() => {
    const compilerOptions = { target: "es2024", module: "nodenext", moduleResolution: "nodenext", lib: ["es2024"], types: [], strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true }
    const getter = 'Object.defineProperty(globalThis, "zz", { get() { return K }, configurable: true })\n'
    for (const [i, { type, code }] of rows.entries()) {
      mkdirSync(at(i))
      writeFileSync(join(at(i), "package.json"), JSON.stringify({ type }))
      writeFileSync(join(at(i), "tsconfig.json"), programConfig({ compilerOptions: { ...compilerOptions, noEmit: true }, include: ["*.ts"] }))
      writeFileSync(join(at(i), "c.ts"), DECLARED + ((code.includes('"zz"') ? getter : "") + code).split("\n").map((line) => `// @ts-ignore\n${line}`).join("\n"))
      writeFileSync(join(at(i), "a.ts"), `import { g, K, o, l, k } from "./c.js"\n${Object.entries(USES).map(([name, use]) => `export const f_${name} = (): number => ${use}\n`).join("")}`)
    }
    writeFileSync(join(root, "tsconfig.json"), programConfig({ compilerOptions: { ...compilerOptions, outDir: "out", rootDir: "." }, include: ["r*/*.ts"] }))
    const tsc = runCommand(process.execPath, [join(import.meta.dirname, "../../../node_modules/typescript/bin/tsc"), "-p", root])
    expect(tsc.code, tsc.stdout).toBe(0)
    // Each in a process of its own: a changed built-in stays changed.
    node = rows.map(({ type }, i) => {
      writeFileSync(join(root, "out", `r${i}`, "package.json"), JSON.stringify({ type }))
      const url = pathToFileURL(join(root, "out", `r${i}`, "a.js")).href
      const { code, stdout, stderr } = runCommand(process.execPath, ["--input-type=module", "-e", `const a = await import(${JSON.stringify(url)}); console.log(JSON.stringify(Object.fromEntries(${JSON.stringify(Object.keys(USES))}.map((n) => { try { return [n, (a.default ?? a)["f_" + n]()] } catch { return [n, 0] } }))))`])
      expect(code, stderr).toBe(0)
      return JSON.parse(stdout) as Record<string, number>
    })
  }, 120_000)
  it.each(rows.map(({ name, type }, i) => [name, type, i] as const))("%s, in a file that is %s", async (_name, type, i) => {
    const changed = Object.keys(USES).filter((name) => node[i]![name] !== 1)
    expect(changed.join(" ")).toBe(rows[i]!.changed)
    const { outcomes, program } = await extractTypeValid(join(at(i), "tsconfig.json"), { repoRoot: at(i) })
    const accepted = Object.keys(USES).filter((name) => outcomes.some(({ decl, status }) => decl === `v:a.ts#f_${name}` && status === "extracted"))
    // Whoever gets another value is refused, or an entry says what is assumed for that function.
    const entries = program.modules.flatMap(({ assumptions }) => assumptions.map(({ id }) => id as string))
    expect(accepted.filter((name) => changed.includes(name) && !entries.includes(`a:realm.1.f_${name}.unshown`))).toEqual([])
    // No text here writes `g`. In a CommonJS file the state of the module is judged, and its readers are refused.
    expect(accepted.includes("g")).toBe(type === "module")
  })
})
