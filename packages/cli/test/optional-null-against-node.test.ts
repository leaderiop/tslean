// T-P6-766 (EL-COMP-005 §3): an optional field that also admits `null` crosses between Node and the model both ways. Real `tsc`, real Lean.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { compareProjectWithNode } from "../src/pipeline/against-node.ts"
import { buildProgramOracle } from "../src/pipeline/oracle-build.ts"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean")

const REPO = resolve(import.meta.dirname, "../../..")
const dirs: string[] = []
const fresh = (): string => {
  const dir = mkdtempSync(join(tmpdir(), "tsl-optional-null-"))
  dirs.push(dir)
  return dir
}
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

const SOURCE = `export interface P { readonly precision?: number | null; readonly local?: boolean }
export interface R { readonly n: number; readonly next?: R | null }
export type Shape = { readonly k: "x"; readonly p?: string | null } | { readonly k: "y" }
export const read = (p: P): number | null | undefined => p.precision
export const isNull = (p: P): boolean => p.precision === null
export const isUndefined = (p: P): boolean => p.precision === undefined
export const loose = (p: P): boolean => p.precision == null
export const orElse = (p: P): number => (p.precision != null ? p.precision : 7)
export const copied = (p: P): P => ({ ...p })
export const updated = (p: P): P => ({ ...p, precision: null })
export const given = (n: number | null): P => ({ precision: n })
export const chain = (r: R): number => (r.next === null ? -1 : r.next === undefined ? -2 : r.next.n)
export const defaulted = (n: number | null, k: boolean): number | null => { const { v = 5 } = k ? { v: n } : { v: 4 }; return v }
export const variant = (s: Shape): string => (s.k === "x" ? (s.p ?? "none") : "y")
`

/** Where a spread writes `undefined`, the model has one value for the key with `undefined` and for the missing key: it must not keep the 5. */
const UNDEFINED = `export interface U { readonly n?: number | null | undefined }
export const written = (p: U): U => ({ ...p, n: undefined })
export const conditional = (k: boolean): U => ({ n: 5, ...(k ? { n: undefined } : {}) })
export const reread = (p: U): boolean => { const u: U = { ...p }; return u.n === undefined }
`

/** Each function of `source` against Node. `oracleOf`: the program that Lean gets, where it is not the one that Node runs. */
async function against(source: string, exact: boolean, oracleOf: (modules: readonly TsirModule[]) => readonly TsirModule[] = (modules) => modules) {
  const dir = fresh()
  mkdirSync(join(dir, "src"))
  writeFileSync(join(dir, "src/fields.ts"), source)
  const tsconfig = join(dir, "tsconfig.json")
  writeFileSync(tsconfig, JSON.stringify({ compilerOptions: { strict: true, exactOptionalPropertyTypes: exact, target: "esnext", module: "esnext", moduleResolution: "bundler", noEmit: true, types: [] }, include: ["src"] }))
  const r = await compareProjectWithNode({
    tsconfig, repository: REPO, work: fresh(), seed: 0x5eed0766, casesPerFunction: 200, timeoutMs: 8000,
    buildOracle: async (program, at) => buildProgramOracle(processToolchain(resolveLake()), { ...program, modules: oracleOf(program.modules) }, at),
  })
  return { ...r, verdicts: Object.fromEntries(r.declarations.map((d) => [d.id.replace(/.*#/, ""), d.verdict])) }
}
const all = (names: readonly string[], verdict: string): Record<string, string> => Object.fromEntries(names.map((name) => [name, verdict]))
const NAMES = ["chain", "copied", "defaulted", "given", "isNull", "isUndefined", "loose", "orElse", "read", "updated", "variant"]

describe("an optional field that also admits `null` against Node (T-P6-766)", () => {
  it("a missing key, `null` and a value go into the model and come back apart", { timeout: 600000 }, async () => {
    const r = await against(SOURCE, true)
    expect(r.trouble).toEqual([])
    expect(r.verdicts).toEqual(all(NAMES, "equal"))
    for (const d of r.declarations) expect([d.id, d.returned > 100, (d.answers ?? 0) > 1]).toEqual([d.id, true, true])
  })

  it("control: the run finds an emission that takes `null` for the missing key, in a test and in a result", { timeout: 600000 }, async () => {
    // Lean gets the body of the function on the right.
    const wrong: Readonly<Record<string, string>> = { isNull: "isUndefined", isUndefined: "isNull", loose: "isNull", updated: "copied" }
    const r = await against(SOURCE, true, (modules) => modules.map((m) => ({
      ...m, functions: m.functions.map((f) => (wrong[f.name] === undefined ? f : { ...f, body: m.functions.find((g) => g.name === wrong[f.name])!.body })),
    })))
    expect(r.verdicts).toEqual({ ...all(NAMES, "equal"), ...all(Object.keys(wrong), "different") })
  })

  it.each([
    [true, "equal"],
    [false, "not-run"],
  ])("a spread that writes `undefined` leaves no earlier value (exactOptionalPropertyTypes %s)", { timeout: 600000 }, async (exact, conditional) => {
    const r = await against(UNDEFINED, exact)
    expect(r.trouble).toEqual([])
    // With the flag off `conditional` is refused: a key of its spread may hold `undefined` or be missing.
    expect(r.verdicts).toEqual({ conditional, reread: "equal", written: "equal" })
  })
})
