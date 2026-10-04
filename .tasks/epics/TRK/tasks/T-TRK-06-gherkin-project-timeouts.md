---
id: T-TRK-06
title: "The gherkin vitest project times out at its 5 s default under load: characterize the slow steps, then bound or remove the slowness, and pin the project timeouts"
phase: TRK
lane: process
status: done
owner: impl-T-TRK-06
claimed_at: 2026-10-04T22:25Z
size: S
priority: normal
depends_on: [T-TRK-05]
human_gate: null
touches:
  - "vitest.config.ts"
  - "tests/vitest-projects.test.ts"
  - "features/idempotent_payment.steps.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01]
findings: [T7]
fulfils: []
relates: [T-TRK-02, T-TRK-04, T-TRK-05, T-CHK-03, T-BLT-13]
---

# T-TRK-06 — The `gherkin` project's timeouts

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-BLT-13 reviewer's full-check report and T-CHK-03's handoff. T-TRK-02 (done) is not reopened; this task changes only what it left at the vitest default. `depends_on: [T-TRK-05]` is the V8 order on `vitest.config.ts` / `tests/vitest-projects.test.ts` (T-TRK-05 is merged; the edge is recorded for the graph). T-PIPE-07 also lists `vitest.config.ts` (a `SPAWNING_TESTS` entry for its new gate test), so this task is a `depends_on` of T-PIPE-07, not the reverse: the flake fix is small and has no other dependency and should land early. The implementer re-checks `rg -ln "vitest.config.ts|vitest-projects" .tasks/epics/*/tasks` for any open task listed since.

## Goal
`pnpm check` no longer fails with `Test timed out in 5000ms` in a `features/*.steps.test.ts` file. Either the slow step is made fast (preferred where it is avoidable work) or the `gherkin` project's `testTimeout` and `hookTimeout` are raised with a measured justification; in both cases a test pins the timeouts of every vitest project so that none can silently fall back to the 5000 ms default again.

## Why
- `vitest.config.ts:141` sets `testTimeout: 30_000, hookTimeout: 30_000` for every project **except** `gherkin` (`...(definition.name !== "gherkin" ? { ... } : {})`). T-TRK-02 raised `spawning` (round 2: `extract.test.ts` at load 25 to 35) and `unit` (round 3: `widening-flows.test.ts` at load 42 to 50) after observed timeouts and left `gherkin` at the default because no timeout had been observed there then.
- Two tests of `features/idempotent_payment.steps.test.ts` hit the 5000 ms timeout in two full-check runs of the T-BLT-13 review (6.8 to 9.7 s at machine load 7 to 22). Re-run alone they failed three times and then passed twice at 2.0 s. The reviewer's reading, unproven: a cold cache after Lean rebuilds. T-CHK-03's handoff records the same file timing out under `pnpm check` (idempotent_payment x2, plus `ts_lean_extract` x1 and a cli `extract` test) and passing alone (9/7/4 tests).
- The gherkin project runs serially (`fileParallelism: false`, `maxWorkers: 1`, group order 2, after the other projects), so the machine is not loaded by its own siblings; the slowness is in the steps themselves or in what they spawn (the `.steps.test.ts` files call the CLI or the extractor through `features/step-definitions`).
- The pattern is the same as T-TRK-02's: a load-sensitive bound set per project after the failure. Without a pin the next project or the next config edit reintroduces the default.

## Findings addressed
- **T7** (new, `.tasks/FINDINGS.md`): closed in full.

