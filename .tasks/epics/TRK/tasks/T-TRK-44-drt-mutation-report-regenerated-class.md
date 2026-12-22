---
id: T-TRK-44
title: "Record the DRT mutation report (`.reports/tsl/drt/mutation.json`, generator `scripts/drt-mutation.mjs`, gate check-step 86) in the D-11 regenerated class, or rule it out, by a superseding decision"
phase: TRK
lane: process
status: done
owner: wf124-impl-T-TRK-44
claimed_at: 2026-12-22T03:10Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - ".tasks/decisions/D-22-drt-mutation-report-class.md"
  - "scripts/check-plan.mjs"
  - "tests/check-plan.test.ts"
  - ".plan/PROTOCOL.md"
  - ".tasks/README.md"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
ccr: null
decision: [D-11, D-14]
findings: [T44]
fulfils: []
relates: [T-RUN-07, T-RUN-EXIT, T-TRK-40, T-P4-28]
---

# T-TRK-44 — Record the DRT mutation report in the regenerated class, or rule it out (superseding decision)

> **Filed 2026-12-21 under PROTOCOL §6 step 5** by `wf120-impl-T-RUN-EXIT` on `main`, carrying the open item of T-RUN-07 (implementer and reviewer handoffs, "Open (for a planner)"). **Checked first (V8/V10):** `scripts/check-plan.mjs`, `tests/check-plan.test.ts` and `.plan/PROTOCOL.md` are listed by the open tasks T-TRK-10, T-TRK-20 and T-TRK-21 (all `todo`); T-TRK-10 gains a `depends_on` edge on this task in the filing commit, and T-TRK-20 and T-TRK-21 already depend on T-TRK-10. `.tasks/README.md` is listed by T-TRK-10 only. No `claimed`, `in-progress` or `review` task lists any of the five paths. T-TRK-EXIT depends on this task. It does not block T-RUN-EXIT (the RUN gate measures the report; this task only classifies it).

## Goal
A decision `D-22` says whether `.reports/tsl/drt/mutation.json` is a D-11 regenerated artifact. If it is, the report joins `REGENERATED` in `scripts/check-plan.mjs`, PROTOCOL §8's table and the `.tasks/README.md` regenerated row, with generator `node scripts/drt-mutation.mjs --jobs 3` and staleness gate check-step 86 (`--check-fresh`). If it is not, D-22 says why and what rule a corpus-text change follows instead.

## Why
- T-RUN-07 added check-step 86 (`scripts/check-steps/86-drt-mutation-fresh.mjs`, `node scripts/drt-mutation.mjs --check-fresh`). Since its merge (82708ab17), any change to the corpus text (`lean/TsLeanCorpus/Apps/**`, or the sources of the synthetic backward program `packages/cli/test/support/drt-post-state-program.ts`) fails `pnpm check` until the report is regenerated (about 4 h per run on this machine at `--jobs 3`).
- The report is not in D-11's closed class, so §3 rule 4 treats it as an ordinary exclusive file, and R1 to R5 (list it, name the generator, the reviewer regenerates after rebase) do not apply to it. D-11 is closed: a new entry needs a superseding decision, as D-14 was for the generality census (T-TRK-40). T-RUN-07 could not record it (PROTOCOL and D-11 were outside its touches) and asked a planner to.
- The class conditions need a ruling, not a copy: the report is a deterministic function of committed inputs (two runs `cmp`-identical, T-RUN-07 and T-RUN-EXIT) and its generator runs offline in the repo, but step 86 compares only the corpus hash, not the report bytes, and the generator costs hours, not seconds. D-11 R4 (the reviewer regenerates after a rebase) would then put a 4 h run on every rebase that changes the corpus text.

## Findings addressed
- T44 (new): closed in full.

## Decision
- D-11 (the regenerated class; closed, entries only by a superseding decision) and D-14 (the precedent: a report enters the class only in the change that adds its gate). This task writes D-22.

