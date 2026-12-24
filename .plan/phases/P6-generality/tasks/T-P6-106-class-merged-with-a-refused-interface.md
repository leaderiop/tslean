---
id: T-P6-106
title: "A class merged with an interface the type mapper refuses throws the whole extraction"
phase: P6
lane: front
status: in-progress
owner: wf141-impl-T-P6-106
claimed_at: 2026-12-24T12:04Z
size: S
priority: normal
depends_on: [T-P6-96, T-P6-102]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/types/collect.ts"
  - "packages/front/test/merged-class-records.test.ts"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-106 — a class whose merged interface is refused

> **Filed 2026-12-23 under PROTOCOL §6 step 5** by `wf136-impl-T-P6-96`, which met it while probing methods merged from an interface.

## Goal
A class merged with an interface of its name that the type mapper refuses is refused with its members, located. The extraction does not throw, and the other declarations of the project keep their outcomes.

## Why
Measured on `main` `aec56fee4`; TypeScript accepts the program:

```ts
export class C { readonly n: number
  constructor(n: number) { this.n = n } }
export interface C { readonly z: symbol }
export function ok(x: number): number { return x }
```

`extractTypeValid` throws `ts-lean internal error: record slot n not found in {"k":"ref","decl":"t:src/a.ts#C"}` (`packages/tsir/src/flows.ts`), so `ok` is lost too. The class's record is the interface's, which is refused (`TSL-E102` here, `TSL-E230` for `interface C { m(x: number): 1 | 2 }` beside a method `m`), and `lowerClass` still lowers the constructor and the methods over a type that has no declaration. A method that reads `this.n` throws the same way. A class with no field does not throw, but its constructor and its methods stay `extracted` beside the refused `t:src/a.ts#C`.

No wrong program is accepted.

T-P6-102 is the same symptom with another cause (a checker panic while the class is collected) and may change the same lines.

## Read first
- `lowerClass` in `packages/front/src/lower/module.ts`, the merged-class branch of `packages/front/src/types/collect.ts`, T-P6-102

## Instructions
1. When the record of a class was refused, refuse the class and each of its members, so that callers are refused `TSL-E217`.
2. A class merged with an interface that maps behaves as before.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/merged-class-records.test.ts` → exit 0: the program above, the overloaded method, a method that reads a field, the class with no field; `ok` stays extracted in each
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/front` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope
- Lowering a class merged with an interface.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
