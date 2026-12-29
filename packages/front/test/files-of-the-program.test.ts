import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterEach, describe, expect, it, vi } from "vitest"

import { runCommand } from "../../../tests/support/run-command.mjs"
import { extractProgram } from "../src/extract.ts"
import { withProject } from "../src/project.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-570 (ADR-EL-006): which files belong to the program is decided by their paths, with links and without, never by the order in which TypeScript loads them. */

const directories: string[] = []
afterEach(() => {
  vi.restoreAllMocks()
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

type Files = Readonly<Record<string, string>>

const config = (compilerOptions: object = {}, more: object = { include: ["app"] }): string => programConfig({
  compilerOptions: { target: "es2024", module: "nodenext", moduleResolution: "nodenext", strict: true, noEmit: true, types: [], allowImportingTsExtensions: true, ...compilerOptions },
  ...more,
})

/** The files, and each link with what it points to. */
function folderOf(files: Files, links: Files = {}): string {
  const root = mkdtempSync(join(tmpdir(), "tsl-files-"))
  directories.push(root)
  for (const [name, text] of Object.entries({ "package.json": '{"type":"module"}', "tsconfig.json": config(), ...files })) {
    mkdirSync(dirname(join(root, name)), { recursive: true })
    writeFileSync(join(root, name), text)
  }
  for (const [name, to] of Object.entries(links)) {
    mkdirSync(dirname(join(root, name)), { recursive: true })
    symlinkSync(to, join(root, name))
  }
  return root
}

/** The files of the program and the refusals of the project. */
const readOf = (repoRoot: string): { readonly files: ReadonlyArray<string>; readonly errors: ReadonlyArray<string> } =>
  withProject({ repoRoot, tsconfig: "tsconfig.json" }, ({ sourceFiles, errors }) => ({
    files: sourceFiles.map(({ fileName }) => fileName.slice(repoRoot.length + 1)),
    errors: errors.map(({ code, span, message }) => `${code} ${span.file} ${message}`),
  }))

/** The `x` of `app/a.ts` when Node runs it. */
const nodeSays = (root: string): string => {
  const script = `const { x } = await import(${JSON.stringify(pathToFileURL(join(root, "app/a.ts")).href)}); console.log(x)`
  return runCommand(process.execPath, ["--no-warnings", "--experimental-strip-types", "--input-type=module", "-e", script]).stdout.trim()
}

const manifest = (name: string, file: string): string => JSON.stringify({ name, type: "module", exports: file })
const PKG = { "node_modules/pkg": "../packages/pkg" }
/** `pkg` is a package of the workspace, linked, and writes what `read` gives. */
const WRITER: Files = {
  "state/s.ts": "export const S = { v: 1 }\nexport const read = (): number => S.v\n",
  "packages/pkg/package.json": manifest("pkg", "./index.ts"),
  "packages/pkg/index.ts": 'import { S } from "../../state/s.ts"\nexport const evil = (): void => { S.v = 2 }\n',
  "app/a.ts": 'import { evil } from "pkg"\nimport { read } from "../state/s.ts"\nevil()\nexport const x = read()\n',
}
const BY_PATH = { "app/b.ts": 'import "../packages/pkg/index.ts"\nexport {}\n' }

describe("the files of the program", () => {
  it("holds a linked package of the workspace: what it writes is seen", async () => {
    const root = folderOf(WRITER, PKG)
    expect(nodeSays(root)).toBe("2")
    const { outcomes } = await extractProgram(join(root, "tsconfig.json"), { repoRoot: root })
    expect(outcomes.find(({ decl }) => decl.endsWith("state/s.ts#read"))?.status).toBe("refused")
  })

  it.each([["by its name", WRITER], ["by its name and by a path", { ...WRITER, ...BY_PATH }]])("does not depend on what TypeScript says of a file reached %s", (_, files) => {
    const root = folderOf(files, PKG)
    const alone = readOf(root)
    expect([...alone.files].sort()).toEqual(Object.keys(files).filter((name) => name.endsWith(".ts")).sort())
    // The mark that changes from one opening to the next where many files are loaded side by side: here for each file on, then off.
    const methods = withProject({ repoRoot: root, tsconfig: "tsconfig.json" }, ({ program }) => Object.getPrototypeOf(program) as { getSourceFileMetadata(name: string): object | undefined })
    const { getSourceFileMetadata } = methods
    for (const isFromExternalLibrary of [true, false]) {
      const asked = vi.spyOn(methods, "getSourceFileMetadata").mockImplementation(function (this: unknown, name) {
        return { ...getSourceFileMetadata.call(this, name), isFromExternalLibrary }
      })
      expect(readOf(root)).toEqual(alone)
      expect(asked).toHaveBeenCalled()
      asked.mockRestore()
    }
  })

  it("leaves out the library of TypeScript wherever it lies", () => {
    const root = folderOf({ ...WRITER, ...BY_PATH }, PKG)
    const methods = withProject({ repoRoot: root, tsconfig: "tsconfig.json" }, ({ program }) => Object.getPrototypeOf(program) as { getSourceFileMetadata(name: string): object | undefined })
    const { getSourceFileMetadata } = methods
    vi.spyOn(methods, "getSourceFileMetadata").mockImplementation(function (this: unknown, name) {
      return { ...getSourceFileMetadata.call(this, name), isDefaultLibrary: name.endsWith("/state/s.ts") }
    })
    expect([...readOf(root).files].sort()).toEqual(["app/a.ts", "app/b.ts", "packages/pkg/index.ts"])
  })

  it("gives the same answer each time for a file reached by its name and by a path", async () => {
    const root = folderOf({ ...WRITER, ...BY_PATH }, PKG)
    const answers = new Set<string>()
    for (let run = 0; run < 10; run += 1) {
      const { program, outcomes } = await extractProgram(join(root, "tsconfig.json"), { repoRoot: root })
      answers.add(JSON.stringify([program, outcomes]))
    }
    expect(answers.size).toBe(1)
  })

  it("counts a type error in a linked package", () => {
    const { errors } = readOf(folderOf({ "packages/pkg/package.json": manifest("pkg", "./index.ts"), "packages/pkg/index.ts": 'export const n: number = "x"\n', "app/a.ts": 'export { n } from "pkg"\n' }, PKG))
    expect(errors).toEqual(["TSL-E001 packages/pkg/index.ts Ill-typed file: TS2322: Type 'string' is not assignable to type 'number'."])
  })

  it.each([["with // @ts-check is read", "// @ts-check\n", 0], ["without it is refused", "", 1]])("a JavaScript file of a linked package %s", (_, first, count) => {
    const { files, errors } = readOf(folderOf(
      { "tsconfig.json": config({ allowJs: true }), "packages/pkg/package.json": manifest("pkg", "./index.js"), "packages/pkg/index.js": `${first}export const n = 1\n`, "app/a.ts": 'export { n } from "pkg"\n' },
      PKG,
    ))
    expect(files).toEqual(["packages/pkg/index.js", "app/a.ts"])
    expect(errors.filter((error) => error.startsWith("TSL-E007 "))).toHaveLength(count)
  })

  it("leaves out an installed package, reached by its name or by a path", () => {
    const installed = { "node_modules/pkg/package.json": manifest("pkg", "./index.ts"), "node_modules/pkg/index.ts": "export const n = 1\n" }
    expect(readOf(folderOf({ ...installed, "app/a.ts": 'export { n } from "pkg"\n' })).files).toEqual(["app/a.ts"])
    expect(readOf(folderOf({ ...installed, "app/a.ts": 'export { n } from "../node_modules/pkg/index.ts"\n' })).files).toEqual(["app/a.ts"])
  })

  it("holds a linked package that is reached through its link by a path", () => {
    const root = folderOf({ "packages/pkg/index.ts": "export const n = 1\n", "app/a.ts": 'export { n } from "../node_modules/pkg/index.ts"\n' }, PKG)
    expect(readOf(root).files).toEqual(["node_modules/pkg/index.ts", "app/a.ts"])
  })

  it("holds what a link of the project shows of an installed package: what it writes is seen", async () => {
    const root = folderOf({
      ...WRITER,
      "tsconfig.json": config({ allowJs: true, checkJs: true }, { files: ["app/a.ts"] }),
      "node_modules/pkg/package.json": manifest("pkg", "./index.js"),
      "node_modules/pkg/index.js": 'import { S } from "../../state/s.ts"\nexport const evil = () => { S.v = 2 }\n',
      "app/a.ts": 'import { evil } from "./vendor/index.js"\nimport { read } from "../state/s.ts"\nevil()\nexport const x = read()\n',
    }, { "app/vendor": "../node_modules/pkg" })
    expect(nodeSays(root)).toBe("2")
    expect([...readOf(root).files].sort()).toEqual(["app/a.ts", "app/vendor/index.js", "state/s.ts"])
    const { outcomes } = await extractProgram(join(root, "tsconfig.json"), { repoRoot: root })
    expect(outcomes.find(({ decl }) => decl.endsWith("state/s.ts#read"))?.status).toBe("refused")
  })

  it("holds one file that a link of the project shows of an installed package, with its errors", () => {
    const { files, errors } = readOf(folderOf({
      ...WRITER, "tsconfig.json": config({}, { files: ["app/a.ts"] }),
      "node_modules/pkg/index.ts": 'import { S } from "../../state/s.ts"\nexport const evil = (): void => { S.v = 2 }\n',
      "app/a.ts": 'export { evil } from "./e.ts"\n',
    }, { "app/e.ts": "../node_modules/pkg/index.ts" }))
    expect(files).toEqual(["app/e.ts", "app/a.ts"])
    // The checker looks beside the link, and Node beside the file.
    expect(errors.map((error) => error.split(" ").slice(0, 2).join(" "))).toEqual(["TSL-E010 app/e.ts", "TSL-E001 app/e.ts"])
  })

  it("leaves out a package that is linked to a store", () => {
    const store = "node_modules/.pnpm/pkg@1.0.0/node_modules/pkg"
    const root = folderOf({ [`${store}/package.json`]: manifest("pkg", "./index.ts"), [`${store}/index.ts`]: "export const n = 1\n", "app/a.ts": 'export { n } from "pkg"\n' }, { "node_modules/pkg": ".pnpm/pkg@1.0.0/node_modules/pkg" })
    expect(readOf(root).files).toEqual(["app/a.ts"])
  })

  it("holds a file of node_modules that the tsconfig names", () => {
    const root = folderOf({ "tsconfig.json": config({}, { files: ["node_modules/pkg/index.ts"] }), "node_modules/pkg/index.ts": 'export { n } from "./n.ts"\n', "node_modules/pkg/n.ts": "export const n = 1\n" })
    expect(readOf(root).files).toEqual(["node_modules/pkg/index.ts"])
  })

  it("counts the folders below the root only: a project that lies in node_modules itself is read whole", () => {
    const at = "node_modules/own"
    const root = folderOf({ [`${at}/package.json`]: '{"type":"module"}', [`${at}/tsconfig.json`]: config({}, { files: ["a.ts"] }), [`${at}/a.ts`]: 'export { n } from "./n.ts"\n', [`${at}/n.ts`]: "export const n = 1\n" })
    expect(readOf(join(root, at)).files).toEqual(["n.ts", "a.ts"])
  })

  it("nor the folders of the root when that is a link in node_modules", () => {
    const root = folderOf(
      { "real/package.json": '{"type":"module"}', "real/tsconfig.json": config({}, { files: ["a.ts"] }), "real/a.ts": 'export { n } from "./vendor/n.ts"\n', "real/node_modules/pkg/n.ts": "export const n = 1\n" },
      { "real/vendor": "node_modules/pkg", "node_modules/own": "../real" },
    )
    expect(readOf(join(root, "node_modules/own")).files).toEqual(["vendor/n.ts", "a.ts"])
  })

  it("says so when the root is itself a link and a package is linked in it: TypeScript gives that one its real path", () => {
    const at = "node_modules/own"
    const files = Object.fromEntries(Object.entries({ ...WRITER, "package.json": '{"type":"module"}', "tsconfig.json": config() }).map(([name, text]) => [`${at}/${name}`, text]))
    const root = folderOf(files, { [`${at}/node_modules/pkg`]: "../packages/pkg", link: at })
    expect(readOf(join(root, "link")).errors.map((error) => error.split(" ")[0])).toEqual(["TSL-E005", "TSL-E009"])
  })

  it.each([["by its name", "lib"], ["by a path", "../../lib/index.js"]])("a declaration file outside the root, reached %s, is a package's", async (_, text) => {
    const root = folderOf({
      "one/package.json": '{"type":"module"}', "one/tsconfig.json": config(),
      "lib/package.json": JSON.stringify({ name: "lib", type: "module", types: "./index.d.ts", exports: "./index.js" }),
      "lib/index.js": "export const g = (n) => n\n", "lib/index.d.ts": "export declare const g: (n: number) => number\nexport interface P { readonly a: number }\n",
      "one/app/a.ts": `import { g, type P } from "${text}"\nexport const f = (p: P): number => p.a\nexport const h = (n: number): number => g(n)\n`,
    }, { "one/node_modules/lib": "../../lib" })
    expect(readOf(join(root, "one"))).toEqual({ files: ["app/a.ts"], errors: [] })
    const { outcomes } = await extractProgram(join(root, "one", "tsconfig.json"), { repoRoot: join(root, "one") })
    expect(outcomes.map(({ decl, status }) => [decl.split("#")[1], status])).toEqual([["f", "extracted"], ["h", "refused"]])
  })

  it("refuses the source of a linked package outside the root", () => {
    const root = folderOf({ "one/package.json": '{"type":"module"}', "one/tsconfig.json": config(), "lib/package.json": manifest("lib", "./index.ts"), "lib/index.ts": "export const n = 1\n", "one/app/a.ts": 'export { n } from "lib"\n' }, { "one/node_modules/lib": "../../lib" })
    const { errors } = readOf(join(root, "one"))
    expect(errors).toHaveLength(1)
    expect(errors[0]).toContain("TSL-E005 tsconfig.json Project source outside the repository root: lib/index.ts (imported by the project)")
  })
})
