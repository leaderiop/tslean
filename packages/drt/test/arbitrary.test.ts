import { readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import * as fc from "fast-check"
import { describe, expect, it } from "vitest"

import { FORM_REFUSALS, TslValueError, UNKNOWN_TYPE, decodeTsirModule, fromJson, programTypeTable, toJson, typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirModule, TsirType, TsirTypeDecl, TypeId, TypeTable, ValueCodec } from "@ts-lean/tsir"
import { NO_KEY_GENERATOR, arbitraryFor, argumentsArbitrary, correlate, DEPTH_LIMIT, finiteRanks, shallowerDepth, SPECIAL_NUMBERS, VALUE_LIMIT } from "../src/index.ts"
import { callsMade } from "../../front/test/support/calls-made.ts"
import { caseArbitrary, functionSeed, makeCase } from "../src/run.ts"
import { literalPools } from "../src/pools.ts"
import type { DrtFunction } from "../src/run.ts"

// Recorded per PROTOCOL §11.5: every run uses this fixed seed and logs it
// with its case count, so any failure is reproducible.
const SEED = 20260927
const RUNS = 400

const isSpecial = (x: number): boolean =>
  SPECIAL_NUMBERS.some((special) => Object.is(special, x) || special === x)

const numTy: TsirType = { k: "num" }
const strTy: TsirType = { k: "str" }

const listDecl = {
  k: "record",
  id: "t:demo#List",
  name: "List",
  fields: [
    { name: "value", type: numTy, optional: false },
    { name: "next", type: { k: "ref", decl: "t:demo#List" }, optional: true },
  ],
  exact: true,
} as const

const circleDecl = {
  k: "record",
  id: "t:demo#Circle",
  name: "Circle",
  fields: [{ name: "radius", type: numTy, optional: false }],
  exact: true,
} as const

const squareDecl = {
  k: "record",
  id: "t:demo#Square",
  name: "Square",
  fields: [{ name: "side", type: numTy, optional: false }],
  exact: true,
} as const

const shapeDecl = {
  k: "union",
  id: "t:demo#Shape",
  name: "Shape",
  tagField: "kind",
  variants: [
    { tag: "circle", record: "t:demo#Circle" },
    { tag: "square", record: "t:demo#Square" },
  ],
} as const

const userDecl = {
  k: "record",
  id: "t:demo#User",
  name: "User",
  fields: [
    { name: "id", type: numTy, optional: false },
    { name: "nick", type: strTy, optional: true, admitsUndefined: true },
  ],
  exact: true,
} as const

const types: TypeTable = typeTable([listDecl, circleDecl, squareDecl, shapeDecl, userDecl])
const codec = valueCodec(types)

function chainDepth(value: unknown): number {
  let depth = 0
  let node = value
  while (typeof node === "object" && node !== null && "next" in node) {
    depth += 1
    node = (node as { next: unknown }).next
    if (typeof node !== "object" || node === null) break
  }
  return depth
}

describe("arbitraryFor number weighting", () => {
  it("samples at least 10% special and boundary numbers", () => {
    console.log(`[drt] number weighting seed=${SEED} cases=${RUNS}`)
    const samples = fc.sample(arbitraryFor(numTy, codec), { numRuns: RUNS, seed: SEED })
    const specials = samples.filter((x): x is number => typeof x === "number" && isSpecial(x))
    expect(specials.length / RUNS).toBeGreaterThanOrEqual(0.1)
  })

  it("fires the negative-zero, NaN and infinity corners", () => {
    const samples = fc.sample(arbitraryFor(numTy, codec), { numRuns: RUNS, seed: SEED })
    expect(samples.some((x) => Object.is(x, -0))).toBe(true)
    expect(samples.some((x) => typeof x === "number" && Number.isNaN(x))).toBe(true)
    expect(samples.includes(Infinity) || samples.includes(-Infinity)).toBe(true)
    const negZeroEncoded = codec.encode(-0, numTy)
    expect(negZeroEncoded).toEqual({ k: "negZero" })
    const nanEncoded = codec.encode(NaN, numTy)
    expect(nanEncoded).toEqual({ k: "nan" })
  })
})

describe("arbitraryFor recursive types", () => {
  it("respects the declared depth bound via fc.letrec", () => {
    const cases = 300
    console.log(`[drt] recursion depth seed=${SEED} cases=${cases}`)
    const samples = fc.sample(arbitraryFor({ k: "ref", decl: listDecl.id }, codec, { maxDepth: 3 }), {
      numRuns: cases,
      seed: SEED,
    })
    const depths = samples.map(chainDepth)
    expect(Math.max(...depths)).toBeLessThanOrEqual(3)
    expect(depths.some((d) => d >= 2)).toBe(true)
  })
})

describe("arbitraryFor optional record fields", () => {
  it("generates both absent keys and undefined values where the field admits `undefined`", () => {
    const cases = 300
    const samples = fc.sample(
      arbitraryFor({ k: "ref", decl: userDecl.id }, codec, { maxDepth: 2 }),
      { numRuns: cases, seed: SEED },
    )
    const records = samples.filter(
      (v): v is Record<string, unknown> => typeof v === "object" && v !== null,
    )
    const absent = records.filter((r) => !("nick" in r))
    const undefinedValued = records.filter((r) => "nick" in r && r.nick === undefined)
    expect(absent.length).toBeGreaterThan(0)
    expect(undefinedValued.length).toBeGreaterThan(0)
  })
})

describe("arbitraryFor discriminated unions", () => {
  it("fires every variant tag", () => {
    const samples = fc.sample(
      arbitraryFor({ k: "ref", decl: shapeDecl.id }, codec, { maxDepth: 2 }),
      { numRuns: 200, seed: SEED },
    )
    const tags = samples.map((v) => (v as { kind: string }).kind)
    expect(tags).toContain("circle")
    expect(tags).toContain("square")
  })
})

describe("arbitraryFor round-trip oracle", () => {
  const matrix: ReadonlyArray<readonly [string, TsirType]> = [
    ["num", numTy],
    ["str", strTy],
    ["bool", { k: "bool" }],
    ["array of num", { k: "array", elem: numTy, readonly: false }],
    ["map str->num", { k: "map", key: strTy, value: numTy }],
    ["set of num", { k: "set", elem: numTy }],
    ["option num", { k: "option", some: numTy, none: "undef" }],
    ["tuple", { k: "tuple", elems: [numTy, strTy], readonly: false }],
    ["literal", { k: "lit", value: "fixed" }],
    ["record with optional", { k: "ref", decl: userDecl.id }],
    ["union", { k: "ref", decl: shapeDecl.id }],
  ]

  for (const [label, ty] of matrix) {
    it(`round-trips generated ${label} values through tsl-value/0`, () => {
      const arb = arbitraryFor(ty, codec)
      const samples = fc.sample(arb, { numRuns: 100, seed: SEED })
      for (const value of samples) {
        const encodedFirst = toJson(codec.encode(value, ty))
        const text = JSON.stringify(encodedFirst)
        const decoded = codec.decode(fromJson(JSON.parse(text)), ty)
        const encodedSecond = toJson(codec.encode(decoded, ty))
        expect(JSON.stringify(encodedSecond)).toBe(text)
      }
    })
  }
})

/** The objects reachable from `value` more than once (an object met twice, by any path). */
function sharedObjects(value: unknown): object[] {
  const seen = new Set<object>()
  const shared: object[] = []
  const visit = (x: unknown): void => {
    if (typeof x !== "object" || x === null) return
    if (seen.has(x)) {
      shared.push(x)
      return
    }
    seen.add(x)
    if (x instanceof Map) for (const [k, v] of x) { visit(k); visit(v) }
    else if (x instanceof Set) for (const v of x) visit(v)
    else for (const v of Object.values(x)) visit(v)
  }
  visit(value)
  return shared
}

describe("inputs are trees (ADR-EL-014 as amended by CCR-EL-284, EL-COMP-009 §8.7)", () => {
  it("no object of a case is reachable twice, across parameters, fields, elements, map values and ties", () => {
    const user: TsirType = { k: "ref", decl: userDecl.id as TypeId }
    const shape: TsirType = { k: "ref", decl: shapeDecl.id as TypeId }
    const list: TsirType = { k: "ref", decl: listDecl.id as TypeId }
    const params: TsirType[] = [
      { k: "array", elem: user, readonly: false },
      user,
      user,
      { k: "map", key: strTy, value: shape },
      { k: "tuple", elems: [shape, shape], readonly: false },
      list,
      list,
    ]
    // A record whose required array field is filled with the empty value at the depth bound (T-P4-10).
    const TREE = "t:demo#Tree" as TypeId
    const treeCodec = valueCodec(typeTable([listDecl, circleDecl, squareDecl, shapeDecl, userDecl,
      { k: "record", id: TREE, name: "Tree", exact: true, fields: [{ name: "kids", type: { k: "array", elem: { k: "ref", decl: TREE }, readonly: false }, optional: false }] } as unknown as TsirTypeDecl]))
    params.push({ k: "ref", decl: TREE }, { k: "ref", decl: TREE })
    const runs = 600
    console.log(`[drt] tree inputs seed=${SEED} cases=${runs}`)
    const cases = fc.sample(argumentsArbitrary(params, treeCodec, { maxDepth: 2 }), { numRuns: runs, seed: SEED })
    // The ties do run on structures: some case holds two equal, distinct users (a copied structure).
    const equalDistinct = cases.filter(([, a, b]) => a !== b && JSON.stringify(a) === JSON.stringify(b))
    expect(equalDistinct.length).toBeGreaterThan(0)
    for (const args of cases) expect(sharedObjects(args)).toEqual([])
  })
})

describe("arbitraryFor refusals (T-VAL-06: the form decides)", () => {
  const refusedText = (ty: TsirType, c: ValueCodec = codec): string => {
    const outcome = c.form(ty)
    if (!("refused" in outcome)) throw new Error("expected a refused form")
    return outcome.refused
  }

  it("refuses a function, bigint and what holds one with the codec's own refusal text, as a TslValueError", () => {
    const fn: TsirType = { k: "fn", params: [], result: numTy, throws: null }
    const cases: readonly TsirType[] = [fn, { k: "bigint" }, { k: "option", some: { k: "bigint" }, none: "null" }, { k: "array", elem: { k: "bigint" }, readonly: true }]
    for (const ty of cases) {
      let thrown: unknown
      try { arbitraryFor(ty, codec) } catch (error) { thrown = error }
      expect(thrown, ty.k).toBeInstanceOf(TslValueError)
      expect((thrown as TslValueError).reason, ty.k).toBe(refusedText(ty))
    }
    expect(refusedText(fn)).toBe(FORM_REFUSALS.fn)
    expect(refusedText({ k: "bigint" })).toBe(FORM_REFUSALS.bigint)
  })

  it("refuses an unresolved declaration with the codec's text", () => {
    const ty = ref("t:demo#Missing")
    expect(() => arbitraryFor(ty, codec)).toThrow(TslValueError)
    try { arbitraryFor(ty, codec) } catch (error) { expect((error as TslValueError).reason).toBe(FORM_REFUSALS.noDeclaration("t:demo#Missing")) }
  })

  it("a declaration that mentions a refused type is refused with the declaration's `has no codec` text", () => {
    const g = graph([rec("t:z#Holder", [["f", { k: "fn", params: [], result: numTy, throws: null }, false]])])
    const ty = ref("t:z#Holder")
    expect(() => arbitraryFor(ty, g)).toThrow(TslValueError)
    try { arbitraryFor(ty, g) } catch (error) { expect((error as TslValueError).reason).toBe(refusedText(ty, g)) }
  })

  it("a raw position (lib, opaque, alone or nested) has no generator, and is not a form refusal", () => {
    const lib: TsirType = { k: "lib", model: "Effect" as never, args: [] }
    const opaque: TsirType = { k: "opaque", origin: "unknown" as never }
    const holder = graph([rec("t:z#Raw", [["o", opaque, false]])])
    for (const [ty, c] of [[lib, codec], [opaque, codec], [arr(lib), codec], [{ k: "tuple", elems: [numTy, opaque], readonly: true } as TsirType, codec], [ref("t:z#Raw"), holder]] as const) {
      let thrown: unknown
      try { arbitraryFor(ty, c) } catch (error) { thrown = error }
      expect(thrown, JSON.stringify(ty)).toBeInstanceOf(Error)
      expect(thrown, JSON.stringify(ty)).not.toBeInstanceOf(TslValueError)
      expect((thrown as Error).message, JSON.stringify(ty)).toBe("no generator for a raw position")
    }
  })

  it("a map or set key that is no primitive, literal or enum has no generator", () => {
    const g = graph([rec("t:z#K", [["a", numTy, false]])])
    for (const ty of [{ k: "set", elem: ref("t:z#K") }, { k: "map", key: ref("t:z#K"), value: numTy }] as TsirType[]) {
      expect(() => arbitraryFor(ty, g)).toThrow(NO_KEY_GENERATOR)
    }
  })
})

describe("arbitraryFor refusal parity with the codec over the corpus (T-VAL-06)", () => {
  it("every corpus parameter type is refused iff its form is refused (equal text) or is raw somewhere; nothing else refuses", () => {
    const { modules, codec: c } = corpus()
    let refusedByForm = 0
    let generated = 0
    for (const m of modules) for (const f of m.functions) for (const [i, p] of f.params.entries()) {
      const where = `${f.id}#${i}`
      const outcome = c.form(p.type)
      let thrown: unknown
      try { arbitraryFor(p.type, c) } catch (error) { thrown = error }
      if ("refused" in outcome) {
        refusedByForm += 1
        expect(thrown, where).toBeInstanceOf(TslValueError)
        expect((thrown as TslValueError).reason, where).toBe(outcome.refused)
      } else if (thrown === undefined) generated += 1
      else {
        expect(thrown, where).not.toBeInstanceOf(TslValueError)
        expect((thrown as Error).message, where).toMatch(/^(no generator for a raw position|tsl-value: type .* has no finite value)/)
      }
    }
    console.log(`[drt] corpus parity: ${generated} generated, ${refusedByForm} refused by form`)
    expect(generated).toBeGreaterThan(100)
  })
})

describe("map and set keys draw only what their key form admits (T-VAL-06)", () => {
  const g = graph([
    enumDecl("t:k#Color", ["red", "green", "blue"]),
    { k: "alias", id: "t:k#Dir", name: "Dir", target: { k: "lit", value: "up" } } as unknown as TsirTypeDecl,
  ])
  const keyed: readonly (readonly [string, TsirType, readonly unknown[]])[] = [
    ["Set<enum>", { k: "set", elem: ref("t:k#Color") }, ["red", "green", "blue"]],
    ["Map<enum, number>", { k: "map", key: ref("t:k#Color"), value: numTy }, ["red", "green", "blue"]],
    ["Set<\"a\">", { k: "set", elem: { k: "lit", value: "a" } }, ["a"]],
    ["Set<alias of literal>", { k: "set", elem: ref("t:k#Dir") }, ["up"]],
    ["Map<2 | 3, string>", { k: "map", key: { k: "lit", value: 2 }, value: strTy }, [2]],
    ["Set<true>", { k: "set", elem: { k: "lit", value: true } }, [true]],
  ]
  for (const [label, ty, members] of keyed) {
    it(`${label}: never a key outside the form's members, over 1000 samples (seed ${SEED})`, () => {
      const samples = fc.sample(arbitraryFor(ty, g), { numRuns: 1000, seed: SEED })
      const keys = samples.flatMap((x) => [...(x instanceof Map ? x.keys() : (x as Set<unknown>).values())])
      expect(keys.length, "keys were drawn").toBeGreaterThan(0)
      expect(keys.filter((k) => !members.includes(k))).toEqual([])
      expect(new Set(keys).size, "every member is drawn").toBe(members.length)
      expect(illTyped(samples, ty, g)).toEqual([])
    })
  }

  it("a primitive key form draws every key of its kind, and the samples encode", () => {
    for (const ty of [{ k: "set", elem: numTy }, { k: "map", key: strTy, value: numTy }, { k: "set", elem: { k: "bool" }, readonly: true }] as TsirType[]) {
      const samples = fc.sample(arbitraryFor(ty, codec), { numRuns: 300, seed: SEED })
      expect(samples.some((x) => (x instanceof Map ? x.size : (x as Set<unknown>).size) > 0)).toBe(true)
      // `frac` keys are distinct to the generator but one to the model ("outside"): the samples still inhabit the type.
      expect(illTyped(samples, ty, codec)).toEqual([])
    }
  })
})

/* ---------------- T-P4-10: every sample inhabits its type ---------------- */

/** Each sample must inhabit `ty` as a JS value, encode to tsl-value/0, pass
 * the strict JSON decoder (`fromJson`), inhabit `ty` as an ENCODING (what
 * the Lean oracle's decoders accept), and decode back to a JS value that
 * still inhabits `ty`. Returns the failures (empty when all hold). */
function illTyped(samples: readonly unknown[], ty: TsirType, c: ValueCodec): string[] {
  const bad: string[] = []
  for (const x of samples) {
    const encoded = c.encodeAt(x, ty)
    if (!encoded.ok) { bad.push(`value ${String(x)}: ${encoded.path}: ${encoded.reason}`); continue }
    const shown = (): string => JSON.stringify(toJson(encoded.value))
    const wire = fromJson(JSON.parse(shown()))
    const mismatch = c.inhabits(wire, ty)
    if (mismatch !== null) { bad.push(`encoding ${shown()}: ${mismatch}`); continue }
    const decoded = c.encodeAt(c.decode(wire, ty), ty)
    if (!decoded.ok) bad.push(`decoded ${shown()}: ${decoded.path}: ${decoded.reason}`)
  }
  return bad
}

const REPO = resolve(import.meta.dirname, "../../..")

function corpus(): { readonly modules: readonly TsirModule[]; readonly codec: ValueCodec } {
  const dir = join(REPO, "fixtures/golden/tsir")
  const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8")) as { schemaVersion: string; modules: string[] }
  // The strict decoder (EL-COMP-005 §8): an unknown key or version is refused.
  const modules = manifest.modules.map((path) =>
    decodeTsirModule(manifest.schemaVersion, JSON.parse(readFileSync(join(dir, `${path.replace(/\//g, "__").replace(/\.ts$/, "")}.tsir.json`), "utf8"))))
  return { modules, codec: valueCodec(programTypeTable(modules)) }
}

/** A hand-built declaration graph for the depth-bound corners. */
function graph(decls: readonly TsirTypeDecl[]): ValueCodec {
  return valueCodec(typeTable(decls))
}
const ref = (decl: string): TsirType => ({ k: "ref", decl: decl as TypeId })
const rec = (id: string, fields: readonly (readonly [string, TsirType, boolean])[]): TsirTypeDecl =>
  ({ k: "record", id, name: id.split("#")[1], fields: fields.map(([name, type, optional]) => ({ name, type, optional })), exact: true }) as unknown as TsirTypeDecl
const union = (id: string, variants: readonly (readonly [string, string])[]): TsirTypeDecl =>
  ({ k: "union", id, name: id.split("#")[1], tagField: "tag", variants: variants.map(([tag, record]) => ({ tag, record })) }) as unknown as TsirTypeDecl
const enumDecl = (id: string, members: readonly string[]): TsirTypeDecl =>
  ({ k: "enum", id, name: id.split("#")[1], members }) as unknown as TsirTypeDecl
const arr = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: true })

