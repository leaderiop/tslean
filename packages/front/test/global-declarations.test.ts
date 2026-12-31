import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import { programConfig } from "./support/program-config.ts"
import { runCommand } from "../../../tests/support/run-command.mjs"

/** T-P6-537: what the project declares for all files leaves the methods of a package known where no package can mean it (`lower/global-declarations.ts`). */

const OPTIONS = { target: "ESNext", lib: ["ESNext", "DOM"], strict: true, module: "ESNext", moduleResolution: "bundler", noEmit: true, allowImportingTsExtensions: true, allowArbitraryExtensions: true, skipLibCheck: true, types: [] }

const PACKAGE_JS = `let kept
export const register = (v) => { kept = v }
export const ref = (value) => ({ value })
export const plain = () => ({ use: (x) => x })
export const asked = () => kept
export const takes = () => undefined
`
const PACKAGE_TYPES = `export interface Fn { (...args: unknown[]): unknown; new (...args: unknown[]): object }
export interface Cell { value(x: string): unknown }
export interface Marked extends Cell { readonly mark: 1 }
export interface Tool { use(x: string): unknown }
export declare const register: (v: unknown) => void
export declare const ref: (v: unknown) => { readonly value: Fn }
export declare const plain: () => Tool
type Typed<A> = 0 extends 1 & A ? never : [A] extends [never] ? never : A extends { readonly mark: 1 } ? A : never
export type TheMarked<G> = { [K in keyof G]-?: Typed<G[K]> }[keyof G]
`

const F = '(h as unknown as DD)[c]![c]!'
const program = (body: string): string => `import * as pkg from "pkg"
import { asked } from "pkg"
export const S: { readonly v: number } = { v: 1 }
export const read = (): number => S.v
type DD = { [k: string]: { [k: string]: (...args: any[]) => any } }
class C { readonly v: number; constructor(v: number) { this.v = v } }
const h = new C(1)
const c: string = ["con", "structor"].join("")
export const evil = (at: string): void => { const code = "imp" + "ort(" + JSON.stringify(at) + ").then((m) => { m.S.v = 2 })"; let f: any; ${body}; void \`\${Object.fromEntries([[["to", "String"].join(""), f]]) as any}\` }
`
/** The package says that its own method runs, and the project's word for it is what the package keeps: Function. */
const ASKS = program(`pkg.register(pkg.ref(${F})); f = asked().value(code)`)
const NO_ASKING = program(`void asked; void pkg.plain().use(at); void [${F}]`)

interface Row { readonly name: string; readonly types: string; readonly project: Readonly<Record<string, string>> }
const CELL = 'import("pkg").Cell'
const MARKED = 'import("pkg").Marked'
const asks = (type: string, before = ""): string => `${before}\nexport declare const asked: () => ${type}\n`
const forAll = (text: string): Readonly<Record<string, string>> => ({ "conf.ts": `export {}\ndeclare global { ${text} }\n` })

