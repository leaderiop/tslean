---
id: T-FLOW-EXIT
title: "Close FLOW: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms"
phase: FLOW
lane: process
status: done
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
- [x] Every FLOW task and `.plan` T-P2-57 is `done` — `node .tasks/tracker.mjs` → FLOW 100 %, C01.1–C01.9 "closed"
- [x] D-02 Verification measured — every item has a command and result in `.tasks/reports/FLOW-exit.md`
- [x] Deletion check — the three commands of Instruction 6 → no match / exit 0
- [x] Test replacement — every listed new test exists and passes; the listed old tests are gone
- [x] Glossary — `rg -n "^\| \*\*(Flow site|Field role|Opaque site|Conversion point|Library flow facts)\*\*" .plan/GLOSSARY.md` → 5 rows
- [x] `pnpm check` exits 0
- [x] `node .tasks/tracker.mjs` exits 0

## Pitfalls
- **Do not fix anything here.** A failing measurement means a FLOW task is not really done. Reopen that task (PROTOCOL §9 "changes requested"), or file a new task, rather than patching code in the EXIT branch; its `touches` are the report and the glossary only.
- **The glossary is shared.** Other epic exits append to it at the same time; keep both entries on rebase (append-only).

## Out of scope
- Re-running the architecture review over the whole codebase: T-TRK-EXIT.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-12T15:50Z · wf55-impl-T-FLOW-EXIT · in-progress → review
- Did: wrote `.tasks/reports/FLOW-exit.md` (D-02 Verification measured item by item, the deletion-check table, the test-replacement table, findings closure, the metric and residual risks). Inserted five rows into `.plan/GLOSSARY.md` at their alphabetical places: Conversion point, Field role, Flow site, Library flow facts, Opaque site. No code changed (Pitfall: no fixes in an EXIT branch).
- Acceptance:
  - [x] FLOW tasks done: `node .tasks/tracker.mjs` (primary checkout, `main` 96f94f79, read-only) exit 0, "258 tasks, 267 findings, 15 decisions valid". FLOW shows 37/38 done (99 %) because the one open row is this task; it reaches 100 % at this merge's `--write`. C01.1–C01.30 are all `closed` (`grep "^| C01\." .tasks/TRACKER.md | grep -vc "| closed |$"` → 0). T-P2-57 is `done` in the fulfils ledger, and its handoff points to T-FLOW-06.
  - [x] D-02 Verification: report §2.1–§2.4 and §3.
    - (a) Delete `FIELD_ROLES.expr.not`: `pnpm tsc -p packages/tsconfig.json` exit 1, TS2741 at `flows.ts(96,3)`.
    - (b) Add `dummy: number` to the `not` kind: exit 1, TS2741 at `flows.ts(110,5)` plus 10 construction-site errors. (b') With `dummy?: number`: exit 1 with only the `flows.ts(110,5)` error.
    - `pnpm vitest run packages/tsir/test/flows.test.ts packages/tsir/test/flows-roles.test.ts`: exit 0, 1103 passed. The sweep has 1041 cases, 61 paths × 17 hosts + 4; 16 flow fields × 17 hosts = 272 swept flow cases.
    - Guards (`conversion-point-guard`, `opaque-call-guard`): exit 0, 39 passed. `rg "conversion\(|applyConversion\("` finds callers only in `convert.ts` and `emitExpr` (`expr.ts:448/450`).
    - Behaviour suite (6 files): exit 0, 1078 passed. `gen-tsir-goldens --check`: exit 0, 52 byte-identical. `gen-corpus-lean --check`: exit 0, 146 byte-identical. `drt --profile pr`: exit 0, 116 functions, 22404 cases, divergences 0, flaky 0, harness 0.
  - [x] Deletion check:
    - rg 1: exit 0; every hit classified in report §4 (history comments, the conversion-point guard's banned-name list, and `libraryCallFlowRefusal` as the private helper inside `lowerOpaqueCall` plus a same-named test wrapper over `lowerOpaqueCall`). No deleted list has a live definition.
    - rg 2: exit 1, no match.
    - `test ! -e ...`: exit 0.
    - Note: rg 1 does not print "no match". The task allows named history comments and the private helper; the reviewer judges the classification.
  - [x] Test replacement: the 12 listed files exist; `pnpm vitest run <12 files>` exit 0, 1831 passed. The 3 old files are gone (two moved to `packages/tsir/test/`).
  - [x] Glossary: `rg -n "^\| \*\*(Flow site|Field role|Opaque site|Conversion point|Library flow facts)\*\*" .plan/GLOSSARY.md` → 5 rows (lines 23, 37, 38, 49, 51).
  - [ ] `pnpm check` exits 0: deferred to §9 step 5. §7: the diff touches no `scripts/**`, config, lockfile or `schema.ts`. PROTOCOL §9 step 5 makes an epic exit a solo full gate for the reviewer.
  - [x] `node .tasks/tracker.mjs` exits 0: on `main` (above). On this branch it exits 1 only because `.tasks/TRACKER.md` is stale by design (§5); the reviewer re-runs it on the merge result.
- Cheap gates (branch, exit codes unpiped): `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0 ("front hygiene: ok"); `node scripts/check-plan.mjs` 0 (675 valid; 2 warnings, both trackers stale by design). Check-steps 10-plan-lint and 11-dod-table run through `run()`: 0 each. The diff changes no generator input, so no generator `--check` beyond those already run above.
- Pre-review gate: the diff touches no `packages/<pkg>`, so there is no package suite. Check-step 10 (plan input) is the only step whose input changed: green.
- Implementer mutations: the diff adds no guard, branch, refusal or fallback. The D-02 mutations (a), (b) and (b') above were all red and reverted, and `git status` was clean afterwards.
- Tree: `2891c0ce` before this entry; base `main` a3915789; `git diff --stat main...HEAD` = `.plan/GLOSSARY.md` (+5), `.tasks/reports/FLOW-exit.md` (new), this task file. Inside `touches`; no tracker diff.
- Baseline-only: n/a (no full run by the implementer).
- Probes, recorded in report §7: `rs.map<Rule>(() => base)` (the zero-parameter callback from the T-FLOW-30 review) now extracts, translates and builds with `lean` (Shapes, External and the module, exit 0 each). `const p = xs.indexOf; p(1)` (T-FLOW-15 Open) is refused TSL-E214. Scratch files are under the worktree's `.tmp/probe*` (gitignored).
- Regenerated artifacts: unchanged; this task lists none.
- Flakes: none.
- Evidence: `.tasks/reports/FLOW-exit.md`.
- Deviations:
  1. The compile-time totality mutations ran in this task worktree, whose code is identical to `main`, instead of a separate scratch worktree. Each was reverted with `git checkout -- <file>`, and `git status --short` was clean afterwards.
  2. I added mutation (b') (an optional dummy field) to show that the role table alone, not the construction sites, rejects a new field.
  3. Acceptance line 1 reads "FLOW 100 %", but `main` shows 99 % while this task is open; the line is ticked on the 37/38 + C01.* closed evidence.
- Open: none filed. Every FLOW handoff "Open"/"not filed" item was traced: each is filed and `done`, re-probed and closed, or judged informational. Report §7 gives each row with its reason.
- Next: the reviewer runs §9 solo (epic exit): re-runs the acceptance commands, runs one full `pnpm check`, ticks that line, merges, and re-runs `node .tasks/tracker.mjs` on the merge result (FLOW 100 %). T-P3-EXIT waits on this task.

### 2026-12-12T17:40Z · wf55-rev-T-FLOW-EXIT · review → done
- Verdict: **approved**, `train: solo` (epic exit, PROTOCOL §9 step 5 solo exception). Reviewed `48a40d37c`, rebased onto `main` `c27e8c3e5` (plan-only commits; clean rebase) → `143383572`.
- §9.1 diff: `.plan/GLOSSARY.md` (+5 rows, alphabetical), `.tasks/reports/FLOW-exit.md` (new), this task file; inside `touches`. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. No code changed (Pitfall respected).
- Acceptance re-run (worktree, `TMPDIR=$PWD/.tmp`):
  - FLOW done: 37/37 T-FLOW-NN `status: done`; T-P2-57 `done`; `.tasks/TRACKER.md` on `main` FLOW 37/38 (99 %, the open row is this task); C01.* 30 rows, 0 not closed.
  - Test replacement + behaviour: `npx vitest run` of the 12 listed files + `ownership-exact.test.ts` → 13 files, 2400 passed (= 1831 + 569). The 3 old files are absent.
  - Enumeration totality: `flows.test.ts` + `flows-roles.test.ts` → 1103 passed; 1041 in "the per-field sweep" (JSON reporter count); the test asserts `sweptFlowCases.length === flowEntryCount × HOSTS.length`.
  - `gen-tsir-goldens --check` exit 0 (52 byte-identical); `gen-corpus-lean --check` exit 0 (146 byte-identical); `drt --profile pr` exit 0, PASS seed 1592606800, 22404 cases, `divergences.json` divergences [] harness [].
  - Deletion check: rg 1 hits re-classified independently and agree with report §4 (history comments; `R2_BANNED_OUTSIDE` guard list; the non-exported `libraryCallFlowRefusal` at `call-flows.ts:941`, used only at `:1008` inside `lowerOpaqueCall`; a test-local wrapper in `call-flows.test.ts` over `lowerOpaqueCall`; prose). Deviation 4 accepted: the instruction allows named history comments and the private helper. rg 2 exit 1 (no match); `test ! -e …` exit 0.
  - Glossary rg → 5 rows (23, 37, 38, 49, 51); the `Flow site` and `Library flow facts` rows checked against `FlowSite` (`flows.ts:307`) and `BUILTIN_FLOW_FACTS` (`flow-facts.ts:154`).
  - `pnpm check` exits 0: ticked from the run below.
  - `node .tasks/tracker.mjs`: re-run on the merge result (merge snippet).
- Reviewer mutations/probes (independent of the implementer's), each reverted, `git status` clean after:
  - R1 optional field `revProbe?: TsirExpr` on stmt `return` (`schema.ts:213`) → `tsc` exit 1, only `flows.ts(91,5)` TS2741 (role table alone rejects it). KILLED.
  - R2 new expr kind `revProbeKind` → `tsc` exit 1, `flows.ts(96,3)` TS2741 `KindRoles<TsirExpr>` (plus specs/value-sources exhaustiveness). KILLED.
  - R3 `return.value` reclassified `flow("result")` → `operand` → `flows.test.ts` + `flow-conversions.test.ts` 34 failed. KILLED.
  - R4 `libraryCallFlowRefusal` exported → `opaque-call-guard.test.ts` "is private to lower/call-flows.ts" failed. KILLED.
  - R5 a second `conversion(` caller appended to `translate/src/stmt.ts` → `conversion-point-guard.test.ts` R1/R2/R3 failed. KILLED.
  - Survivors: none.
- Deviations judged: (1) mutations in the task worktree instead of a scratch one: acceptable, code identical to `main`, tree clean (I reproduced the same pattern). (2) extra mutation (b'): useful, reproduced in kind by R1. (3) FLOW 99 % pre-merge: accepted, the only open row is this task; 100 % checked on the merge result. (4) rg 1 hits: accepted per the classification above.
- Residual risks (report §7): agree no task is needed. The `??` non-option path (T-FLOW-25 Open) keeps the pre-T-FLOW-25 `match` path, unchanged behaviour, DRT 0 divergences; the opaque-property write is unreachable today (refused earlier). Informational.
- Cheap gates (rebased tree): `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-plan.mjs` 0 (679 valid, 2 warnings: trackers stale by design).
- R4 (regenerated artifacts): the task lists none; goldens/corpus `--check` byte-identical.
- Full gate: `pnpm check` on `143383572`, detached, exit 0, "run-check: all steps passed"; vitest 475 files, 3 failed | 15767 passed, the 3 failures are the KNOWN-FAILURE `evaluate-decision.differential` tests. **baseline-only: yes.** Load 1-min 11 to 16.
- Flakes: none.

