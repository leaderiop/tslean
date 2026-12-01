---
id: T-P2-17
title: "Normative layer for P2 ADRs"
phase: P2
lane: translate
status: done
owner: wf19-impl-T-P2-17
claimed_at: 2026-12-01T06:52:01Z
size: S
priority: normal
depends_on: [T-P2-12]
human_gate: null
touches:
  - "spec/behaviors/*.md"
  - "spec/behaviors/index.yaml"
  - "spec/invariants.md"
  - "spec/traceability.md"
  - "spec/README.md"
  - "features/ts_lean_verify.feature"
  - "features/ts_lean_verify.steps.test.ts"
  - "features/step-definitions/VerifySteps.ts"
  - "features/README.md"
kpis: []
adrs: [ADR-EL-010, ADR-EL-013]
evidence: []
ccr: CCR-EL-267
---

# T-P2-17 — Normative layer for P2 ADRs

> **Status:** `todo` · **Size:** S · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P2-12](T-P2-12-census-e2e-bdd.md)
> **Unblocks:** [T-P2-EXIT](T-P2-EXIT-p2-exit.md)

## Goal

ADR-EL-010, ADR-EL-013 have landed BEH-EL behaviour entries, INV-EL invariants naming their enforcing gate, @REQ-EL scenarios where user-visible, and traceability rows. That's the precondition for Accepted (harness CC-P3).

## Why

Review I6: without the normative layer, flipping the ADR violates the repo's change-control rules.

## Read first

- `.harness/20-appendices/templates.md` T-3, T-4, T-5, T-11
- `spec/traceability.md`

## Deliverables

- the entries + scenarios + a CCR row

## Instructions

1. Allocate ids contiguously from the current high-water mark.

## Acceptance criteria

- [x] spec gates exit 0
- [x] each listed ADR has ≥ 1 BEH, ≥ 1 INV and a traceability row
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- —

## Out of scope

- The ADR flip (the phase exit)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T08:15Z · wf19-impl-T-P2-17 · in-progress → review
- Did: normative layer for ADR-EL-010 and ADR-EL-013, ids contiguous from the high-water marks (EL-BEH-004 → EL-BEH-005, BEH-EL-016 → 017..020, INV-EL-015 → 016..017, BDD-S56 → S57..S61; CCR max 266 (reservations) → CCR-EL-267 reserved in the claim commit b5f87671).
  - New `spec/behaviors/005-p2-translation.md` (EL-BEH-005, registered in `spec/behaviors/index.yaml`): BEH-EL-017 (a `for…of` over a collection the translator lists exactly, today arrays and sets, is a Lean `for`; every other loop is one `TsLean.Loop.run` call; non-termination is `none`, never a value; recursion is `partial_fixpoint`, no termination synthesis; JS evaluation order), BEH-EL-018 (early exits are `Ctl` outcomes re-dispatched by the enclosing frame; a `try` carries the enclosing locals it assigns; `TSL-E504`/`E505`/`E506` translator refusals, `TSL-E306` front end; a refused declaration alone, never emitted in part), BEH-EL-019 (the generated tree is the translator's: `writeLeanTree` refuses a hand-written file, root module or symlink with nothing written; verify refuses a workspace it did not generate; proofs in a separate library; committed corpus Lean equals a fresh translation), BEH-EL-020 (no `axiom`/`sorry`/compiler trust in generated, library or proof code; PROVEN only on propext/Classical.choice/Quot.sound). The text states what is true today: TSIR has no range form (ADR-EL-010's "statically bounded range" is a `for (;;)`, lowered through `Loop.run`); what ships is D-05's generated tree with a generated `External.lean` of `opaque` constants (contracts enter proofs as hypotheses) plus a separate proof library, not ADR-EL-013's hand-written External file (the three-file layout was deleted by T-OUT-01/06).
  - `spec/invariants.md` rev 1.11: INV-EL-016 (a translated loop keeps its JavaScript control flow, or is refused) and INV-EL-017 (regeneration never overwrites a hand-written file, and the generated tree is reproducible), each with Source (functions checked in source: `emitForOf`, `emitLoop`, `runLoop`, `jumpLines`, `dispatch`, `emitTry`, `carriedTry`, `loopWrites`, `iterableList`, `analyzeLocalMutation`; `writeLeanTree`, `generatedShape`, `generatedRootShape`, `compareTree`, `checkWorkspace`, all with production callers: verify `target.ts`, `commands/translate.ts`), Implication, Enforcement. The axiom half of ADR-EL-013 is INV-EL-003's (no duplicate invariant); its **Related** line now names BEH-EL-020, ADR-EL-013 and BDD-S43/S61.
  - `spec/traceability.md` rev 1.7: §1 four behavior rows, §2 INV-EL-016/017 rows, §3 ADR-EL-010 → INV-EL-016 and ADR-EL-013 → INV-EL-017, INV-EL-003, §4 the loop, tree-writer and axiom-audit test files and the verify runner, §5 REQ-EL-012's Behavior column (BEH-EL-009, BEH-EL-017..020). `spec/README.md` rev 1.263: the CCR-EL-267 entry (cited also in EL-BEH-005, EL-INV, EL-RTM, `features/README.md`).
  - Scenarios (test-first: the 5 new scenarios failed with undefined steps, 5 failed | 5 skipped, before the step definitions existed): REQ-EL-012 `features/ts_lean_verify.feature` BDD-S57..S61, each running the real `ts-lean verify` on a temp project: S57 `firstAbove` (`for…of` + early `return`) generated as a Lean `for` and `firstAbove [1, 5, 9] 4 = pure 5` PROVEN by `rfl` (axioms: propext); S58 `forever` (`while (i === i)`) generated as `TsLean.Loop.run` and `(forever 1).run = none` PROVEN through `run_eq_none_of_invariant`; S59 `cleanup` (`return` in `finally`) refused by the translator with exactly `TSL-E504`, `-- TSL-E504: function cleanup` in place of a def, `firstAbove`/`forever` built, verify passes; S60 a hand-written `TsLeanProject/Notes.lean` in the workspace: exit 1, `translate` fails naming it ("nothing was written"), build/audit/theorems skipped, the file byte-identical; S61 a theorem closed by a declared axiom: exit 1, audit fails at `index.ts:1:1` for `v:index.ts#double`, theorem UNPROVEN depending on `ProjProofs.double_two_ax`. `features/README.md` rev 1.6 lists them; the runner docstring says ten scenarios.
