import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterEach, describe, expect, it } from "vitest"

import { runCommand } from "../../../tests/support/run-command.mjs"
import { extractProgram } from "../src/extract.ts"
import { withProject } from "../src/project.ts"
import { probeNativeReads } from "../src/tsapi.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-563 (ADR-EL-006): what a file without import and export declares is global for the checker and local for Node. */

const directories: string[] = []
afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true })
})

type Files = Readonly<Record<string, string>>

function projectOf(files: Files, options: object = {}): string {
  const root = mkdtempSync(join(tmpdir(), "tsl-script-"))
  directories.push(root)
  const compilerOptions = { target: "esnext", module: "esnext", moduleResolution: "bundler", lib: ["esnext"], strict: true, noEmit: true, types: [], allowImportingTsExtensions: true, ...options }
  const all = { "package.json": '{"type":"module"}', "tsconfig.json": programConfig({ compilerOptions, include: ["*.ts", "*.js"] }), ...files }
  for (const [name, text] of Object.entries(all)) writeFileSync(join(root, name), text)
  return root
}

/** The refusals of a project: where, and what the message says of the name. */
const errorsOf = (repoRoot: string): ReadonlyArray<string> =>
  withProject({ repoRoot, tsconfig: "tsconfig.json" }, ({ errors }) => errors.map(({ code, message, span }) =>
    `${code} ${span.file}:${span.line} ${message.replace(/^[^:]*: /, "").replace(/\. For the checker.*/, "").replace(", which has no import and no export,", "")}`))

/** What `f` of a.ts gives in Node, or the name of the error. */
function inNode(root: string): string {
  const script = `const { f } = await import(${JSON.stringify(pathToFileURL(join(root, "a.ts")).href)}); console.log(f())`
  const { code, stdout, stderr } = runCommand(process.execPath, ["--no-warnings", "--experimental-strip-types", "--input-type=module", "-e", script])
  return code === 0 ? stdout.trim() : (/^(\w*Error)/m.exec(stderr)?.[1] ?? stderr)
}

const f = (value: string, before = ""): string => `${before}export const f = (): number => ${value}\n`
const G = "const G: number = 1\n"
const used = (name: string, line = 1, from = "g.ts"): string => `TSL-E011 a.ts:${line} "${name}" is declared in ${from} and is used in a.ts`

