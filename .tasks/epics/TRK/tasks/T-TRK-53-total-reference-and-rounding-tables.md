---
id: T-TRK-53
title: "Every call form's reference evaluation and SMT rounding entry are compile-checked total tables: an unclassified form is a tsc error, not a runtime Undecided"
phase: TRK
lane: translate
status: done
owner: wf145-impl-T-TRK-53
claimed_at: 2026-12-24T17:50Z
size: M
priority: normal
depends_on: [T-P6-107, T-P6-129]
human_gate: null
touches:
  - "packages/translate/src/model-run.ts"
  - "packages/smt/src/encode.ts"
  - "packages/translate/test/model-run-forms.test.ts"
  - "packages/smt/test/encode-rounding.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-03]
findings: [C03.1]
fulfils: []
relates: [T-TRK-EXIT, T-P6-111]
---

# T-TRK-53 — Every call form's reference evaluation and SMT rounding entry are compile-checked total tables: an unclassified form is a tsc error, not a runtime Undecided

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by the orchestrator, from the architecture review of 2026-12-23 and the owner-delegated agent panel (wf_0b6026d1-bd4); T-TRK-EXIT §6(a). It is filed in TRK because BLT's epic exit is `done` (V3). It depends on T-P6-107, which is claimed and holds `model-run.ts` (V10). T-P6-111 (todo, `model-run.ts`) depends on it, by the plan amendment of the same commit. T-TRK-EXIT depends on it. The panel record is `.tasks/reports/AR2-filing-plan.md`.

## Goal
Adding a `FormId` without deciding its reference evaluation, or its SMT rounding entry, fails `tsc`. `model-run.ts` keys its reference rows by `FormId` in a total table, where a form that has no reference evaluation is marked `Undecidable` with a reason. `smt/src/encode.ts` keys `ROUNDING` the same way.

## Why
D-03:163 says the translator and SMT "look the form up in closed, compile-time-exhaustive tables"; D-03:466 makes "removing a `FACADE` entry fails `tsc`" the completeness check. On `main` `3adfc98b2`:
- `packages/translate/src/model-run.ts:1219` is `switch (form)` over a `string`, with `default: throw new Undecided(\`the library call \`${form}\` (no reference row)\`)` at `:1495-1496`. It was added by T-OUT-17 (081f438fd), after D-03. A new form with no case compiles; the run stops undecided at the first constant that calls it. The comment at `:1493-1494` explains why the default is not `undefined`.
- `packages/smt/src/encode.ts:165-171` `ROUNDING` is a partial `ReadonlyMap<FormId, RoundKind>` of four `Math` forms, read at `:1317` with `ROUNDING.get(form)`. A new rounding form compiles and is silently not encoded as one.

Both lags are completeness risks, not soundness ones: `Undecided` becomes a refusal (TSL-E502) and an unencoded form is not modelled. They are still the regrowth of C03.1 that D-03 closed: a per-form decision held outside a compile-checked table.

## Findings addressed
- C03.1: the reference-run and SMT part, closed again.

## Decision
- D-03:163 and :466. A total mapped type in `model-run.ts` meets D-03:163 without changing the `FACADE` shape (D-03 allows several `FormId` tables if each is closed and exhaustive). This task restores D-03 as written.

## Read first
- `packages/translate/src/model-run.ts:1180-1500` (the library-call evaluation: `list`, `callback`, `each`, the `switch`), and its `Undecided` class.
- `packages/smt/src/encode.ts:160-175` and `:1300-1330`.
- `packages/translate/src/facade.ts:165` (`FACADE: { readonly [F in FormId]: FacadeRow }`, the precedent shape).
- T-P6-107's and T-P6-111's task files (both change rows of this run).

