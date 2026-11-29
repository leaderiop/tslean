---
id: T-VAL-09
title: "The D-04 deletion grep returns nothing: SENTINEL_SPELLINGS is renamed in tsir/value.ts and the 'retype' pattern no longer collides with the front's retyped"
phase: VAL
lane: process
status: done
owner: wf2-impl-T-VAL-09
claimed_at: 2026-11-29T11:56:57Z
size: S
priority: normal
depends_on: [T-VAL-05, T-VAL-07]
human_gate: null
touches:
  - "packages/tsir/src/value.ts"
  - "packages/tsir/test/value.test.ts"
  - ".tasks/epics/VAL/README.md"
kpis: []
adrs: [ADR-EL-014]
evidence: []
ccr: null
decision: [D-04, D-09]
findings: [C04.10]
fulfils: []
relates: [T-BUG-03, T-VAL-01, T-SRC-03, T-VAL-EXIT]
---

# T-VAL-09 — The D-04 deletion grep returns nothing

> **Filed under PROTOCOL §6.5** by the T-VAL-EXIT implementer (`[impl-val-exit]`), from the exit measurement of 2026-10-11 on `main` `f83f54bd`.

## Goal
`rg -n 'SENTINEL_SPELLINGS|unambiguous|retype|encodingInhabits|tslValueEncoder|ValueTypeContext|stringTyped|sentinelText|UNITS_CACHE|encodeValue|decodeValue' packages/*/src` (T-VAL-EXIT criterion 3, D-04 Verification) returns no line.

## Why
On `main` it returns two kinds of hit, neither a surviving workaround:
- `packages/tsir/src/value.ts:269,288`: `SENTINEL_SPELLINGS`, the set `toJson` uses to write a sentinel-spelled string as `{utf16}` (T-BUG-03). T-VAL-01 deleted DRT's namesake; this is the one canonical rule (spec 009 section 1) and stays, but it carries a name the gate forbids. T-VAL-04 renamed three such innocent names for the same reason (`decodeValue` in reify, `encodeKeyAt`, `resolveType` in `decls.ts`); this is the fourth.
- `packages/front/src/value-sources.ts` (9 hits), `packages/front/src/ownership/exact.ts` (2): the `retyped` property of an `is` value source (`acrossRetyping`, `retyped: true` for `assumeCast`), D-09's own vocabulary (Glossary "Value source"). D-04's pattern `retype` was written for DRT's `retype` function (deleted by T-VAL-01); as a substring it matches this unrelated property.

## Findings addressed
- C04.10: closed (gate wording and one name).

## Decision
- D-04 Verification (the grep) and D-09 (`retyped` is a named property of a value source). D-09 is binding for the front, so the front keeps `retyped`; the D-04 pattern is narrowed, not the front renamed.

