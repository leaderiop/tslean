---
id: T-P1-21
title: "Array includes/indexOf over numbers: erased fractional values compare equal (silently wrong meaning)"
phase: P1
lane: lean
status: done
owner: omp-lean-21
claimed_at: 2026-09-29T13:37Z
size: M
priority: critical-path
depends_on: [T-P0-30]
human_gate: null
touches:
  - "lean/TsLean/Array.lean"
  - "lean/TsLean/Map.lean"
  - "lean/TsLean/Set.lean"
  - "lean/TsLean/Tests/GridCollections.lean"
  - "scripts/grids/collections.mjs"
  - "packages/translate/test/frac-search.test.ts"
  - "packages/translate/test/fixtures/frac-search/**"
  - "packages/translate/test/eq-audit.test.ts"
  - "spec/components/015-jscollections-semantics.md"
  - "lean/TsLean/Tests/Array.lean"
  - "lean/TsLean/Tests/GridArray.lean"
  - "scripts/grids/array.mjs"
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/**"
  - "spec/components/014-jsarray-semantics.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: CCR-EL-149
---

# T-P1-21 — Array includes/indexOf over numbers: erased fractional values compare equal

> **Status:** `done` · **Size:** M · **Lane:** lean · **Priority:** critical-path
> **Depends on:** T-P0-30

## Goal

`Array.prototype.includes` / `indexOf` / `lastIndexOf` over `number` elements must never answer from the erased payload of two finite non-integers. Follow `JsNum.strictEq`: two `frac` operands are a model failure (`nonIntegral`), not "equal".

## Why (probed 2026-09-29 by the T-P0-35 reviewer): SILENT WRONG MEANING, reachable today

`TsLean.Array.sameValueZeroNum` and `strictNum` end in `a == b` on `JsNum`, and `JsNum.frac` (every finite non-integer, value erased) is `frac == frac`. T-P0-30 emits both rows for number elements. Probe (extract + real Lean `#eval`, emitted `incFrac`/`idxFrac`/`incFracArg`):

```ts
export const incFrac = (): boolean => [0.5].includes(0.7)   // JS false
export const idxFrac = (): number => [0.5].indexOf(0.7)     // JS -1
export const incFracArg = (xs: number[], x: number): boolean => xs.includes(x)
```

Lean: `incFrac` = `some (Except.ok true)`, `idxFrac` = `some (Except.ok (JsNum.int 0))`, `incFracArg [.frac] .frac` = `true`. Same hazard for `lastIndexOf` and the `JsKey`/`Map` key paths in `lean/TsLean/Map.lean` that use `sameValueZeroNum`. No corpus function is affected today (TsLeanCorpus census); any user code that searches an array of non-integers is.

## Deliverables

- lean: fallible element equalities (`sameValueZeroNumM`, `strictNumM : JsNum → JsNum → JsResult ε Bool`, `frac`/`frac` fails `nonIntegral`, NaN/zero/infinity cases unchanged) and monadic `includesM`/`indexOfM`/`lastIndexOfM`; keep or deprecate the pure forms with a docstring that they must not be used for `number` elements. Grids (`scripts/grids/array.mjs`) regenerated; a `#guard` for `[frac].includes(frac)` failing.
- translate: the number-element rows use the monadic forms; every other element type is unchanged (opaque external).
- Map/Set key equality in `Map.lean`: same treatment or a documented refusal of number keys that may be fractional.
- spec 014 §5/§6.3 updated with a CCR; `check-plan`/registries/links/ccr gates.
- Merged proofs that mention the pure forms are listed and re-proved (statement diff recorded).

## Acceptance criteria

- [x] the three probes above no longer answer a Boolean/index for erased fractional operands (fail `nonIntegral`); integral, NaN, +-0, infinity rows unchanged (Node-derived grids)
- [x] `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests`, `node scripts/check-lean-axioms.mjs` for the three libraries, spec gates, `pnpm check` exit 0

## Out of scope

- Object-typed membership (TSL-E304, T-P3-08).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-29 · omp-reviewer · created (finding of the T-P0-35 review)
- Evidence: probe above (translate test harness, real Lean `#eval`); `lean/TsLean/Array.lean:91-102`, `lean/TsLean/Num.lean` (`strictEq`).

### 2026-09-29T16:05Z · omp-lean-21 · claimed → review
- Did: `TsLean.Array.sameValueZeroNum`/`strictNum` REMOVED; `sameValueZeroNumM`/`strictNumM : JsNum → JsNum → JsResult ε Bool` (over `JsNum.strictEq`: frac/frac fails `nonIntegral`; NaN, ±0, infinities, integers unchanged) and `includesM`/`indexOfM`/`lastIndexOfM` (JS order, stop at first hit; a frac-vs-frac comparison reached before a hit fails, a hit before it answers). The generic pure `includes`/`indexOf`/`lastIndexOf` stay for exact element types, docstrings forbid number elements. Same flaw in `JsKey.sameValueZero` (used by `JsMap`/`JsSet`; `new Set([0.5, 0.7])` had ONE element in Lean, two in JS): added `JsKey.sameValueZeroM`, `JsMap.hasM/getM/setM/deleteM/ofEntriesM`, `JsSet.hasM/addM/deleteM/ofValuesM`; the pure forms remain (exact for string/boolean and integral/NaN/infinite keys, documented not for frac keys). Translator: rows `includes`/`indexOf` -> `TsLean.Array.includesM sameValueZeroNumM` / `indexOfM strictNumM` (monadic), `Set` constructor over a NUMBER element type -> `TsLean.JsSet.ofValuesM` (string/boolean sets keep pure `ofValues`); `libRow` picks the row per expression. Spec 014 §5/§6.3/§9, 015 §1/§7, README, CCR-EL-149.
- Failing-first: new `packages/translate/test/frac-search.test.ts` (fixture `fixtures/frac-search/input.ts`, the two task probes plus `incFracArg`, `idxFracArg`, `setNums`, `setOne`) run on the UNFIXED code (`git stash` of lean/TsLean + translator src, then `lake build TsLean`): both tests failed; the emitted Lean was `TsLean.Array.indexOf TsLean.Array.strictNum ...` and the control (`#guard (incFrac).run = some (.ok true)`) COMPILED AND PASSED, i.e. real Lean answered `[0.5].includes(0.7) = true`. After the fix: 3 passed.
- Node outputs (v22.22.0, fresh run, `.../scratchpad/node-probe.txt`): `[0.5].includes(0.7)=false`, `[0.5].indexOf(0.7)=-1`, `includes([0.5],0.5)=true`, `([0.5],1)=false`, `([1,0.5],1)=true`, `([0.5,1],1)=true`, `([NaN],NaN)=true`, `indexOf([NaN],NaN)=-1`, `includes([0],-0)=true`, `indexOf([-0],0)=0`, `([Infinity],Infinity)=true`, `indexOf([-Infinity,Infinity],Infinity)=1`, `includes([0.5],NaN)=false`, `indexOf([0.5],Infinity)=-1`, `indexOf([0.5,1,0.7],1)=1`, `indexOf([1,0.5,1],1)=0`, safe edge `includes([2^53-1],2^53-1)=true`, `([2^53-1],2^53-2)=false`, `indexOf([-(2^53-1),2^53-1],2^53-1)=1`, `[...new Set([0.5,0.7])]=[0.5,0.7]`, `[0.5,0.5]->[0.5]`, `[1,1]->[1]`, `[NaN,NaN]->[NaN]`, `[0,-0]->[0]`, `[0.5,1]->[0.5,1]`. Lean: frac/frac rows fail `nonIntegral` (the JS answer depends on the erased value); every other row equals Node.
- Grids: `scripts/grids/array.mjs` (13 arrays x 13 keys x {includes,indexOf,lastIndexOf} = 507 search rows, was 75, with 2.5 as a second frac stand-in, ±0, ±Infinity, ±(2^53-1), 2^53-2, empty array; each row's non-fault answer is checked equal to Node's, each fault row checked to have frac operands on both sides) -> `GridArray.lean` 692 guards; `scripts/grids/collections.mjs` gains 355 number-key rows (`hasM/addM/deleteM/ofValuesM`, `Map hasM/getM/setM/deleteM/ofEntriesM`, each non-fault row checked against Node's own Set/Map) -> `GridCollections.lean` 623 guards; hand tests in `lean/TsLean/Tests/Array.lean`. Pure grid callbacks that used `strictNum`/`sameValueZeroNum` now use `decide (x = .int k)` / `strictNumM`.
- Acceptance / commands (all in /Users/mohammadalmechkor/Projects/Perso/tsl-T-P1-21, branch tsl/T-P1-21-array-number-search-frac; machine load average 15-60 from unrelated processes, no timeouts hit):
  - `lake build TsLean TsLean.Tests TsLeanCorpus TsLeanProofs` -> Build completed successfully (113 jobs), log `scratchpad/lake-full-omp21-1.log`, 0 `error`.
  - `node scripts/check-lean-axioms.mjs TsLean|TsLeanCorpus|TsLeanProofs` -> clean (1076 / 1788 / 432 declarations).
  - 47/47 `lake build TsLeanCorpus.Apps.<M>` -> 0 failures (`scratchpad/mod-omp21-*.log`).
  - `node scripts/gen-lean-grids.mjs --check`, `gen-tsir-goldens.mjs --check`, `gen-corpus-lean.mjs --check`, each twice -> up to date / 48 goldens / 97 corpus files byte-identical.
  - `spec/scripts/check-registries|check-links|check-ccr` -> OK; `node scripts/check-plan.mjs` -> exit 0.
  - `pnpm vitest run packages/translate` -> 21 files, 220 tests passed (before adding the corpus-scan test); `pnpm check` -> exit 0 (second run; the first run failed only on a TS typing error in my new test, fixed in the next commit), log `scratchpad/pnpm-check-omp21-2.log`.
- Corpus effect: NONE. `gen-tsir-goldens` and `gen-corpus-lean` regenerated with zero diffs; no corpus declaration uses `includes`/`indexOf` over numbers or a numeric `Set` (a test now scans lean/TsLeanCorpus for the old names). Hard-coded totals unchanged (48 goldens, 97 corpus files, 47 modules).
- Proof effect: NONE to statements. Dumped `pp.all` types of all 288 `TsLeanProofs` theorems on the base commit 323cdc8 and on the branch: identical; `Lean.collectAxioms` of the same 288: identical (only `propext`/`Classical.choice`/`Quot.sound` subsets). No proof edit was needed (the only proof touching these, `TsLeanProofs.SecurityLabel`, uses `JsKey.sameValueZero` on string keys; its `simp [JsKey.sameValueZero]` still works). The only differing constants are the auto-generated equation lemmas `TsLean.JsKey.sameValueZero.eq_N` (5 instead of 4; the library definition's num branch is now inline).
- Audit: `Array.sameValueZeroNum`/`strictNum` (fixed, removed), `lastIndexOf` (model fixed via `lastIndexOfM`; there is no registry entry so the front-end keeps it the opaque external, no translator hazard today), `JsKey.sameValueZero`/`JsMap`/`JsSet` (fixed with M forms; translator emits `ofValuesM` for number sets; `Set/Map.has/get/set/add` calls are opaque externals with no model so no wrong meaning), `ReadonlyArray.includes/indexOf` (unregistered, opaque), `Object` keys are strings (exact), `JsNum.strictEq` already sound. There is no `Array.sameValueZero` definition (only the Num variant). Residual: the pure `JsSet.has/add/ofValues`, `JsMap.has/get/set/delete/ofEntries` and pure `Array.includes/indexOf/lastIndexOf` still accept a frac key/element if hand-written Lean calls them; documented, not emitted. No follow-up task filed (nothing left unfixed on the emitted path).
- Deviations: added paths to `touches` (Set.lean, GridCollections.lean, scripts/grids/collections.mjs, spec 015, frac-search test + fixture, eq-audit comment); checked no other in-flight task touches them (T-P0-37/38 are packages/front; T-P0-37 also lists packages/translate/test/** and spec/README.md, append-only/disjoint files). The CCR revision bump to 1.150 will need re-bumping at merge if T-P0-37 (CCR-EL-148) lands first (PROTOCOL §8). Left `Array.includes/indexOf/lastIndexOf` pure generic forms in place (allowed by the task).
- Open: none. Reviewer: rebase, rerun `pnpm check`, merge ff-only, `status: done`, regenerate TRACKER.

### 2026-09-29T16:55Z · omp-reviewer · review → done (rebased on 685d05f, merged ff-only)
- Rebase: one conflict, `spec/README.md` Document Control (T-P0-37 took 1.150): both entries kept in merge order, this task re-bumped to **1.151** (CCR-EL-149; CCR-EL-148 belongs to T-P0-37). No task-id collision.
- Re-run: `pnpm check` exit 0 twice on the rebased branch (2m26s at load ~4; 2m41s after the reviewer docstring commit, load ~6); generators `--check` x2 (tsir 48 goldens, corpus 97 files, grids) byte-identical; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests` ok; `check-lean-axioms` TsLean 1076 / TsLeanCorpus 1788 / TsLeanProofs 432 clean; check-registries/links/ccr/dod-table/check-plan exit 0; `pnpm tsc -p packages/tsconfig.json` clean; per-module 47/47.
- Verified independently: (1) proofs: dumped `pp.all` type and `collectAxioms` of every theorem declared in a `TsLeanProofs` module on main's Lean sources vs the branch (380 vs 381 constants): the 288 `TsLeanProofs.*` statements and their axiom sets are identical (only `propext`/`Classical.choice`/`Quot.sound` subsets, no `sorryAx`); the only diff is the auto-generated equation lemmas of the library's `TsLean.JsKey.sameValueZero` (`eq_1..4` -> `eq_1..5`, the num branch is inline now, same meaning). (2) grids: a fresh Node harness (`scratchpad/rev/nodegrid21.mjs`) re-derives all 507 Array rows by simulating the JavaScript algorithm (left-to-right for includes/indexOf, right-to-left for lastIndexOf, stop at first hit, fault at the first frac/frac comparison reached): 507/507 agree with the committed Lean expectations (24 fault rows), and the 483 non-fault rows also equal native Node `includes/indexOf/lastIndexOf` on real values; `nodeset21.mjs` does the same for the 178 Set rows (hasM/addM/deleteM/ofValuesM, 26 fault rows): 0 mismatches. Direct Node: `[0.5].includes(0.7)=false`, `[0.5].indexOf(0.7)=-1`, `[1,0.5].includes(1)=true`, `[...new Set([0.5,0.7])].length=2`. (3) policy: a frac/frac comparison fails `nonIntegral` exactly like `JsNum.strictEq` (EL-COMP-006 §2/§4: "Operations described as `fail e` return `failModel e`… Proofs claiming normal completion MUST show the failure unreachable"; `frac` against int/infinity/NaN is decided false); a fault therefore means "outside the model" (no `.ok` can be proved on that path), never a wrong Boolean; real JS answers false where the model faults. Over-faulting case noted: `deleteM`/`JsSet.deleteM` scan the whole entry list (no early stop), so a set holding two erased fracs faults even when the key hits earlier; safe direction.
- Translator probes (scratch fixture, deleted): `number[]`, alias `N[]`, `Score = N` `includes`/`indexOf` -> `includesM sameValueZeroNumM` / `indexOfM strictNumM`; `readonly number[]` and `lastIndexOf` stay the opaque external; `string[]`, `boolean[]`, `bigint[]`, `P[]`, string-literal enum arrays, `(number|undefined)[]`, `(number|null)[]` -> opaque externals (never the pure forms); `(number|string)[]` and `0|1` refused E103; `new Set(number[])`, `new Set<N>`, `new Set<number>([0.5,0.7])` -> `JsSet.ofValuesM` (the last faults, JS has two elements); string/boolean sets keep pure `ofValues`; `Set/Map` `has/get/add/set` are opaque externals; `new Map(entries)` refused E115. Pre-existing and loud (Lean type error, not silent): `new Set(xs)` over `(number|undefined)[]` emits `List.map JsKey.str xs` (fails to elaborate).
- Reviewer edit: docstring caveat added to the pure `JsMap.get/set/delete/ofEntries` and `JsSet.add/delete/ofValues` (only `has` and `JsKey.sameValueZero` carried it); comment-only, proofs rebuilt.
- Residual decision: hand-written Lean calling the pure forms with a possibly-frac key is ACCEPTED as a documented v0 limit, no follow-up: the pure forms are the exact ones for string/boolean/integral keys and the merged proof `TsLeanProofs.SecurityLabel` depends on them (string keys); the corpus externals are `opaque` (no bodies), and an ASSUMPTION relating an external to a pure form is an explicit, reported contract; docstrings and spec 014 §5 / 015 §1 forbid frac keys; the translator never emits a pure form for a number element/key.
- Open: none.
