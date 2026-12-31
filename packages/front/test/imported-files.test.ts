import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { basename, dirname, join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterEach, describe, expect, it } from "vitest"

import { runCommand } from "../../../tests/support/run-command.mjs"
import { extractProgram } from "../src/extract.ts"
import { FILES_ID } from "../src/imported-files.ts"
import { withProject } from "../src/project.ts"
import { shareChecker } from "./support/kept-checker.ts"
import { programConfig } from "./support/program-config.ts"

shareChecker()

/** T-P6-546 (ADR-EL-006): a result is about the file that runs, or the report names the import where it may not be. How Node
 * resolves is `node-file.test.ts`. */

const directories: string[] = []
afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

type Files = Readonly<Record<string, string>>
interface Project {
  readonly files: Files
  readonly links?: Files
  readonly options?: object
}

const v = (value: number): string => `export const v = (): number => ${value}\n`
const from = (text: string): string => `import { v } from "${text}"\nexport const f = (): number => v()\n`
const pkg = (value: object): string => JSON.stringify({ type: "module", name: "me", ...value })
const DECLARED = "export declare const v: () => number\n"
const BUNDLER = { module: "esnext", moduleResolution: "bundler" }

function projectOf({ files, links = {}, options = {} }: Project): string {
  const root = mkdtempSync(join(tmpdir(), "tsl-files-"))
  directories.push(root)
  const compilerOptions = { target: "esnext", module: "nodenext", strict: true, noEmit: true, types: [], allowImportingTsExtensions: true, ...options }
  for (const [name, text] of Object.entries({ "package.json": pkg({}), "tsconfig.json": programConfig({ compilerOptions, files: ["a.ts"] }), ...files })) {
    mkdirSync(dirname(join(root, name)), { recursive: true })
    writeFileSync(join(root, name), text)
  }
  for (const [name, target] of Object.entries(links)) {
    mkdirSync(dirname(join(root, name)), { recursive: true })
    symlinkSync(target, join(root, name))
  }
  return root
}

/** The refusals of a project, without what each says to do. */
const errorsOf = (repoRoot: string): ReadonlyArray<string> =>
  withProject({ repoRoot, tsconfig: "tsconfig.json" }, ({ errors }) => errors.map(({ code, message, span }) => `${code} ${span.file}:${span.line} ${message.replace(/^[^:]*: /, "")}`))

/** What the entry says of each import, in every module of the program; `[]` without an entry. */
async function entryOf(repoRoot: string): Promise<ReadonlyArray<string>> {
  const { program } = await extractProgram("tsconfig.json", { repoRoot })
  const notes = program.modules.map((module) => module.assumptions.filter(({ id }) => (id as string) === FILES_ID).map(({ note }) => note))
  expect(new Set(notes.map(String)).size, "one entry, the same in every module").toBe(1)
  return notes[0]!.flatMap((note) => note.replace(/^.*?has to load the same file\. /, "").split("; "))
}

/** What `f` of a.ts gives in Node: a number, or `none` when a file is missing. */
function inNode(root: string, ...options: ReadonlyArray<string>): string {
  const script = `const { f } = await import(${JSON.stringify(pathToFileURL(join(root, "a.ts")).href)}); console.log(f())`
  const { code, stdout, stderr } = runCommand(process.execPath, ["--no-warnings", "--experimental-strip-types", ...options, "--input-type=module", "-e", script])
  return code === 0 ? stdout.trim() : /ERR_\w*(?:NOT_FOUND|NOT_DEFINED|UNSUPPORTED_DIR_IMPORT)/.test(stderr) ? "none" : stderr
}

const types = (first: object): Files => ({ "package.json": pkg({ imports: { "#v": first } }), "v1.ts": v(1), "v2.ts": v(2), "a.ts": from("#v") })

