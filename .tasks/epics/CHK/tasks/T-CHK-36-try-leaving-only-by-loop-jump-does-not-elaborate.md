---
id: T-CHK-36
title: "A `try` that leaves only by `break`/`continue` of a loop is emitted as Lean that does not elaborate (`Loop.Ctl` metavariable)"
phase: CHK
lane: translate
status: review
owner: impl-chk36
claimed_at: 2026-10-10T10:46Z
size: S
priority: normal
depends_on: [T-CHK-34]
human_gate: null
touches:
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/switch-default-only.test.ts"
  - "packages/front/test/fixtures/switch-clause-exits/sweep-generator.ts"
  - "lean/TsLean/Examples/EmittedLoops.lean"
  - "packages/translate/test/stmt.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-05]
findings: [C09.36]
fulfils: []
relates: [T-CHK-34]
---

# T-CHK-36 — A `try` that leaves only by a loop jump elaborates

> **Filed 2026-10-08 under PROTOCOL §6.5** (`[claude-chk34-implementer]`), found by the Lean sweep of T-CHK-34 (62 of 407 translated clauses did not elaborate). **Checked first:** `rg "metavariables|Loop.Ctl" .tasks .plan` finds no task. `depends_on` T-CHK-34 orders the edits of `switch-default-only.test.ts` and of the sweep generator (V8); the fix itself is in `packages/translate/src/stmt.ts`, which no open task lists.

