---
id: T-SRC-EXIT
title: "Close SRC: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms"
phase: SRC
lane: process
status: claimed
owner: impl-T-SRC-EXIT
claimed_at: 2026-10-07T16:06Z
size: S
priority: normal
depends_on: [T-SRC-01, T-SRC-02, T-SRC-03, T-SRC-04, T-SRC-05]
human_gate: null
touches:
  - ".tasks/reports/SRC-exit.md"
  - ".plan/GLOSSARY.md"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-04, D-09, D-10]
findings: []
fulfils: []
relates: []
---

# T-SRC-EXIT — Close SRC: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms

## Goal
Every SRC task is done. D-09's Verification section for SRC is measured on `main`, and the deletion check proves with `rg` that the duplicated primitive sets, alias walkers and value-relation helpers are gone. Test replacement is verified: the new interface tests exist and the waste tests are deleted. The epic's domain terms are appended to `.plan/GLOSSARY.md`, and `.tasks/reports/SRC-exit.md` records every measurement. The task changes no code.

## Why
- D-01 §6 "Epic closing tasks" and §2 V5: an epic is closed only when its decision's Verification holds on `main`, not when its tasks are merged.
- D-09's Verification and D-10's Verification ("one alias resolver (`decls.ts`)") are the exit gate. Some of D-09's duplication checks span packages, and those copies were removed by VAL tasks (T-VAL-03/04/05), which are in this task's dependency closure through T-SRC-04 → T-BLT-08 → T-BLT-07 → T-FLOW-09 → T-VAL-04 and T-SRC-04 → … → T-CHK-06 → T-VAL-05. So the checks are meaningful here.

## Findings addressed
- None directly (EXIT task). It certifies that C11.1–C11.4 are closed and that C04.3's single-resolver half holds across packages.

## Decision
- **D-01 §6:** what an epic exit does.
- **D-09 "Verification"**, the SRC items: duplication, value sources, byte-identity after the behaviour-preserving tasks, and deltas after the widening one.
- **D-10 "Verification":** one alias resolver.

## Read first
- The handoff logs of T-SRC-01…04: baselines, parity divergences, the admitted set, and census and golden deltas.
- `.tasks/decisions/D-09-checker-adapter-and-value-sources.md`, "Verification".
- `.plan/templates/PHASE-EXIT-REPORT.md` (the report skeleton) and `.plan/GLOSSARY.md` (the row format `| **Term** | Plain words | Precise meaning |`, alphabetical).

## Deliverables
- **`.tasks/reports/SRC-exit.md`**, with sections:
  1. Gate results: each check below, with its command and output.
  2. Tasks: id, merge commit, and the one-line outcome of each.
  3. Deletion check.
  4. Test replacement.
  5. Admitted shapes: T-SRC-04's list, with each shape's Node-vs-Lean and DRT evidence.
  6. Honest residuals.
- **`.plan/GLOSSARY.md`**, four rows appended in alphabetical position:
  - **Declaration lens** — "the one place that looks up a type name" / `@ts-lean/tsir` `decls.ts`: alias chains of any length, cycles named, `TypeTable`.
  - **Fresh storage** — "a value nobody else can hold yet" / `isFreshStorage`: it allocates, or every identity source is fresh.
  - **Uniquely owned** — "fresh, and holding nothing shared" / `isUniquelyOwned`: R-UniqueParam's fresh case.
  - **Value source** — "where an expression's value comes from" / `value-sources.ts` `ValueSource`: `is`/`part`/`view`/`held`/`local`/`captured`/`opaque`, with `retyped` marking a cast.

## Interface
None.

## Instructions
1. Claim, and work in a worktree of `main` with every SRC task merged.
2. Run each gate check below, and paste the command and its output into the report.
3. Run the deletion check, and verify each "Tests replaced" item of T-SRC-01…04 against `main` (`git log --stat` of each merge).
4. Append the glossary rows, write the report, run `pnpm check` and hand off.

## Tests replaced (deleted / moved)
- **New at the interface:** none. This task verifies that the epic's interface tests exist: `packages/tsir/test/decls.test.ts`, `packages/front/test/value-sources.test.ts`, `packages/translate/test/fresh-shapes.test.ts`, and the "admits …" outcome tests.
- **Deleted:** none here. This task verifies that `receiver-mutation.test.ts`'s direct `isFreshTemporary` checks are gone (T-SRC-04).

## Acceptance criteria
- [ ] One primitive-kind set in the repository: `rg -lU 'new Set(<[^>]*>)?\(\[\s*"num",\s*"bigint",\s*"str",\s*"bool"' packages/*/src` → exactly one file, `packages/tsir/src/decls.ts`. (`schema.ts`'s kind list is a schema, not a set, and does not match.)
- [ ] One alias resolver:
  - `rg -nE '^(export )?(function|const) (unaliased|recordOf|recordsOf|resolveDecl|resolveAlias|resolveType)\b' packages/*/src` → definitions only in `packages/tsir/src/decls.ts`;
  - no alias walk with a depth cut-off survives: every `depth > 16` left in `packages/*/src` is a type-*relation* or mapper depth bound (on 87316129: `exact.ts` `keysWithin`, `missingOnWidening`, `nonRecordFlow`, and `types.ts` `mapSchemaTypeText` for TSL-E118), never an alias lookup. List each remaining hit with its function in the report.
- [ ] Value sources are total: `packages/front/test/value-sources.test.ts` has an entry for each of the 22 `TsirExpr` kinds (state the count), and `pnpm vitest run packages/front/test/value-sources.test.ts packages/tsir/test/decls.test.ts packages/translate/test/fresh-shapes.test.ts` → all pass.
- [ ] Deletion check: `rg -n "\b(valueFlow|contentsOf|liveViewRoot|resultSharesReceiverSlots|isAllocation|isFreshTemporary|isFreshAllocation|holdsSharedValue|chainsFresh|PRIMITIVE_RESULT|PRIMITIVE_TYPES|PRIMITIVE_TYPE_KINDS)\b" packages/front/src packages/front/test` → no match.
- [ ] Byte-identity held for the preserving tasks, and every delta is backed:
  - T-SRC-02 and T-SRC-03 handoffs record `--check` results and the census `cmp` (quote them);
  - T-SRC-04's handoff lists every census and golden delta as an admitted shape, with a Node-vs-Lean row and the DRT run;
  - no newly refused declaration is unexplained.
- [ ] `pnpm ts-lean drt --profile pr` → exit 0 on `main`.
- [ ] The four glossary rows are present: `rg -n "^\| \*\*(Declaration lens|Fresh storage|Uniquely owned|Value source)\*\*" .plan/GLOSSARY.md` → 4 matches.
- [ ] `.tasks/reports/SRC-exit.md` exists with the six sections.
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`).

## Pitfalls
- A duplication `rg` that still hits in a non-front package means a VAL/RUN/CLAIM migration missed a copy. Record it as a residual naming the owning task, and file a finding (FINDINGS.md, next C11/C04 id). Do not fix code in an EXIT task.

## Out of scope
- Any code change: a failed gate reopens the owning task (PROTOCOL §9 "changes requested") or becomes a new finding.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
