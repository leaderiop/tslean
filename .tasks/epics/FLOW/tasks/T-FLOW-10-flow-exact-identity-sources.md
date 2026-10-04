---
id: T-FLOW-10
title: "flowExact follows identity sources; the as-cast stop is a named rule"
phase: FLOW
lane: front
status: done
owner: claude-impl-flow10
claimed_at: 2026-10-04T14:29:36Z
size: S
priority: normal
depends_on: [T-FLOW-04, T-SRC-03]
human_gate: null
touches:
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/ownership-exact.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09, D-02, D-10]
findings: [C11.1]
fulfils: []
relates: []
---

# T-FLOW-10 — flowExact follows identity sources; the as-cast stop is a named rule

## Goal
`flowExact`'s hand-listed `cond`/`logic` recursion becomes `identitySources(expr, { acrossRetyping: false })`. The named test "an as-cast literal is not exact at the cast type" pins the `assumeCast` stop, and outcomes are byte-identical.

## Why
Four ownership helpers each decide differently which subexpressions pass a value through (C11.1). `flowExact` (`exact.ts:291-330`) is one of them:
- it recurses into `cond` arms and `logic` operands;
- it does **not** look through `assumeCast`;
- it treats everything else as `default: false`.

T-SRC-03 builds one `value-sources.ts` module that answers "which leaf expressions can this expression evaluate to". D-09 hands `flowExact`'s pass-through part to it and keeps `flowExact`'s exactness policy (literals, spreads, `sameType`, field checks).

The one intentional difference is exactness stopping at an `as`-cast. It must become a named rule (`retyped` sources are not followed) instead of an implicit missing `case`. It is load-bearing: looking through `({ a: 1, b: 2 } as { a: number })` would call the literal exact at `{ a }` while it carries the excess key `b`. That is exactly the as-cast flow the T-P3-14 guard found (fix 1: `castWidened`).

## Findings addressed
- **C11.1** (the `flowExact` part): `flowExact` no longer carries its own list of value-passing positions. It asks the value-sources module, with the as-cast stop explicit. The other helpers (`isAllocation`, `isFreshTemporary`, `isFreshAllocation`, `contentsOf`, `scanExpr`, `valueFlow`) are T-SRC-03/T-SRC-04's.

## Decision
- **D-09 "D-02 gets":**
  - `identitySources(expr, { acrossRetyping: false })` replaces `flowExact`'s hand-listed `cond`/`logic` recursion;
  - `flowExact` keeps its exactness policy; only the "which operands is this value" part moves;
  - the `assumeCast` stop is preserved and becomes a named test.
- **D-10 §7:**
  - this task is D-09's handoff "D-02's `flowExact` rewrite depends on SRC-02", which becomes T-FLOW-10 depending on T-SRC-03 (where `identitySources` is delivered);
  - `exact.ts` order: … FLOW-04 → **FLOW-10** → BLT-02 ….

## Read first
- `packages/front/src/value-sources.ts` (T-SRC-03): `ValueSource` (`is` with `retyped`, `part`, `view`, `held`, `local`, `captured`, `opaque`), `valueShape`, `identitySources`.
- `packages/front/src/ownership/exact.ts`:
  - `flowExact` (as left by T-FLOW-04): the `object`, `array`, `spreadUpdate`, `spreadMerge`, `cond`, `logic`, `var`, `call` and `default` cases;
  - `nestedExact`;
  - `exactLocalsOf` (381–417), which classifies a local exact by its reaching definitions, using the same pass-through notion. Check whether it has its own `cond`/`logic` recursion; if so, it moves too, since it is the same concept.
- `packages/front/test/ownership-exact.test.ts`: `castWidened`, `castWidenedOption` and `castOfLiteral` (T-P3-14), and the `cond`/`logic` exact-origin tests (T-P3-08: "a conditional or logical choice between exact values").
- `.tasks/decisions/D-09-checker-adapter-and-value-sources.md` §"SRC: value sources" and the table of divergences (l. ~260–270).

## Deliverables
- **`packages/front/src/ownership/exact.ts`:**
  - In `flowExact`, the `cond` and `logic` cases are replaced by one step before the kind switch. `const leaves = identitySources(expr, { acrossRetyping: false })`: if it returns anything other than `[expr]` itself, the value is exact iff **every** leaf is `flowExact` at the same target. Otherwise the kind switch runs on `expr` for the policy cases (`object`, `array`, `spreadUpdate`, `spreadMerge`, `var`, `call`).
  - A comment names the rule: "R-Exact stops at a retyped source (`assumeCast`): the value is judged at its own static type, never through the cast (T-P3-14 fix 1)".
  - The same replacement applies in `exactLocalsOf` if it has its own pass-through recursion.
