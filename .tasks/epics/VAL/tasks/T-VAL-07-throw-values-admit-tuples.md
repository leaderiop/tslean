---
id: T-VAL-07
title: "throw-values: tuple throws are encoded and compared with Node, not refused (update the T-VAL-05 fixture and test after T-CHK-06)"
phase: VAL
lane: translate
status: done
owner: impl-T-VAL-07
claimed_at: 2026-10-11T05:48:14Z
size: S
priority: normal
depends_on: [T-VAL-05, T-CHK-06, T-PIPE-07]
human_gate: null
touches:
  - "packages/translate/test/throw-values.test.ts"
  - "packages/translate/test/fixtures/throw-values/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-04]
findings: [C04.8]
fulfils: []
relates: [T-VAL-05, T-CHK-06]
---

# T-VAL-07 — throw-values admits tuple throws

> **Filed 2026-10-05 under PROTOCOL §6.5** (`[claude-filer21]`), from the T-CHK-06 round-1 implementer.

## Goal
The T-VAL-05 throw-values fixture and test still say tuples are refused until T-CHK-06. Once T-CHK-06 merges, a thrown tuple (`throw [1, "a"]`, a tuple-typed thrown value in a typed catch) is encoded through its form and compared with Node's capture exactly like records and unions; the stale "refused until T-CHK-06" row, comment and expectation are replaced.

## Why
After T-CHK-06 tuples are admitted types, so the refusal expectation is either a failing test or a pin of a now-false statement. The conformance of the throw encoding with `codec.inhabits` for tuples is otherwise unevidenced.

## Findings addressed
- C04.8: closed.

## Decision
- D-04 (the codec alone decides encodability; thrown values are `(<form enc> v)` for every type with a form).

## Deliverables
- `throw-values.test.ts` and its fixture: replace the tuple-refusal case with real-Lean vs Node rows for a 2-tuple, an optional-element tuple, a nested tuple in a record, and a tuple inside a union thrown value. If T-CHK-06 left some tuple shape refused for throws, the row asserts the refusal code instead and the handoff says why.
- Remove every stale mention (`rg -n "until T-CHK-06|T-CHK-06" packages/translate/test`).

## Acceptance criteria
- [x] `pnpm vitest run packages/translate/test/throw-values.test.ts` passes with the new rows (spawning project; no new SPAWNING_TESTS entry needed if the file is already listed).
- [x] Mutation: break the tuple encoder form and a new row fails by name.
- [x] `rg -n "until T-CHK-06" packages/ fixtures/` → no match.
- [x] `node scripts/check-plan.mjs` exits 0.

