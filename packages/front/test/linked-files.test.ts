import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterEach, describe, expect, it } from "vitest"

import { outputOf } from "../../../tests/support/run-command.mjs"
import { extractProgram } from "../src/extract.ts"
import { realPaths, withProject } from "../src/project.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-548 (ADR-EL-006): Node goes by the real path of a file, and the checker by the path that was written. */

const directories: string[] = []
afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

type Files = Readonly<Record<string, string>>

const STATE = "export const S: { v: number } = { v: 1 }\nexport const read = (): number => S.v\n"
/** Writes through `one`, and reads through `other`. */
const through = (one: string, other: string): string => `import { S } from "${one}"\nimport { read } from "${other}"\nS.v = 2\nexport const f = (): number => read()\n`

function projectOf(files: Files, links: Files = {}, config: object = { files: ["a.ts"] }, options: object = {}): string {
  const root = mkdtempSync(join(tmpdir(), "tsl-links-"))
  directories.push(root)
  const compilerOptions = { target: "esnext", module: "nodenext", strict: true, noEmit: true, types: [], allowImportingTsExtensions: true, resolveJsonModule: true, ...options }
  for (const [name, text] of Object.entries({ "package.json": '{ "type": "module", "name": "me" }', "tsconfig.json": programConfig({ compilerOptions, ...config }), ...files })) {
    mkdirSync(dirname(join(root, name)), { recursive: true })
    writeFileSync(join(root, name), text)
  }
  for (const [name, target] of Object.entries(links)) {
    mkdirSync(dirname(join(root, name)), { recursive: true })
    symlinkSync(target, join(root, name))
  }
  return root
}

const errorsOf = (repoRoot: string, tsconfig = "tsconfig.json"): ReadonlyArray<string> =>
  withProject({ repoRoot, tsconfig }, ({ errors }) => errors.map(({ code, typescriptCode, message }) => `${typescriptCode === undefined ? code : `TS${typescriptCode}`} ${/^[^:]+: ([^.]*(?:\.\w+[^.]*)*)\. /.exec(message)?.[1] ?? message}`))

const statusOf = async (root: string, name: string): Promise<string | undefined> =>
  (await extractProgram("tsconfig.json", { repoRoot: root })).outcomes.find(({ decl }) => decl === `v:${name}`)?.status

/** What `f` of a.ts gives in Node. */
const inNode = (root: string): string =>
  outputOf(process.execPath, ["--no-warnings", "--experimental-strip-types", "--input-type=module", "-e", `const { f } = await import(${JSON.stringify(pathToFileURL(join(root, "a.ts")).href)}); console.log(f())`]).trim()

describe("a file that the program holds under two paths refuses the project: Node sees the write", () => {
  const PK = { "pk/package.json": '{ "name": "pk", "type": "module", "exports": "./s.ts" }', "pk/s.ts": STATE }
  it.each<[string, Files, Files, object, string]>([
    ["a link beside its target", { "s.ts": STATE, "a.ts": through("./l.ts", "./s.ts") }, { "l.ts": "s.ts" }, { files: ["a.ts"] }, "l.ts and s.ts"],
    ["both named in files", { "s.ts": STATE, "a.ts": through("./l.ts", "./s.ts") }, { "l.ts": "s.ts" }, { files: ["a.ts", "l.ts", "s.ts"] }, "l.ts and s.ts"],
    ["a linked folder", { "s/s.ts": STATE, "a.ts": through("./l/s.ts", "./s/s.ts") }, { l: "s" }, { files: ["a.ts"] }, "l/s.ts and s/s.ts"],
    ["two links to one file", { "s.ts": STATE, "a.ts": through("./l.ts", "./m.ts") }, { "l.ts": "s.ts", "m.ts": "l.ts" }, { files: ["a.ts"] }, "l.ts and m.ts"],
    ["a linked package by its path in node_modules", { ...PK, "a.ts": through("./node_modules/pk/s.ts", "./pk/s.ts") }, { "node_modules/pk": "../pk" }, { files: ["a.ts"] }, "node_modules/pk/s.ts and pk/s.ts"],
  ])("%s", (_, files, links, config, names) => {
    const root = projectOf(files, links, config)
    expect(errorsOf(root)).toEqual([`TSL-E009 ${names}`])
    // Node does not strip the types of a file under node_modules, whose real path is outside of it here.
    expect(inNode(root)).toBe("2")
  })

  it("a JSON file too, whose value is one object", () => {
    const root = projectOf({ "d.json": '{ "v": 1 }', "a.ts": 'import l from "./l.json" with { type: "json" }\nimport d from "./d.json" with { type: "json" }\nl.v = 2\nexport const f = (): number => d.v\n' }, { "l.json": "d.json" })
    expect(errorsOf(root)).toEqual(["TSL-E009 d.json and l.json"])
    expect(inNode(root)).toBe("2")
  })

  it("names five files at most, and counts the rest", () => {
    const numbers = [1, 2, 3, 4, 5, 6, 7]
    const root = projectOf(Object.fromEntries(numbers.map((n) => [`s${n}.ts`, `export const x = ${n}\n`])), Object.fromEntries(numbers.map((n) => [`l${n}.ts`, `s${n}.ts`])), { include: ["*.ts"] })
    expect(errorsOf(root)).toEqual(["TSL-E009 l1.ts and s1.ts; l2.ts and s2.ts; l3.ts and s3.ts; l4.ts and s4.ts; l5.ts and s5.ts; and 2 more"])
  })
})

