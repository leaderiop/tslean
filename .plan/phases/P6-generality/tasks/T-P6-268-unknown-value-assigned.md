---
id: T-P6-268
title: "A `let` declared `unknown` cannot be assigned an `unknown` value (`y = x`): refused TSL-E101"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-217, T-P13-03, T-P6-361]
human_gate: null
touches:
  - "packages/front/src/lower/unknown-uses.ts"
  - "packages/front/src/lower/expr/syntax.ts"
  - "packages/front/src/lower/expr/demanded-type.ts"
  - "packages/front/src/lower/expr/landing.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/test/unknown-value-assigned.test.ts"
  - "packages/front/test/fixtures/unknown-value-assigned/**"
  - "packages/translate/test/unknown-value-assigned.test.ts"
  - "packages/translate/test/fixtures/unknown-value-assigned/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-268 — unknown value assigned

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf177-impl-T-P6-217: found by the probe of that task. Loud: a located refusal.

## Goal
A local declared `unknown` holds an `unknown` value that is assigned to it, as it holds the one it is declared with.

## Why
With `x: unknown` and `xs: unknown[]`:

```ts
let y: unknown = 1; y = x; return show(y)                     // TSL-E101 "the value of an assignment (a stored `unknown` value)"
let y: unknown = 1; y = xs[0]; return show(y)                 // the same
let o: Box = { v: 1 }; o = { v: x }; return box(o)            // the same: interface Box { readonly v: unknown }
let y = xs[0]; y = xs[1]; return show(y)                      // the same
```

`const y: unknown = x` and `let y: unknown = x` are accepted, and so is `y = s` with `s: string`. With `noUncheckedIndexedAccess` off, `o = { v: ss[0] }` and `f = () => ss[0]` (`f: () => unknown`) with `ss: string[]` are refused by the same line: since T-P6-217 what holds the element is typed by the place.

A literal assigned to such a place is typed by its own members, not by the place (added 2026-12-26 by wf189-impl-T-P6-218, which types a literal by its place at a declaration, an argument and a return):

```ts
let o: unknown = 1; o = { v: 1 }; return show(o)              // TSL-E512 "an opaque type has no conversion"
let o: unknown = 1; o = [1, "a"]; return show(o)              // the same
```

After a nil test of the element, `y = xs[0]` is accepted today, read at `{}`: `atUnknownPlace` leaves an assignment out (`takesTheValue`) because the carrier would be refused here.

## Read first
- `packages/front/src/lower/unknown-uses.ts`: the `assign` case, and the comment at the head of the file for what "stored" means
- `packages/front/src/lower/expr.ts`: `takesTheValue`, `landsUnread`, `isAssignment`, `isDiscarded` (T-P6-217)

## Instructions
1. Red first: a name, an element, a field and a parameter, assigned bare and inside a literal, a conditional and a function, in a loop and in a branch, with and without a test before it.
2. An assignment to a place declared `unknown` takes the carrier. The value of the assignment itself is typed by its right operand: keep refused what reads it, unless its place is `unknown` too (`y = z = x`).

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/unknown-value-assigned.test.ts packages/translate/test/unknown-value-assigned.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for each form that is admitted
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- `??=`, `||=`, `&&=` (T-P6-219). A mutation of a record or of a list (`o.v = x`, `ys.push(x)`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T12:28Z · orchestrator · plan amendment (PROTOCOL §6.3, D-31)
- `depends_on` += T-P13-03, and this task leaves the `depends_on` of T-P6-EXIT. It is a special case of the general rule that T-P13-03 builds; doing it alone would be written twice. Its red samples are acceptance rows of T-P13-03. When that is done, this task needs only a short review that its own acceptance holds.

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-361: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/syntax.ts`, `expr/demanded-type.ts`, `expr/landing.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
