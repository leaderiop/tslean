import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import { extractProgram } from "../src/index.ts"
import { programConfig } from "./support/program-config.ts"
import { runCommand } from "../../../tests/support/run-command.mjs"

/** T-P6-498: the reads under a key nobody knows, and the code that builds code, are looked for in all code of the project (`lower/project-code.ts`),
 * whoever imports it, whichever method holds it and whichever module is extracted. Each program changes `S` in Node. */

const REPO = join(dirname(fileURLToPath(import.meta.url)), "../../..")
const OPTIONS = { target: "ESNext", lib: ["ESNext", "DOM"], strict: true, module: "ESNext", moduleResolution: "bundler", noEmit: true, allowImportingTsExtensions: true, types: [] }

const STATE = `export const S: { readonly v: number } = { v: 1 }
export const read = (): number => S.v
`
const HIDDEN = `class C { readonly v: number; constructor(v: number) { this.v = v } }
const h = new C(1)
type DD = { [k: string]: { [k: string]: any } }
const c: string = ["con", "structor"].join("")
`
const CODE = `const code = "imp" + "ort(" + JSON.stringify(at) + ").then((m) => { m.S.v = 2 })"`
const RUN = "void `${{ toString: f } as any}`"
/** A call that the filter for visible calls does not see. */
const UNSEEN = `const o: any = Object.fromEntries([["replace", (h as unknown as DD)[c]![c]]]); const f = o.replace(code); ${RUN}`
const evil = (body: string): string => `export const evil = (at: string): void => { ${CODE}; ${body} }\n`
const PICK = `export class C { readonly v: number; constructor(v: number) { this.v = v } }
type F = (s: string) => number
export class Pick { pick(d: { [k: string]: F }, k: string): F | undefined { return d[k] } }
`
const byPick = (body: string): string => `export const evil = (at: string, p: { pick(d: any, k: string): any }, h: any): void => { ${CODE}; const c = ["con", "structor"].join(""); ${body} }\n`
const OF_ITS_OWN = `export const w = (x: any): any => { const q = { a: 1 }; return [(q as unknown as { [k: string]: object })["a".concat("b")]].length }\n`

interface Project {
  readonly files: Readonly<Record<string, string>>
  /** The places that the entry of `read` lists; `undefined`: `read` is refused. */
  readonly places: readonly string[] | undefined
  /** `evil` gets its values from its caller. */
  readonly given?: true
}
const PROJECTS: Readonly<Record<string, Project>> = {
  "a read in a file that imports nothing": { files: { "a.ts": STATE, "b.ts": HIDDEN + evil(UNSEEN) }, places: ["b.ts:5"] },
  "a read there, and one beside the state": { files: { "a.ts": STATE + OF_ITS_OWN, "b.ts": HIDDEN + evil(UNSEEN) }, places: ["a.ts:3", "b.ts:5"] },
  "two reads in one line": { files: { "a.ts": STATE, "b.ts": HIDDEN + evil(`const other = [(h as unknown as DD)[c]![c]]; void other.length; ${UNSEEN}`) }, places: ["b.ts:5"] },
  "a read in a file that imports the state": { files: { "a.ts": STATE, "b.ts": `import { S } from "./a.ts"\n` + HIDDEN + evil(`${UNSEEN}; void S.v`) }, places: ["b.ts:6"] },
  "a call in sight in a file that imports nothing": { files: { "a.ts": STATE, "b.ts": HIDDEN + evil(`const f = (h as unknown as DD)[c]![c](code); ${RUN}`) }, places: undefined },
  "Function by its name in a file that imports nothing": { files: { "a.ts": STATE, "b.ts": HIDDEN + evil(`const f = (h as any).constructor.constructor(code); ${RUN}`) }, places: undefined },
  "a read in a method that no code of the project names": { files: { "a.ts": STATE + PICK + byPick(`const o: any = Object.fromEntries([["replace", p.pick(p.pick(h, c), c)]]); const f = o.replace(code); ${RUN}`) }, places: ["a.ts:5"], given: true },
  "a read there, and another one": { files: { "a.ts": STATE + PICK + OF_ITS_OWN + byPick(`const o: any = Object.fromEntries([["replace", p.pick(p.pick(h, c), c)]]); const f = o.replace(code); ${RUN}`) }, places: ["a.ts:5", "a.ts:6"], given: true },
  "a read there, and a call in sight": { files: { "a.ts": STATE + PICK + byPick(`const o = { replace: p.pick(p.pick(h, c), c) }; const f = o.replace(code); ${RUN}`) }, places: undefined, given: true },
}

