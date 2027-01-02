import { readFileSync, readdirSync, statSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

import { runCommand } from "../../../tests/support/run-command.mjs"
import { optionsThatAre } from "../src/compiler-options.ts"
import { AS_COMMONJS, compilerOf, compilerRun, writtenTo, type CompilerRun } from "../src/compiler-runs.ts"
import { programConfig } from "./support/program-config.ts"
import { WrittenFiles } from "./support/written-files.ts"

/* T-P6-867: the compiler is started on a project of the user for one thing, and does nothing else there. */

const files = new WrittenFiles("tsl-runs-")
const OPTIONS = { target: "es2022", module: "nodenext", lib: ["es2022"], strict: true, types: [] }

/** Each file and folder below this one, with when it was last written, and what a file holds. */
const below = (folder: string): readonly string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name)
    const at = `${path} ${statSync(path, { bigint: true, throwIfNoEntry: false })?.ctimeNs}`
    return entry.isDirectory() ? [at, ...below(path)] : [`${at} ${readFileSync(path, "utf8")}`]
  }).sort()
const namesBelow = (folder: string): readonly string[] => readdirSync(folder, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? namesBelow(join(folder, entry.name)) : [entry.name])).sort()
function project(name: string, options: object, texts: Readonly<Record<string, string>> = { "a.ts": "export const a: number = 1\n" }): { readonly folder: string; readonly tsconfig: string } {
  for (const [file, text] of Object.entries({ "package.json": '{"type":"module"}', ...texts, "tsconfig.json": programConfig({ compilerOptions: { ...OPTIONS, ...options }, files: Object.keys(texts) }) })) files.write(`${name}/${file}`, text)
  return { folder: join(files.root, name), tsconfig: join(files.root, name, "tsconfig.json") }
}
const said = (run: CompilerRun): { readonly code: number | null; readonly stdout: string } => {
  const { program, args } = compilerRun(run)
  return runCommand(program, [...args])
}

/** A value of each option that makes the compiler write a file, or says where, with what else it needs. */
const ALWAYS: Readonly<Record<string, object>> = { generateTrace: { generateTrace: "trace" }, incremental: { incremental: true }, composite: { composite: true }, tsBuildInfoFile: { incremental: true, tsBuildInfoFile: "kept.tsbuildinfo" } }
const OTHERS = { generateCpuProfile: "cpu.prof", pprofDir: "pprof", declaration: true, declarationDir: "types", declarationMap: true, sourceMap: true, outDir: "own" }
const EVERY = Object.assign({}, ...Object.values(ALWAYS), OTHERS) as object

describe("the options that write also where nothing is to be written", () => {
  it("are those that the table names", () => {
    expect([...optionsThatAre(["always written"])].sort()).toEqual(Object.keys(ALWAYS).sort())
  })
  it.each(Object.entries(ALWAYS))("%s does", (name, options) => {
    const { folder, tsconfig } = project(`always-${name}`, options)
    const before = below(folder)
    const { program } = compilerRun({ for: "version" })
    runCommand(program, ["-p", tsconfig, "--noEmit"])
    expect(below(folder)).not.toEqual(before)
  })
  it("no other one does", () => {
    const { folder, tsconfig } = project("others", OTHERS)
    const before = below(folder)
    const { program } = compilerRun({ for: "version" })
    expect(runCommand(program, ["-p", tsconfig, "--noEmit"]).code).toBe(0)
    expect(below(folder)).toEqual(before)
  })
})

describe("a run writes nothing into a project that asks for every file the compiler can write", () => {
  const { folder, tsconfig } = project("every", { ...EVERY, emitDecoratorMetadata: true, experimentalDecorators: true })
  const out = (name: string): string => join(files.root, `out-${name}`)
  const FORMS: Readonly<Record<string, readonly [run: CompilerRun, written: readonly string[] | undefined]>> = {
    "its version": [{ for: "version" }, undefined],
    "its options and files": [{ for: "config", tsconfig }, undefined],
    "its type errors": [{ for: "errors", tsconfig }, undefined],
    "JavaScript for a parser": [{ for: "parser", tsconfig, out: out("parser"), keepsJsx: false }, ["a.js"]],
    "JavaScript that runs": [{ for: "node", tsconfig, out: out("node"), form: AS_COMMONJS }, ["a.js"]],
    "the names of its files": [{ for: "node", tsconfig, out: out("listed"), form: {}, listsFiles: true }, []],
    "JavaScript of a compiler that says the options of the project itself": [{ for: "node", tsconfig, out: out("set"), form: {}, set: Object.keys(EVERY) }, ["a.js"]],
  }
  it.each(Object.entries(FORMS))("%s", (_, [run, written]) => {
    const before = below(folder)
    // Without a library the compiler says that it misses the types of it.
    expect(said(run).code).toBe(run.for === "parser" ? 2 : 0)
    expect(below(folder)).toEqual(before)
    if (written === undefined || !("out" in run)) return
    expect(statSync(run.out, { bigint: true, throwIfNoEntry: false }) === undefined ? [] : namesBelow(run.out)).toEqual(written)
  })
})

