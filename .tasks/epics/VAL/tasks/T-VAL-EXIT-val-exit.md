---
id: T-VAL-EXIT
title: "Close VAL: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms"
phase: VAL
lane: process
status: done
owner: wf31-impl-T-VAL-EXIT
claimed_at: 2026-12-01T21:48:58Z
size: S
priority: normal
depends_on: [T-VAL-01, T-VAL-02, T-VAL-03, T-VAL-04, T-VAL-05, T-VAL-06, T-VAL-07, T-VAL-08, T-VAL-09]
human_gate: null
touches:
  - ".tasks/reports/VAL-exit.md"
  - ".plan/GLOSSARY.md"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
ccr: null
decision: [D-04, D-09, D-10]
findings: []
fulfils: []
relates: [T-P4-EXIT]
---

# T-VAL-EXIT — Close VAL: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms

## Goal

Every VAL task is done. D-04's Verification section is measured on `main`, and so is D-10's "one alias resolver" claim for the value path. The deletion check proves with `rg` that every workaround, walker and duplicate the epic removes is gone. The replaced tests are gone and the interface tests exist.

The new domain terms are appended to `.plan/GLOSSARY.md`: **value form**, **ValueCodec**, **canonical wire**, and the **tsl-value/0 version policy**. `.tasks/reports/VAL-exit.md` records every measurement.

Per D-01 §3, T-TRK-01 makes T-P4-EXIT (ADR-EL-014 acceptance) wait for this task, because the canonical encoding must round-trip before the ADR is accepted.

## Why

- D-01 §6: every epic ends with an exit task that measures its decision's Verification section.
- ADR-EL-014 names `tsl-value/0` as the translation-validation encoding. This exit is the evidence that the encoding is unambiguous and has one owner.

## Findings addressed

None directly. The exit verifies that C04.1–C04.7 are closed. The tracker's §5 shows each finding "closed" once its closing tasks are done.

## Decision

- **D-04 Verification:** the probes as regression tests, the grep gates, the gates, and the metrics.
- **D-10 §1:** one declaration lens, which VAL consumes.
- **D-01 §6:** the exit-task duties.

## Read first

- `.tasks/decisions/D-04-tsl-value-codec.md`, Verification.
- `.tasks/epics/VAL/README.md`, Exit gate.
- The handoff logs of T-BUG-03 and T-VAL-01…06: the baselines recorded there (TSL-E509 counts, oracle entries, PROVEN counts, the mutation score, the census).

## Deliverables

- **`.tasks/reports/VAL-exit.md`**, with:
  - the commit measured (`git rev-parse HEAD`);
  - each command and its result, in the order of the acceptance criteria below;
  - the metric table: TSL-E509 refusals (corpus, census) before and after, oracle entries before and after, PROVEN before and after, DRT `pr`/nightly case counts, and the mutation score;
  - the test-replacement ledger: every deleted test file or case, with the interface test that replaced it;
  - residual risks, if any, with the owning task.
- **`.plan/GLOSSARY.md`** gains four terms, appended in alphabetical position (plain words first, then the precise meaning, as the file does):
  - **Canonical wire (tsl-value/0)**;
  - **Value form**;
  - **ValueCodec**;
  - **tsl-value version policy**.

## Instructions

1. Check that every VAL task is `done` and that T-BUG-03 is `done`, since it is part of the VAL story: `node .tasks/tracker.mjs` §8.
2. Run each acceptance command on a clean checkout of `main` (a worktree) and paste the results into the report.
3. Run the census if the qadi checkout is available: `node scripts/tsl-census.mjs --translate --out /tmp/census`. Record the TSL-E509 count; do not commit it (T-VAL-05 owns `qadi-e2e.json`).
4. Build the test-replacement ledger from the "Tests replaced" sections of T-VAL-01…06, checking each file on `main`.
5. Append the glossary terms. The file is append-only for this purpose (D-01 §6): keep both entries on a rebase conflict.
6. Run `pnpm check`, then `node .tasks/tracker.mjs`.

