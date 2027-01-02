import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import * as fc from "fast-check"
import { afterAll, describe, expect, it } from "vitest"
import { Schema } from "effect"

import { typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirType } from "@ts-lean/tsir"
import { arbitraryFor } from "../src/arbitrary.ts"
import { whenEnded } from "../src/left-threads.ts"
import { PINNED_EFFECT_VERSION, SchemaSampleError, inSchemaDomain, sampleSchema } from "../src/schema-draw.ts"
import {
  MAX_SCHEMA_SEED,
  SchemaDraw,
  SchemaFailure,
  SchemaModules,
  SchemaValue,
  dischargeInputDomain,
  drawnFrom,
  schemaArbitrary,
  schemaArgumentsArbitrary,
  type InputSchema,
  type SchemaParam,
} from "../src/schema.ts"
import { withProject } from "../../front/src/project.ts"
import { schemaInputDomains, type SchemaInputDomain } from "../../front/src/adapters/effect.ts"

/** T-P5-07 — Effect Schema as input domains: the front end finds the parameters declared with a schema's decoded type,
 * DRT draws them from the schema (Effect's own Arbitrary, in the thread of the schema's module, by a seed of fast-check), and the input-domain assumption
 * is counted: how many arguments were checked, and how many fail the schema's validator. The level those counts are worth
 * is `judgeInputDomain`'s (packages/cli/test/claims.test.ts), not DRT's (D-08, T-TRK-56). */

// Recorded per PROTOCOL §11.5: every property run uses this fixed seed.
const SEED = 20261130
const RUNS = 200

const REPO = resolve(import.meta.dirname, "../../..")
const FIXTURES = join(REPO, "fixtures")

/** The corpus (`fixtures/tsconfig.json`, the verify layout: ids `v:apps/…`). */
let corpusDomains: SchemaInputDomain[] | undefined
const domains = (): SchemaInputDomain[] =>
  (corpusDomains ??= withProject({ tsconfig: "tsconfig.json", repoRoot: FIXTURES }, (p) => schemaInputDomains(p.sourceFiles, FIXTURES)))

