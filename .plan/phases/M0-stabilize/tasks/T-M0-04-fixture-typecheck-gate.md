---
id: T-M0-04
title: "Fixture type-validity gate (ratcheting baseline)"
phase: M0
lane: legacy
status: review
owner: codex-root
claimed_at: 2026-09-26T08:57:00Z
size: M
priority: normal
depends_on: [T-M0-02, T-M0-13]
human_gate: null
touches:
  - "fixtures/tsconfig.json"
  - "fixtures/type-baseline.json"
  - "scripts/check-fixture-types.mjs"
  - "tests/check-fixture-types.test.ts"
  - "spec/process/definitions-of-done.md"
  - "spec/README.md"
  - "fixtures/README.md"
  - "scripts/check-steps/12-fixture-types.mjs"
kpis: [TSL-S1]
adrs: []
evidence: [EV-05, EV-20]
ccr: CCR-EL-098
---

# T-M0-04 — Fixture type-validity gate (ratcheting baseline)

> **Status:** `review` · **Size:** M · **Lane:** legacy · **Priority:** normal
> **Depends on:** [T-M0-02](T-M0-02-pin-toolchains.md), [T-M0-13](T-M0-13-check-steps.md)
> **Unblocks:** [T-M0-05](T-M0-05-fix-ill-typed-fixtures.md), [T-P0-03](../../P0-front-end/tasks/T-P0-03-project-loader.md)

## Goal

`pnpm check` fails if any fixture under `fixtures/apps/` has a TypeScript **error-category** diagnostic that isn't in a shrinking baseline allowlist, and it also fails if an allowlisted error no longer occurs (a ratchet).

## Why

10 of 47 fixtures fail `tsc --strict`, including wrong Effect error channels and an unsatisfied service requirement, yet they extract and carry proofs (EV-05). The new pipeline refuses ill-typed input (ADR-EL-006), so the corpus must become type-valid. A ratchet stops new cases while T-M0-05 fixes the old ones. (Related: ADR-EL-006, type-valid input only.)

## Read first

- [EV-05](../../../../.research/evidence/EVIDENCE-LOG.md)
- [EV-20](../../../../.research/evidence/EVIDENCE-LOG.md) (plugin diagnostics are advisory)
- `scripts/run-check.mjs` (STATIC_PRE list)
- `.harness/20-appendices/templates.md` T-15, T-16

## Deliverables