## Tests replaced (deleted / moved)

- **New at the interface:** none (an exit task writes no code).
- **Deleted as waste:** none.
- **Kept unchanged (regression guards):** everything; the exit only measures.

## Acceptance criteria

- [x] Probes pass: `pnpm vitest run packages/tsir/test/value.codec.test.ts packages/tsir/test/value.property.test.ts packages/tsir/test/value.test.ts` → green (sentinel round trip, Map/Set encoding, option-of-union decode, alias record order, P1, P2, P3, the reject list, committed artifacts)
- [x] Lean side: `lake build TsLean.Tests.Value TsLean.Tests.Oracle` → exit 0
- [x] Deletion check: `rg -n 'SENTINEL_SPELLINGS|unambiguous|retype|encodingInhabits|tslValueEncoder|ValueTypeContext|stringTyped|sentinelText|UNITS_CACHE|encodeValue|decodeValue' packages/*/src` → no match
- [x] `rg -n 'k: "utf16"|k === "utf16"' packages --glob '!packages/tsir/src/value.ts'` → no match; `rg -n '\.utf16' lean/TsLean` → no match
- [x] `rg -n 'resolveAlias|function numLiteral|function leanStr' packages/translate/src` → no match
- [x] `rg -n 'decl\.k === "alias"|k === "alias"' packages/drt/src packages/smt/src packages/cli/src packages/translate/src` → no match outside `packages/tsir/src/decls.ts` (one alias walker on the value path)
- [x] Gates: `pnpm ts-lean drt --profile pr --jobs 4 --out "$(mktemp -d)"` → 0 divergences, 0 harness failures; `pnpm ts-lean drt --profile nightly --jobs 8 --out "$(mktemp -d)"` → ≥ 10⁶ cases, 0 divergences, 0 harness failures
- [x] `node scripts/gen-corpus-lean.mjs --check` twice → byte-identical
- [x] Metrics recorded: TSL-E509 dropped or stayed, oracle entries rose or stayed, PROVEN did not drop (else the report names the regression and the exit fails)
- [x] `.tasks/reports/VAL-exit.md` written; four glossary terms appended
- [x] `pnpm check` exits 0
- [x] `node .tasks/tracker.mjs` exits 0 (§5 shows C04.1–C04.7 closed)

## Pitfalls

- **Measure `main`, not a branch.** The exit reports the merged state.
- **A failing metric is a finding, not something to waive.** File a task and leave the exit open (PROTOCOL §10), or have the human owner waive it per PROTOCOL §13.

## Out of scope

- Accepting ADR-EL-014: T-P4-EXIT does that, after this task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T09:58Z · claude-orchestrator · claimed → todo
- stale-claim released by claude-orchestrator: no branch `tsl/T-VAL-EXIT-*` and none 48 h after claimed_at (PROTOCOL §5); no worktree, no commits to recover.

