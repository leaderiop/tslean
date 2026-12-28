import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"
import { shareChecker } from "./support/kept-checker.ts"

shareChecker()

/** T-P6-141: the record of a class holds its fields only. Converted to a record type with an optional member, an instance
 * whose class (or base) has a method or a get accessor of that name lost it: the translation filled the member with `none`,
 * and JavaScript finds it on the prototype. Such a flow is refused TSL-E305, of a fresh instance too. */

const OTHER = `export class Far {
  readonly n: number = 1
  inner(): number { return 1 }
}
`

const SRC = `import { Far } from "./other.ts"
export interface I { readonly n: number; readonly inner?: () => number }
export interface G { readonly n: number; readonly inner?: number }
export interface U { readonly n: number; readonly inner: (() => number) | undefined }
export interface Two { readonly n: number; readonly first?: number; readonly inner?: () => number }
export interface Box { readonly v: I }
export interface OptBox { readonly v?: I }
export interface Other { readonly n: number; readonly other?: () => number }
export class Opt { readonly n: number = 1; inner?(): number { return 1 } }
export class Req { readonly n: number = 1; inner(): number { return 1 } }
export class Get { readonly n: number = 1; get inner(): number { return this.n } }
export class Base { readonly n: number = 1; inner(): number { return 1 } }
export class Sub extends Base {}
export class GetSub extends Get {}
export class Lost { readonly n: number = 1; inner(): number { return eval("1") as number } }
export class Plain { readonly n: number = 1; static inner(): number { return 1 } }
export class Own { readonly n: number = 1; readonly inner: () => number = () => 1 }
export class Holder { readonly v: Req = new Req() }
export interface Gen<T> { readonly n: T }
export class HoldsGen { readonly o: Gen<number> = { n: 1 }; inner(): number { return 1 } }
export class TagA { readonly tag = "a"; readonly n: number = 1; inner(): number { return 1 } }
export type Tagged = { readonly tag: "a"; readonly n: number; readonly inner?: () => number } | { readonly tag: "b" }
export interface Must { readonly n: number; readonly inner: () => number }
const r = (i: I): boolean => i.inner === undefined
const g = (i: G): boolean => i.inner === undefined
const u = (i: U): boolean => i.inner === undefined
const t = (i: Two): boolean => i.inner === undefined
const o = (i: Other): boolean => i.other === undefined
const mk = (): Req => new Req()
const box = (b: Box): boolean => b.v.inner === undefined

export const optionalMethod = (): boolean => r(new Opt())
export const requiredMethod = (): boolean => r(new Req())
export const getter = (): boolean => g(new Get())
export const inheritedMethod = (c: Sub): boolean => r(c)
export const inheritedGetter = (c: GetSub): boolean => g(c)
export const refusedMethod = (): boolean => r(new Lost())
export const otherModule = (): boolean => r(new Far())
export const undefinedMember = (): boolean => u(new Req())
export const secondMember = (): boolean => t(new Req())

export const parameter = (c: Req): boolean => r(c)
export const functionResult = (): boolean => r(mk())
export function binding(): boolean { const i: I = new Req(); return i.inner === undefined }
export function exactLocal(): boolean { const c = new Req(); return r(c) }
export const returned = (): I => new Req()
export function assigned(): boolean { let i: I = { n: 1 }; i = new Req(); return i.inner === undefined }
export const choice = (b: boolean): I => (b ? new Req() : { n: 2 })
export const fallback = (i: I | undefined): I => i ?? new Req()
export const cast = (): boolean => (new Req() as I).inner === undefined
export const field = (): Box => ({ v: new Req() })
export const optionalField = (): OptBox => ({ v: new Req() })
export const spreadField = (b: Box): Box => ({ ...b, v: new Req() })
export const element = (): readonly I[] => [new Req()]
export const arrayValue = (): readonly I[] => { const cs = [new Req()]; return cs }
export const option = (b: boolean): I | undefined => (b ? new Req() : undefined)
export const optionCast = (b: boolean): I => (b ? new Req() : undefined) as I
export const lambdaResult = (ns: readonly number[]): readonly I[] => ns.map((): I => new Req())
export const callback = (ns: readonly number[]): readonly I[] => ns.map<I>(() => new Req())
export const functionValue = (): (() => I) => { const f = (): Req => new Req(); return f }
export const functionParameter = (): ((c: Req) => boolean) => r
export const nested = (): boolean => box(new Holder())
export const tuple = (): readonly [I] => [new Req()]
export const variant = (): Tagged => new TagA()
export const recordMember = (): string | I => new Req()
export const libraryArgument = (is: readonly I[]): readonly I[] => is.concat(new Req())
export const defaultValue = (i: I = new Req()): boolean => i.inner === undefined
export const CONSTANT: I = new Req()

export const absentMember = (): boolean => o(new Req())
export const absentBesideStatic = (): boolean => r(new Plain())
export const ownField = (): boolean => r(new Own())
export const sameClass = (): Req => new Req()
export const requiredMember = (): Must => new Req()
export const genericOfClassField = (): boolean => { const q: Gen<number> = { n: 1 }; return r(q) }
export const copy = (): I => ({ ...new Req() })
`

