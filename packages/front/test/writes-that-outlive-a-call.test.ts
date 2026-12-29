import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import type { TsirFunction } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"
import { programConfig } from "./support/program-config.ts"

/* T-P6-565: the DRT gate runs the cases of a module one after the other in one thread, unless a function of it says that it
 * writes what outlives a call (`mutatesCaptures`). So each such write is refused, or the function says so: a silent one would
 * let a case change what a later one sees. */

const OTHER = `export const SHARED: { n: number } = { n: 0 }
let count = 0
export function bump(): number { count = count + 1; return count }
`
const HEAD = `import { SHARED, bump } from "./other.ts"
let total = 0
const cache: { n: number } = { n: 0 }
const list: number[] = [0]
`
/** Name, and the body of a function of `x: number` that gives a number. The front end refuses each of them today, so these rows are no check
 * of the flag (that is `tsir-walk.test.ts`): they turn red when one is let in without it. */
const LEAKS = {
  aVariable: "total = total + x; return total",
  aVariableCompound: "total += x; return x",
  aVariableStep: "total++; return x",
  aConstant: "cache.n = x; return x",
  anAlias: "const c = cache; c.n = x; return c.n",
  aLetAlias: "let c = cache; c.n = x; return c.n",
  aReboundAlias: "let c = { n: 1 }; c = cache; c.n = x; return c.n",
  anElement: "const l = list; l[0] = x; return x",
  aPush: "list.push(x); return list.length",
  aLoopName: "for (const c of [cache]) { c.n = x } return x",
  anotherModule: "SHARED.n = x; return x",
  anotherModuleAlias: "const s = SHARED; s.n = x; return s.n",
  aCall: "return bump() + x",
  ownAndShared: "let k = 0; k = k + x; total = total + k; return k",
} as const

/** Every form of a write to a local, or to a value under it: the function, and whether the write ends with the call, still counts, or
 * is refused. `counts` is the careful answer: no such write outlives a call. */
const FORMS: ReadonlyArray<readonly [string, "ends" | "counts" | `TSL-E${number}`]> = [
  ['export function letRebind(x: number): number { let k = 0; k = x; return k }', "ends"],
  ['export function letCompound(x: number): number { let k = 0; k += x; return k }', "ends"],
  ['export function letStep(x: number): number { let k = 0; k++; return k + x }', "ends"],
  ['export function letNoInit(x: number): number { let k: number; k = x; return k }', "ends"],
  ['export function letNullish(x: number): number { let k: number | undefined = undefined; k ??= x; return k }', "ends"],
  ['export function varRebind(x: number): number { var k = 0; k = x; return k }', "TSL-E231"],
  ['export function paramRebind(x: number): number { x = x + 1; return x }', "ends"],
  ['export function defaultParam(x: number, y: number = 1): number { y = y + x; return y }', "ends"],
  ['export function defaultLocal(b: { readonly n?: number }): number { let { n = 1 } = b; n = n + 1; return n }', "ends"],
  ['export function destructLet(b: Box): number { let { n } = b; n = n + 1; return n }', "ends"],
  ['export function destructAssign(b: Box): number { let n = 0; ({ n } = b); return n }', "TSL-E215"],
  ['export function arrayAssign(x: number): number { let a = 0; let b = 0; [a, b] = [x, a]; return a + b }', "TSL-E215"],
  ['export function restLocal(xs: readonly number[]): number { let [a, ...rest] = xs; rest = []; return (a ?? 0) + rest.length }', "TSL-E230"],
  ['export function forHead(x: number): number { let s = 0; for (let i = 0; i < 3; i++) { s = s + x } return s }', "ends"],
  ['export function forHeadOuter(x: number): number { let s = 0; let i = 0; for (i = 0; i < 3; i++) { s = s + x } return s }', "ends"],
  ['export function forOfConst(xs: readonly number[]): number { let s = 0; for (const q of xs) { s = s + q } return s }', "ends"],
  ['export function forOfLetRebind(xs: readonly number[]): number { let s = 0; for (let q of xs) { q = q + 1; s = s + q } return s }', "counts"],
  ['export function forOfOuter(xs: readonly number[]): number { let q = 0; for (q of xs) { } return q }', "TSL-E230"],
  ['export function forIn(b: { readonly [k: string]: number }): string { let s = ""; for (const k in b) { s = s + k } return s }', "TSL-E233"],
  ['export function catchRebind(x: number): number { let r = 0; try { if (x > 1) throw new Error("a"); r = 1 } catch (e) { e = 1; r = 2 } return r }', "counts"],
  ['export function args(x: number): number { arguments[0] = 5; return x }', "TSL-E210"],
  ['export function closureStays(xs: readonly number[]): readonly number[] { return xs.map((q) => { let k = q; k = k + 1; return k }) }', "ends"],
  ['export function closureWrites(xs: readonly number[]): number { let s = 0; xs.forEach((q) => { s = s + q }); return s }', "TSL-E302"],
  ['export function closureLeaves(x: number): () => number { let k = 0; return () => { k = k + x; return k } }', "TSL-E302"],
  ['export function closureReadsLeaves(x: number): () => number { let k = 0; k = x; return () => k }', "ends"],
  ['export function* gen(x: number): Generator<number> { let k = 0; k = k + x; yield k }', "TSL-E238"],
  ['export async function asyncLocal(x: number): Promise<number> { let k = 0; k = k + x; return k }', "ends"],
  ['export function fieldOfOwn(x: number): number { const c = { n: 0 }; c.n = x; return c.n }', "TSL-E314"],
  ['export function fieldOfFresh(x: number): Cell { let c: Cell = { n: x }; c.n = c.n + 1; return c }', "counts"],
  ['export function fieldOfShared(x: number): number { const c = shared; c.n = x; return c.n }', "TSL-E314"],
  ['export function elementOfOwn(x: number): number { const a = [0]; a[0] = x; return a.length }', "TSL-E314"],
  ['export function pushOwn(x: number): readonly number[] { const a: number[] = []; a.push(x); return a }', "ends"],
  ['export function shadow(x: number): number { let k = 1; { let k = 2; k = x; } k = k + 1; return k }', "ends"],
  ['export function switchLocal(x: number): number { let k = 0; switch (x) { case 1: k = 1; break; default: k = 2 } return k }', "ends"],
]
const nameOf = (text: string): string => /function\*? (\w+)/.exec(text)![1]!

