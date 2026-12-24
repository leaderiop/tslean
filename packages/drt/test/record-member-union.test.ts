import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import * as fc from "fast-check"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirModule, TsirType, TsirTypeDecl, TypeId } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { processToolchain, resolveLake } from "../../cli/src/lean/index.ts"
import { corpusFunctions } from "../../cli/src/pipeline/drt-corpus.ts"
import { buildProgramOracle } from "../../cli/src/pipeline/oracle-build.ts"
import { arbitraryFor, correlate } from "../src/arbitrary.ts"
import { compareValues, recordClassPaths, undeclaredFields } from "../src/compare.ts"
import { runDrt } from "../src/run.ts"
import type { DrtReport, OracleCommand } from "../src/run.ts"

/** T-P6-135: the DRT generates, runs and compares the values of a union of primitives and one record (`string | Options`,
 * `tsir/0.18`). The first part works on declarations written here; the second builds the oracle of the fixture with the
 * real Lean toolchain and runs every function of it against Node, one of them with a wrong model. */

const id = (name: string): TypeId => `t:m.ts#${name}` as TypeId
const ref = (name: string): TsirType => ({ k: "ref", decl: id(name) })
const str: TsirType = { k: "str" }
const num: TsirType = { k: "num" }
const record = (name: string, fields: readonly (readonly [string, TsirType, boolean?])[]): TsirTypeDecl =>
  ({ k: "record", id: id(name), name, fields: fields.map(([field, type, optional = false]) => ({ name: field, type, optional })), exact: true }) as TsirTypeDecl
const union = (name: string, members: readonly TsirType[]): TsirTypeDecl => ({ k: "typeofUnion", id: id(name), name, members })

const types = typeTable([
  record("Options", [["text", str], ["size", num, true]]),
  union("SO", [str, ref("Options")]),
  record("Tree", [["left", ref("ST")], ["right", ref("ST")]]),
  union("ST", [str, ref("Tree")]),
  record("Endless", [["next", ref("Endless")]]),
  union("NE", [num, ref("Endless")]),
  { k: "enum", id: id("Color"), name: "Color", members: ["red", "blue"] },
  record("Mix", [["of", ref("CM")]]),
  union("CM", [ref("Color"), num, ref("Mix")]),
  record("Pair", [["a", ref("SO")], ["b", ref("Options")]]),
])
const codec = valueCodec(types)
const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x)
const nesting = (x: unknown): number => (isRecord(x) ? 1 + Math.max(0, ...Object.values(x).map(nesting)) : 0)

describe("the generator over a union with a record member (T-P6-135)", () => {
  for (const name of ["SO", "ST", "CM", "Tree", "Mix"]) {
    it(`draws both members of ${name}, every value encodable, inhabiting the type and decoded back`, () => {
      const xs = fc.sample(arbitraryFor(ref(name), codec), { numRuns: 300, seed: 135 })
      if (types.decl(id(name))!.k === "typeofUnion") {
        expect(xs.some(isRecord)).toBe(true)
        expect(xs.some((x) => !isRecord(x))).toBe(true)
      }
      for (const x of xs) {
        const v = codec.encode(x, ref(name))
        expect(codec.inhabits(v, ref(name))).toBeNull()
        expect(codec.encode(codec.decode(v, ref(name)), ref(name))).toEqual(v)
      }
    })
  }

  it("a recursive family is nested up to the depth bound, and ends in the smallest values, which are never the record", () => {
    const depths = (maxDepth: number): readonly number[] => fc.sample(arbitraryFor(ref("ST"), codec, { maxDepth }), { numRuns: 400, seed: 135 }).map(nesting)
    // Each hop costs a level: the union, then its record. At the bound the record still has its required fields.
    expect(Math.max(...depths(1))).toBe(1)
    expect(Math.max(...depths(3))).toBe(2)
    expect(Math.max(...depths(5))).toBe(3)
    expect(Math.min(...depths(5))).toBe(0)
  })

  it("a record member with no finite value is never drawn; the other member is", () => {
    const xs = fc.sample(arbitraryFor(ref("NE"), codec), { numRuns: 200, seed: 135 })
    expect(xs.every((x) => typeof x === "number")).toBe(true)
  })

  it("a tie copies a record into the record member and a leaf below it, and the case keeps its types", () => {
    const params = [ref("Pair")]
    const at = (group: number, target: number): unknown => correlate([{ a: { text: "x", size: 1 }, b: { text: "y", size: 5 } }], params, codec, [{ group, target, source: 0, delta: 0, all: false }])[0]
    const seen = new Set(Array.from({ length: 12 }, (_, g) => [0, 1].map((t) => JSON.stringify(at(g, t)))).flat())
    expect(seen).toContain(JSON.stringify({ a: { text: "y", size: 5 }, b: { text: "y", size: 5 } }))
    expect(seen).toContain(JSON.stringify({ a: { text: "x", size: 5 }, b: { text: "y", size: 5 } }))
    for (const text of seen) expect(codec.inhabits(codec.encode(JSON.parse(text), params[0]!), params[0]!)).toBeNull()
  })
})