const FLAGS = { strict: true, noEmit: true, module: "nodenext", moduleResolution: "nodenext", target: "es2022", types: [], lib: ["es2022"], allowImportingTsExtensions: true }
const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

const extraction = memoInTests(async () => {
  const dir = mkdtempSync(join(tmpdir(), "tsl-optional-member-"))
  dirs.push(dir)
  writeFileSync(join(dir, "input.ts"), SRC)
  writeFileSync(join(dir, "other.ts"), OTHER)
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: FLAGS, files: ["input.ts", "other.ts"] }))
  return extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
})

/** Every refused flow and the path its finding names. */
const REFUSED: readonly (readonly [string, string])[] = [
  ["optionalMethod", "inner"],
  ["requiredMethod", "inner"],
  ["getter", "inner"],
  ["inheritedMethod", "inner"],
  ["inheritedGetter", "inner"],
  ["refusedMethod", "inner"],
  ["otherModule", "inner"],
  ["undefinedMember", "inner"],
  ["secondMember", "inner"],
  // The flow positions of T-P3-14, and the others `programFlows` lists that TypeScript can write.
  ["parameter", "inner"],
  ["functionResult", "inner"],
  ["binding", "inner"],
  ["exactLocal", "inner"],
  ["returned", "inner"],
  ["assigned", "inner"],
  ["choice", "inner"],
  ["fallback", "inner"],
  ["cast", "inner"],
  ["field", "v.inner"],
  ["optionalField", "v.inner"],
  ["spreadField", "v.inner"],
  ["element", "[].inner"],
  ["arrayValue", "[].inner"],
  ["option", "inner"],
  ["optionCast", "inner"],
  ["lambdaResult", "inner"],
  ["callback", "(result).inner"],
  ["functionValue", "(result).inner"],
  ["functionParameter", "(param 1).inner"],
  ["nested", "v.inner"],
  ["tuple", "[].inner"],
  ["variant", "inner"],
  ["recordMember", "inner"],
  ["libraryArgument", "inner"],
  ["defaultValue", "inner"],
  ["CONSTANT", "inner"],
]

describe("an instance whose prototype supplies an optional member (T-P6-141)", () => {
  it.each(REFUSED)("%s is refused TSL-E305 at `%s`", async (name, path) => {
    const { outcomes, exactnessFindings } = await extraction()
    const decl = `v:input.ts#${name}`
    expect(outcomes.find((row) => row.decl === decl)).toMatchObject({ status: "refused", codes: ["TSL-E305"] })
    const paths = exactnessFindings.filter((f) => f.decl === decl).map((f) => / reads `([^`]*)`, which the record of the value's class does not hold: a method or a get accessor of the class supplies it from the prototype /.exec(f.message)?.[1])
    expect(paths).toContain(path)
    // One finding per flow, not the excess-own-key one beside it.
    expect(paths).not.toContain(undefined)
  })

  it.each([
    ["absentMember", "the class has a method, not the member's"],
    ["absentBesideStatic", "a static method is not on the instance"],
    ["ownField", "the record holds the member"],
    ["sameClass", "no conversion"],
    ["copy", "a spread copies the own keys only"],
    ["genericOfClassField", "a generic record instantiated first by a class's field is declared at the class, and is not its record"],
    // The translator refuses this one (TSL-E512, no conversion): nothing is filled with `none`.
    ["requiredMember", "a required member"],
  ])("%s is extracted: %s", async (name) => {
    const { outcomes } = await extraction()
    expect(outcomes.find((row) => row.decl === `v:input.ts#${name}`)).toMatchObject({ status: "extracted", codes: [] })
  })

  it("Node finds the member on the prototype, and a spread does not copy it", () => {
    class Req {
      readonly n: number = 1
      inner(): number {
        return 1
      }
    }
    const absent = (i: { readonly n: number; readonly inner?: () => number }): boolean => i.inner === undefined
    expect([absent(new Req()), absent({ ...new Req() })]).toEqual([false, true])
  })
})
