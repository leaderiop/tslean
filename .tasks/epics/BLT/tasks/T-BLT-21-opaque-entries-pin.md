---
id: T-BLT-21
title: "A catalogue-level pin that the formerly pinned opaque built-ins stay opaque: no form, an opaque external from the facade/translator, one real-Lean elaboration"
phase: BLT
lane: translate
status: done
owner: wf16-impl-T-BLT-21
claimed_at: 2026-11-30T22:09:25Z
size: S
priority: normal
depends_on: [T-BLT-07, T-BLT-09, T-TRK-14, T-TRK-16, T-PIPE-07, T-OUT-16, T-CHK-25, T-OUT-21, T-FLOW-25, T-FLOW-24, T-FLOW-28, T-CHK-46]
human_gate: null
touches:
  - "packages/translate/test/opaque-entries.test.ts"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-03]
findings: [C03.19]
fulfils: []
relates: [T-BLT-07, T-BLT-08]
---

# T-BLT-21 — The formerly pinned opaque built-ins stay opaque

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-BLT-07 handoff ("Tests lost"). T-BLT-08 is not amended; this task depends on T-BLT-09, and `vitest.config.ts` is ordered after T-TRK-14, T-TRK-16 and T-PIPE-07 (V8).

## Goal
A test enumerates the registry entries `libcall-rows.test.ts` used to pin as `opaque` (`Array#prototype.join`, `Number#isFinite`, `Object#keys`, `String#prototype.trim` and every other entry that test listed; read the deleted file with `git show 3a1b1ae3^:packages/translate/test/libcall-rows.test.ts` or `git log --diff-filter=D -- packages/translate/test/libcall-rows.test.ts`) and asserts, per entry, that the catalogue row has no form, and that lowering plus the facade/translator emit an opaque external (`extCall`) for it, with at least one of them elaborated by real Lean.

## Why
T-BLT-07 deleted `libcall-rows.test.ts`. Its "this entry stays `opaque`" pins were dropped: status now derives from catalogue rows with no forms, and only `Number.isFinite` is still pinned (an `extCall` in `lower-expr.test.ts:337`). Giving one of these entries a form by accident (a row edit, a new form id) would move a call from the ASSUMED register to a modelled translation with no test failing.

## Findings addressed
- C03.19 (new, `.tasks/FINDINGS.md`): the opaque-status pins were lost with `libcall-rows.test.ts`.

## Decision
- D-03: status derives from forms; this task pins the derivation for the entries that were previously asserted opaque. It re-decides nothing.

## Read first
- The deleted `libcall-rows.test.ts` (its list of opaque entries); `packages/tsir/src/builtins/catalogue.ts` (`catalogueRows`, `builtinRow`), `packages/tsir/test/builtins-forms.test.ts`.
- `packages/translate/test/facade.test.ts` (the real-Lean `#check` probe via `support/lean-probe.ts`; a new test that reaches it goes in SPAWNING_TESTS, rule (d) of `tests/vitest-projects.test.ts`, which means `vitest.config.ts` is touched: check tracker V8 first and add the ordering edge).
- `packages/front/test/lower-expr.test.ts:330-345`.

