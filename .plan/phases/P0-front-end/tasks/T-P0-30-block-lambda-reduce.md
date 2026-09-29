---
id: T-P0-30
title: "Block-bodied lambdas in expression position and the Array reduce/slice/concat/includes facade rows (permission-provenance visit)"
phase: P0
lane: front
status: done
owner: omp-front-30
claimed_at: 2026-09-29T11:18Z
size: M
priority: normal
depends_on: [T-P0-29]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/test/**"
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/**"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "packages/front/src/registry/es.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/throws.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/translate/src/emit.ts"
  - ".plan/reports/P2-corpus-frontier.md"
  - "spec/README.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/014-jsarray-semantics.md"
  - "spec/components/016-construct-coverage.md"
  - "packages/front/src/ownership/identity.ts"
kpis: [TSL-S2]
adrs: [ADR-EL-005]
evidence: []
ccr: CCR-EL-146
---

# T-P0-30 — Block-bodied lambdas in expression position, and the remaining registered Array methods

> **Status:** `done` · **Size:** M · **Lane:** front (+ translate) · **Priority:** normal
> **Depends on:** [T-P0-29](T-P0-29-recursive-named-types.md) (finding)

## Goal

After T-P0-29 the last recursive-type declaration of the corpus that is refused for a reason that is NOT the recursive type is `apps/permission-provenance.ts#visit` (and, through TSL-E217, its caller `permissionProvenance`). `visit` walks the self-recursive `Role` interface with `role.inherits.reduce((state, parent) => { const child = visit(parent, …); return { … } }, init)`: a block-bodied lambda in argument position, which `lowerLambda` refuses (`TSL-E214`, "block-bodied lambda lowers at statement level (P0-07)"). Before T-P0-29 it hid behind the recursive-type refusal (TSL-E118).

## Why (measured 2026-09-29 by T-P0-29, `main` 5accb44 + branch)

- `lowerLambda` (`packages/front/src/lower/expr.ts`) refuses every `Block` body; the TSIR `lambda` node already carries `body: TsirStmt[] | TsirExpr`, and `emitExpr` (translate) already emits a statement body (`fun … => do …`, and now closes an unreachable end). Only the front-end refuses.
- `lib:es/Array#prototype.reduce` is registered (`arity 2`, `throws: TypeError`) but the translator has no `LIB_CALL_TABLE` row: a `libCall` of it would be emitted as the non-existent name `TsLean.es_Array_prototype.reduce`. The same holds for `slice`, `concat`, `includes`, `indexOf`, `join`, the `String`, `Number` and `Object` entries (only `find`, `map`, `filter`, `some`, `every`, `flat`, `Math.max/min/floor/abs`, `String.split`, and the `Map`/`Set` constructors have rows since T-P0-29). No corpus module reaches those today (`packages/translate/test/recursive.test.ts` asserts every corpus `libCall` has a row); the first one that does would fail `lake build`.
- The facade has `TsLean.Array.reduceM` with a proven `monotone_reduceM` (`lean/TsLean/Array.lean`), so a recursive function that reduces over its own recursive field stays a `partial_fixpoint`.

## Deliverables

- front: block-bodied lambdas lower in expression position (captured-local rules of T-P3-06 apply; a `return` inside the lambda returns from the lambda); tests: a block lambda in `map`, in `reduce`, capturing a local, with an early return.
- translate: rows for `reduce` (2- and 3-argument forms; the 2-argument empty-array case throws `TypeError`, EL-COMP-014), and either rows or a front-end fallback to the opaque external for every other registered-but-rowless method, so no `libCall` can be emitted as an unknown name; a test over the whole registry.
- `permission-provenance.ts#visit` and `permissionProvenance` extracted, emitted (`partial_fixpoint`) and `#guard`-evaluated in `packages/translate/test`.
- regenerated goldens/corpus; census before/after recorded.

## Acceptance criteria

- [x] (AMENDED by the reviewer, 2026-09-29) the block-lambda blocker of `apps/permission-provenance.ts#visit` is gone (`visit` moves from TSL-E214 to TSL-E303, R-Identity on `seen.some((r) => r === role)`); extracting `visit` and `#permissionProvenance` (TSL-E217 through `visit`) needs an owner decision and is MOVED to [T-P0-32](T-P0-32-permission-provenance-visit.md) (human gate H-11)
- [x] every registry entry with `status: "modelled"` either has a translator row or is lowered as an opaque external (test: `packages/translate/test/libcall-rows.test.ts`)
- [x] `~/.elan/bin/lake build TsLeanCorpus` and `node scripts/check-lean-axioms.mjs TsLeanCorpus` exit 0
- [x] `pnpm check` exits 0

## Pitfalls

- A `thisArg`, an index or array callback parameter, or a `reduce` without initial value on a possibly empty array must keep their refusal or their `TypeError` semantics (see `unmodelledCallShape` in `packages/front/src/lower/expr.ts`); never emit the short form.
- Do not weaken the T-P3-06 capture checks to admit the lambda.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29 · omp-reviewer · added scope (review finding of T-P0-29)
- Also refuse (or keep opaque) a callback passed as an IDENTIFIER whose function type has two or more parameters (`xs.map(f)` with `f: (x, i) => ...`) in a facade-interpreted call: `unmodelledCallShape` (`packages/front/src/lower/expr.ts`) only checks function literals, so it lowers as the one-argument `TsLean.Array.mapM f xs` (Lean rejects it, loudly, but the front-end must refuse). Add a negative test.

### 2026-09-29T14:20Z · omp-front-30 · claimed → review
- Did (branch `tsl/T-P0-30-block-lambda-reduce`, based on `main` 72df5b1):
  1. **Block-bodied lambdas** lower in expression position (`lowerLambda` → `lowerFunctionBody` in the lambda's own scope; `return` returns from the lambda; the translator already emitted `fun … => do …`). A lambda that assigns a captured local, or writes through a captured object, is refused `TSL-E302` (R-Capture); one that assigns its own parameter or a field of it, `TSL-E230`; both checked by name (`scanCaptureMutations`) and by place over the lowered body. A `throw`/`try` inside a lambda body now counts toward the enclosing function's thrown type and catch policy (`throws.ts`; before, a `throw` in a callback left `throws: null`).
  2. **Array rows.** Translator rows `reduce` (`reduceM`, `Array` and `ReadonlyArray`), `slice` (both bounds explicit, absent start `0`, absent end `length`), `concat` (array of the receiver's element type), `includes` (`sameValueZeroNum`) and `indexOf` (`strictNum`) over numbers. Registry contract: `modelled` = a row exists, `opaque` = opaque external; `Array#join` and the `String`/`Number`/`Object` entries without a row are now `opaque` (a `libCall` of them would have been emitted as a facade name that does not exist; `lib:es/Array#prototype.concat` was: `TsLean.es_Array_prototype.concat`). `ReadonlyArray#reduce` registered (same recursion gate as the other ReadonlyArray callbacks). `reduce` no longer carries `throws: TypeError` in the registry: its only libCall form has an initial value and never throws it; the no-initial-value form is the opaque external (unknown thrown type). Without this, any function that folds and also throws was refused TSL-E240 (two thrown types).
  3. **Reviewer's finding.** Callback shape is read from the checker's call signature (parameter count, rest flag), identifiers and literals alike (`callbackShape`): exactly one parameter for map/filter/find/some/every, exactly two for reduce; optional/rest parameters, `thisArg`, a callback without a single signature, `reduce` without an initial value all stay the OPAQUE EXTERNAL (as literals already did, T-P0-29), not a new refusal: this is the "refuse (or keep opaque)" of the finding, chosen because an opaque external is sound and keeps the merged proofs' `ext_*` constants. Also fixed: a zero-parameter callback (`xs.map(() => 1)`) used to lower to `fun () => …`, which Lean rejects.
  4. **`recursiveDecl` is structural**: the function's own declaration (checker symbol, `moduleDeclId`) called or passed as an argument in its body; a name in a comment or string, `o.name(x)`, a shadowing local no longer enable the facade (hygiene gate forbids `.text ===`).
  5. **Alias in a recursive group** (`emit.ts`): expanded inside the members, emitted after the block; alias-only recursion is a `-- TSL-E5xx:` marker and an `opaque` placeholder. No throw remains for it (the front-end never produces alias declarations; this guards foreign TSIR).
  6. **R-Identity wired at the lowering for `===`/`!==`** (`checkIdentityEquality`, TSL-E303; spec 007 §5 says T-P3-08 wires it, the lowering only said "primitive restrictions are P3's"). Needed here: see the deviation below.
- Deviation, first acceptance criterion NOT met: `visit` still cannot be extracted, but for a different reason. Its block-bodied lambda now lowers; `seen.some((r) => r === role)` compares two `Role` OBJECTS. JavaScript compares them by reference; the translation would compare structurally (both spec 007 §5 counterexamples flip), and the recursive `Role` has no `BEq` instance (T-P0-29 decision), so the emitted Lean did not elaborate (`failed to synthesize BEq Record_Role`: lake build red for `PermissionProvenance`). Soundly, this is TSL-E303. `visit`: TSL-E214 → TSL-E303; `permissionProvenance` stays TSL-E217. Ways forward, both outside this task: change the fixture's comparison to the primitive key (as the test fixture does, which then extracts, is `partial_fixpoint` and evaluates), or a human decision to admit an identity-by-structure assumption (the fixture's domain argument: `resolveRoleGraph` forbids duplicate names).
- Acceptance / evidence:
  - failing first: with `packages/front/src` and `packages/translate/src` stashed, the new tests fail 31 of 53 (front `block-lambda`, `identity-wiring`, `throws`; translate `libcall-rows`, `alias-groups`); with the change all pass.
  - `pnpm vitest run packages/front packages/translate packages/tsir` → 51 files, 487 tests passed.
  - `node scripts/gen-tsir-goldens.mjs && node scripts/gen-corpus-lean.mjs`, then `--check` twice → 48 goldens / 97 corpus files byte-identical, both times. The corpus Lean is byte-identical to T-P0-29's (only `PermissionProvenance.sourcemap.json` and `manifest.json` changed: `visit` E214 → E303).
  - Per-module `lake build TsLeanCorpus.Apps.<M>`, 47 modules → 47 / 47 ok (log `scratchpad/permod-omp-front-30-1.log`); `lake build TsLeanCorpus` ok; `node scripts/check-lean-axioms.mjs TsLeanCorpus` → 50 files, 1788 declarations, clean (same as T-P0-29).
  - `pnpm check` → exit 0 (log `scratchpad/check-omp-front-30-3.log`; 111 files, 841 tests; the first two runs failed on my own mistakes, a missing type import and the front-hygiene rule against `.text ===`, both fixed; machine load was 60 → 15, no timeout failure).
  - `node scripts/check-plan.mjs`, `spec/scripts/check-registries|check-links|check-ccr` → ok (CCR-EL-146: spec README 1.148, EL-COMP-007 1.1, -008 1.11, -014 1.1 §6.3, -016 1.1).
  - Real-Lean `#guard`s (`packages/translate/test/block-lambda.test.ts`): block lambdas in map/reduce (early return, capture, loop and mutable local inside the lambda, nested lambdas, throw inside the callback stops the fold), reduce left-fold argument order (123 vs 321) and the empty array, slice (absent/negative/clamped bounds), concat, includes (NaN found) vs indexOf (NaN never found), and a `visit` variant over a diamond graph (`partial_fixpoint` through `monotone_reduceM`, `d` granted once through the first path). Expected values also confirmed under Node. A wrong guard fails (control).
- Census (`fixtures/apps`, 47 modules): functions extracted 92 → 92 (98 → 98 with the 6 constants), functions refused 67 → 67, types refused 29 → 29, manifest `refused` 96 → 96, `errorDiagnostics` 106 → 106, `partial_fixpoint` functions 10 → 10, `libCall` models in the corpus unchanged. One status/code change: `permission-provenance#visit` TSL-E214 → TSL-E303.
- Names the merged proofs mention: none changed (corpus Lean byte-identical).
- Findings for the reviewer, NOT fixed (each would change merged generated signatures or is outside scope):
  * `throws.ts` `collectDirect` walks only the `expr`/`return`/`let` positions of a function body: a call in an `if` condition or an assignment value, or an extCall there, is invisible to the thrown-type analysis (measured: completing the walk changes `throws: null` to unknown for 3 functions of `field-path-shape`, `label-lattice`, `security-label`, and one `simplify-policy` function back to null). Only lambda bodies are walked completely now. The translator closes the call graph for callees, which hides most of it.
  * A function-level assignment to a parameter (`function f(x) { x = x + 1 }`) is emitted as `x := …` on an immutable binder (Lean rejects it, loudly); refused for lambda parameters only.
  * `throw "neg"` (a string literal) in a function whose thrown type is `TslValue` emits `throwJs (JsString…)`, which does not type-check (needs a `TslValue.str` wrap); no corpus function throws a literal. The test fixture throws a record.
  * `.plan/TRACKER.md` untouched on the branch (protocol); `T-P3-08` will find R-Identity for `===`/`!==` and the write half of R-Capture already wired in `lower/expr.ts`.
- Open: none inside the scope; the `visit` decision above belongs to the reviewer/human.

### 2026-09-29 · omp-reviewer · review → done (approved with amended acceptance, merged ff-only)
- Decision: the delivered scope (block-bodied lambdas in expression position, reduce/slice/concat/includes/indexOf rows, callback shape from the checker signature, structural `recursiveDecl`, alias-in-recursive-group guard, R-Identity at `===`/`!==` as TSL-E303 and the write half of R-Capture as TSL-E302/E230) is correct and tested; the first acceptance criterion (visit extracts) is NOT met and, by the reviewer's amendment above, is moved to T-P0-32 (needs-human H-11: fixture change to a name comparison, or an explicit identity-by-structure assumption, or accept the refusal). T-P3-08's task file records that R-Identity for `===`/`!==` and the capture-write half already landed here. T-P2-EXIT now depends on T-P0-32..T-P0-35.
- E303 review (spec 007 §5): the refusal of `seen.some((r) => r === role)` is correct (two objects compared by reference in JS, structurally by `==` in the translation, and the recursive `Role` has no `BEq`). Census over the whole corpus, before vs after (`fixtures/golden/tsir/manifest.json`, `--check` on the rebased branch, twice): exactly ONE declaration changes status, `apps/permission-provenance.ts#visit` TSL-E214 -> TSL-E303; the 47 corpus Lean modules are byte-identical (92 functions + 6 constants extracted, 96 front-end refusals, 0 translator refusals, before and after). Over-refusal probe (scratch fixture, deleted): primitives, string-literal enums, aliases of primitives, `x === undefined/null`, `boolean|undefined`, `number|undefined` pairs, `a.name === b.name` stay extracted; `Role === Role`, `Plain === Plain`, `!==`, arrays, `Role === undefined` (typed non-option, nullness) behave as specified; `string | number` is refused earlier by TSL-E103 and a generic `T === T` by TSL-E122. No over-refusal found beyond what identity semantics require.
- UNDER-refusal found and FIXED by the reviewer (commit on this branch): `checkIdentityEquality` treated an `option` operand as a "nullness side", so `Role | undefined === Role`, `Plain | undefined === Plain`, and two `ReadonlyArray<number> | undefined` operands were accepted and lowered to a structural `==`. For arrays that is a SILENT wrong meaning (probe, real Lean: `arrOptOpt (some [1]) (some [1])` evaluates to `true`, JS `===` on two distinct arrays is `false`); for records it fails loudly in Lean (no `BEq`). Now only a literal `undefined`/`null` operand is exempt; two options (or an option and an object) need primitive payloads. New tests: `ownership-identity.test.ts` (3 cases, fail without the fix), fixture `optionalArrays`/`optionalRecord` in `identity-wiring.test.ts`. Corpus census unchanged (every corpus `===` on an option compares against `undefined`).
- Block-lambda semantics (probes + real Lean): return returns from the lambda (guard `blockEarly`), the body has its own scope (a shadowing `const k` in the lambda does not touch the outer `k`), assignment to a captured local or `x++` is refused (E302 / E215), assignment to the lambda's own parameter TSL-E230/E302 by name, a `throw`/`try` inside a callback feeds the enclosing function's thrown type and catch policy. Callback arity: zero-parameter, rest, optional, default-parameter and identifier-bound callbacks all keep the opaque external (probed in and out of recursive functions); rest-parameter detection through `SignatureFlags` works. Lean `#guard` perturbation: changing `digits [1,2,3]` from 123 to 124 and one `blockEarly` element makes `block-lambda.test.ts` fail (2 `error: Expression` at the perturbed lines), the control test fails on purpose; both restored.
- `reduce`: only `(f, init)` reaches the facade row; the no-initial-value form and a callback with a different arity lower to the opaque external whose thrown type is the unknown one (probe: `reduceNoInit` extracted with `throws = opaque unknown`), so removing the registry `throws: TypeError` for `reduce` drops no real throw (the empty-array TypeError exists only without an initial value; ECMA-262 §23.1.3.24).
- Findings the implementer did not fix, each classified (details and probes are in the new task files):
  * throws.ts walks only expr/return/let positions: a call in an `if` condition, assignment value or loop condition is invisible to the TYPED `throws` field (probe: `inCond`, `inAssign`, `inLoop` have `throws: null` while their callee throws a record). NOT silent wrong meaning by itself: the boolean `effects.throws` (effects.ts walks every field) is complete, the emitted Lean is `JsResult TslValue` and does not type-check against the callee's `JsResult Record_RecordCode` (loud). It is however a hole in the catch policy: `try { if (xs.find(..) !== undefined) .. } catch` is accepted (`throws: null`) while the same call in a `let` is refused TSL-E239, and TSL-E240 (two thrown types) is bypassed likewise. Filed as T-P0-33.
  * SILENT WRONG MEANING (pre-existing for expression lambdas, now also reachable through block lambdas): R-Capture's read half. `let k = 1; const f = (x) => x + k; k = n; return f(1)` extracts and emits `let mut k := 1; let f := fun x => .. k; k := n; f 1`; Lean evaluates `lateBlock 10 = 2`, JavaScript `11`. Same for the expression-bodied lambda. Only the write half (a lambda writing a capture) is refused. Filed as T-P0-34 (critical path).
  * SILENT WRONG MEANING (pre-existing, latent, not in the corpus): strict equality with an `option<number>` operand and a non-`undefined` other side lowers to Lean `==` on `Option JsNum`, whose NaN equality is `true` (`some NaN == some NaN`), JS `NaN === NaN` is `false`. Filed with the identity follow-up as T-P0-35 (critical path).
  * function-level `x = x + 1` on a parameter emits `x := ..` on an immutable binder and `throw "neg"` in a `TslValue`-thrown function emits `throwJs (JsString ..)`: both fail to elaborate in Lean (loud), not silent. Also seen: a zero-parameter callback in the opaque-external form emits `fun () => ..`, and a `return` inside a `try` body emits `tryCatch (do .. return ..) .. ; failModel` that does not elaborate (loud). Filed as T-P0-36.
- Gates re-run on the rebased branch (base `main` d8983ff): `pnpm vitest run packages/front packages/translate packages/tsir` -> 51 files, 487 tests passed; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests` ok; `check-lean-axioms` TsLean 1061 / TsLeanCorpus 1788 / TsLeanProofs 432, clean; `check-registries`, `check-links`, `check-ccr`, `check-dod-table`, `check-plan` -> 0; `gen-corpus-lean|gen-tsir-goldens|gen-lean-grids --check` twice each -> 0; per-module `lake build TsLeanCorpus.Apps.<M>` -> 47/47; `pnpm check` (implementer code, attempt 1, `../rev-pnpm-check-30-a1.log`, load 9 -> 53, 4m53s, exit 0, 111 files / 841 tests); after the reviewer identity fix: targeted vitest + `gen-* --check` re-run (below in the merge entry).
- Merge entry (reviewer): after the identity fix a second full `pnpm check` on the final branch tip -> exit 0 (attempt 2, `../rev-pnpm-check-30-a2.log`, load 24-30, 4m31s, 111 test files pass); new identity tests fail without the fix (3 failures with `identity.ts` stashed), `gen-corpus-lean` and `gen-tsir-goldens --check` unchanged. Merged ff-only into `main` (`a27d620`); follow-ups filed: T-P0-32 (needs-human H-11), T-P0-33, T-P0-34, T-P0-35 (critical-path), T-P0-36.
