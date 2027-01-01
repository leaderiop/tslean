---
id: T-P6-847
title: "A module whose loading always fails at a read that comes too early: its functions are accepted and proved"
phase: P6
lane: front
status: claimed
owner: obj-O5
claimed_at: 2027-01-01T17:23Z
size: M
priority: critical-path
depends_on: [T-P6-842]
human_gate: null
touches:
  - "packages/front/src/lower/load-order.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/test/held-early.test.ts"
  - "packages/front/test/import-cycles.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "spec/changes/CCR-EL-853.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-853
---

# T-P6-847 — A module whose loading always fails at a read that comes too early

> **Filed 2027-01-01 under PROTOCOL §16** (O5) by obj-O5, from a finding of the reviewer of T-P6-842 and on the wish of the coordinator. It was so before T-P6-842.

## Goal
Where the order of loading can be computed and a read before the value is sure, every declaration of the module, and of each module that surely loads it, is refused `TSL-E242`, as after a `throw` at module level (T-P6-640).

## Why
A statement about such a function is PROVEN, and nobody can ever call it.

```ts
// a.ts, and b.ts the same with "./a.js": ES modules
import o from "./b.js"
const t = { n: 1 }
function f(): boolean { return o.n === 1 }
const g = (): number => o.n
export const k = g()
export default t
```

Node ends with `ReferenceError: Cannot access 'o' before initialization` from either file. Only `k` is refused; `f`, `g` and `t` are accepted in both.

```ts
const g = (): number => q
export const k = g()
const q = 1
export function f(x: number): number { return x }
```

This fails in one file. The front end accepts all four, the translator refuses `k` (TSL-E502), and `f` has no entry. By the rules of the language; to be run in Node first.

## Instructions
1. A read is sure when it stands in code that the loading always runs: a statement at module level or in a bare block, and no operand that is skipped sometimes (`&&`, `||`, `??`, `?.`, `?:`, a loop, a `try`, a function that is only made). A call of a function of the program that is known by its declaration counts, with the same rule for its body.
2. Too early is, as ES modules: a `const`, `let`, `class` or `enum` of the same file that stands below, or a value of a file that has not run. `var` and CommonJS give `undefined` and do not fail by the read alone.
3. In a cycle: refuse only when the load fails from **every** entry. Where it depends on the entry or on a branch, the rule stays as it is.
4. Ask no more of the checker than the rule needs; a panic refuses nothing less than before.

## Acceptance criteria
- [ ] Both programs above are refused as a whole, each with a row that runs Node → exit 0
- [ ] Generated programs, compared with Node from every entry: no module that loads is refused by this rule
- [ ] Programs that depend on the entry or a branch keep their answers
- [ ] The count over qadi and the outside projects stands in the handoff
- [ ] Hand-applied mutants of the changed lines are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A load that fails by the value of a call, as `export const k = g(1)` where `g` throws for 1. It stays under "merely can throw"; EL-COMP-007 names it as a limit.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
