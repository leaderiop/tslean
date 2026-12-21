---
id: T-RUN-07
title: "Regenerate the committed DRT mutation report once the corpus text is final (stale since T-OUT-01), and gate its staleness"
phase: RUN
lane: drt
status: done
owner: wf117-impl-T-RUN-07
claimed_at: 2026-12-19T02:21:10Z
size: S
priority: normal
depends_on: [T-P4-13, T-RUN-01, T-RUN-11, T-RUN-12, T-BLT-EXIT, T-FLOW-EXIT, T-OUT-EXIT, T-CHK-EXIT, T-VAL-EXIT, T-CLAIM-EXIT, T-NAME-EXIT, T-SRC-EXIT, T-REF-EXIT, T-BUG-EXIT, T-P4-28]
human_gate: null
touches:
  - ".reports/tsl/drt/mutation.json"
  - "scripts/drt-mutation.mjs"
  - "scripts/check-steps/86-drt-mutation-fresh.mjs"
  - "tests/drt-mutation-fresh.test.ts"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
ccr: CCR-EL-348
decision: [D-06]
findings: [C06.1]
fulfils: []
relates: [T-OUT-01, T-RUN-01, T-VAL-06, T-BLT-13, T-RUN-EXIT]
---

# T-RUN-07 — Regenerate the committed DRT mutation report once the corpus text is final, and gate its staleness

## Goal
`.reports/tsl/drt/mutation.json` is the output of `node scripts/drt-mutation.mjs` on the final corpus, committed byte for byte, and a cheap `pnpm check` step fails whenever the committed report's corpus hash differs from the current corpus.

