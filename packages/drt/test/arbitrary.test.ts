import { readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import * as fc from "fast-check"
import { describe, expect, it } from "vitest"

import { decodeTsirModule, decodeValue, encodeValue, fromJson, toJson } from "@ts-lean/tsir"
import type { TsirModule, TsirType, TsirTypeDecl, TypeId, ValueTypeContext } from "@ts-lean/tsir"
import { arbitraryFor, argumentsArbitrary, correlate, encodingInhabits, heapShapedFor, inhabits, SPECIAL_NUMBERS } from "../src/index.ts"
import { caseArbitrary, functionSeed, literalPools, makeCase } from "../src/run.ts"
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
    { name: "nick", type: strTy, optional: true },
  ],
  exact: true,
} as const

const ctx: ValueTypeContext = {
  resolve: (id) => {
    if (id === listDecl.id) return listDecl
    if (id === circleDecl.id) return circleDecl
    if (id === squareDecl.id) return squareDecl
    if (id === shapeDecl.id) return shapeDecl
    if (id === userDecl.id) return userDecl
    return undefined
  },
}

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
    const samples = fc.sample(arbitraryFor(numTy, ctx), { numRuns: RUNS, seed: SEED })
    const specials = samples.filter((x): x is number => typeof x === "number" && isSpecial(x))
    expect(specials.length / RUNS).toBeGreaterThanOrEqual(0.1)
  })

  it("fires the negative-zero, NaN and infinity corners", () => {
    const samples = fc.sample(arbitraryFor(numTy, ctx), { numRuns: RUNS, seed: SEED })
    expect(samples.some((x) => Object.is(x, -0))).toBe(true)
    expect(samples.some((x) => typeof x === "number" && Number.isNaN(x))).toBe(true)
    expect(samples.includes(Infinity) || samples.includes(-Infinity)).toBe(true)
    const negZeroEncoded = encodeValue(-0, numTy, ctx)
    expect(negZeroEncoded).toEqual({ k: "negZero" })
    const nanEncoded = encodeValue(NaN, numTy, ctx)
    expect(nanEncoded).toEqual({ k: "nan" })
  })
})

describe("arbitraryFor recursive types", () => {
  it("respects the declared depth bound via fc.letrec", () => {
    const cases = 300
    console.log(`[drt] recursion depth seed=${SEED} cases=${cases}`)
    const samples = fc.sample(arbitraryFor({ k: "ref", decl: listDecl.id }, ctx, { maxDepth: 3 }), {
      numRuns: cases,
      seed: SEED,
    })
    const depths = samples.map(chainDepth)
    expect(Math.max(...depths)).toBeLessThanOrEqual(3)
    expect(depths.some((d) => d >= 2)).toBe(true)
  })
})

describe("arbitraryFor optional record fields", () => {
  it("generates both absent keys and undefined values", () => {
    const cases = 300
    const samples = fc.sample(
      arbitraryFor({ k: "ref", decl: userDecl.id }, ctx, { maxDepth: 2 }),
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
      arbitraryFor({ k: "ref", decl: shapeDecl.id }, ctx, { maxDepth: 2 }),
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
      const arb = arbitraryFor(ty, ctx)
      const samples = fc.sample(arb, { numRuns: 100, seed: SEED })
      for (const value of samples) {
        const encodedFirst = toJson(encodeValue(value, ty, ctx))
        const text = JSON.stringify(encodedFirst)
        const decoded = decodeValue(fromJson(JSON.parse(text)), ty, ctx)
        const encodedSecond = toJson(encodeValue(decoded, ty, ctx))
        expect(JSON.stringify(encodedSecond)).toBe(text)
      }
    })
  }
})

describe("heap-shaped generation", () => {
  it("aliases array elements so identity handling is exercised", () => {
    const elemTy: TsirType = { k: "ref", decl: userDecl.id }
    const samples = fc.sample(heapShapedFor({ k: "array", elem: elemTy, readonly: false }, ctx), {
      numRuns: 200,
      seed: SEED,
    })
    const arrays = samples.filter((v): v is unknown[] => Array.isArray(v) && v.length >= 2)
    const aliased = arrays.filter(([first, second]) => Object.is(first, second))
    expect(aliased.length).toBeGreaterThan(0)
    for (const [first, second] of aliased) {
      expect(second).toBe(first)
    }
  })
})

