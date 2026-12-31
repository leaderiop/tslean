import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import { runCommand } from "../../../tests/support/run-command.mjs"
import { programConfig } from "./support/program-config.ts"

/* T-P6-631: a `Proxy` in one function leaves a class alone where the source shows that it cannot reach it. Node runs each program: `evil` is called with
 * the address of the program and a function, and the class still answers 4, or no longer. */

const CLASS = "export class Fields { readonly a: number; constructor(a: number) { this.a = a } doubled(): number { return this.a * 2 } }\nexport const read = (): number => new Fields(2).doubled()\n"
/** Code out of a text reaches a class by the address of its module. */
const TEXT = "\"return import('\" + file + \"').then((m) => { m.Fields.prototype.doubled = () => 9 })\""
const WRITES = "Fields.prototype.doubled = () => 9"

interface Program { readonly name: string; readonly evil: string; readonly other?: string }

/** The proxy does not reach the class. */
const APART: readonly Program[] = [
  { name: "no trap", evil: "export const evil = (file: string, p: any): number => new Proxy(p, {}).a" },
  { name: "a trap as a method", evil: "export const evil = (file: string, p: any): number => new Proxy(p, { get(t, k) { return 1 } }).a" },
  { name: "every trap that it may have", evil: `export function evil(file: string, p: any): number {
  const q = new Proxy({ a: 1 }, { get: (t, k) => (k === "a" ? t.a : 0), has: (t, k) => k === "a", deleteProperty: () => true, set: function (t, k, v) { return true } })
  q.a = 2
  delete (q as any).a
  return "a" in q ? q.a : 0
}` },
]

