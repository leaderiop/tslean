import * as fc from "fast-check"
import { describe, expect, it } from "vitest"

import { typeTable } from "../src/decls.ts"
import type { TsirType, TsirTypeDecl } from "../src/schema.ts"
import { fractionParts, fractionText } from "../src/fraction.ts"
import { fromJson, isCanonical, toJson, TslValueError, valueCodec } from "../src/value.ts"
import type { TslValue } from "../src/value.ts"
import { REJECTS } from "./value-cases.ts"

// The wire laws of tsl-value/0 (spec 009 §6, D-04 Decision 2), 2000 cases each:
//   P1   fromJson(toJson(v)) ≡ v                 (structural; envelopes kept)
//   P2   toJson(fromJson(j)) is byte-equal to j  for every canonical j
//   P2'  every entry of the shared reject list throws TslValueError
//   P3   decode(encode(x, T), T) deep-equals x and inhabits(encode(x, T), T) === null   (1000 cases, below)
const RUNS = 2000

const STRINGS: fc.Arbitrary<string> = fc.oneof(
  fc.constantFrom("NaN", "+Inf", "-Inf", "", "\u0000", "a\ud800", "\ud800", "\udc00", "\udc00\ud800", "😀", "a😀b", "\ud83d", "x\ude00y"),
  fc.string({ unit: "grapheme", maxLength: 6 }),
  fc.string({ unit: "binary", maxLength: 6 }),
)

const INTS: fc.Arbitrary<string> = fc.bigInt({ min: -(2n ** 80n), max: 2n ** 80n }).map((n) => n.toString())

/** Every double but an integer, NaN and the infinities: 64 random bits, and numbers near 1. */
const FRACTIONS: fc.Arbitrary<number> = fc.oneof(
  fc.bigInt({ min: 0n, max: 2n ** 64n - 1n }).map((bits) => new Float64Array(new BigUint64Array([bits]).buffer)[0]!),
  fc.double({ min: -1e6, max: 1e6, noNaN: true }),
).filter((x) => Number.isFinite(x) && !Number.isInteger(x))

/** A value with no `ref`/`shared`; `maxRef > 0` also allows `{ref: i}`, i < maxRef. */
const valueArb = (maxRef: number): fc.Arbitrary<TslValue> => {
  const leaf: fc.Arbitrary<TslValue>[] = [
    INTS.map((digits): TslValue => ({ k: "int", digits })),
    fc.constant<TslValue>({ k: "negZero" }),
    FRACTIONS.map((x): TslValue => ({ k: "frac", decimal: String(x) })),
    fc.constant<TslValue>({ k: "nan" }),
    fc.constant<TslValue>({ k: "posInf" }),
    fc.constant<TslValue>({ k: "negInf" }),
    fc.boolean().map((value): TslValue => ({ k: "bool", value })),
    fc.constant<TslValue>({ k: "undef" }),
    STRINGS.map((value): TslValue => ({ k: "str", value })),
  ]
  if (maxRef > 0) leaf.push(fc.integer({ min: 0, max: maxRef - 1 }).map((slot): TslValue => ({ k: "ref", slot })))
  return fc.letrec<{ v: TslValue }>((tie) => ({
    v: fc.oneof(
      { depthSize: "small", maxDepth: 3 },
      ...leaf,
      fc.array(tie("v"), { maxLength: 3 }).map((items): TslValue => ({ k: "arr", items })),
      fc.array(fc.tuple(STRINGS, tie("v")), { maxLength: 3 }).map((fields): TslValue => ({ k: "rec", fields })),
      fc.array(fc.tuple(tie("v"), tie("v")), { maxLength: 3 }).map((entries): TslValue => ({ k: "map", entries })),
      fc.array(tie("v"), { maxLength: 3 }).map((values): TslValue => ({ k: "set", values })),
      fc.tuple(STRINGS, tie("v")).map(([tag, value]): TslValue => ({ k: "variant", tag, value })),
    ),
  })).v
}

/** A `{shared}` envelope whose slot i only references slots < i. */
const sharedArb: fc.Arbitrary<TslValue> = fc.integer({ min: 0, max: 4 }).chain((n) => {
  const slots = Array.from({ length: n }, (_, i) => valueArb(i))
  return fc.tuple(fc.tuple(...(slots as [fc.Arbitrary<TslValue>])).map((xs) => xs as TslValue[]), valueArb(n)).map(
    ([ss, root]): TslValue => ({ k: "shared", slots: n === 0 ? [] : ss, root }),
  )
})