describe("a name of a file without import and export, used in another file", () => {
  it.each<[string, Files, string, string, object?]>([
    ["a constant", { "g.ts": G, "a.ts": f("G") }, used("G"), "ReferenceError"],
    ["a file that is imported", { "g.ts": G, "a.ts": f("G", 'import "./g.ts"\n') }, used("G", 2), "ReferenceError"],
    ["a file that is referenced", { "g.ts": "function G(): number { return 1 }\n", "a.ts": f("G()", '/// <reference path="./g.ts" />\n') }, used("G", 2), "ReferenceError"],
    ["a function that Node has too", { "g.ts": "function btoa(x: number): number { return 1 }\n", "a.ts": f("btoa(5)") }, used("btoa"), "NQ=="],
    ["a function that the library has too", { "g.ts": "function parseInt(s: string): number { return 1 }\n", "a.ts": f('parseInt("7")') }, used("parseInt"), "7"],
    ["moduleDetection legacy", { "g.ts": G, "a.ts": f("G") }, used("G"), "ReferenceError", { module: "nodenext", moduleResolution: "nodenext", moduleDetection: "legacy" }],
    ["JavaScript", { "g.js": "const G = 1\n", "a.ts": f("G") }, used("G", 1, "g.js"), "ReferenceError", { allowJs: true, checkJs: true }],
    ["a shorthand property", { "g.ts": G, "a.ts": f("h({ G })", "const h = (x: { G: number }): number => x.G\n") }, used("G", 2), "ReferenceError"],
    ["a property of globalThis", { "g.ts": "function G(): number { return 1 }\n", "a.ts": f("globalThis.G()") }, used("G"), "TypeError"],
    ["an operand of typeof", { "g.ts": G, "a.ts": f('typeof G === "number" ? 1 : 2') }, used("G"), "2"],
    ["a function with a type argument", { "g.ts": "function G<T>(x: T): T { return x }\n", "a.ts": f("h(1)", "const h = G<number>\n") }, used("G"), "ReferenceError"],
    ["a class", { "g.ts": "class C { readonly v: number = 1 }\n", "a.ts": f("new C().v") }, used("C"), "ReferenceError"],
    ["a class that is extended", { "g.ts": "class C { readonly v: number = 1 }\n", "a.ts": f("new D().v", "class D extends C {}\n") }, used("C"), "ReferenceError"],
    ["a name of a pattern", { "g.ts": "const { G } = { G: 1 }\n", "a.ts": f("G") }, used("G"), "ReferenceError"],
    ["a name for a member of a namespace", { "g.ts": "namespace N { export const v: number = 1 }\nimport X = N.v\n", "a.ts": f("X") }, used("X"), "ReferenceError"],
    ["an enum", { "g.ts": "enum E { A = 1 }\n", "a.ts": f("E.A") }, used("E"), "ReferenceError"],
  ])("%s", (_name, files, error, node, options) => {
    const root = projectOf(files, options)
    expect(errorsOf(root)).toEqual([error])
    expect(inNode(root)).toBe(node)
  })

  it("an assignment", () => {
    const root = projectOf({ "g.ts": "let G: number = 1\n", "a.ts": "const set = (): void => { G = 2 }\nexport const f = (): number => { set(); return 1 }\n" })
    expect(errorsOf(root)).toEqual([used("G")])
    expect(inNode(root)).toBe("ReferenceError")
  })

  it("a value of Node's own is another number", () => {
    const root = projectOf({ "g.ts": "const performance: { readonly timeOrigin: number } = { timeOrigin: 1 }\n", "a.ts": f("performance.timeOrigin") })
    expect(errorsOf(root)).toEqual([used("performance")])
    expect(Number(inNode(root))).toBeGreaterThan(1)
  })

  it("the first use of each name in each file, also between two such files", () => {
    const root = projectOf({ "g.ts": `${G}const H: number = 2\n`, "h.ts": "function q(): number { return G }\n", "a.ts": f("G + H + G") })
    expect(errorsOf(root)).toEqual([used("G"), used("H"), 'TSL-E011 h.ts:1 "G" is declared in g.ts and is used in h.ts'])
  })

  it("a declaration in a module makes no value of it", () => {
    expect(errorsOf(projectOf({ "g.ts": "var G: number = 1\n", "a.ts": f("G", "declare global { var G: number }\n") }))).toEqual([used("G", 2)])
  })
})

it("a panic of the checker at any read of the rule is not taken for no use", () => {
  const root = projectOf({ "g.ts": G, "a.ts": f("h({ G })", "const h = (x: { G: number }): number => x.G\n") })
  let reads = 0
  const panicAt = (at: number): void => {
    reads = 0
    probeNativeReads(() => {
      if ((new Error().stack ?? "").includes("/src/script-files.ts") && ++reads === at) throw new Error("injected checker panic")
    })
  }
  try {
    panicAt(0)
    expect(errorsOf(root)).toEqual([used("G", 2)])
    const all = reads
    expect(all).toBeGreaterThan(2)
    for (let at = 1; at <= all; at++) {
      panicAt(at)
      expect(() => errorsOf(root), `read ${at} of ${all}`).toThrow("panic")
    }
  } finally {
    probeNativeReads(undefined)
  }
})

