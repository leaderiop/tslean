---
id: T-TRK-07
title: "BDD steps mutate a COPY of a repo fixture under a temp dir, never the fixture in place; extend the test-tree purity pin to features/** and fixtures/"
phase: TRK
lane: process
status: in-progress
owner: claude-impl7
claimed_at: 2026-10-04T23:10Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "features/step-definitions/PaymentSteps.ts"
  - "features/step-definitions/ExtractSteps.ts"
  - "tests/test-tree-purity.test.ts"
  - "features/step-definitions/PaymentFixture.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-01]
findings: [T8]
fulfils: []
relates: [T-TRK-04, T-TRK-06, T-TRK-02, T-CLAIM-02]
---

# T-TRK-07 — BDD steps mutate a copy, and the purity pin covers `features/**` and `fixtures/`

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-TRK-06 reviewer, who reproduced a real cross-project race (not a timeout). Same class as T-TRK-04 (done): a test writes inside a tree another test reads. T-TRK-04's static tripwire and dynamic snapshot missed it because the writer is a step definition under `features/step-definitions/`, outside `packages/*/test` and `tests`, and the victim tree is `fixtures/`, outside the walked set.
>
> **Why not T-CLAIM-02.** It was checked first: T-CLAIM-02's `touches` list `features/step-definitions/VerifySteps.ts` (comment-only change there) but not `PaymentSteps.ts`, and its goal (verify reads claims, `tsl-report/1`) has nothing to do with test-tree purity. Extending it would widen an M critical-path task with an unrelated fix. `tests/test-tree-purity.test.ts` is touched by no open task (T-TRK-04 is merged). No other open task touches `PaymentSteps.ts`, `ExtractSteps.ts` or `features/idempotent_payment.steps.test.ts` (`rg -ln "PaymentSteps|ExtractSteps|idempotent_payment|test-tree-purity" .tasks/epics/*/tasks`, checked at filing), so no `depends_on` is needed for V8. The implementer re-runs that `rg`. `VerifySteps.ts` is T-CLAIM-02's and stays out of this task; if the survey finds a writer there, file the follow-up ordered after T-CLAIM-02.

## Goal
No step definition (or anything a `features/**` test spawns) writes, even transiently, a file that is in the repository. Steps that need a mutated fixture mutate a copy under a `mkdtemp(tmpdir())` directory and point the CLI at the copy. A pin extends T-TRK-04's so the class is closed for `features/**` too.

## Why
- `features/step-definitions/PaymentSteps.ts:62-75`, `withMutatedFixture` (used by scenarios S04 and S05): reads `fixtures/apps/payment-service.ts`, `writeFileSync`s a mutated version **over the repository file**, runs `checkPayment()` (the CLI `check` on that path), and restores in `finally`.
- `packages/translate/test/sourcemap.test.ts` reads the same file as its TypeScript source. Reproduced by the T-TRK-06 reviewer: `features/idempotent_payment.steps.test.ts` run beside 8 `sourcemap` runs failed 1 of 8 with `apps/payment-service.ts: ... withStoredReceipt: span says 76:34 but offset 2596 is 76:13` (the reader saw the mutated text).
- Inside `pnpm check` it cannot occur today, because `gherkin` runs after `unit` (`sequence.groupOrder` 2). It bites when a gherkin run overlaps a unit-project run in the same worktree (agents running subsets), and it blocks any future parallelization of the groups. A crash between mutate and restore also leaves the fixture corrupted in the working tree (`git status` dirty).
- Why T-TRK-04 missed it: `WALKED = packages, scripts, tests`; the tripwire's `REPO_PREFIXES` are `packages/`, `scripts/`, `tests/` and its roots are `tests` and `packages/*/test`; `PAYMENT_FIXTURE = "fixtures/apps/payment-service.ts"` matches none.
- Second in-repo writer found when filing: `ExtractSteps.ts:28` `makeTempProject` uses `mkdtempSync(path.join(REPO_ROOT, ".tmp-bdd-extract-"))`, a scratch dir at the repo root (removed in `finally`, `:89`). It is not under a walked tree today, but it is the same shape (transient files inside the worktree, left behind on a crash). Whether it must move to the temp dir depends on a constraint the implementer must establish (see Pitfalls: the project root may need to be inside the repo for `repoRelative`).
- Other steps (`TransferSteps`, `AuthorizationSteps`, `PaymentSteps.checkPayment`) spawn `src/cli.ts check <fixture> --proof <proof>`. Read at filing: `src/cli.ts` writes only to `--out`-style outputs (`:55-56`) and a `mkdtemp` probe dir (`:176-186`); the implementer confirms none of these three calls pass an in-repo output path.

