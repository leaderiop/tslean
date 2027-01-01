---
id: T-P6-796
title: "A recursion that is given to a function of the program whose own `try` catches has no entry"
phase: P6
lane: front
status: claimed
owner: obj-O9
claimed_at: 2027-01-01T00:52Z
size: M
priority: normal
depends_on: [T-P6-312, T-P6-782]
human_gate: null
touches:
  - "packages/front/src/caught-overflow.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/caught-overflow.test.ts"
  - "packages/translate/test/recorded/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/changes/CCR-EL-802.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-802
---

# T-P6-796 — A recursion that is given to a function of the program whose own `try` catches has no entry

> **Filed 2026-12-31T21:26Z under PROTOCOL §16** (O9) by obj-O9, by order of the coordinator. Found in the review of T-P6-312. Reviewer: a868d9042a7000864.

## Goal
A caught full stack has its entry `a:realm.5.<name>.<n>` also where the recursion, or a chain of closures, comes in through a parameter of a function of the program: declared, local or a callback.

## Why
```ts
const down = (n: number): number => (n <= 0 ? 0 : 1 + down(n - 1))
const run = (n: number, g: (k: number) => number): number => { try { return g(n) } catch { return -5 } }
export const f = (n: number): number => run(n, down) // f(1e6): -5 in Node, 1000000 in the model
```
The program is accepted and only the module-wide entry covers it (EL-COMP-007 §10 names it). The row of `run` says what the function that it is given must do; the row of `f` does not.

## Measured on 2c591232a (T-P6-312)
Accepted, no located entry, and -5 in Node for `f(1e6)`:
- `run(n, down)`;
- a chain that a loop made, given to such a function: `run(g)`;
- a declared function that a built-in calls back: `[down].map(guard)`, where `guard` has the `try`.

Found by a4acaf9379d5cf3d7 in the review of 2c591232a, the same result, with `F` for `(k: number) => number`:
- a local function: `const run = (h: F): number => { try { return h(n) } catch { return -5 } }; return run(down)`, and `run` given a chain that `reduce` made;
- the same local `run`, called back: `[down].map(run)[0]!`;
- a callback that a function of the program calls: `const each = (h: F, c: (h: F) => number): number => c(h)` and `each(down, (h) => { try { return h(n) } catch { return -5 } })`.

Found while working on it (obj-O9, 2027-01-01): a `try` in a function that a recursion is given and calls at its end.
```ts
const walk = (n: number, h: (k: number) => number): number => (n <= 0 ? h(1) : 1 + walk(n - 1, h))
export const f = (n: number): number => walk(n, (k) => { try { return Math.abs(k) } catch { return -5 } })
```
- Node 26.13.0 (x64, its default stack): `f(13919)` is 13914 and `f(13918)` is 13913. The model has 13920 and 13919. The same in two processes. At any smaller depth the
  values are equal, and deeper the `RangeError` goes outside. The depth depends on the machine and on what runs before; in a longer script it was `f(13916)`.
- `main` has it today (fef0c6e07), and so has the branch of T-P6-312 (87f7e7b4a): the program is accepted, and only the module-wide entry covers it. On `main` no caught full stack has an entry of its own;
  that comes with T-P6-312.

An Effect that wraps itself (open when this was filed): accepted, and no entry is needed. A chain that a loop makes with `map`, `flatMap` or `gen` gives the right value in Node (100000 links). `Effect.catch`,
`Effect.option` and `Effect.result` do not answer for a full stack: the `RangeError` goes outside.

## Instructions
1. Red first: a row for each program under *Measured*, run in Node.
2. An argument that can hold a function flows into the parameter of the function that is called, by position, with a rest parameter; so does what a built-in gives to a callback that is named. Where the text does not show which function is called (a parameter, a function out of a list), it flows into the parameters of every function: fail closed.
3. All calls of one function count as one, so `wrap(wrap(h))` would be a recursion. Count what the recorded programs and the real projects gain by that before it is accepted, and say it in the spec.
4. The exception leaves the spec, or what is left of it is named there.
5. The Effect: a row for what Node does, and an entry or a sentence in the spec.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/caught-overflow.test.ts` → exit 0, the rows of *Measured* red before the change
- [ ] a row where the given function does not recurse has no entry
- [ ] the gain in entries over the recorded programs is in the handoff
- [ ] Hand-applied mutants of the changed lines are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A function that comes from outside the program: the row says what it must do (T-P6-312).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