- **`packages/front/test/ownership-exact.test.ts`:**
  - the named test `it("an as-cast literal is not exact at the cast type")`: `({ condition: "c", effect: "e", note: "x" } as Rule)` widened to `NotedRule` is refused TSL-E305, and a control without the cast is accepted;
  - a test that `cond`/`logic` choices between exact values stay exact (they were implicit before; now through `identitySources`);
  - a test that a `logic` `and` operand is not a pass-through source, if `identitySources` models that; pin whatever T-SRC-03 defines, and cite its test.

## Interface
No new interface. `analyzeExactness`'s results are byte-identical.

## Instructions
1. Check that T-FLOW-04 and T-SRC-03 are `done`. Read `identitySources`' tests in `packages/front/test/value-sources.test.ts` and note its exact semantics for `logic` (`and`/`or`/`nullish`) and `cond`.
2. Write the named test and the `cond`/`logic` tests first. They must pass on the current code (a pure refactor guard).
3. Replace the recursion (Deliverables), then run `pnpm vitest run packages/front/test/ownership-exact.test.ts`.
4. Check byte-identity:
   - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` must be byte-identical;
   - run the fixture sweep of `ownership-exact.test.ts`; its outcomes must be identical.

   If `identitySources` follows a source `flowExact` did not (for example a `valueOf`/returns-operand mutator with `retyped: false`, per D-09), a value can become exact that was not. D-09 lists which kinds the module follows. Decide per kind:
   - a strictly more precise, still sound acceptance is allowed only with a Node witness and a line in the handoff;
   - anything else is kept out by an explicit exclusion in `flowExact`, commented and tested.
5. Run `pnpm check`.

## Tests replaced (deleted / moved)
- **New at the interface:** the named as-cast test, and the `cond`/`logic` exact-choice tests.
- **Deleted:** none.
- **Kept unchanged (regression guards):**
  - all of `ownership-exact.test.ts`: `castWidened`, `castWidenedOption`, `castOfLiteral`, the spread-narrowing tests of the T-P3-14 review, and the T-P3-15 probes.

## Acceptance criteria
- [ ] Recursion gone — `rg -n 'case "cond":|case "logic":' packages/front/src/ownership/exact.ts` → no match inside `flowExact` (other functions may keep theirs if they are not pass-through logic; justify any remaining match)
- [ ] Named rule — `pnpm vitest run packages/front/test/ownership-exact.test.ts -t "an as-cast literal is not exact at the cast type"` → 1 passed
- [ ] Byte-identical outcomes — `pnpm vitest run packages/front/test/ownership-exact.test.ts` → all pass; `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → byte-identical
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0

## Pitfalls
- **The as-cast stop is soundness-bearing** (T-P3-14 fix 1). `acrossRetyping: true` would re-open the `castWidened` hole: Lean `"none"`, Node `"excess"`. The named test is the guard.
- **Precision drift.** `identitySources` may follow more sources than `flowExact` did. Any acceptance change must be deliberate and witnessed (Instruction 4).
- **Shared-state ordering.** T-BLT-02 edits `exact.ts` right after this task (D-10 §7). Keep this change small and local to `flowExact` (and `exactLocalsOf`), so the rebase is trivial.

