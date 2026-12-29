import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { extractTypeValid } from "../../src/extract.ts"
import { programConfig } from "./program-config.ts"

/** T-P6-449: ways to write `o.x = 2` through a member of a built-in that is not called where it is named, by the reviewer obj-O1-rev-430. */
export const FORMS: Readonly<Record<string, string>> = {
  c_decl: `const { assign: p } = Object; p(o, { x: 2 })`, assignP: `let p!: typeof Object.assign; ({ assign: p } = Object); p(o, { x: 2 })`, shortP: `let assign!: typeof Object.assign; ({ assign } = Object); assign(o, { x: 2 })`,
  nested: `let p!: typeof Object.assign; ({ a: { assign: p } } = { a: Object }); p(o, { x: 2 })`, arrN: `let p!: typeof Object.assign; [{ assign: p }] = [Object]; p(o, { x: 2 })`, forN: `let p!: typeof Object.assign; for ({ assign: p } of [Object]) p(o, { x: 2 })`, compP: `const k = "assign"; let p!: typeof Object.assign; ({ [k]: p } = Object); p(o, { x: 2 })`,
  reflectGet: `const p = Reflect.get(Object, "assign") as typeof Object.assign; p(o, { x: 2 })`, aliasR: `const R = Reflect; const p = R.get(Object, "assign") as typeof Object.assign; p(o, { x: 2 })`, aliasG: `const g = Reflect.get; const p = g(Object, "assign") as typeof Object.assign; p(o, { x: 2 })`, globalR: `const p = globalThis.Reflect.get(Object, "assign") as typeof Object.assign; p(o, { x: 2 })`,
  descr: `const p = Object.getOwnPropertyDescriptor(Object, "assign")!.value as typeof Object.assign; p(o, { x: 2 })`, descrs: `const k: string = ["assign"][0]!; const p = Object.getOwnPropertyDescriptors(Object)[k]!.value as typeof Object.assign; p(o, { x: 2 })`,
  aliasO: `const O = Object; const { assign: p } = O; p(o, { x: 2 })`, param: `const f = ({ assign: p }: ObjectConstructor): void => { p(o, { x: 2 }) }; f(Object)`, inList: `const xs = [Object]; const k: string = "assign"; const p = (xs[0] as unknown as Record<string, typeof Object.assign>)[k]!; p(o, { x: 2 })`,
  ctorOf: `const O = ({}).constructor as ObjectConstructor; const k = ["assign"][0] as "assign"; const p = O[k]; p(o, { x: 2 })`, globalO: `const p = Object.getOwnPropertyDescriptor(globalThis, "Object")!.value as ObjectConstructor; const { assign: q } = p; q(o, { x: 2 })`, recordCast: `const t = Object as unknown as Record<string, typeof Object.assign>; const k: string = "assign"; const p = t[k]!; p(o, { x: 2 })`,
  valuesD: `const p = Object.values(Object.getOwnPropertyDescriptors(Object)).find((d) => (d.value as { name?: string } | undefined)?.name === "assign")!.value as typeof Object.assign; p(o, { x: 2 })`, protoSet: `const s = Object.getOwnPropertyDescriptor(Object.prototype, "__proto__")!; void s; const e = Object.entries({ x: 2 }); for (const [k, v] of e) (o as Record<string, number>)[k] = v`,
  json: `JSON.parse('{"x":2}', function (k, v) { if (k === "x") o.x = v as number; return v as unknown })`, mapCb: `const fs = [Object.assign]; fs[0]!(o, { x: 2 })`, viaClass: `class S { static f = Object.assign }; S.f(o, { x: 2 })`, dflt: `const f = (p = Object.assign): void => { p(o, { x: 2 }) }; f()`, arrProto: `const { push: p } = Array.prototype; void p; const { ["assign"]: q } = Object; q(o, { x: 2 })`,
  // A module of T-P6-441 until T-P6-457: `Object` in a literal is any code, which would hide the other modules of that project.
  takenValues: `const p = Object.values({ a: Object })[0]!; for (const k of ["assign"] as const) p[k](o, { x: 2 })`,
  // Every way to write a name, by the same reviewer.
  globalString: `const p = globalThis["Reflect"].get(Object, "assign") as typeof Object.assign; p(o, { x: 2 })`,
  globalStrings: `const p = globalThis["Reflect"]["get"](Object, "assign") as typeof Object.assign; p(o, { x: 2 })`,
  globalTemplate: `const p = globalThis[\`Reflect\`].get(Object, "assign") as typeof Object.assign; p(o, { x: 2 })`,
  globalStringAlias: `const R = globalThis["Reflect"]; const p = R.get(Object, "assign") as typeof Object.assign; p(o, { x: 2 })`,
  globalTwice: `const R = globalThis.globalThis.Reflect; const p = R.get(Object, "assign") as typeof Object.assign; p(o, { x: 2 })`,
  descrConst: `const g = "getOwnPropertyDescriptor" as const; const p = Object[g](Object, "assign")!.value as typeof Object.assign; p(o, { x: 2 })`,
  descrTemplate: `const g = \`getOwnPropertyDescriptor\` as const; const p = Object[g](Object, "assign")!.value as typeof Object.assign; p(o, { x: 2 })`,
  descrsConst: `const g = "getOwnPropertyDescriptors" as const; const k: string = "assign"; const d = Object[g](Object) as Record<string, PropertyDescriptor>; const p = d[k]!.value as typeof Object.assign; p(o, { x: 2 })`,
}

