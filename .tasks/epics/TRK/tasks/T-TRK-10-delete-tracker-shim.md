---
id: T-TRK-10
title: "Delete the .tasks/tracker.mjs shim and its tests, rewrite live citations, and make 'no live citation of tracker.mjs' a gate"
phase: TRK
lane: process
status: done
owner: wf129-impl-T-TRK-10
claimed_at: 2026-12-22T19:05:54Z
size: M
priority: normal
depends_on: [T-TRK-17, T-TRK-11, T-TRK-12, T-BUG-EXIT, T-FLOW-EXIT, T-REF-EXIT, T-BLT-EXIT, T-VAL-EXIT, T-NAME-EXIT, T-RUN-EXIT, T-PIPE-EXIT, T-CLAIM-EXIT, T-CHK-EXIT, T-OUT-EXIT, T-SRC-EXIT, T-TRK-18, T-TRK-27, T-TRK-28, T-TRK-30, T-TRK-32, T-TRK-39, T-TRK-40, T-P2-96, T-P2-101, T-TRK-42, T-TRK-43, T-TRK-44, T-TRK-45]
human_gate: null
touches:
  - ".tasks/tracker.mjs"
  - "tests/check-plan.test.ts"
  - "scripts/check-plan.mjs"
  - ".plan/PROTOCOL.md"
  - ".tasks/README.md"
  - ".tasks/FINDINGS.md"
  - ".tasks/templates/TASK.md"
  - ".tasks/epics/TRK/README.md"
  - "scripts/mutation-ledger.mjs"
  - "tests/mutation-ledger.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01]
findings: [T11]
fulfils: []
relates: [T-TRK-01, T-TRK-11, T-TRK-12]
---

# T-TRK-10 — Delete the `.tasks/tracker.mjs` shim

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-TRK-01 review (`[claude-filer13]`). T-TRK-01 (`done`) kept the shim (accepted as a recorded amendment); its literal acceptance `test ! -e .tasks/tracker.mjs` and `rg "tracker\.mjs"` -> none stay unticked there, and this task is where they are finally met. T-TRK-01 is not edited.
>
> **Checked first, per §6.5:** no open task deletes the shim. Measured at filing: `git grep -l "tracker\.mjs" | wc -l` = 127 files (about 114 under `.tasks/epics/**`: acceptance lines of task files, plus TRK README / T-TRK-01 text; 2 finished-epic reports in `.tasks/reports`; 4 decision records D-01, D-10, D-11, D-12; `.plan/PROTOCOL.md` lines 129 and 244; `.tasks/README.md` lines 14 and 79; `.tasks/FINDINGS.md`; `scripts/check-plan.mjs` line 353; `tests/check-plan.test.ts` lines 6, 656 to 661 and 761+; one `.plan` task file, T-P4-12).

## Goal
`.tasks/tracker.mjs` and the tests that exist only for it are gone. The only places that still name `tracker.mjs` are an explicit, justified, gate-checked exempt set of historical or append-only text. The check that enforces this is part of `pnpm check`.

## Why this task is last (ordering decision)
The ~100 citations in task-file acceptance lines cannot be rewritten while their tasks are in flight: a branch holds each file (PROTOCOL §5/§8), and V8 would otherwise force `depends_on` edges between this task and every task whose file it edits, one per touched file. The clean resolution, chosen here:
- `touches` lists **only the live, non-task files** (above). No task file is listed, so V8 forces no edge from the task files.
- `depends_on` lists the twelve epic exits (plus T-TRK-11 and T-TRK-12, which edit the same step / PROTOCOL / README text). By then **every** `.tasks` task except T-TRK-EXIT is `done`, so the open-task acceptance lines no longer exist to rewrite: their citations become historical text and fall under the exempt set. Until this task runs, agents keep citing the shim and it keeps working (its `tracker:` output is pinned by the T-TRK-01 tests).
- It is the last task before T-TRK-EXIT, which depends on it.
- **Fallback if the epics drag and the shim must go earlier** (owner decision, recorded in the claim): drop the twelve epic-exit edges, and instead (a) add the open-citation check in "The gate" below as an **error limited to non-done task files outside their Handoff log**, (b) each remaining task's own claim rewrites its own acceptance lines (the claim edit already touches only that task file), (c) this task rewrites only the files with no in-flight branch. Never edit a claimed / in-progress / in-review task's file from this task (PROTOCOL §5 stale-claim rule only).

