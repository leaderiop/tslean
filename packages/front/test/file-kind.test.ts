import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterEach, describe, expect, it } from "vitest"

import { runCommand } from "../../../tests/support/run-command.mjs"
import { extractProgram } from "../src/extract.ts"
import { fileKinds } from "../src/lower/file-kind.ts"
import { withProject } from "../src/project.ts"
import { shareChecker } from "./support/kept-checker.ts"
import { programConfig } from "./support/program-config.ts"

shareChecker()

/** T-P6-842: the kind of a file is what the compiler writes for it. In CommonJS an export is a member of an object and a file is loaded where its
 * `require` stands, so a file that is taken for an ES module there has a wrong value. */

const directories: string[] = []
afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

const TSC = fileURLToPath(new URL("../../../node_modules/typescript/bin/tsc", import.meta.url))
type Files = Readonly<Record<string, string>>

function projectOf(files: Files, compilerOptions: object): string {
  const root = mkdtempSync(join(tmpdir(), "tsl-kind-"))
  directories.push(root)
  const all = { ...files, "tsconfig.json": programConfig({ compilerOptions: { target: "es2024", strict: true, types: [], lib: ["es2024", "dom"], rootDir: ".", outDir: "out", ...compilerOptions }, files: Object.keys(files).filter((name) => !name.endsWith(".json")) }) }
  for (const [name, text] of Object.entries(all)) {
    mkdirSync(dirname(join(root, name)), { recursive: true })
    writeFileSync(join(root, name), text)
  }
  return root
}

const CONTENTS = [
  "export const k = 1\n", "export const k = 1\nexport default k\n", 'import "./v.mjs"\n', 'export * from "./v.mjs"\n', "export {}\n", "const k = 1\nexport { k }\n", "export const k = import.meta.url\n",
  'import x = require("./v.mjs")\nvoid x\n', 'import x = require("./v.mjs")\nexport const k = x\n', "const k = 1\nexport = k\n", 'import type x = require("./v.mjs")\nexport const k: typeof x | 1 = 1\n',
]
const BY_HAND = ["exports.k = 1\n", 'const x = require("./v.mjs")\nmodule.exports = { x }\n', "export const k = 1\n", 'import "./v.mjs"\n']
const BUNDLER = ["commonjs", "es2015", "es2022", "esnext", "preserve", undefined].map((module) => ({ module, moduleResolution: "bundler" }))
const NODE = ["node16", "node18", "node20", "nodenext"].map((module) => ({ module, moduleResolution: module === "nodenext" ? "nodenext" : "node16" }))

describe("the kind of a file is what the compiler writes for it", () => {
  it.each([...BUNDLER, ...NODE].flatMap((options) => [undefined, "module", "commonjs"].map((type) => [String(options.module), String(type), options] as const)))("module %s, type %s", (_, type, options) => {
    const files = [...CONTENTS.flatMap((text, c) => ["ts", "mts", "cts"].map((ending) => [`c${c}/a.${ending}`, text] as const)), ...BY_HAND.flatMap((text, c) => ["js", "mjs", "cjs"].map((ending) => [`h${c}/a.${ending}`, text] as const))]
    const beside = [...new Set(files.map(([name]) => `${dirname(name)}/v.mts`))].map((name) => [name, "export const v = 1\n"] as const)
    const root = projectOf({ "package.json": JSON.stringify(type === "undefined" ? {} : { type }), ...Object.fromEntries([...files, ...beside]) }, { ...options, allowJs: true })
    const { stdout } = runCommand(process.execPath, [TSC, "-p", root])
    const wrong = new Set([...stdout.matchAll(/([ch]\d+\/a\.\w+)\(/g)].map((match) => match[1]!))
    const written = (name: string): string | undefined => {
      const text = readFileSync(join(root, "out", name.replace(/ts$/, "js")), "utf8")
      const [es, commonJs] = [/^(?:import|export)\b|\bimport\.meta\b/m.test(text), /\bexports\b|\brequire\(/.test(text)]
      return es && commonJs ? "unknown" : es ? "es" : commonJs ? "commonjs" : undefined
    }
    const kinds = withProject({ repoRoot: root, tsconfig: "tsconfig.json" }, ({ sourceFiles, program }) => {
      const kindOf = fileKinds(program.getCompilerOptions().module)
      return new Map(sourceFiles.map((file) => [file.fileName.slice(root.length + 1), kindOf(file)]))
    })
    // Node loads a file with both forms under no option, nor one that is CommonJS by hand where the ending says ES module.
    const isNoProgram = (name: string): boolean => (written(name) === "unknown" && options.module !== "preserve") || /^h[01]\/a\.mjs$/.test(name)
    const judged = files.filter(([name]) => !wrong.has(name) && !isNoProgram(name) && written(name) !== undefined)
    expect(judged.length).toBeGreaterThan(20)
    expect(judged.filter(([name]) => kinds.get(name) !== written(name)).map(([name, text]) => `${name}: ${kinds.get(name)}, written ${written(name)}: ${text}`)).toEqual([])
  })
})

it("a file of types alone has the kind that its ending says, with `preserve` too", () => {
  const names = ["a.ts", "a.mts", "a.cts"]
  const root = projectOf({ "package.json": "{}", ...Object.fromEntries(names.map((name) => [name, "export type T = 1\n"])) }, { module: "preserve", moduleResolution: "bundler" })
  const kinds = withProject({ repoRoot: root, tsconfig: "tsconfig.json" }, ({ sourceFiles, program }) => names.map((name) => fileKinds(program.getCompilerOptions().module)(sourceFiles.find(({ fileName }) => fileName.endsWith(`/${name}`))!)))
  expect(kinds).toEqual(["es", "es", "commonjs"])
})

describe("no value rests on a file that `preserve` writes as CommonJS and is taken for an ES module", () => {
  const PROGRAMS: ReadonlyArray<[string, Files, string, string]> = [
    ["a cycle: the importer keeps the object from before `export =`", { "b.ts": "import a = require('./a')\nfunction f(): boolean { return a.n === 1 }\nexport = f\n", "a.ts": "import b = require('./b')\nconst t = { n: 1 }\nexport = t\nsetTimeout(() => console.log(b()), 1)\n" }, "b.ts#f", "false"],
    ["code above the import that it reads", { "b.ts": "const o = { v: 1 }\nexport = o\n", "a.ts": "const f = (): number => o.v\nconst k = f()\nimport o = require('./b')\nconsole.log(k)\n" }, "a.ts#k", "ReferenceError: Cannot access 'o' before initialization"],
  ]
  it.each(PROGRAMS)("%s", async (_, files, decl, printed) => {
    for (const module of ["preserve", "commonjs"]) {
      const root = projectOf({ "package.json": "{}", ...files }, { module, moduleResolution: "bundler" })
      expect(runCommand(process.execPath, [TSC, "-p", root]).stdout).toBe("")
      const { stdout, stderr } = runCommand(process.execPath, [join(root, "out/a.js")])
      expect(stdout.trim() || /^\w*Error:.*$/m.exec(stderr)![0]).toBe(printed)
      const { outcomes } = await extractProgram("tsconfig.json", { repoRoot: root })
      expect(outcomes.filter((outcome) => outcome.decl.endsWith(decl)).map(({ status }) => status), module).toEqual(["refused"])
    }
  })
})