describe("arbitraryFor refusals", () => {
  it("refuses function, library-model, opaque and bigint types", () => {
    expect(() => arbitraryFor({ k: "fn", params: [], result: numTy, throws: null }, ctx)).toThrow(
      /outside DRT generation/,
    )
    expect(() =>
      arbitraryFor({ k: "lib", model: "Effect" as never, args: [] }, ctx),
    ).toThrow(/outside DRT generation/)
    expect(() => arbitraryFor({ k: "opaque", origin: "unknown" as never }, ctx)).toThrow(
      /outside DRT generation/,
    )
    expect(() => arbitraryFor({ k: "bigint" }, ctx)).toThrow(/bigint/)
  })

  it("refuses unresolved declarations", () => {
    expect(() => arbitraryFor({ k: "ref", decl: "t:demo#Missing" }, ctx)).toThrow(/unresolved/)
  })
})

/* ---------------- T-P4-10: every sample inhabits its type ---------------- */

/** Each sample must inhabit `ty` as a JS value, encode to tsl-value/0, pass
 * the strict JSON decoder (`fromJson`), inhabit `ty` as an ENCODING (what
 * the Lean oracle's decoders accept), and decode back to a JS value that
 * still inhabits `ty`. Returns the failures (empty when all hold). */
function illTyped(samples: readonly unknown[], ty: TsirType, context: ValueTypeContext): string[] {
  const bad: string[] = []
  for (const x of samples) {
    const shown = (): string => { try { return JSON.stringify(toJson(encodeValue(x, ty, context))) } catch { return String(x) } }
    if (!inhabits(x, ty, context)) { bad.push(`value ${shown()}`); continue }
    const wire = fromJson(JSON.parse(JSON.stringify(toJson(encodeValue(x, ty, context)))))
    if (!encodingInhabits(wire, ty, context)) { bad.push(`encoding ${shown()}`); continue }
    if (!inhabits(decodeValue(wire, ty, context), ty, context)) bad.push(`decoded ${shown()}`)
  }
  return bad
}

const REPO = resolve(import.meta.dirname, "../../..")

function corpus(): { readonly modules: readonly TsirModule[]; readonly ctx: ValueTypeContext } {
  const dir = join(REPO, "fixtures/golden/tsir")
  const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8")) as { schemaVersion: string; modules: string[] }
  // The strict decoder (EL-COMP-005 §8): an unknown key or version is refused.
  const modules = manifest.modules.map((path) =>
    decodeTsirModule(manifest.schemaVersion, JSON.parse(readFileSync(join(dir, `${path.replace(/\//g, "__").replace(/\.ts$/, "")}.tsir.json`), "utf8"))))
  const decls = new Map<string, TsirTypeDecl>(modules.flatMap((m) => m.types.map((d) => [d.id as string, d] as const)))
  return { modules, ctx: { resolve: (id: TypeId) => decls.get(id) } }
}