## Findings addressed
- **T8** (new, `.tasks/FINDINGS.md`): closed in full.

## Decision
- **D-01**: no new decision. Same rule as T-TRK-04: tests write only under the temp root.

## Read first
- `features/step-definitions/PaymentSteps.ts` (`PAYMENT_FIXTURE`, `checkPayment`, `withMutatedFixture`, S04/S05 steps), `ExtractSteps.ts` (`makeTempProject`, `runExtract`), `TransferSteps.ts`, `AuthorizationSteps.ts`, `VerifySteps.ts` (already temp-rooted: `mkdtempSync(tmpdir())`).
- `src/cli.ts` (`check`: what it writes, how `<fixture>` and `--proof` are resolved; whether the fixture path must be inside the repo for imports such as `../../fixtures/...`).
- `tests/test-tree-purity.test.ts` and T-TRK-04 (task file and handoff).
- `packages/translate/test/sourcemap.test.ts` (how it picks `fixtures/apps/payment-service.ts`).
- `scripts/mutation-demo.mjs` (the S04/S05 comment says the discipline is "the same"; check whether it also mutates in place and, if so, whether anything runs it beside readers).

## Deliverables
1. **Survey (first, recorded in the handoff).** Every write-class call (`writeFileSync`, `writeFile`, `copyFileSync`, `cpSync`, `renameSync`, `rmSync`, `unlinkSync`, `mkdirSync`, `appendFileSync`, `createWriteStream`) under `features/**`, plus every child process those files spawn that takes an in-repo output path (the CLI with `--out`, `lake`, `node -e` witness scripts at `PaymentSteps.ts:214`). Classify each as temp-rooted, in-repo transient (PaymentSteps, ExtractSteps) or in-repo persistent. Repeat for `scripts/*.mjs` that tests spawn.
2. **`PaymentSteps.ts`:** `withMutatedFixture` copies the fixture (and whatever the CLI needs beside it to resolve, established by experiment) into `mkdtemp(tmpdir())`, writes the mutation there, runs `checkPayment` against the copy's path, and removes the temp dir in `finally`. `PAYMENT_FIXTURE` the repository file is only ever read. The "known-good text not found verbatim" assertion stays.
3. **`ExtractSteps.ts`:** move `makeTempProject` under the temp root if the CLI allows it, or else keep the repo-root scratch dir and pin it (a `.tmp-bdd-extract-` prefix check in the snapshot below, with the reason recorded). Either way, the dir is removed on failure too.
4. **Pin, extending `tests/test-tree-purity.test.ts`:**
   - **Static tripwire:** add `features` (and `fixtures`) to the repo-relative prefixes, and `features/**/*.ts` (including `features/step-definitions`) to `testSideFiles`' roots, so a write-class call on a literal or constant starting `fixtures/`, `features/`, `packages/`, `scripts/` or `tests/` is flagged. `ALLOWED` stays empty (the `.tmp-bdd-extract-` case, if kept, is a documented single entry with its reason).
   - **Dynamic snapshot:** a `snapshot()` over `fixtures/**` and `features/**` (path, size, sha256) taken before, **inside** and after the affected scenarios. The mutated run must be observable "inside": drive S04/S05's mutate → check path through an exported seam of `PaymentSteps.ts` (for example `withMutatedFixture(mutate, run)` where `run` takes the snapshot), not by spawning a child vitest. Equal before, inside and after, including when `run` throws.
   - Non-vacuity: assert the snapshot lists `fixtures/apps/payment-service.ts`.
5. **No behaviour change** for S04/S05: the mutated fixture is still rejected by the real gate and the original still passes, with the same assertions.

## Interface
```ts
// features/step-definitions/PaymentSteps.ts
// export function withMutatedFixture<A>(mutate: (original: string) => string, run: (mutatedPath: string) => A): A
// Invariant: fixtures/apps/payment-service.ts is byte-identical before, inside and after the call (and when run throws);
// `mutatedPath` is outside the repository.
```

