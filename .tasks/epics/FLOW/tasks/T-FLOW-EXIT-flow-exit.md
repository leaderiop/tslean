---
id: T-FLOW-EXIT
title: "Close FLOW: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms"
phase: FLOW
lane: process
status: in-progress
owner: wf55-impl-T-FLOW-EXIT
claimed_at: 2026-12-12T15:37:18Z
size: S
priority: normal
depends_on: [T-FLOW-01, T-FLOW-02, T-FLOW-03, T-FLOW-04, T-FLOW-05, T-FLOW-06, T-FLOW-07, T-FLOW-08, T-FLOW-09, T-FLOW-10, T-FLOW-11, T-FLOW-12, T-FLOW-13, T-FLOW-14, T-FLOW-15, T-FLOW-16, T-FLOW-17, T-FLOW-18, T-FLOW-19, T-FLOW-20, T-FLOW-21, T-FLOW-22, T-FLOW-23, T-FLOW-24, T-FLOW-25, T-FLOW-26, T-FLOW-27, T-FLOW-28, T-FLOW-29, T-FLOW-30, T-FLOW-31, T-FLOW-32, T-FLOW-33, T-FLOW-34, T-FLOW-35, T-FLOW-36, T-FLOW-37]
human_gate: null
touches:
  - ".tasks/reports/FLOW-exit.md"
  - ".plan/GLOSSARY.md"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-02, D-03, D-09, D-10]
findings: []
fulfils: []
relates: []
---

# T-FLOW-EXIT — Close FLOW: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms

## Goal
Every task of FLOW is done. The Verification section of its decision record is measured, and the deletion check proves with `rg` that the shallow modules, tables and walkers the epic removes are gone. The old waste tests are gone and the new interface tests exist, new domain terms are appended to `.plan/GLOSSARY.md`, and `.tasks/reports/FLOW-exit.md` records the measurements.

## Why
D-01 §6 requires an exit task per epic. It proves the epic delivered the deepening, not just the tasks: the lists are gone, the new module is the only place a flow is registered, and the property holds by construction. T-P3-EXIT (ADR-EL-012 acceptance) waits on this task (D-01 §3 phase-exit edges, added by T-TRK-01), so its report is the evidence for accepting R-Exact's soundness.

## Findings addressed
- None directly (EXIT). The report shows C01.1–C01.9 closed, with C03.1's `ELEMENT_CONTAINERS` part and C11.1's `flowExact` part.

## Decision
- **D-02 "Verification":** compile-time totality, enumeration totality, no drift, behaviour and metric (measured below).
- **D-01 §6:** the exit steps (gate, deletion check, test replacement, glossary, report).
- **D-10 §10:** T-P2-57 is fulfilled by T-FLOW-06 and must be `done`.

## Read first
- `.tasks/decisions/D-02-flow-positions.md` §"Verification" and §"Consequences for the plan".
- Every FLOW task file's handoff log, for the recorded red states, census deltas, mutation results and diff classes.
- `.plan/GLOSSARY.md` (format: `| **Term** | Plain words | Precise meaning |`, alphabetical).

## Deliverables
- **`.tasks/reports/FLOW-exit.md`:**
  - one section per D-02 Verification item, with the command, the result and the date;
  - the deletion-check table;
  - the test-replacement table;
  - the findings-closure table (C01.1–C01.9 → closing tasks, all `done`);
  - the metric;
  - residual risks carried forward, if any, each with a filed task id.
- **`.plan/GLOSSARY.md`:** the new rows, appended alphabetically (the file is append-only under D-01 §6):
  - **Flow site**: a place where a value of static type S lands in a place of declared type T; enumerated by `programFlows` in `@ts-lean/tsir`.
  - **Field role**: `data`, `operand` or `flow(rule)`; `FIELD_ROLES` classifies every TSIR field.
  - **Opaque site**: an argument of a callee TSIR cannot see into, related at lowering by `lowerOpaqueCall`.
  - **Conversion point**: `translate/src/convert.ts`, the only emitter of a type conversion.
  - **Library flow facts**: the catalogue-backed `LibraryFlowFacts`.

## Interface
None.

## Instructions
1. Check that every FLOW task is `done`, and that `.plan` T-P2-57 is `done` with a handoff entry pointing to T-FLOW-06. `node .tasks/tracker.mjs` must show FLOW 100 % and C01.* closed.
2. **Compile-time totality.** In a scratch worktree:
   - (a) delete one `FIELD_ROLES` entry;
   - (b) add a dummy field to one `TsirExpr` kind in `packages/tsir/src/schema.ts`.

   Run `pnpm tsc -p packages/tsconfig.json` after each; it must fail both times. Record the errors, then discard the worktree.
