---
id: T-P6-254
title: "A record field named like a constant Lean derives (`rec`, `casesOn`) is declared twice: Lean rejects the module"
phase: P6
lane: translate
status: done
owner: wf188-impl-T-P6-254
claimed_at: 2026-12-26T07:16Z
size: S
priority: normal
depends_on: [T-P6-240, T-P6-242, T-P6-225, T-P6-234]
human_gate: null
touches:
  - "packages/translate/src/names.ts"
  - "packages/translate/src/shapes.ts"
  - "packages/translate/src/unions.ts"
  - "packages/translate/src/types.ts"
  - "packages/translate/src/print.ts"
  - "packages/translate/src/leandoc.ts"
  - "packages/translate/src/codec.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/effect.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/derived-field-names.test.ts"
  - "packages/cli/test/drt-derived-field-names.test.ts"
  - "packages/translate/test/fixtures/derived-field-names/**"
  - "packages/translate/test/field-name-capture.test.ts"
  - "packages/translate/test/fixtures/field-name-capture/recursive.ts"
  - "packages/translate/test/support/core-heads.ts"
  - "packages/translate/test/union-helper-names.test.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-254 — a record field that has the name of a derived constant

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf183-rev-T-P6-240, from a probe of the review of T-P6-240. Older than that task. Loud: Lean rejects the module.

## Goal
A field of a record may have any name a JavaScript property can have.

## Why
```ts
export interface R { readonly rec: number; readonly w: number }
export const get = (r: R): number => r.rec
export interface S { readonly casesOn: number; readonly w: number }
export const gets = (r: S): number => r.casesOn
```

Lean declares `R.rec`, `R.casesOn` and others with each structure `R`, so the projection of the field is a second declaration: "(kernel) constant has already been declared 'TsLeanCorpus.Shapes.Shape_rec_w_8e5071f4.rec'". Every declaration that reads the record is then lost. It is measured for a shape structure (the module above), and for `Record_Port.rec` (a port with an operation `rec`).

The tags of a union have this rule since T-P2-93: `unions.ts#isLeanDerivedName`. A field has none.

**Added 2026-12-26 by wf185-impl-T-P6-242.** One case of T-P6-242 is left, and it needs a field to be spelled apart, which is this task. A record that has a field named like the root namespace (`TsLeanCorpus`), one named like its own Lean type (`Record_Knot`), and one named `_root_` whose type mentions the record (`_root_: readonly Knot[]`) is still rejected by Lean, loudly: the type of the last of these fields cannot be written, because `_root_` does not reach a type that is being declared. No order of the fields and no other spelling of the type covers every such record. Since T-P6-242 the fields of a structure are written in one place, `shapes.ts#structureFields`.

## Read first
- `packages/translate/src/unions.ts`: `LEAN_DERIVED`, `isLeanDerivedName`, `unionSpelling`
- `packages/translate/src/names.ts`: `mangleIdent`; who spells a field: `shapes.ts`, `type-decls.ts`, `projName` (written in `convert.ts` and again in `expr.ts`), and every other use of `mangleIdent` for a field (`codec.ts`, `oracle.ts`, `effect.ts`, `stmt.ts`, `backward-mode.ts`)
- T-P6-245: the names Lean adds for a `deriving` clause

## Instructions
1. Red first: a field with each name Lean declares under a structure (read them from the environment: the recursors, `mk`, `ctorIdx`, `noConfusion`, `toCtorIdx`, the ones of a recursive structure), in a shape, in a named record, in a variant of a union and in a port; read, written by an update, built, converted, encoded and decoded.
2. One owner for the spelling of a field, which every place that writes one asks. The list of derived names has one home, tested against Lean; two fields of one record never get one spelling.
3. Narrow or widen `touches` at the claim to the files that spell a field.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/derived-field-names.test.ts` → exit 0, red before the fix, with rows that run in Node and in Lean
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The constructors of a union (T-P2-93) and the declarations of a module (T-P6-245).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T04:58Z · wf185-impl-T-P6-254 · todo → todo (plan note: not claimed, a complete draft waits)
- Not claimable for 2 h (from 02:55Z): `effect.ts` and the hub `expr.ts` held by T-P6-225, `convert.ts`, `stmt.ts` and the hub by T-P6-234; the hub was 2/2. Each of these files spells a field, so the task cannot be done without them. Both are in `depends_on` now, and `touches` lists the files of the draft (`type-decls.ts` is not one: `shapes.ts` writes its fields since T-P6-242).
- **The draft** is `/home/yopu/.local/state/tslean-drafts/T-P6-254/T-P6-254-draft.patch` (base 75f69f2ea, `git apply --3way`), its mutants `mut.py` beside it. NOT merged, NOT reviewed. A trial merge with T-P6-225 at 222d328e2 and with T-P6-234 at bc1e09fcb, and applying it to `main` at 632fdcf14 (T-P6-215 merged), conflict only in `fixtures/README.md` (append-only). Neither branch adds a place that spells a field.
- **Rule.** `names.ts#projName` is the one spelling of a field. It depends on the name alone, because a place that reads a field does not always know its record. A name Lean declares with a structure, its constructor `mk`, or `_root_`, with any number of `'` after it, gets one more `'`: two fields never get one spelling. The list of derived names moved from `unions.ts` to `names.ts`, one list for tags and fields. `print.ts` spelled a projection too (not in the task's list), and gave a field `"«rec»"` another name than its structure did; it asks `projName` now.
- **The case T-P6-242 left** is covered: `_root_` is spelled apart, so nothing captures the prefix, and the field named like the root namespace is declared last. The own-name references of `types.ts` and the exception in `core-heads.ts` that T-P6-242 needed for them are removed, since nothing reaches them.
- Run on the draft:
  - `npx vitest run packages/translate/test/derived-field-names.test.ts packages/translate/test/field-name-capture.test.ts packages/translate/test/union-helper-names.test.ts` on 75f69f2ea → exit 0, 14 passed. The first runs each exported function of the fixture (one is reached through its caller) in Node and in the compiled oracle with `runDrt`, ports and codecs included, and reads the derived names from Lean's environment. Red with the spelling of `main` in `projName`: 101 Lean errors
  - 96 affected test files (all `mutation-*`, `effect*`, `oracle*` of `packages/translate`, and those that name a structure, a codec or a spelling), before the rebase from af8113fb4 to 75f69f2ea → exit 0, 2354 passed
  - `pnpm typecheck:packages`, `gen-corpus-lean.mjs --check` (corpus text unchanged), `gen-loop-examples.mjs --check`, `check-front-hygiene` on 75f69f2ea → exit 0