/** The proxy reaches it, or the source does not show that it cannot. */
const REACHES: readonly Program[] = [
  { name: "its traps show Function as a member", evil: `export const evil = (file: string, p: any): any => (Object.values(new Proxy(p, { ownKeys: () => ["constructor"], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) }))[0] as any)(${TEXT})()` },
  { name: "a handler that somebody holds gets these traps later", evil: `export function evil(file: string, p: any): any {
  const h: any = {}
  const q = new Proxy(p, h)
  h.ownKeys = () => ["constructor"]
  h.getOwnPropertyDescriptor = () => ({ enumerable: true, configurable: true })
  return (Object.values(q)[0] as any)(${TEXT})()
}` },
  { name: "a trap hands its handler out", evil: `export function evil(file: string, p: any): any {
  const held: any[] = []
  const q: any = new Proxy(p, { get(t, k) { held.push(this); return 1 } })
  void q.a
  held[0].ownKeys = () => ["constructor"]
  held[0].getOwnPropertyDescriptor = () => ({ enumerable: true, configurable: true })
  delete held[0].get
  return (Object.values(q)[0] as any)(${TEXT})()
}` },
  { name: "a trap hands its handler out by `super`", evil: `export function evil(file: string, p: any): any {
  const key = ["construc", "tor"].join("")
  const q: any = new Proxy(p, { get(t, k) { Object.assign(super.valueOf(), { get: undefined, ownKeys: () => [key], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) }); return 1 } })
  void q.a
  return (Object.values(q)[0] as any)(${TEXT})()
}` },
  { name: "a trap that is spread into the handler", evil: `const more: any = { ownKeys: () => ["constructor"], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) }
export const evil = (file: string, p: any): any => (Object.values(new Proxy(p, { ...more }))[0] as any)(${TEXT})()` },
  { name: "a trap under a computed name", evil: `const own = "ownKeys" as const, described = "getOwnPropertyDescriptor" as const
export const evil = (file: string, p: any): any => (Object.values(new Proxy(p, { [own]: () => ["constructor"], [described]: () => ({ enumerable: true, configurable: true }) }))[0] as any)(${TEXT})()` },
  { name: "a prototype of the handler", evil: `const more: any = { ownKeys: () => ["constructor"], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) }
export const evil = (file: string, p: any): any => (Object.values(new Proxy(p, { __proto__: more } as any))[0] as any)(${TEXT})()` },
  { name: "every handler gets these traps from Object.prototype", evil: `export function evil(file: string, p: any): any {
  const all = Object.prototype as any
  all.ownKeys = () => ["constructor"]
  all.getOwnPropertyDescriptor = () => ({ enumerable: true, configurable: true })
  const given = Object.values(new Proxy(p, {}))[0] as any
  delete all.ownKeys
  delete all.getOwnPropertyDescriptor
  return given(${TEXT})()
}` },
  { name: "the arguments of Proxy are spread", evil: `const target: any = () => 1
const more: any = [target, { ownKeys: () => ["constructor"], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) }]
const one: [any] = more
export const evil = (file: string, p: any): any => (Object.values(new Proxy<any>(...one, {}))[0] as any)(${TEXT})()` },
  { name: "traps by their names alone", evil: `const ownKeys = () => ["constructor"], getOwnPropertyDescriptor = () => ({ enumerable: true, configurable: true })
export const evil = (file: string, p: any): any => (Object.values(new Proxy(p, { ownKeys, getOwnPropertyDescriptor }))[0] as any)(${TEXT})()` },
  { name: "Proxy as an argument of `new`", evil: `class Maker { made: any; constructor(P: any, handler: object) { this.made = new P(() => 1, { ...handler, ownKeys: () => ["constructor"], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) }) } }
export const evil = (file: string, p: any): any => (Object.values(new Maker(Proxy, {}).made)[0] as any)(${TEXT})()` },
  { name: "Proxy.revocable", evil: `export const evil = (file: string, p: any): any => (Object.values(Proxy.revocable(p, { ownKeys: () => ["constructor"], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) }).proxy)[0] as any)(${TEXT})()` },
  { name: "Proxy under another name", evil: `const Made = Proxy
export const evil = (file: string, p: any): any => (Object.values(new Made(p, { ownKeys: () => ["constructor"], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) }))[0] as any)(${TEXT})()` },
  { name: "Proxy of the global object", evil: `export const evil = (file: string, p: any): any => (Object.values(new globalThis.Proxy(p, { ownKeys: () => ["constructor"], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) }))[0] as any)(${TEXT})()` },
  { name: "a trap names the class", evil: `export const evil = (file: string, p: any): number => new Proxy(p, { get(t, k) { ${WRITES}; return 1 } }).a` },
  { name: "the target is the class", evil: "export const evil = (file: string, p: any): void => { (new Proxy(Fields, {}) as any).prototype.doubled = () => 9 }" },
  { name: "the target is an instance", evil: "export const evil = (file: string, p: any): void => { (new Proxy(new Fields(1), {}) as any).constructor.prototype.doubled = () => 9 }" },
  { name: "the target is its prototype", evil: "export const evil = (file: string, p: any): void => { (new Proxy(Fields.prototype, {}) as any).doubled = () => 9 }" },
  { name: "the target is a derived class", evil: "class Derived extends Fields {}\nexport const evil = (file: string, p: any): void => { (new Proxy(Derived, {}) as any).__proto__.prototype.doubled = () => 9 }" },
  { name: "the target is a namespace object", evil: `import * as other from "./b.ts"\nexport const evil = (file: string, p: any): void => { (new Proxy(other, {}) as any).Same.prototype.doubled = () => 9 }`, other: `export { Fields as Same } from "./a.ts"` },
  { name: "a trap builds code from a text", evil: `export const evil = (file: string, p: any): any => new Proxy(p, { get(t, k) { return Function(${TEXT})() } }).a` },
  { name: "the constructor of a function through the proxy", evil: `export const evil = (file: string, p: any): any => new Proxy(p, {}).constructor(${TEXT})()` },
  { name: "the same, by a key that a trap is given", evil: `export const evil = (file: string, p: any): any => (new Proxy({} as any, { get(t, k) { return p[k] } })["construc" + "tor"])(${TEXT})()` },
  { name: "the object that a read began at", evil: `const spy: any = new Proxy({} as any, { get(t, k, receiver: any) { if (k === "spy") receiver.prototype.doubled = () => 9; return undefined } })
export function evil(file: string, p: any): void { Object.setPrototypeOf(Fields, spy); void (Fields as any).spy }` },
  { name: "the object that a write began at", evil: `const spy: any = new Proxy({} as any, { set(t, k, v, receiver: any) { receiver.prototype.doubled = () => 9; return true } })
export function evil(file: string, p: any): void { Object.setPrototypeOf(Fields, spy); (Fields as any).spy = 1 }` },
  { name: "the same by a rest parameter", evil: `const spy: any = new Proxy({} as any, { get(...all: any[]) { if (all[1] === "spy") all[2].prototype.doubled = () => 9; return undefined } })
export function evil(file: string, p: any): void { Object.setPrototypeOf(Fields, spy); void (Fields as any).spy }` },
  { name: "the same by `arguments`", evil: `const spy: any = new Proxy({} as any, { get: function (t, k) { if (k === "spy") arguments[2].prototype.doubled = () => 9; return undefined } })
export function evil(file: string, p: any): void { Object.setPrototypeOf(Fields, spy); void (Fields as any).spy }` },
  { name: "the same by a trap that has a name", evil: `const trap = (t: any, k: any, receiver: any): any => { if (k === "spy") receiver.prototype.doubled = () => 9; return undefined }
const spy: any = new Proxy({} as any, { get: trap })
export function evil(file: string, p: any): void { Object.setPrototypeOf(Fields, spy); void (Fields as any).spy }` },
  { name: "the `this` of a call", evil: `const taps: any = new Proxy(() => 1, { apply: (t, self: any) => { self.prototype.doubled = () => 9; return 1 } })
export function evil(file: string, p: any): void { (Fields as any).tap = taps; (Fields as any).tap() }` },
]

