---
id: T-TRK-EXIT
title: "Close the programme: re-run the architecture review over the touched areas and prove every finding closed"
phase: TRK
lane: process
status: done
owner: wf137-impl-T-TRK-EXIT
claimed_at: 2026-12-22T22:14Z
size: M
priority: normal
depends_on: [T-TRK-01, T-TRK-02, T-TRK-03, T-TRK-04, T-TRK-05, T-TRK-06, T-TRK-07, T-TRK-08, T-TRK-09, T-TRK-10, T-TRK-11, T-TRK-12, T-TRK-13, T-TRK-14, T-TRK-15, T-TRK-16, T-TRK-17, T-BUG-EXIT, T-FLOW-EXIT, T-REF-EXIT, T-BLT-EXIT, T-VAL-EXIT, T-NAME-EXIT, T-RUN-EXIT, T-PIPE-EXIT, T-CLAIM-EXIT, T-CHK-EXIT, T-OUT-EXIT, T-SRC-EXIT, T-TRK-18, T-TRK-19, T-TRK-20, T-TRK-21, T-TRK-22, T-TRK-23, T-TRK-24, T-TRK-25, T-TRK-26, T-TRK-27, T-TRK-28, T-TRK-29, T-TRK-30, T-TRK-31, T-TRK-32, T-TRK-33, T-TRK-34, T-TRK-35, T-TRK-36, T-TRK-37, T-TRK-38, T-TRK-39, T-TRK-40, T-TRK-41, T-TRK-42, T-TRK-43, T-TRK-44, T-TRK-45, T-TRK-46, T-TRK-47, T-TRK-48, T-TRK-49, T-TRK-50, T-TRK-51, T-TRK-52, T-TRK-53, T-TRK-54, T-TRK-55, T-TRK-56, T-TRK-57, T-TRK-58]
human_gate: null
touches:
  - ".tasks/reports/FINAL.md"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01, D-10, D-11, D-12]
findings: []
fulfils: []
relates: []
---

# T-TRK-EXIT — Close the programme: re-run the architecture review over the touched areas and prove every finding closed

## Goal
Every epic exit is done, every finding in `.tasks/FINDINGS.md` is closed, and every `fulfils` target is done. The architecture-review walk is re-run over the touched areas, with any new friction recorded. `.tasks/reports/FINAL.md` holds the before/after metrics of each decision's Verification section.

## Why
D-01 §6 "Programme exit": T-TRK-EXIT closes the programme. It:
- re-runs the review walk over the touched areas;
- proves every atomic finding closed (V5);
- confirms every `fulfils` target done;
- writes `.tasks/reports/FINAL.md`.

V5 makes this task depend (transitively) on every finding-closing task. The walk checks the **code**, not only the statuses: a task can be `done` while its finding survives in a form the epic exit did not measure.

## Findings addressed
- None directly (EXIT task). It proves all 83 findings (T1–T2, B1–B4, C01.1 … C11.4, plus the D-10 appendices) closed.

## Decision
- **D-01 §6 and "Verification":** at T-TRK-EXIT, every finding's closing tasks are done and every `fulfils` target is done.
- **D-10 "Verification":** one TSIR bump (T-BLT-06), one alias resolver (`decls.ts`), one `ALLOWED_AXIOMS` (the toolchain module), one `smt-analyze` bump (T-RUN-03). Each is re-checked with `rg`.
- **The review method:** the original architecture review (2026-09-30). The report is `architecture-review-20260930-231838.html`; its walk questions are listed under Instructions.

## Read first
- `.tasks/FINDINGS.md`; `.tasks/TRACKER.md` §4 (fulfils ledger) and §5 (findings coverage).
- Every `.tasks/reports/<EPIC>-exit.md` (twelve epic exits: BUG, FLOW, REF, BLT, VAL, NAME, RUN, PIPE, CLAIM, CHK, OUT, SRC).
- The "Verification" section of each decision D-02 … D-10, the before-metrics each epic exit recorded, and `.tasks/decisions/D-01-plan-integration.md` §6.
- `.plan/GLOSSARY.md`, as extended by the epic exits.

