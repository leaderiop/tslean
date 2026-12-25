---
id: T-P6-174
title: "A destructuring or for-of target stores a constant into a fresh container unseen, so a write through it changes a constant the model keeps"
phase: P6
lane: front
status: done
owner: wf160-impl-T-P6-174
claimed_at: 2026-12-25T04:03Z
size: S
priority: critical-path
depends_on: [T-TRK-58]
human_gate: null
touches:
  - "packages/front/src/lower/module-init.ts"
  - "packages/translate/test/fresh-container-targets.test.ts"
  - "packages/translate/test/fixtures/fresh-container-targets/**"
  - "fixtures/README.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-174 — an element that is a destructuring or for-of target is a store

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf158-impl-T-P6-170`, found while probing the witness of T-P6-170.

## Goal
The module-state scan counts every form that stores into an element of a fresh container, not only `c[k] = v`.

## Why
A wrong value, not a refusal. On `main` `62bd1a1b7` and on the branch of T-TRK-58 (`1c3be08ff`, where it was run):

```ts
const F: { A: number } = { A: 1 }
{ const o = { x: { A: 0 } }; [o["x"]] = [F]; o["x"].A = 90 }
export const f = (n: number): number => F.A + n
```

`F` and `f` are extracted; Node answers 90 for `f(0)`, the model reads the initializer, 1. The same holds for `({ y: o["x"] } = { y: F })` and `for (o["x"] of [F]) {}`.

`containerUse` takes an element access of the container for a read unless it is the left side of a binary assignment. In a pattern or a for-of head its parent is something else, so the stored constant is not seen and the container still counts as fresh.

T-P6-170 is the neighbouring case (what a new program object holds); it is delivered in T-TRK-58, with its rows in `container-reads.test.ts`, and does not touch this function.

## Read first
- `containerUse`, `freshContents`, `writesTarget` in `packages/front/src/lower/module-init.ts`

## Instructions
1. Record the three witnesses above red: extracted, Node 90.
2. An element access that is an assignment target in any other form than `c[k] = v` (array and object pattern, with or without a default, rest element, for-of and for-in head, a target wrapped in parentheses, `!` or `as`) makes the container not fresh.
3. Controls that are refused today and stay so: `c["push"](F)`, a method of the literal that stores through `this`, a callback that stores through its array argument.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/fresh-container-targets.test.ts packages/translate/test/module-statements.test.ts packages/translate/test/container-reads.test.ts` → exit 0; the witnesses are refused, a read `c[k]` and a store `c[k] = {…}` stay accepted
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, or each changed file is explained
- [x] Hand-applied mutants of the new rule are killed
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

## Out of scope
- What a new program object holds (T-P6-170).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T04:25Z · wf160-impl-T-P6-174 · in-progress → review
- Did: `packages/front/src/lower/module-init.ts`: new `isAssignmentTarget` (left side of an assignment operator, element of a pattern at any depth, for-of and for-in head, each also in parentheses or under a type assertion); `containerUse` takes an element access in such a position for a store of an unknown value, so the container is not fresh. New `fresh-container-targets.test.ts` and fixture, its provenance row, and its `SPAWNING_TESTS` entry.
- Two shapes beside the three witnesses had the same wrong value and are closed by the same rule: a default (`[o["x"] = { A: 0 }] = [F]`, whose inner `=` was read as the store `c[k] = v`), and a property named `length` or `size` (`[o.length] = [F]; o["length"].A = 90`), which the scan took for a read of the count.
- Red first: before the change the 17 witnesses written then were `extracted` while Node reads 90, and the 7 controls were `refused`. `(o["x"]) &&= F` and `[<R>o["x"]] = [F]` were added after the change; their mutants below show that they need the rule.
- Acceptance:
  - `npx vitest run packages/translate/test/fresh-container-targets.test.ts packages/translate/test/module-statements.test.ts packages/translate/test/container-reads.test.ts tests/vitest-projects.test.ts` → exit 0, 4 files, 22 passed (after the rebase)
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 53 goldens byte-identical
  - `pnpm check`: deferred to the sentinel (§9.2)
