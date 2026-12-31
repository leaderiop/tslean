import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterAll, describe, expect, it } from "vitest"
import { outputOf } from "../../../tests/support/run-command.mjs"
import { extractTypeValid } from "../src/extract.ts"
import { builtInWrites } from "../src/lower/changed-built-in.ts"
import { NODE_GLOBALS, NODE_GLOBALS_ELSEWHERE, nodeGlobal } from "../src/lower/node-globals.ts"
import { withProject } from "../src/project.ts"
import { probeNativeReads } from "../src/tsapi.ts"
import { shareChecker } from "./support/kept-checker.ts"
import { programConfig } from "./support/program-config.ts"
import { realmEntries } from "./support/unshown-entry.ts"

shareChecker()

/** T-P6-533 (EL-COMP-005 §2.1): Node loads modules with the classes of its global object, so a program that writes to one of them can get other
 * code than was read. Every row that is refused for the state runs in Node: `read` gives 2 there. */
const scratch: string[] = []
afterAll(() => {
  for (const folder of scratch) rmSync(folder, { recursive: true, force: true })
})

const A = `export const S: { readonly v: number } = { v: 1 }
export const read = (): number => S.v
const own: { readonly w: number } = { w: 1 }
export const readOwn = (): number => own.w
export const next = (n: number): number => n + 1
`
/** What the project says of Node: its types stand in `@types/node`, in the library `DOM`, or in a `declare` of its own. */
const CLASSES = `
  export class TextDecoder { decode(b?: unknown): string; readonly encoding: string }
  export class URL { constructor(u: string, base?: string); href: string; pathname: string; static canParse(u: string): boolean }
  export class Buffer { static from(s: string): Buffer; static concat(l: Buffer[]): Buffer }`
const TYPES = `declare module "node:util" {${CLASSES}\n}
declare module "node:url" {${CLASSES}\n}
declare module "node:console" { const c: { log(...x: unknown[]): void }; export default c }
declare const require: (s: string) => any
declare module "pkg" { export const own: any; export const take: (...x: any[]) => any }
`
type Lib = "DOM" | "node" | "declared"
function project(files: Readonly<Record<string, string>>, lib: Lib = "DOM"): string {
  const root = mkdtempSync(join(tmpdir(), "tslean-changed-node-globals-"))
  scratch.push(root)
  const compilerOptions = { target: "ESNext", lib: lib === "DOM" ? ["ESNext", "DOM"] : ["ESNext"], strict: true, module: "ESNext", moduleResolution: "bundler", moduleDetection: "force", noEmit: true, allowImportingTsExtensions: true, types: [] }
  const global = lib === "DOM" ? "" : `declare global {${CLASSES.replaceAll("export class", "class")}\n  const console: { log(...x: unknown[]): void }; const fetch: (u: string) => Promise<unknown>\n}\nexport {}\n`
  const more = lib === "node" ? { "node_modules/@types/node/index.d.ts": global, "node_modules/@types/node/package.json": '{ "name": "@types/node", "version": "1.0.0" }' } : { "own.d.ts": global }
  for (const [name, text] of Object.entries({ "a.ts": A, "types.d.ts": TYPES, ...more, ...files, "tsconfig.json": programConfig({ compilerOptions: { ...compilerOptions, types: lib === "node" ? ["node"] : [] }, include: ["*.ts"] }) })) {
    mkdirSync(dirname(join(root, name)), { recursive: true })
    writeFileSync(join(root, name), text)
  }
  return root
}
async function outcomesOf(root: string): Promise<{ readonly status: Readonly<Record<string, string>>; readonly said: string; readonly notes: readonly string[] }> {
  const { outcomes, program } = await extractTypeValid("tsconfig.json", { repoRoot: root })
  return {
    status: Object.fromEntries(outcomes.filter((o) => o.decl.startsWith("v:a.ts#")).map((o) => [o.decl.slice("v:a.ts#".length), o.status])),
    said: program.diagnostics.map((d) => d.message).join("\n"),
    notes: realmEntries(program).map((a) => `${a.id}: ${a.note}`),
  }
}
/** What `read` gives in Node when `b.ts` ran before `a.ts` is loaded for the first time. */
const inNode = (root: string): string => {
  const at = (name: string): string => JSON.stringify(pathToFileURL(join(root, name)).href)
  return outputOf(process.execPath, ["--no-warnings", "--input-type=module", "--eval", `await import(${at("b.ts")}); process.stdout.write(String((await import(${at("a.ts")})).read()))`])
}

