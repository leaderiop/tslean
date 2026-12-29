---
id: T-P6-241
title: "A call of an external whose result type no argument fixes (`Object.values(o)`, `Object.entries(o)`) is emitted, and Lean rejects the module"
phase: P6
lane: translate
status: claimed
owner: obj-O6
claimed_at: 2026-12-29T16:30Z
size: S
priority: normal
depends_on: [T-P6-225, T-P6-360]
human_gate: null
touches:
  - "packages/translate/src/externals.ts"
  - "packages/translate/src/expr/ext-call.ts"
  - "packages/translate/test/external-result-type.test.ts"
  - "packages/translate/test/fixtures/external-result-type/**"
  - "packages/translate/test/recorded/**"
  - "packages/translate/test/support/unsound-programs.ts"
  - "packages/translate/test/unsound-programs.test.ts"
  - "packages/translate/test/fixtures/unsound-programs/**"
  - "vitest.config.ts"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-241 — result type of an external

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf179-impl-T-P6-225, from its probes. Loud (the module does not elaborate), never a wrong value.

## Goal
A call of an external names each type of its signature that no argument fixes, so the module elaborates.

## Why
```ts
export interface B { readonly v: number | undefined }
export function count(b: B): number { return Object.values({ e: b }).length }
export function entries(b: B): number { return Object.entries({ e: b }).length }
export function named(b: B): number { const xs = Object.values({ e: b }); return xs[0]?.v ?? 1 }
```

`externals.ts#generalisedType` makes each type of the module a variable of the signature: `opaque ext_es_ObjectConstructor_values_… {α0 α1 : Type} (p0 : α0) : JsResult ε (List α1)`. Nothing in the call says what `α1` is, and a reader that does not fix it (`.length`, a field read) leaves it open: "don't know how to synthesize implicit argument `α1`". Every other declaration of the module is lost. The emitter knows the type: it is the one the call has in the TSIR.

## Read first
- `packages/translate/src/externals.ts`: `generalisedType`, `externalSignature`
- `packages/translate/src/expr.ts`: the case `extCall`; `typedFunctions` and `ascribed`, which give another open type its own

## Instructions
1. Red first: the three functions above, a static call and a member call, a result that is an option, a tuple or a function, an optional chain, a call in a condition.
2. Decide from the signature, not from the member's name: a variable of the result that no parameter names is given its type at the call. An external whose result types are all fixed keeps its text, so the corpus stays byte-identical.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/external-result-type.test.ts` → exit 0, red before the fix, and the module of the fixture elaborates in real Lean
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A model of `Object.values` or `Object.entries` (they stay externals).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T12:28Z · orchestrator · plan amendment (PROTOCOL §6.3, D-31)
- Scope: two more programs of report section 2.2 have the same cause and no task of their own: `const xs: { a: number }[] = Array.from({ length: 1 })` (after T-P6-301) and `Reflect.getPrototypeOf(o) === null`. Add both as red rows.

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-360: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-26T19:51Z · wf191-impl-T-P6-296 · plan amendment (PROTOCOL §6.3)
- Scope: the `Object.assign` part of T-P6-296 moves here, its cause is this task's. Add it as a red row, built in real Lean: `export function f(a: { readonly n: number }): number { const b = Object.assign({ ...a }, { n: 2 }); return a.n * 10 + b.n }` (Lean: "Invalid field notation", the type of `b` is open).

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/ext-call.ts`, `expr/emission.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.

### 2026-12-29T16:30Z · obj-O6 · todo → claimed
- `touches`: the signature knows which of its variables no parameter names (`externals.ts`), and the call is written in `expr/ext-call.ts`; there is no `expr/emission.ts`. Added the recordings and the list of tests that start programs. Branch `tsl/T-P6-241`.

### 2026-12-29T23:11Z · obj-O6 · plan amendment (PROTOCOL §6.3)
- `touches`: the judge of the unsound programs had no answer for a record that an external gives, so it called the right statement of `h27.ts#h27a2` false. It gets one, and the program leaves `expected-failures.json`.