3. **Enumeration totality.**
   - Run `pnpm vitest run packages/tsir/test/flows.test.ts packages/tsir/test/flows-roles.test.ts` and record the case counts. The sweep count equals the number of `flow` fields × hosts.
   - Cite T-FLOW-07's recorded mutations M1–M4.
4. **No drift.**
   - `pnpm vitest run packages/translate/test/conversion-point-guard.test.ts packages/front/test/opaque-call-guard.test.ts` → all pass.
   - `rg -n "conversion\(|applyConversion\(" packages/translate/src` → only `convert.ts` and `emitExpr`'s single call.
5. **Behaviour.** Run and record:
   - `pnpm vitest run packages/front/test/ownership-exact.test.ts packages/front/test/call-flows.test.ts packages/translate/test/convert.test.ts packages/translate/test/flow-conversions.test.ts packages/translate/test/library-callback-flows.test.ts packages/smt/test/encode-flows.test.ts`;
   - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check`;
   - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`;
   - `node --experimental-strip-types packages/cli/src/main.ts drt --profile pr --out "$(mktemp -d)"` → 0 divergences.

   Then summarise the census deltas recorded by T-FLOW-04 and T-FLOW-11, and the corpus diff classes recorded by T-FLOW-05 and T-FLOW-06.
6. **Deletion check.** Each must return no match in `packages/`, except history comments, which are named:
   ```sh
   rg -n "\b(wideningFlows|lambdaResults|structuralFlows|libraryFlows|ELEMENT_CALLBACKS|FOLD_CALLBACKS|ELEMENT_CONTAINERS|interimLibraryFlowFacts|coerceTo|coerceValue|withScratch|libraryCallFlowRefusal)\b" packages
   rg -n "\b(STMT|EXPR|PLACE|SOURCE|ITEM|SWITCH_CASE|EXPR_FIELD)_FIELDS\b" packages
   test ! -e packages/front/src/tsir-walk.ts && test ! -e packages/translate/test/widening-flows.test.ts
   ```
   `libraryCallFlowRefusal` may remain only as a private helper inside `lowerOpaqueCall`; state which case applies.
7. **Test replacement.** These must all exist and pass:
   - `packages/tsir/test/{walk,walk-guard,flows-roles,flows,builtins-flow-facts}.test.ts`;
   - `packages/translate/test/{convert,conversion-point-guard,flow-conversions,library-callback-flows}.test.ts`;
   - `packages/front/test/{opaque-call-guard,call-flows}.test.ts`;
   - `packages/smt/test/encode-flows.test.ts`.

   These must be gone: `packages/translate/test/widening-flows.test.ts`, `packages/front/test/tsir-walk-guard.test.ts` and `packages/front/test/support/tsir-positions.ts` (the last two were moved).
8. **Metric.** Hand-kept flow lists go from 5 to 0; places where a new flow must be registered go from 5 to 1 (`FIELD_ROLES`, plus a rule in `flows.ts`). List the five former lists and where each went.
9. Append the glossary rows, write the report, then run `pnpm check` and `node .tasks/tracker.mjs`.

## Tests replaced (deleted / moved)
- **New:** none (EXIT).
- **Deleted:** none.
- **Kept:** all of the above, verified.

## Acceptance criteria
- [ ] Every FLOW task and `.plan` T-P2-57 is `done` — `node .tasks/tracker.mjs` → FLOW 100 %, C01.1–C01.9 "closed"
- [ ] D-02 Verification measured — every item has a command and result in `.tasks/reports/FLOW-exit.md`
- [ ] Deletion check — the three commands of Instruction 6 → no match / exit 0
- [ ] Test replacement — every listed new test exists and passes; the listed old tests are gone
- [ ] Glossary — `rg -n "^\| \*\*(Flow site|Field role|Opaque site|Conversion point|Library flow facts)\*\*" .plan/GLOSSARY.md` → 5 rows
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0

## Pitfalls
- **Do not fix anything here.** A failing measurement means a FLOW task is not really done. Reopen that task (PROTOCOL §9 "changes requested"), or file a new task, rather than patching code in the EXIT branch; its `touches` are the report and the glossary only.
- **The glossary is shared.** Other epic exits append to it at the same time; keep both entries on rebase (append-only).

## Out of scope
- Re-running the architecture review over the whole codebase: T-TRK-EXIT.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
