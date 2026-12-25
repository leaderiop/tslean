---
id: T-P6-161
title: "`xs.find(claims)` with a type predicate gives the claimed variant's tag, a wrong value; a data field of the result is rejected by Lean"
phase: P6
lane: translate
status: done
owner: wf153-impl-T-P6-161
claimed_at: 2026-12-25T00:31Z
size: S
priority: critical-path
depends_on: [T-P6-145]
human_gate: null
touches:
  - "packages/translate/src/model-run.ts"
  - "packages/translate/test/narrowing-find.test.ts"
  - "packages/translate/test/fixtures/narrowing-find/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-161 — the element a `find` narrowed

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf149-impl-T-P6-145`: finding F2 of `wf149-rev-T-P6-145`. Also on `main` before T-P6-145, with another cause: there the narrowed place is stored at the union, here the call's result is typed at the variant.

## Goal
The result of `find` whose type is narrower than the receiver's element is the narrowed element: a predicate that lies is a model failure, or the read is Node's; never the claimed variant's tag.

## Why
Extracted with no diagnostic and emitted with no refusal. The checker types `xs.find(claims)` at `A | undefined`, `TsLean.Array.findM` keeps the element type `Union_S`, and nothing converts the one to the other. Measured on T-P6-145's branch:

```ts
type S = { readonly _tag: "A"; readonly a: string } | { readonly _tag: "B"; readonly b: number }
type A = Extract<S, { readonly _tag: "A" }>
function claims(x: S): x is A { return x !== undefined }
// Wrong value: Lean accepts them, and the tag is the literal "A" (or `true`) for [B, A], where Node reads "B".
export function tag(xs: readonly S[]): string { const f = xs.find(claims); return f === undefined ? "none" : f._tag }
export function tested(xs: readonly S[]): boolean { const f = xs.find(claims); return f !== undefined && f._tag === "A" }
export function chained(xs: readonly S[]): string | undefined { return xs.find(claims)?._tag }
export function indexed(xs: readonly S[]): string { const f = xs.find((x, i): x is A => i >= 0); return f === undefined ? "none" : f._tag }
// Rejected by Lean, also with a predicate that tells the truth or one the checker inferred.
export function data(xs: readonly S[]): string { const f = xs.find((x) => x._tag === "A"); return f === undefined ? "none" : f.a }
export function kind(xs: readonly (string | number)[]): number { const f = xs.find((x) => typeof x === "string"); return f === undefined ? 0 : f.length }
```

`tag` was run in Lean by the reviewer (`"A"` for `[B, A]`); for `tested`, `chained` and `indexed` the emitted text was read (the constant is in it), not evaluated.

## Read first
- the `libCall` case of `emitExpr`, `predicatePayload`, `presentPayloads`, `presentNarrowing`, `emitOptionalChainCall` in `packages/translate/src/expr.ts`; `Array.find` and `Array.find:idx` in `packages/translate/src/facade.ts`
- T-P6-134: the same missing conversion for `filter`, whose failure is loud. Whichever task lands second reuses the narrowing of a kept element the first one wrote.

## Instructions
1. Record the wrong values and the rejected reads red through the real compiler.
2. Take the found element through the narrowing a read of it uses (`variantNarrowing`, `typeofNarrowing`), a wrong one a model failure; refuse what has no narrowing (an intersection, T-P6-42).
3. Cover the optional-chain receiver (`o?.xs.find(claims)`), elements that are options, and a `find` that narrows nothing (its text must not change).
4. Check `packages/translate/src/model-run.ts` (`findRow`) for the same case.
5. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/narrowing-find.test.ts` → exit 0: Node-vs-Lean rows for each function above, with a predicate that tells the truth and one that lies
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `npx vitest run packages/translate` → exit 0
- [x] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- `filter` (T-P6-134). `findLast`, which is an opaque external today.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T01:33Z · wf153-impl-T-P6-161 · in-progress → review
- Did:
  - The narrowing of the found element is T-P6-134's (`expr.ts#predicateNarrowing`, `predicateNarrows` on both `find` forms in `facade.ts`): that branch, in review when this task was claimed, already covered `find`. This branch was built against its source, then rebased onto its merge; it changes no line of `expr.ts` or `facade.ts`.
  - `packages/translate/src/model-run.ts` (instruction 4): the reference run answered `completes` for a constant whose `find` or `filter` predicate is false. With the narrowing in place Lean's `rfl` then fails and the whole module does not elaborate. The rows now check each kept element against the type of the call (`ReferenceCall.claimed`, `Run.holds`), so that constant is a located refusal (`TSL-E502`) and the others in the module stay.
  - `narrowing-find.test.ts` and its fixture: the six functions of the task, each with a true and a false claim; optional-chain receivers (plain, `:idx`, an optional field); elements that may be absent; the value returned, switched on, passed and reassigned; a boolean tag; a `find` that narrows nothing; module constants (19 false claims refused); refusals.
