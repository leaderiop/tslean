import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"

/* T-P6-813: a class with a getter in a union with a tag and in an intersection has the record of its fields. Every way to ask the value for the
 * getter is refused. `packages/translate/test/getter-of-a-variant.test.ts` runs what is accepted against Node. */

const HEAD = `class F { readonly tag = "f"; readonly v: number = 1; get fn(): () => number { return () => this.v } get m(): number | undefined { return 5 } get list(): readonly number[] { return [1] } }
class G { readonly tag = "g"; readonly fn: () => number = () => 3; readonly m?: number; readonly list: readonly number[] = [] }
class H { readonly tag = "h"; readonly w: number = 2 }
class FZ { readonly tag = "f"; readonly v: number = 1; readonly z: number = 4; get fn(): () => number { return () => this.v } get m(): number | undefined { return 5 } get list(): readonly number[] { return [1] } }
class SF extends F { readonly s: number = 3 }
class SetOnly { readonly tag = "s"; readonly v: number = 1; set m(n: number) { Math.abs(n) } }
class MV { readonly v: number = 1; get m(): number | undefined { return 5 } }
abstract class AbstractGetter { readonly tag = "a"; readonly v: number = 1; abstract get m(): number }
class AsField extends AbstractGetter { readonly m: number = 3 }
abstract class AbstractField { readonly tag = "a"; readonly v: number = 1; abstract readonly m: number }
class AsGetter extends AbstractField { get m(): number { return 3 } }
interface V { readonly v: number }
interface Z { readonly z: number }
type Asks = { readonly tag: "f"; readonly v: number; readonly m?: number | undefined } | { readonly tag: "h"; readonly w: number }
const asks = (p: Asks): number => (p.tag === "f" ? (p.m ?? 7) : p.w)
const askM = (p: { readonly v: number; readonly m?: number | undefined }): number => p.m ?? 7
`
const PROGRAMS: readonly (readonly [written: string, code: string | null])[] = [
  [`(r: F | H): number => (r.tag === "f" ? r.v : r.w)`, null],
  [`(c: F & Z): number => c.v + c.z`, null],
  [`(n: number): number => { const r: F | H = n > 0 ? new F() : new H(); return r.tag === "f" ? r.v : r.w }`, null],
  [`(r: F | H): number => (r.tag === "f" ? (r.m ?? 2) : 0)`, "TSL-E310"],
  [`(r: F | G): number => r.m ?? 2`, "TSL-E310"],
  [`(r: F | G): number => (r.m === undefined ? 1 : 2)`, "TSL-E310"],
  [`(r: F | G): number => (r.m ? 1 : 2)`, "TSL-E310"],
  [`(r: F | G): string => typeof r.m`, "TSL-E310"],
  [`(r: F | G | undefined): number => r?.m ?? 2`, "TSL-E310"],
  [`(r: F | G): number => r["m"] ?? 2`, "TSL-E310"],
  [`(r: F | G): number => r.list.length`, "TSL-E310"],
  [`(r: F | G): readonly number[] => [...r.list]`, "TSL-E310"],
  [`(r: F | G): number => { let n = 0; for (const x of r.list) n += x; return n }`, "TSL-E310"],
  [`(rs: readonly (F | G)[]): readonly (number | undefined)[] => rs.map((r) => r.m)`, "TSL-E310"],
  [`(r: F | G): number => r.fn()`, "TSL-E214"],
  [`(r: F | G): number => r["fn"]()`, "TSL-E214"],
  [`({ m }: F | G): number => m ?? 2`, "TSL-E214"],
  [`(c: F & Z): number => c.m ?? 2`, "TSL-E310"],
  [`(c: (F & Z) | undefined): number => c?.m ?? 2`, "TSL-E310"],
  [`(c: F & Z): number => c.list.length`, "TSL-E310"],
  [`(c: F & Z): number => c["m"] ?? 2`, "TSL-E214"],
  [`({ m }: F & Z): number => m ?? 2`, "TSL-E214"],
  [`(r: F | H): number => asks(r)`, "TSL-E305"],
  [`(): number => { const r: F | H = new F(); return asks(r) }`, "TSL-E305"],
  [`(c: F & Z): number => askM(c)`, "TSL-E305"],
  [`(): number => { const c: F & Z = new FZ(); return askM(c) }`, "TSL-E305"],
  [`(c: F & Z): string => JSON.stringify(c)`, "TSL-E305"],
  [`(r: F | H): readonly string[] => Object.keys(r)`, "TSL-E305"],
  // §6, *What this refuses too much*: each is right in JavaScript, and accepted with a copy of the own keys.
  [`(n: number): number => { const a: V = n < 0 ? new MV() : { v: n }; const b: V = n > 0 ? a : { v: n }; return askM(b) }`, "TSL-E305"],
  [`(n: number): number => { const a: V = n < 0 ? new MV() : { v: n }; const b: V = n > 0 ? a : { v: n }; return askM({ v: b.v }) }`, null],
  [`(n: number): number => { let a: V = new MV(); if (n > 0) a = { v: n }; const b: V = n > 0 ? a : { v: n }; return askM(b) }`, "TSL-E305"],
  [`(n: number): number => { let a: V = new MV(); if (n > 0) a = { v: n }; const b: V = n > 0 ? a : { v: n }; return askM({ ...b }) }`, null],
  [`(r: F | H): string => { const s = { ...r }; return s.tag }`, "TSL-E305"],
  [`(r: F | H): boolean => Object.hasOwn(r, "m")`, "TSL-E305"],
  [`(r: { readonly h: F | H }): { readonly h: Asks } => r`, "TSL-E305"],
  [`(r: readonly (F | H)[]): readonly Asks[] => r`, "TSL-E305"],
  [`(f: () => F | H): (() => Asks) => f`, "TSL-E305"],
  [`(r: SF | H): number => (r.tag === "f" ? (r.m ?? 2) : 0)`, "TSL-E310"],
  [`(r: SF | H): number => (r.tag === "f" ? r.v + r.s : 0)`, null],
  [`(r: SetOnly | H): number => (r.tag === "h" ? r.w : r.v)`, "TSL-E310"],
  // A field that implements an abstract getter is a field of the record; a getter that implements an abstract field is refused, as its class is.
  [`(c: AsField & Z): number => c.m + c.z`, null],
  [`(r: AsField | H): { readonly tag: "a"; readonly v: number; readonly m: number } | H => r`, null],
  [`(r: AsField | H): { readonly tag: "a"; readonly v: number; readonly m?: number } | H => r`, null],
  [`(r: AbstractGetter | H): number => (r.tag === "a" ? r.v : r.w)`, null],
  [`(r: AbstractGetter | H): number => (r.tag === "a" ? r.m : r.w)`, "TSL-E310"],
  [`(c: AbstractGetter & Z): number => c.m`, "TSL-E310"],
  [`(r: AbstractGetter | H): { readonly tag: "a"; readonly v: number; readonly m?: number } | H => r`, "TSL-E305"],
  [`(r: AsGetter | H): number => (r.tag === "a" ? r.v : r.w)`, "TSL-E310"],
  [`(c: AsGetter & Z): number => c.v`, "TSL-E310"],
  [`(r: F | H): boolean => "m" in r`, "TSL-E201"],
  [`(r: F | G, s: F | G): boolean => r === s`, "TSL-E303"],
]

const codes = memoInTests(async () => {
  const root = mkdtempSync(join(tmpdir(), "tsl-variant-getters-"))
  writeFileSync(join(root, "input.ts"), `${HEAD}${PROGRAMS.map(([written], i) => `export const f${i} = ${written}\n`).join("")}`)
  writeFileSync(join(root, "package.json"), `{"type":"module"}`)
  writeFileSync(join(root, "tsconfig.json"), programConfig({ compilerOptions: { target: "ESNext", lib: ["ESNext"], types: [], strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true }, files: ["input.ts"] }))
  const { outcomes } = await extractTypeValid(join(root, "tsconfig.json"), { repoRoot: root })
  return PROGRAMS.map((_, i) => outcomes.find(({ decl }) => decl === `v:input.ts#f${i}`)?.codes)
})

describe("the getter of a class in a union or an intersection (T-P6-813)", { timeout: 120_000 }, () => {
  it.each(PROGRAMS.map(([written, code], i) => [written, code, i] as const))("`%s`: %s", async (_, code, i) => {
    expect((await codes())[i]).toEqual(code === null ? [] : [code])
  })
})
