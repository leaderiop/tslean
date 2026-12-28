---
id: T-P6-489
title: "A member read by a key nobody knows is handed on in a tagged template and on the left of `||=` and `??=`, and the state it changes stays proven"
phase: P6
lane: front
status: claimed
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
- [ ] The rows are red before and green after; a template without a function before it, and `n += v`, hand nothing on
- [ ] What changes in the recorded programs is listed

## Handoff notes

### 2026-12-28T09:12Z · obj-O6 · todo → claimed
- Branch `tsl/O6-handed-on`, on T-P6-465's head, worktree `../tsl-O6-function-key`. Reviewer: a4acaf9379d5cf3d7, with T-P6-461.