describe("what Node has twice, or the program once, is accepted", () => {
  it.each<[string, Files, Files, string]>([
    ["a link that is the only path to the file", { "s.ts": STATE, "a.ts": through("./l.ts", "./l.ts") }, { "l.ts": "s.ts" }, "2"],
    [
      "a linked package of a workspace, by its name and by its path: the checker follows the link itself",
      { "pk/package.json": '{ "name": "pk", "type": "module", "exports": "./s.ts" }', "pk/s.ts": STATE, "a.ts": through("pk", "./pk/s.ts") },
      { "node_modules/pk": "../pk" },
      "2",
    ],
  ])("%s", (_, files, links, value) => {
    const root = projectOf(files, links)
    expect(errorsOf(root)).toEqual([])
    expect(inNode(root)).toBe(value)
  })

  it("a hard link: two modules, and the write is not seen", async () => {
    const root = projectOf({ "s.ts": STATE, "a.ts": through("./h.ts", "./s.ts") })
    outputOf("ln", [join(root, "s.ts"), join(root, "h.ts")])
    expect(errorsOf(root)).toEqual([])
    expect(await statusOf(root, "s.ts#read")).toBe("extracted")
    expect(inNode(root)).toBe("1")
  })

  it("a declaration file under two paths, which has no state", () => {
    const root = projectOf({ "t.d.ts": "export interface T { readonly v: number }\n", "a.ts": 'import type { T } from "./t.js"\nimport type { T as U } from "./u.js"\nexport const f = (t: T): U => t\n' }, { "u.d.ts": "t.d.ts" })
    expect(errorsOf(root)).toEqual([])
  })

  it("a root that is a link itself, and a tsconfig in a linked folder", () => {
    const root = projectOf({ "s.ts": STATE, "a.ts": through("./s.ts", "./s.ts") }, { self: "." })
    expect(errorsOf(join(root, "self"))).toEqual([])
    expect(errorsOf(root, "self/tsconfig.json")).toEqual([])
  })
})

it("the real path of a file is the one of `realpathSync`, also for a path that ends in a slash or goes up from a link (T-P6-851)", () => {
  const root = projectOf({ "a.ts": "", "far/away/b.ts": "" }, { "file.ts": "a.ts", "again.ts": "file.ts", folder: "far/away", dead: "gone.ts" })
  const realPath = realPaths()
  const names = ["a.ts", "a.ts/", "./a.ts", "file.ts", "file.ts/", "again.ts", "folder", "folder/", "folder/b.ts", "folder/b.ts/", "folder/../a.ts", "folder//b.ts", "far/away/../away/b.ts", ""]
  const paths = names.map((name) => `${root}/${name}`)
  expect(paths.map(realPath)).toEqual(paths.map((path) => realpathSync(path)))
  for (const name of ["gone.ts", "dead", "gone/b.ts"]) expect(realPath(`${root}/${name}`), "what is not there keeps its name").toBe(`${root}/${name}`)
})
