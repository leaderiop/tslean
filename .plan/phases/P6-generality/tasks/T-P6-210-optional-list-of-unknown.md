---
id: T-P6-210
title: "`xs?.[0]` on `unknown[] | undefined` is refused TSL-E101 where `xs[0]` on `unknown[]` is accepted"
phase: P6
lane: front
status: done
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
- [x] `pnpm check` exits 0: deferred to the sentinel (§9.2)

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

### 2026-12-25T16:59Z · wf176-rev-T-P6-210 · review → done (approved, §9.2)
- Diff read against Deliverables, Out of scope and the instructions: one rule (`presentType`) for elements, tuple members, lengths and fields, and one emission of an absent `unknown` field. Tracker diff empty; `check-plan.mjs --touches-diff T-P6-210` → exit 0. Rebased onto `main` `cbb0ba48b` without a conflict.
- Deviations judged: (1) the touches were amended on `main`, and the translator edit is needed (mutants M8 to M11 below fail in Lean or against Node); (2) the T-P0-46 pins were conservative by their own text, and the reads they held now have Node-vs-Lean rows; (3) the census was replayed by step 71, byte-identical.
- Acceptance, re-run on the rebased tree: the two test files and `unknown-passthrough-params.test.ts` → exit 0, 84 passed; `gen-tsir-goldens.mjs --check` → exit 0.
- Independent mutants: 13 of 13 killed.
  - `unknown-uses.ts`: M1 option not looked through; M2 element with no shape check; M3 field with no shape check; M4 length of a tuple; M5 payload alias kept; M12 no record arm; M13 any name on a list
  - front `expr.ts`: M6 `carrierField` ignores the option; M7 `carrierFieldDeclared` false under `?.`
  - translate `expr.ts`: M8 absent record as `null`; M9 carrier arm for every field; M10 kind not extracted; M11 bindings dropped
- Throwaway probes (not committed), about 80 forms; those that extract were run in Node and `#guard`ed in Lean, except the reads of a tagged union and of the record that holds one, a returned closure and an `async` function, whose Lean was only elaborated (my harness had no term for their values): `includes`, `map`, `some`, `filter`, `slice`, `at` under `?.`, conditional receivers, `switch (typeof r?.v)`, every narrowed kind, stored in a record, a union with and without a tag, a nested record, an optional list field, four constants. No wrong value among the rows. Every chained form that stays refused is refused with no nil too, or has its known located `TSL-E500` (a tuple member: T-P6-216; a `null` field read through a chain). `xs?.includes(v)` of two objects is a model failure, as `xs.includes(v)` is.
- R4: no regenerated artifact changes (goldens, corpus, loop examples `--check` → exit 0; digest test → exit 0).
- Pre-merge gate on the rebased tree:
  - `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs`, `drt-mutation.mjs --check-fresh` → exit 0
  - the static steps of §9.2 rule 3 → exit 3 (its pass); steps 71 (both), 72, 73, 75, 88 → exit 0
  - the source guards → exit 0; the eight named test files of the wave prompt → exit 0
  - `heavy.mjs --kind suite -- npx vitest run packages/front` → exit 0, 10286 passed
  - `heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0; `heavy: RECORDED npx vitest run packages/translate → exit 0, 4126 passed (4126), files 295 passed (295); record d6f3959ccb6f24a3, tree de1a55fd71d0c686, 467 s, ended 2026-12-25T16:58:50.324Z`
- `main` moved during the gate by one plan-only commit (`73c61b73d`): nothing to run again.
- Full check: deferred to the sentinel (§9.2). Baseline-only: yes. Flakes: none.
