import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"

import { extractProgram } from "../src/extract.ts"
import { ProjectRefusal, withProject } from "../src/project.ts"
import { compareWithOwn, type ReferencedProject } from "../src/project-references.ts"
import type { OpenedProject } from "../src/tsapi.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-545 (ADR-EL-006): the checker reports nothing in the sources of a referenced project, so a project with references is
 * opened without them, and the program that is checked is the one that is extracted. */

const directories: string[] = []
afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

type Files = Readonly<Record<string, string>>
interface Config {
  readonly options?: object
  readonly [key: string]: unknown
}

const OPTIONS = { target: "esnext", module: "nodenext", strict: true, types: [], allowImportingTsExtensions: true }
const outer = ({ options, ...rest }: Config = {}): string =>
  programConfig({ compilerOptions: { ...OPTIONS, noEmit: true, ...options }, files: ["a.ts"], references: [{ path: "./sub" }], ...rest })
const inner = ({ options, ...rest }: Config = {}): string =>
  programConfig({ compilerOptions: { ...OPTIONS, composite: true, emitDeclarationOnly: true, outDir: "out", ...options }, include: ["*.ts"], ...rest })

const USES_N = 'import { n } from "./sub/b.ts"\nexport const f = (): number => n\n'
const RIGHT = "export const n: number = 1\n"
const WRONG = 'export const n: number = "x" as string\n'

function projectOf(files: Files, links: Files = {}): string {
  const root = mkdtempSync(join(tmpdir(), "tsl-references-"))
  directories.push(root)
  const all = { "package.json": '{ "type": "module", "name": "me" }', "tsconfig.json": outer(), "sub/tsconfig.json": inner(), "a.ts": USES_N, "sub/b.ts": RIGHT, ...files }
  for (const [name, text] of Object.entries(all)) {
    mkdirSync(dirname(join(root, name)), { recursive: true })
    writeFileSync(join(root, name), text)
  }
  for (const [name, target] of Object.entries(links)) {
    mkdirSync(dirname(join(root, name)), { recursive: true })
    symlinkSync(target, join(root, name))
  }
  return root
}

interface Outcome {
  readonly errors: ReadonlyArray<string>
  readonly messages: ReadonlyArray<string>
  readonly hints: ReadonlyArray<string>
  /** The files of the project, without those of the library. */
  readonly files: ReadonlyArray<string>
}

function open(repoRoot: string, tsconfig = "tsconfig.json"): Outcome {
  try {
    return withProject({ repoRoot, tsconfig }, ({ errors, sourceFiles }) => ({
      errors: errors.map(({ code, typescriptCode, span }) => `${typescriptCode === undefined ? code : `TS${typescriptCode}`} ${span.file}:${span.line}`),
      messages: errors.map(({ message }) => message),
      hints: errors.map(({ hint }) => hint ?? ""),
      files: sourceFiles.map(({ fileName }) => fileName.slice(repoRoot.length + 1)).sort(),
    }))
  } catch (error) {
    if (!(error instanceof ProjectRefusal)) throw error
    const { code, span, message, hint } = error.refusal
    return { errors: [`${code} ${span.file}:${span.line}`], messages: [message], hints: [hint ?? ""], files: [] }
  }
}

const errorsOf = (files: Files, links?: Files): ReadonlyArray<string> => open(projectOf(files, links)).errors

async function extracted(root: string): Promise<ReadonlyArray<string>> {
  const { outcomes } = await extractProgram("tsconfig.json", { repoRoot: root })
  return outcomes.filter(({ status }) => status === "extracted").map(({ decl }) => decl as string).sort()
}

