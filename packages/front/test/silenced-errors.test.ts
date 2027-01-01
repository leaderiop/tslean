import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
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

/** A statement and an error of it. Node reads nothing of a file with one of these, once TypeScript has compiled it. */
const NOT_LOADED: readonly (readonly [code: number, text: string])[] = [
  [1014, "const g = (...a: number[], b: number) => b"],
  [1048, "const g = (...a: number[] = []) => 1"],
  [1049, "class K { set v() {} }"],
  [1053, "class K { set v(...a: any) {} }"],
  [1054, "class K { get v(a: number) { return 1 } }"],
  [1091, "for (const a, b in {}) {}"],
  [1215, "function g(): void { arguments = 1 as any }"],
  [1215, "function g(): void { eval = 1 as any }"],
  [1101, "function g(): void { with ({}) {} }"],
  [1102, "function g(): void { let a = 1; delete a }"],
  [1103, "function g(): void { for await (const x of []) {} }"],
  [1107, "function g(): void { continue }"],
  [1107, "function g(): void { break }"],
  [1106, "let async: any; for (async of []) {}"],
  [1107, "function g(): void { for (;;) { (() => { break })() } }"],
  [1108, "return 1"],
  [2339, "class K { m() { return this.#z } }"],
  [1113, "switch (1 as number) { default: default: }"],
  [1115, "q: { for (;;) { continue q } }"],
  [1107, "function g(): void { break q }"],
  [1123, "const"],
  [1214, "let;"],
  [1155, "const a: number"],
  [1155, "using a"],
  [1156, "if (1) const a = 1"],
  [1156, "if (1) let a = 1"],
  [1163, "function g(): void { yield 1 }"],
  [1172, "class A {} class K extends A extends A {}"],
  [1174, "class A {} class B {} class K extends A, B {}"],
  [1182, "const { a }"],
  [1182, "let [a]"],
  [1186, "const [...a = []] = [1]"],
  [1188, "for (const a, b of []) {}"],
  [1189, "for (const a = 1 in {}) {}"],
  [1190, "for (const a = 1 of []) {}"],
  [1197, "try {} catch (e = 1) {}"],
  [1210, "class K { m() { var arguments = 1 } }"],
  [1210, "class K { m(eval: number) { } }"],
  [1211, "class { }"],
  [1214, "\"use strict\"; let static = 1"],
  [1213, "class K { m() { let static = 1 } }"],
  [1214, "let static = 1"],
  [1215, "let eval = 1"],
  [1258, "{ export default 1 }"],
  [1232, "{ import a from \"./b.ts\" }"],
  [1233, "{ export * from \"./b.ts\" }"],
  [1262, "let await = 1"],
  [1300, "const h = async () => { with ({}) {} }"],
  [1308, "function g(): void { await 1 }"],
  [1312, "const o = { f = 1 }"],
  [1341, "class K { get constructor() { return 1 } }"],
  [1344, "function g(): void { q: function h() {} }"],
  [1344, "function g(): void { q: const a = 1 }"],
  [1344, "function g(): void { q: class A {} }"],
  [1346, "function h(a = 1) { \"use strict\" }"],
  [1347, "function h({ a }: any) { \"use strict\" }"],
  [1359, "function g(): void { async () => { let await = 1 } }"],
  [1359, "const h = async (await: number) => 1"],
  [1368, "class K { *constructor() {} }"],
  [1368, "class K { async *constructor() {} }"],
  [1156, "if (1) using a = null"],
  [18016, "#a in f"],
  [18016, "const o = { #a: 1 }"],
  [1232, "function g(): void { import \"./b.ts\" }"],
  [1233, "function g(): void { export {} }"],
  [1491, "export using a = null"],
  [1492, "using { a } = null as any"],
  [1493, "for (using a in {}) {}"],
  [1494, "for (await using a in {}) {}"],
  [1495, "export await using a = null"],
  [1547, "switch (1 as number) { case 1: using a = null }"],
  [1548, "switch (1 as number) { case 1: await using a = null }"],
  [18011, "class K { #a = 1; m() { delete this.#a } }"],
  [18012, "class K { #constructor = 1 }"],
  [1451, "class K { #a = 1; m() { return #a } }"],
  [5076, "const k = (1 as any) ?? 2 || 3"],
  [18013, "class K { #a = 1 } new K().#a"],
  [18016, "f.#a"],
  [18024, "enum E { #a = 1 }"],
  [18037, "class K { static { await 1 } }"],
  [18038, "class K { static { for await (const x of []) {} } }"],
  [18041, "class K { static { return } }"],
  [1214, "let let = 1"],
  [2660, "function g(): void { super.a }"],
  [2337, "function g(): void { super() }"],
  [2462, "const [...a, b] = [1, 2]"],
  [2660, "const h = () => super.a"],
  [2699, "class K { static prototype = 1 }"],
  [2699, "class K { static prototype: number }"],
  [2699, "class K { static prototype() {} }"],
  [2337, "class A {} class K extends A { a = super() }"],
  [2462, "const h = ([...a, b]: number[]) => 1"],
  [1106, "for (async of [1]);"],
  [1107, "q: for (;;) { const h = () => { continue q } }"],
  [1346, "const h = ({ a }: any) => { \"use strict\" }"],
  [1091, "for (let a, b in {}) ;"],
  [1189, "for (var a = 1 in {}) ;"],
  [1190, "for (var a = 1 of []) ;"],
  [1197, "try {} catch ({ a } = 1) {}"],
  [1155, "for (const a;;) {}"],
  [2339, "class K { m(o: any) { return this.#z } }"],
  [2339, "class K { m(o: any) { return this.#z } }"],
  [1108, "type T = 1;return 1"],
  [1200, "const h = (a: number)\n// @ts-ignore\n=> a"],
  [1200, "const h = async (a: number)\n// @ts-ignore\n=> a"],
  [2523, "const h = function* (a = yield) {}"],
  [2524, "const h = async (a = await 1) => 1"],
  [2524, "class K { async m(a = await 1) {} }"],
  // A name that is not there.
  [2304, "export {gone}"],
  [1192, "import d from \"./lib.ts\"; d"],
  [1192, "import d, { v } from \"./lib.ts\"; v; d"],
  [2305, "import { gone } from \"./lib.ts\"; gone"],
  [2305, "export { default } from \"./lib.ts\""],
  [2724, "import { agemt } from \"./long.ts\"; agemt"],
  [2614, "import { only } from \"./only.ts\"; only"],
  [2305, "export { gone } from \"./lib.ts\""],
  [2304, "export { gone }"],
  [2552, "const agent = 1; export { agemt }"],
  [2459, "import { secret } from \"./kept.ts\"; secret"],
  [2459, "export { secret } from \"./kept.ts\""],
  [2460, "import { inner } from \"./kept.ts\"; inner"],
  [2460, "export { inner } from \"./kept.ts\""],
  [2613, "import kept from \"./kept.ts\"; kept"],
  [1155, "export const a: number"],
  [1155, "namespace N { const a: number }"],
  [1155, "namespace N { export function q(): void { const a: number } }"],
  [1155, "namespace N { export const q = () => { for (const a;;) {} } }"],]