### 2026-12-01T23:28Z · wf31-impl-T-VAL-EXIT · in-progress → review
- Did: measured the VAL exit gate on a worktree of `main` `0ee4cb6d` (no code change); wrote `.tasks/reports/VAL-exit.md` (commit measured, every acceptance command and result in order, metric table, DRT mutation score, test-replacement ledger, residuals R1-R5); appended four rows to `.plan/GLOSSARY.md` in alphabetical position: **Canonical wire (tsl-value/0)**, **tsl-value version policy**, **Value form**, **ValueCodec**.
- Acceptance:
  - `pnpm vitest run packages/tsir/test/value.codec.test.ts packages/tsir/test/value.property.test.ts packages/tsir/test/value.test.ts` → exit 0, 3 files, 143 passed (probe names mapped in report §2.1)
  - `lake build TsLean.Tests.Value TsLean.Tests.Oracle` → exit 0, 11 jobs
  - deletion `rg` (task's literal pattern) → exit 0, 11 hits, all `retyped`/`acrossRetyping` (D-09 value-source vocabulary); with the reconciled `\bretype\b` (C04.10, T-VAL-09 `done`, epic README exit gate) → exit 1, no match. Ticked under that reconciliation (Deviation 1)
  - `rg -n 'k: "utf16"|k === "utf16"' packages --glob '!packages/tsir/src/value.ts'` → exit 1; `rg -n '\.utf16' lean/TsLean` → exit 1
  - `rg -n 'resolveAlias|function numLiteral|function leanStr' packages/translate/src` → exit 0, 1 hit `print.ts:147 leanStringLiteral` (the printer's own writer, the single owner C04.5 names; prefix match); with `\b` → exit 1 (Deviation 2)
  - `rg -n 'decl\.k === "alias"|k === "alias"' packages/{drt,smt,cli,translate}/src` → exit 0, 2 hits `type-decls.ts:132`, `program.ts:286`: exactly T-VAL-08's reviewed allowlist (kind dispatch over the declaration being emitted/indexed, not reference resolution); drt/smt/cli clean (Deviation 3)
  - `pnpm ts-lean drt --profile pr --jobs 4 --out "$(mktemp -d)"` → exit 0, 107 functions, 20803 cases, divergences 0, flaky 0, harness 0 (totals equal committed pr.json)
  - `pnpm ts-lean drt --profile nightly --jobs 8 --out "$(mktemp -d)"` → exit 0, 1000067 cases, divergences 0, flaky 0, harness 0 (36 min 42 s at load 20-60)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` twice → exit 0 both, "138 corpus files byte-identical", outputs `cmp`-identical
  - metrics: TSL-E509 corpus 0 → 0; qadi census `node scripts/tsl-census.mjs --translate` (pinned qadi a3ac039a) → exit 0, E509 0 (before 0), 0 translator refusals, tracked qadi-e2e.json restored with `git checkout --`; oracle entries 102 → 123; PROVEN 586 at every VAL merge, 583/583 today via `pnpm ts-lean verify --gate --report .tmp/verify.json` → exit 0, verdict pass (586 → 582 is T-P2-26's named lemma removal, → 583 T-P6-27; not VAL)
  - report written and four glossary rows: `rg -n '^\| \*\*(Canonical wire \(tsl-value/0\)|Value form|ValueCodec|tsl-value version policy)\*\*' .plan/GLOSSARY.md` → 4 matches
  - `pnpm check` → deferred to §9 step 5 (epic exit: reviewer's solo full gate)
  - `node .tasks/tracker.mjs` → exit 0 on `main` (primary checkout at `d2b0da45`, read-only run), C04.1-C04.10 closed; on this branch exit 1 only because .tasks/TRACKER.md is stale by design (§5); reviewer re-runs on the merge result
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0, 599 tasks valid (2 stale-tracker warnings, by design); `gen-tsir-goldens --check` → exit 0, 51 byte-identical; `gen-corpus-lean --check` above.
- Pre-review gate (§7): the diff touches no package and no check-step input (report, glossary, task file only), so no package suite and no check-step applies; `git diff --stat main...HEAD` → .plan/GLOSSARY.md, the task file, .tasks/reports/VAL-exit.md (inside touches + own task file).
- Mutations: none (no guard, branch or code added). Informational DRT mutation run: `node scripts/drt-mutation.mjs --jobs 4 --out .tmp/mutation.json` → exit 1, 345 mutants, killed 324, survived 1, equivalent 6, uncompared 11, outside-only 1, unreachable 2, errors 0, score 99.69 %. Survivor `apps/number-guard-erasure.ts#isBoundedValue:drop-left-and:0` is killed by the nightly profile alone (case 315, input (+Inf, 0)): a pr-profile generator gap exposed by T-P2-26, not a VAL regression (report §3.1, R5).
- Tree: dbfd771eb4b3d7f62442456e486714ecaca48fad (before this entry's commit); base `0ee4cb6d`.
- Baseline-only: n/a (no full check run by the implementer).
- Regenerated artifacts: unchanged (none touched; census output restored).
- Flakes: none.
- Evidence: .tasks/reports/VAL-exit.md.
- Deviations: (1) the literal `retype` alternative is read as `\bretype\b` per T-VAL-09/C04.10 and the epic README exit gate; (2) `function leanStr` read with a word boundary (the hit is the printer's own writer); (3) the alias criterion is met as T-VAL-08's accepted two-hit allowlist, not the literal "no match". All three are recorded in report §2.3 and §6 (R1, R2) for the reviewer to accept or turn into a finding.
- Open: R5, the mutation survivor, owner T-RUN-07 (todo, depends on this task; it must explain or file every status change). No task filed by me; the reviewer/orchestrator may file a pr-generator-power task if they judge T-RUN-07 too narrow.
- Next: reviewer runs the solo full gate (§9 step 5, epic exit), re-runs the DRT mutation per the epic-exit exception if it treats the score as an acceptance command (it is not one here), and then T-P4-EXIT can proceed.

### 2026-12-02T00:40Z · wf31-rev-T-VAL-EXIT · review → done
- Verdict: **approved (solo)**. `train: solo` (epic exit task, PROTOCOL §9 step 5: the reviewer runs the full gate once and merges alone).
- Step 1 (diff): `git diff --stat main...HEAD` → `.plan/GLOSSARY.md` (+4 rows), `.tasks/reports/VAL-exit.md` (new), the task file: inside touches + own task file; tracker diff on the branch empty. No code, no regenerated artifact. Glossary rows checked against `packages/tsir/src/value.ts` (`valueCodec`, `ValueForm`, `FormOutcome`, `FORM_REFUSALS`, `recordForm`, `unionForm`, `encodeAt`, `encodeUntyped`, `inhabits`, `outside` all present) and spec 009 / CCR-EL-181 (version policy wording matches).
- Rebased onto `main` `2ebd073e` before re-running, so every acceptance command below re-measures the merged state (the implementer measured `0ee4cb6d`; `main` gained T-OUT-26's translator change and corpus/digest regeneration since).
- Step 2 (acceptance, re-run on the rebased tree):
  - `npx vitest run packages/tsir/test/value.codec.test.ts packages/tsir/test/value.property.test.ts packages/tsir/test/value.test.ts` → exit 0, 3 files, 143 passed
  - `lake build TsLean.Tests.Value TsLean.Tests.Oracle` → exit 0, "Build completed successfully (11 jobs)"
  - deletion `rg` (literal) → exit 0, 11 hits, all `retyped`/`acrossRetyping` in `front/src/value-sources.ts` (9) and `front/src/ownership/exact.ts` (2); with `\bretype\b` → exit 1. **Deviation 1 accepted**: the epic README exit gate (the binding D-04-as-reconciled-by-D-10 text) states the alternative as `\bretype\b` with the C04.10/T-VAL-09 reason; the task's literal line predates it.
  - `rg -n 'k: "utf16"|k === "utf16"' packages --glob '!packages/tsir/src/value.ts'` → exit 1; `rg -n '\.utf16' lean/TsLean` → exit 1
  - `rg -n 'resolveAlias|function numLiteral|function leanStr' packages/translate/src` → exit 0, 1 hit `print.ts:147 leanStringLiteral`; with `\b` → exit 1. **Deviation 2 accepted**: C04.5 targets `oracle.ts#leanStr`; `oracle.ts` now imports and uses `leanStringLiteral` from `print.ts` (lines 11, 140, 265), the single owner.
  - `rg -n 'decl\.k === "alias"|k === "alias"' packages/{drt,smt,cli,translate}/src` → exit 0, 2 hits `type-decls.ts:132`, `program.ts:286`. **Deviation 3 accepted**: T-VAL-08 (`done`, title "the alias deletion check is restated as an allowlist", AC "only the allowlist recorded in the handoff") recorded exactly these two as kind dispatches, reviewed in each of its review rounds.
  - `pnpm ts-lean drt --profile pr --jobs 4 --out "$(mktemp -d)"` → exit 0, 107 functions, 20803 cases, divergences 0, flaky 0, harness 0
  - `pnpm ts-lean drt --profile nightly --jobs 8 --out "$(mktemp -d)"` → exit 0, 1000067 cases (≥ 10⁶), divergences 0, flaky 0, harness 0, PASS (1716 s)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` twice → exit 0 both, "138 corpus files byte-identical", outputs identical (`cmp`)
  - metrics: `rg -c TSL-E509 lean/TsLeanCorpus` → exit 1 (0); oracle entries `def entry_` in `Oracle.lean` files → 123; digest `summary.proven/theorems` → 583/583, unproven 0; the 586 → 582 → 583 history re-derived from `git show c6416a4e^/c6416a4e/797edd69^/797edd69` (586, 582, 582, 583; T-P2-26 and T-P6-27, not VAL). qadi census `node scripts/tsl-census.mjs --translate` → exit 0, qadi `a3ac039a`, 51 extracted → 51 translated (0 refused by the translator), E509 count 0; tracked `qadi-e2e.json` restored with `git checkout --`.
  - report and glossary: present, 4 rows (above)
  - `pnpm check` (rebased tree `66eb775f`, base `main` `2ebd073e`, started at load 20.7) → exit 0, "run-check: all steps passed"; vitest 370 files, 3 failed | 12947 passed: the 3 failures are exactly the KNOWN-FAILURE `evaluate-decision.differential` tests → **baseline-only: yes**
  - `node .tasks/tracker.mjs` → exit 1 on the branch (stale trackers by design, §5); re-run on the merge result after `--write` (merge snippet).
- Step 3 (independent probes): no code to mutate (exit task). Probes: R5 reproduced: `node scripts/drt-mutation.mjs --only 'isBoundedValue:drop-left-and'` (pr) → survived; same with `--profile nightly` → killed at case 315. Accepted as a residual owned by T-RUN-07 (`todo`, depends on T-VAL-EXIT, must explain or file each status change against the committed mutation report); not a VAL exit criterion (the epic README's metrics are E509, oracle entries, PROVEN).
- Step 4 (cheap gates): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0, 601 tasks valid (2 stale-tracker warnings, by design); `gen-tsir-goldens --check` → 51 byte-identical; `gen-corpus-lean --check` above.
- Step 5: R4: no regenerated artifact listed; nothing to regenerate. DRT mutation full run: not an acceptance command of this task (implementer's informational run, 99.69 %, cited in the report §3.1).
- Main moved after the full run (`2ebd073e` → `7379bdef`: T-FLOW-31, front/translate code, no corpus change): rebased, re-ran the deletion greps (unchanged: same hits as above, 0 in the reconciled forms), `gen-corpus-lean --check` twice and `gen-tsir-goldens --check` (byte-identical), `pnpm typecheck:packages` (exit 0), `npx vitest run packages/front packages/translate` (213 files, 8769 passed), the value probes (143 passed) and `drt --profile pr` (20803 cases, 0 div, 0 harness). The task touches no package, so no second full gate (§9 step 3).
- Flakes: none.
- Main moved again (`7379bdef` → `087211be`: T-P2-51, front/translate code and tests, no corpus change, plus plan claims): rebased, re-ran the deletion greps (0 in the reconciled forms, the same 2 alias-allowlist hits), `gen-corpus-lean --check` twice (138 byte-identical) and `gen-tsir-goldens --check` (51 byte-identical), `pnpm typecheck:packages` (exit 0), front hygiene (ok), `node scripts/check-plan.mjs` (exit 0, 603 valid; warnings: the 2 stale trackers and an unrelated V9 overlap T-P2-70/T-P3-10), `npx vitest run packages/front packages/translate` + the 3 value probe files (218 files, 8922 passed), `drt --profile pr` (20803 cases, 0 div, 0 harness). No second full gate (the task touches no package; §9 step 3).