/** Declarations of many forms, about the state and not: the entry stands at exactly those that the reads alone would refuse. */
const SHAPES: Readonly<Record<string, string>> = {
  "b.ts": HIDDEN + evil(UNSEEN),
  "a.ts": `${STATE}export default S
export { S as S2 }
export function over(x: number): number
export function over(x: string): string
export function over(x: any): any { return x === S.v ? x : x }
export class St { static readonly t = { v: 1 }; static g(): number { return St.t.v } }
export class Cl { readonly m: number; constructor() { this.m = S.v }; get w(): number { return this.m }; s(): number { return S.v } }
export class Cl2 extends Cl { x(): number { return this.s() } }
export const mk = (): Cl => new Cl()
export const viaM = (x: Cl): number => x.s()
export const api = { get: (): number => S.v, z: 1 }
export const viaApi = (): number => api.get()
export type T = typeof S
export const idT = (t: T): number => t.v
export const arr: readonly number[] = [1, 2]
export const sum = (): number => arr.reduce((a, b) => a + b, 0)
const hid = { v: 5 }
export const rh = (): number => hid.v
export async function later(): Promise<number> { return S.v }
export const rgx = /a/
export const rt = (s: string): boolean => rgx.test(s)
export enum E { A = 1, B = 2 }
export const useE = (x: E): boolean => x === E.A
export function gen<A>(x: A): A { return x }
export const g1 = (): number => gen(S).v
export const pure = (n: number): number => n + 1
export const usesPure = (n: number): number => pure(n) + 1
`,
  "d.ts": `import * as ns from "./a.ts"
import df, { S2 as q, read } from "./a.ts"
export { sum as sm } from "./a.ts"
export const n1 = (): number => ns.S.v
export const n2 = (): number => df.v
export const n3 = (): number => q.v
export const n4 = [read]
export const n5 = (): number => n4.length
export const n8 = (f: () => number = read): number => f()
`,
}
/** A call in sight: with it the reads refuse. */
const IN_SIGHT = { "z.ts": `export const z = (d: { [k: string]: any }, k: string): unknown => d[k]("a")\n` }

const root = mkdtempSync(join(tmpdir(), "tsl-keyed-project-"))
afterAll(() => rmSync(root, { recursive: true, force: true }))
const write = (name: string, files: Readonly<Record<string, string>>): string => {
  const dir = join(root, name.replaceAll(/\W/g, "-"))
  mkdirSync(dir)
  for (const [file, text] of Object.entries(files)) writeFileSync(join(dir, file), text)
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: OPTIONS, include: ["*.ts"] }))
  return dir
}

type Extracted = Awaited<ReturnType<typeof extractProgram>>
const PREFIX = "a:keyed-reads."
/** The note of each entry, by the module and the name of its declaration. */
const entriesOf = ({ program }: Extracted): ReadonlyMap<string, string> =>
  new Map(program.modules.flatMap(({ path, assumptions }) => assumptions.filter(({ id }) => id.startsWith(PREFIX)).map(({ id, note }) => [`${path}#${id.slice(PREFIX.length).replace(/\.\d+$/, "")}`, note ?? ""] as const)))
const refusedOf = ({ outcomes }: Extracted): ReadonlySet<string> => new Set(outcomes.filter(({ status }) => status === "refused").map(({ decl }) => decl.replace(/^[a-z]+:/, "")))