/** A package asks for what the project declares, and has its type from there. */
const FILLED_IN: readonly Row[] = [
  { name: "a variable, asked of the global object by its name", types: asks("typeof globalThis extends { readonly conf: infer C } ? C : Fn"), project: forAll(`var conf: ${CELL}`) },
  { name: "a variable, asked by an index", types: asks('(typeof globalThis)["conf"]'), project: forAll(`var conf: ${CELL}`) },
  { name: "a variable, asked by its name alone", types: asks("typeof conf"), project: forAll(`const conf: ${CELL}`) },
  { name: "a variable, asked through an alias", types: asks('G["conf"]', "type G = typeof globalThis"), project: forAll(`var conf: ${CELL}`) },
  { name: "a variable, asked with an escape in its name", types: asks("typeof c\\u006fnf"), project: forAll(`var conf: ${CELL}`) },
  { name: "a variable of a file that is no module", types: asks("typeof conf"), project: { "conf.d.ts": `declare var conf: ${CELL}\n` } },
  { name: "a function", types: asks("ReturnType<typeof conf>"), project: forAll(`function conf(): ${CELL}`) },
  { name: "all names of the global object", types: asks("TheMarked<typeof globalThis>"), project: forAll(`var conf: ${MARKED}`) },
  { name: "all names of the global object, by keyof", types: asks("{ [K in keyof typeof globalThis]: Typed<(typeof globalThis)[K]> }[keyof typeof globalThis]"), project: forAll(`var conf: ${MARKED}`) },
  { name: "all names of the window", types: asks("TheMarked<typeof window>"), project: forAll(`var conf: ${MARKED}`) },
  { name: "all names of the window of a document", types: asks('TheMarked<NonNullable<Document["defaultView"]>>'), project: forAll(`var conf: ${MARKED}`) },
  { name: "all names of the window, by the type of a window", types: asks('TheMarked<Window["window"]>'), project: forAll(`var conf: ${MARKED}`) },
  { name: "all names, by a member that is inferred", types: asks("Window extends { readonly window: infer G } ? TheMarked<G> : Fn"), project: forAll(`var conf: ${MARKED}`) },
  { name: "all names, by a variable of the package", types: asks("TheMarked<typeof host>", "declare global { var host: typeof globalThis }"), project: forAll(`var conf: ${MARKED}`) },
  { name: "all names, by a parameter of the package", types: asks("TheMarked<Parameters<typeof takes>[0]>", "export declare const takes: (g: typeof globalThis) => void"), project: forAll(`var conf: ${MARKED}`) },
  { name: "all names, by the window that a function of the package takes", types: asks('TheMarked<Parameters<typeof open>[0]["window"]>', "export declare const open: (at: Window) => void"), project: forAll(`var conf: ${MARKED}`) },
  { name: "all names, inferred whole", types: asks("typeof globalThis extends infer G ? TheMarked<G> : Fn"), project: forAll(`var conf: ${MARKED}`) },
  // Without the project the package says that its own method stands there.
  { name: "a method in the place of one of the package", types: asks("typeof globalThis extends { readonly conf: infer C } ? C : Cell"), project: forAll("var conf: { value(x: string): unknown }") },
  { name: "a type", types: asks("Conf"), project: forAll(`type Conf = ${CELL}`) },
  { name: "a type of a file that is no module", types: asks("Conf"), project: { "conf.d.ts": `type Conf = ${CELL}\n` } },
  { name: "a type, by the global object", types: asks("globalThis.Conf"), project: forAll(`type Conf = ${CELL}`) },
  { name: "a type, handed on under another name", types: asks("Other", "type Other = Conf"), project: forAll(`type Conf = ${CELL}`) },
  { name: "a type in a namespace", types: asks("Conf.Held"), project: forAll(`namespace Conf { type Held = ${CELL} }`) },
  { name: "an interface that the package merges", types: asks('Conf["cell"]', "declare global { interface Conf {} }"), project: forAll(`interface Conf { readonly cell: ${CELL} }`) },
  { name: "an interface of the library", types: asks('Window["cell"]'), project: forAll(`interface Window { readonly cell: ${CELL} }`) },
  { name: "a namespace that a module gives a global name", types: asks("Conf.Held"), project: { "conf.d.ts": `export type Held = ${CELL}\nexport as namespace Conf\n` } },
  { name: "a module that the package imports", types: asks('import("virtual:conf").Conf'), project: { "conf.d.ts": `declare module "virtual:conf" { export type Conf = ${CELL} }\n` } },
  { name: "a module that the package imports, by a pattern", types: asks('import("virtual:conf").Conf'), project: { "conf.d.ts": `declare module "virtual:*" { export type Conf = ${CELL} }\n` } },
  { name: "a global declaration inside a module", types: asks("Conf"), project: { "conf.d.ts": `declare module "own" { global { type Conf = ${CELL} } }\n` } },
  { name: "the package itself", types: asks('Conf["cell"]', "export interface Conf {}"), project: { "conf.ts": `export {}\ndeclare module "pkg" { interface Conf { readonly cell: ${CELL} } }\n` } },
]

/** The package says by itself that its own method stands there, and hands on an object of the project under that name. The entry assumes that a package does not
 * (EL-COMP-005 §2.1), whatever the project declares. */
const WORD_OF_THE_PACKAGE: readonly Row[] = [
  { name: "no declaration", types: asks("Cell"), project: {} },
  { name: "the project declares the type that stands there anyway", types: asks("typeof globalThis extends { readonly conf: infer C } ? C : Cell"), project: forAll(`var conf: ${CELL}`) },
  { name: "the project declares another type with the same method", types: asks("typeof globalThis extends { readonly conf: infer C } ? C : Marked"), project: forAll(`var conf: ${CELL}`) },
]

