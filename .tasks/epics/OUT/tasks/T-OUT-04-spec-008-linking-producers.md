---
id: T-OUT-04
title: "Spec 008: name the real producers of TSL-E507 and TSL-E511 (the program reference graph), not the deleted per-module closure"
phase: OUT
lane: process
status: done
owner: claude-impl-out04
claimed_at: 2026-10-04T18:33Z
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
ccr: CCR-EL-195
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
- [x] No stale producer: `rg -n "programFacts" spec` → no match.
- [x] The spec scripts of Instruction 3 exit 0.
- [x] `pnpm check` exits 0
- [x] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`)

## Pitfalls
- Spec 008 is shared with T-FLOW-05, T-NAME-01, T-BLT-08 and T-VAL-05 (code-table rows are append-only; this task edits prose). Rebase onto whichever merged first and keep their rows.

## Out of scope
- Any change to a code, a row or the behaviour.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-04T18:45Z · claude-impl-out04 · claimed → review
- Did: `spec/components/008-tsl-diagnostics.md` (rev 1.30): the translator-block producer paragraph now says the code table is `refusal.ts`, refusals are raised from `stmt.ts`/`expr.ts`/`funs.ts`/`emit.ts`, reached through `translate()` (`translation.ts`, which places the refusal line), and `TSL-E507` is closed over the whole program by `ProgramIndex.link` (`program.ts`, `Linked`), one fixpoint by declaration id. The `TSL-E511` Producers sentence names `ProgramIndex.link` and `translate()` (`Translation.projectRefusals`). `programFacts` is gone from spec. `spec/README.md` rev 1.196: CCR-EL-195 row; cited in the 008 Change History. No code-table row, example or code touched.
- Acceptance:
  - `rg -n "programFacts" spec` → exit 1 (no match)
  - `node spec/scripts/check-registries.mjs` → exit 0; `check-links.mjs` → exit 0; `check-ccr.mjs` → exit 0 (192 registered, 192 cited)
  - `pnpm check`: not run, waived by PROTOCOL §7 (the diff touches only `spec/**` and this task file; none of scripts/**, vitest config, package.json, lockfile, lakefile, lean-toolchain, schema.ts)
  - `node .tasks/tracker.mjs` → exit 0 (92 tasks); `node scripts/check-plan.mjs` → exit 0 (280 tasks)
  - cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0
  - `pnpm vitest run packages/translate/test/cross-module-ref.test.ts packages/cli/test/cross-module-ref.test.ts` → exit 0, 2 files, 19 passed
- Tree: see the commit; base 1812fafd (claim commit on main)
- Baseline-only: no (reviewer's full run is the reviewer's, §9)
- Probes: none (documentation)
- Regenerated artifacts: unchanged (no generator affected)
- Flakes: none (load average ~58 during the vitest run, 192 s)
- Evidence: commit on branch tsl/T-OUT-04-spec-008-producers
- Deviations: 1. Beyond the two sentences the task named, the `TSL-E510` sentence and the `TSL-E511` Producers sentence also cited `translateModules` in `emit.ts`, which no longer exists (T-OUT-01); both reworded to `translate()` / `Translation.projectRefusals`, same stale-producer class, accepted. 2. The TSL-E511 "Producers" line the task cites at :359 (`funs.ts`/`programFacts`) had already been rewritten by T-NAME-01 (CCR-EL-193); it was completed rather than rewritten from scratch.
- Open: none
- Next: reviewer: rebase over any newer 008/README Change History entries, keep both, re-bump the revisions (008 1.30, README 1.196).

### 2026-10-04T19:20Z · claude-rev-out04 · review → done
- Verdict: approved after one reviewer fix. Every claim checked against main (1812fafd): `ProgramIndex.link` / `linkProgram` in `program.ts` closes `TSL-E507` over references to a fixpoint by id, then `TSL-E511` over import cycles, then `TSL-E507` again; `translate()` and `assembleFunctions` (refusal line) are in `translation.ts`; `Translation.projectRefusals` carries `TSL-E510`/`TSL-E511`; `refusal.ts` is the code table; `stmt.ts`, `expr.ts`, `funs.ts` raise via `refuse`.
- Finding fixed by the reviewer (one word, in scope): the sentence still listed `emit.ts` as a raiser of refusals. `emit.ts` is now a 21-line deprecated shim (`translateProgram`) that raises none and that T-OUT-02 deletes; removed it from the list.
- Deviations accepted: the `TSL-E510` and `TSL-E511` sentences reworded (same stale-producer class); the E511 line had already been rewritten by T-NAME-01. Remaining `translateModules` hits in spec are Change History entries (history, correct as written); `.plan` hits are historical task text, out of scope.
- §7 waiver of the implementer's `pnpm check` accepted (only spec/** and the task file); the reviewer's full run covers it.
- Spec checks: check-registries 0, check-links 0, check-ccr 0 (192/192).
- Merge: rebased over T-TRK-02 and T-OUT-02 (README conflict: kept both entries, mine renumbered 1.197, CCR-EL-195, 008 stays 1.30). Full `pnpm check` on the pre-T-OUT-02 rebase: exit 0, 3 KNOWN-FAILURE lines (evaluate-decision differential), baseline-only: yes. After the final rebase (spec-only delta): spec checks 0 (193/193), typecheck:packages 0, front-hygiene 0, vitest spec-gate + cross-module-ref x2 22 passed. Task status done.
