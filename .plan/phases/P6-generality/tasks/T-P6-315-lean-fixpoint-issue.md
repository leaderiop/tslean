---
id: T-P6-315
title: "Lean issue 16887 (compiled `partial_fixpoint` code returns a value where the function never ends) is tested on our version, and `native_decide` is refused"
phase: P6
lane: lean
status: done
owner: wf194-impl-T-P6-315
claimed_at: 2026-12-26T16:37Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/cli/test/compiled-fixpoint.test.ts"
  - "packages/cli/src/lean/source-scan.ts"
  - "packages/cli/test/axiom-audit.test.ts"
  - "spec/components/009-drt-encoding.md"
  - "packages/drt/src/run.ts"
  - "packages/drt/test/run.test.ts"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-419
---

# T-P6-315 — Lean issue 16887 (compiled `partial_fixpoint` code returns a value where the function never ends) is tested on our version, and `native_decide` is refused

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
We know whether our Lean has the defect, and no verdict can rest on it.

## Why
Oracles and the DRT run compiled code. The issue says that compiled code can answer where the logical definition has no value. A kernel proof is not affected; `native_decide` would be.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 8.1
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- `packages/cli/src/lean/source-scan.ts`

## Instructions
1. Reproduce the issue on the pinned toolchain with a function of the emitted shape.
2. If it is there: decide what the DRT may conclude from a value of such a function, and write it in the spec.
3. The source scan refuses `native_decide` and `Lean.ofReduceBool` in generated, library and proof files; add the rows that show it.

## Acceptance criteria
- [x] a proof that uses `native_decide` is refused by `ts-lean verify`
- [x] `npx vitest run packages/cli/test/compiled-fixpoint.test.ts` → exit 0, red before the change
- [x] Hand-applied mutants of each changed rule are killed
- [x] Nothing that was refused for a reason that still holds is accepted now; the unsound suite and the false-theorems suite pass
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Any other row of the study: it has its own task.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T17:14Z · wf194-impl-T-P6-315 · in-progress → review
- Did:
  - **The defect is in Lean 4.34.0.** On a translated program, a call of a recursion that never ends is removed when its value is not used, its arguments are constants and the recursion cannot fail: as a statement, in an unused constant, in a `for`, a `try`, a loop body, a callback, and for a mutual recursion. The model is `none` (the kernel proves it), the compiled code answers. The call stays when its value is used, when an argument is no constant, when the recursion can fail, and for `Loop.run`.
  - **What the DRT may conclude**: EL-COMP-009 §7.2 *A compiled answer and the model* (1.36, CCR-EL-419). An agreement says that the model gives this value or none. The report names it as a blind spot (`BLIND_SPOTS`, `packages/drt/src/run.ts`).
  - **Source scan**: it did not see `Lean.ofReduceBool`, because a word after a `.` was skipped; only the kernel audit refused it, with no line. It now reads the refused constants as names: alone, under `Lean` or `_root_.Lean`, with `«…»` parts. A name of the program (`cfg.setEnv`, `my.ofReduceBool`) is still accepted.
  - `packages/cli/test/compiled-fixpoint.test.ts` (new, spawning): 47 rows.
- Acceptance:
  - `npx vitest run packages/cli/test/compiled-fixpoint.test.ts` → exit 0, 47 passed; with the two `src` files of `main`: exit 1, 20 failed. The 11 rows that pin what Lean does pass on both, as they must.
  - `ts-lean verify` on a proof library with `native_decide`, `Lean.ofReduceBool`, `Lean.«ofReduceBool»` and `bv_decide` (a row of that file) → exit 1, each named; without them → exit 0, three theorems PROVEN
  - `npx vitest run --maxWorkers=4` on compiled-fixpoint, axiom-audit, lean-toolchain, drt/run, vitest-projects, both unsound-programs files → exit 0, 180 passed; after the rebase, translate/false-theorems, compiled-fixpoint, vitest-projects, constant-false-tag-cast → exit 0, 68 passed
  - drt schema-gate, mutation, effect-gate, record-wider-value-plain, instance-walk; cli lean-audit, lean-scenarios, drt-record-wider-value-plain, function-input-register, drt-post-state → all passed (in that run the seam row of lean-toolchain was red for an import of mine; fixed, passes above)
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `check-plan --touches-diff T-P6-315`, `gen-lean-tokens --check`, `check-registries`, `check-links`, `check-ccr` → exit 0
  - `run-check --step` 50, 52, 75, 76, 80-lake-oracle, 80-drt-pr, 81-lean-scenarios → ok; 10, 11, 12, 13, 60, 65, 66, 67, 70, 74, 77, 79, 82, 83, 84, 85, 86, 89-unsound-programs, 90 → exit 0
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Tree: 38381ba3e7b865290f684d06949b6de616c84199 before this entry; base 8607ed126
- Baseline-only: no failure seen
- Probes: 26 mutants, 26 killed, each by a row of compiled-fixpoint (the blind spot by `drt/test/run.test.ts`): the qualifier rule (`Lean` only, any, none, `_root_` kept, a projection read as bare), the escaped qualifier, the escaped name (ignored; read in comments and strings), the two window guards, the two identifier borders, `native_decide`, each of the 12 constants, the blind spot. A first run had one survivor, a `null` case that decided nothing; it is removed.
- Regenerated artifacts: unchanged. `.reports/tsl/drt/pr.json` does not hold the new blind spot yet: T-P6-293 holds that file, the pin compares counts only (step 80-drt-pr ok), and the next re-pin writes it.
- Flakes: none
- Evidence: the rows above
- Deviations:
  1. The spec text is in EL-COMP-009, not in EL-COMP-003 (the record of the legacy library, which says nothing of the DRT). Touches amended on `main`, with `packages/drt/{src/run,test/run.test}.ts`.
  2. The row of `axiom-audit.test.ts` on a re-declared `Lean.trustCompiler` pinned that the scan does not see it. It now expects the line of the scan beside the finding of the kernel audit (touches amended).
  3. `bv_decide` is refused by the kernel audit (its axiom), not by the scan: a use that needs no solver adds no axiom and is a sound proof.
