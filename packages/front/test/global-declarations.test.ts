import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import { programConfig } from "./support/program-config.ts"
import { runCommand } from "../../../tests/support/run-command.mjs"

/** T-P6-537: what the project declares for all files leaves the methods of a package known where no package can mean it (`lower/packages-alone.ts`). */

const OPTIONS = { target: "ESNext", lib: ["ESNext", "DOM"], strict: true, module: "ESNext", moduleResolution: "bundler", noEmit: true, allowImportingTsExtensions: true, allowArbitraryExtensions: true, types: [] }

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

interface Row {
  readonly name: string
  readonly types: string
  readonly project: Readonly<Record<string, string>>
  readonly options?: object
}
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

const CONF = "typeof globalThis extends { readonly conf: infer C } ? C : object"
const NAMES = "declare namespace L { interface Held { readonly a: 1 } }\ndeclare namespace R { interface Held { readonly a: 1 } }"
const KEEPS_ITS_NAME = "typeof globalThis extends { readonly conf: 1 } ? L.Held : R.Held"
const over = (method: string): string => `export interface Over<A> { ${method}; readonly held?: A }`
/** Both programs find the method of the package at one declaration, and the project decides its type. */
const ANOTHER_TYPE: readonly Row[] = [
  { name: "the result", types: asks(`Over<${CONF}>`, over("value(x: string): A")), project: forAll("var conf: 1") },
  { name: "a parameter", types: asks(`Over<${CONF}>`, over("value(x: string, y?: A): unknown")), project: forAll("var conf: 1") },
  { name: "the type of this", types: asks("Over<typeof globalThis extends { readonly conf: infer C } ? C : unknown>", over("value(this: A, x: string): unknown")), project: forAll("var conf: object") },
  { name: "one of two overloads", types: asks(`Over<${CONF}>`, over("value(x: string): unknown; value(x: A): number")), project: forAll("var conf: 1") },
  { name: "what a type parameter extends", types: asks("Over<1>", over("value<B extends Conf>(x: string, y?: B): unknown")), project: forAll("type Conf = 1") },
  { name: "what a type parameter extends, by the object", types: asks(`Over<${CONF}>`, over("value<B extends A>(x: string, y?: B): unknown")), project: forAll("var conf: 1") },
  { name: "what a type parameter is without an argument", types: asks("Over<1>", over("value<B = Conf>(x: string): B")), project: forAll("type Conf = 1") },
  { name: "a default that waits for the argument of the object", types: asks(`Over<${CONF}>`, over("value<B = A>(x: string): B")), project: forAll("var conf: 1") },
  { name: "what the method says of its argument", types: asks("Over<1>", over("value(x: unknown): x is Conf")), project: forAll('type Conf = "a"') },
  { name: "a name that the project declares", types: asks("Over<1>", over("value(x: string): Conf")), project: forAll("interface Conf { readonly a: 1 }") },
  { name: "a name in a type that waits for its argument", types: asks("Over<1>", over("value<B>(x: string, y?: B): B extends Conf ? 1 : 2")), project: forAll("type Conf = 1") },
  { name: "a member of an object in place", types: asks(`Over<${CONF}>`, over("value(x: string): { readonly in: readonly A[] }")), project: forAll("var conf: 1") },
  { name: "a function in place", types: asks(`Over<${CONF}>`, over("value(x: string, f?: (a: A) => void): unknown")), project: forAll("var conf: 1") },
  { name: "a constructor in place", types: asks(`Over<${CONF}>`, over("value(x: string, m?: new (a: A) => object): unknown")), project: forAll("var conf: 1") },
  { name: "which of two type parameters", types: asks("Over<1>", over("value<B, C>(x: string, y?: readonly [B, C, typeof globalThis extends { readonly conf: 1 } ? B : C]): unknown")), project: forAll("var conf: 1") },
  { name: "the keys of which type parameter, that wait", types: asks("Over<1>", over("value<B, C>(x: string, y?: typeof globalThis extends { readonly conf: 1 } ? keyof B : keyof C): unknown")), project: forAll("var conf: 1") },
  { name: "a value under an index", types: asks(`Over<${CONF}>`, over("value(x: string): { readonly [k: string]: A }")), project: forAll("var conf: 1") },
  { name: "two types of one name", types: asks(`Over<${KEEPS_ITS_NAME}>`, `${NAMES}\n${over("value(x: string): A")}`), project: forAll("var conf: 1") },
  ...Object.entries({
    "a class, or what makes it": ["Kind", "typeof Kind"],
    "two parts of an enum": ["Few.a | Few.b", "Few.b | Few.c"],
    "an enum, or its object": ["Few", "typeof Few"],
    "any object, or any value": ["object", "{}"],
    "a list that can be written, or not": ["[1]", "readonly [1]"],
    "two texts": ['"1"', '"2"'],
    "a number, or its text": ["1", '"1"'],
    "an optional member": ["[a: 1]", "[a?: 1]"],
    "a list of two, or of any number": ["[1, 1]", "[1, ...1[]]"],
    "an object, or a namespace of its name": ["Held", "typeof Held"],
    "an object, or a function of its name": ["Made", "typeof Made"],
    "two parts of a type": ["Kind & { a: 1 }", "Kind & { b: 1 }"],
  }).map(([name, [there, alone]]): Row => ({ name, types: asks(`Over<typeof globalThis extends { readonly conf: 1 } ? ${there} : ${alone}>`, `export declare class Kind { readonly kind: 1 }\nexport declare enum Few { a, b, c }\nexport interface Held { readonly a: 1 }\nexport declare namespace Held { const b: 1 }\nexport interface Made { readonly a: 1 }\nexport declare function Made(): 1\n${over("value(x: string): A")}`), project: forAll("var conf: 1") })),
  ...Object.entries({ made: "a class", called: "a function with the name of an interface", instance: "an object of a class" }).map(([name, what]): Row => ({
    name: `${what}, in a function that has a type parameter`,
    types: asks(`Over<typeof globalThis extends { readonly conf: 1 } ? ReturnType<typeof import("./made.js").${name}<1>> : ReturnType<typeof import("./made.js").${name}<2>>>`, over("value(x: string): A")),
    project: forAll("var conf: 1"),
  })),
  // Alone it is one of these: three whose value has the type of its own name, and one that has a member which cannot be compared.
  ...["Math", "JSON", "Same", "Loose"].map((name): Row => ({
    name: `${name}, or a number`,
    types: asks(`Over<typeof globalThis extends { readonly conf: 1 } ? 1 : ${name}>`, `export interface Same { readonly s: 1 }\nexport declare const Same: Same\nexport interface Loose { readonly m: { [K in keyof Same]: 1 } }\n${over("value(x: string): A")}`), project: forAll("var conf: 1"),
  })),
  { name: "keys that wait for an argument", types: asks("Over<1>", over("value<B>(x: string, y?: B): keyof (B & Conf)")), project: forAll("interface Conf { readonly a: 1 }") },
  { name: "an object over keys that wait", types: asks("Over<1>", over("value<B>(x: string, y?: B): { [K in keyof B]: Conf }")), project: forAll("interface Conf { readonly a: 1 }") },
  { name: "the type of the object itself", types: asks("typeof globalThis extends { readonly conf: 1 } ? Self : More", "export interface Self { value(x: string): this }\nexport interface More extends Self { readonly more: 1 }"), project: forAll("var conf: 1") },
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

/** Settings that say what the library declares and what an optional member can be: the type of a method is the same with the second program only if they are. */
const ES2022 = { target: "ES2022", lib: ["ES2022"] }
const SETTINGS: readonly (Omit<Row, "project"> & { readonly options: object })[] = [
  { name: "a list, with an older library", types: asks("Over", "export interface Over { value(x: string): readonly string[] }"), options: ES2022 },
  { name: "a map, with an older library", types: asks("Over", "export interface Over { value(x: string): Map<string, number> }"), options: ES2022 },
  { name: "a list of bytes, with an older library", types: asks("Over", "export interface Over { value(x: string): Uint8Array }"), options: ES2022 },
  { name: "a list, with an older target and its own library", types: asks("Over", "export interface Over { value(x: string): readonly string[] }"), options: { target: "ES2022", lib: undefined } },
  { name: "a list, with a library that is older than the target", types: asks("Over", "export interface Over { value(x: string): readonly string[] }"), options: { target: "ESNext", lib: ["ES2022"] } },
  { name: "a member that is read under an index", types: asks("Over", "export declare const table: { readonly [k: string]: Tool }\nexport interface Over { value(x: string): typeof table.a }"), options: { noUncheckedIndexedAccess: true } },
  { name: "an optional member that cannot be undefined", types: asks("Over", "export interface Over { value(x: string, y?: { a?: string }): string | undefined }"), options: { exactOptionalPropertyTypes: true } },
]

/** Types that have no end when they are written out. Nothing is known of such a method, and the project is read to its end. */
const NO_END: Readonly<Record<string, string>> = {
  "a default that names its own function": "type F = <B = F>(x: string) => B",
  "a default that names its own object": "type F = { <B = F>(x: string): B }",
  "two defaults that name each other": "type F = <B = G>(x: B) => void\ntype G = <C = F>(x: C) => void",
  "a type that makes a new one at each step": "type F = Deep<1>\ntype Deep<A> = { readonly next: Deep<[A]> }",
}

/** Other ways out of the package to its method, which the second program has to find at the same place. */
const WAYS_OUT: Readonly<Record<string, { readonly types: string; readonly call: string; readonly expected?: string }>> = {
  "a name behind letters that are more than one byte": { types: "/** \u00e9 \u20ac \ud834\udd1e */ export declare const after: () => Tool; /* \ud834\udd1e */ export declare const last: () => Tool", call: "pkg.last().use(at)" },
  "a module that the package hands on under a name": { types: 'export * as ns from "./index.js"', call: "pkg.ns.plain().use(at)" },
  "a default export without a name": { types: "export default function (): Tool", call: "whole().use(at)" },
  "a member that a mapped type makes": { types: "export declare const many: () => { readonly [K in keyof Tool]: Tool[K] }", call: "pkg.many().use(at)", expected: "refused" },
  "a method that takes and gives what its object is made of": { types: "export interface Way<A> { then<B>(this: Way<A>, f: (a: A) => B | Way<B>, ...more: readonly [A?]): Way<B> }\nexport declare const way: () => Way<number>", call: "pkg.way().then((n) => n)" },
}

/** A package can have its source beside its declarations. */
const MADE = `export const made = <A>(a: A) => { class K { static readonly at: A = a; readonly k = 1 }; return K }
export const called = <A>(a: A) => { interface Q { readonly q: 1 }; function Q(): A { const q: Q = { q: 1 }; void q; return a }; return Q }
export const instance = <A>(a: A) => { class K { readonly k: A = a }; return new K() }
`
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
const project = (name: string, text: string, { types, project: own, options }: Row): string => write(name, {
  "a.ts": text,
  ...own,
  "tsconfig.json": programConfig({ compilerOptions: { ...OPTIONS, ...options }, include: ["*.ts"] }),
  "node_modules/pkg/package.json": JSON.stringify({ name: "pkg", version: "1.0.0", type: "module", main: "./index.js", types: "./index.d.ts" }),
  "node_modules/pkg/made.ts": MADE,
  "node_modules/pkg/index.js": PACKAGE_JS,
  "node_modules/pkg/index.d.ts": PACKAGE_TYPES + (types.includes("asked") ? types : types + asks("Tool")),
})
const readIn = async (dir: string): Promise<{ readonly status: string; readonly entries: readonly string[] }> => {
  const { outcomes, program: { modules, diagnostics } } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
  const { status } = outcomes.find(({ decl }) => decl.endsWith("#read"))!
  // Refused for the call that is not shown, and for nothing else.
  const isForAnother = status === "refused" && !diagnostics.some(({ code, message }) => code === "TSL-E244" && message.includes("The program calls a value that the source does not show, at "))
  const entries = modules.flatMap(({ assumptions }) => assumptions)
  // The short entry of `read` leads to the one that has the words.
  return { status: isForAnother ? "refused for another reason" : status, entries: entries.some(({ id }) => id === "a:unread-code.read.1") ? entries.flatMap(({ id, note }) => (id === "a:unread-code" ? [note ?? ""] : [])) : [] }
}
const statusOf = async (dir: string): Promise<string> => (await readIn(dir)).status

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

  it.each(ANOTHER_TYPE)("the project decides the type of the method: $name", async (row) => {
    expect(await statusOf(project(`type ${row.name}`, ASKS, row))).toBe("refused")
  })

  // So the rows above are refused for what the project says, and not for a form that nobody can compare.
  it.each(ANOTHER_TYPE.filter(({ name }) => !name.includes(" wait")))("the type of the method without the project: $name", async (row) => {
    expect(await statusOf(project(`alone ${row.name}`, ASKS, { ...row, project: {} }))).toBe("extracted")
  })

  it.each(FILLS_NOTHING_IN)("no package means it: $name", async (row) => {
    expect(await statusOf(project(row.name, NO_ASKING, row))).toBe("extracted")
  })

  it.each(Object.entries(NO_END))("a type without an end: %s", async (name, type) => {
    const types = asks("Over", `${type}\nexport interface Over { value(x: string, f?: F): unknown }`)
    expect(await statusOf(project(`end ${name}`, ASKS, { name, types, project: {} }))).toBe("refused")
  })

  it.each(SETTINGS)("the settings of the project: $name", async (row) => {
    for (const own of [{}, forAll("var __own: number | undefined")]) expect(await statusOf(project(`set ${row.name} ${Object.keys(own).length}`, ASKS, { ...row, project: own }))).toBe("extracted")
  })

  it.each(Object.entries(WAYS_OUT))("the way out of the package: %s", async (name, { types, call, expected = "extracted" }) => {
    const text = program(`void asked; ${call}; void [${F}]`).replace('import * as pkg from "pkg"', types.includes("export default") ? 'import whole, * as pkg from "pkg"' : 'import * as pkg from "pkg"')
    expect(await statusOf(project(`way ${name}`, text, { name, types, project: forAll("var __own: number | undefined") }))).toBe(expected)
  })

  it.each(WORD_OF_THE_PACKAGE)("the package gives its word: $name", async (row) => {
    const { status, entries } = await readIn(project(`word ${row.name}`, ASKS, row))
    expect(status).toBe("extracted")
    expect(entries).toEqual([expect.stringContaining("under the name of such a method the package hands on no function and no object that the project gave it. This is assumed too where a declaration of the project (`declare global`) decides which type of the package stands there.")])
    expect(entries).toEqual([expect.stringContaining("The program runs such code: the package `pkg` (")])
  })
})
