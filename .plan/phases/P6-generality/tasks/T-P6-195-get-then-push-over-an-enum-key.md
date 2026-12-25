---
id: T-P6-195
title: "The get-then-push update of a local map keyed by a union of string literals or a string enum is refused TSL-E313"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-186]
human_gate: null
touches:
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/translate/test/union-keyed-maps.test.ts"
  - "packages/translate/test/fixtures/union-keyed-maps/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-195 — get-then-push over an enum key

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf165-impl-T-P6-186`.

## Goal
The function below is extracted and gives Node's map, as it is with `string` for `AB`.

## Why
T-P6-186 maps the map; `mapGetOf` still asks `isPrimitiveType` of the key, which a reference to an enum declaration is not:

```ts
type AB = "a" | "b"
export function grouped(xs: readonly AB[]): Map<AB, AB[]> {
  const m = new Map<AB, AB[]>()
  for (const x of xs) {
    const held = m.get(x)
    if (held === undefined) m.set(x, [x])
    else held.push(x)                       // TSL-E313
  }
  return m
}
```

## Read first
- `mapGetOf` and `desugarMapWriteBacks` in `packages/front/src/lower/receiver-mutation.ts` (it has no declaration table today), their caller in `packages/front/src/lower/module.ts`; EL-COMP-007 §4a

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/union-keyed-maps.test.ts` → exit 0: `grouped` moves from the refusals to a row run in Node and `#guard`ed
- [ ] the `--check` of the goldens, corpus and loop generators → exit 0
- [ ] Hand-applied mutants of the new branches are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- Any other condition of the rewrite.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
