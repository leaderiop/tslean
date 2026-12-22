---
id: T-TRK-49
title: "No source outside `builtins/ref.ts` compares a canonical built-in owner with a `Readonly*` spelling, and check-step 83 refuses one"
phase: TRK
lane: front
status: in-progress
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
- [ ] `rg -n '"Readonly(Array|Set|Map)#|owner [!=]== "Readonly' packages/*/src --glob '!packages/tsir/src/builtins/**'` → no match
- [ ] `node scripts/check-builtin-ids.mjs` and `node scripts/check-builtin-ids.mjs --self-test` → exit 0; rule (d) is recorded red on both sites before they are removed
- [ ] `npx vitest run tests/check-builtin-ids.test.ts packages/front` → exit 0
- [ ] §7 exception (a) applies (`scripts/**`): one full `TSL_CHECK_PROFILE=ci pnpm check` by the implementer
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0 (byte-identical)
- [ ] `pnpm typecheck:packages` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)
- [ ] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- Rule (d) must not fire on the type mapper's `refName` comparisons.

## Out of scope
- Any other rule of check-step 83.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
