---
id: T-P6-369
title: "Move translator tests onto recorded TSIR, batch 6 of 6"
phase: P6
lane: translate
status: done
owner: wf198-impl-T-P6-369
claimed_at: 2026-12-26T22:28Z
size: M
priority: critical-path
depends_on: [T-P6-363]
human_gate: null
touches:
  - "packages/translate/test/unchecked-element-as-unknown.test.ts"
  - "packages/translate/test/unchecked-index-names.test.ts"
  - "packages/translate/test/unchecked-index-uses.test.ts"
  - "packages/translate/test/undefined-initialised-local.test.ts"
  - "packages/translate/test/union-helper-names.test.ts"
  - "packages/translate/test/union-keyed-maps.test.ts"
  - "packages/translate/test/union-logical-if-decidable.test.ts"
  - "packages/translate/test/union-narrowing-paths.test.ts"
  - "packages/translate/test/union-tag-binder.test.ts"
  - "packages/translate/test/union-value-binding-type.test.ts"
  - "packages/translate/test/unknown-constructor-match.test.ts"
  - "packages/translate/test/unknown-element-after-nil-test.test.ts"
  - "packages/translate/test/unknown-element-names.test.ts"
  - "packages/translate/test/unknown-element-nil-test.test.ts"
  - "packages/translate/test/unknown-elements-in-constants.test.ts"
  - "packages/translate/test/unknown-field-by-key.test.ts"
  - "packages/translate/test/unknown-field-by-union-key.test.ts"
  - "packages/translate/test/unknown-holder-loop.test.ts"
  - "packages/translate/test/unknown-inside-literals.test.ts"
  - "packages/translate/test/unknown-inspection.test.ts"
  - "packages/translate/test/unknown-passthrough-params.test.ts"
  - "packages/translate/test/unknown-record-entries.test.ts"
  - "packages/translate/test/unknown-tuple-member-narrowing.test.ts"
  - "packages/translate/test/untagged-presence-test.test.ts"
  - "packages/translate/test/untagged-record-union.test.ts"
  - "packages/translate/test/untyped-chain-in-nullish.test.ts"
  - "packages/translate/test/value-of-narrowed-unions.test.ts"
  - "packages/translate/test/variant-cast.test.ts"
  - "packages/translate/test/variant-in-map.test.ts"
  - "packages/translate/test/variant-in-tuple.test.ts"
  - "packages/translate/test/variant-shape-collision.test.ts"
  - "packages/translate/test/void-discards-option-void.test.ts"
  - "packages/translate/test/void-element-reads.test.ts"
  - "packages/translate/test/zero-arg-call.test.ts"
  - "packages/translate/test/array-of-nils-into-unknown.test.ts"
  - "packages/translate/test/literal-at-a-record.test.ts"
  - "packages/translate/test/recorded/**"
  - "tests/translate-front-free.json"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-369 — Move translator tests onto recorded TSIR, batch 6 of 6

> **Filed 2026-12-26 by the orchestrator** on the owner's instruction to apply the recommendations of the speed study first ([D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md)).

## Goal
The test files of this batch no longer start the front end.

## Why
Each moved file stops rerunning when only the front end changes.

## Read first
- [D-33](../../../../.tasks/decisions/D-33-architecture-for-speed.md): the target design, the order and the rules that bind this work

## Instructions
1. Move each file with `recorded()`; the assertions do not change.
2. A file held by an active task is left in the list and named in the handoff; do not wait for it.
3. A file whose subject is the front end stays, with its reason, in the end-to-end part of the list.
4. `flatmap-result.test.ts` was left by batch 2 (T-P6-365), because T-P6-293 held it.
5. `library-callback-flows.test.ts` and `loud-emission-failures.test.ts` (held by T-P6-293) and `literal-at-a-record.test.ts` (held by T-P6-218) were left by batch 3 (T-P6-366).
6. `literal-node-text.test.ts` was left by batch 3 (T-P6-366), because T-P6-390 held `scripts/check-extract-callers.mjs`, whose list names it. Its option `keepEffectComputations` has had no effect since T-P5-03b: `fixture(true)` can read what `fixture()` reads (the types of `effect.ts` are equal, its functions are the same five), and its entry leaves the list.