describe("a wrong type in the source of a referenced project refuses the project", () => {
  it.each<[string, Files, string]>([
    ["with the strict family on", { "sub/b.ts": WRONG }, "TS2322 sub/b.ts:1"],
    ["under noCheck", { "sub/b.ts": WRONG, "sub/tsconfig.json": inner({ options: { noCheck: true } }) }, "TS2322 sub/b.ts:1"],
    [
      "without strict",
      { "sub/b.ts": "const g = (s: string | null): number => s.length\nexport const n: number = g(null)\n", "sub/tsconfig.json": inner({ options: { strict: false } }) },
      "TS18047 sub/b.ts:1",
    ],
    [
      "in a JavaScript file under @ts-check",
      {
        "a.ts": USES_N.replace("b.ts", "c.js"),
        "sub/c.js": '// @ts-check\n/** @type {number} */\nexport const n = "x"\n',
        "tsconfig.json": outer({ options: { allowJs: true } }),
        "sub/tsconfig.json": inner({ options: { allowJs: true }, include: ["*.js"] }),
      },
      "TS2322 sub/c.js:3",
    ],
    ["when include of the outer project names the file too", { "sub/b.ts": WRONG, "tsconfig.json": outer({ files: undefined, include: ["**/*.ts"] }) }, "TS2322 sub/b.ts:1"],
    [
      "in a reference of a reference",
      { "sub/b.ts": 'export { n } from "./deep/c.ts"\n', "sub/deep/c.ts": WRONG, "sub/tsconfig.json": inner({ references: [{ path: "./deep" }] }), "sub/deep/tsconfig.json": inner() },
      "TS2322 sub/deep/c.ts:1",
    ],
    [
      "that only the options of this project show",
      {
        "sub/b.ts": "const first = (xs: readonly number[]): number => xs[0]\nexport const n: number = first([])\n",
        "tsconfig.json": outer({ options: { noUncheckedIndexedAccess: true } }),
      },
      "TS2322 sub/b.ts:1",
    ],
  ])("%s", (_, files, error) => {
    expect(errorsOf(files)).toEqual([error])
  })

  it("and @ts-nocheck there does too", () => {
    expect(errorsOf({ "sub/b.ts": `// @ts-nocheck\n${WRONG}` })).toEqual(["TSL-E008 sub/b.ts:1"])
  })
})

/** The text of the configuration decides whether the project is opened without references, and TypeScript reads more than JSON there. */
describe("no way of writing references hides them", () => {
  const spelled = (name: string): string => outer().replace('"references"', () => name)
  const first = (text: string): string => text + outer()
  it.each<[string, string]>([
    ["behind a comment that U+2028 ends", outer().replace('"references"', '// "x\u2028 "references"')],
    ["behind a comment that U+2029 ends", outer().replace('"references"', '// "x\u2029 "references"')],
    ["below a first line for a shell, with a quote in it", first('#! "\n')],
    ["that, and an address on the same line", first('#! "\n').replace("{", '{ "$schema": "https://json.schemastore.org/tsconfig", ')],
    ["with U+0085 before the colon", spelled('"references"\u0085')],
    ["with U+200B before the colon", spelled('"references"\u200b')],
    ["with an escape", spelled('"\\u0072eferences"')],
    ["with U+017F for the last s", spelled('"reference\u017f"')],
    ["in capitals", spelled('"References"')],
    ["in a list", `[${outer()}]`],
  ])("%s", (_, tsconfig) => {
    expect(errorsOf({ "sub/b.ts": WRONG, "tsconfig.json": tsconfig })).not.toEqual([])
  })

  const FIELDS = { "sub/tsconfig.json": inner({ options: { useDefineForClassFields: false } }) }
  it.each<[string, Files]>([
    ["with an escape", { "tsconfig.json": spelled('"\\u0072eferences"') }],
    ["with an escape, beside a plain one", { "tsconfig.json": outer({ references: [{ path: "./more" }] }).replace(/}$/, ', "\\u0072eferences": [{ "path": "./sub" }] }'), "more/tsconfig.json": inner(), "more/m.ts": RIGHT }],
    ["with an escape, in a project between", { "tsconfig.json": outer({ references: [{ path: "./more" }] }), "more/m.ts": RIGHT, "more/tsconfig.json": inner({ references: [{ path: "../sub" }] }).replace('"references"', '"\\u0072eferences"') }],
    ["with U+017F for the last s", { "tsconfig.json": spelled('"reference\u017f"') }],
    ["in capitals", { "tsconfig.json": spelled('"References"') }],
    ["in a list", { "tsconfig.json": `[${outer()}]` }],
  ])("and what the reader does not understand is refused, not passed over: %s", (_, files) => {
    const { errors, messages } = open(projectOf({ ...FIELDS, ...files }))
    expect(errors).toEqual(["TSL-E003 tsconfig.json:1"])
    expect(messages[0]).toMatch(/cannot be read$/)
  })
})

