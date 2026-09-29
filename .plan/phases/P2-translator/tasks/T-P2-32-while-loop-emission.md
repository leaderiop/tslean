---
id: T-P2-32
title: "Emit TSIR `loop` statements (while / for(;;) / do-while): stmt.ts drops them silently today"
phase: P2
lane: translate
status: in-progress
owner: omp-translate-32
claimed_at: 2026-09-29T12:00:00Z
size: M
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/loops.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/refusal.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/emit.ts"
  - "packages/translate/src/sourcemap.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/test/**"
  - "lean/TsLeanCorpus/**"
  - "lean/TsLean/Loop.lean"
  - "lean/TsLean.lean"
  - "lean/TsLean/Tests/Loop.lean"
  - "lean/TsLean/Tests.lean"
  - "spec/decisions/010-loop-lowering.md"
  - "spec/decisions/index.yaml"
  - ".plan/decisions/README.md"
  - ".plan/phases/P0-front-end/tasks/T-P0-55-loop-updates-and-labels.md"
  - ".plan/phases/P2-translator/tasks/T-P2-33-try-state-threading.md"
  - ".plan/phases/P2-translator/tasks/T-P2-34-cross-module-refusals.md"
  - ".plan/phases/P2-translator/tasks/T-P2-35-loop-run-reasoning.md"
  - ".plan/phases/P2-translator/tasks/T-P2-36-narrow-translator-refusals.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/004-source-maps.md"
  - "spec/README.md"
kpis: [TSL-S2, TSL-S3]
adrs: [ADR-EL-010, ADR-EL-007]
evidence: []
ccr: CCR-EL-159
---

# T-P2-32 — Emit TSIR `loop` statements (while / for(;;) / do-while)

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** critical-path (silent unsoundness)
> **Found by:** T-P4-02 (the Lean DRT oracle), 2026-09-29, omp-drt-p402.

## Goal

A TSIR `loop` statement is translated to the `partial_fixpoint` loop helper that `loops.ts` already builds (`emitLoop`), bound back to the loop-carried locals, or refused with a registered code — never dropped.

## Why (SILENT translator bug, found by differential testing)

`packages/translate/src/stmt.ts` handles `case "loop"` with

```ts
return [`-- loop: emitted by loops.ts (partial_fixpoint helper)`]
```

and nothing ever calls `emitLoop` (only `packages/translate/test/stmt.test.ts` does). The front-end lowers `while`, `for(;;)` and `do…while` to `loop` (`packages/front/src/lower/stmt.ts` lines ~480–509) and reports the declaration **extracted**, so the emitted Lean **compiles** and silently computes as if the loop (and a `for` initialiser) were absent:

| TS (`packages/translate/test/fixtures/oracle/input.ts`) | Node | Lean oracle |
|---|---|---|
| `sumBelow(4)` (`while (i < n) { s = s + i; i = i + 1 }`) | `6` | `{"ok":{"int":"0"}}` |
| `forever(1)` (`while (i === i) { i = i }`) | diverges | `{"ok":{"int":"1"}}` |

Probe: `pnpm vitest run packages/translate/test/oracle.test.ts -t "known disagreements"` pins both rows (it asserts the disagreement, so it goes red when this task lands and must be flipped to `agree` / `div?` then). No committed corpus golden contains a `loop` (`grep -lE '"k": *"loop"' fixtures/golden/tsir/*.json` is empty), so no merged proof is affected; every user program with a `while`/`for(;;)`/`do…while` is.

## Read first

- `packages/translate/src/loops.ts` (`emitLoop`, `loopCarriedLocals`, `partialFixpointFoot`) and its tests in `packages/translate/test/stmt.test.ts`
- T-P2-05 instructions 1–2 (helper placed before the function; continue = recurse, break = return the state)
- ADR-EL-010, `lean/TsLean/Fixpoint.lean` (the `whileLoop` shape the proofs rely on)

## Deliverables

- `stmt.ts`/`funs.ts`: emit the helper before the enclosing function and the call site that rebinds the carried locals; `for` init/update and `doWhile` (body first) semantics; `break`/`continue` per T-P2-05; nested-loop early exit stays refused.
- tests: the real-Lean probe (`support/lean-probe.ts`) `#guard`s `sumBelow 4 = 6`, a `for(;;)` with init/update, a `do…while` that runs once, `break`/`continue`; flip the two pinned rows in `packages/translate/test/oracle.test.ts` (`sumBelow` → `agree`, `forever(1)` → timeout `div?`).

## Acceptance criteria

- [ ] no emitted Lean contains the placeholder — `grep -rn "loop: emitted" packages/translate/src` is empty
- [ ] `pnpm vitest run packages/translate/test/oracle.test.ts packages/translate/test/stmt.test.ts` passes with the flipped rows
- [ ] `lake build TsLeanCorpus tsl-oracle`, `node scripts/check-lean-axioms.mjs TsLeanCorpus`, `pnpm check` exit 0

## Pitfalls

- A loop inside a `partial_fixpoint` function: the helper must be its own `partial_fixpoint` definition (EV-22 shape), not a nested `let rec`.
- Carried locals that are records/arrays: the helper state is a tuple; keep the order of `loopCarriedLocals` deterministic.

## Out of scope

- Termination proofs of the emitted loops (T-P1-10 pattern, proof ports).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