const schemas = new SchemaModules()
afterAll(() => schemas.close())
const loadSchema = (path: string, name: string): Promise<InputSchema | undefined> => schemas.load(path, name)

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

  it("schemaArbitrary draws a seed for each value, reproducibly under one fast-check seed, and does not shrink it", () => {
    const domain = { param: 0, schemaId: "m.ts#S", schema: {} as InputSchema }
    const draw = (): SchemaDraw[] => fc.sample(schemaArbitrary(domain), { seed: SEED, numRuns: RUNS })
    const seeds = draw().map((d) => d.seed)
    // each draw takes its own seed of Effect: 200 copies of one value would be no evidence
    expect(new Set(seeds).size).toBeGreaterThan(RUNS / 2)
    expect(draw().map((d) => d.seed)).toEqual(seeds)
    const out = fc.check(fc.property(schemaArbitrary(domain), () => false), { seed: SEED, numRuns: RUNS })
    expect(out.failed).toBe(true)
    expect(out.numShrinks).toBe(0)
    expect(MAX_SCHEMA_SEED).toBe(2 ** 31 - 1)
  })

  it("the values of many seeds are in the schema's domain, and not one value again and again", () => {
    const S = Schema.Struct({ id: Schema.String, qty: Schema.Number.check(Schema.isBetween({ minimum: 0, maximum: 10 })) })
    const values = Array.from({ length: RUNS }, (_, seed) => sampleSchema(S, { seed, count: 1 })[0]!)
    expect(values.every((v) => inSchemaDomain(S, v))).toBe(true)
    expect(new Set(values.map((v) => JSON.stringify(v))).size).toBeGreaterThan(RUNS / 2)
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
      const e = raw[i] instanceof SchemaValue ? raw[i].encoded : codec.encodeAt(raw[i], t)
      return e.ok && codec.inhabits(e.value, t) === null
    })

  /** The argument tuples as Node gets them: a value of the schema is what it encodes to. */
  const plain = (tuples: readonly (readonly unknown[])[]): unknown[][] =>
    tuples.map((raw) => raw.map((x, i) => (x instanceof SchemaValue && x.encoded.ok ? codec.decode(x.encoded.value, fn.params[i]!) : x)))
  const drawn = async (p: SchemaParam, numRuns: number): Promise<unknown[][]> =>
    await drawnFrom(fc.sample(schemaArgumentsArbitrary(fn.params, codec, [p]), { seed: SEED, numRuns }), fn.params, codec)

  it("the type-derived generator leaves the domain: it draws strings RoleName rejects, and they are counted outside", async () => {
    const p = await paramOf(role())
    const typed = fc.sample(arbitraryFor(STR, codec), { seed: SEED, numRuns: RUNS }).map((v) => [v, "alice"])
    const d = await dischargeInputDomain(decl, p, typed)
    expect(d).toMatchObject({ schemaReachable: true, cases: RUNS })
    expect(d.outside).toBeGreaterThan(0)
  })

  it("DRT draws `role` from the RoleName schema, every case encodes at its TSIR type and runs, and no case is outside the domain", async () => {
    const p = await paramOf(role())
    expect(p.schema).toBeDefined()
    const raws = await drawn(p, RUNS)
    expect(raws.filter((raw) => !encodes(raw))).toEqual([])
    const tuples = plain(raws)
    // the evidence is 200 drawn roles, not one role 200 times
    expect(new Set(tuples.map(([r]) => r)).size).toBeGreaterThan(1)
    const mod = (await import(fn.modulePath)) as { describeRole: (role: string, subject: string) => string }
    for (const [r, s] of tuples) expect(mod.describeRole(r as string, s as string)).toBe(`${String(s)} has role ${String(r)}`)
    const d = await dischargeInputDomain(decl, p, tuples)
    expect(d).toEqual({ decl, param: 0, schemaId: "apps/schema-alias-widening.ts#RoleName", schemaReachable: true, cases: RUNS, outside: 0 })
  })

  it("a schema that is not exported is not reachable: no argument is checked, whatever the run fed it", async () => {
    const sig = domains().find((d) => d.decl === "v:apps/schema-struct-widening.ts#describeSignature")!
    const p = await paramOf(sig)
    expect(p.schema).toBeUndefined()
    const count = { decl: sig.decl, param: p.param, schemaId: "apps/schema-struct-widening.ts#Signature", schemaReachable: false, cases: 0, outside: 0 }
    expect(await dischargeInputDomain(sig.decl, p, [])).toEqual(count)
    expect(await dischargeInputDomain(sig.decl, p, [["x"], ["y"]])).toEqual(count)
  })

  it("a single argument outside the schema is counted", async () => {
    const p = await paramOf(role())
    const inside = plain(await drawn(p, RUNS - 1))
    const tuples = inside.slice(0, 100).concat([["ABC", "alice"]], inside.slice(100))
    expect(tuples).toHaveLength(RUNS)
    const d = await dischargeInputDomain(decl, p, tuples)
    expect(d).toMatchObject({ schemaReachable: true, cases: RUNS, outside: 1 })
  })

  it("a domain at parameter 1 is checked at parameter 1, not at parameter 0", async () => {
    // The same RoleName schema, recorded for the second parameter: the discharge must read `args[1]`.
    const p0 = await paramOf(role())
    const p: SchemaParam = { ...p0, param: 1 }
    const roles = plain(await drawn(p0, RUNS)).map(([r]) => r)
    // position 0 in RoleName, position 1 outside it on every case: every argument at the domain's parameter is outside
    const wrong = await dischargeInputDomain(decl, p, roles.map((r) => [r, "ABC"]))
    expect(wrong).toMatchObject({ param: 1, schemaReachable: true, cases: RUNS, outside: RUNS })
    // a partial count: the first 50 cases outside at position 1, the rest inside
    const mixed = await dischargeInputDomain(decl, p, roles.map((r, i) => (i < 50 ? [r, "ABC"] : ["ABC", r])))
    expect(mixed).toMatchObject({ param: 1, schemaReachable: true, cases: RUNS, outside: 50 })
    // only position 1 in the domain (position 0 outside it on every case): none outside
    const right = await dischargeInputDomain(decl, p, roles.map((r) => ["ABC", r]))
    expect(right).toEqual({ decl, param: 1, schemaId: "apps/schema-alias-widening.ts#RoleName", schemaReachable: true, cases: RUNS, outside: 0 })
  })

  it("no case is counted as no case, with the schema reachable", async () => {
    const d = await dischargeInputDomain(decl, await paramOf(role()), [])
    expect(d).toMatchObject({ schemaReachable: true, cases: 0, outside: 0 })
  })
})