## Out of scope
- Freshness and unique-ownership helpers (`isAllocation`, `isFreshTemporary`, `isFreshAllocation`): T-SRC-04.
- The flow-site enumeration itself: T-FLOW-03, T-FLOW-04.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-04T16:40Z · claude-impl-flow10 · in-progress → review
- Did: `packages/front/src/ownership/exact.ts`: `flowExact`'s `cond`/`logic` cases are gone; one step before the kind switch asks `identitySources(expr, { acrossRetyping: false })` and the value is exact iff every leaf is `flowExact` at the same target (otherwise the kind switch runs on `expr`). The as-cast stop is a commented, named rule (the cast is returned as the leaf and refused). New `followsOperandCall` keeps a value out of the identity walk when a pass-through position reaches a `libCall`/`extCall` that returns an operand. `exactLocalsOf` has no own pass-through recursion (it calls `flowExact`), so nothing moved there. `packages/front/test/ownership-exact.test.ts`: three new tests in the T-P3-14 describe: "an as-cast literal is not exact at the cast type" (also under cond/logic/nested cast), the cond/logic exact-choice test (or/and/nullish; test of a cond is not a source), and the returns-operand exclusion test. Nothing deleted, all other tests unchanged.
- Acceptance: `rg -n 'case "cond":|case "logic":' packages/front/src/ownership/exact.ts` → no match; `pnpm vitest run packages/front/test/ownership-exact.test.ts -t "an as-cast literal is not exact at the cast type"` → 1 passed; whole file → 515 passed (+ value-sources.test.ts: 590 passed together); `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → 48 goldens byte-identical (no regeneration needed: goldens, Lean corpus and digest unchanged); census `scripts/tsl-census.mjs` qadi.json cmp vs a clean main worktree → identical (qadi.json restored); `pnpm check` → only failure tests/differential/evaluate-decision.differential.test.ts (3 tests, known baseline, ../qadi effect@4.0.0), 201 files / 6794 tests passed; since it aborts the chain, every scripts/check-steps module 49..82 was run individually → all 20 exit 0 (log in scratchpad); `node .tasks/tracker.mjs` → validates, reports only "TRACKER.md is stale" because the claim/status flips are regenerated on main at merge (TRACKER is edited only on main).
- Evidence: commit 8626d43b (plus this handoff commit). Mutation tests (each reverted): (M1) `acrossRetyping: true` → the named as-cast test and the exclusion test fail; (M2) drop the `followsOperandCall` guard → the `Object.assign(literal, x)` test fails (without it `Object.assign({a:1}, x)` would be judged exact: unsound); (M3) `every` → `some` → the cond/logic test and the named test fail; (M4) dropping a retyped check inside `followsOperandCall` survives and is equivalent (a cast leaf is refused either way), so that clause was removed.
- Deviations: (1) `identitySources` follows returns-operand mutators and `valueOf` (`retyped: false`), which `flowExact` never did. Exactness keeps them out (the in-place mutation changes the operand's key set: `Object.assign(lit, x)`), by `followsOperandCall`, commented and tested. No acceptance change, so no Node witness needed. A sound precision gain for non-mutating `valueOf`, or `xs.sort()` on an exact array, was not taken. (2) A conditional or logical expression whose own type is primitive now has no identity sources (`valueShape` is empty for primitives), so in shallow mode it is a refused leaf where the old code recursed into its arms; strictly more conservative, only for primitive-typed values that never flow as records, and the census, goldens and fixture sweep are identical.
- Open: none filed (no new work found). Optional: a sound `valueOf`/non-mutating-operand precision rule could be a later T-BLT-02 row property.
- Next: T-BLT-02 edits `exact.ts` next (D-10 §7): `flowExact` is now small and local; `followsOperandCall` can read the catalogue row's `result` relation once `resultRelation` in value-sources.ts does.

### 2026-10-04T17:20Z · claude-reviewer-flow10 · review → in-progress (changes requested)
- Verdict: CHANGES REQUESTED (one soundness-pinning gap; the code itself I found no hole in).
- Differential (my own, throwaway, removed): old `flowExact` (main's exact.ts copied as exact-old.ts) vs new, 48,384 expressions x 3 program shapes (let to Dst, let + Object.keys reflective read, return) = 145k comparisons of full `analyzeExactness` output (violations + exactLocalsByFn): cond/logic(or/and/nullish) nested two deep over {Src literal, Dst literal, parameter, exact local, spreadUpdate, user call, array, number lit}, as-casts at every position, `when` spreadMerge, `[...x]`, and Object.assign/freeze/valueOf/sort/concat/structuredClone/Map.set/Set.add around leaves. New is NEVER more permissive than old (0 looser). 3,495 comparisons are stricter, all of them ill-typed synthetic nodes (a cond/logic typed primitive with record arms: the declared "primitive cond has no identity sources" conservatism; the extractor cannot produce those since a conditional's type is the union of its arms).
- (2) followsOperandCall completeness: enumerated all 917 catalogue/mutating-table (owner, member, placement) pairs: every row whose catalogue `result` is `operand` (75 ids: Array/ReadonlyArray/typed arrays sort/reverse/fill/copyWithin, Map/WeakMap.set, Set/WeakSet.add, Object+ObjectConstructor assign/defineProperty/defineProperties/freeze/preventExtensions/seal/setPrototypeOf, RegExp.compile) yields an `is` source in `valueShape`, and `followsOperandCall` is defined by exactly those `is` sources on libCall/extCall, so it is complete by construction; valueShape additionally follows `valueOf` by name (a superset). extCall is covered. Rows the catalogue calls fresh/part/opaque/view (concat, structuredClone, `[...xs]`, entries) produce no `is` source and are refused as before.
- (3) goldens --check 48 byte-identical; primitive-cond claim true as far as the extractor types go.
- (5) `rg -n -e 'case "cond":|case "logic":' exact.ts` -> no match.
- (4) Mutations vs the 3 new tests (whole file, 515): acrossRetyping:true killed (named test); every->some killed (2 tests); drop followsOperandCall guard killed (exclusion test). SURVIVES: passing `undefined` instead of `target` to the leaves (`leaves.every((leaf) => flowExact(leaf, undefined, ctx))`): all 515 tests pass, but my differential then finds 2,310 looser verdicts, e.g. `cond(c, [{a:1}], {a:1})` / `or`/`and`/`nullish` of an array literal and a record literal flowing into a record target: the array leaf is accepted because `array` needs the target to see it is viewed as a record (T-P3-15 non-record flow), and `object`/spread leaves use the target for slot and excess-key checks. That is the "same target at every leaf" rule of the Deliverables and it is unpinned.
- Also note: all three new tests passed on the old code, so they are guards of preserved behaviour, which is what the task asks; the gap above is that they do not guard the new code path's target propagation.
- CHECKLIST to approve:
  1. Add a test (red against the mutation above) in the T-P3-14/T-FLOW-10 describe: a cond and each logic op whose arms are an array literal and a record literal (and one with a nested object whose slot type is not the target's, or a spread leaf) flowing into a record target is refused when the same value without the wrapper is refused, and accepted exactly when the leaf alone is accepted at that target. Confirm it fails with `undefined` in place of `target`.
  2. Re-run the 3 mutations that are currently killed plus the new one; re-run `ownership-exact.test.ts` and `gen-tsir-goldens.mjs --check`; then re-request review (full `pnpm check` after rebase at that time).

### 2026-10-04T17:30Z · claude-impl-flow10 · in-progress → review
- Did: addressed the review (46ef977e). Added `every leaf of a conditional or logical choice is judged at the SAME target as the choice itself` to the T-P3-14 / T-FLOW-10 describe in `ownership-exact.test.ts`: a property over all leaf pairs (record literal, array literal, spread update, parameter) under cond, or, and, nullish, a nested cond and a logic nested in a cond; the wrapped value must be exact iff both leaves are exact alone. It goes through a function's return (`exactResults`), the one place a non-`undefined` target reaches `flowExact` (the widening and reflection sites pass `undefined`; locals and results pass their declared type); the premise `[true, false, true, false]` for the four leaves alone is asserted so a dropped target changes a verdict. No source change.
- Acceptance: mutations on `exact.ts` (each reverted, source cmp-clean): target→`undefined` (reviewer's mutation) killed by the new test; `acrossRetyping: true` killed (named as-cast test); `every`→`some` killed (3 tests); drop `followsOperandCall` killed (Object.assign test). `ownership-exact.test.ts` + `value-sources.test.ts` → 591 passed; `gen-tsir-goldens.mjs --check` → 48 goldens byte-identical; `pnpm check` (log flow10-check2.log) → only tests/differential/evaluate-decision.differential.test.ts (3 failed), 201 files / 6795 tests passed; check-steps 49..82 run individually → 20/20 exit 0.
- Evidence: commit 7582715e.
- Deviations: the reviewer asked for a test on the "refused iff leaf alone is refused" verdicts of the let/widening path; that path judges the choice at target `undefined`, so the target-sensitive verdict is pinned through the return path instead (the only path where it differs).
- Open: none.
- Next: unchanged from the previous entry.

### 2026-10-04T18:10Z · claude-reviewer-flow10 · review → done
- Verdict: APPROVED. Re-verified myself on the resubmitted tree (tests only; exact.ts unchanged).
- Mutations vs ownership-exact.test.ts (516): undefined-target at leaves -> killed (new same-target test); acrossRetyping:true -> killed; every->some -> killed (3 tests); followsOperandCall guard dropped -> killed. The earlier 2,310 looser verdicts of my 145k-comparison differential all came from the array-literal leaf under cond/logic, which the new test's premise and pairs pin; old-vs-new had 0 looser unmutated.
- Deviation "function return": every non-undefined target reaches flowExact through one line (the identity-leaf recursion); other target-bearing sites (exactLocalsOf with the local's type, nestedExact slot) share that line, so the mutation is pinned for all of them.
- Acceptance: rg deletion no match; named test passes; 590 passed (exact + value-sources); goldens --check 48 byte-identical; pnpm check on the rebased tree: only the baseline evaluate-decision.differential (3 tests), 204 files / 6829 tests passed; check-steps 49..82 run individually: all 20 exit 0.
