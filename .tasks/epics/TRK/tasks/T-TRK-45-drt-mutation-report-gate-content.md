---
id: T-TRK-45
title: "Make `drt-mutation.mjs --check-fresh` (check-step 86) refuse a partial, non-default or failed DRT mutation report, and make `--only` refuse the default `--out`"
phase: TRK
lane: process
status: done
owner: wf128-impl-T-TRK-45
claimed_at: 2026-12-22T16:51Z
size: M
priority: normal
depends_on: [T-TRK-44, T-P2-138]
human_gate: null
touches:
  - "scripts/drt-mutation.mjs"
  - "scripts/check-steps/86-drt-mutation-fresh.mjs"
  - "tests/drt-mutation-fresh.test.ts"
  - "tests/drt-mutation-post-state.test.ts"
  - "tests/check-plan.test.ts"
  - ".plan/PROTOCOL.md"
  - ".tasks/decisions/D-22-drt-mutation-report-class.md"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
ccr: CCR-EL-358
decision: [D-11, D-14]
findings: [T45]
fulfils: []
relates: [T-RUN-07, T-RUN-EXIT, T-P4-28]
---

# T-TRK-45 — `--check-fresh` checks what the report is, not only its corpus digest

> **Filed 2026-12-22 under PROTOCOL §6 step 5** by `wf124-impl-T-TRK-44` on `main`. The soundness judge of the D-22 panel (workflow run wf_5aace77a-2e9) asked for it as a follow-up, not a blocker of T-TRK-44. **Checked (V8/V10):** T-P2-138 (`claimed`) lists `scripts/drt-mutation.mjs`, so this task depends on it; T-TRK-44 (active) lists `tests/check-plan.test.ts`, `.plan/PROTOCOL.md` and D-22, so this task depends on it; T-TRK-10 lists `tests/check-plan.test.ts` and `.plan/PROTOCOL.md` and gains a `depends_on` edge on this task (T-TRK-20 and T-TRK-21 depend on T-TRK-10). T-TRK-EXIT depends on this task.

## Goal
Check-step 86 fails on a committed `.reports/tsl/drt/mutation.json` that is not the output of one complete, passing run with the default profile, seed and case count over the current mutant list. A `--only` run cannot overwrite the committed report by accident.

## Why
- `checkFresh` reads only the report's `corpus` field, and `main` writes `digest(files)` over the whole corpus whatever `--only` selected. Reproduced on 2026-12-22: `node scripts/drt-mutation.mjs --only no-such-id --out .tmp/partial.json` selects 0 mutants, exits 0, and `--check-fresh --out .tmp/partial.json` prints "is fresh" and exits 0.
- The default `--out` is the committed report, so a sample run without `--out` replaces it with a partial report that step 86 accepts.
- The report is written before the exit code is computed, so a run with survivors or errors leaves a file that step 86 accepts.
- `tests/drt-mutation-survivors.test.ts` pins about ten ids and zero survivors, errors and claims, but not completeness, `selection` or the profile.
- Until this lands, D-22 M5 rests on the reviewer reading the file.

## Findings addressed
- T45: closed in full.

## Decision
- D-22 (written by T-TRK-44; it is not on `main` at filing, so the front matter names D-11 and D-14): rule M5 lists the fields. This task makes the gate enforce them. The report stays exclusive, outside the D-11 class.

## Read first
- `.tasks/decisions/D-22-drt-mutation-report-class.md` M1 to M5 and the Panel record.
- `scripts/drt-mutation.mjs`: `parseArgs`, `corpusFiles`, `checkFresh`, `main` (enumeration, `--list`, the report object, the exit code); `scripts/check-steps/86-drt-mutation-fresh.mjs`.
- `tests/drt-mutation-fresh.test.ts` (its scratch reports carry only `format` and `corpus`), `tests/drt-mutation-post-state.test.ts` (two runs use `--only` with a scratch `--root` and no `--out`).
- `spec/process/definitions-of-done.md` merge-gate 54.