## Findings addressed
- **T11** (new, `.tasks/FINDINGS.md`): T-TRK-01 left `.tasks/tracker.mjs` as a shim and 127 files still cite it, so there are two entry points (`scripts/check-plan.mjs` and a half-validator printing a different output), and nothing stops new citations.

## Decision
- **D-01** (federation: one loader, one graph, one validator). D-10 §2/§10 (append-only paths) and the decision records' own rule are the precedent for the exempt set.

## What is exempt, and why (the policy; the gate encodes exactly this)
`rg "tracker\.mjs"` over the repo may match **only** these, each with its owner justification written next to the list in `scripts/check-plan.mjs` (like `APPEND_ONLY`):
1. **`## Handoff log` sections of any task file**: append-only history (PROTOCOL §3); a handoff states what the agent ran, true at the time.
2. **Task files whose `status` is `done` or `dropped`**: their acceptance lines are the record of what was verified; rewriting a done task's acceptance after the fact falsifies the record. (Their *live-looking* commands, `node .tasks/tracker.mjs`, are not run again by anyone.)
3. **`.tasks/reports/**`** (finished-epic reports and `FINAL.md`): dated evidence.
4. **`.tasks/decisions/D-01`, `D-10`, `D-11`, `D-12`**: binding decision records are not edited in place (PROTOCOL §10; T-TRK-01 states they stay unedited). A superseding note, if wanted, is a new `D-NN` and not this task's business.
5. **`.plan/phases/**/tasks/**` files with `status: done`** (T-P4-12 at filing): same as 2.
6. **This task file and T-TRK-01** (they must name the file they delete / replaced), and `.tasks/FINDINGS.md` finding T11's own row.
Everything else is **live** and must be rewritten: `.plan/PROTOCOL.md` (lines 129 and 244: rewrite to `node scripts/check-plan.mjs`, delete the shim sentence), `.tasks/README.md` (map line 14 and the Tracking bullet at 79), `.tasks/FINDINGS.md` header, `.tasks/templates/*`, `.tasks/epics/*/README.md` (live prose, for example the TRK README "Sequencing" and "Risks" rows that say the shim is deleted), `scripts/**` comments (`check-plan.mjs:353`), and the open-task acceptance lines per "Why this task is last".

## The gate (a real gate, not a hand `rg`)
In `scripts/check-plan.mjs`, a rule **V11 "stale shim citation"** (error, active only when `.tasks/tracker.mjs` does not exist, so it turns on in the same change that deletes the file): scan tracked text files (`git ls-files`, falling back to a directory walk with the same ignore list in a temp-dir test) for `/tracker\.mjs/`, subtract the exempt set above (implemented as a path predicate plus a task-front-matter / Handoff-log-section predicate, with the justification strings in code), and report each remaining `path:line`. Step 10 runs it, so it is in `pnpm check`. Also add the plain command to the acceptance below, as the human-readable twin.
- Tests in `tests/check-plan.test.ts` (replace, don't layer: the shim's own describe blocks at lines 656+ and 761+ and the `import` at line 6 are deleted in the same change, and the surviving rule tests keep their coverage of the federated logic): V11 off while the shim exists; V11 reports a live-file citation; V11 does not report a citation inside a `## Handoff log`, in a `done` task's acceptance, in `reports/`, in D-01/D-10/D-11/D-12; V11 does report a citation in a `todo` task's acceptance and in `decisions/D-02`; a new `decisions/D-13` citing it is reported (the exempt list is a closed list of four ids, not a pattern).
- Mutation proof (record KILLED/SURVIVED): (M1) exempt predicate widened to all of `.tasks/decisions/**` -> the D-02 case KILLS it; (M2) Handoff-log boundary off by one heading (match `## Handoff log` as a prefix of a later `## Handoff log notes`, or stop at the first `##`) -> KILLED by a fixture with a citation after the log; (M3) `status: done` read from the wrong key (e.g. `status:` anywhere in the body) -> KILLED by a body line `status: done` in a todo task; (M4) V11 always off -> KILLED by the live-file case; (M5) V11 ignores `.plan/phases/**` -> KILLED by a fixture; (M6) shim still present but V11 active -> KILLED by the off-while-present test.

