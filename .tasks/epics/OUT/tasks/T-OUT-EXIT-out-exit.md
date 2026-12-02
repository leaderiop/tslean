---
id: T-OUT-EXIT
title: "Close OUT: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms"
phase: OUT
lane: process
status: in-progress
owner: wf34-impl-T-OUT-EXIT
claimed_at: 2026-12-02T01:41:41Z
size: S
priority: normal
depends_on: [T-OUT-01, T-OUT-02, T-OUT-03, T-OUT-04, T-OUT-05, T-OUT-06, T-OUT-07, T-OUT-08, T-OUT-09, T-OUT-10, T-OUT-11, T-OUT-12, T-OUT-13, T-OUT-14, T-OUT-15, T-OUT-16, T-OUT-17, T-OUT-18, T-OUT-19, T-OUT-20, T-OUT-21, T-OUT-22, T-OUT-23, T-OUT-24, T-OUT-25, T-OUT-26]
human_gate: null
touches:
  - ".tasks/reports/OUT-exit.md"
  - ".plan/GLOSSARY.md"
kpis: []
adrs: [ADR-EL-012]
evidence: []
ccr: null
decision: [D-05, D-10]
findings: []
fulfils: []
relates: [T-P3-05, T-P2-51]
---

# T-OUT-EXIT — Close OUT: measure the exit gate, run the deletion check, verify test replacement, record the glossary terms

## Goal
Every task of OUT is done. This task writes `.tasks/reports/OUT-exit.md` with five things:
- **Verification:** the OUT half of D-05's Verification section, measured on `main`. That covers outcome completeness, single emission, the `EmitContext`/deep-import/text-parsing gates, byte-identical corpus and examples, and the backward-mode probe matrix.
- **Deletions:** a proof with `rg` that every transitional view and shim left by T-REF-01, T-NAME-01 and T-OUT-01 is gone, and that the package interface is exactly D-05's.
- **Test replacement:** evidence that the waste tests were replaced and no assertion was lost.
- **Glossary:** the OUT domain terms, appended to `.plan/GLOSSARY.md`.
- **Residuals:** the DRT post-state gap, owned by **T-RUN-06** (finding C06.7), with its status.

## Why
- **D-01 §6.** An epic exit is where the evidence for its findings is recorded.
- **Closure depends on OUT.** Several REF and NAME findings (C02.5, C10.3, C05.3) close only when OUT is done. This report is the first point where the whole translator-linking programme (REF + NAME + OUT) can be checked end to end against D-05.
- **No silent gap.** T-OUT-03 reported a gap (DRT cannot compare backward functions without a post-state channel). The planner registered it as finding C06.7 and created **T-RUN-06** to close it. This report records T-RUN-06's status, so the gap never disappears silently. T-RUN-06 depends on T-OUT-03, not on this exit: D-05's Verification section does not require DRT post-state evidence, so the OUT exit does not wait for it.

## Findings addressed
- None directly: this is an EXIT task.
- It verifies closure of:
  - C10.1, C10.2, C10.3, C10.4, C10.5, C10.6 (T-OUT-01/T-OUT-02);
  - C02.5 (with T-REF-01);
  - C05.3 (with T-NAME-01);
  - C05.6 (T-OUT-03).

## Decision
- **D-05 §Verification:**
  - Soundness regressions: the collision probes and the T-P2-55 tests.
  - Behaviour preserved: the byte-identical corpus after every commit, and unchanged theorem counts.
  - Structural gates: every `rg` gate D-05 lists.
  - Single emission.
  - Outcome completeness.
- **D-10 §9:** backward functions rebuilt, `backward.ts` deleted, T-P2-51's `backward.ts` half moot.
- **D-01 §6:** what an epic exit does.

## Read first
- `.tasks/decisions/D-05-translator-linking.md` §Verification (every bullet).
- `.tasks/epics/OUT/README.md` (exit gate).
- The handoff logs of T-OUT-01, T-OUT-02 and T-OUT-03: the per-file `expect(` counts, the wall times, the probe table and the DRT post-state gap note.
- `.tasks/reports/REF-exit.md` and `.tasks/reports/NAME-exit.md`, section "Transitional residuals": each residual must now be gone.
- `.plan/templates/PHASE-EXIT-REPORT.md`.

## Deliverables
- **`.tasks/reports/OUT-exit.md`**, with these sections:
  1. The gate table: check, target, measured, command, pass.
  2. The deletion check output.
  3. Test replacement: the `expect(` totals before REF and after OUT, the per-file exceptions T-OUT-01 listed, the `backward.test.ts` → `backward-mode.test.ts` case mapping, and the sourcemap test changes.
  4. Findings closure.
  5. The residuals REF/NAME/OUT left, each marked gone, with the command that shows it.
  6. The DRT post-state gap: its status, and the task or decision that owns it.
  7. The theorem count before and after: PROVEN is unchanged.
- **Appended rows in `.plan/GLOSSARY.md`** (append-only, alphabetical position):
  - **Translation (`translate()`)**: the translator's one interface; it returns every generated file, one outcome per declaration, module identities, project refusals and the oracle table.
  - **Declaration outcome**: one per module-level declaration: its Lean name and line, error type, recursion flag and invented names, or the refusal code, detail and cause.
  - **Declaration scope**: the emitter's internal per-declaration context, with every field required; it replaced `EmitContext`.
  - **Backward mode**: the emission of a function whose mutated parameters are uniquely owned. It returns `(result, post-state)`, carries the post-state on the throw channel, and its callers rebind the arguments (ADR-EL-012). The row replaces nothing: the existing "Backward function" row stays and gains a pointer to this one.