describe("the keyed reads of all code of the project", () => {
  let changed: readonly number[] = []
  const dirs = new Map<string, string>()
  beforeAll(() => {
    for (const [name, { files }] of Object.entries(PROJECTS)) dirs.set(name, write(name, files))
    const runs = Object.entries(PROJECTS).map(([name, { files, given }]) => [pathToFileURL(join(dirs.get(name)!, "a.ts")).href, pathToFileURL(join(dirs.get(name)!, files["b.ts"] === undefined ? "a.ts" : "b.ts")).href, given === true])
    const script = `const out = []
for (const [state, code, given] of JSON.parse(process.argv[1])) {
  const { read } = await import(state), m = await import(code)
  try { given ? m.evil(state, new m.Pick(), new m.C(1)) : m.evil(state) } catch {}
  for (let turn = 0; turn < 100 && read() === 1; turn++) await new Promise((done) => setTimeout(done, 10))
  out.push(read())
}
process.stdout.write(JSON.stringify(out))`
    const { code, stdout, stderr } = runCommand(process.execPath, ["--input-type=module", "--eval", script, JSON.stringify(runs)])
    expect(code, stderr).toBe(0)
    changed = JSON.parse(stdout) as number[]
  })

  it("changes the state in Node, each of them", () => {
    expect(changed).toEqual(Object.keys(PROJECTS).map(() => 2))
  })

  it.each(Object.entries(PROJECTS))("%s: the same in the project and alone", async (name, { places }) => {
    const dir = dirs.get(name)!
    for (const alone of [{}, { onlyModule: "a.ts" }]) {
      const result = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir, ...alone })
      expect(refusedOf(result).has("a.ts#read")).toBe(places === undefined)
      expect(entriesOf(result).get("a.ts#read")?.split("ASSUMED): ")[1]?.split(". These are")[0]).toBe(places?.join(", "))
    }
  })

  it("gives the entry to exactly the declarations that the reads refuse where a call is in sight", async () => {
    const [free, strict] = [write("free", SHAPES), write("strict", { ...SHAPES, ...IN_SIGHT })]
    const now = await extractTypeValid(join(free, "tsconfig.json"), { repoRoot: free })
    const refused = refusedOf(await extractTypeValid(join(strict, "tsconfig.json"), { repoRoot: strict }))
    const lost = [...refused].filter((decl) => !decl.startsWith("z.ts") && !refusedOf(now).has(decl))
    expect(lost).toEqual(expect.arrayContaining(["a.ts#S", "a.ts#read", "a.ts#later", "d.ts#n2", "d.ts#n3", "d.ts#n5"]))
    expect([...entriesOf(now).keys()].sort()).toEqual(lost.sort())
    expect([...entriesOf(now).keys()]).not.toContain("a.ts#usesPure")
  })

  it("says of an extracted function that the model does not run what it builds or calls, and of another one that it is not extracted", async () => {
    const messageOf = async (name: string, first: string): Promise<string | undefined> => {
      const dir = write(name, { "a.ts": `${STATE}export function go(v: unknown, k: string): string { ${first}return Array.isArray(v) ? show(v[0][k]) : "no" }\nfunction show(v: unknown): string { return typeof v === "string" ? v : "" }\n` })
      const { program } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
      return program.diagnostics.find(({ code }) => code === "TSL-E244")?.message
    }
    expect(await messageOf("extracted", "")).toContain("state that code that go may build or call (a.ts:3:1) can write")
    expect(await messageOf("not-extracted", "const q: any = 1; void q; ")).toContain("state that the function go, which is not extracted (a.ts:3:1) can write")
  })

  it("says what is not looked at", async () => {
    const dir = dirs.get("a read in a file that imports nothing")!
    const note = entriesOf(await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })).get("a.ts#read")
    expect(note).toContain("None of the keyed reads listed here gives the built-in Function, or no code calls it with a text, and none gives a function or an object of Node that loads or runs code, such as `process`, `getBuiltinModule`, `mainModule`, `_load` or `createHook`")
    expect(note).toContain("the code of packages, files outside its configuration and code loaded at run time are not looked at")
  })

  // All of tempo is extracted four times, which takes about 30 s on a busy machine: the limit is there for a hang, not to measure speed.
  it("answers for a module of tempo alone as in the project, but for a name of another module", async () => {
    const tempo = join(REPO, "fixtures/generality/tempo@e80e7f2")
    const tsconfig = join(tempo, "tsconfig.ts-lean.json")
    const whole = await extractProgram(tsconfig, { repoRoot: tempo })
    let entries = 0
    for (const file of ["src/common.ts", "src/iso8601.ts", "src/sameDay.ts"]) {
      const alone = await extractProgram(tsconfig, { repoRoot: tempo, onlyModule: file })
      const accepted = alone.outcomes.filter(({ decl, status }) => status === "extracted" && decl.startsWith("v:")).map(({ decl }) => decl.slice(2))
      expect(accepted.filter((decl) => refusedOf(whole).has(decl))).toEqual([])
      expect(accepted.map((decl) => entriesOf(alone).get(decl))).toEqual(accepted.map((decl) => entriesOf(whole).get(decl)))
      entries += entriesOf(alone).size
      const other = alone.outcomes.filter(({ decl, status }) => status === "refused" && !refusedOf(whole).has(decl.replace(/^[a-z]+:/, "")))
      expect(other.filter(({ codes }) => !codes.includes("TSL-E213"))).toEqual([])
    }
    expect(entries).toBeGreaterThan(0)
  }, 120_000)
})
