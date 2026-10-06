---
id: T-OUT-03
title: "Backward functions as a mode of the main emitter; the dormant backward.ts is deleted"
phase: OUT
lane: translate
status: in-progress
owner: impl-T-OUT-03
claimed_at: 2026-10-06T09:45:00Z
size: L
priority: normal
depends_on: [T-OUT-01, T-BLT-08, T-P2-55]
human_gate: null
touches:
  - "packages/translate/src/backward.ts"
  - "packages/translate/src/translation.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/src/backward-mode.ts"
  - "packages/translate/src/loops.ts"
  - "packages/translate/src/scope.ts"
  - "packages/translate/src/refusal.ts"
  - "packages/translate/test/convert.test.ts"
  - "packages/translate/test/funs.test.ts"
  - "vitest.config.ts"
  - "scripts/check-lean-seam.mjs"
  - "packages/translate/test/backward.test.ts"
  - "packages/translate/test/backward-mode.test.ts"
  - "packages/translate/test/fixtures/backward/**"
  - "lean/TsLean/Backward.lean"
  - "lean/TsLean/Tests/Backward.lean"
  - "lean/TsLean.lean"
  - "lean/TsLean/Tests.lean"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: []
adrs: [ADR-EL-012, ADR-EL-007]
evidence: []
ccr: CCR-EL-216
decision: [D-05, D-10]
findings: [C05.6]
fulfils: []
relates: [T-P3-05, T-P2-51]
---

# T-OUT-03 — Backward functions as a mode of the main emitter; the dormant backward.ts is deleted

## Goal
The capability that `.plan` task T-P3-05 delivered (ADR-EL-012, spec 007 §4 R-UniqueParam and §8 R-ThrowPath) is rebuilt as a **mode of the main emitter**, over `DeclarationScope`, `LeanNames`, the program index and outcomes:
- a uniquely owned mutated parameter is returned together with the result;
- the caller rebinds it;
- the parameter's post-state travels on the **throw channel** too.

It is tested through `translate()` on synthetic TSIR that carries the ownership facts, with Node-vs-Lean probes in the real Lean compiler. `packages/translate/src/backward.ts` and its third naming scheme are deleted in the same change: unmangled `def ${fn.name}`, non-injective `Thrown_…` names, and its own expression renderer. TSL-E501 narrows to what the mode still refuses.

## Why
- **C05.6.** `backward.ts` (190 lines) is a dormant second emitter with no production caller; only `backward.test.ts` imports it. Its naming bypasses `LeanNames`: `def ${fn.name}`, `paramName`, `Thrown_${fn.name…}` (T-P2-51). It renders expressions itself (literals as `(.int n)`, a private `FORWARD_NUM_OPS`), shares nothing with `emitExpr`, and covers only whole-parameter rebinding.
- **Spec 007 §2 does not match the v0 fixture.** Per §2, `mutatesParams` lists a parameter only when a place *below* it is written, so a whole-parameter rebinding is not a mutation at all. The v0 subset therefore does not even match the facts the front end produces.
- **Deleting the file alone would be a scope reduction** (D-10 §9). It would silently undo the capability T-P3-05 delivered, which ADR-EL-012 names. Replace, don't layer: the rebuild and the deletion land together.
- **The v0 fixture never covered the throw path.** Spec 007 §8 R-ThrowPath requires that "the translated backward function carries the mutated value on BOTH completion channels", because JavaScript preserves partial mutation.

## Findings addressed
- **C05.6** — fully. `backward.ts` is deleted, and backward functions are spelled by `LeanNames` and emitted by `emitExpr`/`emitStmts` under `DeclarationScope`. No third naming scheme or second renderer remains.

## Decision
- **D-10 §9** (supersedes D-05 Decision 7 and NAME-2):
  - T-OUT-03 rebuilds backward functions as a mode of the main emitter and deletes `backward.ts` in the same task.
  - The acceptance is `backward.test.ts`'s semantics — the result/updated-parameter tuple, caller rebinding, post-state on the throw path — tested through `translate()` on synthetic TSIR that carries the ownership facts.
  - The task does not depend on the front end admitting mutated parameters (T-P3-10, T-P0-48, T-P2-31).
  - No `.plan` task is filed. T-P2-51's `backward.ts` half becomes moot.
