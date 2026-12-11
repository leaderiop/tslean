---
id: T-P2-54
title: "Two emissions that do not elaborate instead of a refusal: a method of a class refused TSL-E107 is extracted against the missing `Record_<Class>`, and a `switch` on a data-class union's `_tag` projects the narrowed field from the union (`e.n` on `Union_X`)"
phase: P2
lane: translate
status: done
owner: wf43-impl-T-P2-54
claimed_at: 2026-12-11T11:59:38Z
size: M
priority: normal
depends_on: [T-P2-50]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/refused-owner.test.ts"
  - "packages/front/test/fixtures/refused-owner/**"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: null
---

# T-P2-54 — Lean elaboration errors standing in for refusals (class methods, data-class union narrowing)

> **Status:** `done` · **Size:** M · **Lane:** translate · **Priority:** normal
> **Found by:** T-P2-50 (claude-impl-p250, 2026-09-30), while writing its Node-vs-Lean rows. Both are LOUD (the module does not elaborate), never silent, and independent of property names.

## Goal

Every declaration the pipeline reports `extracted` elaborates in Lean. What it cannot emit is refused with a located, registered code.

## Why (measured, real pipeline, on the T-P2-50 branch)

1. **A method of a refused class.** Types pass 4 (`collectTypeDecls`, `packages/front/src/types.ts`) refuses every class that is not an Effect data or service class (TSL-E107, "classes are outside v0 records"), but `lowerClass` (`packages/front/src/lower/module.ts`) still extracts its methods, and the translator emits them as `def «Named.m» {ε : Type} (self : Record_Named) …` against a `Record_Named` that no module declares:

   ```ts
   export class Named {
     readonly a!: number
     m(): number { return 2 }
   }
   ```

   outcome `Named` `extracted`, `Named.m` `extracted`, diagnostic TSL-E107 on `Named`; the emitted module fails with `unknown identifier 'Record_Named'`. (`lean/TsLeanCorpus/Apps/*.lean` hold `self : Record_PNode` methods of records that DO exist; the gap is the refused-class case.) A method whose `self` type is refused must be refused too (TSL-E217, the dependency code, or the class's own code), located.

2. **A `switch` on a data-class union's tag.** With `Plain`/`Other` two `Data.TaggedError` classes and `type Booms = Plain | Other`:

   ```ts
   export const boomN = (e: Booms): number => {
     switch (e._tag) {
       case "Boom": return e.n
       case "Bam": return -e.n
     }
   }
   ```

   emits `if ((Union_Booms.tsTag e) == …) then return e.n …`: `e` is narrowed to the CLASS record (`t:…#Plain`), not the union's variant record (`t:…#BoomsBoom`), so the translator does not recognize the narrowing and projects `n` from `Union_Booms` (`Invalid field 'n'`). Same with a ternary `e._tag === "Boom" ? e.n : -e.n`, and with two classes of different fields (`{ n }` / `{ m }`). Either map the class-record narrowing onto the variant (the variant record and the class record have the same fields minus `_tag`) or refuse, located.

## Instructions

1. Refuse a method (and any declaration) whose parameter/`self` type is a refused class, located; add the case above as a row.
2. Make a tag-narrowed data-class value read its variant's fields (`match e with | .Boom v => v.n`, as for a plain `_tag` union), or refuse with a located code; rows against Node in real Lean for `switch` and the ternary.
3. Tests red on main; the corpus stays byte-identical unless a corpus declaration changes (then regenerate with the generators and the verify digest).

## Acceptance criteria

- [x] every row agrees with Node in the real Lean compiler, or is refused with a located code
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`
- [x] `pnpm check` exits 0 (merge train wf43-train-11 full gate)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30 · claude-impl-p250 · created
- Found writing the T-P2-50 rows: `classes.ts#Named` (methods extracted, `Record_Named` undeclared) and a data-class union `switch` (`boomN`), both with plain names — neither is a name-from-text bug, so T-P2-50's rows avoid them (TSIR-level class assertions; a tag switch returning constants).

### 2026-09-30 · claude-reviewer-p250 · todo → todo (extended)
- Two more emissions that do not elaborate, found by the T-P2-50 review probes (plain `kind` unions, no data classes, independent of keys), both LOUD: (3) a union's common field read without narrowing, `u.x` (and `u["x"]`) with `type U = { kind: "a"; x: number } | { kind: "b"; x: number }`, emits the projection `u.x` on `Union_U` (`Invalid field 'x'`); (4) an object literal whose tag is a union-typed value, `const t: "a" | "b" = …; const u: U = { kind: t, x: n }`, is built as the synthesized `Shape_kind_x` record and passed where `Union_U` is expected (`Application type mismatch`). Either emit them (a `match` over the variants; a `match` on the tag value) or refuse, located; rows against Node in real Lean. Not in T-P2-EXIT's depends_on (loud, not a divergence class).

### 2026-12-11T13:40Z · wf43-impl-T-P2-54 · in-progress → review
- State on main when claimed (measured with the fixture below, real Lean): items 1, 3 and 4 no longer emit Lean that does not elaborate — later tasks made the translator refuse them, each located at the declaration's span (translation outcome `span`) with a registered code: `Named.m` TSL-E507 ("uses the type Named, which is not a declaration of the translated program"), `u.x` / `u["x"]` TSL-E500, `{ kind: t, x: n }` TSL-E512. Item 2 still emitted `e.n` on `Union_Booms` / `Union_LR` (`Invalid field 'n'`), for `switch`, the ternary, classes of different fields, a call that takes the class (`plainN(e)`), a conversion back to the union (`twice(e)`), the tag read (`e._tag`), a union field path (`h.e`) and an optional union.
- Did (item 2, `packages/translate/src/expr.ts`): `variantNarrowing` falls back to a new `classNarrowing` when the use type is no variant record: a record that holds the union's tag field as one of its tags and otherwise has exactly that variant's fields (names, optionality, Lean types) is the CLASS record the checker narrowed to. The value is narrowed through the union's `tsAs_<tag>` (a wrong narrowing a model failure, as for every variant narrowing) and rebuilt as that record (`({ _tag := "Boom", n := e_Boom.n } : Record_Plain)`), so every reader sees the type the TSIR says. One change covers the three narrowing sites (a local, an optional local, a union field path). Anything else is no narrowing (unchanged emission).
- Deviation (item 1, for the reviewer): no front-end change. Refusing every method of a plain class in `lowerClass` (tried: TSL-E217 at the method) broke 4 front files outside touches whose contract is the TSIR class lowering (`class-partial-method-refusal.test.ts` T-P0-70, `lower-module.test.ts`, `this-parameter-declaration.test.ts` T-P0-71, plus `literal-node-text.test.ts`'s TSIR class assertion), while the translator already refuses each such method, located at the method (TSL-E507, span 5:3), and emits no `def`. The Goal (every emitted declaration elaborates; what cannot be emitted is refused, located, registered) holds; the rows pin it. `useNamed(x: Named)` (a parameter of the class's instance type) is NOT refused: the type mapper maps the instance type structurally (`{ a; m }`), it elaborates, and it agrees with Node (3 rows); refusing it would be a coverage loss with no elaboration failure behind it. `packages/front/src/lower/module.ts`, `lower/expr.ts` and `translate/src/stmt.ts` stay untouched.
- Tests: `packages/translate/test/refused-owner.test.ts` (fixture `packages/front/test/fixtures/refused-owner/{classes,tagged,plain}.ts`), added to `SPAWNING_TESTS` (membership-only, §8): (1) `Named.m` refused TSL-E507 at 5:3, no `def`, no `Record_Named`; (2) `common`/`commonElem` TSL-E500, `build` TSL-E512, located at the declaration, refusal lines in place of the `def`s; (3) 58 `#guard` rows against FRESH Node (real `Data.TaggedError` instances): `boomN`, `boomT`, `boomPass`, `boomPlain`, `boomTagged`, `holderN`, `optN` × {Plain, Other} × n ∈ {0, 2, -3}, `lrN`/`lrT` × {Left, Right} × n, `useNamed` × n, `optN(undefined)`; the classes + tagged modules elaborate with only `Named.m` refused; (4) TSIR-level: the rebuild happens only for the variant's fields plus the tag (6 edited-TSIR cases: extra class field, extra variant field, other type, other optionality, other name, a tag that is no variant's). Red on main (src at main): test (3) fails (`Invalid field 'n'` ×5 on `Union_Booms`/`Union_LR`, `Invalid field '_tag'`); tests (1), (2) pin behaviour main already had.
- Mutations (`mutation → killing test`): `classNarrowing` call → `undefined` → (3), (4); length guard removed → (4) "the variant has a field the class lacks"; field-match `every` removed → (4); optionality compare removed → (4) "another optionality"; type compare → `true` → (4) "another type"; name compare removed → (4) "another name"; tag-field filter removed → (3), (4); `variant === undefined` guard removed → (3), (4); `asRecord` guard inverted → (3), (4); tag field not spelled (projected from the variant) → (3), (4); wrong tag literal → (3) (`boomTagged`), (4). Equivalent, kept: `record?.k !== "record" || variantRecord?.k !== "record"` (removed → survives): `heldTag` returns a tag only for a record, and a union's variant is a record by the TSIR schema, so the test only narrows types on every reachable input. An earlier `tag === undefined ?` guard survived as equivalent and was removed.
- Acceptance:
  - rows: `npx vitest run packages/translate/test/refused-owner.test.ts` → 4 passed (58 guards in real Lean, 0 errors)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 138 corpus files byte-identical (no corpus declaration changed)
  - `pnpm check` exits 0 → deferred to §9 step 5