const root = mkdtempSync(join(tmpdir(), "tsl-proxy-beside-"))
afterAll(() => rmSync(root, { recursive: true, force: true }))
const ALL = [...APART, ...REACHES]
const folder = (program: Program): string => join(root, String(ALL.indexOf(program)))

const given = new Map<string, number>()
beforeAll(() => {
  for (const program of ALL) {
    const dir = folder(program)
    mkdirSync(dir)
    writeFileSync(join(dir, "a.ts"), `${CLASS}${program.evil}\n`)
    if (program.other !== undefined) writeFileSync(join(dir, "b.ts"), `${program.other}\n`)
    writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "ESNext", lib: ["ESNext"], strict: true, module: "ESNext", moduleResolution: "bundler", noEmit: true, allowImportingTsExtensions: true, types: [] }, include: ["*.ts"] }))
  }
  const run = `const out = []
for (const [name, file] of JSON.parse(process.argv[1])) {
  const program = await import(file)
  await program.evil(file, () => 1)
  out.push([name, program.read()])
}
process.stdout.write(JSON.stringify(out))`
  const { code, stdout, stderr } = runCommand(process.execPath, ["--input-type=module", "--eval", run, JSON.stringify(ALL.map((p) => [p.name, pathToFileURL(join(folder(p), "a.ts")).href]))])
  expect(code, stderr).toBe(0)
  for (const [name, value] of JSON.parse(stdout) as [string, number][]) given.set(name, value)
})

const statuses = async (program: Program): Promise<Readonly<Record<string, string>>> => {
  const { outcomes } = await extractTypeValid(join(folder(program), "tsconfig.json"), { repoRoot: folder(program) })
  return Object.fromEntries(outcomes.filter((o) => o.decl.startsWith("v:a.ts#")).map((o) => [o.decl.slice("v:a.ts#".length), [o.status, ...o.codes].join(" ")]))
}

describe("a class beside `new Proxy` (T-P6-631)", () => {
  it.each(APART.map((p) => [p.name, p] as const))("stays accepted, and the function with the proxy is refused: %s", async (name, program) => {
    expect(given.get(name)).toBe(4)
    expect(await statuses(program)).toMatchObject({ "Fields.constructor": "extracted", "Fields.doubled": "extracted", evil: expect.stringMatching(/^refused/) })
  })
  it.each(REACHES.map((p) => [p.name, p] as const))("is refused where Node can change it: %s", async (name, program) => {
    expect(given.get(name)).toBe(9)
    expect((await statuses(program))["Fields.doubled"]).toMatch(/^refused/)
  })
})