describe("a project with references that are in order is extracted as before", () => {
  it("with the sources of the referenced project", async () => {
    const root = projectOf({})
    expect(open(root)).toMatchObject({ errors: [], files: ["a.ts", "sub/b.ts"] })
    expect(await extracted(root)).toEqual(["v:a.ts#f", "v:sub/b.ts#n"])
  })

  it("and a reference that no file imports from refuses nothing, whatever is in it", () => {
    expect(open(projectOf({ "a.ts": "export const f = (): number => 1\n", "sub/b.ts": WRONG }))).toMatchObject({ errors: [], files: ["a.ts"] })
  })

  it.each<[string, Files]>([
    ["named twice", { "tsconfig.json": outer({ references: [{ path: "./sub" }, { path: "./sub/tsconfig.json" }] }) }],
    ["two that hold the same file", { "tsconfig.json": outer({ references: [{ path: "./sub" }, { path: "./sub/two.json" }] }), "sub/two.json": inner() }],
    ["a composite project with a rootDir of its own", { "tsconfig.json": outer({ options: { composite: true, noEmit: false, emitDeclarationOnly: true, outDir: "out", rootDir: "." } }) }],
    ["comments, a comma too many and a byte order mark", { "tsconfig.json": `\ufeff// "references": []\n${outer().replace(/}$/, ', /* "*/ } // end')}` }],
  ])("%s", (_, files) => {
    expect(open(projectOf(files))).toMatchObject({ errors: [], files: ["a.ts", "sub/b.ts"] })
  })

  it("and projects that reference each other", () => {
    expect(open(projectOf({ "sub/tsconfig.json": inner({ references: [{ path: ".." }] }) }))).toMatchObject({ errors: [], files: ["a.ts", "sub/b.ts"] })
  })
})

describe("TS6059 and TS6307 are left out only where the missing reference causes them", () => {
  const composite = { composite: true, noEmit: false, emitDeclarationOnly: true, outDir: "out", rootDir: "." }
  it("a file that the user's own project does not list is still an error", () => {
    const files = { "a.ts": `${USES_N}export { o } from "./other.ts"\n`, "other.ts": "export const o = 1\n", "tsconfig.json": outer({ options: composite }) }
    expect(errorsOf(files)).toEqual(["TS6307 a.ts:3"])
  })
  it("and so is one outside its rootDir", () => {
    const files = { "a.ts": "export const x = 1\n", "main/a.ts": 'import { n } from "../sub/b.ts"\nimport { o } from "../other.ts"\nexport const f = (): number => n + o\n', "other.ts": "export const o = 1\n", "tsconfig.json": outer({ files: ["main/a.ts", "other.ts"], options: { ...composite, rootDir: "main" } }) }
    expect([...new Set(errorsOf(files).map((error) => error.split(" ")[0]))]).toEqual(["TS6059"])
  })
})

