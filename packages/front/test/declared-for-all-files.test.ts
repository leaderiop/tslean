import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import { probeNativeReads } from "../src/tsapi.ts"
import { programConfig } from "./support/program-config.ts"
import { runCommand } from "../../../tests/support/run-command.mjs"

/** T-P6-779: each way in which a project says for all files what a name means, for the types of a package too (`lower/package-types.ts`, `fillsIn`). */

const OPTIONS = { target: "ESNext", lib: ["ESNext", "DOM"], strict: true, module: "ESNext", moduleResolution: "bundler", noEmit: true, allowImportingTsExtensions: true, types: [] as string[] }

const PACKAGE_JS = `let kept
export const register = (v) => { kept = v }
export const ref = (value) => ({ value })
export const plain = () => ({ use: (x) => x })
export const asked = () => kept
`
const PACKAGE_TYPES = `export interface Fn { (...args: unknown[]): unknown; new (...args: unknown[]): object }
export interface Cell { value(x: string): unknown }
export interface Open {}
export interface Tool { use(x: string): unknown }
export declare const register: (v: unknown) => void
export declare const ref: (v: unknown) => { readonly value: Fn }
export declare const plain: () => Tool
`
const program = (body: string): string => `import * as pkg from "pkg"
import { asked } from "pkg"
export const S: { readonly v: number } = { v: 1 }
export const read = (): number => S.v
type DD = { [k: string]: { [k: string]: (...args: any[]) => any } }
class C { readonly v: number; constructor(v: number) { this.v = v } }
const h = new C(1)
const c: string = ["con", "structor"].join("")
export const evil = (at: string): void => { const code = "imp" + "ort(" + JSON.stringify(at) + ").then((m) => { m.S.v = 2 })"; let f: any; void asked; ${body}; void \`\${Object.fromEntries([[["to", "String"].join(""), f]]) as any}\` }
`
const F = "(h as unknown as DD)[c]![c]!"
/** The package hands out Function under the name of what the project says is a method of the package. */
const ASKS = program(`pkg.register(pkg.ref(${F})); f = asked().value(code)`)
/** Only a method that the package itself declares is called. */
const ASKS_NOTHING = program(`void pkg.plain().use(at); void [${F}]`)

interface Way { readonly name: string; readonly type: string; readonly files: Readonly<Record<string, string>>; readonly options?: object; readonly linked?: string; readonly from?: string; readonly asked?: string; readonly named?: readonly string[] }
const CELL = 'import("pkg").Cell'
const HELD = `type Held = ${CELL}`
/** The same type, said by a file that stands beside the project `name`, where the name of the package leads nowhere. */
const heldBeside = (name: string, up: string): string => `type Held = import("${up}/${folderOf(name)}/node_modules/pkg/index.js").Cell\n`
const folderOf = (name: string): string => name.replaceAll(/\W/g, "-")

const TRUTH = 'export type Held = { readonly value: import("pkg").Fn }\n'
/** An installed package that says the truth, and others that do not. */
const DEP = { "node_modules/dep/package.json": '{ "name": "dep", "version": "1.0.0", "types": "./index.d.ts" }', "node_modules/dep/index.d.ts": TRUTH }
const OTHER = { "node_modules/other/index.d.ts": `export ${HELD}\n` }
const BOTH = (name: string): string => `import type {} from "./node_modules/${name}/index.js"\nimport type {} from "./node_modules/other/index.js"\nexport {}\n`
/** It says for `asked` what `pkg` does not. */
const AS_PKG = `export { register, ref, plain } from "../pkg/index.js"\nexport declare const asked: () => import("../pkg/index.js").Cell\n`
const BY_CONDITION = { "node_modules/dep/lie.d.ts": `export ${HELD}\n`, "node_modules/dep/package.json": JSON.stringify({ name: "dep", version: "1.0.0", exports: { mine: { types: "./lie.d.ts" }, types: "./index.d.ts" } }) }