- **D-05 Decision 7**: the ADR is unchanged; only its v0 implementation changes, so there is no human gate.
- **D-10 §6**: this task comes last in the translator column before T-PIPE-06, after T-BLT-08.

## Read first
- `spec/decisions/012-tier1-ownership.md` (ADR-EL-012): backward functions under proven uniqueness, and the post-state on the throw path "is part of the backward function".
- `spec/components/007-ownership-tier1.md`:
  - §2: `ownedLocals`, `borrowedLocals`, `escapingLocals`; parameters satisfying §4 are in `ownedLocals`; `mutatesParams` lists a parameter only when a place below it is written.
  - §4 R-UniqueParam.
  - §8 R-ThrowPath and the TSL-E307 row.
- `.plan/phases/P3-ownership/tasks/T-P3-05-backward-functions.md`: its acceptance includes "a translated example builds in Lean, with a small proof that the caller sees the update".
- `packages/translate/src/backward.ts` and `packages/translate/test/backward.test.ts`: the semantics to preserve.
- `lean/TsLean/Result.lean`: `JsFault`, `JsResult`, `throwJs`, `tryCatch`, `run`, the `run_*` simp lemmas.
- The emitter as T-OUT-01 … T-BLT-08 left it:
  - `funs.ts` `emitFunction` (the TSL-E501 guard);
  - `stmt.ts` (frames, `return`/`throw`, `assign`/`assignPlace`/`placeText`, TSL-E505, `let mut`, the header comment on frames and loops);
  - `expr.ts` (`call` case, `emitArgs`, the conversion point from T-FLOW-05);
  - `translation.ts` (outcomes, oracle input);
  - `oracle.ts` (refused entries).
- `packages/drt/src/run.ts` around l.600-611 and l.970-985: the DRT harness does not run a declaration that declares a mutated parameter, because the oracle protocol has no post-state.
- The TSL-E501 row of `spec/components/008-tsl-diagnostics.md`.

## Deliverables
- **Mode selection** (`funs.ts`). A function with non-empty `effects.mutatesParams` is emitted in **backward mode** when every mutated parameter is in `ownership.ownedLocals` and in no `escapingLocals` entry. Otherwise it stays TSL-E501, with a detail that names the parameter and the reason: not proven uniquely owned at every call site (spec 007 §4), or escaping (§3).
- **Callee emission** (`funs.ts`/`stmt.ts`), in `DeclarationScope` backward mode:
  - **Signature.** `def <lean.site(id)> <binder> (params…) : TsLean.JsResult (E × P) (R × P) :=`.
    - `P` is the tuple of the mutated parameters' declared Lean types, in parameter order (a single parameter is its own type).
    - `E` is the error type the forward rule gives (generic `ε` when the function never throws, `TsLean.TslValue`, or the declared record/union).
    - `R` is today's result type.
  - **Mutable parameters.** Each mutated parameter is rebound `let mut p := p` at entry.
  - **Returns.** `return v` becomes `return (v, (p₁, …, pₖ))`, and falling off the end of a void body becomes `pure ((), (p₁, …))`.
  - **Throws.** `throw v` becomes `throwJs (v′, (p₁, …))`, where `v′` is the thrown term the forward emitter would produce.
  - **Calls to throwing forward callees** become `TsLean.Backward.lift (call) (p₁, …)`, so their throw carries the post-state at the call.
  - **Loops and `try`.** In loop lambdas and `try` frames the rules apply to the frame-local rebinding of each parameter. A `try` inside a backward function binds the caught value's `E` component. Its post-state component is the entry value, because TSL-E505 still refuses parameter writes inside the `try`.
- **Caller emission** (`expr.ts`/`stmt.ts`). A call to a backward-mode callee:
  - becomes `let out ← TsLean.Backward.settle (f args…)` followed by a match;
  - on `.ok (r, post)`, each argument at a mutated position whose expression is a place (a local, a parameter, or a field chain of one) is written back from `post`, and evaluation continues with `r`;
  - on `.error (e, post)`, the same write-back happens, then `throwJs e`. In a backward-mode caller it is `throwJs (e, callerPost)`, so the caller's own post-state travels too.
  - An argument that is not a place (a fresh allocation or a literal) is not written back; nobody can observe its update.
  - A local that a backward call writes back is emitted `let mut`, even when its TSIR `let` is `mutable: false`.
  - A write-back that is an assignment to an enclosing local inside a `try` is TSL-E505, as for every other assignment.
  - An index place is TSL-E500, as today.