## Deliverables
- `packages/translate/src/model-run.ts`: `REFERENCE: { readonly [F in FormId]: ReferenceRow | Undecidable }`. A `ReferenceRow` evaluates the call from the helpers the switch uses today; an `Undecidable` carries the reason text the run reports. The `switch` and its `default` go. Every form that falls to the `default` today is an explicit `Undecidable` row with the same reason text.
- `packages/smt/src/encode.ts`: `ROUNDING: { readonly [F in FormId]: RoundKind | null }` (`null` = not a rounding form), or an equivalent total type that names every `FormId`.
- `packages/translate/test/model-run-forms.test.ts`: every `FormId` has a row (iterate `FORM_IDS`); each `Undecidable` row gives the same `Undecided` message as before; the count of `Undecidable` rows is pinned.
- `packages/smt/test/encode-rounding.test.ts`: the four rounding forms encode as before; every other form is `null`.

## Interface
```ts
// packages/translate/src/model-run.ts
type ReferenceRow = (call: ReferenceCall) => Value | undefined   // the helpers of today's switch, bound per call
interface Undecidable { readonly undecidable: string }            // the reason the run reports
export const REFERENCE: { readonly [F in FormId]: ReferenceRow | Undecidable }
```

## Instructions
1. Wait for T-P6-107 to be `done` and rebase; read its handoff (it changes rows of this run).
2. Record, on `main`, the list of forms that reach the `default` today and the count (the handoff's "before").
3. Move the cases into rows one group at a time (array, string, number, map/set, date); the behaviour does not change. `gen-corpus-lean --check` stays byte-identical after each group.
4. Show once, in the handoff, that deleting one `REFERENCE` entry and one `ROUNDING` entry each fails `pnpm -r exec tsc --noEmit`.

## Tests replaced (deleted / moved)
- **New at the interface:** `model-run-forms.test.ts`, `encode-rounding.test.ts`.
- **Deleted:** none.
- **Kept unchanged (regression guards):** `packages/translate/test/model-run.test.ts`, `mutation-model-run-*.test.ts`, `packages/smt/test/encode.test.ts`.

## Acceptance criteria
- [x] `rg -n 'no reference row' packages/translate/src/model-run.ts` → only inside `Undecidable` reason text, not in a `default:` branch; `rg -n 'switch \(form\)' packages/translate/src/model-run.ts` → no match
- [x] Deleting one `REFERENCE` entry fails `pnpm -r exec tsc --noEmit`; deleting one `ROUNDING` entry fails it too (shown once, handoff)
- [x] The number of `Undecidable` rows equals the number of forms that reached the `default` on `main` before the change (handoff), and `model-run-forms.test.ts` pins it
- [x] `npx vitest run packages/translate/test/model-run-forms.test.ts packages/smt/test/encode-rounding.test.ts packages/translate packages/smt` → exit 0
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0 (byte-identical); the digest's claims part is unchanged (PROTOCOL §8 R3 `jq` compare)
- [x] `pnpm typecheck:packages` → exit 0
- [x] `TSL_CHECK_PROFILE=ci pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1): deferred to the sentinel (§9.2)
- [x] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- The run's `form` is typed `string` today. Narrow it to `FormId` once, at the `libCall` boundary (`form === null` is not a call form), not by casts inside rows.
- `:idx` forms share code with their plain form (`const idx = form.endsWith(":idx")`, `:1218`). Keep one helper and two rows; do not reintroduce string tests on the id.
- The `Date` comment at `:1106` relies on a `Date` call having no reference row. Keep those rows `Undecidable` with the same text.

## Out of scope
- New reference rows (T-P6-111 adds two after this task).
- Moving reference rows next to their Lean term per family: programme 2, T-FORM-03, which deletes this table into the family rows.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T17:57Z · wf145-impl-T-TRK-53 · in-progress → review
- Did:
  - `packages/translate/src/model-run.ts`: exported `REFERENCE: { readonly [F in FormId]: ReferenceRow | Undecidable }`, with `ReferenceCall` (the switch's helpers `list`, `callback`, `each`, `num1`, `nums`, bound per call). The `switch` and its `default` are gone. A `:idx` form and its plain form are two rows of one builder; no string test on the id is left. The `Date` comment now says every `Date` form is `Undecidable`.
  - `packages/smt/src/encode.ts`: `ROUNDING: { readonly [F in FormId]: RoundKind | null }`.
  - New tests: `packages/translate/test/model-run-forms.test.ts` (99), `packages/smt/test/encode-rounding.test.ts` (91).
- Before (instruction 2): 89 `FORM_IDS`, 53 with a case, **36** reaching the `default`: `Array.includes:unknown`; `String.includes`, `trim`, `trimStart`, `trimEnd`, `replace:regexp`, `split:regexp`, `match:regexp`, `search:regexp`, `replaceAll:regexp`, `matchAll:regexp`, `replace:regexp:fn`, `replaceAll:regexp:fn`; `RegExp.literal`, `test`, `exec`; `JSON.parse`; `Object.hasOwn:unknown`, `keys:unknown`, `values:unknown`, `entries:record`, `fromEntries:record`; `Reflect.has:unknown`; `Error.new`; and the 12 `Date.*` forms. After: the same 36 are `Undecidable`, pinned by name, text and count.
- Acceptance (rebased on `ca0c0a0ad`):
  - `rg -n 'no reference row' packages/translate/src/model-run.ts` → one match, the reason text in `noReference`; `rg -n 'switch \(form\)' …` → exit 1, no match
  - Deleting an entry: `pnpm typecheck:packages` exits 0 on the branch, and 1 without `"Math.sign"` (`model-run.ts(1594,14): error TS2741: Property '"Math.sign"' is missing`) and 1 without `"Math.floor"` (`encode.ts(167,7): error TS2741: Property '"Math.floor"' is missing`). `pnpm -r --no-bail exec tsc --noEmit` prints the same two errors, but see deviation 1. The same holds for the `"Date.now"` entry of each table.
  - `pnpm typecheck:packages` → exit 0
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical; `jq '{verdict, steps, summary, register, theorems}'` of the committed digest, `main` against the branch → identical (the file is not in the diff)
  - `node --experimental-strip-types scripts/gen-loop-examples.mjs --check` → exit 0; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean` → exit 0
  - `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0; `node scripts/check-plan.mjs --touches-diff T-TRK-53` → exit 0, 5 paths
  - `npx vitest run` of the 2 new files, the 14 translate and 6 smt files that exercise the two tables, `tests/builtin-facts-guard` and `tests/vitest-projects` → exit 0, 24 files, 932 passed. The regression guards are unchanged.
  - The whole `packages/translate` and `packages/smt` suites: not run here, the reviewer's pre-merge gate (§9.2); that box is unticked.
  - `TSL_CHECK_PROFILE=ci pnpm check`: deferred to the sentinel (§9.2).
- Tree: 79799ec5e655ec236a5e71d67a860808d361b0bd (commit 19e27a4b2, before this entry); base ca0c0a0ad
- Baseline-only: no full check run (§9.2)
- Probes:
  - Differential run, `main`'s module against the branch's: every form and one unknown id, over 36 receivers and up to two arguments, 456 840 calls (46 729 complete, 15 154 fail, 394 489 undecided, 468 throw on ill-formed `Math.pow` calls in both): 0 differences in verdict, depth or value. Throwaway script, not committed.
  - Mutations, 37 applied, 37 killed. By `tsc`: 4 deleted entries. By `model-run-forms.test.ts`: refusal of an `Undecidable` row → `undefined`; a reason naming another form; `JSON.parse` → a row answering `undefined`; `includes` ↔ `indexOf` equality (2); `max` → `min`; `sort`/`toSorted` names (2); a plain array form that passes the index (6, survivors of the first round, killed by the row added for them). By `mutation-model-run-library.test.ts` or `model-run.test.ts`: no `?? noReference`; `Array.isArray` answers; `concat` drops its receiver; `nest` notes nothing; guards of `list`, `callback`, `nums`, `num1`; a `:idx` form that loses its index (6). By `encode-rounding.test.ts`: `floor` → `ceil`; `round` → `null`; `abs` → `trunc`; no `?? null`; guard inverted.
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations:
  1. `pnpm -r exec tsc --noEmit` already exits 1 without any deletion (1664 errors in the packages' own configs, for example `node:fs` types in `packages/tsir/test`), so its exit code shows nothing. The evidence is the gate the repository uses, `pnpm typecheck:packages` (0 → 1), and the named error in both.
  2. `REFERENCE[form] ?? noReference(form)` and `ROUNDING[form] ?? null` keep an answer for an id outside `FormId`. `tsc` proves the tables total, so they cannot hide a missing entry; the kept guards `mutation-model-run-library.test.ts` and `es-global-functions.test.ts` call such an id and expect the old message.
  3. `Array.isArray` had its own case on `main` that stops the run with its own reason. It stays a row that throws, so that the 36 `Undecidable` rows are exactly the forms of the old `default` (acceptance 3).
  4. The five groups of instruction 3 were moved in one commit; the byte-identity check and the differential run above cover the result.
- Open: none
- Next: T-P6-111 replaces a `noReference(…)` entry by its row and deletes the form from `UNDECIDABLE` (and lowers the count) in `model-run-forms.test.ts`.

### 2026-12-24T18:13Z · wf145-rev-T-TRK-53 · review → done
- Verdict: approved, merged under §9.2 (merge first, check after).
- Diff: inside Deliverables and `touches`; tracker diff empty; `check-plan --touches-diff T-TRK-53` → exit 0, 5 paths. No string test on the id is left, and `form` has its `FormId` type from the TSIR node, with no cast.
- Acceptance, re-run by the reviewer (rebased on `1bc741c7c`; the later rebase on `cf994c595` only adds plan files):
  - `rg` `no reference row` → one match, in `noReference`; `rg` `switch \(form\)` → exit 1
  - Without `"Set.has"` in `REFERENCE` and `"Error.new"` in `ROUNDING`: `pnpm typecheck:packages` 0 → 1, one TS2741 for each table; `pnpm -r --no-bail exec tsc --noEmit` prints both too
  - The forms without a `case` in `main`'s switch, read from its source: 36 of 89, equal to the `Undecidable` rows, in the same order
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/translate` → exit 0, 233 files, 3626 passed (record f85030c24fc80908); the same for `packages/smt` → exit 0, 20 files, 362 passed (record 21402786ec16bb2e)
  - `gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical; `gen-loop-examples.mjs --check` → exit 0; the digest is byte-identical to `main`'s (R4: nothing to regenerate)
  - check-steps 53, 67, 74, 83, 84, 85 and 86 → exit 0; `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs` → exit 0
  - The 8 cross-cutting files named by the wave prompt → exit 0, 312 passed
  - `TSL_CHECK_PROFILE=ci pnpm check`: deferred to the sentinel (§9.2)
- Probes:
  - Own differential run, `main` against the branch through the test harness, 1 708 290 calls (89 forms and one unknown id, 25 values and none for the receiver, up to two arguments): 0 differences.
  - 35 own mutants of the rows, the refusal and the `ROUNDING` use: 33 killed; 2 survived, both in behaviour that `main` had without a test. Rows added by the reviewer to `model-run-forms.test.ts` kill them: "`Map.get` charges ELEMENT_COST per entry it compares" (the depth note removed) and "`String.split` with a limit of 0 is empty, also without a separator" (the limit guard removed). 2 deleted entries killed by `tsc`.
- Deviations: 1, 3, 4 and 5 accepted. 2 accepted, with a limit its text does not state: `REFERENCE[form] ?? …` and `ROUNDING[form] ?? null` also find the names of `Object.prototype`, so the id `constructor` completes with `undefined`, where `main` was undecided. No program reaches it: the schema refuses an id outside `FormId`, and the emitter's `FACADE[form]` throws on one. Not a finding; T-FORM-03 deletes this table.
- Baseline-only: no full check run (§9.2)
- Regenerated artifacts: unchanged
- Flakes: none
- Open: none
