import { mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterAll, expect, it } from "vitest"
import { surelyAddsNothing } from "../src/declaration-text.ts"
import { addsElsewhere } from "../src/declared-types.ts"
import { withProject } from "../src/project.ts"
import { shareChecker } from "./support/kept-checker.ts"
import { programConfig } from "./support/program-config.ts"

shareChecker()

/** T-P6-881: the text of a declaration file says that it adds nothing only where its tree says so too. */

const scratch: string[] = []
afterAll(() => {
  for (const dir of scratch) rmSync(dir, { recursive: true, force: true })
})

/** What the tree of each file says. */
function byTree(files: readonly string[]): readonly boolean[] {
  const root = mkdtempSync(join(tmpdir(), "tsl-declaration-text-"))
  scratch.push(root)
  writeFileSync(join(root, "a.ts"), "export const a = 1\n")
  writeFileSync(join(root, "tsconfig.json"), programConfig({ compilerOptions: { target: "esnext", module: "nodenext", moduleResolution: "nodenext", noResolve: true, noEmit: true, types: [] }, files: ["a.ts", ...files] }))
  return withProject({ repoRoot: root, tsconfig: "tsconfig.json" }, ({ program }) => files.map((file) => addsElsewhere(program.getSourceFile(file)!)))
}

const MODULE = "export {}\n"
/** The text, whether the file adds something, and whether its text alone says that it does not. */
const ROWS: Readonly<Record<string, readonly [text: string, adds: boolean, isSure: boolean]>> = {
  "an export of a type": ["export type A = 1\n", false, true],
  "an export of nothing": [MODULE, false, true],
  "an export of all": ['export * from "./b.js"\n', false, true],
  "a default export": ["export default 1\n", false, true],
  "a named import": ['import { b } from "./b.js"\ndeclare const a: b\n', false, true],
  "an import of all": ['import * as b from "./b.js"\n', false, true],
  "an import for its effect": ['import "./b.js"\n', false, true],
  "a default import": ['import b from "./b.js"\n', false, true],
  "an import of types": ['import type { b } from "./b.js"\n', false, true],
  "comments before it": ["/** one * two ** / three */\n// export as\n/**/ export /* x */ {}\n", false, true],
  "a mark of the byte order": ["\uFEFFexport {}\n", false, true],
  "a word about the global scope": [`// what is global\n${MODULE}/** module of the global scope */\n`, false, true],

  "an export after a declaration": ["declare const a: 1\nexport {}\n", false, false],
  "a name for the global scope": ["export as namespace a\n", true, false],
  "a name for it beside an export": ["export as namespace a\nexport {}\n", false, false],
  "a name from a namespace": ["import a = b.c\ndeclare namespace b { const c: 1 }\n", true, false],
  "an exported name from a namespace": ["export import a = b.c\ndeclare namespace b { const c: 1 }\n", false, false],
  "a script": ["declare const a: 1\n", true, false],
  "a script after the word": ["// export {}\ndeclare const a: 1\n", true, false],
  "no text": ["", false, false],
  "only a comment": ["// export {}\n", false, false],

  "the global scope": [`${MODULE}declare global { const a: 1 }\n`, true, false],
  "the global scope, far apart": [`${MODULE}declare // one\n/* two */ global /* three */ // four\n{ const a: 1 }\n`, true, false],
  "the global scope without a brace": [`${MODULE}declare global\n`, false, false],
  "a namespace with that name": [`${MODULE}declare namespace global { const a: 1 }\n`, true, false],
  "a part of a namespace with that name": [`${MODULE}declare namespace global.a { const a: 1 }\n`, true, false],
  "another module": [`${MODULE}declare module "./b.js" { const a: 1 }\n`, true, false],
  "another module, without a space": [`${MODULE}declare module'./b.js'{ const a: 1 }\n`, true, false],
  "another module without a body": [`${MODULE}declare module "b"\n`, true, false],
  "the same words in a comment": [`${MODULE}/** declare global { } and declare module "b" */\n`, false, false],
  "the same words in a string": [`${MODULE}export type A = "declare global {"\n`, false, false],
  ...Object.fromEntries(
    ["\u0085", "\u200B"].flatMap((space) => [
      [`another module behind ${JSON.stringify(space)}`, [`${MODULE}declare module${space}"./b.js" { const a: 1 }\n`, true, false] as const],
      [`the global scope behind ${JSON.stringify(space)}`, [`${MODULE}declare${space}global${space}{ const a: 1 }\n`, true, false] as const],
      [`a namespace with that name behind ${JSON.stringify(space)}`, [`${MODULE}declare namespace${space}global${space}{ const a: 1 }\n`, true, false] as const],
    ]),
  ),
  ...Object.fromEntries(
    ["export declare", "export type", "export type = 1", "export abstract", "export interface", "export namespace", "export type void", "export declare abstract", "export declare\nconst b: 1"].map((broken) => [`a broken beginning: ${JSON.stringify(broken)}`, [`${broken}\ndeclare const a: 1\n`, true, false] as const]),
  ),
  ...Object.fromEntries(
    ["const a: 1", "let a: 1", "var a: 1", "function a(): 1", "class A {}", "abstract class A {}", "enum A {}", "interface A {}", "type A = 1", "namespace a {}"].flatMap((declaration) => [
      [`export ${declaration}`, [`export ${declaration}\n`, false, true] as const],
      [`export declare ${declaration}`, [`export declare ${declaration}\n`, false, true] as const],
    ]),
  ),
  ...Object.fromEntries(["export const", "export let", "export var", "export function", "export class", "export enum", "export default", "export declare const", "export type {", "export {", "export *", "import {", "import * as"].map((open) => [`a beginning without its end: ${open}`, [`${open}\n`, false, true] as const])),
  "a broken beginning that is a module all the same": ["export declare type\ndeclare const a: 1\n", false, false],
  "an escape": [`${MODULE}declare namespace gl\\u006fbal { const a: 1 }\n`, true, false],
}