## Out of scope
- Translator source changes (a needed one is a §6.3 amendment with V8 edges).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-11T08:20Z · impl-T-VAL-07 · in-progress → review
- Did: the stale tuple rows of the T-VAL-05 throw-values fixture and test are replaced by front-end rows. `input.ts` gains `pairThrower` (2-tuple), `nestedPairThrower` (tuple in a tuple), `unionTupleThrower` (union inside a tuple, both variants), `recordTupleThrower` (tuple field of a record, in a list), `listOfTuplesThrower`, `singleThrower` (1-tuple), `catchPair` (a catch-all caller of a tuple throw). Each is run through the real front end (`extractTypeValid`), translated, and compared in the real Lean compiler with a fresh Node run (`#guard` on the thrown `TslValue` JSON against the DRT's `encodeUntyped` capture): rows 18 thrown + the returning rows. The hand-built-TSIR tuple test (`a tuple thrown under the opaque carrier ...`) is deleted (replaced, not layered): the front end admits tuples now. A new `refused.ts` holds the shapes the front end still refuses, asserted by code and never reaching the encoding: `[number, string?]` is `TSL-E115` (an optional member; T-CHK-06) and the empty tuple `[]` is `TSL-E241` (the checker panics on the `[]` node, contained by T-CHK-20, finding C09.19). So the task's "optional-element tuple" row is the refusal row (T-CHK-06 refuses it), and the empty tuple is refused for the known C09.19 reason, not a new gap. The stale "refused until T-CHK-06" comment in `input.ts` and the stale "front end refuses ... tuples" wording in the test title are fixed. `touches` unchanged (`refused.ts` is under `fixtures/throw-values/**`; `tsconfig.json` lists it). No translator source change; no spec change, so no CCR; no regenerated artifact moved (D-11 not triggered).
- Acceptance:
  - `pnpm vitest run packages/translate/test/throw-values.test.ts` → exit 0, 5 passed (about 28 s, real Lean)
  - Mutation (12, all killed; run by scratchpad/mut-T-VAL-07.py): `leanTupleEncoder` loop bound; tuple encoder reversing its elements; `ValueForm` builder `unshift` (tuple order); tuple form built as a list form; throw of a tuple skipping the encoder (`stmt.ts#thrownValue`); tuple elements encoded in typed instead of structural mode; encTupLast of the wrong element; front `mapTuple` admitting an optional member (refusal row fails); test controls: Node capture replaced by `[]` for arrays, thrown-row count changed, a tuple row removed. Each fails by the named case (the DRT-vs-Lean `#guard` test, or the refusal test for the front mutation). Survivors: none.
  - `rg -n "until T-CHK-06" packages/ fixtures/` → no match (exit 1); the one remaining `T-CHK-06` mention in `input.ts` is the accurate "admits fixed tuples with T-CHK-06".
  - `node scripts/check-plan.mjs` → exit 0 (only the by-design stale-tracker warning on a branch)
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; five `scripts/gen-*.mjs --check` → exit 0 each (nothing regenerated)
  - one full `pnpm check` on the branch → exit 0, "all steps passed"; exactly 3 KNOWN-FAILURE evaluate-decision lines, ratchet `10118 tests, 0 unexpected failure(s), 3 known failure(s)`; no load-only timeout occurred. It ran with load average about 12 to 20 while other agents' checks were also running (a wait for an empty `run-check` list did not clear in 50 minutes).
- Evidence: no `.reports/` file; the mutation log is in the implementer's worktree `.tmp/mut.log`.
- Open: none. Gaps: none new. The empty tuple `[]` stays refused with `TSL-E241` (C09.19, T-CHK-20); a row admitting it needs that checker defect fixed first.

### 2026-10-11T09:30Z · rev-T-VAL-07 · review → done
- Verdict: approved, with one in-task addition. The task allows the refusal rows ("If T-CHK-06 left some tuple shape refused for throws, the row asserts the refusal code instead and the handoff says why"): `[number, string?]` is TSL-E115 (T-CHK-06 admits fixed tuples only) and `[]` is TSL-E241 (checker panic C09.19, contained by T-CHK-20); the handoff says why. No new gap.
- Defect fixed in-task: no committed row had an option member inside a thrown tuple (mutation `encOption none -> ""` survived the implementer's rows). Added `optionTupleThrower` (`[number, string | undefined]`, absent and present) to the fixture, three rows, thrown count 18 -> 20, and it joins the front-end admission list.
- Own Node-vs-real-Lean probes (scratch, not committed; all agree, `#guard` on the thrown `TslValue` JSON against the DRT's `encodeUntyped`): readonly tuple and alias `Pair` in a tuple, tuple of option-union, tuple of record holding a tuple, tuple of lists, 4-tuple with negative number / escaped string / bool, tuple built from locals and a nested tuple, a tuple caught by a typed catch, and two modules (a tuple type, constructor and thrower in `a.ts`; `b.ts` imports them, throws `[Pair, Wrap]`, catches the other module's tuple throw). Observed and out of scope: `null` as a tuple member is refused cleanly (TSL-E509, "`null` is not a tsl-value/0 value"); a rethrown catch binding is TSL-E101 and `[number,string] | string` is TSL-E117 (front refusals); a fractional literal (`1.5`) compares unequal everywhere (`JsNum.frac` is abstract by design, the same in a non-tuple list), not a tuple matter.
- Mutations (15, beyond the implementer's 12, each applied alone, `throw-values.test.ts` run): Oracle `encTupCons` rotated, `encTupLast` empty, `encTupCons` drops the rest, `encList` reversed, `encTuple` takes 1, `encBool` negated, `encTagged` drops the tag, `encOption none` as a string (survived until the new row, then killed); `codec.ts` tuple chain skips the first element, record encoder fields reversed, structural mode off for unions; `stmt.ts` tuple thrown unencoded, thrown in typed mode; front `mapTuple` unshift order, front refusing 1-tuples (also the control: the rows fail without the T-CHK-06 admission). Survivors: none after the added row.
- Rebased on `29319c9d`; no regenerated artifact touched (five `gen-*.mjs --check` below).