- Gates (before the rebase from `33c82b464`; what came in under `packages/` is T-P6-153, in translate): `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-174`, `gen-corpus-lean.mjs --check` (158 files), `gen-loop-examples.mjs --check` → exit 0 each. The 3 task files, `vitest-projects` and the test files that name `module-init` or `TSL-E244` → exit 0, 19 files, 364 passed.
- Check-steps (`scripts/run-check.mjs --step`): 10, 11, 12, 13, 70, 71-census-freshness, 71-tsir-determinism, 72, 73, 82, 83, 84, 85 → ok. The first run of 71-census-freshness was cut by my own 180 s limit (exit 143); it passed when run without one (273 s). 74 and 75 not run: the corpus is byte-identical.
- Tree: `3a5944ca0348173b5f029f92ee7abbab91568272` (`d44331d36`); base `0f489ca1e`
- Baseline-only: not measured (no full check, §9.2)
- Probes: 19 mutants by hand, 19 killed, all by `fresh-container-targets.test.ts`; the row whose status changes is named.
  - case removed: parentheses → `parenthesizedRead`; `as` → `listAssertedRead`; `satisfies` → `satisfiedRead`; `<T>` → `prefixAssertedRead`; `!` → `nonNullRead`; array literal → `listedRead`; object literal → `namedRead`; property → `namedRead`; spread element → `restedRead`; object rest → `objectRestedRead`; for-of → `loopedRead`; for-in → `keyLoopedRead`
  - any child of a for head → `loopedOfRead`; either side of a binary → `givenOfRead`; any binary operator → `comparedOfRead`; only `=` → `compoundRead`
  - call removed: at `c[k] = v` → `listDefaultedRead`; at the element access → `listedRead`; at `length`/`size` → `lengthListedRead`
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: the fixture and the test
- Deviations: 1. the draft rows of the T-P6-170 agent (getter, inherited field, conditional `new`, a class that shadows `Map`) are added as controls; refused before and after. 2. A for-in head and an object rest are refused though they cannot store the constant, as instruction 2 asks (`keyLoopedRead`, `objectRestedRead`).
- Open: none
- Next: the reviewer runs the pre-merge gate of §9.2 rule 3 (suites of front and translate).

### 2026-12-25T05:07Z · wf160-rev-T-P6-174 · review → done
- Verdict: approved (§9.2). Diff against the task, `touches` and tracker diff: clean. Deviations accepted: `length`/`size` is the same hole in the same function (its row reads 90 in Node and is extracted without the call); the for-in head and the object rest are refused as instruction 2 asks; the `vitest.config.ts` entry is membership-only.
- Acceptance re-run: the 3 test files → exit 0, 15 passed; `gen-tsir-goldens.mjs --check` → exit 0, 53 goldens byte-identical.
- Mutations: 15 by hand, 14 killed by `fresh-container-targets.test.ts` (six cases dropped, the for head always and never, no left check, default `true`, no lower bound, each of the three calls dropped). One survived: no upper bound on the assignment operators, so `(o["x"]) instanceof C` counts as a store (a needless refusal, no wrong value).
- Reviewer row added (test gap, no code change): `comparedOfRead` also tests `(o["x"]) instanceof Date`; the survivor is killed by it.
- Probes, 12 throwaway shapes against Node: computed property name, elision inside a closure, default in a for-of object pattern, two-level element, stacked wrappers, nested object rest, store of a loop variable, element in a second container, a container held by another, spread of an array pattern → refused; an element as a shorthand default and as a computed key → extracted with Node's value. No wrong value.
- Pre-merge gate, on 0f489ca1e:
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 3987 tests in 265 files (record c4eb9a5238813507); `packages/front` → exit 0, 10155 tests in 227 files (record 933585a0fa9e6c9c)
  - source guards → exit 0, 259 tests; the wave's 8 named files → exit 0, 312 tests
  - static steps of §9.2 rule 3 → exit 3 (their pass); check-steps 71-census-freshness, 71-tsir-determinism, 72, 73, 88 → exit 3, each ok
  - `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan`, `--touches-diff T-P6-174`, `gen-corpus-lean`, `gen-loop-examples` (`--check`) → exit 0 each
- Main moved (T-P6-176, T-P6-182: `packages/translate`, `EmittedLoops.lean`, `fixtures/README.md`): rebased, all README rows kept; typecheck, touches, the three generators and the static steps again, and 22 test files (this task's, theirs, guards, `vitest-projects`) → green, 432 tests.
- R4: goldens and corpus unchanged, so the digest is too. Flakes: none.
- Baseline-only: not measured (no full check, §9.2). `pnpm check`: deferred to the sentinel (§9.2).
