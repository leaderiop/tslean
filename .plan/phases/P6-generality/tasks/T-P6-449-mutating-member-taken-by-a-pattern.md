---
id: T-P6-449
title: 'A constant is written by a member taken with a destructuring assignment, and the read stays proven: `({ assign: p } = Object); p(K, { x: 2 })`'
phase: P6
lane: front
status: claimed
owner: obj-O1
claimed_at: 2026-12-27T23:01Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/test/members-handed-on.test.ts"
  - "packages/front/test/fixtures/members-handed-on/**"
  - "packages/front/test/support/members-handed-on.ts"
  - "packages/translate/test/fixtures/unsound-programs/**"
  - "packages/translate/test/recorded/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-476
---

# T-P6-449 — a member that writes, taken by a pattern

> **Filed 2026-12-27T23:01Z under PROTOCOL §16** by obj-O1. Found by obj-O1-rev-430 in the review of T-P6-441; the coordinator made it a task. An edge of T-P6-316.

## Goal
A member of a built-in that writes counts as handed on wherever it appears other than as the callee of a direct call, so the constant that such code reaches is refused (`TSL-E244`), whether the write happens while the module loads or in a function that is called later. The same holds for a member read under a key that can be any string and handed on (`const p = a[k]; [2].forEach(p, L)`), and for a global in a shorthand (`{ eval }`).

## Why
```ts
const K = { x: 1 }
const w = (o: { x: number }): void => { let p: typeof Object.assign; ({ assign: p } = Object); p(o, { x: 2 }) }
w(K)
export const read = (): number => K.x
```
The front end extracts `K` and `read` (`w` is TSL-E214, the call TSL-E242). Lean proves `(read (ε := Empty)).run = some (.ok (.int 1))` by `rfl`, with no axiom; Node answers 2. Run on 63e4b856d, whose `module-init.ts` is that of main.
The scan of the module state looks for the name of a member at a property access, an element access and a `BindingElement`. In a destructuring ASSIGNMENT the name is a `PropertyAssignment` or a shorthand, which nobody checks. By reading, two more: a computed name in a declared pattern, and `constructor` taken by any pattern.

## Read first
- `packages/front/src/lower/module-init.ts`: `scan`, `writesTarget`, `computedKey`
- EL-COMP-005 §2.1

## Instructions
1. One function judges a member name that a pattern takes, for a declaration, an assignment, a parameter, a `for…of` head and a `catch`.
2. Rows, each with what it is (refused, covered by an entry, or right): the five places above; with a default, a rename, a computed key, a rest; `const o = Object; o.assign`; `Reflect.set`, `Reflect.defineProperty`, `Object.defineProperty`, `defineProperties`, `setPrototypeOf`; `Array.prototype.push.call` and `apply`; `bind`; the member handed over as an argument, stored, returned; the member read by its name through `Reflect.get` and `getOwnPropertyDescriptor`.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/members-handed-on.test.ts packages/translate/test/unsound-programs.test.ts` → exit 0, red before
- [ ] Each row above has its verdict in the test
- [ ] Hand-applied mutants are killed
- [ ] `node scripts/compare-outputs.mjs --base <base>`: each difference explained
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T23:01Z · obj-O1 · claim
- Branch `tsl/O1-members-handed-on`, worktree `../tsl-O1-members-handed-on`, on 63e4b856d. `module-init.ts` is shared with T-P6-321, T-P6-407, T-P6-410 and T-P6-441; the change is in the scan of a pattern, in a place none of them named.

### 2026-12-28T00:14Z · obj-O1 · plan amendment (PROTOCOL §6.3)
- The reviewer ran 26 forms in three shapes: during the load, in an exported function, and handed to a refused function. 15 of them were false in each. Two more causes were found on the way, both in the goal now.
- `touches`: the forms are in a support file, which the test of T-P6-441 reads too.