describe("arbitraryFor at the depth bound (T-P4-10)", () => {
  // `PNode { children: PNode[] ; op: Op ; rule: Rule }` with `Rule` a union
  // whose `Nest` variant needs another `Rule`: every ref kind at the bound.
  const decls = [
    rec("t:m#PNode", [["children", arr(ref("t:m#PNode")), false], ["op", ref("t:m#Op"), false], ["rule", ref("t:m#Rule"), false], ["parent", ref("t:m#PNode"), true]]),
    enumDecl("t:m#Op", ["Lt", "Gte"]),
    union("t:m#Rule", [["nest", "t:m#Nest"], ["leaf", "t:m#Leaf"]]),
    rec("t:m#Nest", [["inner", ref("t:m#Rule"), false]]),
    rec("t:m#Leaf", [["n", { k: "num" }, false]]),
    // Mutual recursion: `Policy` ↔ `Rule2`, finite only through `Deny`.
    union("t:m#Policy", [["allOf", "t:m#AllOf"], ["deny", "t:m#Deny"]]),
    rec("t:m#AllOf", [["rule", ref("t:m#Rule2"), false]]),
    rec("t:m#Rule2", [["policy", ref("t:m#Policy"), false], ["label", { k: "str" }, false]]),
    rec("t:m#Deny", []),
    // No finite value: `Loop.next` is required.
    rec("t:m#Loop", [["next", ref("t:m#Loop"), false]]),
    rec("t:m#Holder", [["loop", ref("t:m#Loop"), true], ["loops", arr(ref("t:m#Loop")), false], ["n", { k: "num" }, false]]),
    union("t:m#Mixed", [["loop", "t:m#Loop"], ["leaf", "t:m#Leaf"]]),
  ]
  const g = graph(decls)

  for (const [label, ty] of [
    ["a record with recursive required fields", ref("t:m#PNode")],
    ["a union with a recursive variant", ref("t:m#Rule")],
    ["mutually recursive unions and records", ref("t:m#Policy")],
    ["an enum", ref("t:m#Op")],
    ["an array of records", arr(ref("t:m#PNode"))],
    ["a record whose optional/array fields have no finite value", ref("t:m#Holder")],
    ["a union with a variant that has no finite value", ref("t:m#Mixed")],
  ] as const) {
    it(`every sample of ${label} is well-typed at depths 0..3 (seed ${SEED})`, () => {
      for (const maxDepth of [0, 1, 2, 3]) {
        const samples = fc.sample(arbitraryFor(ty, g, { maxDepth }), { numRuns: 300, seed: SEED })
        expect(illTyped(samples, ty, g), `maxDepth ${maxDepth}`).toEqual([])
      }
    })
  }

  it("at the bound picks the smallest variant and cuts optional fields", () => {
    const samples = fc.sample(arbitraryFor(ref("t:m#Rule"), g, { maxDepth: 0 }), { numRuns: 100, seed: SEED })
    expect(new Set(samples.map((s) => (s as { tag: string }).tag))).toEqual(new Set(["leaf"]))
    const nodes = fc.sample(arbitraryFor(ref("t:m#PNode"), g, { maxDepth: 0 }), { numRuns: 100, seed: SEED }) as Record<string, unknown>[]
    for (const node of nodes) {
      expect(node.children).toEqual([])
      expect("parent" in node).toBe(false)
    }
    const policies = fc.sample(arbitraryFor(ref("t:m#Policy"), g, { maxDepth: 0 }), { numRuns: 50, seed: SEED })
    expect(new Set(policies.map((s) => (s as { tag: string }).tag))).toEqual(new Set(["deny"]))
  })

  it("never generates a part that has no finite value", () => {
    const holders = fc.sample(arbitraryFor(ref("t:m#Holder"), g), { numRuns: 200, seed: SEED }) as Record<string, unknown>[]
    for (const h of holders) {
      expect("loop" in h).toBe(false)
      expect(h.loops).toEqual([])
    }
    const mixed = fc.sample(arbitraryFor(ref("t:m#Mixed"), g), { numRuns: 100, seed: SEED })
    expect(mixed.every((m) => (m as { tag: string }).tag === "leaf")).toBe(true)
  })

  it("gives each sample a fresh empty collection (no state shared between runs)", () => {
    const [a, b] = fc.sample(arbitraryFor(ref("t:m#PNode"), g, { maxDepth: 0 }), { numRuns: 2, seed: SEED }) as { children: unknown[] }[]
    expect(a!.children).not.toBe(b!.children)
  })

  it("refuses, with a reason, a type with no finite value (never an ill-typed sample)", () => {
    expect(() => arbitraryFor(ref("t:m#Loop"), g)).toThrow(/tsl-value: type Loop has no finite value/)
    expect(() => arbitraryFor({ k: "tuple", elems: [{ k: "num" }, ref("t:m#Loop")], readonly: true }, g)).toThrow(/no finite value/)
  })
})

