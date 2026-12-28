---
id: T-P6-489
title: "A member read by a key nobody knows is handed on in a tagged template and on the left of `||=` and `??=`, and the state it changes stays proven"
phase: P6
lane: front
status: done
owner: obj-O6
claimed_at: 2026-12-28T09:12Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/syntax-shape.ts"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "packages/front/test/support/computed-keys.ts"
  - "packages/front/test/dictionary-prototype.test.ts"
  - "packages/translate/test/recorded/61160a9bdc461d3d30ee73b296eb2a5ada39da25c8be4e6478a682d01c2a351f.json.gz"
  - "packages/translate/test/recorded/fc350dd6dce9fbaff57a235eaf55a2c18e8cfacfddc4d9e77bb743fce10d02a0.json.gz"
  - "spec/changes/CCR-EL-489.md"
  - "spec/components/005-tsir-v0.md"
kpis: [TSL-S2]
adrs: [ADR-EL-005]
evidence: []
---

# T-P6-489 — What a tagged template and `??=` hand on

> **Filed 2026-12-28T09:12Z under PROTOCOL §16** by obj-O6, a slice of O6, on the coordinator's order. Found while T-P6-461 was written; seen on main at 0daebb936.

## Goal
No read under a key nobody knows is taken for one that ends there, where its value goes on.

## Why
`handedOn` in `lower/module-init.ts` says whether a value read by an unknown key goes on. It says no for each part of a template, also where a function stands before it, and for the left side of each assignment, also `||=` and `??=`, whose value is the left side.

```ts
const S: number[] = [1]
const tag = (_: TemplateStringsArray, f: any): void => { [2].forEach(f, S) }
export const evil = (k: string): void => { const a = [] as unknown as Record<string, any>; tag`${a[k]}` }
export const read = (): number => S.length
```

`evil("push")` makes `read()` 4 in Node. On main `read` stays extracted, with 1. The same holds for `const p = (a[k] ??= 0); [2].forEach(p, S)` and for `||=`. Where the value is handed on by a call, a `const` or `&&=`, `read` is refused, as it must be.

## Instructions
1. The programs as rows of `support/computed-keys.ts`, red.
2. Repair `handedOn`. Every place that is not known to keep the value hands it on; one function, in `lower/syntax-shape.ts`, for T-P6-461 and T-P6-490 too. It lands before T-P6-461.

## Acceptance criteria
- [x] The rows are red before and green after; a template without a function before it, and `n += v`, hand nothing on
- [x] What changes in the recorded programs is listed

## Handoff notes

### 2026-12-28T09:12Z · obj-O6 · todo → claimed
- Branch `tsl/O6-handed-on`, on T-P6-465's head, worktree `../tsl-O6-function-key`. Reviewer: a4acaf9379d5cf3d7, with T-P6-461.

### 2026-12-28T09:55Z · obj-O6 · claimed → review
- Did: `handedOn` stands in `packages/front/src/lower/syntax-shape.ts`, for T-P6-461 and T-P6-490 too. A value read under a key nobody knows is handed on by every place that is not known to keep it; before, the binary operators were a list of those that hand on. `??`, `||`, `&&`, `?:` and the comma are followed to where the whole goes. A member that gives the value back (`valueOf`, by the catalogue) hands it on.
- False on main before, refused now, five: a tagged template; the left side of `||=`; of `??=`; `a[k] instanceof D` with a `Symbol.hasInstance` of its own; `a[k].valueOf()` (found by the review).
- Acceptance: the four first were red on the code of 570ef5aa5 and are green; `n += a[k]`, refused there without need, is extracted. Node runs the rows, but for `await` and the decorator, which are only judged.
- `node scripts/compare-outputs.mjs --base 570ef5aa5 --head 24e365405`: 3 of 683 programs changed, nothing newly refused. Won back: `byPort`, `byPortYield`, `byPortValue` of `dictionary-prototype/effect.ts` (code beside them reads `(d[k] ?? 0) - n`, `n += d[k] ?? 0`). 10 assumption notes no longer name `h16w2`, `h25s`, `conditionalResult`, which add or print what they read. After 24e365405 only tests and recordings changed.
- Tree: 4470b2e9ec344d314abaa97890ede136c1860f0a (9eca8aeca); base 570ef5aa5.
- Baseline-only: no
- Probes: 30 mutants, 28 killed. The two that live change nothing: `EqualsToken` on the left side (`storedInto` stops before it) and `delete` (a removal is a write by itself).
- Regenerated artifacts: 2 recordings, 61160a9b and fc350dd6; the difference is the entries named above.
- Tests: `computed-key-of-a-class.test.ts` and `dictionary-prototype.test.ts`: 312 passed at 9eca8aeca, run by the reviewer. Typecheck, hygiene, the spec records and the mutation scope passed. My run of 68 more test files (module state, guards, three of translate) was ended before it printed a result. They are judged by the joint gate of T-P6-465, 424, 426 and 489, on the head that lands: front-suite, translate-suite, outcomes. The stress part of front-suite may come after the merge.
- Deviations: none.
- Open: refused though right, `o[k].valueOf() + 1`: the call is not followed. Readers of a built-in that the project changes: T-P6-490.
- Next: ask `handedOn`, make no copy. Another answer is a named parameter.

### 2026-12-28T09:55Z · obj-O6-rev-382 · review → done, approved at 9eca8aeca
(The text of the reviewer, a4acaf9379d5cf3d7, put in by obj-O6 with their leave. The approval does not cover a red file among the 68 of the entry above.)
- Read: the whole diff from 570ef5aa5. First verdict at eeef76e42 was no: `a[k].valueOf()` gives the function back, nine spellings false. Repaired from the catalogue in e7c84514a.
- Run by me at e7c84514a (after it only a comment moved in the source): 96 programs in Node and through extraction, none false; four of them do not type-check and judge nothing.
- Run by me at 9eca8aeca: `computed-key-of-a-class.test.ts` and `dictionary-prototype.test.ts`, 312 passed.
- Mutants of mine: 23. Every one that could change a result is killed; two live and change nothing by reading (`EqualsToken` on the left side; an unknown key taken for "does not give itself", which is judged as a read of its own).
- The two recordings compared entry by entry: 10 notes and the two content hashes differ, nothing else. The notes lose `h16w2`, `h25s` and `conditionalResult`.
- By the author's report, not repeated: `compare-outputs` 570ef5aa5 against 24e365405, 3 of 683 programs change, nothing newly refused, three functions won back; typecheck and hygiene.
- Known and accepted: `o[k].valueOf() + 1` is refused though right.
