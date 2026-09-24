/**
 * INV-QD-011 differential (matcher-refs tranche, CCR-EL-053) — the corpus
 * `referencesTag` walk vs the REAL qadi `referencesAction`/`referencesResource`
 * (Matcher.ts) over the equivalent flattened trees.
 *
 * `toMNode` maps a real `Matcher` onto the corpus `MNode` shape: the three
 * ref-bearing leaves (Eq/Neq/Dominates) carry their ref's own `_tag`; every
 * other leaf (In/Exists/Gte/Lt/Contains) collapses to a tag the corpus model
 * treats as "some other leaf"; the four single-child composites
 * (FieldMatch/SomeMatch/EveryMatch/Size) all collapse to "wrap", recursing
 * into their one nested matcher — exactly the shape `referencesRef`'s own
 * `walk` dispatches on in the real source.
 *
 * Deterministic: fixed tree shapes, no randomness (DP-M16 discipline).
 *
 * Provenance: docs/pilot-charter-qadi.md; INV-QD-011, from
 * Matcher.ts's referencesAction/referencesResource doc comments.
 */
import { describe, expect, it } from "vitest"
import { type MNode, referencesTag } from "../../fixtures/apps/matcher-refs.ts"
import {
  contains,
  dominates,
  eq,
  everyMatch,
  exists,
  fieldMatch,
  gte,
  inArray,
  literal,
  lt,
  type Matcher,
  neq,
  referencesAction as realReferencesAction,
  referencesResource as realReferencesResource,
  resource,
  size,
  someMatch,
  subject,
  subjectId,
} from "../../../qadi/packages/core/src/Matcher.ts"

function toMNode(m: Matcher): MNode {
  switch (m._tag) {
    case "Eq":
      return { tag: "eq", refTag: m.ref._tag, inner: undefined }
    case "Neq":
      return { tag: "neq", refTag: m.ref._tag, inner: undefined }
    case "Dominates":
      return { tag: "dominates", refTag: m.ref._tag, inner: undefined }
    case "FieldMatch":
    case "SomeMatch":
    case "EveryMatch":
    case "Size":
      return { tag: "wrap", refTag: "", inner: toMNode(m.matcher) }
    default:
      return { tag: "other", refTag: "", inner: undefined }
  }
}

const LEAVES: ReadonlyArray<Matcher> = [
  eq(subject("clearance")),
  eq(subjectId()),
  eq(resource("owner")),
  eq(literal("x")),
  neq(subject("state")),
  dominates(resource("label")),
  inArray(["a", "b"]),
  exists(),
  gte(3),
  lt(3),
  contains("x"),
]

describe("INV-QD-011 differential: corpus referencesTag vs real qadi referencesAction/referencesResource", () => {
  it("every leaf shape agrees on both ActionRef and ResourceRef", () => {
    for (const leaf of LEAVES) {
      const node = toMNode(leaf)
      expect(referencesTag(node, "ActionRef"), JSON.stringify(leaf)).toBe(realReferencesAction(leaf))
      expect(referencesTag(node, "ResourceRef"), JSON.stringify(leaf)).toBe(realReferencesResource(leaf))
    }
  })

  it("a bare action-referencing leaf is caught by referencesAction and not referencesResource", () => {
    const m = eq({ _tag: "ActionRef" as const })
    expect(referencesTag(toMNode(m), "ActionRef")).toBe(true)
    expect(referencesTag(toMNode(m), "ResourceRef")).toBe(false)
    expect(realReferencesAction(m)).toBe(true)
    expect(realReferencesResource(m)).toBe(false)
  })

  it("every single-child composite (fieldMatch/someMatch/everyMatch/size) passes the question through, agreeing with real qadi", () => {
    const wrappers: ReadonlyArray<(inner: Matcher) => Matcher> = [
      (inner) => fieldMatch("f", inner),
      (inner) => someMatch(inner),
      (inner) => everyMatch(inner),
      (inner) => size(inner),
    ]
    for (const wrap of wrappers) {
      for (const leaf of LEAVES) {
        const m = wrap(leaf)
        const node = toMNode(m)
        expect(referencesTag(node, "ActionRef"), JSON.stringify(m)).toBe(realReferencesAction(m))
        expect(referencesTag(node, "ResourceRef"), JSON.stringify(m)).toBe(realReferencesResource(m))
      }
    }
  })

  it("nested composites (fieldMatch(someMatch(everyMatch(size(leaf))))) still agree, three levels deep", () => {
    for (const leaf of LEAVES) {
      const m = fieldMatch("a", someMatch(everyMatch(size(leaf))))
      const node = toMNode(m)
      expect(referencesTag(node, "ActionRef"), JSON.stringify(m)).toBe(realReferencesAction(m))
      expect(referencesTag(node, "ResourceRef"), JSON.stringify(m)).toBe(realReferencesResource(m))
    }
  })
})
