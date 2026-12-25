---
id: T-P6-228
title: "An index read of a text whose type is a literal is emitted as an array read and rejected by Lean"
phase: P6
lane: translate
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/index-of-a-literal-text.test.ts"
  - "packages/translate/test/fixtures/index-of-a-literal-text/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-228 — `text[0]` of `const text = "xyz"` is `TsLean.Array.getIndex`

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf179-impl-T-P6-222: found by the probe of that task. Loud: the whole module fails in Lean.

## Goal
An index read of a text is `TsLean.JsString.get`, whatever text type the checker gives the receiver.

## Why
```ts
export const text = "xyz"                       // type "xyz"
export const first = (text[0] ?? "").length + 1
export function lit(s: "xyz"): string | undefined { return s[0] }
```
Both are emitted with `TsLean.Array.getIndex`, and Lean answers `Application type mismatch`: `B has type JsString but is expected to have type List`. With `const text: string = "xyz"` the read is `TsLean.JsString.get`. The index emission picks the function by `receiver.k === "str"`, and a string literal type is `lit`.

## Read first
- `packages/translate/src/expr.ts`: `emitIndex`, the choice of `fn`
- `packages/translate/src/model-run.ts`: `Run.stored`, the same test on `list.k === "str"`

## Instructions
1. Record the Lean error red for a constant, a parameter, an optional receiver and a record field.
2. Decide it by the kind of the type, in one place, not by a second case for `lit`. Look at the other tests of `k === "str"` in `expr.ts` and `model-run.ts` for the same confusion.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/index-of-a-literal-text.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- An index read of a union of literals (`"abc" | "de"`), which is an enum in Lean and is refused.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
