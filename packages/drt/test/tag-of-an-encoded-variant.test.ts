import * as fc from "fast-check"
import { describe, expect, it } from "vitest"
import { typeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { arbitraryFor } from "../src/arbitrary.ts"
import { undeclaredFields } from "../src/compare.ts"
import { captureNode } from "../src/run.ts"
import type { DrtFunction } from "../src/run.ts"
import type { TsOutcome } from "../src/tsrunner.ts"

/* T-P6-352: the gate at the type of one variant of a union, whose TSIR record leaves the tag out. A value is drawn with its tag, so Node gets
 * the value its program can get; what Node gives back without it leaves its declared type, and is not compared as if it had it. */

const id = (name: string): string => `t:fx.ts#${name}`
const ref = (name: string): TsirType => ({ k: "ref", decl: id(name) }) as unknown as TsirType
const NUM: TsirType = { k: "num" }
const field = (name: string, type: TsirType) => ({ name, type, optional: false })
const record = (name: string, ...fields: unknown[]) => ({ k: "record", id: id(name), name, exact: true, fields })
const union = (name: string, tagField: string, ...variants: (readonly [string | boolean, string])[]) =>
  ({ k: "union", id: id(name), name, tagField, variants: variants.map(([tag, of]) => ({ tag, record: id(of) })) })
const decls = [
  record("A", field("v", NUM)), record("B", field("v", NUM)), union("U", "_tag", ["A", "A"], ["B", "B"]),
  record("Io", field("e", NUM)), union("P", "kind", ["io", "Io"]), union("S", "side", [false, "Io"]),
  record("Same", field("v", NUM)), union("Twice", "t", ["a", "Same"], ["A", "Same"]),
  record("Rec", field("v", NUM), field("again", ref("Twice"))),
  record("Holder", field("a", ref("A"))),
  record("Noted", field("v", NUM), { ...field("note", { k: "str" }), optional: true, admitsUndefined: true }, { ...field("exact", { k: "str" }), optional: true }), union("N", "_tag", ["N", "Noted"], ["B", "B"]),
  record("Leaf"), record("Fork", field("next", ref("Tree"))), union("Tree", "t", ["leaf", "Leaf"], ["fork", "Fork"]),
  { ...record("Own", field("v", NUM)), constants: [{ name: "live", value: false }, { name: "type", value: "own" }] },
  { ...record("Both", field("v", NUM)), constants: [{ name: "kind", value: "both" }, { name: "type", value: "own" }] }, union("X", "kind", ["both", "Both"]),
] as unknown as TsirTypeDecl[]
const codec = valueCodec(typeTable(decls))

const fn = (result: TsirType, extra: Partial<DrtFunction> = {}): DrtFunction => ({
  key: "v:fx.ts#f", module: "fx.ts", name: "f", kind: "function", exported: true, params: [], result, throws: null, refused: null,
  modulePath: "/fx.ts", mutatesParams: [], mutatesCaptures: false, async: false, ...extra,
})
const capture = (f: DrtFunction, outcome: TsOutcome, raw: readonly unknown[] = []) =>
  captureNode(f, {
    index: 0, request: "", illTyped: false, illTypedReason: null, outside: null, args: raw.map((x, i) => codec.encode(x, f.params[i]!)),
  }, outcome, codec) as unknown as { k: string; violations: string[] }
const returned = (value: unknown, argsAfter: unknown[] = []): TsOutcome => ({ k: "returned", value, argsAfter, erased: [] })
const A = { _tag: "A", v: 1 }

describe("the DRT gate reads the tag of a variant (T-P6-352)", () => {
  it("a result with another tag, or none, has no encoding, so it is no agreement", () => {
    expect(capture(fn(ref("A")), returned(A))).toMatchObject({ k: "ok", violations: [] })
    for (const x of [{ _tag: "B", v: 1 }, { _tag: "Q", v: 1 }, { v: 1 }]) expect(capture(fn(ref("A")), returned(x)).k, JSON.stringify(x)).toBe("unencodable")
  })

  it("so has a thrown value", () => {
    const f = fn(NUM, { throws: ref("A") })
    const threw = (value: unknown): TsOutcome => ({ k: "threw", thrown: { k: "value", value }, argsAfter: [], erased: [] })
    expect(capture(f, threw(A)).k).toBe("throw")
    expect(capture(f, threw({ _tag: "B", v: 1 })).k).toBe("unencodable")
  })

  it("an argument whose tag the call changed is a mutation the model does not have", () => {
    const f = fn(NUM, { params: [ref("A")] })
    expect(capture(f, returned(1, [A]), [A]).violations).toEqual([])
    expect(capture(f, returned(1, [{ _tag: "B", v: 1 }]), [A]).violations).toHaveLength(1)
  })

  it("the tag is a declared field of the value at its variant, and only there", () => {
    expect(undeclaredFields(A, ref("A"), codec.types)).toEqual([])
    expect(undeclaredFields({ kind: "io", side: false, e: 1 }, ref("Io"), codec.types)).toEqual([])
    // Read at one of its two unions, a variant has the tag of the other too.
    expect(undeclaredFields({ kind: "io", side: false, e: 1 }, ref("P"), codec.types)).toEqual([])
    expect(undeclaredFields({ ...A, kind: "io" }, ref("A"), codec.types)).toEqual(["$.kind: undeclared field on the Node value"])
  })

  it("a constant of the record itself is declared, and a result with another has no encoding", () => {
    const own = { type: "own", live: false, v: 1 }
    expect(undeclaredFields(own, ref("Own"), codec.types)).toEqual([])
    expect(undeclaredFields({ type: "own", kind: "both", v: 1 }, ref("X"), codec.types)).toEqual([])
    expect(capture(fn(ref("Own")), returned(own))).toMatchObject({ k: "ok", violations: [] })
    expect(capture(fn(ref("Own")), returned({ ...own, live: true })).k).toBe("unencodable")
    expect(capture(fn(ref("X")), returned({ type: "other", kind: "both", v: 1 })).k).toBe("unencodable")
  })

  // The optional fields are drawn by T-P6-277, the constants by this task: git merges the two with no conflict.
  it("a variant with an optional field is drawn with the field, without it, and with `undefined` where its type says so, each time with its tag", () => {
    for (const at of ["Noted", "N"]) {
      const drawn = fc.sample(arbitraryFor(ref(at), codec), { numRuns: 300, seed: 352 }).filter((x) => (x as { readonly _tag: string })._tag !== "B") as Readonly<Record<string, unknown>>[]
      expect(new Set(drawn.map((x) => x["_tag"])), at).toEqual(new Set(["N"]))
      const forms = (name: string) => new Set(drawn.map((x) => (!(name in x) ? "absent" : x[name] === undefined ? "undefined" : "present")))
      expect(forms("note"), at).toEqual(new Set(["absent", "present", "undefined"]))
      expect(forms("exact"), at).toEqual(new Set(["absent", "present"]))
      for (const x of drawn) expect(codec.encodeAt(x, ref(at)), JSON.stringify(x)).toMatchObject({ ok: true })
    }
  })

  // Only declarations written by hand have such a record, after T-P6-305.
  it("two variants that share a record are both drawn at their union, and nothing is a value of that record alone", () => {
    const tags = (xs: readonly unknown[]) => new Set(xs.map((x) => (x as { readonly t: string }).t))
    expect(tags(fc.sample(arbitraryFor(ref("Twice"), codec), { numRuns: 100, seed: 352 }))).toEqual(new Set(["a", "A"]))
    // At the depth limit the smallest values are drawn.
    expect(tags(fc.sample(arbitraryFor(ref("Rec"), codec, { maxDepth: 0 }), { numRuns: 100, seed: 352 }).map((x) => (x as { readonly again: unknown }).again))).toEqual(new Set(["a", "A"]))
    for (const t of ["a", "A"]) {
      expect(codec.encodeAt({ t, v: 1 }, ref("Twice")).ok).toBe(true)
      expect(codec.encodeAt({ t, v: 1 }, ref("Same")).ok).toBe(false)
    }
  })

  for (const name of ["A", "Io", "Noted", "N", "Leaf", "Fork", "U", "P", "S", "Tree", "Holder", "Own", "Both", "X"]) {
    it(`every value drawn at ${name} is a value of ${name}`, () => {
      // At depth 0, what a record holds is the smallest value of its type.
      for (const options of [{}, { maxDepth: 0 }]) {
        for (const x of fc.sample(arbitraryFor(ref(name), codec, options), { numRuns: 100, seed: 352 })) {
          expect(codec.encodeAt(x, ref(name)), JSON.stringify(x)).toMatchObject({ ok: true })
        }
      }
    })
  }
})