## Read first
- `.tasks/epics/RUN/tasks/T-RUN-07-regenerate-drt-mutation-report.md`: Deliverables ("Policy this introduces"), the implementer's "Policy for the human / a planner" and the reviewer's "Open" lines.
- `.tasks/decisions/D-11-regenerated-artifacts.md`, `.tasks/decisions/D-14-shared-generated-reports.md`.
- `scripts/check-plan.mjs` `REGENERATED`; `tests/check-plan.test.ts` "lists exactly the seven regenerated globs of D-11 and D-14 and names each glob and generator in §8".
- `.plan/PROTOCOL.md` §8 "Regenerated artifacts" and §9 step 2 "DRT mutation sampling"; `scripts/check-steps/86-drt-mutation-fresh.mjs`.

## Deliverables
- `.tasks/decisions/D-22-drt-mutation-report-class.md`: the ruling, decided by the agent panel on the owner's behalf (standing instruction, 2026-12-02), with the options weighed (join the class with R4 relaxed to "the train or a dedicated job regenerates"; stay exclusive with a `depends_on` rule for corpus-text tasks; step 86 a warning outside a nightly profile, T-RUN-07's recorded fallback).
- If the ruling admits the report: the `REGENERATED` entry, the test row updated to eight globs, the PROTOCOL §8 table row (generator, gate), and the `.tasks/README.md` regenerated-artifacts row.
- If it does not: the PROTOCOL §8 note naming the report as exclusive and the rule a corpus-text task follows.

## Instructions
1. Write D-22 first (status Decided, with the panel record), then make the code and the documents say the same.
2. `node scripts/check-plan.mjs` and `npx vitest run tests/check-plan.test.ts` exit 0.

## Tests replaced (deleted / moved)
- **New at the interface:** none, or the updated `REGENERATED` row of `tests/check-plan.test.ts`.
- **Deleted:** none. **Kept unchanged:** `tests/drt-mutation-fresh.test.ts` and check-step 86.

## Acceptance criteria
- [x] `.tasks/decisions/D-22-drt-mutation-report-class.md` exists, is Decided, and names the report, its generator and check-step 86
- [x] `node scripts/check-plan.mjs` exits 0; `npx vitest run tests/check-plan.test.ts` exits 0
- [x] PROTOCOL §8 and `.tasks/README.md` agree with D-22 (`rg -n 'drt/mutation.json' .plan/PROTOCOL.md .tasks/README.md`)
- [x] `pnpm check` exits 0 (§7 exception (a): the diff touches `scripts/**`)

## Pitfalls
- Do not change `scripts/drt-mutation.mjs`, the report or check-step 86 here.
- Do not soften step 86 without D-22 saying so.

