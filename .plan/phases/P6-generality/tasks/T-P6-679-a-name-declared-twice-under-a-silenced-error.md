---
id: T-P6-679
title: "A name that is declared twice in one scope is refused, also where the source silences TypeScript's error"
phase: P6
lane: front
status: in-progress
owner: obj-O9
claimed_at: 2026-12-30T01:12Z
size: M
priority: critical-path
depends_on: [T-P6-554, T-P6-640]
human_gate: null
touches:
  - "packages/front/src/declared-twice.ts"
  - "packages/front/src/project.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/test/declared-twice.test.ts"
  - ".plan/mutation-scope.json"
  - "tests/mutation-scope.test.ts"
  - "vitest.config.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/subset/002-supported-subset-v1.md"
  - "spec/changes/CCR-EL-679.md"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: CCR-EL-679
---

# T-P6-679 — A name declared twice

> **Filed and claimed 2026-12-30 under PROTOCOL §16** (O9) by obj-O9 on the coordinator's order; found by T-P6-311.

## Goal
A program in which one scope declares a name twice, in a way that TypeScript rejects, is refused with a code and both places, whatever silences the error.

## Why
**A false PROVEN**, run on main at 85a170bea:

```ts
// b.ts: export const a = 1
// @ts-ignore
import { a } from "./b.ts"
// @ts-ignore
const a = 2
export function f(): number { return a }
```

`verify` proves that `f` answers 1. Node answers 2 on what `tsc` writes, for it drops the import. The same holds for a function.

Of 63 other forms, each in both module kinds at 0f9ebd05b: two constants, functions, classes, methods, getters or default exports end in an internal error ("names two declarations (T-P6-35)"). A parameter or a local declared twice is accepted, though Node cannot load the file.

## Instructions (coordinator, 2026-12-30)
1. One rule, turned round: a name with more than one declaration in one scope is refused, unless the pair is on a short list of forms that TypeScript allows (overloads with one body, merged interfaces, a type beside a value, a getter with its setter, …). It reads the declarations and not the diagnostic.
2. An import is a declaration of its name. A program that Node cannot load is refused too, with that reason. Two types of one name and an object key given twice are refused as well, unless their meaning is proven.
3. Which other silenced errors change what the emitted program does, or what a name means? File what is found; this task does not grow.

## Acceptance criteria
- [ ] The program above is refused, red before; a row for each form of the list, with what Node does
- [ ] Every pair of kinds of declaration in every scope, compared with what TypeScript says of it
- [ ] The price on the programs of `compare-outputs`
- [ ] The answer to instruction 3 is in the handoff
- [ ] Hand-applied mutants of each changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-30T01:12Z · obj-O9 · filed → in-progress
- Branch `tsl/T-P6-679` on 0f9ebd05b (T-P6-640 with T-P6-554), as the coordinator said. Reviewer: a16a6959638695214.