- **Lean library.**
  - `lean/TsLean/Backward.lean` (new): `TsLean.Backward.settle`, `TsLean.Backward.lift`, and `@[simp]` `run_*` lemmas for each on the `ok`/`thrown`/`model`/divergence cases. No `axiom`/`sorry`/`native_decide`.
  - Import lines appended to `lean/TsLean.lean` and `lean/TsLean/Tests.lean` (append-only blocks).
  - `lean/TsLean/Tests/Backward.lean` (new): `#guard`s on each lemma case.
- **Outcomes and oracle** (`translation.ts`, `oracle.ts`):
  - An emitted backward-mode declaration's outcome carries `backward: { mutated: [param ids] }`.
  - Its oracle entry is a refused entry with the reason `backward function: the tsl-oracle protocol answers no post-state (EL-COMP-009 §7.2, ADR-EL-014)`. This matches the DRT harness's existing rule for declared mutated parameters, and the Oracle Lean file never calls a function whose result type the oracle's result codec does not match.
- **Deleted:** `packages/translate/src/backward.ts` and `packages/translate/test/backward.test.ts`. Their semantics move to `backward-mode.test.ts`.
- **Spec 008** (append-only file): the TSL-E501 row narrows to "a mutated parameter that is not proven uniquely owned (spec 007 §4) or that escapes (§3)". The fix column no longer says "carried once backward functions land". Add a Change History entry citing a CCR reserved at claim.
- **Fixtures:** `packages/translate/test/fixtures/backward/` holds the TS sources the Node side of the probes runs, one function per probe row. `packages/translate/test/fixtures/` is not `fixtures/`, so it needs no provenance row in `fixtures/README.md`; if the repo's fixture check says otherwise, follow it.

## Interface
```ts
// DeclarationOutcome (translation.ts) — one optional field added to the emitted variant
readonly backward?: { readonly mutated: readonly string[] }   // param ids, in parameter order
```
```lean
-- lean/TsLean/Backward.lean
namespace TsLean.Backward
/-- Settle a backward call inside a caller: normal completion and a JavaScript throw both become
values carrying the callee's post-state; a model fault and divergence propagate unchanged. -/
def settle (m : JsResult (ε × P) (α × P)) : JsResult ε' (Except (ε × P) (α × P))
/-- Run a forward computation inside a backward function: its JavaScript throw carries `post`. -/
def lift (m : JsResult ε α) (post : P) : JsResult (ε × P) α
@[simp] theorem run_settle_ok … @[simp] theorem run_settle_thrown … @[simp] theorem run_settle_model …
@[simp] theorem run_lift_ok … @[simp] theorem run_lift_thrown … @[simp] theorem run_lift_model …
end TsLean.Backward
```
Contract (ADR-EL-012, spec 007 §4/§8):
- For every call `f(a)` of a backward-mode `f` whose mutated argument `a` is a place, the caller's `a` after the call equals the parameter's final value in `f`, both when `f` returns normally and when it throws.
- The result is `f`'s return value.
- Model faults and divergence are not caught and carry no post-state.

