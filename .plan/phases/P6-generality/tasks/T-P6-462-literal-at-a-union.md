---
id: T-P6-462
title: "An object literal whose conditional spread decides which member of a union it is stops the translator, and with it the whole program"
phase: P6
lane: front
status: claimed
owner: obj-O5
claimed_at: 2026-12-28T02:52Z
size: S
priority: normal
depends_on: [T-P6-438]
human_gate: null
touches:
  - "packages/front/src/lower/expr/object.ts"
  - "packages/front/src/lower/expr/object-type.ts"
  - "packages/front/src/lower/expr/total-pure.ts"
  - "packages/translate/test/literal-at-a-union.test.ts"
  - "packages/front/test/literal-at-a-union.test.ts"
  - "packages/front/test/spread-with-an-empty-array.test.ts"
  - "packages/translate/test/fixtures/literal-at-a-union/**"
  - "packages/translate/test/recorded/**"
  - "spec/README.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/016-construct-coverage.md"
  - "fixtures/README.md"
  - "vitest.config.ts"
  - "spec/changes/CCR-EL-487.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-487
---

# T-P6-462 — A literal at a union is one literal for each side of the conditional that decides the member

> **Filed 2026-12-28T02:52Z under PROTOCOL §16** by obj-O5, on the coordinator's order. Found by the review of T-P6-438; older than that task.

## Goal
An object literal with a conditional spread at a tagged union is translated, or refused for its declaration alone. It never stops the run.

## Why
```ts
const t: U = { ...u, ...(n > 1 ? { x: 8 } : { k: "d" as const, y: 4 }) }
```
throws `ts-lean internal error: spreadMerge needs a record type` in the translator, and no declaration of the program is translated.

## Read first
- `packages/front/src/lower/expr/object-type.ts`, `packages/translate/src/expr/spread-merge.ts`

## Instructions
1. The literal is the conditional with one literal in each arm, so that each is one member. Nothing that calls or can be observed is moved or written twice.
2. What that rule does not cover is refused at the literal.
3. Say which other `internal error` of `packages/translate/src` a program that the front end accepts can reach, and what a net would cost.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/literal-at-a-union.test.ts` → exit 0, red before the change
- [ ] Functions equal Node in real Lean: one member on every side, two members, sources before and after, several conditionals, nested ones, a boolean tag, a type nobody wrote, a claimed record
- [ ] Refused with `TSL-E214`: a source beside the conditional that calls, a test that calls after a source, a side with a key that its member does not declare
- [ ] compare-outputs: no program changes
- [ ] Hand-applied mutants of each new branch are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The net itself.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T02:58Z · obj-O5 · plan amendment (PROTOCOL §6.3)
- `touches`: the front end's own test, and the test of literals with an empty list, two of whose refused programs are now translated.
