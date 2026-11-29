---
id: T-CHK-41
title: "scanAnyTypedValues contains a contained checker panic, not every error: a defect of the scan is thrown"
phase: CHK
lane: front
status: done
owner: wf5-impl-T-CHK-41
claimed_at: 2026-11-29T20:00:01Z
size: S
priority: normal
depends_on: [T-CHK-13, T-CHK-23, T-CHK-37]
human_gate: null
touches:
  - "packages/front/src/trust.ts"
  - "packages/front/test/empty-tuple.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09]
findings: [C09.44]
fulfils: []
relates: [T-CHK-13, T-CHK-20]
---

# T-CHK-41 — The trust scan catches the panic, not everything

> **Filed 2026-10-10 under PROTOCOL §6.5** (`[claude-impl-chk13]`) from the T-CHK-13 implementation.

## Goal
`scanAnyTypedValues` (`packages/front/src/trust.ts`) contains the contained checker panic it asks for (`CheckerPanicError`, T-CHK-13) and the infinite literal (`InfiniteLiteralTypeError`); any other error is a defect of the scan and is thrown, as `collectTypeDecls` and the trust analysis of module state (`module-init.ts`) now do.

## Why
T-CHK-20 wrote `try { type = certain(() => adapter.typeAt(node)) } catch (error) { if (!(error instanceof InfiniteLiteralTypeError)) answered = false }`: every other error (a `TypeError` out of the scan itself) is recorded as an unknown node and the declaration is refused as if the checker had panicked. Safe (a refusal), but a defect of the scan reads as a checker panic: the cause is lost, and T-CHK-13's rule (a catcher that owns a declaration catches `CheckerPanicError`, never a bare error) does not hold here. T-CHK-13 introduced the class; this task applies it at the one catcher T-CHK-13 did not own.

## Findings addressed
- C09.44: closed.

## Decision
- D-09 enforcement (ii): a contained native read that panics is refused; a defect is not swallowed with it.

## Read first
- `packages/front/src/trust.ts` (`scanAnyTypedValues`), `packages/front/src/tsapi.ts` (`CheckerPanicError`), T-CHK-20 and its `empty-tuple.test.ts`.

## Deliverables
- `trust.ts`: the `catch` rethrows what is not a `CheckerPanicError`.
- A test that injects a non-panic error into the scan (a proxy adapter whose `typeFacts` throws a `TypeError`, as `panic-survivors.test.ts` does for the collection) and sees it thrown, with the control: the `[]` node (a real contained panic) is still recorded as unknown and its declaration refused.

## Instructions
1. Change the catch; keep the unknown-node rule.
2. Test and mutation (catch-all back: the defect test fails; unknown not recorded: the `[]` test fails).

## Tests replaced (deleted / moved)
- **New at the interface:** one case in `empty-tuple.test.ts`.

## Acceptance criteria
- [x] The two mutations each fail a named test.
- [x] `pnpm vitest run packages/front/test/empty-tuple.test.ts packages/front/test/lower-panic.test.ts` exits 0.
- [x] `node scripts/check-plan.mjs` exits 0

## Out of scope
- Any other catcher.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T20:10Z · wf5-impl-T-CHK-41 · in-progress → review
- Did: `scanAnyTypedValues` (`packages/front/src/trust.ts`) now rethrows from its `catch` anything that is not a `CheckerPanicError`. `InfiniteLiteralTypeError` (a subclass) still counts as answered, and every other contained panic is still recorded as an unknown node, so the unknown-node rule is unchanged. Two new cases in `empty-tuple.test.ts`, in a nested describe "the scan catches the contained panic, not everything (T-CHK-41)", call the scan directly over `fixtures/empty-tuple/return` through `withProject`:
  - "control: the [] node the checker panics on is recorded as an unknown": a real contained panic, with the unknown's span checked to be exactly the `[]` node.
  - "a TypeError out of the scan's typeAt is thrown, not recorded as an unknown": a proxy adapter throws a `TypeError` from the first `typeAt`, and the test expects a `TypeError` that is not a `CheckerPanicError`.
