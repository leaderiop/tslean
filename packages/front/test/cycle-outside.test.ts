import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { afterAll, describe, expect, it } from "vitest"

import { outputOf, runCommand } from "../../../tests/support/run-command.mjs"
import { extractProgram } from "../src/extract.ts"
import { saidIn } from "../src/lower/loads-the-project.ts"
import { WORK } from "../src/node-file.ts"
import { shareChecker } from "./support/kept-checker.ts"
import { programConfig } from "./support/program-config.ts"

shareChecker()

/** T-P6-847: an import cycle that goes through code which is not of the program, a package or JavaScript of the project behind a declaration. Each row is compiled and
 * started in Node from each of its files. */

const scratch: string[] = []
afterAll(() => {
  for (const dir of scratch) rmSync(dir, { recursive: true, force: true })
})

const TSC = fileURLToPath(new URL("../../../node_modules/typescript/bin/tsc", import.meta.url))
type Kind = "commonjs" | "es"
const KINDS = { commonjs: { module: "commonjs", moduleResolution: "bundler", ignoreDeprecations: "6.0" }, es: { module: "nodenext", moduleResolution: "nodenext" } } as const

interface Row {
  readonly name: string
  readonly kind: Kind
  readonly files: Readonly<Record<string, string>>
  /** What `s()` gives in Node where `a` is loaded first, and where `b` is; `no program` where loading ends with an error. */
  readonly inNode: readonly [string, string]
  readonly options?: object
}

const A = `import { helper } from "dep"\nexport const K: number = 5\nexport const used = (): number => helper(1)\n`
const B = `import { K } from "./a.js"\nexport const S: number = K + 1\nexport const s = (): number => S\n`
/** A package with this code, and other files of it or of other packages. */
const dep = (code: string, kind: Kind, more: Row["files"] = {}): Row["files"] => ({
  "a.ts": A,
  "b.ts": B,
  "node_modules/dep/package.json": JSON.stringify({ name: "dep", type: kind === "es" ? "module" : "commonjs", main: "./index.js", types: "./index.d.ts" }),
  "node_modules/dep/index.d.ts": "export declare function helper(n: number): number\n",
  "node_modules/dep/index.js": code,
  ...more,
})
const CJS = "exports.helper = (n) => n\n"
const ESM = "export const helper = (n) => n\n"
const other = (code: string, type = "commonjs"): Row["files"] => ({ "node_modules/other/package.json": JSON.stringify({ name: "other", type, main: "./index.js" }), "node_modules/other/index.js": code })
/** A file of the project in JavaScript, with a declaration. */
const own = (code: string): Row["files"] => ({ "a.ts": A.replace(`"dep"`, `"./tool.js"`), "b.ts": B, "tool.js": code, "tool.d.ts": "export declare function helper(n: number): number\n" })

const TRIED = `import { K, five } from "./a.js"\nconst safe = (f: () => number): number => { try { return f() } catch { return 0 } }\n`

