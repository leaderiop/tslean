---
id: T-P6-83
title: "The flow relations look below a class pair and below a first finding: no second gap of one flow is extracted"
phase: P6
lane: front
status: in-progress
owner: wf133-impl-T-P6-83
claimed_at: 2026-12-23T02:56Z
size: S
priority: critical-path
depends_on: [T-P6-82]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/flow-relations-below.test.ts"
  - "packages/front/test/fixtures/flow-relations-below/**"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null
---

# T-P6-83 — the flow relations below a class pair and below a first finding

> **Filed 2026-12-22 under PROTOCOL §6 step 5** by `wf131-impl-T-P6-82`, found while T-P6-82 checked what the first visit of a pair decides. Neither miss depends on a nesting depth, so T-P6-82 does not cover them.

## Goal
A flow with two gaps is judged on both. No gap is extracted because another part of the same flow was looked at first.

## Why
Measured with a scratch project on T-P6-82's branch; every function below is `extracted`, and the code is the same on `main`:
1. **`widerRecordFlow` (`lower/expr.ts`) does not look below a record class.** At a class target it compares the key sets and returns.

   ```ts
   export class Pt { readonly x: number = 0; readonly y: number = 0 }
   export class Outer { readonly p: Pt; constructor(p: Pt) { this.p = p } }
   export function classField(o: { readonly p: W }): Outer { return o } // W has x, y, z
   ```

   The same field of an interface `{ readonly p: Pt }` is refused `TSL-E214`.
2. **`missingOnWidening` (`ownership/exact.ts`) returns its first gap only, and a gap at the value itself is excused by shallow exactness.** A gap further below, which needs deep exactness, is then never judged.

   ```ts
   interface S { a: number }  interface D { a: number; n?: string }
   interface HS { inner: S }  interface HD { note?: string; inner: D }
   function sibling(p: S): HD { const s: HS = { inner: p }; return s } // p may hold `n`
   ```

   With `inner` declared before `note` in `HD` the same flow is refused. The recursive form: `Bare { next: Bare | undefined }` into `Extra { extra?: string; next: Extra | undefined }`.

## Read first
- T-P6-82's handoff (the `position` part of the pair key); T-P6-67 and T-P6-70 (a flow with `path === ""` is deferred to the callee's TSIR); `lambdaReturnsExact`, the second reader of `nested`

## Instructions
1. Record each miss red first.
2. At a class target with no key dropped, relate the class's fields as a plain record's are. State what happens when the class pair itself drops a key **and** a field below does: the deferral of T-P6-70 reads `path === ""`.
3. Judge both kinds of gap: a flow is excused only when the gap at the value is excused by shallow exactness and every gap below by deep exactness. Keep the path and message of every flow refused today; a newly refused flow names the gap below. `missingOnWidening`'s first path stays what `packages/translate/test/convert.test.ts` compares.
4. `lambdaReturnsExact` reads the same answer.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/flow-relations-below.test.ts` → exit 0: both misses, the recursive form and the lambda-result form refused; a deeply exact value still extracted
- [ ] Hand-applied mutants: each new look below removed, each killed
- [ ] The goldens and corpus `--check` commands and `node scripts/tsl-census.mjs --corpus generality --check` → exit 0, or each changed row is explained
- [ ] `npx vitest run packages/front` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls
- `packages/front/src/lower/expr.ts` is a §8.1 hub: keep the edit inside `widerRecordFlow`.

## Out of scope
- The depth of the walks (T-P6-82).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