- Deviation (local; keeps the Goal and D-09 (ii)): the Deliverables say to inject through a proxy whose `typeFacts` throws. In `scanAnyTypedValues`, `typeFacts` is called outside the `try`, so a `typeFacts` defect already propagated before this change, and that test would not fail under the catch-all mutation. The only call the `catch` guards is `certain(() => adapter.typeAt(node))`, so the injection goes through `typeAt`. The test was red before the fix (commit 1: `expected undefined to be an instance of TypeError`).
- Acceptance:
  - Mutation 1 (catch-all back: the rethrow line commented out) → "a TypeError out of the scan's typeAt is thrown, not recorded as an unknown" fails (1 failed | 6 passed). Mutation 2 (`unknowns.push` removed) → "control: the [] node the checker panics on is recorded as an unknown" fails, and so do the existing scan-only, scan-any and scan-class (4 failed | 3 passed). Both mutations were reverted.
  - `pnpm vitest run packages/front/test/empty-tuple.test.ts packages/front/test/lower-panic.test.ts` → exit 0, 178 passed (load 6.7).
  - `node scripts/check-plan.mjs` → exit 0, 525 tasks valid (2 warnings: both trackers stale on the branch, by design per §5).
- Cheap gates: `pnpm typecheck:packages` → exit 0. `node scripts/check-front-hygiene.mjs` → "front hygiene: ok". `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → 49 goldens byte-identical. `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 132 corpus files byte-identical (the scan runs in every extraction, so a defect it had swallowed would show up there). `pnpm vitest run packages/front/test/panic-survivors.test.ts` → 32 passed. `pnpm vitest run packages/front` → 87 files, 5898 tests passed: no extraction depended on the old catch-all.
- Full `pnpm check`: not run, and §7 does not require it (no scripts/, config, lockfile or schema change).
- `git diff --stat main...HEAD`: only `packages/front/src/trust.ts`, `packages/front/test/empty-tuple.test.ts` and this task file. No tracker edits.
- Open: none.

### 2026-11-29T21:35Z · wf5-rev-T-CHK-41 · review → done
- Reviewed (PROTOCOL §9) from the task worktree, independently of the implementer's log. Diff vs `main` touches only `packages/front/src/trust.ts`, `packages/front/test/empty-tuple.test.ts` and this task file, all in `touches`; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` prints nothing. No spec/ change, no CCR needed, no regenerated artifact listed (R4: nothing to regenerate). The branch base is `main` 7dfebe90, so no rebase was needed.
- Deviation judged: accepted. In `scanAnyTypedValues` `adapter.typeFacts(type)` is called after the `try`/`catch`, so only `certain(() => adapter.typeAt(node))` is guarded; a `typeFacts` injection could not distinguish the catch-all from the fix. Injecting through `typeAt` is the only test that pins the Goal (D-09 (ii)).
- Acceptance re-run:
  - `pnpm vitest run packages/front/test/empty-tuple.test.ts packages/front/test/lower-panic.test.ts` → exit 0, 178 passed.
  - `node scripts/check-plan.mjs` → exit 0, 525 tasks valid (2 warnings: trackers stale on the branch, by design).
- Mutations (implementation), each reverted:
  - rethrow line removed (catch-all back) → "a TypeError out of the scan's typeAt is thrown…" fails (killed).
  - rethrow narrowed to `!(error instanceof InfiniteLiteralTypeError)` (real panics rethrown) → 6 tests fail incl. the control (killed).
  - `unknowns.push` removed → control + scan-only/scan-any/scan-class fail (killed).
  - rethrow narrowed to `error instanceof TypeError` → SURVIVES (the defect test injects only a `TypeError`). Not a bounce: the Deliverables name a `TypeError` injection, and the fix as written is the general one.
- Mutations (new tests): injected error changed to `new CheckerPanicError("probe")` → the defect test fails (killed); control's expected span shifted by `"return ".length` → control fails (killed).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `gen-tsir-goldens.mjs --check` → 49 byte-identical; `gen-corpus-lean.mjs --check` → 132 byte-identical; `pnpm vitest run packages/front/test/panic-survivors.test.ts` → 32 passed.
- Full `pnpm check` on the final tree (7dfebe90 + branch) → exit 0, "run-check: all steps passed"; vitest 3 failed | 10775 passed, the 3 failures are the known `evaluate-decision.differential` KNOWN-FAILURE baseline. baseline-only: yes. Load after the run: 12.67 19.49 16.48.
- Verdict: approved; merged with `git merge --ff-only`.
- `main` moved after the full run to 98d43e27 (`plan(tasks): file T-BLT-37`, plan files only: `.tasks/FINDINGS.md`, `.tasks/TRACKER.md`, the BLT README/EXIT and a new task file; no code). Rebased; re-ran what it can affect: `node scripts/check-plan.mjs` → exit 0, 526 tasks valid (2 stale-tracker warnings, by design on a branch).