describe("arbitraryFor over the corpus (T-P4-10)", () => {
  it(`every sample of every corpus parameter type decodes strictly and inhabits its type (seed ${SEED})`, () => {
    const { modules, codec: corpusCodec } = corpus()
    const params = modules.flatMap((m) => m.functions.flatMap((f) => f.params.map((p, i) => ({ where: `${f.id}#${i}`, type: p.type }))))
    let checked = 0
    const refused: string[] = []
    const failures: string[] = []
    for (const { where, type } of params) {
      let arb: fc.Arbitrary<unknown>
      try {
        arb = arbitraryFor(type, corpusCodec)
      } catch (error) {
        // Only a type without a form (functions, bigint, null) or a raw
        // position (library models, opaque) may refuse; a corpus type with no
        // finite value would be a finding, and this assertion names it.
        const text = error instanceof TslValueError ? error.reason : String(error)
        expect(text, where).toMatch(/cannot cross the oracle boundary|no tsl-value\/0 encoding|is not a tsl-value\/0 value|has no codec|no generator for a raw position/)
        refused.push(where)
        continue
      }
      const samples = fc.sample(arb, { numRuns: 40, seed: SEED })
      for (const bad of illTyped(samples, type, corpusCodec)) failures.push(`${where}: ${bad}`)
      checked += samples.length
    }
    console.log(`[drt] corpus params seed=${SEED} params=${params.length} samples=${checked} refused=${refused.length}`)
    expect(failures).toEqual([])
    expect(checked).toBeGreaterThan(1000)
  })
})