const tslValue: fc.Arbitrary<TslValue> = fc.oneof({ weight: 4, arbitrary: valueArb(0) }, { weight: 1, arbitrary: sharedArb })

describe("tsl-value/0 wire laws", () => {
  it("P1: fromJson(toJson(v)) ≡ v", () => {
    fc.assert(
      fc.property(tslValue, (v) => {
        expect(fromJson(toJson(v))).toEqual(v)
      }),
      { numRuns: RUNS },
    )
  })

  it("P2: toJson(fromJson(j)) is byte-equal to j for every canonical j", () => {
    fc.assert(
      fc.property(tslValue, (v) => {
        const j = toJson(v)
        expect(isCanonical(j)).toBe(true)
        expect(JSON.stringify(toJson(fromJson(j)))).toBe(JSON.stringify(j))
      }),
      { numRuns: RUNS },
    )
  })

  it("P2 on arbitrary JSON: fromJson only ever throws TslValueError, and a canonical document round-trips", () => {
    fc.assert(
      fc.property(fc.jsonValue(), (j) => {
        let decoded: TslValue
        try {
          decoded = fromJson(j)
        } catch (e) {
          expect(e).toBeInstanceOf(TslValueError)
          expect(isCanonical(j)).toBe(false)
          return
        }
        if (isCanonical(j)) expect(JSON.stringify(toJson(decoded))).toBe(JSON.stringify(j))
      }),
      { numRuns: RUNS },
    )
  })

  it("P2': every entry of the shared reject list throws TslValueError", () => {
    for (const r of REJECTS) expect(() => fromJson(r), JSON.stringify(r)).toThrow(TslValueError)
  })
})

/* ---------------- P3: the typed codec round-trips every inhabitant (T-VAL-03) ---------------- */

const P3_RUNS = 1000

type KeySpec =
  | { readonly t: "num" | "str" | "bool" }
  | { readonly t: "enum"; readonly members: readonly string[] }
  | { readonly t: "lit"; readonly v: string | number | boolean }
  | { readonly t: "alias"; readonly s: KeySpec }
interface FieldSpec { readonly optional: boolean; readonly s: Spec }
type Spec =
  | { readonly t: "num" | "str" | "bool" | "undef" | "node" | "tree" }
  | { readonly t: "lit"; readonly v: string | number | boolean }
  | { readonly t: "enum"; readonly members: readonly string[] }
  | { readonly t: "arr"; readonly e: Spec }
  | { readonly t: "tup"; readonly es: readonly Spec[] }
  | { readonly t: "opt"; readonly s: Spec }
  | { readonly t: "map"; readonly k: KeySpec; readonly v: Spec }
  | { readonly t: "set"; readonly k: KeySpec }
  | { readonly t: "rec"; readonly fields: readonly FieldSpec[] }
  | { readonly t: "uni"; readonly variants: readonly (readonly FieldSpec[])[] }
  | { readonly t: "alias"; readonly n: number; readonly s: Spec }

const ENUM_POOL = ["a", "b", "NaN", "\ud800", "x y"]
const keySpec: fc.Arbitrary<KeySpec> = fc.letrec<{ k: KeySpec }>((tie) => ({
  k: fc.oneof(
    fc.constantFrom<KeySpec>({ t: "num" }, { t: "str" }, { t: "bool" }),
    fc.subarray(ENUM_POOL, { minLength: 1 }).map((members): KeySpec => ({ t: "enum", members })),
    fc.constantFrom<KeySpec>({ t: "lit", v: "k" }, { t: "lit", v: 7 }, { t: "lit", v: 0.5 }, { t: "lit", v: true }, { t: "lit", v: "NaN" }),
    tie("k").map((s): KeySpec => ({ t: "alias", s })),
  ),
})).k

