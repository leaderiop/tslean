---
id: T-P6-457
title: '`Object`, `Reflect` and the global object are harmless only in a form the scan knows in full; `const { keys } = Object` is accepted again'
phase: P6
lane: front
status: claimed
owner: obj-O1
claimed_at: 2026-12-28T02:25Z
size: S
priority: critical-path
depends_on: [T-P6-321, T-P6-441, T-P6-449]
human_gate: null
touches:
  - "packages/front/src/lower/module-init.ts"
  - "packages/front/test/members-handed-on.test.ts"
  - "packages/front/test/support/members-handed-on.ts"
  - "packages/front/test/fixtures/members-handed-on/**"
  - "packages/translate/test/recorded/**"
  - ".reports/tsl/census/qadi.json"
  - "spec/components/005-tsir-v0.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-483
---

# T-P6-457 — a list of what is harmless, not of what is dangerous

> **Filed 2026-12-28T02:25Z under PROTOCOL §16** by obj-O1. Asked for by the coordinator after the third review of T-P6-449 found new spellings again. An edge of T-P6-316.

## Goal
The scan of code that is not modelled names the forms in which `Object`, `Reflect` and the global object do nothing, and takes every other appearance of them for code that can write anything. A function taken out of them by a known name is that built-in, so right programs come back.

## Why
T-P6-449 lists dangerous forms, and three reviews each found another: `globalThis["Reflect"].get(Object, "assign")`, `globalThis.globalThis.Reflect`, `Object[g]` with `g = "getOwnPropertyDescriptor" as const`. T-P6-321 refuses the constants of the forms found, by its rule for state that is handed on; the scan itself still judges a name in three places.
T-P6-321 also gives up right programs: a constant handed to `keys` after `const { keys } = Object`.

## Read first
- `packages/front/src/lower/module-init.ts`: `scan`, `reference`, `knownFunction`, `choosesThisAt`
- EL-COMP-005 §2.1

## Instructions
1. One function says what a member name hands on, for `o.m`, `o["m"]` and `o[k]` with known names.
2. One function says whether an appearance of a root is recognised.
3. A local name whose one value is a member of a root counts as that member.
4. Rows: the eight forms of the third review; forms given up on purpose; the right programs that come back; a neighbour of each that must stay refused.

## Acceptance criteria
- [ ] `npx vitest run packages/front/test/members-handed-on.test.ts packages/front/test/module-init-names.test.ts packages/front/test/refused-writers.test.ts packages/translate/test/unsound-programs.test.ts` → exit 0
- [ ] Hand-applied mutants are killed
- [ ] `node scripts/compare-outputs.mjs --base <base>`: each difference explained, each lost program named
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-28T02:25Z · obj-O1 · claim
- Branch `tsl/O1-roots`, worktree `../tsl-O1-roots`, on `tsl/O6-O5-O1-landing` at d498e36e6. `module-init.ts` is shared with T-P6-455 (`stringKeys`), which this task does not change.