describe("an import has to mean the same file with the options of both projects", () => {
  const V = { "sub/src/v.ts": "export const v: number = 2\n", "src/v.ts": "export const v: number = 1\n" }
  const bundler = { module: "esnext", moduleResolution: "bundler" }

  it.each<[string, Files]>([
    [
      "paths",
      {
        ...V,
        "sub/b.ts": 'import { v } from "@/v"\nexport const n: number = v\n',
        "tsconfig.json": outer({ options: { ...bundler, paths: { "@/*": ["./src/*"] } } }),
        "sub/tsconfig.json": inner({ options: { ...bundler, paths: { "@/*": ["./src/*"] } }, include: ["**/*.ts"] }),
      },
    ],
    [
      "paths, where both files are in the program anyway",
      {
        ...V,
        "a.ts": `${USES_N}import "./src/v.ts"\nimport "./sub/src/v.ts"\n`,
        "sub/b.ts": 'import { v } from "@/v"\nexport const n: number = v\n',
        "tsconfig.json": outer({ options: { ...bundler, paths: { "@/*": ["./src/*"] } } }),
        "sub/tsconfig.json": inner({ options: { ...bundler, paths: { "@/*": ["./src/*"] } }, include: ["**/*.ts"] }),
      },
    ],
    [
      "moduleSuffixes",
      { "sub/b.ts": 'import { v } from "./v.js"\nexport const n: number = v\n', "sub/v.ts": "export const v: number = 1\n", "sub/v.x.ts": "export const v: number = 2\n", "sub/tsconfig.json": inner({ options: { moduleSuffixes: [".x", ""] } }) },
    ],
    [
      "customConditions",
      {
        "package.json": '{ "type": "module", "name": "me", "imports": { "#v": { "dev": "./sub/src/v.ts", "default": "./src/v.ts" } } }',
        ...V,
        "sub/b.ts": 'import { v } from "#v"\nexport const n: number = v\n',
        "sub/tsconfig.json": inner({ options: { customConditions: ["dev"] }, include: ["**/*.ts", "../src/*.ts"] }),
      },
    ],
  ])("%s", (_, files) => {
    const { errors, messages } = open(projectOf(files))
    expect(errors).toContain("TSL-E003 sub/b.ts:1")
    expect(messages.join("\n")).toMatch(/Import means another file in the referenced project: "[^"]+" is \S+ with the options of \S+\/sub\/tsconfig\.json, and \S+ with/)
  })

  it("and the class fields of both have to be made the same way", () => {
    const { errors, messages } = open(projectOf({ "sub/tsconfig.json": inner({ options: { target: "es2021" } }) }))
    expect(errors).toEqual(["TSL-E002 tsconfig.json:1"])
    expect(messages[0]).toMatch(/\/sub\/tsconfig\.json/)
    // Whichever of two projects that list the file is named first.
    const two = { "sub/tsconfig.json": inner({ options: { useDefineForClassFields: false } }), "sub/two.json": inner() }
    for (const references of [[{ path: "./sub" }, { path: "./sub/two.json" }], [{ path: "./sub/two.json" }, { path: "./sub" }]]) {
      expect(errorsOf({ ...two, "tsconfig.json": outer({ references }) })).toEqual(errors)
    }
    // The one that `JSON.parse` would drop.
    expect(errorsOf({ "sub/tsconfig.json": inner({ options: { target: "es2021" } }), "tsconfig.json": outer().replace(/}$/, ', "references": [] }') })).toEqual(errors)
  })
})

describe("a referenced project that is imported as a package", () => {
  const pack: Files = {
    "a.ts": 'import { n, type T } from "pk"\nexport const f = (): number => n\nexport const g = (t: T): number => t.v\n',
    "sub/package.json": '{ "name": "pk", "type": "module", "exports": { "types": "./out/b.d.ts", "default": "./out/b.js" } }',
    "sub/b.ts": `${RIGHT}export interface T { readonly v: number }\n`,
  }
  const link = { "node_modules/pk": "../sub" }

  it("is named together with the command when it is not built", () => {
    const { errors, messages, hints } = open(projectOf(pack, link))
    expect(errors).toEqual(["TS2307 a.ts:1"])
    expect(messages[0]).toMatch(/^Referenced project is not built: .* of sub\/tsconfig\.json, and they are not there \(TS2307\)/)
    expect(hints[0]).toBe("Build the referenced projects first: tsc -b sub/tsconfig.json")
  })

  it("gives its types through the built declaration file, and no value", async () => {
    const root = projectOf({ ...pack, "sub/out/b.d.ts": "export declare const n = 7;\nexport interface T { readonly v: number }\n" }, link)
    expect(open(root)).toMatchObject({ errors: [] })
    expect(await extracted(root)).toEqual(["v:a.ts#g"])
  })

  it("and a declaration file that is not the one it writes is another file", () => {
    const other = { ...pack, "sub/b2.ts": RIGHT, "sub/b.ts": `export { n } from "pk2"\nexport interface T { readonly v: number }\n`, "a.ts": USES_N, "sub/out/b2.d.ts": "export declare const n: number;\n", "x/b2.d.ts": "export declare const n: number;\n" }
    const options = { module: "esnext", moduleResolution: "bundler" }
    const files = { ...other, "tsconfig.json": outer({ options: { ...options, paths: { pk2: ["./x/b2.d.ts"] } } }), "sub/tsconfig.json": inner({ options: { ...options, paths: { pk2: ["./b2.ts"] } } }) }
    expect(errorsOf(files)).toEqual(["TSL-E003 sub/b.ts:1"])
  })
})

