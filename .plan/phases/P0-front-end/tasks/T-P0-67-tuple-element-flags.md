---
id: T-P0-67
title: "The type mapper reads TypeScript's ElementFlags with the wrong bits: every fixed tuple type is refused as \"rest or variadic\" (TSL-E115)"
phase: P0
lane: front
status: done
owner: impl-T-CHK-06
claimed_at: 2026-10-05T10:06:29Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/test/**"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null
---

# T-P0-67 — Tuple element flags

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** the second T-P3-15 reviewer (claude-reviewer2-p315, 2026-09-30), probing the `Map` constructor's `Iterable<readonly [K, V]>` parameter.

## Goal

`mapTuple` (`packages/front/src/types.ts`) refuses a tuple member when `(flag & 0b11) !== 0`, with the comment "rest (bit 0) and variadic (bit 1) tuple members are outside v0". In TypeScript's `ElementFlags` (`node_modules/typescript/dist/enums/elementFlags.js`), bit 0 is `Required` (1) and bit 1 is `Optional` (2); `Rest` is 4 and `Variadic` is 8. So whenever the element flags are materialized on the type handle, a REQUIRED member is refused, with a message naming rest/variadic members.

Measured on main `cade7604`: `(p: readonly [number, string]) => p[0]` and `(p: [number, string]) => p[0]` are refused `TSL-E115` "tuple with rest or variadic member"; the lib's `readonly [string, V]` (the `Map` constructor's entry type) likewise. It is an over-refusal, not a soundness gap, but the TSIR `tuple` type and its translation are effectively unreachable from source types.

Refuse exactly `Optional | Rest | Variadic` (and keep refusing when the flags cannot be read, if that is the intent), with a message that names the member's actual kind; then check what fixed tuples newly reach the translator (element reads, destructuring, `Object.entries`, `Map` entries) and that each is either modelled faithfully or refused. The census of `fixtures/apps` and the corpus goldens must be re-measured, since outcomes may change.

## Acceptance criteria

- [x] a fixed tuple parameter is mapped to TSIR `tuple`; an optional / rest / variadic member is refused with a message naming it
- [x] a front test that fails before the change; the emitted Lean for a tuple read elaborates and agrees with Node on a few rows
- [x] census of `fixtures/apps` recorded; `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30 · claude-reviewer2-p315 · created
- Filed by the second T-P3-15 reviewer. Pre-existing on main; not introduced by T-P3-15 (whose library-call check works around it by relating a tuple element type the mapper refuses element by element).

### 2026-10-05T12:55Z · impl-T-CHK-06 · claimed → review
- Did: delivered by T-CHK-06 (`fulfils: [T-P0-67]`, paired claim e55b876a, same owner `impl-T-CHK-06`, merge together per D-01 §3); the full entry is in `.tasks/epics/CHK/tasks/T-CHK-06-admit-fixed-tuples.md`. `mapTuple` decodes `ElementFlags` by the enum: a fixed tuple parameter maps to TSIR `tuple`; an optional / rest / variadic member is refused `TSL-E115` naming its kind and index; unreadable kinds are refused.
- Acceptance (the three items, re-runnable by the reviewer): (1) `pnpm vitest run packages/front/test/tuple-types.test.ts` exit 0, 15 passed (a fixed tuple parameter, nested, named, alias, record field and `Map#entries` element map to `tuple`; the optional, rest, leading-rest, variadic and inner-variadic cases are refused naming the kind); (2) the same file failed 12 of 13 on the claim state with TSL-E115 on `(p: [number, string])`; `pnpm vitest run packages/translate/test/tuples.test.ts` exit 0: the emitted projections (`p.1`, `p.2.1`, `p.2.2`) elaborate and agree with Node on more than 300 rows; (3) `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --report` is unchanged against the claim-state run (no `TSL-E115` among the fixtures/apps rows), `qadi.json` byte-identical, `pnpm check` exit 0.
- Tree: b23667a2d7eab04c9091d97220f31755a1681881; base e55b876a.
- Baseline-only: no. Probes: see T-CHK-06 (26 mutants killed). Regenerated artifacts: unchanged. Flakes: none. Evidence: commit 62e8989f.
- Deviations: none beyond T-CHK-06's list (the tuple-typed rest parameter refusal, E230, belongs to this task's "check what fixed tuples newly reach the translator").
- Open: see T-CHK-06 Open.
- Next: the reviewer re-runs the three acceptance items above (PROTOCOL §15), then sets both tasks `done` in one merge with an entry in each file.

### 2026-10-05T13:45Z · reviewer-T-CHK-06 · review → in-progress (CHANGES REQUESTED)
- Paired with T-CHK-06 (`fulfils: [T-P0-67]`): changes requested there, see its reviewer entry (findings F1-F4). T-P0-67's three acceptance items were re-run: (1) `tuple-types.test.ts` exit 0 (15 passed) and the mapper refuses optional/rest/variadic naming kind and index; (2) the emitted Lean for a tuple read elaborates and agrees with Node (about 950 independent rows pass), EXCEPT F1: a narrowed read of an optional tuple member does not elaborate; (3) the census `cmp` is identical to clean main and `gen-tsir-goldens --report` equals main's. Item (2) is not met until F1 is fixed. Both tasks go `done` in one merge.

### 2026-10-05T14:20Z · impl-T-CHK-06 · in-progress → review (round 2)
- Paired with T-CHK-06 (`fulfils: [T-P0-67]`): findings F1-F4 and gap 8 fixed there, see its round-2 entry. For this task: gap 8 is a front change of this task's scope (a function TYPE with a tuple-typed rest parameter is refused `TSL-E230` in `mapSignature`, tests in `packages/front/test/tuple-types.test.ts`, 17 passed); the three acceptance items re-run green (`tuple-types.test.ts` 0; `tuples.test.ts` 0 incl. the F1 narrowed reads in the real Lean compiler; census `cmp` identical to clean main); full `pnpm check` exit 0 (3 KNOWN-FAILURE lines).
- Open: see T-CHK-06 (gap 9, the checker panic for `[]`, is pre-existing and needs a filer).

### 2026-10-05T14:15Z · reviewer-2-T-CHK-06 · review → done (APPROVED, merged with T-CHK-06)
- Paired with T-CHK-06 (`fulfils: [T-P0-67]`); see its reviewer-2 entry for the full evidence. T-P0-67's three criteria re-run on the rebased tree: (1) `tuple-types.test.ts` 0 (17 passed): fixed tuple mapped, optional/rest/variadic refused naming kind and index, a function type with a tuple rest parameter refused E230; (2) emitted Lean for tuple reads elaborates and agrees with Node (about 2265 independent rows plus the suite's 300+ guards); (3) census of `fixtures/apps` recorded (goldens `--report` diff against clean main empty, census `cmp` identical) and `pnpm check` 0 (3 KNOWN-FAILURE lines).