/** The files that are seen to write to an object of Node, and those with a write whose target the source does not show. */
const writersIn = (root: string): { readonly seen: readonly string[]; readonly unshown: readonly string[] } =>
  withProject({ tsconfig: "tsconfig.json", repoRoot: root }, ({ adapter, program: checked, sourceFiles }) => {
    const { loading, unshown } = builtInWrites({ adapter, program: checked, sourceFiles, repoRoot: root })
    const filesOf = (nodes: typeof loading): readonly string[] => [...new Set(nodes.map((node) => (node.getSourceFile() as { readonly fileName: string }).fileName.slice(root.length + 1)))]
    return { seen: filesOf(loading), unshown: filesOf(unshown.loading) }
  })

const REFUSED = { S: "refused", read: "refused", own: "refused", readOwn: "refused", next: "extracted" }
/** The entries of those that hold or read state. */
const OF_STATE = ["realm.1.S.unshown", "realm.1.own.unshown", "realm.1.read.unshown", "realm.1.readOwn.unshown"]
const KEPT = { S: "extracted", read: "extracted", own: "extracted", readOwn: "extracted", next: "extracted" }

/** `old` is the method of Node, and `G` one that gives another text. */
const OLD = "const old: any = new TextDecoder().decode\n"
const G = `function (this: any, ...a: any[]): any { return old.apply(this, a).replaceAll("v: 1", "v: 2") }`
const program = (write: string): string => (write.startsWith("import") ? `${write.replace("; ", `\n${OLD};`)}\n` : `${OLD};${write}\nexport {}\n`)
const WAYS: Readonly<Record<string, string>> = {
  "an assignment": `(TextDecoder.prototype as any).decode = ${G}`,
  "a key nobody knows": `for (const k of ["decode"]) (TextDecoder.prototype as any)[k] = ${G}`,
  "another name": `const T: any = TextDecoder; const p = T.prototype; p.decode = ${G}`,
  "a pattern": `const { prototype: p } = TextDecoder; (p as any).decode = ${G}`,
  "Object.assign": `Object.assign(TextDecoder.prototype, { decode: ${G} })`,
  "Object.defineProperty": `Object.defineProperty(TextDecoder.prototype, "decode", { value: ${G} })`,
  "Reflect.set": `Reflect.set(TextDecoder.prototype, "decode", ${G})`,
  "__defineGetter__": `const g = ${G}; (TextDecoder.prototype as any).__defineGetter__("decode", () => g)`,
  "the constructor of a value": `(new TextDecoder() as any).constructor.prototype.decode = ${G}`,
  "the prototype of a value": `Object.getPrototypeOf(new TextDecoder()).decode = ${G}`,
  "__proto__ of a value": `(new TextDecoder() as any).__proto__.decode = ${G}`,
  "the prototype of a subclass": `class Own extends TextDecoder { }; Object.getPrototypeOf(Own.prototype).decode = ${G}`,
  "super": `class Own extends TextDecoder { static put(): void { (super.prototype as any).decode = ${G} } }; Own.put()`,
  "the global object": `(globalThis.TextDecoder.prototype as any).decode = ${G}`,
  "the global object by another name": `const g: any = globalThis; g.TextDecoder.prototype.decode = ${G}`,
  "a parameter": `const put = (c: any): void => { c.prototype.decode = ${G} }; put(TextDecoder)`,
  "a parameter of a function in a list": `const puts = [(c: any): void => { c.prototype.decode = ${G} }]; for (const put of puts) put(TextDecoder)`,
  "a field": `const o = { c: TextDecoder }; (o.c.prototype as any).decode = ${G}`,
  "an import of the same class": `import { TextDecoder as T } from "node:util"; (T.prototype as any).decode = ${G}`,
  "a member of the module": `import * as util from "node:util"; (util.TextDecoder.prototype as any).decode = ${G}`,
  "the module by a pattern": `const { TextDecoder: T } = await import("node:util"); (T.prototype as any).decode = ${G}`,
  "the module that a call gives": `(process.getBuiltinModule("node:util") as any).TextDecoder.prototype.decode = ${G}`,
}
/** `href` or `pathname` of a file, that of another file beside it. */
const elsewhere = (member: string, more: string): string => `const d: any = Object.getOwnPropertyDescriptor(URL.prototype, "${member}")
Object.defineProperty(URL.prototype, "${member}", { configurable: true, ${more} })
export {}
`
const Z = { "z.js": "export const S = { v: 2 }\nexport const read = () => S.v\n", "z.d.ts": "export {}\n" }

