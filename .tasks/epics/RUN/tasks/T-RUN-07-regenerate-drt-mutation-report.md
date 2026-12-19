---
id: T-RUN-07
title: "Regenerate the committed DRT mutation report once the corpus text is final (stale since T-OUT-01), and gate its staleness"
phase: RUN
lane: drt
status: in-progress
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
- [ ] `node scripts/drt-mutation.mjs` exits 0 and `git diff --exit-code .reports/tsl/drt/mutation.json` is clean after the commit
- [ ] two consecutive runs are byte-identical (`cmp`)
- [ ] `node scripts/drt-mutation.mjs --check-fresh` exits 0 on the final tree and exits 1 on the pre-regeneration committed report (control recorded: both hashes printed)
- [ ] `node scripts/check-steps/86-drt-mutation-fresh.mjs` passes; `pnpm exec vitest run tests/drt-mutation-fresh.test.ts tests/vitest-projects.test.ts` exits 0
- [ ] Mutation proof for the gate: (M1) compare against a hard-coded constant -> KILLED by the one-byte-change row; (M2) hash a subset of the corpus files -> KILLED; (M3) treat a missing report as fresh -> KILLED by the exit-2 row
- [ ] The handoff states the before/after totals and explains every status change (expected: `simplify:const-1:1` and `:3` from `survived (equivalent)` to `outside-only`)
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`)

## Pitfalls
- Do not edit the report by hand. Run one heavy command at a time (PROTOCOL 14). Do not kill other agents' processes to free the machine; wait or lower `--jobs`.
- The report is stale again the moment any later task changes the corpus text. That is why this task waits for the epic exits; a corpus-affecting task filed after this one must depend on it or carry its own regeneration.
- Do not make `--check-fresh` read anything but the corpus files and the committed report (no Lean, no mutants): it runs on every `pnpm check`.

## Out of scope
- Changing the mutation operators, the `EQUIVALENT` table or the corpus (other tasks; T-BLT-13 already removed its two false entries).
- Making the 6-hour run part of `pnpm check`: only the cheap hash comparison is.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
