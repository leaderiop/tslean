import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { afterEach, describe, expect, it } from "vitest"

import { ProjectErrors, extractTypeValid } from "../src/extract.ts"
import { withProject, type ProjectError } from "../src/project.ts"
import { programConfig } from "./support/program-config.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/**
 * T-P6-37 (ADR-EL-006): a project source under `@ts-nocheck` is not type-checked, even under `strict` and `checkJs`,
 * so its types are not evidence. The loader refuses the project with TSL-E008, located at the pragma comment of each
 * such file. The pragma is read the way the checker reads it: a `//` comment among the file's leading comments, the
 * last of `@ts-check`/`@ts-nocheck` winning. The agreement table below pins that reading against the checker itself:
 * every variant carries a type error, and the checker reports it exactly when the loader does not refuse the file.
 */

const tempDirectories: Array<string> = []

afterEach(() => {
  for (const directory of tempDirectories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

/** One body per extension, each with an error-category diagnostic the checker reports when it checks the file. */
const ILL_TYPED = {
  ts: 'export const value: number = "not a number"\n',
  js: "export const value = (1).missing\n",
} as const

type Extension = keyof typeof ILL_TYPED

const CHECKED_OPTIONS = { strict: true, noEmit: true, types: [], allowJs: true, checkJs: true }

function temporaryProject(
  files: Readonly<Record<string, string>>,
  compilerOptions: Readonly<Record<string, unknown>> = CHECKED_OPTIONS,
): { readonly repoRoot: string; readonly tsconfig: string } {
  const repoRoot = mkdtempSync("/tmp/tsl-nocheck-")
  tempDirectories.push(repoRoot)
  mkdirSync(`${repoRoot}/src`)
  for (const [name, text] of Object.entries(files)) writeFileSync(`${repoRoot}/src/${name}`, text, "utf8")
  const tsconfig = `${repoRoot}/tsconfig.json`
  writeFileSync(tsconfig, `${programConfig({ compilerOptions, files: Object.keys(files).map((name) => `src/${name}`) })}\n`, "utf8")
  return { repoRoot, tsconfig }
}

function errorsOf(files: Readonly<Record<string, string>>): ReadonlyArray<ProjectError> {
  return withProject(temporaryProject(files), ({ errors }) => errors)
}

function codesOf(errors: ReadonlyArray<ProjectError>): ReadonlyArray<string> {
  return errors.map(({ code, typescriptCode }) => (typescriptCode === undefined ? code : `${code} TS${typescriptCode}`))
}

const message = (file: string): string =>
  `Source file is not type-checked: ${file} carries a @ts-nocheck comment, so the checker reports no error in it and its types are not evidence.`

const HINT = "Remove the @ts-nocheck comment and fix what the checker reports, or leave the file out of the project."

describe("a project source under @ts-nocheck is refused (TSL-E008)", () => {
  it.each(["ts", "js"] as const)("refuses a .%s file under // @ts-nocheck, located at the pragma, and names the file", (extension) => {
    const file = `src/input.${extension}`
    const errors = errorsOf({ [`input.${extension}`]: `// @ts-nocheck\n${ILL_TYPED[extension]}` })

    // The checker skipped the file: its type error is not reported, so TSL-E008 is the only thing standing between it
    // and extraction.
    expect(errors).toEqual([
      {
        code: "TSL-E008",
        category: "error",
        message: message(file),
        span: { file, start: 0, end: 14, line: 1, column: 1 },
        hint: HINT,
      },
    ])
  })

  it.each(["ts", "js"] as const)("the type-valid door never extracts a declaration of a .%s file under @ts-nocheck", async (extension) => {
    const { repoRoot, tsconfig } = temporaryProject({ [`input.${extension}`]: `// @ts-nocheck\n${ILL_TYPED[extension]}` })
    let refusal: unknown
    try {
      await extractTypeValid(tsconfig, { repoRoot })
    } catch (error) {
      refusal = error
    }
    expect(refusal).toBeInstanceOf(ProjectErrors)
    expect((refusal as ProjectErrors).errors.map((e) => `${e.code} ${e.span.file}:${e.span.line}`)).toEqual([`TSL-E008 src/input.${extension}:1`])
  })

  it.each(["ts", "js"] as const)("a .%s file under // @ts-check, or with no pragma, behaves as before: its type error is TSL-E001", (extension) => {
    const typescriptCode = extension === "ts" ? 2322 : 2339
    expect(codesOf(errorsOf({ [`input.${extension}`]: `// @ts-check\n${ILL_TYPED[extension]}` }))).toEqual([`TSL-E001 TS${typescriptCode}`])
    expect(codesOf(errorsOf({ [`input.${extension}`]: ILL_TYPED[extension] }))).toEqual([`TSL-E001 TS${typescriptCode}`])
  })

  it("admits a well-typed file under // @ts-check and a well-typed file with no pragma", () => {
    expect(errorsOf({ "a.ts": "// @ts-check\nexport const a = 1\n", "b.ts": "export const b = 2\n" })).toEqual([])
  })

  it("refuses each file under @ts-nocheck on its own, in program order, and only those", () => {
    const errors = errorsOf({
      "a.ts": "// @ts-nocheck\nexport const a = 1\n",
      "b.ts": "export const b = 2\n",
      "c.js": "/* licence */\n// @ts-nocheck: generated\nexport const c = 3\n",
    })
    expect(errors.map(({ code, span }) => `${code} ${span.file}:${span.line}:${span.column}-${span.end}`)).toEqual([
      "TSL-E008 src/a.ts:1:1-14",
      "TSL-E008 src/c.js:2:1-39",
    ])
  })

  it("a declaration file under @ts-nocheck is out of scope: it declares, and is not refused", () => {
    const errors = errorsOf({
      "ambient.d.ts": "// @ts-nocheck\ndeclare const ambient: number\n",
      "input.ts": "export const value: number = ambient\n",
    })
    expect(errors).toEqual([])
  })

  it("a file outside the repository root under @ts-nocheck is TSL-E005's, not TSL-E008's", () => {
    const parent = mkdtempSync("/tmp/tsl-nocheck-outside-")
    tempDirectories.push(parent)
    const repoRoot = `${parent}/root`
    mkdirSync(`${repoRoot}/src`, { recursive: true })
    writeFileSync(`${parent}/outside.ts`, "// @ts-nocheck\nexport const outside = 1\n", "utf8")
    writeFileSync(`${repoRoot}/src/input.ts`, "export const value = 1\n", "utf8")
    const tsconfig = `${repoRoot}/tsconfig.json`
    writeFileSync(tsconfig, programConfig({ compilerOptions: { strict: true, noEmit: true, types: [] }, files: ["../outside.ts", "src/input.ts"] }), "utf8")
    const errors = withProject({ repoRoot, tsconfig }, ({ errors }) => errors)
    expect(codesOf(errors)).toEqual(["TSL-E005"])
  })

  it("reports TSL-E008 after the configuration refusals and before the checker's errors", () => {
    const errors = errorsOf({ "a.ts": 'export const a: number = "x"\n', "b.ts": "// @ts-nocheck\nexport const b = 1\n" })
    expect(codesOf(errors)).toEqual(["TSL-E008", "TSL-E001 TS2322"])
  })

  it("reports TSL-E008 after TSL-E002 and TSL-E007, each on its own, and before the checker's errors", () => {
    const files = { "a.ts": 'export const a: number = "x"\n', "b.ts": "// @ts-nocheck\nexport const b = 1\n", "c.js": "export const c = 1\n" }
    const errors = withProject(
      temporaryProject(files, { strict: true, noImplicitAny: false, allowJs: true, noEmit: true, types: [] }),
      ({ errors }) => errors,
    )
    expect(codesOf(errors)).toEqual(["TSL-E002", "TSL-E007", "TSL-E008", "TSL-E001 TS2322"])
  })

  it("reports TSL-E008 after TSL-E005", () => {
    const parent = mkdtempSync("/tmp/tsl-nocheck-outside-")
    tempDirectories.push(parent)
    const repoRoot = `${parent}/root`
    mkdirSync(`${repoRoot}/src`, { recursive: true })
    writeFileSync(`${parent}/outside.ts`, "export const outside = 1\n", "utf8")
    writeFileSync(`${repoRoot}/src/input.ts`, "// @ts-nocheck\nexport const value = 1\n", "utf8")
    const tsconfig = `${repoRoot}/tsconfig.json`
    writeFileSync(tsconfig, programConfig({ compilerOptions: { strict: true, noEmit: true, types: [] }, files: ["../outside.ts", "src/input.ts"] }), "utf8")
    const errors = withProject({ repoRoot, tsconfig }, ({ errors }) => errors)
    expect(errors.map(({ code, span }) => `${code} ${span.file}`)).toEqual(["TSL-E005 tsconfig.json", "TSL-E008 src/input.ts"])
  })
})

/**
 * Agreement with the checker: `skipped` is whether the checker leaves the file unchecked (no TSL-E001 for its type
 * error), and the loader refuses the file exactly then. A placement TypeScript ignores is not refused. The TypeScript 7
 * checker ends the pragma name at the first character that is not an ASCII letter or `-`, and allows only spaces and
 * tabs between `//` and `@` (T-P6-37 review F1); the rows marked "name boundary" and "blank before @" pin both edges,
 * so a pattern that is too wide or too narrow fails.
 */
const PLACEMENTS: ReadonlyArray<readonly [string, string, boolean]> = [
  ["// @ts-nocheck", "// @ts-nocheck\n", true],
  ["//@ts-nocheck (no space)", "//@ts-nocheck\n", true],
  ["/// @ts-nocheck (triple slash)", "/// @ts-nocheck\n", true],
  ["// @TS-NOCHECK (case)", "// @TS-NOCHECK\n", true],
  ["// @ts-nocheck: reason", "// @ts-nocheck: generated\n", true],
  ["// @ts-nocheck with trailing words", "// @ts-nocheck legacy file\n", true],
  ["//<tab>@ts-nocheck", "//\t@ts-nocheck\n", true],
  ["indented", "   // @ts-nocheck\n", true],
  ["after a line comment and a blank line", "// header\n\n// @ts-nocheck\n", true],
  ["after a block comment", "/* licence */\n// @ts-nocheck\n", true],
  ["after a shebang", "#!/usr/bin/env node\n// @ts-nocheck\n", true],
  ["after a byte-order mark", "﻿// @ts-nocheck\n", true],
  ["@ts-check then @ts-nocheck (the last wins)", "// @ts-check\n// @ts-nocheck\n", true],
  ["@ts-nocheck then @ts-check (the last wins)", "// @ts-nocheck\n// @ts-check\n", false],
  ["in a block comment", "/* @ts-nocheck */\n", false],
  ["in a JSDoc comment", "/**\n * @ts-nocheck\n */\n", false],
  ["a longer pragma name", "// @ts-nocheckx\n", false],
  ["name boundary: a hyphenated longer name", "// @ts-nocheck-foo\n", false],
  ["name boundary: a trailing hyphen is part of the name", "// @ts-nocheck-\n", false],
  ["name boundary: followed by .", "// @ts-nocheck.\n", true],
  ["name boundary: followed by ;", "// @ts-nocheck;\n", true],
  ["name boundary: followed by =1", "// @ts-nocheck=1\n", true],
  ["name boundary: followed by (x)", "// @ts-nocheck(x)\n", true],
  ["name boundary: followed by a digit", "// @ts-nocheck1\n", true],
  ["name boundary: followed by _", "// @ts-nocheck_\n", true],
  ["name boundary: followed by é", "// @ts-nocheck\u00e9\n", true],
  ["name boundary: @ts-nocheck then @ts-check1 (still ts-check)", "// @ts-nocheck\n// @ts-check1\n", false],
  ["blank before @: a vertical tab", "//\v@ts-nocheck\n", false],
  ["blank before @: a no-break space", "//\u00a0@ts-nocheck\n", false],
  ["four slashes", "////@ts-nocheck\n", false],
  ["not the first word of the comment", "// see @ts-nocheck\n", false],
  ["after the first statement", "export {}\n// @ts-nocheck\n", false],
  ["no pragma", "", false],
]

describe("the pragma is read where the checker reads it", () => {
  it.each(PLACEMENTS.flatMap(([label, prefix, skipped]) => (["ts", "js"] as const).map((extension) => [`${label} (.${extension})`, prefix, skipped, extension] as const)))(
    "%s",
    (_label, prefix, skipped, extension: Extension) => {
      const file = `input.${extension}`
      const codes = errorsOf({ [file]: `${prefix}${ILL_TYPED[extension]}` }).filter(({ span }) => span.file === `src/${file}`).map(({ code }) => code)
      const checkerReported = codes.includes("TSL-E001")
      const refused = codes.includes("TSL-E008")
      expect({ checkerReported, refused }).toEqual({ checkerReported: !skipped, refused: skipped })
    },
  )
})
