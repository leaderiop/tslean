---
id: T-CHK-EXIT
title: "Close CHK: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms"
phase: CHK
lane: process
status: done
owner: wf16-impl-T-CHK-EXIT
claimed_at: 2026-11-30T22:09:45Z
size: S
priority: normal
depends_on: [T-CHK-01, T-CHK-02, T-CHK-03, T-CHK-04, T-CHK-05, T-CHK-06, T-CHK-07, T-CHK-08, T-CHK-09, T-CHK-10, T-CHK-11, T-CHK-12, T-CHK-13, T-CHK-14, T-CHK-15, T-CHK-16, T-CHK-17, T-CHK-18, T-CHK-19, T-CHK-20, T-CHK-21, T-CHK-22, T-CHK-23, T-CHK-24, T-CHK-25, T-CHK-26, T-CHK-27, T-CHK-28, T-CHK-29, T-CHK-30, T-CHK-31, T-CHK-32, T-CHK-33, T-CHK-34, T-CHK-35, T-CHK-36, T-CHK-37, T-CHK-38, T-CHK-39, T-CHK-40, T-CHK-41, T-CHK-42, T-CHK-43, T-CHK-45, T-CHK-46, T-CHK-47, T-CHK-48]
human_gate: null
touches:
  - ".tasks/reports/CHK-exit.md"
  - ".plan/GLOSSARY.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-256
decision: [D-09, D-10]
findings: []
fulfils: []
relates: []
---

# T-CHK-EXIT — Close CHK: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms

## Goal
Every CHK task is done. D-09's Verification section for CHK is measured on `main`, and the deletion check proves with `rg` that the checker's API shapes are handled only in `tsapi.ts`. Test replacement is verified. T-P0-67 is confirmed `done` through its fulfilment. The epic's domain terms are appended to `.plan/GLOSSARY.md`, and `.tasks/reports/CHK-exit.md` records every measurement. The task changes no code.

## Why
- **D-01 §6 "Epic closing tasks":** an epic is closed when its decision's Verification holds on `main`.
- **ADR-EL-003 was accepted at T-P0-EXIT.** This epic restores compliance with it, not a new decision, so the exit report states that the ADR's "API-shape adaptation lives in `tsapi.ts`" is now true and enforced (D-01 §3, "ADRs already accepted … get no edges; … CHK restore compliance … each of those tasks' handoff says so").

## Findings addressed
- None directly (EXIT task). It certifies that C09.1–C09.5 are closed.

## Decision
- **D-01 §6.**
- **D-09 "Verification"**, the CHK items: the hygiene gate and its self-test, the counts, T-P0-67, detached mapping, performance.
- **D-10 "Verification".**

## Read first
- The handoff logs of T-CHK-01…07: the inventory, the bench baseline and after, the tuple audit table, census and golden deltas.
- `.tasks/decisions/D-09-checker-adapter-and-value-sources.md`, "Verification".
- `.plan/templates/PHASE-EXIT-REPORT.md`, and `.plan/GLOSSARY.md` (row format, alphabetical).

## Deliverables
- **`.tasks/reports/CHK-exit.md`**, with sections:
  1. Gate results: each check below, with its command and output.
  2. Tasks: id, merge commit, and the one-line outcome of each.
  3. Deletion check.
  4. Test replacement.
  5. Tuple admission: T-CHK-06's audit table and its evidence, plus T-P0-67's status.
  6. Performance: the T-CHK-01 baseline, the T-CHK-07 after, and the ratio.
  7. ADR-EL-003 compliance statement.
  8. Honest residuals.
