---
id: T-P6-451
title: 'A record field named `l` is taken for the left operand of `??`: `{ ...x, l: null }` at `l?: string` is proven `undefined`, and Node has `null`'
phase: P6
lane: front
status: claimed
owner: obj-O1-rev-430
claimed_at: 2026-12-27T23:41Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/tsir/src/flows.ts"
  - "packages/tsir/test/flows.test.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/names-in-paths.test.ts"
  - "packages/front/test/fixtures/names-in-paths/**"
  - "packages/translate/test/fixtures/unsound-programs/**"
  - "packages/translate/test/recorded/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-478
---

# T-P6-451 — a field name read as a name of our own

> **Filed 2026-12-27T23:41Z under PROTOCOL §16** by obj-O1-rev-430, on the coordinator's order. a6d5d3ccf06a634c7 suspected it from the code of T-P6-425. An edge of T-P6-316.

## Goal
Whether a value is the left operand of `??` or `||` is known from its node, never from the text of a path that holds a name of the program.

## Why
```ts
type A = { readonly a: number }
type B = { readonly a: number; readonly l?: string }
function writesNull<T extends A>(x: T): T { return { ...x, l: null } }
export function nullAtOptional(n: number): boolean { return writesNull<B>({ a: n }).l === undefined }
```
Run on bee13f23a: accepted, `true` in Lean and `false` in Node. So is the mirror, `l: undefined` at `l: string | null`. With the field named `b` both are refused (T-P6-425).
`exact.ts` asks `site.path.endsWith(".l")`, and the path of a record field ends with the field's name.

## Read first
- `packages/tsir/src/flows.ts`: `pending`, `FlowSite`
- `packages/front/src/ownership/exact.ts`: `analyzeExactness`

## Instructions
1. The site says that it is such an operand, set where the `logic` node is at hand.
2. List every decision in `packages/front`, `packages/translate` and `packages/tsir` that reads a path or an id as text, and say why a name of the program cannot match; repair each that can.
3. Generated rows: the two programs for a field named as each name our paths use, against a neutral name; one verdict.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/names-in-paths.test.ts packages/tsir/test/flows.test.ts packages/translate/test/unsound-programs.test.ts` → exit 0, the rows of `l` red before
- [ ] Hand-applied mutants are killed
- [ ] `node scripts/compare-outputs.mjs --base <base>`: each lost program is wrong today, by name
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T23:41Z · obj-O1-rev-430 · claim
- Branch `tsl/T-P6-451-names-in-paths`, worktree `../tsl-T-P6-451`, on tsl/O3-joint-3 (e335574f8). `exact.ts` is shared with the trains of T-P6-298 and T-P6-382; the change is the exemption of T-P6-425 alone. Review: a4acaf9379d5cf3d7.