/** A hand-built declaration graph for the depth-bound corners. */
function graph(decls: readonly TsirTypeDecl[]): ValueTypeContext {
  const byId = new Map<string, TsirTypeDecl>(decls.map((d) => [d.id as string, d]))
  return { resolve: (id) => byId.get(id) }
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
    const { modules, ctx: corpusCtx } = corpus()
    const params = modules.flatMap((m) => m.functions.flatMap((f) => f.params.map((p, i) => ({ where: `${f.id}#${i}`, type: p.type }))))
    let checked = 0
    const refused: string[] = []
    const failures: string[] = []
    for (const { where, type } of params) {
      let arb: fc.Arbitrary<unknown>
      try {
        arb = arbitraryFor(type, corpusCtx)
      } catch (error) {
        // Only the kinds DRT never generates (functions, library models,
        // opaque, bigint) may refuse; a corpus type with no finite value
        // would be a finding, and this assertion names it.
        expect(String(error), where).toMatch(/outside DRT generation|bigint values/)
        refused.push(where)
        continue
      }
      const samples = fc.sample(arb, { numRuns: 40, seed: SEED })
      for (const bad of illTyped(samples, type, corpusCtx)) failures.push(`${where}: ${bad}`)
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
    expect(() => arbitraryFor(ref("t:r#X"), g)).toThrow(/type X has no finite value/)
    expect(fc.sample(arbitraryFor(ref("t:r#Tree"), g, { maxDepth: 0 }), { numRuns: 5, seed: SEED })).toEqual([[], [], [], [], []])
    const qs = fc.sample(arbitraryFor(ref("t:r#Q"), g, { maxDepth: 0 }), { numRuns: 50, seed: SEED }) as { parent: Record<string, unknown> }[]
    expect(qs.every((q) => !("child" in q.parent) && typeof q.parent.v === "number")).toBe(true)
  })

  // Each verdict was checked against the Lean decoders (`TsLean.Oracle`).
  const E = ref("t:r#E")
  const i = (n: number) => ({ k: "int", digits: String(n) }) as const
  const s = (value: string) => ({ k: "str", value }) as const
  it("follows the oracle decoders on literals, strings, keys and envelopes", () => {
    expect(encodingInhabits({ k: "negZero" }, { k: "lit", value: 0 }, g)).toBe(true)
    expect(encodingInhabits({ k: "utf16", units: [97] }, E, g)).toBe(true)
    expect(encodingInhabits({ k: "utf16", units: [120] }, { k: "lit", value: "x" }, g)).toBe(true)
    expect(encodingInhabits({ k: "shared", slots: [], root: s("a") }, E, g)).toBe(true)
    const numSet: TsirType = { k: "set", elem: { k: "num" } }
    expect(encodingInhabits({ k: "set", values: [i(1), i(2)] }, numSet, g)).toBe(true)
    expect(encodingInhabits({ k: "set", values: [i(1), i(1)] }, numSet, g)).toBe(false)
    expect(encodingInhabits({ k: "set", values: [i(0), { k: "negZero" }] }, numSet, g)).toBe(false)
    expect(encodingInhabits({ k: "set", values: [{ k: "nan" }, { k: "nan" }] }, numSet, g)).toBe(false)
    expect(encodingInhabits({ k: "set", values: [i(2 ** 53), { k: "int", digits: "9007199254740993" }] }, numSet, g)).toBe(true)
    // Two fractions: the oracle answers `outside`, not malformed.
    expect(encodingInhabits({ k: "set", values: [{ k: "frac", decimal: "0.5" }, { k: "frac", decimal: "0.25" }] }, numSet, g)).toBe(true)
    const strMap: TsirType = { k: "map", key: { k: "str" }, value: { k: "num" } }
    expect(encodingInhabits({ k: "map", entries: [[s("a"), i(1)], [{ k: "utf16", units: [97] }, i(2)]] }, strMap, g)).toBe(false)
  })

  it("agrees with the oracle's key decoders on enum/literal keys (T-P4-11); stricter only on fractional literals", () => {
    // `decSet (.strIn …)` / `decMap (.strIn …)` refuse a non-member key, as this does.
    expect(encodingInhabits({ k: "set", values: [s("zz")] }, { k: "set", elem: E }, g)).toBe(false)
    expect(encodingInhabits({ k: "map", entries: [[s("zz"), i(1)]] }, { k: "map", key: E, value: { k: "num" } }, g)).toBe(false)
    expect(encodingInhabits({ k: "set", values: [s("a")] }, { k: "set", elem: E }, g)).toBe(true)
    // Lossy by design (the model has one `frac`): the oracle admits any fraction here.
    expect(encodingInhabits({ k: "frac", decimal: "0.25" }, { k: "lit", value: 0.5 }, g)).toBe(false)
  })

  it("terminates on an alias-only cycle: nothing inhabits it (T-P4-11)", () => {
    for (const t of [ref("t:r#X"), ref("t:r#OptA"), { k: "array", elem: ref("t:r#X"), readonly: false } as TsirType]) {
      expect(inhabits(1, t, g)).toBe(false)
      expect(encodingInhabits(i(1), t, g)).toBe(false)
      expect(encodingInhabits({ k: "shared", slots: [], root: i(1) }, t, g)).toBe(false)
    }
    // `undefined` inhabits the option cycle without entering it; recursion through a container still terminates.
    expect(inhabits(undefined, ref("t:r#OptA"), g)).toBe(true)
    expect(encodingInhabits({ k: "undef" }, ref("t:r#OptA"), g)).toBe(true)
    expect(inhabits([[], [[]]], ref("t:r#Tree"), g)).toBe(true)
    expect(encodingInhabits({ k: "arr", items: [{ k: "arr", items: [] }] }, ref("t:r#Tree"), g)).toBe(true)
    expect(inhabits([], { k: "array", elem: ref("t:r#X"), readonly: false }, g)).toBe(true)
  })
})

/* T-P4-07: generator power. A boundary flip (`<` emitted as `<=`) is only
 * observable on a case whose operands are EQUAL; two independently drawn
 * numbers almost never are. The PR profile (200 cases per function) must
 * still see it: correlated values (ties) and directed literal pools. */
