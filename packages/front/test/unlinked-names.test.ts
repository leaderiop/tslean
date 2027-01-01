import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"

import { runCommand } from "../../../tests/support/run-command.mjs"
import { withProject } from "../src/project.ts"
import { shareChecker } from "./support/kept-checker.ts"
import { Programs } from "./support/many-programs.ts"
import { programConfig } from "./support/program-config.ts"

shareChecker()

/** T-P6-826: small groups of files in which one gives a name, one may pass it on and one asks for it. The compiler writes them all at once, and one
 * Node joins the files of each group without running them. We refuse a group exactly when Node does not join it.
 *
 * The files of all groups stand in one project, and groups with the same file share it (T-P6-851): a group names its files by their paths, and is joined alone. */

const directories: string[] = []
afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

/** Prints the numbers of the groups with a file that Node does not join with the others. */
const JOIN = `
  const { SourceTextModule } = require("node:vm"); const { existsSync, readFileSync } = require("node:fs"); const { dirname, join } = require("node:path")
  const texts = new Map()
  const textOf = (path) => {
    if (!texts.has(path)) texts.set(path, existsSync(path) ? readFileSync(path, "utf8") : "export const w = 1")
    return texts.get(path)
  }
  const isJoined = async (first) => {
    const read = new Map()
    const load = (path) => {
      if (!read.has(path)) read.set(path, new SourceTextModule(textOf(path)))
      return read.get(path)
    }
    try { await load(first).link((name) => load(join(dirname(first), name))); return true } catch (error) { if (error.name !== "SyntaxError") throw error; return false }
  }
  const main = async () => {
    const apart = []
    for (const [group, files] of JSON.parse(readFileSync(0, "utf8"))) for (const file of files) if (!(await isJoined(join(process.argv[1], file)))) { apart.push(group); break }
    console.log(JSON.stringify(apart))
  }
  void main()`

/** The same by running the last file of each group, where a CommonJS file is among them. What only fails while it runs was joined. */
const RUN = `
  const { readFileSync } = require("node:fs"); const { join } = require("node:path"); const { pathToFileURL } = require("node:url")
  const main = async () => {
    const apart = []
    for (const [group, files] of JSON.parse(readFileSync(0, "utf8"))) try { await import(pathToFileURL(join(process.argv[1], files.at(-1)))) } catch (error) { if (error.name === "SyntaxError") apart.push(group) }
    console.log(JSON.stringify(apart))
  }
  void main()`

/** The files of a group by their paths: all in one folder, and the one that asks is the last. */
type Files = Readonly<Record<string, string>>

/** The projects of this file, with the errors of TypeScript under comments and without: an option changes no text. */
const [silenced, plain] = [new Programs("tsl-unlinked-"), new Programs("tsl-unlinked-")]