describe("depth-bound refusals and the encoding checker's edges (T-P4-10 review)", () => {
  const g = graph([
    // Every variant recurses through a required field: no finite value.
    union("t:r#U", [["a", "t:r#A"], ["b", "t:r#B"]]),
    rec("t:r#A", [["u", ref("t:r#U"), false]]),
    rec("t:r#B", [["u", ref("t:r#U"), false], ["n", { k: "num" }, false]]),
    // Alias-only cycle, and an alias whose only finite value is `[]`.
    { k: "alias", id: "t:r#X", name: "X", target: ref("t:r#Y") } as unknown as TsirTypeDecl,
    { k: "alias", id: "t:r#Y", name: "Y", target: ref("t:r#X") } as unknown as TsirTypeDecl,
    { k: "alias", id: "t:r#Tree", name: "Tree", target: arr(ref("t:r#Tree")) } as unknown as TsirTypeDecl,
    // An alias cycle through `T | undefined` (no component consumed).
    { k: "alias", id: "t:r#OptA", name: "OptA", target: { k: "option", some: ref("t:r#OptB"), none: "undef" } } as unknown as TsirTypeDecl,
    { k: "alias", id: "t:r#OptB", name: "OptB", target: ref("t:r#OptA") } as unknown as TsirTypeDecl,
    // Finite only through an optional field of the mutual partner.
    rec("t:r#P", [["child", ref("t:r#Q"), true], ["v", { k: "num" }, false]]),
    rec("t:r#Q", [["parent", ref("t:r#P"), false]]),
    enumDecl("t:r#E", ["a", "b"]),
  ])

  it("refuses an all-recursive union and an alias cycle; builds the finite ones", () => {
    expect(() => arbitraryFor(ref("t:r#U"), g)).toThrow(/type U has no finite value/)
    // An alias cycle has no form: it is refused with the codec's (the oracle's) text, before any rank.
    expect(() => arbitraryFor(ref("t:r#X"), g)).toThrow(FORM_REFUSALS.aliasRecursion("X"))
    // An alias of a structural type that mentions itself (`type Tree = Tree[]`) has no form either: the oracle refuses it, so the generator does too
    // (before T-VAL-06 the generator alone built `[]` for it).
    expect(() => arbitraryFor(ref("t:r#Tree"), g)).toThrow(FORM_REFUSALS.aliasRecursion("Tree"))
    const qs = fc.sample(arbitraryFor(ref("t:r#Q"), g, { maxDepth: 0 }), { numRuns: 50, seed: SEED }) as { parent: Record<string, unknown> }[]
    expect(qs.every((q) => !("child" in q.parent) && typeof q.parent.v === "number")).toBe(true)
  })
})

/* T-P4-07: generator power. A boundary flip (`<` emitted as `<=`) is only
 * observable on a case whose operands are EQUAL; two independently drawn
 * numbers almost never are. The PR profile (200 cases per function) must
 * still see it: correlated values (ties) and directed literal pools. */
