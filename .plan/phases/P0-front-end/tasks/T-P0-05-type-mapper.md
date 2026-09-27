---
id: T-P0-05
title: "Type mapper: checker types → TsirType"
phase: P0
lane: front
status: claimed
owner: omp-lean-p1-04
claimed_at: 2026-09-27T09:44:54Z
size: L
priority: critical-path
depends_on: [T-P0-04]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/test/types.test.ts"
  - "packages/front/test/fixtures/types/**"
  - "spec/components/008-tsl-diagnostics.md"
kpis: [TSL-C1, TSL-M3]
adrs: [ADR-EL-004]
evidence: [EV-02, EV-05]
---

# T-P0-05 — Type mapper: checker types → TsirType

> **Status:** `todo` · **Size:** L · **Lane:** front · **Priority:** critical-path
> **Depends on:** [T-P0-04](T-P0-04-origin-registry.md)
> **Unblocks:** [T-P0-06](T-P0-06-lower-expressions.md)

## Goal

`mapType(type)` turns checker types into TsirType per the outline: primitives, literals, string-literal enums, records (from interfaces/type literals/object types), discriminated unions, options, arrays/tuples, maps/sets, function types, monomorphized generic instances, and library types via the registry. Everything else is refused with a `TSL-E1xx` code. Named types are collected into `TsirTypeDecl`s.

## Why

The legacy extractor re-implements type inference by hand (`typeOf`, Schema widening, intersections: ≈ 30 SUB-R workaround rules, EV-02). The checker already knows every type, including `typeof X.Type` of an Effect Schema (`"Permit" | "Deny"`). Mapping checker types once replaces all of those rules.

## Read first

- [TSIR outline › Types](../../../reference/TSIR-v0-outline.md)
- [TS7 cookbook › Types and symbols](../../../reference/TS7-API-cookbook.md)
- `node_modules/typescript/dist/api/sync/types.d.ts` (Type, flags, UnionType, ObjectType, TypeReference)
- `spec/subset/002-supported-subset-v1.md` SUB-R-154/172/175/179 (cases the mapper must now handle generically)

## Deliverables

- `types.ts`: `mapType(ctx, type, at) → TsirType | Diagnostic`; `collectTypeDecls(ctx)`; rules: `number`→num, `string`→str, `boolean`→bool, `bigint`, `undefined`/`null`/`void`; literal types → `lit`; a union of only string literals → `enum` decl; a union with exactly one of `undefined`/`null` plus T → `option`; an object union where every member has a common property with a distinct string-literal type → a discriminated `union` decl (tag field detected, prefer `_tag`, then `kind`, `type`); `Array<T>`/`ReadonlyArray<T>`/`T[]` → array; tuples; `Map<K,V>`/`ReadonlyMap` → map (K must be primitive, else TSL-E1xx); `Set<T>`; `Record<string, V>` → map; interfaces/type literals/anonymous object types → `record` decls (named by the alias/interface name; anonymous ones get a deterministic structural name); generic instantiations → monomorphized decl names (`Pair<string,number>` → `Pair_str_num`); library types via the registry → `lib`
- codes E100–E120 registered (non-discriminated union, index signature other than Record<string,V>, unresolvable conditional/mapped type, `any`, `symbol`, class with heritage, intersection that isn't a record merge, recursive type through Map (positivity), …)
- tests: one positive case per rule and one negative per code; the SUB-R-172/175 Schema cases produce the right types **without** any Schema-specific code

## Instructions

1. Use type flags (`TypeFlags`) and `checker.isArrayType`/`isTupleType`, `getTypeArguments`, `getPropertiesOfType` + `getTypeOfSymbol` for fields, and the optional flag from the property symbol's flags.
2. Intersections of object types (`A & { x?: T }`): compute the apparent properties via `getPropertiesOfType` on the intersection. That's a record merge (SUB-R-154 generically).
3. Keep a decl cache keyed by the checker type id, to handle recursive types (a self-referential interface → `ref` to its own decl).
4. Use `typeToString` only in diagnostic messages.

## Acceptance criteria

- [ ] `pnpm vitest run packages/front/test/types.test.ts` passes (≥ 1 positive per rule, ≥ 1 negative per code)
- [ ] a test maps `typeof RuleEffect.Type` (from `Schema.Literals(["Permit","Deny"])`) to an enum decl with 2 members, with no Schema-specific code (`grep -n Schema packages/front/src/types.ts` is empty)
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- The checker may represent `boolean` as a union `true | false`. Map it back to `bool`.
- Optional properties under `exactOptionalPropertyTypes: false` include `undefined` in the property type. Don't double-wrap into `option(option(T))`.
- Deterministic decl naming matters for TSIR determinism. Never use checker type ids in names.

## Out of scope

- Classes with methods (records only in v0; methods via T-P0-08)
- Effect type semantics (P5; here `Effect<A,E,R>` maps to `lib` with args)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