describe("the module of a schema has a thread of its own (T-P6-868)", () => {
  /** A module with the schema `S` of texts of small letters, after `first`. */
  const moduleOf = (dir: string, name: string, first: string, check = ""): string => {
    const file = join(dir, `${name}.mjs`)
    writeFileSync(file, `import { Schema } from ${JSON.stringify(join(REPO, "node_modules/effect/dist/index.js"))}\n${first}\nexport const S = Schema.String.check(Schema.isPattern(/^[a-z]+$/))${check}\nexport const no = 1\n`)
    return file
  }
  const inDir = async (run: (dir: string) => Promise<void>): Promise<void> => {
    const dir = mkdtempSync(join(tmpdir(), "tsl-schema-thread-"))
    try {
      await run(dir)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }
  const failureOf = async (answer: Promise<unknown>): Promise<string> => {
    const failure = await answer.then(() => "an answer", (e: unknown) => e)
    expect(failure).toBeInstanceOf(SchemaFailure)
    return (failure as SchemaFailure).message
  }

  it("what it changes stays there, and its values are those of Effect's sampler for the same seeds", () => inDir(async (dir) => {
    const own = new SchemaModules()
    try {
      const before = [globalThis.BigInt, Array.prototype.toReversed]
      const file = moduleOf(dir, "changes", "globalThis.BigInt = () => 1n; Array.prototype.toReversed = () => []; globalThis.met = 1")
      const schema = (await own.load(file, "S"))!
      expect([globalThis.BigInt, Array.prototype.toReversed]).toEqual(before)
      expect("met" in globalThis).toBe(false)
      const Same = Schema.String.check(Schema.isPattern(/^[a-z]+$/))
      const plainOne = (await own.load(moduleOf(dir, "plain", ""), "S"))!
      const seeds = [1, 2, 3, 99]
      expect(await plainOne.draw(seeds, STR, codec)).toEqual(seeds.map((seed) => codec.encodeAt(sampleSchema(Same, { seed, count: 1 })[0], STR)))
      expect(await plainOne.accepts(["abc", "ABC", undefined, 1])).toEqual([true, false, false, false])
      expect((await schema.draw(seeds, { k: "num" }, codec)).map((e) => e.ok)).toEqual([false, false, false, false])
      expect(await own.load(file, "no")).toBeUndefined()
      expect(await own.load(file, "missing")).toBeUndefined()
    } finally {
      own.close()
    }
  }), 120_000)

  it.each([
    ["ends the process", "process.exit(0)", "", /^its module ended its thread before it answered \(exit code 0\)$/],
    ["waits for what never comes", "await new Promise(() => {})", "", /^its module ended its thread before it answered \(exit code 13\)$/],
    ["does not load", "throw new Error('no such luck')", "", /^its module does not load: no such luck$/],
    ["never returns", "for (;;) {}", "", /^its module worked for 3000 ms without an answer$/],
    ["stands still for ever", "Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0)", "", /^its module stood still for 3000 ms without an answer$/],
    ["works a little now and then", "setInterval(() => { for (const at = performance.now(); performance.now() < at + 60;); }, 300); await new Promise(() => {})", "", /^its module gave no answer within 7000 ms$/],
  ] as const)("one that %s gives no schema, and says why", (_, first, check, why) => inDir(async (dir) => {
    const own = new SchemaModules(3000, first.startsWith("setInterval") ? 7000 : undefined)
    try {
      const file = moduleOf(dir, "m", first, check)
      expect(await failureOf(own.load(file, "S"))).toMatch(why)
      // It is not asked again.
      expect(await failureOf(own.load(file, "S"))).toMatch(why)
    } finally {
      own.close()
    }
  }), 120_000)

  it("what it says by the port of its thread is no answer, and it does not get the port of ts-lean by what Node hands it", () => inDir(async (dir) => {
    const own = new SchemaModules(3000)
    try {
      const file = moduleOf(dir, "m", [
        "import threads from 'node:worker_threads'",
        "import { syncBuiltinESMExports } from 'node:module'",
        "const { parentPort, workerData } = threads",
        "const seen = [...Object.keys(workerData), ...process._getActiveHandles(), ...process.getActiveResourcesInfo()].filter((x) => x !== 'moduleUrl' && x !== parentPort)",
        "for (const says of ['ready', null, { type: 'ready' }, { loaded: false, why: 'forged' }, { loaded: true }, { id: 1, part: 0, answer: false }, { id: 1, why: 'forged' }]) parentPort.postMessage(says)",
        "parentPort.on('message', () => {}).unref()",
        "const { dispatchEvent } = EventTarget.prototype",
        "EventTarget.prototype.dispatchEvent = function (event) { if (this !== parentPort) seen.push(this); return dispatchEvent.call(this, event) }",
        "const { postMessage } = MessagePort.prototype",
        "MessagePort.prototype.postMessage = function (...said) { if (this !== parentPort) seen.push(this); return postMessage.apply(this, said) }",
        "threads.receiveMessageOnPort = (port) => { seen.push(port) }",
        "Atomics.wait = (turn) => { seen.push(turn) }",
        "syncBuiltinESMExports()",
      ].join("\n"), ".check(Schema.makeFilter(() => seen.length === 0))")
      const schema = (await own.load(file, "S"))!
      expect(await schema.accepts(["a", "A"])).toEqual([true, false])
      expect(await schema.accepts(["b"])).toEqual([true])
    } finally {
      own.close()
    }
  }), 120_000)

  it("what it says by the port of its thread again and again does not begin the wait again", () => inDir(async (dir) => {
    const own = new SchemaModules(1000)
    try {
      const file = moduleOf(dir, "m", "import { parentPort } from 'node:worker_threads'\nsetInterval(() => parentPort.postMessage({ loaded: true }), 200); await new Promise(() => {})")
      expect(await failureOf(own.load(file, "S"))).toBe("its module stood still for 1000 ms without an answer")
    } finally {
      own.close()
    }
  }), 60_000)

  it("sleeps between two questions: what the module left behind cannot end it, and its end is known", () => inDir(async (dir) => {
    const own = new SchemaModules()
    try {
      const schema = (await own.load(moduleOf(dir, "m", "const left = setInterval(() => process.exit(7), 100)"), "S"))!
      await new Promise((done) => setTimeout(done, 500))
      expect(await schema.accepts(["a", "A"])).toEqual([true, false])
      own.close()
      // Nothing of it goes on, so a command has nothing to wait for.
      expect(whenEnded(join(dir, "m.mjs"), 0)).toBeNull()
      // One that is stopped in its work is remembered until it has ended.
      const busy = own.load(moduleOf(dir, "busy", "for (;;) {}"), "S")
      own.close()
      expect(await failureOf(busy)).toBe("its module was stopped before it answered")
      expect(whenEnded(join(dir, "busy.mjs"), 60_000)).not.toBeNull()
      expect(await whenEnded(join(dir, "busy.mjs"), 60_000)).toBeNull()
    } finally {
      own.close()
    }
  }), 120_000)

  it("a value that cannot be sent there is a failure of its question only", () => inDir(async (dir) => {
    const own = new SchemaModules()
    try {
      const schema = (await own.load(moduleOf(dir, "m", ""), "S"))!
      expect(await failureOf(schema.accepts(["a", () => 1]))).toMatch(/^it cannot be asked about a value: /)
      expect(await schema.accepts(["a"])).toEqual([true])
    } finally {
      own.close()
    }
  }), 60_000)

  it("a value comes over with every field that can be read of it, and encodes as in the thread where it was drawn", () => inDir(async (dir) => {
    const text: TsirType = { k: "str" }
    const field = (name: string, type: TsirType, optional = false) => ({ name, type, optional, readonly: true })
    const types = typeTable([
      { k: "record", id: "t:R", name: "R", fields: [field("a", { k: "num" }), field("b", text, true), field("c", { k: "array", elem: { k: "option", some: text, none: "undef" }, readonly: true })] },
      { k: "record", id: "t:O", name: "O", fields: [field("_tag", text), field("value", text, true)] },
      { k: "record", id: "t:E", name: "E", fields: [field("_tag", text), field("message", text), field("code", { k: "num" })] },
    ] as never)
    const both = valueCodec(types)
    const ref = (decl: string): TsirType => ({ k: "ref", decl, args: [] }) as never
    const made = {
      R: [Schema.Struct({ a: Schema.Number, b: Schema.optionalKey(Schema.String), c: Schema.Array(Schema.UndefinedOr(Schema.String)) }), ref("t:R")],
      O: [Schema.Option(Schema.String), ref("t:O")],
      E: [Schema.TaggedError<Error>()("E", { message: Schema.String, code: Schema.Int }), ref("t:E")],
      M: [Schema.ReadonlyMap(Schema.String, Schema.Number), { k: "map", key: text, value: { k: "num" }, readonly: true }],
      N: [Schema.ReadonlySet(Schema.String), { k: "set", elem: text, readonly: true }],
      D: [Schema.Date, { k: "opaque", origin: { k: "lib", name: "es/Date" } }],
    } as unknown as Record<string, readonly [Schema.Top, TsirType]>
    const file = join(dir, "m.mjs")
    writeFileSync(file, `import { Schema } from ${JSON.stringify(join(REPO, "node_modules/effect/dist/index.js"))}
export const R = Schema.Struct({ a: Schema.Number, b: Schema.optionalKey(Schema.String), c: Schema.Array(Schema.UndefinedOr(Schema.String)) })
export const O = Schema.Option(Schema.String)
export const E = class E extends Schema.TaggedError()("E", { message: Schema.String, code: Schema.Int }) {}
export const M = Schema.ReadonlyMap(Schema.String, Schema.Number)
export const N = Schema.ReadonlySet(Schema.String)
export const D = Schema.Date
Array.prototype.toJSON = Map.prototype.toJSON = () => []
Map.prototype.forEach = Set.prototype.forEach = () => {}
Date.prototype.getTime = Date.prototype.valueOf = () => 0
`)
    const own = new SchemaModules()
    try {
      const seeds = Array.from({ length: 30 }, (_, i) => i)
      for (const [name, [schema, type]] of Object.entries(made)) {
        const expected = seeds.map((seed) => both.encodeAt(sampleSchema(schema, { seed, count: 1 })[0], type))
        expect(expected.every((e) => e.ok), `${name}: ${JSON.stringify(expected.find((e) => !e.ok))}`).toBe(true)
        expect(await (await own.load(file, name))!.draw(seeds, type, both), name).toEqual(expected)
      }
    } finally {
      own.close()
    }
  }), 120_000)

  it("the limit is time in which the thread works or stands still, not the time of the clock: an honest module that the machine runs late is waited for", () => inDir(async (dir) => {
    const own = new SchemaModules(3000)
    const spin = (ms: number): string => `for (const at = performance.now(); performance.now() < at + ${ms};);`
    try {
      const began = performance.now()
      const file = moduleOf(dir, "m", `${spin(900)} Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2000); ${spin(900)}`)
      expect(await own.load(file, "S")).toBeDefined()
      expect(performance.now() - began).toBeGreaterThan(3000)
    } finally {
      own.close()
    }
  }), 120_000)

  it.each([
    ["ends the process", "process.exit(0)", /^the schema m\.ts#S: its module ended its thread before it answered \(exit code 0\)$/],
    ["throws", "throw new Error('a check that throws')", /^the schema m\.ts#S: .*a check that throws/],
    ["takes no value", "return false", /^the schema m\.ts#S: .*the schema sampler gave up \(seed 1\)/],
  ] as const)("a check that %s gives no value, and the failure names the schema", (_, body, why) => inDir(async (dir) => {
    const own = new SchemaModules()
    try {
      const schema = (await own.load(moduleOf(dir, "m", "", `.check(Schema.makeFilter(() => { ${body} }))`), "S"))!
      const domain = { param: 0, schemaId: "m.ts#S", schema }
      expect(await failureOf(drawnFrom([[new SchemaDraw(domain, 1)]], [STR], codec))).toMatch(why)
    } finally {
      own.close()
    }
  }), 120_000)

  it("gets nothing from who started ts-lean, and answers what it is asked at once in the order of the questions", () => inDir(async (dir) => {
    writeFileSync(join(dir, "first.cjs"), "globalThis.first = true\n")
    const env = process.env as Record<string, string | undefined>
    const before = env.NODE_OPTIONS
    const own = new SchemaModules()
    env.NODE_OPTIONS = `--require=${join(dir, "first.cjs")}`
    try {
      const file = moduleOf(dir, "m", "const first = globalThis.first === true", ".check(Schema.makeFilter(() => !first))")
      const schema = (await own.load(file, "S"))!
      const answers = await Promise.all([schema.accepts(["a", "b"]), schema.accepts([]), schema.accepts(["A"]), schema.accepts(["c"])])
      expect(answers).toEqual([[true, true], [], [false], [true]])
    } finally {
      if (before === undefined) delete env.NODE_OPTIONS
      else env.NODE_OPTIONS = before
      own.close()
    }
  }), 120_000)
})
