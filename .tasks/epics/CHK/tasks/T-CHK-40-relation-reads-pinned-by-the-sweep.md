---
id: T-CHK-40
title: "The relation walk's own contained reads (call-flows.ts holdsNoRecord, the argument split) survive the all-reads panic sweep: a fixture or a proof for each"
phase: CHK
lane: front
status: in-progress
owner: wf3-impl-T-CHK-40
claimed_at: 2026-11-29T14:41:07Z
size: S
priority: normal
depends_on: [T-CHK-13, T-CHK-14, T-FLOW-22, T-CHK-43]
human_gate: null
touches:
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/panic-survivors.test.ts"
  - "packages/front/test/fixtures/panic-survivors/**"
  - "packages/front/test/fixtures/panic-packages/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09]
findings: [C09.43]
fulfils: []
relates: [T-CHK-13, T-CHK-04]
---

# T-CHK-40 — The relation walk's contained reads are pinned by the sweep, not only by the source scan

> **Filed 2026-10-10 under PROTOCOL §6.5** (`[claude-impl-chk13]`) from the T-CHK-13 census.

## Goal
Every `certain` wrap of the call-flow relation that the all-reads panic sweep does not kill gets a fixture that makes its faulted lowering differ, or a written proof of equivalence next to its pin, as T-CHK-13 did for the 17 survivors of T-CHK-04.

## Why
T-CHK-13 re-ran the mutation census over the wraps of `packages/front/src/lower/call-flows.ts` on main after T-FLOW-17. Removing `certain` at each of these survives `PANIC_SITE=<line> PANIC_SITE_ALL=1 PANIC_SAMPLES=100000 PANIC_STATIC=0 PANIC_FIXTURES=panic` (every read of the line, one-shot and recurring, over the one fixture family that reaches them); the lines are those of `call-flows.ts` at the commit the census ran on (T-CHK-13's branch, `de712c1f`): 101 (`certain(() => [...walk.adapter.typeFacts(type)])`), 143 (`unionParts`), 146 (`properties` and `typeOfSymbol`, two wraps), 147 (`indexInfos`) and 148 (`callSignatures` and `signatureShape(...).returnType`, two wraps), all in the walk that decides whether a type holds a declared record. The intersection wrap at 144 is already listed unreached. They are new since T-CHK-04's 54 round-4 wraps (the T-FLOW tasks added the relation), so they were never in a census. Today only the source scan pins them: a regression that removes one is caught, but not by behavioural evidence.

## Findings addressed
- C09.43: closed.

## Decision
- D-09 enforcement (ii) and T-CHK-04's `certain` rule.

## Read first
- T-CHK-13 handoff (the census tools: `PANIC_SITE`, `PANIC_BY_CALLER`, `PANIC_SITE_ALL`; how `panic-packages/rest` reaches `signatureRule` with an `any` parameter), `packages/front/test/lower-panic.test.ts` (`SURVIVORS`, `NAMED_KILLS`).

## Deliverables
- For each wrap above: a fixture declaration (`panic-packages/rest/index.d.ts` is the place for a package callee whose parameter the mapper has no type for) whose faulted lowering differs once the wrap is removed, or a proof in `SURVIVORS`; `NAMED_KILLS` entries for those whose killing read the sampled picks miss.
- The census over the remaining wraps of `call-flows.ts`, `expr.ts`, `module.ts` and `types.ts` that T-CHK-13 did not run (it ran the 28 named in the T-CHK-04 handoff, not all 180), recorded with the kill counts.

- **Challenge the remaining `SURVIVORS` proofs (added by the T-CHK-13 reviewer).** T-CHK-13's reviewer challenged four of the ten written proofs with a counter-fixture and one was WRONG: `expr.ts:1431` ("a host constant has no initializer in a declaration file") fell to `export const KEYLIT2 = "n"` in a package `.d.ts` (valid without `declare`; with the source-file read lost the key lowered with the host's value). It is now a fixture (`hostKey2`) and a named kill. The proofs challenged and held: `call-flows.ts:185` (generic and overloaded package callees), `types.ts:998` and `types.ts:1004` (enum, literal union, optional, branded and nested intersection shapes), all faulted at every read. Not challenged: `expr.ts:282/:280`, `expr.ts:849`, `expr.ts:1262`, `types.ts:1288`, `:1291`, `:1319`. Try at least two inputs each (an ambient namespace member or class qualifier for 849; a conditional, spread and nested array literal for 1262; an intersection with an index signature for 1319) and turn any that falls into a fixture and a named kill.

## Instructions
1. Re-run the census for the wraps above; record which still survive.
2. For each, try inputs (a callable parameter with an `any` member, a union-typed callee parameter the mapper refuses, an intersection parameter, a record argument nested in a map) and fault every read.
3. Fixture or proof; mutation proof for every fixture.

## Tests replaced (deleted / moved)
- **New at the interface:** entries in `SURVIVORS` / `NAMED_KILLS`, fixture declarations.
- **Deleted (waste):** none.

## Acceptance criteria
- [ ] Each wrap listed in Why is killed by name in the default sweep, or has a proof entry; the census table is in the handoff.
- [ ] Each of the six unchallenged proofs above has a recorded counter-fixture attempt (fixture and named kill, or the attempt stays next to the proof).
- [ ] `pnpm vitest run packages/front/test/lower-panic.test.ts` exits 0; added default-suite time under 10 s.
- [ ] `node scripts/check-plan.mjs` exits 0

## Out of scope
- Any change to `call-flows.ts` beyond what a found violation needs (then the fix is this task's).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T09:58Z · claude-orchestrator · claimed → todo
- stale-claim released by claude-orchestrator: no branch `tsl/T-CHK-40-*` and none 48 h after claimed_at (PROTOCOL §5); no worktree, no commits to recover.

### 2026-11-29T12:17Z · wf2-impl-T-CHK-43 · todo → todo
- Did: plan ordering only (D-01 V8): `depends_on` gains T-CHK-43. T-CHK-43 must amend `packages/front/test/lower-panic.test.ts` (PROTOCOL §6.3): the sweep's source scan requires every new adapter read of `src/mono.ts` to be listed there (its resolved-signature reads), so T-CHK-43 and this task (and T-FLOW-29, which already depends on this task) share that file and need an order. T-CHK-43 is in progress; this task builds on its `NAMED_KILLS`/`MONO_EQUIVALENT` entries.