describe("generator power: correlated values and directed pools (T-P4-07)", () => {
  const { modules, codec: corpusCodec } = corpus()
  const pools = new Map(modules.map((m) => [m.path as string, literalPools(m)] as const))
  const drtFn = (key: string): DrtFunction => {
    const mod = modules.find((m) => m.functions.some((f) => f.id === key))!
    const f = mod.functions.find((g) => g.id === key)!
    return { key, module: mod.path, params: f.params.map((p) => p.type) } as unknown as DrtFunction
  }

  interface PNode { readonly tag: string; readonly op: string; readonly bound: number; readonly children: readonly PNode[] }
  /** `evalTree` of fixtures/apps/predicate-tree.ts with its `<` and `>=`
   * replaceable: the reviewer-seeded corpus mutation (T-P4-05). */
  const evalTree = (n: PNode, x: number, lt: (a: number, b: number) => boolean, ge: (a: number, b: number) => boolean): boolean => {
    if (n.tag === "true") return true
    if (n.tag === "false") return false
    if (n.tag === "compare") {
      if (n.op === "Eq") return n.bound === x
      if (n.op === "Neq") return n.bound !== x
      if (n.op === "Gte") return ge(x, n.bound)
      return lt(x, n.bound)
    }
    const results = n.children.map((c) => evalTree(c, x, lt, ge))
    if (n.tag === "and") return results.every((r) => r)
    if (n.tag === "or") return results.some((r) => r)
    if (n.tag === "negate") return !results.some((r) => r)
    return false
  }
  const lt = (a: number, b: number): boolean => a < b
  const le = (a: number, b: number): boolean => a <= b
  const ge = (a: number, b: number): boolean => a >= b
  const gt = (a: number, b: number): boolean => a > b
  const KEY = "v:apps/predicate-tree.ts#evalTree"
  const PR_CASES = 200
  const DEFAULT_SEED = 0x5eed4050
  /** The cases of one seed that tell `<` from `<=` and `>=` from `>`. */
  const kills = (seed: number): { readonly lt: number; readonly ge: number } => {
    const fn = drtFn(KEY)
    const samples = fc.sample(caseArbitrary(fn, corpusCodec, pools.get(fn.module)), { seed, numRuns: PR_CASES }) as [PNode, number][]
    let ltKills = 0
    let geKills = 0
    for (const [n, x] of samples) {
      const original = evalTree(n, x, lt, ge)
      if (original !== evalTree(n, x, le, ge)) ltKills += 1
      if (original !== evalTree(n, x, lt, gt)) geKills += 1
    }
    return { lt: ltKills, ge: geKills }
  }

  it(`the PR profile's ${PR_CASES} evalTree cases distinguish both boundary flips (< vs <=, >= vs >) for the default seed`, () => {
    const hits = kills(functionSeed(DEFAULT_SEED, KEY))
    expect(hits.lt).toBeGreaterThan(0)
    expect(hits.ge).toBeGreaterThan(0)
  })

  it(`...and for nearly every other seed (not a lucky default: 16 seeds, ${PR_CASES} cases each)`, () => {
    const seeds = Array.from({ length: 16 }, (_, i) => (i + 1) * 7919)
    const per = seeds.map(kills)
    const lts = per.filter((k) => k.lt > 0).length
    const ges = per.filter((k) => k.ge > 0).length
    console.log(`[drt] evalTree boundary flips: < vs <= found by ${lts}/16 seeds, >= vs > by ${ges}/16`)
    expect(lts).toBeGreaterThanOrEqual(16)
    expect(ges).toBeGreaterThanOrEqual(15)
  })

  it(`every correlated sample of every corpus function's arguments is well-typed (seed ${SEED})`, () => {
    const failures: string[] = []
    let checked = 0
    for (const m of modules) {
      for (const f of m.functions) {
        if (f.params.length === 0) continue
        const params = f.params.map((p) => p.type)
        let arb: fc.Arbitrary<unknown[]>
        try {
          arb = argumentsArbitrary(params, corpusCodec, { literals: pools.get(m.path)!, paramPools: pools.get(m.path)!.params?.[f.id] ?? [] })
        } catch (error) {
          expect(String(error), f.id).toMatch(/outside DRT generation|bigint values/)
          continue
        }
        // The harness's own check (`makeCase`): every argument inhabits its
        // type and its encoding decodes strictly; the wire form is the
        // run's (sentinel-spelled strings in `{utf16}`, T-P4-12).
        const fn = { ...drtFn(f.id), params } as DrtFunction
        fc.sample(arb, { numRuns: 60, seed: SEED }).forEach((args, i) => {
          if (makeCase(fn, args, i, corpusCodec).illTyped) failures.push(`${f.id}: ${JSON.stringify(args)}`)
          checked += 1
        })
      }
    }
    console.log(`[drt] correlated corpus arguments seed=${SEED} samples=${checked}`)
    expect(failures).toEqual([])
    expect(checked).toBeGreaterThan(1000)
  })

  it("ties make numbers across parameters equal and adjacent, and leave some cases independent", () => {
    const pairs = fc.sample(argumentsArbitrary([numTy, numTy], codec), { numRuns: 2000, seed: SEED }) as [number, number][]
    const equal = pairs.filter(([a, b]) => Object.is(a, b) || a === b).length / pairs.length
    const adjacent = pairs.filter(([a, b]) => Math.abs(a - b) === 1).length / pairs.length
    console.log(`[drt] ties seed=${SEED}: equal ${equal}, adjacent ${adjacent}`)
    expect(equal).toBeGreaterThan(0.3)
    expect(adjacent).toBeGreaterThan(0.1)
    // Without ties two doubles essentially never coincide: the baseline.
    const independent = fc.sample(fc.tuple(arbitraryFor(numTy, codec), arbitraryFor(numTy, codec)), { numRuns: 2000, seed: SEED })
    expect(independent.filter(([a, b]) => a === b).length / 2000).toBeLessThan(0.1)
    expect(pairs.filter(([a, b]) => a !== b && Math.abs(a - b) !== 1).length / pairs.length).toBeGreaterThan(0.08)
  })

  it("a broadcast tie reaches a value deep in a structure: every element of a list can equal the other argument", () => {
    const ty: TsirType = { k: "array", elem: numTy, readonly: true }
    const cases = fc.sample(argumentsArbitrary([ty, numTy], codec), { numRuns: 1000, seed: SEED }) as [number[], number][]
    expect(cases.some(([xs, x]) => xs.length >= 3 && xs.every((e) => e === x))).toBe(true)
  })

  it("ties never write a union's tag, a literal-typed field, a map key or a set member", () => {
    const tagged = fc.sample(argumentsArbitrary([{ k: "ref", decl: shapeDecl.id as TypeId }, { k: "ref", decl: shapeDecl.id as TypeId }], codec), { numRuns: 500, seed: SEED })
    for (const args of tagged) for (const a of args) expect(codec.encodeAt(a, { k: "ref", decl: shapeDecl.id as TypeId }).ok).toBe(true)
    const lit: TsirType = { k: "tuple", elems: [{ k: "lit", value: 3 }, numTy], readonly: true }
    const withLit = fc.sample(argumentsArbitrary([lit, numTy], codec), { numRuns: 500, seed: SEED }) as [[number, number], number][]
    expect(withLit.every(([[three]]) => three === 3)).toBe(true)
    const mapTy: TsirType = { k: "map", key: numTy, value: numTy }
    const maps = fc.sample(argumentsArbitrary([mapTy, numTy], codec), { numRuns: 300, seed: SEED })
    for (const args of maps) expect(codec.encodeAt(args[0], mapTy).ok).toBe(true)
  })

  it("correlate works on a copy: the generated value fast-check keeps for shrinking is never mutated", () => {
    const args = [[1, 2, 3], 7] as unknown[]
    const before = JSON.stringify(args)
    const out = correlate(args, [{ k: "array", elem: numTy, readonly: true }, numTy], codec, [{ group: 0, target: 0, source: 0, delta: 0, all: true }])
    expect(JSON.stringify(args)).toBe(before)
    expect(out).not.toBe(args)
    expect(new Set((out[0] as number[]).concat(out[1] as number)).size).toBe(1)
  })

  it("the copy of a zero is the other zero, of a number and of a value typed `unknown`, and the same one for a small target (T-P6-683)", () => {
    const tied = (v: number, delta: -1 | 0 | 1, target = 2 ** 16 + 1): unknown => correlate([v, 9], [numTy, numTy], codec, [{ group: 0, target, source: 0, delta, all: false }])[1]
    expect([tied(0, 0), tied(-0, 0), tied(5, 0)]).toEqual([-0, 0, 5])
    expect([tied(0, 0, 1), tied(-0, 0, 1)]).toEqual([0, -0])
    expect([tied(0, -1), tied(0, 1), tied(-0, 1), tied(5, 1)]).toEqual([-1, 1, 1, 6])
    const both = (v: number): readonly unknown[] => correlate([v, v], [UNKNOWN_TYPE, UNKNOWN_TYPE], codec, [{ group: 0, target: 2 ** 16, source: 0, delta: 0, all: false }])
    expect(both(0).filter((x) => Object.is(x, -0))).toHaveLength(1)
    expect(both(-0).filter((x) => Object.is(x, -0))).toHaveLength(1)
    expect(both(5)).toEqual([5, 5])
  })

  // `a.level >= b.level ? a.level : b.level` with `>` gives the other zero, and no other number (T-P6-683).
  it.each(["joinLabel", "meetLabel"])(`the PR profile's ${PR_CASES} cases of %s meet 0 and -0 as the two levels, for the default seed and for nearly every other`, (name) => {
    const key = `v:apps/label-lattice.ts#${name}`
    const fn = drtFn(key)
    const met = (seed: number): number => (fc.sample(caseArbitrary(fn, corpusCodec, pools.get(fn.module)), { seed, numRuns: PR_CASES }) as { readonly level: number }[][]).filter(([a, b]) => a!.level === 0 && b!.level === 0 && !Object.is(a!.level, b!.level)).length
    const others = Array.from({ length: 32 }, (_, i) => met((i + 1) * 7919))
    console.log(`[drt] ${name} the two zeros: ${met(functionSeed(DEFAULT_SEED, key))} cases for the default seed, others ${others.join(" ")}`)
    expect(met(functionSeed(DEFAULT_SEED, key))).toBeGreaterThan(0)
    expect(others.filter((n) => n > 0).length).toBeGreaterThanOrEqual(31)
  })

  it("directed pools: the literals a field or a parameter is compared against, a number with its neighbours, and one non-matching string", () => {
    const tree = pools.get("apps/predicate-tree.ts")!
    expect(tree.fields?.tag?.strings).toEqual(["", "and", "compare", "false", "negate", "or", "true"])
    expect(tree.fields?.op?.strings).toEqual(["", "Eq", "Gte", "Neq"])
    const solo = pools.get("apps/combining-algorithms.ts")!.params?.["v:apps/combining-algorithms.ts#soloDecision"]
    expect(solo?.[0]?.strings).toContain("admin")
    const guard = pools.get("apps/number-guard-erasure.ts")!
    const nums = Object.values(guard.params ?? {}).flatMap((ps) => ps.flatMap((p) => p?.numbers ?? []))
    expect(nums).toEqual(expect.arrayContaining([-1, 0, 1]))
  })

  it("a field with a directed pool takes a pool literal in most cases (tag === \"compare\" is no longer rare)", () => {
    const fn = drtFn(KEY)
    const samples = fc.sample(caseArbitrary(fn, corpusCodec, pools.get(fn.module)), { seed: SEED, numRuns: 1000 }) as [PNode, number][]
    expect(samples.filter(([n]) => n.tag === "compare").length / 1000).toBeGreaterThan(0.06)
  })

  it("strings mix high-BMP and astral characters, so UTF-16 and code-point order disagree within a case (EV-11)", () => {
    const cp = (s: string): number[] => Array.from(s, (c) => c.codePointAt(0)!)
    const cpLess = (a: string, b: string): boolean => {
      const x = cp(a)
      const y = cp(b)
      for (let i = 0; i < Math.min(x.length, y.length); i += 1) if (x[i] !== y[i]) return x[i]! < y[i]!
      return x.length < y.length
    }
    const lists = fc.sample(argumentsArbitrary([{ k: "array", elem: strTy, readonly: true }], codec), { numRuns: 200, seed: SEED }) as [string[]][]
    const disagree = lists.filter(([xs]) => xs.some((a) => xs.some((b) => (a < b) !== cpLess(a, b))))
    expect(disagree.length).toBeGreaterThan(0)
  })
})

/* ---------------- reviewer pins (T-VAL-06: survivors of the reviewer's mutations) ---------------- */

