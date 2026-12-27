---
id: T-P6-264
title: "A value made of a place whose claimed type has no shape (`const c = e` after `x is string & { … }`, `e ?? d`, `{ ...o, f: o.f }`, `xs.filter(q)`) is refused TSL-E108"
phase: P6
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P6-253, T-P6-221, T-P13-03, T-P6-361]
human_gate: null
touches:
  - "packages/front/src/lower/expr/narrowing.ts"
  - "packages/front/src/lower/expr/present.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/lower/carried.ts"
  - "packages/translate/test/value-of-a-shapeless-claim.test.ts"
  - "packages/translate/test/fixtures/value-of-a-shapeless-claim/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-264 — a value made of a place with a shapeless claim

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf185-impl-T-P6-253, from the probes of that task. Loud: a located refusal.

## Goal
An expression, or a name, that holds the value of a place is typed by that value where the checker's type of it has no TSIR shape.

## Why
```ts
interface Truth { readonly toBool: boolean }
const q = (x: string | undefined): x is string & Truth => x !== ""
export function named(e: string | undefined): number { if (!q(e)) return 0; const c = e; return c.length }
export function dflt(e: string | undefined): string { return q(e) ? e ?? "z" : "" }
export function pattern(o: { readonly f: string | undefined }): number { if (!q(o.f)) return 0; const { f } = o; return f.length }
export function spread(o: { readonly f: string | undefined }): string { if (!q(o.f)) return ""; const p = { ...o, f: o.f }; return p.f }
export function filtered(xs: readonly (string | undefined)[]): number { return xs.filter(q).length }
function gn<T>(e: T | undefined, d: T): T { if (e === undefined) return d; const c = e; return c }   // TSL-E103 at `T = string`
```

Each is refused TSL-E108 (`gn` TSL-E103). T-P6-253 reads the place itself at its declared type without the nils that are gone; what is made of the read still has the checker's type, `string & Truth` or `T & {}`. T-P6-221 types an expression by the parts it lowered before (`lower/carried.ts`) where the checker's type comes from a tested `unknown`: the same question.

## Read first
- `packages/front/src/lower/expr.ts`: `withoutLostNils`, `placeReadType` (T-P6-253)
- T-P6-221 and its `lower/carried.ts`

## Instructions
1. Red first: the forms above, each nil, a true and a false claim.
2. One owner of the rule with T-P6-221: the type an expression takes from its parts, whatever left the checker's type without a shape. No list of forms beside that one.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/value-of-a-shapeless-claim.test.ts packages/translate/test/present-by-claimed-intersection.test.ts` → exit 0, the first red before the fix, Node against real Lean
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A field the intersection adds (T-P6-223, T-P6-244).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T12:28Z · orchestrator · plan amendment (PROTOCOL §6.3, D-31)
- `depends_on` += T-P13-03, and this task leaves the `depends_on` of T-P6-EXIT. It is a special case of the general rule that T-P13-03 builds; doing it alone would be written twice. Its red samples are acceptance rows of T-P13-03. When that is done, this task needs only a short review that its own acceptance holds.

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-361: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-27T09:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `front/src/lower/expr.ts` was split by T-P6-361. The task now names `expr/narrowing.ts`, `expr/present.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-361. The claim narrows or adds as the code asks.
