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

