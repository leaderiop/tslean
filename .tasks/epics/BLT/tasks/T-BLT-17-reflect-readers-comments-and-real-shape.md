---
id: T-BLT-17
title: "Fix the stale reflective-table comments in the catalogue and drive ownership-exact from the real extCall shape, deleting the arg0 receiver fallback"
phase: BLT
lane: front
status: claimed
owner: impl-T-BLT-17
claimed_at: 2026-10-05T09:58:50Z
size: S
priority: normal
depends_on: [T-BLT-05]
human_gate: null
touches:
  - "packages/tsir/src/builtins/catalogue.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/test/ownership-exact.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-03]
findings: [C03.2]
fulfils: []
relates: [T-BLT-05, T-BUG-05]
---

# T-BLT-17 — Stale reflective-table comments and the arg0 receiver fallback

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-BLT-05 review. T-BLT-05 is `done`.

## Goal
Comments in `packages/tsir/src/builtins/catalogue.ts` no longer cite the deleted `OWN_KEY_READERS`, `REFLECTIVE_READERS` and `REALM_REFUSED` tables, and the `arg0` receiver fallback in `exact.ts` is deleted because no real node needs it.

## Why
- **Stale comments.** `catalogue.ts` (~:236 and ~:260) still say "`exact.ts#OWN_KEY_READERS`/`REFLECTIVE_READERS`", "T-BUG-05's `REFLECTIVE_READERS`, the single source of truth" and "`realm.ts#REALM_REFUSED`". T-BLT-05 deleted those text-keyed tables; the catalogue is now the single source.
- **Test-only shape.** `exact.ts` (~:136-151) reads `arg0` as `args[0]`, else the receiver, because `ownership-exact.test.ts` builds synthetic `lib:es/Object#keys` nodes that carry a receiver. A real `Object.keys(p)` lowers to an `extCall` that keeps no receiver (`lowerOpaqueCall` is the only constructor). The fallback exists only to serve that unreal shape.

## Findings addressed
- C03.2: a remaining hand-maintained pointer to a deleted parallel table, and a consumer branch that only a test shape justifies.

## Decision
- D-03 §7 (the catalogue is the single source of reflective-read and realm facts). No new decision.

## Read first
- `packages/tsir/src/builtins/catalogue.ts` ~:225-290; `packages/front/src/ownership/exact.ts` ~:130-160; `packages/front/test/ownership-exact.test.ts`; `lowerOpaqueCall` and the node shapes it produces.

## Deliverables
- `catalogue.ts`: reword the two comments to cite the catalogue rows (`REFLECTS`, the realm set) and drop the deleted names.
- `ownership-exact.test.ts`: rewrite the synthetic `lib:es/Object#keys` cases to the real `extCall` shape (arguments only, no receiver), ideally by lowering real source through `lowerOpaqueCall`.
- `exact.ts`: delete the receiver fallback for `operand: "arg0"` (`args[0]` only). Keep `receiverOrArg0` as is.
- Mutation proof in the handoff: break `arg0` to read the receiver, and drop `args[0]`; each fails an ownership test. Census (`qadi.json`) must be byte-identical (`cmp` against a clean main worktree); say what the census wrote under `../qadi` if you run it.

## Acceptance criteria
- [ ] `rg -n 'OWN_KEY_READERS|REFLECTIVE_READERS|REALM_REFUSED' packages/ | rg -v 'test'` → no match
- [ ] `pnpm vitest run packages/front/test/ownership-exact.test.ts packages/front/test/ownership-realm.test.ts packages/front/test/builtins-parity.test.ts` passes
- [ ] `pnpm vitest run packages/front packages/tsir` exits 0; `pnpm typecheck:packages` exits 0; `node scripts/check-front-hygiene.mjs` exits 0
- [ ] `node scripts/gen-tsir-goldens.mjs --check` and `gen-corpus-lean.mjs --check` exit 0 (unchanged)
- [ ] `node scripts/check-plan.mjs --check-trackers` exits 0 on `main` after the merge

## Out of scope
- Any new reflective or realm row (catalogue rows are T-BLT-09 and later).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