describe("the form-driven builders keep their positions typed (T-VAL-06 review)", () => {
  const g = graph([
    rec("t:v#Loop", [["next", ref("t:v#Loop"), false]]),
    rec("t:v#Leaf", [["n", numTy, false]]),
    rec("t:v#Holder", [
      ["byName", { k: "map", key: strTy, value: ref("t:v#Leaf") }, false],
      ["maybeLoop", { k: "option", some: ref("t:v#Loop"), none: "undef" }, false],
      ["yes", { k: "lit", value: true }, false],
      ["no", { k: "lit", value: false }, false],
      ["three", { k: "lit", value: 3 }, false],
    ]),
  ])

  it("a declaration reached only through a map VALUE is generated (not an empty map), and the boolean literals are exact", () => {
    const samples = fc.sample(arbitraryFor(ref("t:v#Holder"), g), { numRuns: 200, seed: SEED }) as Record<string, unknown>[]
    expect(samples.some((h) => (h.byName as Map<string, unknown>).size > 0)).toBe(true)
    for (const h of samples) {
      expect(h.yes).toBe(true)
      expect(h.no).toBe(false)
      expect(h.three).toBe(3)
      // An option over a type with no finite value is always none.
      expect(h.maybeLoop).toBeUndefined()
    }
    expect(illTyped(samples, ref("t:v#Holder"), g)).toEqual([])
  })

  it("a boolean key draws both values", () => {
    const keys = new Set<unknown>()
    for (const s of fc.sample(arbitraryFor({ k: "set", elem: { k: "bool" } }, g), { numRuns: 200, seed: SEED }) as Set<unknown>[]) for (const k of s) keys.add(k)
    expect(keys).toEqual(new Set([true, false]))
  })
})

describe("the literal pools of a module (T-P6-382)", () => {
  it("read a type that several paths lead to once: 40 levels of pairs, in a declaration and in a comparison", () => {
    const deep = Array.from({ length: 40 }).reduce<TsirType>((t) => ({ k: "tuple", elems: [t, t], readonly: true }), { k: "lit", value: "deep" })
    const literal = { k: "lit", value: 11, type: numTy }
    const x = { k: "var", ref: "l:x", type: numTy }
    const body = [{ k: "expr", value: { k: "tuple", items: [{ k: "eq", l: x, r: literal, type: { k: "bool" } }], type: numTy } }]
    const mod = {
      path: "p.ts", constants: [], externals: [], assumptions: [],
      types: [{ k: "alias", id: "t:p.ts#D", name: "D", target: deep }],
      functions: [{ k: "function", id: "v:p.ts#f", name: "f", params: [{ id: "l:x", name: "x", type: numTy }], result: numTy, body }],
    } as unknown as TsirModule
    const pools = literalPools(mod)
    expect(pools.strings).toContain("deep")
    expect(pools.numbers).toEqual(expect.arrayContaining([10, 11, 12]))
  })

  it.each<[string, (next: TsirType) => TsirType, boolean]>([
    ["an optional field", (next) => ({ k: "option", some: next, none: "undef" }), true],
    ["a list", (next) => ({ k: "array", elem: next, readonly: true }), false],
  ])("a chain of 10,000 records, each with the next one in %s, needs no stack as deep (T-P6-484)", (_, hold, optional) => {
    const n = 10_000
    const decls = Array.from({ length: n }, (_, i) => ({
      k: "record", id: `t:c.ts#C${i}`, name: `C${i}`, exact: true,
      fields: [{ name: "k", type: numTy, optional: false }, ...(i === n - 1 ? [] : [{ name: "n", type: hold({ k: "ref", decl: `t:c.ts#C${i + 1}` as TypeId }), optional }])],
    })) as unknown as TsirTypeDecl[]
    const root: TsirType = { k: "ref", decl: "t:c.ts#C0" as TypeId }
    const codec = valueCodec(typeTable(decls))
    for (const value of fc.sample(arbitraryFor(root, codec), { seed: SEED, numRuns: 20 })) expect(codec.encodeAt(value, root).ok).toBe(true)
  })

  it("whether a string may name a key is asked without a stack as deep as a chain of 40,000 records (T-P6-448)", () => {
    const n = 40_000
    const decls = Array.from({ length: n }, (_, i) => ({
      k: "record", id: `t:c.ts#C${i}`, name: `C${i}`, exact: true,
      fields: [{ name: "n", type: i === n - 1 ? numTy : { k: "option", some: { k: "ref", decl: `t:c.ts#C${i + 1}` }, none: "undef" }, optional: true }],
    })) as unknown as TsirTypeDecl[]
    expect(() => argumentsArbitrary([{ k: "ref", decl: "t:c.ts#C0" as TypeId }], valueCodec(typeTable(decls)))).not.toThrow()
  })

  it("reaches a record that only an alias names, and at the depth bound gives a tuple all its elements", () => {
    const decls = [
      { k: "alias", id: "t:c.ts#Alias", name: "Alias", target: { k: "ref", decl: "t:c.ts#Leaf" } },
      { k: "record", id: "t:c.ts#Leaf", name: "Leaf", exact: true, fields: [{ name: "pair", type: { k: "tuple", elems: [numTy, strTy], readonly: true }, optional: false }] },
    ] as unknown as TsirTypeDecl[]
    const root: TsirType = { k: "ref", decl: "t:c.ts#Alias" as TypeId }
    for (const maxDepth of [0, 1, 3]) {
      for (const value of fc.sample(arbitraryFor(root, valueCodec(typeTable(decls)), { maxDepth }), { seed: SEED, numRuns: 10 })) expect(value).toEqual({ pair: [expect.any(Number), expect.any(String)] })
    }
  })
})

describe("a type whose values are too large (T-P6-448)", () => {
  const partsOf = (x: unknown): number => (typeof x === "object" && x !== null ? Object.values(x).reduce((sum: number, part) => sum + partsOf(part), 1) : 1)
  const chain = (levels: number, next: (t: TsirType) => TsirType): TsirType => Array.from({ length: levels }).reduce<TsirType>((t) => next(t), numTy)
  const pair = (t: TsirType): TsirType => ({ k: "tuple", elems: [t, t], readonly: true })
  const records = (levels: number): ValueCodec => valueCodec(typeTable(Array.from({ length: levels + 1 }, (_, i): TsirTypeDecl => {
    const type: TsirType = i === levels ? numTy : { k: "ref", decl: `t:m#R${i + 1}` as TypeId }
    return { k: "record", id: `t:m#R${i}` as TypeId, name: `R${i}`, exact: true, fields: [{ name: "a", type, optional: false }, { name: "b", type, optional: false }] }
  })))
  const first: TsirType = { k: "ref", decl: "t:m#R0" as TypeId }

  it("without a smallest value that fits is refused at once, with the size: 30 levels of pairs, of records", () => {
    const refusal = /^not compared with Node beyond 100000 parts of a value, and the smallest value of the type (tuple|R0) has 2\.1e\+9$/
    expect(() => arbitraryFor(chain(30, pair), codec)).toThrow(refusal)
    expect(() => arbitraryFor(first, records(29))).toThrow(refusal)
  })

  it("is drawn up to the limit", () => {
    // 2^16 - 1 parts, and 2^17 - 1.
    expect(partsOf(fc.sample(arbitraryFor(chain(15, pair), codec), { numRuns: 1, seed: SEED })[0])).toBe(2 ** 16 - 1)
    expect(() => arbitraryFor(chain(16, pair), codec)).toThrow(/has 131071$/)
    expect(partsOf(fc.sample(arbitraryFor(first, records(14)), { numRuns: 1, seed: SEED })[0])).toBe(2 ** 16 - 1)
  })

  it("only when it is drawn deep is drawn less deep, and says so", () => {
    const listed = (t: TsirType): TsirType => ({ k: "tuple", elems: [{ k: "array", elem: t, readonly: true }, { k: "option", some: t, none: "undef" }], readonly: true })
    expect(shallowerDepth(chain(6, listed), codec)).toBeUndefined()
    expect(shallowerDepth(chain(40, listed), codec)).toBe(-1)
    expect(fc.sample(arbitraryFor(chain(40, listed), codec), { numRuns: 1, seed: SEED })).toEqual([[[], undefined]])
    // Lists of the next record: each level of the depth makes a value 200 times as large.
    const wide = valueCodec(typeTable([{ k: "record", id: "t:m#W" as TypeId, name: "W", exact: true, fields: Array.from({ length: 100 }, (_, i) => ({ name: `f${i}`, type: { k: "array", elem: { k: "ref", decl: "t:m#W" as TypeId }, readonly: true } as TsirType, optional: false })) }]))
    const w: TsirType = { k: "ref", decl: "t:m#W" as TypeId }
    expect(shallowerDepth(w, wide)).toBe(1)
    for (const value of fc.sample(arbitraryFor(w, wide), { numRuns: 3, seed: SEED })) expect(partsOf(value)).toBeLessThan(2 * VALUE_LIMIT)
  })

  it("in a list is never built: the list is drawn empty (T-P6-450)", () => {
    const own = valueCodec(typeTable([{ k: "record", id: "t:m#Large" as TypeId, name: "Large", exact: true, fields: [{ name: "held", type: chain(30, pair), optional: false }] }]))
    const list: TsirType = { k: "array", elem: { k: "ref", decl: "t:m#Large" as TypeId }, readonly: true }
    expect(shallowerDepth(list, own)).toBe(-1)
    expect(fc.sample(arbitraryFor(list, own), { numRuns: 3, seed: SEED })).toEqual([[], [], []])
    // Beside a list of it, what fits is drawn as deep as before.
    const beside: TsirType = { k: "tuple", elems: [{ k: "option", some: list, none: "undef" }, numTy], readonly: true }
    expect(fc.sample(arbitraryFor(beside, own), { numRuns: 1, seed: SEED })).toEqual([[undefined, expect.any(Number)]])
  })

  it("is not one of the corpus: those are drawn as before", () => {
    const { modules, codec: own } = corpus()
    const shallower = modules.flatMap((mod) => mod.functions.flatMap((fn) => fn.params.flatMap(({ name, type }) => {
      try {
        const depth = shallowerDepth(type, own)
        return depth === undefined ? [] : [`${fn.id} ${name}: ${depth}`]
      } catch {
        return [] // no generator at all
      }
    })))
    expect(shallower).toEqual([])
  })
})

