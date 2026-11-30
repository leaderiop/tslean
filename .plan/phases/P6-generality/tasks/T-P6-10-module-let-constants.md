---
id: T-P6-10
title: "A module-level `let` that nothing assigns after its declaration is a constant; one that functions assign is refused naming its writers"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-02]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/test/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
ccr: null
---

# T-P6-10 — A module-level `let` that nothing assigns after its declaration is a constant; one that functions assign is refused naming its writers

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md)
> **Filed by:** T-P6-02, generality census construct gap **#7** — `TSL-E231` *module-level `let <name>` is mutable state*: 9 declarations in 2 libraries (luxon 7, zod 2) (`.reports/tsl/census/generality/report.md`, `census.json` `gaps[]`).

## Goal

A module-level `let` with no assignment anywhere in the program after its declaration extracts as a constant; one with assignments is refused with a code of its own (not TSL-E231, which is the `var` code) whose message names the first writer.

## Why

Every module-level `let` is refused with the `var` hoisting code TSL-E231 (`packages/front/src/lower/module.ts`, around `is mutable state`), whatever it is: the census groups it under the wrong construct, and the never-reassigned `let` (a style choice) is lost with the real module state (luxon's caches, zod's `overrideErrorMap` setter).

Census rows (first example per library, `census.json` → `gaps[].examples`):

- `luxon@4262a38` `v:src/datetime.js#zoneOffsetTs`: `var` hoists across blocks: module-level `let zoneOffsetTs` is mutable state — use a const, or wrap the state in a function
- `zod@ca42965` `v:src/errors.ts#overrideErrorMap`: `var` hoists across blocks: module-level `let overrideErrorMap` is mutable state — use a const, or wrap the state in a function

## Read first

- [the generality census report](../../../../.reports/tsl/census/generality/report.md) and `census.json` (T-P6-02), the group's rows
- `packages/front/src/lower/module.ts` (the module-level `let` refusal) and `packages/front/src/lower/module-init.ts` (module state, EL-COMP-005 §2.1)
- spec/components/008-tsl-diagnostics.md
- [ADR-EL-001](../../../../spec/decisions/001-grow-by-constructs-not-idioms.md): the fix is the construct, for every program; no library-shaped recognizer (the `check-front-hygiene` idiom-name ban applies)

## Deliverables

- the never-assigned `let` admitted as a constant, with tests
- a registered code for written module `let` state (block per CONVENTIONS §5), a diagnostics row

## Instructions

1. Find every write to the binding's symbol in the program (assignment, compound assignment, `++`/`--`, destructuring target) through the checker's references; none → lower as `const`.
2. Otherwise refuse with a new code from the front block, message `module-level let <name> is assigned by <decl> (<file>:<line>)`; keep TSL-E231 for `var` only.
3. Its readers follow the module-state rules (TSL-E217) as today.

## Acceptance criteria

- [ ] tests: an unassigned `let` extracts; an assigned one is refused with the new code naming its writer — `pnpm vitest run packages/front/test/<the module-let test>` → exit 0
- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (a CCR is reserved at claim: the diagnostics table changes)
- [ ] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the group's declaration count before and after, per library, and every other group that moved
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- A write from another module through an import is impossible (imports are read-only bindings), but a write through `eval`/`Function` makes every binding reachable (EL-COMP-005 §2.1): the existing reachability rule applies.

## Out of scope

- Modelling written module state (a state monad): not in v0

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