- Red first, on `main`'s translator before T-P6-134 (13312eff3): 13 rows evaluated in Lean to a wrong value, in `tag`, `tested`, `chained`, `indexed`, `flag`, `chain`, `chainTag`, `chainIndexed`, `slot`; `data`, `kind` and others rejected by Lean.
- Acceptance, on the rebased tree:
  - `npx vitest run packages/translate/test/narrowing-find.test.ts` → exit 0, 6 passed (run with the affected set below).
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical.
  - Mutants: below.
  - `npx vitest run packages/translate`: NOT run, the reviewer's pre-merge gate (§9.2).
  - `pnpm check` exits 0: deferred to the sentinel (§9.2).
- Affected tests: 36 files, 1142 passed, exit 0 (`narrowing-*`, `model-run*`, `mutation-model-run-*`, `mutation-expr-s*`, `constant-initialiser-17`, `conversion-point-guard`, `facade`, `recursive`, the constant and union files, `tests/vitest-projects`, `tests/translate-form-guard`).
- Cheap gates, exit 0: `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `check-plan.mjs --touches-diff T-P6-161`, `gen-loop-examples.mjs --check`, `drt-mutation.mjs --check-fresh`. Check-steps 10, 11, 12, 13, 60, 70, 74, 82, 83, 84, 85 → exit 3 (the partial pass).
- Tree: 4b7a77b3f8b0b8eda084aa63d0e83bfa968b3085 before this entry; base de7485d89
- Baseline-only: no full check run.
- Probes: 24 hand-applied mutants, 24 killed, each by `narrowing-find.test.ts`, from a run whose unmutated baseline was green. They ran before the rebase, over a copy of T-P6-134's source byte-identical to what merged; after them only a type annotation of the test changed.
  - `find` unchecked; `filter` unchecked, its chain option not followed → constants.
  - `holds`: `undefined` never / always at an option, `null` always / never, the payload unchecked, `undef`/`void`, `null`, `str`, `num`, `bool`, `array` each always true, the members of a `typeof` union, the tags of a union, another declaration (an enum), a record's kind, its tag, a record of no union, the default → constants; `opaque` judged as a value → the reference-run test.
  - `predicateNarrows` removed from `find`, from `find:idx` → rows.
  - An earlier run of this list was discarded: its baseline was red, so its kills meant nothing. The first valid run had 9 survivors; each got a row.
- Text of a `find` that narrows nothing: equal to `main`'s before T-P6-134 for `plain`, `plainOf`, `plainOption`, `literal`, `literalIs`, fresh-name numbers aside.
- Regenerated artifacts: unchanged.
- Hubs: none held. The share of `packages/translate/src/expr.ts` taken at the claim was released on `main`, unused.
- Flakes: none.
- Evidence: this branch.
- Deviations:
  1. The assignment names reviewer findings and an existing worktree; the task was `todo` with neither, so this was a new claim (13312eff3).
  2. `touches` amended on `main`: `+model-run.ts`, `-expr.ts`.
  3. The `filter` row of `model-run.ts` is checked too, though `filter` is out of scope here: T-P6-134 gave it the same narrowing and left the same gap.
  4. A false claim fails the model also where the element is only tested for `undefined` or returned at the whole union, where Node goes on. The goal allows a model failure.
  5. A false claim inside one Lean type (`x is "a"` of `"a" | "b"`) is not narrowed: the value read is Node's (`literal`, `literalIs`).
- Open: `find` over elements that may be `null` stays refused, as before (`nulls`, `boths`), also when the predicate removes the `null`. A local a false predicate narrowed to another variant is still not checked by the reference run (`Run.narrowed` knows only nils and `unknown`): read in the code, not measured; it can only make Lean reject the constant, never give a value.
- Next: the reviewer's gate: `packages/translate` whole, step 74, the static steps.

### 2026-12-25T01:38Z · wf153-rev-T-P6-161 · review → in-progress (changes requested)
- Findings:
  - [ ] **F1 (code, `packages/translate/src/model-run.ts`, `Run.holds`).** A false claim to a literal type or to a union of string literals is still accepted, so Lean rejects the whole module: the failure instruction 4 set out to remove. `holds` has no `lit` case (the `default` answers `!isNil(v)`), and an `enum` declaration goes through `decl?.k !== "record"` to the same answer. Over `ks: readonly (string | number | boolean)[] = [1, "e1", true]` with `type E = "e1" | "e2"`, each of these is `emitted`; for the first three (and for `x is 1` over `(string | number)[]`) the real compiler's `rfl` error was read, the rest of its output was cut:
    - `ks.find((x): x is "e1" => x === 1)`; `ks.find((x): x is 1 => x === "e1")`; `ks.find((x): x is true => x === "e1")`
    - `ks.find((x): x is E => x === 1)`, and the same two claims through `filter(…).length`
    - `ks.find((x): x is "e1" | 1 => x === true)` (a literal member of a `typeofUnion`)
    - over `(string | number | undefined)[]`: `filter((x): x is "e1" => x === 1)`, `filter((x): x is "e1" | undefined => x === 1)`
  - Suggested fix, tried and reverted by the reviewer: `case "lit"` compares the kind of `v` with the kind of `t.value` (`isNum` for a number); an `enum` declaration holds a string. Not the literal itself: one Lean type stays one (`literal` must stay emitted). With it all the constants above are refused, the true claims stay emitted, the probe module elaborates, and `narrowing-find.test.ts` passes.
  - [ ] **F2 (tests).** Add those constants to `constants.ts` (the count of 19 changes), with a true claim beside them (`ks.find((x): x is E => x === "e1")`, a true `x is "e1"`), and show that removing the `lit` case, removing the `enum` case and dropping the number branch of `lit` are each killed. The mutant "another declaration (an enum)" of the entry above was killed for an `undefined` element only.
- Checked, no finding: no tracker in the diff; `check-plan.mjs --touches-diff T-P6-161` exit 0; deviations 1 to 5 accepted. In 26 more probe constants the emitted ones elaborate in Lean and no true claim was refused by the new check: boolean tag, `null` and `undefined` elements, map, tuple, nested array, `:idx`, record.
- Commands: `npx vitest run packages/translate/test/narrowing-find.test.ts` → exit 0, 6 passed; `gen-corpus-lean.mjs --check` → exit 0; `gen-loop-examples.mjs --check` → exit 0; `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs` → exit 0; `npx vitest run tests/vitest-projects.test.ts packages/translate/test/narrowing-filters.test.ts` → exit 0 (a first run failed on the reviewer's own unclassified probe file, since removed).
- Mutations (reviewer, on `model-run.ts`): 10 applied, 10 killed by `narrowing-find.test.ts`, unmutated baseline green: `find` unchecked; `filter` unchecked; its chain option not followed; each nil always held; option payload, record tag, union tags, array unchecked; `some` → `every` over a `typeof` union.
- Not run: `npx vitest run packages/translate` whole and the pre-merge gate (approval only, §9 step 5).
- Baseline-only: no full check run (§9.2).
- Next: the implementer fixes F1 and F2; the next review covers the new diff, then the pre-merge gate.

### 2026-12-25T01:48Z · wf153-impl-T-P6-161 · in-progress → review
- Did (findings of the entry above; branch rebased onto b1c3519a5 without conflict):
  - **F1 fixed**, `Run.holds` in `packages/translate/src/model-run.ts`: a `lit` type holds a value of its kind (`isNum` for a number), never compared by value, so `literal` stays emitted; an `enum` declaration holds a string.
  - **Two more kinds with the same defect, found here and fixed:** `bigint` had no case (`bs.find((x): x is bigint => x === "a")` over `(string | bigint)[]` was emitted); a `Date` is `opaque`, which held every value (`ds.find((x): x is Date => typeof x === "string")` over `(string | Date)[]` was emitted, and the real compiler rejected its `rfl`). No value of the reference run is a `Date`. With these, every member kind of a `typeofUnion` (`MEMBER_KINDS`) is judged.
  - **F2 fixed**, `constants.ts`: 9 false claims to a literal or a string union (all of F1), 4 to `bigint` or `Date`, 8 true claims beside them; the asserted count is 32. A true claim to `bigint` is a row of the reference-run test, because a constant list holding a `1n` was refused at extraction (`TSL-E100`). The test's `term` helper wrote every literal as a string; it now follows the kind.
- Acceptance:
  - `npx vitest run packages/translate/test/narrowing-find.test.ts` → exit 0, 6 passed.
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical.
  - `npx vitest run packages/translate`: NOT run, the reviewer's pre-merge gate (§9.2).
  - `pnpm check` exits 0: deferred to the sentinel (§9.2).
- Affected tests: 47 files, 1249 passed, exit 0 (`narrowing-*`, `model-run*`, `mutation-model-run-*`, `mutation-expr-s*`, `constant*`, `conversion-point-guard*`, `facade*`, `recursive*`, `*union*` of the translate package, `tests/vitest-projects`, `tests/translate-form-guard`).
- Cheap gates, exit 0: `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `check-plan.mjs --touches-diff T-P6-161`, `gen-loop-examples.mjs --check`, `drt-mutation.mjs --check-fresh`. `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step` for 10, 11, 12, 13, 60, 70, 74, 82, 83, 84, 85 → exit 0, all ok.
- Mutations: 12 applied, 12 killed by `narrowing-find.test.ts`, unmutated baseline green:
  - `lit` case removed → `claimedLiteralText`; its number branch dropped → `literalNumber` (a true claim refused); number always held → `claimedLiteralNumber`; other kinds always held → `claimedLiteralText`; the value compared → `literal`.
  - `enum` case removed → `claimedEnum`; never held → `letters`.
  - `bigint` case removed → `claimedBig`; never held, any object held → the reference-run test. (One redundant assertion of that test was removed after this run; "never held" was applied again and is killed.)
  - `Date` held → `claimedDate`; `opaque` never held → the reference-run test.
