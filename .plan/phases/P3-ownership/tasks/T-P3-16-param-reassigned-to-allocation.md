---
id: T-P3-16
title: "A parameter reassigned to an allocation and then written: refuse it (TSL-E300), never a pending parameter of a backward function"
phase: P3
lane: front
status: in-progress
owner: wf14-impl-T-P3-16
claimed_at: "2026-11-30T10:36:38Z"
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/ownership/local.ts"
  - "packages/front/test/ownership-local.test.ts"
kpis: [TSL-S2]
adrs: [ADR-EL-012]
evidence: []
ccr: null
---

# T-P3-16 — A parameter reassigned to an allocation and then written

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** T-P0-63 (wf9-impl-T-P0-63 handoff, "Open (pre-existing)"; confirmed identical on `main` by its reviewer, deviation 3). Filed by wf13-hygiene for T-P3-05's area (backward functions over owned parameters).

## Goal

A write through a parameter that a whole-parameter reassignment to an ALLOCATION can precede is refused with `TSL-E300` by `analyzeLocalMutation` (`packages/front/src/ownership/local.ts`), exactly like the T-P0-44 reviewer's rule already refuses it after a reassignment to a non-allocation. The parameter is no longer reported in `pendingParams` for that write.

## Why

`escapeFinding` (`local.ts`) marks a parameter `pending` (its interior is written: T-P3-05's backward functions update the caller's argument) and refuses a write only when a rebinding in `facts.rebinds` or an escape can precede it. A depth-0 `assign` whose value `allocatesStorage` (an object or array literal, a `spreadUpdate`) goes to `storeAllocation` instead and is NOT pushed to `rebinds` (`scanBody`, the `statement.k === "assign"` branch, `depth === 0`), so a later write through the parameter is accepted and the parameter is pending, although the write no longer reaches the caller's argument (or reaches only part of it):

```ts
// 1. the write is to a fresh object; the caller's argument is untouched in JS
function reset(p: { n: number }): void {
  p = { n: 0 }
  p.n = 1
}
const a = { n: 5 }; reset(a); a.n   // JS: 5. A backward function returns p' = { n: 1 } and the caller rebinds a: 1.

// 2. a rebuild that keeps part of the argument: the deep write DOES reach the caller's a.inner,
//    but the backward function hands back the rebuilt object, which drops every other field
function touch(p: { inner: { n: number }; tag: string }): void {
  p = { inner: p.inner, tag: "x" }   // or p = { ...p }, p = { inner: p.inner }
  p.inner.n = 1
}
```

Today `analyzeLocalMutation` returns no violation and `pendingParams = [p]` for both (T-P0-63 implementer and reviewer, reproduced on `main`: `p = { n: 0 }; p.n = 1` → no violation, pending `[l:p]`). It is latent, not live: the lowering refuses the interior write first (`TSL-E314`, "`b.n = 5` on a parameter"; `TSL-E313` for a mutating built-in such as `p = []; p.push(1)`). It becomes a silent wrong translation (the caller sees a write JavaScript never made, or loses fields) as soon as a task narrows `TSL-E313`/`TSL-E314` for parameters (T-P2-31 and successors), so the rule must be in place first.

## Read first

- `packages/front/src/ownership/local.ts`: `scanBody` (the `assign` branch: `reassigned`, `storeAllocation`, `reboundElsewhere`, `rebinds`), `escapeFinding` (the `isParam` block: "A parameter rebound to another value before the write"), the header comment (the rebinding rule, "reviewer of T-P0-44")
- `packages/front/test/ownership-local.test.ts`: "a write through a parameter rebound to another value: TSL-E300, directly or through a for-of binding" (the T-P0-44 reviewer's rule; extend it, do not layer a new file)
- spec 007 §3 R-Escape and the paragraph "A whole-parameter assignment (`x = x + 1`) rebinds the callee's own name and is not a parameter mutation" (a write AFTER such a rebinding is not a write of the caller's argument either)
- T-P0-63 handoff ("Open (pre-existing)"), T-P3-05 (backward functions)

## Deliverables

- `local.ts`: a whole-parameter reassignment to an allocation is ordered like a rebinding for the parameter rule: a write through the parameter (direct, field-deep, element, or through a `for...of` binding over it) that such a reassignment can precede is `TSL-E300` with the existing message family ("mutation of parameter … after it was rebound …", reworded to cover an allocation), and the parameter is not pending for that write. The locals rule (a `let` local reassigned to an allocation stays owned and writable, T-P0-44/T-P0-63) does not change.
- tests in `ownership-local.test.ts`: both examples above (and `p = []; p.push(1)` at the analysis level, `keepReceiverMutation`), each `TSL-E300` with an empty `pendingParams` for `f`; controls: the reassignment AFTER the write (accepted, pending `[p]`), the reassignment inside a loop body after the write (`TSL-E300`: it precedes the next pass), a reassignment in the other arm of an `if` (accepted, T-P0-63 arm exclusivity), and a `let` local reassigned to an allocation then written (accepted).

## Instructions

1. Red first: add the tests and show they fail on `main` (no violation, pending `[l:f_p]`).
2. Make the minimal change in `local.ts`: e.g. also record a depth-0 reassignment of a PARAMETER in `rebinds` (or a parameter-only list) whatever its value, keeping `storeAllocation` for the contents bookkeeping; check that the per-field contents rule and the T-P0-63 rebuild rule (`spreadUpdate` / one root spread) still see the store.
3. Refusing is the sound choice here. Accepting case 1 as a write to a fresh local (owned, not pending) would be precise, but it needs a "parameter becomes a local" state on every path; that is out of scope.

## Acceptance criteria

- [ ] the new tests fail on `main` and pass on the branch; every T-P0-44 / T-P0-63 test still passes — `pnpm vitest run packages/front/test/ownership-local.test.ts packages/front/test/ownership-integration.test.ts packages/front/test/ownership-params.test.ts` → exit 0
- [ ] corpus unaffected (the case is masked by `TSL-E313`/`TSL-E314` today) — `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → byte-identical
- [ ] mutation probe: revert the `local.ts` change with the new tests in place → at least the two Goal examples fail
- [ ] `pnpm check` exits 0 (reviewer's full run, PROTOCOL §9)

## Pitfalls

- `reassigned` already makes an element chain unattributed (`facts.reassigned.has(root)` in the chain walk); do not double-report. Messages are deduplicated per declaration.
- `T-P3-10` (todo) also touches `packages/front/src/ownership/**`; the two are not run concurrently (§3.4).
- Do not change `effects.ts`'s `mutatesParams` here: a refused declaration leaves the program (spec 007 §13), so its summary is not consumed.

## Out of scope

- Narrowing `TSL-E313`/`TSL-E314` for parameters (T-P2-31 and the P8 heap model).
- Accepting case 1 precisely (the parameter as a fresh owned local after the reassignment).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
