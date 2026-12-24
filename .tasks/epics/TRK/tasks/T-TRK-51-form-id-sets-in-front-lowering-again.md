---
id: T-TRK-51
title: "The FormId sets and the form-id branch that grew back in front lowering become catalogue form facts, and a guard test keeps it so"
phase: TRK
lane: front
status: done
owner: wf143-impl-T-TRK-51
claimed_at: 2026-12-24T16:18Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/src/builtins/es/date-regexp.ts"
  - "packages/tsir/test/forms-site-facts.test.ts"
  - "tests/builtin-facts-guard.test.ts"
hub_exclusive:
  - "packages/tsir/src/builtins/forms.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-03]
findings: [C03.1]
fulfils: []
relates: [T-TRK-EXIT]
---

# T-TRK-51 — The FormId sets and the form-id branch that grew back in front lowering become catalogue form facts, and a guard test keeps it so

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by the orchestrator, from the architecture review of 2026-12-23 and the owner-delegated agent panel (wf_0b6026d1-bd4); T-TRK-EXIT §6(a). It is filed in TRK because BLT's epic exit is `done` and a `done` task cannot depend on an open one (V3), as T-TRK-47..49 were. T-TRK-EXIT depends on it. The panel record is `.tasks/reports/AR2-filing-plan.md`.

## Goal
Front lowering keeps no set of `FormId`s and no `form.id ===` branch of its own. What each such set or branch says about a form is a fact on the catalogue form row, read through the row, and a guard test fails if a new one appears.

## Why
D-03 chose one catalogue (D-03:167-169: "The translator's only library knowledge is a Lean facade table keyed by `FormId`"; D-03:163: consumers look the form up in "closed, compile-time-exhaustive tables"), and C03.1 (FINDINGS.md:119) was closed when the facts left the lowering and ownership tables. On `main` `3adfc98b2`, `packages/front/src/lower/expr.ts` holds these again:

| Site | What it is | Added by |
|---|---|---|
| `lower/expr.ts:1773` `REGEXP_ARGUMENT_FORMS` | 5 `String.*:regexp` forms whose regular-expression operand lands at the lib's `Symbol.*` protocol type | T-P6-07 (a314e674c) |
| `lower/expr.ts:1795` `RECORD_OBJECT_FORMS` | `Object.entries:record`, `Object.fromEntries:record`: the operand lands at the lib's index-signature type | T-P6-46 (c61340647) |
| `lower/expr.ts:1798` `UNKNOWN_OBJECT_FORMS` | `Object.hasOwn:unknown`, `Object.keys:unknown`, `Object.values:unknown`: an own-key read of an `unknown` value | T-P0-45 (c1236dc9e) |
| `lower/expr.ts:1879` `DATE_HOST_STATICS` | the `Date` statics `now` and `parse`, which read host state (TSL-E214) | T-P6-32 (b5eff7dd6) |
| `lower/expr.ts:2120` `selected.form.id === "Array.isArray"` | the one form lowered to a `typeTest`, not a `libCall` | T-BLT-03 (12fc3fbe7); the BLT exit did not measure it |

The three `*_FORMS` sets are read at `lower/expr.ts:2139-2143` to choose the flow site of the opaque call, and `DATE_HOST_STATICS` at `:2151`. Each new form of these kinds edits the front hub as well as the catalogue: that is the cost D-03 removed. No wrong output is known. They came back because the greps that closed C03.1 are not part of `pnpm check` (draft FINAL §6(b)2, T-TRK-EXIT handoff of 2026-12-22).

## Findings addressed
- C03.1 (facts about built-ins spread over tables in lowering, ownership and the translator): the front-lowering part, closed again. T-TRK-52 closes the ownership and lowering-helper part, T-TRK-53 and T-TRK-54 the translator part.

## Decision
- D-03 §1 and Option A′ (D-03:155-165, 167-180): facts live on the catalogue row in `@ts-lean/tsir`; no Lean name enters tsir (Option B stays rejected, D-03:134-140). This task restores D-03 as written; it needs no superseding decision.