const spec: fc.Arbitrary<Spec> = fc.letrec<{ s: Spec }>((tie) => {
  const field = fc.record({ optional: fc.boolean(), s: tie("s") })
  return {
    s: fc.oneof(
      { depthSize: "small", maxDepth: 3 },
      fc.constantFrom<Spec>({ t: "num" }, { t: "str" }, { t: "bool" }, { t: "undef" }, { t: "node" }, { t: "tree" }),
      fc.constantFrom<Spec>({ t: "lit", v: "x" }, { t: "lit", v: 3 }, { t: "lit", v: 0 }, { t: "lit", v: 1.5 }, { t: "lit", v: false }),
      fc.subarray(ENUM_POOL, { minLength: 1 }).map((members): Spec => ({ t: "enum", members })),
      tie("s").map((e): Spec => ({ t: "arr", e })),
      fc.array(tie("s"), { maxLength: 3 }).map((es): Spec => ({ t: "tup", es })),
      tie("s").map((s): Spec => ({ t: "opt", s })),
      fc.tuple(keySpec, tie("s")).map(([k, v]): Spec => ({ t: "map", k, v })),
      keySpec.map((k): Spec => ({ t: "set", k })),
      fc.array(field, { maxLength: 3 }).map((fields): Spec => ({ t: "rec", fields })),
      fc.array(fc.array(field, { maxLength: 2 }), { minLength: 2, maxLength: 3 }).map((variants): Spec => ({ t: "uni", variants })),
      fc.tuple(fc.integer({ min: 0, max: 3 }), tie("s")).map(([n, s]): Spec => ({ t: "alias", n, s })),
    ),
  }
}).s

interface Built { readonly decls: Map<string, TsirTypeDecl>; n: number }
const nextId = (b: Built, name: string): { readonly id: string; readonly name: string } => ({ id: `t:p#${name}${b.n++}`, name: `${name}${b.n}` })

const compileKey = (k: KeySpec, b: Built): TsirType => {
  switch (k.t) {
    case "num": case "str": case "bool": return { k: k.t }
    case "lit": return { k: "lit", value: k.v }
    case "enum": {
      const { id, name } = nextId(b, "E")
      b.decls.set(id, { k: "enum", id: id as never, name, members: k.members })
      return { k: "ref", decl: id as never }
    }
    case "alias": {
      const target = compileKey(k.s, b)
      const { id, name } = nextId(b, "KA")
      b.decls.set(id, { k: "alias", id: id as never, name, target })
      return { k: "ref", decl: id as never }
    }
  }
}

const compileFields = (fields: readonly FieldSpec[], b: Built, first: ReadonlyArray<{ name: string; type: TsirType; optional: boolean }> = []) =>
  [...first, ...fields.map((f, i) => ({ name: `f${i}`, type: compile(f.s, b), optional: f.optional }))]

const compile = (s: Spec, b: Built): TsirType => {
  switch (s.t) {
    case "num": case "str": case "bool": case "undef": return { k: s.t }
    case "lit": return { k: "lit", value: s.v }
    case "enum": {
      const { id, name } = nextId(b, "E")
      b.decls.set(id, { k: "enum", id: id as never, name, members: s.members })
      return { k: "ref", decl: id as never }
    }
    case "arr": return { k: "array", elem: compile(s.e, b), readonly: false }
    case "tup": return { k: "tuple", elems: s.es.map((e) => compile(e, b)), readonly: false }
    case "opt": return { k: "option", some: compile(s.s, b), none: "undef" }
    case "map": return { k: "map", key: compileKey(s.k, b), value: compile(s.v, b) }
    case "set": return { k: "set", elem: compileKey(s.k, b) }
    case "rec": {
      const { id, name } = nextId(b, "R")
      b.decls.set(id, { k: "record", id: id as never, name, fields: compileFields(s.fields, b), exact: true })
      return { k: "ref", decl: id as never }
    }
    case "uni": {
      const { id, name } = nextId(b, "U")
      const variants = s.variants.map((fields, i) => {
        const rid = nextId(b, "V")
        const tag = `v${i}`
        b.decls.set(rid.id, {
          k: "record", id: rid.id as never, name: rid.name, exact: true,
          fields: compileFields(fields, b, [{ name: "kind", type: { k: "lit", value: tag }, optional: false }]),
        })
        return { tag, record: rid.id as never }
      })
      b.decls.set(id, { k: "union", id: id as never, name, tagField: "kind", variants })
      return { k: "ref", decl: id as never }
    }
    case "alias": {
      let target = compile(s.s, b)
      for (let i = 0; i < s.n; i += 1) {
        const { id, name } = nextId(b, "A")
        b.decls.set(id, { k: "alias", id: id as never, name, target })
        target = { k: "ref", decl: id as never }
      }
      return target
    }
    case "node": {
      // A recursive record: depth is bounded by the generator, not by the type.
      const id = "t:p#Node"
      b.decls.set(id, { k: "record", id: id as never, name: "Node", exact: true, fields: [
        { name: "v", type: { k: "num" }, optional: false },
        { name: "next", type: { k: "ref", decl: id as never }, optional: true },
      ] })
      return { k: "ref", decl: id as never }
    }
    case "tree": {
      const id = "t:p#Tree"
      b.decls.set(id, { k: "record", id: id as never, name: "Tree", exact: true, fields: [
        { name: "label", type: { k: "str" }, optional: false },
        { name: "children", type: { k: "array", elem: { k: "ref", decl: id as never }, readonly: true }, optional: false },
      ] })
      return { k: "ref", decl: id as never }
    }
  }
}