it("the text of a file is sure only where its tree agrees, for each form", () => {
  const root = mkdtempSync(join(tmpdir(), "tsl-declaration-text-"))
  scratch.push(root)
  const rows = Object.entries(ROWS)
  const files = rows.map(([, [text]], index) => {
    const file = join(root, `r${index}.d.ts`)
    writeFileSync(file, text)
    return file
  })
  const trees = byTree(files)
  expect(Object.fromEntries(rows.map(([name, [text]], index) => [name, [text, trees[index], surelyAddsNothing(text)]]))).toEqual(ROWS)
})

const declarationsBelow = (folder: string): readonly string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? (entry.name === "node_modules" ? [] : declarationsBelow(join(folder, entry.name))) : /\.d\.[cm]?ts$/.test(entry.name) ? [join(folder, entry.name)] : []))

it("no declaration file of an installed package is judged otherwise by its text, and most need no tree", () => {
  const modules = fileURLToPath(new URL("../../../node_modules/", import.meta.url))
  const files = ["effect", "typescript", "vitest", "@effect/vitest", "js-yaml", "@types/node"].flatMap((name) => {
    try {
      return declarationsBelow(realpathSync(join(modules, name)))
    } catch {
      return []
    }
  })
  const sure = files.filter((file) => surelyAddsNothing(readFileSync(file, "utf8")))
  expect(sure.length).toBeGreaterThan(500)
  expect(sure.length / files.length).toBeGreaterThan(0.6)
  const trees = byTree(sure)
  expect(sure.filter((_, index) => trees[index])).toEqual([])
})

// 200 KB took 17 s while the pattern read each comment to its end.
it("a text of many open comments takes no time", () => {
  for (const word of ["module", "global", "declare", "namespace"]) {
    const started = process.cpuUsage().user
    expect(surelyAddsNothing(`${MODULE}${`${word} /* `.repeat(100_000)}`)).toBe(false)
    expect(surelyAddsNothing(`${MODULE}${`${word} `.repeat(100_000)}`)).toBe(true)
    expect(process.cpuUsage().user - started, word).toBeLessThan(2_000_000)
  }
})
