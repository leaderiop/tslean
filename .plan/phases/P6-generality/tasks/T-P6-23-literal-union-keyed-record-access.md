---
id: T-P6-23
title: "Element access on a `const` object literal with a key whose type is a union of its own keys (`map[op]`, `op: '>' | '>=' | …`) lowers to a match on the key (TSL-E214 today)"
phase: P6
lane: front
status: in-progress
owner: wf43-impl-T-P6-23
claimed_at: 2026-12-11T04:14:23Z
size: S
priority: normal
depends_on: [T-P6-02]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/test/literal-union-keyed-record-access.test.ts"
  - "packages/front/test/fixtures/literal-union-keyed-record-access/**"
  - "packages/front/test/lower-expr.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/translate/test/literal-union-keyed-record-access.test.ts"
  - "packages/translate/test/fixtures/literal-union-keyed-record-access/**"
  - "spec/components/008-tsl-diagnostics.md"
  - ".reports/tsl/census/generality/**"
  - ".reports/tsl/census/qadi.json"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
ccr: CCR-EL-289
---

# T-P6-23 — Element access on a `const` object literal with a key whose type is a union of its own keys

> **Status:** `in-progress` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md)
> **Filed by:** wf17-plan-P6 (plan hygiene after T-P6-03a was blocked, PROTOCOL §10), from the end-to-end measurement of generality library A: `TSL-E214` *element access key on a record whose value is not fixed by the program's constants* (census rank 43: 1 declaration, compare-versions 1).
> **Unblocks:** [T-P6-EXIT](T-P6-EXIT-p6-exit.md) (and `compare`, library A's operator API; not on the minimal path T-P6-03a depends on)

## Goal

`rec[k]`, where `rec` is a module or local `const` initialised by an object literal and `k`'s type is a union of string literals each of which is a key of `rec` (for example `k: keyof typeof rec`, or an alias that spells the same keys), lowers to a match on `k` whose arms read the corresponding fields, with the field types joined as the checker types the access.

## Why

`packages/front/src/lower/expr.ts` admits an element-access key only when its value is fixed by the program's constants (a literal, a `const`, an enum member, …); a parameter key is `TSL-E214` even when its type pins it to the record's keys, which makes the lookup total. A lookup table indexed by an operator or a kind is a common replacement for a `switch`.

Evidence (`ts-lean extract --project … --json`; probe in a scratch copy under `.tmp/`):

- `compare-versions@497a7e0` `v:src/compare.ts#compare` (L29): `operatorResMap[operator]` with `operator: CompareOperator` (`'>' | '>=' | '=' | '<' | '<=' | '!='`, exactly the six keys) → `TSL-E214` "a name that is not a `const` or an enum member (a parameter, …)". `operatorResMap` itself is refused `TSL-E244` only because `compare` (its writer in the model's view) is not extracted: a probe copy of the table with no refused reader extracts.
- Probe `compareP(v1, v2, operator: Op)` with `opMap[operator].includes(res)` → `TSL-E214` at the access.

## Read first

- `packages/front/src/lower/expr.ts` (the computed-key check that ends in `TSL-E214` "whose value is not fixed by the program's constants")
- spec 007 (R-Exact): the object literal's runtime key set is its own literal keys while no code writes it
- [ADR-EL-001](../../../../spec/decisions/001-grow-by-constructs-not-idioms.md)

## Deliverables

- the lowering of a literal-union-keyed read on a `const` object literal to a match, tests (Node agreement), the narrowed `TSL-E214` detail, the regenerated census

## Instructions

1. Admit the access when (a) the receiver is a `const` binding whose initializer is an object literal with only static keys, (b) the key's type is a union of string (or number) literal types, and (c) every member of the union is one of the literal's keys. Lower it to a `match` (or the TSIR `switch` form) on the key with one arm per member.
2. If the key type admits a value that is not a key (a `string`, a wider union), keep `TSL-E214`: the read would be `undefined` or a prototype member (`rec["toString"]`).
3. Writes through such a key stay refused.

## Acceptance criteria

- [ ] a lookup table indexed by a literal-union parameter extracts and agrees with Node; a `string` key stays `TSL-E214` — `pnpm vitest run packages/front/test/<the new test>` → exit 0
- [ ] `v:src/compare.ts#compare` (compare-versions) no longer carries `TSL-E214`, and `v:src/compare.ts#operatorResMap` no longer carries `TSL-E244` — `node --experimental-strip-types packages/cli/src/main.ts extract --project fixtures/generality/compare-versions@497a7e0/tsconfig.ts-lean.json --json --out .tmp/t23` (codes listed in the handoff)
- [ ] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the declarations that moved per library
- [ ] if spec 008 changes: `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0, with a CCR reserved at claim
- [ ] `pnpm check` exits 0 on the branch (reviewer, §9 step 5), and PROTOCOL §7 Definition of Done is satisfied
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

## Pitfalls

- A key such as `"__proto__"` or `"constructor"` in the literal changes what the object is; refuse those keys rather than model them.
- The arm types differ when the fields have different types: the access's checker type is their union, which must itself be mappable.

## Out of scope

- `Object.keys` of the table (T-P6-24); computed keys of a `let` or mutated object

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/literal-union-keyed-record-access.test.ts`, `packages/front/test/fixtures/literal-union-keyed-record-access/**`, `packages/front/test/lower-expr.test.ts`; `packages/translate/test/**` → `packages/translate/test/literal-union-keyed-record-access.test.ts`, `packages/translate/test/fixtures/literal-union-keyed-record-access/**`
