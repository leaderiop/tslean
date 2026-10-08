---
id: T-OUT-07
title: "Delete translation.ts's transitional assemble() wrapper and module blocks (no caller after OUT-02)"
phase: OUT
lane: translate
status: review
owner: impl-T-OUT-07
claimed_at: 2026-10-08T07:40:06Z
size: S
priority: normal
depends_on: [T-OUT-02, T-OUT-03, T-FLOW-05, T-FLOW-06, T-VAL-05, T-RUN-06]
human_gate: null
touches:
  - "packages/translate/src/translation.ts"
  - "packages/translate/src/sourcemap.ts"
  - "packages/translate/src/index.ts"
  - "packages/translate/test/sourcemap.test.ts"
  - "packages/translate/test/program.test.ts"
  - "packages/cli/src/corpus.ts"
  - "scripts/gen-corpus-lean.mjs"
  - "scripts/gen-loop-examples.mjs"
  - "lean/TsLean/Examples/EmittedLoops.lean"
  - "spec/README.md"
  - "spec/process/definitions-of-done.md"
kpis: []
adrs: [ADR-EL-013]
evidence: []
ccr: CCR-EL-222
decision: [D-05]
findings: [C10.1]
fulfils: []
relates: [T-OUT-01, T-OUT-02]
---

# T-OUT-07 — Delete translation.ts's transitional assemble() wrapper and module blocks

## Goal
`translate()` is the only entry of `packages/translate/src/translation.ts`: it returns a `Translation` and nothing else is built for a view that no longer exists.

## Why
Found by T-OUT-02. T-OUT-01 kept `assemble(modules, root): Assembled` and `ModuleBlocks` (the three namespace blocks of a module file) only for the transitional `translateProgram` view (`emit.ts`). T-OUT-02 switched `scripts/gen-loop-examples.mjs` to `translate()` and deleted `emit.ts`, so `assemble`, `Assembled` and `ModuleBlocks` have no caller but `translate()` itself. T-OUT-02 could not delete them: `translation.ts` is in the `touches` of T-FLOW-05, T-FLOW-06, T-VAL-05 and T-OUT-03 (D-01 V8), and D-10 §8 says T-OUT-02 touches none of those files.

## Deliverables
- `translate()` holds the body of `assemble`; delete `assemble`, `Assembled`, `ModuleBlocks` and the `blocks` map built for them; the doc comment naming `translateProgram` goes.
- Candidate (decide in the task): `DeclarationOutcome` carries the TSIR `span` of a function or constant, so that `FrontFacts.declSpans` (added by T-OUT-02, which cannot touch `translation.ts`) can be dropped from `buildSourceMap`'s input. Only if it removes more than it adds.

## Instructions
1. `rg -n "assemble\b|ModuleBlocks|Assembled" packages scripts tests`: only `translation.ts` itself may match. Delete, then `pnpm vitest run packages/translate/test`, `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`.

