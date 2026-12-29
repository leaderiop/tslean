---
id: T-P6-667
title: "A noted extraction can hold a map and a set"
phase: P6
lane: process
status: review
owner: obj-O6
claimed_at: 2026-12-29T22:55Z
size: S
priority: critical-path
depends_on: [T-P6-643]
human_gate: null
touches:
  - "scripts/lib/noted-extractions.mjs"
  - "tests/noted-extractions.test.ts"
kpis: []
adrs: []
evidence: []
---

# T-P6-667 — A noted extraction can hold a map and a set

> **Filed 2026-12-29T22:55Z under PROTOCOL §16** (O6) by obj-O6, on the coordinator's order.

## Goal
`tests/noted-extractions.test.ts` is green on main: an extraction whose result holds a `Map` or a `Set` can be asked again.

## Why
T-P6-643 (7d9c21c1d) gives the result of `extractTypeValid` with `schemaDomains` a `Map` of maps, `listedExports`. `canonicalText` knows lists and plain objects only, and says "its result holds a Map". T-P6-647 adds a `Set`. The gate of T-P6-643 did not ask for the test: T-P6-668.

## Instructions
1. `canonicalText` writes a `Map` and a `Set` with a mark of their own and their entries in order. One with keys of its own, or of a class, is refused as before.

## Acceptance criteria
- [x] A row tells a map and a set from an object and a list with the same content, and one order from another
- [x] What it does not know still says that the extraction cannot be asked again
- [x] Hand-applied mutants of the changed lines are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-29T23:59Z · obj-O6 · claimed → review
- Did: `canonicalText` writes a `Map` as `Map(key=>value,…)` and a `Set` as `Set(a,…)`, in the order of their entries. A subclass, or one with keys of its own, is refused as before.
- Acceptance: `tests/noted-extractions.test.ts` 40 passed (two rows red on main); `shadow-extractions` and `check-extract-callers` 49 passed; `test-record`, `front-doors`, `gate-readers` and `blocking-calls-guard` exit 0.
- Mutants by hand: 12; the results are in the message to the reviewer and in his entry.
- Flakes: none.
- Not ticked: `pnpm check`, deferred to the sentinel.
- Open: the gate did not ask for this test when T-P6-643 landed: T-P6-668.
- Next: review by a16a6959638695214.