describe("a write that outlives a call is refused or said (T-P6-565)", () => {
  let dir = ""
  beforeAll(() => {
    dir = realpathSync(mkdtempSync(join(tmpdir(), "tsl-outlives-")))
    writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { strict: true, target: "es2022", module: "nodenext", noEmit: true, allowImportingTsExtensions: true, types: [] }, include: ["*.ts"] }))
    writeFileSync(join(dir, "package.json"), '{ "type": "module" }')
    writeFileSync(join(dir, "other.ts"), OTHER)
    writeFileSync(join(dir, "input.ts"), HEAD + Object.entries(LEAKS).map(([name, body]) => `export function ${name}(x: number): number { ${body} }\n`).join("") +
      "export const aClosure = ((): ((x: number) => number) => { let hidden = 0; return (x: number): number => { hidden = hidden + x; return hidden } })()\n")
    writeFileSync(join(dir, "forms.ts"), `const shared: { n: number } = { n: 0 }\ninterface Box { readonly n: number }\ninterface Cell { n: number }\n${FORMS.map(([text]) => text).join("\n")}\n`)
  })
  afterAll(() => rmSync(dir, { recursive: true, force: true }))
  const extracted = memoInTests(async () => {
    const { program, outcomes } = await extractProgram("tsconfig.json", { repoRoot: dir })
    return {
      functions: new Map<string, TsirFunction>(program.modules.flatMap((m) => m.functions).map((f) => [f.name, f])),
      status: new Map(outcomes.map((o) => [o.decl.slice(o.decl.indexOf("#") + 1), [o.status, ...o.codes] as const])),
    }
  })

  it.each([...Object.keys(LEAKS), "aClosure"])("%s", { timeout: 60_000 }, async (name) => {
    const { functions, status } = await extracted()
    expect(status.get(name)).toBeDefined()
    expect(functions.get(name)?.effects.mutatesCaptures ?? "refused").not.toBe(false)
  })
  it.each(FORMS)("%s: %s", { timeout: 60_000 }, async (text, expected) => {
    const { functions, status } = await extracted()
    const effects = functions.get(nameOf(text))?.effects
    if (expected === "ends" || expected === "counts") expect([status.get(nameOf(text))![0], effects?.mutatesCaptures]).toEqual(["extracted", expected === "counts"])
    else expect(status.get(nameOf(text))).toEqual(["refused", expected])
  })
})