## Read first
- `.tasks/epics/TRK/tasks/T-TRK-01-federate-tasks-root.md` (the amendment that kept the shim, its unticked acceptances), `.tasks/tracker.mjs`, `tests/check-plan.test.ts` (the shim describe blocks), `scripts/check-plan.mjs` (`APPEND_ONLY`, the rule list, line 353), `.tasks/decisions/D-01-*.md` (V-rules, which wording to keep), `.plan/PROTOCOL.md` §3, §10, §15.
- T-TRK-09 and the other open tasks that touch `scripts/**`, `spec/process/definitions-of-done.md` and `.plan/PROTOCOL.md` (V8 overlap): T-BLT-09 (`scripts/check-plan.mjs`, PROTOCOL, DoD) is in this task's dependency closure via T-BLT-EXIT; T-TRK-09 / T-PIPE-07 / T-RUN-07 / T-CLAIM-05 touch `scripts/check-steps/*` and the DoD file, which this task does not edit (V11 needs no new step and no DoD row, because step 10 already runs `check-plan.mjs`); T-TRK-11 and T-TRK-12 are explicit dependencies.

## Deliverables
1. `git rm .tasks/tracker.mjs`; delete the shim `describe` blocks and import from `tests/check-plan.test.ts`; keep or move every assertion that pinned *federated* behaviour (nothing is lost: list in the handoff each deleted test and where its coverage lives).
2. Rewrite every live citation (list above) to `node scripts/check-plan.mjs [--write|--check-trackers]`. Re-run the measurement `git grep -n "tracker\.mjs"` at claim, partition it into live / exempt by the policy, and put the partition (counts per class) in the handoff. Task files that are not `done` at claim time are **not** edited from here unless no branch holds them (PROTOCOL §5); a `todo` task with a citation is rewritten here only if it has no claim, and is listed.
3. V11 and its tests and the mutation proof above; the exempt list with justification strings, in `scripts/check-plan.mjs`.
4. TRK README and `.tasks/README.md`: remove the shim from the map and the Tracking section; the TRK README risk row about the shim becomes history.