describe("what the rule does not see is not extracted", () => {
  it.each<[string, Files]>([
    ["a key of globalThis", { "g.ts": "var G: number = 1\n", "a.ts": f('globalThis["G"]') }],
    ["a pattern of globalThis", { "g.ts": "var G: number = 1\n", "a.ts": f("G", "const { G } = globalThis\n") }],
  ])("%s", async (_name, files) => {
    const { outcomes } = await extractProgram("tsconfig.json", { repoRoot: projectOf(files) })
    expect(outcomes.find(({ decl }) => (decl as string).endsWith("a.ts#f"))?.status).toBe("refused")
  })
})

describe("a name that is declared elsewhere too, used in its own file", () => {
  const own = (name: string, also: string): string => `TSL-E011 g.ts:2 "${name}" is declared in g.ts and also in ${also}`
  it.each<[string, Files, string]>([
    ["a function of the library", { "g.ts": 'function parseInt(s: string): number { return 1 }\nfunction q(): number { return parseInt("7") }\n' }, own("parseInt", "the library of TypeScript")],
    ["a variable of the library", { "g.ts": "var NaN: number = 5\nfunction q(): number { return NaN }\n" }, own("NaN", "the library of TypeScript")],
    ["a variable of another such file", { "g.ts": "var G: number = 1\nfunction q(): number { return G }\n", "h.ts": "var G: number = 2\n" }, own("G", "h.ts")],
  ])("%s", (_name, files, error) => {
    expect(errorsOf(projectOf({ ...files, "a.ts": f("1") }))).toEqual([error])
  })
})

describe("no value is shared", () => {
  it.each<[string, Files, string]>([
    ["a name that only its file uses", { "g.ts": `${G}function q(): number { return G }\n`, "a.ts": f("1") }, "1"],
    ["the same name, declared again", { "g.ts": G, "a.ts": f("G", "const G = 2\n") }, "2"],
    ["a property of the same name", { "g.ts": G, "a.ts": f("h({ G: 2 })", "const h = (x: { G: number }): number => x.G\n") }, "2"],
    ["an interface", { "g.ts": "interface I { readonly v: number }\n", "a.ts": f("h({ v: 1 })", "const h = (x: I): number => x.v\n") }, "1"],
    ["the type of a value", { "g.ts": "const G = 1\n", "a.ts": f("h(1)", "const h = (x: typeof G): number => x\n") }, "1"],
    ["a class as a type", { "g.ts": "class C { readonly v: number = 1 }\n", "a.ts": f("h({ v: 2 })", "const h = (x: C): number => x.v\n") }, "2"],
    ["a class that is implemented", { "g.ts": "class C { readonly v: number = 1 }\n", "a.ts": f("new D().v", "class D implements C { readonly v: number = 2 }\n") }, "2"],
    ["a variable that the program declares too", { "g.ts": "var G: number = 1\nfunction q(): number { return G }\n", "d.d.ts": "declare var G: number\n", "a.ts": f("1") }, "1"],
    ["a global of the library in such a file", { "g.ts": 'function q(): number { return parseInt("7") }\n', "a.ts": f("1") }, "1"],
  ])("%s", async (_name, files, node) => {
    const root = projectOf(files)
    expect(errorsOf(root)).toEqual([])
    const { outcomes } = await extractProgram("tsconfig.json", { repoRoot: root })
    expect(outcomes.find(({ decl }) => (decl as string).endsWith("a.ts#f"))?.status).toBe("extracted")
    expect(inNode(root)).toBe(node)
  })

  it.each<[string, Files]>([
    ["a declaration file", { "g.d.ts": "declare const G: number\n", "a.ts": f("G") }],
    ["declare in a source file", { "g.ts": "declare const G: number\n", "a.ts": f("G") }],
    ["declare global in a module", { "a.ts": f("G", "declare global { var G: number }\n") }],
  ])("%s is read as before: the use is refused, not the project", async (_name, files) => {
    const root = projectOf(files)
    expect(errorsOf(root)).toEqual([])
    const { outcomes } = await extractProgram("tsconfig.json", { repoRoot: root })
    expect(outcomes.find(({ decl }) => (decl as string).endsWith("a.ts#f"))?.status).toBe("refused")
  })
})