- `fixtures/tsconfig.json`: **`target: esnext`** (without it, `tsc` reports 3 errors inside `effect`'s own `.d.ts`: `AsyncDisposable`, `Symbol.asyncDispose`; review B7), `strict: true`, `module`/`moduleResolution: nodenext`, `allowImportingTsExtensions: true`, `noEmit: true`, `types: []`, `include: ["apps/**/*.ts"]`
- `scripts/check-fixture-types.mjs`: runs `node_modules/.bin/tsc -p fixtures/tsconfig.json --noEmit --pretty false`, parses `file(line,col): error TSnnnn: …`, and compares by `(file, code)` against `fixtures/type-baseline.json` (`[{file, code, reason}]`). Fails on a new error, fails on a stale baseline entry, prints a summary. `--report` prints counts only.
- `fixtures/type-baseline.json` with the 10 current files and one-line reasons (from EV-05)
- the gate added to STATIC_PRE in `scripts/run-check.mjs`
- a new DoD merge-gate row + CCR row; a vitest test for the output parser (`tests/check-fixture-types.test.ts`)

## Instructions

1. Create `fixtures/tsconfig.json` as specified. Run `node_modules/.bin/tsc -p fixtures/tsconfig.json --noEmit --pretty false`: expect **12 errors in 10 files** (2322 ×10, 2345, 7053; verified 2026-09-26). Errors in any path outside `fixtures/apps/` are a config bug; the script must fail on them, never baseline them.
2. Write the script. Use only `node:` built-ins. Parse with a regex anchored at line start: `^(.+?)\((\d+),(\d+)\): error TS(\d+): (.*)$`. Paths are repo-relative, `/` separators. The script is deterministic (sort before printing).
3. Write the baseline file, sorted by file then code.
4. Unit-test the parser and the ratchet logic on synthetic input (a new error → fail; a stale entry → fail; equal → pass).
5. Register it as check-step module `12-fixture-types.mjs` (static band, fail-fast). Add a DoD table row: `node scripts/check-fixture-types.mjs` | every fixture type-checks under `fixtures/tsconfig.json`, or is in the shrinking baseline.
6. Add a CCR row describing the defect class (fixtures that don't type-check were verified) and the new gate.

## Acceptance criteria

- [x] `node scripts/check-fixture-types.mjs` exits 0 on `main` with the 10-entry baseline
- [x] Temporarily adding `const x: number = "s"` to a copy of a fixture under `fixtures/apps/` makes the script exit 1 (describe the experiment in the handoff; revert it)
- [x] Removing one baseline entry makes it exit 1 (a stale-entry check, tested by the unit test)
- [x] `pnpm vitest run tests/check-fixture-types.test.ts` passes
- [x] `node spec/scripts/check-ccr.mjs && node spec/scripts/check-links.mjs` exit 0
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Gate on **error** diagnostics only. Plugin suggestions (codes 377xxx) aren't type errors (EV-20). With `tsc` they don't appear; with the API they do.
- Don't include `fixtures/corpus/negative` in the tsconfig: those files are deliberately unsupported (not ill-typed), and some may not type-check by design.
- `tsc` from TS 7 is a native binary via `node_modules/.bin/tsc`. Don't call `npx tsc` (it may resolve a different version).

## Out of scope

- Fixing the 10 fixtures (T-M0-05)
- Stricter flags (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`): recorded later by T-P0-03

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-26T09:01Z · codex-root · in-progress → review
- Did: added the strict NodeNext fixture tsconfig, the 10-pair shrinking baseline covering EV-05's 12 diagnostics in 10 files, a deterministic parser/ratchet CLI, static check-step 12, five focused parser/ratchet tests, DoD gate 14, and CCR-EL-098 documentation. `--report` emits counts only; diagnostics outside `fixtures/apps/` are configuration failures.
- Acceptance: `node scripts/check-fixture-types.mjs` → exit 0, 12 diagnostics / 10 files / 10 matching pairs; `node scripts/check-fixture-types.mjs --report` → 12 diagnostics, 10 pairs, 0 new/stale/outside; temporary `fixtures/apps/__type-gate-probe.ts` with `const __fixtureTypeGateProbe: number = "s"` → exit 1 with TS2322, then removed; focused Vitest → 1 file / 5 tests including new-error, stale-entry and outside-path failures; registries → 5 OK; links → 116 OK; CCR → 98 registered / 98 cited; plan → 146 tasks valid; Node 22.22.0 `pnpm check` → exit 0, 55 files / 286 tests and package typecheck passed.
- Evidence: implementation commit `5fb5001`; `fixtures/type-baseline.json`; the mutation output identified `fixtures/apps/__type-gate-probe.ts:35:7 TS2322` and the clean rerun restored 12 diagnostics in 10 files.
- Deviations: the gate is registered through the append-only `12-fixture-types.mjs` extension point delivered by T-M0-13, rather than editing `scripts/run-check.mjs`; this follows this task's updated instruction 5 and keeps the fixed runner unchanged.
- Open: none. No Lean or generated outputs changed; repeated gate/report runs were deterministic and the diff is confined to declared paths plus this task file.
- Next: an independent reviewer should rerun every command and both failure experiments from a fresh worktree, inspect parser/ratchet behavior, then merge or request changes.

### 2026-09-26T11:08Z · review_m0_04 · review → in-progress
- Did: independently reviewed every deliverable and the complete `main...dfa63ea` diff from a fresh detached worktree; verified the baseline inventory, parser/file-code ratchet, deterministic ordering, static-band fail-fast integration, CCR/spec registration, and declared-path scope.
- Acceptance: pinned Node 22.22.0 clean gate → 12 diagnostics / 10 files / exact 10-pair baseline; raw `tsc` → TS2322 ×10, TS2345 ×1, TS7053 ×1; focused Vitest → 1 file / 5 tests; registries → 5 OK; CCR → 98 registered / 98 cited; links → 116 OK; plan → 146 tasks valid; temporary copied-fixture TS2322 probe → exit 1 and cleanup; temporary extra stale baseline pair → exit 1 and cleanup; real `run-check.mjs` probe stopped at check-step 12 before the fixed legacy chain; full `pnpm check` → exit 0, 55 files / 286 tests, package typecheck passed.
- Finding: [ ] Reject an unsuccessful `tsc` invocation when its diagnostics are not matched by the located-line parser, and cover this with a regression test. Reproduction: temporarily remove `fixtures/tsconfig.json`, replace the baseline with `[]`, then run `node scripts/check-fixture-types.mjs`; TypeScript emits unlocated `error TS5058`, `parseTscOutput` returns `[]`, and the gate prints `0 diagnostics in 0 files; baseline matches` with exit 0. T-M0-05 is designed to empty the baseline, so a missing/unreadable config or another unlocated compiler failure would then make `pnpm check` false-green. Preserve the current expected nonzero `tsc` status for baselined fixture diagnostics while explicitly failing unparsed compiler/configuration failures.
- Open: one blocking false-green above. No implementation files were changed by the reviewer; all temporary mutations were restored, including the generated extraction dashboard.

### 2026-09-26T11:09Z · codex-root · in-progress → review
- Did: fixed the reviewer's false-green by classifying unlocated `error TSNNNN:` lines as compiler failures and failing any nonzero compiler result with neither located nor unlocated parseable diagnostics. Added a regression that feeds the exact TS5058 missing-config shape with an empty baseline and requires a failed assessment.
- Acceptance: focused Vitest → 1 file / 6 tests passed; normal `--report` → 12 diagnostics, 10 pairs, 0 new/stale/outside/compiler failures; the reviewer's exact temporary missing-`fixtures/tsconfig.json` plus empty-baseline experiment → TS5058 printed and exit 1, with both files restored; Node 22.22.0 `pnpm check` → exit 0, 55 files / 287 tests and package typecheck passed.
- Evidence: fix commit `de16dc6`; `assessFixtureTypeCheck` returns `passed: false` for the TS5058 regression and for silent nonzero compiler exits.
- Deviations: none.
- Open: none; generated dashboard restored and worktree clean apart from this handoff.
- Next: the independent reviewer should recheck the fail-closed fix and approve or request further changes.

### 2026-09-26T11:13Z · review_m0_04 · review → approved
- Did: independently re-reviewed fix `de16dc6` and handoff `1966da3` from a new detached worktree. The fix is confined to the fixture gate, its focused tests, and this task log; `assessFixtureTypeCheck` now distinguishes expected located fixture diagnostics from unlocated compiler failures while preserving exact file/code ratcheting.
- Acceptance: Node 22.22.0 focused Vitest → 1 file / 6 tests; clean gate and `--report` → 12 diagnostics / 10 pairs / 0 new, stale, outside, or compiler failures; exact missing-`fixtures/tsconfig.json` plus empty-baseline reproduction → unlocated TS5058 reported and exit 1; synthetic silent nonzero compiler result → failed assessment; registries → 5 OK; CCR → 98 registered / 98 cited; links → 116 OK; plan → 146 tasks valid; full `pnpm check` → exit 0, 55 files / 287 tests and package typecheck passed.
- Evidence: the previously blocking false-green is closed; all temporary mutations were restored, and only the known generated extraction dashboard changed in the detached worktree before cleanup.
- Open: none. Approved for rebase, post-rebase full gate, and merge under PROTOCOL §9.
