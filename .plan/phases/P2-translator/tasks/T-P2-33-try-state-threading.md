---
id: T-P2-33
title: "Carry assignments to enclosing locals through `try` (narrow TSL-E505): a throw path that keeps the post-state"
phase: P2
lane: translate
status: review
owner: wf10-impl-T-P2-33
claimed_at: 2026-11-30T05:06:54Z
size: M
priority: normal
depends_on: [T-P2-32]
human_gate: null
touches:
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/loops.test.ts"
  - "packages/translate/test/stmt.test.ts"
  - "packages/translate/test/switch-default-only.test.ts"
  - "packages/translate/test/fixtures/try-state/**"
  - "lean/TsLean/Loop.lean"
  - "lean/TsLean/Tests/Loop.lean"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-C1]
adrs: [ADR-EL-010]
evidence: []
ccr: CCR-EL-252
---

# T-P2-33 — `try` blocks that assign enclosing locals

> **Filed by:** T-P2-32 (omp-translate-32), 2026-09-29.

## Goal

`let r = 0; try { r = f() } catch { r = -1 }; return r` is translated exactly instead of refused `TSL-E505`.

## Why

T-P2-32 emits `try` as `TsLean.tryCatch (do …) (fun e => do …)` (and `tryFinally`): the body and the handler are separate `do` terms, which cannot assign the enclosing block's `let mut` locals, and on the throw path the state reached before the throw is lost (`try { r = 1; g() } catch { return r }` must return 1). T-P2-32 refuses any `try` that assigns an enclosing local (`TSL-E505`); this is common code.

## Deliverables

