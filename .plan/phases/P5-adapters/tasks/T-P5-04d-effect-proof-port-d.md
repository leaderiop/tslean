---
id: T-P5-04d
title: "Effect proof port: SchemaAliasWidening, SchemaStructWidening, SchemaUnionWidening"
phase: P5
lane: adapters
status: done
owner: wf102-impl-T-P5-04d
claimed_at: 2026-12-17T07:13:57Z
size: M
priority: normal
depends_on: [T-P5-03b]
human_gate: null
touches:
  - "proof/TsLeanProofs/SchemaAliasWidening.lean"
  - "proof/TsLeanProofs/SchemaStructWidening.lean"
  - "proof/TsLeanProofs/SchemaUnionWidening.lean"
  - "proof/TsLeanProofs.lean"
  - ".plan/reports/P5-proof-port/T-P5-04d.md"
  - "packages/cli/test/golden/corpus.report.digest.json"
kpis: [TSL-E3]
adrs: [ADR-EL-016]
evidence: []
---

# T-P5-04d — Effect proof port: SchemaAliasWidening, SchemaStructWidening, SchemaUnionWidening

> **Status:** `todo` · **Size:** M · **Lane:** adapters · **Priority:** normal
> **Depends on:** [T-P5-03b](T-P5-03b-effect-translate.md)
> **Unblocks:** [T-P5-EXIT](T-P5-EXIT-p5-exit.md)

## Goal

Port SchemaAliasWidening, SchemaStructWidening, SchemaUnionWidening (≈ 14 theorems) to the new model, or document each as obsolete with evidence, in `.plan/reports/P5-proof-port/T-P5-04d.md`.

## Why

The PRD's headline use cases must be PROVEN in the new pipeline before cutover (ARCHITECTURE cutover checklist).

## Read first

- the legacy proofs
- the translated corpus modules
- EV-04, EV-13

## Deliverables

- ported proofs + the report file

## Instructions

1. Add imports to `proof/TsLeanProofs.lean` (append-only).
2. For each 'widening' theorem, check whether the property is now a typing fact (the checker gives the type). If so, mark it `obsolete: subsumed by checker typing` and cite the TSIR golden.
3. Use only the facade.

## Acceptance criteria

- [x] `lake build TsLeanProofs` exits 0
- [x] the axiom check passes
- [x] every listed theorem appears in the report
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Don't reintroduce Nat. Preconditions carry the domain.
- 'Obsolete' needs a concrete reason.

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-17T07:25Z · wf102-impl-T-P5-04d · claimed → in-progress → review
- Context: the orchestrator prompt framed this as a "changes requested" fix round, but no branch, worktree or reviewer finding existed (the task was `todo` on `main` `c2d7b3b85`); worked as a NEW CLAIM per §5, as the same prompt also says. Claim `7fde2a356`; touches amendment `f720f97ae` (+ the verify digest, R1/R3).
- Did: `proof/TsLeanProofs/SchemaStructWidening.lean` (4 theorems over the emitted `describeObligation`), `proof/TsLeanProofs/SchemaUnionWidening.lean` (20 theorems: 5 constructor equations, 5 per-variant `refText` equations, the 9 legacy statements as `ctor >>= refText/isPathRef = pure _`, `isPathRef_literal`), `proof/TsLeanProofs/SchemaAliasWidening.lean` (no theorem: the obsolete carrier fact as an `example`); three import lines appended to `proof/TsLeanProofs.lean`; report `.plan/reports/P5-proof-port/T-P5-04d.md` (legacy table: 12 of 14 theorems R, 2 B; of 3 legacy `example`s 1 O, 2 B); digest regenerated. Imports: `TsLean` facade + the corpus module only.
- Acceptance:
  - `lake build TsLeanProofs` → exit 0 (98 jobs)
  - `node scripts/check-lean-axioms.mjs TsLeanProofs` → exit 0, clean (97 files, 8251 kernel-replayed)
  - every listed theorem in the report → yes: 14 legacy theorems + 3 legacy `example`s, each with status R/O/B and the new statement or reason
  - `pnpm check` exits 0 → deferred to §9 step 5 (no §7 exception (a)/(b) applies)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (ok); `node scripts/check-plan.mjs` → exit 0 (warnings only); `node scripts/check-plan.mjs --touches-diff T-P5-04d` → exit 0 (7 paths, all inside touches on main).