## Instructions
1. **Baseline.**
   - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` (no corpus function has `mutatesParams`, so the corpus must stay byte-identical throughout).
   - `pnpm vitest run packages/translate/test/backward.test.ts`: record its five cases.
   - `rg -n "backward" packages/translate/src packages/translate/test packages/drt/src`.
2. **Lean first.**
   - Write `Backward.lean` and its tests.
   - Run `~/.elan/bin/lake build TsLean TsLean.Tests`, or check steps 50/51 through the toolchain module.
   - Run `node scripts/check-lean-axioms.mjs TsLean` → clean.
3. **Mode selection and callee emission.**
   - Add the backward mode to `DeclarationScope` (a `backward: { mutated: readonly LocalId[]; postTerm: () => string } | null` field or equivalent; required, `null` in forward mode).
   - Route `return`/`throw`/throwing-call binding through it in `stmt.ts`/`expr.ts`.
   - Every name comes from `scope.names`/`scope.lean`. Nothing is spelled by hand.
4. **Caller emission.**
   - Detect backward callees through `scope.program.declaration(callee)` and the same mode predicate as step 3 (one shared function, never recomputed differently).
   - Emit `settle` plus the match and the write-back through `assignPlace`.
   - Make the `let mut` decision account for write-back.
5. **Outcomes and oracle:** add `backward` to outcomes, and route the oracle refusal through the renderer's refused-entry path.
6. **Probe suite** `packages/translate/test/backward-mode.test.ts`. Build synthetic TSIR modules with explicit `effects.mutatesParams` and `ownership` facts, with the same functions as TS sources in `fixtures/backward/`. Translate them with `translate()`, check the Lean with the lean-probe harness (`test/support/lean-probe.ts`), and compare Node's observable results with Lean `#guard`s:

   | # | Probe (TS) | Observed | Node |
   |---|---|---|---|
   | 1 | `bump(c: Counter) { c.n = c.n + 1; return c.n }`; `useBump() { const c = { n: 41 }; const r = bump(c); return c.n + r }` | `useBump()` | `84` |
   | 2 | nested field: `setInner(o: Outer) { o.inner.v = 7 }`; caller reads `o.inner.v` | caller result | `7` |
   | 3 | two mutated parameters, result ignored | both post-states | both updated |
   | 4 | argument is a fresh allocation `bump({ n: 1 })` | result | `2` (no write-back emitted) |
   | 5 | throw after mutation: `bumpThenThrow(c) { c.n = c.n + 1; throw "x" }`; backward caller `outer(c) { bumpThenThrow(c) }`; observe `outer` on `{ n: 0 }` | the thrown value and `c.n` | `"x"`, `1` — Lean `run (outer c0) = some (.error (.thrown ("x"-encoding, {n := 1})))` |
   | 6 | throw from a forward callee inside a backward function after a mutation (`lift`) | post-state on the throw channel | the mutated value |
   | 7 | a mutation inside a loop, then a throw from the loop body | post-state | the value at the throw |
   | 8 | a backward callee calling another backward callee with its own parameter | caller-visible post-state | chained update |
   | 9 | mutated parameter not in `ownedLocals` | outcome | TSL-E501 (new detail) |
   | 10 | mutated parameter in `escapingLocals` | outcome | TSL-E501 |
   | 11 | index write `xs[i] = v` into a mutated array parameter | outcome | TSL-E500 (unchanged) |
   | 12 | the write-back target declared outside an enclosing `try` | outcome | TSL-E505 |

   - For rows 1–8, the Lean `#guard` must equal the Node result through the tsl-value encoding the probes use elsewhere (`oracle.test.ts`/lean-probe conventions).
   - Add one Lean `example … := by simp [TsLean.Backward.run_settle_ok, …]` (or `rfl`/`decide`) proving that the caller sees the update in row 1. This is T-P3-05's "small proof that the caller sees the update".
   - Assert the outcome field `backward.mutated` and the oracle refusal text for a backward declaration.
7. **Delete `backward.ts` and `backward.test.ts`.** Confirm `rg -n "emitBackwardFunction|emitBackwardCall|Thrown_" packages` → no match.
8. **Spec 008 TSL-E501 row:** reserve the CCR, then run `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs`.
9. **Record in the handoff:**
   - T-P2-51's `backward.ts` half is moot (paste the task id, for the `.plan` owner);
   - that DRT cannot yet compare backward functions: **T-RUN-06** (finding C06.7) owns the post-state channel (see Out of scope);
   - the full probe table with Node and Lean results.

## Tests replaced (deleted / moved)
- **New at the interface:**
  - `packages/translate/test/backward-mode.test.ts`, through `translate()`: the 12-row probe matrix, the Node-vs-Lean `#guard`s, the proof that the caller sees the update, and the outcome and oracle assertions.
  - `lean/TsLean/Tests/Backward.lean`: `settle`/`lift` lemma `#guard`s.
- **Deleted (waste once the interface tests exist):**
  - `packages/translate/test/backward.test.ts`. Its five cases map onto the new rows:
    - "returns the result paired with the updated parameter" → row 1;
    - "names numbered locals by the forward rule" → covered by `LeanNames` in every row (locals `l:x#2` are `«x#2»`);
    - "emits the caller's rebinding" → rows 1 and 4;
    - "throws on shapes outside the v0 subset" → rows 9–12, now registered refusals, not exceptions;
    - "builds in Lean, and the caller sees the update" → row 1 plus the proof.