const NUMBERS: fc.Arbitrary<number> = fc.oneof(
  fc.integer({ min: -1000, max: 1000 }),
  fc.double(), // includes -0, NaN, ±Infinity, subnormals, huge integral values
  fc.constantFrom(0, -0, 0.5, -1.5, 2 ** 53, 2 ** 53 + 2, -(2 ** 53), 1e21, 5e-324),
)
const ABSENT = Symbol("absent")

const valueFor = (ty: TsirType, decls: ReadonlyMap<string, TsirTypeDecl>, depth: number): fc.Arbitrary<unknown> => {
  const keys = (k: TsirType): fc.Arbitrary<unknown> => {
    switch (k.k) {
      case "num": return NUMBERS
      case "str": return STRINGS
      case "bool": return fc.boolean()
      case "lit": return fc.constant(k.value)
      case "ref": {
        const d = decls.get(k.decl)!
        return d.k === "enum" ? fc.constantFrom(...d.members) : d.k === "alias" ? keys(d.target) : fc.constant(undefined)
      }
      default: return fc.constant(undefined)
    }
  }
  switch (ty.k) {
    case "num": return NUMBERS
    case "str": return STRINGS
    case "bool": return fc.boolean()
    case "undef": return fc.constant(undefined)
    case "lit": return fc.constant(ty.value)
    case "array": return depth <= 0 ? fc.constant([]) : fc.array(valueFor(ty.elem, decls, depth), { maxLength: 3 })
    case "tuple": return fc.tuple(...ty.elems.map((e) => valueFor(e, decls, depth)))
    case "option": return fc.oneof(fc.constant(undefined), valueFor(ty.some, decls, depth))
    case "map": return fc.array(fc.tuple(keys(ty.key), valueFor(ty.value, decls, depth)), { maxLength: 3 }).map((es) => new Map(es))
    case "set": return fc.array(keys(ty.elem), { maxLength: 4 }).map((xs) => new Set(xs))
    case "ref": {
      const d = decls.get(ty.decl)!
      switch (d.k) {
        case "alias": return valueFor(d.target, decls, depth)
        case "enum": return fc.constantFrom(...d.members)
        case "union":
          return fc.oneof(...d.variants.map((v) => valueFor({ k: "ref", decl: v.record }, decls, depth)))
        case "record": {
          const fieldArbs = d.fields.map((f) => {
            if (f.optional && depth <= 0) return fc.constant(ABSENT) // bounds the recursion
            const present = valueFor(f.type, decls, depth - 1)
            return f.optional ? fc.oneof(fc.constant(ABSENT), fc.constant(undefined), present) : present
          })
          return fc.tuple(fc.tuple(...fieldArbs), fc.boolean()).map(([vals, reversed]) => {
            const order = d.fields.map((_, i) => i)
            if (reversed) order.reverse()
            const o: Record<string, unknown> = {}
            for (const i of order) if (vals[i] !== ABSENT) o[d.fields[i]!.name] = vals[i]
            return o
          })
        }
      }
    }
    default: return fc.constant(undefined)
  }
}

/** Map/Set as order-sensitive entry arrays (vitest's `toStrictEqual` on Map/Set ignores order). */
const ordered = (x: unknown): unknown =>
  x instanceof Map ? { map: [...x].map(([k, v]) => [ordered(k), ordered(v)]) }
    : x instanceof Set ? { set: [...x].map(ordered) }
    : Array.isArray(x) ? x.map(ordered)
    : typeof x === "object" && x !== null ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, ordered(v)]))
    : x

