---
id: T-P4-09
title: "Normative layer for ADR-EL-014"
phase: P4
lane: drt
status: done
owner: wf19-impl-T-P4-09
claimed_at: 2026-12-01T08:23:27Z
size: S
priority: normal
depends_on: [T-P4-07]
human_gate: null
touches:
  - "spec/behaviors/*.md"
  - "spec/behaviors/index.yaml"
  - "spec/invariants.md"
  - "spec/traceability.md"
  - "spec/README.md"
  - "features/ts_lean_drt.feature"
  - "features/ts_lean_drt.steps.test.ts"
  - "features/step-definitions/DrtSteps.ts"
  - "features/README.md"
kpis: []
adrs: [ADR-EL-014]
evidence: []
ccr: CCR-EL-269
---

# T-P4-09 — Normative layer for ADR-EL-014

> **Status:** `todo` · **Size:** S · **Lane:** drt · **Priority:** normal
> **Depends on:** [T-P4-07](T-P4-07-drt-mutation.md)
> **Unblocks:** [T-P4-EXIT](T-P4-EXIT-p4-exit.md)

## Goal

ADR-EL-014 have landed BEH-EL behaviour entries, INV-EL invariants naming their enforcing gate, @REQ-EL scenarios where user-visible, and traceability rows. That's the precondition for Accepted (harness CC-P3).

## Why

Review I6: without the normative layer, flipping the ADR violates the repo's change-control rules.

## Read first

- `.harness/20-appendices/templates.md` T-3, T-4, T-5, T-11
- `spec/traceability.md`

## Deliverables

- the entries + scenarios + a CCR row

## Instructions

1. Allocate ids contiguously from the current high-water mark.

## Acceptance criteria

