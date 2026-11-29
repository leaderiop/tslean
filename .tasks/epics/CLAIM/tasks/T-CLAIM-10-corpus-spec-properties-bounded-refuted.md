---
id: T-CLAIM-10
title: "Add a corpus module with real //@ requires/ensures (one BOUNDED, one REFUTED by a real counterexample) so the combined report, analyze, DRT and gate 90 exercise both end to end"
phase: CLAIM
lane: evidence
status: done
owner: wf3-impl-T-CLAIM-10
claimed_at: 2026-11-29T11:14:40Z
size: M
priority: critical-path
depends_on: [T-CLAIM-07, T-CLAIM-08, T-CLAIM-09, T-RUN-05, T-RUN-06, T-RUN-09, T-SRC-04, T-CHK-14, T-TRK-34, T-RUN-13]
human_gate: null
touches:
  - "fixtures/apps/spec-claims.ts"
  - "fixtures/README.md"
  - "packages/cli/test/report.test.ts"
  - "packages/cli/test/verify.test.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "lean/TsLeanCorpus.lean"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/drt/pr.json"
  - ".reports/tsl/drt/nightly.json"
  - ".reports/tsl/census/qadi.json"
  - "scripts/check-report-claims.mjs"
  - "scripts/run-check.mjs"
  - "packages/translate/test/sourcemap.test.ts"
  - "packages/cli/test/analyze-lean-replay.test.ts"
  - "spec/components/013-tsl-report.md"
  - "spec/README.md"
kpis: [TSL-S8]
adrs: [ADR-EL-015]
evidence: []
ccr: CCR-EL-240
decision: [D-08, D-11]
findings: [C08.13]
fulfils: []
relates: [T-CLAIM-EXIT, T-CLAIM-03, T-CLAIM-05, T-BLT-22]
---

# T-CLAIM-10 — Add a corpus module with real //@ requires/ensures (one BOUNDED, one REFUTED by a real counterexample) so the combined report, analyze, DRT and gate 90 exercise both end to end

> **Filed 2026-10-06** from the CLAIM exit report (`.tasks/reports/CLAIM-exit.md`, residual R6, branch `tsl/T-CLAIM-EXIT-claim-exit`). T-CLAIM-EXIT was in review when this was filed, so it was not amended: the CLAIM epic closes only when this task is `done` (see the epic README, "Known limits").

## Goal
The corpus has a small module (`fixtures/apps/spec-claims.ts`) with `//@ requires`/`//@ ensures` specs: one function whose ensures is provable within bounds (headline BOUNDED(N)) and one whose ensures is refutable by a real counterexample that the TS replay confirms and the Lean replay agrees with (headline REFUTED). `ts-lean report` on the corpus then shows `summary.BOUNDED >= 1` and `summary.REFUTED >= 1`, analyze and DRT run them, and step 90 passes with a REFUTED present.

## Why
The epic's headline claim (BOUNDED and REFUTED, TSL-S8) is exercised only by hand-built `claims-world` tests; the corpus report has BOUNDED 0, REFUTED 0 and 96 unknown (CLAIM exit R6, sections 6 and 8). A real REFUTED must not fail the gate by itself: this task decides how an intended, documented counterexample is represented so `verdict` stays `pass` (a refuted spec is a claim about the program, not a tool failure), or records in the handoff and 013 section 7 what the verdict is and why.

## Findings addressed
- C08.13: closed in full by this task.

## Decision
- D-08: D-08 (line 160): REFUTED needs `replay.confirmed` (TS and Lean agree); an unconfirmed counterexample is never a claim. The new module changes the corpus, so goldens, Lean corpus and digest regenerate in D-11 order.
- D-11: regenerated artifacts, in order: `node scripts/gen-tsir-goldens.mjs`, then `node scripts/gen-corpus-lean.mjs`, then the digest generator, then `gen-loop-examples.mjs`, `gen-lean-grids.mjs`, `gen-lean-tokens.mjs` (check form), and DRT `pr` then `nightly` LAST because the reports move. Expected digest changes: the new module's declarations in the corpus and TSIR and, in the claims part, `steps`, `summary` (BOUNDED +k, REFUTED +1, unknown -k, TESTED/untested for the new functions), `register` and `theorems` for the new declarations; every changed field is justified in the handoff and nothing else may move. Regenerate on top of T-SRC-04, T-BLT-22 and T-RUN-05 (they also move goldens, the digest or analyze; T-P5-03b is reached through T-BLT-22).