/** The groups that Node does not join and we do not refuse, those that it joins and we refuse, and how many it does not join. */
function differences(groups: readonly Files[], options: object, isSilenced: boolean, how = JOIN): { readonly missed: readonly string[]; readonly refused: readonly string[]; readonly apart: number } {
  const programs = isSilenced ? silenced : plain
  const texts = new Map<string, string>()
  const groupsOfFile = new Map<string, number[]>()
  for (const [index, files] of groups.entries()) {
    const names = new Set(Object.keys(files).map((name) => name.replace(/(?:\.d)?\.([cm]?)[jt]s$/, ".$1js")))
    for (const [name, text] of Object.entries(files)) {
      // TypeScript would refuse such a group, and nobody would ask about it.
      for (const [, asked] of text.matchAll(/'\.\/(.*?)'/g)) if (!names.has(`${dirname(name)}/${asked!.replace(/ts$/, "js")}`)) throw new Error(`group ${index} has no file ${asked}, which ${name} names`)
      if ((texts.get(name) ?? text) !== text) throw new Error(`${name} has another text in group ${index}`)
      texts.set(name, text)
      const sharing = groupsOfFile.get(name)
      if (sharing === undefined) groupsOfFile.set(name, [index])
      else sharing.push(index)
    }
  }
  programs.write("package.json", '{ "type": "module" }')
  for (const [name, text] of texts) programs.write(name, isSilenced ? text.replace(/^(?=.)/gm, "// @ts-ignore\n") : text)
  const all = { target: "esnext", module: "esnext", moduleResolution: "bundler", strict: true, types: [], rewriteRelativeImportExtensions: true, ...options }
  const answers = (asked: readonly number[]): ReadonlyMap<number, ReadonlySet<string>> => {
    programs.choose(new Set(asked.flatMap((index) => Object.keys(groups[index]!))), all)
    const codes = new Map<number, Set<string>>()
    for (const { file, code } of programs.refusals()) for (const index of groupsOfFile.get(file)!) codes.set(index, (codes.get(index) ?? new Set()).add(code))
    return codes
  }
  let asked = groups.map((_, index) => index)
  let ours = answers(asked)
  // What TypeScript refuses hides the rest.
  for (let round = 0; round < 3 && [...ours.values()].some((codes) => codes.has("TSL-E001")); round++) {
    const before = ours
    asked = asked.filter((index) => before.get(index)?.has("TSL-E001") !== true)
    // A way that TypeScript takes for no group leaves nothing to ask.
    if (asked.length === 0) return { missed: [], refused: [], apart: 0 }
    ours = answers(asked)
  }
  expect([...new Set([...ours.values()].flatMap((codes) => [...codes]))].filter((code) => !["TSL-E012", "TSL-E013", "TSL-E015", "TSL-E016"].includes(code))).toEqual([])
  const compiled = new Set(programs.compile())
  const written = asked.map((index) => [index, Object.keys(groups[index]!).map((name) => name.replace(/ts$/, "js")).filter((name) => compiled.has(name))] as const)
  const apart = new Set(JSON.parse(runCommand(process.execPath, ["--no-warnings", "--experimental-vm-modules", "-e", how, programs.out], { input: JSON.stringify(written) }).stdout) as readonly number[])
  const textsOf = (isWrong: (index: number) => boolean): readonly string[] => asked.filter(isWrong).map((index) => JSON.stringify(groups[index]))
  return { missed: textsOf((index) => apart.has(index) && !ours.has(index)), refused: textsOf((index) => !apart.has(index) && ours.get(index)?.has("TSL-E016") === true), apart: apart.size }
}