describe("the configuration in memory means the user's own project", () => {
  it.each<[string, Files, string, ReadonlyArray<string>]>([
    ["no include: the folder, without outDir", { "tsconfig.json": outer({ files: undefined, options: { outDir: "gone" } }), "gone/z.ts": WRONG }, "tsconfig.json", ["a.ts", "sub/b.ts"]],
    ["${configDir}", { "tsconfig.json": outer({ files: undefined, include: ["${configDir}/a.ts"] }) }, "tsconfig.json", ["a.ts", "sub/b.ts"]],
    ["exclude", { "tsconfig.json": outer({ files: undefined, include: ["*.ts"], exclude: ["z.ts"] }), "z.ts": WRONG }, "tsconfig.json", ["a.ts", "sub/b.ts"]],
    ["another name, in a folder", { "conf/project.build.json": outer({ files: ["../a.ts"], references: [{ path: "../sub" }] }) }, "conf/project.build.json", ["a.ts", "sub/b.ts"]],
    ["a list in extends, with ${configDir} there", { "base1.json": programConfig({ compilerOptions: { paths: { "#t": ["${configDir}/t.d.ts"] } } }), "base2.json": '{ "include": ["${configDir}/a.ts"] }', "tsconfig.json": outer({ files: undefined, extends: ["./base1.json", "./base2.json"] }) }, "tsconfig.json", ["a.ts", "sub/b.ts"]],
    ["typeRoots and types", { "types/g/index.d.ts": "declare const G: number\n", "a.ts": `${USES_N}export const g = (): number => G\n`, "tsconfig.json": outer({ options: { typeRoots: ["./types"], types: ["g"] } }) }, "tsconfig.json", ["a.ts", "sub/b.ts", "types/g/index.d.ts"]],
  ])("%s", (_, files, tsconfig, names) => {
    expect(open(projectOf(files), tsconfig)).toMatchObject({ errors: [], files: names })
  })

  it("also through a folder that is a link", () => {
    const root = projectOf({ "real/a.ts": USES_N, "real/sub/b.ts": RIGHT, "real/tsconfig.json": outer(), "real/sub/tsconfig.json": inner(), "real/package.json": '{ "type": "module" }' }, { link: "real" })
    expect(open(root, "link/tsconfig.json").errors).toEqual([])
    expect(open(join(root, "link")).errors).toEqual([])
  })

  it("an error in the user's configuration is reported once, and nothing names the one in memory", () => {
    const { errors, messages } = open(projectOf({ "tsconfig.json": outer({ options: { moduleDetection: "never" } }) }))
    expect(errors).toEqual(["TS6046 tsconfig.json:1"])
    expect(messages.join("\n")).not.toContain("without-references")
  })

  it("a type package that only the referenced project finds is an error of TypeScript", () => {
    const files = { "sub/b.ts": `/// <reference types="g" />\n${RIGHT}`, "sub/types/g/index.d.ts": "declare const G: number\n", "sub/tsconfig.json": inner({ options: { typeRoots: ["./types"] }, include: ["**/*.ts"] }) }
    expect(errorsOf(files)).toEqual(["TS2688 sub/b.ts:1"])
  })
})

