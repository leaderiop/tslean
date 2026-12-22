---
id: D-22
title: "Is the DRT mutation report `.reports/tsl/drt/mutation.json` a D-11 regenerated artifact, now that check-step 86 fails when its corpus digest is stale?"
status: decided
decided_by: "wf122-impl-T-TRK-44 (a single agent, not a panel: see Panel record)"
date: 2026-12-22
epics: [TRK, RUN]
adrs: [ADR-EL-013, ADR-EL-014]
reopens: []
human_gate: null
---

# D-22 — The DRT mutation report stays outside the D-11 class: an exclusive file, run once by the task that changes the corpus text

> Closes finding T44. It applies D-11's admission test, as D-14 did, to one more report. The answer is **no**, so D-11's closed list and D-14 are unchanged, and nothing is superseded.

## Question

T-RUN-07 added check-step 86 (`scripts/check-steps/86-drt-mutation-fresh.mjs`, `node scripts/drt-mutation.mjs --check-fresh`). A change to the corpus text now fails `pnpm check` until `.reports/tsl/drt/mutation.json` is regenerated with `node scripts/drt-mutation.mjs --jobs 3`. T-RUN-07 asked a planner to record the report in the D-11 class, or to say what rule applies instead. As long as nothing says so, a corpus-text task has no rule for who runs the generator, when, and what a rebase does to the result.

## Constraints

- D-11's three conditions are the test, and the class is closed. A report that fails a condition stays exclusive, whatever the parallelism cost (D-14).
- PROTOCOL §11 rule 4: a gate is never weakened to get green.
- D-21 leaves DRT harness mutation running; the load-24 guard (§14) applies to it.

## Findings (`main` @ 0d14d8c3b, 2026-12-22)

| D-11 condition | Verdict | Evidence |
|---|---|---|
| 1. A pure, deterministic function of committed inputs | **not guaranteed** | Full runs were `cmp`-identical (T-RUN-07 twice; T-RUN-EXIT implementer, at a 1-minute load between 4 and 55, and reviewer). But each case has a wall-clock limit (`timeoutMs: 5000`, `packages/cli/src/commands/drt.ts`), and a Lean timeout is recorded as `div?`. Five `outside-only` mutants of the committed report carry `div?` counts (four in `iterative-role-names.ts`, one in `volume-quote.ts`). This is D-14's objection to `pr.json`. |
| 2. An offline in-repo generator within `pnpm check`'s budget | **fails** | It is offline and in the repository, but a full run (600 mutants) took about 4 h at `--jobs 3` (T-RUN-07) and about 2 h 15 min at `--jobs 6` (T-RUN-EXIT). |
| 3. A `pnpm check` gate that fails when it is stale | **partial** | Step 86 compares only the `corpus` digest: `lean/TsLeanCorpus/Apps/*.lean`, the synthetic backward program's sources and its generated Lean. It does not see a hand-edited total, or a change of the mutant list, the `EQUIVALENT` register, the DRT harness or `lean/TsLean/**`. |

Demand is low. Of the open tasks in both roots, one (T-P2-138) lists `lean/TsLeanCorpus/**`; it added the report to its `touches` the same day (65792e70f).

## Options considered

### Option A — Join the class, with R4 relaxed ("the train or a dedicated job regenerates")

The report enters `REGENERATED`, and two corpus-text tasks may run in parallel.
- For: no serialisation on the report, and one run could cover a train of up to four branches.
- Against: it admits a file that fails condition 2 and meets 1 and 3 only in part, so the class would no longer mean "cheap to recreate, and any wrong byte is caught". R5 ("a diff the generator does not reproduce fails its gate") would be false for it. The train would hold `main` for hours per run, and a surviving mutant would first appear on the train, after review, with no single task to own it.

### Option B — Stay exclusive, with a rule for corpus-text tasks (chosen)

The report is an ordinary file under §3 rule 4. The task that changes the corpus text lists it, runs the generator once and reads its own survivors.
- For: no gate or class rule changes. A survivor is found by the task that caused it, before review.
- Against: corpus-text tasks run one after another, and each pays for a run.