## Goal
A `try` statement whose block and handler cannot complete normally and cannot `return`, but jump out with `break`/`continue` of an enclosing loop, is emitted as Lean that elaborates (the control signal's type is fixed), or is refused by name. Today the emitted Lean fails with `Invalid match expression: This pattern contains metavariables: Loop.Ctl.brk 1`: the program is not accepted by the Lean compiler (a loud failure of the proof pipeline, not a wrong value).

## Why
**Completeness (translation that does not compile).** `emitTry` (`packages/translate/src/stmt.ts`) closes a block that completes normally with `pure (TsLean.Loop.Ctl.normal : TsLean.Loop.Ctl <retType>)`, which is the only place the result type of the `try` term is written. When the block and the handler both leave (only by a loop jump), no closing term is emitted, `let try_N ← TsLean.tryCatch …` has the type `JsResult ε (Loop.Ctl ?ρ)`, and the following `match try_N with | .brk 1 => …` has a metavariable in its pattern. Reproduced 2026-10-08 on main at 42ee5c9f, no `switch` involved:

| source (inside a function, after `export const guard = (i: number): number => { if (i === 0) throw … ; return i }`) | Lean |
|---|---|
| `while (true) { try { guard(y); break } finally { guard(1) } }` | `error: Invalid match expression: This pattern contains metavariables: Loop.Ctl.brk 1` |
| `while (true) { try { guard(y); break } finally { throw {_tag:"Zero"} as Zero } }` | same |
| `for (let i = 0; i < n; i += 1) { try { guard(i); break } finally { guard(1) } }` | same |
| `for (…) { switch (x) { case 1: try { boom(s); continue } catch { continue outerLoop } … } }` | same |

A `try` that can also complete normally or `return` (`tryInLoop` of `packages/translate/test/fixtures/loops/input.ts`) elaborates: the closing term or the `return` fixes the type. 62 clauses of the T-CHK-34 sweep hit it (`hasTryLeavingOnlyByLoopJump` in `packages/front/test/fixtures/switch-clause-exits/sweep-generator.ts` selects them; the Lean probe leaves them out and a test pins that one of them fails to elaborate).

## Findings addressed
- C09.36: closed.

## Decision
- D-05 (a shape the model cannot represent is refused with a located code; one it can is emitted so that it elaborates). Decide in step 1 whether the type is ascribed at the `let` (`let try_N : TsLean.Loop.Ctl <retType> ← …`) or the shape is refused by name, and say why.

## Read first
- `packages/translate/src/stmt.ts` `emitTry` (`closed`, `withCtl`, `end`, `dispatch`) and `newFrame`'s escapes.
- `packages/translate/test/switch-default-only.test.ts`, the T-CHK-34 section: the sweep's Lean probe and the test that pins the gap.

## Deliverables
- The fix in `emitTry`: the `try` term's result type is written whenever the frame has escapes (`withCtl`), also when no block completes normally.
- The sweep exclusion removed: `hasTryLeavingOnlyByLoopJump` and the probe's filter deleted from the generator and the test, the "gap is real" test turned into an agreement test (the 62 clauses join the Node-vs-Lean rows).
- Four hand rows above as Node-vs-Lean rows in `switch-default-only.test.ts`.

## Acceptance criteria
- [x] The four rows elaborate and agree with Node in the real Lean compiler (or are refused by name, if step 1 decides so).
- [x] The sweep's Lean probe covers every translated clause with no exclusion; the "gap is real" test is gone.
- [x] Mutation: drop the type ascription, ascribe a wrong return type: each fails a named test; report killed/survivors.
- [x] Corpus, goldens and census unchanged, or each change justified (R3); generators `--check` exit 0; `node scripts/check-plan.mjs` exits 0.

## Out of scope
- `TSL-E504`/`TSL-E505`/`TSL-E506` (a jump out of a `finally`, an assignment inside a `try`, a `break` out of a `try` in a switch case): honest refusals, not part of this finding.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-10T13:50Z · impl-chk36 · in-progress -> review
- Decision (step 1): ascribe, do not refuse. `emitTry` writes `let try_N : TsLean.Loop.Ctl <retType> <- ...` whenever the frame has escapes; the closing `pure (Ctl.normal : ...)` stays. Every shape the finding lists is representable, so D-05 asks for emission that elaborates.
- Did: `packages/translate/src/stmt.ts` (the ascription); `switch-default-only.test.ts` (sweep Lean probe has no exclusion: all translated clauses, >= 300; the "gap is real" test deleted; new test of 13 hand shapes x 16 inputs: while/for/do-while/for-of, finally that calls or throws, catch break/continue, labelled break/continue outer, nested try, try in a switch inside a loop, all Node-vs-real-Lean `#guard`s, none refused); `sweep-generator.ts` (`hasTryLeavingOnlyByLoopJump` deleted); `stmt.test.ts` (pinned binding text); `lean/TsLean/Examples/EmittedLoops.lean` regenerated (3 `let try_N` lines gain the ascription; added to touches per 6.3; `lake build TsLean.Examples.EmittedLoopProofs` ok).
- Control: with the ascription dropped (M1) the sweep test and the hand-shape test fail with `This pattern contains metavariables`.
- Acceptance:
  - `pnpm vitest run packages/translate/test/switch-default-only.test.ts` -> 17 passed (sweep covers every translated clause, new test passes)
  - mutations on stmt.ts (13, run against switch-default-only + stmt + loops tests): M1 drop ascription, M2 ascribe Unit, M3 ascribe JsNum-wrong type, M4 ascribe only without finalizer, M5 withCtl needs >1 escape, M6 closing term always `pure ()`, M7 close blocks that cannot complete, M8 never close, M9 closing term typed Unit, M10 handler closed by body's completion, M11 drop the term tail, M12 ascribe `Loop.Step`, M13 finalizer frame = try frame: 13 killed, 0 survivors (M1 killed by the sweep and hand-shape tests; M3, M7, M10 also by unit tests)
  - `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs` -> ok; five `scripts/gen-*.mjs --check` -> exit 0 after regenerating gen-loop-examples (EmittedLoops.lean); corpus, TSIR goldens, digest unchanged (no D-11 regeneration needed)
  - `pnpm check` on the branch -> exit 0, ratchet 9113 tests, 0 unexpected, exactly 3 KNOWN-FAILURE evaluate-decision lines. A first full run failed on stmt.test.ts pinning the old `let try_N <-` text; fixed in this branch and the full gate re-run clean.
- Open: none new. baseline-only: yes.