describe("a type whose values are too deep (T-P6-496)", () => {
  const nested = (levels: number, next: (t: TsirType) => TsirType): TsirType => Array.from({ length: levels }).reduce<TsirType>((t) => next(t), numTy)
  const ref = (name: string): TsirType => ({ k: "ref", decl: `t:d#${name}` as TypeId })
  const record = (i: number, type: TsirType): TsirTypeDecl => ({ k: "record", id: `t:d#R${i}` as TypeId, name: `R${i}`, exact: true, fields: [{ name: "n", type, optional: false }] })
  const each = (n: number, declsOf: (i: number, last: boolean) => readonly TsirTypeDecl[]): ValueCodec => valueCodec(typeTable(Array.from({ length: n }, (_, i) => declsOf(i, i === n - 1)).flat()))
  /** Chains whose smallest value has one level more than the number says. */
  const CHAINS: readonly (readonly [string, (n: number) => readonly [TsirType, ValueCodec]])[] = [
    ["records", (n) => [ref("R0"), each(n, (i, last) => [record(i, last ? numTy : ref(`R${i + 1}`))])]],
    ["records and unions in turn", (n) => [ref("U0"), each(n, (i, last) => [{ k: "union", id: `t:d#U${i}` as TypeId, name: `U${i}`, tagField: "kind", variants: [{ tag: "a", record: `t:d#R${i}` as TypeId }] }, record(i, last ? numTy : ref(`U${i + 1}`))])]],
    ["records and aliases in turn", (n) => [ref("A0"), each(n, (i, last) => [{ k: "alias", id: `t:d#A${i}` as TypeId, name: `A${i}`, target: ref(`R${i}`) } as TsirTypeDecl, record(i, last ? numTy : ref(`A${i + 1}`))])]],
    ["tuples", (n) => [nested(n, (t) => ({ k: "tuple", elems: [t], readonly: true })), codec]],
  ]
  const levelsOf = (value: unknown): number => {
    let levels = 1
    for (let at = value; typeof at === "object" && at !== null; at = Array.isArray(at) ? at[0] : (at as { n: unknown }).n) levels += 1
    return levels
  }

  it.each(CHAINS)("%s at the limit are drawn, encoded and shrunk over several seeds, and one level more is refused with both numbers", (_, chainOf) => {
    const [ty, own] = chainOf(DEPTH_LIMIT - 1)
    const values = arbitraryFor(ty, own)
    for (let seed = 1; seed <= 5; seed += 1) {
      for (const value of fc.sample(values, { seed, numRuns: 4 })) {
        expect(levelsOf(value)).toBe(DEPTH_LIMIT)
        expect(own.inhabits(own.encode(value, ty), ty)).toBeNull()
      }
      const details = fc.check(fc.property(values, () => false), { seed, numRuns: 1 })
      expect([details.failed, levelsOf(details.counterexample![0])]).toEqual([true, DEPTH_LIMIT])
    }
    const [over, wider] = chainOf(DEPTH_LIMIT)
    expect(() => arbitraryFor(over, wider)).toThrow(new RegExp(`^not compared with Node beyond ${DEPTH_LIMIT} levels of a value, and the value drawn as the smallest of the type \\w+ has ${DEPTH_LIMIT + 1}$`))
  })

  it.each<[string, (t: TsirType) => TsirType, unknown]>([
    ["an optional", (some) => ({ k: "option", some, none: "undef" }), undefined],
    ["a list", (elem) => ({ k: "array", elem, readonly: true }), []],
  ])("%s chain is drawn with it as long as the whole keeps to the limit, else without it in every case, and says so", (_, hold, without) => {
    const [fits, own] = CHAINS[0]![1](DEPTH_LIMIT - 2)
    expect(shallowerDepth(hold(fits), own)).toBeUndefined()
    expect(fc.sample(arbitraryFor(hold(fits), own), { seed: SEED, numRuns: 20 }).some((value) => JSON.stringify(value)?.includes("n") === true)).toBe(true)
    const [over, wider] = CHAINS[0]![1](DEPTH_LIMIT - 1)
    expect(shallowerDepth(hold(over), wider)).toBe(-1)
    for (let seed = 1; seed <= 5; seed += 1) expect(new Set(fc.sample(arbitraryFor(hold(over), wider), { seed, numRuns: 20 }).map((value) => JSON.stringify(value)))).toEqual(new Set([JSON.stringify(without)]))
  })

  it("a recursive type is drawn as deep as before", () => {
    expect(shallowerDepth({ k: "ref", decl: "t:demo#List" as TypeId }, codec)).toBeUndefined()
  })

  /** Levels of any value, sets and maps too. */
  const deepest = (values: readonly unknown[]): number => {
    let levels = 0
    for (let at = values; at.length > 0; levels += 1) at = at.flatMap((x) => (x === null || typeof x !== "object" ? [] : x instanceof Map || x instanceof Set ? [...x.values()] : Object.values(x)))
    return levels
  }
  const tuples = (levels: number, inner: TsirType): TsirType => Array.from({ length: levels }).reduce<TsirType>((t) => ({ k: "tuple", elems: [t], readonly: true }), inner)
  const unknown: TsirType = { k: "opaque", origin: { k: "lib", name: "unknown" } } as TsirType
  /** The deepest input of many, and the deepest value drawn from the type alone. */
  const reach = (params: readonly TsirType[], own: ValueCodec): { drawn: number; tied: number } => {
    let [drawn, tied] = [0, 0]
    for (let seed = 1; seed <= 8; seed += 1) {
      for (const ty of params) drawn = Math.max(drawn, deepest(fc.sample(arbitraryFor(ty, own), { seed, numRuns: 40 })))
      for (const args of fc.sample(argumentsArbitrary(params, own), { seed, numRuns: 60 })) {
        tied = Math.max(tied, deepest(args))
        args.forEach((value, i) => expect(own.encodeAt(value, params[i]!).ok).toBe(true))
      }
    }
    return { drawn, tied }
  }

  it.each<[string, number, (t: TsirType) => TsirType, number]>([
    ["an optional", 50, (some) => ({ k: "option", some, none: "undef" }), 1],
    ["a list", 45, (elem) => ({ k: "array", elem, readonly: true }), 2],
    ["a map", 45, (value) => ({ k: "map", key: { k: "str" }, value }), 2],
  ])("a structure that a tie copies to a deeper place does not take the value past the limit: %s of the record itself", (_, levels, hold, count) => {
    const own = valueCodec(typeTable([record(0, tuples(levels, hold(ref("R0"))))]))
    const { drawn, tied } = reach(Array(count).fill(ref("R0")), own)
    expect(drawn).toBeGreaterThan(DEPTH_LIMIT / 2)
    expect(tied).toBeLessThanOrEqual(DEPTH_LIMIT)
    // Where there is room, the copy is made.
    const short = valueCodec(typeTable([record(0, tuples(10, hold(ref("R0"))))]))
    const roomy = reach(Array(count).fill(ref("R0")), short)
    expect(roomy.tied).toBeGreaterThan(roomy.drawn)
  })

  it("a copy that gives a value as many levels as the limit is made, and one that gives it one more is not", () => {
    // `{ u: [[… {} …]] }` takes `{ t: [[… {} …]] }` for its innermost record.
    const mostAfterOneTie = (deep: number): number => {
      const field = (name: string, levels: number) => ({ name, type: tuples(levels, ref("R0")), optional: true })
      const own = valueCodec(typeTable([{ k: "record", id: "t:d#R0" as TypeId, name: "R0", exact: true, fields: [field("t", deep), field("u", 50)] }]))
      const nest = (levels: number): unknown => Array.from({ length: levels }).reduce<unknown>((x) => [x], {})
      let most = 0
      for (let group = 0; group < 60; group += 1) for (let target = 0; target < 4; target += 1) for (let source = 0; source < 3; source += 1)
        most = Math.max(most, deepest(correlate([{ t: nest(deep) }, { u: nest(50) }], [ref("R0"), ref("R0")], own, [{ group, target, source, delta: 0, all: false }])))
      return most
    }
    expect(mostAfterOneTie(DEPTH_LIMIT - 53)).toBe(DEPTH_LIMIT)
    expect(mostAfterOneTie(DEPTH_LIMIT - 52)).toBe(DEPTH_LIMIT - 50)
  })

  it.each<[string, TsirType, number]>([["a value typed `unknown`", unknown, 5], ["a set", { k: "set", elem: { k: "str" } } as TsirType, 2]])("%s counts with the levels that are drawn in it", (_, inner, most) => {
    expect(shallowerDepth(tuples(DEPTH_LIMIT - most, inner), codec)).toBeUndefined()
    expect(reach([tuples(DEPTH_LIMIT - most, inner)], codec)).toEqual({ drawn: DEPTH_LIMIT, tied: DEPTH_LIMIT })
    expect(shallowerDepth(tuples(DEPTH_LIMIT - most + 1, inner), codec)).toBeDefined()
    expect(reach([tuples(DEPTH_LIMIT - 1, inner)], codec).tied).toBe(DEPTH_LIMIT)
  })
})