## Read first
- `fixtures/README.md`; `fixtures/apps/*.ts` for style; `packages/front/src/specs.ts` and `packages/front/test/specs.test.ts` (the `//@` grammar); `packages/cli/test/analyze-lean-replay.test.ts` and its fixture `src/m.ts` (a real Lean-oracle replay).
- `.tasks/reports/CLAIM-exit.md` sections 5, 6, 8; `scripts/check-report-claims.mjs`; D-11.

## Deliverables
- `fixtures/apps/spec-claims.ts` (new, small, inside the supported TS subset, no refusals): a function whose ensures is provable within bounds and one whose ensures is false for a concrete input the solver finds.
- `fixtures/README.md`: one line for the module.
- `packages/cli/test/report.test.ts` (the existing spawning file; if a new file is needed it goes in SPAWNING_TESTS of `vitest.config.ts` and needs an ordering edge on T-PIPE-07, V8): runs the pipeline on the module and asserts BOUNDED for one function, REFUTED with `replay.confirmed` true (TS and Lean agreeing) for the other, `summary.BOUNDED >= 1`, `summary.REFUTED >= 1`, gate exit 0.
- Regenerated artifacts as in D-11 above, never hand-edited.

## Instructions
1. Write the module; run `ts-lean analyze` on it and read the verdicts (BOUNDED needs the bound N; REFUTED needs the counterexample confirmed on real TS and on the Lean oracle).
2. Decide the gate semantics for an intentional REFUTED and keep a forged REFUTED without a replay record at exit 1.
3. Regenerate in D-11 order; run `ts-lean report` and `node scripts/check-report-claims.mjs` (no argument); if the census changes, `cmp` `.reports/tsl/census/qadi.json` against a clean main worktree and report what is written under ../qadi (known T-TRK-16).
4. Justify every digest claims-part change in the handoff.

## Tests replaced (deleted / moved)
- **New at the interface:** the BOUNDED/REFUTED end-to-end cases and corpus summary assertions in `report.test.ts`.
- **Deleted (waste once the interface tests exist):** none.
- **Kept unchanged (regression guards):** every existing `claims.test.ts` and `report.test.ts` case, the 16 default-stack child tests, `scripts/check-report-claims.mjs` on the corpus.

## Acceptance criteria
- [x] `jq -c '.summary'` of the corpus `claims.json` shows BOUNDED >= 1 and REFUTED >= 1; `node scripts/check-report-claims.mjs` exits 0, and a forged copy with the REFUTED replay record removed exits 1.
- [x] `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples`, `gen-lean-grids`, `gen-lean-tokens` with `--check` exit 0; the digest was regenerated by its generator and every claims-part change is justified.
- [x] DRT `pr` then `nightly` run last and their reports are committed if they moved.
- [x] Mutation test: each new test is killed by the mutation it names (report killed/survivors).
- [x] Gate: run the full `pnpm check` (regenerated artifacts and the step-90 gate); when the full `pnpm check` runs, expect exactly the 3 KNOWN-FAILURE lines of the evaluate-decision differential.
- [x] `node scripts/check-plan.mjs` exits 0.

## Pitfalls
- A counterexample the Lean replay disagrees with is `unconfirmed` and not a claim: the fixture needs a real, agreeing counterexample; never weaken the replay.
- The new module must stay inside the extractor's supported subset or every pipeline step refuses it.
- It interacts with T-BLT-22 (fixtures README, goldens), T-RUN-05 (analyze/smt encoding), T-SRC-04 (goldens, digest): regenerate after they merge.

## Out of scope
- Linking user theorems to `//@ ensures` (D-08 Open risks). Demo properties on the generality libraries: T-P6-03a/b/c.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T09:58Z · claude-orchestrator · claimed → todo
- stale-claim released by claude-orchestrator: no branch `tsl/T-CLAIM-10-*` and none 48 h after claimed_at (PROTOCOL §5); no worktree, no commits to recover.

