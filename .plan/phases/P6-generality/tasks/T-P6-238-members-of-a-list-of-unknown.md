---
id: T-P6-238
title: "`slice`, `at`, `find`, `concat`, `reduce` and the callbacks with an index are refused over a list of `unknown` values"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-215, T-P13-03, T-P6-361]
human_gate: null
touches:
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/front/src/lower/unknown-uses.ts"
  - "packages/front/src/lower/expr/unknown-elements.ts"
  - "packages/front/src/lower/expr/lib-call.ts"
  - "packages/front/test/members-of-unknown-list.test.ts"
  - "packages/front/test/fixtures/members-of-unknown-list/**"
  - "packages/translate/test/members-of-unknown-list.test.ts"
  - "packages/translate/test/fixtures/members-of-unknown-list/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-238 — members of a list of unknown values

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf177-impl-T-P6-215, from its probes. Loud (`TSL-E101`, or `TSL-E100` over the `any[]` that `Array.isArray` leaves), never a wrong value.

## Goal
A member that moves or keeps the elements of a list without reading them takes a list of `unknown` values, as `map`, `filter`, `some` and `every` do.

## Why
With `xs: readonly unknown[]`:

```ts
xs.slice(1).length                                   // TSL-E101, an argument of the library call `slice`
xs.at(0) === null                                    // TSL-E101; `find`, `concat` and `toReversed` too
xs.map((x, i) => i)                                  // TSL-E101; `some((x, i) => ...)` too: the `:idx` forms
xs.reduce<number>((n, x) => (x === null ? n + 1 : n), 0)
```

After `Array.isArray(v)` with `v: unknown`, the same calls are refused `TSL-E100`: the checker types the result `any` or `any[]`. T-P6-215 types what `filter` keeps by the fact of its form (`unknownOperands: "kept"`), so a form that gets the fact is typed with no other change.

The forms say what they do with an `unknown` operand in `CallForm.unknownOperands`; these have no entry.

## Read first
- `packages/tsir/src/builtins/forms.ts`: `unknownOperands`, the `Array.*` rows
- `packages/front/src/lower/unknown-uses.ts`: `passthroughCall`, `keepsElement`
- `packages/front/src/lower/expr.ts`: `keptUnknownsType`, `yieldsUnknownElements` (T-P6-215)

## Instructions
1. Red first: each member above over a list declared `unknown[]` and over a narrowed `unknown` value.
2. State the fact at the form. `at` and `find` give an element or `undefined`, which the carrier holds itself: the result is the carrier, never its option.
3. If the text of `TSL-E101` in the spec changes, reserve a CCR in the claim.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/members-of-unknown-list.test.ts packages/translate/test/members-of-unknown-list.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for each member
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A `filter` whose predicate types the elements (`(x): x is string`), refused on purpose (T-P6-74).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T12:28Z · orchestrator · plan amendment (PROTOCOL §6.3, D-31)
- `depends_on` += T-P13-03, and this task leaves the `depends_on` of T-P6-EXIT. It is a special case of the general rule that T-P13-03 builds; doing it alone would be written twice. Its red samples are acceptance rows of T-P13-03. When that is done, this task needs only a short review that its own acceptance holds.

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-361: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/unknown-elements.ts`, `expr/lib-call.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