## Out of scope
- Regenerating the report.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-22T04:23Z · wf122-impl-T-TRK-44 · in-progress → review
- Did: wrote D-22. Ruling: `.reports/tsl/drt/mutation.json` is **not** a D-11 regenerated artifact. It fails condition 2 (a run takes hours), meets condition 3 only in part (step 86 compares the corpus digest, not the content), and condition 1 is not guaranteed (wall-clock `div?` outcomes in 5 mutants). It stays exclusive, with rules M1 to M5 for a task that changes the corpus text. PROTOCOL §8 has the note, the `.tasks/README.md` regenerated row names the exclusion, and the `REGENERATED` comment in `scripts/check-plan.mjs` cites D-22 (comment only: no behaviour change, the list stays at seven globs). Two tests added to `tests/check-plan.test.ts`. `scripts/drt-mutation.mjs`, the report and check-step 86 are untouched.
- Acceptance:
  - D-22 exists with `status: decided` and names the report, its generator and check-step 86.
  - `node scripts/check-plan.mjs` → exit 0; `npx vitest run tests/check-plan.test.ts` → exit 0, 221 passed (219 before the edit).
  - `rg -n 'drt/mutation.json' .plan/PROTOCOL.md .tasks/README.md` → `.plan/PROTOCOL.md:219`, `.tasks/README.md:103`, both saying what D-22 says.
  - `pnpm check` exits 0: deferred to §9 step 5 (left unticked). Implementer run under §7 exception (a), once, detached, load 21 at start: exit 0, "all steps passed"; vitest 17634 passed, 3 failed, all the known `evaluate-decision.differential` failures.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs --touches-diff T-TRK-44` → 0 (6 paths, all inside); check-step `10-plan-lint` alone → ok; `node scripts/drt-mutation.mjs --check-fresh` → 0 (corpus 27d3bc9b48cbc03a); `npx vitest run tests/check-plan.test.ts tests/vitest-projects.test.ts` → 228 passed. No package touched.
- Tree: 00a63d60ef77b6fc9f4b2833ada54f718c1ad709 (before this entry); base 0d14d8c3b.
- Baseline-only: yes.
- Probes (`mutation → killing test`, `tests/check-plan.test.ts`, each restored with `git checkout`): 4/4 killed.
  - M1 add the report to `REGENERATED` → "does not exempt the DRT mutation report, which stays exclusive (D-22)" and "lists exactly the seven regenerated globs …".
  - M2 widen the generality glob to `.reports/tsl/**` → the same two, and "exempts the generality census (D-14) but not the qadi census …".
  - M3 delete the PROTOCOL §8 note → "names the DRT mutation report in §8 as outside the regenerated class …".
  - M4 the note says "shared" instead of "exclusive" → the same test.
- Regenerated artifacts: unchanged. Hubs: none held.
- Flakes: none.
- Deviations:
  1. **No agent panel met.** The Deliverables ask for a panel ruling with its record; this agent had no tool to convene one. D-22 says so (`decided_by`, "Panel record"). The ruling keeps the status quo and relaxes no gate. The reviewer judges it independently, or asks the orchestrator for a panel.
  2. D-22 supersedes nothing: the class was not extended, so D-11 and D-14 stand.
- Open: T-P2-138 (claimed) amended its `touches` with the report on `main` (65792e70f) while this task ran. Under D-22 it holds the report exclusively and its implementer runs the generator once (M2, M3). Its task file was not edited here.
- Next: reviewer, solo (§7 exception (a), §9 step 5).

### 2026-12-22T04:24Z · wf122-rev-T-TRK-44 · review → blocked
- Verdict: BLOCKED by a decision (§10), not approved. Reviewed head 7e2caee54 (tree f5cdaccf09fc3fad0d362e887ef1a07df487378e), base a6443ee17. The technical content passes; the authority for the ruling is missing.
- Blocker: the Deliverables require D-22 to be "decided by the agent panel on the owner's behalf", and Instruction 1 requires "status Decided, with the panel record". No panel met: D-22 says one agent decided. The owner's delegation is to a multi-agent panel, and one reviewer is not a panel, so approval here would not supply it. The "status quo" argument covers only the class staying closed. M1 to M5 and the PROTOCOL §8 note are new binding rules (who runs an hours-long generator, when a rebase voids it, what the train does). The reviewer cannot convene a panel either.
- Unblocking condition: the orchestrator convenes a panel (or the owner rules) on Options A, B and C of D-22. Then:
  - [ ] D-22 `decided_by` and "Panel record" cite that panel (run id, members, dissents) or the owner's ruling;
  - [ ] if the answer differs from Option B or M1 to M5, D-22, PROTOCOL §8, `.tasks/README.md`, the `check-plan.mjs` comment and the two tests follow it;
  - [ ] status back to `review`; acceptance line 1 (unticked here) is ticked again.
- Reviewer's input to the panel, not a ruling: Option B looks right. Facts checked: `timeoutMs: 5000` and `div?` in the DRT code; five `outside-only` mutants with `div?` (4 iterative-role-names, 1 volume-quote); 600 mutants; about 4 h at `--jobs 3` and 2 h 15 min at `--jobs 6` per the T-RUN-07 and RUN-exit records; step 86 compares only the corpus digest; T-P2-138 is the only other open task that lists the report.
- Acceptance: `node scripts/check-plan.mjs` → 0; `npx vitest run tests/check-plan.test.ts` → 0, 221 passed; the `rg` line finds the rule in both files, and they agree with D-22; `pnpm check` → not run (§9 step 5 is only for an approval).
- Cheap gates: `pnpm typecheck:packages` → 0; `check-front-hygiene` → 0; `--touches-diff T-TRK-44` → 0 (6 paths); tracker diff empty; check-steps 10 and 86 → ok. Report, generator and check-steps unchanged.
- Probes (6 run, 2 killed, 4 survived, each restored): exempt the report through `APPEND_ONLY` → killed; the note names check-step 88 → killed. Survivors, all in rule prose: the generator gains `--only x`; "the train regenerates"; the implementer "never" runs it; `.tasks/README.md` says the report **is** in the class. Not blocking; when the text is next edited, a README assertion in the D-22 test would close the last one.
- Baseline-only: not applicable (no full run). Regenerated artifacts: unchanged. Flakes: none.
- Deviations: 1 (no panel) not accepted, it is the blocker; 2 (supersedes nothing) accepted if the panel keeps Option B.
- Open: T-TRK-10 waits on this task. T-P2-138 is not affected: the report is exclusive under §3 rule 4 and step 86 is strict on `main` today, whatever D-22 says.
- Next: after the panel, a short re-review of the new diff, then solo (§7 exception (a)).

### 2026-12-22T08:11Z · wf124-impl-T-TRK-44 · blocked → in-progress → review
- Unblocked: the panel met. Workflow run wf_5aace77a-2e9, 2026-12-22, three independent judges (soundness, throughput, consistency), convened by the orchestrator: **Option B, 3 to 0**, with M1 to M5 amended.
- Reviewer checklist:
  - [x] D-22 `decided_by` and "Panel record" cite the panel: run id, judges, votes, where they differ, the soundness dissent on M4 with its risk, and the risks each judge recorded.
  - [x] D-22 M1 to M5, PROTOCOL §8, `.tasks/README.md`, the `check-plan.mjs` comment and the tests follow the amended ruling. D-22's "Demand is low" sentence is qualified, and its second Open risks row now records a residual risk (the §9 exceptions apply only when the full run is an acceptance command).
  - [x] status `review`; acceptance line 1 ticked.
- Tests: the §8 test now pins one or more clauses of each of M1 to M5; a new test pins the `.tasks/README.md` row (the reviewer's fourth survivor).
- Filed: **T-TRK-45** (finding T45) on `main`, 659921aea: `--check-fresh` enforces the M5 fields and id completeness, and `--only` refuses the default `--out`. Edges: it depends on T-TRK-44 and T-P2-138; T-TRK-10 and T-TRK-EXIT depend on it. Reproduced before filing: `node scripts/drt-mutation.mjs --only no-such-id --out .tmp/partial.json` → exit 0 with 0 mutants, then `--check-fresh --out .tmp/partial.json` → "is fresh", exit 0.
- Acceptance (branch rebased onto 659921aea, no conflict; tree before this entry 0eb90a890e8c6845d85d500d10850611066fe22e):
  - `npx vitest run tests/check-plan.test.ts` → 221 passed before the PROTOCOL edit, 222 after; `node scripts/check-plan.mjs` → exit 0 (766 tasks valid).
  - `rg -n 'drt/mutation.json' .plan/PROTOCOL.md .tasks/README.md` → PROTOCOL line 219, README line 103, both agreeing with D-22.
  - `pnpm check` exits 0: deferred to §9 step 5. Not re-run here: the one implementer run of §7 exception (a) is recorded in the first entry (before this rebase and these edits), and it had no failure to confirm a fix for. Since then `scripts/**` changed in comment text only.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs --touches-diff T-TRK-44` → 0 (6 paths, all inside); check-steps `10-plan-lint` and `86-drt-mutation-fresh` → ok; `npx vitest run tests/check-plan.test.ts tests/vitest-projects.test.ts tests/drt-mutation-fresh.test.ts` → 242 passed. Load 16.3. No package touched.
- Probes (`mutation → killing test`, `tests/check-plan.test.ts`, each restored): 13/13 killed.
  - README: report "is in it"; `--out` optional; "may commit a partial" run → "says in the .tasks README regenerated row …" (3).
  - PROTOCOL §8: exit 2 is fresh; amend after the generator; implementer "never" commits; "any generator exit"; "a merge train runs the generator"; "or a hand merge"; "or with `--only`"; `selection` anything; "shared" for "exclusive" → "names the DRT mutation report in §8 …" (9).
  - `REGENERATED` gains the report → "does not exempt the DRT mutation report …" and "lists exactly the seven regenerated globs …" (1).
- Regenerated artifacts: unchanged; the report, its generator and check-step 86 are untouched. Hubs: none held. Flakes: none.
- Deviations: none open; the first entry's deviation 1 (no panel) is resolved. The demand figure in D-22 (37 commits) is this agent's own `git log` count over slightly different paths than the judge's "about 30"; both are given.
- Next: reviewer, short re-review of the new diff, then solo (§7 exception (a), §9 step 5).

### 2026-12-22T09:19Z · wf124-rev-T-TRK-44 · review → done
- Verdict: **approved**, solo (§7 exception (a)). Reviewed head bc226d098 (tree 7779c025ae98e4a375036c707208593e89c95a99), base 659921aea.
- The blocker is resolved. Checked against the panel's own result file, not the handoff: run wf_5aace77a-2e9 holds three votes (soundness, throughput, consistency), all for Option B. D-22's vote table, the "Where the judges differ" notes, the M4 dissent with its path list and cost, and the recorded risks match it. The amended M1 to M5 agree in D-22, PROTOCOL §8 and the `.tasks/README.md` row.
- Facts re-measured: the report has 600 mutants, `--list` enumerates 600; `selection` `[]`, `profile` `pr`, 200 cases, `errors` 0, `survived` 0; five mutants carry `div?` (4 iterative-role-names, 1 volume-quote); 86 commits since 2026-12-10 on the harness and model paths; T-P2-138 is the only other active task that lists the report. My `git log` count of corpus commits is 36 where D-22 says 37 (date bounds); not material.
- T-TRK-45 on `main` (659921aea): finding row, epic README, T-TRK-10 and T-TRK-EXIT edges present; it covers the M5 gap.
- Acceptance: `node scripts/check-plan.mjs` → 0; `npx vitest run tests/check-plan.test.ts` → 0, 222 passed; the `rg` line → PROTOCOL 219, README 103; D-22 exists, decided, names the report, its generator and check-step 86; `pnpm check` → **exit 0**, "all steps passed", vitest 17657 passed, 3 failed (the known `evaluate-decision.differential` tests). Load 21.8 at start, up to 38 during the run.
- Baseline-only: yes.
- Cheap gates: `pnpm typecheck:packages` → 0; `check-front-hygiene` → 0; `--touches-diff T-TRK-44` → 0 (6 paths); tracker diff empty; check-steps 10 and 86 → ok; `vitest-projects`, `drt-mutation-fresh`, `drt-mutation-survivors` → 37 passed.
- Probes (`tests/check-plan.test.ts`, each restored): 10 run, 6 killed, 4 survived.
  - Killed: M1 line deleted; the note names step 88; the README clause removed; the README says "commits no" run; the report in `APPEND_ONLY`; `.reports/tsl/drt/**` in `REGENERATED`.
  - Survived, all clauses of PROTOCOL §8 prose: M2 "depends_on that task and block" dropped; M3 the repeat sentence dropped; M4 "a red step 86 stays on the train"; M5 "any agent writes the report". Accepted: D-22 records that the tests pin the main clauses, not every sentence, and the list behaviour is covered. T-TRK-45 edits this note and its test and can pin them then.
- Deviations: accepted. No second implementer full run (this run covers it); T-TRK-45 cites D-11 and D-14 in front matter because D-22 was not on `main` at filing.
- After the full run `main` moved by one plan commit (86205ad23: a new `.plan` task file and the tracker). Rebased without conflict; re-ran `check-plan`, `tests/check-plan.test.ts`, typecheck and `--touches-diff` → all 0.
- Regenerated artifacts: none listed, none changed. Hubs: none held. Flakes: none.
- Open: none beyond T-TRK-45.