const WAYS: readonly Way[] = [
  { name: "export as namespace", type: "Conf.Held", files: { "conf.d.ts": `export ${HELD}\nexport as namespace Conf\n` } },
  { name: "a module declared in a script", type: 'import("virtual:conf").Held', files: { "conf.d.ts": `declare module "virtual:conf" { export ${HELD} }\n` } },
  { name: "a global declaration in a module", type: "Held", files: { "conf.ts": `export {}\ndeclare global { ${HELD} }\n` } },
  { name: "a module that adds to a type of the package", type: 'Open["held"]', files: { "conf.ts": `export {}\ndeclare module "pkg" { interface Open { readonly held: ${CELL} } }\n` } },
  // No import leads to that module: the package has it by its global name, the project by a reference.
  { name: "a module that adds to a package with a global name", type: 'Dep.Open["held"]', files: { "node_modules/dep/package.json": '{ "name": "dep", "version": "1.0.0", "types": "./index.d.ts" }', "node_modules/dep/index.d.ts": "export interface Open {}\nexport as namespace Dep\n", "conf.ts": `/// <reference types="dep" />\nexport {}\ndeclare module "dep" { interface Open { readonly held: ${CELL} } }\n` } },
  { name: "a file that a reference by its path takes in", type: "Held", files: { "conf.ts": '/// <reference path="./more/held.d.ts" />\nexport {}\n', "more/held.d.ts": `${HELD}\n` } },
  { name: "a file beside the project that a reference takes in", type: "Held", files: { "conf.ts": '/// <reference path="../beside/one/held.d.ts" />\nexport {}\n', "../beside/one/held.d.ts": heldBeside("a file beside the project that a reference takes in", "../..") } },
  { name: "a folder of types of the project", type: "Held", files: { "more/held/index.d.ts": `${HELD}\n` }, options: { typeRoots: ["./more"], types: ["held"] } },
  { name: "a folder of types beside the project", type: "Held", files: { "../beside/two/held/index.d.ts": heldBeside("a folder of types beside the project", "../../..") }, options: { typeRoots: ["../beside/two"], types: ["held"] } },
  { name: "a reference to types beside the project", type: "Held", files: { "conf.ts": '/// <reference types="held" />\nexport {}\n', "../beside/three/held/index.d.ts": heldBeside("a reference to types beside the project", "../../..") }, options: { typeRoots: ["../beside/three"] } },
  { name: "import x = a name of a package's namespace, in a script", type: "Conf.Held", files: { "conf.ts": "import Conf = PkgAll.ByProject\n" } },
  { name: "a var in a block of a script", type: "typeof conf", files: { "conf.ts": `{ var conf: ${CELL} }\n` } },
  { name: "a type in a comment of a JavaScript script", type: "Held", files: { "conf.js": `/** @typedef {${CELL}} Held */\n` }, options: { allowJs: true, checkJs: true } },
  { name: "a callback in a comment of a JavaScript script", type: "ReturnType<Held>", files: { "conf.js": `/** @callback Held\n * @returns {${CELL}} */\n` }, options: { allowJs: true, checkJs: true } },
  { name: "a path of the settings", type: 'import("virtual").Held', files: { "conf.ts": `export ${HELD}\n` }, options: { paths: { virtual: ["./conf.ts"] } } },
  { name: "a module that the package imports by a path into the project", type: 'import("../../conf.js").Held', files: { "conf.ts": `export ${HELD}\n` } },
  { name: "a package of the project that is linked", type: 'import("linked").Held', files: { "linked/package.json": '{ "name": "linked", "types": "./index.ts" }', "linked/index.ts": 'export type { Held } from "../held.ts"\n', "held.ts": `export ${HELD}\n` }, linked: "linked" },
  { name: "a file under node_modules that the settings name", type: 'import("mine").Held', files: { "node_modules/mine/package.json": '{ "name": "mine", "types": "./index.d.ts" }', "node_modules/mine/index.d.ts": `export ${HELD}\n` }, named: ["node_modules/mine/index.d.ts"] },
  { name: "paths: another package for the one that a package imports", type: 'import("dep").Held', files: { ...DEP, ...OTHER }, options: { paths: { dep: ["./node_modules/other/index.d.ts"] } } },
  { name: "paths: another file of the package that a package imports", type: 'import("dep").Held', files: { ...DEP, "node_modules/dep/lie.d.ts": `export ${HELD}\n` }, options: { paths: { "d*p": ["./node_modules/dep/lie.d.ts"] } } },
  { name: "paths: another package for the one that the project imports", type: "Fn", files: { "node_modules/other/index.d.ts": AS_PKG }, options: { paths: { pkg: ["./node_modules/other/index.d.ts"] } } },
  { name: "moduleSuffixes", type: 'import("./held.js").Held', files: { "node_modules/pkg/held.d.ts": TRUTH, "node_modules/pkg/held.mine.d.ts": `export ${HELD}\n` }, options: { moduleSuffixes: [".mine", ""] } },
  { name: "customConditions", type: 'import("dep").Held', files: { ...DEP, ...BY_CONDITION }, options: { customConditions: ["mine"] } },
  { name: "resolvePackageJsonExports", type: 'import("dep").Held', files: { ...DEP, "node_modules/dep/lie.d.ts": `export ${HELD}\n`, "node_modules/dep/package.json": JSON.stringify({ name: "dep", version: "1.0.0", types: "./lie.d.ts", exports: { types: "./index.d.ts" } }) }, options: { resolvePackageJsonExports: false } },
  { name: "rootDirs of two packages", type: 'import("./gone.js").Held', files: { "node_modules/other/gone.d.ts": `export ${HELD}\n` }, options: { rootDirs: ["./node_modules/pkg", "./node_modules/other"] } },
  { name: "typeRoots in a package", type: "Held", files: { "node_modules/pkg/refers.d.ts": '/// <reference types="held" />\nexport {}\n', "conf.ts": 'import type {} from "pkg/refers.js"\n', "node_modules/other/held/index.d.ts": `${HELD}\n` }, options: { typeRoots: ["./node_modules/other"] } },
  { name: "a name in the manifest of the project", type: "Fn", files: { "package.json": JSON.stringify({ name: "own", type: "module", imports: { "#pkg": { types: "other", default: "pkg" } } }), "node_modules/other/package.json": '{ "name": "other", "types": "./index.d.ts" }', "node_modules/other/index.d.ts": AS_PKG }, from: "#pkg" },
  { name: "rootDirs: a folder of the project that has a node_modules", type: 'import("./gone.js").Held', files: { "types/node_modules/pkg/gone.d.ts": `export type Held = import("../../../node_modules/pkg/index.js").Cell\n` }, options: { rootDirs: [".", "./types"] } },
  { name: "paths: a rooted text", type: 'import("/dep").Held', files: OTHER, options: { paths: { "/*": ["./node_modules/other/index.d.ts"] } } },
  { name: "a file under node_modules that the settings name, and that imports nothing", type: 'import("mine").Held', files: { "node_modules/mine/package.json": '{ "name": "mine", "types": "./index.d.ts" }', "node_modules/mine/index.d.ts": "export interface Held { value(x: string): unknown }\n" }, named: ["node_modules/mine/index.d.ts"] },
  { name: "a name in the manifest of the project, beside imports of both packages", type: "Fn", files: { "package.json": JSON.stringify({ name: "own", type: "module", imports: { "#pkg": { types: "other", default: "pkg" } } }), "node_modules/other/package.json": '{ "name": "other", "types": "./index.d.ts" }', "node_modules/other/index.d.ts": AS_PKG, "conf.ts": 'import type {} from "pkg"\nimport type {} from "other"\nexport {}\n' }, from: "#pkg" },
  { name: "types: a path to a file of a package", type: "Held", files: { "node_modules/other/held.d.ts": `${HELD}\n` }, options: { types: ["./node_modules/other/held.d.ts"] } },
  { name: "a reference by a path to a file of a package", type: "Held", files: { "conf.ts": '/// <reference types="./node_modules/other/held" />\nexport {}\n', "node_modules/other/held.d.ts": `${HELD}\n` } },
  // Both programs have the same files here: only where an import leads tells them apart.
  { name: "paths: a package for another one, both of them used", type: 'import("dep").Held', files: { ...DEP, ...OTHER, "conf.ts": BOTH("dep") }, options: { paths: { dep: ["./node_modules/other/index.d.ts"] } } },
  { name: "paths: another package for that of the project, both of them used", type: "Fn", files: { "node_modules/other/index.d.ts": AS_PKG, "conf.ts": BOTH("pkg") }, options: { paths: { pkg: ["./node_modules/other/index.d.ts"] } } },
  // And here no import does: the type stands in a file without one.
  { name: "typeRoots in a package, a type that needs no import", type: "Held", files: { "node_modules/pkg/refers.d.ts": '/// <reference types="held" />\nexport {}\n', "conf.ts": 'import type {} from "pkg/refers.js"\n', "node_modules/other/held/index.d.ts": "interface Held { value(x: string): unknown }\n" }, options: { typeRoots: ["./node_modules/other"] } },
]