### 2026-11-29T13:20Z · wf2-impl-T-CLAIM-10 · in-progress → blocked
- Did: `fixtures/apps/spec-claims.ts` (two boolean arrow constants with `//@ ensures`): `grantWhenAllowed` (true ensures → BOUNDED(3)) and `grantIgnoringRevocation` (ensures false on purpose → REFUTED by `{allowed: true, revoked: true}`, TS returns false vs expected true, `lean: agree`); provenance row in `fixtures/README.md`; regenerated in D-11 order (TSIR goldens → Lean corpus → digest → loop/grids/tokens `--check` → DRT pr → nightly last).
- **Gate semantics decision (Instruction 2, Why):** the combined report is unchanged and honest: a REFUTED spec keeps `verdict: fail` with reason `<id>: spec is REFUTED` and `ts-lean report` exits 1 (no tsl-claims/0 format change, D-08). The corpus mode of `scripts/check-report-claims.mjs` (step 90) judges with the new `checkCorpusClaims`: it accepts a `fail` whose every reason is `<id>: spec is REFUTED` for an id in `CORPUS_INTENDED_REFUTATIONS` (id → why), and only if each listed declaration is present, REFUTED and has a counterexample with `replay.confirmed` true and `replay.lean.k` = agree; a listed one gone / not REFUTED / not agreed by Lean fails (the exhibit cannot rot); any other REFUTED fails; the path mode never applies the list. A forged REFUTED without its replay record still fails `claimInvariants`. Recorded in EL-COMP-013 1.13 §7 + spec/README 1.241 (CCR-EL-240, reserved at claim). Rejected alternative: a verdict `pass` inside `ts-lean report` would need either a format field (D-08 forbids) or a corpus id list inside the generic tool (would mask another project's REFUTED with the same id).
- Scope amendments (§6.3; no in-flight/open-task overlap, checked against every non-done task's touches; check-plan V8 clean): `scripts/check-report-claims.mjs` + `spec/components/013-tsl-report.md` + `spec/README.md` (the gate decision above); `scripts/run-check.mjs` (SKIP entry: the full check hard-fails on an `apps/` module without a legacy `proof/Proof/*.lean`; §11.3 forbids adding one, and a proof pairing would prove a false ensures); `packages/translate/test/sourcemap.test.ts` (47→48 modules, 96→98 functions) and `packages/cli/test/analyze-lean-replay.test.ts` (two corpus tests assumed "the corpus has no REFUTED row": now the oracle is resolved exactly once, for the one counterexample, and every lake build still runs in the repository). Local deviation: the fixture uses arrow constants, not `function` declarations: a `function` golden carries `hoisted` (tsir/0.5) and breaks the form/rest migration tests, which assume the goldens carry none.
- **Blocked by T-RUN-13 (claimed/in-progress, owner wf2-impl-T-RUN-13, touches `packages/cli/test/verify.test.ts`).** The one remaining red test of the diff is `verify.test.ts` "ts-lean translate (T-P2-10) > --check on the committed corpus exits 0": its regex pins `translate: 47 modules`; with this module it prints `translate: 48 modules, 254 declarations translated, …`. §3.4/§11.1 forbid editing a file of an in-flight task, so `depends_on` gains T-RUN-13. **Unblocking condition:** T-RUN-13 `done`; then rebase onto main, change that regex to `48 modules`, add `packages/cli/test/verify.test.ts` to touches, re-run the D-11 generators (`--check`), DRT pr/nightly if they move, the full `pnpm check`, and set `review`.
- Acceptance:
  - corpus claims (verify --gate, analyze, drt pr, report into .tmp/corpus): `jq -c .summary` → `{"ASSUMED":2015,"BOUNDED":1,"PROVEN":1142,"REFUTED":1,"TESTED":84,"UNPROVEN":0,"stale":0,"unconfirmed":0,"unknown":96,"untested":20}`; verdictReasons = only `v:apps/spec-claims.ts#grantIgnoringRevocation: spec is REFUTED`; `checkCorpusClaims` → 0 violations
  - `node --experimental-strip-types scripts/check-report-claims.mjs` (no argument) → exit 0, `ok (329 declarations, 48 module hashes re-derived …, 1 intended refutation(s) REFUTED and confirmed: v:apps/spec-claims.ts#grantIgnoringRevocation)`; before the gate change it exited 1 (`verdict is "fail"… spec is REFUTED`); in the full check step 90-report-claims → ok
  - forged corpus copy with the REFUTED replay record removed: `checkCorpusClaims` → 4 violations (`declarations[319].spec.evidence[0][0].replay: not a replay outcome …`); `check-report-claims.mjs .tmp/corpus/forged.json` → exit 1
  - `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples`, `gen-lean-grids`, `gen-lean-tokens` `--check` → all exit 0 (49 goldens, 132 corpus files byte-identical)
  - digest regenerated by `pnpm ts-lean verify --gate --report … --digest …`; claims part vs main (`jq '{verdict, steps, summary, register, theorems}'`): only `summary.declarations` 327→329, `extracted`/`translated`/`built` 252→254 (the two new declarations); verdict, steps, register and theorems unchanged (no theorem is about the new module; its levels are spec levels, not theorems)
  - DRT `pr` (17003 cases, PASS) then `nightly` (1000028 cases, 88 functions, 0 divergences, PASS) run last; `pr.json`, `nightly.json` committed (`divergences.json` returns to `profile: nightly` after nightly: unchanged)
  - census: `.reports/tsl/census/qadi.json` not changed by the full check (worktree clean; "qadi census: deterministic")
  - `pnpm vitest run` sourcemap, form-migration, rest-migration, analyze-lean-replay, report test files → 5 files, 192 passed
  - mutations (each on the T-CLAIM-10 describe, restored after): M1 skip the both-replays check → 1 failed (the Lean-not-agreed test) KILLED; M2 drop the `rest.length > 0` guard → 2 failed KILLED; M6 path mode applies the corpus list → 1 failed KILLED; M4 refuted spec made true in the fixture → 6 failed KILLED; M5 BOUNDED fixture body broken (`: revoked`) → the pipeline beforeAll fails (drt on the mutated TSIR against the corpus oracle exits 1) KILLED. Survivors: none
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (518 tasks valid, 2 stale-tracker warnings, by design on a branch); `node spec/scripts/check-registries.mjs && check-links && check-ccr` → OK (237 registered, 237 cited); `node scripts/check-lean-axioms.mjs TsLeanCorpus` → clean
  - full `pnpm check` (worktree, final tree before this entry) → exit 1; failures: the 3 KNOWN-FAILURE evaluate-decision.differential (baseline), `packages/translate/test/oracle.test.ts` T-TRK-03 20 s window (known failing on main, being diagnosed elsewhere), `verify.test.ts` 47-modules regex (the blocker above), `oracle-build.test.ts` "stdout then stderr" (timing: passed alone on re-run, 20/20, loadavg 13.95 18.11 19.53). Step 90-report-claims ok. baseline-only: no (the verify.test.ts count, pending T-RUN-13)
  - `git diff --stat main...HEAD`: 20 files, all inside the amended touches; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty
- Open: verify.test.ts count after T-RUN-13 (above). Next: T-TRK-35 / T-CLAIM-EXIT can count on a corpus BOUNDED and REFUTED.

### 2026-11-29T15:40Z · wf3-impl-T-CLAIM-10 · blocked → in-progress
- Unblocked: T-RUN-13 is `done` on main (e3fe2a9e). Rebasing onto main, then the deferred `verify.test.ts` corpus-count change. Owner field moves to this session's id (same task, continued by the workflow's next implementer session).

### 2026-11-29T16:45Z · wf3-impl-T-CLAIM-10 · in-progress → review
- Did (reviewer finding "Unblock"): T-RUN-13 is `done`; rebased the branch onto main e3fe2a9e (76 new commits). One conflict, `spec/README.md` Document Control (append-only cell, §8): kept both entries in merge order, this task's CCR-EL-240 entry renumbered 1.241 → 1.243 on top of 1.242 (T-BLT-25) and 1.241 (T-RUN-10), Revision 1.243. Made the deferred change: `packages/cli/test/verify.test.ts` "ts-lean translate (T-P2-10) > --check on the committed corpus exits 0" pins `translate: 48 modules` (was 47); touches amended with that path (§6.3: the 48th module changes the printed count; no other open task in either root lists the file, `check-plan` V8 clean).
- D-11 after rebase, in order: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` → wrote 49, no diff; `gen-corpus-lean.mjs` → wrote 132, no diff; digest `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass, digest byte-identical (so no claims-part change at all vs the pre-rebase branch: `summary.declarations` 329, extracted/translated/built 254, 586 PROVEN, verdict/steps/register/theorems as justified in the previous entry); the tracked `.reports/tsl/verify/report.json` the command rewrites is outside touches and was restored with `git checkout --`. DRT `node --experimental-strip-types packages/cli/src/main.ts drt --profile pr` → exit 0, PASS 17003 cases; then `--profile nightly` → exit 0, PASS 1000028 cases; `.reports/tsl/drt/pr.json`, `nightly.json` byte-identical (nothing to commit).
- Acceptance / gates (final tree):
  - `pnpm vitest run packages/cli/test/verify.test.ts packages/cli/test/report.test.ts packages/translate/test/sourcemap.test.ts packages/cli/test/analyze-lean-replay.test.ts <form/rest migration tests>` → exit 0, 6 files, 225 passed
  - mutation: regex back to `47 modules` → `verify.test.ts -t 'on the committed corpus exits 0'` 1 failed (KILLED), restored
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 521 tasks valid (2 stale-tracker warnings, by design on a branch)
  - `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples`, `gen-lean-grids`, `gen-lean-tokens` `--check` → all exit 0
  - `node spec/scripts/check-registries.mjs && check-links.mjs && check-ccr.mjs` → OK (239 registered, 239 cited)
  - `node scripts/check-lean-axioms.mjs TsLeanCorpus` → clean
  - `node --experimental-strip-types scripts/check-report-claims.mjs` → `ok (329 declarations, 48 module hashes re-derived …, 1 intended refutation(s) REFUTED and confirmed: v:apps/spec-claims.ts#grantIgnoringRevocation)`
  - full `pnpm check` (worktree, this tree minus this entry) → exit 1; 89 of 90 steps ok (90-report-claims ok); vitest 10458 tests, 4 failed: the 3 KNOWN-FAILURE evaluate-decision.differential (baseline) and `packages/translate/test/oracle.test.ts` "no request that Node diverged on was answered by the oracle within the old 20 s window (T-TRK-03)" (known latent failure on main, fixed by T-TRK-36, not this task). The earlier verify.test.ts 47-modules failure and the oracle-build timing flake are gone. loadavg at the end 18.80 18.55 15.61. **baseline-only: yes** (the 3 known + the known T-TRK-03 oracle test, per the workflow's baseline statement)
  - `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; `git diff --stat main...HEAD` → 21 files, all inside the amended touches
- Open: none. Reviewer: re-run R4 after any further rebase.

### 2026-11-29T18:30Z · wf3-rev-T-CLAIM-10 · review → done
- Reviewer (different agent from wf3-impl-T-CLAIM-10); every command below re-run by me, the implementer's log not relied on.
- §9.1 diff: 21 files, all inside the amended touches; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Deliverables present (fixture, provenance row, report.test.ts end-to-end describe, regenerated artifacts). Deviations judged: (a) owner field wf2 → wf3: same task continued, recorded, accepted; (b) touches amended with `verify.test.ts` (the 48th module changes the printed count; no open task lists it; check-plan V8 clean) and earlier with check-report-claims.mjs / 013 / spec README / run-check.mjs / sourcemap / analyze-lean-replay tests, each reasoned: accepted; (c) the digest command rewrites `.reports/tsl/verify/report.json` (outside touches): reproduced, restored, not committed: accepted; (d) gate semantics: report verdict stays `fail`, only the corpus mode of step 90 excuses a listed, REFUTED, both-replay-confirmed declaration; this is the "or records in 013 §7 what the verdict is and why" branch of the Why section, documented in 013 1.13 §7 (CCR-EL-240): accepted; (e) arrow constants instead of `function` (tsir/0.5 hoisted would break the migration tests): accepted.
- §9.2 acceptance (branch, before and after rebase):
  - corpus pipeline into `.tmp/rv-corpus` (verify --gate 0, analyze 0, drt pr 0, report 1): `jq -c .summary` → `{"ASSUMED":2015,"BOUNDED":1,"PROVEN":1142,"REFUTED":1,"TESTED":84,"UNPROVEN":0,"stale":0,"unconfirmed":0,"unknown":96,"untested":20}`; verdictReasons = `["v:apps/spec-claims.ts#grantIgnoringRevocation: spec is REFUTED"]`
  - `node --experimental-strip-types scripts/check-report-claims.mjs` → exit 0, `ok (329 declarations, 48 module hashes …, 1 intended refutation(s) REFUTED and confirmed …)`
  - forged copy, replay records of the REFUTED removed: `check-report-claims.mjs .tmp/rv-corpus/forged.json` → exit 1; `checkCorpusClaims` → claimInvariants violation + "no counterexample confirmed …" + verdict lines
  - extra probes on `checkCorpusClaims`: replay.confirmed=false → re-judged unconfirmed, fails; evidence emptied → re-judged unknown, fails; an extra verdict reason → fails; verdict forged to pass → fails; fail with 0 reasons → fails; verdict "error" → fails
  - `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples`, `gen-lean-grids`, `gen-lean-tokens` `--check` → all exit 0 (49 goldens, 132 corpus files byte-identical)
  - `pnpm vitest run report.test.ts verify.test.ts sourcemap.test.ts analyze-lean-replay.test.ts` → exit 0, 4 files, 154 passed
  - `node scripts/check-plan.mjs` → exit 0 (521 tasks valid, 2 stale-tracker warnings, by design on a branch)
- §9.3 mutations (vitest `report.test.ts -t T-CLAIM-10`, each restored): MA drop the Lean `agree` requirement in `confirmedByBoth` → 1 failed KILLED; MD skip the not-REFUTED branch → 1 failed KILLED; ME corpus mode back to `checkClaims` → not covered by vitest, killed by `check-report-claims.mjs` (exit 1, i.e. check step 90); MC drop `doc.verdict !== "fail" || reasons.length === 0` → survives, EQUIVALENT (claimInvariants already reports a non-pass/fail verdict and a fail with no reasons, probe above). Real survivors: none.
- §9.4 cheap gates: `pnpm typecheck:packages` → 0; `check-front-hygiene` → ok; `check-registries && check-links && check-ccr` → OK (239 registered, 239 cited); `check-lean-axioms TsLeanCorpus` → clean.
- §9.5 rebased onto main 45e7b294 (one plan commit, no conflict). R4: `gen-tsir-goldens` → wrote 49, no diff; `gen-corpus-lean` → wrote 132, no diff; digest `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, byte-identical (report.json restored). Claims part vs main: only `summary.declarations` 327→329 and `extracted`/`translated`/`built` 252→254 (the two new declarations); verdict, steps, register, theorems unchanged: justified. DRT `drt --profile pr` → PASS 17003; then `--profile nightly` → PASS 1000028; pr.json, nightly.json, divergences.json byte-identical after both.
- Full `pnpm check` once on the rebased tree (worktree) → exit 1; vitest 10458 tests, 6 failed, every other step ok (90-report-claims ok): the 3 KNOWN-FAILURE evaluate-decision.differential; `oracle.test.ts` T-TRK-03 20 s window (known latent failure on main, T-TRK-36); `oracle-build.test.ts` 2 tests (fake lake's `--version` answered "" under load, the timeout path never reached; file not touched by this task) → re-run alone: 20/20 passed, loadavg 19.94 19.68 18.87 (§11.10). **baseline-only: no** — the only non-baseline failures are that load flake, which passed alone. Worktree clean after the check (census unchanged).
- Nit (non-blocking, not fixed: a fixture edit moves the goldens, digest and DRT reports): the doc comment of `fixtures/apps/spec-claims.ts` says "the claims verdict stays `pass`", but the decided semantics (013 §7) keep the combined-report verdict `fail` and excuse it only in step 90's corpus mode. Fix with the next task that regenerates the corpus.
- Approved; merged with `--ff-only` from the primary checkout under the lock.
