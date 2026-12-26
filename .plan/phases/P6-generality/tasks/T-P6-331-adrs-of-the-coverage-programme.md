---
id: T-P6-331
title: "Author ADR-EL-018 to 024: checked `any`, real doubles, state and heap by type, classes as a closed sum, yield points, contracts with a witness, one Lean type per type"
phase: P6
lane: process
status: review
owner: wf194-impl-T-P6-331
claimed_at: 2026-12-26T12:30:25Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "spec/decisions/018-checked-any.md"
  - "spec/decisions/019-binary64-numbers.md"
  - "spec/decisions/020-state-and-heap-by-type.md"
  - "spec/decisions/021-classes-as-closed-sums.md"
  - "spec/decisions/022-async-yield-points.md"
  - "spec/decisions/023-contracts-with-a-witness.md"
  - "spec/decisions/024-one-lean-type-per-type.md"
  - "spec/decisions/index.yaml"
  - "spec/decisions/006-type-valid-input-only.md"
  - "spec/decisions/007-jsresult-carrier.md"
  - "spec/decisions/008-jsnum-checked-safe-integers.md"
  - "spec/decisions/010-loop-lowering.md"
  - "spec/decisions/012-tier1-ownership.md"
  - "spec/decisions/013-generated-external-proof-files.md"
  - "spec/decisions/014-differential-random-testing-gate.md"
  - "spec/decisions/015-claim-levels-and-untrusted-z3.md"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-018, ADR-EL-019, ADR-EL-020, ADR-EL-021, ADR-EL-022, ADR-EL-023, ADR-EL-024]
evidence: []
ccr: CCR-EL-415
---

# T-P6-331 — Author ADR-EL-018 to 024: checked `any`, real doubles, state and heap by type, classes as a closed sum, yield points, contracts with a witness, one Lean type per type

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
The binding decisions D1 to D8 of the study are written as Proposed ADRs, before code depends on them.

## Why
D-31 records what was decided; an ADR says what the code must keep. A late change of any of the eight is expensive: every later definition rests on them.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 4.1 to 4.9
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected


## Instructions
1. 018 (D5): `any` and `unknown` are one universal value, tested at each typed use; a failed test is a fault, never an answer. It replaces ADR-EL-006 clause (d) when P13 lands; until then the clause holds.
2. 019 (D4): `number` is Lean's `Float` with proved shortcuts for integers. It replaces ADR-EL-008 only if the branch trial of P11 passes; write the stop rule in it.
3. 020 (D1, D2, D7): writes survive a `throw` (`ExceptT E (StateM S)`); a type is a value or an address for the whole program, and the report names the line that caused it; `===` on unknown objects gives a fresh unknown bit for each comparison.
4. 021 (D3): one sum per hierarchy, a dispatcher per method, a method receives the whole object; the claim is about the classes of the project.
5. 022: a guard first, then yield points. 023: a contract comes with a witness and a test against the real package; `.d.ts` files are never trusted.
6. Each ADR lists the rejected options with their reasons (report section 4), and D6 where it applies. 024 is D8: one identity, one Lean type; a conversion between two copies of one type is not enough. Check each cited Lean experiment again on the pinned version.

## Acceptance criteria
- [x] `check-registries` and `check-ccr` pass
- [x] each ADR says which clause of an older one it changes, and when
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T12:38Z · wf194-impl-T-P6-331 · claimed → in-progress → review
- Did: (branch `tsl/T-P6-331-coverage-adrs`, worktree `/home/yopu/Project/Perso/tsl-T-P6-331`.) The workflow called this a change request, but the task was `todo` with no branch: claimed fresh (CCR-EL-415). Seven ADRs, status Proposed, each with context, decision, a section *Changes to older decisions* (clause, change, task at which it happens), the rejected options with reasons, and consequences. D6 is in 018, 021 and 023. The stop rule of the double trial is in 019. Registered in `index.yaml`; register entry in `spec/README.md`. ADR-EL-006, 007, 008, 010, 012, 014 and 015 got one header line each that points forward; their status and text are unchanged.
- Acceptance:
  - `node spec/scripts/check-registries.mjs` → exit 0, 5 registries; `check-ccr.mjs` → exit 0, 402 registered, 402 cited; `check-links.mjs` → exit 0, 332 links; `check-doc-examples.mjs`, `check-dod-table.mjs` → exit 0
  - each ADR says which clause it changes and when: read; 021 and 024 say that they change none, with the reason
  - `pnpm check` → deferred to the sentinel (§9.2)
- Gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0; `node scripts/check-plan.mjs --touches-diff T-P6-331` → exit 0. No generator reads these files. No test file reads `spec/decisions` (searched `tests`, `packages`, `scripts`), so no vitest file is affected.
- Cited Lean experiments, run again on 4.34.0: every `lean` block of the seven ADRs is one complete file (020 has two). Extracted from the text and run with `lean`: 8 of 8 exit 0, no output; `#print axioms` of every theorem and example is within `propext`, `Classical.choice`, `Quot.sound`. The Node side of the examples was run on 26.13.0 and agrees (`describe` 2, `catch` 1, `same` true/false, lost update 1, `-0`, 2^53 + 1, the key orders). Kernel time of 1,000 additions: `Float` 7.6 s user, `Rat` 0.56 s, start-up 0.22 s, load 35.
- Differences from the study and the task texts found by the repeat:
  1. `Float.sqrt` is not opaque in core 4.34.0: it is defined and computes in the kernel. T-P11-02 said the opposite; corrected on `main` (3bb4209df).
  2. `partial_correctness` is not generated for the carrier with state; 020 gives the rule to T-P10-01.
  3. A contract stated about a Lean function proves "equal arguments, equal results" by itself. 023 therefore asks the contract to say whether the arguments fix the result.
- Probes: no guard, branch or refusal is added. Negative controls of the samples, each edit makes Lean reject the file (10/10): 018 a failed test answers 0, the key list is fixed; 019 `0 = -0`, `0.25 = 0.75`; 020 the write is lost at the throw, the bit is not renewed; 021 the base answer in the sum; 022 a segment need not keep the invariant; 023 the witness breaks the contract, the answer is not renewed.
- Tree: base 413c2a36a, content commit 21c7b7390
- Baseline-only: not run (§9.2)
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations:
  1. `touches` widened on `main` before the edit (3bb4209df): ADR-EL-007, 010, 014 and 015, because clauses of these change too.
  2. ADR-EL-006 clause (d): the task says that it holds until P13, but T-P11-20 (P11, D-31) accepts an `any` that is only passed on. 018 says so: narrowed to the uses of `any` at T-P11-20, replaced at T-P13-02. The checker's error type stays refused.
  3. The limits of the stop rule in 019 (10 % of the proofs, 1.5 times the build, 3 times a module) are my judgement, written before any measurement. T-P11-04 now points to them (3bb4209df).
- Open: none.
- Next: a Proposed ADR is no evidence of behaviour; each is accepted at the exit named in `.plan/decisions/README.md`.