- **`.plan/GLOSSARY.md`**, four rows appended in alphabetical position:
  - **Branded handle** — "a ticket only the adapter can read" / `TypeRef`/`SymbolRef`/`SignatureRef`: opaque types that hide the TS 7 handle.
  - **Checker adapter** — "the one door to the TypeScript checker" / `packages/front/src/tsapi.ts` `CheckerAdapter`: named queries, decoded flags, panic containment, batching (ADR-EL-003).
  - **Detached type mapping** — "look at a type without writing anything down" / `mapTypeDetached`: maps and rolls back every mapper cache.
  - **Hygiene ratchet** — "a list of known exceptions that can only shrink" / the retired migration allowlist of `scripts/check-front-hygiene.mjs` (T-CHK-01…07). Kept as a term because the pattern is reusable.

## Interface
None.

## Instructions
1. Claim, and work in a worktree of `main` with every CHK task merged.
2. Run each gate check below, and paste the command and its output into the report.
3. Run the deletion check. Verify each task's "Tests replaced" against `main` (`git log --stat` of each merge).
4. Confirm the fulfils ledger: `node .tasks/tracker.mjs` §4 (after T-TRK-01: `.tasks/TRACKER.md` §4) shows T-P0-67 ← T-CHK-06, both `done`.
5. Append the glossary rows, write the report, run `pnpm check` and hand off.

## Tests replaced (deleted / moved)
- **New at the interface:** none. This task verifies that the interface tests exist:
  - `packages/front/test/tsapi.test.ts`, `front-hygiene.test.ts`, `types-detached.test.ts`, `call-flows.test.ts`, `tuple-types.test.ts`;
  - `packages/translate/test/tuples.test.ts`.
- **Deleted:** none here. This task verifies that the ratchet cases of `front-hygiene.test.ts` and T-CHK-03's interim tuple case in `types.test.ts` are gone.

## Acceptance criteria
- [x] Hygiene gate: `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `pnpm vitest run packages/front/test/front-hygiene.test.ts` → all pass, with one planted case per rule and the planted-import typecheck case.
- [x] Counts (D-09 Verification):
  - `rg -nE 'checker\.[a-zA-Z]+\(' packages/front/src | rg -v '^packages/front/src/tsapi'` → no match;
  - `rg -nU 'as unknown as \{[^}]*\b(getTarget|getSymbol|getAliasSymbol|elementFlags|objectFlags|hasRestParameter|flags|valueDeclaration|declarations|intrinsicName)\b' packages/front/src | rg -v '^packages/front/src/tsapi'` → no match;
  - `rg -nE '1 << [0-9]|flags[^&;]*& *(0[bx])?[0-9]' packages/front/src | rg -v '^packages/front/src/tsapi'` → no match;
  - `rg -nE '\b(TypeFlags|SymbolFlags|ObjectFlags|ElementFlags|SignatureFlags|SignatureKind|NodeFlags)\.' packages/front/src | rg -v '^packages/front/src/tsapi'` → no match.
- [x] Only the adapter names TypeScript: `node scripts/check-front-hygiene.mjs` → `front hygiene: ok` (its `ts-import` rule covers every syntax and every non-test source under `packages/**`; the bare `from "typescript` grep is blind to `import(`, `require(`, `typeof import(` and a quoted package name, T-CHK-15), and `rg -ln '["'"'"'`]@?typescript["'"'"'/`]' packages/*/src` → `packages/front/src/tsapi.ts` only.
- [x] T-P0-67 behaviour:
  - `(p: readonly [number, string]) => p[0]` extracts to TSIR `tuple`, and its Lean agrees with Node;
  - `[number, ...string[]]` is refused, naming `rest`;
  
  `pnpm vitest run packages/front/test/tuple-types.test.ts packages/translate/test/tuples.test.ts` → all pass. T-P0-67 has `status: done`.
- [x] Detached mapping: `rg -n 'withScratch|scratchMap' packages/front/src` → no match; `pnpm vitest run packages/front/test/types-detached.test.ts` → all pass.
- [x] Panic containment exists once: `rg -n "catch" packages/front/src | rg -v '^packages/front/src/tsapi'` lists no containment of a checker call. Any other `catch` is listed in the report with its purpose.
- [x] Performance: the report quotes T-CHK-07's before and after medians, both ratios ≤ 1.10.
- [x] `pnpm vitest run packages/front/test` → all pass on `main`.
- [x] The four glossary rows are present: `rg -n "^\| \*\*(Branded handle|Checker adapter|Detached type mapping|Hygiene ratchet)\*\*" .plan/GLOSSARY.md` → 4 matches.
- [x] `.tasks/reports/CHK-exit.md` exists with the eight sections.
- [x] `pnpm check` exits 0.
- [x] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`).