const CYCLES: readonly Row[] = [
  { name: "a package that loads a file of the project", kind: "commonjs", files: dep(`require("../../b.js")\n${CJS}`, "commonjs"), inNode: ["NaN", "6"] },
  { name: "the same in ES modules, where loading fails", kind: "es", files: dep(`import "../../b.js"\n${ESM}`, "es"), inNode: ["no program", "6"] },
  { name: "another file of the package", kind: "commonjs", files: dep(`require("./more")\n${CJS}`, "commonjs", { "node_modules/dep/more.js": `require("../../b.js")\n` }), inNode: ["NaN", "6"] },
  { name: "another package", kind: "commonjs", files: dep(`require("other")\n${CJS}`, "commonjs", other(`require("../../b.js")\n`)), inNode: ["NaN", "6"] },
  { name: "a require that the package makes itself", kind: "commonjs", files: dep(`const { createRequire: make } = require("node:module")\nconst load = make(__filename)\nload("../../b.js")\n${CJS}`, "commonjs"), inNode: ["NaN", "6"] },
  { name: "a require of the package by the project", kind: "commonjs", files: { ...dep(`require("../../b.js")\n${CJS}`, "commonjs"), "a.ts": `const d: Dep = require("dep")\ninterface Dep { helper(n: number): number }\ndeclare function require(name: string): Dep\nexport const first = d.helper(1)\nexport const K: number = 5\n` }, inNode: ["NaN", "6"] },
  { name: "a require that the package makes itself, and a file behind it", kind: "commonjs", files: dep(`const { createRequire: make } = require("node:module")\nconst load = make(__filename)\nload("./more.js")\n${CJS}`, "commonjs", { "node_modules/dep/more.js": `require("../../b.js")\n` }), inNode: ["NaN", "6"] },
  { name: "a read that a try stands around", kind: "es", files: { ...dep(`import "../../b.js"\n${ESM}`, "es"), "a.ts": `${A}export function five(): number { return K }\n`, "b.ts": `${TRIED}export const S: number = safe(() => K) + 1\nexport const s = (): number => S\n` }, inNode: ["1", "6"] },
  { name: "a read in a function, with a try around its call", kind: "es", files: { ...dep(`import "../../b.js"\n${ESM}`, "es"), "a.ts": `${A}export function five(): number { return K }\n`, "b.ts": `${TRIED}export const S: number = safe(() => five()) + 1\nexport const s = (): number => S\n` }, inNode: ["1", "6"] },
  { name: "JavaScript of the project", kind: "es", files: { ...own(`import "./b.js"\n${ESM}`), "b.ts": `import { K } from "./a.js"\nconst safe = (f: () => number): number => { try { return f() } catch { return 0 } }\nexport const S: number = safe(() => K) + 1\nexport const s = (): number => S\n` }, inNode: ["1", "6"] },
  { name: "JavaScript of the project in CommonJS", kind: "commonjs", files: own(`require("./b.js")\n${CJS}`), inNode: ["NaN", "6"] },
  { name: "JavaScript of the project that loads a package that leads back", kind: "commonjs", files: { ...own(`require("other")\n${CJS}`), ...other(`require("../../b.js")\n`) }, inNode: ["NaN", "6"] },
]
/** The cycle inside the project that the study has (t27): a `try` around the read does not give the value. */
const CAUGHT: readonly (readonly [string, string])[] = [["directly", "() => K"], ["through a function", "() => five()"]]

