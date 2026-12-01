---
id: T-P6-34
title: "`ts-lean extract` reports an internal error it catches as a project refusal (exit 2) instead of `ts-lean internal error` (exit 1)"
phase: P6
lane: front
status: done
owner: wf27-impl-T-P6-34
claimed_at: 2026-12-01T09:02:35Z
size: S
priority: normal
depends_on: [T-P6-28]
human_gate: null
touches:
  - "packages/cli/src/commands/extract.ts"
  - "packages/cli/test/extract-internal-error.test.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: null
---

# T-P6-34 — extract keeps internal errors apart from refusals

> **Status:** `done` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** T-P6-28's review (wf24, 2026-12-01); filed by the orchestrator.

## Goal

`ts-lean extract` exits 2 with `project refused` only for a `ProjectRefused`. Any other exception caught around `extractTypeValid` / `tsirGoldenFiles` is reported as `ts-lean internal error: <message>` on stderr, exit 1, nothing written: the same convention `ts-lean analyze` and `claims` use (spec 010 §7, `CLAIMS_INTERNAL`).

## Why

`packages/cli/src/commands/extract.ts:88-97`: after the `ProjectRefused` branch, the fallback prints `extract: project refused: <message>` and returns 2. A front-end defect (the class T-P6-28 fixed: a thrown TypeError in instance naming) therefore looks like a refusal of the user's project. That hides defects from the crash-freedom gate and from users, and it miscounts a crash as an honest refusal.

## Read first

- `packages/cli/src/commands/extract.ts` (both `catch` blocks; the second, around `staleTsirFiles`, is a user-facing refusal of the output directory and stays exit 2)
- `packages/cli/test/extract-crash-freedom.test.ts` (T-P6-28): how it detects a crash; it must still distinguish crash from refusal after this change
- how `analyze` reports `ts-lean internal error` (spec 010 §7)

## Instructions

1. Test first: inject a throwing extractor (or a module path that makes the front throw a plain `Error`) and assert exit 1 and stderr `ts-lean internal error:`; assert a `ProjectRefused` still exits 2 with its diagnostics.
2. Change the fallback branch only. Keep the `staleTsirFiles` refusal as it is.
3. Check that `extract-crash-freedom.test.ts` still passes and that its crash detection still works with the new message (amend it under §6.3 if it matched the old text).

## Acceptance criteria

- [x] `npx vitest run packages/cli/test/extract-internal-error.test.ts packages/cli/test/extract-crash-freedom.test.ts` → exit 0
- [x] an injected plain `Error` → exit 1, `ts-lean internal error:`; a `ProjectRefused` → exit 2, unchanged output
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- Other commands' error handling.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · orchestrator · created
- From T-P6-28's reviewer open item (a).