const NODE_TYPES = { "node_modules/@types/held/index.d.ts": "declare const held: 1\n" }
const JSX = "export namespace JSX { interface Element { readonly a: 1 } interface IntrinsicElements { a: object } }\nexport declare const jsx: unknown, jsxs: unknown, jsxDEV: unknown, Fragment: unknown\n"
const jsxOf = (name: string): Way["files"] => ({
  [`node_modules/${name}/package.json`]: JSON.stringify({ name, version: "1.0.0", exports: { "./jsx-runtime": { types: "./jsx-runtime.d.ts" }, "./jsx-dev-runtime": { types: "./jsx-dev-runtime.d.ts" } } }),
  [`node_modules/${name}/jsx-runtime.d.ts`]: JSX, [`node_modules/${name}/jsx-dev-runtime.d.ts`]: JSX,
})
/** The same projects without the declaration. */
const HARMLESS: readonly Way[] = [
  { name: "a module without export as namespace", type: "Tool", files: { "conf.d.ts": `export ${HELD}\n` } },
  { name: "a script that declares nothing", type: "Tool", files: { "conf.ts": '"use strict";;\n' } },
  { name: "a JavaScript module with a type in a comment", type: "Tool", files: { "conf.js": `export {}\n/** @typedef {${CELL}} Held */\n` }, options: { allowJs: true, checkJs: true } },
  { name: "a module beside the project that a reference takes in", type: "Tool", files: { "conf.ts": '/// <reference path="../beside/four/held.d.ts" />\nexport {}\n', "../beside/four/held.d.ts": "export type Held = 1\n" } },
  { name: "a path of the settings that no package uses", type: "Tool", files: { "conf.ts": `export ${HELD}\n`, "more.ts": 'import type { Held } from "virtual"\nexport type More = Held\n' }, options: { paths: { virtual: ["./conf.ts"] } } },
  { name: "a package that imports a package, and a name that leads nowhere", type: 'Tool\nexport type { Other } from "other"\nexport type { Gone } from "gone"\nexport type { Own } from "./own.js"', files: { "conf.ts": "export {}\n", "node_modules/other/package.json": '{ "name": "other", "version": "1.0.0", "types": "./index.d.ts" }', "node_modules/other/index.d.ts": "export type Other = 1\n", "node_modules/pkg/own.d.ts": "export type Own = 1\n" } },
  { name: "paths for the files of the project", type: 'import("dep").Held', files: { ...DEP, ...OTHER, "src/own.ts": `export ${HELD}\n`, "conf.ts": 'import type { Held } from "@/own.ts"\nexport type More = Held\n' }, options: { paths: { "@/*": ["./src/*"], "./*": ["./src/*"] } } },
  { name: "settings that choose nothing", type: 'import("dep").Held', files: { ...DEP, ...BY_CONDITION }, options: { moduleSuffixes: [""], customConditions: [], resolvePackageJsonExports: true, libReplacement: false, rootDirs: [".", "./src"], typeRoots: ["./node_modules/@types"] } },
  { name: "a condition of the package itself, as the module kind reads it", type: 'import("dep").Held', files: { ...DEP, "package.json": '{ "type": "module" }', "node_modules/dep/node.d.ts": "export type Held = 1\n", "node_modules/dep/package.json": JSON.stringify({ name: "dep", version: "1.0.0", type: "module", exports: { node: { types: "./node.d.ts" }, types: "./index.d.ts" } }) }, options: { module: "NodeNext", moduleResolution: "NodeNext" } },
  { name: "an import of the project that leads nowhere", type: "Tool", files: { "conf.ts": '// @ts-ignore\nimport "./style.css"\n// @ts-ignore\nimport "gone/style.css"\nexport {}\n' } },
  { name: "types by their name", type: "Tool", files: NODE_TYPES, options: { types: ["held"] } },
  { name: "a reference to types by their name", type: "Tool", files: { ...NODE_TYPES, "conf.ts": '/// <reference types="held" />\nexport {}\n' } },
  { name: "JSX", type: "Tool", files: { "c.tsx": "export const c = <a />\n", ...jsxOf("react") }, options: { jsx: "react-jsx" }, named: ["c.tsx"] },
  { name: "JSX of another package", type: "Tool", files: { "c.tsx": "export const c = <a />\n", ...jsxOf("preact") }, options: { jsx: "react-jsx", jsxImportSource: "preact" }, named: ["c.tsx"] },
  { name: "JSX for development", type: "Tool", files: { "c.tsx": "export const c = <a />\n", ...jsxOf("react") }, options: { jsx: "react-jsxdev" }, named: ["c.tsx"] },
]

