import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"

import { outputOf } from "../../../tests/support/run-command.mjs"
import { OPTION_CLASSES, optionProblems } from "../src/compiler-options.ts"
import { extractProgram } from "../src/extract.ts"
import { STRICT_FAMILY_FLAGS, withProject } from "../src/project.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-542 (ADR-EL-006): every compiler option has a class, and the class is shown by a program. */

const directories: string[] = []
afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

type Files = Readonly<Record<string, string>>
type Options = Readonly<Record<string, unknown>>

function projectOf(files: Files, options: Options) {
  const repoRoot = mkdtempSync(join(tmpdir(), "tsl-option-"))
  directories.push(repoRoot)
  const compilerOptions = { target: "esnext", module: "nodenext", strict: true, noEmit: true, types: [], ...options }
  for (const [name, text] of Object.entries({ "package.json": '{ "type": "module" }', "tsconfig.json": programConfig({ compilerOptions, include: ["*.ts", "*.tsx", "*.cts"] }), ...files })) {
    mkdirSync(dirname(join(repoRoot, name)), { recursive: true })
    writeFileSync(join(repoRoot, name), text)
  }
  return { repoRoot, tsconfig: "tsconfig.json" }
}

/** The errors of the project, or what became of `f` of a.ts. */
async function outcomeOf(files: Files, options: Options): Promise<string> {
  const project = projectOf(files, options)
  const errors = withProject(project, ({ errors }) => errors.map(({ code, typescriptCode, message }) => (typescriptCode === undefined ? `${code} ${/: (\w+)/.exec(message)?.[1]}` : `TS${typescriptCode}`)))
  if (errors.length > 0) return [...new Set(errors)].join(" ")
  const { outcomes } = await extractProgram(project.tsconfig, { repoRoot: project.repoRoot })
  const f = outcomes.find(({ decl }) => /^v:a\.tsx?#f$/.test(decl as string))
  return f === undefined ? "no f" : [f.status, ...f.codes].join(" ")
}

describe("the table holds every option of the pinned TypeScript and no other", () => {
  const typescript = dirname(createRequire(import.meta.url).resolve("typescript/package.json"))
  const declared = [...readFileSync(join(typescript, "dist/api/compilerOptions.d.ts"), "utf8").matchAll(/^ {4}(\w+)\?: /gm)].map((m) => m[1]!)
  const listed = [...outputOf(process.execPath, [join(typescript, "bin/tsc"), "--all", "--pretty", "false"]).matchAll(/^\s*--(\w+)/gm)].map((m) => m[1]!)
  // Not options: the loader finds them among the options because TypeScript puts them there.
  const own = ["configFilePath", "pathsBasePath"]

  it("reads both lists of TypeScript", () => {
    expect(declared).toContain("noCheck")
    expect(declared).toContain("allowNonTsExtensions")
    expect(listed).toContain("noCheck")
    expect(listed).toContain("esModuleInterop")
  })

  it("has a class for each option, and none for what is no option (an update of TypeScript: look at the new option first)", () => {
    expect([...OPTION_CLASSES.keys()].sort()).toEqual([...new Set([...declared, ...listed, ...own])].sort())
  })

  it("requires what `strict` turns on", () => {
    expect(STRICT_FAMILY_FLAGS.map((flag) => OPTION_CLASSES.get(flag)?.class)).toEqual(STRICT_FAMILY_FLAGS.map(() => "required"))
  })

  it("names places that exist", () => {
    const places = [...OPTION_CLASSES.values()].flatMap((entry) => ("where" in entry ? [...entry.where.matchAll(/`(\w+)` in ([\w/]+\.ts)/g)] : []))
    expect(places.length).toBeGreaterThan(4)
    for (const [, name, file] of places) {
      const path = join(import.meta.dirname, "../src", file!)
      expect(new RegExp(`\\bfunction ${name}\\b`).test(readFileSync(path, "utf8")), `${name} in ${file}`).toBe(true)
    }
  })
})

describe("optionProblems", () => {
  it("names an option without a class, whatever its value, and in the order of the names", () => {
    expect(optionProblems({ zNew: false, noLib: true, aNew: "x", strict: true, gone: undefined })).toEqual([
      { message: "Unknown compiler option: ts-lean does not know what aNew does to the types and values of a program.", hint: 'Remove "aNew" from tsconfig.json, and from what it extends.' },
      {
        message: "Required compiler option disabled: noLib is on, so the checker reads other declarations of the standard library than TypeScript's, and what it says of a text or a list may not be what JavaScript does.",
        hint: 'Remove "noLib": true from tsconfig.json, and from what it extends, and fix what the checker reports.',
      },
      { message: "Unknown compiler option: ts-lean does not know what zNew does to the types and values of a program.", hint: 'Remove "zNew" from tsconfig.json, and from what it extends.' },
    ])
  })

  it("says that an option is off where that is what it refuses", () => {
    expect(optionProblems({ noUncheckedSideEffectImports: false })).toEqual([{
      message: "Required compiler option disabled: noUncheckedSideEffectImports is off, so the checker does not report an imported file that it did not find or read, and what that file writes is not seen.",
      hint: 'Remove "noUncheckedSideEffectImports": false from tsconfig.json, and from what it extends, and fix what the checker reports.',
    }])
  })

  it("admits a refused option that is off, and leaves a removed one to TypeScript", () => {
    expect(optionProblems({ noCheck: false, noLib: false, libReplacement: false, noResolve: false, preserveSymlinks: false, noUncheckedSideEffectImports: true, baseUrl: "x", downlevelIteration: true })).toEqual([])
  })
})

/** The declarations that TypeScript asks of a standard library, with `string` as given: `s[0]` is what it says. */
const library = (text: string) =>
  `interface Array<T> { length: number; [n: number]: T }\n${["Boolean", "CallableFunction", "Function", "IArguments", "NewableFunction", "Number", "Object", "RegExp"].map((name) => `interface ${name} {}\n`).join("")}interface String { ${text} }\n`
const WRONG = library("readonly [n: number]: number")
const FIRST = { "a.ts": "export const f = (s: string): number => s[0]!\n" }
const REPLACED = { "node_modules/@typescript/lib-es5/package.json": '{ "name": "@typescript/lib-es5", "version": "1.0.0", "types": "index.d.ts" }', "node_modules/@typescript/lib-es5/index.d.ts": WRONG }
const FIELDS = "export class A { readonly y: number = this.x; constructor(readonly x: number) {} }\nexport const f = (): number => new A(3).y\n"
const JSX = "const h = (t: string): string => t\ndeclare global { namespace JSX { interface IntrinsicElements { b: {} } type Element = string } }\nexport const f = (): string => <b />\n"
const GONE = { "a.ts": 'import "./gone.js"\nexport const f = (): number => 1\n' }
const IMPORTED = { "v.ts": "export const v: number = 2\n", "a.ts": 'import { v } from "./v.js"\nexport const f = (): number => v\n' }
const PRESENT = { "a.ts": "export const f = (xs: readonly number[]): number => xs[9]\n" }
const OPTIONAL = { "a.ts": "export const f = (): { readonly o?: number } => ({ o: undefined })\n" }

describe("a program shows the class", () => {
  it.each<[string, Files, Options, string]>([
    // refused
    ["a library of the project's own", { ...FIRST, "own.d.ts": WRONG }, { noLib: true }, "TSL-E002 noLib"],
    ["a library of a package", { ...FIRST, ...REPLACED }, { libReplacement: true, lib: ["es5"] }, "TSL-E002 libReplacement"],
    ["the same package, not asked for", { ...FIRST, ...REPLACED }, { libReplacement: false, lib: ["es5"] }, "TS2322"],
    ["an import that is not followed", IMPORTED, { noResolve: true }, "TSL-E002 noResolve"],
    ["an import that is not found, not reported", GONE, { noUncheckedSideEffectImports: false }, "TSL-E002 noUncheckedSideEffectImports"],
    ["an import that is not found", GONE, {}, "TS2882"],
    ["links kept as files of their own", { "a.ts": "export const f = (): number => 1\n" }, { preserveSymlinks: true }, "TSL-E002 preserveSymlinks"],
    ["a removed option", { "a.ts": "export const f = (): number => 1\n" }, { baseUrl: "." }, "TS5102"],
    ["an option that can no longer be off", { "a.ts": "export const f = (): number => 1\n" }, { esModuleInterop: false }, "TS5108"],
    // neutral
    ["a missing type in a declaration file", { "t.d.ts": "export interface P { readonly n: readonly Missing[] }\n", "a.ts": 'import type { P } from "./t.d.ts"\nexport const f = (p: P): readonly number[] => p.n\n' }, { skipLibCheck: true }, "refused TSL-E100"],
    ["a wrong use of a declaration file's error", { "t.d.ts": "export interface A { readonly k: string }\nexport interface B extends A { readonly k: number }\n", "a.ts": 'import type { A, B } from "./t.d.ts"\nexport const f = (b: B): string => { const a: A = b; return a.k }\n' }, { skipLibCheck: true }, "TS2322"],
    ["code that nothing reaches", { "a.ts": "export const f = (n: number): number => { return n\n n = 7\n return n }\n" }, { allowUnreachableCode: true }, "extracted"],
    // modelled: the types
    ["an element that may be missing, unnamed", PRESENT, {}, "refused TSL-E246"],
    ["an element that may be missing, named", PRESENT, { noUncheckedIndexedAccess: true }, "TS2322"],
    ["an optional key that holds undefined", OPTIONAL, {}, "extracted"],
    ["an optional key that may not hold undefined", OPTIONAL, { exactOptionalPropertyTypes: true }, "TS2375"],
    ["a library without what is used", { "a.ts": "export const f = (xs: readonly number[]): boolean => xs.includes(1)\n" }, { lib: ["es5"] }, "TS2339"],
    // modelled: the files
    ["the file that paths names", { "b/v.ts": "export const v: number = 2\n", "a.ts": 'import { v } from "lib"\nexport const f = (): number => v\n' }, { paths: { lib: ["./b/v.ts"] } }, "extracted"],
    ["a global of typeRoots", { "tt/g/index.d.ts": "declare const G: { readonly v: number }\n", "a.ts": "export const f = (): number => G.v\n" }, { typeRoots: ["./tt"], types: ["g"] }, "refused TSL-E213"],
    ["a JSON file", { "j.json": '{ "n": 7 }', "a.ts": 'import j from "./j.json" with { type: "json" }\nexport const f = (): number => j.n\n' }, { resolveJsonModule: true }, "refused TSL-E213"],
    // modelled: what the compiler makes of the source
    ["fields that read a parameter property, set", { "a.ts": FIELDS }, { target: "es2021" }, "refused TSL-E205"],
    ["fields that read a parameter property, defined", { "a.ts": FIELDS }, { target: "es2022" }, "TS2729"],
    ["a decorator of the old kind", { "a.ts": "const d = (t: object, k: string): void => {}\nexport class A { @d readonly y: number = 1 }\nexport const f = (): number => new A().y\n" }, { experimentalDecorators: true }, "refused TSL-E205"],
    ["a JSX expression", { "a.tsx": JSX }, { jsx: "react", jsxFactory: "h" }, "refused TSL-E214"],
    ["a write of a module that starts", writer('import { type T } from "./w.js"'), { verbatimModuleSyntax: true }, "refused TSL-E217"],
    ["a write of a module that does not start", writer('import { T } from "./w.js"'), {}, "refused TSL-E217"],
  ])("%s", async (_title, files, options, outcome) => {
    expect(await outcomeOf(files, options)).toBe(outcome)
  })
})

function writer(importT: string): Files {
  return {
    "s.ts": "export const S: { v: number } = { v: 1 }\nexport const f = (): number => S.v\n",
    "w.ts": 'import { S } from "./s.js"\nexport interface T { readonly n: number }\nS.v = 2\n',
    "a.ts": `${importT}\nimport { f as read } from "./s.js"\nexport const f = (t: T): number => read() + t.n\n`,
  }
}