const DECLARED: readonly string[] = [
  "const w: number = 1", "let w = 1", "const { w } = { w: 1 }", "function w(): number { return 1 }", "class w { q = 1 }", "enum w { A }", "const enum w { A }", "namespace w { export const q = 1 }", "namespace w { export type q = 1 }",
  "namespace w { export const enum q { A } }", "interface w { q: 1 }", "type w = 1", "declare const w: number", "declare function w(): void", "declare class w { q: 1 }", "declare abstract class w { q: 1 }", "declare namespace w { const q: 1 }",
  "declare namespace w { type q = 1 }", "declare enum w { A }",
]
const TWICE: ReadonlyArray<readonly [string, string]> = [
  ["interface w { q: 1 }", "const w = 1"], ["interface w { q: 1 }", "declare const w: number"], ["type w = 1", "const w = 1"], ["declare namespace w { const q: 1 }", "function w() {}"], ["class w {}", "declare namespace w { const q: 1 }"],
  ["namespace w { export type q = 1 }", "const w = 1"],
]
type Given = readonly [name: string, files: Files]
const STARS = "export * from './c.ts'\nexport * from './d.ts'"
/** `i.ts` gives the name `w`, or the default. */
const GIVES: readonly Given[] = [
  ...DECLARED.flatMap((declared): readonly Given[] => [
    ["w", { "i.ts": `export ${declared}` }], ["w", { "i.ts": `export { w }\n${declared}` }], ["default", { "i.ts": `${declared}\nexport default w` }], ["default", { "i.ts": `${declared}\nexport { w as default }` }],
    ["w", { "i.ts": `${declared}\nexport type { w }` }],
  ]),
  ...TWICE.flatMap((both): readonly Given[] => [["w", { "i.ts": both.map((one) => `export ${one}`).join("\n") }], ["w", { "i.ts": `${both.join("\n")}\nexport { w }` }]]),
  ...["1 + 1", "function () {}", "class {}", "abstract class w {}", "interface w { q: 1 }"].map((given): Given => ["default", { "i.ts": `export default ${given}` }]),
  ...["const x = 1", "type x = 1"].flatMap((inner): readonly Given[] => [["w", { "i.ts": `namespace N { export ${inner} }\nexport import w = N.x` }], ["w", { "i.ts": `namespace N { export ${inner} }\nimport w = N.x\nexport { w }` }]]),
  ["w", { "i.ts": "export const z = 1", "c.ts": "export {}\ndeclare module './i.ts' { const w: number }" }],
  ["w", { "i.ts": "export const z = 1", "c.ts": "export {}\ndeclare module './i.ts' { interface w { q: 1 } }" }],
  ["w", { "i.ts": STARS, "c.ts": "export const w = 1", "d.ts": "export const w = 2" }],
  ["w", { "i.ts": STARS, "c.ts": "export const w = 1", "d.ts": "export { w } from './c.ts'" }],
  ["w", { "i.ts": STARS, "c.ts": "export * from './e.ts'", "d.ts": "export const w = 2", "e.ts": "export const w = 1" }],
  ["w", { "i.ts": STARS, "c.ts": "export * from './e.ts'", "d.ts": "export * from './e.ts'", "e.ts": "export const w = 1" }],
  ["w", { "i.ts": "export { w } from './b2.ts'", "b2.ts": STARS, "c.ts": "export const w = 1", "d.ts": "export const w = 2" }],
  ["w", { "i.ts": STARS, "c.ts": "export declare const w: number", "d.ts": "export const w = 2" }],
  ["w", { "i.ts": STARS, "c.ts": "export type w = 1", "d.ts": "export const w = 2" }],
  ["w", { "i.ts": `${STARS}\nexport const w = 3`, "c.ts": "export const w = 1", "d.ts": "export const w = 2" }],
  ["w", { "i.ts": `${STARS}\nexport { w } from './d.ts'`, "c.ts": "export const w = 1", "d.ts": "export const w = 2" }],
  ["w", { "i.ts": "export * from './c.ts'", "c.ts": "export * from './i.ts'\nexport const w = 1" }],
  ["w", { "i.ts": "export * from './c.ts'", "c.ts": "export * from './i.ts'\nexport declare const w: number" }],
  ["w", { "i.ts": "export * from './a.ts'\nexport const w = 1" }],
  ["w", { "i.ts": "export * as w from './c.ts'", "c.ts": "export type q = 1" }],
  ["w", { "i.ts": "import * as w from './c.ts'\nexport { w }", "c.ts": "export const q = 1" }],
  ["default", { "i.ts": "export * from './c.ts'", "c.ts": "export default 1" }],
  ["w", { "i.ts": "export type * from './c.ts'", "c.ts": "export const w = 1" }],
  ["w", { "i.ts": "export type * from './c.ts'", "c.ts": "export declare const w: number" }],
  ["w", { "i.ts": "export type * from './c.ts'", "c.ts": "export * from './d.ts'", "d.ts": "declare const w: number\nexport { w }" }],
  ["w", { "i.ts": "export type * from './c.ts'\nexport * from './d.ts'", "c.ts": "export * from './d.ts'", "d.ts": "export declare const w: number" }],
  ["w", { "i.ts": "export * from './d.ts'\nexport type * from './c.ts'", "c.ts": "export { w } from './d.ts'", "d.ts": "export declare const w: number" }],
  ["w", { "i.ts": "export * from './e.js'", "e.d.ts": "export const w: number" }],
]
/** `pass<way>.ts` takes the name from `i.ts` and gives it as `w`. */
const PASSES: ReadonlyArray<((name: string) => string) | undefined> = [
  undefined, (name) => `export { ${name} as w } from './i.ts'`, (name) => (name === "default" ? "export { default as w } from './i.ts'" : "export * from './i.ts'"), (name) => `import { ${name} as w } from './i.ts'\nexport { w }`,
  (name) => `export type { ${name} as w } from './i.ts'`, (name) => `import { type ${name} as w } from './i.ts'\nexport { w }`,
]
const ASKS: ReadonlyArray<(name: string, from: string) => string> = [
  (name, from) => `import { ${name} as k } from '${from}'\nexport const r: unknown = k`, (name, from) => `import { ${name} as k } from '${from}'\nexport type r = k`, (name, from) => `import { ${name} as k } from '${from}'\nexport type r = typeof k\nexport const g = { k: (k: number): number => k }.k`,
  (name, from) => `import { ${name} as k } from '${from}'\nexport const r = { k }`, (name, from) => `export { ${name} as k } from '${from}'`, (name, from) => `import { ${name} as k } from '${from}'\nexport { k }`, (name, from) => `import { ${name} as k } from '${from}'\nexport default k`,
  (_, from) => `import * as k from '${from}'\nexport const r: unknown = k`, (name, from) => `import { ${name} as k } from '${from}'\nexport abstract class Q implements k { q: any }`, (name, from) => `import { ${name} as k } from '${from}'\nexport import r = k.q`,
]
/** The groups of a way. Each given name has a folder for all its ways, and its files stand there once. */
const groupsOf = (way: number): readonly Files[] =>
  GIVES.flatMap(([name, files], given) =>
    ASKS.map((asks, ask): Files => {
      const passes = PASSES[way]
      const own = passes === undefined ? { "a.ts": asks(name, "./i.ts") } : { [`pass${way}.ts`]: passes(name), "a.ts": asks("w", `./pass${way}.ts`) }
      // `i.ts` may take its names from `a.ts`: then it has only this one.
      const isAsked = Object.values(files).some((text) => text.includes("./a.ts"))
      const folder = isAsked ? `given${given}-${way}-${ask}` : `given${given}`
      return Object.fromEntries(Object.entries({ ...files, ...own }).map(([file, text]) => [`${folder}/${file === "a.ts" && !isAsked ? `a${way}_${ask}.ts` : file}`, text]))
    }),
  )