## Acceptance criteria
- [x] `test ! -e .tasks/tracker.mjs`
- [x] `git grep -n "tracker\.mjs"` lists only exempt paths (policy above); the partition is in the handoff and a reviewer re-derives it.
- [x] `node scripts/check-plan.mjs --check-trackers` exits 0 and V11 is active (shim absent); `node .tasks/tracker.mjs` now fails with "Cannot find module" (exit nonzero; record it, the shim's exit 0 is the pre-task state).
- [x] M1 to M6 recorded KILLED; the deleted shim tests are accounted for.
- [x] `rg -n "node \.tasks/tracker" .plan/PROTOCOL.md .tasks/README.md .tasks/templates scripts` -> none.
- [x] `pnpm check` exits 0 in the worktree.
- [x] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- **Do not edit a decision record, a report, a handoff log or a done task's acceptance to make the `rg` green.** That falsifies the record; the exempt list is the mechanism, with the justification in code.
- **Claimed / in-flight task files are another agent's.** Never touch them from here, even if they cite the shim (the fallback above defines their own-claim rewrite).
- V11 must be inert while the shim exists, otherwise this task cannot land in two commits; and it must not apply to the exempt set by pattern (D-13+ are new records and are live).
- `git ls-files` can include untracked-by-ignore paths differently in a worktree; test with a temp repo.
- No `pkill`; nothing under `../qadi`.

## Out of scope
- Any change to the federated validation logic itself. Rewriting history in done tasks, reports, decisions or handoffs.
- PROTOCOL §5/§9 and README claim/merge snippets (T-TRK-12), step 10's `--check-trackers` on `main` (T-TRK-11).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01T04:48Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- `depends_on` gains T-TRK-40 (filed with D-14): it edits `scripts/check-plan.mjs` (`REGENERATED`), `tests/check-plan.test.ts` and `.plan/PROTOCOL.md` §8, all in this task's `touches` (V8). T-TRK-40 lands first.

### 2026-12-15T21:48Z · orchestrator (plan editor, D-19) · todo → todo (ordered after T-TRK-42)
- `depends_on` += T-TRK-42 (D-01 V8): T-TRK-42 (filed by [D-19](../../../decisions/D-19-touch-granularity-and-hubs.md)) also edits `scripts/check-plan.mjs`, `tests/check-plan.test.ts` and `.plan/PROTOCOL.md`, and it is critical path while this task waits on every epic exit. T-TRK-20 and T-TRK-21 already depend on this task.

### 2026-12-22T20:26Z · wf129-impl-T-TRK-10 · in-progress → review
- Did: deleted `.tasks/tracker.mjs`; added rule **V12** to `scripts/check-plan.mjs` (`RETIRED_SHIM`, `SHIM_CITATION_EXEMPT` with a reason per entry, `shimCitationErrors`, reported as `citationErrors`; `main` exits 1 on one); rewrote the live citations in `.plan/PROTOCOL.md` §7 and §15, `.tasks/README.md` (map, Tracking), the `.tasks/FINDINGS.md` header, `.tasks/epics/TRK/README.md` (5 lines), `scripts/check-plan.mjs` (2 comments), `scripts/mutation-ledger.mjs` (1 comment) and `tests/mutation-ledger.test.ts` (a sample path, 2 lines). `.tasks/templates/*` cited nothing and is unchanged. No decision record, report, handoff log or other task file is edited.
- Partition of `git grep -nF` on the rebased tree, before this entry (class: files, lines), no live line: the two generated TRACKER files : 2 files 3 lines; task plan done : 2 files 3 lines; the row of finding T11 in `.tasks/FINDINGS.md` : 1 files 1 lines; decision records D-01, D-10, D-11 and D-12 : 4 files 23 lines; task tasks done : 114 files 354 lines; task open T-TRK-10 : 1 files 12 lines; `.tasks/reports/**` : 8 files 12 lines; total 132 408. This task is the only open task that cites the shim; T-TRK-20, T-TRK-21, T-TRK-EXIT and the open or D-21-parked `.plan` tasks do not.
- Deleted shim tests and where their coverage lives:
  - "keeps the old output and exit codes" and "accepts the historical --check flag": they pinned the shim's own `tracker:` output and flags, which are gone. Stale, `--write`, valid, invalid and unknown argument are pinned for the real entry point by the two "command line" tests.
  - "does not write while there are .tasks errors, and ignores .plan errors": the no-write half is in "does not write a tracker while there are errors". The per-root split of errors and warnings moved to the new test "splits errors and warnings by the root that owns them".
  - "keeps snippet errors out of errors": kept, through `checkPlan` instead of the shim.
- Acceptance:
  - `test ! -e .tasks/tracker.mjs` → exit 0; `node .tasks/tracker.mjs` → exit 1, `Cannot find module` (exit 0 before the task)
  - `rg -n "node \.tasks/tracker" .plan/PROTOCOL.md .tasks/README.md .tasks/templates scripts` → no match
  - `node scripts/check-plan.mjs` → exit 0, V12 active. `--check-trackers` → exit 0 after a trial `--write` in the worktree, which was then restored: trackers are stale on a branch by design (§5), so the reviewer re-runs it on the merge result
  - `node scripts/check-plan.mjs --touches-diff T-TRK-10` → exit 0
  - `npx vitest run tests/check-plan.test.ts` → 222 passed before the edit, 233 passed after
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `run-check.mjs --step 10-plan-lint` → ok
  - "`pnpm check` exits 0" is left unticked for the reviewer (§9 step 5, solo: §7 exception (a), `scripts/**`)
- Full checks (§7 exception (a), `TSL_CHECK_PROFILE=ci pnpm check`), two:
  - Run 1 → exit 1: the 3 known `evaluate-decision.differential` failures and one caused by this task. The audit in `tests/run-check.test.ts` flagged `tests/check-plan.test.ts`, because the first version of the V12 test imported the child-process API in a file that also names the DRT mutation script. Fixed by injecting the git runner, as `touchesDiff` does.
  - Run 2, on the rebased tree d1bd94983 → exit 0, `3 failed | 17519 passed (17522)`, "run-check: all steps passed".
- Tree: 25f55ae71eefee29711b5fdbef2cba79c1c30fea; base 1b577b7b5 (both before this entry)
- Baseline-only: yes (run 2)
- Probes (hand-applied to `scripts/check-plan.mjs`; each killed by `tests/check-plan.test.ts`, "V12" block). M1 to M6 of this task, all **KILLED**:
  - M1 every decision exempt → "exempts reports and the four named decision records, and no other decision"
  - M2 log boundary (heading matched as a prefix; log never ends; log ends at any `#` heading) → "exempts the Handoff log section only"
  - M3 status read from the body → "reads the status from the front matter, not from the body"
  - M4 always off → "is off while the shim exists and on once it is gone" and 10 more
  - M5 `.plan/phases/**` ignored → "reports a todo task's acceptance in both roots"
  - M6 active while the shim exists → "is off while the shim exists and on once it is gone"
  - 25 more, one per remaining guard and exempt entry: 24 killed. The survivor removes the `text.includes` fast path; it is equivalent, because the per-line test repeats the same condition.
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations:
  1. The rule is **V12**, not V11: D-19 (T-TRK-42) took V11 after this task was filed.
  2. `touches` amended on `main` (d7ad2b436) with `scripts/mutation-ledger.mjs` and `tests/mutation-ledger.test.ts`, live citations added after filing.
  3. One exempt class beyond the policy list: the two generated TRACKER files. They repeat this task's title and T11's row, and V12 judges both at their source.
  4. V12 findings are in `citationErrors`, not `errors`, like the snippet lint: they fail the check but never stop a claim from writing the trackers.
  5. `tests/mutation-ledger.test.ts` was **not run**: it starts Stryker (D-21 item 6). Its edit swaps one sample path under `.tasks/` for another; `isInputPath(".tasks/x.mjs")` was called directly → `true`.
- Open: none.
- Next: T-TRK-20 and T-TRK-21 unblock on merge. A new citation of the shim in live text now fails check-step 10.

### 2026-12-22T21:15Z · wf129-rev-T-TRK-10 · review → done
- Verdict: **approved**, train: solo (§7 exception (a), `scripts/**`).
- Diff: inside Deliverables and touches (`--touches-diff T-TRK-10` → exit 0, 10 paths); no tracker edit on the branch; no decision, report, done task or handoff log edited.
- Acceptance, re-run:
  - `test ! -e .tasks/tracker.mjs` → exit 0; `node .tasks/tracker.mjs` → exit 1, `MODULE_NOT_FOUND`
  - `rg -n "node \.tasks/tracker" .plan/PROTOCOL.md .tasks/README.md .tasks/templates scripts` → no match
  - partition re-derived with a separate script: 132 files, 410 lines (the implementer's 408 plus 2 in its own handoff entry), per class equal, 0 live
  - `node scripts/check-plan.mjs` → exit 0; `--check-trackers` after a trial `--write` (restored) → exit 0; run again on the merge result
  - `npx vitest run tests/check-plan.test.ts` → 233 passed; step 10 → ok; `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0
- Full check, once: `TSL_CHECK_PROFILE=ci pnpm check` on c618a58d9 (base 1b577b7b5) → exit 0, `3 failed | 17519 passed (17522)`, "run-check: all steps passed". The 3 failures are the known `evaluate-decision.differential` tests. Baseline-only: yes.
- `main` moved during the run by 0d2a11119 (T-P6-60 task file and trackers only). Rebased without conflict; re-run: `check-plan.mjs` → exit 0, `check-plan` and both `check-step-10` test files → 282 passed, typecheck → exit 0.
- Mutations: 25 run on V12 (M1 to M6 variants, each exempt entry widened or dropped, wiring, line number, git listing), 25 killed, 0 survivors. Live probes through step 10: a citation appended to `.plan/PROTOCOL.md`, to D-13, to a `##` section after T-TRK-20's log and to `scripts/mutation-ledger.mjs` each fails; one in D-10 and one inside T-TRK-20's log pass.
- Deviations 1 to 5: accepted. For 5, `tests/mutation-ledger.test.ts` stays unrun (D-21 item 6); `isInputPath` returns `true` for both the old and the new sample path.
- Regenerated artifacts (R4): none listed. Flakes: none.
