---
id: T-CHK-EXIT
title: "Close CHK: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms"
phase: CHK
lane: process
status: in-progress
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
- [ ] Hygiene gate: `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `pnpm vitest run packages/front/test/front-hygiene.test.ts` → all pass, with one planted case per rule and the planted-import typecheck case.
- [ ] Counts (D-09 Verification):
  - `rg -nE 'checker\.[a-zA-Z]+\(' packages/front/src | rg -v '^packages/front/src/tsapi'` → no match;
  - `rg -nU 'as unknown as \{[^}]*\b(getTarget|getSymbol|getAliasSymbol|elementFlags|objectFlags|hasRestParameter|flags|valueDeclaration|declarations|intrinsicName)\b' packages/front/src | rg -v '^packages/front/src/tsapi'` → no match;
  - `rg -nE '1 << [0-9]|flags[^&;]*& *(0[bx])?[0-9]' packages/front/src | rg -v '^packages/front/src/tsapi'` → no match;
  - `rg -nE '\b(TypeFlags|SymbolFlags|ObjectFlags|ElementFlags|SignatureFlags|SignatureKind|NodeFlags)\.' packages/front/src | rg -v '^packages/front/src/tsapi'` → no match.
- [ ] Only the adapter names TypeScript: `node scripts/check-front-hygiene.mjs` → `front hygiene: ok` (its `ts-import` rule covers every syntax and every non-test source under `packages/**`; the bare `from "typescript` grep is blind to `import(`, `require(`, `typeof import(` and a quoted package name, T-CHK-15), and `rg -ln '["'"'"'`]@?typescript["'"'"'/`]' packages/*/src` → `packages/front/src/tsapi.ts` only.
- [ ] T-P0-67 behaviour:
  - `(p: readonly [number, string]) => p[0]` extracts to TSIR `tuple`, and its Lean agrees with Node;
  - `[number, ...string[]]` is refused, naming `rest`;
  
  `pnpm vitest run packages/front/test/tuple-types.test.ts packages/translate/test/tuples.test.ts` → all pass. T-P0-67 has `status: done`.
- [ ] Detached mapping: `rg -n 'withScratch|scratchMap' packages/front/src` → no match; `pnpm vitest run packages/front/test/types-detached.test.ts` → all pass.
- [ ] Panic containment exists once: `rg -n "catch" packages/front/src | rg -v '^packages/front/src/tsapi'` lists no containment of a checker call. Any other `catch` is listed in the report with its purpose.
- [ ] Performance: the report quotes T-CHK-07's before and after medians, both ratios ≤ 1.10.
- [ ] `pnpm vitest run packages/front/test` → all pass on `main`.
- [ ] The four glossary rows are present: `rg -n "^\| \*\*(Branded handle|Checker adapter|Detached type mapping|Hygiene ratchet)\*\*" .plan/GLOSSARY.md` → 4 matches.
- [ ] `.tasks/reports/CHK-exit.md` exists with the eight sections.
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`).

## Pitfalls
- A `catch` outside `tsapi.ts` may be legitimate, for example `containFailure`'s lowering rollback. The check is that none *contains a checker call*. Read each one.
- A failed gate is not fixed here. It reopens the owning task (PROTOCOL §9, "changes requested") or becomes a new finding (FINDINGS.md, next C09 id).

## Out of scope
- Any code change.

## Amendment (2026-10-05, `[claude-filer21]`): tuple limits recorded in the exit report
Section 8 of `CHK-exit.md` ("Honest residuals") records, each with its evidence: (1) `filter`, `flatMap` and `reverse` over a tuple's elements fall to opaque externals that elaborate but cannot be evaluated, exactly as for arrays (a catalogue row decision belongs to a BLT task only if one is wanted; none is planned); (2) there is no tuple-to-tuple conversion: widening a tuple member by member is refused E512; (3) whether spec 005 and spec 016 already state limits (1) and (2); if either is missing, the exit task adds the sentence (a CCR reserved at its claim, PROTOCOL §8) or files the follow-up under §6.5 before closing.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