## Acceptance criteria
- [x] `rg -n "ModuleBlocks|Assembled|translateProgram" packages scripts tests` → no match
- [x] Corpus byte-identical: `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] `pnpm vitest run packages/translate/test packages/cli/test` → pass
- [x] `node .tasks/tracker.mjs` exits 0

## Out of scope
- Everything else of T-OUT-02.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-08T09:58Z · impl-T-OUT-07 · in-progress → review
- Did: `translation.ts`: `translate()` now holds the body of `assemble`; `assemble`, `Assembled`, `ModuleBlocks`, the `blocks` map and the doc comment naming `translateProgram` are deleted; `refusedTranslation` returns a `Translation`. Candidate taken (it removes more than it adds): `DeclarationOutcome` carries `span` (the TSIR span of a function or constant, emitted or refused; absent for a type), so `FrontFacts.declSpans` and `DeclSpan` are deleted (`sourcemap.ts`, `index.ts`, `cli/src/corpus.ts`), and `buildSourceMap` reads the span from the outcome (internal error when a function or constant outcome has none). Prose naming the deleted `translateProgram`: `scripts/gen-corpus-lean.mjs` header comment, `scripts/gen-loop-examples.mjs` emitted header (so `lean/TsLean/Examples/EmittedLoops.lean` line 7, regenerated through the generator, comment only), DoD rows 28 and 35 (EL-PROC-02 rev 1.107) and spec/README rev 1.222, CCR-EL-222. `fixtures/README.md` Change History 1.22 and other task files keep the name (history, append-only).
- Acceptance: `rg -n "ModuleBlocks|Assembled|translateProgram" packages scripts tests` exit 1 (no match); `rg -n "assemble\b" packages scripts tests`: one hit, a comment word in `packages/front/src/lower/expr.ts:1706`; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` exit 0 (129 corpus files byte-identical); `gen-loop-examples.mjs --check` exit 0 after regenerating (before: exit 1 on the header comment alone); `gen-tsir-goldens`, `gen-lean-grids`, `gen-lean-tokens` `--check` exit 0; `pnpm vitest run packages/translate/test packages/cli/test` exit 0 (85 files, 1369 tests); `pnpm typecheck:packages` exit 0; `check-registries`, `check-links`, `check-ccr` (218 registered, 218 cited), `check-dod-table` exit 0; `node scripts/check-plan.mjs` exit 0 (474 tasks valid, only the by-design stale-tracker warnings); full `pnpm check` exit 0 ("all steps passed"), exactly 3 KNOWN-FAILURE lines (the evaluate-decision differential); `node .tasks/tracker.mjs` exits 1 on the branch only because `.tasks/TRACKER.md` is stale by design (PROTOCOL §5), it validates on main after the merge tracker regeneration.
- Tree: `git rev-parse HEAD^{tree}` of the code commit before this entry was 1ec1aba482bac53ae27333ba58c81207cca7ac98; base 4e244030 (claim), rebased onto main 6de3aa05.
- Baseline-only: no.
- Probes: 5 mutations of the new code, all killed by `sourcemap.test.ts`: (1) drop `span` from the function outcome and (2) from the constant outcome (the module-level `buildSourceMap` of the fixture throws, so the file fails to collect: killed); (3) a function outcome takes `module.functions[0]` span (5 tests fail); (4) `buildSourceMap` takes a type's span from the outcome instead of the front facts (3 fail); (5) a function or constant outcome without span becomes `null` instead of an internal error (the new "outcome has no span" test fails). A first attempt at (5) written as `?? null ?? bug` was an equivalent mutant and was discarded.
- Regenerated artifacts: unchanged, except `lean/TsLean/Examples/EmittedLoops.lean` line 7 (`translateProgram` -> `translate()` in a doc comment, regenerated by `gen-loop-examples.mjs`); corpus, TSIR goldens, digest, source maps and DRT reports byte-identical (the tree is clean after the full check). No census files changed, so no census `cmp`.
- Flakes: none.
- Evidence: full check log in the worktree `.tmp/check.log` (not committed); load 6-10 throughout.
- Deviations: (1) `touches` grew from `translation.ts` to the 11 files above (candidate span move, the prose, CCR-EL-222). (2) `scripts/gen-loop-examples.mjs` overlapped the todo tasks T-TRK-03 and T-PIPE-07 (D-01 V8): filed `plan(tasks)` commit 6de3aa05 on main adding `T-OUT-07` to T-TRK-03's `depends_on` (T-PIPE-07 already depends on T-TRK-03), so the order is decided in the plan. (3) CCR-EL-222, not 221: T-BLT-14's branch uses CCR-EL-221 and spec/README 1.222 (its claim on main has `ccr: null`), so the merge of the second of the two will need the README revision renumbered (1.222 <-> 1.223); not resolvable from here. (4) `translateProgram` also named in a generated Lean comment: the acceptance `rg` over `scripts` forced the generator text and therefore that one comment line to change.
- Open: none. No new task needed.
- Next: reviewer merges after T-BLT-14 or renumbers the README/DoD revision and CCR if T-BLT-14 lands first; `git merge --ff-only` is possible only if main has not moved in `spec/README.md` (it has moved since the base, not in these files at the time of writing).

