---
id: T-TRK-49
title: "No source outside `builtins/ref.ts` compares a canonical built-in owner with a `Readonly*` spelling, and check-step 83 refuses one"
phase: TRK
lane: front
status: review
owner: wf131-impl-T-TRK-49
claimed_at: 2026-12-22T22:38Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/lower/receiver-mutation.ts"
  - "scripts/check-builtin-ids.mjs"
  - "tests/check-builtin-ids.test.ts"
  - "packages/front/test/t-trk-49-map-read.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-03]
findings: [C03.3]
fulfils: []
relates: [T-TRK-EXIT]
---

# T-TRK-49 — No source outside `builtins/ref.ts` compares a canonical built-in owner with a `Readonly*` spelling, and check-step 83 refuses one

> **Filed 2026-12-22 under PROTOCOL §6 step 5** by `wf130-impl-T-TRK-EXIT` on `main`, from T-TRK-EXIT's re-check of every finding on `main` `d0e3fd07f` (D-01 §6, FINAL.md §6(a)). It is filed in TRK because the finding's own epic exit is `done` and a `done` task cannot depend on an open one (V3); T-TRK-EXIT depends on it.

## Goal
D-03's owner-alias metric holds again: `packages/tsir/src/builtins/ref.ts` is the one place that knows `ReadonlyMap` is `Map`. Check-step 83 refuses a new copy.

## Why
C03.3: owner aliases "are handled again in each table". D-03 Verification: "Owner-alias sites go from 12 to 1 (`ref.ts`)". On `main` `d0e3fd07f`, `packages/front/src/lower/receiver-mutation.ts` handles the alias again at `:593` (`call.ref.owner !== "Map" && call.ref.owner !== "ReadonlyMap"`) and `:693` (`member === "Map#get" || member === "ReadonlyMap#get"`), both from T-P2-31. `builtinRef` returns canonical owners only, so both `ReadonlyMap` operands are dead code. `.tasks/reports/BLT-exit.md` §5.3 recorded them and left the decision to T-TRK-EXIT.

## Findings addressed
- C03.3: closed again, in full.

## Decision
- D-03 (`ref.ts` canonicalises the owner). The type mapper's comparisons of a checker reference name (`refName === "ReadonlyMap"`, `packages/front/src/types/**` and `lower/call-flows.ts`) are about types, not built-in ids: they stay (BLT-exit §1.3).

## Deliverables
- The two dead operands are removed.
- `scripts/check-builtin-ids.mjs`, new rule (d): outside `packages/tsir/src/builtins/**`, a comparison of a `.ref.owner`, or a `"<Owner>#<member>"` literal, that spells a non-canonical owner (`ReadonlyArray`, `ReadonlyMap`, `ReadonlySet`, `*Constructor`) is a finding. The header documents the rule and its reach; the self-test has a red and a green sample.

## Instructions
1. Write rule (d) first and record it red on the two sites, then remove them.

## Tests replaced (deleted / moved)
- **New at the interface:** the rule (d) cases of `tests/check-builtin-ids.test.ts`.
- **Deleted:** none.
- **Kept unchanged (regression guards):** the write-back tests of T-P2-31.

## Acceptance criteria
- [x] `rg -n '"Readonly(Array|Set|Map)#|owner [!=]== "Readonly' packages/*/src --glob '!packages/tsir/src/builtins/**'` → no match
- [x] `node scripts/check-builtin-ids.mjs` and `node scripts/check-builtin-ids.mjs --self-test` → exit 0; rule (d) is recorded red on both sites before they are removed
- [x] `npx vitest run tests/check-builtin-ids.test.ts packages/front` → exit 0
- [x] §7 exception (a) applies (`scripts/**`): one full `TSL_CHECK_PROFILE=ci pnpm check` by the implementer
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0 (byte-identical)
- [x] `pnpm typecheck:packages` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)
- [x] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- Rule (d) must not fire on the type mapper's `refName` comparisons.