- Programs lost: none. A proof that names a toolchain constant under `Lean.` and rests on no refused axiom (a `#check Lean.ofReduceBool`) is now refused, as the bare name was.
- Open: T-P6-354 (filed): keep the call in the compiled code, which removes the blind spot; the first try is measured there. T-P6-EXIT waits on it.
- Next: a change of `lean-toolchain` that turns a row of the first block red means that Lean fixed the issue: rewrite §7.2 and drop the blind spot.

### 2026-12-26T18:03Z · wf194-rev-T-P6-315 · review → done
- Verdict: approved, merged under PROTOCOL §9.2. `pnpm check` exits 0: deferred to the sentinel (§9.2).
- Diff: inside touches (`--touches-diff` → exit 0; `vitest.config.ts` is one `SPAWNING_TESTS` entry), no tracker edit. The four deviations hold: each was reproduced or read against the code.
- Acceptance, run again: compiled-fixpoint, axiom-audit, drt/run → exit 0, 110 passed; with the two `src` files of the base (8607ed126) → 21 failed, among them the `ts-lean verify` row; false-theorems and unsound-programs → pass.
- Rows added by the review (`compiled-fixpoint.test.ts`), each killed a mutant that had survived: `Lean.addAndCompileUnsafe` (the suffix of `addAndCompile` dropped), and a refused name after an ambiguous literal 600 lines down the file (the offset of the window dropped from the line; the escaped names searched in the whole file instead of the window).
- Mutations: 19 of the scan, by hand: 17 killed (3 by the rows above), 2 equivalent: the test for the blank under a `»` (every `»` of code or of a comment is blanked, one alone is no Lean), and `truncated` for a constant (a name that starts at the cut of a window ends before its new text).
- Probes: 29 spellings (`open`, `renaming`, `export`, `@`, a name literal, `Lean.` before a line break, `λLean.`): each that Lean resolves to the toolchain's constant is refused, a name of the program is accepted.
- Observed, not a finding: `decide (config := {«native» := true})` and `decide +«native»` are accepted by Lean and not named by the scan (as before this task: `native` is a field name, not a constant). Each adds the axiom `<theorem>._native.decide.ax_1_1`, no allowed axiom, so the kernel audit refuses the theorem; no verdict rests on it.
- Pre-merge gate: suites `packages/drt` (573) and `packages/cli` (1044) → exit 0, on the tree rebased onto bb327fa54. After T-P6-295 merged: rebased again (`spec/README.md`, both entries kept), then compiled-fixpoint, axiom-audit, verify (digest), pipeline, scale-bound, drt/run, every source guard and the files the wave names → exit 0, 810 passed; check-steps 10, 11, 12, 13, 60, 65, 66, 67, 70, 74, 75, 76, 77, 79, 80-drt-pr, 80-lake-oracle, 81-lean-scenarios, 82, 83, 84, 85, 86, 89-unsound-programs, 90 → ok (exit 3, the pass of a partial run); typecheck, hygiene, check-plan, registries, links, ccr, gen-lean-tokens --check → exit 0.
- R4: the task lists no regenerated artifact.
- Baseline-only: yes (no failure seen). Flakes: none.
- After T-P6-340 merged: rebased onto 999b8c8f2 (`spec/README.md`, both entries kept, revision 1.422), then compiled-fixpoint, verify (digest), pipeline, axiom-audit, drt/run, the source guards, vitest-projects, unsound-programs, false-theorems → 493 passed, 2 failed, both in `false-theorems.test.ts`; steps 10, 11, 12, 60, 74, 77, 80-drt-pr, 82, 86, the three spec checks and --touches-diff → exit 0.
- **A defect of `main`, not of this task** (`packages/translate` of this branch is that of `main`): `false-theorems.test.ts` is red whenever it runs in the worker that ran `unsound-programs.test.ts`. `npx vitest run --maxWorkers=1` of the two files → 2 failed (`await_module_object`); the file alone → 11 passed, 6 runs. The caller of `z1.ts#zn` leaves 5 in an object of the module, and vitest runs with `isolate: false`, so the second caller sees no change. Filed as T-P6-360 (§6 step 5).