- A facade combinator that runs the body over an explicit state and keeps the state on a thrown exception (e.g. `tryCatchState : (σ → JsResult ε (α × σ)) → (ε → σ → JsResult ε (α × σ)) → σ → JsResult ε (α × σ)`, with the body's writes carried to the throw point by threading the state through every fallible step, or a `StateT`-over-`ExceptT` body), its monotonicity lemma, `#guard` tests.
- `stmt.ts`: `try` with carried locals (the `assignedOuterLocals` of the statement) threads them like `Loop.run` does; `TSL-E505` stays only for what the combinator cannot carry (record in EL-COMP-008, CCR).
- Node-vs-Lean rows in `packages/translate/test/loops.test.ts` (assignment before a throw, in the handler, in `finally`).

## Acceptance criteria

- [x] the example above and a throw-after-assignment row agree with Node in the real compiler
- [x] `pnpm check` exits 0

## Handoff log

### 2026-11-30T05:58Z · wf10-impl-T-P2-33 · in-progress → review
- Did: a `try` that assigns locals declared outside it is translated (was `TSL-E505`). Lean (`lean/TsLean/Loop.lean`): `Carry.Lift`/`Carry.tag` (a local `MonadLiftT (JsResult ε) (JsResult (ε × σ))` instance that tags a thrown value with the carried locals' values), `Carry.run` (leave a carrying `try`: drop the tag), `Carry.nest` (leave it inside an enclosing carrying block: re-tag with the enclosing state), `tryFinallyState` (finalizer from the state at the end/throw), simp lemmas, and monotonicity lemmas for all four (`partial_fixpoint` recursion from a carried block works: `countViaCarry` and the `rec` probe). `#guard` tests in `lean/TsLean/Tests/Loop.lean`. Translator (`packages/translate/src/stmt.ts`): the blocks are `do` terms at error type `E × σ` that rebind the carried locals as `let mut` copies, re-declare the `Carry.tag` instance after every statement that assigns one (and at the start of a Lean `for` iteration that does), throw `(v, state)` from a `throw`, complete with `(outcome, state)`; the handler is plain `TsLean.tryCatch` at `E × σ` (it receives `(e, state at the throw)`), the finalizer `TsLean.tryFinallyState`; the enclosing frame rebinds the locals from the final state and dispatches jumps as before. A non-carrying `try` inside a carrying block is pinned to `(ε := E)` so it does not inherit the block's pair type. `TSL-E505` stays for: a carried local assigned inside a `Loop.run` loop of the `try` (`loopWrites`), a carrying `try` that calls a backward function (its write-back and rethrow are emitted with the call), and a carrying `try` in a backward function. EL-COMP-008 row and Change History (CCR-EL-252), spec/README.md register entry.
- Deviation (design, Goal and ADR-EL-010 kept): the task suggested a `StateT`-over-`ExceptT` block monad (`tryCatchState : … σ → JsResult ε (α × σ)`). I built that first; it does not elaborate on real emission: the facade's ε-generic operations (`TsLean.JsNum.add`, `.gt`, …: `JsResult ?ε _`) in a position whose expected type is fully known (`if (← gt …)`, `x := (← add …)`) are not auto-lifted into a different monad, because Lean's monad-lift coercion cannot assign `?ε` (Lean `coerceMonadLift?` runs TC on a goal with a metavariable). Keeping the block monad a `JsResult` (at `E × σ`) lets those operations unify, and only the fixed-`E` steps (user calls, `Loop.run`, inner `try`s) are lifted, through the most recent `let try_N_lift : TsLean.Carry.Lift E (type_of% state) := TsLean.Carry.tag state` (the type must be written for the binding to be a local instance). So there is no `tryCatchState`; the handler is the existing `tryCatch` at the pair type.
- Scope: touches narrowed in the claim commit from `packages/translate/test/**` to the three test files (the glob made eight `.tasks` todo tasks fail V10); T-OUT-23 and T-OUT-24 now depend on T-P2-33 (they touch `stmt.ts`, V10, same commit, precedent e0d15160). Branch amendment (§6.3): `packages/translate/test/fixtures/try-state/**` (new fixture dir, no other task touches it). `switch-default-only.test.ts` stays in touches but needed no change (its sweep still refuses `TSL-E505` for another shape and passes).
- Acceptance:
  - `pnpm vitest run packages/translate/test/loops.test.ts -t "T-P2-33"` → exit 0, 2 passed: 19 Node-vs-Lean rows over `packages/translate/test/fixtures/try-state/input.ts` (the task's example `assignBoth`, throw-after-assignment `beforeThrow(0) = 1`, handler reads/assigns `inHandler`, `finally` + nested carrying `try` `inFinally(0) = 1010`, `try` in `for…of` with rethrow `inLoop`, Lean `for` inside the `try` `forOfInTry([1,2,0,5]) = -3`, reassigned parameter with `return`/`break` `paramInTry`, record local `fieldInTry`), no `-- TSL-E` line in the module; control: the state-losing answers (beforeThrow(0) = 0, inFinally(0) = 1000, forOfInTry = 0) are rejected by Lean
  - full `pnpm check` (worktree, detached) → exit 0, `run-check: all steps passed`; vitest 3 failed | 11726 passed, the 3 failures are the KNOWN-FAILURE `evaluate-decision.differential` baseline. baseline-only: yes
- Cheap gates:
  - `pnpm typecheck:packages` → exit 0
  - `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`
  - `node scripts/check-plan.mjs` → `531 tasks valid` (warnings: the two trackers stale on the branch by design, and the append-only `spec/README.md` overlap with T-P4-14)
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → 51 goldens byte-identical; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 138 corpus files byte-identical (no corpus `try` assigns an outer local, so the digest's inputs are unchanged)
  - `node scripts/check-lean-axioms.mjs TsLean` → clean
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → OK (248 registered, 248 cited)
  - `pnpm vitest run packages/translate/test/stmt.test.ts packages/translate/test/name-capture.test.ts packages/translate/test/loops.test.ts` → 37 passed; `packages/translate/test/backward-mode.test.ts` (row 12, write-back in a `try`, still `TSL-E505`) and `switch-default-only.test.ts` → passed
  - `lake build TsLean.Tests.Loop` → ok
  - `git diff --stat main...HEAD` → 10 files, all inside touches (task file included); no tracker change
- Mutations (implementation): dropping the re-tag after an assigning statement → beforeThrow(0), inHandler(1), inFinally(0) rows fail; dropping the re-tag at the start of a Lean `for` iteration → forOfInTry row fails; `Carry.run` in place of `Carry.nest` → the T-P2-33 test fails. All killed.
- Open / for the reviewer: (1) each `let try_N_lift` binder draws Lean's unused-variable linter warning (an instance use is not a reference; a `_` prefix would silence it but name-capture's validator rejects it): warnings only, related to T-P2-42. (2) `packages/translate/src/refusal.ts` keeps the generic E505 title and `spec/decisions/010-loop-lowering.md` still describes the old blanket E505; both are outside touches. (3) A loop (`Loop.run`) inside a carrying `try` that writes a carried local remains E505: carrying it would need a `Loop.run` over the tagged error type; file a follow-up if wanted.

### 2026-11-30T06:10Z · wf10-rev-T-P2-33 (reviewer) · review → in-progress (changes requested)
- Read: diff against Deliverables, Why and §7; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; every changed file is inside touches. Deviation 1 (a `JsResult` block at `ε × σ` with a local `Carry.Lift` instance instead of `tryCatchState`) is accepted: the Deliverables say "e.g.", the goal is met, the four combinators carry monotonicity lemmas and `countViaCarry` plus my `rec` probe recurse through a carried block under `partial_fixpoint`. Deviations 2 (claim-commit touch narrowing, T-OUT-23/24 edges) and 3 (fixture dir) are accepted.
- Acceptance re-run (clean branch tree a8562cd8): `pnpm vitest run packages/translate/test/loops.test.ts packages/translate/test/stmt.test.ts` → exit 0, 30 passed; `lake build TsLean TsLean.Tests.Loop` → ok.
- Probes (throwaway fixture of 30 functions against fresh Node runs in the real Lean compiler, removed afterwards): all of these agree with Node: a shadowed `let r` in a nested carrying `try` without `catch`, `switch` inside the `try`, a plain `try` nested in a carrying block (the throw escapes it), `return` from the handler followed by a `finally` that assigns, labelled `continue outer`/`break outer` out of a carrying `try`, a carrying `try` inside a handler, a `catch (e)` binding, a `while` that only reads a carried local, a user local spelled `try_1_s`, recursion from a carried block, `return`/`break`/`continue` from a Lean `for` in a carrying `try`, a carrying `try` in a lambda, three nested carrying `try`s over two locals, a function with no throw (generic `ε`), a string local. An assignment embedded in an expression (`(r = 1) + guard(n)`, `r++` in an argument, in an `if` condition) is refused by the front end (`TSL-E215`), so the re-tag between statements is enough today.
- Mutations of the implementation (runner `loops.test.ts` + `stmt.test.ts`, 30 tests): handler rebinding the entry values instead of the state at the throw → killed (3 fail); `callsBackward` always false → killed by `backward-mode.test.ts` row 12. SURVIVORS:
  - M7 `retag` only after a direct `assign` statement (no re-tag after an `if`/`switch`/block/`for` that assigns a carried local): 30/30 pass. It is a silent wrong translation: `let r = 0; try { if (n > 0) { r = 1 }; guard(n - 1) } catch { return r + 10 }` gives Lean 10 where Node gives 11 (my probe `ifThenThrow(1)` and `rec(3)`, `rec(2)` fail under it).
  - M13 `loopWrites` treating a labelled `for…of` (lowered to `Loop.run`) like a Lean `for`: 30/30 pass. The refusal (1) for that shape disappears and the emitted Lean silently disagrees with Node: `try { outer: for (const x of xs) { for (const y of xs) { r = r + guard(y); if (y > x) continue outer } } } catch { return r + 1000 }` on `[1, 2, 0]` → Node 1006, Lean guard fails.
  - M14 dropping the "carrying `try` in a backward function" refusal: 62/62 pass (`backward-mode.test.ts`, `loops.test.ts`, `stmt.test.ts`). The front end does not yet admit backward functions (TSIR is hand-built in `backward-mode.test.ts`), so it is reachable only from hand-built TSIR today, but EL-COMP-008 now registers it as refusal (3) with no test.
  - M9 removing the `(ε := E)` pin on a non-carrying `try` inside a carrying block: 30/30 pass, and my probes with such a `try` (`innerPlain`, `innerReturn`) still elaborate and agree. Either name a shape that needs the pin and test it, or say in a comment that it is defensive.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 531 tasks valid (3 warnings: stale trackers on a branch, T-P4-14 `spec/README.md` append-only overlap); `gen-tsir-goldens --check` → 51 byte-identical; `gen-corpus-lean --check` → 138 byte-identical; `node scripts/check-lean-axioms.mjs TsLean` → clean; `check-registries && check-links && check-ccr` → 248 registered, 248 cited. Full `pnpm check` not run (changes requested, §9 step 5). Load average 48.89 45.29 44.34.
- Findings (to fix before the next review):
  - [ ] F1 (test gap, soundness): add a Node-vs-Lean row to `try-state/input.ts` + `TRY_ROWS` where a carried local is assigned inside a compound statement (`if` branch; ideally also a `switch` case or a bare block) and a fallible call FOLLOWS that statement in the same carrying block, e.g. `let r = 0; try { if (n > 0) { r = 1 }; guard(n - 1) } catch { return r + 10 }; return r` with `n = 1` → 11 and `n = 2` → 1. It must kill M7 (re-tag only after a direct `assign`).
  - [ ] F2 (test gap, soundness): add a refusal test for refusal (1) in its labelled-`for…of` form (a labelled `for…of` lowered to `Loop.run` inside a carrying `try` that assigns a carried local → `TSL-E505: a loop inside the \`try\` statement assigns …`), in `stmt.test.ts` or from the fixture. It must kill M13.
  - [ ] F3 (test gap): add a test for refusal (3), a carrying `try` in a backward function (a hand-built TSIR row next to `backward-mode.test.ts` row 12 is outside touches; a `stmt.test.ts` case with `ctx.backward` set, or a §6.3 touches amendment for `backward-mode.test.ts`). It must kill M14.
  - [ ] F4 (nit): M9: test or document the `(ε := E)` pin on a non-carrying `try` in a carrying block (no shape I tried needs it).
  - [ ] F5 (process, §6 step 5): the open items "ADR-EL-010 (`spec/decisions/010-loop-lowering.md` line 22) still states the blanket `TSL-E505` refusal", "`refusal.ts` E505 title" and "a `Loop.run` loop inside a carrying `try`" are left in the handoff only. File them as a follow-up task (plan commit on `main` under the lock), or say which existing task owns them, so the stale ADR text is tracked.


### 2026-11-30T07:40Z · wf10-impl-T-P2-33 · in-progress → review
- Did (review findings F1 to F5):
  - [x] F1: `try-state/input.ts` gains `afterIf` (a carried local assigned in an `if` branch, `guard(n - 1)` after it in the same block) and `afterSwitch` (assigned in a `switch` case, then in a bare block, then a fallible call); TRY_ROWS `afterIf(1) = 11`, `afterIf(2) = 1`, `afterIf(0) = 0`, `afterSwitch(1) = 156`, `afterSwitch(3) = 78`. M7 (`if (carry === null || stmt.k !== "assign") return []` in `retag`) → killed: `afterIf (JsNum.int 1) = 11` guard fails.
  - [x] F2: `stmt.test.ts` refusal test: a labelled `for…of` whose nested `for…of` assigns the carried `total` and jumps `continue outer`, inside a carrying `try` → `TSL-E505: a loop inside the \`try\` statement assigns \`total\``; control: the same loop without the labelled jump (a Lean `for`) is emitted. M13 (`forOf` branch of `loopWrites` → `visit(s.body)`) → killed (1 failed).
  - [x] F3: new `stmt.test.ts` case "refuses a carrying try in a backward function": a hand-built backward function (`mutates: ["c"]`, built with `test/support/backward-module.ts`, read-only import, no touches change) with a `try` assigning its local `r` → `TSL-E505: the \`try\` statement assigns \`r\`, declared outside it, in a function that writes back to its parameters`; control: the same function forward is emitted. M14 (the `ctx.backward !== null` refusal removed) → killed (1 failed).
  - [x] F4: the pin is needed, not defensive: `innerPlain` (a non-carrying `try` with its own `throw` inside a carrying block, its handler's throw escaping to the outer handler) with rows `innerPlain(7) = 11`, `(1) = 2`, `(3) = 12`, `(6) = 2`; the comment at `typed` in `stmt.ts` now names the shape. M9 (pin dropped) → killed: `Application type mismatch` at the inner `throwJs`, `innerPlain` does not elaborate.
  - [x] F5: filed T-P2-61 "Carried `try` follow-ups" (plan commit 58b1d274 on main under the lock, both trackers regenerated, `--check-trackers` exit 0): ADR-EL-010 "V1 refuses" paragraph and the `refusal.ts` E505 title to state the narrowed refusal, and carrying a `Loop.run` loop inside a carrying `try` (refusal 1, with the reviewer's M13 example as a target row). T-P2-EXIT (which accepts ADR-EL-010) now depends on T-P2-61.
- Acceptance / tests:
  - `pnpm vitest run packages/translate/test/loops.test.ts -t "T-P2-33"` → exit 0, 2 passed (28 Node-vs-Lean rows)
  - `pnpm vitest run packages/translate/test/loops.test.ts packages/translate/test/stmt.test.ts packages/translate/test/backward-mode.test.ts packages/translate/test/switch-default-only.test.ts packages/translate/test/name-capture.test.ts` → 5 files, 88 passed
  - mutants M7, M9, M13, M14 applied one at a time to `stmt.ts` and reverted from a copy (`git diff` of `stmt.ts` after each: only the comment edit) → all killed as above
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 531 tasks valid (3 warnings: both trackers stale on the branch by design, T-P4-14 `spec/README.md` append-only overlap); `gen-tsir-goldens --check` → 51 byte-identical; `gen-corpus-lean --check` → 138 byte-identical; `node scripts/check-lean-axioms.mjs TsLean` → clean; `check-registries && check-links && check-ccr` → 248 registered, 248 cited. No Lean change in this round. Full `pnpm check` not re-run (implementer not required, §7; the diff touches no `scripts/**` or config); the previous full run was green, baseline-only: yes. Load average 40.04 42.90 43.56.
- Scope: changed `stmt.ts` (comment only), `loops.test.ts`, `stmt.test.ts`, `fixtures/try-state/input.ts`: all inside touches; no tracker change on the branch.
- Open: none (follow-ups in T-P2-61).

### 2026-11-30T07:40Z · wf10-rev-T-P2-33 (reviewer, round 2) · review → in-progress (changes requested)
- Read: delta 890a8582..64098ea5 (stmt.ts comment, fixture rows `afterIf`/`afterSwitch`/`innerPlain`, two `stmt.test.ts` cases) against findings F1 to F5; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; every changed file inside touches. F5: T-P2-61 (58b1d274 on main) read: covers the ADR-EL-010 paragraph, the `refusal.ts` title and refusal (1), T-P2-EXIT depends on it; `node scripts/check-plan.mjs --check-trackers` on main → exit 0. F3 read-only import of `test/support/backward-module.ts`: accepted, no touches change. F4: accepted (the pin is needed, M9 now killed).
- Acceptance re-run (branch 64098ea5): `pnpm vitest run packages/translate/test/loops.test.ts packages/translate/test/stmt.test.ts packages/translate/test/backward-mode.test.ts packages/translate/test/switch-default-only.test.ts packages/translate/test/name-capture.test.ts` → 5 files, 88 passed. The T-P2-33 test compares every row against a fresh Node import, so the new `node` values are checked, not trusted.
- Mutations (my own runner, `stmt.ts` restored after each; runner `loops.test.ts` + `stmt.test.ts` + `backward-mode.test.ts`, 63 tests): M7 (re-tag only after a direct `assign`) → killed; M9 (pin dropped) → killed; M13 (labelled `for…of` treated as a Lean `for` in `loopWrites`) → killed; M14 (backward-function refusal dropped) → killed; M16 (`loopWrites` ignores a `loop`) → killed; M19 (`loopWrites` does not visit a `try`) → killed. SURVIVORS:
  - M20 `loopWrites` does not visit an `if`'s `then` branch; M17 does not visit its `else` branch; M18 does not visit `switch` cases: all pass. M20 is a silent wrong translation, reproduced end to end (throwaway fixture function, removed): `let r = 0; try { if (n > 0) { let i = 3; while (i >= 0) { r = r + guard(i); i = i - 1 } } } catch { return r + 100 }; return r` with `n = 1`: Node 106; unmutated it is refused `TSL-E505` (correct); under M20 it is emitted, elaborates, and the `#guard … = 106` fails (Lean does not compute 106). No test covers refusal (1) for a `Loop.run` loop nested in a compound statement of the carrying `try`.
  - M15 (no re-tag after a `switch` statement) → survives: in `afterSwitch` the bare block's `q = r + 1` re-tags the whole state `(r, q)` before `guard`, which masks the switch. `retag` has no per-kind branch, so this is a nit about the row, not a bug in the code.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 531 tasks valid (3 warnings: stale trackers on a branch, T-P4-14 `spec/README.md` append-only overlap); `gen-tsir-goldens --check` → 51 byte-identical; `gen-corpus-lean --check` → 138 byte-identical; `node scripts/check-lean-axioms.mjs TsLean` → clean; `check-registries && check-links && check-ccr` → 248 registered, 248 cited. Full `pnpm check` not run (changes requested, §9 step 5). Load average 33.32 33.55 37.75.
- Findings (to fix before the next review):
  - [ ] F6 (test gap, soundness): add `stmt.test.ts` refusal assertions for refusal (1) with the `Loop.run` loop nested inside a compound statement of the carrying `try`: a `while` that assigns the carried local in an `if`'s `then` branch, in its `else` branch, and in a `switch` case (and/or default) → `TSL-E505: a loop inside the \`try\` statement assigns …`. They must kill M20 (`case "if": visit(s.else)` only), M17 (`visit(s.then)` only) and M18 (no `switch` visit in `loopWrites`).
  - [ ] F7 (nit): make `afterSwitch` test the switch's re-tag on its own (a fallible call right after the `switch`, before the bare block, e.g. `guard(n - 1)` between them, or a separate row), so M15 (no re-tag after a `switch`) is killed.

### 2026-11-30T08:30Z · wf10-impl-T-P2-33 · in-progress → review
- Did (review round 2 findings F6, F7):
  - [x] F6: `stmt.test.ts` ("refuses what a carried try cannot carry"): the `while` that assigns the carried `total` nested alone in one arm of a compound statement of the carrying `try`: an `if`'s `then` branch, its `else` branch, a `switch` case, the `switch` default; each → `TSL-E505: a loop inside the \`try\` statement assigns \`total\``. Control per arm: the same compound with the loop replaced by the direct assignment is emitted (carried). Mutants applied one at a time to `stmt.ts` (restored from a copy after each; `git diff -- stmt.ts` empty afterwards), runner `stmt.test.ts`: M20 (`case "if": visit(s.else)` only) → killed ("then: expected 'emitted'"); M17 (`visit(s.then)` only) → killed ("else: …"); M18 (no `switch` visit) → killed ("case: …"); also M18a (cases not visited) → killed, M18b (default not visited) → killed.
  - [x] F7: new fixture function `afterSwitchOnly` in `try-state/input.ts` (a `switch` assigning `r`, the fallible `guard(n - 1)` directly after it, no bare block) with TRY_ROWS `afterSwitchOnly(1) = 105`, `afterSwitchOnly(3) = 7` (Node values checked by the test against a fresh import). `afterSwitch` kept unchanged. M15 (`retag` returns `[]` for a `switch` statement) → killed: the `afterSwitchOnly (JsNum.int 1)` guard fails.
- Tests:
  - `pnpm vitest run packages/translate/test/stmt.test.ts` → 20 passed
  - `pnpm vitest run packages/translate/test/loops.test.ts -t "T-P2-33"` → exit 0, 2 passed (30 Node-vs-Lean rows)
  - `pnpm vitest run packages/translate/test/loops.test.ts packages/translate/test/stmt.test.ts packages/translate/test/backward-mode.test.ts packages/translate/test/switch-default-only.test.ts packages/translate/test/name-capture.test.ts` → 5 files, 88 passed
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 531 tasks valid (3 warnings: both trackers stale on the branch by design, T-P4-14 `spec/README.md` append-only overlap); `gen-tsir-goldens --check` → 51 byte-identical; `gen-corpus-lean --check` → 138 byte-identical; `node scripts/check-lean-axioms.mjs TsLean` → clean; `check-registries && check-links && check-ccr` → 248 registered, 248 cited. No Lean or `src/` change in this round. Full `pnpm check` not re-run (implementer not required, §7: test-only diff, no `scripts/**` or config); the earlier full run was green, baseline-only: yes. Load average 35.03 33.85 36.83.
- Scope: changed `stmt.test.ts`, `loops.test.ts`, `fixtures/try-state/input.ts` (plus this task file): all inside touches; no tracker change on the branch.
- Open: none (follow-ups in T-P2-61).

### 2026-11-30T08:00Z · wf10-rev-T-P2-33 (reviewer, round 3) · review → in-progress (changes requested)
- Read: delta 2101ba7c..634383c7 (`stmt.test.ts` +17, `loops.test.ts` +3 rows, fixture `afterSwitchOnly`; `stmt.ts` unchanged) against F6, F7; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty; every changed file inside touches. The F6 control (`JSON.stringify` replacement of the loop by the assignment) is effective: if the replacement missed, the control would assert `emitted` on a refused statement and fail.
- Acceptance re-run (branch 634383c7, clean tree): `pnpm vitest run packages/translate/test/loops.test.ts packages/translate/test/stmt.test.ts packages/translate/test/backward-mode.test.ts packages/translate/test/switch-default-only.test.ts packages/translate/test/name-capture.test.ts` → 5 files, 88 passed (includes the T-P2-33 Node-vs-Lean rows, Node values recomputed by the test).
- Mutations (my own runner, `stmt.ts` restored from a copy after each, `git status` clean afterwards; runner `stmt.test.ts` + `loops.test.ts`, 31 tests, plus `backward-mode.test.ts` for M23): M20 (`if`: `visit(s.else)` only) → killed ("then"); M17 (`visit(s.then)` only) → killed ("else"); M18a (switch cases not visited) → killed ("case"); M18b (switch default not visited) → killed ("default"); M15 (`retag` returns `[]` after a `switch`) → killed (T-P2-33 Lean probe fails). F6 and F7 are fixed. SURVIVORS, same class as F6 (a `loopWrites` branch with no test, so refusal (1) can silently disappear):
  - M21 (`loopWrites`, unlabelled `forOf` branch: `} else visit(s.body)` dropped) → 31/31 pass. End to end (throwaway fixture function + row, removed afterwards): `let r = 0; try { for (const x of xs) { let i = x; while (i >= 0) { r = r + guard(i); i = i - 1 } } } catch { return r + 100 }; return r`, `xs = [2]`: Node 103; unmutated → `TSL-E505: … a loop inside the \`try\` statement assigns \`r\`` (correct); under M21 it is emitted, elaborates, and its `#guard … = 103` fails (`error: Expression … did not evaluate`): a silent wrong translation.
  - M22 (`loopWrites`, `try` branch: `visit(s.handler)` dropped; this also drops the carrying `try`'s own handler, since `loopWrites` is called on `[stmt]`) → 31/31 pass. End to end: `let r = 0; try { try { guard(n) } catch { let i = 3; while (i >= 0) { r = r + guard(i); i = i - 1 } } } catch { return r + 100 }; return r`, `n = 0`: Node 106; unmutated → refused `TSL-E505` (correct); under M22 emitted, elaborates, `#guard … = 106` fails: silent wrong translation.
  - M23 (`loopWrites`, `try` branch: `visit(s.finalizer)` dropped) → 63/63 pass (`stmt.test.ts`, `loops.test.ts`, `backward-mode.test.ts`). Not run end to end; same shape (a `while` writing a carried local in a `finally` of the carrying `try`).
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 531 tasks valid (3 warnings: both trackers stale on the branch by design, T-P4-14 `spec/README.md` append-only overlap); `gen-tsir-goldens --check` → 51 byte-identical; `gen-corpus-lean --check` → 138 byte-identical; `node scripts/check-lean-axioms.mjs TsLean` → clean; `check-registries && check-links && check-ccr` → 248 registered, 248 cited. Full `pnpm check` not run (changes requested, §9 step 5). Load average 30.43 34.13 36.18.
- Findings (to fix before the next review). To end the per-branch rounds, cover every remaining `loopWrites` branch in one pass: the `nested` table in "refuses what a carried try cannot carry" can take these arms with the same loop-vs-direct-assignment control.
  - [ ] F8 (test gap, soundness): refusal (1) for a `while` writing the carried local inside an unlabelled `for…of` (a Lean `for`) in the carrying `try` → `TSL-E505: a loop inside the \`try\` statement assigns …`; control: the `for…of` with the direct assignment is emitted. Must kill M21.
  - [ ] F9 (test gap, soundness): refusal (1) for the `while` in the handler of the carrying `try`, and in the handler of a `try` nested in its body. Must kill M22 (in both positions: the carrying `try`'s own handler and a nested one).
  - [ ] F10 (test gap, soundness): refusal (1) for the `while` in the `finally` of the carrying `try` (and/or of a nested `try`). Must kill M23.


### 2026-11-30T09:55Z · wf10-impl-T-P2-33 (continued by wf13-impl-T-P2-33, same claim) · in-progress → review
- Did (review round 3 findings F8 to F10; test-only, no `src/` change: unmutated `loopWrites` already refuses every shape, the findings are missing tests):
  - [x] F8: the `nested` table in `stmt.test.ts` ("refuses what a carried try cannot carry") gains arm `forOf`: the `while` that assigns the carried `total` inside an unlabelled `for…of` (a Lean `for`) in the carrying `try` → `TSL-E505: a loop inside the \`try\` statement assigns \`total\``; control: the same `for…of` with the direct assignment → emitted.
  - [x] F9: arm `nested try handler` (the `while` in the handler of a `try` nested in the carrying body) and a new table `own` with arm `own handler` (the carrying `try`'s body writes `total` directly, the `while` is its own handler) → `TSL-E505`; each with the direct-assignment control → emitted.
  - [x] F10: arm `nested try finally` and `own` arms `own finally` (with a handler) and `own finally, no handler` (try/finally) → `TSL-E505`; each with its control → emitted.
  - The refusal assertions in both loops now use `expect.soft`, so a mutant reports every arm it breaks, not only the first.
- Mutants (script applies each to `stmt.ts` from a copy, runs `stmt.test.ts`, restores; `git diff -- packages/translate/src/stmt.ts` empty afterwards):
  - M21 (`forOf`: `} else visit(s.body)` → `}`) → killed: 1 failed, arm `forOf`.
  - M22 (`try`: `visit(s.handler)` dropped) → killed: 1 failed, arms `nested try handler` AND `own handler` (both positions).
  - M23 (`try`: `visit(s.finalizer)` dropped) → killed: 1 failed, arms `nested try finally`, `own finally`, `own finally, no handler`.
  - Every `loopWrites` branch now has a killing arm (`if` then/else, `switch` case/default, `try` body/handler/finalizer, labelled and unlabelled `forOf`, `loop`).
- Tests:
  - `pnpm vitest run packages/translate/test/stmt.test.ts` → 20 passed
  - `pnpm vitest run packages/translate/test/loops.test.ts packages/translate/test/stmt.test.ts packages/translate/test/backward-mode.test.ts packages/translate/test/switch-default-only.test.ts packages/translate/test/name-capture.test.ts` → 5 files, 88 passed (includes the T-P2-33 Node-vs-Lean rows)
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → exit 0, 531 tasks valid (3 warnings: both trackers stale on the branch by design, T-P4-14 `spec/README.md` append-only overlap); `gen-tsir-goldens --check` → 51 byte-identical; `gen-corpus-lean --check` → 138 byte-identical; `node scripts/check-lean-axioms.mjs TsLean` → clean; `check-registries && check-links && check-ccr` → 248 registered, 248 cited. Full `pnpm check` not re-run (implementer not required, §7: test-only diff, no `scripts/**` or config); the earlier full run was green, baseline-only: yes. Load average 8.06 8.73 11.93.
- Scope: changed `packages/translate/test/stmt.test.ts` (plus this task file): inside touches; no tracker change on the branch.
- Open: none (follow-ups in T-P2-61).
