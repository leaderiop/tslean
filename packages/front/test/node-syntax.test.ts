import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { afterEach, describe, expect, it } from "vitest"

import { runCommand } from "../../../tests/support/run-command.mjs"
import { withProject } from "../src/project.ts"
import { shareChecker } from "./support/kept-checker.ts"
import { programConfig } from "./support/program-config.ts"

shareChecker()

/** T-P6-821: TypeScript takes the syntax without an error, and Node reads nothing of the file that the compiler makes. Each row is compiled and run. */

const directories: string[] = []
afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

const IS_NODE_22 = Number.parseInt(runCommand(process.execPath, ["-p", "process.versions.node"]).stdout) < 24
const TSC = fileURLToPath(new URL("../../../node_modules/typescript/bin/tsc", import.meta.url))
const F = "export const f = (n: number): number => n + 1\n"
const DECORATOR = "const d = (value: any): any => value\n"
const LOWER = "Set target to es2025 or lower, for which the compiler rewrites it."

function projectOf(files: Readonly<Record<string, string>>, options: object = {}, roots: ReadonlyArray<string> = ["a.ts"]): string {
  const root = mkdtempSync(join(tmpdir(), "tsl-syntax-"))
  directories.push(root)
  const compilerOptions = { target: "esnext", module: "esnext", moduleResolution: "bundler", strict: true, types: [], rootDir: ".", outDir: "out", ...options }
  const all = { "package.json": '{ "type": "module" }', "m.ts": "export const m = 1\n", "tsconfig.json": programConfig({ compilerOptions, files: roots }), ...files }
  for (const [name, text] of Object.entries(all)) {
    mkdirSync(dirname(join(root, name)), { recursive: true })
    writeFileSync(join(root, name), text)
  }
  return root
}

const errorsOf = (root: string): ReadonlyArray<string> =>
  withProject({ repoRoot: root, tsconfig: "tsconfig.json" }, ({ errors }) => errors.map(({ code, message, span, hint }) => `${code} ${span.file}:${span.line}:${span.column} ${message} ${hint}`))
const refusal = (place: string, what: string, hint: string): string => `TSL-E015 ${place} Syntax that Node does not read: ${what}. Node loads nothing of this file. ${hint}`

/** What Node makes of the JavaScript that the compiler writes: `f(1)`, or the name of the error. */
function compiled(root: string): string {
  runCommand(process.execPath, [TSC, "-p", root])
  const script = `import(${JSON.stringify(pathToFileURL(join(root, "out/a.js")).href)}).then(({ f }) => console.log(f(1)), ({ name }) => console.log(name))`
  return runCommand(process.execPath, ["--no-warnings", "--input-type=module", "-e", script]).stdout.trim()
}