## Read first
- `packages/tsir/src/builtins/forms.ts:163-169` (`CallForm`), `selectForm`, the rows of the forms above; `packages/tsir/src/builtins/es/object.ts`, `es/string.ts`, `es/date-regexp.ts` (the member rows).
- `packages/front/src/lower/expr.ts:1765-1800`, `:1875-1885`, `:2095-2160` (`lowerCall`).
- `.tasks/reports/BLT-exit.md` (the closure of C03.1), `tests/declaration-lens-guard.test.ts` and `tests/id-grammar-guard.test.ts` (the guard style of T-TRK-47 and T-TRK-48).

## Deliverables
- `packages/tsir/src/builtins/forms.ts`: `CallForm` gains one optional field for the flow site of an opaque call (for example `site?: "unknown-own-keys" | "record-object" | "regexp-protocol"`) and one for a form lowered to a type test (`typeTest?: "isArray"`). The rows of the 10 forms above set them. The field names are the implementer's; they carry no Lean name.
- `DATE_HOST_STATICS` becomes a fact of the `Date.now` and `Date.parse` member rows (in `es/date-regexp.ts`, or on their forms in `forms.ts` if they have forms), for example `hostState: true`.
- `packages/front/src/lower/expr.ts`: the four sets are deleted; `lowerCall` reads the facts from `selected.form` and from the member row. The `Array.isArray` branch reads `selected.form.typeTest`.
- `packages/tsir/test/forms-site-facts.test.ts`: the facts of the 10 forms and the 2 statics, one assertion each, at the catalogue interface.
- `tests/builtin-facts-guard.test.ts`: under `packages/*/src` outside `packages/tsir/src/builtins/`, no `ReadonlySet<FormId>` / `new Set<FormId>` literal and no `form.id ===` or `form.id !==`; each pattern is shown red on a planted line. Three sets of the same kind sit in T-TRK-52's files (`lower/unknown-uses.ts:54` `INSPECTING_FORMS`, T-P0-45; `lower/unknown-uses.ts:72` `PASSTHROUGH_FORMS`, T-P6-74; `ownership/realm.ts:112` `LOCAL_TIME_FORMS`, typed `ReadonlySet<string>`, T-P6-54). The guard lists the two `unknown-uses.ts` sets as named pending exemptions ("T-TRK-52"), which T-TRK-52 deletes. T-TRK-52 extends this file.

## Interface
```ts
// packages/tsir/src/builtins/forms.ts (names illustrative; one optional field per fact)
export interface CallForm {
  readonly id: FormId
  // … existing fields unchanged …
  /** Where the operand of an opaque call lands when no declared record is its target (front flow sites). Absent: the call node. */
  readonly site?: "unknown-own-keys" | "record-object" | "regexp-protocol"
  /** The form is lowered to a TSIR type test, not a `libCall`. Absent: a `libCall`. */
  readonly typeTest?: "isArray"
}
```

## Instructions
1. Write `forms-site-facts.test.ts` first against the new fields (red), then add the fields and set them on the rows.
2. Change `lowerCall` one set at a time; after each, `gen-tsir-goldens --check` is byte-identical.
3. Write the guard test and show each pattern red on a planted line (record it in the handoff).
4. Hold `forms.ts` exclusively (the `CallForm` shape changes); `lower/expr.ts` is held shared: local edits only (PROTOCOL §8.1 rule 2), no rename or signature change of an exported symbol of the hub.

## Tests replaced (deleted / moved)
- **New at the interface:** `packages/tsir/test/forms-site-facts.test.ts`; `tests/builtin-facts-guard.test.ts`.
- **Deleted:** none.
- **Kept unchanged (regression guards):** `packages/tsir/test/builtins-forms.test.ts`, `builtins-catalogue.test.ts`, the front unknown-value, regex, `Object.entries` and `Date` suites, `tests/check-builtin-ids.test.ts`.

