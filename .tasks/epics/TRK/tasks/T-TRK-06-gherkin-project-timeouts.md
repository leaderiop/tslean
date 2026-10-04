---
id: T-TRK-06
title: "The gherkin vitest project times out at its 5 s default under load: characterize the slow steps, then bound or remove the slowness, and pin the project timeouts"
phase: TRK
lane: process
status: in-progress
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
- [ ] The characterization table (cold and warm, three runs, load average, slow step named) is in the handoff, and the decision (a), (b) or both cites it.
- [ ] `pnpm exec vitest run tests/vitest-projects.test.ts` -> passes; it fails on the pre-change config (control recorded: the `gherkin` project resolves the default timeout).
- [ ] Mutation proof: (M1) drop the `gherkin` entry from `TIMEOUTS` or make its project fall back to the default -> KILLED by the new rule; (M2) set a project's timeout to `5000` -> KILLED; (M3) add a fourth project to `PROJECT_DEFINITIONS` without a timeout -> KILLED. Each command and failing assertion recorded.
- [ ] `pnpm exec vitest run --project gherkin` -> exits 0 with no test over 5 s unexplained; if (b) alone was chosen, the worst cold step time is below one third of the new bound, or the margin is justified in the handoff.
- [ ] No other project's timeout changed: `git diff vitest.config.ts` shows `spawning` and `unit` still at `30_000`.
- [ ] `pnpm check` exits 0 (one full run on the final rebased tree; any remaining timeout is a failure of this task, not an excuse)
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`)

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
