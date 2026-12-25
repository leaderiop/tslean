---
id: T-P6-210
title: "`xs?.[0]` on `unknown[] | undefined` is refused TSL-E101 where `xs[0]` on `unknown[]` is accepted"
phase: P6
lane: front
status: review
owner: wf176-impl-T-P6-210
claimed_at: 2026-12-25T12:26:55Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/unknown-uses.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/translate/src/expr.ts"
  - "packages/front/test/unknown-passthrough-params.test.ts"
  - "packages/front/test/fixtures/unknown-passthrough-params/refused.ts"
  - "packages/front/test/optional-list-of-unknown.test.ts"
  - "packages/front/test/fixtures/optional-list-of-unknown/**"
  - "packages/translate/test/optional-list-of-unknown.test.ts"
  - "packages/translate/test/optional-element-both-nils.test.ts"
  - ".reports/tsl/census/qadi.json"
  - "packages/translate/test/fixtures/optional-list-of-unknown/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-210 — an element of an optional list of `unknown` values

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf175-impl-T-P6-207: found by the probe of that task. Loud: a located refusal.

## Goal
`xs?.[i]` on a list of `unknown` values that may be `undefined`, `null` or both is read as `xs[i]` is on the list.

## Why
```ts
function show(v: unknown): string { return typeof v === "string" ? v : typeof v }
function first(xs: unknown[] | undefined): string { return show(xs?.[0]) }
```
is refused: "an `unknown` value used as the object of an element read". The `index` case of the walk admits a receiver that is itself an array or a tuple, and not an option of one. The translator already emits the read: the absent receiver is the carrier's own `undefined` (T-P6-207 tests it on a hand-built TSIR, at both nils).

## Read first
- `packages/front/src/lower/unknown-uses.ts`: the `index` and `field` cases, `admittedShape`, `passthroughRecords`
- `packages/translate/src/expr.ts`: `emitIndex`, `chainOption`; `packages/translate/src/types.ts`: `readsCarrierElement`

## Instructions
1. Record the refusal red for `unknown[]` with `undefined`, with `null` and with both, and for `Record<string, unknown>` under `?.[k]`.
2. Admit the receiver through one rule that looks through its nils, for each chained form that is accepted with no nil (`?.length` too). Keep every other refusal.

## Acceptance criteria
- [x] `npx vitest run packages/front/test/optional-list-of-unknown.test.ts packages/translate/test/optional-list-of-unknown.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows for each nil, an empty list, an element `null` and an element `undefined`
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The `?.` forms on a receiver with both nils (T-P6-207).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T16:30Z · wf176-impl-T-P6-210 · in-progress → review
- Did: a read of a value that holds `unknown` values and may be absent is judged as the same read of the value itself.
  - `unknown-uses.ts`: one rule, `presentType`, looks through the nils. The element, the length, the tuple member and the record field all ask it.
  - `translate/src/expr.ts`: an `unknown` field read through a chain (`e?.v`) is the carrier, and an absent receiver is the carrier's `undefined`, as `emitIndex` does for an element. Without it, `show(e?.v)` was an `Option` where Lean expects `Unknown`.
  - `front/src/lower/expr.ts`: an `unknown` field is typed by its own rule under `?.` too, so a second read after a test (`e?.v !== undefined ? show(e?.v) : …`) is accepted as with `.`.
- Forms probed: 39 forms, each with no nil, `undefined`, `null` and both (probe not committed). Every form accepted with no nil is now accepted at each nil, except `t?.[1]` of a tuple: the front admits it and the translator refuses it, located (`TSL-E500`), as for any tuple.
- `Record<string, unknown>` under `?.[k]` (instruction 1) stays refused: `d[k]` is refused with no nil too. Pinned at no nil and at each nil; filed as T-P6-213.
- T-P0-46 pinned the refusal of `e?.id` and `e?.payload` as "deliberately conservative", to be admitted with Node-vs-Lean rows. Those rows are here; its two pins now hold what does stay refused (`c?.params`, `bag?.["k"]`).
- Red first: the final tests of the first commit on the unfixed sources → exit 1, 10 failed.
- Acceptance:
  - `npx vitest run packages/front/test/optional-list-of-unknown.test.ts packages/translate/test/optional-list-of-unknown.test.ts` → exit 0, 27 passed. Each function is run at every nil its parameter admits, and lists at an empty list, an element `null` and an element `undefined`
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 53 goldens byte-identical
  - mutants: 21 of 21 killed, below
  - `pnpm check` → deferred to the sentinel (§9.2), box not ticked
- Mutants (six survived the first run; the missing rows were added, then all 21 ran again on the final tree):
  - `presentType` without the option, for one nil only, with the payload's or the outer alias not followed → the table of nils, the alias test
  - `.length` of any payload, any name on a list, no length arm, no record arm, no shape check → `lengthOfPair`, the alias test, the table, `setList`
  - the element: no list, no tuple, no shape check, any receiver → the table, `setElement`, `keyPlain`
  - the front's field rule: option not looked through, skipped under `?.` (two places) → the Node-vs-Lean rows, the type test
  - the emission: no carrier arm, the arm for every field, absent as `null`, bindings dropped, kind not extracted → the Node-vs-Lean rows
- Affected tests: 105 files (`mutation-expr-s*`, chains, optionals, unknowns, constants, schemas, panics, every guard), `--maxWorkers=4` → exit 0, 2203 passed. The package suites were not run (§9.2 rule 1).
- Cheap gates: `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs --touches-diff T-P6-210`, `gen-corpus-lean.mjs --check`, `gen-loop-examples.mjs --check`, `drt-mutation.mjs --check-fresh` → exit 0; steps 71 (both), 72, 73, 74, 88 → exit 0; the ten static steps → exit 3 (its pass); the corpus digest (`verify.test.ts -t "exits 0, writes a schema-valid report"`) → passed.
- Census: `.reports/tsl/census/qadi.json` regenerated, one declaration: `Matcher.ts#referencesRef` (`refOf(node)?._tag`) was refused `TSL-E101` and is now refused at its next cause, `TSL-E217`. Still 96 of 986 extracted.
- Regenerated artifacts (§8): unchanged.
- hub `packages/front/src/lower/expr.ts`: clean with T-P6-214 (`c3a0ae9c0`). hub `packages/translate/src/expr.ts`: clean with T-P6-223 (`6b280649a`). Both conflict in `fixtures/README.md` only (append-only: keep both rows).
- Baseline-only: yes. Flakes: none.
- Deviations:
  1. `touches` grew by the two hubs, the T-P0-46 test and its fixture, the title of a T-P6-207 test, and the census file, each amended on `main` before the edit was committed. The sources were edited only after their amendment; the census was generated once before it, to see the change, and restored. Estimate miss: a second package (`translate/src`).
  2. The work waited about three hours for T-P6-154, which held the census file.
  3. The wave prompt spoke of a reviewer's change request; there was none, this is the first implementation.
- Open: filed T-P6-213 (`d[k]` of a `Record<string, unknown>`), T-P6-214 (`e["v"]` after a test), T-P6-215 (`v[0]` after `Array.isArray(v)`), T-P6-216 (tuples under `?.`, and the length of a tuple that holds `unknown`), T-P6-217 (`return xs[0]` as `unknown` with `noUncheckedIndexedAccess` off). All loud, all refused with no nil too, except the tuple member. `xs ?? []` and `xs!` over `unknown` values stay refused, as `TSL-E101` states.