- Tree: 61b30a544d5177aef584cb8c2a2cb558d02c2f2e before this entry.
- Hubs: none held. Regenerated artifacts: unchanged. Flakes: none. Baseline-only: no full check run.
- Deviations: the `bigint` and `Date` cases go beyond the text of F1 (same function, same failure, inside touches).
- Open: `main` moved during the work (T-P6-163 and later); the reviewer rebases.
- Next: the reviewer checks the new diff, then runs the pre-merge gate.

### 2026-12-25T02:09Z · wf153-rev-T-P6-161 · review → done (approved, §9.2)
- Findings: F1 and F2 are fixed. No defect in the code. Two test rows were missing; the reviewer added both (§9.2 rule 2, commit d1c80b566):
  - `claimedLater` in `constants.ts` (the asserted count is now 33): a `filter` whose claim is true of the first element kept and false of the second. Kills "only the first kept element is checked", which survived.
  - in the reference-run test, a `filter` typed at `void`. Kills "the `list.k === "array"` guard removed", which survived. The extractor types a discarded `o?.xs.filter(p)` as a list (measured), so only TSIR written by hand reaches this guard.
- Diff: 9 paths, all inside `touches` on `main` (`check-plan.mjs --touches-diff T-P6-161` exit 0); no tracker. The deviations are accepted: `bigint` and `Date` have the same failure in the same function, and removing either case is killed.
- Rebased onto e0315dfcc before the gate. One conflict, in `fixtures/README.md` (append-only, §8): both rows kept.
- Acceptance, on the rebased tree:
  - `npx vitest run packages/translate/test/narrowing-find.test.ts` → exit 0, 6 passed.
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical.
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 255 files, 3821 passed (record 18cffebd0c04ad27).
  - `pnpm check` exits 0: deferred to the sentinel (§9.2).