const typedValue: fc.Arbitrary<{ readonly ty: TsirType; readonly decls: Map<string, TsirTypeDecl>; readonly x: unknown }> =
  spec.chain((sp) => {
    const b: Built = { decls: new Map(), n: 0 }
    const ty = compile(sp, b)
    return valueFor(ty, b.decls, 3).map((x) => ({ ty, decls: b.decls, x }))
  })

describe("P3: the typed codec round-trips every inhabitant", () => {
  it("decode(encode(x, T), T) deep-equals x, and inhabits(encode(x, T), T) === null", () => {
    fc.assert(
      fc.property(typedValue, ({ ty, decls, x }) => {
        const codec = valueCodec(typeTable(decls))
        expect(codec.form(ty)).toHaveProperty("form")
        const wire = codec.encode(x, ty)
        expect(codec.inhabits(wire, ty)).toBeNull()
        expect(codec.decode(wire, ty)).toStrictEqual(x)
        expect(ordered(codec.decode(wire, ty))).toStrictEqual(ordered(x)) // Map/Set entry order too
        // ... and through the actual JSON text, lone surrogates and sentinel spellings included.
        const reread = fromJson(JSON.parse(JSON.stringify(toJson(wire))))
        expect(codec.inhabits(reread, ty)).toBeNull()
        expect(codec.decode(reread, ty)).toStrictEqual(x)
        expect(ordered(codec.decode(reread, ty))).toStrictEqual(ordered(x))
        expect(codec.encodeAt(x, ty)).toEqual({ ok: true, value: wire })
      }),
      { numRuns: P3_RUNS },
    )
  })

  it("the generator reaches the shapes P3 is about (alias chains, option of union, recursion, Map/Set keys)", () => {
    const seen = { alias: false, optUnion: false, recursive: false, mapKey: false, setKey: false, tupleRecord: false, absent: false }
    fc.assert(
      fc.property(typedValue, ({ ty, decls, x }) => {
        const names = JSON.stringify([...decls.values()])
        if (/"k":"alias"/.test(names)) seen.alias = true
        if (/"id":"t:p#Node"/.test(names) && x !== undefined) seen.recursive = true
        if (ty.k === "map") seen.mapKey = true
        if (ty.k === "set") seen.setKey = true
        if (ty.k === "tuple" && ty.elems.some((e) => e.k === "ref")) seen.tupleRecord = true
        if (ty.k === "option" && ty.some.k === "ref" && decls.get(ty.some.decl)?.k === "union") seen.optUnion = true
        if (typeof x === "object" && x !== null && !Array.isArray(x) && !(x instanceof Map) && !(x instanceof Set) && Object.keys(x).length < 2) seen.absent = true
      }),
      { numRuns: P3_RUNS },
    )
    expect(seen).toEqual({ alias: true, optUnion: true, recursive: true, mapKey: true, setKey: true, tupleRecord: true, absent: true })
  })
})

/** The value of a double by its bits (IEEE 754-2019 §3.4), as `[numerator, power]` for `numerator / 2 ^ power`. */
const byBits = (x: number): readonly [bigint, bigint] => {
  const bits = new BigUint64Array(new Float64Array([x]).buffer)[0]!
  const [exponent, mantissa] = [(bits >> 52n) & 2047n, bits & (2n ** 52n - 1n)]
  return exponent === 0n ? [mantissa, 1074n] : [mantissa + 2n ** 52n, 1075n - exponent]
}

describe("the value of a fraction (EL-COMP-006 §1, T-P6-680)", () => {
  it("is an odd number over a power of two, and exactly what the bits of the double say", () => {
    fc.assert(fc.property(FRACTIONS, (x) => {
      const { negative, half, scale } = fractionParts(x)
      const [numerator, power] = byBits(x)
      expect(negative).toBe(x < 0)
      expect((2n * half + 1n) * 2n ** power).toBe(numerator * 2n ** BigInt(scale + 1))
    }), { numRuns: RUNS })
  })
  it("two doubles have one form exactly when they are one, and the text of the form is read as the same double", () => {
    fc.assert(fc.property(FRACTIONS, FRACTIONS, (x, y) => {
      expect(fractionText(x) === fractionText(y)).toBe(x === y)
      expect(Number(fractionText(x))).toBe(x)
    }), { numRuns: RUNS })
  })
  it.each([0, -0, 1, 2 ** 52, NaN, Infinity, -Infinity])("%s has no such form", (x) => {
    expect(() => fractionParts(x)).toThrow("is no fraction")
  })
})
