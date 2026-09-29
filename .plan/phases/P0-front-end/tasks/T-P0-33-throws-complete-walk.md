---
id: T-P0-33
title: "Thrown-type analysis walks every expression position (if conditions, assignment values, loops, iterables, discriminants)"
phase: P0
lane: front
status: in-progress
owner: omp-front-33
claimed_at: 2026-09-29T12:47Z
size: M
priority: critical-path
depends_on: [T-P0-30]
human_gate: null
touches:
  - "packages/front/src/throws.ts"
  - "packages/front/src/tsir-walk.ts"
  - "packages/front/src/effects.ts"
  - "packages/front/test/tsir-walk.test.ts"
  - "packages/front/test/throws.test.ts"
  - "packages/front/test/fixtures/throws/**"
  - "packages/translate/src/funs.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "proof/TsLeanProofs/**"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: null
---

# T-P0-33 — Thrown-type analysis walks every expression position (if conditions, assignment values, loops, iterables, discriminants)

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** critical-path
> **Depends on:** T-P0-30

## Goal

Make the thrown-type analysis (`packages/front/src/throws.ts`, `collectDirect`) walk EVERY expression position of a function body, so the typed `TsirFunction.throws` field, the catch policy (TSL-E239) and the single-thrown-type rule (TSL-E240) see calls and external calls in `if` conditions, assignment values, loop conditions, `for...of` iterables, `switch` discriminants and `try` bodies, not only in `expr` / `return` / `let` statements.

## Why (probed 2026-09-29 by the T-P0-30 reviewer)

`collectDirect` visits a statement's expressions only for `k: "expr" | "return" | "let"`; it descends into the nested blocks of `if`/`loop`/`forOf`/`try`/`switch` but never reads the `if` condition, the `assign` value, the loop condition, the iterable or the switch discriminant. Probes (scratch fixture, deleted):

- `const thrower2 = (x) => { if (x < 0) throw { code: 1 }; return true }`; `inCond = (x) => { if (thrower2(x)) return 1; return 0 }` -> `inCond.throws === null` (the same call in a `let` gives `throws = RecordCode`). `inAssign` (`r = thrower2(x) ? 1 : 2`) and `inLoop` (`while (thrower2(i))`) likewise.
- catch policy: `try { if (xs.find((z) => z > 0) !== undefined) { return 1 } return 2 } catch (e) { return 0 }` is extracted with `throws: null`; the identical call in a `const h = xs.find(..)` is refused TSL-E239. TSL-E240 (two distinct thrown types) is bypassed the same way.
- Not silent wrong meaning by itself: `effects.throws` (`packages/front/src/effects.ts`, walks every field) is complete, and the emitted Lean for `inCond` is `JsResult TslValue` and fails to elaborate against the callee's `JsResult Record_RecordCode` (loud). But the typed field is wrong, the catch policy is bypassable, and a consumer that trusts `throws === null` as "cannot throw" (DRT, SMT, ownership `params.ts` uses both fields) is misled. Measured by T-P0-30: completing the walk changes `throws: null` to unknown for 3 functions of `field-path-shape`, `label-lattice`, `security-label`, and one `simplify-policy` function back to null, i.e. merged generated signatures change.

## Deliverables

- `collectDirect` visits all expression positions (a generic walk over every field of every statement, as `walkLambdaBody` already does for lambda bodies) with a negative test per position (if condition, assignment value, loop condition, iterable, switch discriminant) asserting the typed `throws` and, for an external, the TSL-E239 refusal of a surrounding `try`.
- regenerated goldens/corpus; the census before/after (which declarations change `throws` and, through the translator's `throwers`, signature) recorded; any merged proof that mentions a changed signature is listed and re-proved or noted.

## Acceptance criteria

- [ ] each probe above is a test that fails on the old walk and passes on the new one
- [ ] the corpus census before/after is recorded, `lake build TsLeanCorpus TsLeanProofs` and `node scripts/check-lean-axioms.mjs TsLeanProofs` exit 0
- [ ] `pnpm check` exits 0

## Pitfalls

- Do not merely widen `nestedBlocks`: the walk must cover statement KINDS added later; prefer the generic walk with an explicit allow-list test of statement kinds.
- The translator's `throwers` set and `effects.ts` must stay consistent with the new typed field (the emitted error type of a function depends on it, `packages/translate/src/funs.ts`).

## Out of scope

- The try/catch emission of a `return` inside a `try` body (T-P0-36).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29 · omp-reviewer · created (finding of the T-P0-30 review)
- Evidence: probes above; the implementer's measurement (3 functions gain `unknown`, 1 returns to null) is in the T-P0-30 handoff entry.

### 2026-09-29 · omp-front-33 · in-progress (code done; blocked on merged-proof adaptation, reviewer to coordinate)
- Did: new `packages/front/src/tsir-walk.ts` = TOTAL visitor over `TsirStmt`/`TsirExpr` (every child position: assign place index, if/loop/switch/forOf conditions/iterables/discriminants, loop init/update, genBlock, try handler/finalizer, object/spreadUpdate fields, spreadMerge sources incl. `when`, array items, extCall/libCall receivers, strConcat, typeTest, assumeCast, yieldStar, lambda expression and statement bodies). Every `switch` ends in `assertNever(x: never)`: a new node kind is a compile error. `throws.ts` `collectDirect` now uses it (the hand-rolled `nestedBlocks`/`walkExprInto`/`walkLambdaBody` are gone) and the catch policy is "any `try` anywhere in the body, at any depth or in a lambda" (it used to look at top-level `try` statements only, so a `try` nested in an `if`/loop escaped TSL-E239). `effects.ts` uses the same walk (see root cause).
- Root cause found beyond the task text: the old generic walk tested `"k" in item`, and `ExprField` records (`{ name, value }`: object literal fields, spreadUpdate fields, spreadMerge `props`) have no `k`, so a call inside an object literal was invisible to BOTH `throws.ts` and `effects.ts` (`effects.throws` was false for `shapeOf`, `meetLabel`, `meet` while their bodies call externals). All 5 corpus changes below are object-field positions or their callers. `ownership/params.ts` and `ownership/exact.ts` carry the same `"k" in` idiom (NOT touched: T-P0-34/35 area) -> residual.
- Tests: `packages/front/test/tsir-walk.test.ts` (synthetic TSIR: 21 statement positions, every expression kind x its child positions x {if condition, assignment value}, nested/lambda `try`; the case tables are mapped types over the kinds so a new kind fails to compile) and `throws.test.ts` (fixture probes: if/while/for cond, for update, assignment value, switch discriminant, for-of iterable, object field, array item, logic/cond operand, strConcat, spread update, receiver, typeTest, cast, lambda, index; effect summary agrees; TSL-E239 for external in if condition / assignment / nested `try`; TSL-E240 via an if-condition callee). Failing-first: with the old `throws.ts` restored, 13 fixture tests + 77 synthetic tests fail; with the new walk 138/138 pass.
- Corpus census (before -> after, `throws` typed field; goldens compared by name):
  - `field-path-shape`: `shapeOf` null -> unknown (effects.throws false -> true); `compareShapes` null -> unknown; `compareFieldPaths` null -> unknown (effects.throws already true)
  - `label-lattice`: `meetLabel` null -> unknown (effects.throws false -> true)
  - `security-label`: `meet` null -> unknown (effects.throws false -> true)
  - `simplify-policy`: no change on `main` (the flip-back the T-P0-30 reviewer saw is relative to the T-P0-30 branch tip, not to main HEAD 2a70ad2). Manifest unchanged (no declaration status change); 5 functions change `throws`, 3 change `effects.throws`.
  - Each verified against the TS source: `shapeOf` returns object literals whose field is `segments.slice(0, -1)`, an opaque external (`x:es/ReadonlyArray#prototype.slice`); `meetLabel` -> `.filter(...)`/`.find(...)` externals in an object field; `meet` -> `.filter`/`Set#has` externals in an object field; `compareShapes` calls `samePath`/`isStrictPrefix` (both already `unknown`, they use `.every`) in `if` conditions; `compareFieldPaths` calls `compareShapes(shapeOf(..), ..)`. So `unknown` is the correct (conservative) summary, consistent with the `let` form and with `effects.throws`, which was already true for the two callers.
  - Emitted Lean: exactly 3 lines change, `shapeOf`/`meetLabel`/`meet` go from `{ε : Type} ... JsResult ε R` to `JsResult TsLean.TslValue R` (the compare* pair emit no throwers difference: they were already `JsResult TslValue` via the translator's callee-based `throwers`).
- Merged proofs affected (NOT edited, per instruction): `lake build TsLeanProofs` fails in `proof/TsLeanProofs/SecurityLabel.lean` (`meet_eq` line 375 `meet (ε := TslValue) a b`; `meet_lower_bound_left`/`_right` depend on it) and `proof/TsLeanProofs/LabelLattice.lean` (`meetLabel_run {ε : Type}` line 180-182 `meetLabel (ε := ε) a b`, and its uses at 408, 427 `meetLabel (ε := TslValue)`; dependents `meet_lower_bound`, `join_meet_absorption`, `#print axioms` lines 555, 559, 560). Nothing else fails. Proposed mechanical adaptation (UNVERIFIED, I did not edit proofs): drop `(ε := TslValue)` in `meet_eq`; in `LabelLattice` drop `{ε : Type}` from `meetLabel_run`, write `meetLabel a b` in its statement and at 408/427, and replace `ε` by `TslValue` inside its proof (`findM (ε := TslValue)`, `JsResult TslValue Bool`); the lemma loses its generality in ε because the emitted `meetLabel` is no longer ε-polymorphic.
- Acceptance: `pnpm vitest run packages/front/test/throws.test.ts packages/front/test/tsir-walk.test.ts` -> 138 passed; `pnpm tsc -p packages/tsconfig.json` -> clean; both generators `--check` twice -> byte-identical (48 goldens, 97 corpus files); `lake build TsLeanCorpus.Apps.<M>` 47/47 ok; `lake build TsLeanCorpus` ok; `check-lean-axioms TsLeanCorpus` -> 50 files, 1788 declarations, clean; `check-corpus-sourcemaps` ok; lean-determinism ok. `pnpm check` (log check-33-a.log, load ~20-26 from unrelated processes): exit 1 ONLY at the proof build step (76): 112 test files / 974 tests passed before it; steps after 76 (77 regeneration, 78 lean-determinism, 79 sourcemaps) were run individually and pass. `lake build TsLeanProofs` and `check-lean-axioms TsLeanProofs` therefore NOT yet green: they need the proof adaptation above.
