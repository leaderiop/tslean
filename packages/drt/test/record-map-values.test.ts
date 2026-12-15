import * as fc from "fast-check"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { toJson, typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirType } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { arbitraryFor } from "../src/arbitrary.ts"
import { openTsRunner } from "../src/tsrunner.ts"
import type { TsRunner } from "../src/tsrunner.ts"

/* T-P2-143: what DRT hands a `Record<string, V>` parameter. TSIR maps `Record<string, V>` and `Map<string, V>` to the
 * same `map` type (T-P2-25) and carries no TypeScript type, so DRT cannot tell the two apart: a `map` parameter is
 * generated, decoded and run as a JS `Map` (the form the model holds). T-P2-158 adds the plain-object marker; until
 * then the skip is named at the source: every read that would see the difference (`m[k]`, `m.k`, `m?.[k]`, `m?.k`,
 * `m.size` of a `Record`) is refused by the front end (`TSL-E214`, T-P2-143), so no declaration that reads a
 * `Record` parameter reaches the oracle or Node, and what does (a `Record` passed through) cannot observe the stand-in.
 * Fixed seed (PROTOCOL §11.5). */

const SEED = 20261215
const RUNS = 40

const MAP: TsirType = { k: "map", key: { k: "str" }, value: { k: "num" } }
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

const samples = (): unknown[] => fc.sample(arbitraryFor(MAP, codec), { numRuns: RUNS, seed: SEED })

describe("a `Record<string, V>` parameter under DRT (T-P2-143)", () => {
  it("a `map` parameter is generated and decoded as a JS `Map` (the plain-object form is T-P2-158's)", () => {
    for (const x of samples()) {
      expect(x).toBeInstanceOf(Map)
      const encoded = codec.encode(x, MAP)
      expect(codec.decode(encoded, MAP)).toBeInstanceOf(Map)
    }
  })

  it("the skip is named: a declaration that reads a `Record` parameter is refused at the read, a pass-through is extracted", { timeout: 120000 }, async () => {
    const { outcomes, program } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
    const status = Object.fromEntries(outcomes.map((o) => [o.decl.split("#")[1], `${o.status}:${o.codes.join("+")}`]))
    expect(status).toMatchObject({ passThrough: "extracted:", wrap: "extracted:", sizeKey: "refused:TSL-E214", ownKey: "refused:TSL-E214" })
    const messages = (program.diagnostics as readonly { readonly code: string; readonly message: string }[]).filter((d) => d.code === "TSL-E214").map((d) => d.message)
    expect(messages).toHaveLength(2)
    for (const m of messages) expect(m).toContain("read as a property of a string-keyed plain object")
  })

  it("Node, given the `Map` stand-in, returns what the model returns for every admitted use (a pass-through, a field of a fresh record)", { timeout: 120000 }, async () => {
    const runner = openTsRunner(join(dir, "input.ts"), { timeoutMs: 10000, isolation: "per-module" })
    runners.push(runner)
    const args = samples()
    const calls = args.flatMap((m) => [
      { exportName: "passThrough", kind: "function" as const, async: false, args: [m] },
      { exportName: "wrap", kind: "function" as const, async: false, args: [m] },
    ])
    const outcomes = await runner.run(calls)
    args.forEach((m, i) => {
      const expected = toJson(codec.encode(m, MAP))
      const pass = outcomes[2 * i]!
      const wrapped = outcomes[2 * i + 1]!
      expect(pass.k).toBe("returned")
      expect(wrapped.k).toBe("returned")
      if (pass.k !== "returned" || wrapped.k !== "returned") return
      expect(toJson(codec.encode(pass.value, MAP))).toEqual(expected)
      expect(toJson(codec.encode((wrapped.value as { inner: unknown }).inner, MAP))).toEqual(expected)
    })
  })

  it("the hazard the refusal closes: on the `Map` stand-in `m.size` is the entry count, on the plain object JavaScript reads the key `size`", async () => {
    const runner = openTsRunner(join(dir, "input.ts"), { timeoutMs: 10000, isolation: "per-module" })
    runners.push(runner)
    const stand = new Map([["a", 1], ["b", 2]])
    const plain = { a: 1, b: 2 }
    const [onMap, onPlain, ownOnPlain] = await runner.run([
      { exportName: "sizeKey", kind: "function", async: false, args: [stand] },
      { exportName: "sizeKey", kind: "function", async: false, args: [plain] },
      { exportName: "ownKey", kind: "function", async: false, args: [plain, "a"] },
    ])
    expect(onMap).toMatchObject({ k: "returned", value: 2 })
    expect(onPlain).toMatchObject({ k: "returned", value: -1 })
    expect(ownOnPlain).toMatchObject({ k: "returned", value: 1 })
  })
})
