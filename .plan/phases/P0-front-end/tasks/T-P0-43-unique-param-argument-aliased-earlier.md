---
id: T-P0-43
title: "R-UniqueParam accepts a last-use argument that was aliased or stored BEFORE the call (`const y = x; touch(x); return y.n`)"
phase: P0
lane: front
status: done
owner: omp-front-own
claimed_at: 2026-09-29T18:30Z
size: M
priority: critical-path
depends_on: [T-P0-39]
human_gate: null
touches:
  - "packages/front/src/ownership/params.ts"
  - "packages/front/src/ownership/local.ts"
  - "packages/front/test/ownership-params.test.ts"
  - "packages/front/test/fixtures/ownership-local/input.ts"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: null
---

# T-P0-43 — Uniqueness of a last-use argument needs a no-earlier-alias check

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** critical-path
> **Depends on:** T-P0-39 · **Blocks:** T-P3-08 (added to its `depends_on`)

## Goal

`analyzeParamOwnership` decides that an argument is uniquely owned when the call is the LAST reference to the argument local in the caller. Spec 007 §4 requires that "no other reference is reachable afterwards": a reference created BEFORE the call (an alias binding, a store into a container, a capture) stays reachable and observes the callee's mutation, while the backward function rebinds only the argument name.

## Probes (verified 2026-09-29 by T-P0-39; `touch` mutates its parameter, called only below)

```ts
type Item = { n: number }
const touch = (b: Item): void => { b.n = 1 }
export const aliasBefore = (): number => { const x: Item = { n: 0 }; const y = x; touch(x); return y.n }        // JS 1
export const storedBefore = (): Item[] => { const x: Item = { n: 0 }; const bag: Item[] = []; bag.push(x); touch(x); return bag }
export const wrappedBefore = (): { inner: Item } => { const x: Item = { n: 0 }; const w = { inner: x }; touch(x); return w }
// analyzeParamOwnership: backwardFns has `touch`, no TSL-E301, in all three
```

## Deliverables

