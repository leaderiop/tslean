---
id: T-P0-58
title: "A bare block `{ … }` is spliced into its parent: a `let` that shadows an outer local outlives the block (the TSIR and the emitted Lean return the inner value)"
phase: P0
lane: front
status: done
owner: omp-front-58
claimed_at: 2026-09-30T13:00Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/lower/context.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/tsir-scope.ts"
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/test/lower-stmt.test.ts"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/front/test/scope.test.ts"
  - "packages/translate/src/**"
  - "packages/translate/test/**"
  - ".plan/phases/P0-front-end/tasks/T-P0-56-shadowed-local-ids.md"
  - "packages/tsir/src/version.ts"
  - "packages/tsir/test/**"
  - "fixtures/README.md"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: CCR-EL-163
---

# T-P0-58 — A bare block is spliced into its parent: a shadowing `let` outlives the block

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** critical-path
> **Found by:** the T-PS-10/12/11 review (omp-reviewer, 2026-09-30), while probing the SMT encoder's block scoping.

## Goal

A block statement nested in a statement list keeps its scope in TSIR: after the block, every local it declared is out of scope and an outer local it shadowed is visible again, in the TSIR, in the emitted Lean and in the SMT encoding.

## Why

`lowerStatement` (`packages/front/src/lower/stmt.ts`, `case SyntaxKind.Block: return lowerBlock(ctx, node)`) returns the block's statements to be spliced into the enclosing list, and a TSIR local id is the source name (`l:x`, EL-COMP-005 §5.1). So

```ts
export function bare(a: number): number {
  let x = 5
  { let x = 1; x = x + a }
  return x
}
```

lowers to `let l:x = 5; let l:x = 1; l:x := l:x + l:a; return l:x`, and `main` (6a3e321) emits

```lean
let mut x := (TsLean.JsNum.int 5)
let mut x := (TsLean.JsNum.int 1)
let add_1 ← TsLean.JsNum.add x a
x := add_1
return x
```

Node: `bare(2) === 5`; the emitted Lean returns `3`. This is a miscompilation (wrong value, not a refusal). Without shadowing, splicing is harmless, which is why no corpus function shows it. `if`/loop/switch bodies are nested TSIR blocks and are not affected (the SMT encoder restores shadowed bindings at those block exits since the T-PS-10 review).

## Instructions

1. Either lower a bare block that declares a `let`/`const` to a scoped TSIR form (for example an `if (true) { … } else {}` with a note, or a new statement kind if EL-COMP-005 allows one), or refuse it with a located code when one of its declarations shadows an in-scope local; a block that declares nothing may keep splicing. Decide with the translator and the SMT encoder in mind (both already handle `if` blocks) and record the decision.
2. Coordinate with T-P0-56 (shadowed bindings share one `LocalId`): if that task gives shadowing bindings distinct ids, this defect disappears with it; say so in both handoffs.
3. Regenerate goldens and corpus with the generators; list the changed declarations.

## Acceptance criteria

- [x] `bare` above: extracted TSIR keeps the scope (or is refused with a located code); if emitted, the Lean returns `5` for `a = 2` (Node-checked test)
- [x] a bare block without declarations still extracts as before (no golden change for it)
- [x] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30 · omp-reviewer · created
- Repro: `extractProgram` on the file above, then `translateProgram` (packages/translate/src/emit.ts) on `main` 6a3e321: the Lean shown. `node -e 'function bare(a){let x=5;{let x=1;x=x+a}return x}; console.log(bare(2))'` → 5.

### 2026-09-30 · omp-reviewer · still open after T-P0-54 (not fixed, not superseded)
- Checked at the T-P0-54 merge (rebased branch = `main` 36b138b + T-P0-54): T-P0-54 scopes the lowering's SYMBOL table per block (`withLocalScope`), but `lowerStatement` still returns a bare block's statements for splicing and ids stay per name, so the TSIR is unchanged; its new well-scopedness check (`packages/front/src/tsir-scope.ts`) accepts a second `let l:x` in the same list (it only checks that references are bound). T-P0-56 (distinct ids for shadowing bindings) would remove it; T-P0-54 does not.
- Current emission (T-P2-32 translator): the `let` shadow in the repro above now FAILS to elaborate (`mutable variable x cannot be shadowed` — loud), but the `const` shadow is **silent**:
  ```ts
  export function bareConst(a: number): number {
    const x = 5
    { const x = a * 2; if (x > 100) return x }
    return x
  }
  ```
  TSIR `let l:x = 5; let l:x = a * 2; if … return l:x; return l:x`, Lean `let x := 5; let x ← mul a 2 …; return x` → `bareConst(3)` = **6** in Lean, **5** in Node (`#guard` probe, reviewer scratch). Use this row (and `nestedBare`: `let s = 0; { let s = 10; { let s = 100; s += a } s += a } return s + a`, Node `nestedBare(1) = 1`, loud today) in the acceptance test. A cheap interim guard worth considering in the fix: `tsir-scope.ts` rejecting a `let` that rebinds an id already bound in the SAME statement list (JS forbids that redeclaration, so only splicing produces it).