describe("a form that the compiler leaves and Node does not read: the project is refused at its first use", () => {
  const DEFERRED = ["a deferred import", "Leave `defer` out."] as const
  const DECORATED = ["a decorator", LOWER] as const
  const ACCESSOR = ["an accessor field", LOWER] as const
  const AWAIT = ["the name `await` in a module", "Give it another name."] as const
  const STRICT = ["a class, an enum, a namespace or an import with the name `eval` or `arguments`", "Give it another name."] as const
  const HALF = ["a name of an export with half a pair of units", "Give the export another name."] as const
  const PRIVATE = ["a private name in a destructuring pattern", "Read the field by itself: `const y = o.#x`."] as const
  const BODY = ["a function or a class that is the whole body of an `if` or a loop", "Put braces around it."] as const
  it.each<[string, string, string, readonly [string, string], object?]>([
    ["import defer", 'import defer * as m from "./m.js"\nexport const g = (): number => m.m\n', "1:8", DEFERRED],
    ["import defer for a lower target", 'import defer * as m from "./m.js"\nexport const g = (): number => m.m\n', "1:8", DEFERRED, { target: "es2022" }],
    ["import.defer() at the top level", 'void import.defer("./m.js")\n', "1:6", DEFERRED],
    ["import.defer() in a function", 'export const g = (): unknown => import.defer("./m.js")\n', "1:33", DEFERRED],
    ["a decorator of a class", `${DECORATOR}@d class A {}\n`, "2:1", DECORATED],
    ["a decorator after `export`", `${DECORATOR}export @d class A {}\n`, "2:8", DECORATED],
    ["a decorator of a method", `${DECORATOR}class A { @d m(): void {} }\n`, "2:11", DECORATED],
    ["a decorator of a field", `${DECORATOR}class A { @d x = 1 }\n`, "2:11", DECORATED, { experimentalDecorators: false }],
    ["a decorator of a class that is a value", `${DECORATOR}const A = @d class {}\n`, "2:11", DECORATED],
    ["a decorator in a function, after a comment with an @", `/** @param value anything */\n${DECORATOR}function g(): void { @d class A {} }\n`, "3:22", DECORATED],
    ["accessor", "class A { accessor x = 1 }\n", "1:11", ACCESSOR],
    ["static accessor", "class A { static accessor x = 1 }\n", "1:11", ACCESSOR],
    ["a private accessor", "class A { accessor #x = 1 }\n", "1:11", ACCESSOR],
    ["accessor beside the older decorators and fields", "class A { accessor x = 1 }\n", "1:11", ACCESSOR, { experimentalDecorators: true, useDefineForClassFields: false }],
    ["function g(await)", "function g(await: number): number { return 1 }\n", "1:12", AWAIT],
    ["(await) => …", "const g = (await: number): number => 1\n", "1:12", AWAIT],
    ["a function expression `await`", "const g = function await(): void {}\n", "1:11", AWAIT],
    ["an enum `await`", "enum await { A }\n", "1:1", AWAIT],
    ["a namespace `await` in another", "namespace N.await { export const x = 1 }\n", "1:13", AWAIT],
    ["`await` in a namespace", "namespace N { const await = 1 }\n", "1:21", AWAIT],
    ["an enum `await` with an escape", "enum \\u0061wait { A }\n", "1:1", AWAIT],
    ["a parameter `await` with an escape", "const g = (\\u{61}wait: number): number => 1\n", "1:12", AWAIT],
    ["`import await =` in a namespace", "namespace N { export const x = 1 }\nnamespace M { import await = N.x; export const y = await }\n", "2:15", AWAIT],
    ["a pattern in a namespace", "namespace N { const { await } = { await: 1 } }\n", "1:23", AWAIT],
    ["a label `await` in a namespace", "namespace N { await: for (;;) break await }\n", "1:15", AWAIT],
    ["a parameter property `await`", "class A { constructor(public await: number) {} }\n", "1:23", AWAIT],
    ["an enum `eval`", "enum eval { A }\n", "1:1", STRICT],
    ["a namespace `arguments`", "namespace arguments { export const x = 1 }\n", "1:1", STRICT],
    ["a class `arguments` with an escape", "const k = class \\u0061rguments {}\n", "1:11", STRICT],
    ["`export import eval =`", "namespace N { export const x = 1 }\nexport import eval = N.x\n", "2:1", STRICT],
    ["`import eval =`", "namespace N { export const x = 1 }\nimport eval = N.x\nexport const y = eval\n", "2:1", STRICT],
    ["half a pair as the name of an export", "const k = 1\nexport { k as '\\uD800' }\n", "2:15", HALF],
    ["half a pair as the name of all exports", "export * as '\\uDC00' from './m.js'\n", "1:13", HALF],
    ["a class expression `eval`", "const k = class eval {}\n", "1:11", STRICT],
    ["a private name in a pattern", "class A { #x = 1; g(o: A): number { const { #x: y } = o; return y } }\n", "1:45", PRIVATE],
    ["a private name in an assignment", "let y = 0\nclass A { #x = 1; g(o: A): void { ({ #x: y } = o) } }\n", "2:38", PRIVATE],
    ["if (…) function", "if (1) function g() {}\n", "1:8", BODY],
    ["else async function", "if (1) 1\nelse async function g() {}\n", "2:6", BODY],
    ["if (…) class in a function", "function h(): void { if (1) class A {} }\n", "1:29", BODY],
    ["while (…) function*", "while (0) function* g() {}\n", "1:11", BODY],
    ["for … of with a function", "for (const x of []) function g() {}\n", "1:21", BODY],
    ["do function", "do function g() {} while (0)\n", "1:4", BODY],
  ])("%s", (_, text, place, [what, hint], options) => {
    const root = projectOf({ "a.ts": text + F }, options)
    expect(errorsOf(root)).toEqual([refusal(`a.ts:${place}`, what, hint)])
    expect(compiled(root)).toBe("SyntaxError")
  })

  const OLD = (place: string, what: string, hint: string): string => refusal(place, what, hint).replace("Node loads", "Node 22 loads")
  const USING = ["a `using` declaration", LOWER] as const
  const SOURCE = ["`import.source(…)`", "Use an import without a phase."] as const
  const PATTERN = ["a regular expression with flags for a group, or with one name for two groups", "Give the flags to the whole expression, and each group its own name."] as const
  it.each<[string, string, string, readonly [string, string], object?]>([
    ["using", "using x = null\n", "1:1", USING],
    ["await using in a function", "async function g(): Promise<void> { await using x = null }\n", "1:37", USING],
    ["for … of with using", "for (using x of []) {}\n", "1:6", USING],
    ["import.source()", '// @ts-ignore\nexport const g = (): unknown => import.source("./m.js")\n', "2:33", SOURCE],
    ["import.source() for a lower target", '// @ts-ignore\nexport const g = (): unknown => import.source("./m.js")\n', "2:33", SOURCE, { target: "es2022" }],
    ["a flag for a group", "const r = /(?i:a)b/\n", "1:11", PATTERN],
    ["a flag taken from a group", "const r = /x(?m-i:a)b/i\n", "1:11", PATTERN],
    ["one name for two groups", "const r = /(?<a>x)|(?<a>y)/\n", "1:11", PATTERN],
  ])("Node 22 does not read it, a newer one does: %s", (_, text, place, [what, hint], options) => {
    const root = projectOf({ "a.ts": text + F }, options)
    expect(errorsOf(root)).toEqual([OLD(`a.ts:${place}`, what, hint)])
    expect(compiled(root)).toBe(IS_NODE_22 ? "SyntaxError" : "2")
  })

  // The type is a statement of its own, and stands before the class whose comment has it.
  describe("a class of JavaScript with a `@typedef` inside", () => {
    const withTypedef = (before: string, second: string): string => `export class A {\n  ${before}\n  /** @typedef {number} T */\n  second() { return ${second} }\n}\nexport const f = (n) => n + 1\n`
    const js = (text: string, options: object = {}): string => projectOf({ "a.js": text }, { allowJs: true, checkJs: false, ...options }, ["a.js"])
    const syntaxErrorsOf = (root: string): ReadonlyArray<string> => errorsOf(root).filter((error) => !error.startsWith("TSL-E007 ")) // `checkJs` is off.

    it.each(["1", '"using y"'])("is read for what stands before the type, with %s after it", (second) => {
      const root = js(withTypedef("first() { { using x = null } }", second))
      expect(syntaxErrorsOf(root)).toEqual([OLD("a.js:2:15", ...USING)])
      expect(compiled(root)).toBe(IS_NODE_22 ? "SyntaxError" : "2")
    })

    it("names its decorator", () => {
      const root = js(`const d = (value) => value\n${withTypedef("@d first() { return 1 }", '"@d"')}`)
      expect(syntaxErrorsOf(root)).toEqual([refusal("a.js:3:3", ...DECORATED)])
      expect(compiled(root)).toBe("SyntaxError")
    })

    it("has its JSX, which the compiler takes away", () => {
      const root = js(`const React = { createElement: (...a) => a }\n${withTypedef("first() { return <b/> }", '"a/>b"')}`, { jsx: "react" })
      expect(syntaxErrorsOf(root)).toEqual([])
      expect(compiled(root)).toBe("2")
    })
  })

  it("the first use of each form, once", () => {
    const root = projectOf({ "a.ts": `${DECORATOR}class A { @d accessor x = 1; @d accessor y = 2 }\n${F}` })
    expect(errorsOf(root)).toEqual([refusal("a.ts:2:11", ...DECORATED), refusal("a.ts:2:11", ...ACCESSOR)])
  })

  it("an error of TypeScript is said alone, silenced or not", () => {
    const label = "let await = 1\n"
    expect(errorsOf(projectOf({ "a.ts": label + F })).map((error) => error.slice(0, 15))).toEqual(["TSL-E001 a.ts:1"])
    const silenced = { "a.ts": `// @ts-ignore\n${label}${F}`, "o.ts": "export enum eval { A }\n" }
    expect(errorsOf(projectOf(silenced, {}, ["a.ts", "o.ts"])).map((error) => error.slice(0, 15))).toEqual(["TSL-E013 a.ts:2", "TSL-E015 o.ts:1"])
    expect(errorsOf(projectOf({ "a.ts": `// @ts-ignore\n${label}enum eval { A }\n${F}` })).map((error) => error.slice(0, 15))).toEqual(["TSL-E013 a.ts:2"])
  })

  it("in another file of the program", () => {
    const root = projectOf({ "a.ts": `import { k } from "./o.js"\nexport const f = (n: number): number => n + k\n`, "o.ts": "export class A { accessor x = 1 }\nexport const k = 1\n" })
    expect(errorsOf(root)).toEqual([refusal("o.ts:1:18", ...ACCESSOR)])
    expect(compiled(root)).toBe("SyntaxError")
  })

  // Its own functions are in the report, and nobody can load them.
  it("in a file of the project that no other imports", () => {
    expect(errorsOf(projectOf({ "a.ts": F, "o.ts": "export class A { accessor x = 1 }\n" }, {}, ["a.ts", "o.ts"]))).toEqual([refusal("o.ts:1:18", ...ACCESSOR)])
  })

  // Nothing of it is in the JavaScript with these options. Node, which reads the source itself or what `verbatimModuleSyntax` keeps, does not load it.
  it("a deferred import that nothing uses", () => {
    const text = `import defer * as m from "./m.js"\n${F}`
    for (const verbatimModuleSyntax of [false, true]) {
      const root = projectOf({ "a.ts": text }, { verbatimModuleSyntax })
      expect(errorsOf(root)).toEqual([refusal("a.ts:1:8", ...DEFERRED)])
      expect(compiled(root)).toBe(verbatimModuleSyntax ? "SyntaxError" : "2")
    }
  })
})