describe("generator power: correlated values and directed pools (T-P4-07)", () => {
  const { modules, ctx: corpusCtx } = corpus()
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
    const samples = fc.sample(caseArbitrary(fn, corpusCtx, pools.get(fn.module)), { seed, numRuns: PR_CASES }) as [PNode, number][]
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
          arb = argumentsArbitrary(params, corpusCtx, { literals: pools.get(m.path)!, paramPools: pools.get(m.path)!.params?.[f.id] ?? [] })
        } catch (error) {
          expect(String(error), f.id).toMatch(/outside DRT generation|bigint values/)
          continue
        }
        // The harness's own check (`makeCase`): every argument inhabits its
        // type and its encoding decodes strictly; the wire form is the
        // run's (sentinel-spelled strings in `{utf16}`, T-P4-12).
        const fn = { ...drtFn(f.id), params } as DrtFunction
        fc.sample(arb, { numRuns: 60, seed: SEED }).forEach((args, i) => {
          if (makeCase(fn, args, i, corpusCtx).illTyped) failures.push(`${f.id}: ${JSON.stringify(args)}`)
          checked += 1
        })
      }
    }
    console.log(`[drt] correlated corpus arguments seed=${SEED} samples=${checked}`)
    expect(failures).toEqual([])
    expect(checked).toBeGreaterThan(1000)
  })

  it("ties make numbers across parameters equal and adjacent, and leave some cases independent", () => {
    const pairs = fc.sample(argumentsArbitrary([numTy, numTy], ctx), { numRuns: 2000, seed: SEED }) as [number, number][]
    const equal = pairs.filter(([a, b]) => Object.is(a, b) || a === b).length / pairs.length
    const adjacent = pairs.filter(([a, b]) => Math.abs(a - b) === 1).length / pairs.length
    console.log(`[drt] ties seed=${SEED}: equal ${equal}, adjacent ${adjacent}`)
    expect(equal).toBeGreaterThan(0.3)
    expect(adjacent).toBeGreaterThan(0.1)
    // Without ties two doubles essentially never coincide: the baseline.
    const independent = fc.sample(fc.tuple(arbitraryFor(numTy, ctx), arbitraryFor(numTy, ctx)), { numRuns: 2000, seed: SEED })
    expect(independent.filter(([a, b]) => a === b).length / 2000).toBeLessThan(0.1)
    expect(pairs.filter(([a, b]) => a !== b && Math.abs(a - b) !== 1).length / pairs.length).toBeGreaterThan(0.08)
  })

  it("a broadcast tie reaches a value deep in a structure: every element of a list can equal the other argument", () => {
    const ty: TsirType = { k: "array", elem: numTy, readonly: true }
    const cases = fc.sample(argumentsArbitrary([ty, numTy], ctx), { numRuns: 1000, seed: SEED }) as [number[], number][]
    expect(cases.some(([xs, x]) => xs.length >= 3 && xs.every((e) => e === x))).toBe(true)
  })

  it("ties never write a union's tag, a literal-typed field, a map key or a set member", () => {
    const tagged = fc.sample(argumentsArbitrary([{ k: "ref", decl: shapeDecl.id as TypeId }, { k: "ref", decl: shapeDecl.id as TypeId }], ctx), { numRuns: 500, seed: SEED })
    for (const args of tagged) for (const a of args) expect(inhabits(a, { k: "ref", decl: shapeDecl.id as TypeId }, ctx)).toBe(true)
    const lit: TsirType = { k: "tuple", elems: [{ k: "lit", value: 3 }, numTy], readonly: true }
    const withLit = fc.sample(argumentsArbitrary([lit, numTy], ctx), { numRuns: 500, seed: SEED }) as [[number, number], number][]
    expect(withLit.every(([[three]]) => three === 3)).toBe(true)
    const mapTy: TsirType = { k: "map", key: numTy, value: numTy }
    const maps = fc.sample(argumentsArbitrary([mapTy, numTy], ctx), { numRuns: 300, seed: SEED })
    for (const args of maps) expect(inhabits(args[0], mapTy, ctx)).toBe(true)
  })

  it("correlate works on a copy: the generated value fast-check keeps for shrinking is never mutated", () => {
    const args = [[1, 2, 3], 7] as unknown[]
    const before = JSON.stringify(args)
    const out = correlate(args, [{ k: "array", elem: numTy, readonly: true }, numTy], ctx, [{ group: 0, target: 0, source: 0, delta: 0, all: true }])
    expect(JSON.stringify(args)).toBe(before)
    expect(out).not.toBe(args)
    expect(new Set((out[0] as number[]).concat(out[1] as number)).size).toBe(1)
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
    const samples = fc.sample(caseArbitrary(fn, corpusCtx, pools.get(fn.module)), { seed: SEED, numRuns: 1000 }) as [PNode, number][]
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
    const lists = fc.sample(argumentsArbitrary([{ k: "array", elem: strTy, readonly: true }], ctx), { numRuns: 200, seed: SEED }) as [string[]][]
    const disagree = lists.filter(([xs]) => xs.some((a) => xs.some((b) => (a < b) !== cpLess(a, b))))
    expect(disagree.length).toBeGreaterThan(0)
  })
})
