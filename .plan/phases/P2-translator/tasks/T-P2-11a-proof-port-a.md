---
id: T-P2-11a
title: "Proof port: LabelLattice"
phase: P2
lane: translate
status: done
owner: omp-proof-11a
claimed_at: 2026-09-29T00:18:54Z
size: L
priority: normal
depends_on: [T-P2-13, T-P1-10]
human_gate: null
touches:
  - "proof/TsLeanProofs/LabelLattice.lean"
  - ".plan/reports/P2-proof-port/T-P2-11a.md"
kpis: [TSL-E3, TSL-S2]
adrs: [ADR-EL-011]
evidence: [EV-04, EV-11]
---

# T-P2-11a — Proof port: LabelLattice

> **Status:** `done` · **Size:** L · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P2-13](T-P2-13-proofs-scaffold.md), [T-P1-10](../../P1-lean-core/tasks/T-P1-10-fixpoint-reasoning.md)
> **Unblocks:** [T-P2-EXIT](T-P2-EXIT-p2-exit.md)

## Goal

Each legacy theorem in **LabelLattice** (27 theorems) has a counterpart in `proof/TsLeanProofs/<Name>.lean` over the generated `TsLeanCorpus` model, proved through `TsLean.Spec`, **or** is documented as obsolete in `.plan/reports/P2-proof-port/T-P2-11a.md` with the reason and (for Nat artefacts) the divergence witness.

## Why

The pilot's evidence must survive the model change. Re-proving over JsNum/JsString/JsResult is also the real test that the new model is usable (R-6, R-11). Theorems that silently relied on Nat saturation or code-point order were about a different program (EV-04, EV-11); finding them is a feature.

## Read first

- the legacy proofs: `proof/Proof/<Name>.lean` for LabelLattice
- the generated modules in `lean/TsLeanCorpus/`
- `lean/TsLean/Spec.lean` (facade) and `Examples/`
- `fixtures/apps/*.ts` sources of those modules

## Deliverables

- `proof/TsLeanProofs/<Name>.lean` for LabelLattice (filling the stubs; same theorem names where the statement survives)
- `.plan/reports/P2-proof-port/T-P2-11a.md`: legacy theorem → new theorem | restated (how) | obsolete (why, witness)

## Instructions

1. Restate each theorem over the new types. Typical changes: the function result is `JsResult` (state `run = some (.ok v)` or a triple via the facade); numbers are `JsNum` (add `isSafeInt` preconditions where the legacy Nat hid them); strings are `JsString`.
2. Record obsolete theorems honestly, with the witness input and the TS vs legacy-model outputs.

## Acceptance criteria

- [ ] `~/.elan/bin/lake build TsLeanProofs` exits 0
- [ ] `node scripts/check-lean-axioms.mjs TsLeanProofs` exits 0
- [ ] every theorem of LabelLattice is listed in the report file
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Don't weaken a theorem into triviality to make it pass (e.g. adding an unsatisfiable precondition). The reviewer checks that preconditions are satisfiable (give a witness).
- Use only the facade. A proof that needs raw `mvcgen` means the facade is missing a lemma: add it to `TsLean.Spec` in the same change and note it.

## Out of scope

- Effect-based proofs (P5)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-29 · omp-proof-11a · in-progress → review
- Did: `proof/TsLeanProofs/LabelLattice.lean` proves all 27 legacy theorems over the emitted `covers`/`compareLabels`/`joinLabel`/`labelDominates`/`meetLabel`, plus 2 new NaN/frac divergence theorems. Externals enter only through the named hypotheses `ExtFindSpec` / `ExtFilterSpec`. Report: `.plan/reports/P2-proof-port/T-P2-11a.md`.
- Acceptance: `lake build TsLeanProofs` → ok; `check-lean-axioms TsLeanProofs` → 32 files, 84 declarations, clean; `pnpm check` → two full runs each failed only on 5 s vitest timeouts (load average ~63; different tests each run); those files pass alone.
- Open: none blocked. `ExtFindSpec` / `ExtFilterSpec` stay assumptions until T-P5 interprets the externals.

### 2026-09-29T04:40Z · omp-reviewer · review → done
- Reviewed: diff limited to `proof/TsLeanProofs/LabelLattice.lean`, the report, the task file (matches touches). All 27 legacy theorem names present in the new file (scripted name check: none missing); 43 theorems in total (27 restated + helpers + 2 new divergences). Every statement runs over the emitted `TsLeanCorpus.Apps.LabelLattice` `covers`/`compareLabels`/`joinLabel`/`labelDominates`/`meetLabel` via `run`; `mistakenJoin` is proof-local and used only in `under_classifies_hazard` / `mistaken_is_strict_witness` (the negative/contrast result).
- Hypotheses `ExtFindSpec`/`ExtFilterSpec` (`hf`/`hl`) checked for non-vacuity in a scratch file: a function with each external's exact signature equal to `TsLean.Array.findM` / `filterM` exists (`example : ∃ f, ∀ ε xs p, f xs p = findM p xs`), and `findM` evaluates as JS `find` on concrete data. The externals are `opaque`, so the specs are consistent (any model of the opaque constant may satisfy them). Preconditions (`a.level = .int m`) are met by the concrete witnesses.
- Re-ran: `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests` exit 0; `check-lean-axioms` TsLean/TsLeanCorpus/TsLeanProofs clean (1061/1036/84 declarations); `#print axioms` on covers_run, under_classifies_hazard, mistaken_is_strict_witness, qadi_example_denies_both → propext/Classical.choice/Quot.sound only; generators `--check` twice exit 0; check-registries/links/ccr/dod-table and check-plan exit 0.
- `pnpm check`: run 1 exit 1 with only two 5000 ms vitest timeouts (`lower-gen` ledger-service corpus parity, `lower-module` corpus TsirProgram validation); those two tests alone take 5.6-6.2 s on this machine (load avg 90-200, 12 orphaned `yes` processes from another project); a re-run of the full `pnpm check` → exit 0.
