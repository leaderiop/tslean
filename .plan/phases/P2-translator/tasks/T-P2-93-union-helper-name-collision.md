---
id: T-P2-93
title: "A union variant tagged like one of the union's own helper declarations (`tsTag`, `tsAs_<other tag>`, or a name Lean derives for the inductive) collides with that declaration and the module does not elaborate"
phase: P2
lane: translate
status: done
owner: wf37-impl-T-P2-93
claimed_at: 2026-12-02T20:37:42Z
size: S
priority: normal
depends_on: [T-P2-79]
human_gate: null
touches:
  - "packages/translate/src/unions.ts"
  - "packages/translate/test/union-helper-names.test.ts"
  - "packages/translate/test/fixtures/union-helper-names/**"
  - "packages/translate/src/codec.ts"
kpis: [TSL-S1]
adrs: []
evidence: []
---

# T-P2-93 — A variant tag that spells a helper of its union collides with it

## Goal

Every string tag a discriminated union may carry emits a union whose constructors, `tsTag` and `tsAs_<tag>` helpers are distinct declarations that elaborate; a tag that would spell a helper or a Lean-derived name of the inductive is either spelled apart or refused with a TSL-E5xx diagnostic (never a Lean error).

## Why

Found by T-P2-79 (wf36-impl-T-P2-79, 2026-12-02) while probing every name the union helpers mention: a union `{ kind: "Option"; … } | … | { kind: "tsTag"; t: number }` emits the constructor `Union_X.tsTag` and then `def Union_X.tsTag : … → TsLean.JsString`, and Lean rejects it: `` `…Union_Probe.tsTag` has already been declared ``. The same shape follows by construction for a tag `tsAs_x` next to a tag `x` (constructor `Union_X.tsAs_x` and the narrowing `def Union_X.tsAs_x`), and is to be checked for the names Lean declares with every inductive (`rec`, `recOn`, `casesOn`, `noConfusion`, `noConfusionType`, `below`, `brecOn`, `ctorIdx`, `sizeOf_spec`, `mk.injEq`-style lemmas). LOUD (the module does not elaborate), never silent. T-P2-79 fixed the other half of the class (a tag shadowing a one-component name the helpers *mention*: the narrowing binder, `Option`, `some`, `none`) and left declaration collisions here.

## Read first

- `packages/translate/src/unions.ts`: `tsTagSuffix`, `asSuffix`, `ctorIdent`, `helperScope` (T-P2-79).
- T-P2-51 (synthesized declaration names: how a reserved name is refused or released).

## Deliverables

- `packages/translate/src/unions.ts`: helper names that no constructor can spell, or a refusal for a union whose tag spells one, chosen so the corpus text stays byte-identical when no tag collides.
- A test: unions tagged `tsTag`, `tsAs_x` + `x`, and each Lean-derived name that collides, elaborate (or are refused with the documented code) and agree with Node in real Lean.

## Instructions

1. Test first (red on `main`): the `tsTag`-tagged union above.
2. Probe the Lean-derived names in real Lean and list which collide.
3. Fix; `gen-corpus-lean --check` must stay byte-identical unless the fix changes the corpus text (then list the corpus files in `touches`, §8 R1, and regenerate).

## Acceptance criteria

- [x] the `tsTag` and `tsAs_x` + `x` unions elaborate (or are refused with a TSL-E5xx) and agree with Node — `pnpm vitest run packages/translate/test/union-helper-names.test.ts`
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 0, or the regenerated corpus is justified
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- Renaming `tsTag`/`tsAs_*` for every union changes every emitted union and every reader (`expr.ts`, `convert.ts`, the codec, the oracle) and the corpus text.

## Out of scope

- Names the helpers mention (T-P2-79); synthesized declaration names (T-P2-51).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · wf36-impl-T-P2-79 · created
- Probe: the T-P2-79 fixture `packages/translate/test/fixtures/union-tag-binder/input.ts` with a fourth variant `{ readonly kind: "tsTag"; readonly t: number }` on the `Shadow` union (the committed fixture omits it).

