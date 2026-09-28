---
id: T-P3-02
title: "Local mutation analysis and the live-iteration rule"
phase: P3
lane: front
status: review
owner: omp-lean-p1-06
claimed_at: 2026-09-28T07:30Z
size: L
priority: normal
depends_on: [T-P3-01, T-P0-07]
human_gate: null
touches:
  - "packages/front/src/ownership/local.ts"
  - "packages/front/test/ownership-local.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
kpis: [TSL-C1]
adrs: [ADR-EL-012, ADR-EL-010]
evidence: []
---

# T-P3-02 — Local mutation analysis and the live-iteration rule

> **Status:** `todo` · **Size:** L · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P3-01](T-P3-01-ownership-spec.md), [T-P0-07](../../P0-front-end/tasks/T-P0-07-lower-statements.md)
> **Unblocks:** [T-P3-05](T-P3-05-backward-functions.md), [T-P3-06](T-P3-06-callbacks-realm.md), [T-P3-08](T-P3-08-ownership-integration.md)

## Goal

Mutation of `let` locals and of arrays/objects **allocated in the same function that haven't escaped** is accepted (the translator uses `let mut` / functional updates). Mutating a parameter's or a captured value's fields is marked for T-P3-05 or refused. A `for…of` whose body can mutate the iterated array is refused (JS iteration is live, the Lean `for` is a snapshot).

## Why

This is the most common legitimate mutation pattern in business TS (build up a local result). It's also what the legacy idiom resynthesizers approximated one pattern at a time.

## Read first

- `spec/components/007-ownership-tier1.md`
- TSIR `assign`/`Place`

## Deliverables

- `local.ts` (escape analysis: a value escapes when it's returned, stored into another value, captured by a lambda that escapes, or passed to an external/unknown callee)
- tests

## Instructions

1. Escape is flow-insensitive in v0 (any escape anywhere → no local mutation after allocation), which is simple and sound.

## Acceptance criteria

- [ ] `pnpm vitest run packages/front/test/ownership-local.test.ts` passes
- [ ] the qadi `groupByFirst`/`roleNames`-style local builders are accepted (point at the qadi functions in the test comments)
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- `arr.push(x)` inside `for (const y of arr)`: that's the live-iteration case, refuse it.

## Out of scope

- Parameter mutation (T-P3-05)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-28T08:45Z · omp-lean-p1-06 · in-progress -> review
- Did: `packages/front/src/ownership/local.ts` (new) — the local mutation analysis over
  extracted TSIR. Flow-insensitive escape (per the task instruction) with one kept
  flow-shape, the ROOT MOVE: `return out` transfers ownership (nothing executes after a
  return), so a builder may be filled right up to the move — the accumulate-then-return
  shape of the qadi local builders. Non-move escapes: returned in a non-root position,
  stored into another value (assign into a different root, or a `let` binding of another
  name), captured by a lambda (lambdas carry `captures`), passed to an external or an
  unknown (local-valued) callee. Primitive-typed reads (`out.length`, `role.length`) do
  not escape — a primitive cannot alias storage — and read chains (field/index)
  never escape: what they read was already stored, and stored values escaped at the
  store. Verdicts: deep mutation (field/index assign) of a locally allocated non-escaped
  local → ACCEPT; of an escaped local → TSL-E300; through a name bound to a value
  allocated elsewhere → TSL-E300; of a parameter or loop binding → MARKED in
  `pendingParams` for T-P3-05 (out of scope here per the task). Live iteration (spec 007
  §7): a for-of whose body structurally mutates the iterated root, or whose body
  contains a receiver-mutating method ext-call that cannot be attributed, → TSL-E306.
  Result shape: `ownershipByFn` (the three disjoint `OwnershipFacts` lists),
  `pendingParams`, `violations`. `packages/front/test/ownership-local.test.ts` (new) +
  `packages/front/test/fixtures/ownership-local/` (new) — 7 tests: the two qadi-style
  builders accepted (comments point at `fixtures/apps/group-by-head.ts` and
  `fixtures/apps/iterative-role-names.ts`); both live-iteration forms refused (index
  write and push); escape-then-mutate and wrap-escape refused (E300); alias-then-mutate
  refused (E300); parameter mutation marked, not refused; ownership lists disjoint.
- Acceptance: `pnpm vitest run packages/front/test/ownership-local.test.ts` → 7 passed
  (7); `pnpm vitest run packages/front/test/` → 154 passed (154); `pnpm check` exit 0
  (plan lint, front hygiene, tsc clean, goldens byte-identical, 0 undeclared
  assumptions); diff confined to local.ts + the test + its fixture dir + the task file.
- Evidence: branch `tsl/T-P3-02-mutation-analysis` @ the review flip; commits
  "local mutation analysis ..." and the hygiene fix.
- Deviations: (1) the ownership codes are typed locally (`"TSL-E300" | "TSL-E306"`)
  because `packages/front/src/diagnostics.ts`'s `CODES` table is outside this task's
  touches; it gains the rows at T-P3-08's integration. (2) The v0 lowering DROPS
  member-call receivers (golden-proven: `existing.push(rest)` lowers to
  `extCall x:es/Array#prototype.push` with args `[rest]` — the receiver is absent), so a
  push inside an array for-of cannot be attributed to a root: the analysis refuses any
  for-of whose body contains a receiver-mutating method ext-call (E306, conservative per
  spec 007 §12). The literal group-by-head form (push/set in the loop body) is therefore
  REFUSED until push/set are registered as receiver-carrying models or the lowering
  preserves receivers; the accepted builders express the same shape with the constructs
  v0 models (index writes, field writes). Outside loops a receiver-mutating ext-call is
  accepted (it is the builder pattern this task accepts). (3) Two fixture-level v0
  constraints discovered: a `string | number` union return type refuses at the type
  mapper, and a shorthand object property (`{ inner }`) lowers to an EMPTY field list —
  the fixtures use explicit properties and non-union types; both gaps are front-end
  lowering/type-mapper territory, not this task's touches (flagged for the type-mapper
  and lowering owners).
- Open: the receiver-drop frontier (2) and the shorthand-field drop (3) are recorded for
  T-P3-06/T-P3-08 and the registry lane.
- Next: T-P3-05 consumes `pendingParams`; T-P3-08 wires `analyzeLocalMutation` into
  extraction and extends `CODES`.