describe("Node loads another file: the project is refused at the import", () => {
  it.each<[string, Project, string]>([
    ["types in imports", { files: types({ types: "./v1.ts", default: "./v2.ts" }) }, '"#v" is v1.ts for the checker, and Node loads v2.ts.'],
    ["customConditions", { files: types({ dev: "./v1.ts", default: "./v2.ts" }), options: { customConditions: ["dev"] } }, '"#v" is v1.ts for the checker, and Node loads v2.ts.'],
    ["types in exports of the own package", { files: { "package.json": pkg({ exports: { types: "./v1.ts", default: "./v2.ts" } }), "v1.ts": v(1), "v2.ts": v(2), "a.ts": from("me") } }, '"me" is v1.ts for the checker, and Node loads v2.ts.'],
    ["moduleSuffixes", { files: { "v.ts": v(2), "v.x.ts": v(1), "a.ts": from("./v.ts") }, options: { moduleSuffixes: [".x", ""] } }, '"./v.ts" is v.x.ts for the checker, and Node loads v.ts.'],
    [
      "paths over an installed package",
      { files: { "v1.ts": v(1), "node_modules/p/package.json": '{"name":"p","type":"module","main":"i.js"}', "node_modules/p/i.js": "export const v = () => 2\n", "a.ts": from("p") }, options: { paths: { p: ["./v1.ts"] } } },
      '"p" is v1.ts for the checker, and Node loads node_modules/p/i.js.',
    ],
    ["a % in a path", { files: { "s%41.ts": v(1), "sA.ts": v(2), "a.ts": from("./s%41.ts") } }, '"./s%41.ts" is s%41.ts for the checker, and Node loads sA.ts.'],
    ["a link in another folder, whose own import goes by the real place", { files: { "real/t.ts": 'export { v } from "./v.ts"\n', "real/v.ts": v(2), "l/v.ts": v(1), "a.ts": from("./l/t.ts") }, links: { "l/t.ts": "../real/t.ts" } }, '"./v.ts" is l/v.ts for the checker, and Node loads real/v.ts.'],
    ["a source behind a declaration file", { files: { "package.json": pkg({ imports: { "#v": { types: "./v.d.ts", default: "./v2.ts" } } }), "v.d.ts": DECLARED, "v2.ts": v(2), "a.ts": from("#v") } }, '"#v" is v.d.ts for the checker, and Node loads v2.ts.'],
  ])("%s", (_, project, message) => {
    const root = projectOf(project)
    expect(errorsOf(root)).toEqual([expect.stringMatching(/^TSL-E010 [\w/]+\.ts:1 /)])
    expect(errorsOf(root)[0]).toContain(message)
    expect(inNode(root)).toBe("2")
  })

  it("a module of Node that paths replace", () => {
    const root = projectOf({ files: { "v1.ts": "export const sep = 1\n", "a.ts": 'import { sep } from "node:path"\nexport const f = (): number => sep\n' }, options: { paths: { "node:path": ["./v1.ts"] } } })
    expect(errorsOf(root)).toEqual(['TSL-E010 a.ts:1 "node:path" is v1.ts for the checker, and Node loads its own module.'])
    expect(inNode(root)).toBe("/")
  })

  it("a second module of the same file", () => {
    const root = projectOf({ files: { "package.json": pkg({ imports: { "#s": { types: "./s.ts", default: "./s.ts?x" } } }), "s.ts": "export const S: { v: number } = { v: 1 }\n", "a.ts": 'import { S } from "#s"\nimport { S as T } from "./s.ts"\nS.v = 2\nexport const f = (): number => T.v\n' } })
    expect(errorsOf(root)).toEqual(['TSL-E010 a.ts:1 "#s" is s.ts for the checker, and Node loads s.ts?x, a module of its own.'])
    expect(inNode(root)).toBe("1")
  })

  it("what the compiler makes of another source: the program is not there yet", () => {
    const root = projectOf({ files: { "v.ts": v(2), "v.x.ts": v(1), "a.ts": from("./v.js") }, options: { moduleSuffixes: [".x", ""] } })
    expect(errorsOf(root)).toEqual(['TSL-E010 a.ts:1 "./v.js" is v.x.ts for the checker, and Node loads what the compiler makes of v.ts.'])
  })

  it("and it is refused in the same way once it is there", () => {
    const files = { "package.json": pkg({ imports: { "#v": { types: "./v.ts", default: "./other.js" } } }), "v.ts": v(1), "other.ts": v(2), "a.ts": from("#v") }
    const refused = ['TSL-E010 a.ts:1 "#v" is v.ts for the checker, and Node loads what the compiler makes of other.ts.']
    expect(errorsOf(projectOf({ files }))).toEqual(refused)
    const built = projectOf({ files: { ...files, "other.js": "export const v = () => 2\n" } })
    expect(errorsOf(built)).toEqual(refused)
    expect(inNode(built)).toBe("2")
  })

  it("moduleSuffixes, where the text has no ending and stands for another file", () => {
    const root = projectOf({ files: { "v.ios.ts": v(1), "v.ts": v(2), "d/index.ios.ts": v(1), "d/index.ts": v(2), "a.ts": `${from("./v")}export { v as w } from "./d"\n` }, options: { ...BUNDLER, moduleSuffixes: [".ios", ""] } })
    expect(errorsOf(root)).toEqual(['TSL-E010 a.ts:1 "./v" is v.ios.ts for the checker, and the text stands for v.ts.', 'TSL-E010 a.ts:3 "./d" is d/index.ios.ts for the checker, and the text stands for d/index.ts.'])
  })

  // The checker has no name for the file, since a file without import and export is no module for it.
  const S = "export const S: { v: number } = { v: 1 }\nexport const read = (): number => S.v\n"
  const WRITES = 'import { S } from "./s.ts"\nS.v = 2\n'
  const loads = (text: string): string => `import "${text}"\nimport { read } from "./s.ts"\nexport const f = (): number => read()\n`
  const LEGACY = { module: "nodenext", moduleDetection: "legacy" }
  it.each<[string, Project, string]>([
    ["a % in the path", { files: { "s.ts": S, "w%41.ts": "// nothing\n", "wA.ts": WRITES, "a.ts": loads("./w%41.ts") }, options: BUNDLER }, "wA.ts"],
    ["moduleSuffixes", { files: { "s.ts": S, "w.x.ts": "// nothing\n", "w.ts": WRITES, "a.ts": loads("./w.ts") }, options: { ...BUNDLER, moduleSuffixes: [".x", ""] } }, "w.ts"],
    ["a package", { files: { "s.ts": S, "node_modules/.k": "", "pk/package.json": pkg({ name: "pk", exports: { types: "./w.ts", default: "./x.ts" } }), "pk/w.ts": "// nothing\n", "pk/x.ts": WRITES.replace("./s", "../s"), "a.ts": loads("pk") }, links: { "node_modules/pk": "../pk" }, options: BUNDLER }, "pk/x.ts"],
    ["moduleDetection: legacy", { files: { "s.ts": S, "w%41.ts": "const q: number = 1\nvoid q\n", "wA.ts": WRITES, "a.ts": loads("./w%41.ts") }, options: LEGACY }, "wA.ts"],
    ["and the file that Node loads is in the program", { files: { "s.ts": S, "w%41.ts": "// nothing\n", "wA.ts": WRITES, "b.ts": 'import "./wA.ts"\n', "a.ts": `${loads("./w%41.ts")}export const g = async (): Promise<void> => { await import("./b.ts") }\n` }, options: BUNDLER }, "wA.ts"],
  ])("a file without import and export, loaded for its effect: %s", (_, project, other) => {
    const root = projectOf(project)
    expect(errorsOf(root)).toEqual([expect.stringMatching(/^TSL-E010 a\.ts:1 /)])
    expect(errorsOf(root)[0]).toContain(`is a file without import and export for the checker, and Node loads ${other}.`)
    expect(inNode(root)).toBe("2")
  })

  const TWO = { types: "./v1.ts", default: "./v2.ts" }
  it.each<[string, string]>([
    ["export … from", 'export { v } from "#v"\n'],
    ["export *", 'export * from "#v"\n'],
    ["a side effect", 'import "#v"\n'],
    ["import()", 'export const g = async (): Promise<number> => (await import("#v")).v()\n'],
    ["some names that are types", 'import { type V, v } from "#v"\nexport const f = (x: V): V => (v() > 0 ? x : x)\n'],
  ])("whatever loads it: %s", (_, text) => {
    const root = projectOf({ files: { ...types(TWO), "v1.ts": `${v(1)}export type V = number\n`, "a.ts": text } })
    expect(errorsOf(root)).toEqual([expect.stringMatching(/^TSL-E010 a\.ts:1 "#v" is v1\.ts/)])
  })

  it("import … = require, and an import in a CommonJS file", () => {
    const imports = { "#v": { types: { require: "./v1.cts", default: "./v2.cts" }, import: "./v1.cts", require: "./v2.cts" } }
    const files = { "package.json": pkg({ imports }), "v1.cts": v(1), "v2.cts": v(2), "tsconfig.json": programConfig({ compilerOptions: { target: "esnext", module: "nodenext", strict: true, noEmit: true, types: [] }, files: ["a.cts"] }) }
    for (const text of ['import p = require("#v")\nexport const f = (): number => p.v()\n', from("#v")]) {
      expect(errorsOf(projectOf({ files: { ...files, "a.cts": text } }))).toEqual([expect.stringMatching(/^TSL-E010 a\.cts:1 "#v" is v1\.cts for the checker, and Node loads v2\.cts/)])
    }
  })

  it("not an import that only asks for types", () => {
    const root = projectOf({ files: { ...types(TWO), "v1.ts": "export type V = number\n", "a.ts": 'import type { V } from "#v"\nexport type { V as W } from "#v"\nexport const f = (x: V): import("#v").V => x\n' } })
    expect(errorsOf(root)).toEqual([])
  })
})