- Acceptance:
  - spec gates: `node spec/scripts/check-registries.mjs` → exit 0 (5 registries OK); `check-links.mjs` → exit 0 (240 active links OK); `check-ccr.mjs` → exit 0 (259 registered, 259 cited); check-contracts, check-doc-examples, check-dod-table, check-subset-rules → exit 0; `node scripts/check-harness.mjs` → exit 0. The 10 anchors of EL-BEH-005 (INV-EL-003/016/017 slugs, EL-COMP-008 translator and ownership blocks, DoD merge gate) checked by a slug script → all resolve (check-links does not check anchors; the same script over EL-BEH-004 → 9/9).
  - ADR-EL-010 → BEH-EL-017/018, INV-EL-016, §3 row; ADR-EL-013 → BEH-EL-019/020, INV-EL-017 (+ INV-EL-003), §3 row: `grep -n "ADR-EL-010\|ADR-EL-013" spec/traceability.md` → the two §3 rows → met.
  - `pnpm check` exits 0 → deferred to §9 step 5 (PROTOCOL §7 as amended 2026-12-01: no exception (a)/(b) applies; the diff touches spec/, features/ and the task file only).
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0 (580 tasks valid, 7 warnings: active append-only overlaps incl. T-P2-16/T-P6-27 on `spec/README.md`, and the stale tracker on the branch, by design). No generator output can change (no TSIR, Lean, digest or source input changed). Affected vitest: `npx vitest run features/ts_lean_verify.steps.test.ts` → 10 passed (133 s); `npx vitest run tests/test-tree-purity.test.ts tests/vitest-projects.test.ts tests/check-plan.test.ts` → 226 passed, 1 failed: `check-plan.test.ts` "every concrete append-only path PROTOCOL §8 names is an APPEND_ONLY entry" (expects `vitest.config.ts`): pre-existing on main since the PROTOCOL commit 5e78cd26 (§8 SPAWNING_TESTS shared-append), which predates my base; my diff touches neither PROTOCOL.md, `scripts/check-plan.mjs` nor `tests/` (not mine; worth a follow-up for the orchestrator). Typecheck of the feature step files (`tsc` over `features/ts_lean_verify.steps.test.ts` + `VerifySteps.ts` with the base config): one error, pre-existing and in an unchanged file (`features/step-definitions/SharedWorld.ts(19,36)`, `Accounts`), the same T-P3-09 recorded; a `noUncheckedIndexedAccess` error in my new `leanClaim` was fixed (a877ec5d).
- Pre-review gate: no `packages/<pkg>/` file changed (no package suite due). Check-steps whose input the diff changes: `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint` → all steps passed; `--step 11-dod-table` → all steps passed. None of 71–76 (no refusal code, TSIR, translator or Lean input changed). The gherkin runner above is the whole runner of the touched feature; it spawns, and is already classified (existing file, no new test file, no SPAWNING_TESTS change).
- Implementer mutations (each applied by a script, the targeted scenario run with `-t`, reverted with `git checkout`; runner `features/ts_lean_verify.steps.test.ts`):
  - M1 `writeLeanTree` hand-written guard off (`packages/cli/src/corpus.ts:343` `if (false && foreign.length > 0)`) → BDD-S60 fails (exit status). killed
  - M2 `emitForOf` always through `Loop.run` (`stmt.ts:800` `if (false)`) → BDD-S57 fails (the `rfl` theorem no longer checks: exit 1). killed
  - M3 `return` in `finally` emitted instead of `TSL-E504` (`stmt.ts:292` → ``[`return ${jump.value}`]``) → BDD-S59 fails. killed
  - M4 `judgeTheorem` ignores disallowed axioms (`claims.ts:113` `if (false && …)`) → BDD-S61 fails (theorem not UNPROVEN). killed
  - T1 (test) S59 expects `TSL-E505` → fails; T2 (test) S58 expects a Lean `for` for `forever` → fails on the lowering assertion; T3 (test) S57 expects `Loop.run` for `firstAbove` → fails on the lowering assertion (so S57's lowering step bites on its own, not only through the proof). killed
  - Spec gates: the EL-BEH-005 registry entry removed → check-registries exit 1 (orphan document); CCR-EL-267 → CCR-EL-299 in the four non-README docs → check-ccr exit 1.
  - Survivors: none.
- Deviations (for the reviewer):
  1. Touches amended (PROTOCOL §6.3), commit 0a5a54b0: `features/ts_lean_verify.feature`, `features/ts_lean_verify.steps.test.ts`, `features/step-definitions/VerifySteps.ts`, `features/README.md`. Reason: the Goal requires "@REQ-EL scenarios where user-visible", and both ADRs are user-visible through `ts-lean verify` (generated Lean, refusals, the workspace, the audit). §3.4 check before the amendment: no claimed/in-progress/review task, and no open task, lists any of these files. Scenarios reuse REQ-EL-012 (the verify CLI contract), as T-P3-09 reused REQ-EL-011; no fixture, Lean, package or vitest-config change; no new test file.
  2. BEH-EL-017/INV-EL-016 phrase the `for…of` rule over "a collection the translator lists exactly (today an array or a set)" because T-P2-36 (claimed by wf23-impl-T-P2-36 after my claim, touches `stmt.ts`/`expr.ts`/EL-COMP-008, no overlap with mine) is to add strings and `Map`s; the text names T-P2-36 so its landing does not make the behavior stale. If T-P2-36 changes `TSL-E504`/`E505`/`E506` (its Goal does not), BEH-EL-018 needs a follow-up.
  3. BEH-EL-019 says ADR-EL-013's "hand-written External files" do not exist today (D-05: `External.lean` is generated `opaque` declarations). Not an ADR edit (out of scope); the T-P2-EXIT reviewer may want the ADR's Decision text amended when it is flipped.
  4. The `.plan` task file's static header line still reads `todo` (like the other `.plan` tasks; the front matter is the source of truth).
- Tree: a765809a before this handoff commit; base b5f87671 (my claim commit; main has since moved by plan-only commits).
- Regenerated artifacts: none touched.
- Load: `cat /proc/loadavg` → 25.65 27.02 25.78 (verify scenarios ~25–45 s each under this load).
- Open: none. Next: T-P2-EXIT can flip ADR-EL-010 and ADR-EL-013 to Accepted (the CC-P3 precondition is met by this layer).

### 2026-12-01T09:20Z · wf19-rev-T-P2-17 · review → done
- Verdict: **approved (solo)**. The orchestration prompt names no merge train, so PROTOCOL §9.1's transition applies: §9 step 5 solo, full gate run once by the reviewer. Merged with `--ff-only`.
- §9.1 diff review: 10 files, all inside `touches` (the four `features/` paths come from the §6.3 amendment c8b34ccd); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Deliverables met: EL-BEH-005 (BEH-EL-017..020), INV-EL-016/017 (+ INV-EL-003 Related), traceability §1–§5, CCR-EL-267, scenarios BDD-S57..S61. Out of scope respected: ADR-EL-010/013 stay Proposed. Every code citation in the new spec text was checked against the source: `emitForOf`/`emitLoop`/`runLoop`/`jumpLines`/`dispatch`/`emitTry`/`carriedTry`/`loopWrites` (stmt.ts), `iterableList` (expr.ts: arrays and sets, `TSL-E500` otherwise), `analyzeLocalMutation`, `writeLeanTree`/`generatedShape`/`generatedRootShape`/`compareTree`, `checkWorkspace`, `judgeTheorem`/`ALLOWED_AXIOMS` = {propext, Classical.choice, Quot.sound}, the `run_*` lemmas of `lean/TsLean/Loop.lean`, the `TSL-E504`/`E505`/`E506` trigger texts, the two EL-COMP-008 anchors, steps 53/74/77 (74 and 77 both run `gen-corpus-lean.mjs --check`), and every cited test file and describe/it text (verify.test.ts "translate beyond the corpus", pipeline.test.ts lakefile.lean refusal, loops.test.ts `forever(1)`, stmt.test.ts E504/E505, ownership-local/corpus E306, funs.test.ts `partial_fixpoint`). All accurate.
- Deviations judged: (1) the touches amendment is justified (Goal requires @REQ-EL scenarios; check-plan shows no active overlap on the four feature files); (2) the "lists exactly (today arrays and sets)" wording matches `iterableList` and survives T-P2-36; (3) the ADR-EL-013 "hand-written External" mismatch is recorded correctly; **T-P2-EXIT should amend the ADR's Decision text when it flips it**; (4) the `check-plan.test.ts` red was real on main and is fixed by orchestrator commit 8c9c7d58; (5) no effect on the committed tree.
- Nit (not blocking, no change requested): BEH-EL-019 says verify refuses a workspace whose `lean-toolchain` it did not generate. `checkWorkspace` compares `lean-toolchain` only when no `lakefile.toml` is present (a generated lakefile marks the workspace as verify's).
- §9.2 acceptance re-run (clean worktree, before the rebase): spec gates check-registries, check-links, check-ccr, check-contracts, check-doc-examples, check-dod-table, check-subset-rules → each exit 0; `node scripts/check-harness.mjs` → exit 0; ≥1 BEH, INV and §3 row per ADR → met (read in the diff); `npx vitest run features/ts_lean_verify.steps.test.ts` → 10 passed.
- §9.3 reviewer mutations (independent of the implementer's M1–M4/T1–T3; each applied by a script, the one scenario run with `-t`, restored, and the failure reason checked in the log):
  - R1 `refusal.ts` refusal comment `-- ${code}:` → `-- refused ${code}:` → BDD-S59 fails ("generated Lean states TSL-E504"). killed
  - R2 `generatedShape` `&&` → `||` (any `.lean` counts as generated) → BDD-S60 fails (exit status 0, the hand-written file deleted as an orphan). killed
  - R4 `emitForOf` iterates `List.reverse` of the list → BDD-S57 fails: `rfl` fails because `firstAbove [1,5,9] 4` becomes 9 (a semantic probe of the Lean `for` lowering, not a shape check). killed
  - T1 S57 claim `= 9` → fails; T2 S60 asserts on another path → fails; T3 S61 expects the axiom `other_ax` → fails; T4 S58 invariant `s = 1 ∧ False` → the divergence proof fails. killed
  - Survivors: none. Observed, not a defect: S60 would not detect a writer that wrote its files first and then refused. The no-partial-write half of BEH-EL-019 is covered by `verify.test.ts` ("nothing written" cases).
- §9.4 cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0 (581 tasks valid, warnings only); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 10-plan-lint` → passed; `--step 11-dod-table` → passed. No generator output can change.
- §9.5: rebased onto main 8c9c7d58. `spec/README.md` Change History conflict with T-P2-16 (CCR-EL-260, 1.263): both entries kept, this task's renumbered 1.264. R4: no regenerated artifact listed, nothing to regenerate. Full gate `pnpm check` (detached, head 07246835) → **exit 0**, "run-check: all steps passed"; vitest 12414 passed, 3 failed = the 3 KNOWN-FAILURE `evaluate-decision.differential` tests; the verify runner 10/10. **baseline-only: yes.** Load at start 21.6 (spiked to ~53 mid-run from other agents).
- Main moved during the run (T-P2-26, 803e64cb: translator, front, cli tests, corpus, digest; no `features/` file and no file of this task except `spec/README.md`). Per §9.3 "If main moved", I re-rebased: README conflict with T-P2-26 (CCR-EL-265, 1.264) resolved the same way, this entry now 1.265, Revision 1.265 (the entry text is unchanged apart from its number). Re-ran what the new commits can affect: all seven spec gates + check-harness → exit 0; check-plan → exit 0; typecheck → exit 0; front hygiene → ok; steps 10, 11 → passed; `npx vitest run features/ts_lean_verify.steps.test.ts` (the scenarios run the changed translator) → 10 passed. This task touches no package, so §9 does not require a second full run.
- Load during review: 15.8–26.2 (1-min). Next: T-P2-EXIT can flip ADR-EL-010 and ADR-EL-013 (and should amend ADR-EL-013's External-file wording, deviation 3).
