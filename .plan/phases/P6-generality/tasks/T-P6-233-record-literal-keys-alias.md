---
id: T-P6-233
title: "An alias of a `Record` keyed by literals or a string enum is refused TSL-E113, while every use of the alias is extracted"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-205, T-P6-206, T-P6-212, T-P11-14]
human_gate: null
touches:
  - "packages/front/src/types/naming.ts"
  - "packages/front/test/record-literal-keys-alias.test.ts"
  - "packages/front/test/fixtures/record-literal-keys-alias/**"
  - "packages/front/test/refused-enum-member-names.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - ".reports/tsl/census/qadi.json"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-233 — an alias of a record with literal keys

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf180-impl-T-P6-205`: found by a mutant of T-P6-205 that turns the container branch of `mapAliasTargetNode` off. Older than T-P6-205. It only refuses too much.

## Goal
The declaration of an alias of a library container has the verdict its uses have.

## Why
Measured on 5e6756545 and on the branch of T-P6-205:

```ts
export enum K { A = "a", B = "b" }
export type R1 = Record<"a" | "b", number>  // refused TSL-E113
export type R2 = Record<K, number>          // refused TSL-E113
export function r1(x: R1): number { return x.a }  // extracted, x is the record { a: num, b: num }
export function r2(x: R2): number { return x.a }  // extracted, the same record
```

`mapAliasTargetNode` (`naming.ts`) reads `Map`, `Set`, `Record` and `Array` from the written type arguments, and refuses every `Record` key that is not a map key. `mapType` of the same reference sees the object type with the properties `a` and `b`, and gives the record.

With the branch turned off, `types`, `lower-panic`, `types-detached`, `alias-chains` and `nilable-union-alias` pass, and in a probe of 17 aliases (each container, generic ones, recursive ones, `Record<K.A, …>`) the only verdicts that change are those of `R1` and `R2`.

## Read first
- `mapAliasTargetNode` and its callers (`collect.ts`), `mapObject` (`structural.ts`), and what T-P6-206 made of the name comparison

## Instructions
1. Record `R1` and `R2` red.
2. Prefer to delete the container branch, so an alias and its uses have one mapping. If an input needs the branch, keep it for that input and test it.
3. The aliases that were refused are declared now: check the order and the names of the records they register, and explain each moved row of the census and the goldens.
4. `refused-enum-member-names.test.ts` pins the refusal (`AliasKeys`): change that line.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/record-literal-keys-alias.test.ts packages/front/test/refused-enum-member-names.test.ts packages/front/test/types.test.ts packages/front/test/lower-panic.test.ts` → exit 0, the first one red before the fix
- [ ] The goldens, corpus and census checks exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Map keys that are not strings, numbers or booleans.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T12:28Z · orchestrator · plan amendment (PROTOCOL §6.3, D-31)
- `depends_on` += T-P11-14, and this task leaves the `depends_on` of T-P6-EXIT. It is a special case of the general rule that T-P11-14 builds; doing it alone would be written twice. Its red samples are acceptance rows of T-P11-14. When that is done, this task needs only a short review that its own acceptance holds.