const root = mkdtempSync(join(tmpdir(), "tsl-all-files-"))
afterAll(() => rmSync(root, { recursive: true, force: true }))

const project = (name: string, text: string, { type, files, options, linked, named, from = "pkg", asked = "" }: Way): string => {
  const dir = join(root, folderOf(name))
  const all = {
    "a.ts": text.replace(`import { asked } from "pkg"`, (line) => asked || line).replaceAll(`from "pkg"`, `from "${from}"`),
    "tsconfig.json": programConfig({ compilerOptions: { ...OPTIONS, ...options }, include: ["*.ts", "*.js"], ...(named === undefined ? {} : { files: named }) }),
    "node_modules/pkg/package.json": JSON.stringify({ name: "pkg", version: "1.0.0", type: "module", main: "./index.js", types: "./index.d.ts" }),
    "node_modules/pkg/index.js": PACKAGE_JS,
    "node_modules/pkg/index.d.ts": `${PACKAGE_TYPES}declare global { namespace PkgAll { namespace ByProject { type Held = Cell } } }\nexport declare const asked: () => ${type}\nexport declare const made: () => Cell\n`,
    ...files,
  }
  for (const [file, content] of Object.entries(all)) {
    mkdirSync(dirname(join(dir, file)), { recursive: true })
    writeFileSync(join(dir, file), content)
  }
  if (linked !== undefined) symlinkSync(join(dir, linked), join(dir, "node_modules", linked))
  return dir
}
const statusOf = async (dir: string): Promise<string> => {
  const { outcomes, program: { diagnostics } } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
  const { status } = outcomes.find(({ decl }) => decl.endsWith("#read"))!
  return status === "refused" && !diagnostics.some(({ code, message }) => code === "TSL-E244" && message.includes("The program calls a value that the source does not show, at ")) ? "refused for another reason" : status
}