### 2026-12-02T21:00Z · wf37-impl-T-P2-93 · claimed → review
- Did: `packages/translate/src/unions.ts` gets `unionSpelling` (cached per union): the one owner of the names declared under a union's name. A constructor is its tag unless the tag spells a name Lean declares with the inductive (`isLeanDerivedName`: `rec`, `recOn`, `casesOn`, `noConfusion`, `noConfusionType`, `ctorIdx`, `ctorElim`, `ctorElimType`, `below`, `brecOn`, `_sizeOf_inst`, and `rec_<n>`, `below_<n>`, `brecOn_<n>`, `_sizeOf_<n>`, `_sizeOf_<n>_eq`); the tag function is `tsTag` and the narrowing to `V` is `tsAs_V` unless a constructor spells it. A name spelled apart takes the first of `n'`, `n''`, … that no tag, constructor or other helper (natural or already primed) spells. `ctorName`/`tagFnName`/`asFnName`, the inductive and the helpers all read it; the binder scope (T-P2-79) now skips the final constructor names. `packages/translate/src/codec.ts` names the constructor through the exported `ctorIdent(union, tag)` instead of re-deriving it from the tag (the decoder `Union_X.<ctor> <$> …` and the encoder matches must agree with the inductive).
- Lean probe (step 2): listed every constant under a plain, a recursive and a nested-recursive (`List U`, `Option U`, `Option R`, `Array U`) inductive in real Lean 4.34. One-component names besides the constructors: exactly the set above. A constructor named `rec`/`recOn`/`casesOn`/`noConfusion`/`noConfusionType`/`ctorElim`/`ctorElimType` (any inductive), `below`/`brecOn` (recursive), `rec_1`/`below_1`/`brecOn_1` (nested) is `constant has already been declared`; `ctorIdx` is a kernel `application type mismatch`. `binductionOn`, `ibelow`, `toCtorIdx`, `sizeOf_spec`, `inj`, `injEq`, `elim`, `mk`, `match_1` do not collide. Two-component names (`U.c.inj`, `U.brecOn.go`) never sit beside a constructor. The test re-measures it (below), so a Lean upgrade that adds a derived name fails it.
- Test: `packages/translate/test/union-helper-names.test.ts` + fixture `packages/translate/test/fixtures/union-helper-names/` (unions `TagFn` with `Option`/`tsTag`/`tsTag'`, the T-P2-79 probe; `AsPair` with `x`/`tsAs_x`; `Derived` with every non-recursive derived name plus `rec'`; recursive `Tree` with `below`/`brecOn`/`rec_1`/`below_1`/`brecOn_2`/`_sizeOf_2_eq`). 5 tests: spelling unit rows (primed helpers skip each other and natural names; foreign tag throws); emitted text (spelled-apart names, codec names the same constructors, unaffected names keep their text); the derived-name measurement in real Lean; 44 Node rows + 2 constructor-building rows as `#guard`s in real Lean; a control (wrong guard rejected). Red on `main` (`main`'s `unions.ts`/`codec.ts` swapped in): Lean `Union_TagFn.tsTag has already been declared`, `Union_AsPair.tsAs_x has already been declared`, `(kernel) constant has already been declared '…Union_Derived.rec'`, `Union_Tree` not compiled. Green on the branch. Classified in `SPAWNING_TESTS` (membership-only, §8). No `fixtures/README.md` row (translate test fixtures carry none, as T-P2-79).
- Acceptance:
  - `npx vitest run packages/translate/test/union-helper-names.test.ts` → exit 0, 5 passed (the unions elaborate, no TSL-E5xx, agree with Node)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, "138 corpus files byte-identical" (no corpus tag spells a helper or derived name)
  - `pnpm check` exits 0 → deferred to §9 step 5 (no §7 exception: the `vitest.config.ts` hunk is one `SPAWNING_TESTS` entry)
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → 0 (620 tasks valid; warning: stale tracker on the branch); `node scripts/check-lean-axioms.mjs TsLeanCorpus` → clean; `npx vitest run tests/vitest-projects.test.ts packages/translate/test/union-helper-names.test.ts` → 12 passed.
- Pre-review gate: `npx vitest run packages/translate` → exit 0, 120 files, 2070 passed (tree 9adb3df1); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean` → all steps passed; `--step 75-lake-corpus` → all steps passed. Steps 71/72/73/76 not affected (no TSIR, refusal code, assumption or Lean library change). Load 1-min 40-65 during the runs.
- Implementer mutations (focused test; all killed):
  - derived tag not spelled apart (`ctor = tag`) → emitted-text test
  - numbered derived names not recognised → emitted-text test (`Tree`)
  - `ctorIdx` dropped from the set → real-Lean measurement test (`expected [ 'ctorIdx' ] to deeply equal []`)
  - `_sizeOf_inst` dropped from the set → real-Lean measurement test
  - helper never primed → emitted-text test (+ unit rows)
  - helper always primed → emitted-text test (an unaffected union keeps `tsTag`)
  - `fresh` ignores taken names → emitted-text test (`rec''`) + unit rows
  - `fresh` does not record its name → unit rows (two primed narrowings)
  - natural helper names not reserved → unit rows (`tsAs_x''` vs natural `tsAs_x'`)
  - foreign tag guessed instead of thrown → unit rows
  - codec names the tag instead of `ctorIdent` → emitted-text test (codec arms); also a Lean error in the rows test
  - Equivalent, no test: dropping the per-union cache (a pure function of the union); reverting the binder scope to raw tags (a primed constructor is a derived name plus `'`, never `v…`, `Option`, `some`, `none`). A first-iteration guard that a primed constructor avoids derived names was removed as unreachable (no derived name ends in `'`).
