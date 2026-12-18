---
id: T-P6-53
title: "Date setters on a local receiver: a spec 007 §4a change (own CCR) admits a `Date` writer on a local exactly where §2-§4 admit a field write to a local record of the same provenance; `TSL-E313` elsewhere; alias grid"
phase: P6
lane: front
status: in-progress
owner: wf113-impl-T-P6-53
claimed_at: 2026-12-18T12:37:57Z
size: M
priority: normal
depends_on: [T-P6-52]
human_gate: null
touches:
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/tsir/src/builtins/es/date-regexp.ts"
  - "packages/tsir/test/fixtures/mutation-catalogue/**"
  - "packages/translate/src/builders.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/local-builder-rebinding.test.ts"
  - "packages/front/test/date-setters-local.test.ts"
  - "packages/front/test/fixtures/date-setters-local/**"
  - "packages/translate/test/date-setters-local.test.ts"
  - "packages/translate/test/fixtures/date-setters-local/**"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/behaviors/004-tier1-ownership.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3, TSL-S3]
adrs: [ADR-EL-012]
evidence: []
ccr: CCR-EL-313
---

# T-P6-53 — Date setters on a local receiver

> **Status:** `todo` · **Size:** M · **Lane:** front (ownership) · **Priority:** normal
> **Depends on:** [T-P6-52](T-P6-52-date-objects-realm-7.md) (the `Date` cell and its setters on fresh receivers)
> **Filed by:** D-17 (H-17 resolved, option (a) amended, owner-delegated agent panel wf_33cfb128-c40, 2026-12-15).
> **Unblocks:** [T-P6-54](T-P6-54-local-time-parametric-zone-realm-8.md), [T-P6-03b](T-P6-03b-generality-proofs-b.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

`const d = date(x); d.setDate(d.getDate() + n); return d` (tempo's `addDay`, and `monthEnd`) is admitted: a `Date` writer on a local receiver is admitted exactly where spec 007 §2-§4 admit a field write to a local record of the same provenance, and `TSL-E313` stays everywhere else.

## Why

D-17: ownership is enforced, not assumed. Today spec 007 §4a lists `Date` writers under R-ReceiverMutation, which refuses `d.setDate(...)` on a local (`TSL-E313`), so tempo's `addDay` and `monthEnd` stay refused even after realm.7 and realm.8. Option (a)'s "mutable time-value cell under the rules of any mutable record" needs this separate normative §4a change under its own CCR (CCR-EL-313), not a change folded into an assumption.

## Read first

- D-17; spec 007 §1-§4 (places, escape, uniqueness), §4a (R-ReceiverMutation, the `Date` writers in its list)
- `packages/front/src/lower/receiver-mutation.ts` and `packages/front/src/ownership/**` (how a field write to a local record is admitted today)

## Instructions

1. Under CCR-EL-313, move `Date` writers out of R-ReceiverMutation's fresh-only list in §4a and state the rule: a `Date` setter on a local receiver is admitted exactly where §2-§4 admit a field write to a local record of the same provenance; every other operand keeps `TSL-E313`. Update `spec/README.md` (Change History), and run check-registries, check-links and check-ccr.
2. Implement it by reusing the §2-§4 machinery (the same places, escape and uniqueness facts as a record field write); never a value copy.
3. Alias grid (Node vs Lean): `const a = d; a.setDate(5); d.getDate()` is either refused or modelled as an alias, never as a copy; plus a setter on a parameter (refused unless §4 uniqueness admits it), on a field, on a captured `Date`, and on the result of a call.

## Acceptance criteria

- [ ] tempo's `addDay` and `monthEnd` shapes pass the ownership stage over an owned local `Date` (`const d = new Date(x)`), and the real functions' remaining refusals are named in the handoff with their codes; the provenance of tempo's `const d = date(x)` (a user call's result) is [T-P6-75](T-P6-75-call-result-provenance.md)'s (amended 2026-12-18 by the implementer when filing T-P6-75: spec 007 §1 reads a call result as unknown origin, so §2-§4 admit no write to it, record or `Date`)
- [ ] the alias grid agrees with Node or refuses; no row is modelled as a copy — `pnpm vitest run packages/translate/test/date-setters-local.test.ts` → exit 0
- [ ] a setter on a non-admitted operand stays `TSL-E313` with its `freshnessWitness` — `pnpm vitest run packages/front/test/date-setters-local.test.ts` → exit 0
- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 after regeneration
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- This change is in the **front-core** mutation scope (D-16: `ownership/**`, `lower/receiver-mutation.ts`, and every new front src file by default). Its mutants are runner survey jobs (T-P2-156), never an agent-started Stryker run; §7 implementer mutations are hand-applied.
- Value-copy semantics makes `setDate` through an alias unsound (D-17 soundness risk "Aliasing").
- Other writers in §4a's list (typed arrays, `DataView`, `ArrayBuffer`, `Map`/`Set`) are unchanged.

## Out of scope

- Local-time setters' arithmetic (T-P6-54); the realm assumptions themselves (T-P6-52, T-P6-54).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
