---
id: T-P6-236
title: "A constant that reads a text of 1201 to 4000 bytes is refused, and Lean computes it"
phase: P6
lane: translate
status: review
owner: obj-O7
claimed_at: 2027-01-01T05:05Z
size: S
priority: normal
depends_on: [T-P6-222, T-P6-227, T-P6-234, T-P6-362]
human_gate: null
touches:
  - "packages/translate/src/model-run/costs.ts"
  - "packages/translate/src/scope.ts"
  - "packages/translate/src/emitters.ts"
  - "packages/translate/src/model-run/questions.ts"
  - "packages/translate/src/model-run/run.ts"
  - "packages/translate/src/expr/lit.ts"
  - "packages/translate/src/expr/plain-object.ts"
  - "packages/translate/test/long-text-that-no-run-reads.test.ts"
  - "packages/translate/test/fixtures/literal-of-many-elements/**"
  - "packages/translate/src/print.ts"
  - "packages/translate/src/model-run/stops.ts"
  - "packages/translate/src/model-run/calls.ts"
  - "packages/translate/test/fixtures/constant-kernel-budget/**"
  - "packages/translate/src/model-run/expr/str-concat.ts"
  - "packages/translate/test/concatenation-of-many-parts.test.ts"
  - "packages/translate/test/constant-long-text.test.ts"
  - "packages/translate/test/fixtures/constant-long-text/**"
  - "packages/translate/test/constant-from-plain-object.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "fixtures/provenance/**"
  - "spec/changes/CCR-EL-817.md"
  - "packages/translate/src/model-run.ts"
  - "packages/translate/src/model-run/counters.ts"
  - "packages/translate/src/model-run/number-text.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/expr/flat-chains.ts"
  - "packages/translate/src/expr/str-concat.ts"
  - "packages/translate/test/constant-kernel-budget.test.ts"
  - "packages/translate/test/recorded/**"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-817
---

# T-P6-236 — the length limit of a text is the one of an equality only

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf179-impl-T-P6-222, from its probes. Loud: a refusal without need, never a wrong value.

## Goal
The reference run refuses a constant for the texts it reads only where Lean's kernel takes too long: `TEXT_BUDGET` is the one limit, and `TEXT_LIMIT` is gone.

## Why
`TEXT_LIMIT` (1200 bytes for one text) was the depth at which the kernel evaluates one long literal. T-P6-222 writes a long literal in pieces, and the depth is gone for every form but an equality. Measured with texts of varied characters, Lean 4.34.0, a block of its own:

| Form | Bytes | Kernel |
|---|---|---|
| `length`, truthiness, `split`, `at`, `Number`, `Object.entries`, a spread of a set | 9900 | passes |
| `<`, `trim`, `JSON.stringify`, `Map#size` | 4900 | passes |
| `===`, `switch`, `Map#get`, `Set#has` | 4000 | passes |
| the same four | 4900 | `(kernel) deep recursion detected` |

`JsString.decEq` decides the equality of two lists through `List`'s `DecidableEq`, which nests one level per unit. `JsString.lexLt` goes along the same lists in a tail call and has no such depth.

Added 2026-12-26 by wf182-impl-T-P6-234: a concatenation is refused without need too. Since T-P6-234 one of more than 32 parts is emitted as halves (`expr.ts#joined`), and `Run.join` still counts it nested to the left, each part appended to a copy of all of those before it. The count is never too low (each part is copied at most once for each part after it), but for 1200 parts of one byte it is about 720000 of the 400000 of `TEXT_BUDGET`, where the emission copies about 15000. T-P6-227 held `model-run.ts` at the time.

## Read first
- `lean/TsLean/String.lean`: `decEq`, `strictEq`, `lexLt`; `packages/translate/src/model-run.ts`: `TEXT_LIMIT`, `TEXT_BUDGET`, `Run.read`

## Instructions
1. Decide the equality of two texts by a tail call along their units, with no theorem statement changed.
2. Remove `TEXT_LIMIT` when every form of `constant-long-text.test.ts` is Node's value in Lean up to the budget, also under the deepest nesting the run admits. A text built by `JSON.stringify` or from a number counts too.
3. A constant at the budget took Lean about a minute on a loaded machine (1-minute load 55): keep the rows at the limit few.
4. Count the copies of a concatenation in the order it is emitted: one definition for both (`expr.ts#concatenated`, `joined`), and a row for 1200 parts of one byte read by a constant.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/constant-long-text.test.ts` → exit 0, red before the fix, with Node-vs-Lean rows between 1200 bytes and the budget and a located refusal past it
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the changed rule are killed
- [x] `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- The weights of the budget (`BYTE_COST`, `KEY_COST`), measured by T-P6-222.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T18:07Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `depends_on` += T-P6-362: the file this task edits is being split into small modules first. After the split the orchestrator puts the right module in `touches`.

### 2026-12-26T22:52Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `model-run.ts` was split by T-P6-362. The task now names `model-run/costs.ts`, `model-run/values.ts`, `model-run/expr/str-concat.ts`; the table old name → new module is in the handoff of T-P6-362. The claim narrows or adds as the code asks.

### 2027-01-01T06:05Z · obj-O7 · claimed → review
- **What had become true meanwhile.** Instruction 1 was done by T-P6-227 (78569cbab): the equality of two texts goes along their units in a tail call, so no change of Lean is needed. Instructions 2 and 4 were open. One branch with T-P6-230. CCR-EL-817.
- **The limit is gone.** `TEXT_BUDGET` is the one bound. Every form of `constant-long-text.test.ts` was measured at 9900 bytes, those of two texts at 4900 each: all pass, at most 112 of the 200 thousand heartbeats of a declaration. Also a `length` of 9900 bytes at the bottom of a `map` of 2700, and texts of 7900 digits read as a number.
- **The copies** are counted by the emission's own code (`flat-chains.ts#concatenated`, `inAppendOrder`): 1200 parts of one byte are admitted. Lean passes them in 3.5 thousand heartbeats.
- **Found beside it, and repaired:** a concatenation counted as one operation put off, whatever its parts. In a loop of 100 turns, the first unit of a template of 32 parts was admitted on main at a depth of 2858, and Lean rejects it: `(kernel) deep recursion`. Each level counts now; the row is `manyParts` of T-P6-230's fixture, with Lean's rejection as the control.
- **Rows at the budget are few:** one text of each kind, an equality, digits, 1200 parts. The fixture `refused` stays at 2000 and 2400 bytes: no constant of these is refused now, and the test sets a smaller budget to see that each form counts its text. `constant-from-plain-object.test.ts` does the same. So no file `constant-text-limit.test.ts` was made; the criterion names the file that has the rows.
- **Comparison with Node, mutants, checks, what was not run:** in the handoff of T-P6-230.
- **Tree:** 54c912ad1b09b5641b82c67b060e3f666d1ff451. **Evidence:** commits a9110feae, b47ceec02, and the row `manyParts` after them
- **Flakes:** none