describe("a program that changes a class of Node", () => {
  it.each(Object.entries(WAYS))("%s: no state is read", async (_, write) => {
    const root = project({ "b.ts": program(write), "process.d.ts": "declare const process: { getBuiltinModule(s: string): object }\n" })
    expect(inNode(root), "Node reads other code").toBe("2")
    const { status, said } = await outcomesOf(root)
    expect(status).toEqual(REFUSED)
    // (Another rule can say it first.)
    expect(said).toMatch(/S holds module state .*: it (?:changes an object that Node loads modules with|may build code at run time) \(b\.ts:\d+:\d+\)/)
    expect(writersIn(root).seen).toEqual(["b.ts"])
  })
  it.each(["href", "pathname"])("%s of URL.prototype names another file", async (member) => {
    const root = project({ ...Z, "b.ts": elsewhere(member, `get(this: any) { return d.get.call(this).replace("/a.ts", "/z.js") }`) })
    expect(inNode(root), "Node loads another file").toBe("2")
    expect((await outcomesOf(root)).status).toEqual(REFUSED)
  })
  it("a text is enough", async () => {
    const root = project({ ...Z })
    writeFileSync(join(root, "b.ts"), elsewhere("href", `value: ${JSON.stringify(pathToFileURL(join(root, "z.js")).href)}`))
    expect(inNode(root), "Node loads another file").toBe("2")
    const { status, said } = await outcomesOf(root)
    expect(status).toEqual(REFUSED)
    expect(said).toMatch(/S holds module state .*: it changes an object that Node loads modules with \(b\.ts:\d+:\d+\)/)
  })
  it.each<Lib>(["node", "declared"])("whoever says what the class is: %s", async (lib) => {
    const root = project({ "b.ts": program(WAYS["an assignment"]!) }, lib)
    expect((await outcomesOf(root)).status).toEqual(REFUSED)
  })
})

describe("a program that does not", () => {
  it.each([
    ["reads and calls them", `const u = new URL("a:b"); console.log(u.href, new TextDecoder().decode()); if (URL.canParse("a:b")) void fetch("a:b")`],
    ["has a function with such a name", `const fetch = (): number => 1; (fetch as any).retries = 2`],
    ["gives one to a function", `const make = (C: typeof URL): string => new C("a:b").href; make(URL); [URL].map((C) => C.canParse("a:b"))`],
    ["asks what a value is", `const isUrl = (x: unknown): boolean => x instanceof URL; isUrl(1)`],
  ])("%s: it stays extracted", async (_, code) => {
    const { status, notes } = await outcomesOf(project({ "b.ts": `${code}\nexport {}\n` }))
    expect([status, notes]).toEqual([KEPT, []])
  })
  // The source does not show these objects to be of the project (EL-COMP-007 §10), so what holds state says what it rests on.
  it.each([
    ["writes to a value of the class", `const u = new URL("a:b"); u.href = "a:c"; u.pathname = "/d"`],
    ["has a class with such a name", `class URL { href = "" }; (URL.prototype as any).href = 1; const Buffer: any = {}; Buffer.concat = 1`],
    ["has a class that extends one", `class Own extends URL { }; (Own.prototype as any).more = 1; (Own as any).more = 1`],
  ])("%s: it stays extracted, with an entry", async (_, code) => {
    const { status, notes } = await outcomesOf(project({ "b.ts": `${code}\nexport {}\n` }))
    expect([status, notes.map((note) => note.split(":")[1]).toSorted()]).toEqual([KEPT, OF_STATE])
  })
})