> **Extended 2026-10-05 under PROTOCOL §6.5** (T-BLT-13 reviewer's ruling and handoff Open 1; existing task extended, no new task): (1) the regeneration now waits for every epic that can change the corpus text; (2) the staleness gate is a deliverable of this task.

## Why
Found by T-RUN-01 (gap per PROTOCOL 6.5). T-OUT-01 changed the corpus hash (`7c12d5afec6e30dd` -> `6bbecbfd8afe6e6e`) and the Lean spelling of record types (`Record_ErrorCode` -> `TsLeanCorpus.Apps.EvaluatorKernels.Record_ErrorCode`) without regenerating the report. A fresh run on the T-OUT-01 tree, on the T-RUN-01 tree and the reviewer's run are byte-identical to each other (290 mutants, 234 killed, 0 survived, 8 equivalent) and differ from the committed file in those two places only (166 diff lines). Nothing gates the file today, so the staleness is silent.

### Update: T-BLT-13 moved the corpus again, and the run takes about 6 hours
T-BLT-13 (merged) re-pointed the bracket read from `atIndex`/`atIdx` to `getIndex`/`JsString.get`; this changed the generated text and hash of `FieldPathProject`, `FieldPathShape` and `SimplifyPolicy` (`lean/TsLeanCorpus/Apps/*`), and made `simplify:const-1:1` and `simplify:const-1:3` change from `survived (equivalent)` to `outside-only` (the mutated `flattened[-1]` fails the model while the original returns a value). T-BLT-13 removed the two now-false `EQUIVALENT` entries from `scripts/drt-mutation.mjs`. Measured by its implementer and reviewer with `--only` on the three modules (68 mutants, same ids): totals move equivalent 8 -> 6 and outside-only +2, killed unchanged, score stays 100 %. The committed report is therefore stale on three counts: the corpus hash (T-OUT-01 and T-BLT-13), the Lean record-type spelling (T-OUT-01), and `original`/`line` text of those modules.

A full regeneration is 290 mutants and took about 6 hours at `--jobs 3` under load (T-BLT-13 started one and stopped it as too long). Any later task that changes the corpus text makes the result stale again, so this task is ordered after the exit task of every epic that can change it: BLT (bracket and optional-chain lowering, facade rows), FLOW (conversion points, flow facts), OUT (outcomes, linking), CHK (type mapping, record identity, tuples), VAL (codecs, generator), CLAIM (report hashes), and also NAME (Lean spelling), SRC (freshness, over-refusal), REF and BUG (refusals). Its place at the end of the corpus-changing work is decided by `depends_on`, not by whoever claims first.

> **Extended 2026-10-08 under PROTOCOL §6.5** (T-RUN-06 follow-up; existing task extended, no new task): T-RUN-11 adds a post-state mutant class to `scripts/drt-mutation.mjs` and puts the synthetic backward program it targets into `corpusFiles`. This task therefore runs after T-RUN-11, regenerates the report with the new `post-*` mutants (record their statuses in the handoff), and its `--check-fresh` digest is whatever `corpusFiles` enumerates, so a change to that program makes the report stale. T-RUN-06 deliberately left the report alone (its acceptance says "same counts as before"); the staleness it did not touch is this task's.
>
> **Extended again 2026-10-08 under PROTOCOL §6.5** (`[claude-gapfiller3]`, T-RUN-11 reviewer follow-ups): T-RUN-12 adds a fifth post-state class (`post-long`), a `--root` option and the tests of `main()`, all in `scripts/drt-mutation.mjs`; this task runs after T-RUN-12 (added to `depends_on`), so the report carries the final class set and the record of each `post-*` mutant (15 on today's synthetic program) is made once.

## Findings addressed
- C06.1: keeps the runner's mutation evidence current (T-RUN-01 acceptance "same counts as the baseline").

## Decision
- D-06 (verification); D-11 (regenerated artifacts are never hand-edited).

## Read first
- `scripts/drt-mutation.mjs` (header: usage, `--out`).

## Deliverables
- `.reports/tsl/drt/mutation.json` regenerated by `node scripts/drt-mutation.mjs` (never hand-edited), committed.
- **The staleness gate (fits here: the hash is computed by the script that writes the report).**
  - `scripts/drt-mutation.mjs` gains `--check-fresh`: it enumerates the corpus files and computes `digest(files)` exactly as it does for the `corpus` field (`scripts/drt-mutation.mjs`, `digest` / `corpusFiles`), runs no mutant, reads the committed report (`--out`, default `.reports/tsl/drt/mutation.json`) and exits 1 with a message naming both hashes and the regeneration command when they differ (exit 0 when equal; exit 2 on a missing or malformed report). It takes seconds.
  - `scripts/check-steps/86-drt-mutation-fresh.mjs` runs `--check-fresh` (title, `run()`, no tracked-file writes), so `pnpm check` fails on a stale report.
  - `tests/drt-mutation-fresh.test.ts` (classified in `vitest.config.ts` `SPAWNING_TESTS` if it spawns the script, per T-TRK-02 rule (d), or calls an exported pure function if it does not) pins: equal hash passes; a one-byte change to a corpus text fails with both hashes in the message; a missing report is exit 2.
  - **Policy this introduces, stated for the human reading the handoff:** after this task a change to the corpus text (a regenerated `lean/TsLeanCorpus/**`, i.e. a D-11 class artifact) must be accompanied by a regenerated `mutation.json` (about 6 hours). The gate therefore belongs to the same D-11 class as the digest: add `.reports/tsl/drt/mutation.json` and its generator to `.tasks/TRACKER.md` section 10 (generated) and to D-11's list of regenerated artifacts in the handoff for a planner to record. If that cost is judged too high, the fallback recorded here is to make the step a warning outside a CI/nightly profile; do not drop the check silently.

## Instructions
1. Claim only when the tracker shows every `depends_on` entry `done` (the corpus text is then final for the programme). Rebase on `main`; confirm `node scripts/gen-corpus-lean.mjs --check` is clean (the corpus is regenerated, not stale).
2. Run `node scripts/drt-mutation.mjs --jobs 3 --out .tmp/mut-a.json`, then a second run to `.tmp/mut-b.json`, one heavy command at a time (PROTOCOL 14). Each is about 6 hours at `--jobs 3` on a loaded machine (the earlier "about 60 minutes" figure was for an idle machine and no longer holds); run them in the background and poll. The two outputs must be byte-identical (`cmp`).
3. Compare with the stale committed report and record in the handoff: new `corpus` hash; totals before and after (expected from T-BLT-13: equivalent 8 -> 6, outside-only +2, killed 234 unchanged, survived 0, score 100 %; later epics may move more, each difference explained or filed); the ids whose status changed.
4. Write the `--check-fresh` mode, the check step and the test (Deliverable 2) test-first: the step fails on the committed stale report before step 3 replaces it.
5. Copy `.tmp/mut-a.json` to `.reports/tsl/drt/mutation.json`; `node scripts/drt-mutation.mjs --check-fresh` exits 0. Commit; the handoff cites the counts.

## Tests replaced (deleted / moved)
- None. Kept unchanged: every test.

## Acceptance criteria
- [x] `node scripts/drt-mutation.mjs` exits 0 and `git diff --exit-code .reports/tsl/drt/mutation.json` is clean after the commit
- [x] two consecutive runs are byte-identical (`cmp`)
- [x] `node scripts/drt-mutation.mjs --check-fresh` exits 0 on the final tree and exits 1 on the pre-regeneration committed report (control recorded: both hashes printed)
- [x] `node scripts/check-steps/86-drt-mutation-fresh.mjs` passes; `pnpm exec vitest run tests/drt-mutation-fresh.test.ts tests/vitest-projects.test.ts` exits 0
- [x] Mutation proof for the gate: (M1) compare against a hard-coded constant -> KILLED by the one-byte-change row; (M2) hash a subset of the corpus files -> KILLED; (M3) treat a missing report as fresh -> KILLED by the exit-2 row
- [x] The handoff states the before/after totals and explains every status change (expected: `simplify:const-1:1` and `:3` from `survived (equivalent)` to `outside-only`)
- [x] `pnpm check` exits 0
- [x] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`)

## Pitfalls
- Do not edit the report by hand. Run one heavy command at a time (PROTOCOL 14). Do not kill other agents' processes to free the machine; wait or lower `--jobs`.
- The report is stale again the moment any later task changes the corpus text. That is why this task waits for the epic exits; a corpus-affecting task filed after this one must depend on it or carry its own regeneration.
- Do not make `--check-fresh` read anything but the corpus files and the committed report (no Lean, no mutants): it runs on every `pnpm check`.

## Out of scope
- Changing the mutation operators, the `EQUIVALENT` table or the corpus (other tasks; T-BLT-13 already removed its two false entries).
- Making the 6-hour run part of `pnpm check`: only the cheap hash comparison is.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-21T18:20Z · wf117-impl-T-RUN-07 · in-progress → review
- Did: `scripts/drt-mutation.mjs --check-fresh` (exported `checkFresh(root, out, prog)`, `DEFAULT_OUT`, `REGENERATE`): computes `digest(corpusFiles(root, prog))` exactly as a run writes the `corpus` field, reads only the corpus files and the report; exit 0 equal, 1 stale (both hashes and `node scripts/drt-mutation.mjs --jobs 3` in the message), 2 missing / not JSON / no 16-hex `corpus`. `scripts/check-steps/86-drt-mutation-fresh.mjs` runs it in process (`run({ root })`). Merge-gate row 54 in `spec/process/definitions-of-done.md` (EL-PROC-02 1.120), CCR-EL-348 in `spec/README.md` (1.353). `tests/drt-mutation-fresh.test.ts` (10 tests) added to `SPAWNING_TESTS` (membership-only hunk, §8: counts as inside touches). Branch rebased onto main 11a273ac4 (two plan-only commits; no conflict).
- Regeneration (Instructions 2, 3, 5): two full runs on this branch, one after the other: `node scripts/drt-mutation.mjs --jobs 3 --out .tmp/mut-a.json` → exit 0 (2026-12-19, ~4 h) and `--out .tmp/mut-b.json` → exit 0 (~4 h); summary line of each: `drt-mutation: 600 mutants: killed 413 (4 by the nightly profile), survived 0, equivalent 9, uncompared 171, outside-only 5, unreachable 2, stillborn 0, errors 0; score 100 %, kill rate 70.12 %`. `cmp .tmp/mut-a.json .tmp/mut-b.json` → identical. `cmp` against `main:.reports/tsl/drt/mutation.json` → identical: T-P4-28's reviewer had already committed the report of this corpus (446ed6ef9, corpus `27d3bc9b48cbc03a`), so the copy of `mut-a.json` changes no byte and the report is not in this branch's diff; `git diff --exit-code .reports/tsl/drt/mutation.json` → exit 0.
- Before / after (corpus `7c12d5afec6e30dd` at filing, 6a0ddbfe6 → `27d3bc9b48cbc03a` now). Totals before: 290 mutants, killed 234, survived 0, equivalent 8, uncompared 28, outside-only 18, unreachable 2, score 100 %. After: 600 mutants, killed 413 (4 nightly), survived 0, equivalent 9, uncompared 171, outside-only 5, unreachable 2, stillborn 0, errors 0, wrong/stale equivalence claims 0, score 100 %. Ids: 311 new (corpus modules and the 15 `post-*` mutants added since, by T-P4-*, T-RUN-11/12 and the epics), 1 gone (`apps/number-guard-erasure.ts#isBoundedValue:if-negate:1`, uncompared: the site no longer exists in the regenerated corpus). Status changes among the 289 shared ids: outside-only → killed 18 (T-P4-13's outside-only defect fixes, e.g. `field-path-shape.ts#isStrictPrefix:*`, `simplify-policy.ts#flattenOneAllOf:if-negate:0`); uncompared → killed 16 (`number-guard-erasure.ts#clampDepth:*`, `#isBoundedValue:*`, now comparable); survived (equivalent) → killed 3: `simplify-policy.ts#simplify:const-1:1` and `:3` (the task expected outside-only after T-BLT-13; the later outside-only fixes made the mutated `flattened[-1]` fail inside the model the same way Node does, so they are killed, not outside-only) and `model:nat-sub`. Equivalent set now: the 5 surviving old entries plus `group-by-head.ts#groupByHead:const+1:1`, `:const-1:1`, `:if-negate:1` and `workflow-effect-rows.ts#genRow:const+1:0` (new corpus modules, each argued in the `EQUIVALENT` register; `staleEquivalenceClaims` 0). Every `post-*` mutant (15) is killed.
- Acceptance:
  - `node scripts/drt-mutation.mjs` (two full runs above) → exit 0 both; `git diff --exit-code .reports/tsl/drt/mutation.json` → exit 0
  - `cmp .tmp/mut-a.json .tmp/mut-b.json` → identical
  - `node scripts/drt-mutation.mjs --check-fresh` → exit 0 (`.reports/tsl/drt/mutation.json is fresh (corpus 27d3bc9b48cbc03a)`). Control on pre-regeneration committed reports: `--check-fresh --out .tmp/pre-p428.json` (main da40bf234's report) → exit 1, `its corpus is 80a16bb81f6b1344, the current corpus is 27d3bc9b48cbc03a`; `--out .tmp/old-5d75a1c04.json` → exit 1, `09260e4eb1c41d03` vs `27d3bc9b48cbc03a`; `--out .tmp/nonexist.json` → exit 2
  - `node --input-type=module -e '…run()…' ./scripts/check-steps/86-drt-mutation-fresh.mjs` → exit 0; `pnpm exec vitest run tests/drt-mutation-fresh.test.ts tests/vitest-projects.test.ts` → exit 0, 2 files, 17 tests
  - Mutation proof (hand-applied, one at a time, `pnpm exec vitest run tests/drt-mutation-fresh.test.ts`, tree restored after each; all KILLED):
    - M1 `current` = hard-coded `"27d3bc9b48cbc03a"` → killed by "a one-byte change to a generated corpus file fails…" (+ equal-hash, program-source, `--out`, `main` rows)
    - M2 hash a subset (generated Lean only, program entries dropped) → killed by "a one-byte change to a source file of the synthetic backward program fails" and "the committed report of this repository is fresh" (+5)
    - M2b hash a subset (drop `B.lean`) → killed by "a one-byte change to a generated corpus file fails…" (+4)
    - M3 missing report → code 0 → killed by "a missing report is exit 2, never fresh" (+ step-86 stale/missing row, `--out`, `main`)
    - M4 not-JSON report → code 0 → killed by "a malformed report … is exit 2"
    - M5 16-hex `corpus` guard removed → killed by "a malformed report … is exit 2"
    - M6 stale → code 0 → killed by both one-byte rows, `main`, step-86 stale row
    - M7 stale message omits the committed hash → killed by both one-byte rows and `main`
    - M8 `main` ignores `--check-fresh` → killed by "main --check-fresh returns the exit code… builds and runs nothing"
    - M9 step 86 always returns 0 → killed by "check-step 86 fails on a stale report and on a missing one"
    - M10 step 86 ignores its `root` → killed by the same row
  - `node scripts/check-plan.mjs` → exit 0 (759 tasks valid, 18 warnings, trackers stale on the branch by design); `node .tasks/tracker.mjs` → exit 1 only for `.tasks/TRACKER.md is stale` (the shim treats a stale tracker as an error; stale on a branch by design, §2/§5; regenerated by the merge snippet)
  - `pnpm check` → implementer run under §7 exception (a) (diff touches `scripts/**`), on the rebased branch (7ce231185 + this commit's task-file change only), load 9.7–47.9 during the run: exit 0, `run-check: all steps passed`; vitest 606 files, 3 failed | 17566 passed: only the 3 KNOWN-FAILURE `evaluate-decision.differential` tests; `86-drt-mutation-fresh` ok (210 ms). baseline-only: yes. Line left unticked for the reviewer's §9 step 5 (solo, §7 exception (a)).
- Cheap gates / pre-review gate: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → `158 corpus files byte-identical`; `node scripts/check-plan.mjs --touches-diff T-RUN-07` → `7 changed path(s), all inside its touches on main`; `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0; no `packages/*` in the diff; every test of the changed script: `pnpm exec vitest run tests/drt-mutation*.test.ts tests/vitest-projects.test.ts` → 5 files, 84 tests passed.
- Policy for the human / a planner (Deliverables): from this merge a change to the corpus text (`lean/TsLeanCorpus/Apps/**`, or the synthetic backward program `packages/cli/test/support/drt-post-state-program.ts` sources) fails check-step 86 until `.reports/tsl/drt/mutation.json` is regenerated (`node scripts/drt-mutation.mjs --jobs 3`, about 4 h per run on this machine). Planner record requested: add `.reports/tsl/drt/mutation.json` (generator `node scripts/drt-mutation.mjs --jobs 3`, gate check-step 86) to D-11's regenerated-artifact list and to PROTOCOL §8's table / `.tasks/TRACKER.md` §10 (this task cannot: D-11's class is closed and needs a superseding decision; PROTOCOL is not in touches). Fallback, if the cost is judged too high: make step 86 a warning outside a CI/nightly profile; not dropped silently.
- Open: T-P6-54 (claimed; realm.8 local-time zone, touches `packages/translate/src/translation.ts`) will very likely change the generated corpus text; whichever of it and this task lands second must carry the regenerated report (if T-P6-54 merges first, this branch's step 86 fails on rebase and the reviewer regenerates per R4/R5). No other active task lists the report.
- Next: reviewer, solo (§7 exception (a), §9 step 5); the DRT-mutation sampling exception applies (the diff changes `scripts/drt-mutation.mjs`), but the change adds only the `--check-fresh` path, which enumerates no mutant.

### 2026-12-21T19:40Z · wf117-rev-T-RUN-07 · review → in-progress (changes requested)
- Reviewed (§9 steps 1 to 4) on branch head dd5df7371 (base 11a273ac4). Step 1: diff inside touches (`check-plan --touches-diff T-RUN-07` → 7 paths, all inside; the `SPAWNING_TESTS` hunk is membership-only); tracker diff empty; the `scripts/drt-mutation.mjs` diff adds only the `--check-fresh` path (no mutant operator, no `EQUIVALENT` entry), so the DRT-mutation sampling exception for a full re-run does not apply. The deviation "report unchanged, already regenerated by T-P4-28" is reproduced: `cmp .tmp/mut-a.json .tmp/mut-b.json` identical, `cmp .tmp/mut-a.json .reports/tsl/drt/mutation.json` identical, `git diff --exit-code main -- .reports/tsl/drt/mutation.json` → 0; `gen-corpus-lean --check` → 158 byte-identical. The status-change account is reproduced against the filing-time report (6a0ddbfe6): 311 new ids, 1 gone (`number-guard-erasure.ts#isBoundedValue:if-negate:1`), outside-only→killed 18, uncompared→killed 16, survived(equivalent)→killed 3; accepted.
- Step 2 (re-run): `--check-fresh` → exit 0 (corpus 27d3bc9b48cbc03a); controls on the committed reports of da40bf234, 5d75a1c04 and 6a0ddbfe6 → exit 1 each, both hashes and the regeneration command printed; missing `--out` → exit 2; `{"corpus":1}` → exit 2. Step 86 in-process → 0. `pnpm exec vitest run tests/drt-mutation-fresh.test.ts tests/vitest-projects.test.ts` → 17 passed. DRT-mutation sample not run in this pass (deferred to the re-review, which repeats step 2).
- Step 3 (reviewer probes, independent of M1 to M10; each run against `tests/drt-mutation*.test.ts`, tree restored and `cmp`-checked after each): `resolve(out)` instead of `resolve(root, out)` → KILLED (scratch-root rows); `--check-fresh` sets `list` → KILLED (main row); stale exit code 1→2 → KILLED (one-byte rows, main row); **`main` passes `DEFAULT_OUT` instead of `args.out` → SURVIVED (77/77 pass)**; **16-hex guard relaxed to `/^[0-9a-f]+$/` → SURVIVED (77/77)**; `checkFresh` ignores `prog` (uses the default program) → SURVIVED.
- Step 4 (cheap gates): `pnpm typecheck:packages` → 0; `check-front-hygiene` → ok; `check-plan.mjs` → 0; spec registries/links/ccr → 0.
- Findings (fix, then back to review):
  - [ ] F1 (survivor, a stated deliverable untested): the CLI's `--check-fresh --out <file>` is not pinned. With `main` calling `checkFresh(root, DEFAULT_OUT, prog)` every test passes, and then the acceptance's own control (`--check-fresh --out <pre-regeneration report>`) would print "fresh" and exit 0 on the default report: a false pass. Add a `main` row: `main(["--check-fresh", "--root", root, "--out", "other/m.json"], deps)` → 0 on a fresh `other/m.json` while the default report is missing, and → 1 on a stale one (message naming `other/m.json`).
  - [ ] F2 (survivor, the exit-2 contract): the "16-hex-digit `corpus`" guard's length is untested; relaxing it to any hex makes a short or long hex `corpus` exit 1 (stale) instead of 2 (malformed). Add malformed rows with a 15-hex and a 17-hex (or `"abc123"`) `corpus` expecting exit 2.
  - [ ] F3 (survivor, minor): `checkFresh`'s `prog` parameter is never exercised with a non-default program (`main(..., { program })` or `checkFresh(root, out, prog)`); either add a row where a custom program's digest differs from the default's, or record in the handoff why it is equivalent on every reachable input (the CLI always passes the default `program`).
- Re-review: steps 1 to 4 for the new diff, the finding-specific mutations above (F1 to F3 must be killed or justified), the §9 DRT-mutation sample (50 ids by `sha256("T-RUN-07" + id)`; no corpus file is in the diff), then solo §9 step 5 (§7 exception (a): `scripts/**`). Reminder: if T-P6-54 merges first and changes the corpus text, this branch must carry a regenerated report (R4/R5) before its full gate.

### 2026-12-21T19:40Z · wf117-impl-T-RUN-07 · in-progress → review (review findings F1 to F3 fixed)
- Did: three rows added to `tests/drt-mutation-fresh.test.ts` (10 → 13 tests); no change to `scripts/drt-mutation.mjs` or any other file. Branch base unchanged (11a273ac4); `main` has since moved by plan/docs/CI commits only (d17f023e4, 936e01033, ed00f322a, d9f7b89cc), so the reviewer's rebase is needed.
  - [x] F1: "main --check-fresh --out <file> checks that file, not the default report (review F1)": with the default report missing, `main(["--check-fresh","--root",root,"--out","other/m.json"], deps)` → 0 (the log names `other/m.json`); with the default report fresh and `other/m.json` stale, `main([... "--root", root])` → 0 and `main([... "--out","other/m.json"])` → 1, the error naming `other/m.json`, its hash and the current hash.
  - [x] F2: "a hex corpus of the wrong length (15, 17 or 6 digits) is malformed, exit 2, not stale (review F2)": `corpus` `0123456789abcde`, `0123456789abcdef0` and `abc123` → exit 2 each, message `16-hex-digit`.
  - [x] F3: "the digest is the one of the program passed in, not of the default program (review F3)": a stub program (`PROGRAM_SOURCES` = the first real source, `programLean` = one custom file) has a digest different from the default's; `checkFresh(root, DEFAULT_OUT, custom)` → 1 on the default-fresh report (naming the custom digest); after the report holds the custom digest, the custom program → 0 and the default → 1; `main(["--check-fresh","--root",root], { program: custom, … })` → 0 and without `program` → 1, so `main` passes `deps.program` through to the gate.
- Mutations (hand-applied with `sed` to `scripts/drt-mutation.mjs`, one at a time, run against `tests/drt-mutation*.test.ts` (4 files, 80 tests), file restored and `cmp`-checked after each; all KILLED, each by exactly 1 test):
  - F1 `main` calls `checkFresh(root, DEFAULT_OUT, prog)` → killed by the F1 row
  - F2 guard `/^[0-9a-f]{16}$/` → `/^[0-9a-f]+$/` → killed by the F2 row
  - F3 `checkFresh` computes `digest(corpusFiles(root))` (ignores `prog`) → killed by the F3 row
  - F3b `main` calls `checkFresh(root, args.out)` (drops `prog`) → killed by the F3 row
- Re-run (load 14.2 / 13.3 / 15.3):
  - `pnpm exec vitest run tests/drt-mutation*.test.ts tests/vitest-projects.test.ts` → exit 0, 5 files, 87 tests passed
  - `node --input-type=module -e '…run()…' ./scripts/check-steps/86-drt-mutation-fresh.mjs` → exit 0; `node scripts/drt-mutation.mjs --check-fresh` → exit 0 (`fresh (corpus 27d3bc9b48cbc03a)`)
  - cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0; `node scripts/check-plan.mjs --touches-diff T-RUN-07` → `7 changed path(s), all inside its touches on main`
  - `pnpm check`: not re-run. §7 exception (a) allows a second implementer run only to confirm the fix of a failure the first run found; the first run (previous entry) was baseline-only, and this round changes one test file. The acceptance line stays the reviewer's (solo §9 step 5).
- Open: unchanged from the first entry (T-P6-54 and the report; the planner record for D-11 / §8).
- Next: reviewer re-review per the change request (steps 1 to 4, the F1 to F3 mutations, the DRT-mutation sample, then solo §9 step 5).

### 2026-12-21T22:30Z · wf117-rev-T-RUN-07 · review → done (approved, solo)
- Re-review of the F1 to F3 round (§9 steps 1 to 5), from the task worktree. Step 1: the round's diff is one test file (3 rows) and the task file; whole diff 7 paths, `check-plan --touches-diff T-RUN-07` → all inside touches on main (the `SPAWNING_TESTS` hunk is membership-only); tracker diff empty; nothing in Out of scope touched (no mutant operator, no `EQUIVALENT` entry, report bytes unchanged vs main). Deviation "implementer full check not re-run" accepted: §7 exception (a) allows a second run only to confirm a failure fix, the round changed one test file, and this reviewer's solo full gate covers it.
- Step 2 (re-run, not trusting the log): `node scripts/drt-mutation.mjs --check-fresh` → exit 0 (`fresh (corpus 27d3bc9b48cbc03a)`); controls: `--out` = main 6a0ddbfe6's report → exit 1 (`7c12d5afec6e30dd` vs `27d3bc9b48cbc03a`, regeneration command printed), missing `--out` → exit 2, `{"corpus":"abc"}` → exit 2 (`16-hex-digit`); step 86 in process → 0; `git diff --exit-code main -- .reports/tsl/drt/mutation.json` → 0; `pnpm exec vitest run tests/drt-mutation-fresh.test.ts tests/vitest-projects.test.ts` → 2 files, 20 tests passed. drt-mutation: reviewer sampled 57 (policy 2026-12-01): (a) none (the diff changes no corpus file or mutant source), (b) 50 ids by `sha256("T-RUN-07" + id)` over the 600 `--list` ids, passed as `--only` (`apps/field-path-project.ts#projectRec:if-negate:1` also matches `:10`..`:16`, so 57 ran), `node scripts/drt-mutation.mjs --jobs 3 --out .tmp/rv2-sample.json --only …` → exit 0, `57 mutants: killed 36 (1 by the nightly profile), survived 0, equivalent 0, uncompared 21, …, errors 0; score 100 %`; every id's status equals the committed report's (57 compared, 0 disagree).
- Step 3 (reviewer mutations, hand-applied to `scripts/drt-mutation.mjs` one at a time, `pnpm exec vitest run tests/drt-mutation*.test.ts` (80 tests), restored and `cmp`/`git diff --quiet`-checked after each): F1 `main` → `checkFresh(root, DEFAULT_OUT, prog)` → KILLED (the F1 row); F2 `/^[0-9a-f]{16}$/` → `/^[0-9a-f]+$/` → KILLED (the F2 row); F3 `checkFresh` hashes `corpusFiles(root)` (ignores `prog`) → KILLED (the F3 row); F3b `main` → `checkFresh(root, args.out)` → KILLED (the F3 row); R5 stale message drops the report path → KILLED (one-byte row, F1 row). Survivors: 0. The first review's F1 to F3 findings are closed.
- Step 4 (cheap gates, on the rebased tree): `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 158 byte-identical; `gen-tsir-goldens.mjs --check` → 53 byte-identical; spec `check-registries && check-links && check-ccr` → 0 (345 registered, 345 cited).
- Step 5 (solo: §7 exception (a), the diff touches `scripts/**`; `train: solo`). Rebased onto main d9f7b89cc (clean); R4: the task lists no D-11 regenerated artifact (`mutation.json` is outside the class; `--check-fresh` → fresh after every rebase). Full gate: `pnpm check` on e46dd5a31 (load 16.6 at start, 4–9 during) → exit 0, `run-check: all steps passed`; vitest 606 files, 3 failed | 17569 passed: only the 3 KNOWN-FAILURE `evaluate-decision.differential` tests; `86-drt-mutation-fresh` ok (181 ms). baseline-only: yes.
- Main moved twice after the full run; per §9 step 3 "if main moved", targeted re-runs, no second full gate (the new commits touch no file of this diff except the append-only `spec/README.md` Change History cell):
  - T-P6-54 (60480e26b; packages cli/drt/front/translate/tsir, lean/TsLean, goldens, `vitest.config.ts` SPAWNING_TESTS, spec): rebase conflict in the append-only `spec/README.md` cell only; both entries kept, this task's renumbered 1.353 → 1.354. `--check-fresh` → still fresh (T-P6-54 leaves `lean/TsLeanCorpus/**` and the synthetic program's Lean unchanged, corpus 27d3bc9b48cbc03a). Re-ran: typecheck → 0, gen-corpus-lean/gen-tsir-goldens `--check` → byte-identical, cheap gates → 0, and `npx vitest run packages/cli packages/drt packages/front packages/translate packages/tsir tests/drt-mutation-fresh.test.ts tests/drt-mutation-post-state.test.ts tests/drt-mutation-survivors.test.ts tests/vitest-projects.test.ts` → exit 0, 504 files, 16006 tests passed.
  - T-P4-29 / T-P5-19 claim (fd9001e7a; spec and plan files only): conflict again in the `spec/README.md` cell only; both kept, this task's entry renumbered to 1.355 (Revision 1.355). Re-ran spec gates → 0 (345/345), `check-plan` → 0, `--touches-diff` → all inside, `--check-fresh` → fresh.
- hubs: none held. CCR-EL-348 unchanged (number reserved at claim; register entry now at revision 1.355).
- Open (for a planner, carried from the implementer): record `.reports/tsl/drt/mutation.json` (generator `node scripts/drt-mutation.mjs --jobs 3`, gate check-step 86) in D-11 / PROTOCOL §8 via a superseding decision; any later corpus-text change must carry a regenerated report.
- Verdict: approved (solo). Status done; merged by the §9 merge snippet.