### Option C — Step 86 becomes a warning outside a nightly profile (T-RUN-07's recorded fallback)

- For: no run per task.
- Against: it weakens a gate that was added because the report had silently gone stale (§11 rule 4), and nothing would oblige anyone to regenerate it. The measured cost does not force this.

## Decision

**Option B.** `.reports/tsl/drt/mutation.json` (generator `node scripts/drt-mutation.mjs --jobs 3`, freshness gate check-step 86) is **not** a regenerated artifact. It is not in `REGENERATED`, R1 to R5 do not apply to it, and check-step 86 stays an error. A task that changes the corpus text follows these rules:

- **M1 (what counts).** The corpus text is what step 86 hashes: `lean/TsLeanCorpus/Apps/*.lean`, the sources of the synthetic backward program (`PROGRAM_SOURCES` of `packages/cli/test/support/drt-post-state-program.ts`) and the Lean generated from them. `node scripts/drt-mutation.mjs --check-fresh` decides, in under a second: exit 1 means the task changed it.
- **M2 (touches).** Such a task lists the report in its `touches` on `main`, when it is filed or by a §6 step 3 amendment before it commits the report. The report is exclusive under §3 rule 4, so two such tasks are never active together. If two open tasks are known to need it, a `depends_on` edge orders them (V8 requires one between `.tasks` tasks). A task that leaves the corpus text unchanged does not list it.
- **M3 (who runs it, and when).** The implementer runs the full generator **once**, on the final branch rebased onto `main`, under the §14 load guard, and commits the output. The handoff cites the summary line and explains every survivor and every status change of an existing mutant id. The task's acceptance names the generator and `--check-fresh`.
- **M4 (review and rebase).** The reviewer applies "DRT mutation sampling" (§9 step 2) unchanged, with its exceptions. After a rebase, `--check-fresh` decides: exit 0, the run stands; exit 1, the branch goes back as *changes requested* and the generator is run again. A merge train never regenerates the report: a conflict on it, or a red step 86, takes the branch off the train (§9.1).
- **M5 (never hand-edit).** The report, its `corpus` field included, is written only by the generator with no `--only`. Step 86 cannot detect a hand edit, so the reviewer's sample is what checks the content.

## Rationale

The class is useful because membership is a promise: a lost or conflicting copy is recreated in seconds, and the gate catches any wrong byte. This report keeps neither half. Exclusivity costs little while one open task changes the corpus text, and it puts the run where its result is useful, with the author of the change.

## Panel record

The task file asks for a ruling by an agent panel. The implementer had no tool to convene one, so **no panel met**: one agent weighed the three options above. The ruling keeps the status quo (the class stays closed, step 86 stays strict), so it relaxes no owner decision. The task's reviewer is the first independent judge of it. The orchestrator or the owner may convene a panel, and a different answer is recorded as a superseding decision.

## Consequences for the plan

- PROTOCOL §8 gains a note under the regenerated-artifacts table, and `.tasks/README.md` names the exclusion. The `REGENERATED` comment in `scripts/check-plan.mjs` points here; the list stays at seven globs.
- `tests/check-plan.test.ts` pins the exclusion: a shared report needs an ordering edge, and §8 names the report, its generator and step 86.
- T-P2-138 (claimed) already lists the report (65792e70f), so it holds it exclusively (M2) and owes the run of M3. This decision edits no other task.
- No spec, ADR or CCR change: merge gate 54 already describes step 86.

## Verification

- `node scripts/check-plan.mjs` and `npx vitest run tests/check-plan.test.ts` exit 0.
- `rg -n 'drt/mutation.json' .plan/PROTOCOL.md .tasks/README.md` finds the rule in both files.

## Open risks

| Risk | Mitigation |
|---|---|
| Corpus-text tasks queue up behind the report. | Reopen this decision when three or more open tasks list it. Admission would need a run within `pnpm check`'s budget, no wall-clock outcome, and a gate over the report's content. |
| The report goes stale with step 86 green (harness, mutant list or `lean/TsLean/**` changed). | §9's exceptions already require the full command from the reviewer of such a diff, and from every phase or epic exit. |
