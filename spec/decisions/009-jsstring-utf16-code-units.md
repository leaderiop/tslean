# ADR-EL-009: JS strings are sequences of UTF-16 code units
> **Status:** Accepted
> **Date:** 2026-09-26
> **Extracted-from:** [EV-11](../../.research/evidence/EVIDENCE-LOG.md#ev-11-string-sort-order-diverges-emitter-bug-at-head)
> **Change:** CCR-EL-094, CCR-EL-117

## Context

JavaScript defines string length, indexing, slicing, and relational comparison over UTF-16 code units. Lean `String` stores Unicode scalar values and cannot represent lone surrogates. Treating it as the runtime value therefore changes both observable lengths and ordering.

EV-11 reproduced a concrete sort-order disagreement: the JavaScript order between an astral character and a full-width BMP character is determined by the astral character's leading surrogate, while Lean's `String` order compares their code points. The mismatch can invalidate a theorem about default string or array sorting.

## Decision

Represent a JavaScript string as UTF-16 code units:

```lean
structure JsString where
  units : Array UInt16
```

Equality compares unit arrays; length counts units; indexing returns one-unit strings; slicing and search use ECMAScript's relative-index and code-unit rules; relational comparison is lexicographic over units with a proper prefix ordered first. Literals without lone surrogates may be constructed from a Lean `String`, while other literals use their explicit unit sequence. A separate view converts valid sequences to Lean `String` for proof ergonomics without becoming the runtime representation.

Phase-1 includes equality, concatenation, length, indexing/slicing, prefix/suffix search, and UTF-16 ordering. Locale comparison, normalization, `Intl`, regex operations, and full Unicode case mapping are refused until separately modeled. Every modeled operation receives Node-derived grid coverage, including astral characters and lone surrogates.

## Alternatives considered

- **Use Lean `String` directly.** This lost because it cannot represent lone surrogates and EV-11 proves its ordering differs from JavaScript.
- **Use a list of Unicode code points.** This lost for the same reason and would make JavaScript indexing and length incorrect for astral characters.
- **Restrict verified strings to ASCII.** This lost because ordinary TypeScript strings are not statically ASCII and a broad assumption would hide reachable runtime cases.
- **Model grapheme clusters.** This lost because JavaScript's core string operations do not use grapheme-cluster semantics.

## Consequences

**Positive**: string length, indexing, slicing, equality, and sort order match JavaScript, including lone-surrogate values.

**Negative**: proofs need a view or helper lemmas to recover familiar Unicode text reasoning; conversions and case operations require explicit support.

**Trade-off accepted**: the core representation follows the runtime's less ergonomic code-unit semantics so proofs describe the actual program.
