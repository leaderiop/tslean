---
id: T-P6-03c
title: "Demo properties on generality library C"
phase: P6
lane: translate
status: todo
owner: null
claimed_at: null
size: L
priority: normal
depends_on: [T-P6-02, T-P4-05, T-PS-07, T-P5-05, T-P5-06, T-P6-04, T-P6-05, T-P6-06, T-P6-08, T-P6-13, T-P6-14, T-P6-18]
human_gate: null
touches:
  - "proof/TsLeanProofs/Generality/C/**"
  - ".plan/reports/P6-generality-c.md"
kpis: [TSL-C3, TSL-E1]
adrs: []
evidence: []
---

# T-P6-03c — Demo properties on generality library C

> **Status:** `todo` · **Size:** L · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md), [T-P4-05](../../P4-drt/tasks/T-P4-05-drt-gate.md), [T-PS-07](../../PS-smt/tasks/T-PS-07-claim-levels.md), [T-P5-05](../../P5-adapters/tasks/T-P5-05-async-adapter.md), [T-P5-06](../../P5-adapters/tasks/T-P5-06-json-adapter.md); the construct tasks on the path to zod's parse core (library C = zod@ca42965): [T-P6-04](T-P6-04-any-typed-boundaries.md), [T-P6-05](T-P6-05-class-type-positions.md), [T-P6-06](T-P6-06-class-heritage.md), [T-P6-08](T-P6-08-primitive-unions.md), [T-P6-13](T-P6-13-generic-type-declarations.md), [T-P6-14](T-P6-14-literal-tag-unions.md), [T-P6-18](T-P6-18-es-global-functions.md) (see the 2026-12-01 handoff entry before scheduling)
> **Unblocks:** [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

For generality library C (the third in H-4's list), at least 3 meaningful properties are PROVEN, with DRT TESTED evidence and SMT BOUNDED checks where applicable.

## Why

The generality claim needs proofs, not only extraction rates (KPI-GATES P6 row 3).

## Read first

- the library docs/tests
- `lean/TsLean/Spec.lean`

## Deliverables

- the proofs + a report file

## Instructions

1. Pick properties with the library's own tests as oracles. Record which test inspired each property.

## Acceptance criteria

- [ ] ≥ 3 PROVEN properties for this library in `report.json`
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Avoid trivial properties (a reviewer checks meaningfulness).

## Out of scope

- —

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T02:10Z · wf17-plan-P6 · todo → todo (plan note: measured before scheduling; `depends_on` += the construct tasks on zod's parse core)
- Measurement: `pnpm -s ts-lean verify --project fixtures/generality/zod@ca42965/tsconfig.ts-lean.json --report .tmp/p6c/report.json --gate` → exit 0, "298 declarations: 31 extracted, 267 refused by the front end; 31 translated; 0 theorems". `ts-lean extract --json`: 304 outcomes, 5 extracted (`OK__null`, `OK__str`, `OK__undef`, `_emojiRegex`, `dateRegexSource`), 267 refused; codes per declaration: TSL-E122 87, E103 48, E213 42 (mostly consequences: `stringType = ZodString.create` etc.), E121 40, E100 13, E208 10, E123 6, E242 3, others ≤ 2.
- Core: zod's tests (`src/__tests__/*.test.ts`) test schemas, i.e. `ZodType#safeParse` → `_parse(input: ParseInput)` of the 36 exported `Zod*` classes (37 `_parse` methods). The path needs classes as records (T-P6-05), heritage from the generic abstract `ZodType` (T-P6-06), generic type declarations (T-P6-13), unions without a `_tag`-style tag (T-P6-14: `ParseReturnType`, the issue unions), `path: (string | number)[]` (T-P6-08), `String(input.data)` in the coercing parsers (T-P6-18), and T-P6-04 for the `any` origin. Not exhaustive: the census counts one refusal per declaration.
- Finding: `ParseInput.data` is written `any` (`src/types.ts:63`, `ParseInputLazyPath`), and every `_parse` reads it; T-P6-04 keeps an explicit `any` refused (its instruction 4: admitting it is not sound). So zod's parse core cannot extract after all of the tasks above. The non-class helpers are not a substitute: `floatSafeRemainder` returns fractions (a model failure under ADR-EL-008), `timeRegexSource`/`datetimeRegex` take `precision?: number | null` (TSL-E123, refused by design since T-P0-37), and `isValidIP` is a regex test (PROVEN properties need T-P6-07's engine option b).
- Consequence: library C needs a human decision (H-4 corpus, or a rule for written `any` at a parse boundary) before 3 meaningful PROVEN properties are reachable; reported to the orchestrator. The `depends_on` amendment keeps the task from being claimed before its constructs exist.