/** No project of files is known that gets this far: the comparison is tried on programs that are made up. */
describe("two programs that differ in what no import shows", () => {
  const program = (options: object, rootFiles: ReadonlyArray<string>, names: ReadonlyArray<string>, target?: string) =>
    ({ rootFiles, program: { getCompilerOptions: () => options, getSourceFileNames: () => names }, importTargets: () => [{ text: "./x", pos: 0, end: 5, ...(target === undefined ? {} : { target }) }] }) as unknown as OpenedProject
  const SUB = { tsconfig: "/r/sub/tsconfig.json", options: { outDir: "/r/sub/out" }, fileNames: ["/r/sub/b.ts"] } as unknown as ReferencedProject
  const own = program({ strict: true, configFilePath: "/r/one.json" }, ["/r/a.ts"], ["/r/a.ts", "/r/sub/b.ts"], "/r/sub/b.ts")
  const compared = (alone: OpenedProject) => compareWithOwn(own, alone, [SUB], [{ fileName: "/r/a.ts", isDeclarationFile: false }], (path) => path).problems.map(({ message }) => message)

  it.each<[string, OpenedProject, ReadonlyArray<string>]>([
    ["nothing but the name of the configuration", program({ strict: true, configFilePath: "/r/two.json" }, ["/r/a.ts"], ["/r/sub/b.ts", "/r/a.ts"], "/r/sub/b.ts"), []],
    ["an option", program({ strict: true, lib: ["x"] }, ["/r/a.ts"], ["/r/a.ts", "/r/sub/b.ts"], "/r/sub/b.ts"), ["Project with references cannot be read without them: its compiler options change."]],
    ["the files it names", program({ strict: true }, ["/r/c.ts"], ["/r/a.ts", "/r/sub/b.ts"], "/r/sub/b.ts"), ["Project with references cannot be read without them: its include or files name other files."]],
    ["a file more", program({ strict: true }, ["/r/a.ts"], ["/r/a.ts", "/r/sub/b.ts", "/r/g.d.ts"], "/r/sub/b.ts"), ["Project with references cannot be read without them: its program gains /r/g.d.ts."]],
    ["a file less", program({ strict: true }, ["/r/a.ts"], ["/r/a.ts"], "/r/sub/b.ts"), ["Project with references cannot be read without them: its program loses /r/sub/b.ts."]],
    ["the declaration file for the source", program({ strict: true }, ["/r/a.ts"], ["/r/a.ts", "/r/sub/out/b.d.ts"], "/r/sub/out/b.d.ts"), []],
    ["that, and a source more", program({ strict: true }, ["/r/a.ts"], ["/r/a.ts", "/r/sub/out/b.d.ts", "/r/z.ts"], "/r/sub/out/b.d.ts"), ["Project with references cannot be read without them: its program gains /r/z.ts."]],
  ])("%s", (_, alone, messages) => {
    expect(compared(alone)).toEqual(messages)
  })
})

describe("what cannot be read or has no files is refused by name", () => {
  it("a referenced project that is not there", () => {
    const { errors, messages } = open(projectOf({ "tsconfig.json": outer({ references: [{ path: "./gone" }] }) }))
    expect(errors).toEqual(["TSL-E003 tsconfig.json:1"])
    expect(messages[0]).toMatch(/\/gone\/tsconfig\.json cannot be read$/)
  })

  it("one that is no configuration", () => {
    const { errors, messages } = open(projectOf({ "sub/tsconfig.json": "{ nothing" }))
    expect(errors).toEqual(["TSL-E003 tsconfig.json:1"])
    expect(messages[0]).toMatch(/\/sub\/tsconfig\.json cannot be read$/)
  })

  it("a tsconfig that only references others", () => {
    const { errors, messages } = open(projectOf({ "tsconfig.json": '{ "files": [], "references": [{ "path": "./sub" }] }' }))
    expect(errors).toEqual(["TSL-E003 tsconfig.json:1"])
    expect(messages[0]).toMatch(/^Project without files of its own: the tsconfig only references \S+\/sub\/tsconfig\.json$/)
  })
})