/** Node reads the file: what the error is about is dropped with the types, or JavaScript allows it. */
const LOADED: typeof NOT_LOADED = [
  [1014, "let g: (...a: number[], b: number) => void"],
  [2339, "const a = f.length, b = {}.gone"],
  [2304, "const a = typeof gone"],
  [1014, "type T = (...a: number[], b: number) => void"],
  [1014, "declare function h(...a: number[], b: number): void"],
  [1048, "type T = (...a: number[] = []) => void"],
  [1049, "interface I { set v() }"],
  [1054, "interface I { get v(a: number): number }"],
  [1214, "type static = 1"],
  [1214, "interface let {}"],
  [1214, "type T<static> = static"],
  [1215, "type T = (eval: number) => void"],
  [1215, "declare const eval: number"],
  [1215, "type T = (arguments: number) => void"],
  [1210, "class K { m(eval: number): void; m(): void {} }"],
  [1213, "class K { m() { type static = 1 } }"],
  [1172, "interface I extends A extends A {}"],
  [1172, "interface A {} interface I extends A extends A {}"],
  [1174, "declare class K extends A, B {}"],
  [1211, "declare class {}"],
  [1233, "{ export type { v } from \"./b.ts\" }"],
  [1341, "declare class K { get constructor(): number }"],
  [1156, "if (1) type T = 1"],
  [1156, "if (1) interface T {}"],
  [18012, "declare class K { #constructor: number }"],
  [18016, "interface I { #a: number }"],
  [18016, "type T = { #a: number }"],
  [18024, "declare enum E { #a = 1 }"],
  [2699, "class K { declare static prototype: number }"],
  [1155, "namespace N { export const a }"],
  [1155, "namespace N { export const a: number }"],
  [1206, "@((x: any) => x) const a = 1"],
  [1042, "const o = { public a: 1 }"],
  [1024, "const o = { readonly m() {} }"],
  [1263, "let a!: number = 1"],
  [1192, "import type d from \"./lib.ts\""],
  [2305, "import type { gone } from \"./lib.ts\""],
  [2305, "import { type gone, v } from \"./lib.ts\"; v"],
  [2305, "export type { gone } from \"./lib.ts\""],
  [2304, "export type { gone }"],
  [2304, "const a: Gone = 1"],
  [2307, "import type { v } from \"./gone.ts\""],]