## Instructions
1. **Confirm the tasks are done.** Check that T-OUT-01/02/03 are `done`: `grep -E '^status:' .tasks/epics/OUT/tasks/T-OUT-0*.md`.
2. **Run the gates on a clean `main`** and record each result:
   - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`
   - `node --experimental-strip-types scripts/check-determinism.mjs --lean`
   - `node --experimental-strip-types scripts/gen-loop-examples.mjs --check`
   - `node --experimental-strip-types scripts/check-corpus-sourcemaps.mjs`
   - `node scripts/check-translate-imports.mjs`
   - `pnpm vitest run packages/translate/test packages/cli/test tests/tsl-census-e2e.test.ts tests/check-translate-imports.test.ts`
   - Check step 75 (`lake build TsLeanCorpus`) and check step 76 (proofs).
   - Check step 80 (DRT `pr`: 0 divergences).
   - The PROVEN count before and after. Use the same measure T-P2-55 used in its handoff: the spec/README theorem-count sentence, or `ts-lean verify` on the corpus.
3. **Run the deletion check** and paste the output (the expected result follows each arrow):
   - `rg -n "EmitContext|resultName|scopeNames|fresh: \(" packages/translate` → no match.
   - `rg -n "findDeclLine|REFUSAL_COMMENT" packages/translate/src` → no match.
   - `rg -n "@deprecated transitional" packages/translate/src` → no match.
   - `rg -n "moduleFiles|FunsExternal_Template|translateProgram|translateModules|oracleTable|moduleIdentity|withLeanRoot|currentLeanRoot" packages scripts --glob '!**/node_modules/**'` → no match.
   - `rg --hidden -n -F -e '.indexOf(":")' -e '.replace(/^.*#/' packages/front/src packages/smt/src` → only `packages/smt/src/names.ts` (`decodeSymbol` parses SMT symbol text, verified apart from TSIR ids by T-OUT-10); no other hit parses a TSIR id (T-OUT-05, T-OUT-09).
   - `rg --hidden -n 'ref\.slice\(ref\.indexOf' packages/front/src` → no match.
   - `test ! -e packages/translate/src/layout.ts && test ! -e packages/translate/src/backward.ts` → exit 0.
   - `rg -n "Object\.values\((view|value)|JSON\.stringify\([a-zA-Z]+, \(_?k" packages/translate/src` → `program.ts` only.
   - The export list of `packages/translate/src/index.ts`, pasted. It must equal D-05's interface plus `DEFAULT_LEAN_ROOT`.
4. **Verify test replacement:**
   - The `expect(` total on `main` is ≥ the pre-REF baseline in T-REF-01's handoff. The pre-REF total is the reference, because tests were only moved or strengthened.
   - List T-OUT-01's per-file exceptions, and the interface test that covers each.
5. **Record the DRT post-state gap's owner.** It is **T-RUN-06** (finding C06.7). Record its status in report section 6. If T-RUN-06 has been dropped without a replacement, set this task to `blocked` under PROTOCOL §10: an unowned gap blocks the exit.
6. Append the glossary rows, write the report, run `node .tasks/tracker.mjs --write`, and commit.

## Tests replaced (deleted / moved)
- **New at the interface:** none. This task only verifies.
- **Deleted:** none.
- **Kept unchanged (regression guards):** everything listed above. They must pass on `main`.

## Acceptance criteria
- [ ] The report exists with its seven sections: `test -s .tasks/reports/OUT-exit.md` → exit 0.
- [ ] Every gate in Instruction 2 passes on `main`, with its output pasted. PROVEN before = after.
- [ ] Every deletion-check command in Instruction 3 returns exactly the expected result.
- [ ] The `expect(` total is ≥ the pre-REF baseline: `rg -c "expect\(" packages/translate/test | awk -F: '{s+=$2} END {print s}'`.
- [ ] The report's section 6 names T-RUN-06 as the owner of the DRT post-state gap, with its status (`rg -n 'T-RUN-06' .tasks/reports/OUT-exit.md` → a match).
- [ ] Glossary rows are present: `rg -n "Translation \(|Declaration outcome|Declaration scope|Backward mode" .plan/GLOSSARY.md` → 4 matches.
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`). §5 shows C02.5, C05.3, C05.6 and C10.1–C10.6 as `closed`.

## Pitfalls
- **Use the pre-REF baseline.** The assertion baseline to compare against is the one recorded before T-REF-01, not after T-OUT-01. Tests moved three times; only the end-to-end count is meaningful.
- **Name the glossary rows.** "Backward function" already exists in `.plan/GLOSSARY.md`. Add a "Backward mode" row and do not edit the existing one, because the file is append-only for this programme.
- **Do not waive the post-state gap.** T-RUN-06 owns it; if it were dropped without a replacement, a later `.plan` task could admit a backward function that DRT cannot validate (ADR-EL-014). The exit blocks instead.

## Out of scope
- The DRT post-state channel itself: T-RUN-06. This task only records its owner and status.
- The programme-wide re-review (T-TRK-EXIT).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