## Acceptance criteria
- [x] The same number of tests and assertions before and after, per file
- [x] For five files of the batch, a hand-made fault in the translator is caught before and after
- [x] `tests/translate-front-free.json` is shorter by the files moved
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Pitfalls
- Speed never costs truth: no test is removed, weakened or run less often than before, unless nothing it reads has changed.
- `touches` was derived on 2026-12-26; list files, not globs, in the claim commit (PROTOCOL §5.1), except for a directory this task creates.

## Out of scope
- Any change of what is accepted, refused, emitted or reported.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T22:49Z · wf198-impl-T-P6-369 · claimed → in-progress → review
- Note: the assignment said "a reviewer requested changes" and that a worktree existed. Neither did: the task was `todo` with an empty log. It was worked as the new claim its notes also name.
- Did: 36 test files read `recorded()`: the import, the call and one line `const recorded = …` each; no line with `expect(` changed. 39 recordings and 36 lists are new.
- Also: the recording of `optional-list-of-unknown` (of T-P6-367) is made again. It was stale **on main**: T-P6-367 landed just before T-P6-218, which had made five others again for the same change and could not see this one. The only difference is the element type of the literal in `element(["a"])` at `unknown[]`, `str` → `unknown` (and the content hash); its test passes, in the real Lean compiler. Without this `tests/recorded-tsir-fresh.test.ts` is red.
- Left, in T-P6-368 now (`plan(amend)` 7186deaf3), because an active task holds them:
  - by T-P6-293: `flatmap-result`, `uncalled-local-function`, `array-sort`, `array-to-sorted`, `claimed-element-types`, `container-of-a-claimed-record`, `library-callback-flows`, `loud-emission-failures`, `nonnull-in-chain`, `optional-chain-calls`
  - by T-P6-390 (`scripts/check-extract-callers.mjs`): `literal-node-text`
  - `unnamed-union-across-modules` read recorded TSIR before this task. All twelve left `touches` in the claim commit.
- Acceptance:
  - same tests and assertions: `npx vitest run --maxWorkers=4 <the 36 files>` before and after → exit 0 both, 143 tests, the same names per file; `expect(` in the text: equal in each file
  - the run after was made with a `throw` as first line of `packages/front/src/extract.ts` (taken out again)
  - hand-made faults, each over all 36 files, before and after the move, with the same list of failing tests:
    - `unknown-match.ts` the constructors of `=== null` and `=== undefined` swapped → 2 (`unknown-constructor-match`, `unknown-inspection`)
    - `unions.ts` `tsTag` always gives the first tag → 7 (`union-helper-names`, `union-narrowing-paths`, `union-tag-binder`, `unknown-field-by-union-key`, `variant-shape-collision`)
    - `unions.ts` `tsAs_<tag>` gives `none` → 10, in 8 files (also `unknown-inside-literals`, `variant-cast`, `variant-in-map`)
    - `typeof-unions.ts` `tsTypeof` always gives the first kind → 5 (`unchecked-element-as-unknown`, `unknown-field-by-union-key`, `untagged-presence-test`, `untagged-record-union`, `value-of-narrowed-unions`)
    - `facade.ts` `Object.entries` emitted as `fromEntries` → 3 (`literal-at-a-record`, `unknown-record-entries`)
    - `convert.ts` the two nils of a `Nilable` swapped at `unknown` → 0 before and after: no file of this batch reads it. `nilable-union-conditional` kills it
  - `tests/translate-front-free.json`: `toMove` 127 → 91, the 36 files
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Implementer mutations: no guard or branch is new in the code. A moved file put back on the list, and a moved file that imports the front end again → `translate-front-free-guard`, red both times; a fixture edited without a new recording → `zero-arg-call`, red with the command
- Gates, on the tree rebased onto main 7186deaf3 (with T-P6-362):
  - `node scripts/record-tsir.mjs --check` → exit 0, 259 recordings, 49.4 s; the directory is 3.9 MB on disk
  - the 17 static steps of §9.2 rule 3 → exit 3, their pass
  - `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-369` → exit 0
  - `npx vitest run --maxWorkers=4` with `tests/*guard*`, `packages/*/test/*guard*`, `recorded-tsir`, `recorded-tsir-fresh`, `optional-list-of-unknown`, `check-extract-callers`, `vitest-projects`, `test-tree-purity`, `longest-first-order`, `suite-record` and the 36 files → **exit 1**: 619 passed, 1 failed, next line
  - **red on main, not of this task:** `tests/test-tree-purity.test.ts` "holds for every test-side .ts file" names `packages/front/test/receiver-mutation.test.ts:660, 661, 670`. It fails the same way in the primary checkout, and this branch does not touch `packages/front`. T-P6-366 reported it too; not corrected here
  - not run: whole package suites and the full check (§9.2: the reviewer's and the sentinel's)