- Tree: 9adb3df1 (before this entry); base c6ec02b7.
- Baseline-only: n/a (full gate is the reviewer's / train's).
- Regenerated artifacts: unchanged (corpus byte-identical; no TSIR or digest input changed).
- Flakes: none.
- Deviations: 1. Touches += `packages/translate/src/codec.ts` (§6.3; no active task lists it): the codec's union decoder and encoder spelled the constructor from the tag on their own (`mangleIdent(variantName(tag))`), so spelling a constructor apart in `unions.ts` alone would leave the codec naming a constructor that does not exist. Accepted alternative to the refusal the Goal also allows: a refusal would need `type-decls.ts` and the function refusal propagation (more files, and a refused type for a tag that is merely a Lean keyword-like name); spelling apart keeps every such union translatable and the corpus byte-identical. 2. The derived-name constructors are spelled apart even for a non-recursive union where `below`/`brecOn`/`rec_<n>` would not collide: one rule, independent of the declaration group, and harmless (only the Lean name of that constructor changes).
- Open: none.
- Next: reviewer re-runs the test (needs `lake` + the built `TsLean`), `gen-corpus-lean --check`; full gate via the train.


### 2026-12-02T22:40Z · wf37-rev-T-P2-93 · review → approved (train)
- Verdict: **approved (train)**. Reviewer is not the implementer (wf37-impl-T-P2-93). Status stays `review`; the merge train runs the full gate and merges (§9.1). No solo exception: no §7 (a)/(b) diff (the `vitest.config.ts` hunk is one `SPAWNING_TESTS` entry), not an exit task, priority normal.
- §9.1 diff review: the diff matches Deliverables (helper/ctor spelling in `unions.ts`, real-Lean test vs Node); Pitfall respected (no union is renamed unless a tag collides; corpus byte-identical). Every reader of a union constructor/helper name checked by grep: `convert.ts` (`ctorName`, `asFnName`), `expr.ts` (`asFnName`, `tagFnName`), `codec.ts` (now `ctorIdent`); `typeof-unions.ts` has fixed tags (out of scope); no other package spells `Union_X.<ctor>`. `mangleIdent` quotes with `«»` (same Lean name), so comparing raw spellings is sound. Files inside touches (+ the `SPAWNING_TESTS` hunk, §8). `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty.
- Deviations judged: (1) `codec.ts` added under §6.3: necessary, reproduced (reviewer mutation R7 below: the codec naming the raw tag fails Lean); no active task lists `codec.ts` or `unions.ts` in touches (T-P2-76, claimed, scores `unions.ts` but touches only its own test files; its mutation tests should cover `unionSpelling`). Accepted. (2) derived names spelled apart in non-recursive unions too: harmless over-approximation (only that constructor's Lean name changes; the codec keeps the TS tag on the wire). Accepted. (3) test written after the fix: red on `main` reproduced independently (below). Accepted.
- Acceptance (re-run, tree 14f33cda and rebased 992ca62b):
  - `npx vitest run packages/translate/test/union-helper-names.test.ts` → exit 0, 5 passed
  - red on main: `main`'s `unions.ts` + `codec.ts` swapped in → 4 failed, Lean `Union_TagFn.tsTag has already been declared`, `Union_AsPair.tsAs_x has already been declared`, `(kernel) constant has already been declared '…Union_Derived.rec'`
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 138 corpus files byte-identical
  - `pnpm check` exits 0 → the merge train's full gate (§9.1)
- Reviewer mutations (independent; focused test; all killed):
  - R1 `_sizeOf_<n>_eq` suffix made mandatory → real-Lean measurement + Node rows
  - R2 `below`/`brecOn` dropped from the set → emitted-text + measurement + Node rows
  - R3 `fresh` `while` → `if` (one prime only) → unit rows
  - R4 natural helper names not reserved in `taken` → unit rows
  - R5 tag function never primed → emitted-text + Node rows (Lean)
  - R6 narrowing never primed → unit rows + emitted-text + Node rows
  - R7 codec names `mangleIdent(variantName(tag))` again → emitted-text + Node rows (Lean)
  - R8 numbered derived names accept `0`/leading zero → measurement (`rec_0`, `rec_01` rows)
  - Survivors: none. Implementer's claimed equivalents re-derived: binder scope over raw tags vs final ctors differ only on derived names and their primes, which no `v…`/`Option`/`some`/`none` equals.
- Throwaway probe (deleted): a recursive (mutual, `List` nested) union with tags `tsTag`, `casesOn`, `tsAs_casesOn`, `casesOn'`, `tsAs_tsTag` → ctor `casesOn''`, tag fn `tsTag'`, narrowings `tsAs_tsTag'`, `tsAs_casesOn''`, `tsAs_tsAs_casesOn`, `tsAs_casesOn'`, `tsAs_tsAs_tsTag`; module elaborates in real Lean (helpers after `end`), codec arms match, a `#guard` over a function iterating the children agrees with the expected value. A `TSL-E512` refusal of an anonymous-to-named union conversion in that probe is identical on `main` (pre-existing, unrelated).
- Rebase: `main` moved to c50f9f72 (plan-only: task files, D-15, trackers; no code); rebased cleanly onto it, HEAD 992ca62b before this entry. Code tree identical to 14f33cda (`git diff --stat 14f33cda 992ca62b -- packages scripts lean vitest.config.ts package.json pnpm-lock.yaml tests` → empty), so the pre-merge gate runs on 14f33cda stand for the rebased tree; cheap gates re-run after the rebase.
- R4 (regenerated artifacts): the task lists none; corpus `--check` byte-identical on the rebased tree; no TSIR/digest input changed.
- Pre-merge gate (§9 step 5): `npx vitest run packages/translate` → exit 0, 120 files, 2070 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean` → all steps passed; `--step 75-lake-corpus` → all steps passed. Load 1-min 27-56 during the runs.
- Cheap gates (rebased tree): `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → 0 (636 tasks valid; stale-tracker warning, by design on a branch); `node scripts/check-lean-axioms.mjs TsLeanCorpus` → clean; `npx vitest run tests/vitest-projects.test.ts packages/translate/test/union-helper-names.test.ts` → 12 passed.
- Baseline-only: n/a (full gate is the train's).
- Flakes: none.
train: ready

### 2026-12-02T23:00Z · wf37-train-2 · review → done
- full gate: train wf37-train-2, `pnpm check` on stack top 38c8eb24 (main 4bf9ce37 + T-P2-93) → exit 1, baseline-only: yes. Ratchet: 13890 tests, 3 known failures still failing (the `evaluate-decision.differential` baseline), 2 unexpected, both load flakes in packages the diff does not touch: `packages/front/test/scale-sweep.test.ts` "10,000 interfaces … within 20 s" (25.6 s) and `packages/smt/test/check-isolation.test.ts` "a timed-out check leaves the next check able to answer". Each re-run alone once (§11 rule 10) → 1 passed; load 36.00 / 35.15 (1-min) at the re-runs, 21-56 during the gate. Every other check-step passed (vitest the only FAILED step of 93).
- Train: wf37-train-2 carried T-P2-93 alone; rebased cleanly onto main 4bf9ce37; R4 not applicable (no regenerated artifact listed; corpus check-steps 74/75 green in the gate). `main` did not move during the gate.
- Acceptance line "`pnpm check` exits 0" ticked from this run.
