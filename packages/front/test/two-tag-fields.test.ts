import { describe, expect, it } from "vitest"
import { extracted, signatures } from "./support/extracted-types.ts"

/** T-P6-305: the record of a variant leaves its tag out, so two unions told apart by different properties had one record for two tags, and
 * the extraction ended with an internal error. So had two tags that differ in case alone, and Lean read the wrong one. The record of a
 * type says each of its constants, with one value. The emitted Lean is compared with Node in `packages/translate/test/member-of-an-undeclared-union.test.ts`. */

describe("two unions whose variants are equal without the tag (T-P6-305)", () => {
  const K = 'export function byK(n: number): { readonly k: "a"; readonly n: number } | { readonly k: "b" } { return n > 1 ? { k: "a", n } : { k: "b" } }'
  const KIND = 'export function byKind(v: { readonly t: { readonly kind: "a"; readonly n: number } | { readonly kind: "b" } }): number { return v.t.kind === "a" ? v.t.n : -2 }'
  const CASE = 'export function byCase(n: number): { readonly k: "a"; readonly n: number } | { readonly k: "A"; readonly n: number } { return n > 1 ? { k: "a", n } : { k: "A", n } }'
  const USE = 'export function use(n: number): number { return byKind({ t: { kind: "a", n } }) + byKind({ t: { kind: "b" } }) }'

  it("a record says one value of a property, in both orders and in two modules", async () => {
    const modules = await extracted({
      first: [K, KIND, USE],
      last: [USE, KIND, K],
      named: ['export type ByK = { readonly k: "a"; readonly n: number } | { readonly k: "b" }', 'export type ByKind = { readonly kind: "a"; readonly n: number } | { readonly kind: "b" }', "export function both(x: ByK, y: ByKind): boolean { return x.k === y.kind }"],
      cases: [CASE],
      user: ['import { byK, byKind } from "./first.ts"', 'export function both(n: number): number { const u = byK(n); return (u.k === "a" ? u.n : 1) + byKind({ t: { kind: "a", n } }) }'],
    })
    for (const [name, module] of modules) {
      const tags = new Map<string, Set<string>>()
      for (const t of module.types) if (t.k === "record" && t.constants !== undefined) tags.set(t.id, new Set(t.constants.map((c) => `${c.name}=${String(c.value)}`)))
      for (const t of module.types) if (t.k === "union") for (const v of t.variants) tags.set(v.record, (tags.get(v.record) ?? new Set()).add(`${t.tagField}=${String(v.tag)}`))
      expect(tags.size, name).toBeGreaterThan(1)
      for (const [record, said] of tags) expect([...said], `${name} ${record}`).toHaveLength(1)
    }
    expect(signatures(modules.get("cases")!)).toEqual({ byCase: 'num -> k="a"{n: num} | k="A"{n: num}' })
  })

  it("a record says its tag apart from every other name for the same fields", async () => {
    const module = (await extracted({ m: [
      'export function upper(n: number): { readonly _tag: "N"; readonly n: number } | { readonly _tag: "Other" } { return n > 1 ? { _tag: "N", n } : { _tag: "Other" } }',
      'export function lower(n: number): { readonly _tag: "n"; readonly n: number } | { readonly _tag: "Other" } { return n > 1 ? { _tag: "n", n } : { _tag: "Other" } }',
      'export function word(n: number): { readonly kind: "N"; readonly n: number } | { readonly kind: "Other" } { return n > 1 ? { kind: "N", n } : { kind: "Other" } }',
      'export function big(n: number): { readonly _tag: "X"; readonly n: number } | { readonly _tag: "Other" } { return n > 1 ? { _tag: "X", n } : { _tag: "Other" } }',
      'export function small(n: number): { readonly _tag: "x"; readonly n: number } | { readonly _tag: "Other" } { return n > 1 ? { _tag: "x", n } : { _tag: "Other" } }',
      'export function text(n: number): { readonly _tag: "True"; readonly n: number } | { readonly _tag: "Other" } { return n > 1 ? { _tag: "True", n } : { _tag: "Other" } }',
      "export function truth(n: number): { readonly _tag: true; readonly n: number } | { readonly _tag: false } { return n > 1 ? { _tag: true, n } : { _tag: false } }",
      "export function none(x: { readonly n: number }): number { return x.n }",
    ] })).get("m")!
    expect(signatures(module)).toEqual({
      upper: 'num -> _tag="N"{n: num} | _tag="Other"{}',
      lower: 'num -> _tag="n"{n: num} | _tag="Other"{}',
      word: 'num -> kind="N"{n: num} | kind="Other"{}',
      big: 'num -> _tag="Other"{} | _tag="X"{n: num}',
      small: 'num -> _tag="Other"{} | _tag="x"{n: num}',
      text: 'num -> _tag="Other"{} | _tag="True"{n: num}',
      truth: "num -> _tag=false{} | _tag=true{n: num}",
      none: "{n: num} -> num",
    })
  })
})
