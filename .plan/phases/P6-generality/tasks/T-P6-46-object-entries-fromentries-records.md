---
id: T-P6-46
title: "`Object.entries(m)` and `Object.fromEntries(xs)` over a string-keyed plain object (`Record<string, V>`, a TSIR `map`) run with the ECMA-262 own-key order, and the empty literal of `Object.fromEntries([])` (checker type `never[]`, TSL-E116) is typed from the call"
phase: P6
lane: front
status: in-progress
owner: wf112-impl-T-P6-46
claimed_at: 2026-12-18T10:48Z
size: L
priority: normal
depends_on: [T-P2-143, T-P2-158]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/src/builtins/catalogue.ts"
  - "packages/tsir/src/builtins/es/object.ts"
  - "packages/translate/src/facade.ts"
  - "lean/TsLean/Map.lean"
  - "packages/tsir/test/object-entries-records.test.ts"
  - "packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json"
  - "packages/front/test/object-entries-records.test.ts"
  - "packages/front/test/fixtures/object-entries-records/**"
  - "packages/translate/test/object-entries-records.test.ts"
  - "packages/translate/test/fixtures/object-entries-records/**"
  - "packages/translate/test/opaque-entries.test.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "lean/TsLeanCorpus.lean"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/census/qadi.json"
  - ".reports/tsl/census/generality/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/015-jscollections-semantics.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-009]
evidence: []
ccr: CCR-EL-342
---

# T-P6-46 — `Object.entries` / `Object.fromEntries` over records

> **Found by:** T-P2-28's implementer (wf73-impl-T-P2-28, 2026-12-13), PROTOCOL §6 step 5. T-P2-28's Goal assumed "the
> `Object.entries` / `Object.fromEntries` rows" would exist after T-P2-25; T-P2-25 mapped `Record<string, V>` to a TSIR `map`
> but added no such row, and `packages/tsir/src/builtins/es/object.ts` has none (only `Object.hasOwn/keys/values:unknown`, T-P0-45).

## Goal

`Object.entries(m)` with `m: Record<string, V>` (a TSIR `map` sourced from a plain object) yields the `[key, value]` pairs of
`m`'s own enumerable string-keyed properties in ECMA-262 order (§20.1.2.5 EnumerableOwnProperties over
§10.1.11.1 OrdinaryOwnPropertyKeys: array-index keys ascending first, then the other string keys in creation order), and
`Object.fromEntries(xs)` (§20.1.2.7) builds the plain object (a later duplicate key overwrites the value and keeps the first
key's position), each as a translator form with a claim level and DRT rows against Node; and an empty array literal argument
whose checker type is `never[]` (`Object.fromEntries([])`) is typed from the call's contextual result instead of being refused
`TSL-E116` ("`never` is unresolvable in v0").

## Why

- `apps/field-path-project.ts#projectRec` and `#project` (T-P2-28) build their result with `Object.entries(value).map(…)` and
  `Object.fromEntries(entries)` / `Object.fromEntries([])`. Probe on main 01b83a29c (the fixture with the destructuring
  parameter rewritten as `kv[0]`/`kv[1]`): both declarations are refused `TSL-E116` at the two `Object.fromEntries([])` literals
  (offsets 5845 and 6836 of the probe), "`never` is unresolvable in v0".
- T-P2-143 records that the front end refuses `Object.keys/values/entries` on a `Record`-sourced map (TSL-E305) and that DRT
  decodes a `map` to a JS `Map`; a plain-object model of these calls needs T-P2-143's plain-object distinction first.

## Read first

- `.plan/reports/P2-proof-port/T-P2-25.md`, `.plan/phases/P2-translator/tasks/T-P2-143-record-map-reads.md`.
- `packages/tsir/src/builtins/es/object.ts`, `packages/tsir/src/builtins/catalogue.ts` (`FRESH_RESULTS` already lists
  `Object.entries`/`fromEntries` as fresh results), `packages/front/src/types.ts` (the `TSL-E116` `never` site).
- ECMA-262 §20.1.2.5, §20.1.2.7, §10.1.11.1, §7.3.35 (CreateDataPropertyOrThrow: `__proto__` from `fromEntries` is an own key).

## Instructions

1. Decide whether the `JsMap` carrier of a plain-object `map` keeps the ECMA own-key order (array-index keys first) or whether
   `entries` re-orders on read; prove the order lemma in `lean/TsLean` and test it on `{ b: 1, "2": 2, a: 3, "1": 4 }`.
2. Add the `Object.entries:record` and `Object.fromEntries:record` forms (catalogue rows, translator facade, Lean definitions),
   with throws facts (`fromEntries` over an iterable of pairs can throw only on a non-object entry, which a well-typed argument is not).
3. Type the `never[]` empty literal of an argument from the call's instantiated parameter or contextual result (or refuse it with a
   precise code if no context fixes the element type); `Object.fromEntries([])` under a `Record<string, V>` context must extract.
4. DRT rows against Node for both forms, including duplicate keys and array-index keys; regenerate goldens → corpus → digest, the pin
   and both censuses.

## Acceptance criteria

- [ ] `(m: Record<string, number>) => Object.entries(m).length`, `(xs: ReadonlyArray<readonly [string, number]>) => Object.fromEntries(xs)` and `(): Record<string, number> => Object.fromEntries([])` extract and agree with Node, including the array-index key order and a duplicate key — `npx vitest run packages/front/test/object-entries-records.test.ts packages/translate/test/object-entries-records.test.ts` → exit 0
- [ ] `lake build TsLean TsLeanCorpus TsLeanProofs` and `node scripts/check-lean-axioms.mjs TsLean` exit 0
- [ ] generators re-run (TSIR goldens → Lean corpus → digest, D-11 R3 claims diff listed); check-steps 72, 74, 77, 80, 71-census-freshness, 88 exit 0
- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- A `JsMap` that keeps insertion order alone is wrong for array-index keys: `Object.entries({ b: 1, "1": 2 })` is `[["1", 2], ["b", 1]]`.
- `Map#entries` is a different form (an iterator, insertion order); do not route a real `Map` through these rows.
- Values typed `unknown` (`Record<string, unknown>`) are passed through, which T-P0-46 decides; test with a mappable `V`.

## Out of scope

- `Object.keys`/`values` over records beyond what the same order lemma gives for free (file a follow-up if they need more).
- Destructuring parameters (T-P6-45). The `unknown` passthrough (T-P0-46).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-13 · wf73-impl-T-P2-28 · created
- Filed by T-P2-28 (PROTOCOL §6 step 5) from the extraction probe of `apps/field-path-project.ts` recorded in T-P2-28's handoff.
