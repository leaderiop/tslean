---
id: T-P6-303
title: "A callback whose type has fewer parameters or returns `void` is applied as if its value had that signature: `f() === undefined` is proved for `() => 5`, and `xs.map(g)` ignores the index `g` reads"
phase: P6
lane: front
status: claimed
owner: obj-O1
claimed_at: 2026-12-27T16:02Z
size: M
priority: critical-path
depends_on: [T-P6-361]
human_gate: null
touches:
  - "packages/front/test/support/lower-panic-sweep.ts"
  - ".plan/mutation-scope.json"
  - "fixtures/README.md"
  - "packages/front/src/callback-arguments.ts"
  - "packages/front/src/external-reads.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/expr/own-parameters.ts"
  - "packages/front/src/lower/expr/var.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/callback-signatures.test.ts"
  - "packages/front/test/fixtures/callback-signatures/**"
  - "packages/front/test/fixtures/predicate-over-a-present-undefined/**"
  - "packages/front/test/function-parameter-determinism.test.ts"
  - "packages/front/test/predicate-over-a-present-undefined.test.ts"
  - "packages/translate/src/held-types.ts"
  - "packages/translate/test/callback-signatures.test.ts"
  - "packages/translate/test/fixtures/callback-signatures/**"
  - "packages/translate/test/fixtures/predicate-over-a-present-undefined/**"
  - "packages/translate/test/fixtures/unsound-programs/expected-failures.json"
  - "packages/translate/test/fixtures/unsound-programs/outside/callers.ts"
  - "packages/translate/test/hidden-arguments.test.ts"
  - "packages/translate/test/predicate-over-a-present-undefined.test.ts"
  - "packages/translate/test/recorded/**"
  - "packages/translate/test/support/hidden-arguments.ts"
  - "packages/tsir/src/flows.ts"
  - "packages/tsir/test/flows-call-sites.test.ts"
  - "spec/README.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/013-tsl-report.md"
  - "tests/mutation-scope.test.ts"
  - "vitest.config.ts"
  - "packages/translate/test/hidden-arguments-end-to-end.test.ts"
  - "tests/translate-front-free.json"
  - "spec/changes/CCR-EL-448.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-448
---

# T-P6-303 — callback with another signature

> **Filed 2026-12-26 by the orchestrator**, from the coverage inventory the owner asked for (measured at 71744b2c2; the samples are in `~/.local/state/tslean-drafts/`).

## Goal
What a callback is given and what it returns is what JavaScript gives and returns, or the claim says otherwise.

## Why
```ts
export function voidCb(f: () => void): boolean { return f() === undefined }        // voidCb(() => 5): Node false, Lean true
[5, 5].map(g)   // g: (a: number, b?: number) => number = (a, b) => a + (b ?? 0), given as (a: number) => number: Node [5, 6]; Lean proves both members equal
```

Both callers are type-valid with no cast: TypeScript lets a function return more than `void`, and take optional parameters its type does not show. The model gives the callback exactly its declared signature.

## Read first
- `packages/front/src/external-reads.ts` (T-P6-91), T-P6-291 and T-P6-261 (binders of a callback)
- `/home/yopu/Project/Perso/tslean/research_notes/TypeScript full coverage for TSLean/issues/7-unsound-programs.md` W6

## Instructions
1. Red first: both programs, `forEach`, `filter`, `some` and `reduce` with a function input, a `void` result that is stored, compared, returned or truth-tested, and a named function of the program whose own optional parameter receives the index.
2. A `void` result carries no value: refuse each use of it except to drop it. A use of the index by the callback is either modelled (the call passes it) or stated.
3. The common use, `xs.map(f)` with an `f` of the program that takes one parameter, must stay accepted without a new assumption.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/callback-signatures.test.ts packages/translate/test/callback-signatures.test.ts` → exit 0, red before the fix (the index half; the `void` half is T-P6-262)
- [ ] Hand-applied mutants of the changed rule are killed (the index half)
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Methods, which cannot be called yet.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-361: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T03:02Z · obj-O1 · plan amendment (PROTOCOL §6.3)
- The `void` half of this task (`voidCb`, the first sentence of instruction 2) is done in T-P6-262: a `void` may be any value, and a read of it is refused unless it is shown to be `undefined`. What stays here is the index and the further arguments a library gives a callback (`xs.map(g)`).

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/lambda.ts`, `expr/landing.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.

### 2026-12-27T16:02Z · obj-O1 · claimed (slice of O1)
- Found red first, and with no assumption: `const f: (a: number) => number = (...a: readonly number[]) => a.length; [5, 5].map(f)` is `[1, 1]` in Lean and `[3, 3]` in Node.
- The way: a function that is given more arguments than its type shows. Where the program does not show its body, the entry of the call, or one at the place where its type takes on a further parameter, says that it reads none of them. Where the body is in the program and reads them, the place is refused.

### 2026-12-27T21:32Z · obj-O1-rev-401 · plan amendment (PROTOCOL §6.3)
- `touches`: the panic sweep, whose list has one more read of the refused overloads.
