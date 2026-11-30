import { readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import * as fc from "fast-check"
import { describe, expect, it } from "vitest"
import { Schema } from "effect"

import { typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirType } from "@ts-lean/tsir"
import { arbitraryFor } from "../src/arbitrary.ts"
import { makeCase } from "../src/run.ts"
import type { DrtFunction } from "../src/run.ts"
import {
  MAX_SCHEMA_SEED,
  PINNED_EFFECT_VERSION,
  SchemaSampleError,
  describeDischarge,
  dischargeInputDomain,
  inSchemaDomain,
  loadSchema,
  sampleSchema,
  schemaArbitrary,
  schemaArgumentsArbitrary,
  type SchemaParam,
} from "../src/schema.ts"
import { withProject } from "../../front/src/project.ts"
import { schemaInputDomains, type SchemaInputDomain } from "../../front/src/adapters/effect.ts"

/** T-P5-07 — Effect Schema as input domains: the front end finds the parameters declared with a schema's decoded type,
 * DRT draws them from the schema (Effect's own Arbitrary behind a fast-check adapter), and the input-domain assumption
 * is recorded ASSUMED → validated when every drawn argument passes the schema's validator. */

// Recorded per PROTOCOL §11.5: every property run uses this fixed seed.
const SEED = 20261130
const RUNS = 200

const REPO = resolve(import.meta.dirname, "../../..")
const FIXTURES = join(REPO, "fixtures")

/** The corpus (`fixtures/tsconfig.json`, the verify layout: ids `v:apps/…`). */
let corpusDomains: SchemaInputDomain[] | undefined
const domains = (): SchemaInputDomain[] =>
  (corpusDomains ??= withProject({ tsconfig: "tsconfig.json", repoRoot: FIXTURES }, (p) => schemaInputDomains(p.adapter, p.sourceFiles, FIXTURES)))

/** The schema value of a recorded domain, when it is exported. */
const paramOf = async (d: SchemaInputDomain): Promise<SchemaParam> => ({
  param: d.param,
  schemaId: `${d.schema.module}#${d.schema.name}`,
  schema: d.schema.exported ? await loadSchema(join(FIXTURES, d.schema.module), d.schema.name) : undefined,
})

const STR: TsirType = { k: "str" }
const codec = valueCodec(typeTable([]))

describe("the pinned unstable API", () => {
  it("the installed effect is the version the adapter was read against", () => {
    const pkg = JSON.parse(readFileSync(join(REPO, "node_modules/effect/package.json"), "utf8")) as { version: string }
    expect(pkg.version).toBe(PINNED_EFFECT_VERSION)
  })
})

describe("schemaInputDomains (front end, Effect adapter)", () => {
  it("finds every corpus parameter declared with a schema's decoded type, by origin, and only those", () => {
    const found = domains().map((d) => `${d.decl}(${d.paramName}) ${d.schema.module}#${d.schema.name}${d.schema.exported ? " exported" : ""}`)
    expect(found).toEqual([
      "v:apps/matcher-union.ts#eq(ref) apps/matcher-union.ts#ValueRef",
      "v:apps/matcher-union.ts#neq(ref) apps/matcher-union.ts#ValueRef",
      "v:apps/matcher-union.ts#valueRefKind(v) apps/matcher-union.ts#ValueRef",
      "v:apps/schema-alias-widening.ts#describeRole(role) apps/schema-alias-widening.ts#RoleName exported",
      "v:apps/schema-struct-widening.ts#describeObligation(o) apps/schema-struct-widening.ts#Obligation",
      "v:apps/schema-struct-widening.ts#describeSignature(s) apps/schema-struct-widening.ts#Signature",
      "v:apps/schema-union-widening.ts#refText(ref) apps/schema-union-widening.ts#ValueRef",
      "v:apps/schema-union-widening.ts#isPathRef(ref) apps/schema-union-widening.ts#ValueRef",
    ])
  })

  it("a brand that is not a schema (`string & Brand.Brand<…>`) is not a schema domain", () => {
    const role = domains().filter((d) => d.decl === "v:apps/schema-alias-widening.ts#describeRole")
    expect(role.map((d) => d.paramName)).toEqual(["role"])
    expect(role[0]!.param).toBe(0)
    expect(role[0]!.span).toMatchObject({ file: "apps/schema-alias-widening.ts", line: 43 })
  })
})

describe("the Effect Arbitrary adapter", () => {
  const RoleLike = Schema.String.check(Schema.isPattern(/^[a-z]+$/)).pipe(Schema.brand("RoleLike"))

  it("sampleSchema is deterministic in its seed and prefix-stable in its count", () => {
    const a = sampleSchema(RoleLike, { seed: 42, count: 8 })
    expect(a).toHaveLength(8)
    expect(sampleSchema(RoleLike, { seed: 42, count: 8 })).toEqual(a)
    expect(sampleSchema(RoleLike, { seed: 42, count: 3 })).toEqual(a.slice(0, 3))
    expect(a.every((v) => /^[a-z]+$/.test(v))).toBe(true)
  })

  it("schemaArbitrary draws only values in the schema's domain, reproducibly under one fast-check seed", () => {
    const S = Schema.Struct({ id: Schema.String, qty: Schema.Number.check(Schema.isBetween({ minimum: 0, maximum: 10 })) })
    const draw = (): unknown[] => fc.sample(schemaArbitrary(S), { seed: SEED, numRuns: RUNS })
    const values = draw()
    expect(values).toHaveLength(RUNS)
    expect(values.every((v) => inSchemaDomain(S, v))).toBe(true)
    expect(draw()).toEqual(values)
    fc.assert(fc.property(schemaArbitrary(RoleLike), (v) => inSchemaDomain(RoleLike, v)), { seed: SEED, numRuns: RUNS })
  })

  it("does not shrink: a failing property reports the drawn value", () => {
    const out = fc.check(fc.property(schemaArbitrary(RoleLike), (v) => v.length < 3), { seed: SEED, numRuns: RUNS })
    expect(out.failed).toBe(true)
    expect(out.numShrinks).toBe(0)
    expect(MAX_SCHEMA_SEED).toBe(2 ** 31 - 1)
  })

  it("a schema whose checks reject every candidate is a SchemaSampleError, never an unchecked value", () => {
    const Never = Schema.String.check(Schema.makeFilter((s: string) => s.length < 0))
    expect(() => sampleSchema(Never, { seed: 1, count: 1 })).toThrow(SchemaSampleError)
  })

  it("inSchemaDomain is the schema's own validator, checks and brands included", () => {
    expect(inSchemaDomain(RoleLike, "abc")).toBe(true)
    expect(inSchemaDomain(RoleLike, "ABC")).toBe(false)
    expect(inSchemaDomain(RoleLike, "")).toBe(false)
  })
})

describe("a schema-validated corpus function: describeRole(role: RoleName, …)", () => {
  const decl = "v:apps/schema-alias-widening.ts#describeRole"
  const role = (): SchemaInputDomain => domains().find((d) => d.decl === decl)!
  // `describeRole(role: RoleName, subject: SubjectId)`: both parameters are `str` in TSIR (the widening of
  // EL-COMP-011 §6); only `role` has a schema.
  const fn: DrtFunction = {
    key: decl, module: "apps/schema-alias-widening.ts", name: "describeRole", kind: "function", exported: true,
    params: [STR, STR], result: STR, throws: null, refused: null, modulePath: join(FIXTURES, "apps/schema-alias-widening.ts"),
    mutatesParams: [], mutatesCaptures: false, async: false,
  }

  it("the type-derived generator leaves the domain ASSUMED: it draws strings RoleName rejects", async () => {
    const p = await paramOf(role())
    const typed = fc.sample(arbitraryFor(STR, codec), { seed: SEED, numRuns: RUNS }).map((v) => [v, "alice"])
    const d = dischargeInputDomain(decl, p, typed)
    expect(d.after).toBe("ASSUMED")
    expect(d.outside).toBeGreaterThan(0)
    expect(describeDischarge(d)).toMatch(/: ASSUMED → ASSUMED \(\d+ of 200 arguments are outside the schema's domain\)$/)
  })

  it("DRT draws `role` from the RoleName schema, every case encodes at its TSIR type and runs, and the assumption is ASSUMED → validated", async () => {
    const p = await paramOf(role())
    expect(p.schema).toBeDefined()
    const tuples = fc.sample(schemaArgumentsArbitrary(fn.params, codec, [p]), { seed: SEED, numRuns: RUNS })
    const cases = tuples.map((raw, i) => makeCase(fn, raw, i, codec))
    expect(cases.filter((c) => c.illTyped)).toEqual([])
    const mod = (await import(fn.modulePath)) as { describeRole: (role: string, subject: string) => string }
    for (const [r, s] of tuples) expect(mod.describeRole(r as string, s as string)).toBe(`${String(s)} has role ${String(r)}`)
    const d = dischargeInputDomain(decl, p, tuples)
    expect(d).toEqual({ decl, param: 0, schemaId: "apps/schema-alias-widening.ts#RoleName", before: "ASSUMED", after: "validated", cases: RUNS, outside: 0, reason: null })
    expect(describeDischarge(d)).toBe(`${decl} #0: ASSUMED → validated (${RUNS} cases drawn from apps/schema-alias-widening.ts#RoleName, every one accepted by Schema.is)`)
  })

  it("a schema that is not exported stays ASSUMED: the harness cannot reach it", async () => {
    const sig = domains().find((d) => d.decl === "v:apps/schema-struct-widening.ts#describeSignature")!
    const p = await paramOf(sig)
    expect(p.schema).toBeUndefined()
    const d = dischargeInputDomain(sig.decl, p, [])
    expect(d.after).toBe("ASSUMED")
    expect(describeDischarge(d)).toContain("ASSUMED → ASSUMED (the schema apps/schema-struct-widening.ts#Signature is not exported")
  })

  it("no case is no evidence", async () => {
    const d = dischargeInputDomain(decl, await paramOf(role()), [])
    expect(d).toMatchObject({ after: "ASSUMED", reason: "no case was run" })
  })
})