## Deliverables
- `checkFresh` also requires: `selection` is `[]`; `profile` is `pr`; `casesPerFunction` is 200 and `seed` is the default seed; the `mutants` ids equal the current enumeration (the ids `--list` prints), with no duplicate; the `totals` it reads are recomputed from `mutants` and agree; `survived`, `errors`, `wrongEquivalenceClaims` and `staleEquivalenceClaims` are 0. Each failure has a message naming the field and the regeneration command.
- `--only` with an `--out` that resolves to the root's default report is refused with exit 2 before anything is built, unless `--list` is given. The same for a non-default `--profile`, `--seed` or `--cases`.
- The step 86 header and title, merge-gate 54 (with a CCR reserved at claim), the PROTOCOL §8 D-22 note and D-22's M5 and Open risks say what the gate now checks.

## Interface
```ts
checkFresh(root: string, out?: string, prog?: Program): { code: 0 | 1 | 2; message: string }
// 0: the complete, passing, default run of the current corpus and mutant list
// 1: well-formed, but stale, partial, non-default or failed; 2: missing or malformed
```

## Instructions
1. Move the enumeration of `main` into one function that `main` and `checkFresh` share, so the two id sets cannot drift.
2. Add the checks, then the `--only` refusal. Read the default seed and case count from their one source; do not copy the numbers.
3. Consider a digest of the harness inputs (`packages/drt/**`, `drt.ts`, `drt-corpus.ts`, `lean/TsLean/**`) and of the corpus `Oracle.lean` files. It would void the report far more often, so do not add it here: record the measurement and a recommendation in the handoff. If it is wanted, it needs a decision that supersedes D-22 M4.
4. Run `npx vitest run tests/check-plan.test.ts` before and after the PROTOCOL edit.

## Tests replaced (deleted / moved)
- **New at the interface:** in `tests/drt-mutation-fresh.test.ts`, one case per refused report (partial selection, missing id, extra id, duplicate id, nightly profile, other case count, other seed, survivor, error, wrong or stale claim, totals that disagree with `mutants`) and the `--only` refusal with its `--list` and `--out` exemptions.
- **Changed:** the scratch reports of that file become complete reports; the two `--only` runs of `tests/drt-mutation-post-state.test.ts` pass `--out`.
- **Kept unchanged (regression guards):** `tests/drt-mutation-survivors.test.ts`, `tests/drt-mutation-survivors-nightly-baseline.test.ts`.

## Acceptance criteria
- [x] The committed report passes: `node scripts/drt-mutation.mjs --check-fresh` → exit 0, in a few seconds at most
- [x] A partial report fails: `node scripts/drt-mutation.mjs --only no-such-id --out .tmp/partial.json; node scripts/drt-mutation.mjs --check-fresh --out .tmp/partial.json` → the second command exits 1
- [x] `node scripts/drt-mutation.mjs --only no-such-id` → exit 2, and `git status --short .reports/tsl/drt/mutation.json` prints nothing
- [x] `npx vitest run tests/drt-mutation-fresh.test.ts tests/drt-mutation-post-state.test.ts tests/drt-mutation-survivors.test.ts tests/check-plan.test.ts` → exit 0
- [x] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0
- [x] `node scripts/check-plan.mjs` exits 0
- [x] `pnpm check` exits 0 (§7 exception (a): the diff touches `scripts/**`)

## Pitfalls
- The diff changes `scripts/drt-mutation.mjs`. The mutant list, the `EQUIVALENT` register and the report bytes must not change; show that `--list` is byte-identical before and after.
- `checkFresh` must build no Lean and run no mutant.
- An edit that makes the committed report fail means the report is wrong: report it, do not relax the check.

## Out of scope
- Regenerating the report; admitting it to the D-11 class; a harness digest (instruction 3).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-22T17:46Z · wf128-impl-T-TRK-45 · claimed → in-progress → review
- Did: `checkFresh` accepts only the report of one complete, passing, default run over the current corpus and mutant list. `main` and `checkFresh` share one enumeration (`enumerateMutants`) and one totals function (`totalsOf`). A run with `--only`, `--profile nightly`, any `--seed`, or `--cases` other than 200 is refused (exit 2, before any build) while `--out` is the root's committed report, however the path is spelled; `--list` is exempt. Step 86 header and title, merge-gate 54 (CCR-EL-358), PROTOCOL §8 M1 and M5, and D-22 M1, M5 and Open risks say what the gate now checks. Commits f564aeb89, e707ea07f.
- Choices to review:
  - Any explicit `--seed` is refused, also with the default value: it replaces the synthetic program's own seed (`0x5eed4061`), so the run differs from the default one although its `seed` field is the same.
  - The ids are compared only when the corpus digest is equal; for another corpus text the digest failure is the message.
  - M1 is edited too (not in the Deliverables): exit 1 can now also mean a changed mutant list, and the old text said the gate does not see one.
  - The four clauses of the D-22 note that the T-TRK-44 review found unpinned (one each in M2, M3, M4, M5) are pinned in `tests/check-plan.test.ts`.