- [x] spec gates exit 0
- [x] each listed ADR has ≥ 1 BEH, ≥ 1 INV and a traceability row
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied (`pnpm check`: reviewer's §9 step 5 run, see the reviewer handoff: baseline plus two load flakes that pass alone; the rest of §7: see the handoff)

## Pitfalls

- —

## Out of scope

- The ADR flip (the phase exit)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T09:50Z · wf19-impl-T-P4-09 · in-progress → review
- Did: normative layer for ADR-EL-014, ids contiguous from the high-water marks (EL-BEH-005 → EL-BEH-006; BEH-EL-020 → 021..024; INV-EL-017 → 018..020; REQ-EL-013 → REQ-EL-014; BDD-F14 → F15; BDD-S61 → S62..S65; CCR-EL-269 reserved in the claim commit 17e9d0e8).
  - New `spec/behaviors/006-p4-drt.md` (EL-BEH-006, registered in `spec/behaviors/index.yaml`): BEH-EL-021 (every runnable corpus declaration runs its seeded cases in Node and in `tsl-oracle`, one bucket per case, the gate fails on any divergence/flaky/harness failure; generator power of §8.7), BEH-EL-022 (values cross and are compared only through canonical `tsl-value/0`, strict decoders, the two laws, only the §2/§7.4 equivalences, `tsl-value/1` for a decode-meaning change), BEH-EL-023 (outside the model counted by reason, never a pass, the six-times re-run, the outside pin and stale pin), BEH-EL-024 (per-declaration seeds, confirmation, shrinking and the replay command, timing-free deterministic report stating modules/seed/cases/blind spots, TESTED(K, seed) only, never PROVEN).
  - `spec/invariants.md` rev 1.12: INV-EL-018 (a case passes only on agreement through `tsl-value/0`), INV-EL-019 (one canonical document per value, both sides decode alike), INV-EL-020 (DRT evidence reproducible from its seed); every cited function checked by `grep` to exist in the named file (`runDrt`, `classifyCase`, `finalizeReport`, `outsideDrift`, `functionSeed`, `investigate`, `mergeReports`, `BLIND_SPOTS`, `classify`, `compareValues`, `argumentsArbitrary`, `toJson`, `fromJson`, `isCanonical`, `resolveShared`, `toJsonWith`, `decodeJson`, `fromJsonWith`, `profileCases`, `corpusFunctions`, `buildOracle`, `judgeFidelity`); enforcement evidence is the mutation list below, not that check.
  - `spec/traceability.md` rev 1.8: §1 four behavior rows, §2 three invariant rows, §3 the ADR-EL-014 row (INV-EL-018..020), §4 the DRT/value test files and the new runner, §5 REQ-EL-014. `spec/README.md` rev 1.267: the CCR-EL-269 entry (also cited in EL-BEH-006, EL-INV, EL-RTM, EL-FEAT).
  - Scenarios (test-first: the 4 scenarios failed with undefined steps before `DrtSteps.ts` existed, 4 failed): REQ-EL-014 `features/ts_lean_drt.feature` BDD-S62..S65, run against the real `ts-lean drt` on `v:apps/rule-policy-mutual.ts#ruleCount` with 30 cases, against the corpus oracle or a proxy executable in front of it that changes only that declaration's answers: S62 all 30 agree, PASS, the report states format/seed/cases/modules/blind spots and a second run is byte-identical; S63 result+1 → exit 1, one confirmed shrunk `ok/ok` divergence (minimal input, both answers, `divergences.json` equal), replay command `pnpm ts-lean drt --profile pr --seed <s> --cases 30 --only <id>` re-run against the proxy → exit 1, same confirmed divergence; S64 `{"fail":"unsupported"}` → 30 outside as `fail:unsupported`, 0 agree, the 100 % ratio warning and the no-agreement warning, exit 0 unpinned; pinned to the first (agreeing) report → exit 1, `OUTSIDE DRIFT … fail:unsupported pinned 0, now 30`; S65 a line that is not JSON → 30 harness failures, exit 1. `features/README.md` rev 1.7 lists them.
- Acceptance:
  - spec gates: `node spec/scripts/check-registries.mjs` → exit 0 (5 registries OK); `node spec/scripts/check-links.mjs` → exit 0 (262 active links OK); `node spec/scripts/check-ccr.mjs` → exit 0 (263 registered, 263 cited); check-contracts, check-doc-examples, check-dod-table → exit 0; `node scripts/check-harness.mjs` → exit 0. The anchors of EL-BEH-006 (three INV slugs, the DoD merge gate) and its link to the T-P4-15 task file checked by a slug script → all resolve (check-links does not check anchors).
  - ADR-EL-014 → BEH-EL-021..024, INV-EL-018..020, `grep -n "ADR-EL-014" spec/traceability.md` → the §3 row naming INV-EL-018, INV-EL-019, INV-EL-020 → met.
  - `pnpm check` exits 0 → deferred to §9 step 5 (PROTOCOL §7 as amended 2026-12-01: no exception (a)/(b) applies; the diff touches spec/, features/ and the task file only).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0 (582 tasks valid, 7 warnings: active spec/README.md append-only overlaps and the stale trackers on the branch, by design). No generator output can change (no TSIR, Lean, digest, census or source input changed). Affected vitest: `npx vitest run features/ts_lean_drt.steps.test.ts` → 4 passed (7.9 s with the oracle built); `npx vitest run tests/vitest-projects.test.ts tests/check-plan.test.ts` → 196 passed (gherkin step files are their own project, exempt from rule (d): no SPAWNING_TESTS entry needed). The feature files are not in `typecheck:packages`: `tsc -p` over `features/ts_lean_drt.steps.test.ts` with `tsconfig.base.json` reports one error only, pre-existing and in an unchanged file (`features/step-definitions/SharedWorld.ts(19,36)`: `Accounts`), none in the new files.
- Pre-review gate: no `packages/<pkg>/` file changed (no package suite due). Check-steps whose input the diff changes: `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint` → ok; `--step 11-dod-table` → ok. None of 71–76 (no refusal code, TSIR, translator or Lean input changed).
- Implementer mutations (each source mutation reverted with `git checkout`; runner `npx vitest run features/ts_lean_drt.steps.test.ts -t <scenario>`):
  - M1 `finalizeReport` verdict always `"pass"` (run.ts) → BDD-S65 fails.
  - M2 outside drift threshold `now > before + 1000000` (run.ts `outsideDrift`) → BDD-S64 fails.
  - M8 `!OUTSIDE_PIN_EXEMPT.has(reason)` inverted → BDD-S64 fails.
  - M3 no-agreement warning off (`if (false)`) → first SURVIVED (the step accepted any warning naming the declaration, and the ratio warning names it too); the step now requires the `<key>: no case agreed` warning → BDD-S64 fails.
  - M10 ratio warning off (`outOfModelRatio > 2`) → SURVIVED, so S64 gained the step "warns that 100 % of the declaration's cases are outside the model" → BDD-S64 fails.
  - M4 `blindSpots: []` → BDD-S62 fails.
  - M9 a timing field in the written `pr.json` (commands/drt.ts) → BDD-S62 fails (byte-identical).
  - M5 replay command without `--cases` → BDD-S63 fails.
  - M6 an unequal `ok/ok` value no longer a divergence (compare.ts line 432) → BDD-S63 fails.
  - M7 a garbled oracle line classified `agree` (compare.ts) → BDD-S65 fails.
  - Spec gates: the EL-BEH-006 registry entry removed → check-registries exit 1; CCR-EL-269 → CCR-EL-299 in the four non-README docs → check-ccr exit 1.
- Deviations (for the reviewer):
  1. Touches amended (PROTOCOL §6.3), in commit 32240c53: `features/ts_lean_drt.feature`, `features/ts_lean_drt.steps.test.ts`, `features/step-definitions/DrtSteps.ts`, `features/README.md`. Reason: the Goal and Deliverables require "@REQ-EL scenarios where user-visible", and the DRT gate is user-visible through `ts-lean drt`. §3.4 check before the amendment: no claimed/in-progress/review task touches any `features/` path (active: T-P0-69, T-P0-70, T-P2-63, T-P2-36, T-P6-27, T-P6-28, T-TRK-40); same precedent as T-P3-09 and T-P2-17. New REQ-EL-014 (no existing REQ covers `ts-lean drt`); no fixture, Lean or vitest-config change.
  2. Filed T-P4-15 (plan commit bc0adfaa on main, under the lock, trap-released; `--check-trackers` → exit 0) and added it to T-P4-EXIT's `depends_on`: ADR-EL-014 says "heap-graph generators include shared references" and "function-typed inputs use tabulated finite functions"; neither holds today (`heapShapedFor` has no caller outside `packages/drt/test/arbitrary.test.ts`; a function type has no `tsl-value/0` form, `FORM_REFUSALS.fn`, so such a declaration is not run; no corpus declaration has one). BEH-EL-021 states the gap and names T-P4-15 rather than claiming it. The EXIT edge is my judgement (PROTOCOL §13: an ADR is accepted only when the code obeys it); the reviewer may judge otherwise.
  3. The branch was rebased onto main after the filing (so the T-P4-15 link resolves on the branch); the `spec/README.md` Change History conflict with T-TRK-40's CCR-EL-264 entry was resolved by keeping both, mine on top, revision 1.267.
  4. The `.plan` task file's static header line still reads `todo` (like the other `.plan` tasks; the front matter is the source of truth).
- Tree: 23e1573d before this handoff commit; base bc0adfaa (main, the filing commit).
- Regenerated artifacts: none touched.
- Load: `cat /proc/loadavg` → 43.43 36.35 39.00 at the last scenario run (the BDD runner is unaffected: 4 passed).
- Open: none. Next: T-P4-15 (then T-P4-EXIT can flip ADR-EL-014).

### 2026-12-01T10:45Z · wf19-rev-T-P4-09 · review → done
- Verdict: approved (solo, §9 step 5; the wave-19 prompt does not name the merge train, §9.1 Transition).
- §9.1 diff review: `git diff --stat main...HEAD` → 10 files, all inside `touches` (the §6.3 amendment 32240c53 adds the four `features/` paths: justified, the Goal asks for @REQ-EL scenarios where user-visible, and no active task touches `features/`); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Spec claims spot-checked against the code: `RETRY_FACTOR = 6` (run.ts), `OUTSIDE_PIN_EXEMPT` = crash/div?/node-stack, ratio warning `> 0.5`, `heapShapedFor` called only from `packages/drt/test/arbitrary.test.ts`, `FORM_REFUSALS.fn` in value.ts, replay string format (run.ts:928), pin refusals exit 2 (commands/drt.ts). The anchors of EL-BEH-006 (three INV slugs, `merge-gate`) resolve against the headings. Deviation 2 (T-P4-15 filed in bc0adfaa, T-P4-EXIT waits on it): agreed; ADR-EL-014 line 15 states both generator promises, and §13 accepts an ADR only when the code obeys it. Deviations 3–5: no effect on the review.
- Acceptance re-run (clean branch b6599f85): `check-registries`, `check-links`, `check-ccr`, `check-contracts`, `check-doc-examples`, `check-dod-table` → exit 0 each; `node scripts/check-harness.mjs` → exit 0; `grep -n "ADR-EL-014" spec/traceability.md` → §3 row naming INV-EL-018..020; BEH-EL-021..024 cite ADR-EL-014. `npx vitest run features/ts_lean_drt.steps.test.ts` → 4 passed (8.6 s).
- Reviewer mutations (independent; each reverted; runner the feature file): P1 compare.ts lean `fail` → `agree` → killed (1 failed); P2 run.ts confirmation `!sameKind(again)` inverted → killed; P3 replay `--seed ${seed + 1}` → killed; P4 shrinking skipped (`if (true)` at run.ts:974) → killed; P5 pin `now > before` → `now < before` → killed; P6 test proxy plus-one → plus-zero → killed (S63); P7 test proxy never matches the target → killed (3 failed); P8 totals.agree counts outOfModel → killed; P9 report modules empty → killed (2 failed); P10 ratio warning threshold `> 1` → killed. Survivors: none.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (582 valid, 7 warnings: active overlaps and stale trackers on the branch, by design); `npx vitest run tests/vitest-projects.test.ts` → 7 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint 11-dod-table` → both ok. No package touched (no package suite due); no regenerated artifact listed (R4: nothing to regenerate).
- Full gate (§9 step 5, once, on b6599f85 = main bc0adfaa + branch, detached, started at load 24.15): `pnpm check` → exit 1: vitest 5 failed / 12419 passed; every check-step ok (71-census-freshness, 72–80, 80-drt-pr, 80-lake-oracle, 81, 88, 90 …). Failures: the 3 KNOWN-FAILURE `evaluate-decision.differential` tests (baseline) and 2 unexpected, both timing under load: `packages/cli/test/drt-gate.test.ts > … a request that never answers is div? …` (verdict fail) and `packages/front/test/scale-sweep.test.ts > … 10,000 interfaces … within 20 s` (21609 ms). Re-run alone once (§11.10): drt-gate `-t "a request that never answers is div"` → 1 passed at load 41.83; scale-sweep `-t "10,000 interfaces, each with an object literal"` → 1 passed at load 41.68. The diff touches no package code. baseline-only: no (baseline + 2 load flakes, each passing alone).
- Main moved after the full run (bc0adfaa → 15da21b0: T-P6-28 merged, touching `packages/front/src/mono.ts`, front/cli tests, `vitest.config.ts`, census reports; plus plan claims). Not this task's packages; rebased and re-ran what those commits can affect (§9 step 3): `pnpm typecheck:packages` → exit 0; `npx vitest run features/ts_lean_drt.steps.test.ts tests/vitest-projects.test.ts` + the 6 front/cli test files those commits changed → 8 files, 61 passed; `run-check.mjs --step 72-tsir-goldens 74-corpus-lean` → ok; `--step 80-drt-pr` → ok; spec gates (registries, links, ccr) → exit 0; `node scripts/check-plan.mjs` → exit 0 (584 valid).