- Pre-review gate: `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 76-lake-proofs` → exit 0; `npx vitest run packages/cli` (the only package with a changed path: its digest golden) → 889 passed, 1 failed: `drt-gate.test.ts > … a request that never answers is div? (outside) …` (timing; passed alone, see Flakes); `packages/cli/test/verify.test.ts` (digest staleness gate) passed. Steps 71/72/73/74/75 not run: the diff changes none of their inputs (no TSIR, fixture, front or translator change).
- Tree: rebased on `main` `f595b98fb` (main moved by plan-only commits after the claim).
- Baseline-only: n/a for the implementer (no full check, §7); vitest: the single failure is a load flake.
- Probes: no implementation guard/branch is added (proof-only task), so no §7 implementation mutant applies. Statement probes: four false variants in a scratch file (`refText_subject` with `"resource."`, `isPathRef_subjectId` = `true`, `refText_literal` = `"action"`, `describeObligation_advisory` = `"binding: "`) → each rejected by Lean (`Type mismatch`), so the `rfl` proofs are not vacuous.
- Regenerated artifacts: `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass. Claims part vs `main`: `theorems` +24 (all PROVEN: SchemaStructWidening 4, SchemaUnionWidening 20); `summary.theorems`/`proven` 786 → 810; `summary.declarationsWithProvenTheorems` 179 → 194 (the newly covered declarations of the two modules); verdict, steps, register unchanged; no theorem left PROVEN. Second run to a scratch path → byte-identical digest. TSIR goldens and Lean corpus: no input changed. `.reports/tsl/verify/report.json` was rewritten by the command and restored (not in touches; not gated, `verify.test.ts` says the report is regenerated explicitly).
- Flakes: `packages/cli/test/drt-gate.test.ts` "a request that never answers …" failed in the package run, passed alone (`-t`), load average 29.62 29.70 27.46 (§11.10).
- Evidence: report `.plan/reports/P5-proof-port/T-P5-04d.md`; branch commits.
- Deviations: 1. Two legacy theorems (`describeRole_format`, `describeSignature_format`) and two legacy `example`s (`RoleName = String`, `SubjectId = String`) are BLOCKED, not ported or obsolete: their declarations are refused TSL-E108 (branded strings) in `fixtures/golden/tsir/manifest.json`. Follow-up filed: T-P6-71 (`7dc15d111`, wording fix `96b884327`), depends on this task.
- Open: T-P6-71. Sibling tasks T-P5-04a..e append to `proof/TsLeanProofs.lean` (append-only) and regenerate the digest (regenerated class): a rebase keeps every import line and regenerates the digest.
- Next: reviewer re-runs `lake build TsLeanProofs`, the axiom check and the digest generator after rebasing (R4).

### 2026-12-17T08:40Z · wf102-rev-T-P5-04d · review → approved (train)
- Step 1 (diff): 7 paths vs `main`, `node scripts/check-plan.mjs --touches-diff T-P5-04d` → exit 0 (all inside touches); tracker diff `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Imports: `TsLean` facade + the corpus module only (Instruction 3). Legacy counts reproduced (`grep -nE '^(theorem|example)' proof/Proof/Schema*Widening.lean`): 14 theorems + 3 `example`s, each in the report table. No `Nat` reintroduced (Pitfall 1); the obsolete `Combining = String` cites the TSIR golden enum (Pitfall 2, concrete reason).
- Deviations judged: (1) fresh claim instead of a fix round: accepted (no prior branch/findings). (2) 4 BLOCKED facts: reproduced in `fixtures/golden/tsir/manifest.json` — `v:…alias…#describeRole` TSL-E108, `t:…#RoleName` TSL-E108 (`v:` TSL-E107), `t:…#SubjectId` TSL-E108, `v:…struct…#describeSignature` and `t:…#Signature` TSL-E108; follow-up T-P6-71 exists on `main` (status todo, depends_on [T-P5-04d]): accepted, nothing faked. (3) `.reports/tsl/verify/report.json` restored: accepted (outside touches, no staleness gate; I restored it too after my R4 run). (4) no implementation mutations: accepted (proof-only diff, no guard/branch).
- Step 2 (acceptance, on the rebased tree): `lake build TsLeanProofs` → exit 0 (98 jobs); `node scripts/check-lean-axioms.mjs TsLeanProofs` → clean (97 files, 8251 kernel-replayed); every listed theorem in the report → yes (14/14 + 3 examples); `pnpm check` exits 0 → left to the merge train (§9.1).
- Step 3 (probes): reviewer mutation probes NOT run: owner instruction for this run ("ignore running mutation test for now until we finish all"). The `rfl` proofs are checked by the kernel replay above.
- Rebase: onto `main` `7852506b9` (plan-only commits since `f595b98fb`), no conflict.
- R4: `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass; digest byte-identical to the branch's (no regeneration commit needed); report.json restored. Claims vs rebased `main`: verdict, steps, register identical; `theorems` +24, all `PROVEN` (SchemaStructWidening 4, SchemaUnionWidening 20), none removed or changed; summary theorems/proven 786 → 810, declarationsWithProvenTheorems 179 → 194; all justified by the implementer handoff. TSIR goldens / Lean corpus: not listed, inputs unchanged.
- Pre-merge gate: `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 76-lake-proofs` → exit 0; `npx vitest run packages/cli` → 36 files, 890/890 passed (load 42.49); `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0.
- baseline-only: n/a (no full run by the reviewer; the train runs it).
- Verdict: approved (train)
train: ready

### 2026-12-17T10:20Z · wf102-train-1 · review → done
- Train: wf102-train-1 (PROTOCOL §9.1), carried T-P5-04d then T-P5-04b; stacked on `main` `daa0e8c60` for the gate, rebased onto `3b0ab320b` before the merge (a plan-only commit: one `.tasks` task file and `.plan/TRACKER.md`; tree outside the plan files identical to the gated top `1377c282d`, so nothing to re-run beyond `check-plan`, §9 step 3 rule).
- full gate: train wf102-train-1, `pnpm check` on the stack top `1377c282d` → exit 0, `run-check: all steps passed` (no failures, not even the known baseline; load at start 23.04, at end 15.64).
- Acceptance: `pnpm check` exits 0 → ticked from the train's full gate.
- Status: done.
