---
id: T-P6-201
title: "A read of the size of a local map refuses its get-then-push update TSL-E313"
phase: P6
lane: front
status: in-progress
owner: wf170-impl-T-P6-201
claimed_at: 2026-12-25T09:57Z
size: S
priority: normal
depends_on: [T-P6-195]
human_gate: null
touches:
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/translate/test/map-size-write-back.test.ts"
  - "packages/translate/test/fixtures/map-size-write-back/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-201 — the size of a map beside a write-back

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf169-impl-T-P6-195`.

## Goal
The function below is extracted and gives Node's number, as EL-COMP-007 §4a already says.

## Why
EL-COMP-007 §4a and the comment of `desugarMapWriteBacks` list `m.size` among the uses of the map that keep the rewrite. `mapOk` allows only the receivers of `libCall` and `extCall` nodes; `m.size` is lowered to another node, so its map counts as an occurrence that can hand out a stored array:

```ts
export function sizeAfter(xs: readonly string[]): number {
  const m = new Map<string, number[]>()
  for (const x of xs) {
    const h = m.get(x)
    if (h === undefined) m.set(x, [0])
    else h.push(2)                          // TSL-E313; extracted when the last line is `return 0` or reads `m.has("a")`
  }
  return m.size
}
```

## Read first
- `mapOk` in `packages/front/src/lower/receiver-mutation.ts`; EL-COMP-007 §4a, *The write-back of a map entry*

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/map-size-write-back.test.ts` → exit 0: `sizeAfter` and a push whose argument is `m.size` run in Node and are `#guard`ed; an iteration of the map stays `TSL-E313`
- [ ] the `--check` of the goldens, corpus and loop generators → exit 0
- [ ] Hand-applied mutants of the new branches are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- Any other condition of the rewrite.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