describe("an error after which Node does not load the file, under a comment", () => {
  const all = [...NOT_LOADED, ...LOADED]
  const root = projectOf({
    ...LIB, "only.ts": "const only = 1\nexport default only\n", "long.ts": "export const agent = 1\n", "kept.ts": "const secret = 5, inner = 6\nexport { inner as outer }\nexport const kept = 3\n", "b.ts": "export const v = 1\nexport default 5\n",
    ...Object.fromEntries(all.map(([, text], i) => [`p${i}.ts`, `export const f: any = () => 1\n// @ts-ignore\n${text}\n`])),
    // The same without the comment, for the numbers of the errors.
    ...Object.fromEntries(all.map(([, text], i) => [`shown/p${i}.ts`, `export const f: any = () => 1\n${text.replaceAll('"./', '"../').replace("// @ts-ignore\n", "")}\n`])),
    "tsconfig.json": programConfig({ compilerOptions: { ...OPTIONS, target: "esnext", lib: ["esnext"], noEmit: false, rewriteRelativeImportExtensions: true, outDir: "out", rootDir: "." }, include: ["*.ts"] }),
    "shown/tsconfig.json": programConfig({ compilerOptions: { ...OPTIONS, target: "esnext", lib: ["esnext"] }, include: ["*.ts"] }),
  })
  const errors = read(root)
  const shown = read(root, "shown/tsconfig.json")
  runCommand(process.execPath, [join(REPO, "node_modules/typescript/bin/tsc"), "-p", root])
  writeFileSync(join(root, "out/package.json"), '{"type":"module"}')
  const node = inNode(join(root, "out"), all.map((_, i) => `p${i}.js`), "")

  it.each(all.map(([code, text], i) => [code, text, i, i < NOT_LOADED.length] as const))("%i: %s", (code, text, i, isRefused) => {
    expect(shown.filter(({ file }) => file === `shown/p${i}.ts`).map(({ typescriptCode }) => typescriptCode)).toContain(code)
    const own = errors.filter(({ file }) => file === `p${i}.ts`)
    expect(new Set(own.map((error) => error.code))).toEqual(new Set(isRefused ? ["TSL-E013"] : []))
    expect(node[`p${i}.js`]).toBe(isRefused ? "SyntaxError" : "1")
    if (!isRefused) return
    const its = own.find(({ typescriptCode }) => typescriptCode === code)!
    expect([its.line, its.message]).toEqual([2 + text.split("\n").length, expect.stringMatching(/^Silenced error that the program runs into: TS\d+: .* (?:Node does not load a file with it|The name is not there when the program runs: Node does not load the file, or reads undefined in CommonJS)\.$/)])
  })
  it("has a row for each number of the rule", () => {
    const [, numbers] = /const NOT_READ[^[]*\[([^\]]*)\]/.exec(readFileSync(join(REPO, "packages/front/src/project.ts"), "utf8"))!
    const rows = new Set(NOT_LOADED.map(([code]) => code))
    expect(numbers!.split(",").map(Number).filter((code) => code > 0 && !rows.has(code))).toEqual([])
  })
})