- Time of the 36 files: summed 109 s before, 28 s after; wall 32 s and 9 s. One run each on a busy machine, so an indication only
- Deviations: the recording of `optional-list-of-unknown`, which is not of this batch (inside `touches`, `recorded/**`).
- For the reviewer: T-P6-366 changes how a recording is named when a comment of a fixture holds a path. If it merges first, run `node scripts/record-tsir.mjs` after the rebase, then `--check`.
- Regenerated artifacts: unchanged; no source of a package is touched. hub: none held. Flakes: none. Baseline-only: not applicable (no full check, §9.2)
- Open: T-P6-368 (the eleven files left)

### 2026-12-26T23:10Z · wf198-rev-T-P6-369 (reviewer) · review → done
- Verdict: **approved**, merged under §9.2.
- Diff: in each of the 36 files only the import, the call and `const recorded = …` change; no `expect(` and no `it(` line does. Tracker diff empty; `check-plan --touches-diff T-P6-369` → exit 0. The eleven files left are held by T-P6-293 (ten) and T-P6-390 (one), checked in their `touches` on main. Both deviations accepted: the recording of `optional-list-of-unknown` is what the front end gives now.
- Acceptance, run again:
  - the 36 files with main's text → exit 0, 143 tests, 24 s wall; as moved, with a `throw` at the top of `packages/front/src/extract.ts` → exit 0, the same 143 names, 8 s wall
  - `node scripts/record-tsir.mjs --check` → exit 0, 259 recordings; `--all` into a copy of the directory writes 0 files
  - `toMove` 127 → 91, exactly the 36 files
- Mutations, other ones than the implementer's; each over the 36 files with main's text and as moved, and the same tests fail both times:
  - `expr.ts` `isNull`/`isUndef` of an `unknown` swapped → 26; `==`/`!=` swapped → 17; `bind`/`map` of an optional read swapped → 7; `&&`/`||` swapped → 21; the `| _ => none` arm of a narrowed cast inverted → 1
  - `convert.ts` the nil of an option at `unknown` swapped → 6
  - `expr.ts` the fold of a narrowed tag test inverted → 0 before and after: this batch did not read it before either
- Probes of the move: a moved file put back on the list, and a front end import put back in one → `translate-front-free-guard` red; a request list removed, and a fixture edited without a new recording → `variant-cast` red
- Pre-merge gate, on the tree rebased onto main 350dff9cc:
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 4782 passed in 341 files, record c43683e0201ce27a
  - the 17 static steps of §9.2 rule 3 → exit 3, their pass; `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan` → exit 0
  - every source guard → exit 0, 271 passed
  - the eight extra files of the wave, `recorded-tsir-fresh` and `test-tree-purity` → **exit 1**, 369 passed, 1 failed: `test-tree-purity` "holds for every test-side .ts file" names `packages/front/test/receiver-mutation.test.ts:660, 661, 670`. It fails the same way in the primary checkout on main, and this branch does not touch `packages/front`: the sentinel's, not this task's (§9.2 rule 5)
- R4: no regenerated artifact is listed. Full check: none (§9.2). Baseline-only: not applicable. Flakes: none
- Main moved to 718587e1f during the gate, which corrects `receiver-mutation.test.ts`. After the rebase, the 36 files with `test-tree-purity`, `translate-front-free-guard`, `recorded-tsir-fresh`, `unsound-programs` and `receiver-mutation` → exit 0, 286 passed; with `status: done`, `test-tree-purity` and `unsound-programs-open-tasks` → exit 0. The red line above is gone
