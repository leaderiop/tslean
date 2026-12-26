---
id: T-P6-271
title: "A built-in string method called on a union of literals is an assumed external, not the modelled row"
phase: P6
lane: translate
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-228, T-P11-14]
human_gate: null
touches:
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/test/built-in-method-of-a-union-of-literals.test.ts"
  - "packages/translate/test/built-in-method-of-a-union-of-literals.test.ts"
  - "packages/translate/test/fixtures/built-in-method-of-a-union-of-literals/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-271 — `s.split("")` of `s: "abc" | "de"` is assumed

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf183-impl-T-P6-228: found by the probe of that task. No wrong value: an assumption where the model has the operation.

## Goal
A built-in form accepts a union of string literals and a string `enum` wherever it accepts a `string`.

## Why
```ts
export function a(s: "xyz"): string[] { return s.split("") }        // TsLean.JsString.split
export function b(s: "abc" | "de"): string[] { return s.split("") } // TsLeanCorpus.External.ext_es_String_prototype_split_…
```
`at` differs in the same way (`TsLean.JsString.atIdx` against an external). The acceptors of `forms.ts` ask `isStrType(call.receiver)`, which knows `str` and a string literal, and says itself that it follows no alias; an enum declaration is a `ref`. `conversionKind`, `stringCarried` and `defaultSortKind` in the same file do know it. About 20 acceptors ask `isStrType`, of the receiver or of an argument.

## Read first
- `packages/tsir/src/builtins/forms.ts`: `isStrType` and its callers, `stringCarried`, `replacerParamKind`
- `packages/tsir/src/decls.ts`: `baseTypeOf` (T-P6-228), the same question asked of a declaration table

## Instructions
1. List every caller of `isStrType` and of `isNumType`, and what each does with an alias and an enum today.
2. Make one answer for the kind of a primitive (`stringCarried` reads the carrier already) and ask it everywhere; no second case beside `isStrType`.
3. A form that is now accepted needs its `FACADE` row to take the argument: check each with a Node-vs-Lean row, `split`, `at`, `includes`, `replace`, `in`, `test` and `exec` among them.
4. The goldens, the Lean corpus and the assumption register may move: list them in `touches` first (§8 R1 to R3).

## Acceptance criteria
- [ ] `npx vitest run packages/tsir/test/built-in-method-of-a-union-of-literals.test.ts packages/translate/test/built-in-method-of-a-union-of-literals.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- An index read or a key of a union of literals, which the front refuses (T-P6-229).
- Methods with no modelled row for a `string` either (`charAt`, `slice` of a string, `toUpperCase`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T12:28Z · orchestrator · plan amendment (PROTOCOL §6.3, D-31)
- `depends_on` += T-P11-14, and this task leaves the `depends_on` of T-P6-EXIT. It is a special case of the general rule that T-P11-14 builds; doing it alone would be written twice. Its red samples are acceptance rows of T-P11-14. When that is done, this task needs only a short review that its own acceptance holds.