/** Each way to pass the name on has the time of a test for itself. The last column: how many of its groups Node does not join. */
describe.each([...PASSES.keys()])("the files of a project are refused exactly when Node does not join them, way %i to pass the name on", (way) => {
  it.each<[object, boolean, readonly number[]]>([
    [{}, false, [168, 195, 168, 195, 87, 87]],
    [{}, true, [238, 290, 242, 290, 160, 160]],
    [{ isolatedModules: true }, true, [238, 290, 242, 290, 160, 160]],
    [{ verbatimModuleSyntax: true }, false, [181, 190, 181, 190, 15, 0]],
    [{ verbatimModuleSyntax: true }, true, [600, 640, 602, 640, 1275, 1390]],
    [{ preserveConstEnums: true }, false, [168, 195, 168, 195, 87, 87]],
  ])("with %j, and each error under a comment: %s", (options, isSilenced, apart) => {
    const groups = groupsOf(way)
    expect(groups).toHaveLength(1390)
    expect(differences(groups, options, isSilenced)).toEqual({ missed: [], refused: [], apart: apart[way] })
  })
})

const say = (files: Files, options: object = {}): readonly string[] => {
  const root = mkdtempSync(join(tmpdir(), "tsl-unlinked-"))
  directories.push(root)
  for (const [name, text] of Object.entries({ "package.json": '{ "type": "module" }', ...files })) {
    mkdirSync(join(root, name, ".."), { recursive: true })
    writeFileSync(join(root, name), text)
  }
  const compilerOptions = { target: "es2024", module: "nodenext", moduleResolution: "nodenext", strict: true, types: [], rootDir: ".", outDir: "out", ...options }
  writeFileSync(join(root, "tsconfig.json"), programConfig({ compilerOptions, files: Object.keys(files).filter((name) => /^[^/]*(?<!\.d)\.ts$/.test(name)) }))
  return withProject({ repoRoot: root, tsconfig: "tsconfig.json" }, ({ errors }) => errors.map(({ code, message, span, hint }) => `${code} ${span.file}:${span.line}:${span.column} ${message} ${hint}`))
}

