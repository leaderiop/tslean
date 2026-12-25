---
id: T-TRK-58
title: "The tables of built-in members kept in front lowering and in the translator's builders read catalogue facts, and the facts guard covers member names"
phase: TRK
lane: front
status: in-progress
owner: wf157-impl-T-TRK-58
claimed_at: 2026-12-25T01:38:45Z
size: M
priority: normal
depends_on: [T-P6-152]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/src/lower/unknown-uses.ts"
  - "packages/translate/src/builders.ts"
  - "packages/translate/test/local-builder-rebinding.test.ts"
  - "packages/translate/test/unknown-holder-loop.test.ts"
  - "packages/tsir/src/builtins/catalogue.ts"
  - "packages/tsir/test/member-facts.test.ts"
  - "tests/builtin-facts-guard.test.ts"
  - "packages/tsir/src/builtins/es/date-regexp.ts"
  - "packages/front/test/builtins-lib.test.ts"
  - "packages/front/test/member-facts-lowering.test.ts"
  - "packages/front/test/fixtures/member-facts-lowering/**"
  - "packages/translate/test/container-reads.test.ts"
  - "packages/translate/test/fixtures/container-reads/**"
  - "fixtures/README.md"
  - "packages/tsir/test/fixtures/mutation-catalogue/catalogue.golden.json"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-03]
findings: [C03.1, C03.4]
fulfils: []
relates: [T-TRK-EXIT]
---

# T-TRK-58 — The tables of built-in members kept in front lowering and in the translator's builders read catalogue facts, and the facts guard covers member names

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by the T-TRK-EXIT implementer (wf154-impl-T-TRK-EXIT), T-TRK-EXIT §6(a). It is filed in TRK because BLT's epic exit is `done` (V3). T-TRK-EXIT depends on it. It waits for T-P6-152, which edits front `lower/expr.ts` (V10).

## Goal
No source outside `packages/tsir/src/builtins/` keeps a hand-written list of built-in members that states a fact about them. Each consumer reads the fact from the catalogue row, or the guard names the list as an exemption with its reason.

## Why
C03.1 says that facts about built-ins sit in many tables. C03.4 says that two of them match on the member name and ignore the owner. T-TRK-51 to T-TRK-54 moved the sets keyed by `FormId`, and one keyed by member name (`DATE_HOST_STATICS`). The lists keyed by member name below stayed, because the guard only knows `FormId`s. On `main` `025382c6a`:

| Site | Table | Same fact in the catalogue | Added by |
|---|---|---|---|
| `lower/expr.ts:1188-1189` | `KEY_PRESENCE_STATIC`, `KEY_PRESENCE_INSTANCE` | `facts.reflects` of the `Object` rows; it also has `getOwnPropertySymbols`, which the list lacks | T-P6-27 (6dd6cd41f) |
| `lower/module-init.ts:113`, `:118` | `ELEMENT_READS`, `CONTAINER_READS`, by name for every owner | `facts.writes === null` on the `Array`, `Map` and `Set` rows; it also covers `flat`, `toString`, `toLocaleString` and the 7 set-algebra members of `Set`, which the list lacks | T-P2-56 (b41c48eb7) |
| `lower/module-init.ts:125` | `STATIC_OWNERS` | the owners with a static row whose `facts.writes` is `arg0` | T-P2-56 |
| `lower/receiver-mutation.ts:339` | `REBINDABLE_MEMBERS` (26 members) | none yet; the translator repeats the list as `builders.ts:82` `REBINDINGS`, and a test pins that both agree | T-P2-31 (481ee6cb2), T-P6-53, T-P6-54 |
| `lower/receiver-mutation.ts:385` | `TAKING_MEMBERS` | none yet; repeated as `builders.ts:111` `TAKEN_ELEMENTS` | T-P0-79 (8eae46bbc) |
| `lower/unknown-uses.ts:53` | `HOLDER_LIST_MEMBERS` | none yet; a subset of the rebindable `Array` members | T-P0-79 (8eae46bbc) |
| `lower/expr.ts:1878` | `DATE_LOCAL_TIME_MEMBERS` | none yet; the member twin of the form fact `readsLocalTime` | T-P6-52 (d89349399) |

