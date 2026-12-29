import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"

import { extractProgram } from "../src/extract.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-387: the TSIR of a program is the same document in every checkout, its options and its content hash included. TypeScript
 * resolves most options that name a place to an absolute path. */

const directories: string[] = []
afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

const BASE = { strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true, module: "nodenext", moduleResolution: "nodenext", target: "es2022", types: [] }
const config = (options: object): string => programConfig({ compilerOptions: { ...BASE, ...options }, files: ["input.ts"] })

/** The options in the document of the project `p`, whose files are `files`, after the document was the same in two checkouts, one deeper than the other. */
async function optionsOf(files: Readonly<Record<string, string>>, through = (root: string): string => root) {
  const programs = []
  for (const place of ["a", "b/much/deeper"]) {
    const above = mkdtempSync(join(tmpdir(), "tsl-paths-base-"))
    directories.push(above)
    const root = join(above, place)
    for (const [file, text] of Object.entries({ "p/input.ts": "export const f = (n: number): number => n + 1\n", ...files })) {
      mkdirSync(dirname(join(root, file)), { recursive: true })
      writeFileSync(join(root, file), text)
    }
    const { program } = await extractProgram("p/tsconfig.json", { repoRoot: through(root) })
    expect(program.modules).toHaveLength(1)
    expect(JSON.stringify(program)).not.toContain(above)
    programs.push(program)
  }
  expect(programs[1]).toEqual(programs[0]) // the content hash too
  return programs[0]!.project.compilerOptions
}

describe("an option that names a place is written from the root of the checkout", () => {
  it.each<readonly [name: string, options: object, written: object]>([
    ["paths", { paths: { "#x": ["./input.ts"] } }, { pathsBasePath: "p" }],
    ["baseUrl", { baseUrl: "./src" }, { baseUrl: "p/src" }],
    ["rootDir, the root itself", { rootDir: ".." }, { rootDir: "." }],
    ["outDir", { outDir: "../out" }, { outDir: "out" }],
    ["outDir from ${configDir}", { outDir: "${configDir}/out" }, { outDir: "p/out" }],
    ["outDir outside the root", { outDir: "../../out" }, { outDir: "../out" }],
    ["declarationDir", { declaration: true, declarationDir: "./types" }, { declarationDir: "p/types" }],
    ["tsBuildInfoFile", { incremental: true, tsBuildInfoFile: "./info" }, { tsBuildInfoFile: "p/info" }],
    ["one that is no place of the program", { generateTrace: "./trace" }, { generateTrace: "p/trace" }],
  ])("%s", async (_, options, written) => {
    expect(await optionsOf({ "p/tsconfig.json": config(options) })).toMatchObject(written)
  })

  it("inherited by `extends`, from the folder of the file that says it", async () => {
    const files = { "base/tsconfig.json": JSON.stringify({ compilerOptions: { paths: { "#x": ["./x.ts"] }, outDir: "./out" } }), "p/tsconfig.json": programConfig({ extends: "../base/tsconfig.json", compilerOptions: BASE, files: ["input.ts"] }) }
    expect(await optionsOf(files)).toMatchObject({ pathsBasePath: "base", outDir: "base/out" })
  })

  it("under a root with a slash at its end, and under a link to it", async () => {
    const files = { "p/tsconfig.json": config({ paths: { "#x": ["./input.ts"] }, outDir: "../out" }) }
    const link = (root: string): string => {
      symlinkSync(root, `${root}-link`)
      return `${root}-link`
    }
    for (const through of [(root: string) => `${root}/`, link]) expect(await optionsOf(files, through)).toMatchObject({ pathsBasePath: "p", outDir: "out" })
  })

  it("not `mapRoot` and `sourceRoot`: TypeScript leaves them as they are written, and /src is a place of the reader of the map", async () => {
    const options = { sourceMap: true, mapRoot: "../maps", sourceRoot: "/src" }
    expect(await optionsOf({ "p/tsconfig.json": config(options) })).toMatchObject(options)
  })

  it("not a text that names no place", async () => {
    expect(await optionsOf({ "p/tsconfig.json": config({ jsxFactory: "h" }) })).toMatchObject({ jsxFactory: "h" })
  })

  it("in a project that is refused for a file outside the root", async () => {
    const root = mkdtempSync(join(tmpdir(), "tsl-paths-base-"))
    directories.push(root)
    mkdirSync(join(root, "p"))
    writeFileSync(join(root, "p/tsconfig.json"), programConfig({ compilerOptions: { ...BASE, paths: { "#x": ["../x.ts"] } }, files: ["../x.ts"] }))
    writeFileSync(join(root, "x.ts"), "export const x = 1\n")
    const { program } = await extractProgram("tsconfig.json", { repoRoot: join(root, "p") })
    expect(program.diagnostics.map(({ code }) => code)).toEqual(["TSL-E005"])
    expect(program.project.compilerOptions).toMatchObject({ pathsBasePath: "." })
  })
})
