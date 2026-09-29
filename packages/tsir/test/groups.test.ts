import { describe, expect, it } from "vitest"

import type { TsirType, TsirTypeDecl, TypeId } from "../src/schema.ts"
import { declEdges, declarationGroups, isRecursive } from "../src/groups.ts"

/** Recursive groups are derived from the declarations (T-P0-29): the schema
 * carries no group marker, so this is the one definition every consumer shares. */

const id = (name: string): TypeId => `t:m.ts#${name}`
const ref = (name: string): TsirType => ({ k: "ref", decl: id(name) })
const record = (name: string, ...fields: [string, TsirType][]): TsirTypeDecl => ({
  k: "record", id: id(name), name, exact: true, fields: fields.map(([n, type]) => ({ name: n, type, optional: false })),
})
const union = (name: string, ...variants: [string, string][]): TsirTypeDecl => ({
  k: "union", id: id(name), name, tagField: "_tag", variants: variants.map(([tag, rec]) => ({ tag, record: id(rec) })),
})
const graph = (...decls: TsirTypeDecl[]) => new Map<TypeId, TsirTypeDecl>(decls.map((d) => [d.id, d]))
const NUM: TsirType = { k: "num" }

describe("declaration groups", () => {
  it("a record with no reference to a declaration is alone and not recursive", () => {
    const g = graph(record("A", ["n", NUM]))
    const groups = declarationGroups(g)
    expect(groups.get(id("A"))).toEqual([id("A")])
    expect(isRecursive(g, groups, id("A"))).toBe(false)
  })

  it("a self-reference through an array, an option or a tuple is recursive", () => {
    for (const type of [
      { k: "array", elem: ref("A"), readonly: true },
      { k: "option", some: ref("A"), none: "undef" },
      { k: "tuple", elems: [NUM, ref("A")], readonly: false },
    ] as TsirType[]) {
      const g = graph(record("A", ["next", type]))
      expect(isRecursive(g, declarationGroups(g), id("A"))).toBe(true)
      expect(declEdges(g.get(id("A"))!)).toEqual([{ id: id("A"), blocked: false }])
    }
  })

  it("a reference through a map, a set or a function type is a blocked edge", () => {
    const blocked = (type: TsirType) => declEdges(record("A", ["x", type])).map((e) => e.blocked)
    expect(blocked({ k: "map", key: { k: "str" }, value: ref("A") })).toEqual([true])
    expect(blocked({ k: "set", elem: ref("A") })).toEqual([true])
    expect(blocked({ k: "fn", params: [ref("A")], result: NUM, throws: null })).toEqual([true])
    expect(blocked({ k: "fn", params: [], result: ref("A"), throws: null })).toEqual([true])
    expect(blocked({ k: "array", elem: ref("A"), readonly: false })).toEqual([false])
  })

  it("an interface/union pair is one group, whichever is declared first", () => {
    const decls = [
      record("Rule", ["condition", ref("Policy")]),
      union("Policy", ["Rules", "PolicyRules"], ["Leaf", "PolicyLeaf"]),
      record("PolicyRules", ["rules", { k: "array", elem: ref("Rule"), readonly: true }]),
      record("PolicyLeaf", ["n", NUM]),
    ]
    for (const order of [decls, [...decls].reverse()]) {
      const g = graph(...order)
      const groups = declarationGroups(g)
      expect(groups.get(id("Rule"))).toEqual([id("Policy"), id("PolicyRules"), id("Rule")])
      expect(groups.get(id("Policy"))).toBe(groups.get(id("Rule")))
      // the leaf variant is a group of its own: it points at nothing
      expect(groups.get(id("PolicyLeaf"))).toEqual([id("PolicyLeaf")])
      expect(isRecursive(g, groups, id("PolicyLeaf"))).toBe(false)
      expect(isRecursive(g, groups, id("Policy"))).toBe(true)
    }
  })

  it("a user of a recursive type is not part of its group", () => {
    const g = graph(record("Node", ["kids", { k: "array", elem: ref("Node"), readonly: true }]), record("Holder", ["root", ref("Node")]))
    const groups = declarationGroups(g)
    expect(groups.get(id("Holder"))).toEqual([id("Holder")])
    expect(isRecursive(g, groups, id("Holder"))).toBe(false)
    expect(isRecursive(g, groups, id("Node"))).toBe(true)
  })

  it("ignores references outside the declaration set and is deterministic", () => {
    const g = graph(record("A", ["x", ref("Missing")]))
    expect(declarationGroups(g).get(id("A"))).toEqual([id("A")])
    const forward = graph(record("A", ["b", ref("B")]), record("B", ["a", ref("A")]))
    const backward = graph(record("B", ["a", ref("A")]), record("A", ["b", ref("B")]))
    expect(declarationGroups(forward).get(id("A"))).toEqual([id("A"), id("B")])
    expect(declarationGroups(backward).get(id("A"))).toEqual([id("A"), id("B")])
    expect(JSON.stringify([...declarationGroups(forward)])).toBe(JSON.stringify([...declarationGroups(backward)]))
  })
})