## Pitfalls
- A `catch` outside `tsapi.ts` may be legitimate, for example `containFailure`'s lowering rollback. The check is that none *contains a checker call*. Read each one.
- A failed gate is not fixed here. It reopens the owning task (PROTOCOL §9, "changes requested") or becomes a new finding (FINDINGS.md, next C09 id).

## Out of scope
- Any code change.

## Amendment (2026-10-05, `[claude-filer21]`): tuple limits recorded in the exit report
Section 8 of `CHK-exit.md` ("Honest residuals") records, each with its evidence: (1) `filter`, `flatMap` and `reverse` over a tuple's elements fall to opaque externals that elaborate but cannot be evaluated, exactly as for arrays (a catalogue row decision belongs to a BLT task only if one is wanted; none is planned); (2) there is no tuple-to-tuple conversion: widening a tuple member by member is refused E512; (3) whether spec 005 and spec 016 already state limits (1) and (2); if either is missing, the exit task adds the sentence (a CCR reserved at its claim, PROTOCOL §8) or files the follow-up under §6.5 before closing.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-30T23:59Z · wf16-impl-T-CHK-EXIT · in-progress → blocked (on T-CHK-48)
- Did: measured every D-09 CHK gate on `main` `7c77ba89` (branch `tsl/T-CHK-EXIT-chk-exit`, code identical to `main`); wrote `.tasks/reports/CHK-exit.md` (sections 1-8 as required, plus 9 CCR); appended the four glossary rows in alphabetical position; resolved the 2026-10-05 amendment (tuple limits measured, EL-COMP-016 `TupleType` row gains the missing sentence, CCR-EL-256 reserved at the claim).
- Scope amendment (§6.3): touches += `spec/components/016-construct-coverage.md`, `spec/README.md` (the amendment's "adds the sentence" branch; no active task touches either, the README cell is append-only).
- **Gate failed, filed (Pitfalls: "a failed gate … becomes a new finding"):** "panic containment exists once" finds four bare catch-alls around checker-reaching code that swallow every error, not only `CheckerPanicError`: `mono.ts:448` (`planMonomorphizationSafe`), `mono.ts:504` (planner call walk), `lower/module.ts:252` (planner `mapArg`), `lower/module.ts:1031` (`mapBinding`). No native panic reaches them (tsapi `contain`), every fallback is a refusal (sound), but a defect reads as a checker panic: T-CHK-41's class (C09.44). Filed as C09.51 / T-CHK-48 in plan commit `7c77ba89` under the lock (FINDINGS row, CHK README rows, T-CHK-EXIT `depends_on` += T-CHK-48; `--check-trackers` exit 0). Every other catch outside `tsapi.ts` is listed in report 1.6 with its purpose.
- Amendment finding: limit (1) as written is stale. `filter`/`map`/`flatMap` on a tuple receiver are refused `TSL-E500` by the translator (not opaque externals that elaborate); `reverse`/`sort` on a mutable tuple are `TSL-E313` (front). Limit (2) confirmed: `[num, ShapeC] → [num, Shape]` (declaration and parameter), `[num, str] → [num, str | undefined]`, `[num, num] → num[]` all `TSL-E512`. EL-COMP-008 rev 1.34 already stated both; EL-COMP-005 §6.1 defers to it; EL-COMP-016 did not, now does (rev 1.9).
- Acceptance:
  - [x] hygiene: `node scripts/check-front-hygiene.mjs` → `front hygiene: ok` exit 0; `pnpm vitest run packages/front/test/front-hygiene.test.ts` → 1 file, 625 passed, exit 0 (18 rules, self-test iterates `ruleNames()`; planted-import typecheck cases present)
  - [x] counts: the four `rg` (as `rg -n -e`, ripgrep 15.2.0 `-E` is `--encoding`) → exit 1, exit 1, exit 1, exit 1 (no match)
  - [x] only the adapter names TypeScript: hygiene ok; `rg -ln '["'"'"'`]@?typescript["'"'"'/`]' packages/*/src` → `packages/front/src/tsapi.ts` only
  - [x] T-P0-67: `pnpm vitest run packages/front/test/tuple-types.test.ts packages/translate/test/tuples.test.ts` → 2 files, 33 passed (17 + 16), exit 0; `first(p: readonly [number, string])` (translate fixture :11, Node vs Lean `#guard`), `withRest(p: [number, ...string[]])` (front fixture :23, "tuple with a rest member"); T-P0-67 `status: done`; `.tasks/TRACKER.md` §4 `| T-P0-67 | done | T-CHK-06 | done |`
  - [x] detached: `rg -n 'withScratch|scratchMap' packages/front/src` → exit 1; `pnpm vitest run packages/front/test/types-detached.test.ts` → 14 passed, exit 0
  - [ ] panic containment: FAILED (four catch-alls), filed C09.51 / T-CHK-48 (above)
  - [x] performance: report 1.7 and 6 quote T-CHK-07's medians: implementer 0.89 / 0.83, reviewer 0.99 / 1.06, all ≤ 1.10 (an informational re-run at load 28-53 is not a ratio)
  - [x] `pnpm vitest run packages/front/test` → 95 files, 7073 passed, exit 0 (312 s)
  - [x] glossary: `rg -n "^\| \*\*(Branded handle|Checker adapter|Detached type mapping|Hygiene ratchet)\*\*" .plan/GLOSSARY.md` → 4 matches (lines 12, 17, 22, 35)
  - [x] report exists with the eight sections (+ section 9, CCR)
  - [ ] `pnpm check`: not run; deferred to the final tree after T-CHK-48 (this branch changes no code, test, script or config; T-CHK-48 does)
  - [x] `node .tasks/tracker.mjs` on `main` → "252 tasks, 261 findings, 12 decisions valid" exit 0; `node scripts/check-plan.mjs` (branch) → 550 valid, 2 stale-tracker warnings (by design), exit 0
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0; `gen-tsir-goldens --check` → 51 byte-identical; `gen-corpus-lean --check` → 138 byte-identical; `node spec/scripts/check-registries.mjs` → 5 OK; `check-links` → 192 OK; `check-ccr` → 253 registered, 253 cited, OK (`main`: 252; CCR-EL-256 registered in `spec/README.md` and cited in EL-COMP-016).
- Diff: `git diff --stat main...HEAD` → `.plan/GLOSSARY.md`, `.tasks/epics/CHK/tasks/T-CHK-EXIT-chk-exit.md`, `.tasks/reports/CHK-exit.md`, `spec/README.md`, `spec/components/016-construct-coverage.md`; no tracker.
- Unblocking condition: T-CHK-48 `done`. Then rebase onto `main`, re-run report 1.6 (`rg -n "catch" packages/front/src | rg -v '^packages/front/src/tsapi'`, every checker-failure catcher outside `tsapi.ts` catches `CheckerPanicError` only), tick that box, run the full `pnpm check` once, set `status: review`.
- Open: none else. Probe fixture under `.tmp/` (ignored) only.

### 2026-12-01T03:50Z · wf16-impl-T-CHK-EXIT (continued by wf17-impl-T-CHK-EXIT) · blocked → review
- Unblocked: T-CHK-48 is `done` on `main` (trackers `a39ad8da`; every CHK task `done`). Continuation of the wf16 claim, not a new claim (owner and `claimed_at` unchanged).
- Did: `git rebase main` onto `a39ad8da` (5 commits, no conflict; the CCR-EL-256 entry stays on top of the Change History cell, revision 1.257). Re-measured the failed gate 1.6 and every gate the 59 new `main` commits can affect (they changed `packages/front/src/{mono.ts,lower/module.ts,lower/expr.ts,lower/call-flows.ts}` and `packages/translate/src/{expr.ts,funs.ts,stmt.ts}`). Updated `.tasks/reports/CHK-exit.md`: header and verdict (all D-09 CHK gates pass), table rows 1.6, 1.8, 1.10, 1.11, section 1.6 rewritten (first measurement kept as history; line numbers at `a39ad8da`; the four sites now catch `CheckerPanicError` only), 1.2 and residual 4 (285 `as unknown as`, the new one a syntax-node view from T-FLOW-33), 1.7 note (T-CHK-48 touches only the throw path, no bench), section 2 T-CHK-48 row, section 4 row 48, section 7, residuals 1-3.
- Correction: the first measurement said 23 `catch` clauses and its table omitted `lower/module.ts:158` (`extractProgram`, catches `ProjectRefusal` only, T-CHK-12); `git grep` at `7c77ba89` finds 24, as today. Now listed.
- Acceptance (re-measured on the rebased branch, `main` `a39ad8da`):
  - [x] panic containment: `rg -n "catch" packages/front/src | rg -v '^packages/front/src/tsapi'` → 77 lines, 24 `catch` clauses, each read and listed in report 1.6: every clause around a checker read catches `CheckerPanicError` (or `InfiniteLiteralTypeError`) and rethrows the rest, except the designed per-declaration boundary `contained` (`lower/module.ts:729`), which reports the error by name; `mono.ts:449,506`, `lower/module.ts:252,1033` now `if (!(error instanceof CheckerPanicError)) throw error`. `npx vitest run packages/front/test/catch-panic-not-defect.test.ts` → 8 passed, exit 0
  - [x] hygiene: `node scripts/check-front-hygiene.mjs` → `front hygiene: ok` exit 0; `front-hygiene.test.ts` → 625 passed
  - [x] counts: the four `rg -n -e` → exit 1 ×4 (no match); D-09 literal greps 0 / 0 lines; `as unknown as` 285 lines in 19 files, none a handle view
  - [x] only the adapter names TypeScript: hygiene ok; `rg -ln '["'"'"'`]@?typescript["'"'"'/`]' packages/*/src` → `packages/front/src/tsapi.ts` only
  - [x] T-P0-67: `npx vitest run packages/front/test/tuple-types.test.ts packages/translate/test/tuples.test.ts` → 17 + 16 passed, exit 0; T-P0-67 `status: done`; `.tasks/TRACKER.md` §4 on `main` `| T-P0-67 | done | T-CHK-06 | done |`
  - [x] detached: `rg -n 'withScratch|scratchMap' packages/front/src` → exit 1; `types-detached.test.ts` → 14 passed
  - [x] performance: unchanged (T-CHK-07's medians; T-CHK-48 adds an `instanceof` on the throw path only)
  - [x] `npx vitest run packages/front/test` → 96 files, 7124 passed, exit 0 (275 s, load 10-14)
  - [x] glossary: 4 matches (lines 12, 17, 22, 35)
  - [x] report exists with the eight sections (+ 9, CCR)
  - [ ] `pnpm check` exits 0: deferred to §9 step 5 (PROTOCOL §7 as amended 2026-12-01, commit `7f022380`; the diff touches no `scripts/**`, `package.json`, lockfile, Lake file, `schema.ts` or `vitest.config.*`, so neither exception applies)
  - [x] `node .tasks/tracker.mjs` on `main` → "255 tasks, 264 findings, 12 decisions valid" exit 0; `node scripts/check-plan.mjs --check-trackers` on `main` → 562 valid, exit 0; `node scripts/check-plan.mjs` (branch) → 562 valid, 2 stale-tracker warnings (by design), exit 0
- Tuple limits (amendment) re-probed at `a39ad8da` (T-OUT-23 changed `translate/src/expr.ts`): throwaway fixture `.tmp/probe-tuples2/` (ignored) through `extractTypeValid` + `translate`: `filter`/`map` → `TSL-E500` (library call on a tuple receiver), `flatMap` → `TSL-E500` (external call), `reverse`/`sort` → `TSL-E313` (front), `[num, ShapeC] → [num, Shape]` at a declaration and at a parameter, `[num, str] → [num, str | undefined]`, `[num, num] → num[]` → `TSL-E512`. Unchanged; EL-COMP-016's sentence stands.
- Cheap gates (rebased branch): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0; `gen-tsir-goldens --check` → 51 byte-identical; `gen-corpus-lean --check` → 138 byte-identical; `node spec/scripts/check-registries.mjs` → 5 OK; `check-links` → 192 OK; `check-ccr` → 253 registered, 253 cited, OK.
- Pre-review gate: the diff touches no `packages/<pkg>/` (no package suite required; `packages/front/test` run in full anyway as acceptance 1.8) and no check-step input (TSIR, refusal codes, translator output, Lean); the goldens and corpus `--check` above confirm byte-identity.
- Implementer mutations: none applicable; the task adds no guard, branch, refusal or fallback (report, glossary and spec text only).
- Diff: `git diff --stat main...HEAD` → `.plan/GLOSSARY.md`, `.tasks/epics/CHK/tasks/T-CHK-EXIT-chk-exit.md`, `.tasks/reports/CHK-exit.md`, `spec/README.md`, `spec/components/016-construct-coverage.md`; no tracker.
- Open: none. Next: reviewer §9 (the full `pnpm check` once on the rebased tree; the report's `Reviewer` field).

### 2026-12-01T03:00Z · wf17-rev-T-CHK-EXIT · review → done (approved)
- Reviewer: wf17-rev-T-CHK-EXIT (not the implementer). Every result below was reproduced in `../tsl-T-CHK-EXIT`; the implementer's log was not reused.
- §9.1 diff: `git diff --stat main...HEAD` → `.plan/GLOSSARY.md`, the task file, `.tasks/reports/CHK-exit.md`, `spec/README.md`, `spec/components/016-construct-coverage.md` (all in `touches`, the two spec paths by the logged §6.3 amendment); no code (Out of scope: any code change, respected); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Deliverables: report with sections 1-8 (+ 9), four glossary rows in alphabetical position with the wording of the Deliverables; amendment (3) resolved by the EL-COMP-016 sentence (EL-COMP-008 rev 1.34 checked: it lists the tuple-receiver `TSL-E500` and the tuple `TSL-E512`). Pitfall "a failed gate is not fixed here" followed (filed C09.51 / T-CHK-48, now `done`). Deviations judged: the single blocked → review entry is fine (no change request existed); "no implementer mutations" is correct (no guard, branch, refusal or fallback added); no package suite required (the diff touches no `packages/`), and `packages/front/test` was re-run here anyway; performance not re-benched: accepted, T-CHK-48 adds only an `instanceof` on throw paths.
- §9.2 acceptance (at `a39ad8da` base, before the rebase; the 11 commits `main` gained since touch only `features/`, `fixtures/analyze-claims`, `spec/` and plan files, none of these inputs):
  - [x] hygiene: `node scripts/check-front-hygiene.mjs` → `front hygiene: ok` exit 0; `front-hygiene.test.ts` 625 passed
  - [x] counts: the four `rg -n -e` greps → exit 1 ×4 (no match); `grep -rn 'as unknown as' packages/front/src | grep -v tsapi | wc -l` → 285
  - [x] only the adapter names TypeScript: `rg -ln '["'"'"'`]@?typescript["'"'"'/`]' packages/*/src` → `packages/front/src/tsapi.ts` only
  - [x] T-P0-67: `tuple-types.test.ts` 17 + `translate/test/tuples.test.ts` 16 passed; T-P0-67 `status: done`
  - [x] detached: `rg -n 'withScratch|scratchMap' packages/front/src` → exit 1; `types-detached.test.ts` 14 passed
  - [x] panic containment: `rg -n "catch" packages/front/src | rg -v '^packages/front/src/tsapi'` → 77 lines; `rg -n '\bcatch\b\s*(\(|\{)' packages/front/src -g '!tsapi*'` → 24 clauses (+ the Effect registry row), each read: matches report 1.6 line for line (mono.ts:449/506, lower/module.ts:252/1033 rethrow non-`CheckerPanicError`; `contained` :729 the reporting boundary; specs/origin catch-alls I/O or reported `TSL-E262`); no `.catch(` outside tsapi. `catch-panic-not-defect.test.ts` 8 passed (the five files together: 680 passed, exit 0)
  - [x] performance: quoted from T-CHK-07 (0.89/0.83, 0.99/1.06 ≤ 1.10)
  - [x] `npx vitest run packages/front/test` → 96 files, 7124 passed, exit 0 (252 s, load ~11)
  - [x] glossary: 4 matches (lines 12, 17, 22, 35)
  - [x] report has the eight sections (+ 9)
  - [x] `pnpm check` exits 0: the reviewer's §9 step 5 run (below)
  - [x] `node scripts/check-plan.mjs` → 562 tasks valid, 2 stale-tracker warnings (by design on a branch), exit 0
- §9.3 independent probes:
  - throwaway tuple probe (`.tmp/revprobe/`, ignored; a temporary uncommitted test file, deleted) through `extractTypeValid` + `translate`: `filter`/`map` → translator `TSL-E500` (library call on a tuple receiver), `flatMap` → `TSL-E500` (external call), `reverse`/`sort` on a mutable tuple → front `TSL-E313`, `[num, Circle] → [num, Shape]` at a declaration and at a parameter, `[num, str] → [num, str | undefined]`, `[num, num] → num[]` → `TSL-E512`, a plain `p[0]` emitted. The report's section 8.3 and the EL-COMP-016 sentence are confirmed.
  - mutations (all killed): remove the CCR-EL-256 citation from EL-COMP-016 → `check-ccr` exit 1; delete the `Hygiene ratchet` glossary row → the acceptance `rg` counts 3; delete the rethrow at `mono.ts:450` → `catch-panic-not-defect.test.ts` 2 failed (site 1, site 3); delete the rethrow at `lower/module.ts:1036` → 1 failed (site 4). Survivors: none. All reverted (`git status` clean).
- §9.4 cheap gates: `pnpm typecheck:packages` → exit 0; hygiene ok; `node scripts/check-plan.mjs` → exit 0; `gen-tsir-goldens --check` → 51 byte-identical; `gen-corpus-lean --check` → 138 byte-identical; `check-registries` 5 OK; `check-links` 192 OK; `check-ccr` → 253 registered, 253 cited (254 / 254 after the rebase).
- §9.5: `main` moved to `7e727997` (T-PS-24, T-P0-51 claim) after the gates; rebased: one conflict in the `spec/README.md` Change History cell (append-only, §8): kept both entries in merge order, T-PS-24's CCR-EL-257 as 1.257 and this task's CCR-EL-256 re-bumped to 1.258 on top, Revision 1.258. R4: the task lists no regenerated artifact. Full gate once on the rebased tree: `pnpm check` → exit 0 (`run-check: all steps passed`; vitest 339 files, 3 failed / 12307 passed: the 3 failures are the known `evaluate-decision.differential` KNOWN-FAILURE baseline); started 02:37Z, finished 02:55Z, load 5-13. **baseline-only: yes.** The worktree stayed clean after the run.
- Open: none. Report header and row 1.11 carry the reviewer result.
