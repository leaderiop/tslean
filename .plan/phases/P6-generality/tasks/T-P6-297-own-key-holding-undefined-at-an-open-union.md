---
id: T-P6-297
title: "An own key that holds `undefined` or `null` is lost where a record flows into a union of records with no tag, so the `in` test gives another answer than Node"
phase: P6
lane: front
status: claimed
owner: wf197-impl-T-P6-297
claimed_at: 2026-12-26T10:55Z
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/translate/test/fixtures/unsound-programs/expected-failures.json"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/test/nil-key-at-open-union.test.ts"
  - "packages/front/test/fixtures/nil-key-at-open-union/**"
  - "packages/translate/test/nil-key-at-open-union.test.ts"
  - "packages/translate/test/fixtures/nil-key-at-open-union/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/007-ownership-tier1.md"
  - "spec/README.md"
  - "fixtures/README.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-410
---

# T-P6-297 — own key holding undefined at an open union

> **Filed 2026-12-26 by the orchestrator**, from the coverage inventory the owner asked for (measured at 71744b2c2; the samples are in `~/.local/state/tslean-drafts/`).

## Goal
The presence of a key in a value of an open union is the presence it has in JavaScript.

## Why
```ts
type U = { readonly a: number } | { readonly b: string }
export function hasB(): boolean { const w = { a: 0, b: undefined }; const u: U = w; return "b" in u }   // Node: true, Lean: false
export function len(x: U): number { if ("b" in x) return x.b.length; return x.a }                      // len(w): Node throws TypeError, Lean returns 0
```

It type-checks under every strict flag and has no cast. The emitted term is `{ a := some x.a, b := none }` and the test is `!(u.b).isNone`. The declaration records `a:realm.6`, which EL-COMP-007 §6 (*The presence test*) justifies by "Verified code makes none: a flow into the union is refused unless exact". That is false here: the program builds the value itself. `ownership/exact.ts#nonRecordFlow` accepts a nil source at an optional slot without asking whether the target is an open record (inference of the inventory, check it). By reading, the same term is emitted for `b: null`, inside an array, for a `string | undefined` field that holds `undefined`, behind a cast, and with the two optional flags off. A field of another type (`b: 5`) is refused.

## Read first
- `packages/front/src/ownership/exact.ts#nonRecordFlow`, `packages/translate/src/convert.ts#rebuildRecord`, and the lowering of `in` in `packages/front/src/lower/expr.ts`
- T-P6-178, which added the presence test
- `/home/yopu/Project/Perso/tslean/research_notes/TypeScript full coverage for TSLean/issues/4-types.md` §1

## Instructions
1. Red first, against Node: the two functions above with `w` as a local and as a parameter, `b: null`, a `string | undefined` field, an array element, a cast, a field of a field, a function result, and the two optional flags off.
2. Either the flow is refused at its place, or the model keeps the key. Choose the one that states the truth with the least loss, and say why.
3. T-P6-277 (the DRT gate gives an explicit `undefined`) and T-P6-279 (a member no alias declares) touch the same union: read both first.
4. Correct the sentence of EL-COMP-007 §6 that calls this impossible.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/nil-key-at-open-union.test.ts packages/translate/test/nil-key-at-open-union.test.ts` → exit 0, red before the fix
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- Records with a tag.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T16:43Z · orchestrator · blocked → claimed
- `expected-failures.json` is a shared list now (PROTOCOL §8, append-only files): each fix removes its own key. `depends_on` −= T-P6-293, `touches` += the list. Next: delete the key `T-P6-297`, rebase, hand off for review.