describe("what a run gives", () => {
  it("a file outside of the folder of the project below the output too, and not beside its source", () => {
    files.write("wide/n.ts", "export const n: number = 1\n")
    const { tsconfig } = project("wide/app", { noEmit: false, outDir: "own" }, { "a.ts": 'import { n } from "../n.js"\nexport const a = n\n' })
    const before = below(join(files.root, "wide"))
    for (const run of [{ for: "parser", tsconfig, out: join(files.root, "wide-parser"), keepsJsx: false }, { for: "node", tsconfig, out: join(files.root, "wide-node"), form: AS_COMMONJS }] as const) {
      said(run)
      expect(below(join(files.root, "wide"))).toEqual(before)
      for (const name of ["n.js", "app/a.js"]) expect(readFileSync(writtenTo(run.out, join(files.root, "wide", name)), "utf8"), name).toMatch(/\b[an] = /)
    }
  })
  it("the type errors under the options of the project", () => {
    const { tsconfig } = project("errors", { ...EVERY, noUnusedLocals: true, exactOptionalPropertyTypes: true }, { "a.ts": "const unused = 1\nexport const a: { b?: 1 } = { b: undefined }\n" })
    const { code, stdout } = said({ for: "errors", tsconfig })
    expect(code).not.toBe(0)
    expect([...stdout.matchAll(/error TS(\d+)/g)].map(([, number]) => number)).toEqual(["6133", "2375"])
  })
  // `String` under `strictNullChecks: false` would be `String` too; with the checks a union with `null` is `Object`.
  it("JavaScript that runs as the project's own does, the names of types that a decorator gets included", () => {
    const text = "const mark = (..._: unknown[]): void => {}\nexport class C {\n  @mark m(_s: string | null, _p: Promise<1>): void {}\n}\n"
    const { folder, tsconfig } = project("metadata", { emitDecoratorMetadata: true, experimentalDecorators: true }, { "a.ts": text })
    const textOf = (run: CompilerRun & { readonly out: string }): string => {
      expect(said(run).code).toBe(0)
        return readFileSync(writtenTo(run.out, join(folder, "a.js")), "utf8")
    }
    const { program } = compilerRun({ for: "version" })
    runCommand(program, ["-p", tsconfig, "--outDir", join(files.root, "metadata-own")])
    const own = readFileSync(join(files.root, "metadata-own/a.js"), "utf8")
    expect(own).toContain("design:paramtypes")
    expect(textOf({ for: "node", tsconfig, out: join(files.root, "metadata-node"), form: {} })).toBe(own)
  })
  it("JavaScript also where the types are wrong, and where the project writes none after an error", () => {
    const { folder, tsconfig } = project("wrong", { noEmitOnError: true, noEmit: true }, { "a.ts": 'export const a: number = "a"\n' })
    const out = join(files.root, "wrong-out")
    expect(said({ for: "node", tsconfig, out, form: AS_COMMONJS }).code).toBe(0)
    expect(readFileSync(writtenTo(out, join(folder, "a.js")), "utf8")).toContain('exports.a = "a"')
  })
})

it("the compiler of a project is the one in the nearest folder that has one", () => {
  const there = new Set(["/p/node_modules/.bin/tsc", "/node_modules/.bin/tsc"])
  expect(compilerOf(["/p/app", "/p", "/"], (path) => there.has(path))).toBe("/p/node_modules/.bin/tsc")
  expect(compilerOf(["/q"], (path) => there.has(path))).toBeUndefined()
  expect(compilerRun({ for: "version" }, "/p/node_modules/.bin/tsc")).toEqual({ program: "/p/node_modules/.bin/tsc", args: ["--version"] })
})