## Deliverables
- `packages/translate/test/opaque-entries.test.ts`: a table of the formerly pinned entries (taken from the deleted file, not from memory). For each: the catalogue row (`builtinRow(builtinRef(id))`) has an empty `forms` set (or the field the catalogue uses for "no form"); a hand-built `extCall` for it translates (through `translate()` or the facade's public emitter) to the opaque-external shape, not a facade name; and one entry (`Array#prototype.join`) is emitted into a module that real Lean elaborates (`lean()` from `support/lean-probe.ts`), with a control that the same shape over a modelled entry differs.
- `vitest.config.ts`: the file is added to `SPAWNING_TESTS` if it spawns (edit only that list).

## Instructions
1. Recover the list; show each entry's row today.
2. Write the table test; run it green.
3. Mutations (report killed/survivors): give `Array#prototype.join` a form in the catalogue (kills the no-form assertion); make the facade resolve an opaque entry to a facade name (kills the emission assertion); drop one entry from the table (the count pin against the recovered list kills it).

## Tests replaced (deleted / moved)
- **New:** `opaque-entries.test.ts`. **Deleted:** none. **Kept:** `facade.test.ts`, `lower-expr.test.ts` untouched.

## Acceptance criteria
- [x] `pnpm vitest run packages/translate/test/opaque-entries.test.ts` exit 0, with the three mutations above each turning it red.
- [x] Every entry of the deleted file's opaque list appears in the table — the count is asserted in the test.
- [x] `pnpm typecheck:packages`, `node scripts/check-plan.mjs` exit 0.

## Out of scope
- Re-adding `libcall-rows.test.ts`; changing any row or form.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-30T23:58Z · wf16-impl-T-BLT-21 · in-progress → review
- Did: `packages/translate/test/opaque-entries.test.ts` (new, 43 tests). The table is the 13-id opaque list of the deleted file, recovered with `git show 891e1d1e^:packages/translate/test/libcall-rows.test.ts` (the task's `3a1b1ae3^` does not contain the file; `git log --diff-filter=D` names 891e1d1e, the T-BLT-07 commit): Array#prototype.join, Number#isFinite/isInteger/isNaN, Object#entries/hasOwn/keys, String#prototype.endsWith/includes/indexOf/slice/startsWith/trim. Each row today: `forms: []`, registry status `opaque` (shown by a throwaway probe before the test was written). Per entry: (1) `builtinRow(builtinRef(lib)).forms` is `[]`, and the lowered `x:` id (spelled owner, e.g. `x:es/NumberConstructor#isFinite`) canonicalises to the same row, also formless; (2) the lowering's decision: `libraryRegistry` status `opaque` and `selectForm` returns `unmodelled` (so `lower/expr.ts` emits an `extCall`); (3) a hand-built `extCall` through `translate()` (`translateOne`) is emitted as `TsLeanCorpus.External.<externalSignature(...).name>`, contains no `facadeNames()` name, and `External.lean` declares the `opaque`. Real Lean: a module with `joinProbe` (the join `extCall`) and `includesControl` (a `libCall` of the modelled `Array#prototype.includes`, form `Array.includes:num`, same member-call shape) elaborates with the program's own External/Shapes files (`#check` of the external); the control emits a facade name (`TsLean.Array.includesM`) and no external; a second control drops the External declarations and Lean rejects the module with `Unknown identifier TsLeanCorpus.External.ext_es_Array_prototype_join_a9a7eda5`. `vitest.config.ts`: the file is added to `SPAWNING_TESTS` (it reaches `support/lean-probe.ts`; rule (d)), after `nullish-non-option-left`.
- Acceptance:
  - `pnpm vitest run packages/translate/test/opaque-entries.test.ts` → exit 0, 43 passed (spawning project)
  - mutations: (a) `instance(owner, "join", ["Array.concat"], …)` added in `packages/tsir/src/builtins/es/array.ts` → 2 failed (no-form + lowering-decision tests of Array#prototype.join): killed; (b) `expr.ts` extCall emits `TsLean.Array.includesM` for `x:es/Array#prototype.join` → 4 failed (emission, control-differs, real-Lean elaborate, no-External control): killed; (c) the `String#prototype.trim` row dropped from the table → 1 failed (`expected [ Array(12) ] to deeply equal [ Array(13) ]`): killed. Survivors: none. All mutations reverted (`git status` clean).
  - count pin: `TABLE.map(e => e.lib)` equals the 13 recovered ids, `toHaveLength(13)`
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-plan.mjs` → exit 0 (stale-tracker warnings only, by design on a branch)
  - `node scripts/check-front-hygiene.mjs` → exit 0; `pnpm vitest run tests/vitest-projects.test.ts` → exit 0 (rule (d) green)
  - full `pnpm check` (required by §7: the diff touches `vitest.config.ts`), on dbe63531 → exit 1: failures = the 3 KNOWN-FAILURE `evaluate-decision.differential` tests + `packages/cli/test/drt-gate.test.ts > the real oracle behind a mutating proxy (T-P4-05) > a request that never answers is div? (outside)…` (timing, load 38/41/32 during the run); that test re-run alone → 1 passed (load 24.41 before, 35.46 after). Every other step of the 91-step summary ok.
- Tree: 040a29b0081b2407792c80120399d162675bdf95 (HEAD dbe63531); base c24ec1ca (main has since moved to 7c77ba89, not rebased)
- Baseline-only: yes, modulo the drt-gate timing flake (passed alone, §11.10)
- Probes: 3 mutations, 3 killed, 0 survivors
- Regenerated artifacts: unchanged (test-only diff; no generator input touched)
- Flakes: drt-gate.test.ts "a request that never answers is div?" failed in the full run at load ~38-41, passed alone at load 24-35
- Evidence: commit dbe63531
- Deviations: 1. The recovery command in the task (`git show 3a1b1ae3^:…`) names a commit whose parent lacks the file; the file was read from `891e1d1e^` (the deleting commit, found with the task's alternative `git log --diff-filter=D`). Accepted (same content the task means). 2. The lowering half is pinned at its decision points (registry status and `selectForm`, which `lower/expr.ts` consults before emitting an `extCall`) rather than by lowering a TS fixture: a fixture would be a file outside `touches`; `lower-expr.test.ts` already pins one real lowering (`Number.isFinite`). Reviewer to judge.
- Open: none
- Next: reviewer: rebase onto main, re-run the three mutations, full check once.

### 2026-12-01T00:40Z · wf16-rev-T-BLT-21 · review → done
- Did: independent review per PROTOCOL §9 (implementer's log not trusted). Diff vs Deliverables/Out of scope: only `packages/translate/test/opaque-entries.test.ts` (new), the `SPAWNING_TESTS` line in `vitest.config.ts`, and the task file; no row or form changed; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` prints nothing.
- Deviations judged: 1. Reproduced: `git cat-file -e 3a1b1ae3^:packages/translate/test/libcall-rows.test.ts` fails (3a1b1ae3 is the T-BLT-07 handoff commit); `git log --diff-filter=D` names 891e1d1e, and `891e1d1e^` holds the "an entry the facade has no faithful row for is opaque" list: the same 13 ids as `RECOVERED`, in order. Accepted. 2. The Deliverables require no-form rows, translator emission of a hand-built `extCall` and one real-Lean elaboration; lowering is not a Deliverable, and the decision-point assertions (registry status `opaque`, `selectForm` → `unmodelled`) are additive and killed by the form mutations below. Accepted.
- Acceptance (re-run on the branch, before rebase):
  - `pnpm vitest run packages/translate/test/opaque-entries.test.ts` → exit 0, 43 passed
  - task mutations: (a) `instance(owner, "join", ["Array.concat"], …)` in `es/array.ts` → 2 failed (join no-form, join lowering decision): killed; (b) `expr.ts` extCall emits `TsLean.Array.includesM` for `x:es/Array#prototype.join` → 4 failed (emission, control-differs, real-Lean elaborate, no-External control): killed; (c) the `String#prototype.trim` TABLE row dropped → 1 failed (count pin): killed
  - count pin: present (`toEqual([...RECOVERED])`, `toHaveLength(13)`), checked against `891e1d1e^`
  - `pnpm typecheck:packages` → 0; `node scripts/check-plan.mjs` → 0 (stale-tracker warnings only, by design on a branch)
- Probes (reviewer's own): (M4) `String#prototype.trim` given a form (removed from the formless `es/string.ts` names, added as a formed row) → 2 failed (trim no-form, trim lowering decision): killed — a non-join entry is covered per row; (M2') `expr.ts` emits a facade name for `x:es/String#prototype.trim` only → 1 failed (trim emission): killed; (M5) `externals.ts` declares `opaque ${name}Z` → 14 failed (13 emission tests + real-Lean elaborate): killed; (T1) test mutation dropping `Object#keys` from both RECOVERED and TABLE → count pin fails: killed. Total 7 mutations, 7 killed, 0 survivors; all reverted (`git status` clean).
- Cheap gates: `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-plan.mjs` 0; `pnpm vitest run tests/vitest-projects.test.ts` 7 passed (rule (d)); no generator input touched, so no generator `--check` applies.
- Rebase: onto main 7c77ba89 (two plan commits: T-CHK-EXIT claim, T-CHK-48 filing; no code). R4: no regenerated artifact in touches, none regenerated.
- Full check (once, rebased tree c2eae845 / HEAD a9d6986a): `pnpm check` → exit 0, `run-check: all steps passed`; vitest 3 failed | 12229 passed, the 3 failures being the KNOWN-FAILURE `evaluate-decision.differential` tests; `opaque-entries.test.ts` 43 passed in the spawning project. Load 19–28 during the run.
- Baseline-only: yes
- Flakes: none in this run
- Open: none