The lists have already drifted from the rows. Both differences found so far are on the safe side: a container read through `flat` counts as possibly written (`module-init.ts:655` answers `false`), which can only refuse more, and `getOwnPropertySymbols` is refused by another rule (`TSL-E102`). No wrong output is known.

## Findings addressed
- C03.1: the member-keyed part, closed again.
- C03.4: `ELEMENT_READS` and `CONTAINER_READS` are owner-blind. They judge syntax before a call has an origin, so they may stay keyed by name, but the names are derived from the rows, as `MUTATING_NAMES` and `FRESH_NAMES` in the same file already are.

## Decision
- D-03 §1 and Option A′, and its Verification: 1 catalogue, 1 `FACADE` and the adapter's `ROWS`.

## Read first
- `packages/tsir/src/builtins/catalogue.ts` (`BuiltinFacts`, `REFLECTS`); `lower/module-init.ts:90-125` (the two derived sets next to the two lists); `builders.ts:75-145`; `tests/builtin-facts-guard.test.ts`.
- T-TRK-51 and T-TRK-52, handoffs.

## Deliverables
- Each table above is derived from the catalogue, through an existing fact or a new one. The Lean terms of `REBINDINGS` and `TAKEN_ELEMENTS` stay in the translator, as `FACADE` does, but a rebindable member without a term, or a term without the fact, fails `tsc` or the guard.
- `tests/builtin-facts-guard.test.ts` gains a rule: a literal list outside the catalogue whose entries are all members of one catalogue owner is red, with exemptions keyed by file and matched text. The seven removed tables are its planted cases.
- `packages/tsir/test/member-facts.test.ts`: one assertion for each new fact.

## Instructions
1. One table at a time. After each, `gen-tsir-goldens --check` is byte-identical, or each change is a declaration that was refused and is now accepted.
2. For a derived set that is larger than the list, decide each new member on its own: accepting more needs a Node-vs-Lean row, or an explicit exclusion with its reason.
3. Lists that are no built-in fact stay, as named exemptions: the async adapter's rows (`adapters/async.ts:46-54`), `types/structural.ts:29`, `ownership/exact.ts:599`.

## Tests replaced (deleted / moved)
- **New at the interface:** `member-facts.test.ts`; the guard rule and its planted cases.
- **Deleted:** the assertions that pin the front and translator lists equal, once both read one fact (`local-builder-rebinding.test.ts:98`, `unknown-holder-loop.test.ts:129`); amend `touches` for them.
- **Kept unchanged (regression guards):** the receiver-mutation, holder-record, module-state and `TSL-E246` suites.

## Acceptance criteria
- [ ] `rg -n 'KEY_PRESENCE_STATIC|KEY_PRESENCE_INSTANCE|HOLDER_LIST_MEMBERS|DATE_LOCAL_TIME_MEMBERS' packages/*/src` → no match
- [ ] `ELEMENT_READS`, `CONTAINER_READS`, `STATIC_OWNERS`, `REBINDABLE_MEMBERS` and `TAKING_MEMBERS` are computed from catalogue rows (each definition cited in the handoff)
- [ ] `npx vitest run tests/builtin-facts-guard.test.ts packages/tsir packages/front packages/translate` → exit 0; the guard is shown red on the planted cases (handoff)
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each change is justified per PROTOCOL §8 R3
- [ ] `pnpm typecheck:packages` → exit 0
- [ ] `TSL_CHECK_PROFILE=ci pnpm check` exits 0
- [ ] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- `CONTAINER_READS` decides that a container stays fresh. A member that returns a view of its receiver, or hands it to a callback, needs more than `writes: null` (`forEach`, `valueOf`).
- `splice` is rebindable only for some argument shapes (`rebindableArgs`), and it is no taking member.

## Out of scope
- The `lowerCall` ladder (`ref.owner === …` branches that select a lowering): programme 2, epic FORM.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