/** In CommonJS an exported constant can be written from outside, which is a rule of its own, so these are ES modules. */
const FREE: readonly Row[] = [
  { name: "a package that loads nothing of the project", kind: "es", files: dep(`import "./more.js"\n${ESM}`, "es", { "node_modules/dep/more.js": "export const n = 1\n" }), inNode: ["6", "6"] },
  { name: "an import of types alone", kind: "es", files: { ...dep(`import "../../b.js"\n${ESM}`, "es"), "a.ts": `import type { helper } from "dep"\nexport const K: number = 5\nexport type Helper = typeof helper\n` }, inNode: ["6", "6"] },
  { name: "a class with a constructor", kind: "es", files: dep(`class C {\n  constructor(n) { this.n = n }\n}\nexport const n = new C(1).n\n${ESM}`, "es"), inNode: ["6", "6"] },
  { name: "a package without a name", kind: "es", files: dep(`import "./more.js"\n${ESM}`, "es", { "node_modules/dep/more.js": "export const n = 1\n", "node_modules/dep/package.json": JSON.stringify({ type: "module", main: "./index.js", types: "./index.d.ts" }) }), inNode: ["6", "6"] },
  { name: "a package that loads a file of the project which loads nothing", kind: "es", files: { ...dep(`import "../../leaf.js"\n${ESM}`, "es"), "leaf.ts": "export const n = 1\n" }, inNode: ["6", "6"] },
  { name: "the name of a file in a text that nothing loads", kind: "es", files: dep(`const text = "../../b.js" // import "../../b.js"\n${ESM}`, "es"), inNode: ["6", "6"] },
  { name: "JavaScript that the project has beside its sources", kind: "es", files: { ...own(`import "./more.js"\n${ESM}`), "more.js": "export const n = 1\n" }, inNode: ["6", "6"] },
  { name: "a function that is only asked for", kind: "es", files: dep(`export const is = (f) => f instanceof Function || typeof Function === "x" || f.constructor === Object\nexport const text = Function.prototype.toString\n${ESM}`, "es"), inNode: ["6", "6"] },
  { name: "a parameter named module", kind: "es", files: dep(`const use = (module, name) => module[name]\nexport const n = use({ a: 1 }, "a")\n${ESM}`, "es"), inNode: ["6", "6"] },
  { name: "a value that is there before the import runs", kind: "es", files: { ...dep(`import "../../b.js"\n${ESM}`, "es"), "b.ts": `import { K } from "./a.js"\nexport const S: number = 5 + 1\nexport const s = (): number => S\nexport const later = (): number => K\n` }, inNode: ["6", "6"] },
]
/** Code that does not say what it loads: the constant stays, and the assumption stands at it. */
const HIDDEN: readonly Row[] = [
  { name: "a path that is computed", kind: "commonjs", files: dep(`require(["..", "..", "b.js"].join("/"))\n${CJS}`, "commonjs"), inNode: ["NaN", "6"] },
  { name: "a text that is run as code", kind: "commonjs", files: dep(`eval('requ' + 'ire("../../b.js")')\n${CJS}`, "commonjs"), inNode: ["NaN", "6"] },
  ...[
    ["an eval that is no direct call", `;(0, eval)(["1"].join(""))\n`],
    ["a function made of a text", `new Function(["return 1"].join(""))()\n`],
    ["a text that node:vm runs", `import { runInThisContext as run } from "node:vm"\nrun(["1"].join(""))\n`],
    ["a class of node:vm", `import { createRequire } from "node:module"\nconst require = createRequire(import.meta.url)\nnew (require("node:vm").Script)(["1"].join("")).runInThisContext()\n`],
    ["Function under another name", `const F = Function\nF(["return 1"].join(""))()\n`],
    ["Function that is given away", `Reflect.construct(Function, [["return 1"].join("")])()\n`],
    ["the constructor of a function", `(() => 0).constructor(["return 1"].join(""))()\n`],
    ["eval by a key", `globalThis["eval"](["1"].join(""))\n`],
    ["a member of process by a computed key", `process["getBuiltin" + "Module"]("module")\n`],
  ].map(([name, code]): Row => ({ name: name!, kind: "es", files: dep(`${code!}${ESM}`, "es"), inNode: ["6", "6"] })),
  { name: "a bundle of the project that another tool wrote", kind: "es", files: { ...dep(`import "../../dist/bundle.js"\n${ESM}`, "es"), "dist/bundle.js": "const K = 5\nexport const S = K + 1\n" }, inNode: ["6", "6"] },
  { name: "a bundle below a package.json that only names the kind", kind: "es", files: { ...dep(`import "../../dist/bundle.js"\n${ESM}`, "es"), "dist/package.json": `{ "type": "module" }`, "dist/bundle.js": "export const S = 6\n" }, inNode: ["6", "6"] },
  { name: "a bundle that is not built yet", kind: "es", files: dep(`void import("../../dist/bundle.js").catch(() => {})\n${ESM}`, "es"), inNode: ["6", "6"] },
  { name: "a computed path in an ES module", kind: "es", files: dep(`void import(["..", "..", "b.js"].join("/"))\n${ESM}`, "es"), inNode: ["6", "6"] },
  { name: "a computed path beside a path that no loader gets", kind: "es", files: dep(`void import(["..", "..", "b.js"].join("/"))\nString("../../b.js")\n${ESM}`, "es"), inNode: ["6", "6"] },
  { name: "a file beside a source that TypeScript writes nothing for", kind: "es", options: { noEmit: true }, files: { ...dep(`import "../../leaf.js"\n${ESM}`, "es"), "leaf.ts": "export const n = 1\n", "leaf.js": "export const n = 1\n", "a.js": `export const K = 5\n`, "b.js": `import { K } from "./a.js"\nexport const s = () => K + 1\n` }, inNode: ["6", "6"] },
  { name: "a module that stands in its own address", kind: "es", files: dep(`import "data:text/javascript,0"\n${ESM}`, "es"), inNode: ["6", "6"] },
  { name: "a bundle that the project loads by its own name", kind: "es", files: { "package.json": JSON.stringify({ name: "app", type: "module", exports: { types: "./dist/bundle.d.ts", default: "./dist/bundle.js" } }), "dist/bundle.d.ts": "export declare function helper(n: number): number\n", "dist/bundle.js": `export const S = 6\n${ESM}`, "a.ts": A.replace(`"dep"`, `"app"`), "b.ts": B }, inNode: ["6", "6"] },
  { name: "a binary module that the package loads", kind: "es", files: dep(`void import("./addon.node").catch(() => {})\n${ESM}`, "es", { "node_modules/dep/addon.node": "" }), inNode: ["6", "6"] },
  { name: "a binary module that the project loads", kind: "es", files: { "empty.wasm": "\0asm\x01\0\0\0", "wasm.d.ts": `declare module "*.wasm" {}\n`, "a.ts": `import "./empty.wasm"\nexport const K: number = 5\n`, "b.ts": B }, inNode: ["6", "6"] },
  { name: "a text that the project itself runs", kind: "es", files: { "a.ts": `eval(["1"].join(""))\nexport const K: number = 5\n`, "b.ts": B }, inNode: ["6", "6"] },
  { name: "a computed path in a file behind", kind: "es", files: dep(`import "other"\n${ESM}`, "es", other(`void import(["..", "..", "b.js"].join("/"))\n`, "module")), inNode: ["6", "6"] },
]

