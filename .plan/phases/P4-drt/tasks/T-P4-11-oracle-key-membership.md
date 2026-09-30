---
id: T-P4-11
title: "Oracle decoders: map keys and set elements of enum/literal type check membership, not only the key kind"
phase: P4
lane: drt
status: claimed
owner: omp-lean-245
claimed_at: 2026-09-30T06:55Z
size: S
priority: normal
depends_on: [T-P4-10]
human_gate: null
touches:
  - "lean/TsLean/Oracle.lean"
  - "lean/TsLean/Tests/Oracle.lean"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/test/oracle.test.ts"
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/test/arbitrary.test.ts"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
ccr: null
---

# T-P4-11 — Oracle key decoders check enum/literal membership

> **Status:** `todo` · **Size:** S · **Lane:** drt · **Priority:** normal
> **Found by:** the T-P4-10 review (omp-reviewer, 2026-09-30), probing `encodingInhabits` against the real `TsLean.Oracle` decoders.

## Goal

The Lean DRT oracle rejects, as malformed, a `Set`/`Map` whose element/key is not a value of the declared key type, exactly as it already does for every other position: `decSet`/`decMap` take a key **decoder** (or a membership list), not only a `KeyKind`.

## Why

`codec()` in `packages/translate/src/oracle.ts` decodes a `Set<E>` / `Map<E, V>` key with `keyKind(E)` = `KeyKind.str` for an enum (and for a string literal), so `{"set": ["zz"]}` for `Set<"a" | "b">` decodes to a model value outside the TS type (probe: `TsLean.Oracle.decSet .str` accepts it). A number-literal key likewise admits any number. `encodingInhabits` (`@ts-lean/drt`, T-P4-10) is deliberately stricter here and documents the divergence; after this task the two agree and that note goes.

Out of the oracle's reach by design (do not "fix"): a fractional number literal accepts any `frac` (the model has a single `JsNum.frac`, `decLitNum`); `encodingInhabits` stays exact there and says so.

## Deliverables

- `lean/TsLean/Oracle.lean`: `decSet`/`decMap` check each key against the declared key type (enum members / literal), keeping `checkDistinct`'s SameValueZero and `outside nonIntegral` behaviour.
- `packages/translate/src/oracle.ts`: pass the membership to the key decoders; regenerate the corpus oracle (`gen-corpus-lean`).
- Tests: Lean `#guard`s for a non-member key (malformed) and a member key (ok); flip the T-P4-10 "stricter than the oracle" test in `packages/drt/test/arbitrary.test.ts` to agreement; the `encodingInhabits` docstring loses the divergence note.
- Hardening (same files): `inhabits`/`encodingInhabits` refuse an alias-only cycle (`type A = B; type B = A`) instead of recursing without bound (the translator and `arbitraryFor` already refuse such types).

## Acceptance criteria

- [ ] a probe of 20 well-typed and 20 ill-typed set/map encodings gets the same verdict from `encodingInhabits` and the oracle decoders
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
