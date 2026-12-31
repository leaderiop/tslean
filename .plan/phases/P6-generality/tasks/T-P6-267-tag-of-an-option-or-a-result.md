---
id: T-P6-267
title: "The tag of an `Option` or a `Result` of `effect` compared with a literal (`o._tag === \"Some\"`) is emitted as a field the Lean type does not have"
phase: P6
lane: translate
status: claimed
owner: obj-O5
claimed_at: 2026-12-31T04:10Z
size: S
priority: normal
depends_on: [T-P6-237, T-P6-360]
human_gate: null
touches:
  - "packages/translate/src/expr/field.ts"
  - "packages/translate/test/recorded/**"
  - "packages/translate/src/expr/held.ts"
  - "packages/translate/src/expr/tag-reads.ts"
  - "packages/translate/src/expr/type-test.ts"
  - "packages/translate/src/types.ts"
  - "spec/components/011-effect-adapter.md"
  - "spec/changes/CCR-EL-765.md"
  - "packages/translate/test/tag-of-an-option-or-a-result.test.ts"
  - "vitest.config.ts"
  - "packages/translate/test/fixtures/tag-of-an-option-or-a-result/**"
  - "fixtures/provenance/packages_translate_test_fixtures_tag-of-an-option-or-a-result_tsconfig.json_input.ts_refused.ts.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-765
---

# T-P6-267 — tag of an Option or a Result

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf185-impl-T-P6-237, from its probes. Loud (Lean refuses the module), never a wrong value; but the function is reported `emitted`, and its module does not compile.

## Goal
A test of the tag of an `Option` or a `Result` is emitted as the test of the Lean value, and every other read of a field of one is refused.

## Why
```ts
import { Option, Result } from "effect"
export function eq(o: Option.Option<string>): boolean { return o._tag === "Some" }
export function cond(o: Option.Option<string>): number { if (o._tag === "None") { return 0 } return 1 }
export function req(o: Result.Result<string, number>): boolean { return o._tag === "Failure" }
```

`eq` is `return (o._tag == (TsLean.JsString.ofUtf16 "Some"))` for an `o : Option JsString`: "Invalid field `_tag`: The environment does not contain `Option._tag`". The other two fail the same way (`TsLean.Lib.Effect.Either._tag`). `return o._tag` and `switch (o._tag)` are refused `TSL-E500` by `hasProperty`, which the comparison does not ask.

T-P6-237 admits the aliases of these types and the types beside a nil, so more functions reach the comparison.

## Read first
- `packages/translate/src/expr.ts`: the `field` case and `hasProperty` (T-P6-223, T-P6-244), and the equality whose operand is a tag read
- `lean/TsLean/Lib/Effect.lean`: `Either` (`left` is `Failure`, `right` is `Success`)

## Instructions
1. Red first: `===` and `!==`, either order of the operands, in a condition and as a value, for both types, by an alias, and beside a nil (`o?._tag === "Some"`).
2. One rule for the comparison and the plain read: emit the tag of the Lean value, or refuse the read. A narrowing by the tag (`o._tag === "Some" ? o.value : d`) and `switch` follow the same rule or stay refused.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/tag-of-an-option-or-a-result.test.ts` → exit 0, red before the fix, with rows compared with Node in real Lean
- [ ] `gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The functions of the modules `Option` and `Result` (`Option.map`, `Result.isSuccess`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-360: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/eq.ts`, `expr/declared-types.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.
