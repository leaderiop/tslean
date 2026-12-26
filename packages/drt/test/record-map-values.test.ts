import * as fc from "fast-check"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { toJson, typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirType } from "@ts-lean/tsir"
import { arbitraryFor } from "../src/arbitrary.ts"
import { openTsRunner } from "../src/tsrunner.ts"
import type { TsRunner } from "../src/tsrunner.ts"
import { recordings } from "../../translate/test/support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/* T-P2-143, T-P2-158: what DRT hands a `Record<string, V>` parameter. T-P2-143 found TSIR mapping `Record<string, V>`
 * and `Map<string, V>` to the same `map` type (T-P2-25), so a `map` parameter was generated, decoded and run as a JS `Map`
 * stand-in, and every read that could observe it was refused (`TSL-E214`). T-P2-158 marks the plain object's `map`
 * (`plain: true`): it is generated and decoded as a plain object, the reads are modelled, and an ES `Map` (no marker)
 * stays a `Map`. The plain-object codec, generator and runner rows are `record-plain-map-values.test.ts`. Fixed seed
 * (PROTOCOL §11.5). */

const SEED = 20261215
const RUNS = 40

const MAP: TsirType = { k: "map", key: { k: "str" }, value: { k: "num" } }
const PLAIN: TsirType = { k: "map", key: { k: "str" }, value: { k: "num" }, plain: true }
const codec = valueCodec(typeTable([]))

const TSCONFIG = JSON.stringify({
  compilerOptions: {
    strict: true,
    noUncheckedIndexedAccess: true,
    exactOptionalPropertyTypes: true,
    noEmit: true,
    allowImportingTsExtensions: true,
    module: "nodenext",
    moduleResolution: "nodenext",
    target: "es2022",
    skipLibCheck: true,
    types: [],
    lib: ["es2022"],
  },
  include: ["input.ts"],
})

const SOURCE = `
export function passThrough(m: Record<string, number>): Record<string, number> { return m }
export function wrap(m: Record<string, number>): { readonly inner: Record<string, number> } { return { inner: m } }
export function sizeKey(m: Record<string, number>): number { return m.size ?? -1 }
export function ownKey(m: Record<string, number>, k: string): number { return m[k] ?? 0 }
`

const dir = mkdtempSync(join(tmpdir(), "tsl-record-map-values-"))
writeFileSync(join(dir, "tsconfig.json"), TSCONFIG)
writeFileSync(join(dir, "input.ts"), SOURCE)
const runners: TsRunner[] = []
afterAll(() => {
  for (const r of runners) r.close()
  rmSync(dir, { recursive: true, force: true })
})

const samples = (ty: TsirType): unknown[] => fc.sample(arbitraryFor(ty, codec), { numRuns: RUNS, seed: SEED })

describe("a `Record<string, V>` parameter under DRT (T-P2-143, T-P2-158)", () => {
  it("an ES `Map` (`map` without the marker) is generated and decoded as a JS `Map`; a `Record` (`plain`) as a plain object", () => {
    for (const x of samples(MAP)) {
      expect(x).toBeInstanceOf(Map)
      expect(codec.decode(codec.encode(x, MAP), MAP)).toBeInstanceOf(Map)
    }
    for (const x of samples(PLAIN)) {
      expect(x).not.toBeInstanceOf(Map)
      expect(Object.getPrototypeOf(x)).toBe(Object.prototype)
      expect(Object.getPrototypeOf(codec.decode(codec.encode(x, PLAIN), PLAIN))).toBe(Object.prototype)
    }
  })

  it("the front marks the `Record` parameters `plain` and extracts the reads T-P2-143 refused", { timeout: 120000 }, async () => {
    const { outcomes, program } = await recorded(join(dir, "tsconfig.json"), { root: dir })
    const status = Object.fromEntries(outcomes.map((o) => [o.decl.split("#")[1], `${o.status}:${o.codes.join("+")}`]))
    expect(status).toMatchObject({ passThrough: "extracted:", wrap: "extracted:", sizeKey: "extracted:", ownKey: "extracted:" })
    for (const f of program.modules[0]!.functions) expect(f.params[0]!.type, f.name).toEqual(PLAIN)
  })

  it("Node, given the plain object, returns what the model returns for a pass-through and a field of a fresh record", { timeout: 120000 }, async () => {
    const runner = openTsRunner(join(dir, "input.ts"), { timeoutMs: 10000, isolation: "per-module" })
    runners.push(runner)
    const args = samples(PLAIN)
    const calls = args.flatMap((m) => [
      { exportName: "passThrough", kind: "function" as const, async: false, args: [m] },
      { exportName: "wrap", kind: "function" as const, async: false, args: [m] },
    ])
    const outcomes = await runner.run(calls)
    args.forEach((m, i) => {
      const expected = toJson(codec.encode(m, PLAIN))
      const pass = outcomes[2 * i]!
      const wrapped = outcomes[2 * i + 1]!
      expect(pass.k).toBe("returned")
      expect(wrapped.k).toBe("returned")
      if (pass.k !== "returned" || wrapped.k !== "returned") return
      expect(toJson(codec.encode(pass.value, PLAIN))).toEqual(expected)
      expect(toJson(codec.encode((wrapped.value as { inner: unknown }).inner, PLAIN))).toEqual(expected)
    })
  })

  it("the hazard T-P2-143 closed stays closed: on the plain object Node reads the key `size`, never an entry count", async () => {
    const runner = openTsRunner(join(dir, "input.ts"), { timeoutMs: 10000, isolation: "per-module" })
    runners.push(runner)
    const plain = codec.decode(codec.encode({ a: 1, b: 2 }, PLAIN), PLAIN)
    const sized = codec.decode(codec.encode({ size: 7 }, PLAIN), PLAIN)
    const [onPlain, onSized, ownOnPlain] = await runner.run([
      { exportName: "sizeKey", kind: "function", async: false, args: [plain] },
      { exportName: "sizeKey", kind: "function", async: false, args: [sized] },
      { exportName: "ownKey", kind: "function", async: false, args: [plain, "a"] },
    ])
    expect(onPlain).toMatchObject({ k: "returned", value: -1 })
    expect(onSized).toMatchObject({ k: "returned", value: 7 })
    expect(ownOnPlain).toMatchObject({ k: "returned", value: 1 })
  })
})