## Out of scope
- Any other rule of check-step 83.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-23T00:02Z · wf131-impl-T-TRK-49 · in-progress → review
- Did: `scripts/check-builtin-ids.mjs` gains rule (d) `owner-alias` (`ownerAliasFindings`, header, 10 self-test samples), written first; `packages/front/src/lower/receiver-mutation.ts` loses its two dead `ReadonlyMap` operands; `tests/check-builtin-ids.test.ts` gains 3 rule (d) tests, one of which holds the refused owners equal to those `ref.ts` rewrites, plus the self-test name list; new `packages/front/test/t-trk-49-map-read.test.ts`.
- Rule (d) red before the removal: `node scripts/check-builtin-ids.mjs` → exit 1, exactly 2 findings: `receiver-mutation.ts:593` (`ReadonlyMap` is compared with an `owner`) and `:693` (`ReadonlyMap#get` is a key of a non-canonical owner).
- Acceptance:
  - `rg -n '"Readonly(Array|Set|Map)#|owner [!=]== "Readonly' packages/*/src --glob '!packages/tsir/src/builtins/**'` → exit 1, no match
  - `node scripts/check-builtin-ids.mjs` → exit 0; `--self-test` → exit 0
  - `npx vitest run tests/check-builtin-ids.test.ts packages/front` → exit 0, 191 files, 9125 tests. Run before `t-trk-49-map-read.test.ts` was added; that file passes alone (1 test) and the full check below ran on the tree with it
  - §7 exception (a): `TSL_CHECK_PROFILE=ci pnpm check` → exit 0, "all steps passed", on the code tree of `d2cc2140d`; only the 3 known `evaluate-decision.differential` tests fail
  - `gen-tsir-goldens.mjs --check` → exit 0 (53 byte-identical); `gen-corpus-lean.mjs --check` → exit 0 (158 byte-identical); `gen-loop-examples.mjs --check` → exit 0
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0
  - `node scripts/check-plan.mjs` → exit 0; `--touches-diff T-TRK-49` → exit 0, all paths inside
  - `run-check.mjs --step` 83-builtin-ids, 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean → exit 0 each
  - `pnpm check` exits 0 (reviewer line): deferred to §9 step 5
- Tree: code tree `31c7c20d58c79862650a17e2a5e5a191c6acd7e0` (this entry changes only the task file); base `8d4b7588a`
- Baseline-only: yes
- Probes: 42 hand mutants of rule (d) (each owner class, anchor, operator, chain step, switch boundary, scope, both-readings loop, sort and the `findAll` wiring), 42 killed by the rule (d) and self-test cases of `tests/check-builtin-ids.test.ts`. The first round left 8 survivors: 3 guards were redundant and are removed, 5 got samples. On the edited front lines:
  - `owner !== "Map"` inverted → `receiver-mutation.test.ts` "admits the group-by-head shape"
  - `member === "Map#get"` → `false` → the same test, and `t-trk-49-map-read.test.ts`
  - `member === "Map#get"` → `true` → `t-trk-49-map-read.test.ts`. It survived the whole front suite (9089 tests) before this file: no test read a write-back map with `has`
  - `owner !== "Map"` removed → survives, equivalent: `mapOk` also requires the local to be initialised by `Map.new`, and `WeakMap` is the only other ES owner with an instance `get`
- Regenerated artifacts: unchanged
- Flakes: none
- Deviations:
  1. touches amended on `main` (§6.3): +`packages/front/test/t-trk-49-map-read.test.ts`, for the surviving mutant above.
  2. Rule (d) also refuses `CallableFunction` / `NewableFunction`, which `canonicalOwner` rewrites too, and a `case` of a `switch` over an `owner`. The repository has neither.
- Open: rule (d)'s residue is stated in the script header and pinned green (membership tests such as `["ReadonlyMap"].includes(ref.owner)`, regular expressions, an `owner` in parentheses, behind a cast or as `ref["owner"]`, a spelling held by a name). DoD merge-gate row 47 (`spec/process/definitions-of-done.md`) describes rules (a) to (c) only; naming rule (d) there needs a CCR and is outside this task, not filed.
- Next: `main` moved past the base (T-P6-60 merged). Rebase, then solo merge (§7 exception (a)). `node scripts/check-builtin-ids.mjs --root <primary checkout>` on `main` with T-P6-60 reports only the two sites this branch removes.