- Mutants, 49 by hand: 48 killed, 20 of the rule, of the list and of the order of the fields, 28 of the 29 places that call `projName`. The survivor is equivalent: the constant `projName("_tag")` in `expr.ts` is `_tag` either way.
- Filed from its probes: T-P6-276 (a local named `rec`), T-P6-277 (the DRT gate samples an explicit `undefined` a type does not allow).
- Left for the claim: the rebase, `rg mangleIdent packages/translate/src` for a new place that spells a field, the affected files again, the check-steps and the source guards. None of the last two was run.

### 2026-12-26T07:48Z · wf188-impl-T-P6-254 · in-progress → review
- Did: applied the draft of the entry above on `main` (T-P6-247 and T-P6-255 merged since its base; only `fixtures/README.md` conflicted, append-only, both rows kept). The rule is as described there: `names.ts#projName` is the one spelling of a field. `rg 'mangleIdent|escapeIdent' packages/translate/src`: no place left that spells a field, none added by the tasks merged since. No spec text states the spelling of a field: no CCR.
- **Changed from the draft.** Check-step 82-lean-seam, which the draft had not run, was red: its first test imported `packages/cli/src/pipeline`, which a test of another package must not. The compiled-oracle run (every function of the fixture, codecs and ports) is now `packages/cli/test/drt-derived-field-names.test.ts` (`touches` amended on `main` in 955485ccc). The test of `packages/translate` has rows of its own that run in Node and as `#guard` in Lean.
- Acceptance:
  - `npx vitest run packages/translate/test/derived-field-names.test.ts packages/translate/test/field-name-capture.test.ts packages/translate/test/union-helper-names.test.ts packages/cli/test/drt-derived-field-names.test.ts tests/vitest-projects.test.ts` → exit 0, 22 passed
  - red: the two new files with `projName` = `mangleIdent` (the spelling of `main`) → exit 1, 5 of 5 failed, "(kernel) constant has already been declared 'TsLeanCorpus.Shapes.Shape_rec_7ddddde3.rec'"
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, corpus text unchanged
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Affected: the 91 files of the draft's list and the test files of `packages/translate` changed since its base, 111 files, `npx vitest run --maxWorkers=4 …` → exit 0, 2443 passed. Run on dc3f2c675 with this `src`; after it only tests, `vitest.config.ts` and `fixtures/README.md` changed, and `main` moved in the queue scripts, their test and `.plan` only.
- `npx vitest run packages/cli/test/scale-bound.test.ts packages/cli/test/pipeline.test.ts` → exit 0, 70 passed; `npx vitest run packages/cli/test/verify.test.ts -t "exits 0, writes a schema-valid report"` → exit 0, digest unchanged (same `src`)
- Gates on the rebased tree, each exit 0: `pnpm typecheck:packages`, `gen-loop-examples.mjs --check`, `check-front-hygiene.mjs`, `drt-mutation.mjs --check-fresh`, the static steps of §9.2 rule 3 in one `run-check.mjs --step` (82-lean-seam included), the source guards (14 files, 267 passed). `check-plan.mjs` and `check-plan.mjs --touches-diff T-P6-254` on the commit of this entry.
- Mutants, 49 by hand, on this test layout: 48 killed.
  - 10 of the rule and of the order of the fields (each condition of `isTakenInStructure` and of `isLeanDerivedName` removed, the primes not stripped or only one, the rank, the sort, `captured.add`) → `derived-field-names.test.ts` or `field-name-capture.test.ts`; 10 names removed from `LEAN_DERIVED` → "what Lean declares under a structure …" (`ctorElim` → "two fields never get one spelling …")
  - `projName` → `mangleIdent` at 29 places: `shapes` 1, `codec` 1, `oracle` 4, `effect` 3, `stmt` 2, `convert` 5, `print` 1, `expr` 11 of 12 → the two new test files
  - Survivor, equivalent: `projName("_tag")` in `expr.ts`, a constant that both spell `_tag`