/** CommonJS. Each loads `b.js` in Node. */
const LOADS: readonly (readonly [string, string])[] = [
  ["a require that a choice gives", `const r = typeof require !== "undefined" ? require : null\nr("../../b.js")`],
  ["the arguments of the file in an arrow function", `(() => { arguments[1]("../../b.js") })()`],
  ["the arguments of the file in a block", `{ arguments[1]("../../b.js") }`],
  ["the arguments of the file below an if", `if (exports) { arguments[1]("../../b.js") }`],
  ["the arguments of the file in a block below a call", `exports.toString()\n{ arguments[1]("../../b.js") }`],
  ["a member of process by a computed key behind ?.", `process?.["getBuiltin" + "Module"]("module")._load(require.resolve("../../b.js"))`],
  ["a comment of HTML that a text seems to begin in", "<!-- `\nrequire(\"../../b.js\")\n<!-- `"],
  ["the other comment of HTML", "/* */ --> `\nrequire(\"../../b.js\")\n--> `"],
  ["a member of process by a computed key", `process["getBuiltin" + "Module"]("module")._load(require.resolve("../../b.js"))`],
]
const NO_LOADS: readonly string[] = [
  "const o = { a: 1, require: 1 }", "function f() { if (a) { return arguments[1] } }", "const o = { m(a) { return arguments[1] } }", "while (i-->0) f()", "const o = {\n  m(a) { return arguments[1] } }", "let i = 2\nwhile (i-->0) f()", "const o = { a: 2, arguments: 1 }", "function f()\n{ return arguments[1] }", "const f = function* ()\n{ return arguments[1] }", "function* f()\n{ return arguments[1] }", `process?.["env"]`, "a < !--b", `process["env"]`, "export const t = typeof arguments",
]