- Acceptance:
  - `node scripts/drt-mutation.mjs --check-fresh` → exit 0, 0.3 s
  - `--only no-such-id --out .tmp/partial.json`, then `--check-fresh --out .tmp/partial.json` → the second exits 1 (600 missing ids, selection, seed, casesPerFunction)
  - `node scripts/drt-mutation.mjs --only no-such-id` → exit 2; `git status --short` clean
  - `npx vitest run` on fresh, survivors, survivors-nightly-baseline, check-plan, pipe-11-drt-build, run-check, vitest-projects and `packages/drt/test/mutation.test.ts` → 328 passed. `TSL_CHECK_PROFILE=local npx vitest run tests/drt-mutation-post-state.test.ts` → 45 passed (146 s)
  - `check-registries`, `check-links`, `check-ccr` → exit 0; `node scripts/check-plan.mjs` → exit 0
  - `pnpm check` line: the reviewer's (deferred to §9 step 5). Implementer run under §7 exception (a), on e707ea07f: `TSL_CHECK_PROFILE=ci pnpm check` → exit 0, "all steps passed", 17476 passed, 3 failed, all three the KNOWN-FAILURE `evaluate-decision.differential` tests. `baseline-only: yes`
- Nothing the generator writes changed: `--list` is byte-identical before and after (`cmp`, 600 mutants); `git diff main -- .reports` is empty; the same 38-mutant run (`label-lattice`, `post-`, `model:emod`) with the script of `main` and of this branch wrote byte-identical reports; `totalsOf` over the committed entries gives the committed `totals` byte for byte (a test). `EQUIVALENT` is untouched, so no full DRT mutation run is needed.
- Cheap gates: `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan.mjs --touches-diff T-TRK-45`, check-steps 10 and 86 → exit 0. No tracker edit on the branch. No §8.1 hub, no `packages/` file in the diff.
- `check-plan.test.ts` was run before (passed) and after the PROTOCOL edit (passed).
- Mutations: 47 hand-applied, 47 killed (45 on the first pass; two got a test).
  - `checkFresh`, each comparison removed → the case of that field in `drt-mutation-fresh.test.ts`: digest; missing, extra and duplicate ids; selection; profile; seed; cases; totals comparison; the zero check as a whole and each of its four fields.
  - `malformed`, each shape check removed or narrowed (corpus, selection, totals, mutants, entry object, id, status, equivalence for killed and for survived) → "a report without one of its parts..." and "a malformed report...". The not-an-object check survived first; killed by the added `null` report.
  - Refusal: removed, applied to `--list`, to every run or to every `--out`; `--out` compared as text; no `realpath`; no `existsSync` guard; each option allowed; `--seed` with the default value allowed; `--cases 200` refused → the cases of "a run that is not the default one may not write the committed report".
  - Enumeration without post-state mutants → "the committed report of this repository is fresh". Enumeration that ignores the passed program survived first; killed by the added id assertions in "the digest is the one of the program passed in".
  - Step 86 returns 0 always → "check-step 86 fails on a stale report...".
  - PROTOCOL: M2, M3, M4 and M5 clauses, the M5 field list and the M5 refusal → "names the DRT mutation report in §8...".