- **Kept unchanged (regression guards):**
  - the corpus (`gen-corpus-lean.mjs --check` byte-identical), `translation.test.ts`, `name-capture.test.ts`, `shadowing.test.ts`;
  - the DRT gate: check step 80, `pr` profile, 0 divergences. No corpus declaration changes mode.

## Acceptance criteria
- [ ] Corpus unchanged: `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0.
- [ ] Lean library builds clean: `~/.elan/bin/lake build TsLean` (or the toolchain module's discovered `lake`) → exit 0; `node scripts/check-lean-axioms.mjs TsLean` → exit 0.
- [ ] Probe matrix: `pnpm vitest run packages/translate/test/backward-mode.test.ts` → pass. Rows 1–8 agree with Node in the real Lean compiler, and rows 9–12 give the stated refusal codes.
- [ ] Throw-path post-state proven: the row-5 `#guard` shows the thrown value paired with `{ n := 1 }` (test name `-t "post-state on the throw path"`).
- [ ] The file is gone: `test ! -e packages/translate/src/backward.ts && test ! -e packages/translate/test/backward.test.ts` → exit 0.
- [ ] Nothing refers to it: `rg -n "backward\.ts|emitBackwardFunction|emitBackwardCall|Thrown_" packages scripts` → no match.
- [ ] All names from `LeanNames`: `rg -n "def \\$\{fn\.name\}|paramName\(" packages/translate/src` → no match.
- [ ] Suites: `pnpm vitest run packages/translate/test` → pass.
- [ ] DRT unaffected: check step 80 (`scripts/check-steps/80-drt-pr.mjs`, profile `pr`) → 0 divergences.
- [ ] Spec gates: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0.
- [ ] `pnpm check` exits 0.
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`).

## Pitfalls
- **A whole-parameter reassignment is not a mutation** (spec 007 §2; spec 005 CCR-EL-152). `p = e` rebinds the callee's own name. The v0 fixture (`n := n + 1` with `mutatesParams: ["l:n"]`) described TSIR the front end never produces. The probes use field writes, which is what `mutatesParams` means.
- **The throw channel changes type.** Inside a backward function every thrown term is `E × P`:
  - `throw`, throwing forward calls (`lift`) and backward calls (`settle` then a rethrow with the caller's post-state) must all agree;
  - a missed throw site is a Lean type error, which is loud but must be caught by the probes, not by the corpus;
  - `tryCatch` handlers inside a backward function destructure the pair.
- **Model faults are not JavaScript exceptions.** `settle` and `lift` pass `.model` and divergence (`none`) through unchanged, with no post-state (ADR-EL-007). The `model` lemma cases pin this.
- **Write-back makes a `const` local mutable in Lean.** The front end's `mutable: false` describes JavaScript binding reassignment, not object mutation. Emit `let mut` for any local a backward call writes back, or Lean rejects the reassignment.
- **One mode predicate.** Callee emission and caller emission must call the same function. Otherwise a caller could settle a callee emitted forward, a type error, or pass a forward-emitted callee's stale argument, which is silent.
- **The oracle must not call a backward function** through a forward entry: its result codec would not match `R × P`. Route it to a refused entry with the stated reason.
- **DRT does not compare post-state today.** No corpus declaration is backward, so the `pr` gate is unaffected. Do not change `packages/drt/src/run.ts`: its stale comment "the translator refuses it today, TSL-E501" (l.699, l.980) is rewritten by T-RUN-06 (see Out of scope).

## Out of scope
- **The front end admitting mutated parameters** (narrowing TSL-E300/E301/E307/E313/E314): `.plan` T-P3-10, T-P0-48, T-P2-31.
- **Carrying assignments to enclosing locals through `try`** (narrowing TSL-E505): `.plan` T-P2-33.
- **Extending the tsl-oracle protocol with a post-state channel, so DRT can compare backward functions** (ADR-EL-014: "post-state of mutated arguments"): **T-RUN-06** (finding C06.7), which depends on this task. It touches `lean/TsLean/Oracle.lean`, `drt/src/run.ts`, `drt/src/compare.ts` and spec 009, in the VAL/RUN/CLAIM serial columns (D-10 §8). It must be done before any `.plan` task admits a backward function at the front end.
- The stale `TSL-E501` wording in `drt/src/run.ts` comments: T-RUN-06.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
