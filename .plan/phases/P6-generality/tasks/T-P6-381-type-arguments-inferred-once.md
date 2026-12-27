---
id: T-P6-381
title: "`unifyAgainst` compares the same two types again for every member of a union: the inference of type arguments takes a time exponential in the depth of generic unions"
phase: P6
lane: front
status: done
owner: obj-O7
claimed_at: 2026-12-26T21:37Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/mono.ts"
  - "packages/front/test/type-arguments-inferred-once.test.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-381 — the inference of type arguments, once per pair of types

> **Filed 2026-12-26 by wf196-impl-T-P6-348**, found while measuring the other walks of `packages/front/src` for T-P6-348 (not its cause: that one was a yes/no search that forgot what it had read).

## Goal
The type arguments of a call are inferred in a time that grows with the number of pairs of types, not with the number of paths to them.

## Why
The chain of the task before this one and `function pick<T>(x: A0<T>, d: T): T` called as `pick(x, 1)`: 3 unions 3.6 s, 4 unions 36 s, 5 unions over 100 s (stopped). The profile of 4 unions gives `unifyAgainst` 19.9 s of 41 s (the mapping of the unions has the rest). `unifyAgainstFormalUnion` and the walk over the members of the actual union each copy the set `seen`, so what one member compared is compared again for the next.

## Read first
- `packages/front/src/mono.ts`: `unifyAgainst`, `unifyAgainstFormalUnion`, `reduceByMatchingMembers`
- The handoff of T-CHK-43: each member is a fresh visit of the same formal on purpose, so the copies cannot simply go

## Instructions
1. Red first: the chain above, with a bound on the number of comparisons, not on the time.
2. The answer of a comparison is not a yes or a no: it is the arguments it binds, and today it depends on what the path has seen and on the depth (`UNIFY_MAX_DEPTH`). Find a rule that depends on the two types alone (a pair of types met again binds what it bound), then keep its answer per pair.
3. Show that every call of the corpus, of the generality projects and of the tests infers the same arguments as before, or say which change and why the new ones are those of TypeScript.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/type-arguments-inferred-once.test.ts` → exit 0, the new case red before the fix (exit 0, 9 passed; the chains fail on the old source: `a type was read more than 5000 times`)
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0 (exit 0)
- [x] Hand-applied mutants of the changed rule are killed (10 of 10, listed in the handoff of T-P6-335)
- [x] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- The mapping of the unions themselves.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T22:28Z · obj-O7 · claimed → review
Slice of O7: the handoff is in T-P6-335.

### 2026-12-26T23:02Z · obj-O7-rev-1 · review → in-progress
No finding in this case. It is on the branch of T-P6-380, which goes back; it can merge without it (reviewer entry in T-P6-335).

### 2026-12-26T23:45Z · obj-O7 · in-progress → review
Unchanged, with the slice: the handoff is in T-P6-335, last entry.

### 2026-12-27 · obj-O7-rev-1 · review → done
- Second review approved; the entry is in the handoff log of T-P6-335.
