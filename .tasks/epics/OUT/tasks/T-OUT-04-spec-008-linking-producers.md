---
id: T-OUT-04
title: "Spec 008: name the real producers of TSL-E507 and TSL-E511 (the program reference graph), not the deleted per-module closure"
phase: OUT
lane: process
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-OUT-01]
human_gate: null
touches:
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit (normative spec 008 prose changes)
decision: [D-05]
findings: [C10.3]
fulfils: []
relates: [T-REF-01, T-OUT-01, T-P2-34, T-REF-EXIT]
---

# T-OUT-04 — Spec 008: name the real producers of TSL-E507 and TSL-E511

## Goal
The "Translator block" prose of `spec/components/008-tsl-diagnostics.md` names the code that produces `TSL-E507` and `TSL-E511` as it is after REF and OUT: the program reference graph (`packages/translate/src/program.ts`, `ProgramIndex.link`) reached through `translate()`. It no longer says that `funs.ts` "closes `TSL-E507` over the module" or that `programFacts` produces `TSL-E511`.

## Why
Found by T-REF-EXIT (2026-10-04). T-REF-01 closed both refusals as one fixpoint by declaration id over the whole program and kept `programFacts` only as a `@deprecated transitional` view that T-OUT-01 deletes. Spec 008 still says, on `main`:
- `:324-326` "`funs.ts` places the refusal line and closes `TSL-E507` over the module, and (`programFacts`, T-P2-55, CCR-EL-179) over the whole program";
- `:359` "Producers: `packages/translate/src/funs.ts` (`programFacts`)" for `TSL-E511`.
After T-OUT-01 `programFacts` does not exist, so the normative producer pointer dangles. No task in REF, OUT or NAME lists these lines (T-REF-01 recorded "no spec change" because the rows' wording was already whole-program). It waits for T-OUT-01 so the final entry names (`translate()` in `translation.ts`) are settled and the text is written once.

## Findings addressed
- C10.3: documentation half only (the code half is closed by T-REF-01 and T-OUT-01). Listed because every task needs a finding; C10.3 is already `open` on T-OUT-01, so this adds no new open finding. C02.3 is deliberately not listed: it would reopen a finding REF closed.

## Decision
- D-05 Decision 3: `program.ts` owns throwers, refusals and imports; D-05 Decision 5: `translate()` is the one entry. The spec names the owners it has. (Filed under OUT, not REF, because the text can only be written once `translate()` exists, and REF-EXIT must not wait for OUT.)

## Read first
- `spec/components/008-tsl-diagnostics.md` lines 318-330 (TSL-E507 prose) and 345-362 (TSL-E511 prose).
- `packages/translate/src/program.ts` (`ProgramIndex.link`, `Linked`) and, once T-OUT-01 is done, `packages/translate/src/translation.ts`.

## Deliverables
- Reword the two producer sentences in spec 008 (prose only; do not edit the code-table rows, which are already correct).
- A CCR-EL row in `spec/README.md`'s Change History (reserved in the claim commit) and a citation of it in the Change History of spec 008.

## Instructions
1. Claim, reserving the next free CCR-EL number (re-check under the lock).
2. Replace the producer text. Use only names that exist on `main` after T-OUT-01 (`rg -n "link\b" packages/translate/src/program.ts`).
3. Run `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs`.

## Tests replaced (deleted / moved)
- **New at the interface:** none (documentation).
- **Deleted:** none.
- **Kept unchanged (regression guards):** `packages/translate/test/cross-module-ref.test.ts`, `packages/cli/test/cross-module-ref.test.ts`.

## Acceptance criteria
- [ ] No stale producer: `rg -n "programFacts" spec` → no match.
- [ ] The spec scripts of Instruction 3 exit 0.
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`)

## Pitfalls
- Spec 008 is shared with T-FLOW-05, T-NAME-01, T-BLT-08 and T-VAL-05 (code-table rows are append-only; this task edits prose). Rebase onto whichever merged first and keep their rows.

## Out of scope
- Any change to a code, a row or the behaviour.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