describe("the comparison reads the record member at its record type (T-P6-135)", () => {
  const SO = ref("SO")
  const rec = (...fields: (readonly [string, string | undefined])[]) => ({ k: "rec" as const, fields: fields.map(([n, v]) => [n, v === undefined ? { k: "undef" as const } : { k: "str" as const, value: v }] as const) })

  it("an absent optional field equals one holding `undefined`, on either side", () => {
    expect(compareValues(rec(["text", "a"]), rec(["text", "a"], ["size", undefined]), SO, types)).toBeNull()
    expect(compareValues(rec(["text", "a"], ["size", undefined]), rec(["text", "a"]), SO, types)).toBeNull()
  })

  it("a differing field, a required field absent on both sides, an undeclared one and the other member are mismatches", () => {
    expect(compareValues(rec(["text", "a"]), rec(["text", "b"]), SO, types)).toContain("$.text: string differs")
    expect(compareValues(rec(), rec(), SO, types)).toBe("$.text: required field absent on both sides")
    expect(compareValues(rec(["text", "a"], ["more", "m"]), rec(["text", "a"], ["more", "m"]), SO, types)).toBe("$.more: field not declared by Options (Node side)")
    expect(compareValues({ k: "str", value: "a" }, rec(["text", "a"]), SO, types)).toContain("string on one side only")
  })

  it("the excess-key walk and the record paths enter the record member, and those below it", () => {
    expect(undeclaredFields({ text: "a", more: 1 }, SO, types)).toEqual(["$.more: undeclared field on the Node value"])
    expect(undeclaredFields({ left: "l", right: { left: "m", right: "r", more: 1 } }, ref("ST"), types)).toEqual(["$.right.more: undeclared field on the Node value"])
    expect(undeclaredFields("a", SO, types)).toEqual([])
    expect([...recordClassPaths({ left: "l", right: { left: "m", right: "r" } }, ref("ST"), types)]).toEqual([["$", "Tree"], ["$.right", "Tree"]])
  })
})

const REPO = resolve(import.meta.dirname, "../../..")
const DIR = "packages/drt/test/fixtures/record-member-union"
const REL = `${DIR}/input.ts`
const CASES = 120
/** The function whose model the test makes wrong. */
const WRONG = "sizeOf"
const AGREEING = ["same", "textOf", "chosen", "fourKinds", "held", "swapped", "records", "maybe", "lookup", "sameTree", "leftOf", "leafSize", "shapeOf"]

let dir = ""
let module: TsirModule
let oracle: OracleCommand

/** The module with the literal `from` of `WRONG` replaced by `to`: a model that is not its source's. */
function seeded(mod: TsirModule, from: number, to: number): TsirModule {
  let hits = 0
  const functions = mod.functions.map((f) =>
    f.name !== WRONG ? f : (JSON.parse(JSON.stringify(f), (_key, v: unknown) => {
      if (isRecord(v) && v["value"] === from) {
        hits += 1
        return { ...v, value: to }
      }
      return v
    }) as typeof f))
  // The literal and its literal type.
  expect(hits).toBe(2)
  return { ...mod, functions }
}

describe("the DRT gate over a union with a record member, against the real oracle (T-P6-135)", () => {
  beforeAll(async () => {
    const { program } = await extractTypeValid(`${REPO}/${DIR}/tsconfig.json`, { repoRoot: REPO })
    module = seeded(program.modules.find((m) => m.path === REL) as TsirModule, 7, 8)
    dir = mkdtempSync(join(tmpdir(), "tsl-drt-record-member-"))
    const built = buildProgramOracle(processToolchain(resolveLake()), { modules: [module], repository: REPO }, dir)
    if ("unavailable" in built) throw new Error(built.unavailable)
    oracle = built
  }, 900000)
  afterAll(() => {
    if (dir !== "") rmSync(dir, { recursive: true, force: true })
  })

  const run = async (names: readonly string[]): Promise<DrtReport> => {
    const corpus = corpusFunctions([module], REPO)
    const functions = corpus.functions.filter((f) => names.includes(f.name))
    expect(functions.map((f) => f.name).sort()).toEqual([...names].sort())
    return runDrt({
      functions, codec: corpus.codec, literals: corpus.literals, oracle, modules: [{ path: REL, tsirHash: "0".repeat(64) }],
      seed: 0x7e0f0135, casesPerFunction: CASES, timeoutMs: 8000, profile: "test", maxShrinks: 60,
    })
  }

  it("every function that takes, holds or returns such a union runs and agrees with Node", { timeout: 900000 }, async () => {
    const report = await run(AGREEING)
    expect(report.notRun).toEqual([])
    expect(report.divergences).toEqual([])
    expect(report.totals.harness).toBe(0)
    expect(report.verdict).toBe("pass")
    for (const f of report.functions) {
      expect(f.ok, f.key).toBeGreaterThan(CASES / 2)
      expect(f.distinctInputs, f.key).toBeGreaterThan(1)
    }
  })

  it("control: a wrong model of the record member's branch diverges", { timeout: 900000 }, async () => {
    const report = await run([WRONG])
    expect(report.verdict).toBe("fail")
    expect(report.divergences.length).toBeGreaterThan(0)
    expect(JSON.stringify(report.divergences)).toContain("ok/ok")
  })
})
