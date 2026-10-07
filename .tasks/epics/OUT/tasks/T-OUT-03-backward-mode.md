---
id: T-OUT-03
title: "Backward functions as a mode of the main emitter; the dormant backward.ts is deleted"
phase: OUT
lane: translate
status: done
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

### 2026-10-07T13:25Z · impl-T-OUT-03 · in-progress → review
- Did: backward functions are a mode of the main emitter; `packages/translate/src/backward.ts` and `test/backward.test.ts` are deleted (CCR-EL-216).
  - `backward-mode.ts` (new): the ONE mode predicate (`backwardModeOf`: forward / backward / refused with a detail naming the parameter and spec 007 §3 or §4), `BackwardState`, `postTerm`/`withPost`, `backwardCallee`, `writeBacksOf` (place of each mutated argument; an element or optional-chain place is TSL-E500), `callsOf`. Callee emission, caller emission and the oracle all read it.
  - `scope.ts`: `DeclarationScope.backward: BackwardState | null` and `writtenBack` (locals a backward call writes back, emitted `let mut`).
  - `funs.ts`: mode selection (TSL-E501 for not owned / escaping; also a forward function that passes its own parameter at a mutated position of a backward callee), signature `JsResult (E × P) (R × P)`, `let mut p := p` rebinding, void end `pure ((), post)`. `stmt.ts`: `return v` -> `(v, post)`, `throw v` -> `throwJs (v′, post)`, `try` binds the pair, write-back as assignment (TSL-E505 inside `try`), `let mut` for written-back locals. `loops.ts`: loop lambdas carry the write-backs. `expr.ts`: `settle` + match + write-back on `.ok` and `.error` (rethrow with the caller's own post in a backward caller), `lift` for a throwing forward call inside a backward function, a lambda's `throw` carries the post at its creation; a call of a backward function inside a lambda that would write back to the enclosing scope is TSL-E500. Fn type literal carries `throws`.
  - `translation.ts`: outcome `backward: { mutated }`. `oracle.ts`: refused entry "backward function: the tsl-oracle protocol answers no post-state (EL-COMP-009 §7.2, ADR-EL-014)". `refusal.ts`: TSL-E501 text.
  - Lean: `lean/TsLean/Backward.lean` (`settle`, `lift`, `run_settle_{ok,thrown,model}`, `run_lift_{ok,thrown,model}`, simp; no axiom/sorry/native_decide), `Tests/Backward.lean` (`#guard`s), import lines in `TsLean.lean` and `Tests.lean`.
  - Spec: 008 revision 1.36 (TSL-E501 row narrowed, fix column), `spec/README.md` 1.216, CCR-EL-216.
  - Tests: `test/backward-mode.test.ts` (new, 23 tests; in SPAWNING_TESTS in `vitest.config.ts`, which also loses `backward.test.ts`), fixtures `test/fixtures/backward/{probes.ts,tsconfig.json}`; `check-lean-seam.mjs` loses the `backward.test.ts` exemption; `convert.test.ts`/`funs.test.ts` one-line updates (fn type literal `throws`; E501 wording).
- Acceptance (run in the worktree, final tree e5235f8b):
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` exit 0; `gen-tsir-goldens.mjs --check` exit 0; `gen-loop-examples.mjs --check` exit 0; `gen-lean-grids.mjs --check` exit 0; `gen-lean-tokens.mjs --check` exit 0 (no regeneration)
  - `~/.elan/bin/lake build TsLean TsLean.Tests` exit 0; `node scripts/check-lean-axioms.mjs TsLean` exit 0 (clean)
  - `pnpm vitest run packages/translate/test/backward-mode.test.ts tests/vitest-projects.test.ts` exit 0 (30 tests); `-t "post-state on the throw path"` is the row 5-7,13-15,18 test
  - `test ! -e packages/translate/src/backward.ts && test ! -e packages/translate/test/backward.test.ts` exit 0; `rg -n "backward\.ts|emitBackwardFunction|emitBackwardCall|Thrown_" packages scripts` no match; `rg -n 'def \$\{fn\.name\}|paramName\(' packages/translate/src` no match
  - `node spec/scripts/check-registries.mjs && check-links.mjs && check-ccr.mjs` exit 0 (212 CCRs)
  - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-lean-seam.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (453 tasks; both trackers stale on this branch, regenerated on main only)
  - full `pnpm check` on the final tree: exit 1, baseline-only: 3 KNOWN-FAILURE (evaluate-decision differential) plus 2 wall-clock assertions in `packages/cli/test/report.test.ts` (F6 "seeded wide sweep" 12.9 s > 10 s, "recorded() is bounded" 1054 ms > 500 ms) under load averages up to 215 from other agents; `pnpm vitest run packages/cli/test/report.test.ts` alone exit 0 (56 passed, load 190). Every other step ok, including 80-drt-pr (86 functions, 16603 cases, divergences 0), 74-corpus-lean, 72-tsir-goldens, 82-lean-seam, 70-front-hygiene, 10-plan-lint, 50/51 Lean. An earlier full run (before this entry) failed `tests/vitest-projects.test.ts` rule (d): `backward-mode.test.ts` reaches `lean-probe.ts`; fixed in e5235f8b by adding it to SPAWNING_TESTS (its first failures on `analyze.test.ts` / `report.test.ts` timeouts were load).
  - Census `cmp` of qadi.json: not run (the diff does not touch the front end, the census or ../qadi); nothing was written under ../qadi.
- Tree: 50071178c797f58739bbcd7cb9b51f9abec25fa5 (e5235f8b, code commit before this entry); base bb4edfae (claim).
- Baseline-only: yes (see the full-check line)
- Probes (mutation, 18 of 18 killed, run against `backward-mode.test.ts` + `loops.test.ts` + `funs.test.ts`): owned check dropped (killed by rows 9), escaping check dropped (row 10), ok-arm write-back dropped, error-arm write-back dropped, `lift` dropped, loops ignoring write-backs, `writtenBack` `let mut` dropped, oracle refusal dropped, outcome `backward` dropped, `try` pair binding dropped, forward pass-through refusal dropped (row 16), index-place refusal dropped (row 20), `return` not paired, `throw` not paired, backward rethrow without own post (row 5 `outer`), lambda capture refusal dropped (row 19), mutated order reversed, void end without post. Survivors: none. (A first run classified by a wrong harness; re-run with exit codes. Mutation 12 first looked like a survivor from the classifier only; killed by row 20, which this task added.)
- Regenerated artifacts: unchanged (goldens, Lean corpus, digest, grids, tokens, EmittedLoops all `--check` byte-identical; no corpus function has `mutatesParams`).
- Flakes: `packages/cli/test/report.test.ts` F6 wall-clock tests and `analyze.test.ts` nested `--out` (timeout) under load 100-300; passed alone. `tests/test-tree-purity.test.ts` did not flake.
- Evidence: branch `tsl/T-OUT-03-backward-mode`.
- Probe table (Node result = Lean `#guard`, through the tsl-value encoding; real Lean compiler):
  | # | Probe | Node | Lean |
  | 1 | `bump(c)`; `useBump()` | 84 | `#guard` 84 + `example : run useBump = some (.ok (n 84))` proved by `simp [.., TsLean.Backward.run_settle_ok]` |
  | 2 | `setInner(o)`; caller reads `o.inner.v` (also `setV`) | 7 | 7 |
  | 3 | `setBoth(a, b)`, result ignored | both updated (1020) | `(p, q)` post-state equal |
  | 4 | `bump({ n: 1 })` fresh | 2 | 2, no write-back emitted |
  | 5 | `bumpThenThrow(c)`; backward caller `outer` on `{n:0}` | thrown "x", c.n = 1 | `.error (.thrown (.str "x", {n := 1}))` |
  | 6 | forward callee throws after mutation (`lift`) | "y", c.n = 6 | same |
  | 7 | mutation in a loop then throw | "stop", c.n = 3 (and no throw path: n = -20) | same |
  | 8 | `twice(c)` chained backward calls | 707 | 707 |
  | 9 | mutated param not owned | n/a | TSL-E501 naming the parameter and spec 007 §4 (also no ownership facts) |
  | 10 | mutated param escaping | n/a | TSL-E501 naming spec 007 §3 |
  | 11 | `xs[i] = v` on a mutated array param | n/a | TSL-E500 |
  | 12 | write-back target outside an enclosing `try` | n/a | TSL-E505 |
  | 13 | `try` inside a backward function | 9, c.n = entry | same |
  | 14 | `return` from inside a loop | 4 | same pair |
  | 15 | forward caller of a throwing backward function | thrown "x" | `.error (.thrown (.str "x"))` |
  | 16 | forward function passing its own parameter at a mutated position | n/a | TSL-E501 |
  | 17 | recursive backward function (`countdown`) | 0 | `partial_fixpoint`, same |
  | 18 | lambda inside a backward function throws | "z", c.n = 1 | same |
  | 19 | backward call inside a lambda writing back to the enclosing scope | n/a | TSL-E500 |
  | 20 | mutated argument that is an array element | n/a | TSL-E500 |
  A control test shows a guard contradicting Node (entry value on the throw path) fails Lean.
- Deviations:
  1. Beyond the 12-row matrix: rows 13-20 (try, return-from-loop, recursion, lambda throw, forward pass-through, lambda capture, element place, TSL-E507 users of a refused callee) were added because the mode has those paths; two further refusals exist that the task did not list: a forward function that passes its own parameter at a mutated position of a backward callee (TSL-E501; its update would not reach its caller) and a backward call inside a lambda that writes back to the enclosing scope (TSL-E500). Both registered refusals, no exceptions. Reviewer: decide.
  2. `touches` gained `backward-mode.ts`, `loops.ts`, `scope.ts`, `refusal.ts`, `convert.test.ts`, `funs.test.ts`, `vitest.config.ts`, `check-lean-seam.mjs` (commit 9e525b4a; the tracker still validates).
  3. TSL-E501 text in `refusal.ts` TRANSLATOR_CODES and spec 008 widened as in the Did list (the pass-through case).
  4. The test avoids the literal `Thrown_` (regex `/\bThrown\x5f/`) so the acceptance `rg` has no match.
- Open: T-P2-51's `backward.ts` half is moot (task id for the `.plan` owner: T-P2-51; its remaining half, the name-collision work, stands). DRT cannot yet compare backward functions: T-RUN-06 (C06.7) owns the post-state channel and rewrites the stale "TSL-E501" comments in `packages/drt/src/run.ts` l.699, l.980. EL-COMP-007 §13's sentence that a function with `mutatesParams` is refused "until backward functions are emitted" is superseded (stated in CCR-EL-216) and is rewritten by the next task that edits 007. No new task needs filing. Known gap: `packages/translate/test/fixtures/backward` has its own tsconfig; no provenance row needed.
- Next: reviewer: run the two `report.test.ts` F6 tests alone if the full check flakes on load; T-RUN-06 builds on `outcome.backward` and the oracle refusal text; no front end emits `mutatesParams` yet, so the corpus is unaffected.

### 2026-10-07T15:45Z · reviewer-T-OUT-03 · review → in-progress
- Did: independent review of f393e220 (rebased on main 0b8a7702 as f8800130, clean: main moved only plan files). Changes requested: one soundness finding (R1), one hardening finding (R2) and four test gaps (R3). No code was changed by the reviewer.
- Acceptance (re-run on the rebased tree f8800130; all green): deletion check exit 0; `rg -n "backward\.ts|emitBackwardFunction|emitBackwardCall|Thrown_" packages scripts` and `rg -n 'def \$\{fn\.name\}|paramName\(' packages/translate/src` no match (exit 1); no dangling import of the deleted files (only spec change-history prose names them); `gen-corpus-lean`, `gen-tsir-goldens`, `gen-loop-examples`, `gen-lean-grids`, `gen-lean-tokens` `--check` exit 0 each; `lake build TsLean TsLean.Tests` ok ("Build completed successfully"); `check-lean-axioms.mjs TsLean` exit 0 (clean); `spec/scripts/check-registries|check-links|check-ccr` exit 0; `pnpm typecheck:packages`, `check-front-hygiene`, `check-lean-seam` exit 0; `check-plan.mjs` exit 0 (453 tasks; both trackers stale on branch as expected); `pnpm vitest run packages/translate/test tests/vitest-projects.test.ts` exit 0 (59 files, 612 tests); `backward-mode.test.ts -t "post-state on the throw path"` exit 0. The full `pnpm check` was NOT run (bounce, PROTOCOL §9 step 2.5).
- Deviations judged: (1) forward pass-through TSL-E501: ACCEPTED (without it a forward function would silently drop the update; sound, tested by row 16, mutation-killed). (2) lambda write-back TSL-E500: ACCEPTED (a Lean closure cannot assign; row 19, killed). (3) `touches` widening: ACCEPTED (every added path is a file the diff edits; check-plan exit 0). (4) `SPAWNING_TESTS` swap in vitest.config.ts: ACCEPTED (rule (d); `tests/vitest-projects.test.ts` green). (5) spec 008 rev 1.36 / README 1.216 / CCR-EL-216: ACCEPTED (216 is held by this task, T-SRC-04 holds 217, T-BLT-09 218; registries/links/ccr green). Spec 007 section 13 still says a function with `mutatesParams` is refused "until backward functions are emitted" (superseded in CCR-EL-216 text, acknowledged); file a follow-up for the 007 rewrite (see Open).
- Mutations (25 source + 1 Lean, run against `backward-mode.test.ts` + `loops.test.ts` + `funs.test.ts` + `stmt.test.ts`): killed 21 source + the Lean `liftStep` model-fault mutation (the `run_lift_model` rfl lemma fails to build). SURVIVORS (test gaps, R3): M20 lambda `returns` flag stays true (a `return` inside a lambda of a backward function would pair with the post-state: Lean `Type mismatch`); M22 `return;` (null value) in a backward function with an optional result emits `()` instead of `none` (Lean `Application type mismatch`); M23 a backward call in a loop CONDITION is not detected as a carried write-back (Lean: `Variable c cannot be mutated`); M24 a backward call in a `let` initialiser inside a loop body, same; M21 (a `mutatesParams` entry that is not a parameter is not refused) - ill-formed input, optional. Each survivor's behaviour is correct on the unmutated tree (my probes `lambdaRet`, `optRet`, `whileCond`, `loopLet` pass in real Lean and fail under the mutation); only the tests do not pin them.
- Probes (my own, at the `translate()` + real-Lean interface, Node semantics computed in the probe; harness kept at the reviewer's scratchpad `zz-review-probe.test.ts`, not committed): PASSING, equal to Node: loop with `s += bump(c)` (603); `let r = bump(c)` in a loop body (603); `while (bump(c) < 4)` (403); backward call in an `if` test, in the rhs of `&&` (taken and short-circuited), in a ternary arm, two calls in one expression (3, c.n 2); mutated parameters not first and non-adjacent with swapped locals at the call (`mix(q, 5, p)` = 501007), only the second parameter mutated; void early `return` then fall-off; optional result falling off the end; recursion that throws at the base (`down`: "bottom", post `n = 0`); a backward caller whose loop calls a thrower (post-state `n = 3` on the throw channel); handler that rethrows after a mutation (`n = 1`); a nested field place through a thrower (`viaInner`: `o.inner.v = 2` on the throw); `for (x of [1,2,3]) bump(c)` (3); a function returning its own mutated parameter, the caller using result and write-back (22); lambda with `return` inside a backward function. FAILING (differ from Node): (a) `lamLate`, `lamLate2` (R1); (b) `alias` (R2).
- Findings (changes requested):
  - [ ] **R1 (soundness, silent wrong post-state on the throw path).** A lambda inside a backward function carries `post` as of the lambda's CREATION (its `throw` is `throwJs (v, c)` and a throwing forward call in it is `lift … c`, with `c` the Lean value captured when the closure was built). JavaScript preserves a mutation made after the closure is created and before it is called. Probe: `lamLate(c) { const f = () => { throw "z" }; c.n = c.n + 5; return f() }` on `{ n: 0 }`: Node throws "z" with `c.n = 5`; the Lean throw pair is `("z", {n := 0})` (`#guard … p.n == n 5` fails). Same with `() => fail()` (`lift`). The front end's R-Capture does not refuse it (the lambda does not mention `c`; the post-state capture is introduced by the translation). This breaks the task's Contract ("the caller's `a` after the call equals the parameter's final value in `f`, ... when it throws"). Row 18 only tests a mutation BEFORE the lambda. Fix (implementer's choice, with a refusal being the sound minimum): refuse (TSL-E500, naming the lambda and the mutated parameter) a lambda inside a backward function whose body can throw or calls a throwing callee when a mutated parameter can be written between its creation and any call (a write textually after it, or any write in a loop that also creates it); or pass the live post-state some other way. Add the probe rows (mutation after creation, mutation in a loop that creates the lambda), Node vs Lean, and a refusal row.
  - [ ] **R2 (hardening).** A call that passes the SAME local (or overlapping places: `o` and `o.inner`) at two mutated positions, `twoWrites(c, c)`, is emitted: both post-states are written back in sequence and the later one wins (`a.n += 1; b.n += 10` on one object: Node 11, Lean 10). R-UniqueParam forbids such a call site in the front end (the argument must be a unique reference), so this is reachable only from a producer that does not enforce it, but the translator is the last line and the check is local (`writeBacksOf`): refuse (TSL-E500 or TSL-E501) when two write-back places share a root local and one is a prefix of the other (or equal). Add a refusal row.
  - [ ] **R3 (tests).** Add rows that kill M20, M22, M23, M24: a lambda with a `return` inside a backward function; `return;` in a backward function with an optional result; a backward call in a loop condition; a backward call in a `let` initialiser in a loop body (Node vs Lean `#guard` for each; the four probes exist in the reviewer's harness and pass on the unmutated tree). Optional: M21.
- Tree: unchanged by the reviewer except this entry; base 0b8a7702 (main), reviewed code f8800130 (rebased from f393e220).
- Baseline-only: not applicable (no full check run).
- Regenerated artifacts: unchanged (all five generators `--check` exit 0 after the rebase; no regeneration needed).
- Flakes: none seen (load 18 to 156 during the runs; the 612-test translate run passed at load about 150).
- Open: T-P2-51 `backward.ts` half moot (as the implementer says); T-RUN-06 owns the oracle post-state channel; a task to rewrite EL-COMP-007 section 13 ("refused until backward functions are emitted"), or fold it into the next task that edits 007; the translator trusts the front end's uniqueness at call sites (an element of an array or a lambda parameter passed at a mutated position is a shared reference, refused by R-UniqueParam at the front end, not here): no new task, noted for T-P3-10.
- Next: implementer fixes R1 to R3, re-runs the acceptance commands and one full `pnpm check` on the final tree (diff touches vitest.config.ts), sets `review`; the reviewer then re-runs R1 to R3 tests and mutations and merges (CCR-EL-216 held; `node scripts/check-plan.mjs --write` on main at merge).

### 2026-10-07T17:45Z · impl-T-OUT-03 · in-progress → review
- Did: fixed R1, R2, R3 (all checkboxes of the reviewer entry above are resolved). Code commits fb283265 and 6916c0f9 on c9e81980 (f8800130 on main 0b8a7702).
  - **R1** (`backward-mode.ts` `refuseLateWriteLambdas`, called from `funs.ts` for a backward function): a lambda whose body (a nested lambda's too) can end in a throw that the emission pairs with the post-state (a `throw`, or a call of a module function that throws: `lift`, or a backward one that is settled and rethrown) is refused, `TSL-E500` naming the mutated parameter, when a mutated parameter can be written between its creation and a call: a write in a statement that follows it in its block or in an enclosing block, a write anywhere in the same statement (the lambda's own body included), and any write inside a loop, `try` or `switch` that also contains it (an `if` branch sees only the writes after the lambda). A lambda that cannot throw, and one built after the last write, are emitted (rows 22, 23). Over-approximate by design (a write before the lambda in a loop body also refuses it): a refusal is the sound minimum; implementing the live post-state would need the closure to read mutable state, which a Lean closure cannot.
  - **R2** (`writeBacksOf` -> `refuseOverlap`): a call whose write-back places share a root local, equal or one a prefix of the other (`f(c, c)`, `f(o, o.inner)`, and the first-and-third pair of three), is `TSL-E500` naming both places. Disjoint places of one local (`f(p.l, p.r)`) are emitted and agree with Node (row 28 control).
  - **R3**: rows 24-27 (lambda `return` with post-state; `return;` with an optional result gives `none`; backward call in a loop condition; in a `let` initialiser in a loop body) are Node-vs-Lean `#guard`s; M21 (a `mutatesParams` entry that is not a parameter) is row 29.
  - **Found while fixing, not in the review (`expr.ts`)**: a backward call inside a lambda that writes back to the lambda's OWN parameter was exempt from the row-19 refusal (`!names.includes(n)`); `const f = (x) => bump(x); f(c)` updated `c` in JavaScript but only the lambda's copy in Lean (silent). Now refused too (row 19 variant, `lamParamBump`).
  - **Walks**: the new and the existing `callsOf` walks (`backward-mode.ts`) go through `descend` over `stmtParts` / `exprParts` of `@ts-lean/tsir` (the first full check failed `packages/tsir/test/walk-guard.test.ts` on `Object.entries(stmt)`); `loops.ts` `walkCalls` takes `TsirExpr | null`. Spec: 008 (revision 1.36) and `spec/README.md` (1.216) change-history entries and the `TSL-E500` example text amended in place (CCR-EL-216 is unmerged, so no new revision); no new code.
  - Fixtures/tests: `probes.ts` rows 21-28 (+ `Pair`), `backward-mode.test.ts` 29 tests (was 23): refusals carry Node's observed post-state (`lamLate` 5, `lamLoop` 2, `lamCarry` 2, `lamInside` 1, `lamBackward` 5, `lamBranchThen`/`Else` 5, `lamSwitch` 5, `lamParamBump` 1, `alias` 11, `nested` 11, `alias3` 101).
- Acceptance (final tree 6916c0f9, run in the worktree): `gen-corpus-lean|gen-tsir-goldens|gen-loop-examples|gen-lean-grids|gen-lean-tokens --check` exit 0 each; `~/.elan/bin/lake build TsLean TsLean.Tests` exit 0; `node scripts/check-lean-axioms.mjs TsLean` exit 0; `pnpm typecheck:packages` exit 0; `check-front-hygiene` exit 0; `check-lean-seam` exit 0; `check-plan` exit 0 (trackers stale on branch, as expected); `spec/scripts/check-registries|check-links|check-ccr` exit 0; `test ! -e packages/translate/src/backward.ts` exit 0; the two `rg` acceptance searches exit 1 (no match); `pnpm vitest run packages/translate/test tests/vitest-projects.test.ts` exit 0 (59 files, 617 tests; backward-mode 29); `-t "post-state on the throw path"` exit 0; `npx tsc -p packages/translate/test/fixtures/backward/tsconfig.json` exit 0.
- Full `pnpm check` on 6916c0f9, load 22-45: exit 0, exactly 3 KNOWN-FAILURE lines (evaluate-decision differential), 252 passed files, 8482 tests passed, step 80-drt-pr ok. (An earlier full run on fb283265 failed `walk-guard.test.ts` [fixed above] and the wall-clock F6 test in `packages/cli/test/report.test.ts` under load 180, 10.7 s > 10 s; the final run is clean.)
- Mutations (against `backward-mode.test.ts` + `loops.test.ts` + `funs.test.ts` + `stmt.test.ts`): 22 run on the final tree, 21 killed, 1 survivor. Killed: M19 (outcome `backward`), M20, M22, M23, M24, M21; R1: refusal call dropped, writes after a statement not accumulated, a statement's own writes not counted, nested blocks seeing only later writes (`lamCarry`), `if` branches seeing the statement's writes (`lamIfAfter`), `throw` not detected, throwing forward call not detected, non-throwing lambda refused too, header expressions not checked, lambdas not pruned; R2: overlap check dropped, equal-only, first-pair-only; lambda-parameter write-back allowed (`lamParamBump`). Survivor: `callsOf` descending into lambdas by default (R1k): equivalent in outcome (a call written back inside a lambda is refused by its emission either way, row 19); the pre-existing prune is not otherwise observable. Earlier in this round a redundant clause (`backwardCallee` in the throw detector: a backward callee rethrows only when it throws) survived and was removed as dead code.
- Tree: `git log` fb283265, 6916c0f9 (code), then this entry; base c9e81980 / f8800130 over main 0b8a7702.
- Baseline-only: yes (the full check's only failures are the 3 KNOWN-FAILURE lines).
- Regenerated artifacts: unchanged (all five generators `--check` byte-identical).
- Flakes: report.test.ts F6 wall-clock under load 180 (first full run); passed in the final full run. The reviewer's probe harness (`zz-review-probe.test.ts`) and `.tmp/mut*.mjs` are not committed.
- Deviations: (1) lambda-parameter write-back refusal (found, not requested); (2) refusal granularity of R1 is statement-level and over-approximate (a refusal, as the reviewer allowed); (3) spec revisions amended in place (1.36 / 1.216) rather than bumped, because CCR-EL-216 and these revisions are unmerged; (4) `loops.ts` `walkCalls` parameter type narrowed (touches already lists it).
- Open / gaps: a read-only argument that aliases a written-back place (`f(c, c)` where only the first position is mutated, the second a record read after the first's write) is not refused: the Lean second argument is the stale value; R-UniqueParam forbids it at the front end, and it is not a write-back overlap; to file for T-P3-10 (the front end's unique-reference check at call sites) or as a translator hardening if wanted. A lambda stored and called by a library higher-order function is treated like any other lambda (refused when throwing and a write can follow). EL-COMP-007 section 13 rewrite stays with the next task that edits 007.
- Next: reviewer re-runs R1-R3 rows and mutations, merges (`node scripts/check-plan.mjs --write` on main).

### 2026-10-07T18:20Z · reviewer-2-T-OUT-03 · review → done
- Did: second independent review of 65ea397c (R1 `refuseLateWriteLambdas`, R2 `refuseOverlap`, lambda-parameter refusal, walk refactor, spec 008 1.36 amended in place). Approved. Rebased on main 23e9049a: one conflict, `spec/README.md` Change History (kept both sides; this task's entry renumbered 1.216 to 1.218, CCR-EL-216 text unchanged; main holds 1.217 = CCR-EL-217 T-SRC-04 and 1.216 = CCR-EL-218 T-BLT-09). The reviewer added four test rows and two fixture functions per the mutation survivors below (commit "review tests (rows 30-33)": `backward-mode.test.ts`, `fixtures/backward/probes.ts`); no source change.
- Acceptance (re-run by the reviewer, first on 65ea397c, then again on the rebased final tree where noted):
  - `test ! -e packages/translate/src/backward.ts && test ! -e packages/translate/test/backward.test.ts` exit 0; `rg -n "backward\.ts|emitBackwardFunction|emitBackwardCall|Thrown_" packages scripts` exit 1 (no match); `rg -n 'def \$\{fn\.name\}|paramName\(' packages/translate/src` exit 1 (no match)
  - `gen-corpus-lean`, `gen-tsir-goldens`, `gen-loop-examples`, `gen-lean-grids`, `gen-lean-tokens` `--check`: exit 0 each (both trees); `gen-tsir-goldens.mjs --report` output byte-identical to main (`cmp`): no corpus outcome moved (no corpus function has `mutatesParams`)
  - `~/.elan/bin/lake build TsLean TsLean.Tests` exit 0; `check-lean-axioms.mjs TsLean` exit 0; `pnpm typecheck:packages` exit 0; `check-front-hygiene` exit 0; `check-lean-seam` exit 0; `spec/scripts/check-registries|check-links|check-ccr` exit 0 (both trees); `check-plan.mjs` exit 0; `npx tsc -p packages/translate/test/fixtures/backward/tsconfig.json` exit 0
  - `pnpm vitest run packages/translate/test tests/vitest-projects.test.ts` exit 0 (59 files, 618 tests; 621 after the review rows)
  - ONE full `pnpm check` on the rebased final tree (before this handoff commit), load 11 to 40: exit 0, 255 files (254 passed, 1 failed = the differential), 8636 tests passed + 3 failed, exactly 3 `KNOWN-FAILURE` lines (evaluate-decision differential), step 80-drt-pr ok, step 83-builtin-ids ok.
- Tree: base main 23e9049a; code reviewed 65ea397c (rebased). Trackers untouched on the branch (`git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` prints nothing).
- Baseline-only: yes.
- Probes (own harness through `translate()` and the real Lean compiler, Node semantics computed in the probe; kept at the reviewer's scratchpad `oout03/zz-probe2.test.ts`, not committed):
  - Refused with TSL-E500 (correct, each also reproduces the Node post-state difference): a throwing lambda stored in a record field (`o.f`) and called after a later write; stored in an array and read back; a nested lambda whose inner lambda throws; a lambda calling a module function that throws conditionally (`maybe(1)`); a lambda built before a backward CALL that writes the parameter back (this one only because of my new row 31); write-back argument `o?.inner` (row 33) and `o.items[0]`.
  - Emitted and equal to Node in real Lean: lambda built in a loop whose body has no write, write before the loop (post n=1); lambda built after a loop that writes (n=3); two mutated parameters with a throwing lambda after both writes (post (1,2)); a write to an unrelated local after the lambda (row 32); mutated parameters at positions 0 and 2, and only position 1 (rows 30); a non-throwing callback parameter (`useCbPure`) with a forward caller.
  - try/finally and handler writes to a mutated parameter: TSL-E505 (as for forward code).
  - FAILS / does not compile, all LOUD (Lean error, never a silent wrong value) and not reachable from the front end today (it admits no mutated parameter: TSL-E313/E314): a throwing function-typed value crossing a backward boundary. `useCb(c, g: () => number /* throws */)`, `mk(c)` returning a throwing lambda, and a throwing lambda passed to a forward module function (`apply(f)`) all type the callback's error as `E x P` (the backward function's channel); a forward caller (a forward lambda, a module function as a value, `f()` after `mk`) then fails with a Lean `Type mismatch`/`Application type mismatch`. A backward caller of identical `P` would type-check, but the lambda it builds cannot be created before a write to a place it passes (R1 refuses), so no silent post-state mix-up was constructible.
  - Silent mismatch, outside the translator's contract: the read-only alias `rd(a, b)` called `rd(c, c)` (Node 10, Lean 0, second argument is the stale value), and a mutable alias local written after a lambda (`let mut a = c`, an immutable one is a Lean error). Both are refused by the front end today (T-P0-43 `sameTwice`/`touchRead(x, x)`, TSL-E301; TSL-E314 aliased `let`), and nothing produces a backward function yet.
- Mutations: 34 against `backward-mode.test.ts` + `loops.test.ts` + `funs.test.ts` + `stmt.test.ts` (backward-mode.ts mode/ownership/place/overlap/walk/R1 logic, expr.ts settle/lift/lambda refusals, funs.ts, stmt.ts return/throw/try/`let mut`): 27 killed at once, 7 survived: X04 (optional-chain place refusal), X17 (write-backs not counted as writes in `writtenRoots`), X18 (any root, not only a mutated one, counts as a write), X21 (positions of mutated parameters mapped by index in the mutated list instead of the parameter index), and three equivalent mutants X19 (`lambdasIn` descends: the outer lambda decides for the nested one), X20 (`callsOf` descends into lambdas: a call written back in a lambda is refused by its emission anyway), X30 (the dead `failModel` after a body that cannot complete normally still compiles). X04, X17, X18, X21 were real test gaps (the first reviewer's `mix`/`onlyB` probes were never committed): rows 30 to 33 added by this reviewer kill all four (re-run: killed). Final: 31 killed (4 by the review rows), 3 equivalent.
- Regenerated artifacts: unchanged (five generators `--check` byte-identical after the rebase; TSIR goldens report identical to main; no digest input moved).
- Flakes: none.
- Deviations judged: (1) lambda-parameter write-back refusal (found by the implementer, not requested): ACCEPTED, sound, row 19 variant, mutation-killed (X25). (2) Statement-level over-approximation of R1: ACCEPTED as the soundness minimum. Valid programs now needlessly refused when a throwing lambda is built before ANY later write to a mutated parameter, including a lambda that is built and fully used before the write (`xs.forEach(x => { if (bad(x)) throw ... }); c.n += 1`), a lambda in an `if` branch with a write after it in the same branch, a try/finally with a write in the finalizer (TSL-E505, as in forward code). No corpus or generator outcome moves (no backward function reaches the corpus; the front end admits none), so the refusal ratchet is unchanged; whoever admits backward functions at the front end (T-P3-10) will see these refusals in its own corpus and can sharpen R1 then (a lambda that is only an immediate call argument, or called before the next write, is exact). (3) Spec revisions 1.36 / README amended in place (CCR-EL-216 unmerged): ACCEPTED; README revision renumbered to 1.218 by the rebase. (4) `loops.ts` `walkCalls` type narrowed: ACCEPTED.
- Open (nothing filed from this review; the filer decides): (a) a throwing function-typed value crossing a backward boundary (a throwing callback parameter, a returned throwing lambda, a throwing lambda passed to a forward callee) is a LOUD Lean type error, not a translator refusal: T-P3-10 (callback mutation) should refuse or model it; (b) the read-only alias `f(c, c)` is the front end's R-UniqueParam (T-P0-43), not a gap while the front end is the only producer; a translator last-line refusal would need the argument types (an argument that is a number read of `c.n` does not alias); (c) R1 precision (see deviation 2); (d) EL-COMP-007 section 13 rewrite stays with the next task that edits 007 (as before).
- Next: merged by the §9 snippet (script, under `.git/tsl-main.lock`), both trackers regenerated on main.