## Instructions
1. Survey (Deliverable 1) and record it. Reproduce the race on the unfixed code for the record: a loop of 8 to 20 `pnpm exec vitest run packages/translate/test/sourcemap.test.ts` beside `pnpm exec vitest run features/idempotent_payment.steps.test.ts` (one heavy pair at a time; PROTOCOL 14). Record the failure count.
2. Write the pin first (dynamic snapshot over `fixtures/**` through the `withMutatedFixture` seam, and the static prefixes); it must FAIL on the current code. Then fix `PaymentSteps.ts` (and `ExtractSteps.ts` per Deliverable 3).
3. Run `pnpm exec vitest run tests/test-tree-purity.test.ts features/idempotent_payment.steps.test.ts features/ts_lean_extract.steps.test.ts`, then repeat the concurrent loop of step 1 on the fixed code (same count, expect 0 failures), then `pnpm exec vitest run --project gherkin`.
4. Run the full `pnpm check` once on the final tree (the diff touches `tests/**` and step definitions the gherkin project runs).

## Tests replaced (deleted / moved)
- **New at the interface:** the `features/**` + `fixtures/` extension of `tests/test-tree-purity.test.ts` (static prefixes and roots, dynamic snapshot through `withMutatedFixture`).
- **Deleted:** none.
- **Kept unchanged (regression guards):** every scenario of `features/idempotent_payment.feature` (S04 and S05 still reject the mutated workflow with the same assertions), the existing T-TRK-04 tests, and `packages/translate/test/sourcemap.test.ts`.

## Acceptance criteria
- [ ] Survey of `features/**` writers and spawned in-repo writers recorded in the handoff, with each classified; `rg -n "writeFileSync|copyFileSync|cpSync|renameSync|rmSync" features` shows no write whose target is a repo-relative path (or the single documented exception).
- [ ] Reproduction on unfixed code recorded (concurrent loop, failures out of N) and the same loop on fixed code gives 0 failures out of the same N.
- [ ] `pnpm exec vitest run tests/test-tree-purity.test.ts` -> passes; it fails on the unfixed `PaymentSteps.ts` (control recorded).
- [ ] Mutation proof: (M1) restore the in-place write in `withMutatedFixture` -> KILLED by the dynamic snapshot; (M2) put a `writeFileSync("fixtures/...")` in a step file -> KILLED by the static tripwire; (M3) drop `features` from the tripwire roots or `fixtures` from the snapshot -> KILLED (the detector self-test and the non-vacuity assertion). Each command and failing assertion recorded.
- [ ] `pnpm exec vitest run --project gherkin` -> exits 0; `git status --short fixtures features` is empty afterwards.
- [ ] `pnpm check` exits 0 (one full run on the final rebased tree)
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`)

## Pitfalls
- **The CLI may resolve imports and the project root relative to the repo.** A copy in `tmpdir()` may fail to resolve `../../fixtures/...` imports or `repoRelative` (T-TRK-04's handoff found `withProject` throws for a file outside `repoRoot`). Establish by experiment what `check` needs; copy the closure it needs into the temp dir rather than keeping the mutation in the repo. If the CLI genuinely requires an in-repo path, the fix is a per-run unique scratch dir under a gitignored root that no test reads (not the fixture itself), and the tripwire documents it; state which one in the handoff.
- **Restore on crash.** Copy-based mutation removes the need to restore, so do not leave a `finally` that writes the repo fixture back.
- **Stale mutated copy.** Use a fresh `mkdtemp` per call (scenarios may run in one worker with `isolate: false`).
- **The tripwire is an over-approximation.** Keep `ALLOWED` empty; a regex miss is closed by the dynamic snapshot, which is the load-bearing half.
- **Do not edit `VerifySteps.ts`** (T-CLAIM-02's, V8).

## Out of scope
- The group order or parallelism of vitest projects (T-TRK-02 / T-TRK-06).
- Timeouts (T-TRK-06).
- `VerifySteps.ts` and `scripts/tsl-census-e2e.mjs` (T-CLAIM-02).
- Anything in `../qadi`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
