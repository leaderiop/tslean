// T-P6-766 (EL-COMP-005 §3): an optional field that also admits `null` crosses between Node and the model both ways. Real `tsc`, real Lean.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { compareProjectWithNode } from "../src/pipeline/against-node.ts"
import { buildProgramOracle } from "../src/pipeline/oracle-build.ts"
import { processToolchain, resolveLake } from "../src/lean/index.ts"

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
export const variant = (s: Shape): string => (s.k === "x" ? (s.p ?? "none") : "y")
`

describe("an optional field that also admits `null` against Node (T-P6-766)", () => {
  it("a missing key, `null` and a value go into the model and come back apart", { timeout: 600000 }, async () => {
    const dir = fresh()
    mkdirSync(join(dir, "src"))
    writeFileSync(join(dir, "src/fields.ts"), SOURCE)
    const tsconfig = join(dir, "tsconfig.json")
    writeFileSync(tsconfig, JSON.stringify({ compilerOptions: { strict: true, exactOptionalPropertyTypes: true, target: "esnext", module: "esnext", moduleResolution: "bundler", noEmit: true, types: [] }, include: ["src"] }))
    const r = await compareProjectWithNode({
      tsconfig, repository: REPO, work: fresh(), seed: 0x5eed0766, casesPerFunction: 200, timeoutMs: 8000,
      buildOracle: async (program, at) => buildProgramOracle(processToolchain(resolveLake()), program, at),
    })
    expect(r.trouble).toEqual([])
    const names = ["chain", "copied", "given", "isNull", "isUndefined", "loose", "orElse", "read", "updated", "variant"]
    expect(Object.fromEntries(r.declarations.map((d) => [d.id.replace(/.*#/, ""), d.verdict]))).toEqual(Object.fromEntries(names.map((name) => [name, "equal"])))
    for (const d of r.declarations) expect([d.id, d.returned > 100, (d.answers ?? 0) > 1]).toEqual([d.id, true, true])
  })
})