### 2026-09-30T14:40Z · omp-front-58 · in-progress → review
- Decision (instruction 1, spec 005 §5.1, CCR-EL-163): **one `LocalId` per binding**, not a TSIR block statement. `bindLocal` issues `l:<name>` for the first binding of a name in a declaration and `l:<name>#<k>` (least free k ≥ 2, lowering order) for later ones; `beginDeclaration` restarts numbering per top-level declaration and per lowered function (mono instances, methods; `l:self` reserved). Bare blocks keep splicing: with distinct ids the spliced inner binding is no longer named by anything after the block. A block kind would have touched every consumer (translator, SMT, ownership, effects, DRT) and left T-P0-56's id conflation; per-binding ids fix both. Schema/kinds unchanged, `l:` form kept → `tsir/0` spelling kept; §8 paragraph added. **T-P0-59 interaction:** the only consumer that derived a name from an id's text (`localName` took the text after the last `#`, so `l:x#2`/`l:y#2` both became `«2»`) is fixed here; T-P0-59 should list numbered local ids among the changes since `tsir/0` when it states the accepted range. I did not bump the version.
- Validator (`tsir-scope.ts`): a second binding of an id anywhere in a declaration (same list = spliced shadow, nested, sibling, loop head/body, catch, lambda param, parameter) is a violation → internal error. Specs are checked as their own declaration (lowered in a separate context). Resolution-vs-checker: `localOf` maps the checker symbol to the unique id and the check proves that id is in scope, so an in-scope reference names exactly the binding the checker resolved (argument in the header comment; a regression is caught by the `annotate` test that forces a duplicate).
- Translator (`scoped-names.ts`, new): before emission each function's ids are rewritten in one §5.1-scoped walk: a binding keeps its source name unless a visible binding already has it, else its unique id (Lean `«x#2»`; `l:x#0…` if a later-issued id is visible over an earlier one). A binding of an id already visible (pre-T-P0-58 TSIR) is refused `TSL-E500`. `localName` now strips only `l:`. Result: sibling reuse emits exactly what it emitted before → **Lean corpus byte-identical**.
- Audit of per-name assumptions: `expr.ts` capture pre-filters (`outerNames` ×2) and the capture-write set stripped `l:` only → would have MISSED `x#2` captures (fixed with `localSourceName`); `receiver-mutation.ts` message fallback (`/^.*[:#]/`) fixed; translator `localName`/`ctx.locals`/`assignedOuterLocals`/loop state/catch binder all run on the renamed function; `callGraph`/`declUses` read raw ids (a numbered local callee no longer spells a module function: fewer false recursion edges, never more); effects `mutatesParams`, ownership (`local.ts`, `params.ts`, `exact.ts`, `identity.ts`), `gen.ts` are keyed by id (now per binding, no code change); SMT encoder keys env by id (the T-PS-10 `leaveScope` stays correct) and `smtName` of a numbered id is only used through `fresh` (counter-suffixed) — residual below; DRT/oracle/CLI use parameter ids only (never numbered).
- T-P0-56 folded in (dropped there, see its log): with one id per binding no id-keyed fact can merge two bindings (the validator guarantees distinctness on every extraction). Probes (scratch `p56probe/`, main 924cd8a vs branch): `innerOwned`/`innerEscape` (block record shadowing a parameter) main `ownedLocals:[l:o], borrowedLocals:[l:o]` (violates spec 007 §2 disjointness) → branch `owned [l:o#2]`, `borrowed [l:o,…]`; `innerWrite`/`aliasWrite` refused TSL-E314 on both (interior assignment policy, unrelated to ids); `lambdaLocal` extracted on both; `lambdaCaptureAndLocal` (lambda reads captured `t`, assigns its own block `let t`) main **TSL-E302 (by-name over-refusal)** → branch extracted and Node-checked. The by-name scan in `lowerLambda` is replaced by `assignedIdentifiers` + checker symbol ∈ enclosing locals (a superset of forms: logical assignment, destructuring, for-of heads). `ownership/captures.ts` untouched (`scanCaptureMutations` kept for its unit tests).
- Node-vs-Lean (`packages/translate/test/shadowing.test.ts`, real Lean, fresh Node run per row), 41 rows / 18 functions, all agree on the branch: bareConst(3)=5 (main Lean: 6, silent), bareConst(60)=120, bareLet(2)=5, bareLet(200)=201, nestedBare(1)=1, nestedBare(2000)=2100, blockThenOuter(4)=12, (150)=151, siblings(3)=13, (0)=1, (60)=120, ifShadow(5)=6, (500)=101, (-5)=-1, (0)=1, ifInit(1)=2, (3)=30, forShadow(4)=1006, (0)=1000, whileBody(3)=3, (200)=1010, whileBodyMut(5)=8, (0)=1, forOfBinding([1,2,3])=13, ([])=7, forOfBody([1,2,3])=0, ([1,60])=120, switchShadow(0)=10, (1)=21, (7)=2, (40)=30, catchShadow(0)=7, (50)=40, (5)=7, lambdaShadow([1,2])=109, ([])=101, lambdaParam(2)=11, lambdaCaptureAndLocal([1,2])=33, ([995])=1016, innerOwned({n:7},3)=7, ({n:7},60)=120. Failing-first on main 924cd8a: the Lean probe fails with `mutable variable … cannot be shadowed` ×9 (bareLet, nestedBare, siblings, ifShadow, forOfBody, switchShadow) and the `bareConst(3) = 5` guard fails (Lean 6); the control test (`bareConst(3) = 6` rejected) passes on the branch.
- Census: TSIR goldens change in 8 functions only, ids of later same-name bindings (+ ownership lists split per binding): combining-algorithms `denyOverrides` (l:r#2), decision-fold `evalNode` (l:hit#2), field-path-project `grantsWhole` (l:tail#2), ledger-service `applyCredit` (l:a#2; escapingLocals `l:a`→`l:a#2`, the lambda param that escapes), matcher-eval `evaluateMExpr` (l:v#2, l:v#3), predicate-tree `evalTree` (l:c#2/#3, l:r#2/#3, l:results#2/#3; escaping + `l:c#2`,`l:c#3`), `evalTreeDirect` (l:c#2/#3), simplify-policy `simplify` (l:child#2, l:flattened#2, l:simplified#2; escaping + those three). No status, diagnostic or assumption change. `lean/TsLeanCorpus/**` byte-identical (129 files) → proofs untouched, per-module 47/47 not re-run (no generated Lean change).
- Acceptance: `pnpm vitest run packages/translate/test/shadowing.test.ts` → 6 passed; `packages/front/test/scope.test.ts` → 25 passed (8 new, each fails on main); `pnpm check` → exit 0 (21 steps, 3877 tests; load ≈ 3–4); `pnpm tsc -p packages/tsconfig.json` → 0; `gen-tsir-goldens --check` ×2 → 48 byte-identical; `gen-corpus-lean --check` ×2 → 129 byte-identical; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests tsl-oracle` → 0 (233 jobs); `check-lean-axioms` TsLean/TsLeanCorpus/TsLeanCorpus.Oracle/TsLeanProofs → clean; `check-registries`/`check-links`/`check-ccr` → 0; `check-plan` → 0 (touch-overlap warnings with T-P0-59/T-P3-11 on goldens/spec 005/README, expected: regenerate on rebase).
- Deviations: touches extended (context.ts, module.ts — 3 lines, T-P0-59 also touches it for the version literal —, expr.ts, receiver-mutation.ts, tsir-scope.ts, translator src/test, two test harnesses that lowered several declarations in one context: now `beginDeclaration` per declaration, T-P0-56 task file). The `switch` probe of the fixture ends its case in `return`: a `case …: break` in a switch that is NOT inside a loop is refused `TSL-E230 break outside a loop` (found here; T-P0-52 fixes it with the other switch terminators).
- Residuals: (1) SMT `smtName` is not injective (`l:x#2`→`l_x_2`, like `l:x_2`); declared names are counter-suffixed so only a parameter named like `x_2_7` can collide with a fresh name — pre-existing class, loud (duplicate `declare-const` is a Z3 error), recorded not fixed. (2) A value-position `x++` etc. remain T-P0-52.

### 2026-09-30T15:40Z · omp-front-58 · review (rebased onto main 05e5d3d, T-P0-59) — version decision
- Rebased onto `main` 05e5d3d (T-P0-59 merged: `tsir/0.1`, strict decoders, spec 005 §8.1/§8.2). Conflicts only in the Change History cells (spec 005 → revision 1.9, spec/README → 1.164, both histories kept); `module.ts` auto-merged (takes `SCHEMA_VERSION`).
- **Decision (orchestrator request): `tsir/0.2`, not format-neutral.** The numbered ids are a new spelling of `LocalId`: the pre-T-P0-58 translator's `localName` took the text after the last `#` (`l:x#2` and `l:y#2` → `«2»`), and `tsir/0.1`'s §5.1 said a `LocalId` "is spelled from the source name", so a `tsir/0.1` consumer would silently misread a new document. Consumers that parse ids (git grep over packages/*/src, scripts): translator `localName` (fixed: strips only `l:`), front `expr.ts` capture pre-filters and `receiver-mutation.ts` message fallback (fixed: `localSourceName`), SMT `smtName` (maps `#`→`_`, used for parameters, never numbered, and counter-suffixed fresh names), `reify.symbolForParam` (parameters only); DRT/oracle/CLI use parameter ids only. `SCHEMA_VERSION = "tsir/0.2"`, `TSIR_0_1` added, accepted range `tsir/0.2`, `tsir/0.1`, `tsir/0` (`packages/tsir/src/version.ts`), §8.1 row, §8.2 range and a lossless-reading bullet.
- **Why 0.1 stays in the range (lossless):** same schema, so a 0.1/0 document decodes and re-encodes byte-identically (tested on the sample and all 48 goldens under the three spellings); its meaning is kept because §5.1 now states that in an earlier-spelling document a repeated id shadows (the old rule), and the translator no longer refuses such a document (`TSL-E500` dropped): `scoped-names.ts` names the inner binding apart (`l:x#0` → `«x#0»`, a spelling the front-end never issues), so the Lean means what the document states (test: "a repeated id of an earlier spelling … keeps its meaning"). A 0.1 document that spliced a shadowing bare block states the spliced scope; that loss is its producer's, as §8.2 already says for the dropped receiver.
- Sample: `sample.tsir.json` regenerated (`tsir/0.2`, now carries an `l:x#2` binding); goldens: only `manifest.json` `schemaVersion` changes on top of the 8 functions listed above; corpus Lean byte-identical (129 files).
- Re-run after rebase (load average ≈ 140 during the run): `pnpm check` → exit 0 (3957 + 7 tests); `pnpm tsc -p packages/tsconfig.json` → 0; generators `--check` ×2 → 48 / 129 byte-identical; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests tsl-oracle` → 0 (233 jobs); `check-lean-axioms` ×4 → clean; spec gates → 0 (160 CCRs); `check-plan` → 0.

### 2026-09-30T03:45Z · omp-reviewer · review → done (approved, merged)
- Rebased onto `main` 18b3229 (T-P3-11 landed meanwhile): change-history cells renumbered — spec/README revision **1.165** (was 1.164, taken by T-P3-11), EL-COMP-005 revision **1.10** (was 1.9); the README entry cites EL-COMP-005 1.10. CCR-EL-163 unique (main + every `tsl/*` branch: T-P0-52 164, T-PS-15 165, T-P2-10 166). Goldens, corpus and `sample.tsir.json` regenerated with the generators after the rebase (no hand merge).
- (a) Miscompile gone. Reviewer harness (extract → `moduleText` → real Lean `#eval`, fresh Node per row): `bareConst(3)=5`, `(60)=120`; 17 own shapes, 25 rows, all agree once emitted: lambda capturing the outer binding then a block shadow calling it (104), closures made per iteration over a shadowed per-iteration `const` (1033, 1000), `for (let i…)` closure (12), `catch {}` + handler `const e` shadow (2, 53), switch body without braces (`case 0: const r = 10`, one switch scope: 10, 9), parameter shadowed by a block `let` (5), lambda parameter shadowing the parameter (11), nested lambdas binding the same name (15), lambda-local shadow (34), loop mutating an outer `s` with an inner shadowing `s` mutated in a nested `if` (0, 4), `for…of` binding named like an outer mutated local (1, 200), triple nested bare blocks (19), inner binding captured by a lambda (701), shadowed local lambda called in and after the block (35). Loud, not silent: `switchTdz` (a later case reading the switch-scoped `const`, a TDZ `ReferenceError` in Node) → `TSL-E213`; labelled bare block → `TSL-E236`; `catchOuterE`/`finallyShadow` → translator `TSL-E505` (try assigns an outer local); zero-parameter lambdas fail to elaborate (T-P2-38, known).
- (b) Version: `tsir/0.2` is right (§8.2): the id spelling of later bindings is new and the pre-T-P0-58 `localName` read `l:x#2` as `2`. Consumer audit (git grep `#`, `split`, `lastIndexOf`, `l:` regexes over packages/*/src and scripts): remaining parsers were `translate/src/backward.ts` (`replace(/^.*[/#]/, "")` on `let` ids and assignment targets: `l:x#2` and `l:y#2` both `2`; test-only today, T-P3-05 v0) — **fixed by the reviewer** (forward naming rule on the `withEmissionNames` function, test); `smt/src/reify.ts` `evalExpr` by-name fallback (parameters and `__result` only: a spec replay has no lambda case, an unknown name is an `EncoderBug`, loud); `sourcemap.ts`, `oracle.ts`, `funs.ts`, `exact.ts`, generators: `v:`/`t:`/`x:` ids only. Lossless 0.1 reading probed with main's own `tsir/0.1` extraction of the shadowing fixture (repeated ids in 17 functions) loaded by the branch translator: every non-spliced function agrees with Node (26 rows), the spliced bare blocks follow the document (`bareConst(3)` = 6, the producer's loss, §8.2). One defect found and **fixed by the reviewer**: a THIRD binding of a repeated id (`nestedBare`, `siblings`) took the first binding's Lean name back (the second overwrote the first's environment entry) → `mutable variable s cannot be shadowed` (loud). `scoped-names.ts` now keeps the hidden binding's name taken; test "a third binding of a repeated id…". Ownership/effects are producer-computed facts read as stated; the SMT encoder restores shadowed bindings by id (T-PS-10); the oracle/DRT use parameter ids only.
- (c) Ownership disjointness: 96 corpus functions with facts, 0 overlaps among owned/borrowed/escaping (branch goldens); shadowing and reviewer fixtures: 36 functions, 0 overlaps.
- (d) Census after the rebase (per function vs `main`): 8 functions only (denyOverrides, evalNode, grantsWhole, applyCredit, evaluateMExpr, evalTree, evalTreeDirect, simplify) + `manifest.json` `schemaVersion`; `lean/` and `proof/` byte-identical to `main`.
- (e) T-PS-16 is loud: `planQueries` over a function with parameters `x_2_1…x_2_12` and a local `l:x#2` declares `l_x_2_3` twice; `solveQueries` → `unknown` "solver error: invalid declaration, constant 'l_x_2_3' … already declared" (both queries). Z3 (z3-solver) throws on a duplicate constant, and on an ambiguous reference to same-named constants of two sorts. Not a soundness hole; precision follow-up only.
- New finding (pre-existing, not T-P0-58): a translator temporary can take a source local's name — `const add_1 = 100; const b = a + 1; return add_1 + b` emits `let add_1 ← add a 1` over the source `add_1`: Node 102, Lean 4, silent. Filed **T-P2-40** (critical-path). No corpus local matches the pattern.
- Gates (rebased branch, reviewer fixes included): `pnpm check` → exit 0 (21 steps, 4006 + 7 tests; load 5.3 → 15.4); `pnpm tsc -p packages/tsconfig.json` → 0; `gen-tsir-goldens --check` ×2 → 48 byte-identical; `gen-corpus-lean --check` ×2 → 129 byte-identical; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests tsl-oracle` → 0 (233 jobs); `check-lean-axioms` TsLean/TsLeanCorpus/TsLeanCorpus.Oracle/TsLeanProofs → clean; `check-registries`/`check-links`/`check-ccr` (161)/`check-dod-table` → 0; `check-plan` → 0.