## Acceptance criteria
- [x] `rg -n 'REGEXP_ARGUMENT_FORMS|RECORD_OBJECT_FORMS|UNKNOWN_OBJECT_FORMS|DATE_HOST_STATICS' packages/*/src` → no match
- [x] `rg -n 'form\.id (===|!==)' packages/*/src -g '!packages/tsir/src/builtins/**'` → no match
- [x] `npx vitest run tests/builtin-facts-guard.test.ts packages/tsir/test/forms-site-facts.test.ts packages/tsir packages/front` → exit 0; the guard is shown red on each planted pattern (handoff) — reviewer: exit 1 on one timing test of `packages/front` that fails on `main` too (§9.2 rule 5, handoff), all else green
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0 (byte-identical)
- [x] `pnpm typecheck:packages` → exit 0
- [x] `TSL_CHECK_PROFILE=ci pnpm check` exits 0: deferred to the sentinel (§9.2)
- [x] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- `DATE_HOST_STATICS` holds member names, not `FormId`s: `Date.now` and `Date.parse` may have no form today. Put the fact where `lowerCall` can read it for a member with no form (the member row), and do not invent a form to hang it on.
- The catalogue golden must not change unless a fact is rendered into it; if it is, the change is listed and justified in the handoff (PROTOCOL §8 R1).
- `lower/expr.ts` has about 107 commits in 30 days: rebase often and record `hub packages/front/src/lower/expr.ts: clean | conflict with T-…` (PROTOCOL §7).