/** The package says the truth. What the project imports as `asked` goes through a file of the project on the way: a declaration file says another thing there than the
 * file beside it, which is what runs. */
const SHIM = { "shim.js": 'export * from "pkg"\n' }
const through = (specifier: string): string => `import { asked } from "${specifier}"`
const PASSED_ON: readonly Way[] = [
  { name: "export { a as b } from", type: "Fn", files: { ...SHIM, "shim.d.ts": 'export { made as asked } from "pkg"\n' }, asked: through("./shim.js") },
  { name: "a declaration file that the settings do not take in", type: "Fn", files: { "t/shim.js": SHIM["shim.js"], "t/shim.d.ts": 'export { made as asked } from "pkg"\n' }, asked: through("./t/shim.js") },
  { name: "an import and an export", type: "Fn", files: { ...SHIM, "shim.d.ts": 'import { made } from "pkg"\nexport { made as asked }\n' }, asked: through("./shim.js") },
  { name: "two declaration files", type: "Fn", files: { ...SHIM, "shim.d.ts": 'export { asked } from "./more.js"\n', "more.d.ts": 'export { made as asked } from "pkg"\n' }, asked: through("./shim.js") },
  { name: "paths to a declaration file", type: "Fn", files: { "t/shim.d.ts": 'export { register, ref, plain, made as asked } from "../node_modules/pkg/index.js"\n' }, options: { paths: { pkg: ["./t/shim.d.ts"] } } },
  { name: "the own name of the project", type: "Fn", files: { ...SHIM, "shim.d.ts": 'export { made as asked } from "pkg"\n', "package.json": JSON.stringify({ name: "self", type: "module", exports: { ".": { types: "./shim.d.ts", default: "./shim.js" } } }) }, asked: through("self") },
  { name: "another package", type: "Fn", files: { ...SHIM, "shim.d.ts": 'export { asked } from "other"\n', "node_modules/other/index.d.ts": AS_PKG }, asked: through("./shim.js") },
  { name: "export *", type: "Fn", files: { ...SHIM, "shim.d.ts": 'export * from "other"\n', "node_modules/other/index.d.ts": AS_PKG }, asked: through("./shim.js") },
  { name: "export * in a source, of a declaration file", type: "Fn", files: { ...SHIM, "shim.d.ts": 'export * from "other"\n', "node_modules/other/index.d.ts": AS_PKG, "re.ts": 'export * from "./shim.js"\n' }, asked: through("./re.ts") },
  { name: "export * in two sources, of a declaration file", type: "Fn", files: { ...SHIM, "shim.d.ts": 'export * from "other"\n', "node_modules/other/index.d.ts": AS_PKG, "re.ts": 'export * from "./on.ts"\n', "on.ts": 'export * from "./shim.js"\n' }, asked: through("./re.ts") },
  { name: "export { a } in a source, of a declaration file", type: "Fn", files: { ...SHIM, "shim.d.ts": 'export { made as asked } from "pkg"\n', "re.ts": 'export { asked } from "./shim.js"\n' }, asked: through("./re.ts") },
  { name: "import a = b.c", type: "Fn", files: { ...SHIM, "shim.d.ts": 'import * as all from "pkg"\nexport import asked = all.made\n' }, asked: through("./shim.js") },
  { name: "a default export", type: "Fn", files: { "shim.js": 'export { asked as default } from "pkg"\n', "shim.d.ts": 'export { made as default } from "pkg"\n' }, asked: 'import asked from "./shim.js"' },
  { name: "export =", type: "Fn", files: { "shim.cjs": 'module.exports = require("pkg").asked\n', "shim.d.cts": 'import { made } from "pkg"\nexport = made\n' }, asked: 'import asked from "./shim.cjs"' },
  { name: "a default export of a name in a namespace, in a source", type: "Fn", files: { ...SHIM, "shim.d.ts": 'export * from "other"\n', "node_modules/other/index.d.ts": AS_PKG, "re.ts": 'import * as all from "./shim.js"\nexport default all.asked\n' }, asked: 'import asked from "./re.ts"' },
  { name: "a file under node_modules that the settings name", type: "Fn", files: { "node_modules/mine/package.json": '{ "name": "mine", "type": "module", "main": "./index.js", "types": "./index.d.ts" }', "node_modules/mine/index.js": SHIM["shim.js"], "node_modules/mine/index.d.ts": 'export { made as asked } from "pkg"\n' }, named: ["node_modules/mine/index.d.ts"], asked: through("mine") },
  { name: "a namespace", type: "Fn", files: { "shim.js": 'export * as all from "pkg"\n', "shim.d.ts": 'export * as all from "other"\n', "node_modules/other/index.d.ts": AS_PKG }, asked: 'import { all } from "./shim.js"\nconst asked = all.asked' },
  { name: "a type alias", type: "Fn", files: { ...SHIM, "shim.d.ts": `type Made = ${CELL}\nexport declare const asked: () => Made\n` }, asked: through("./shim.js") },
]
/** Each step stands in a source, which runs as it is written; or the declaration file passes on no value. */
const PASSED_ON_BY_SOURCES: readonly Way[] = [
  { name: "export { a } from", type: "Tool", files: { "re.ts": 'export { asked } from "pkg"\n' }, asked: through("./re.ts") },
  { name: "export *", type: "Tool", files: { "re.ts": 'export * from "pkg"\n' }, asked: through("./re.ts") },
  { name: "export *, beside another name of a declaration file", type: "Tool", files: { ...SHIM, "shim.d.ts": 'export { made } from "pkg"\n', "re.ts": 'export * from "pkg"\nexport { made as other } from "./shim.js"\n' }, asked: through("./re.ts") },
  { name: "export * in a circle", type: "Tool", files: { "re.ts": 'export * from "./on.ts"\nexport * from "pkg"\n', "on.ts": 'export * from "./re.ts"\n' }, asked: through("./re.ts") },
  { name: "an import and an export", type: "Tool", files: { "re.ts": 'import { asked as it } from "pkg"\nexport { it as asked }\n' }, asked: through("./re.ts") },
  { name: "a default export", type: "Tool", files: { "re.ts": 'import { asked } from "pkg"\nexport default asked\n' }, asked: 'import asked from "./re.ts"' },
  { name: "a declaration file that takes a type only", type: "Tool", files: { ...SHIM, "shim.d.ts": 'import type { Tool } from "pkg"\nexport type More = Tool\n', "conf.ts": 'import type { More } from "./shim.js"\nexport type Most = More\n' } },
]