- Pre-review gate (§7): `npx vitest run packages/translate` → 165 files / 3131 passed; `npx vitest run packages/front` → 124 files / 7790 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean` → ok; `--step 75-lake-corpus` → ok; `--step 84-translate-imports` → ok; `--step 85-extract-callers` → ok. TSIR is unchanged (no front source change): `gen-tsir-goldens --check` → 51 byte-identical.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 645 valid (stale-tracker warning only, by design on a branch); `npx vitest run tests/vitest-projects.test.ts tests/check-fixture-types.test.ts packages/translate/test/refused-owner.test.ts` → 17 passed.
- Scope: `git diff --stat main...HEAD` → the task file, `packages/front/test/fixtures/refused-owner/**`, `packages/translate/src/expr.ts`, `packages/translate/test/refused-owner.test.ts`, and the one `SPAWNING_TESTS` line of `vitest.config.ts` (membership-only, §8; no §7(b) full run). No tracker edit, no spec/ change (no CCR). No full `pnpm check` run by the implementer (§7, no exception applies).
- Open: none. The fixture follows the package-test fixtures of T-P2-50 (no `fixtures/README.md` row; it is not under `fixtures/`).


### 2026-12-11T12:55Z · wf43-rev-T-P2-54 · review → review (approved (train))
- Diff vs Goal/Instructions (§9.1): `classNarrowing` in `packages/translate/src/expr.ts` plus the `asRecord` rebuild in `narrowedVariant`; new test + fixture; one `SPAWNING_TESTS` line (membership-only, §8; no §7(b)). Scope: `git diff --stat main...HEAD` → 8 files, all inside touches (+ the SPAWNING_TESTS hunk); tracker diff on the branch empty. No spec/ change, no CCR.
- Deviations judged: (item 1) reproduced: on the branch `Named.m` is refused TSL-E507 located 5:3 with no `def` and no `Record_Named` in the emission; the Goal ("refused with a located, registered code") holds without a front change, and a `lowerClass` refusal would break the T-P0-70/71 TSIR class contract outside touches — accepted. `useNamed(x: Named)` elaborates and agrees with Node (3 rows) — accepted, the task's "or refuse" allows it. Items 3/4 already refused on main (TSL-E500 ×2, TSL-E512, located) — pinned by test 2. Fixture without a `fixtures/README.md` row: most `packages/front/test/fixtures/*` dirs have none (7 of 105 do), T-P2-50 precedent — accepted, noted.
- Acceptance re-run (reviewer, from the branch): `npx vitest run packages/translate/test/refused-owner.test.ts` → 4 passed (58 `#guard` rows in real Lean); red on main confirmed by swapping in `main:packages/translate/src/expr.ts` → tests 3 and 4 fail (`Invalid field 'n'` on `Union_Booms`/`Union_LR`, `Invalid field '_tag'`); `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 138 byte-identical (before and after rebase).
- Reviewer mutations (independent; all on `expr.ts`, each run against refused-owner.test.ts): R1 `asRecord` dropped from `classNarrowing`'s result → killed (3, 4); R2 tag field projected from the variant instead of `tagTerm` → killed (3, 4); R3 optionality compare removed → killed (4); R4 Lean-type compare removed → killed (4); R5 length guard `if (false)` → killed (4); R6 tag-field filter `true` → killed (3, 4); R7 name compare removed → killed (4); R8 `classNarrowing` fallback → `undefined` → killed (3, 4); R9 variant = first variant regardless of tag → killed (3, 4); R10 rebuilt tag = first variant's tag → killed (3: `boomTagged` value vs Node, 4). Survivors: none.
- Throwaway probe (deleted): 3-variant union mixing `Data.TaggedError` and `Data.TaggedClass`, `if`-chain narrowing, an optional class field (`e.o ?? 100`), a call taking the class, a ternary chain, a conversion back to the union: all emitted, the module elaborates, 5 rows agree with Node in real Lean.
- Pre-merge gate (rebased onto main 6dd8ba70; the new main commits, T-P2-98, touch `scripts/mutation-ledger.mjs`, `tests/**`, `stryker.config.gate.mjs` and one `SPAWNING_TESTS` line, nothing in translate/front): `npx vitest run packages/translate` → 165 files / 3131 passed (run pre-rebase on the same translate/front inputs); `npx vitest run packages/front` → 124 files / 7790 passed (same); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean` / `75-lake-corpus` / `84-translate-imports` / `85-extract-callers` → each exit 0; after rebase: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 645 valid (stale-tracker warning only, by design); `gen-tsir-goldens --check` → 51 byte-identical; `gen-corpus-lean --check` → 138 byte-identical; `npx vitest run tests/vitest-projects.test.ts tests/check-fixture-types.test.ts packages/translate/test/refused-owner.test.ts` → 17 passed; `node scripts/check-lean-axioms.mjs TsLeanCorpus` → clean. R4: the task lists no regenerated artifact; corpus and goldens byte-identical.
- Full gate: not run (merge train §9.1; no solo exception: no §7(a)/(b) diff, not an exit task, `priority: normal`). `pnpm check` acceptance line stays for the train.
- baseline-only: n/a (no full run).
- Verdict: approved (train)
train: ready

### 2026-12-11T15:20Z · wf43-train-11 · review → done
- Train wf43-train-11 (§9.1), carrying T-P2-54 alone. Boarded at c0ddd583 (on main 6dd8ba70); stack in a detached worktree at main; R4: no regenerated artifact listed (TSIR goldens 51 and Lean corpus 138 byte-identical).
- full gate: train wf43-train-11, `pnpm check` exit 0 on the stack top c0ddd583 (main 6dd8ba70 + T-P2-54): "run-check: all steps passed"; vitest 15370 passed, 3 failed = the 3 KNOWN-FAILURE baseline tests of `tests/differential/evaluate-decision.differential.test.ts` only (baseline-only).
- Main moved during the gate (6dd8ba70 → 9c3d6756, T-P2-97: `scripts/mutation-incremental.mjs`, `stryker.config.mjs`, `scripts/check-steps/65-mutation.mjs`, `tests/mutation-*`, one `SPAWNING_TESTS` line; no package the train touches). §9 step 3 rule: rebased the stack cleanly onto 9c3d6756 and re-ran what those commits can affect: `pnpm typecheck:packages` → 0; `gen-tsir-goldens --check` → 51 byte-identical; `gen-corpus-lean --check` → 138 byte-identical; `npx vitest run tests/mutation-incremental.test.ts tests/mutation-gate.test.ts tests/vitest-projects.test.ts tests/check-fixture-types.test.ts packages/translate/test/refused-owner.test.ts` → 5 files / 91 passed; check-steps 65-mutation and 66-mutation-attestation → exit 0; `node scripts/check-plan.mjs` → 645 valid (stale-tracker warning only, by design on a branch).
- Ticks the `pnpm check` exits 0 acceptance line. Status done; merged --ff-only by the train.
