---
id: T-P6-560
title: "A cast, a type predicate or an `any` hands a kept constant to code that writes it, and the front end believes the type"
phase: P6
lane: front
status: claimed
owner: obj-O1
claimed_at: 2026-12-28T21:30Z
size: M
priority: critical-path
depends_on: [T-P6-522]
human_gate: null
touches:
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/foreign-writes.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/types-that-lie.test.ts"
  - "packages/front/test/support/lower-panic-sweep.ts"
  - "packages/front/test/fixtures/panic-module-state/input.ts"
  - "packages/cli/test/function-input-register.test.ts"
  - "docs/cli.md"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/013-tsl-report.md"
  - "spec/changes/CCR-EL-547.md"
  - ".reports/tsl/verify/report.json"
  - "packages/cli/src/caller-inputs.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/cli/test/proven-limits.test.ts"
  - "packages/front/src/lower/shown-value.ts"
  - "packages/front/src/lower/syntax-shape.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/test/front-hygiene.test.ts"
  - "packages/front/test/shown-value.test.ts"
  - "packages/tsir/src/builtins/held.ts"
  - "packages/tsir/src/builtins/index.ts"
  - "tests/mutation-scope.test.ts"
  - "vitest.config.ts"
  - "packages/translate/test/recorded/**"
  - ".plan/mutation-scope.json"
  - "packages/cli/src/claims.ts"
  - "packages/cli/test/claims.test.ts"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-547
---

# T-P6-560 — A type that lies hands a constant on

> **Filed 2026-12-28T21:30Z under PROTOCOL §16** by obj-O1 on the coordinator's order. A false result on main, found by a868d9042a7000864 while he judged the design of T-P6-521 B.

## Goal
Whether code can get a kept constant is never decided by a type that something in the program can have made up.

## Why
`const K = { v: 1 }`, `read = () => K.v`, `f = (g) => JSON.stringify(K, g as never)`. Another file calls `f` with a function that writes `v`. Node gives 2, the front end extracts `read` with 1. TypeScript lets a program state a type that is not true: a cast, an `any`, a type predicate, an assertion, an overload, a type parameter that only the result has, `!`, a declaration without a body. A name with such a type looks harmless one line later, so taking the casts off the argument is not enough.

Tried on ecdbdc714 (gate 2), 45 programs, 26 of them are false results:

- **What another argument is** (`inertCall`): the replacer of `JSON.stringify(K, …)` as `w as never`, a `const` with a cast, a parameter typed `null`, an `any` that flows into `null`, a type predicate, an assertion, an overload, a type parameter of the result, a `let h!: null`, a member typed `null`.
- **What is called** (`inertCall`): `(Object as unknown as { assign: null }).assign` handed on.
- **What a constant gives out** (`primitiveRead`, `functionRead`, `holdsPrimitives`, `takesPrimitives`, `readingCall`): `(T as unknown as { k: null }).k`, `.k` as a function, `(L as unknown as null[])[0]`, `.at(0)`, `for (const x of L as unknown as number[])`, a spread, a pattern in a declaration, `Object.values(T as …)`.
- **Which function a library member calls** (`readingCall`): `N.map(z as never)`, `N.some(g)` with a parameter that lies, `L.some(z as never)`.
- **What a text is** (`patternOf`): `s.replace(K, "")` with `s: string`, where a caller gives an object that has its own `replace`.

## Instructions
1. One function answers for every such place. The type of a kept constant can be believed as it is declared: a false result needs the constant extracted, and extracted code contains no lie. The type of anything else, and what a cast or a narrowing says about the constant, cannot.
2. List every place in `packages/front/src/lower/module-init.ts` that decides by a type and say of each one why it can, or let it go through that function.
3. Count what is lost: `scripts/tsl-census.mjs`, `scripts/compare-outputs.mjs`, qadi, our own packages. If real programs lose something, name them to the coordinator before anything gets weaker.

## Acceptance
- [ ] The 45 programs are rows; each runs in Node, and none that changes the value is extracted.
- [ ] Every place that decides by a type is listed in the handoff with its reason.
- [ ] The price is counted before and after, by name.

## Handoff log
(append-only)