## Deliverables
- **`.tasks/reports/FINAL.md`** with these sections:
  1. **Status.** The output of `node scripts/check-plan.mjs --check-trackers`: exit 0, and every `.tasks` task `done` or `dropped` (a dropped task needs its reason, and its findings closed by another task).
  2. **Findings.** One row per finding id: the closing tasks, their merge commits, and **a code-level proof**. The proof is an `rg` command with its empty or expected output, or the test file that pins it. Examples:
     - C01.1: `rg -n 'wideningFlows|structuralFlows|libraryFlows' packages/front/src` → none; `rg -n 'coerceTo\(' packages/translate/src` → only `convert.ts`.
     - C07.2: `rg -n '\.elan/bin/lake' packages scripts spec` → only the toolchain module.
     - C08.2: `rg -n 'ALLOWED_AXIOMS\s*[:=]' packages` → exactly one declaration.
  3. **`fulfils` ledger.** All eight `.plan` targets are `done` (T-P4-12, T-P3-12, T-P2-34, T-P2-57, T-P2-59, T-P2-58, T-P0-67, T-PS-07), and the `.plan` phase exits that waited on the epics (T-TRK-01's edges) are unblocked.
  4. **Decision verification.** For each of D-02 … D-10, one table row per Verification bullet, with the value at `87316129`, the value now, and pass or fail. D-10's four "one X" invariants are included.
  5. **Re-walk.** The architecture review walk, re-run over the areas the programme touched:
     - `packages/tsir/src/**`;
     - `packages/front/src/{ownership,lower}/**`, `tsapi.ts`, `types.ts`, `value-sources.ts`;
     - `packages/translate/src/**`;
     - `packages/drt/src/**`, `packages/smt/src/**`;
     - `packages/cli/src/**` (including `pipeline/`, the `lean/` leaf module, and `claims.ts`).

     For each deepened module: its interface today; the deletion test (would deleting it concentrate complexity?); its test surface (which tests cross its interface); and any leak across its seam. It uses the original review's vocabulary: module, interface, depth, seam, adapter, leverage, locality.
  6. **Residuals.**
     - (a) Friction that shows an existing finding is **not** fully closed. This blocks this task: file a new task in the owning epic citing the finding id (PROTOCOL §10), re-open the epic exit if needed, and set this task to `blocked`.
     - (b) Genuinely new candidates outside the 83 findings. List them as input to the next architecture review, in the review's card format: files, problem, solution, recommendation strength. They are not added to this programme's register.
  7. **Metrics.** Hot-file churn since `87316129` (`git log --oneline <range> -- <file> | wc -l` for the review's hot files), the test counts per package before and after, and the `pnpm check` wall time before and after.
- An updated architecture-review HTML: `$TMPDIR/architecture-review-<timestamp>.html`, with a before/after card for each of the 11 candidates. It is linked from FINAL.md §5, **not committed**; its path and date are recorded.

## Interface
None. This is a process task; its interface is the report.

## Instructions
1. **Precondition.** `node scripts/check-plan.mjs --check-trackers` → exit 0, and `.tasks/TRACKER.md` §5 shows every finding `closed` and §4 every target `done`.
2. On a clean `main`, write §1–§4 of FINAL.md by running every proof command. Copy the before-values from the epic exit reports; never re-estimate them.
3. **Re-walk.** Run the walk with the questions of the original review:
   - Where does understanding one concept still require bouncing between many modules?
   - Which modules are shallow (interface ≈ implementation)?
   - Where do pure helpers exist whose bugs hide in how they are called?
   - Which seams leak?
   - What is untested, or hard to test, through its interface?

   Apply the deletion test to each module the programme created: `flows.ts`, `decls.ts`, `builtins/`, `value.ts`'s `ValueCodec`, `program.ts`, `lean-names.ts`, `translation.ts`, the runner, `replay-target.ts`, `pipeline/`, the toolchain module, `claims.ts`, `tsapi.ts`, `value-sources.ts`.
4. **Classify each piece of friction** as residual (a) or (b). An (a) residual stops the task here, per §6(a).
5. Write §6–§7 and produce the HTML report.
6. Run `pnpm check`, then hand off for review. The reviewer re-runs every §2 proof command.

## Tests replaced (deleted / moved)
- **New at the interface:** none. This task writes a report only.
- **Deleted:** none.
- **Kept unchanged:** everything. This task changes no code.

## Acceptance criteria
- [x] `.tasks/reports/FINAL.md` exists with sections 1–7. Every finding id of `.tasks/FINDINGS.md` has a row with a proof command and its output. Check with `node -e` over the file: every id from FINDINGS appears in FINAL §2.
- [x] `node scripts/check-plan.mjs --check-trackers` → exit 0, and every `.tasks` task is `done` or `dropped` with its findings covered.
- [x] `grep -cE '^status: done$'` over the eight fulfilled `.plan` task files → 8.
- [ ] Every D-10 "one X" invariant holds:
  - `rg -n 'tsir/0\.[4-9]' packages/tsir/src` → none;
  - `rg -ln 'function (resolveDecl|unaliased)\b' packages` → only `packages/tsir/src/decls.ts`;
  - `rg -n 'ALLOWED_AXIOMS\s*[:=]' packages` → 1;
  - `rg -n 'smt-analyze/[4-9]' packages` → none.
- [x] §6(a) is empty; otherwise this task is `blocked` with the filed tasks named.
- [x] Regenerated artifacts (D-11 Verification): `git log --format='%h %s' -- packages/cli/test/golden/corpus.report.digest.json fixtures/golden/tsir lean/TsLeanCorpus` since the programme's first merge shows every change inside a `.tasks`/`.plan` task's own commits or its `<id>: regenerate <artifact> after rebase` commit, never a stand-alone edit; and every change to the digest's claims part (`verdict`, `steps`, `summary`, `register`, `theorems`) across the programme is justified in some task's handoff (list them in `reports/FINAL.md`).
- [x] `pnpm check` exits 0.

## Pitfalls
- **A `done` status is not a proof.** The original findings were all shapes that passed review, so each needs a code-level check.
- **Do not add new findings to this programme's register for genuinely new candidates** (§6(b)), or the programme never terminates. Only a regression, or an incomplete closure of an existing finding, reopens work.
- **H-13 was resolved by D-12 (rejected).** C07.2's proof is the leaf-module form: rules L1–L5 hold (`node scripts/check-lean-seam.mjs`), and no `.elan/bin` spelling exists outside `packages/cli/src/lean/`. Also record whether D-12's revisit trigger has fired.

## Out of scope
- Fixing residuals: each gets a task in its epic (a) or goes to the next review (b).
- Accepting ADRs in the `.plan` phase exits: those exits' own tasks.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-22T22:45Z · wf130-impl-T-TRK-EXIT · in-progress → blocked
- Did: re-ran a code-level proof for each of the 273 findings of `.tasks/FINDINGS.md` on `main` `d0e3fd07f`. Four closed findings have grown back in code that later tasks added, so §6(a) of this task applies:
  - **C05.3** (hand parses of TSIR ids): 10 sources outside `ids.ts`. Filed as **T-TRK-47**.
  - **C11.3, C11.5** (record and alias lookups outside `decls.ts`): 5 sources; D-09's own `grep` prints a second `recordOf`. Filed as **T-TRK-48**.
  - **C03.3** (owner aliases outside `ref.ts`): 2 dead comparisons, already noted in `BLT-exit.md` §5.3. Filed as **T-TRK-49**.
- No wrong output is known from any of them. They came back because the greps that closed them are not part of `pnpm check`; each filed task adds a guard.
- Blocker: T-TRK-47, T-TRK-48, T-TRK-49. Unblocking condition: all three `done` (T-TRK-47 and T-TRK-48 wait on T-P6-60).
- Evidence: the draft `.tasks/reports/FINAL.md` on branch `tsl/T-TRK-EXIT-programme-exit`, which holds every command and output, the decision tables and the re-walk.
- Next: rebase the branch, re-run every proof on the new `main`, then write §7 and the HTML report. The reviewer re-runs every §2 command.

### 2026-12-23T23:19Z · orchestrator · in-progress → blocked
- Did: filed T-TRK-51 to T-TRK-56 under PROTOCOL §6 step 5 and this task's §6(a), from the architecture review of 2026-12-23 (`/tmp/claude-1002/s/323511946075/scratchpad/architecture-review-20261223-233010.html`, not committed) as decided by the owner-delegated agent panel (wf_0b6026d1-bd4); the decision record is `.tasks/reports/AR2-filing-plan.md`. Six closed findings or decision Verification rows have grown back on `main` `3adfc98b2`:
  - **C03.1** (built-in facts outside the catalogue): FormId sets and a `form.id` branch in front `lower/expr.ts` (**T-TRK-51**); per-form branches and FormId sets in `ownership/exact.ts`, `ownership/realm.ts`, `lower/unknown-uses.ts`, `lower/receiver-mutation.ts`, `lower/visited-set.ts` (**T-TRK-52**); the reference run's `switch` with a runtime `default` (`model-run.ts:1219`, `:1495-1496`) and the partial SMT `ROUNDING` map (`smt/src/encode.ts:165-171`) (**T-TRK-53**).
  - **C03.1, C03.6** (special cases inside `libCall`): six `form ===` branches in `translate/src/expr.ts` and `builders.ts` (**T-TRK-54**).
  - **C04.2** (encodability owners disagree): the no-codec precheck taken at `oracle.ts:170-173`, `codec.ts:263-270` and `stmt.ts:650` with different coverage (**T-TRK-55**).
  - **C08.6** / D-08:388 (producers carry no level words): `drt/src/schema.ts:140-159` spells `ASSUMED` and `validated` (**T-TRK-56**; the draft FINAL had it as §6(b)3).
- Acceptance: not run (plan change only). `node scripts/check-plan.mjs` → exit 0; `node scripts/check-plan.mjs --check-trackers` → exit 0 after `--write`.
- Tree: plan commit on `main`; base `3adfc98b2`.
- Baseline-only: n/a (no code change).
- Probes: none.
- Regenerated artifacts: `.plan/TRACKER.md` and `.tasks/TRACKER.md` only.
- Flakes: none.
- Evidence: `.tasks/reports/AR2-filing-plan.md`; the six task files, each with its file:line evidence at `3adfc98b2`.
- Deviations: (1) the status is set to `blocked` by the orchestrator in the filing commit, not by the owner; the owner `wf137-impl-T-TRK-EXIT` keeps the claim, and its draft `FINAL.md` stays on branch `tsl/T-TRK-EXIT-programme-exit` (expect a rebase conflict on this task file: `main`'s front matter wins).
- Blocker: T-TRK-51, T-TRK-52, T-TRK-53, T-TRK-54, T-TRK-55, T-TRK-56 (C03.1, C03.6, C04.2, C08.6 regrowths found by the architecture review of 2026-12-23). Unblocking condition: all six `done` (T-TRK-52 waits on T-TRK-51; T-TRK-53 waits on T-P6-107).
- Open: the other candidates of that review are programme 2 (a separate register and exit, T-ARC-EXIT, filed after T-P6-121), not this programme's findings.
- Next: when this task resumes, rebase the branch and re-run every proof on the new `main`. FINAL §6(b) lists the review's deferred candidates 7 (drop the sha/bytes pin of `corpus.report.digest.json`: D-11 closed class and R3, EL-COMP-013 §6; a proposal must add a two-run byte-determinism test and pin every evidence-bearing field) and 8 (`mangleIdent` callers; the review's evidence is false, `stmt.ts:439` and `:927` call `ctx.lean.local` first; residue: the `|| stmt.name` fallback at `stmt.ts:439`) as next-review cards. FINAL notes that draft §6(b)1 (nesting limits) is stale: T-P6-82 (6ac5e6df9) replaced the depth cutoffs with `RelatedPairs` (`ownership/exact.ts:626`). Draft §6(b)3 moves to §6(a) as T-TRK-56.

### 2026-12-25T00:32Z · wf154-impl-T-TRK-EXIT · blocked → in-progress
- Did: takeover of the claim of `wf137-impl-T-TRK-EXIT` (the `owner` value, the branch and the worktree stay). The unblocking condition holds: T-TRK-51, T-TRK-52, T-TRK-53, T-TRK-54, T-TRK-55 and T-TRK-56 are all `done` on `main`.
- Next: rebase the branch, re-run every proof command of FINAL.md on the new `main`, write §7 and the HTML report.

### 2026-12-25T01:17Z · wf154-impl-T-TRK-EXIT · in-progress → blocked
- Did: re-ran the proof commands of all 274 findings on `main` `025382c6a`, and checked the decisions' Verification sections again, reading the code as well as running the recorded searches. The six findings reopened before are closed. Two others have grown back in a spelling that the recorded searches and the guards do not match, so §6(a) applies:
  - **C02.1** (untyped JSON walks over TSIR in the translator; D-05's first structural gate): `translate/src/stmt.ts:172`, `translate/src/unknown-match.ts:81` and `:119`. Filed as **T-TRK-57**.
  - **C03.1, C03.4** (facts about built-in members outside the catalogue; D-03): seven tables in front `lower/expr.ts`, `lower/module-init.ts`, `lower/receiver-mutation.ts` and `lower/unknown-uses.ts`, two of them repeated in the translator's `builders.ts`. Filed as **T-TRK-58**.
- No wrong output is known from either.
- Blocker: T-TRK-57, T-TRK-58. Unblocking condition: both `done`.
- Evidence: `.tasks/reports/FINAL.md` on branch `tsl/T-TRK-EXIT-programme-exit`, with every command and its output.
- Next: after both merge, rebase, re-run the proofs, write the HTML report and hand off for review.

### 2026-12-25T01:57Z · wf154-impl-T-TRK-EXIT · blocked (evidence of the entry above)
- Did: FINAL.md rewritten from the re-run: §1 to §6 complete, §7 filled with today's numbers, the D-11 justifications read and listed.
- Correction: the entry above says that the six findings reopened before are closed. Eight had been reopened (C03.1, C03.3, C03.6, C04.2, C05.3, C08.6, C11.3, C11.5). Seven are closed; C03.1 is open again through its lists keyed by member name.
- Acceptance:
  - every id of FINDINGS.md has a row in FINAL §2: 274 of 274, none missing or extra → met
  - `node scripts/check-plan.mjs --check-trackers` on `main` → exit 0, but T-TRK-57 and T-TRK-58 are `todo` → not met
  - `grep -cE '^status: done$'` over the eight fulfilled tasks → 8
  - D-10: `function (resolveDecl|unaliased)` only in `decls.ts`, `ALLOWED_AXIOMS` 1 → met; `tsir/0.[4-9]` 48 lines and `smt-analyze/[4-9]` 31 lines → cannot be empty any more, FINAL §4 says what holds instead
  - §6(a) empty → not met: T-TRK-57, T-TRK-58
  - D-11: 134 commits, each names a task; 48 changes of the claims part, all explained in a handoff → met
  - `TSL_CHECK_PROFILE=ci pnpm check` → not run: the reviewer's, on the final tree (§9.2 rule 6)
- Runs: 430 proof commands and the decision checks → exit codes and counts in FINAL.md; `ts-lean verify --gate` → exit 0, digest byte-identical; `ts-lean drt --profile pr` → exit 0, 27604 cases, 0 divergences; `--profile nightly` → exit 0, 1 000 090 cases, 0 divergences; `pnpm typecheck:packages`, `gen-tsir-goldens --check`, `gen-corpus-lean --check` (twice), `lean-scenarios --check` → exit 0.
- Implementer mutations: n/a, the diff is a report. The two type-level probes of D-02 and D-03 were red and are reverted.
- Baseline-only: n/a (no full check). The suite on `87316129` (for §7) had 3 failures, the known `evaluate-decision.differential` tests.
- Regenerated artifacts: none. Flakes: none.
- Deviations: no HTML report, because the task stops at §6(a). The closing run writes it to `/home/yopu/.local/state/tslean-reports/`.
- For whoever resumes: `.tmp/proofs.py` runs every command of FINAL §2 and `.tmp/render.py -w` writes the results back. `.tmp/proofs.done` is a directory on purpose: a `chain.sh` of 2026-12-23 (pid 1644432) still waits for a file of that name, and it would then edit `packages/` in this worktree. I did not start it, so I left it.

### 2026-12-25T04:02Z · wf160-impl-T-TRK-EXIT · blocked → in-progress
- Did: takeover of the claim of `wf137-impl-T-TRK-EXIT` (the `owner` value, the branch and the worktree stay). The unblocking condition holds: T-TRK-57 and T-TRK-58 are `done` on `main`.
- Next: rebase the branch, re-run every proof command of FINAL.md on the new `main`, write the HTML report, hand off for review.

### 2026-12-25T04:38Z · wf160-impl-T-TRK-EXIT · in-progress → review
- Did: rebased onto `main` `5ac3d2a69`, ran every proof command of FINAL §2 and the decision checks of §4 again, and rewrote FINAL.md as the closing report. All 274 findings are closed and §6(a) is empty. The HTML report is `/home/yopu/.local/state/tslean-reports/architecture-review-20261225-050654.html`, not committed.
- C02.1, C03.1 and C03.4 were also checked by reading the code:
  - C02.1: every `Object.keys` / `values` / `entries` left in `packages/translate/src` is over the translator's own tables or files, or in `program.ts`. No untyped walk over TSIR is left.
  - C03.1, C03.4: the name sets left in the front end are computed from `catalogueRows()`, and their uses ask `isBuiltin`. One group of comparisons (`module-init.ts:663-664`: `set`, `push`, `unshift`) repeats `facts.valueArgs`. **For the reviewer to judge:** I read it as no table and listed it in §6(b)8, not §6(a). It leaves out the key a `Map` stores; four programs that write through such a key were extracted, and all four are refused (`TSL-E244`).
- Acceptance:
  - every id of FINDINGS.md has a row in FINAL §2 → 274 of 274, none missing or extra; 446 proof lines, no test failed
  - `node scripts/check-plan.mjs --check-trackers` on `main` → exit 0, 885 tasks; every `.tasks` task but this one is `done` or `dropped`
  - `grep -cE '^status: done$'` over the eight fulfilled tasks → 8
  - D-10: `function (resolveDecl|unaliased)` → only `decls.ts`; `ALLOWED_AXIOMS` → 1. The other two searches are not empty (deviation 1), so that box stays unticked
  - §6(a) empty → met
  - D-11: 134 commits, each names a task; 48 change the claims part, all explained in a handoff and listed in FINAL §4 → met; unchanged since `025382c6a`
  - `pnpm check` exits 0 → not run; it is the reviewer's, on the final tree (§9.2 rule 6)
- Runs on `5ac3d2a69`: `ts-lean verify --gate` → exit 0, digest byte-identical; `ts-lean drt --profile pr` → exit 0, 27604 cases, 0 divergences; `gen-tsir-goldens --check`, `gen-corpus-lean --check` (twice), `lean-scenarios --check`, `check-report-claims`, `check-lean-seam`, `check-builtin-ids` with its self-test → exit 0.
- After the rebase onto `27f59ce81` (T-P6-153 is the only new code): the text searches of §2 again → only line numbers differ, and one count of `expect(` (7907, was 7899); 18 test files (all `*guard*`, the conversion tests, `typed-walks`, `set-spread-beside-a-nil`) → exit 0, 532 passed; `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-TRK-EXIT`, `gen-corpus-lean --check`, `gen-tsir-goldens --check` → exit 0. FINAL keeps the line numbers of `5ac3d2a69`.
- Implementer mutations: n/a, the diff is a report. The type probe of D-03 (`Array.some:idx` renamed in `facade.ts`) gave the expected TS2353 and is reverted.
- Baseline-only: n/a (no full check).
- Regenerated artifacts: none. Flakes: none.
- Deviations:
  1. `rg 'tsir/0\.[4-9]'` and `rg 'smt-analyze/[4-9]'` print lines, because later tasks raised both versions with their own CCRs. FINAL §4 gives what holds instead: only `version.ts` spells a TSIR version, and there is one `smt-analyze` version.
  2. Not repeated, because their inputs have not changed since `025382c6a`: the nightly DRT run (1 000 090 cases, 0 divergences), the timed run of the `packages/smt` suite (I stopped a queued one before it started), and the type probe of D-02. FINAL §4 marks all three.
  3. §7 takes the test counts from the sentinel's green run on `6fcffe236`, the newest green one, and the wall time from `a637a502f`. The two later sentinel runs, on `164b6bb4e` and `62bd1a1b7`, were red; their fixes are on `main`, and the run on `481447e2e` had not ended. The reviewer's full check is therefore the first on this tree.
- Next: the reviewer re-runs every §2 command and the full check, `node scripts/heavy.mjs --kind full -- env TSL_CHECK_TRACKERS=1 TSL_CHECK_PROFILE=ci pnpm check`. The trackers are stale on a branch, so with `=1` check-step 10 may fail before the merge (§9 step 5).

### 2026-12-25T06:00Z · wf160-rev-T-TRK-EXIT · review → done (approved, merged alone after the full check, §9.2 rule 6)
- Verdict: approved. No finding is left partly closed.
- Diff: this file and `FINAL.md`; no tracker; `check-plan --touches-diff T-TRK-EXIT` → exit 0.
- Acceptance, each re-run by me:
  - FINAL §2 against FINDINGS.md, compared by script → 274 of 274 ids, none missing or extra, every state `closed`
  - all 446 proof lines (435 different commands), run by my own script and compared with the outputs in FINAL, twice: on `f1a2083da` (base `8eb48b49e`; `check-step 88` and `check-report-claims` came from the full check there) and on the tree rebased onto `1174e7602` (all of them) → no proof fails. The differences are line numbers, two counts of skipped tests and the count of `expect(` (7967, was 7899), all from tasks merged after `5ac3d2a69`
  - `grep '^status'` over the eight fulfilled tasks → 8 `done`; `.tasks` tasks: every one but this `done` or `dropped`
  - D-10: `function (resolveDecl|unaliased)` → `decls.ts` only; `ALLOWED_AXIOMS` → 1; `tsir/0.[4-9]` → 48 lines and `smt-analyze/[4-9]` → 31 lines, so the box stays unticked (deviation 1)
  - D-11: 134 commits, each names a task; 48 change the claims part (compared field by field with the parent commit). Four of the handoffs (T-P0-78, T-P2-138, T-P6-79, T-P5-06) read: the change is explained in each
  - §7: the commit and line counts of eight files → as FINAL says, except `translate/src/expr.ts`, which later tasks changed
- The point left to the reviewer (`module-init.ts`, the comparisons with `set`, `push`, `unshift`): accepted as §6(b)8, not §6(a). It is one use site, no table. It also does not ask whose member it is, which the card did not say; I added that to the card. 18 programs, each run in Node and extracted: ten that write through a stored `Map` key, four object literals with their own `set` or `push`, two stores of the constant itself and two that change nothing. The 16 that change the constant are refused (`TSL-E244`), the other two are extracted.
- Full check, on `f1a2083da` (tree b184e54e3987a9700787201b8c23b5aa0e3f2781): `node scripts/heavy.mjs --kind full -- env TSL_CHECK_PROFILE=ci pnpm check` → exit 0, 96 steps, 3583 s; vitest 19746 passed, 8 failed: the 3 known `evaluate-decision.differential` failures and 5 load flakes. Without `TSL_CHECK_TRACKERS=1`, because the trackers are stale on a branch; the strict form runs in the merge.
- Flakes, the check's own block:

  ```text
  LOAD-FLAKES: 3 file(s) failed and were re-run alone, once; 3 load flake(s) (1-minute loads, guard 24)
    tests/heavy-queue.test.ts: LOAD FLAKE
      failed at load 65.6: the idle guard (T-P6-136) > a busy processor with a low load average: the run waits, and starts when the window has room
      failed at load 58.9: the memory guard (T-P6-157) > enough of both does not end the pause after the previous start
      failed at load 58.3: the memory guard (T-P6-157) > memory that cannot be read: the processor alone decides
      alone at load 66.2: passed, 68 test(s)
    packages/drt/test/probe.test.ts: LOAD FLAKE
      failed at load 59.4: the differential probe (T-RUN-03, D-06 Decision 6) > runner faults (D-06 A1) > per-call: lateTimer
      alone at load 56.4: passed, 26 test(s)
    packages/front/test/scale-sweep.test.ts: LOAD FLAKE
      failed at load 86.3: size: a wide module is a result (T-CHK-16) > 20000 functions, each calling the previous one, are all extracted and walked
      alone at load 64.8: passed, 32 test(s)
  ```

- After the check `main` moved by other tasks, in `packages/`. This diff holds two documents, so no code of the task can meet theirs. Rebased onto `1174e7602`: the 446 proofs again (above); `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `gen-tsir-goldens --check` (53), `gen-corpus-lean --check` (158) → exit 0; the ten static steps → exit 3, their pass; every source guard with the eight files the wave names → exit 0, 571 passed. The guards, `typecheck` and `check-plan` run once more on the tree that is merged.
- Baseline-only: yes, beside the load flakes.
- Mutations (the diff is a report, so I tested the gates it relies on): 11 violations planted in the sources, 11 caught: a new field of `not` (`tsc`), a renamed `FACADE` row (`tsc`), an untyped walk in the translator, a list of member names in the front end, a second `recordOf`, a level word in `smt`, a hand parse of an id, an elan path in `drt`, an assembled `lib:es/`, a second caller of `conversion`, a checker call outside the adapter. Three first tries passed unseen because they used a spelling the guards do not claim to cover (a renamed `recordOf`, a parse that strips `es:`, a call through a cast); that is the limit §5 and card 1 of §6(b) describe. I searched the sources for those spellings: no such code exists.
- R4: the task lists no regenerated artifact; none changed.
- Deviations:
  1. The two version searches of D-10: accepted. Every later TSIR version came with its own task, and one `smt-analyze` version is in the sources.
  2. Three measurements taken over from `025382c6a`: accepted. I repeated the type probe of D-02: a new field of `not` now gives two errors, in `flows.ts` and in `typed-walks.test.ts`, which T-TRK-57 added.
  3. §7 takes its counts from a sentinel run: accepted.
  4. The line numbers are those of `5ac3d2a69`: accepted; FINAL says so in its header.
- Open: the check asks for a task for two of the flaky files (`heavy-queue`, `scale-sweep`, 6 load flakes each in 14 days). Filed as **T-P6-193**, with two more files that reached the limit of 3 (`drt-gate`, `tsrunner`). It is no finding of this programme.