## Out of scope
- The ownership passes and lowering helpers (`ownership/exact.ts`, `ownership/realm.ts`, `lower/unknown-uses.ts`, `lower/receiver-mutation.ts`, `lower/visited-set.ts`): T-TRK-52.
- The `ref.owner ===` ladder of `lowerCall` (`lower/expr.ts:1979-2163`): programme 2, epic FORM (T-FORM-04, T-FORM-05), not a C03.1 regrowth.
- Turning the guard into a structure rule of `pnpm check`: programme 2, T-ARC-02.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-24T16:36Z · wf143-impl-T-TRK-51 · in-progress → review
- Did: `CallForm` gains `site`, `typeTest` and `neverExternal` (`packages/tsir/src/builtins/forms.ts`), set on the 10 opaque-call forms, `Array.isArray`, `Date.now` and `Date.parse`. In `lower/expr.ts` the four sets and the `form.id ===` branch are gone; `lowerCall` reads the facts, and the site texts are one table keyed by the fact (`FORM_SITES`, exhaustive by type, texts unchanged). New: `packages/tsir/test/forms-site-facts.test.ts`, `tests/builtin-facts-guard.test.ts` (two pending exemptions for T-TRK-52).
- Acceptance (branch rebased onto `main`, except where noted):
  - `rg` for the four set names → exit 1 (no match); `rg` for `form\.id (===|!==)` → exit 1 (no match)
  - `npx vitest run` on the 2 new files, `call-flows`, `date-string-parse` → 385 passed, no failure. Before the rebase: 34 directly affected files (24 of front, 7 of tsir, 3 of tests/) → 1166 passed. The whole tsir and front suites were not run (§9.2 rule 1, the reviewer's), so that box stays unticked
  - `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check` → exit 0, byte-identical
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness 71-tsir-determinism 72-tsir-goldens 73-assumptions 74-corpus-lean 83-builtin-ids 85-extract-callers` → exit 0 (before the rebase)
  - `node scripts/check-plan.mjs` → no error; `node scripts/check-plan.mjs --touches-diff T-TRK-51` → exit 0
  - `pnpm check` → deferred to the sentinel (§9.2)
- Tree: code commit dd83c2699, base 5039a00c1
- Baseline-only: no full check run (§9.2)
- Probes: guard red on the old code (the 3 `Set<FormId>` lines and the `Array.isArray` branch of `expr.ts`) and on 6 planted lines, which stay as tests. `DATE_HOST_STATICS` was a set of member names, which no guard pattern matches. Mutations, 16 applied, 16 killed:
  - `site` ignored in `lowerCall` → `object-entries-records` and others (11 tests); `typeTest` branch removed → `lower-expr`, `unknown-inspection` (24 tests)
  - `neverExternal` never true → `date-string-parse` "`Date.parse` / `new Date` of an argument no form takes"; true for every `Date` static → `date-intl-model` "an argument that may be undefined selects no form"
  - fact dropped from `Object.entries:record`, `String.search:regexp`, the three own-key forms, `Array.isArray`, `Date.now`, `Date.parse`; `site` added to `String.matchAll:regexp` → `forms-site-facts`
  - guard: set pattern disabled, reversed comparison dropped, catalogue exemption removed, exemption not bound to its file, a `form.id ===` planted in `packages/smt/src/encode.ts` → `builtin-facts-guard`
- Regenerated artifacts: unchanged
- hub packages/front/src/lower/expr.ts: clean (`git merge-tree` with tsl/T-P6-108); hub packages/tsir/src/builtins/forms.ts: held exclusively
- Flakes: none
- Deviations: (1) the `Date` fact is on the forms `Date.now` / `Date.parse`, which exist, not on the member rows, so `es/date-regexp.ts` is unchanged. (2) It is named `neverExternal`, not `hostState`: `Date.parse` is refused for its argument's `ToString`, and other forms that read host state (`Date.getLocal`, `Date.new:now`) do not carry it.
- Open: the guard does not see a set typed `ReadonlySet<string>` (`LOCAL_TIME_FORMS`, `ownership/realm.ts`), as the task states: T-TRK-52. `String.matchAll:regexp` and the two `:regexp:fn` forms had no protocol site before and have none now.
- Next: T-TRK-52 deletes the two `PENDING` rows of the guard.

### 2026-12-24T17:26Z · wf143-rev-T-TRK-51 · review → done
- Verdict: approved, merged under §9.2. No code or test change by the reviewer.
- Diff: matches the Deliverables; no tracker edit; `--touches-diff` → exit 0. Deviations accepted: both `Date` statics have a form, so the fact on `CallForm` is one of the two places the task offers; `neverExternal` says what the consumer does, `hostState` would be false of `Date.parse`.
- Acceptance, re-run (rebased onto 72b9fb6df; `main` then moved to d89663ce6: plan files and the heavy-run queue scripts of T-P6-136, nothing these suites read; after that rebase the guard test, `forms-site-facts`, typecheck and `check-plan` ran again → exit 0):
  - both `rg` lines → exit 1, no match; `gen-tsir-goldens`, `gen-corpus-lean`, `gen-loop-examples` `--check` → exit 0, byte-identical; `pnpm typecheck:packages`, `check-front-hygiene`, `check-plan` → exit 0
  - the guard test, `forms-site-facts`, `check-builtin-ids` and the wave's 8 extra files → exit 0, 375 passed
  - `heavy.mjs --kind suite -- npx vitest run packages/tsir` → exit 0, 2149 passed, record bf901ac899d06028
  - `heavy.mjs --kind suite -- npx vitest run packages/front` → exit 1: 9821 passed, 1 failed (next line)
  - check-steps 71 (both), 72, 73, 74, 83, 85 → exit 0
- Failure not of this task (§9.2 rule 5): `scale-sweep.test.ts` "20,000 interfaces in one module are extracted within 20 s", a timing quotient (host 4.19, bound 4). Its input holds interfaces only, no call, so `lowerCall` never runs. Whole file alone: branch 1 of 1 failed (load 29 to 35); clean `main` 1a6d4e1d9 2 of 3 failed (load 72: host 4.66; load 50: growth 5.13, bound 5). The case alone, alternating: `main` 4 of 4 passed, branch 3 of 4 passed (the failure at load 36 rising to 69). For the sentinel: the quotient is unstable at these loads.
- Baseline-only: no full check run (§9.2); the front suite's only failure is the one above, which `main` has too.
- Mutations: 11 applied, 10 killed, 1 equivalent.
  - killed: `typeTest` dropped from `Array.isArray`; `site` dropped from `String.replaceAll:regexp`; every site read as the call; only `regexp-protocol` honoured; `unknown-own-keys` ignored; `record-object` ignored; `neverExternal` inverted; `neverExternal` dropped from `Date.now`; guard scan not recursive; a `Set<FormId>` planted in `packages/translate/src/facade.ts`
  - equivalent: `regexp-protocol` ignored in `lowerCall` → 8803 front tests pass, and a throwaway fixture that reaches all five forms gives the same outcomes, diagnostics and TSIR. The call relation accepts these operands today. The set on `main` was as redundant; the task moves it as it is.
- Regenerated artifacts (R4): none listed, none changed.
- hub packages/front/src/lower/expr.ts: clean (`git merge-tree` with tsl/T-P6-108, exit 0)
- Next: T-TRK-52 deletes the two `PENDING` rows of the guard.