describe("what Node loads is not refused for its syntax", () => {
  it.each<[string, string, object?]>([
    ["a decorator for a lower target", `${DECORATOR}@d class A { @d x = 1 }\n`, { target: "es2025" }],
    ["an accessor for a lower target", "class A { accessor x = 1 }\n", { target: "es2022" }],
    ["both without a target", `${DECORATOR}class A { @d accessor x = 1 }\n`, { target: undefined }],
    ["an older decorator, which the compiler always rewrites", `${DECORATOR}@d class A {}\n`, { experimentalDecorators: true }],
    ["a decorator beside fields that are assigned", `${DECORATOR}@d class A {}\n`, { useDefineForClassFields: false }],
    ["an accessor without code", "abstract class A { abstract accessor x: number }\n"],
    ["an accessor of a class that is declared", "declare class A { accessor x: number }\n"],
    ["an accessor of a class in a namespace that is declared", "declare namespace N { class A { accessor x: number } }\n"],
    ["the words as names", 'import defer from "./d.js"\nclass A { accessor = defer; defer(): string { return "@d class A { accessor x }" } }\n/** @type {number} a decorator; import defer */\nconst accessor = 1\n'],
    ["a property `defer` of another thing", "const o = { defer: 1 }\nconst k = o.defer\nconst u = import.meta\n"],
    ["`await` as a property", "const o = { await: 1 }\nconst k = o.await\nenum E { await, B = await }\nclass A { await(): void {} }\nnamespace N { export const await = 1 }\nnamespace M { export const { await } = { await: 1 } }\nnamespace P { export const { a: [await] } = { a: [1] } }\nnamespace Q { export import await = N.await }\n"],
    ["half a pair in a string", "export const k = '\\uD800'\n"],
    ["a whole pair as the name of an export", "const k = 1\nexport { k as '\\uD83D\\uDE00' }\n"],
    ["`await` in the types", "interface I { m(await: number): void }\ndeclare function g(await: number): void\nfunction h(await: number): void\nfunction h(n: number): void {}\nnamespace await { export type X = 1 }\n"],
    ["a private name that is read by itself", "class A { #x = 1; g(o: A): number { const { length: y } = \"#x\"; return o.#x + y } h(o: object): boolean { return #x in o } }\n"],
    ["`using` for a lower target, and as a name", "using x = null\nconst using = 1\nconst k = using\n", { target: "es2025", lib: ["esnext"] }],
    ["patterns that every Node reads", "const r = /(?:a)(?=b)(?!c)(?<=d)(?<!e)(?<n>f)(?<m>g)\\(?i:[(?i:]/\n"],
    ["the text of a pattern in a string", 'const s = "/(?i:a)/", t = `(?<a>x)|(?<a>y)`\n'],
    ["a function in the block of an `if`", "if (1) { function g() {} class A {} }\n"],
  ])("%s", (_, text, options) => {
    const root = projectOf({ "a.ts": text + F, "d.ts": "const d = 5\nexport default d\n" }, options)
    expect(errorsOf(root)).toEqual([])
    expect(compiled(root)).toBe("2")
  })

  it("half a pair as the name of an import from a module without types", () => {
    const root = projectOf({ "package.json": '{ "type": "module" }', "any.d.ts": 'declare module "any"\n', "s.ts": "import { '\\uD800' as k } from 'any'\nexport const j: unknown = k\n" }, { lib: ["esnext", "dom"] }, ["any.d.ts", "s.ts"])
    expect(errorsOf(root)).toEqual([refusal("s.ts:1:10", "a name of an export with half a pair of units", "Give the export another name.")])
    runCommand(process.execPath, [TSC, "-p", root])
    expect(runCommand(process.execPath, [join(root, "out/s.js")]).stderr).toContain("SyntaxError")
  })

  // `s.ts` neither imports nor exports: what Node reads it as depends on the project.
  const ALONE = "function g(await: number): number { return 1 }\nconsole.log(g(1))\n"
  it.each<[string, string, object, string, string]>([
    ["nothing says that it is a module", "{}", {}, ALONE, "1"],
    ["the package says module", '{ "type": "module" }', {}, ALONE, ""],
    ["every file is a module for the compiler", "{}", { moduleDetection: "force" }, ALONE, ""],
    ["by Node's own rules", '{ "type": "module" }', { module: "nodenext", moduleResolution: "nodenext" }, ALONE, ""],
    ["CommonJS by Node's own rules", "{}", { module: "nodenext", moduleResolution: "nodenext" }, `${ALONE}export {}\n`, "1"],
    ["CommonJS for every file", "{}", { module: "commonjs" }, `${ALONE}export {}\n`, "1"],
    ["it exports", "{}", {}, `${ALONE}export {}\n`, ""],
  ])("`await` is a name as any other in a file that is no ES module: %s", (_, manifest, options, text, node) => {
    const root = projectOf({ "package.json": manifest, "s.ts": text }, { lib: ["esnext", "dom"], ...options }, ["s.ts"])
    expect(errorsOf(root)).toEqual(node === "1" ? [] : [refusal("s.ts:1:12", "the name `await` in a module", "Give it another name.")])
    runCommand(process.execPath, [TSC, "-p", root])
    expect(runCommand(process.execPath, [join(root, "out/s.js")]).stdout.trim()).toBe(node)
  })

  // A package that Node does not load is a fact about the package: nobody here has read its JavaScript.
  it("a declaration file, and the JavaScript of a package, which is not in the program", () => {
    const files = {
      "a.ts": `import type { A } from "./t.js"\nimport { k } from "pkg"\nexport const g = (a: A): number => a.x + k\n${F}`,
      "t.d.ts": "export class A { accessor x: number }\n",
      "node_modules/pkg/package.json": '{ "name": "pkg", "type": "module", "exports": { "types": "./i.d.ts", "default": "./i.js" } }',
      "node_modules/pkg/i.d.ts": "export declare const k: number\n",
      "node_modules/pkg/i.js": "class A { accessor x = 1 }\nexport const k = 1\n",
    }
    expect(errorsOf(projectOf(files))).toEqual([])
  })
})