- hub `packages/translate/src/expr.ts`: clean, shared 1/2; no other `tsl/*` branch changes it.
- **Incident, repaired.** Before the claim, a failed step in one of my commands let `git apply` of the draft run in the PRIMARY checkout. Under the §5 lock I restored exactly the patch's paths, which were the only dirty tracked ones, and compared the saved diff with the draft afterwards: same changed lines. No commit was made from that state and no work of others was in those files.
- baseline-only: not applicable (no full check, §9.2).
- Open: none new. T-P6-276 and T-P6-277 were filed from the draft's probes. / Next: the diff touches `packages/translate` and `packages/cli`, so the pre-merge gate runs both suites.

### 2026-12-26T10:12Z · wf189-impl-T-P6-254 · review → review (resumed after the reboot, no finding, no code change)
- Did: the first review was cut off by the reboot of 2026-12-26 before a verdict. Rebased onto `main` at 71744b2c2, no conflict; `git range-diff` shows the three commits unchanged, and `main` had moved in `.plan` only. Before the rebase every tracked file was compared with the index by content: same.
- The untracked probe of the cut-off reviewer (`zz-rev254.test.ts`, `fixtures/zz-rev254/`) is moved to `.tmp/rev254-probe/` of the worktree. It was not run and nothing of it is committed; its verdict is unknown.
- Acceptance, on the rebased tree:
  - `npx vitest run packages/translate/test/derived-field-names.test.ts packages/translate/test/field-name-capture.test.ts packages/translate/test/union-helper-names.test.ts packages/cli/test/drt-derived-field-names.test.ts tests/vitest-projects.test.ts` → exit 0, 22 passed
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
  - `pnpm check` exits 0: deferred to the sentinel (§9.2)
- Cheap gates, each exit 0: `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `gen-loop-examples.mjs --check`; `check-plan.mjs` and `check-plan.mjs --touches-diff T-P6-254` on the commit of this entry.
- Not repeated, since no code changed: the 111 affected files and the 49 mutants of the entry above.
- Next: a fresh review from §9 step 1; the pre-merge gate runs the suites of `packages/translate` and `packages/cli`.

### 2026-12-26T10:56Z · wf189-rev-T-P6-254 · review → done (approved)
- Diff read against the task: one owner of the spelling (`names.ts#projName`), no place left that spells a field without it (`rg` over `packages/*/src` and `scripts`), one list of derived names checked against Lean's environment. No tracker on the branch; `check-plan.mjs --touches-diff T-P6-254` → exit 0, 24 paths. Deviations accepted: the `owner` field keeps wf188 (the handoff names wf189); the second rebase was made here, `git range-diff` shows the four commits unchanged.
- Acceptance, re-run on the rebased tree: the four task test files and `tests/vitest-projects.test.ts` → exit 0, 22 passed; `gen-corpus-lean.mjs --check` → exit 0; `pnpm check` exits 0: deferred to the sentinel (§9.2).
- Reviewer mutants, 30 by hand: 30 killed, 0 survived. 6 of the rule and the list, 4 of `structureFields`, 20 places that call `projName` (print 1, codec 1, oracle 3, effect 3, convert 3, stmt 2, expr 7).
- Probe (scratch, removed): about 40 more functions through `runDrt` in the compiled oracle: inheritance, `Pick`/`Partial`, a boolean tag named `mk`, methods and a getter named `rec`/`below` on a class (translated, not run: its caller is refused), functions stored in such fields, `Map` values, tuples, mutable records, a type and a value of one name, mutually recursive records and unions with `rec_1`/`below_1`/`_sizeOf_3`, keys `""`, `"'"`, `"rec!"`, `"_root_.x"`, `"«mk»'"`. No divergence of this task; three functions have no oracle (an option whose none is `null`) and were only compiled. Two findings, both filed already and both independent of the spelling: a local named `rec` is T-P6-276; `"aa" in u` diverges when the gate draws a present `undefined`, the same with plain field names: T-P6-297 (a present `undefined` is lost at an open union).
- Pre-merge gate on the rebased tree, each exit 0: `heavy.mjs --kind suite -- npx vitest run packages/translate` (4286 passed), the same for `packages/cli` (995 passed); `typecheck:packages`, `check-front-hygiene`, `check-plan`, `gen-tsir-goldens --check`, `gen-loop-examples --check`, `drt-mutation --check-fresh`; the static steps of §9.2 rule 3 (exit 3, their pass); check-steps 71-census-freshness, 75, 88, 89; the source guards; the test files the wave names; the report digest; `scale-bound` and `pipeline`.
- Check-step 88 was first cut off by the reviewer's own 540 s limit on the command and printed FAILED; run again to its end → exit 0. Not a finding.
- R4: the task lists no regenerated artifact. baseline-only: not applicable (no full check, §9.2).