## Deliverables
- `packages/tsir/src/value.ts`: `SENTINEL_SPELLINGS` renamed (suggested `NUMBER_SENTINEL_TEXTS`); no behaviour change. `packages/tsir/test/value.test.ts`: any mention follows.
- `.tasks/epics/VAL/README.md` Exit gate: the `retype` alternative becomes `\bretype\b` (word boundary), with a sentence saying why (the front's `retyped`/`acrossRetyping` are D-09 vocabulary). The same one-token change is recorded in the T-VAL-EXIT handoff when it re-measures; the decision text D-04 is not edited (PROTOCOL §10: a decision a task cannot satisfy literally is recorded, not rewritten): the handoff cites this task as the reconciliation.

## Instructions
1. Rename the constant (two lines), run `pnpm vitest run packages/tsir`.
2. Re-run the exact gate with `\bretype\b`; it must print nothing.
3. Confirm `rg -n 'retype' packages/drt/src packages/smt/src packages/cli/src packages/translate/src packages/tsir/src` prints nothing (the substring form is clean in every source tree except the front's D-09 property; `packages/tsir/test/flows.test.ts` has an unrelated test helper named `retype`, and the gate covers `packages/*/src` only).

## Tests replaced (deleted / moved)
- **New at the interface:** none (a rename).
- **Deleted as waste:** none.
- **Kept unchanged (regression guards):** every `value.*` test; the golden corpus (the wire is unchanged).

## Acceptance criteria
- [x] `rg -n 'SENTINEL_SPELLINGS|unambiguous|\bretype\b|encodingInhabits|tslValueEncoder|ValueTypeContext|stringTyped|sentinelText|UNITS_CACHE|encodeValue|decodeValue' packages/*/src` → no match.
- [x] `rg -n 'retype' packages/drt/src packages/smt/src packages/cli/src packages/translate/src packages/tsir/src` → no match.
- [x] `pnpm vitest run packages/tsir/test` passes; the golden corpus is unchanged (`git diff --stat` shows no `value.golden.json` change).
- [x] `node scripts/check-plan.mjs` exits 0; `pnpm check` exits 0.

## Pitfalls
- Do not rename `retyped` in the front: D-09 names it, and `ownership-exact`, `value-sources`, `flows` and `nested-option` tests pin it.

## Out of scope
- Editing D-04.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T09:58Z · claude-orchestrator · claimed → todo
- stale-claim released by claude-orchestrator: no branch `tsl/T-VAL-09-*` and none 48 h after claimed_at (PROTOCOL §5); no worktree, no commits to recover.

### 2026-11-29T13:30Z · wf2-impl-T-VAL-09 · in-progress → review
- Did: `packages/tsir/src/value.ts` `SENTINEL_SPELLINGS` renamed `NUMBER_SENTINEL_TEXTS` (2 lines, no behaviour change; `packages/tsir/test/value.test.ts` never named it, so it is untouched). `.tasks/epics/VAL/README.md` Exit gate: `retype` became `\bretype\b`, with a sentence saying why (the front's `retyped`/`acrossRetyping` are D-09 value-source vocabulary). D-04 not edited; the T-VAL-EXIT re-measure should cite this task as the reconciliation of D-04's grep wording.
- Acceptance:
  - `rg -n 'SENTINEL_SPELLINGS|unambiguous|\bretype\b|encodingInhabits|tslValueEncoder|ValueTypeContext|stringTyped|sentinelText|UNITS_CACHE|encodeValue|decodeValue' packages/*/src` → no output, exit 1
  - `rg -n 'retype' packages/drt/src packages/smt/src packages/cli/src packages/translate/src packages/tsir/src` → no output, exit 1 (substring `retype` remains only in `packages/front/src/value-sources.ts` (9) and `packages/front/src/ownership/exact.ts` (2), the D-09 property)
  - `pnpm vitest run packages/tsir/test` → exit 0, 24 files, 1780 passed; `git diff --stat main...HEAD` shows no `value.golden.json` (or any fixture) change
  - `node scripts/check-plan.mjs` → exit 0 (520 tasks valid; 2 stale-tracker warnings, by design on a branch)
  - `pnpm check` → exit 1, baseline-only: yes. 89 of 90 steps ok; the vitest step's 4 failures are the 3 KNOWN-FAILURE `evaluate-decision.differential` tests and `packages/translate/test/oracle.test.ts` "no request that Node diverged on was answered by the oracle within the old 20 s window (T-TRK-03)", which fails on `main` too (under diagnosis by another agent). Re-run alone (`pnpm vitest run packages/translate/test/oracle.test.ts -t 'T-TRK-03'`) → 1 passed; loadavg 15.91 14.93 17.60 before, 17.92 15.36 17.73 after.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok", exit 0; no generator output can change (a private constant rename): the full check's goldens/corpus/determinism steps (14, 72, 74, 77) are ok.
- Scope: `git diff --stat main...HEAD` → `.tasks/epics/VAL/README.md`, this task file, `packages/tsir/src/value.ts` only; no tracker edits.
- Mutations: none asked for (a rename, no new test).
- Open: none.

### 2026-11-29T13:45Z · wf2-rev-T-VAL-09 · review → done
- Reviewed (§9, a different agent): diff = `packages/tsir/src/value.ts` (2-line rename, no behaviour change), the VAL README Exit gate (`retype` → `\bretype\b` plus the reason), this task file; matches Deliverables; D-04 not edited (Out of scope); front `retyped` untouched (Pitfall). `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Deviation (README gate still omits `encodeValue|decodeValue`) judged acceptable: pre-existing, not a Deliverable, and the acceptance grep with both names prints nothing; T-VAL-EXIT's criterion carries them.
- Acceptance (re-run on the branch):
  - `rg -n 'SENTINEL_SPELLINGS|unambiguous|\bretype\b|…|encodeValue|decodeValue' packages/*/src` → no output, exit 1
  - `rg -n 'retype' packages/drt/src packages/smt/src packages/cli/src packages/translate/src packages/tsir/src` → no output, exit 1 (substring hits only in `packages/front/src/value-sources.ts` 9, `ownership/exact.ts` 2)
  - `pnpm vitest run packages/tsir/test` → 24 files, 1780 passed; no fixture/golden in the diff
  - `node scripts/check-plan.mjs` → exit 0 (520 valid, 2 stale-tracker warnings by design)
- Mutations (4 killed, 0 survivors): M1 drop `|| NUMBER_SENTINEL_TEXTS.has(…)` → 4 tsir tests fail; M2 drop `"-Inf"` from the set → 4 fail; M3 gate probes: an `export function retype` added to `drt/src/compare.ts` is matched by the narrowed gate, and reverting the rename (`SENTINEL_SPELLINGS`) is matched (2 lines) — the narrowing loses no workaround detection; M4 partial rename → `pnpm typecheck:packages` TS2304.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok.
- Rebased onto `main` 28152b49 (plan-only commits); R4: no regenerated artifact listed, none to regenerate.
- Full `pnpm check` (once, rebased tree) → exit 1, 89/90 steps ok; vitest 10398 tests, 4 failed: the 3 KNOWN-FAILURE `evaluate-decision.differential` tests and `packages/translate/test/oracle.test.ts` "… within the old 20 s window (T-TRK-03)" (known failing on `main`, under diagnosis by another agent). Re-run alone → 1 passed; loadavg 18.89 23.80 20.90 before, 18.26 23.58 20.85 after. baseline-only: yes.
- `main` moved after the full run (ddac64c3, 9d4cdc34: plan(tasks) filings touching only `.tasks/` task/README/FINDINGS files and the tracker, no package code): rebased onto 9d4cdc34 and re-ran what they can affect, `node scripts/check-plan.mjs` → exit 0 (521 valid); no code, generator or test input changed, so the full run stands.