describe("a name that the other file does not have, where a file is CommonJS", () => {
  const EQUALS = "class K { a = 1 }\nexport = K\n"
  const ES = '{"type":"module"}'
  it.each<[string, number, string, string, Readonly<Record<string, string>>, string]>([
    ["export =, in an ES module", 2595, "nodenext", "SyntaxError", { "package.json": ES, "a.ts": 'import { K } from "./eq.cjs"\n', "eq.cts": EQUALS }, "K"],
    ["export =, in a CommonJS file", 2595, "nodenext", "undefined", { "package.json": "{}", "a.ts": 'import { K } from "./eq"\n', "eq.ts": EQUALS }, "K"],
    ["export =, for module commonjs", 2616, "commonjs", "undefined", { "package.json": "{}", "a.ts": 'import { K } from "./eq"\n', "eq.ts": EQUALS }, "K"],
    ["export =, in JavaScript", 2597, "commonjs", "undefined", { "package.json": "{}", "a.js": 'import { K } from "./eq"\n', "eq.ts": EQUALS }, "K"],
    ["no export of the name", 2305, "nodenext", "undefined", { "package.json": "{}", "a.ts": 'import { gone } from "./b"\n', "b.ts": "export const v = 1\n" }, "gone"],
    ["a name that is not exported", 2459, "nodenext", "undefined", { "package.json": "{}", "a.ts": 'import { kept } from "./b"\n', "b.ts": "const kept = 1\nexport const v = 1\n" }, "kept"],
  ])("%s: %i", (_, number, module, value, files, name) => {
    const own = Object.keys(files).find((file) => file.startsWith("a."))!
    const compilerOptions = { ...OPTIONS, target: "esnext", allowImportingTsExtensions: false, module, moduleResolution: module === "nodenext" ? module : "bundler", allowJs: true, checkJs: true, noEmit: false, outDir: "out", rootDir: "." }
    const root = projectOf({ ...files, [own]: `// @ts-ignore\n${files[own]}export const f = () => typeof ${name}\n`, "tsconfig.json": programConfig({ compilerOptions, include: ["*.ts", "*.cts", "*.js"] }) })
    expect(read(root).map(({ code, typescriptCode, line }) => [code, typescriptCode, line])).toEqual([["TSL-E013", number, 2]])
    runCommand(process.execPath, [join(REPO, "node_modules/typescript/bin/tsc"), "-p", root])
    writeFileSync(join(root, "out/package.json"), files["package.json"]!)
    expect(inNode(join(root, "out"), ["a.js"], "")["a.js"]).toBe(value)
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
  it("finds them in the files of a project that it references", () => {
    const composite = { ...OPTIONS, noEmit: false, emitDeclarationOnly: true, composite: true, outDir: "out", rootDir: "." }
    const root = projectOf({
      "other/lib.ts": LIB["lib.ts"], "other/o.ts": TYPE_AS_VALUE, "other/tsconfig.json": programConfig({ compilerOptions: composite, include: ["*.ts"] }),
      "own/a.ts": 'import { f } from "../other/o.ts"\nexport const g = (): string => f()\n', "own/tsconfig.json": programConfig({ compilerOptions: OPTIONS, include: ["*.ts"], references: [{ path: "../other" }] }),
    })
    runCommand(process.execPath, [join(REPO, "node_modules/typescript/bin/tsc"), "-p", join(root, "other")])
    expect(read(root, "own/tsconfig.json").map(({ code, file, line }) => [code, file, line])).toEqual([["TSL-E013", "other/o.ts", 4]])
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
