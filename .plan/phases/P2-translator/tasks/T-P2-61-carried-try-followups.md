---
id: T-P2-61
title: "Carried `try` follow-ups: ADR-EL-010 and the E505 title state the narrowed refusal; carry a `Loop.run` loop inside a carrying `try`"
phase: P2
lane: translate
status: done
owner: wf23-impl-T-P2-61
claimed_at: 2026-12-01T15:06:49Z
size: M
priority: normal
depends_on: [T-P2-33]
human_gate: null
touches:
  - "spec/decisions/010-loop-lowering.md"
  - "spec/README.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/behaviors/005-p2-translation.md"
  - "spec/invariants.md"
  - "spec/traceability.md"
  - "packages/translate/src/refusal.ts"
  - "packages/translate/src/stmt.ts"
  - "lean/TsLean/Loop.lean"
  - "lean/TsLean/Tests/Loop.lean"
  - "packages/translate/test/loops.test.ts"
  - "packages/translate/test/stmt.test.ts"
  - "packages/translate/test/switch-default-only.test.ts"
  - "packages/translate/test/fixtures/try-state/**"
kpis: [TSL-C1]
adrs: [ADR-EL-010]
evidence: []
ccr: CCR-EL-274
---

# T-P2-61 — Carried `try` follow-ups

> **Filed by:** T-P2-33 (wf10-impl-T-P2-33), 2026-11-30, from review finding F5 (PROTOCOL §6 step 5).

## Goal

The normative text matches what the translator does after T-P2-33, and the remaining `TSL-E505` shape that is common code (a `while`/`for (;;)`/`do … while`, or a labelled `for…of` lowered to `TsLean.Loop.run`, that assigns a carried local inside a carrying `try`) is translated exactly instead of refused.

## Why

T-P2-33 translates a `try` that assigns locals declared outside it (the blocks run at the error type `E × σ` with a local `TsLean.Carry.tag` lift; `Carry.run`/`Carry.nest`, `tryFinallyState`) and narrows `TSL-E505` to three shapes (EL-COMP-008, CCR-EL-252): (1) a carried local assigned inside a `Loop.run` loop of the `try`, (2) a carrying `try` that calls a backward function, (3) a carrying `try` in a backward function. Three items stayed outside its touches:

- `spec/decisions/010-loop-lowering.md` (ADR-EL-010, the "V1 refuses …" paragraph) still states the blanket refusal: "a `try` that assigns a local declared outside it (`TSL-E505`: the throw path would lose the assignment)". T-P2-EXIT accepts ADR-EL-010, so the text must match the code first.
- `packages/translate/src/refusal.ts` keeps the generic title `"TSL-E505": "A \`try\` statement assigns a local declared outside it."`, which now describes a translated shape.
- Refusal (1): the iteration of a `Loop.run` loop is a `JsResult E` term of its own, so a throw from it loses the carried write. Carrying it needs `Loop.run` (or a variant) over the tagged error type `E × σ`, with its monotonicity lemma so `partial_fixpoint` callers keep working.

## Read first

- `.plan/phases/P2-translator/tasks/T-P2-33-try-state-threading.md` (handoff: design, deviation, the four review mutants M7, M9, M13, M14)
- `packages/translate/src/stmt.ts` `emitTry`, `carriedTry`, `loopWrites`, `retag`; `lean/TsLean/Loop.lean` `Carry`, `Loop.run`, `monotone_run`
- `spec/components/008-tsl-diagnostics.md` the `TSL-E505` row

## Deliverables

- ADR-EL-010 amendment paragraph (like the T-P2-32 amendment): a `try` that assigns enclosing locals carries them; what stays `TSL-E505`. CCR row (reserve at claim), citation in the ADR's Change History.
- `refusal.ts`: the E505 title names what is still refused.
- A `Loop.run` loop inside a carrying `try` that writes a carried local is translated; refusal (1) removed or narrowed, EL-COMP-008 updated.
- Node-vs-Lean rows in `loops.test.ts` over `fixtures/try-state` (a `while` that writes a carried local and throws mid-loop; a labelled `for…of` with `continue outer`, e.g. `try { outer: for (const x of xs) { for (const y of xs) { r = r + guard(y); if (y > x) continue outer } } } catch { return r + 1000 }` on `[1, 2, 0]` → 1006), replacing the `stmt.test.ts` refusal assertions for those shapes.

## Acceptance criteria

