---
id: T-P6-127
title: "A mutating call through `?.` on a local that may be nil (`d?.setTime(4)`, `xs?.push(3)`, `s?.add(k)`) emits ill-typed Lean"
phase: P6
lane: translate
status: in-progress
owner: wf143-impl-T-P6-127
claimed_at: 2026-12-24T16:55Z
size: S
priority: normal
depends_on: [T-P6-105]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/nilable-local-writes.test.ts"
  - "packages/translate/test/fixtures/nilable-local-writes/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-127 — a write through `?.` to a local that may be nil

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf141-impl-T-P6-105`, which met it in a probe.

## Goal
A mutating library call through `?.` on an owned local whose type holds a nil updates the payload when it is present and leaves the nil when it is not, as Node does, or is refused with a located code.

## Why
Extracted with no diagnostic, emitted with no refusal and rejected by Lean, for a local with one nil as well as for one with both:

```ts
const d: Date | undefined = new Date(0) as Date | undefined; d?.setTime(4)
const xs: number[] | undefined = [...ys] as number[] | undefined; xs?.push(3)
const s: Set<string> | null | undefined = new Set<string>() as Set<string> | null | undefined; s?.add("a")
```

The rebinding applies the member to the local itself (`JsDate.setTime d`, `Array.concat ys …`, `JsSet.add s …`), whose Lean value is an `Option` or a `TsLean.Nilable`. The failure is loud, never a wrong value.

## Read first
- `emitRebinding` of `packages/translate/src/expr.ts` (hub), `REBINDINGS` of `packages/translate/src/builders.ts`, `chainOption` (T-P6-105), T-P6-53

## Instructions
1. Record the failure red through the real compiler.
2. Rebind through the payload (`Option.map`, `TsLean.Nilable.map`), with the arguments evaluated only when the local is present, or refuse.
3. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/nilable-local-writes.test.ts` → exit 0: Node-vs-Lean rows with each nil and a present value
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/translate` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- A read through `?.` (T-P6-105).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
