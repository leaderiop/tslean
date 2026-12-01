---
id: T-P2-61
title: "Carried `try` follow-ups: ADR-EL-010 and the E505 title state the narrowed refusal; carry a `Loop.run` loop inside a carrying `try`"
phase: P2
lane: translate
status: in-progress
owner: wf23-impl-T-P2-61
claimed_at: 2026-12-01T15:06:49Z
size: M
priority: normal
depends_on: [T-P2-33]
human_gate: null
touches:
  - "spec/decisions/010-loop-lowering.md"
  - "spec/README.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/behaviors/005-p2-translation.md"
  - "spec/invariants.md"
  - "spec/traceability.md"
  - "packages/translate/src/refusal.ts"
  - "packages/translate/src/stmt.ts"
  - "lean/TsLean/Loop.lean"
  - "lean/TsLean/Tests/Loop.lean"
  - "packages/translate/test/loops.test.ts"
  - "packages/translate/test/stmt.test.ts"
  - "packages/translate/test/switch-default-only.test.ts"
  - "packages/translate/test/fixtures/try-state/**"
kpis: [TSL-C1]
adrs: [ADR-EL-010]
evidence: []
ccr: CCR-EL-274
---

# T-P2-61 — Carried `try` follow-ups

> **Filed by:** T-P2-33 (wf10-impl-T-P2-33), 2026-11-30, from review finding F5 (PROTOCOL §6 step 5).

## Goal

The normative text matches what the translator does after T-P2-33, and the remaining `TSL-E505` shape that is common code (a `while`/`for (;;)`/`do … while`, or a labelled `for…of` lowered to `TsLean.Loop.run`, that assigns a carried local inside a carrying `try`) is translated exactly instead of refused.

## Why

T-P2-33 translates a `try` that assigns locals declared outside it (the blocks run at the error type `E × σ` with a local `TsLean.Carry.tag` lift; `Carry.run`/`Carry.nest`, `tryFinallyState`) and narrows `TSL-E505` to three shapes (EL-COMP-008, CCR-EL-252): (1) a carried local assigned inside a `Loop.run` loop of the `try`, (2) a carrying `try` that calls a backward function, (3) a carrying `try` in a backward function. Three items stayed outside its touches:

- `spec/decisions/010-loop-lowering.md` (ADR-EL-010, the "V1 refuses …" paragraph) still states the blanket refusal: "a `try` that assigns a local declared outside it (`TSL-E505`: the throw path would lose the assignment)". T-P2-EXIT accepts ADR-EL-010, so the text must match the code first.
- `packages/translate/src/refusal.ts` keeps the generic title `"TSL-E505": "A \`try\` statement assigns a local declared outside it."`, which now describes a translated shape.
- Refusal (1): the iteration of a `Loop.run` loop is a `JsResult E` term of its own, so a throw from it loses the carried write. Carrying it needs `Loop.run` (or a variant) over the tagged error type `E × σ`, with its monotonicity lemma so `partial_fixpoint` callers keep working.

## Read first

- `.plan/phases/P2-translator/tasks/T-P2-33-try-state-threading.md` (handoff: design, deviation, the four review mutants M7, M9, M13, M14)
- `packages/translate/src/stmt.ts` `emitTry`, `carriedTry`, `loopWrites`, `retag`; `lean/TsLean/Loop.lean` `Carry`, `Loop.run`, `monotone_run`
- `spec/components/008-tsl-diagnostics.md` the `TSL-E505` row

## Deliverables

- ADR-EL-010 amendment paragraph (like the T-P2-32 amendment): a `try` that assigns enclosing locals carries them; what stays `TSL-E505`. CCR row (reserve at claim), citation in the ADR's Change History.
- `refusal.ts`: the E505 title names what is still refused.
- A `Loop.run` loop inside a carrying `try` that writes a carried local is translated; refusal (1) removed or narrowed, EL-COMP-008 updated.
- Node-vs-Lean rows in `loops.test.ts` over `fixtures/try-state` (a `while` that writes a carried local and throws mid-loop; a labelled `for…of` with `continue outer`, e.g. `try { outer: for (const x of xs) { for (const y of xs) { r = r + guard(y); if (y > x) continue outer } } } catch { return r + 1000 }` on `[1, 2, 0]` → 1006), replacing the `stmt.test.ts` refusal assertions for those shapes.

## Acceptance criteria

- [ ] `grep -n "TSL-E505" spec/decisions/010-loop-lowering.md` shows only the narrowed refusal; `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0
- [ ] the new Node-vs-Lean rows agree in the real compiler — `pnpm vitest run packages/translate/test/loops.test.ts -t "T-P2-33|T-P2-61"` → exit 0
- [ ] `pnpm check` exits 0

## Pitfalls

- The block monad stays a `JsResult` at `E × σ` (T-P2-33 deviation): a `StateT` block does not elaborate the facade's ε-generic operations.
- The write must be re-tagged after every compound statement that assigns a carried local (mutant M7 of the T-P2-33 review), including inside the loop's iteration.

## Out of scope

- Refusals (2) and (3) (backward functions): they need the post-state and the carried state in one thrown value; file separately if wanted.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