it("a `declare const enum` that is handed on stays where the output keeps such enums, and Node finds none", () => {
  const groups = ["export declare const enum w { A }", "export const enum w { A }"].map((given, i): Files => ({ [`kept/b${i}.ts`]: given, [`kept/a${i}.ts`]: `export { w } from './b${i}.ts'` }))
  expect(differences(groups, { preserveConstEnums: true }, true)).toEqual({ missed: [], refused: [], apart: 1 })
  expect(differences(groups, {}, true)).toEqual({ missed: [], refused: [], apart: 0 })
})

it.each<[object, number]>([[{}, 9], [{ isolatedModules: true }, 9], [{ verbatimModuleSyntax: true }, 9]])("an `import r = k.q` that nothing uses is dropped, and the import of `k` with it: %j", (options, least) => {
  const GIVEN = ["declare namespace w { namespace q { const q: 1 } }", "namespace w { export namespace q { export const q = 1 } }", "declare namespace w { namespace q { type q = 1 } }"]
  const ALIASES = [
    "import r = k.q", "export import r = k.q", "import r = k.q\nexport { r }", "import r = k.q\nexport const z: unknown = r", "import r = k.q\nexport type z = typeof r", "import r = k.q\nimport t = r.q", "import r = k.q.q\nexport const z: unknown = r",
    "import r = k.q\nimport t = r.q\nexport const z: unknown = t", "import r = k.q\nexport import t = r.q", "namespace N { import r = k.q }", "namespace N { import r = k.q; export const z: unknown = r }", "namespace N { export import r = k.q }",
    "import r = k.q\nexport const z = { r }", "import r = k.q\nexport function z(r: number) { return r }", "import r = k.q\nexport const z: unknown = k", "import r = t.q\nimport t = r.q\nexport type z = typeof k",
  ]
  const groups = GIVEN.flatMap((given, index) => ALIASES.map((alias, asked): Files => ({ [`alias/i${index}.ts`]: `export ${given}`, [`alias/a${index}_${asked}.ts`]: `import { w as k } from './i${index}.ts'\n${alias}\nexport {}` })))
  for (const isSilenced of [false, true]) {
    const { missed, refused, apart } = differences(groups, options, isSilenced)
    expect({ missed, refused }).toEqual({ missed: [], refused: [] })
    expect(apart).toBeGreaterThan(least)
  }
})