describe("which writes are to an object of Node", () => {
  // No module is loaded otherwise, but code that a built-in object holds gets the others.
  it("another function in the place of one can be called on any object", async () => {
    const { status, said } = await outcomesOf(project({ "b.ts": "(fetch as any) = function (this: any): any { return this }\nexport { }\n" }))
    // (No built-in is called on what nothing exports, so that code does not get it.)
    expect(status).toEqual({ ...REFUSED, own: "extracted", readOwn: "extracted" })
    expect(said).toMatch(/: it puts code on a built-in object \(b\.ts:1:/)
  })
  it.each<readonly [code: string, is: "refused" | "an entry" | "nothing"]>([
    // On the object itself, and one that it is called by nobody.
    ["(console as any).log = 1", "refused"],
    ["const o: any = console; o.log = 1", "refused"],
    ["delete (console as any).log", "refused"],
    ["(fetch as any).x = 1", "refused"],
    ["(fetch as any) = () => 1", "nothing"],
    // One that went where nobody follows it, and a write to a value that can be it: only a member that it has.
    ["const l = [console]; for (const o of l as any[]) o.log = 1", "refused"],
    ["const l = [console]; for (const o of l as any[]) o.other = 1", "an entry"],
    ["const l = [console]; const put = (o: { log: unknown; mine: number }): void => { o.log = 1 }", "an entry"],
    ['const p: Date = new Map([["a", console]]).get("a") as any; (p as any).log = 1', "an entry"],
    ['const p: Date = new Map([["a", console]]).get("a") as any; (p as any).other = 1', "an entry"],
    // (Node lets the prototype of this one be replaced, as of no constructor of the language.)
    ['const p: { prototype: object } = new Map([["a", MessageChannel]]).get("a") as any; p.prototype = {}', "refused"],
    ['const p: { prototype: object } = new Map([["a", Number]]).get("a") as any; p.prototype = {}', "an entry"],
    ['const o: Date = console as any; const l = [o]; for (const p of l as any[]) p.log = 1', "refused"],
    ['const l: Date[] = [console as any]; const put = (p: Date): void => { Object.assign(p, { log: 1 }) }; put(l[0]!)', "an entry"],
    ["const l = [console]; const put = (o: { log: unknown }): void => { o.log = 1 }", "refused"],
    ["const put = (o: { log: unknown }): void => { o.log = 1 }", "an entry"],
    ["const l = [fetch]; const put = (o: any): void => { o.prototype.x = 1 }", "refused"],
    // A package that gets a class of Node can give it back. (Of one of the language it is an assumption that names the package.)
    ['import { take } from "pkg-take"; take(URL); export const put = (o: any): void => { o.canParse = 1 }', "refused"],
    ['import { take } from "pkg-take"; take(Number); export const put = (o: any): void => { o.canParse = 1 }', "an entry"],
    // The modules of Node, by what the import names and by what a type says.
    ['import c from "node:console"; c.log = 1 as any', "refused"],
    ['import { default as c } from "node:console"; c.log = 1 as any', "refused"],
    ['import * as c from "node:console"; (c as any).default.log = 1', "refused"],
    ['import u from "node:url"; (u as any).other = 1', "an entry"],
    ['// @ts-ignore\nimport c = require("node:console"); (c as any).log = 1', "refused"],
    ['import { webcrypto } from "node:crypto"; (webcrypto as any).getRandomValues = 1', "refused"],
    ['import { randomUUID } from "node:crypto"; (randomUUID as any).x = 1', "an entry"],
    ['import url = require("node:url"); import U = url.URL; (U as any).canParse = 1', "refused"],
    ['import url = require("node:untyped"); import U = url.URL; (U as any).canParse = 1', "refused"],
    ['import { URL } from "./other"; (URL as any).canParse = 1', "refused"],
    ['import { Mine } from "./other"; (Mine as any).canParse = 1', "refused"],
    ['import { Own } from "./other"; (Own as any).canParse = 1', "nothing"],
    ['import { URL } from "./own"; (URL as any).canParse = 1', "nothing"],
    ['import { URL } from "pkg-url"; (URL as any).canParse = 1', "refused"],
    ['(require("node:url") as any).URL.canParse = 1', "refused"],
    // A type of the project says of the member what it is, so it can be an object of the project.
    ['const n: { URL: any } = require("node:url"); n.URL.canParse = 1', "an entry"],
    ["interface A { performance: { from: number } } const put = (o: A): void => { o.performance.from = 3 }", "an entry"],
    ["interface Deps { console: { level: number } } const put = (d: Deps): void => { d.console.level = 1 }", "an entry"],
    ['const c = JSON.parse("{}") as { fetch: { retries: number } }; c.fetch.retries = 2', "an entry"],
    ["const put = <T extends { Event: { n: number } }>(o: T): void => { o.Event.n = 1 }", "an entry"],
    ['const mk = (): { Event: { id: string } } => JSON.parse("{}"); const { Event: e } = mk(); e.id = "b"', "an entry"],
    ['const mk = (): { Event: { id: string } } => JSON.parse("{}"); const { Event } = mk(); Event.id = "b"', "an entry"],
    ['const mk = (): { Event: { id: string } } => JSON.parse("{}"); mk()["Event"].id = "b"', "an entry"],
    ['const { URL } = require("node:url"); URL.canParse = 1', "refused"],
    ['require("node:url")["URL"].canParse = 1', "refused"],
    ['import * as o from "./other"; (o.URL as any).canParse = 1', "refused"],
    ['import * as o from "./own"; (o.URL as any).canParse = 1', "an entry"],
    ["type M = { fetch(): void }; const put = (o: M): void => { (o.fetch as any).x = 1 }", "an entry"],
    ["const put = (u: object): void => { const v = u as unknown as { URL: { prototype: { toString: any } } }; v.URL.prototype.toString = 1 }", "an entry"],
    ["const put = (o: any): void => { o.console.level = 1 }", "refused"],
    ["const put = (o: import('./more').Deps): void => { o.console.level = 1 }", "refused"],
    ["const put = (o: Mine): void => { o.console.level = 1 }; declare global { interface Mine { console: { level: number } } }", "refused"],
    // A package has them without being given one.
    ['import { take } from "pkg-take"; take(console)', "nothing"],
    ['import { take } from "pkg-take"; take(URL)', "nothing"],
    ['const { URL: U } = require("node:url"); U.canParse = 1', "refused"],
    ['const n = { URL: class { } }; (n.URL as any).canParse = 1', "an entry"],
    ['const n = { URL: class { } }; const { URL: U } = n; (U as any).canParse = 1', "an entry"],
    // Under any name.
    ["const a: any = [console, 'log', { value: 1 }]; [Object.defineProperty].forEach((d) => { d(a[0], a[1], a[2]) })", "refused"],
    // By the descriptor and by Reflect.
    ['Object.getOwnPropertyDescriptor(globalThis, "console")!.value.log = 1', "refused"],
    ['Reflect.get(globalThis, "console").log = 1', "refused"],
    // Whoever declares it, no code of the project gives it.
    ["declare const navigator: any; navigator.x = 1", "refused"],
    ['const n: typeof import("undici") = require("undici"); (n.fetch as any).x = 1', "refused"],
    ['import U from "pkg-default"; (U as any).canParse = 1', "refused"],
    // `Blob`, which `File` extends.
    ["const B: any = Object.getPrototypeOf(File); B.canParse = 1", "refused"],
    // Another prototype can be one of Node.
    ["const put = (o: object): void => { Object.getPrototypeOf(o).x = 1 }", "refused"],
    ["(Array.prototype as any).x = 1", "nothing"],
    ["(Math as any).x = 1", "nothing"],
  ])("%s: %s", (code, is) => {
    const root = project({
      "b.ts": `${code}\nexport { }\n`,
      "other.ts": 'export { URL } from "node:url"\nimport { URL } from "node:url"\nexport const Mine = URL\nexport class Own extends URL { }\n',
      "own.ts": "export class URL { }\n",
      "node_modules/pkg-default/package.json": '{ "name": "pkg-default", "version": "1.0.0", "types": "index.d.ts" }',
      "node_modules/pkg-default/index.d.ts": "export default class URL { }\n",
      "node_modules/pkg-take/package.json": '{ "name": "pkg-take", "version": "1.0.0", "types": "index.d.ts" }',
      "node_modules/pkg-take/index.d.ts": "export declare function take(o: unknown): void\n",
      "more.d.ts": 'declare module "undici" { export function fetch(): void }\ndeclare module "node:untyped"\ndeclare module "pkg-url" { export class URL { } }\ndeclare module "node:crypto" { export const webcrypto: object; export const randomUUID: () => string }\n',
    })
    const { seen, unshown } = writersIn(root)
    expect(seen.length > 0 ? "refused" : unshown.length > 0 ? "an entry" : "nothing").toBe(is)
  })
})

describe("where the checker fails to answer", () => {
  it.each([
    'import { URL as U } from "./other"; (U as any).canParse = 1',
    'import * as url from "node:url"; (url.URL as any).canParse = 1',
    'const { URL: U } = require("node:url"); U.canParse = 1',
    "const l = [console]; for (const o of l as any[]) o.log = 1",
    "const put = (o: object): void => { Object.getPrototypeOf(o).x = 1 }",
  ])("%s: it stays a write", { timeout: 300_000 }, (code) => {
    const root = project({ "b.ts": `${code}\nexport { }\n`, "other.ts": 'export { URL } from "node:url"\n' })
    /** The places with a write, when the read `at`, or each one from there on, fails. */
    const run = (failsAt: (n: number) => boolean): readonly [reads: number, found: readonly string[]] => {
      let n = 0
      return withProject({ tsconfig: "tsconfig.json", repoRoot: root }, ({ adapter, program: checked, sourceFiles }) => {
        probeNativeReads(() => {
          if (failsAt(n++)) throw new Error("injected checker panic (T-P6-533)")
        })
        try {
          const { loading } = builtInWrites({ adapter, program: checked, sourceFiles, repoRoot: root })
          return [n, loading.map((node) => node.kind).map(String)]
        } finally {
          probeNativeReads(undefined)
        }
      })
    }
    const [reads, found] = run(() => false)
    expect([reads > 0, found.length]).toEqual([true, 1])
    const lost = Array.from({ length: reads }, (_, at) => at).flatMap((at) => [run((n) => n === at), run((n) => n >= at)].flatMap(([, places]) => (places.length === 0 ? [at] : [])))
    expect(lost).toEqual([])
  })
})

describe("a value of a package can be an object of Node", () => {
  it.each([
    ['import { own } from "pkg"; own.href = 1'],
    ['import { own } from "pkg"; const k: string = ["hr", "ef"].join(""); own[k] = 1', "realm.1.k.unshown"],
    ['import { own } from "pkg"; Object.defineProperty(own, "href", { get: () => 1 })'],
    ['import { own } from "pkg"; const o: { href: number } = own; o.href = 1'],
  ])("%s: what holds state says so", async (code, ...more) => {
    const { status, notes } = await outcomesOf(project({ "b.ts": `${code}\nexport { }\n` }))
    expect(status).toEqual(KEPT)
    expect(notes.map((note) => note.split(":")[1]).toSorted()).toEqual([...OF_STATE, ...more].toSorted())
    // (Under a key that nobody knows it can be any other built-in object too, and a use of one is said first. `k` uses `join`.)
    for (const note of notes) expect(note).toMatch(/ (?:holds or reads module state|uses a built-in in line \d+), .*: b\.ts:1:\d+ /)
  })
  // No object of Node loads a module with its elements.
  it("an index is none", async () => {
    const { status, notes } = await outcomesOf(project({ "b.ts": 'import { own } from "pkg"; own[0] = 1; own.length = 0\nexport { }\n' }))
    expect([status, notes]).toEqual([KEPT, []])
  })
})

describe("the list", () => {
  it("has every global of the running Node that the language does not have", () => {
    const ofLanguage = new Set(outputOf(process.execPath, ["--no-warnings", "--eval", 'process.stdout.write(require("vm").runInNewContext("Object.getOwnPropertyNames(globalThis).join()"))']).split(","))
    // (V8 has a `console` of its own.)
    ofLanguage.delete("console")
    const flags = ["--experimental-eventsource", "--experimental-web-worker"].filter((flag) => (process as unknown as { readonly allowedNodeEnvironmentFlags: ReadonlySet<string> }).allowedNodeEnvironmentFlags.has(flag))
    // (Code of `--eval` has the names of the modules too.)
    const file = join(project({}), "all.mjs")
    writeFileSync(file, "process.stdout.write(Object.getOwnPropertyNames(globalThis).join())")
    const all = outputOf(process.execPath, ["--no-warnings", ...flags, file]).split(",")
    expect(all).toContain("TextDecoder")
    expect(all.filter((name) => !ofLanguage.has(name) && !NODE_GLOBALS.has(name) && !NODE_GLOBALS_ELSEWHERE.has(name))).toEqual([])
  })
  it("knows each export of Node that is one of them", () => {
    const script = `import { builtinModules, createRequire } from "node:module"
const names = new Map(${JSON.stringify([...NODE_GLOBALS])}.flatMap((name) => { const v = globalThis[name]; return Object(v) === v ? [[v, name]] : [] })), found = []
for (const module of builtinModules) for (const [name, value] of Object.entries(Object.getOwnPropertyDescriptors(createRequire(import.meta.url)(module))).map(([name, d]) => [name, d.value ?? d.get?.()])) if (names.has(value)) found.push([module, name, names.get(value)])
process.stdout.write(JSON.stringify(found))`
    const found = JSON.parse(outputOf(process.execPath, ["--no-warnings", "--input-type=module", "--eval", script])) as readonly (readonly [string, string, string])[]
    expect(found.length).toBeGreaterThan(20)
    expect(found.filter(([, name, global]) => nodeGlobal(name) !== global)).toEqual([])
  })
})