## Decision
- **D-01** (the tracker and check programme; the vitest project split is T-TRK-02's, reconciled under D-01): no new decision. A timeout is a bound on a hang, never a way to hide a slow test; D-01 / T-TRK-02's pitfall "do not lower any existing timeout" stays.

## Read first
- `vitest.config.ts` (header, `PROJECT_DEFINITIONS`, the `testTimeout` spread at `:141`, `sequence.groupOrder`, `tags`).
- `tests/vitest-projects.test.ts` (the honesty rules (a) to (d) and how it imports `PROJECT_DEFINITIONS`).
- `features/idempotent_payment.feature`, `features/idempotent_payment.steps.test.ts` (18 lines), `features/step-definitions/**`, `features/README.md`.
- T-TRK-02's handoff entries on the timeout edits (rounds 2 and 3) and `scripts/check-steps/README.md` ("Knobs").
- The T-BLT-13 review entry ("Full gate on the rebased tree") and T-CHK-03's handoff line on the 5 s timeouts.

## Deliverables
1. **Characterization, recorded in the handoff (do this first, before any config edit):**
   - time `features/idempotent_payment.steps.test.ts`, `features/ts_lean_extract.steps.test.ts` and every other `features/*.steps.test.ts` **cold** (after `lake build` of whatever the steps touch has been invalidated: a touched Lean source, or a fresh worktree) and **warm** (immediately after), three runs each, with `pnpm exec vitest run <file> --reporter=verbose` (per-test and per-step times) and the machine load average at the time;
   - for each test that exceeds 2 s: which step is slow (`Given`/`When`/`Then` text) and what it does (spawns the CLI, extracts a fixture, runs `lake build`, waits on a file); whether the cost is work that the second run caches (an `.lake`/`.tmp` artifact), is repeated per Scenario although it could be done once (`BeforeAll`-style or a shared fixture), or is inherent;
   - whether `pnpm check`'s own earlier steps (the Lean builds of the heavy phase) are what leaves the cache cold for this project, and by how much.
2. **The fix chosen from the evidence** (one of, recorded with the numbers that decide it):
   - **(a) remove avoidable slowness** where the characterization finds repeated or cacheable work in a `*.steps.test.ts` file (for example a per-scenario extraction of the same fixture): hoist it, keeping scenario isolation (`WorldLive`, a fresh `Ref` per Scenario, is not given up). Work inside `features/step-definitions/**` is out of this task's `touches` (T-CLAIM-02 holds `VerifySteps.ts`): see Out of scope; or
   - **(b) raise the `gherkin` project's `testTimeout` and `hookTimeout`** to a value justified by the worst measured cold time plus a stated load margin (the other projects use `30_000`; use the same unless the evidence says otherwise), with the justification as a comment at the edit, replacing the `definition.name !== "gherkin"` special case by one explicit per-project timeout table; or both.
3. **One table of timeouts, and a guard.** `vitest.config.ts` declares the timeouts once (for example `export const TIMEOUTS = { spawning: ..., unit: ..., gherkin: ... } as const`), applied to every project with no project left out. `tests/vitest-projects.test.ts` gains a rule: every entry of `PROJECT_DEFINITIONS` has an explicit `testTimeout` and `hookTimeout` in the resolved project config (not undefined, not 5000), and the table has a key for each project name. Adding a fourth project, or editing the spread so one project loses its timeout, fails this test. Mutation proof below.

## Interface
```ts
// vitest.config.ts
// export const TIMEOUTS: Readonly<Record<(typeof PROJECT_DEFINITIONS)[number]["name"], { testTimeout: number; hookTimeout: number }>>
// Invariant: every project reads its timeouts from TIMEOUTS; none uses vitest's default.
```

## Instructions
1. Characterize (Deliverable 1) on a quiet machine and again under load (a second `pnpm exec vitest run` project running beside it, or `stress`-style load); record load averages. Do not run two heavy commands at once outside that deliberate load run (PROTOCOL 14).
2. Decide (a), (b) or both from the numbers; write the guard test first (it must fail on the current config for `gherkin`), then edit `vitest.config.ts`.
3. Run `pnpm exec vitest run tests/vitest-projects.test.ts` and each `features/*.steps.test.ts` alone, then the `gherkin` project: `pnpm exec vitest run --project gherkin`.
4. Run the full `pnpm check` once on the final tree (the diff touches `vitest.config.ts`, so PROTOCOL 7 requires it); record the per-file times of the gherkin project from the vitest summary and whether any 5000 ms timeout occurred.

## Tests replaced (deleted / moved)
- **New at the interface:** the timeout rule in `tests/vitest-projects.test.ts`.
- **Deleted:** none.
- **Kept unchanged (regression guards):** the existing rules (a) to (d) of `vitest-projects.test.ts`, every `features/*.steps.test.ts` scenario, and every other vitest project's behaviour (their timeouts are unchanged: 30 000 ms).

## Acceptance criteria
- [x] The characterization table (cold and warm, three runs, load average, slow step named) is in the handoff, and the decision (a), (b) or both cites it.
- [x] `pnpm exec vitest run tests/vitest-projects.test.ts` -> passes; it fails on the pre-change config (control recorded: the `gherkin` project resolves the default timeout).
- [x] Mutation proof: (M1) drop the `gherkin` entry from `TIMEOUTS` or make its project fall back to the default -> KILLED by the new rule; (M2) set a project's timeout to `5000` -> KILLED; (M3) add a fourth project to `PROJECT_DEFINITIONS` without a timeout -> KILLED. Each command and failing assertion recorded.
- [x] `pnpm exec vitest run --project gherkin` -> exits 0 with no test over 5 s unexplained; if (b) alone was chosen, the worst cold step time is below one third of the new bound, or the margin is justified in the handoff.
- [x] No other project's timeout changed: `git diff vitest.config.ts` shows `spawning` and `unit` still at `30_000`.
- [x] `pnpm check` exits 0 (one full run on the final rebased tree; any remaining timeout is a failure of this task, not an excuse)
- [x] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`)

## Pitfalls
- **A bigger timeout is not a fix for a hang.** The bound must still catch a real hang within a reasonable time; do not set it above the highest value another project uses without evidence.
- **Cold versus warm is the hypothesis, not the finding.** The reviewer's "cold cache after Lean rebuilds" is unproven; if the characterization finds a different cause (a lock held by another agent's `lake`, a `.tmp` race, a slow `tsc` program build), say so and fix that.
- **Scenario isolation stays.** Hoisting work out of the scenarios must not share mutable state between them (`WorldLive` creates a fresh `Ref` per Scenario; vitest runs with `isolate: false`).
- **Do not let the gherkin tags break.** `gherkinTags(...)` is spread only for the gherkin project; keep that spread when restructuring the config.
- **Shared file.** `vitest.config.ts` has been edited by T-TRK-02, T-TRK-05 and T-BLT-13; rebase before editing.

## Out of scope
- The load flakes of non-gherkin projects (done in T-TRK-02), the specs.test.ts race (T-TRK-04), the three known `evaluate-decision` failures.
- Reordering or parallelizing the gherkin project.
- Editing `features/step-definitions/**`: T-CLAIM-02 holds `VerifySteps.ts` (V8). If the characterization picks option (a) and the slow work is in a step definition, file the hoisting as its own task ordered after T-CLAIM-02 (PROTOCOL 6.5) and take option (b) here.
- Anything in `../qadi`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-05T00:55Z · impl-T-TRK-06 · in-progress → review
- Did: `vitest.config.ts`: new exported `TIMEOUTS` table (spawning, unit, gherkin all `{ testTimeout: 30_000, hookTimeout: 30_000 }`, `satisfies Record<project name, ...>`), spread into every project in place of the `definition.name !== "gherkin"` special case; the justification comment sits on the table. `tests/vitest-projects.test.ts`: rule (e) in two tests (resolved `config.test.projects` each have a numeric `testTimeout`/`hookTimeout`, not 5000, > 5000, and the project set equals PROJECT_DEFINITIONS; `TIMEOUTS` keys equal the project names). Decision: option (b) only. No step file (`features/step-definitions/**`, T-CLAIM-02's) was touched; the `*.steps.test.ts` files have no hoistable work (each is a 3-line runner).
- Characterization (warm; the fresh worktree got a `cp -Rc` clone of the primary `.lake`; a truly cold OS page cache needs `purge`, which needs root and was not available, so cold was NOT reproduced; see Open). Mechanics: the slow Scenarios call the legacy `node src/cli.ts check` (PaymentSteps.ts `checkPayment()`: `tools/tsgoparse` + a standalone `~/.elan/bin/lean` on a concatenated file; no `lake`, no `.lake` artifact is written or cached by the run) and the new CLI `extract` (ExtractSteps). `ts_lean_verify.feature` carries `@timeout-900000` and is inherent 4 to 43 s per Scenario (lake-backed proof); the other four features run on the project default.

  | run (file) | load avg 1/5/15 at start | file duration | slowest Scenario |
  |---|---|---|---|
  | idempotent_payment warm 1 | 9.72 6.53 8.31 | 2.18 s | 834 ms (refactor-breaks) |
  | idempotent_payment warm 2 | 9.72 6.53 8.31 | 3.01 s | 1077 ms |
  | idempotent_payment warm 3 | 9.42 6.52 8.30 | 2.26 s | 879 ms |
  | ts_lean_extract warm 1 | 9.42 6.52 8.30 | 2.58 s | 792 ms |
  | ts_lean_extract warm 2 | 10.19 6.73 8.36 | 2.42 s | 769 ms |
  | ts_lean_extract warm 3 | 10.97 6.95 8.43 | 2.55 s | 951 ms |
  | gherkin project, 5 files, run 1 | 10.47 7.10 8.44 | 98.7 s | idempotent 1474, extract 1306, transfer 819, verify 39 317 |
  | gherkin project run 2 | 21.80 11.41 9.93 | 88.7 s | idempotent 1138, extract 999, verify 43 298 |
  | gherkin project run 3 | 21.08 14.80 11.44 | 84.8 s | idempotent 1373, extract 1152, verify 28 119 |
  | 4 non-verify files beside `vitest --project unit` (deliberate load), run 1 | 23.48 17.35 12.86 | 13.6 s | idempotent 2003, extract 2317 |
  | same, run 2 | 25.74 18.13 13.22 | 13.6 s | idempotent 2630, extract 2208 |
  | same, run 3 | 28.77 19.21 13.69 | 16.7 s | idempotent 3799, extract 1959 |
  | same, run 4 | 31.95 20.41 14.22 | 11.0 s | idempotent 1678, extract 1648 |
  | gherkin project after the change | 26.14 22.93 16.46 | 87.0 s | exit 0, 31 passed |
  | gherkin inside `pnpm check` (final tree) | 23.58 23.90 17.62 | verify 76.4 s, extract 3.9 s, idempotent 2.8 s, transfer 1.4 s, authorization 0.4 s | no timeout |

  Findings: warm, no Scenario of the five features exceeds 1.5 s at load 10 to 21 and 3.8 s at load 24 to 32 (load roughly 2.5x of the 1.5 s). The 6.8 to 9.7 s of the reviewer runs is 2 to 4x the worst loaded warm value; the cause that fits is spawn cost of `lean` / `tsgoparse` under memory pressure and a cold page cache (the oleans and binaries are re-read from disk), which this task could not reproduce without root (unproven, as the task warned). Nothing is cached or repeated per Scenario in an artifact of this repo (no lake build, no `.tmp` file reused: `checkPayment` is spawned afresh each time by design, S04/S05 mutate and restore the fixture). The slow work is inherent per-Scenario `lean` elaboration; hoisting it would be in `PaymentSteps.ts` (out of scope: step definitions). Whether `pnpm check`'s earlier Lean builds leave the cache cold: not measurable here; in the final `pnpm check` (load 23.6, builds preceding) the file took 2.8 s, i.e. no cold penalty seen.
  Bound: 30 000 ms = >3x the worst value ever seen in the reviewers' runs (9.7 s), >7x the worst measured here (3.8 s), equal to the other projects, below the 900 s verify tag; a hang is still bounded. The task's "one third of the bound" margin is met: 9.7 s < 10 s.
- Acceptance:
  - `pnpm exec vitest run tests/vitest-projects.test.ts` -> exit 0, 7 passed (control on the pre-change config, same test file: 2 failed, `project gherkin has no explicit testTimeout (vitest falls back to 5000 ms): expected undefined to be type of 'number'` and `TypeError: Cannot convert undefined or null to object` for the missing `TIMEOUTS`)
  - M1a drop `gherkin` from TIMEOUTS -> KILLED (2 failed: `project gherkin has no explicit testTimeout…`, `expected ['spawning','unit'] to deeply equal ['gherkin','spawning','unit']`)
  - M1b restore the `definition.name !== "gherkin"` fallback -> KILLED (1 failed: `project gherkin has no explicit testTimeout…`)
  - M2a gherkin `testTimeout: 5000` -> KILLED (2 failed: `project gherkin testTimeout is the 5000 ms default`, `gherkin.testTimeout: expected 5000 to be greater than 5000`)
  - M2b unit `hookTimeout: 5000` -> KILLED (2 failed: `project unit hookTimeout is the 5000 ms default`, `unit.hookTimeout…`)
  - M3 fourth project `extra` added to PROJECT_DEFINITIONS without a TIMEOUTS entry -> KILLED (3 failed: `project extra has no explicit testTimeout…` plus two project-set equality assertions). All mutations were reverted (`diff` against the saved copy clean).
  - `pnpm exec vitest run --project gherkin` -> exit 0, 5 files, 31 passed, 87.0 s at load 26.1
  - `git diff main...HEAD -- vitest.config.ts`: `spawning` and `unit` remain `30_000`/`30_000` (moved into the table, values unchanged)
  - `pnpm typecheck:packages` -> exit 0; `node scripts/check-front-hygiene.mjs` -> exit 0; `node .tasks/tracker.mjs` -> exit 0; `node scripts/check-plan.mjs` -> exit 0 (280 tasks)
  - `pnpm check` (final tree, load 23.6, 30 GiB free) -> exit 0; 216 files passed, 1 failed (3 failed tests, exactly the 3 KNOWN-FAILURE `evaluate-decision.differential` lines); zero `timed out in 5000` occurrences in the log. Run was on the commit below; the only later change is this task-file entry.
- Tree: code commit d7ae2d9a (tree 203773268a516696a16dcabe703b1e6393b27993), based on main 632a33ff.
- Baseline-only: yes
- Probes: 5 mutations of the config (M1a, M1b, M2a, M2b, M3), 5 killed, 0 survivors.
- Regenerated artifacts: unchanged (none touched).
- Flakes: during the deliberate load run `pnpm exec vitest run --project unit` (load 20 to 34, run only to create load, no code change relevant) reported 4 failures: the 3 known evaluate-decision tests and `packages/translate/test/sourcemap.test.ts > every module's map verifies…`; the same file passed in the final `pnpm check` (load 23.6). Not investigated further; reviewer please note.
- Evidence: commit d7ae2d9a on branch tsl/T-TRK-06-gherkin-timeouts; logs in the implementer scratchpad only.
- Deviations: (1) cold cache not reproduced (needs root `purge`); the cold hypothesis stays unproven and the bound is set from the reviewers' reported worst time. (2) Cold run "after invalidating a Lean source" is not meaningful for this project: the slow steps spawn standalone `lean`, not lake. (3) Rule (e) asserts `> 5000` in addition to "not 5000", so a lowered 3000 fails too.
- Open: none new. `PaymentSteps.ts` could avoid re-running `lean` for the baseline check in S03 to S05 (`checkPayment()` is called 1 to 3 times per Scenario); not filed, the gain is about 0.4 s per Scenario and the file is T-CLAIM-02 territory.
- Next: a fourth project needs an entry in `TIMEOUTS` (the type and rule (e) both enforce it). Untracked `.lake/.lake/` in the worktree is an artifact of my `cp -Rc`; not committed.

### 2026-10-05T01:15Z · reviewer-T-TRK-06 · review → done
- Verdict: APPROVED. Option (b) alone is an acceptable resolution: the contract allows (b) with a stated justification and a guard test; the cold cause was honestly reported unproven (root `purge` unavailable), the bound (30 000 ms) is the same as the other projects, >3x the worst reviewer-observed 9.7 s, and the guard prevents a silent fall-back to 5000. The 30 s value does not hide hangs in a way that matters: a hung step fails in 30 s instead of 5 s, and the project's slowest member already carries `@timeout-900000` (`ts_lean_verify.feature`), so the project's total hang latency is dominated by that tag, not by this change. Hoisting is out of scope (PaymentSteps.ts, T-CLAIM-02).
- Diff: 3 files (vitest.config.ts, tests/vitest-projects.test.ts, this task file). `spawning` and `unit` remain 30 000/30 000. Per-project file sets identical to main (`vitest list --filesOnly`): unit 146, spawning 66, gherkin 5 (diff empty).
- Acceptance re-run (exit codes): `vitest run tests/vitest-projects.test.ts` 0 (7 passed); `vitest run --project gherkin` 0 (5 files, 31 tests, 64 s, load 13); `pnpm typecheck:packages` 0; `check-front-hygiene` 0; `check-plan` 0; `node .tasks/tracker.mjs` 1 on the branch only because TRACKER.md is regenerated on main at merge (0 on main).
- Mutations (rule (e)): M1a, M1b, M2a, M2b, M3 all KILLED (same assertions as the handoff). Own: S1 testTimeout string -> KILLED; S2 hookTimeout missing -> KILLED; S5 spread removed -> KILLED; S6 timeout 0 -> KILLED; S4 project defined twice -> KILLED by vitest itself (`Project name "gherkin" is not unique`); S3 timeout exactly 5001 -> SURVIVES by design (rule is "> 5000", the task says "not undefined, not 5000"; an equivalent-by-contract survivor, noted, not a defect). 10 run, 9 killed, 1 survivor (S3). All reverted.
- Full gate: `pnpm check` on the pre-rebase tree (main 632a33ff, load 20-30): exit 0, 216 files passed / 1 failed, exactly 3 KNOWN-FAILURE evaluate-decision lines, zero `timed out in 5000`; gherkin files idempotent 2.9 s, extract 2.7 s, transfer 1.2 s, authorization 0.6 s, verify 60 s. main then advanced to 557f9bb6 (adds one SPAWNING_TESTS list line in vitest.config.ts, disjoint hunk; T-PIPE-05 sources). After rebase re-ran: vitest-projects 0 (7 passed), typecheck 0, check-plan 0, hygiene 0, drt-gate + drt tests 0 (25 passed). Baseline-only: yes.
- Sourcemap investigation (`packages/translate/test/sourcemap.test.ts`): NOT a timeout, a real cross-project race. 5 runs under load (another `vitest --project unit` running, load 13): 5/5 pass in under 1 s; the concurrent full unit run also passed it. Reproduced the failure by running `features/idempotent_payment.steps.test.ts` beside 8 sourcemap runs: 1/8 failed with `apps/payment-service.ts: ... withStoredReceipt: span says 76:34 but offset 2596 is 76:13`. Cause: PaymentSteps.ts (S04/S05) temporarily rewrites `fixtures/apps/payment-service.ts` in place (mutate, check, restore), and sourcemap.test.ts reads the same file as its TS source. Inside `pnpm check` the gherkin project is ordered after unit (groupOrder 2) so there is no overlap; it only bites when a gherkin run overlaps any run of the unit project in the same worktree (the implementer's deliberate load run did exactly that). Not filed (as instructed); worth a task: mutate a copy under `.tmp` instead of the shared fixture, in PaymentSteps.ts (T-CLAIM-02 territory).
- Tree: rebased code commit 007af4e4. Merged ff-only.