- [x] `grep -n "TSL-E505" spec/decisions/010-loop-lowering.md` shows only the narrowed refusal; `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0
- [x] the new Node-vs-Lean rows agree in the real compiler — `pnpm vitest run packages/translate/test/loops.test.ts -t "T-P2-33|T-P2-61"` → exit 0
- [x] `pnpm check` exits 0

## Pitfalls

- The block monad stays a `JsResult` at `E × σ` (T-P2-33 deviation): a `StateT` block does not elaborate the facade's ε-generic operations.
- The write must be re-tagged after every compound statement that assigns a carried local (mutant M7 of the T-P2-33 review), including inside the loop's iteration.

## Out of scope

- Refusals (2) and (3) (backward functions): they need the post-state and the carried state in one thrown value; file separately if wanted.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01T16:55Z · wf23-impl-T-P2-61 · in-progress → review
- Did: a `while`/`for (;;)`/`do … while` loop, or a labelled `for…of` lowered to `TsLean.Loop.run`, that assigns a carried local inside a carrying `try` is translated (was `TSL-E505` refusal (1)). Design: no new Lean combinator. `Loop.run` and `monotone_run` are already generic in `ε`, so in a block of a carrying `try` the loop runs at the block's error type `E × σ` (`runLoop`: `(ε := E × type_of% <state>)`), and the loop frame inherits the block's `carry`: the iteration is a block of the `try` (a `throw` throws the pair, `retag` re-declares the `Carry.tag` lift after every assigning statement, `iterationTag` declares it at the start of an iteration after the state rebinding; a `for` update runs in an inline frame that carries too, so a fallible step after an assigning update carries the new value: Pitfall 2 / M7). The labelled `for…of` path gets the same frame carry (its existing `copy` re-declares the lift after the destructuring). `loopWrites` and its refusal are deleted. `TSL-E505` keeps the two backward-function cases; the `refusal.ts` title names them. Lean: `Loop.lean` Carry section documents the loop rule; `Tests/Loop.lean` gains `whileInTry` (`#guard` 106 / 100) and `sumViaCarriedLoop` (`partial_fixpoint` recursion through `Loop.run` at the pair error type inside a carrying block). Spec: ADR-EL-010 `Change:` line + V1 paragraph narrowed + amendment paragraph (recording T-P2-33 and T-P2-61); EL-COMP-008 rev 1.60 (E505 row: refusal (1) removed, example and fix updated); spec/README.md rev 1.274 register entry CCR-EL-274 (reserved in the claim commit 59fd3654).
- Scope (§6.3 amendments, each checked against claimed/in-progress/review tasks: no overlap): `spec/behaviors/005-p2-translation.md` (BEH-EL-018's REQUIREMENT listed the deleted refusal; rev 1.1), `spec/invariants.md` (INV-EL-016 cited `loopWrites`; rev 1.13), `spec/traceability.md` (BEH-EL-018 row cited `loopWrites`; rev 1.9), `packages/translate/test/switch-default-only.test.ts` (its T-CHK-34 sweep asserted `TSL-E505` among the refused codes; after this task the sweep has no E505 left and the former E505 functions are translated and probed against Node in Lean with the rest: 18 passed). Claim commit also added `T-P2-61` to `depends_on` of T-OUT-24 and T-OUT-26 (they touch `stmt.ts`, D-01 V10; precedent 80a3e39d).
- Acceptance:
  - `grep -n "TSL-E505" spec/decisions/010-loop-lowering.md` → lines 5 (Change), 22 (V1 paragraph: only the backward-function cases), 24 (amendment: what stays E505); `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → 5 registries OK, 262 links OK, 270 registered / 270 cited
  - `pnpm vitest run packages/translate/test/loops.test.ts -t "T-P2-33|T-P2-61"` → exit 0, 3 passed (the 30 T-P2-33 rows + 26 new T-P2-61 rows over `fixtures/try-state`: `whileInTry`, `labelledInTry` ([1,2,0] → 1006, the task's example), `doWhileInTry`, `forInTry` (return from the iteration), `updateInTry` (assigning update then fallible step), `throwInLoop`, `nestedWhileInTry`, `loopInIf`, `loopInForOf`, `loopInNestedHandler`, `loopInNestedFinally`, `loopInOwnHandler`, `recLoopInTry`; every Node value recomputed from a fresh import; control in the same test: the state-losing answers whileInTry(3) = 100, labelledInTry([1,2,0]) = 1000, updateInTry(2) = 1010 are rejected by Lean)
  - test-first: the same command with `main`'s `stmt.ts` → 2 failed (the T-P2-33 test's "no `-- TSL-E`" assertion and the new test)
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception: the diff touches no `scripts/**`, `package.json`, lockfile, lakefile, toolchain, schema or vitest config)
- Replaced tests: the `stmt.test.ts` refusal test ("refuses what a carried try cannot carry …") is now "carries a `Loop.run` loop's write inside a carried try (T-P2-61, was TSL-E505) …": the exact iteration shape (`Loop.run (ε := ε × type_of% total)`, rebinding then lift, lift after the assignment), every former refusal arm (if then/else, switch case/default, unlabelled for…of, nested try handler/finally, own handler/finally/no handler) emitted at the pair error type, the labelled `for…of` re-declaring the lift after its destructuring, a loop outside a carrying try still at `(ε := ε)`; the TSL-E504 assertions kept.
- Pre-review gate: `npx vitest run packages/translate` → 100 files, 1172 passed (only package touched); check-steps one at a time: `74-corpus-lean` → exit 0, 138 corpus files byte-identical; `71-census-freshness` → exit 0 (qadi census fresh); `76-lake-proofs` → exit 0 (TsLeanProofs clean); `75-lake-corpus` → exit 0 (TsLeanCorpus built, clean). TSIR unchanged (translator-only diff): `gen-tsir-goldens --check` → 51 byte-identical. No corpus function has a loop in a carrying `try`, so the corpus Lean and the verify digest are unchanged (no regenerated artifact listed).
- Implementer mutations (script in the private dir, `stmt.ts` restored from a copy after each, `git status` clean afterwards; runners `stmt.test.ts` + `loops.test.ts -t T-P2-61`):
  - M1 `runLoop` error type always `ctx.errName` → killed (stmt.test.ts 1 failed; loops: the `Loop.run (ε := … × type_of% …)` assertion)
  - M2 `emitLoop` frame without the block's carry → killed (stmt.test.ts 1 failed; Lean: whileInTry(3) = 106 and 13 more `#guard`s fail)
  - M3 `iterationTag` returns `[]` → killed (stmt.test.ts 1 failed; Lean: whileInTry(3) = 106 and 8 more fail)
  - M4 `for` update's inline frame without the carry → killed (stmt.test.ts passes; Lean: updateInTry(2) = 1020 fails)
  - M5 labelled `for…of` `Loop.run` frame without the carry → killed (stmt.test.ts 1 failed; Lean: labelledInTry([1,2,0]) = 1006 fails)
  - M6 (pre-existing T-P2-33 line, now load-bearing for the labelled `Loop.run`) `copy` never re-declares the lift → killed (stmt.test.ts 3 failed; Lean: labelledInTry fails)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0, 586 tasks valid (3 warnings: both trackers stale on the branch by design; append-only `spec/README.md`/`008` overlap with T-P3-10); `node scripts/check-lean-axioms.mjs TsLean` → clean; `lake build TsLean.Tests.Loop` → ok.
- `git diff --stat main...HEAD` → 15 files, all inside touches (with the §6.3 amendments above); no tracker change on the branch.
- Load average during the runs: 13 to 51 (1-minute), 25.89 28.46 28.54 at the acceptance run; no flake seen.
- Open / for the reviewer: (1) the ADR-EL-010 amendment paragraph is the Deliverable the task names; CCR-EL-159's amendment carried an owner approval line, this one narrows a refusal to match the code and is recorded for T-P2-EXIT (no gate decided here). (2) `packages/front/test/fixtures/switch-clause-exits/sweep-generator.ts` line 162 has a comment saying the translator refuses a `try`'s outer assignments (TSL-E505): stale since T-P2-33, outside touches (front package), comment only. (3) Refusals (2)/(3) (backward functions) stay out of scope, as the task says.

### 2026-12-01T17:20Z · wf23-rev-T-P2-61 · review → review (approved (train))
- Verdict: **approved (train)**. Merge train applies (wave names §9.1); not a solo exception (no `scripts/**`, `package.json`, lockfile, lakefile, toolchain, schema or vitest config in the diff; not an exit task; `priority: normal`). Status stays `review`; the "`pnpm check` exits 0" line is the train's full gate.
- Step 1 (diff): `git diff --stat main...HEAD` → 15 files, all in `touches` (with the §6.3 amendments); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Deliverables met: ADR-EL-010 `Change:` line, narrowed V1 paragraph and amendment paragraph (Status stays Proposed; T-P2-EXIT accepts it); `refusal.ts` E505 title names the two backward-function cases; refusal (1) and `loopWrites` deleted; EL-COMP-008 rev 1.60; CCR-EL-274 register entry; Node-vs-Lean rows incl. `labelledInTry([1,2,0])` → 1006. Out of scope respected (refusals for backward functions kept). Pitfalls: block monad stays `JsResult` at `E × σ`; the lift is re-declared at iteration start, after every assigning statement (`retag` in the loop frame) and in the `for` update.
- Deviations judged: (1) §6.3 amendments to EL-BEH-005, invariants, traceability and `switch-default-only.test.ts` are required by the deletion (they stated the removed refusal / cited `loopWrites` / expected TSL-E505); `check-plan` reports no active overlap except the append-only `spec/README.md`/`008` rows with T-P3-10 → accepted. (2) `depends_on` += T-P2-61 on T-OUT-24/26 is what V10 requires → accepted. (3) no `Loop.run` variant: `Loop.run`/`monotone_run` are generic in `ε`; `Tests/Loop.lean` `sumViaCarriedLoop` (`partial_fixpoint` through `Loop.run` at the pair type) builds → accepted. Open item (1) (ADR amendment without an owner line): the amendment is the Deliverable the task names, narrows normative text to match code, decides no gate → no gate needed. Open item (2) (stale comment `packages/front/test/fixtures/switch-clause-exits/sweep-generator.ts:162`): comment only, outside touches → nit, not a bounce.
- Step 2 (acceptance, re-run on the branch): `grep -n "TSL-E505" spec/decisions/010-loop-lowering.md` → lines 5, 22, 24 (only the narrowed refusal / amendment); `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → 5 registries OK, 262 links OK, 270/270, exit 0; `pnpm vitest run packages/translate/test/loops.test.ts -t "T-P2-33|T-P2-61"` → exit 0, 3 passed | 9 skipped.
- Step 3 (independent probes; `stmt.ts` restored from a copy after each, tree clean afterwards; runners `stmt.test.ts` and `loops.test.ts -t T-P2-61`):
  - R1 `iterationTag` `some` → `every` → killed (loops: 1 failed)
  - R2 iteration lift moved after the loop condition's bindings → killed by `stmt.test.ts` (exact iteration shape: rebinding then lift); the committed Node-vs-Lean rows do NOT kill it (no row has a fallible loop condition); a throwaway row `probeCondFallible` (`while (guard(n - r) > 0) r = r + 1` in a carrying try; Node 103) kills it in Lean, and passes on the branch code
  - R3 a loop nested in a `Loop.run` iteration gets no carry (`flow.frame.kind === "loop" ? null : carry`) → killed (loops: 1 failed)
  - Throwaway interface probes (fixture rows added, then `git checkout`): fallible `while` condition, fallible `do … while` condition, `continue` then an assigning/fallible `for` update, `continue` in a `while` after a carried write, `break outer` from a nested `while`, two carried locals with only one written in the loop (506), a loop in the carrying `try`'s nested `finally` → 13 rows, Lean agrees with fresh Node on every one.
  - Test probe: the new test's controls (whileInTry(3)=100, labelledInTry=1000, updateInTry(2)=1010) are rejected by Lean in the same run (part of the passing acceptance test).
  - Survivors: none.
- Step 4 / pre-merge gate on the rebased tree (`git rebase main` onto 0d44c6b4: clean; main moved by plan commits only): `npx vitest run packages/translate` → 100 files, 1172 passed; check-steps one at a time: `71-census-freshness` → exit 0 (qadi fresh); `74-corpus-lean` → exit 0, 138 corpus files byte-identical; `75-lake-corpus` → exit 0; `76-lake-proofs` → exit 0 (TsLeanProofs clean); `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0, 589 tasks valid (3 warnings: both trackers stale on the branch by design; append-only overlap with T-P3-10); `lake build TsLean.Tests.Loop` → ok; `node scripts/check-lean-axioms.mjs TsLean` → clean; `gen-tsir-goldens --check` → 51 byte-identical; spec checks → exit 0.
- R4: the task lists no regenerated artifact; 74 shows the Lean corpus byte-identical and TSIR goldens are unchanged, so the digest inputs are unchanged.
- Load: 1-minute load 24 to 45 during the runs; no flake seen.
- baseline-only: n/a (full gate deferred to the merge train)
train: ready

### 2026-12-01T17:25Z · wf23-train-8 · review → done
- Merge train wf23-train-8 (§9.1), carrying T-VAL-08 then T-P2-61 (this task last). Boarded at 300a3db1 (T-VAL-08) and 4b2df74e (T-P2-61), after train wf30-train-1 released `.git/tsl-train`; stacked by cherry-pick onto main 11efbc20 in detached worktree `../tsl-train-wf23-8` (clean, stack top 652f9fc4; T-P2-61's position is the stack top). R4: neither task lists a regenerated artifact; the gate's generator steps (72 TSIR goldens, 74 Lean corpus, 77 regeneration) passed unchanged.
- full gate: train wf23-train-8, `pnpm check` exit 0 (`run-check: all steps passed`, 93 steps; vitest 3 failed | 12845 passed (12848), the 3 failures are the KNOWN-FAILURE `evaluate-decision.differential` tests; ratchet 0 unexpected); baseline-only: yes. Run 1 on the same tree stopped at `14-determinism` ("difference in fixtures/apps/permission-support.ts extraction diagnostic: first differing byte offset 0", load ~8-10; the known load flake recorded in T-P6-27); the step alone passed twice (load 7.65), so §11.10 flake, and run 2 is the gate. Load 8.3 at start of run 2, 20.1 at end.
- main did not move during the gate (11efbc20 before and after).
- Status: done.
