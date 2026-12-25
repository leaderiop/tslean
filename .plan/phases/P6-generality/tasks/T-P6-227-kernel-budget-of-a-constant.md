---
id: T-P6-227
title: "The depth budget and the `sort()` rows of the reference run describe Lean's elaborator, not the kernel"
phase: P6
lane: translate
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-222]
human_gate: null
touches:
  - "packages/translate/src/model-run.ts"
  - "packages/translate/test/constant-kernel-budget.test.ts"
  - "packages/translate/test/fixtures/constant-kernel-budget/**"
  - "packages/translate/test/constant-initialiser-17.test.ts"
  - "packages/translate/test/constant-from-plain-object.test.ts"
  - "packages/translate/test/es-global-functions.test.ts"
  - "packages/translate/test/model-run.test.ts"
  - "packages/translate/test/mutation-model-run-library.test.ts"
  - "packages/translate/test/mutation-model-run-stmts.test.ts"
  - "spec/README.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit (PROTOCOL §8)
---

# T-P6-227 — a constant over a list of 40 elements is refused, and Lean computes it

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf179-impl-T-P6-222, from its probes. Loud: a refusal without need, never a wrong value.

## Goal
The reference run refuses a constant for its size only where Lean's kernel takes too long or fails, and `sort()` has a row.

## Why
Since T-P6-222 the proof of a constant is `by decide +kernel`, not `rfl`. `DEPTH_BUDGET` (250) and the weights `BIND_COST`, `FRAME_COST`, `ELEMENT_COST` and `BUILD_COST` were measured on the elaborator's recursion limit, which the kernel does not have. Measured in one block, whole Lean run, start of 1.5 to 3 s included, on a loaded machine:

| Form | Elements | Estimate | Kernel |
|---|---|---|---|
| `for…of`, `reduce` | 2000 | 16018 | passes |
| `map(f).length` | 2000 | 32027 | passes |
| nested `for…of` | 60 × 60 | 978 | 9.7 s |
| nested `for…of` | 80 × 80 | 1298 | 38 s |
| `new Set([…]).size` | 100 | about 1600 | 8 s |
| `Map#get`, a read of a plain object | 100 | about 1600 | 39 to 42 s |
| `sort()` of numbers | 100 | none | 6 s |
| `sort()` of numbers | 300 | none | 29 s |
| `sort((a, b) => a - b)` | 30 | none | rejected |

So the limit is time, not depth, and it differs by form. `sort()` is refused with the reason that Lean's evaluator does not unfold its merge sort, which the kernel does. The bound of a power, `LEAN_POW_THRESHOLD` (`10^k` with `k` past 256), is the elaborator's too: `floatPast256` of `es-global-functions` is a value for Lean.

## Read first
- `packages/translate/src/model-run.ts`: `DEPTH_BUDGET`, `TEXT_BUDGET`, `Run.note`, `Run.keyed`, `sortDefaultRow`, `LEAN_POW_THRESHOLD`
- `lean/TsLean/Array.lean`: `toSorted`, `sortDefaultStr`; `lean/TsLean/Map.lean`: `set`, `ofEntries`

## Instructions
1. Measure what makes `Map` and `Set` grow faster than their comparisons, and prefer a definition the kernel evaluates in fewer steps to a budget, if no theorem statement changes (amend `touches`).
2. Replace the depth estimate by one of time, measured per form, or show that one budget bounds every form.
3. Give `sort()` and `toSorted()` a row that is Node's order; `sort(cmp)` of two elements or more stays refused unless its definition reduces.
4. Update `KERNEL_COMPUTES` of `constant-initialiser-17.test.ts`, which lists the constants refused without need, to what remains.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/constant-kernel-budget.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows below the limit and a located refusal above it for each form of the table
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the changed rules are killed
- [ ] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The text limits (`TEXT_LIMIT`, `TEXT_BUDGET`), measured by T-P6-222.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
