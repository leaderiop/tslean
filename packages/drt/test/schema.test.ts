import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import * as fc from "fast-check"
import { describe, expect, it } from "vitest"
import { Schema } from "effect"

import { typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirType } from "@ts-lean/tsir"
import { arbitraryFor } from "../src/arbitrary.ts"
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
  (corpusDomains ??= withProject({ tsconfig: "tsconfig.json", repoRoot: FIXTURES }, (p) => schemaInputDomains(p.sourceFiles, FIXTURES)))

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

describe("schemaInputDomains is narrow: a missed domain is the conservative answer", () => {
  it("follows same-module non-generic aliases only, and never a name a parameter or type parameter shadows", () => {
    const dir = mkdtempSync(join(tmpdir(), "tsl-schema-domains-"))
    try {
      writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { strict: true, noEmit: true, types: [] }, files: ["m.ts", "d.d.ts"] }))
      // A declaration file is skipped: it declares, it has no function a harness can run. Its const has an initializer
      // (a literal `declare const`, valid in a .d.ts), so only the `isDeclarationFile` skip keeps `g` out.
      writeFileSync(join(dir, "d.d.ts"), ["export declare const T = \"t\"", "export declare function g(x: typeof T.Type): string", ""].join("\n"))
      writeFileSync(join(dir, "m.ts"), [
        "export const S = { Type: \"\" as string, Encoded: \"\" as string }",
        "const Hidden = { Type: 0 as number }",
        "type A = typeof S.Type",
        "type B = A",
        "type G<T> = typeof S.Type | T",
        "export const direct = (x: typeof S.Type): string => x",
        "export const twice = (x: B, y: typeof Hidden.Type): string => x + y",
        "export function generic<A>(x: A): A { return x }",
        "export const shadowed = (S: string, x: typeof S.Type): string => S + x",
        "export const applied = (x: G<number>): string | number => x",
        "type D<T = number> = typeof S.Type",
        "export const defaulted = (x: D): string => x",
        // the ENCODED side of a schema is not its decoded domain: never drawn from the schema, directly or by alias
        "type E = typeof S.Encoded",
        "export const encoded = (x: typeof S.Encoded, y: E): string => x + y",
        // function declarations and function expressions are visited like arrow functions
        "export function declared(n: number, x: typeof S.Type): string { return x + n }",
        "export const expressed = function (x: A): string { return x }",
        // an overload signature is not the function (T-P6-85): the implementation's parameters are its input domains
        "export function overloaded(x: typeof S.Type): string",
        "export function overloaded(x: typeof S.Type, y: typeof Hidden.Type): string",
        "export function overloaded(x: string, y?: typeof Hidden.Type): string { return x }",
        // a circular alias pair (a TS error, valid syntax): the cycle guard stops the walk, no domain, no RangeError
        "type C1 = C2",
        "type C2 = C1",
        "export const cyclic = (x: C1): string => \"\"",
        "",
      ].join("\n"))
      const found = withProject({ tsconfig: "tsconfig.json", repoRoot: dir }, (p) => schemaInputDomains(p.sourceFiles, dir))
      expect(found.map((d) => `${d.fn}#${d.param} ${d.schema.name}${d.schema.exported ? " exported" : ""}`)).toEqual([
        "direct#0 S exported",
        "twice#0 S exported",
        "twice#1 Hidden",
        "declared#1 S exported",
        "expressed#0 S exported",
        "overloaded#1 Hidden",
      ])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it("a candidate whose const is not an Effect Schema is rejected by origin where its value exists (loadSchema)", async () => {
    expect(await loadSchema(join(FIXTURES, "apps/schema-alias-widening.ts"), "describeRole")).toBeUndefined()
    expect(await loadSchema(join(FIXTURES, "apps/schema-alias-widening.ts"), "missing")).toBeUndefined()
    expect(await loadSchema(join(FIXTURES, "apps/schema-alias-widening.ts"), "RoleName")).toBeDefined()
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
    // each draw takes its own fast-check seed: 200 copies of one value would be no evidence
    expect(new Set(values.map((v) => JSON.stringify(v))).size).toBeGreaterThan(RUNS / 2)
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
  const fn = { params: [STR, STR], modulePath: join(FIXTURES, "apps/schema-alias-widening.ts") }
  /** What the harness's `makeCase` asks of every argument (it is not imported: `run.ts` reaches a child-process API,
   * which would make this a spawning test): it encodes at its TSIR type and the oracle's decoders accept it. */
  const encodes = (raw: readonly unknown[]): boolean =>
    fn.params.every((t, i) => {
      const e = codec.encodeAt(raw[i], t)
      return e.ok && codec.inhabits(e.value, t) === null
    })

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
    expect(tuples.filter((raw) => !encodes(raw))).toEqual([])
    // the evidence is 200 drawn roles, not one role 200 times
    expect(new Set(tuples.map(([r]) => r)).size).toBeGreaterThan(1)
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

  it("a single argument outside the schema keeps the domain ASSUMED", async () => {
    const p = await paramOf(role())
    const drawn = fc.sample(schemaArgumentsArbitrary(fn.params, codec, [p]), { seed: SEED, numRuns: RUNS - 1 })
    const tuples = drawn.slice(0, 100).concat([["ABC", "alice"]], drawn.slice(100))
    expect(tuples).toHaveLength(RUNS)
    const d = dischargeInputDomain(decl, p, tuples)
    expect(d).toMatchObject({ after: "ASSUMED", cases: RUNS, outside: 1 })
    expect(describeDischarge(d)).toBe(`${decl} #0: ASSUMED → ASSUMED (1 of ${RUNS} arguments are outside the schema's domain)`)
  })

  it("a domain at parameter 1 is checked at parameter 1, not at parameter 0", async () => {
    // The same RoleName schema, recorded for the second parameter: the discharge must read `args[1]`.
    const p0 = await paramOf(role())
    const p: SchemaParam = { ...p0, param: 1 }
    const roles = fc.sample(schemaArbitrary(p.schema!) as fc.Arbitrary<unknown>, { seed: SEED, numRuns: RUNS })
    // position 0 in RoleName, position 1 outside it on every case: every argument at the domain's parameter is outside
    const wrong = dischargeInputDomain(decl, p, roles.map((r) => [r, "ABC"]))
    expect(wrong).toMatchObject({ param: 1, after: "ASSUMED", cases: RUNS, outside: RUNS })
    expect(describeDischarge(wrong)).toBe(`${decl} #1: ASSUMED → ASSUMED (${RUNS} of ${RUNS} arguments are outside the schema's domain)`)
    // a partial count: the first 50 cases outside at position 1, the rest inside
    const mixed = dischargeInputDomain(decl, p, roles.map((r, i) => (i < 50 ? [r, "ABC"] : ["ABC", r])))
    expect(mixed).toMatchObject({ param: 1, after: "ASSUMED", cases: RUNS, outside: 50 })
    // only position 1 in the domain (position 0 outside it on every case): validated
    const right = dischargeInputDomain(decl, p, roles.map((r) => ["ABC", r]))
    expect(right).toEqual({ decl, param: 1, schemaId: "apps/schema-alias-widening.ts#RoleName", before: "ASSUMED", after: "validated", cases: RUNS, outside: 0, reason: null })
  })

  it("no case is no evidence", async () => {
    const d = dischargeInputDomain(decl, await paramOf(role()), [])
    expect(d).toMatchObject({ after: "ASSUMED", reason: "no case was run" })
  })
})
