---
id: T-P6-660
title: "Two nodes of different files are never taken for one node"
phase: P6
lane: front
status: claimed
owner: obj-O1
claimed_at: 2026-12-29T20:53Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/syntax-shape.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/shown-value.ts"
  - "packages/front/src/lower/expr/syntax.ts"
  - "packages/front/src/lower/expr/absentable.ts"
  - "packages/front/src/lower/expr/callback-place.ts"
  - "packages/front/src/lower/expr/demanded-type.ts"
  - "packages/front/src/lower/expr/narrowing.ts"
  - "packages/front/src/lower/expr/present.ts"
  - "packages/front/src/lower/expr/this.ts"
  - "packages/front/src/adapters/async.ts"
  - "packages/front/src/ownership/callers.ts"
  - "packages/front/src/ownership/captures.ts"
  - "packages/front/test/same-node.test.ts"
  - "packages/front/test/same-node-guard.test.ts"
  - "packages/front/test/support/moved-files.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: null
---

# T-P6-660 — Two nodes of different files are never taken for one node

> **Filed 2026-12-29 under PROTOCOL §16** (O1) by obj-O1 on the coordinator's order. Found by a868d9042a7000864 in the review of T-P6-652. **A wrong PROVEN.**

## Goal
Whether two nodes are the same is asked in one helper, which looks at the file too, and what the front end answers does not depend on where in its file a word stands.

## Why
`same()` in `lower/syntax-shape.ts` compares kind, `pos` and `end`, but not the file. Three more functions do the same (`sameNode` in `lower/expr/syntax.ts` and `adapters/async.ts`, `same` in `ownership/callers.ts`). When a word stands at the same position in two files, one is taken for the other, and nothing tells the user.

On main 405e48be0 (2026-12-29) a refusal is lost at two places. In each program `S` and `read` are extracted when the positions meet, and refused (`TSL-E244`, `TSL-E217`) when one file is moved by one character.

```ts
// a.ts
export const S: { readonly v: number } = { v: 1 }
export const read = (): number => S.v
// d.ts, padded with a comment so that `eval` stands where it is used in u.ts
declare function eval(x: string): any
// u.ts
export const evil = (at: string): void => { const code = "imp" + "ort(" + JSON.stringify(at) + ").then((m) => { m.S.v = 2 })"; void eval(code) }
```

1. **`isGlobal`** (`lower/module-init.ts`): the use of `eval` is taken for its declaration in the project and is no built-in any more. The same with `Function`, `new Function`, `require` and `module`. `verify` (front end of 1c0d0dd1b) calls the theorem "`read()` is 1" PROVEN, exit 0. In Node `read()` gives 2 after `evil(…)`. The theorem rests on `a:unwritten.S.1`, whose text is false here, and on `a:realm.1.S.unshown`, which names the line but assumes only that no object of the library is written there.
2. **`usesTraced`** (`lower/visible-calls.ts`): `run(d[k])`, at the position where another file declares `run`, is accepted without a look. The refusal becomes the condition `a:keyed-reads`, which the program visibly breaks. The same for a class, an arrow function and a method.

A third place, in `lower/changed-built-in.ts`, loses an entry (`a:realm.1.<name>`); T-P6-652 closes it.

## Instructions
1. For each comparison of positions: can the nodes come from two files, and what goes wrong then? The handoff has the list.
2. One helper in `lower/syntax-shape.ts`; the copies go.
3. A guard is red when code outside the helper compares `pos`, `end`, `getStart()`, `getEnd()` or the length of two nodes.
4. `lower/changed-built-in.ts` is left to T-P6-652; who lands second takes the other's place there.

## Acceptance criteria
- [ ] Both programs are rows, each beside its version that is moved by one character: the outcomes are the same, and refused
- [ ] A test takes programs of several files out of the recorded ones, moves positions by comments so that words meet, with a fixed seed, and asks for the outcomes of the same files with positions that do not meet; it is red with the old comparison
- [ ] The guard is red for each planted comparison
- [ ] The front, translate and cli suites have run once, whole and green, on the head (PROTOCOL §9.2)
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