describe("an ES module that asks a CommonJS file of the project", () => {
  const OF: readonly string[] = [
    "export const v = 1", "export declare const v: number", "declare const v: number\nexport { v }", "const v = 1\nexport { v }", "export let v: any", "export enum v { A }", "export const enum v { A }", "export class v {}", "export function v() {}",
    "export namespace v { export const q = 1 }", "export type v = 1", "export const { v } = { v: 1 }", "export const [v] = [1]", "export default 1", "const q = 1\nexport { q as v }", "const q = 1\nexport { q as 'v' }",
    ...["j.cjs", "m.js", "n.cjs", "s.cjs", "e.cjs"].flatMap((from) => [`export { v } from './${from}'`, `export * from './${from}'`, `export * as v from './${from}'`, `import { v } from './${from}'\nexport { v }`, `export type * from './${from}'`]),
    "const o = { v: 1 }\nexport = o", "const v = 1\nexport = { v }", "const v = 1, q = 2\nexport = { q, v }", "const v = 1\nexport = { v, q: 2 }", "const v = 1\nexport = { q: 2, v }", "export = { v: 1 }", "namespace N { export const v = 1 }\nexport = N", "class N { static v = 1 }\nexport = N",
    "function N() {}\nnamespace N { export const v = 1 }\nexport = N",
    ...["get v() { return 1 }", "set v(q: number) {}", "accessor v = 1", "v() {}"].map((member) => `class N { static ${member} }\nexport = N`), ...["get v() { return 1 }", "set v(q: number) {}", "v() {}"].map((member) => `export = { ${member} }`),
    "const o = { get v() { return 1 } }\nexport = o", ...["v(): number", "get v(): number", "v?: number"].map((member) => `interface I { ${member} }\ndeclare const o: I\nexport = o`), "type o = 1\ndeclare namespace o { type v = 1 }\nexport = o",
    "const \\u0076 = 1\nexport = { \\u0076 }", "const w = 1, v = 1\nexport = { \\u0077, v }", "const w = 1, v = 1\nexport = { v, \\u0077 }", "export const \\u0076 = 1", "const q = 1\nexport { q as \\u0076 }",
    "export import v = require('./j.cjs')", "import v = require('./j.cjs')\nexport { v }", "namespace N { export const x = 1 }\nexport import v = N.x",
  ]
  const BESIDE: Files = { "j.cts": "export const v = 1", "m.ts": "export const v = 1", "n.cts": "export declare const v: number", "s.cts": "export * from './j.cjs'", "e.cts": "const o = { v: 1 }\nexport = o" }
  const use = "\nexport const r: any = k"
  const BY: readonly Files[] = [
    { "a.ts": `import { v as k } from './i.cjs'${use}` }, { "a.ts": "export { v as k } from './i.cjs'" }, { "a.ts": `import * as k from './i.cjs'${use}` }, { "a.ts": `import k from './i.cjs'${use}` }, { "a.ts": `import { default as k } from './i.cjs'${use}` },
    { "a.ts": "import { v as k } from './i.cjs'\nexport type r = typeof k" }, { "p.ts": "export { v as k } from './i.cjs'", "a.ts": `import { k } from './p.js'${use}` }, { "p.ts": "export * from './i.cjs'", "a.ts": `import { v as k } from './p.js'${use}` },
  ]
  /** Each file with each that asks it, all in `folder`. What is beside it stands there once. The asked file does not: Node keeps a CommonJS file that it has
   * loaded, and one that it cannot read gives its error to the first who asks. */
  const askedBy = (folder: string, asked: string, texts: readonly string[], beside: Files): readonly Files[] =>
    texts.flatMap((text, index) =>
      BY.map((by, way): Files => {
        const ownName = (name: string): string => name.replace(".", `${index}_${way}.`)
        const own = Object.entries(by).map(([name, asks]): readonly [string, string] => [ownName(name), asks.replace("./i.cjs", `./${ownName("i.cjs")}`).replace("./p.js", `./${ownName("p.js")}`)])
        return Object.fromEntries([...Object.entries(beside), [ownName(asked), text], ...own].map(([name, content]) => [`${folder}/${name}`, content]))
      }),
    )
  it.each([{}, { isolatedModules: true }, { module: "nodenext", moduleResolution: "nodenext" }, { module: "nodenext", moduleResolution: "nodenext", target: "es2016" }])("with %j", (options) => {
    for (const isSilenced of [false, true]) {
      const { missed, refused, apart } = differences(askedBy("typescript", "i.cts", OF, BESIDE), options, isSilenced, RUN)
      // Node finds the name of a method that stands first too; we take only a name alone.
      expect({ missed, refused: refused.filter((files) => !files.includes('"export = { v() {} }"')) }).toEqual({ missed: [], refused: [] })
      expect(apart).toBeGreaterThan(25)
    }
  })

  it("a JavaScript file, by what it sets on `exports`", () => {
    const SETS = [
      "exports.v = 1", "module.exports.v = 1", "exports['v'] = 1", "exports.v = function () {}", "exports /* a */ . /* b */ v = 1", "exports\n  .v = 1", "exports.a = exports.v = 1", "exports.v = exports.a = 1", "if (Math) exports.v = 1", "function w() { exports.v = 1 }",
      "exports.a = 2, exports.v = 1", "exports.v = 1\nmodule.exports = {}", "export const v = 1", "const v = 1\nmodule.exports = { v }", "const v = 1\nmodule.exports = { v, q: 2 }", "const v = 1\nexports = module.exports = { v }",
      "module.exports = { v: 1 }", "const v = 1\nmodule.exports = { q: 2, v }", "const o = { v: 1 }\nmodule.exports = o", "exports.\\u0076 = 1", "const \\u0076 = 1\nmodule.exports = { \\u0076 }", "(exports).v = 1", "/** @type {any} */ (exports.v) = 1", "exports.v += 1",
      "const e = exports\ne.v = 1", "module.exports = class { static v = 1 }", "const v = 1\nmodule.exports = ({ v })", "exports.a = { v: 1 }", "exports.a.v = 1", "const o = { exports: { v: 0 } }\no.exports.v = 1", "exports[v] = 1\nvar v = 'v'", "module.v = 1",
    ]
    const { missed, refused, apart } = differences(askedBy("javascript", "i.cjs", SETS, {}), { allowJs: true, checkJs: true }, true, RUN)
    expect({ missed, refused }).toEqual({ missed: [], refused: [] })
    expect(apart).toBeGreaterThan(40)
  })

  it("a file with the ending .ts in a folder of CommonJS", () => {
    const files = { "package.json": '{ "type": "module" }', "c/package.json": '{ "type": "commonjs" }', "c/i.ts": "export declare const w: number\nexport const v = 1\n" }
    const withImport = (name: string): Files => ({ ...files, "a.ts": `import { ${name} as k } from "./c/i.js"\nexport const r = k\n` })
    expect(say(withImport("w"))).toHaveLength(1)
    expect(say(withImport("v"))).toEqual([])
  })
})