describe("the ranks of declarations (T-P6-530)", () => {
  /** The equations of `finiteRanks` as they stand, solved by rounds over all declarations until none changes: slow, and plainly right. */
  const byRounds = (decls: ReadonlyMap<TypeId, TsirTypeDecl>): Map<TypeId, number> => {
    const ranks = new Map<TypeId, number>()
    const highest = (types: readonly TsirType[], at: ReadonlyMap<TypeId, number>): number => Math.max(0, ...types.map((ty) => (ty.k === "ref" ? at.get(ty.decl) ?? Infinity : ty.k === "tuple" ? highest(ty.elems, at) : 0)))
    const rankOf = (decl: TsirTypeDecl, at: ReadonlyMap<TypeId, number>): number => {
      switch (decl.k) {
        case "enum": return decl.members.length > 0 ? 1 : Infinity
        case "typeofUnion": return 1
        case "alias": return 1 + highest([decl.target], at)
        case "union": return 1 + Math.min(Infinity, ...decl.variants.map((variant) => at.get(variant.record) ?? Infinity))
        case "record": return 1 + highest(decl.fields.filter((field) => !field.optional).map((field) => field.type), at)
      }
    }
    for (let changed = true; changed; ) {
      const before = new Map(ranks)
      changed = false
      for (const [id, decl] of decls) {
        const rank = rankOf(decl, before)
        if (rank === (before.get(id) ?? Infinity)) continue
        ranks.set(id, rank)
        changed = true
      }
    }
    return ranks
  }

  it(`are those of the equations, for generated declarations that need each other in every way (seed ${SEED})`, () => {
    const id = fc.integer({ min: 0, max: 11 }).map((i) => `t:g#D${i}`)
    const type: fc.Arbitrary<TsirType> = fc.letrec<{ type: TsirType }>((tie) => ({
      type: fc.oneof(
        { weight: 6, arbitrary: id.map(ref) },
        { weight: 2, arbitrary: fc.constant(numTy) },
        { weight: 1, arbitrary: tie("type").map(arr) },
        { weight: 1, arbitrary: tie("type").map((some): TsirType => ({ k: "option", some, none: "undef" })) },
        { weight: 2, arbitrary: fc.array(tie("type"), { maxLength: 3 }).map((elems): TsirType => ({ k: "tuple", elems, readonly: true })) },
      ),
    })).type
    const body = fc.oneof(
      { weight: 5, arbitrary: fc.array(fc.tuple(type, fc.boolean()), { maxLength: 4 }).map((fields) => ({ k: "record", fields: fields.map(([ty, optional], i) => ({ name: `f${i}`, type: ty, optional })) })) },
      { weight: 3, arbitrary: fc.array(id, { minLength: 1, maxLength: 3 }).map((records) => ({ k: "union", variants: records.map((record, i) => ({ tag: `v${i}`, record })) })) },
      { weight: 2, arbitrary: type.map((target) => ({ k: "alias", target })) },
      { weight: 1, arbitrary: fc.array(fc.constant("a"), { maxLength: 1 }).map((members) => ({ k: "enum", members })) },
      { weight: 1, arbitrary: type.map((member) => ({ k: "typeofUnion", members: [strTy, member] })) },
    )
    const met = { none: 0, all: 0, some: 0, highest: 0 }
    fc.assert(fc.property(fc.array(body, { minLength: 1, maxLength: 12 }), (bodies) => {
      const decls = new Map(bodies.map((decl, i) => [`t:g#D${i}` as TypeId, { ...decl, id: `t:g#D${i}`, name: `D${i}` } as unknown as TsirTypeDecl]))
      const ranks = finiteRanks(decls)
      expect([...ranks].sort()).toEqual([...byRounds(decls)].sort())
      met[ranks.size === 0 ? "none" : ranks.size === decls.size ? "all" : "some"] += 1
      met.highest = Math.max(met.highest, ...ranks.values())
    }), { seed: SEED, numRuns: 5000 })
    // The programs hold what the comparison is for: circles without a value beside declarations with one, and long ways.
    expect(met.some).toBeGreaterThan(1000)
    expect(met.none).toBeGreaterThan(50)
    expect(met.all).toBeGreaterThan(500)
    expect(met.highest).toBeGreaterThan(5)
  })

  it.each<[string, (next: TypeId, i: number) => object[]]>([
    ["requires the next", (next, i) => [rec(`t:c#C${i}`, [["n", ref(next), false]])]],
    ["is a union of the next and of nothing else", (next, i) => [union(`t:c#C${i}`, [["a", `t:c#R${i}`]]), rec(`t:c#R${i}`, [["n", ref(next), false]])]],
  ])("a generator for four times as long a chain, where each %s, takes four times the steps", async (_, link) => {
    const steps = (n: number): Promise<number> => {
      const codec = graph([...Array.from({ length: n }, (_, i) => link(`t:c#C${i + 1}` as TypeId, i) as unknown as TsirTypeDecl[]).flat(), rec(`t:c#C${n}`, [["n", numTy, false]])])
      // Optional: the chain itself is deeper than a value may be (T-P6-496), and each declaration of it is built all the same.
      return callsMade(() => arbitraryFor({ k: "option", some: ref("t:c#C0"), none: "undef" }, codec))
    }
    expect((await steps(800)) / (await steps(200))).toBeLessThan(5)
  })
})

// TypeScript takes `[3, , 2]` for a list and the model holds `undefined` there, so such an input would be a difference that no program makes.
describe("a list that is drawn has no empty place (T-P6-764)", () => {
  const array = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: true })
  const listsIn = (v: unknown): readonly (readonly unknown[])[] =>
    Array.isArray(v) ? [v as unknown[], ...Array.from(v as unknown[]).flatMap(listsIn)] : typeof v === "object" && v !== null ? Object.values(v).flatMap(listsIn) : []
  it.each<[string, TsirType]>([
    ["of numbers that may be absent", array({ k: "option", some: { k: "num" }, none: "undef" })],
    ["of lists", array(array({ k: "num" }))],
    ["in an unknown", UNKNOWN_TYPE],
  ])("%s", (_name, type) => {
    const drawn = fc.sample(arbitraryFor(type, codec), { numRuns: RUNS, seed: SEED }).flatMap(listsIn)
    expect(drawn.some((xs) => xs.length > 1)).toBe(true)
    expect(drawn.filter((xs) => Object.keys(xs).length !== xs.length)).toEqual([])
  })
})
