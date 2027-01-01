---
id: T-P6-826
title: "A name that no file gives: a function beside an import of what only `declare` says is accepted, and Node loads nothing"
phase: P6
lane: front
status: claimed
owner: obj-O5
claimed_at: 2027-01-01T12:35Z
size: M
priority: critical-path
depends_on: [T-P6-821]
human_gate: null
touches:
  - "docs/getting-started.md"
  - "docs/unsupported-features.md"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/src/node-syntax.ts"
  - "packages/front/src/project.ts"
  - "packages/front/test/node-syntax.test.ts"
  - "packages/front/test/silenced-errors.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "vitest.config.ts"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: null
---

# T-P6-826 — A name that no file gives

> **Filed 2027-01-01 under PROTOCOL §16** (O5) by obj-O5, found while the second part of T-P6-821 compared exports with Node. The coordinator ordered it directly after that part and before T-P6-505.

## Goal
No result is about a file of which Node loads nothing because a name that it asks for is not given.

## Why
```ts
// i.ts
export declare const w: number
// a.ts
import { w } from "./i.ts"
export const k = w
export const f = (n: number): number => n + 1
```
TypeScript reports nothing, and `f` is extracted. Node: `SyntaxError: The requested module './i.js' does not provide an export named 'w'`. The same for `declare const w: number; export { w }` in one file, for `export { w } from`, and for a name of `declare global`.

## Instructions
1. The rule by what Node does: each name that a file asks for (import, `export … from`, `export *`, chains, default, cycles) has to be given by what the compiler writes of the other file.
2. A generated test compares pairs and triples of files with Node: `declare` const, function, class, enum and namespace, `const enum`, names of types without `type` (with and without `isolatedModules` and `verbatimModuleSyntax`), two `export *` that give one name, names of `declare global`.
3. A `.d.ts` beside a `.js`, and packages: say what happens when the declaration promises a name that the script does not give. Refuse only where the script is really read; otherwise the documents name the trust.
4. An import that the compiler drops, because only types use it, stays accepted.
5. Before the review: the count of refusals in qadi and the five outside projects. None is expected; each one is a find or a fault of the rule.

## Acceptance criteria
- [ ] The generated test → exit 0, with no difference from Node in either direction
- [ ] Hand-applied mutants of the changed lines are killed
- [ ] `node scripts/record-tsir.mjs --check`: unchanged, or each difference with its reason
- [ ] The count of instruction 5 stands in the handoff
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A module that throws while it loads (EL-COMP-007, T-P6-640).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