### 2026-12-01T09:45Z · wf27-impl-T-P6-34 · in-progress → review
- Did: `packages/cli/src/commands/extract.ts`: the fallback of the first `catch` (around `extractTypeValid` / `tsirGoldenFiles`) now prints `ts-lean internal error: <message>` (or `String(error)` for a non-Error) on stderr and returns 1; nothing is written (the return precedes every write). The `ProjectRefused` branch and the `staleTsirFiles` refusal (exit 2) are unchanged. Doc comment and `EXTRACT_HELP` exit-code lists updated (1 = some refused, or an internal error). New `packages/cli/test/extract-internal-error.test.ts` (7 tests, in-process, no spawn: `vi.mock` wraps `pipeline/extract.ts`'s `extractTypeValid` around the real one, so a test can make it throw once): plain Error with and without `--json` → exit 1, stderr exactly `ts-lean internal error: <msg>`, empty stdout, nothing in the scratch dir; a malformed extract result makes `tsirGoldenFiles` throw a TypeError → exit 1, internal error; a non-Error throw → `ts-lean internal error: boom`; an injected `ProjectRefused` → exit 2, stdout the formatted diagnostic, stderr `extract: project refused: 1 error diagnostic(s); nothing written` (the unchanged output); a real loader refusal (TSL-E005 fixture) under `--json` → exit 2 with `projectErrors`; a foreign `manifest.json` in `--out` → the `staleTsirFiles` refusal, still exit 2, not an internal error. Test-first: red commit b1c7c9ed (4 failed, expected 2 to be 1), green after the fix.
- Acceptance:
  - `npx vitest run packages/cli/test/extract-internal-error.test.ts packages/cli/test/extract-crash-freedom.test.ts` → exit 0, 2 files, 15 tests passed
  - injected plain `Error` → exit 1, `ts-lean internal error:`; `ProjectRefused` → exit 2, unchanged output: the tests above (`a plain Error from the extractor …`, `an injected ProjectRefused still exits 2 …`, `a real loader refusal (TSL-E005) …`)
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception (a)/(b): the diff touches no scripts/, package.json, lockfile, lakefile, toolchain, schema.ts or vitest config)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (`front hygiene: ok`); `node scripts/check-plan.mjs` → exit 0 (584 tasks valid, 6 warnings, all pre-existing active-overlap warnings of other tasks); no generator output can change (no TSIR/Lean/digest/census input changed). `npx vitest run tests/vitest-projects.test.ts` → 7 passed (the new test spawns nothing; it stays in the unit project, no SPAWNING_TESTS entry).
- Pre-review gate: `npx vitest run packages/cli` → 28 files, 850 passed, 1 failed: `drt-gate.test.ts > the real oracle behind a mutating proxy (T-P4-05) > a request that never answers is div? (outside) …` (`expected 'fail' to be 'pass'`, a timing test); re-run alone (`-t "a request that never answers"`) → passed, loadavg 41.22 before / 48.09 after (§11.10: load flake, not this diff; it does not run extract). Check-steps (extraction-outcome inputs: the fallback exit code feeds `scripts/tsl-census-generality.mjs`'s problem marker): `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 88-census-generality-fresh` → exit 0 (census unchanged: no generality library reaches the fallback); `--step 71-census-freshness` → exit 0. No TSIR/translator/Lean check-step input changed.
- Implementer mutations (each applied to extract.ts alone, `npx vitest run packages/cli/test/extract-internal-error.test.ts`):
  - fallback `return 1` → `return 2` → killed by `a plain Error from the extractor exits 1 … (--json false/true)` and `a TypeError while building the manifest …` (4 failed)
  - fallback message back to `extract: project refused: ${…}` → killed by the same 4 tests
  - `ProjectRefused` branch disabled (`if (false)`) → killed by `an injected ProjectRefused still exits 2 …` and `a real loader refusal (TSL-E005) …` (2 failed)
  - message `${String(error)}` only (drop the `instanceof Error` arm) → killed by `a plain Error from the extractor …` (2 failed)
  - message `${(error as Error).message}` only (drop the `String(error)` arm) → killed by `a non-Error throw is reported by its string form`
- Read-first check: `extract-crash-freedom.test.ts` did not match the old fallback text; it rejects exit 2 without `projectErrors`, and an internal error now exits 1 with empty stdout, which its exit-0/1 path rejects (no summary line, `JSON.parse` of nothing), so it still tells a crash from a refusal: not amended (outside touches, no need). Its doc comment's last sentence ("an exit 2 without the project-refusal report, which is how the command reports any other error it catches") is now stale; left as an open item rather than widening touches for a comment. `scripts/tsl-census-generality.mjs` already treats exit 1 without the JSON/summary (`jsonEnd < 0`) as `extraction failed`, so a future internal error is no longer misreported there as `project refused by extract (exit 2)`.
- Diff inside touches: `git diff --stat main...HEAD` → extract.ts, extract-internal-error.test.ts, this task file; no tracker on the branch.
- Open: (a) stale last sentence of the `extract-crash-freedom.test.ts` header comment (cosmetic; a later task touching that file can fix it). Next: reviewer §9 / merge train.

### 2026-12-01T10:40Z · wf27-rev-T-P6-34 · review (approved (train))
- Step 1 (diff): `git diff --stat main...HEAD` → extract.ts, extract-internal-error.test.ts, this task file only (inside touches); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Only the fallback of the first `catch` changed; the `ProjectRefused` branch and the `staleTsirFiles` refusal (exit 2) are untouched; Out of scope respected. No §7 exception (a)/(b) (no scripts/, package.json, lockfile, lakefile, toolchain, schema.ts, vitest config): train applies. Deviation (crash-freedom test not amended) accepted: it never matched the old text, and probe M6 below shows it still fails on an internal error.
- Probes at the public interface (`pnpm ts-lean extract`, rebased tree): a nonexistent tsconfig, a directory as `--project`, a malformed tsconfig → each exit 2 with located TSL-E003 / TSL-E002+E001 diagnostics and `project refused` (user errors still arrive as `ProjectRefused`, not as internal errors).
- Step 2 (acceptance): `npx vitest run packages/cli/test/extract-internal-error.test.ts packages/cli/test/extract-crash-freedom.test.ts` → exit 0, 2 files, 15 passed; the plain-Error (exit 1, `ts-lean internal error:`) and ProjectRefused (exit 2, unchanged output) criteria are those tests, re-run here.
- Step 3 (reviewer mutations, each applied alone and restored):
  - M1 fallback prefix → `extract: internal error:` → killed (extract-internal-error, 4 failed)
  - M2 `staleTsirFiles` catch `return 2` → `return 1` → killed (`the output-directory refusal … stays exit 2`)
  - M3 fallback creates `outDir` before `return 1` → killed (3 failed, `nothing written`)
  - M4 fallback also prints to stdout → killed (3 failed, `out` empty)
  - M5 `ProjectRefused` branch `return 2` → `return 1` → killed (2 failed)
  - M6 a plain Error thrown on every run inside the `try` → extract-crash-freedom.test.ts 7 failed (it still tells an internal error from a refusal)
  - M7 (test) drop the injected rejection from the plain-Error test → killed (2 failed: the injection is load-bearing)
  - Survivors: none.
- Step 4 (cheap gates, rebased tree): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (`front hygiene: ok`); `node scripts/check-plan.mjs` → exit 0 (584 tasks valid, 9 warnings: stale tracker, by design on a branch, and other tasks' active overlaps); `npx vitest run tests/vitest-projects.test.ts` → 7 passed (new test spawns nothing, no SPAWNING_TESTS entry needed). No generator output can change.
- Step 5 (pre-merge gate, rebased onto main 15da21b0): R4: no regenerated artifact listed, nothing to regenerate. `npx vitest run packages/cli` → exit 0, 28 files, 851 passed (loadavg 34.20 after). `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness` → exit 0; `--step 88-census-generality-fresh` → exit 0.
- `pnpm check` exits 0: left to the merge train (§9.1), not run by the reviewer.
- Open (non-blocking, for a later task): (a) the implementer's open item, the stale last sentence of the `extract-crash-freedom.test.ts` header comment; (b) a front error whose message already starts with `ts-lean internal error:` (e.g. `assertWellScoped`, packages/front/src/tsir-scope.ts) is now printed with the prefix twice (`ts-lean internal error: ts-lean internal error: ill-scoped TSIR …`), cosmetic; (c) pre-existing: `EXTRACT_HELP` exit 2 does not list the output-directory refusal (the doc comment now does).
- Verdict: approved (train)
train: ready

### 2026-12-01T10:28Z · wf27-train-1 · review → done
- Merge train wf27-train-1 (PROTOCOL §9.1), carrying T-P6-34 then T-P6-35, stacked on main d3fa4486 by cherry-pick, both applied cleanly. Position 1 of 2 (rebased from 15da21b0 onto d3fa4486).
- R4: no carried task lists a regenerated artifact; nothing regenerated (the full gate's generator steps 72/74/77 and verify digest test passed on the stack).
- full gate: train wf27-train-1, `pnpm check` exit 0 on the stack top f6b24d0d (93 steps, run-check: all steps passed; vitest 3 failed | 12456 passed, the 3 failures being the KNOWN-FAILURE evaluate-decision.differential tests; baseline-only: yes). Load at start 21.68, 13.74 at the end. main did not move during the gate.
- Ticked "`pnpm check` exits 0"; status done.
