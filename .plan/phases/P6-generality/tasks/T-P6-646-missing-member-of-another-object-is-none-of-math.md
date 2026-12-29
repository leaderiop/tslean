---
id: T-P6-646
title: "A member that may be missing from another object is no use of a changed `Math`"
phase: P6
lane: front
status: done
owner: obj-O5
claimed_at: 2026-12-29T19:11Z
size: S
priority: normal
depends_on: [T-P6-574, T-P6-652]
human_gate: null
ccr: CCR-EL-645
touches:
  - "packages/front/src/lower/changed-built-in.ts"
  - "packages/front/src/lower/built-in-writes.ts"
  - "packages/front/src/lower/built-in-source.ts"
  - "packages/front/test/changed-built-in.test.ts"
  - "packages/front/test/changed-built-in-table.test.ts"
  - "packages/front/test/support/changed-built-in-programs.ts"
  - "spec/components/007-ownership-tier1.md"
  - "spec/changes/CCR-EL-645.md"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-646 — A missing member is none of `Math`

> **Filed 2026-12-29T17:30Z under PROTOCOL §16** (O5) by obj-O5, on the coordinator's order. Found by the agent of T-P6-329.

## Goal
Where the program changes `Math`, or another namespace object, under a key that nobody knows, only the declarations that can reach that object are refused.

## Why
`(Math as unknown as Record<string, …>)[k]!(a)` in one function refuses `p?.a` and `xs[0] as number` in others with TSL-E244. The rule `#mayBeMissing` of `changed-built-in.ts` says that a member which can be missing is asked of the prototype. That is right of a prototype, but it also answers for a change of `Math` itself. The cast plays no part: both accesses have a type with `undefined`.
Counted on T-P6-574: in the samples of T-P6-329, 13 of 17 refusals have only this reason. In zod (both configurations), std-semver, tempo, luxon and qadi none has: 99 functions are refused by TSL-E244 there, 97 for module state and 2 for a `Set` that a test changes.

## Instructions
1. "`Math` is nobody's prototype" has to be true of the program. In Node 26 all of these read a member of `Math` through another object: `Object.create(Math)`, `Object.setPrototypeOf(x, Math)`, `Reflect.setPrototypeOf(x, Math)`, `{ __proto__: Math }`, `x.__proto__ = Math`, a `prototype` that is `Math` or stands on it, with `new` and with `class extends`. Each needs a row, refused or right, with Node's answer; the same for JSON, Reflect, Atomics, Intl and WebAssembly.
2. A constructor is another matter: `class S extends Array` reads `S.a` from `Array`. Its rule stays as it is.
3. Look at the 4 of the 17 samples that stay refused, one by one.
4. Not part of this: whether `Math[k](…)` is a change. It stays one.

## Acceptance criteria
- [x] `p?.a` and `xs[0]` beside `Math[k]!(a)` are extracted, `Math.abs(x)` stays refused.
- [x] The rows of instruction 1; no declaration whose answer changes in Node is silent.
- [x] The rows of T-P6-490, T-P6-533 and T-P6-574 stay green. Hand-applied mutants of the new branch are killed.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T22:20Z · obj-O5 · claimed → review
- Did: a member that can be missing from its object is a use of a changed namespace object only where something can inherit from that object. `Changes` in `built-in-writes.ts` keeps the namespace objects that can be a base (`#bases`), and `#isMember` in `changed-built-in.ts` asks for it. `Math[k](…)` stays a change of `Math`: `k` can name a function that answers another way after it, and no project that we count gains by telling them apart. CCR-EL-645.
- Acceptance: rows with Node's answer for eleven ways to a base, `Object.create` for each of the six objects, `valueOf` under a key, `this` in code of the project and a class over `Array`; and programs in which nothing inherits, where `p?.a` and `xs[0]` are extracted. Counts on the last head: see T-P6-653, whose run holds the same test files.
- Whole suites: in the gate.
- Probes: one mutant for each condition, all killed; none for message texts. Not repeated on the last base; the patch is the same by range-diff.
- Regenerated artifacts: none moved by this task.
- Deviations: four samples of T-P6-329 stay refused: `mathNamed`, `floorDivision` and `libraryCallOpaque` name `Math`, `yieldsStar` calls a function of a package.
- Open: none.

### 2026-12-29T23:16Z · obj-O1-rev-430 · review → done (head 8f4e48adf)
- **Did:** read the code, the rows and the spec (CCR-EL-645), and the commits of the joint branch up to this head.
- **Acceptance:** met but for `pnpm check` (the sentinel). Whole suites: in the gate. By the coordinator's order (2026-12-29) the gate itself is the whole run for this stack (PROTOCOL §9.2).
- **Not run by me:** the whole suites, the comparison of all programs, the author's mutants, a full check.
- **By the author on 49e52256d, not repeated by me:** the four lower-panic files with the three changed-built-in files 1801, 23 guard files 514, the other touched files 922, what `affected-tests.mjs` names beyond them 186, static steps exit 0. The two commits after it change task files and the report digest only; every generator ran, and no golden, corpus file or recording moved.
- **Recordings, regenerated artifacts, flakes, baseline-only:** the report digest: 254 declarations with proven theorems for 253, by T-P6-635; 956 theorems proven as before. No flakes. Baseline-only: no.
- **Valid for:** this head with the other five tasks of the stack, and one move in which range-diff shows only "=".