const project = (row: Row): string => {
  const dir = mkdtempSync(join(tmpdir(), "tsl-cycle-outside-"))
  scratch.push(dir)
  const compilerOptions = { target: "es2024", lib: ["ES2024"], strict: true, types: [], ...KINDS[row.kind], ...row.options }
  for (const [name, text] of Object.entries({ "tsconfig.json": programConfig({ compilerOptions, include: ["*.ts", "src/*.ts"] }), "package.json": JSON.stringify({ type: row.kind === "es" ? "module" : "commonjs" }), ...row.files })) {
    mkdirSync(dirname(join(dir, name)), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
  return dir
}

/** `s()` where each of the two files is the first one. The output stands beside the sources, or in `folder`. */
const inNode = (dir: string, folder = "."): readonly string[] => {
  runCommand(process.execPath, [TSC, "-p", dir])
  writeFileSync(join(dir, "run.mjs"), `const b = await import("./${folder}/" + process.argv[2]).then(() => import("./${folder}/b.js")).catch(() => ({ s: () => "no program" }))\nconsole.log(String((b.s ?? b.default.s)()))\n`)
  return ["a.js", "b.js"].map((first) => outputOf(process.execPath, [join(dir, "run.mjs"), first]).trim())
}

const judged = async (dir: string, file = "b.ts") => {
  const { outcomes, program } = await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
  const statusOf = (name: string) => outcomes.find(({ decl }) => decl === `v:${file}#${name}`)?.status
  const code = program.diagnostics.filter(({ message }) => message.includes(": S "))
  return { S: statusOf("S"), s: statusOf("s"), codes: code.map(({ code }) => code), said: code.map(({ message }) => message).join("\n"), assumed: program.modules.flatMap(({ assumptions }) => assumptions.map(({ id }) => id as string)) }
}
const named = (rows: readonly Row[]) => rows.map((row) => [row.name, row] as const)

describe("an import cycle through code that is not of the program (T-P6-847)", () => {
  it.each(named(CYCLES))("%s: the constant that is read too early is refused, and the way back is named", async (_, row) => {
    const dir = project(row)
    expect(inNode(dir)).toEqual(row.inNode)
    const { S, s, codes, said } = await judged(dir)
    expect([S, s]).toEqual(["refused", "refused"])
    expect(codes).toEqual(["TSL-E249"])
    expect(said).toContain("it is in a program that loads a.ts first")
    expect(said).toContain(row.files["tool.js"] === undefined ? "the code of `dep` (a.ts:1:24)" : "the code of `./tool.js` (a.ts:1:24)")
  })

  it.each(CAUGHT)("inside the project, a read that a `try` catches, %s, is refused too", async (_, read) => {
    const files = { "a.ts": `import { s } from "./b.js"\nexport const K: number = 5\nexport function five(): number { return K }\nexport const useB = (): number => s()\n`, "b.ts": `${TRIED}export const S: number = safe(${read}) + 1\nexport const s = (): number => S\n` }
    const dir = project({ name: "", kind: "es", files, inNode: ["1", "6"] })
    expect(inNode(dir)).toEqual(["1", "6"])
    const { S, s, codes, said } = await judged(dir)
    expect([S, s, codes]).toEqual(["refused", "refused", ["TSL-E249"]])
    expect(said).toMatch(/loads a\.ts first$/)
  })

  it.each(named(FREE))("%s: the constant is translated without the assumption", async (_, row) => {
    const dir = project(row)
    expect(inNode(dir)).toEqual(row.inNode)
    const { S, s, assumed } = await judged(dir)
    expect([S, s]).toEqual(["extracted", "extracted"])
    expect(assumed).not.toContain("a:unread-code.S.1")
  })

  it.each(named(HIDDEN))("%s: nobody sees it, so the constant has the assumption", async (_, row) => {
    const dir = project(row)
    expect(inNode(dir)).toEqual(row.inNode)
    const { S, s, assumed } = await judged(dir)
    expect([S, s]).toEqual(["extracted", "extracted"])
    expect(assumed).toEqual(expect.arrayContaining(["a:unread-code.S.1"]))
  })

  it.each([["built", true], ["not built yet", false]] as const)("the project by its own name, as a workspace links it, %s: the constant has the assumption", async (_, isBuilt) => {
    const load = isBuilt ? `import "app"` : `void import("app").catch(() => {})`
    const dir = project({ name: "", kind: "es", inNode: ["6", "6"], files: { ...dep(`${load}\n${ESM}`, "es"), "package.json": `{ "name": "app", "type": "module", "exports": "./dist/bundle.js" }`, ...(isBuilt ? { "dist/bundle.js": "export const S = 6\n" } : {}) } })
    symlinkSync("..", join(dir, "node_modules", "app"))
    expect(inNode(dir)).toEqual(["6", "6"])
    const { S, assumed } = await judged(dir)
    expect(S).toBe("extracted")
    expect(assumed).toContain("a:unread-code.S.1")
  })

  // In CommonJS the constant has the assumption without any load, so these ask the reader of words itself.
  it.each(LOADS)("%s: a load that does not say what it loads", (_, code) => {
    const dir = project({ name: "", kind: "commonjs", inNode: ["NaN", "6"], files: dep(`${code}\n${CJS}`, "commonjs") })
    expect(inNode(dir)).toEqual(["NaN", "6"])
    expect(saidIn("a.cjs", code).loads.map(({ name }) => name)).toContain(undefined)
  })

  it.each(NO_LOADS)("%s: no load", (code) => {
    expect(saidIn("a.cjs", code).loads).toEqual([])
  })

  it.each(["vm", "node:vm", "repl", "node:repl"])("%s runs a text", (name) => {
    for (const code of [`import * as it from "${name}"`, `require("${name}")`, `process.getBuiltinModule("${name}")`]) expect(saidIn(`runs ${code}`, code).runsText, code).toBe(true)
    expect(saidIn(`runs ${name}`, `import "${name}s"`).runsText).toBe(false)
  })

  it("the package can put the files in an order in which they load: none of them is taken for one that never does", async () => {
    const files = { ...dep(`import "../../b.js"\n${ESM}`, "es"), "a.ts": `import "./b.js"\nimport "./c.js"\nexport const A: number = 1\n`, "b.ts": `import { A } from "./a.js"\nexport const S: number = A + 1\nexport const s = (): number => S\n`, "c.ts": `import { helper } from "dep"\nimport "./a.js"\nimport { S as B } from "./b.js"\nexport const S: number = B + 1\nexport const used = (): number => helper(1)\nexport const s = (n: number): number => n\n` }
    const dir = project({ name: "", kind: "es", inNode: ["no program", "no program"], files })
    expect(inNode(dir)).toEqual(["no program", "no program"])
    expect(outputOf(process.execPath, ["--input-type=module", "-e", `console.log((await import(${JSON.stringify(join(dir, "c.js"))})).S)`]).trim()).toBe("3")
    expect((await judged(dir, "c.ts")).s).toBe("extracted")
  })

  it.each([["shows", `import "../../b.js"`, "a:held-early.k.1"], ["hides", `void import(["..", "..", "b.js"].join("/"))`, "a:unread-code.k.1"]])("a function that can be called before its constant is there has an entry, where the package %s the load", async (_, load, entry) => {
    const files = { ...dep(`${load}\n${ESM}`, "es"), "a.ts": `import { helper } from "dep"\nexport const K: number = 5\nexport const used = (): number => helper(1)\nexport function k(): number { return K }\n`, "b.ts": `import { k } from "./a.js"\nconst safe = (f: () => number): number => { try { return f() } catch { return 0 } }\nexport const S: number = safe(k)\nexport const s = (): number => S\n` }
    const dir = project({ name: "", kind: "es", inNode: ["0", "5"], files })
    if (entry.includes("held")) expect(inNode(dir)).toEqual(["0", "5"])
    expect((await judged(dir)).assumed).toContain(entry)
  })

  it("a file that never loads and that a package loads on demand takes no other with it", async () => {
    const dir = project({ name: "", kind: "es", inNode: ["6", "6"], files: { ...dep(`export const load = () => import("../../ends.js")\n${ESM}`, "es"), "ends.ts": "const g = (): number => q\nexport const k = g()\nconst q = 1\nexport const S = 1\n" } })
    expect(inNode(dir)).toEqual(["6", "6"])
    expect([(await judged(dir, "ends.ts")).S, (await judged(dir)).S]).toEqual(["refused", "extracted"])
  })

  it.each(["dist/src/b.js", "dist/b.js"])("without `rootDir` the output is looked for where each version of TypeScript writes it: %s", async (output) => {
    const dir = project({ name: "", kind: "commonjs", inNode: ["NaN", "6"], options: { outDir: "dist" }, files: { ...dep(`require("../../${output}")\n${CJS}`, "commonjs"), "a.ts": "", "b.ts": "", "src/a.ts": A, "src/b.ts": B } })
    for (const name of ["a.ts", "b.ts"]) rmSync(join(dir, name))
    expect((await judged(dir, "src/b.ts")).codes).toEqual(["TSL-E249"])
  })

  it.each([["built", true], ["not built yet", false]] as const)("the output of a file, %s, is that file", async (_, isBuilt) => {
    const dir = project({ name: "", kind: "commonjs", inNode: ["NaN", "6"], options: { outDir: "dist", rootDir: "src" }, files: { ...dep(`require("../../dist/b.js")\n${CJS}`, "commonjs"), "a.ts": "export {}\n", "b.ts": "export {}\n", "src/a.ts": A, "src/b.ts": B } })
    for (const name of ["a.ts", "b.ts"]) rmSync(join(dir, name))
    if (isBuilt) expect(inNode(dir, "dist")).toEqual(["NaN", "6"])
    expect((await judged(dir, "src/b.ts")).codes).toEqual(["TSL-E249"])
  })

  // A clock shows repeated work only by chance, so these hold how often a text is read as words, and a path asked for.
  // The scanner of TypeScript stays at such a sign for ever, so this is asked in a process with a limit.
  it("a file with a `#` that begins no name is read to its end", () => {
    const texts = ["#", "# A title\nrequire('./w')\n## #1 #", "a #\n#x in require('./w')"]
    const script = `import { saidIn } from ${JSON.stringify(new URL("../src/lower/loads-the-project.ts", import.meta.url).href)}\nconsole.log(JSON.stringify(${JSON.stringify(texts)}.map((text, i) => saidIn(String(i), text).loads.map(({ name, start }) => [name, start]))))`
    expect(JSON.parse(outputOf(process.execPath, ["--no-warnings", "--experimental-strip-types", "--input-type=module", "-e", script], { processorMs: 30_000 }))).toEqual([[], [["./w", 10]], [["./w", 10]]])
  })

  it("the comments of a file with a `#` that begins no name are read to its end", () => {
    const dir = mkdtempSync(join(tmpdir(), "tsl-stray-sign-"))
    try {
      writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "es2024", strict: true, types: [] }, files: ["a.ts"] }))
      writeFileSync(join(dir, "a.ts"), "// @ts-ignore\nexport const f = (n: number): number => n + 1\n# \n// @ts-expect-error\n")
      const script = `import { withProject } from ${JSON.stringify(new URL("../src/project.ts", import.meta.url).href)}
import { commentsOf } from ${JSON.stringify(new URL("../src/comments.ts", import.meta.url).href)}
withProject({ repoRoot: ${JSON.stringify(dir)}, tsconfig: "tsconfig.json" }, ({ sourceFiles }) => console.log(JSON.stringify([...commentsOf(sourceFiles.find(({ fileName }) => fileName.endsWith("/a.ts"))).lines])))`
      expect(JSON.parse(outputOf(process.execPath, ["--no-warnings", "--experimental-strip-types", "--input-type=module", "-e", script], { processorMs: 60_000 }))).toEqual([0, 63])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  // What is kept of the files of Effect (T-P6-876) are the names that a file loads. Where they lead is asked anew: here the file is the same and its neighbour is not.
  it("a file of Effect that nobody changed, beside one that leads back to the project", async () => {
    const text = readFileSync(new URL("../../../node_modules/effect/dist/Symbol.js", import.meta.url), "utf8")
    const answers: unknown[] = []
    for (const back of ["", `import "../../b.js"\n`]) {
      const files = dep(`import "./Symbol.js"\n${ESM}`, "es", { "node_modules/dep/Symbol.js": text, "node_modules/dep/Predicate.js": `${back}export const isSymbol = (x) => typeof x === "symbol"\n` })
      const dir = project({ name: "", kind: "es", files, inNode: ["", ""] })
      const before = WORK.texts
      const { S, codes } = await judged(dir)
      // Read as words are `index.js` and `Predicate.js`.
      answers.push([S, codes, WORK.texts - before, inNode(dir)])
    }
    expect(answers).toEqual([["extracted", [], 2, ["6", "6"]], ["refused", ["TSL-E249"], 2, ["no program", "6"]]])
  })

  // Space and comments are passed over in one step, and a comment that does not end is no comment to it.
  it.each([
    ["/* require('a') */ require('b') // require('c')\n/** import('d')\n */ import('e')", ["b", "e"]],
    ["const s = `/* ${/* require('a') */ require('b')} */`; require('c')", ["b", "c"]],
    ["const r = /[/*]/; require('a') /* */", ["a"]],
    ["f()\n/* a */ /b/.test(require('a'))", ["a"]],
    ["// a\u2028require('a')\n/**/require('b')", ["a", "b"]],
    ["require('a') /* require('b')", ["a"]],
    ["#'a'; require('b')", ["b"]],
    ["const f = function (a) /*\n*/ { return arguments[0] }", []],
  ])("the loads of %j", (text, names) => expect(saidIn(`between ${text}`, text).loads.map(({ name }) => name)).toEqual(names))

  describe("what is done once", () => {
    const work = async (dir: string) => {
      const before = { ...WORK }
      const { S } = await judged(dir)
      return { S, texts: WORK.texts - before.texts, paths: WORK.paths - before.paths }
    }
    /** Five files that load each other, each `times` times, and one of another package. */
    const linked = (times: number): string => {
      const names = ["f0", "f1", "f2", "f3", "f4"]
      const code = names.map((name) => [`node_modules/dep/${name}.js`, Array.from({ length: times }, () => names.map((other) => `import "./${other}.js"\n`).join("")).join("")] as const)
      const files = { ...dep(`import "./f0.js"\nimport "other"\n${ESM}`, "es", Object.fromEntries(code)), ...other("export {}\n", "module") }
      return project({ name: "", kind: "es", inNode: ["6", "6"], files })
    }

    it("each text of a package is read as words once in a process, and once more when it has changed", async () => {
      const dir = linked(1)
      const first = await work(dir)
      expect([first.S, first.texts]).toEqual(["extracted", 7])
      expect(await work(dir)).toEqual({ S: "extracted", texts: 0, paths: first.paths })
      const changed = join(dir, "node_modules/dep/f3.js")
      writeFileSync(changed, readFileSync(changed, "utf8").replace(`import "./f4.js"`, `import "../../b.js"`))
      expect(await work(dir)).toMatchObject({ S: "refused", texts: 1 })
      // Of the same length: only the content tells.
      expect([`import "x"`, `import "y"`].map((text) => saidIn("same.js", text).loads.map(({ name }) => name))).toEqual([["x"], ["y"]])
    })

    it("how often a file is imported does not change how often the disk is asked", async () => {
      const [once, often] = [await work(linked(1)), await work(linked(8))]
      expect(often).toEqual(once)
    })
  })
})