describe("whether Node loads the file cannot be known: one entry, and the project is accepted", () => {
  it.each<[string, Project, ReadonlyArray<string>, string]>([
    ["paths for files of the project", { files: { "src/v.ts": v(1), "a.ts": from("@/v") }, options: { ...BUNDLER, paths: { "@/*": ["./src/*"] } } }, ['"@/v" is src/v.ts: Node finds no file'], "none"],
    ["rootDirs", { files: { "gen/v.ts": v(1), "a.ts": from("./v.ts") }, options: { rootDirs: [".", "gen"] } }, ['"./v.ts" is gen/v.ts: Node finds no file'], "none"],
    ["moduleSuffixes without an ending", { files: { "v.x.ts": v(1), "a.ts": from("./v") }, options: { ...BUNDLER, moduleSuffixes: [".x", ""] } }, ['"./v" is v.x.ts: Node finds no file'], "none"],
    ["a # in a path", { files: { "s#1.ts": v(1), "a.ts": from("./s#1.ts") } }, ['"./s#1.ts" is s#1.ts: Node finds no file'], "none"],
    ["a compiled file beside its source", { files: { "v.ts": v(1), "v.js": "export const v = () => 2\n", "a.ts": from("./v.js") } }, ['"./v.js" is v.ts: Node loads v.js, which has to be what the compiler makes of it'], "2"],
    ["a file without import and export", { files: { "src/w.ts": "// nothing\n", "a.ts": 'import "@/w"\nexport const f = (): number => 1\n' }, options: { ...BUNDLER, paths: { "@/*": ["./src/*"] } } }, ['"@/w" is a file without import and export: Node finds no file'], "none"],
    [
      "a package of the workspace, built",
      { files: { "pk/package.json": pkg({ name: "pk", exports: { types: "./src/v.ts", default: "./dist/v.js" } }), "pk/src/v.ts": v(1), "pk/dist/v.js": "export const v = () => 1\n", "a.ts": from("pk") }, links: { "node_modules/pk": "../pk" } },
      ['"pk" is pk/src/v.ts: Node loads pk/dist/v.js, which has to be what the compiler makes of it'],
      "1",
    ],
    [
      "a package of the workspace, not built",
      { files: { "pk/package.json": pkg({ name: "pk", exports: { types: "./src/v.ts", default: "./dist/v.js" } }), "pk/src/v.ts": v(1), "a.ts": from("pk") }, links: { "node_modules/pk": "../pk" } },
      ['"pk" is pk/src/v.ts: Node loads pk/dist/v.js, which has to be what the compiler makes of it'],
      "none",
    ],
  ])("%s", async (_, project, entry, value) => {
    const root = projectOf(project)
    expect(errorsOf(root)).toEqual([])
    expect(await entryOf(root)).toEqual(entry)
    expect(inNode(root)).toBe(value)
  })

  it("a condition that Node is started with", async () => {
    const root = projectOf({ files: types({ dev: "./v2.ts", default: "./v1.ts" }) })
    expect(errorsOf(root)).toEqual([])
    expect(await entryOf(root)).toEqual(['"#v" is v1.ts: with --conditions=dev Node loads v2.ts'])
    expect([inNode(root), inNode(root, "--conditions=dev")]).toEqual(["1", "2"])
  })

  it("not a condition of a package whose declaration file is read", async () => {
    const root = projectOf({ files: { "node_modules/p/package.json": '{"name":"p","type":"module","exports":{"types":"./i.d.ts","bun":"./i.ts","default":"./i.js"}}', "node_modules/p/i.d.ts": DECLARED, "node_modules/p/i.ts": v(2), "node_modules/p/i.js": "export const v = () => 1\n", "a.ts": from("p") } })
    expect(errorsOf(root)).toEqual([])
    expect(await entryOf(root)).toEqual([])
  })

  it("a file outside the root is named within its package, not by a place of the machine", async () => {
    const outside = projectOf({ files: { "package.json": pkg({ name: "pk", exports: { types: "./src/v.ts", default: "./dist/v.js" } }), "src/v.ts": v(1) } })
    const root = projectOf({ files: { "a.ts": from("./l/src/v.ts"), "b.ts": from("pk") } , links: { "l": outside, "node_modules/pk": outside } })
    writeFileSync(join(root, "tsconfig.json"), programConfig({ compilerOptions: { target: "esnext", ...BUNDLER, strict: true, noEmit: true, types: [], allowImportingTsExtensions: true, paths: { pk: ["./l/src/v.ts"] } }, files: ["b.ts"] }))
    expect(errorsOf(root)).toEqual([])
    expect(await entryOf(root)).toEqual([`"pk" is l/src/v.ts: Node loads ${basename(outside)}/dist/v.js, which has to be what the compiler makes of it`])
  })

  it("a name that some versions of Node do not know", async () => {
    const root = projectOf({ files: { "package.json": pkg({ imports: { "#/*": "./*.ts" } }), "v.ts": v(1), "a.ts": from("#/v") }, options: BUNDLER })
    expect(errorsOf(root)).toEqual([])
    expect(await entryOf(root)).toEqual([expect.stringMatching(/^"#\/v" is v\.ts: Node knows names that begin with #\/ since 24\.14/)])
  })

  it("names five imports at most, each once, and counts the rest", async () => {
    const names = ["1", "2", "3", "4", "5", "6", "7"]
    const files = Object.fromEntries(names.map((name) => [`src/v${name}.ts`, `export const v${name} = ${name}\n`]))
    const all = names.map((name) => `import { v${name} } from "@/v${name}"\n`).join("")
    const root = projectOf({ files: { ...files, "b.ts": `${all}export const g = v1\n`, "a.ts": `${all}import { g } from "./b.ts"\nexport const f = (): number => g + v7\n` }, options: { ...BUNDLER, paths: { "@/*": ["./src/*"] } } })
    expect(await entryOf(root)).toEqual([...names.slice(0, 5).map((name) => `"@/v${name}" is src/v${name}.ts: Node finds no file`), "and 2 more"])
  })
})

describe("a plain require in checked JavaScript, for which the checker has no symbol", () => {
  const options = { allowJs: true, checkJs: true }
  const required = (text: string): Files => ({ "a.ts": v(1), "tsconfig.json": programConfig({ compilerOptions: { target: "esnext", module: "nodenext", strict: true, noEmit: true, types: [], allowImportingTsExtensions: true, ...options }, include: ["*"] }), "b.cjs": text })

  it("of the file that Node loads: nothing is said", async () => {
    for (const text of ['require("./a.ts")\n', 'exports.go = () => require("./a.ts").v()\n', 'const { v } = require("./a.ts")\nexports.w = v\n']) {
      const root = projectOf({ files: required(text) })
      expect(errorsOf(root), text).toEqual([])
      expect(await entryOf(root), text).toEqual([])
    }
  })

  it("of a file that hands on another module, by its ending and without: nothing is said", async () => {
    for (const text of ["./x.cjs", "./y"]) {
      const files = { "o.cjs": "exports.v = 1\n", "x.cjs": 'module.exports = require("./o.cjs")\n', "y.js": 'const o = require("./o.cjs")\nmodule.exports = o\n', ...required(`exports.go = () => require("${text}").v\n`), "package.json": "{}", "a.ts": "export {}\n" }
      const root = projectOf({ files })
      expect(errorsOf(root), text).toEqual([])
      expect(await entryOf(root), text).toEqual([])
    }
  })

  it.each<[string, Files, string]>([
    ["a module", { "v1.ts": v(1), "v2.ts": v(2) }, ".ts"],
    ["one value", { "v1.cjs": "module.exports = 1\n", "v2.cjs": 'const { S } = require("./s.ts")\nS.v = 2\nmodule.exports = 1\n' }, ".cjs"],
  ])("of another file, which is not in the program, %s: the project is refused", (_, values, ending) => {
    const files = { "s.ts": "export const S: { v: number } = { v: 1 }\n", ...values, ...required('require("#v")\n'), "a.ts": 'import "./b.cjs"\nimport { S } from "./s.ts"\nexport const f = (): number => S.v\n', "package.json": pkg({ imports: { "#v": { types: `./v1${ending}`, default: `./v2${ending}` } } }) }
    const only = programConfig({ compilerOptions: { target: "esnext", module: "nodenext", strict: true, noEmit: true, types: [], allowImportingTsExtensions: true, ...options }, files: ["a.ts"] })
    expect(errorsOf(projectOf({ files: { ...files, "tsconfig.json": only } }))).toEqual([`TSL-E010 b.cjs:1 "#v" is a file without a name for the checker, and Node loads v2${ending}.`])
  })

  it("where the text leaves a choice: the entry names it", async () => {
    const entry = async (text: string, more: Files) => entryOf(projectOf({ files: { ...more, ...required(`exports.go = () => require("${text}")\n`) } }))
    expect(await entry("#v", { "package.json": pkg({ imports: { "#v": "./x.cjs" } }), "x.cjs": "module.exports = 5\n" })).toEqual(['"#v" is a file without a name: Node loads x.cjs'])
    expect(await entry("./x.cjs", { "x.cjs": "module.exports = 5\n", "x.d.cts": "declare const x: 5\nexport = x\n" })).toEqual(['"./x.cjs" is a file without a name: Node loads x.cjs'])
    expect(await entry("./x.cjs", { "x.cjs": "module.exports = 5\n" })).toEqual([])
    const built = { "package.json": pkg({ imports: { "#v": { types: "./src/v.cts", default: "./dist/v.cjs" } } }), "src/v.cts": "const v: number = 1\nexport = v\n", "dist/v.cjs": "module.exports = 1\n" }
    expect(await entry("#v", built)).toEqual(['"#v" is a file without a name: Node loads dist/v.cjs, which has to be what the compiler makes of it'])
  })
})

describe("Node loads the file that the checker read: nothing is said", () => {
  it.each<[string, Project]>([
    ["by its path", { files: { "v.ts": v(1), "a.ts": from("./v.ts") } }],
    ["the name of what the compiler makes of it", { files: { "v.ts": v(1), "a.ts": from("./v.js") } }],
    ["the same for a .mts and a .tsx", { files: { "v.mts": v(1), "w.tsx": v(1), "a.ts": `${from("./v.mjs")}export { v as w } from "./w.js"\n` }, options: { jsx: "preserve" } }],
    ["without an ending", { files: { "v.ts": v(1), "a.ts": from("./v") }, options: BUNDLER }],
    ["a folder", { files: { "v/index.ts": v(1), "a.ts": from("./v") }, options: BUNDLER }],
    ["the folder itself", { files: { "d/index.ts": v(1), "d/b.ts": 'export { v } from "."\nexport { v as w } from "./"\n', "a.ts": from("./d/b.ts") }, options: BUNDLER }],
    ["imports in package.json", { files: types({ types: "./v1.ts", default: "./v1.ts" }) }],
    ["a link", { files: { "v.ts": v(1), "a.ts": from("./l.ts") }, links: { "l.ts": "v.ts" } }],
    ["a workspace package that is its source", { files: { "pk/package.json": pkg({ name: "pk", exports: "./v.ts" }), "pk/v.ts": v(1), "a.ts": from("pk") }, links: { "node_modules/pk": "../pk" } }],
    ["the declaration file of a package", { files: { "node_modules/p/package.json": '{"name":"p","type":"module","main":"i.js","types":"i.d.ts"}', "node_modules/p/i.d.ts": DECLARED, "node_modules/p/i.js": "export const v = () => 1\n", "a.ts": from("p") } }],
    ["files without import and export", { files: { "w.ts": "// nothing\n", "x.ts": "// nothing\n", "d/index.ts": "// nothing\n", "a.ts": 'import "./w.ts"\nimport "./w.js"\nimport "./x"\nimport "./d"\nexport const f = (): number => 1\n' }, options: BUNDLER }],
    ["a declaration file without import and export", { files: { "node_modules/p/package.json": '{"name":"p","type":"module","main":"i.js","types":"i.d.ts"}', "node_modules/p/i.d.ts": "interface OfP { readonly n: number }\n", "node_modules/p/i.js": "", "a.ts": 'import "p"\nexport const f = (): number => 1\n' }, options: BUNDLER }],
    ["compiled to CommonJS", { files: { "package.json": '{"name":"me"}', "v.ts": v(1), "a.ts": from("./v") }, options: { module: "commonjs", moduleResolution: "bundler" } }],
  ])("%s", async (_, project) => {
    const root = projectOf(project)
    expect(errorsOf(root)).toEqual([])
    expect(await entryOf(root)).toEqual([])
  })
})

/** T-P6-739: Node asks what kind of file an attribute is for, and TypeScript does not. */
describe("an import attribute that Node does not take", () => {
  const USE = "export const f = (): number => v()\n"
  const FORMS: Readonly<Record<string, (target: string) => string>> = {
    "import … from": (target) => `import { v } from ${target}\n${USE}`,
    "export … from": (target) => `export { v } from ${target}\nexport const f = (): number => 1\n`,
    "export * from": (target) => `export * from ${target}\nexport const f = (): number => 1\n`,
    "import for the effect": (target) => `import ${target}\nexport const f = (): number => 1\n`,
  }
  const DATA = '{ "n": 1 }\n'
  const PACKAGE = pkg({ imports: { "#d": "./d.json" } })

  /** What Node does with the program once the types are gone: `runs`, or its reason. */
  function compiled(text: string): string {
    const root = mkdtempSync(join(tmpdir(), "tsl-attributes-"))
    directories.push(root)
    const plain = text.replaceAll("b.ts", "b.js").replaceAll("import type", "// import type").replaceAll(/: (?:Promise<\w+>|number)(?= =>)/g, "")
    for (const [name, content] of Object.entries({ "package.json": PACKAGE, "b.js": "export const v = () => 1\n", "d.json": DATA, "a.js": plain })) writeFileSync(join(root, name), content)
    const script = `import(${JSON.stringify(pathToFileURL(join(root, "a.js")).href)}).then(({ f }) => f()).then(() => console.log("runs"), ({ code, name }) => console.log(code ?? name))`
    return runCommand(process.execPath, ["--no-warnings", "--input-type=module", "-e", script]).stdout.trim()
  }
  const project = (text: string, options: object = {}): string => projectOf({ files: { "package.json": PACKAGE, "b.ts": v(1), "d.json": DATA, "a.ts": text }, options: { resolveJsonModule: true, ...options } })

  const KNOWS = 'the one attribute that Node knows is type: "json"'
  const REFUSED: ReadonlyArray<readonly [target: string, attribute: string, why: string, node: string]> = [
    ['"./b.ts" with { type: "json" }', 'type: "json"', "Node takes it for a JSON file only", "ERR_IMPORT_ATTRIBUTE_TYPE_INCOMPATIBLE"],
    ['"./b.ts" with { "type": "json" }', 'type: "json"', "Node takes it for a JSON file only", "ERR_IMPORT_ATTRIBUTE_TYPE_INCOMPATIBLE"],
    ...["css", "text", "bytes", "wasm", "javascript"].map((type) => [`"./b.ts" with { type: "${type}" }`, `type: "${type}"`, KNOWS, "ERR_IMPORT_ATTRIBUTE_UNSUPPORTED"] as const),
    ['"./b.ts" with { foo: "bar" }', 'foo: "bar"', KNOWS, "ERR_IMPORT_ATTRIBUTE_UNSUPPORTED"],
    ['"./b.ts" with { foo: "json" }', 'foo: "json"', KNOWS, "ERR_IMPORT_ATTRIBUTE_UNSUPPORTED"],
  ]
  it.each(Object.keys(FORMS).flatMap((form) => REFUSED.map((row) => [form, ...row] as const)))("%s %s", (form, target, attribute, why, node) => {
    const text = FORMS[form]!(target)
    expect(errorsOf(project(text))).toEqual([`TSL-E014 a.ts:1 "./b.ts" with ${attribute}. Node loads nothing of this file: ${why}.`])
    expect(compiled(text)).toBe(node)
  })

  it("the name of what the compiler makes of a source", () => {
    const text = FORMS["import … from"]!('"./b.js" with { type: "json" }')
    expect(errorsOf(project(text))).toEqual(['TSL-E014 a.ts:1 "./b.js" with type: "json". Node loads nothing of this file: Node takes it for a JSON file only.'])
    expect(compiled(text)).toBe("ERR_IMPORT_ATTRIBUTE_TYPE_INCOMPATIBLE")
  })

  it("a module of Node", () => {
    const text = 'import "node:path" with { type: "json" }\nexport const f = (): number => 1\n'
    expect(errorsOf(project(text))).toContain('TSL-E014 a.ts:1 "node:path" with type: "json". Node loads nothing of this file: Node takes it for a JSON file only.')
    expect(compiled(text)).toBe("ERR_IMPORT_ATTRIBUTE_TYPE_INCOMPATIBLE")
  })

  it("the second attribute of a JSON file, and one that is no text", () => {
    const second = 'import "./d.json" with { type: "json", foo: "bar" }\nexport const f = (): number => 1\n'
    expect(errorsOf(project(second))).toEqual([`TSL-E014 a.ts:1 "./d.json" with foo: "bar". Node loads nothing of this file: ${KNOWS}.`])
    expect(compiled(second)).toBe("ERR_IMPORT_ATTRIBUTE_UNSUPPORTED")
    const noText = '// @ts-ignore\nimport "./d.json" with { type: 1 }\nexport const f = (): number => 1\n'
    expect(errorsOf(project(noText))).toEqual([`TSL-E014 a.ts:2 "./d.json" with type: …. Node loads nothing of this file: ${KNOWS}.`])
    expect(compiled(noText)).toBe("SyntaxError")
  })

  it.each<[string, string]>([
    ["the type of a JSON file", 'import "./d.json" with { type: "json" }\nexport const f = (): number => 1\n'],
    ["the same under another name", 'import "#d" with { type: "json" }\nexport const f = (): number => 1\n'],
    ["a JSON file that no folder has", '// @ts-ignore\nimport "data:application/json,1" with { type: "json" }\nexport const f = (): number => 1\n'],
    ["no attribute between the braces", FORMS["import … from"]!('"./b.ts" with {}')],
    ["an import of types, which is dropped", 'import type { v } from "./b.ts" with { "resolution-mode": "import" }\nexport const f = (): number => 1\n'],
  ])("%s is taken", (_, text) => {
    expect(errorsOf(project(text))).toEqual([])
    expect(compiled(text)).toBe("runs")
  })

  it.each<[string, string, string]>([
    ["with an attribute", 'import("./b.ts", { with: { foo: "bar" } })', "ERR_IMPORT_ATTRIBUTE_UNSUPPORTED"],
    ["with the type of another file", 'import("./b.ts", { with: { type: "json" } })', "ERR_IMPORT_ATTRIBUTE_TYPE_INCOMPATIBLE"],
    ["with attributes that a name holds", 'import("./b.ts", OPTIONS)', "ERR_IMPORT_ATTRIBUTE_UNSUPPORTED"],
    ["without one", 'import("./b.ts")', "runs"],
  ])("import() %s: what calls it is refused, and nothing else of the file waits for it", async (_, call, node) => {
    const text = `const OPTIONS = { with: { foo: "bar" } }\nexport const f = async (): Promise<number> => (await ${call}).v()\nexport const g = (): number => 1\n`
    const root = project(text)
    expect(errorsOf(root)).toEqual([])
    const { program } = await extractProgram("tsconfig.json", { repoRoot: root })
    expect(program.diagnostics.map(({ code, span }) => [code, span.line])).toEqual([["TSL-E213", 2]])
    expect(program.modules.find(({ path }) => path === "a.ts")!.functions.map(({ name }) => name)).toContain("g")
    expect(compiled(text)).toBe(node)
  })

  it("a JSON file without the attribute, which Node does not load: the file itself is refused", async () => {
    const text = 'import "./d.json"\nexport const f = (): number => 1\n'
    const root = project(text, BUNDLER)
    const { program } = await extractProgram("tsconfig.json", { repoRoot: root })
    expect(program.diagnostics.map(({ code, span }) => [code, span.file])).toEqual([["TSL-E242", "d.json"]])
    expect(await entryOf(root)).toEqual([])
    expect(compiled(text)).toBe("ERR_IMPORT_ATTRIBUTE_MISSING")
  })

  it.each<[string, string]>([
    ["of a JSON file", '"./d.json" with { type: "json", type: "json" }'],
    ["in quotes", '"./d.json" with { type: "json", "type": "json" }'],
  ])("the same attribute twice, which is no JavaScript: %s", (_, target) => {
    const text = `import ${target}\nexport const f = (): number => 1\n`
    expect(errorsOf(project(text))).toEqual(['TSL-E014 a.ts:1 "./d.json" with type: "json". Node loads nothing of this file: JavaScript takes an attribute once.'])
    expect(compiled(text)).toBe("SyntaxError")
  })

  describe("the JSON file of a package", () => {
    const DEP = { "node_modules/dep/package.json": '{"name":"dep","version":"1.0.0","exports":"./x.json"}', "node_modules/dep/x.json": '{ "n": 7 }\n' }
    const using = (attributes: string): string => `import d from "dep"${attributes}\nexport const f = (): number => 1\n`
    const says = ['"dep" is node_modules/dep/x.json: Node does not load node_modules/dep/x.json without the attribute type: "json"']
    it.each<[string, string, object, ReadonlyArray<string>, string]>([
      ["without the attribute", "", BUNDLER, says, "ERR_IMPORT_ATTRIBUTE_MISSING"],
      ["with none between the braces", " with {}", BUNDLER, says, "ERR_IMPORT_ATTRIBUTE_MISSING"],
      ["with the attribute", ' with { type: "json" }', BUNDLER, [], "1"],
      ["with the attribute, by Node's own rules", ' with { type: "json" }', {}, [], "1"],
    ])("%s", async (_, attributes, options, entry, node) => {
      const root = projectOf({ files: { ...DEP, "a.ts": using(attributes) }, options: { resolveJsonModule: true, esModuleInterop: true, ...options } })
      expect(errorsOf(root)).toEqual([])
      expect(await entryOf(root)).toEqual(entry)
      const result = inNode(root)
      expect(/ERR_IMPORT_ATTRIBUTE_MISSING/.exec(result)?.[0] ?? result).toBe(node)
    })
    it.each<[string, string, string]>([
      ["a require", "c.cts", 'import d = require("dep")'],
      ["an import that becomes one", "c.cts", 'import d from "dep"'],
      ["an import(), whose options say it", "c.mts", 'const d = (): unknown => import("dep", { with: { type: "json" } })'],
    ])("not for %s", async (_, file, first) => {
      const root = projectOf({ files: { ...DEP, "a.ts": `import { f as g } from "./${file}"\nexport const f = (): number => g()\n`, [file]: `${first}\nexport const f = (): number => 1\n` }, options: { resolveJsonModule: true, esModuleInterop: true } })
      expect(errorsOf(root)).toEqual([])
      expect(await entryOf(root)).toEqual([])
    })
  })
})