- the argument local must not have escaped by any site other than this call (reuse `ownership/local.ts` escape facts, exported per local WITH its escape sites so the call's own argument position is excluded; a callee that returns its argument is an alias of it);
- TSL-E301 for the three probes; controls: `fresh` (no alias), a read-only earlier use (`x.n` read), the accepted v0 residual (`x.f = 1` AFTER `f(x)` is a dead store) stays accepted;
- position tables through the total visitor; census (goldens byte-identical expected).

### 2026-09-29T20:50Z · omp-front-own · todo → review
- Branch: `tsl/T-P0-43-unique-param-alias`, STACKED on `tsl/T-P0-42-container-escape` (→ T-P0-41 → T-P0-40 → T-P0-49; none merged; `main` merged in for the claim). `check-plan`'s 9 overlap warnings are all pairs of these five stacked tasks.
- Did: `ownership/local.ts` exports `argumentOwnershipOracle(program)`: the retention fixpoint once, then per query the function's scan re-run with the queried call's own argument excluded (only when the callee does not keep that parameter AND the call's result is primitive or dropped: a kept result may be the argument), returning `escapedElsewhere`, `allocated` (every definition allocates, T-P0-42) and `isParam`. `ownership/params.ts`: a last-use argument is uniquely owned only if (1) no other argument of the same call references it (`touch2(x, x)`, `touch2(x, { inner: x })`: the callee's parameters are one object, the backward function rebinds only one), (2) it did not escape elsewhere (alias binding, store, wrap, capture, retaining callee, a callee that keeps it, a kept result), (3) it is allocated by the caller or is a parameter of it (a local bound to a part of another value, a loop element, a callback parameter are not unique). Else TSL-E301 with the reason. `CallSite` carries the call expression.
- Also closed (the T-P0-49 residual, same attribution family): a mutating-table call whose operand has no local root (`pick(item).push(1)`) now writes, below their slots, every local that flows into the operand (TSL-E300 after the escape into the call; a parameter is marked pending); a fresh-temporary operand writes only itself. The census caught the first version of this (it refused the corpus's `unionFields`: `[...new Set([...a, ...b])].sort()`); fixed and pinned by a control test.
- Probes (`$S/probe43`: the three task probes + `sameTwice` + `fresh`): main, extraction: all refused at lowering (`touch`/`touch2` TSL-E314, callers TSL-E217 / TSL-E313). main, pass level: no violation, `touch` and `touch2` in `backwardFns`. Branch, extraction: unchanged. Branch, pass level: `touch` TSL-E301 for `aliasBefore`, `storedBefore`, `wrappedBefore`; `touch2` TSL-E301 for `sameTwice`; `backwardFns` empty.
- Tests (failing first): fixture `ownership-local/input.ts` gains `touch`, `touchRead`, the probes `aliasBefore`, `storedBefore`, `wrappedBefore`, plus `sameTwice`, `partOfOther`, and controls `freshArg`, `readBefore`, `deadStoreAfter` (the accepted v0 residual); `ownership-params.test.ts` "uniqueness of a last-use argument (T-P0-43)": the extracted probes and controls, synthetic alias / store / wrap / capture, passed twice (directly and inside another argument), bound elsewhere, controls (fresh, caller parameter), the retaining store in every statement / expression position. Before (local.ts + params.ts at HEAD): 62 failed / 1 passed. `ownership-local.test.ts` "a mutating call through a call result": before, 1 failed / 1 passed; the fresh-temporary control failed on the first version (1 failed) and passes now.
- Acceptance: `pnpm check` → exit 0 (vitest 3572 tests; load ≈ 9–19; one earlier focused run had a single 5.6 s timeout of an unrelated fixture-extraction test under load, passing alone in ≈ 200 ms; the full gate never timed out). `pnpm tsc -p packages/tsconfig.json` → 0. `node scripts/check-plan.mjs` → 211 tasks valid. `gen-tsir-goldens.mjs --check` twice → 48 byte-identical; `gen-corpus-lean.mjs --check` twice → 97 byte-identical. Census (`$S/census.mjs`, both passes over every golden module): 90 functions, 0 local / 0 param violations (= main).
- Deviations: rules (1) and (3) and the call-result attribution go beyond the listed deliverable; each is a silent acceptance of the same "another reference observes the mutation" kind. No file outside `touches`.
- Open: none new. Residual precision (loud only): the live-iteration check still treats a fresh-temporary operand inside a loop body as unattributable (TSL-E306 for `[...ys].sort()` in a `for...of`), pre-existing; T-P0-44 owns escape precision.

### 2026-09-29T21:25Z · omp-reviewer · review → done (with a reviewer amendment)
- Rebased onto `main` after the T-P0-42 merge (4 commits replayed).
- Failing first: `local.ts` + `params.ts` at `main` → `ownership-params.test.ts` + `ownership-local.test.ts` 63 failed / 2165 passed (62 + 1 as claimed). The `unionFields` regression is pinned ("control: a fresh temporary operand writes nothing that another name holds", the corpus shape cited) and the census stays clean.
- Probes (reviewer fixtures `rv-c`, `rv-c2`, pass level, no `owns` annotation on the callee): TSL-E301 for `m.set("k", x); touch(x)`, `const w = keep(x); touch(x)` (a retaining callee), `const z = k ? x : y; touch(z)`, `[inner]` then `touchArr(inner)`, a closure returning `w` then `touchW(w)`; accepted: a fresh last use, a last use inside a loop body. **Two silent acceptances found and fixed (reviewer amendment commit "an argument holding a shared value is not unique …")**: (1) `const x = { n: 0 }; const w = { inner: x }; touchW(w); return x.n` with `touchW = (w) => { w.inner.n = 1 }` was accepted (`w` is fresh, unaliased, last use) — Node 1, the backward function rebinds only `w`: R-UniqueParam now also refuses an argument whose storage holds, by reference, a value another name or the outside holds (`ArgumentOwnership.holdsShared`, from T-P0-42's contents: initializer, place store, reassignment, mutating call); fresh contents stay accepted. (2) a write through a function value's OWN parameter (`aa.forEach((a) => { a.push(9) })`, `arr.forEach((v) => { v.items.push(1) })`, `aa.map((a) => { a.push(9); … })` with `aa = [inner]`, and `const g = (a) => { a.push(1) }; g(inner)`) writes the caller's value (Node: `inner.length` 1) and was accepted by `local.ts` (a lambda parameter was not a tracked root, `continue // captures`); now TSL-E300 for every deep write / mutating-table call rooted at a lambda parameter (the v0 policy of T-P3-05: a lambda that mutates its parameter is refused; TSL-E230 already refuses the assignment form at lowering; the parameter side is in T-P0-40's `mutatesParams`). Tests: 1 synthetic case group in `ownership-params.test.ts` (shared local, module value, place store → E301; fresh contents → accepted) and a describe in `ownership-local.test.ts` (mutating call / element write / static through a callback parameter, a function value called later, the write in every statement position of the callback body, a read-only callback control): 30 failed before the amendment, pass after.
- Tests: `git diff main -- packages/front/test` removes no line; no T-P0-33/38/39/47 test changed.
- Gates (branch with the amendment): `pnpm check` → exit 0 (158 s, vitest 3604 passed; load 3.7–6.4); `pnpm tsc -p packages/tsconfig.json` → 0; `check-plan` → 212 valid; `gen-tsir-goldens --check` ×2 → 48 byte-identical; `gen-corpus-lean --check` ×2 → 97 byte-identical; census (both passes over every golden module) → 90 functions, 0 local / 0 param violations, 0 backward (no over-refusal from the amendment).
- Decision: approved with the amendment, merged fast-forward.