/** No package can mean it. The types of the package name the same words, and mean others by them. */
const FILLS_NOTHING_IN: readonly Row[] = [
  { name: "a variable with a name of its own", types: "", project: forAll("var __own: number | undefined") },
  { name: "a variable, beside a package that asks for others (@types/node)", types: "declare global { var host: typeof globalThis; var Blob: typeof globalThis extends { onmessage: any; Blob: infer T } ? T : Fn }", project: forAll("var __own: number | undefined") },
  { name: "a variable, beside a package that names types of the library (effect)", types: "export declare const at: (self: Date, window: { readonly size: number }) => globalThis.Date\nexport interface When extends globalThis.Date {}", project: forAll("var __own: number | undefined") },
  { name: "a variable, beside a package that opens a window (next)", types: "declare global { interface Window { __next: string } }\nexport declare const open: (at: Window) => void", project: forAll("var __own: number | undefined") },
  { name: "a type of its own", types: "", project: { "global.d.ts": "interface Own { readonly a: number }\n" } },
  {
    name: "the types of the routes that Next generates",
    types: "export interface PageProps { params?: Promise<any> }\nexport interface LayoutProps extends PageProps { children?: unknown }\nexport type Page<PageProps, P = PageProps> = (props: P) => { PageProps: PageProps }",
    project: { "routes.d.ts": "type AppRoutes = \"/\" | \"/news\"\ninterface PageProps<AppRoute extends AppRoutes> { params: Promise<AppRoute> }\ninterface LayoutProps<R extends AppRoutes> { params: Promise<R> }\n" },
  },
  { name: "a kind of file", types: "/** `import \"./a.css\"` */\nexport declare const path: string", project: { "css.d.ts": "declare module \"*.css\" { const text: string; export default text }\n" } },
  { name: "a module of the project", types: "", project: { "own.ts": "export interface Own { readonly a: number }\n", "more.ts": "export {}\ndeclare module \"./own.ts\" { interface Own { readonly b: number } }\n" } },
]

const root = mkdtempSync(join(tmpdir(), "tsl-for-all-files-"))
afterAll(() => rmSync(root, { recursive: true, force: true }))

const write = (name: string, files: Readonly<Record<string, string>>): string => {
  const dir = join(root, name.replaceAll(/\W/g, "-"))
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, file)), { recursive: true })
    writeFileSync(join(dir, file), text)
  }
  return dir
}
const project = (name: string, text: string, { types, project: own }: Row): string => write(name, {
  "a.ts": text,
  ...own,
  "tsconfig.json": programConfig({ compilerOptions: OPTIONS, include: ["*.ts"] }),
  "node_modules/pkg/package.json": JSON.stringify({ name: "pkg", version: "1.0.0", type: "module", main: "./index.js", types: "./index.d.ts" }),
  "node_modules/pkg/index.js": PACKAGE_JS,
  "node_modules/pkg/index.d.ts": PACKAGE_TYPES + (types.includes("asked") ? types : types + asks("Tool")),
})
const statusOf = async (dir: string): Promise<string> => {
  const { outcomes, program: { diagnostics } } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
  const { status } = outcomes.find(({ decl }) => decl.endsWith("#read"))!
  // Refused for the call that is not shown, and for nothing else.
  return status === "refused" && !diagnostics.some(({ code, message }) => code === "TSL-E244" && message.includes("The program calls a value that the source does not show, at ")) ? "refused for another reason" : status
}

describe("what the project declares for all files", () => {
  const dirs = new Map<string, string>()
  beforeAll(() => {
    for (const row of FILLED_IN) dirs.set(row.name, project(row.name, ASKS, row))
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
    expect(JSON.parse(stdout)).toEqual(FILLED_IN.map(() => 2))
  })

  it.each(FILLED_IN)("a package can mean it: $name", async ({ name }) => {
    expect(await statusOf(dirs.get(name)!)).toBe("refused")
  })

  it.each(FILLS_NOTHING_IN)("no package means it: $name", async (row) => {
    expect(await statusOf(project(row.name, NO_ASKING, row))).toBe("extracted")
  })

  it.each(WORD_OF_THE_PACKAGE)("the package gives its word: $name", async (row) => {
    expect(await statusOf(project(`word ${row.name}`, ASKS, row))).toBe("extracted")
  })
})