describe("what a project declares for all files", () => {
  const dirs = new Map<string, string>()
  beforeAll(() => {
    for (const way of [...WAYS, ...PASSED_ON.map((way) => ({ ...way, name: `passed on: ${way.name}` }))]) dirs.set(way.name, project(way.name, ASKS, way))
  })

  it("changes the state in Node, where a package has its type from there", { timeout: 60_000 }, () => {
    const script = `const out = []
for (const at of JSON.parse(process.argv[1])) {
  const m = await import(at)
  try { m.evil(at) } catch {}
  for (let turn = 0; turn < 5 && m.read() === 1; turn++) await new Promise((done) => setTimeout(done, 10))
  out.push(m.read())
}
process.stdout.write(JSON.stringify(out))`
    const { code, stdout, stderr } = runCommand(process.execPath, ["--no-warnings", "--input-type=module", "--eval", script, JSON.stringify([...dirs.values()].map((dir) => pathToFileURL(join(dir, "a.ts")).href))])
    expect(code, stderr).toBe(0)
    expect(JSON.parse(stdout)).toEqual([...dirs].map(() => 2))
  })

  it.each(WAYS)("counts: $name", async ({ name }) => {
    expect(await statusOf(dirs.get(name)!)).toBe("refused")
  })

  /** The package says the truth there, or nothing: the setting alone gives the method. Without that of `pkg` itself, TypeScript reports the program. */
  it.each(WAYS.filter(({ options, type }) => options !== undefined && /dep|held\.js|gone/.test(type)))("is refused without the setting: $name", async (way) => {
    expect(await statusOf(project(`plain ${way.name}`, ASKS, { ...way, options: {} }))).toBe("refused")
  })

  /** The second program has the imports of the project in a short form (`packages-alone.ts`). One that means another file there is no agreement. */
  it("counts: an import that the short form changes", async () => {
    const exports = { import: { types: "./index.d.ts" }, require: { types: "./index.d.cts" } }
    const files = (attributes: string): Way["files"] => ({
      ...DEP, "node_modules/dep/index.d.cts": TRUTH, "node_modules/dep/package.json": JSON.stringify({ name: "dep", version: "1.0.0", type: "module", exports }),
      "conf.ts": `import type { Held } from "dep"${attributes}\nexport type More = Held\n`,
    })
    expect(await statusOf(project("changed", ASKS_NOTHING, { name: "", type: "Tool", files: files(' with { "resolution-mode": "require" }') }))).toBe("refused")
    expect(await statusOf(project("not changed", ASKS_NOTHING, { name: "", type: "Tool", files: files("") }))).toBe("extracted")
  })

  it.each(HARMLESS)("does not count: $name", async (way) => {
    expect(await statusOf(project(`harmless ${way.name}`, ASKS_NOTHING, way))).toBe("extracted")
  })

  it.each(PASSED_ON)("the project says it, on the way from the package: $name", async ({ name }) => {
    expect(await statusOf(dirs.get(`passed on: ${name}`)!)).toBe("refused")
  })

  /** What `comesFromPackage` and `packagesStandAlone` ask, lost at each place where it is asked: by a panic, or because the checker says nothing. */
  it.each(["passed on: export * in a source, of a declaration file", "paths: another package for that of the project, both of them used"])("a lost answer lets nothing through: %s", { timeout: 300_000 }, async (name) => {
    const asked: string[] = []
    const losing = async (at: number | undefined, fault: "none" | "panic"): Promise<string> => {
      let count = 0
      probeNativeReads(() => {
        const query = /\b(?:aliasedSymbol|symbolsAt|declaringFilesAt)\b/.exec(new Error().stack ?? "")?.[0]
        if (query === undefined) return undefined
        if (at === undefined) asked.push(query)
        if (count++ !== at) return undefined
        if (fault === "panic") throw new Error("injected checker panic")
        return "none"
      })
      return statusOf(dirs.get(name)!).finally(() => probeNativeReads(undefined))
    }
    expect(await losing(undefined, "none")).toBe("refused")
    expect(new Set(asked)).toEqual(new Set(["aliasedSymbol", "symbolsAt", "declaringFilesAt"]))
    for (const [at, query] of asked.entries()) for (const fault of ["none", "panic"] as const) expect(await losing(at, fault), `${query}, ${at} of ${asked.length}, ${fault}`).not.toBe("extracted")
  })

  it.each(PASSED_ON_BY_SOURCES)("the package says it, through sources: $name", async (way) => {
    expect(await statusOf(project(`by sources ${way.name}`, program(`void asked().use(at); void [${F}]`), way))).toBe("extracted")
  })
})