const OPTIONS = { strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true, noEmit: true, module: "nodenext", moduleResolution: "nodenext", target: "es2024", types: [] }

/** What the reader of a refused constant is refused for. These writers reach the prototype of `Object` or of every function too, so the reader
 * is refused itself: the member it reads can stand there (T-P6-490). Behind the others it is refused with its constant. */
const REACHES_A_PROTOTYPE: ReadonlySet<string> = new Set([
  "descrs", "valuesD", "protoSet", "read_assignedDefault", "read_bound", "read_listEveryDescriptor",
  "a reader of prototypes as an argument", "the prototype of Object, read by its name", "getOwnPropertyDescriptor by an element access, with such a key",
  "every descriptor of a function",
])
export const readerOf = (writer: string): string => (REACHES_A_PROTOTYPE.has(writer) ? "TSL-E244" : "TSL-E217")

export interface Extracted<M> {
  /** `extracted`, or the codes a declaration is refused with. */
  readonly verdict: (name: string) => string | undefined
  readonly note: (id: string) => string | undefined
  /** The module in Node. */
  readonly ran: M
}

/** The extraction of a program of one module, `input.ts`, and what Node makes of it. */
export async function extracted<M>(text: string): Promise<Extracted<M>> {
  const root = mkdtempSync(join(tmpdir(), "tsl-members-"))
  try {
    mkdirSync(join(root, "src"))
    writeFileSync(join(root, "package.json"), `{ "type": "module" }`)
    writeFileSync(join(root, "src/input.ts"), text)
    writeFileSync(join(root, "tsconfig.json"), programConfig({ compilerOptions: OPTIONS, files: ["src/input.ts"] }))
    const { outcomes, program } = await extractTypeValid(join(root, "tsconfig.json"), { repoRoot: root })
    const found = new Map(outcomes.map((o) => [o.decl.split("#")[1]!, o.status === "refused" ? o.codes.join() : o.status]))
    const notes = new Map<string, string>(program.modules.flatMap((m) => m.assumptions).map((a) => [a.id, a.note]))
    return { verdict: (name) => found.get(name), note: (id) => notes.get(id), ran: await import(/* @vite-ignore */ pathToFileURL(join(root, "src/input.ts")).href) as M }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}
