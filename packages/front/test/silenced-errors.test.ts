import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { basename, dirname, join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { afterAll, describe, expect, it } from "vitest"

import { runCommand } from "../../../tests/support/run-command.mjs"
import { withoutSuppressions } from "../src/comments.ts"
import { withProject } from "../src/project.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-685: an error that a comment silences is refused where it ends the program or takes a value away. */

const REPO = fileURLToPath(new URL("../../..", import.meta.url))
const directories: string[] = []
afterAll(() => {
  for (const directory of directories) rmSync(directory, { recursive: true, force: true })
})
function projectOf(files: Readonly<Record<string, string>>): string {
  const root = mkdtempSync(join(tmpdir(), "tsl-silenced-"))
  directories.push(root)
  for (const [name, text] of Object.entries({ "package.json": '{"type":"module"}', ...files })) {
    mkdirSync(dirname(join(root, name)), { recursive: true })
    writeFileSync(join(root, name), text)
  }
  return root
}
const OPTIONS = { target: "es2024", module: "esnext", moduleResolution: "bundler", lib: ["es2024"], strict: true, noEmit: true, types: [], allowImportingTsExtensions: true }
const LIB = {
  "lib.ts": "export const v = 1\nexport function g(): number { return 1 }\nexport class C { p: number = 1 }\n",
  "types.ts": 'export type { v } from "./lib.ts"\nexport const w = 2\n',
  "stars.ts": 'export type * from "./lib.ts"\n',
}
const read = (root: string, tsconfig = "tsconfig.json") =>
  withProject({ repoRoot: root, tsconfig }, (project) => project.errors.map(({ code, message, span, typescriptCode }) => ({ code, message, typescriptCode, file: span.file, line: span.line, column: span.column })))

/** What `f` gives in Node in each file, or the name of the error. */
function inNode(root: string, names: readonly string[], argument: string): Readonly<Record<string, string>> {
  const script = `const all = {}
for (const [name, url] of ${JSON.stringify(names.map((name) => [name, pathToFileURL(join(root, name)).href]))}) {
  try { const { f } = await import(url); all[name] = String(await f(${argument})) } catch (error) { all[name] = error.name }
}
console.log(JSON.stringify(all))`
  const { code, stdout, stderr } = runCommand(process.execPath, ["--no-warnings", "--experimental-strip-types", "--input-type=module", "-e", script])
  expect(code, stderr).toBe(0)
  return JSON.parse(stdout) as Record<string, string>
}
/** The text with every line silenced. */
const silenced = (text: string): string => text.split("\n").map((line) => `// @ts-ignore\n${line}`).join("\n")

const F = "export const f = (): unknown =>"
/** The program, what Node makes of it, the error that the comment silences, and where it stands. */
const REFUSED: Readonly<Record<string, readonly [text: string, node: string, code: number, at: string]>> = {
  "typeof of an import of a type": [`import type { v } from "./lib.ts"\n${F}\n// @ts-ignore\ntypeof v === "undefined" ? 7 : 8`, "7", 1361, "4:8"],
  "one name of an import": [`import { type v } from "./lib.ts"\n${F}\n// @ts-expect-error\ntypeof v`, "undefined", 1361, "4:8"],
  "a read": [`import type { v } from "./lib.ts"\n${F}\n// @ts-ignore\nv`, "ReferenceError", 1361, "4:1"],
  "a call": [`import type { g } from "./lib.ts"\n${F}\n/* @ts-ignore */\ng()`, "ReferenceError", 1361, "4:1"],
  "a class": [`import type { C } from "./lib.ts"\n${F}\n// @ts-ignore\nnew C().p`, "ReferenceError", 1361, "4:5"],
  "a namespace": [`import type * as L from "./lib.ts"\n${F}\n// @ts-ignore\ntypeof L`, "undefined", 1361, "4:8"],
  "a key of an object": [`import type { v } from "./lib.ts"\n${F} ({\n// @ts-ignore\nv })`, "ReferenceError", 1361, "4:1"],
  "an export of a type": [`import { v } from "./types.ts"\n${F}\n// @ts-ignore\nv`, "SyntaxError", 1362, "4:1"],
  "every export as a type": [`import { v } from "./stars.ts"\n${F}\n// @ts-ignore\nv`, "SyntaxError", 1362, "4:1"],
  "after a text with the words of the comment": [`import type { v } from "./lib.ts"\n${F} [\n"// @ts-ignore",\n// @ts-ignore @ts-ignore\ntypeof v][1]`, "undefined", 1361, "5:8"],
}
const ACCEPTED: Readonly<Record<string, readonly [text: string, node: string]>> = {
  "a type of the value": [`import type { v } from "./lib.ts"\n// @ts-ignore\nconst n: typeof v = 1\n${F} n`, "1"],
  "the value itself": [`import { v } from "./lib.ts"\n${F}\n// @ts-ignore\nv`, "1"],
  "another export of the file": [`import { w } from "./types.ts"\n${F}\n// @ts-ignore\nw`, "2"],
  "another error": [`${F}\n// @ts-expect-error\n"a" * 1`, "NaN"],
}

describe("a type used as a value under a comment", () => {
  const refused = Object.entries(REFUSED), accepted = Object.entries(ACCEPTED)
  const files = Object.fromEntries([...refused.map(([, [text]], i) => [`r${i}.ts`, text]), ...accepted.map(([, [text]], i) => [`a${i}.ts`, text])])
  const root = projectOf({ ...LIB, ...files, "tsconfig.json": programConfig({ compilerOptions: OPTIONS, include: ["*.ts"] }) })
  const errors = read(root)
  const node = inNode(root, Object.keys(files), "")

  it.each(refused.map(([name, [, value, number, at]], i) => [name, `r${i}.ts`, value, number, at] as const))("%s", (_name, file, value, number, at) => {
    const own = errors.filter((error) => error.file === file)
    expect(own.map((error) => [error.code, error.typescriptCode, `${error.line}:${error.column}`])).toEqual([["TSL-E013", number, at]])
    expect(own[0]!.message).toMatch(/^Silenced error that the program runs into: TS136[12]: '\w+' cannot be used as a value because it was (?:im|ex)ported using '(?:im|ex)port type'\. The program runs without the value/)
    expect(node[file]).toBe(value)
  })
  it.each(accepted.map(([name, [, value]], i) => [name, `a${i}.ts`, value] as const))("is not %s", (_name, file, value) => {
    expect(errors.filter((error) => error.file === file)).toEqual([])
    expect(node[file]).toBe(value)
  })
})

/** A program for an error of the grammar, and what `f(1)` gives in Node after TypeScript has compiled it. */
type Grammar = Readonly<Record<string, readonly [code: number, text: string, node: string]>>
const NOT_LOADED: Grammar = {
  "rest not last": [1014, "const g = (\n...a: number[], b: number): number => b\nexport const f = (n: number): number => n", "SyntaxError"],
  "async getter": [1042, "class K {\nasync get v(): Promise<number> { return 1 } }\nexport const f = (n: number): number => n", "SyntaxError"],
  "default on a rest": [1048, "const g = (\n...a: number[] = []): number => 1\nexport const f = (n: number): number => n", "SyntaxError"],
  "setter with two": [1049, "class K { set v(\na: number, b: number) {} }\nexport const f = (n: number): number => n", "SyntaxError"],
  "getter with a parameter": [1054, "class K {\nget v(a: number): number { return 1 } }\nexport const f = (n: number): number => n", "SyntaxError"],
  "with": [1101, "export const f = (n: number): number => {\nwith ({ n: 5 }) { return n } }", "SyntaxError"],
  "delete of a parameter": [1102, "export const f = (n: number): number => {\ndelete n\nreturn n }", "SyntaxError"],
  "break to an outer function": [1107, "export const f = (n: number): number => { for (const x of [1, 2]) { [3].forEach(() => {\nbreak }) }\nreturn 1 }", "SyntaxError"],
  "return in module": [1108, "export const f = (n: number): number => n\nreturn 1", "SyntaxError"],
  "duplicate default": [1113, "export const f = (n: number): number => { switch (n) { case 1: return 1; default: return 2\ndefault: return 3 } }", "SyntaxError"],
  "continue to a block": [1115, "export const f = (n: number): number => { q: { for (const x of [1]) {\ncontinue q } }\nreturn 1 }", "SyntaxError"],
  "const without initializer": [1155, "export const f = (n: number): number => {\nconst a: number\nreturn n }", "SyntaxError"],
  "extends twice": [1172, "class A {}\nclass K extends A\nextends A {}\nexport const f = (n: number): number => n", "SyntaxError"],
  "extends two": [1174, "class A {}\nclass B {}\nclass K\nextends A, B {}\nexport const f = (n: number): number => n", "SyntaxError"],
  "export in a function": [1184, "export const f = (n: number): number => {\nexport const a = 1\nreturn 1 }", "SyntaxError"],
  "for of with two": [1188, "export const f = (n: number): number => { let t = 0\nfor (const a, b of [1]) t++\nreturn t }", "SyntaxError"],
  "for of with a value": [1190, "export const f = (n: number): number => { let t = 0\nfor (const a = 1 of [1]) t++\nreturn t }", "SyntaxError"],
  "yield in a plain function": [1214, "export const f = (n: number): number => {\nyield\nreturn n }", "SyntaxError"],
  "arguments declared": [1215, "export const f = (n: number): number => {\nconst arguments = 1\nreturn n }", "SyntaxError"],
  "import in a block": [1232, "export const f = (n: number): number => {\nimport { v } from \"./lib.ts\"\nreturn 1 }", "SyntaxError"],
  "await as a name": [1262, "const await = 5\nexport const f = (n: number): number => n", "SyntaxError"],
  "await in a callback": [1308, "export const f = async (n: number): Promise<number> => {\n[1].forEach((x) => { await x })\nreturn n }", "SyntaxError"],
  "object shorthand with a value": [1312, "export const f = (n: number): number => { const a = 1\nconst o = { a = 2 }\nreturn 1 }", "SyntaxError"],
  "labelled function": [1344, "export const f = (n: number): number => {\nq: function g(): number { return 1 }\nreturn 1 }", "SyntaxError"],
  "use strict with a default": [1346, "function g(a = 1): number {\n\"use strict\"\nreturn a }\nexport const f = (n: number): number => n", "SyntaxError"],
  "generator constructor": [1368, "class K {\n*constructor() {} }\nexport const f = (n: number): number => n", "SyntaxError"],
  "regexp flag twice": [1500, "export const f = (n: number): number =>\n/a/gg.test(\"a\") ? 1 : 0", "SyntaxError"],
  "regexp range": [1517, "export const f = (n: number): number =>\n/[b-a]/.test(\"a\") ? 1 : 0", "SyntaxError"],
  "regexp group unknown": [1532, "export const f = (n: number): number =>\n/\\k<a>(?<b>a)/.test(\"a\") ? 1 : 0", "SyntaxError"],
  "regexp escape with u": [1535, "export const f = (n: number): number =>\n/\\-/u.test(\"-\") ? 1 : 0", "SyntaxError"],
  "no default to import": [1192, "import d from \"./lib.ts\"\nexport const f = (n: number): number =>\nd", "SyntaxError"],
  "an import of a name that is not there": [2305, "import {\ngone } from \"./lib.ts\"\nexport const f = (n: number): number => gone", "SyntaxError"],
  "an import of a name that is almost there": [2724, "import {\nagemt } from \"./long.ts\"\nexport const f = (n: number): number => agemt", "SyntaxError"],
  "an import of the default by a name": [2614, "import {\nonly } from \"./only.ts\"\nexport const f = (n: number): number => only", "SyntaxError"],
  "an export of another file that is not there": [2305, "export {\ngone } from \"./lib.ts\"\nexport const f = (n: number): number => n", "SyntaxError"],
  "an export of a name that is not there": [2304, "export {\ngone }\nexport const f = (n: number): number => n", "SyntaxError"],
  "an export of a name that is almost there": [2552, "const agent = 1\nexport {\nagemt }\nexport const f = (n: number): number => n + agent", "SyntaxError"],
}
const RUNS: Grammar = {
  "optional before required": [1016, "const g = (a?: number,\nb: number): number => b\nexport const f = (n: number): number => g(1, 2)", "2"],
  "modifier twice": [1030, "class K {\nreadonly readonly v = 1 }\nexport const f = (n: number): number => new K().v", "1"],
  "question on a rest": [1047, "const g = (\n...a?: number[]): number => 1\nexport const f = (n: number): number => n", "1"],
  "setter with a default": [1052, "class K {\nset v(a: number = 1) { } }\nexport const f = (n: number): number => n", "1"],
  "enum without a value after a text": [1061, "enum E { A = \"a\",\nB }\nexport const f = (n: number): number =>\nE.B === undefined ? 1 : 0", "1"],
  "async without Promise": [1064, "export const f = async (n: number):\nnumber => n", "1"],
  "static constructor": [1089, "class K {\nstatic constructor() {} }\nexport const f = (n: number): number => n", "1"],
  "setter with a result": [1095, "class K {\nset v(a: number): number { } }\nexport const f = (n: number): number => n", "1"],
  "object with a question": [1162, "const o = {\na?: 5 }\nexport const f = (n: number): number => n", "1"],
  "enum member computed": [1164, "enum E {\n[\"a\" + \"b\"] = 5 }\nexport const f = (n: number): number => n", "1"],
  "comma in a computed name": [1171, "const o = {\n[1, 2]: 5 }\nexport const f = (n: number): number => n", "1"],
  "catch with a type": [1196, "export const f = (n: number): number => { try { throw new Error(\"a\") }\ncatch (e: string) { return 1 } }", "1"],
  "decorator": [1206, "const d = (x: any): any => x\n@d\nfunction g(): number { return 1 }\nexport const f = (n: number): number => n", "1"],
  "abstract outside of a class": [1242, "abstract const a = 1\nexport const f = (n: number): number => n", "1"],
  "abstract in a plain class": [1244, "class K {\nabstract m(): number }\nexport const f = (n: number): number => n", "1"],
  "abstract with a body": [1245, "abstract class K {\nabstract m(): number { return 1 } }\nexport const f = (n: number): number => n", "1"],
  "interface with a body": [1246, "interface I { a: number\n= 5 }\nexport const f = (n: number): number => n", "1"],
  "type with a default": [1247, "type T = { a: number\n= 1 }\nexport const f = (n: number): number => n", "1"],
  "infer outside": [1338, "type T =\ninfer U\nconst a: T = 1\nexport const f = (n: number): number => a + n", "2"],
  "void tested": [1345, "const g = (): void => {}\nexport const f = (n: number): number => {\nif (g()) return 1\nreturn 0 }", "0"],
  "const assertion on a call": [1355, "export const f = (n: number): number =>\n(Math.abs(n) as const)", "1"],
  "tagged chain": [1358, "const o = { g: (x: unknown): number => 1 }\nexport const f = (n: number): number =>\no?.g`a`", "1"],
  "regexp back reference to nothing": [1533, "export const f = (n: number): number =>\n/\\2(a)/.test(\"a\") ? 1 : 0", "0"],
  "import type of a name that is not there": [2305, "import type {\ngone } from \"./lib.ts\"\nexport const f = (n: number): number => n", "1"],
  "an import of a type that is not there": [2305, "import {\ntype gone, v } from \"./lib.ts\"\nexport const f = (n: number): number => v", "1"],
  "export type of a name that is not there": [2304, "export type {\ngone }\nexport const f = (n: number): number => n", "1"],
  "a type that is not there": [2304, "export const f = (n:\nGone): number => 1", "1"],
}

describe("an error of the grammar or a name that is not there, under a comment", () => {
  const all = [...Object.values(NOT_LOADED), ...Object.values(RUNS)]
  const files = Object.fromEntries(all.map(([, text], i) => [`p${i}/a.ts`, silenced(text)]))
  const more = Object.fromEntries(all.flatMap((_, i) => [[`p${i}/lib.ts`, LIB["lib.ts"]], [`p${i}/only.ts`, "const only = 1\nexport default only\n"], [`p${i}/long.ts`, "export const agent = 1\n"]]))
  const root = projectOf({ ...files, ...more, "tsconfig.json": programConfig({ compilerOptions: OPTIONS, include: ["*/*.ts"] }) })
  const errors = read(root)
  // The errors are silenced, so the compiler writes the files and gives 0 or 2.
  runCommand(process.execPath, [join(REPO, "node_modules/typescript/bin/tsc"), "-p", join(root, "tsconfig.json"), "--noEmit", "false", "--allowImportingTsExtensions", "false", "--rewriteRelativeImportExtensions", "--outDir", join(root, "out"), "--rootDir", root])
  writeFileSync(join(root, "out/package.json"), '{"type":"module"}')
  const node = inNode(join(root, "out"), all.map((_, i) => `p${i}/a.js`), "1")
  const texts = (table: Grammar, from: number) => Object.entries(table).map(([name, [number, , value]], i) => [name, i + from, number, value] as const)

  it.each(texts(NOT_LOADED, 0))("%s", (_name, i, number, value) => {
    const own = errors.filter(({ file }) => file === `p${i}/a.ts`)
    expect(own.map(({ code }) => code)).toEqual(own.map(() => "TSL-E013"))
    expect(own.map(({ typescriptCode }) => typescriptCode)).toContain(number)
    expect(own[0]!.message).toMatch(/^Silenced error that the program runs into: TS\d+: .* Node does not load a file/)
    expect(node[`p${i}/a.js`]).toBe(value)
  })
  it.each(texts(RUNS, Object.keys(NOT_LOADED).length))("is not %s", (_name, i, _number, value) => {
    expect(errors.filter(({ file }) => file === `p${i}/a.ts`)).toEqual([])
    expect(node[`p${i}/a.js`]).toBe(value)
  })
})

describe("where the errors are asked for", () => {
  const TYPE_AS_VALUE = 'import type { v } from "./lib.ts"\nexport const f = (): string =>\n// @ts-ignore\ntypeof v\n'
  it("finds them in a project with references", () => {
    const composite = { ...OPTIONS, noEmit: false, emitDeclarationOnly: true, composite: true, outDir: "out" }
    const root = projectOf({
      "other/o.ts": "export const o = 1\n", "other/tsconfig.json": programConfig({ compilerOptions: composite, include: ["*.ts"] }),
      "own/lib.ts": LIB["lib.ts"], "own/a.ts": TYPE_AS_VALUE, "own/tsconfig.json": programConfig({ compilerOptions: OPTIONS, include: ["*.ts"], references: [{ path: "../other" }] }),
    })
    expect(read(root, "own/tsconfig.json").map(({ code, file, line }) => [code, file, line])).toEqual([["TSL-E013", "own/a.ts", 4]])
  })
  it("leaves the words to TypeScript where no comment silences it", () => {
    const root = projectOf({ ...LIB, "a.ts": TYPE_AS_VALUE.replace("// @ts-ignore\n", ""), "b.ts": TYPE_AS_VALUE, "tsconfig.json": programConfig({ compilerOptions: OPTIONS, include: ["*.ts"] }) })
    expect(read(root).map(({ code, file, typescriptCode }) => [code, file, typescriptCode])).toEqual([["TSL-E001", "a.ts", 1361]])
  })
})

describe("the text without the comments that suppress", () => {
  const BLANKED: readonly (readonly [text: string, without: string | undefined])[] = [
    ["// @ts-ignore\n1", "//  ts-ignore\n1"],
    ["//// @ts-expect-error a@b\n1", "////  ts-expect-error a@b\n1"],
    ["/* a@b\n * @ts-ignore */ 1\n// @ts-ignore\n2", "/* a@b\n *  ts-ignore */ 1\n//  ts-ignore\n2"],
    ['f("// @ts-ignore") // @ts-ignore', 'f("// @ts-ignore") //  ts-ignore'],
    ...["1", "// see @ts-ignore\n1", '"// @ts-ignore"', "/* @ts-ignore\n */ 1"].map((text) => [text, undefined] as const),
  ]
  const root = projectOf({ ...Object.fromEntries(BLANKED.map(([text], i) => [`b${i}.ts`, text])), "tsconfig.json": programConfig({ compilerOptions: OPTIONS, include: ["*.ts"] }) })
  const found = withProject({ repoRoot: root, tsconfig: "tsconfig.json" }, ({ sourceFiles }) => new Map(sourceFiles.map((file) => [basename(file.fileName), withoutSuppressions(file)])))
  it.each(BLANKED.map(([text, without], i) => [text, `b${i}.ts`, without] as const))("%j", (_text, file, without) => {
    expect(found.has(file)).toBe(true)
    expect(found.get(file)).toBe(without)
  })
})