- Residual, not closed here: a hand edit that keeps every field consistent passes, for example a survivor given an invented `equivalence` text. Comparing each claim with the current `EQUIVALENT` register would catch that one, and would also make a register change fail the step; it is a small follow-up if wanted. The derived lists (`byOperator`, `survivors`, `uncompared`, `outsideOnly`, `postState`) are not compared either.
- Instruction 3 (harness digest), measured with `git log` on this branch, commits since 2026-12-10 / since 2026-12-15: `packages/drt`, `drt.ts`, `drt-corpus.ts` and `lean/TsLean` 90 / 66 (without tests 61 / 44; the drt sources alone 26 / 23); corpus `Oracle.lean` files 20 / 13; the corpus text the digest covers today 21 / 10. **Recommendation: do not add it.** It would void a run of hours several times a day. If it is wanted, a decision superseding D-22 M4 is needed, and the `Oracle.lean` files alone are the cheapest part to add.
- Mutants that never terminate (`apps/iterative-role-names.ts#roleNames:rel-flip:gt->ge:0`, `#roleNames:const-1:0`): the cost is in `runFunction` (`packages/drt/src/run.ts`), which retries each timed-out case one after another with 6 × 5 s, so 200 cases take about 100 minutes. Read from the code, not tried:
  - Sound: run those retries in parallel (each already has its own fresh processes), and reuse the verdict of an identical request within one plain function. Each case keeps the same budget and rule; at 8 in parallel the bound falls to about 13 minutes.
  - Not sound: stopping after K timeouts, or skipping the retry. A later case can still kill the mutant, and the retry is what separates load from non-termination.
- For the reviewer: neither the mutants nor the register changed, so the §9 sample applies, not its full-run exception. Merge solo (§7 exception (a)). `main` moved during the full run (T-TRK-15 merged by train wf122-train-2, plus plan commits of T-P6-57 and T-P6-79); the branch is not rebased onto it.
- Open: none. / Next: T-TRK-10 once this merges.

### 2026-12-22T18:55Z · wf128-rev-T-TRK-45 · review → done
- Verdict: **approved**, `train: solo` (§7 exception (a): the diff touches `scripts/**`). Rebased onto `main` 6e79c8634 without conflict; the full gate ran on a39d27352.
- Scope: `--touches-diff T-TRK-45` → 10 paths, all inside; tracker diff empty; `.reports` diff empty. No regenerated artifact listed (R4: nothing to run).
- Acceptance, re-run: `--check-fresh` → exit 0 in 0.27 s (600 mutants). The partial report → exit 1 (600 missing ids, selection, seed, casesPerFunction). `--only no-such-id` → exit 2, tree clean. fresh + survivors + nightly-baseline + check-plan → 279 passed; with vitest-projects after the rebase, 286 passed. `TSL_CHECK_PROFILE=local` post-state → 45 passed. Registries, links, ccr, check-plan → exit 0. `--list` is byte-identical to that of `main` (`cmp`).
- Full gate (once): `TSL_CHECK_PROFILE=ci pnpm check` → exit 0, "all steps passed"; 17483 passed, 3 failed, all three the KNOWN-FAILURE `evaluate-decision.differential` tests. `baseline-only: yes`. `pnpm typecheck:packages` and `check-front-hygiene` → exit 0.
- Mutations: 17 hand-applied; 14 killed (one of them, the enumeration without the `Oracle.lean` files, only by the post-state file). 3 survivors, not blocking, the code is right in each case:
  - `malformed`: accepting any defined `equivalence` instead of null or a string. A probe shows the code refuses `false` and `0` (exit 2), but no test has such an entry.
  - The run's exit code ignoring `wrongEquivalenceClaims`. No test covered that before this task either; `--check-fresh` refuses such a report, and that is tested.
  - PROTOCOL §8 M1: "or the mutant list (the message says which)" is not pinned in `tests/check-plan.test.ts`.
- Probes on edited copies of the committed report: still accepted are a survivor with an invented claim (the empty string too), a killed mutant relabelled `unreachable` with matching totals, another `format`, an extra total and another order of the entries. All are consistent hand edits, the residual that D-22 and PROTOCOL M5 now state.
- DRT mutation: no acceptance command here is the full run, so §9 sampling is not strictly due. Taken anyway on the rebased tree, `--jobs 4`, scratch `--out`: 50 selected by the §9 hash order, 49 finished (37 killed, 12 uncompared), all 49 with the committed status. The last, `apps/volume-quote.ts#bulkTotal:const-1:3` (committed `outside-only`), had not finished about 15 minutes after the others' start; I stopped the run, so it has no reviewer verdict.
- Deviations accepted: M1 edited (the old text would be false now); an explicit `--seed` always refused (it replaces the synthetic program's seed, read in the code).
- Open: none blocking. / Next: T-TRK-10.