- Mutations (reviewer, `model-run.ts`, unmutated baseline green): 17 distinct, all killed by `narrowing-find.test.ts`, 2 of them only after the rows above. `lit` removed, without its number branch, by value, always true for other kinds; `enum` removed, holding a number; `bigint` removed, never held; `Date` held; `opaque` never held; only the first member of a `typeof` union; the variant tag inverted; `find` unchecked; `filter` unchecked, its chain option not followed, only its first element checked, its list guard removed.
- Probes (a throwaway module, removed): 21 constants with a true claim or none, among them discarded calls, generic functions over nil elements, optional receivers and fields, a boolean tag, nested arrays, `0.5` and `NaN`: all emitted, the module elaborates in Lean, and the 15 typed `number` have Node's value. 8 false claims (string union, literal, boolean tag, `undefined` element, optional receiver, optional field, two discarded): all refused. A tuple beside a string, a tagged union beside a string and a variant inside a record field are refused earlier, by the extractor or the translator.
- Pre-merge gate, exit 0: `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `gen-loop-examples.mjs --check`, `drt-mutation.mjs --check-fresh`, check-step 75; the static steps 10, 11, 12, 13, 60, 70, 82, 83, 84, 85 and step 74 → exit 3 (their pass); the eight named test files of the wave → exit 0, 312 passed.
- Regenerated artifacts: unchanged (R4: the corpus is byte-identical; no golden or digest input changed).
- Baseline-only: no full check run (§9.2).
- Flakes: none.
- Next: nothing for this task.