describe("what is said", () => {
  const NO_VALUE = "Node loads nothing of this file. `declare` gives no value: export one, or write `type` where only the type is meant."

  it("of a name that the other file does not give", () => {
    expect(say({ "i.ts": "export declare const w: number\n", "a.ts": 'import { w } from "./i.js"\nexport const k = w\n' })).toEqual([`TSL-E016 a.ts:1:10 Name that the JavaScript does not have: "./i.js" gives no value "w". ${NO_VALUE}`])
  })

  it("of a name that the file itself does not have", () => {
    expect(say({ "a.ts": "declare const w: number\nexport { w }\n" })).toEqual([`TSL-E016 a.ts:2:10 Name that the JavaScript does not have: "w" has no value in this file. ${NO_VALUE}`])
  })

  it("nothing of CommonJS, where the name is undefined and the rest runs", () => {
    expect(say({ "package.json": "{}", "i.ts": "export declare const w: number\n", "a.ts": 'import { w } from "./i.js"\nexport const k = w\n' })).toEqual([])
  })

  it("nothing of what a declaration file promises, in the project or in a package", () => {
    const files = {
      "i.d.ts": "export const w: number\n", "i.js": "export const z = 1\n", "a.ts": 'import { w } from "./i.js"\nimport { v } from "pkg"\nexport const k = w + v\n',
      "node_modules/pkg/package.json": '{ "name": "pkg", "version": "1.0.0", "type": "module", "types": "i.d.ts", "main": "i.js" }', "node_modules/pkg/i.d.ts": "export const v: number\n", "node_modules/pkg/i.js": "export const u = 1\n",
    }
    expect(say(files)).toEqual([])
  })

  it("nothing of a JSON file", () => {
    expect(say({ "i.json": '{ "w": 1 }', "a.ts": 'import k from "./i.json" with { type: "json" }\nexport const r = k.w\n' }, { resolveJsonModule: true })).toEqual([])
  })

  it("the file of the import, where a type import with the same path leads to another", () => {
    const files = (one: string, other: string) => ({
      "package.json": '{ "name": "p", "type": "module", "imports": { "#a": { "require": "./c.js", "import": "./m.js" } } }', "c.ts": `${one}\n`, "m.ts": `${other}\n`,
      "a.ts": 'import type * as t from "#a" with { "resolution-mode": "require" }\nimport { w } from "#a"\nexport const k = w\nexport type T = typeof t\n',
    })
    const [given, declared] = ["export const w = 1", "export declare const w: number"]
    expect(say(files(declared, given))).toEqual([])
    expect(say(files(given, declared))).toHaveLength(1)
  })
})
