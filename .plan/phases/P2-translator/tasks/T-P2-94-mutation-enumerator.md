---
id: T-P2-94
title: "Mutation plan enumerator: committed onMutationTestingPlanReady reporter (mutant keys, static/hybrid counts, hunk overlap query)"
phase: P2
lane: process
status: in-progress
owner: wf38-impl-T-P2-94
claimed_at: "2026-12-03T01:21:23Z"
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "scripts/mutation-enumerate.mjs"
  - "stryker.config.gate.mjs"
  - "tests/mutation-gate.test.ts"
  - "tests/mutation-enumerate.test.ts"
  - "tests/fixtures/mutation-enumerate/**"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-94 — Mutation plan enumerator

> **Status:** `todo` · **Size:** M · **Lane:** process · **Priority:** normal
> **Decision:** owner-delegated agent panel, 2026-12-02 (wf_50afc3f3-c64), record [D-15](../../../../.tasks/decisions/D-15-mutation-ledger.md) clause 3. **§7 exception (a):** the diff touches `scripts/**`, so this is a solo merge with the implementer's one full check.

## Goal

`scripts/mutation-enumerate.mjs` lists, per package and file, every mutant Stryker would run, keyed by (file, mutator, location, replacement), with the static / hybrid / only-static counts and the summed covering-test time, using the real run's exact options; and it answers an overlap query (the mutants whose location overlaps given line hunks).

## Why

D-15 makes every mutation claim rest on an exact mutant set: the merged evidence of an attestation must **equal** the enumeration at its commit, slices are weighted by enumerated mutants, step 65 PR mode selects mutants by hunk overlap (enclosing nodes included), and the front census (T-P2-64 step 0) reads the counts. T-P2-70 wrote a scratch `onMutationTestingPlanReady` reporter that was never committed. Without a committed enumerator, cut-spanning mutants (the `emitExprInner` body `BlockStatement`, 331-949) stay invisible: they fall in no line-range slice.

## Read first

- D-15 (Findings, Decision 3, 4, 11).
- T-P2-70's and T-P2-72's handoffs (the scratch reporter; the instrumenter count 3,054 at main 29a2620c).
- `stryker.config.mjs`, `stryker.config.gate.mjs`; Stryker 10.1.1 `@stryker-mutator/api` reporter `onMutationTestingPlanReady` and `MutantTestPlan` (`plan: "Run" | "EarlyResult"`, `mutant.static`, `netTime`, `testFilter`).

## Deliverables

- `scripts/mutation-enumerate.mjs`: a Stryker plugin reporter that captures the mutation testing plan and stops before any mutant runs, plus a CLI (`--package <pkg>`, optional `--mutate <spec>`, `--json`, `--overlap <file>:<l1>-<l2>[,…]`). Output is canonical JSON (sorted keys, no clock, no absolute path).
- Helper exports used by later tasks (T-P2-95, T-P2-96, T-P2-66, T-P2-109): `mutantKey(mutant)`, `enumerate(pkg, options)`, `overlapping(plan, hunks)`.
- Tests in `tests/mutation-enumerate.test.ts` (fixtures under `tests/fixtures/mutation-enumerate/`), and any shared gate assertion in `tests/mutation-gate.test.ts`.

## Instructions

1. Commit the reporter from T-P2-70's scratch work. It must take Stryker's options from `stryker.config.mjs` unchanged (same `mutate`, skip list, `ignoreStatic` per profile, `coverageAnalysis`), so its mutant set is the real run's.
2. Per file, emit: the sorted mutant keys; counts `{ total, static, hybrid, onlyStatic }` (hybrid = a mutant covered both at load time and by a test; only-static = covered only at load time); the summed covering-test `netTime`.
3. Implement the overlap query: a mutant overlaps a hunk when its `[start, end]` location range intersects the hunk's lines, so an enclosing `if`, block or function body containing a changed line is selected (unlike Stryker's `locationIncluded`, which needs full containment).
4. Measure at pinned commit **c6ec02b7**: run the enumerator for `packages/translate/src/expr.ts`, and run Stryker's own instrumenter (a dry run with identical options) at c6ec02b7. Record both counts in the handoff. T-P2-72's 3,054 came from an earlier commit and is not the target.
5. Using the T-P2-83..92 ranges re-derived at c6ec02b7, list the mutants that fall in no slice under `locationIncluded`; the `emitExprInner` body `BlockStatement` must be among them.

## Acceptance criteria

- [ ] at pinned commit c6ec02b7, the enumerator's `expr.ts` mutant count equals the count from Stryker's own instrumenter in a dry run at c6ec02b7 with identical options; both numbers recorded in the handoff
- [ ] the enumerator identifies the `emitExprInner` `BlockStatement` as in no T-P2-83..92 slice (the handoff lists every such cut-spanning mutant key)
- [ ] the overlap query selects a mutant whose node encloses a one-line hunk (test)
- [ ] its tests are mutation-tested: for every guard of the reporter, the key function and the overlap query, the handoff lists `mutation → killing test` (§7 implementer mutations)
- [ ] two runs at the same commit give byte-identical JSON
- [ ] `npx vitest run tests/mutation-enumerate.test.ts tests/mutation-gate.test.ts` green
- [ ] `pnpm check` exits 0 (§7 exception (a): the implementer's one full run, then the reviewer's)

## Pitfalls

- Stryker instruments before the dry run; the plan event fires after the dry run, so the enumeration needs a green dry run. Record its duration.
- A plan captured under `ignoreStatic` reports only-static mutants as `EarlyResult` Ignored: they still count in the enumeration.

## Out of scope

- Scoring (T-P2-95); the ledger and verifier (T-P2-96); PR-mode selection (T-P2-66).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · orchestrator · created
- Filed from the owner-delegated agent panel's decision, 2026-12-02 (wf_50afc3f3-c64), plan change "NEW T-P2-94"; record D-15.
