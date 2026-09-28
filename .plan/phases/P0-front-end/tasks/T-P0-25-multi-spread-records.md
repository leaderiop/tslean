---
id: T-P0-25
title: "Front-end/translator: object literals with several spreads and optional-field override across spreads"
phase: P0
lane: front
status: claimed
owner: omp-front-p0-25
claimed_at: 2026-09-29T09:00:00Z
size: M
priority: normal
depends_on: [T-P0-24, T-P0-23]
human_gate: null
touches:
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/test/**"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/ownership/local.ts"
  - "packages/front/src/ownership/params.ts"
  - "packages/front/test/**"
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - ".plan/reports/P2-corpus-frontier.md"
kpis: [TSL-S5, TSL-S1]
adrs: [ADR-EL-005]
evidence: []
ccr: CCR-EL-142
---

# T-P0-25 — Object literals with several spreads, and optional-field override across spreads

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P0-24](T-P0-24-object-shorthand-dropped.md) (introduced the refusal), [T-P0-23](T-P0-23-extcall-receiver.md) (same schema/emitter files; merge order)
> **Unblocks:** `hasRelationship` and `hasSignature` of `fixtures/apps/policy-relationship-signature.ts` (translated instead of refused) and any faithful proof about them.

## Goal

`{ ...a, ...b }` (two or more spreads, with or without properties between them) lowers to a TSIR node that keeps **every** source in JS order and is emitted with the JS precedence (later wins), or is refused with a TSL diagnostic when the override cannot be expressed exactly. Today it is refused (TSL-E214, "object literal with more than one spread"), so `policy-relationship-signature` is **green in `lake build TsLeanCorpus` with two functions missing**: it is a type-check result over a partial module and MUST NOT be counted as translated or proved.

## Why

`spreadUpdate` has one `base`. Before T-P0-24 the front-end kept only the last spread and dropped the earlier ones silently (a wrong program, not a refusal). The single-base shape cannot state the JS semantics of `{ ...depthKey(d), ...fieldsKey(f) }`, where each source is a record with optional fields:

- precedence: for a key present in both sources, the later wins; a later source that does not carry an OPTIONAL key leaves the earlier value in place (`{ ...{k: 1}, ...({} as {k?: number}) }` keeps `k`);
- the encoding: an optional record field is `Option` in Lean, so "absent" and "present with `undefined`" are the same `none`. With `exactOptionalPropertyTypes` (the project requires it) the two cannot be told apart in the source either, so a later `none` means "absent" and must fall through to the earlier source; if a source may hold an explicit `undefined` the override is NOT expressible and must be refused;
- a property written before a later spread (`{ a, ...s }`) is overridden by `s` when `s` may carry `a` (T-P0-24's reviewer fix refuses that case; this task may lift it once sources are ordered).

## Read first

- `packages/front/src/lower/expr.ts` `lowerObjectLiteral` (`spreadMayOverride`, the "more than one spread" refusal)
- `packages/tsir/src/schema.ts` (`spreadUpdate`), spec `005-tsir-v0.md` §8 (version policy: T-P0-23 keeps optional additive keys in `tsir/0`; a required or meaning-changing shape is `tsir/1`; decide which this is and say why in the CCR)
- `packages/translate/src/expr.ts` `case "spreadUpdate"`
- `fixtures/apps/policy-relationship-signature.ts` (`hasRelationship`, `hasSignature`), `.plan/reports/P2-corpus-frontier.md` (findings)
- `packages/front/src/ownership/exact.ts` (`originExact` of `spreadUpdate`: several bases)

## Deliverables

- a TSIR shape holding an ordered list of sources (bases and property groups) with a CCR-EL row and spec 005 update; the ownership passes (`exact`, `local`, `params`) updated for several bases;
- lowering that keeps source order; a refusal (registered TSL-E2xx) for the cases the emitter cannot express (a source that may carry an explicit `undefined`, non-record sources);
- emitter: later-wins per key; for an optional key in a later source, `match later.k with | some v => some v | none => earlier.k`;
- goldens and corpus regenerated; `hasRelationship` and `hasSignature` present in the golden and the corpus and the module still builds; frontier report updated (remove the "refused, absent" finding, or narrow it to what is still refused).

## Acceptance criteria

- [ ] unit tests: `{ ...a, ...b }` (disjoint keys), overlapping required key (later wins), overlapping optional key (falls through on `none`), `{ a, ...s }` (spread overrides), `{ ...s, a }`, three spreads; each asserted on the TSIR and on the emitted Lean text
- [ ] a `#guard`/`example` (or a `lake env lean` check on the generated pair) pins the precedence for the optional-field case
- [ ] `hasRelationship` and `hasSignature` appear in `fixtures/golden/tsir/apps__policy-relationship-signature.tsir.json` and in the module's manifest outcome as `extracted`
- [ ] `node scripts/gen-tsir-goldens.mjs --check`, `node scripts/gen-corpus-lean.mjs --check` exit 0 (run twice)
- [ ] `lake build TsLeanCorpus` and per-module builds 47 / 47; `node scripts/check-lean-axioms.mjs TsLeanCorpus` exit 0
- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0
- [ ] `pnpm check` exits 0

## Out of scope

- Spread of arrays and of non-record values; computed keys; getters (still refused).
- Modelling `Object.assign` and `structuredClone` (adapters).

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-28T23:55Z · omp-reviewer · created (todo)
- Did: created by the T-P0-24 review (protocol §6.5): T-P0-24 turned the silent first-spread drop into a TSL-E214 refusal, which leaves `hasRelationship` and `hasSignature` absent from the corpus; this task translates them faithfully.
- Open: `policy-relationship-signature` is green only because those two functions are absent. Never count it as translated or proved before this task is `done`.
