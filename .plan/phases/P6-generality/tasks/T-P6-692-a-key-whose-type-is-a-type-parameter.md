---
id: T-P6-692
title: "A write to a built-in object under a key whose type is a type parameter is assumed away, not refused"
phase: P6
lane: front
status: claimed
owner: obj-O5
claimed_at: 2026-12-30
size: S
priority: normal
depends_on: [T-P6-677]
human_gate: null
ccr: null
touches:
  - "packages/front/test/support/shown-target-programs.ts"
  - "packages/front/test/types-that-lie.test.ts"
  - "packages/front/src/lower/built-in-source.ts"
  - "packages/front/src/lower/built-in-writes.ts"
  - "packages/front/test/changed-built-in.test.ts"
  - "packages/front/test/changed-built-in-table.test.ts"
  - "packages/front/test/support/changed-built-in-programs.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "spec/components/007-ownership-tier1.md"
kpis: [TSL-S2]
adrs: []
evidence: []
---

# T-P6-692 — A key whose type is a type parameter

> **Filed 2026-12-30 under PROTOCOL §16** (O5) by obj-O5. Found by a868d9042a7000864 in the review of T-P6-677; main has it too.

## Goal
A write to a built-in object under a key that the source does not show refuses the users of every member that the key can name.

## Why
`export const p = <K extends "Math">(k: K): void => { (globalThis as any)[k].abs = 1 }; p("Math")` changes `Math.abs`, and a function of another file that uses `Math.abs` is extracted without TSL-E244. It is not silent: the function has the entries `a:realm.1.unshown`, with the place of the write, and `a:realm.1.abs.unshown`. But the source shows this write, so it is to be refused as with a `k: string`. `Source.namesOfKey` takes a part of the key's type for a name only where it is a literal, a text, `any` or `unknown`, and each other part for no name. The same with `K extends string`, `K extends "Math" | "JSON"`, `K extends PropertyKey`, `keyof T`, `T["k"]`, a conditional type, `NoInfer<K>`, `NonNullable<K>`, `string & {}` and `"Math" & { … }`.

Two more of the kind, found in the search over every place that asks for the type of a key: a type that a caller claims (`k: "JSON"`, called with `"Math" as any`), and `Array[Symbol.species]`, which is `Array` itself.

## Instructions
1. The forms as rows, red.
2. The other way round: only a part that is known to be a number or a symbol is no name; each other one without a text can be any name. A constraint is not read, because `any` fits each one.
3. EL-COMP-007 §10 says the rule.

## Acceptance criteria
- [ ] Each form is refused, and a key that is a number, a symbol or another name still refuses nothing more.
- [ ] A mutant for each condition is killed.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
